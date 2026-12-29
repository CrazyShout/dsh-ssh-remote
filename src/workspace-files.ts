import type {
  WorkspaceFiles,
  WorkspaceFileScope,
  WorkspaceDirectoryEntry,
  WorkspaceDirectoryListing,
} from '@deepseek-ai/dsh-api-workspace-files';
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol';
import { randomUUID } from 'node:crypto';
import { isAbsolute as isAbsoluteLocal, posix, resolve as resolveLocalPath } from 'node:path';
import { HelperRemoteFileSystem, type RemoteHelperProvider } from './helper-fs.js';
import { RemoteHelperRpcError } from './helper/rpc-client.js';
import type { RemotePathResolver } from './runtime-router.js';
import { workspaceRootOf } from './ssh-scope.js';
import { formatSshUri, parseSshUri, type SshUri } from './types.js';

const REMOTE_DIRECTORY_LIMIT = 1000;
const MAX_READ_BYTES = 32 * 1024 * 1024;

interface HelperWorkspace {
  workspaceId: string;
  path: string;
  access: string;
}

interface HelperListing {
  entries: Array<{ name: string; metadata: { type: string; size?: number } }>;
  truncated?: boolean;
}

interface WorkspaceLocationLike {
  readonly path?: string;
  readonly hostId?: string;
}

interface WorkspaceByteReadOptionsLike {
  readonly baseFile?: string;
  readonly range?: { readonly offset?: number; readonly length?: number };
}

/**
 * DSH 0.4 changed both workspace file signatures this adapter touches:
 * `list(scope, location, signal)` takes a `{ path, hostId? }` location and
 * `readBytes(scope, location, options, signal)` resolves a relative
 * `options.baseFile` through `fs.processPath()`. Declare the runtime contract we
 * serve across both DSH generations and cast the bound service once.
 */
interface WorkspaceFilesCompat {
  list(this: unknown, scope: WorkspaceFileScope, location: unknown, signal: AbortSignal): Promise<WorkspaceDirectoryListing>;
  readBytes?(
    this: unknown,
    scope: WorkspaceFileScope,
    location: unknown,
    options: WorkspaceByteReadOptionsLike | undefined,
    signal: AbortSignal,
  ): Promise<unknown>;
}

/**
 * The official file tree can represent a truncated listing; generic fs.listDir
 * cannot. Adapt only this directory-list seam, leaving file previews, local
 * calls, and generic filesystem completeness guarantees with their owners.
 */
export function installRemoteWorkspaceFilesRouter(
  workspaceFiles: WorkspaceFiles,
  helpers: RemoteHelperProvider,
  resolveRemotePath: RemotePathResolver,
): () => void {
  const compat = workspaceFiles as unknown as WorkspaceFilesCompat;
  const original = compat.list;
  const routed = async function (
    this: unknown,
    scope: WorkspaceFileScope,
    location: unknown,
    signal: AbortSignal,
  ): Promise<WorkspaceDirectoryListing> {
    // DSH 0.4.0 passes a WorkspaceLocation `{ path, hostId? }`; older DSH passed a string.
    const located = typeof location === 'string' ? { path: location } : (location as WorkspaceLocationLike | undefined);
    const requested = located?.path;
    const hostId = located?.hostId;
    const localRoot = workspaceRootOf(scope, resolveRemotePath);
    if (hostId !== undefined || localRoot === undefined) return original.call(this, scope, location, signal);
    const mappedRoot = resolveRemotePath(localRoot);
    // Cordis carries the invocation/Agent context on the traced receiver. A
    // captured installation-time service face would discard that authority.
    if (mappedRoot === undefined || typeof requested !== 'string') return original.call(this, scope, location, signal);
    signal?.throwIfAborted();
    const root = parseSshUri(mappedRoot);
    root.path = posix.normalize(root.path);
    const relative = confinedPath(root, requested, resolveRemotePath);
    const client = await helpers.client(formatSshUri(root), signal);
    signal?.throwIfAborted();
    const workspaceId = randomUUID();
    try {
      // Opening is a bounded lifecycle mutation, not a file mutation. Let it
      // settle before observing cancellation so its eventual handle can always
      // be released; aborting the RPC itself could lose a successful handle.
      const workspace = await client.call<HelperWorkspace>('workspace/open', {
        path: root.path,
        access: 'read-only',
        workspaceId,
        operationId: workspaceId,
      }, { timeoutMs: 20_000, mutation: true });
      signal?.throwIfAborted();
      if (workspace.workspaceId !== workspaceId || workspace.access !== 'read-only') {
        throw new Error('remote file-tree workspace did not preserve its read-only identity');
      }
      // Do not make this UI-only adapter more permissive than the existing
      // no-follow filesystem router when the anchor root itself is a symlink.
      if (typeof workspace.path !== 'string') throw new Error('remote file-tree workspace omitted its canonical path');
      if (posix.normalize(workspace.path) !== root.path) {
        throw new RemoteError('workspace-file/outside-workspace',
          'remote workspace root is not canonical; choose the real directory instead of a symlink root',
          { path: localRoot });
      }
      const result = await client.call<HelperListing>('fs/list', {
        workspaceId,
        path: relative,
        limit: REMOTE_DIRECTORY_LIMIT,
        allowTruncated: true,
      }, { timeoutMs: 30_000, signal });
      signal?.throwIfAborted();
      if (!Array.isArray(result?.entries)) throw new Error('invalid remote file-tree listing');
      const entries = result.entries.slice(0, REMOTE_DIRECTORY_LIMIT).map(directoryEntry);
      entries.sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0);
      return {
        path: relative,
        entries,
        truncated: result.truncated === true || result.entries.length > REMOTE_DIRECTORY_LIMIT,
      };
    } catch (error) {
      throw listError(error, requested);
    } finally {
      // The UUID is known before open is dispatched: even a timed-out open may
      // have created a server-side handle. Always attempt idempotent cleanup.
      // Omit caller cancellation so an aborted listing still releases it.
      await client.call('workspace/close', {
        workspaceId,
        operationId: `close:${workspaceId}`,
      }, { timeoutMs: 5_000, mutation: true }).catch(() => {});
    }
  };
  compat.list = routed;

  // DSH 0.4.0 routes a relative `options.baseFile` through `fs.processPath()`,
  // which yields the remote POSIX path the local host filesystem does not
  // recognize. Route those byte reads (used by the plugin's Markdown image
  // preview) through the plugin's own helper instead.
  const originalReadBytes = compat.readBytes;
  let routedReadBytes: WorkspaceFilesCompat['readBytes'];
  if (typeof originalReadBytes === 'function') {
    const readFs = new HelperRemoteFileSystem(helpers, resolveRemotePath);
    routedReadBytes = async function (
      this: unknown,
      scope: WorkspaceFileScope,
      location: unknown,
      options: WorkspaceByteReadOptionsLike | undefined,
      signal: AbortSignal,
    ): Promise<unknown> {
      const located = typeof location === 'string' ? { path: location } : (location as WorkspaceLocationLike | undefined);
      const locationPath = located?.path;
      const hostId = located?.hostId;
      const localRoot = workspaceRootOf(scope, resolveRemotePath);
      const mappedRoot = localRoot === undefined ? undefined : resolveRemotePath(localRoot);
      const baseFile = options?.baseFile;
      if (mappedRoot === undefined || hostId !== undefined || typeof baseFile !== 'string' || baseFile.length === 0
        || typeof locationPath !== 'string' || locationPath.length === 0) {
        return originalReadBytes.call(this, scope, location, options, signal);
      }
      signal?.throwIfAborted();
      const root = parseSshUri(mappedRoot);
      const baseUri = baseFile.startsWith('ssh://')
        ? baseFile
        : isAbsoluteLocal(baseFile) ? resolveRemotePath(baseFile) : resolveRemotePath(resolveLocalPath(localRoot!, baseFile));
      if (baseUri === undefined) return originalReadBytes.call(this, scope, location, options, signal);
      const base = parseSshUri(baseUri);
      confinedPath(root, formatSshUri(base), resolveRemotePath);
      let targetPath: string;
      const mappedLocation = locationPath.startsWith('ssh://') ? locationPath : resolveRemotePath(locationPath);
      if (mappedLocation !== undefined) targetPath = parseSshUri(mappedLocation).path;
      else if (locationPath.startsWith('/') || /^[A-Za-z]:[\\/]/u.test(locationPath)) targetPath = locationPath.replace(/\\/gu, '/');
      else targetPath = posix.resolve(posix.dirname(base.path), locationPath.replace(/\\/gu, '/'));
      targetPath = posix.normalize(targetPath);
      const targetUri = formatSshUri({ ...root, path: targetPath });
      confinedPath(root, targetUri, resolveRemotePath);
      const target = await readFs.resolve(targetUri, { signal });
      const info = await readFs.stat(target, signal);
      if (info === undefined) throw new RemoteError('workspace-file/not-found', `no entry at "${locationPath}"`, { path: locationPath });
      if (info.type !== 'file') {
        throw new RemoteError('workspace-file/not-regular-file', `"${locationPath}" is a ${info.type}`, { path: locationPath, kind: info.type });
      }
      const stat = { absolutePath: targetPath, version: String(info.version), ...(info.size === undefined ? {} : { bytes: info.size }) };
      if (options?.range === undefined) {
        const data = await readFs.readBytes(target, signal, MAX_READ_BYTES);
        return { ...stat, offset: 0, data, eof: true };
      }
      const offset = options.range.offset ?? 0;
      const length = options.range.length ?? 2 * 1024 * 1024;
      if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(length) || length < 1) {
        return originalReadBytes.call(this, scope, location, options, signal);
      }
      const data = await readFs.readByteRange(target, { offset, length }, signal);
      const eof = info.size === undefined ? data.length < length : offset + data.length >= info.size;
      return { ...stat, offset, data, eof };
    };
    compat.readBytes = routedReadBytes;
  }
  let installed = true;
  return () => {
    if (!installed) return;
    installed = false;
    // Cordis service faces rebind methods on every property read, so comparing
    // the stored function with the routed one would never restore a proxied service.
    compat.list = original;
    if (typeof originalReadBytes === 'function') compat.readBytes = originalReadBytes;
  };
}

function confinedPath(root: SshUri, path: string, resolveRemotePath: RemotePathResolver): string {
  if (typeof path !== 'string' || path.length === 0 || path.includes('\0')) {
    throw new RemoteError('gateway/bad-request', 'a nonempty directory path without NUL is required', {});
  }
  // Do not normalize link/../path before the helper's O_NOFOLLOW traversal.
  // The helper itself rejects every parent component, even one that would
  // normalize inside the workspace; retain that stricter contract here.
  if (path.split('/').includes('..')) throw outside(path);
  const mapped = path.startsWith('ssh://') ? path : resolveRemotePath(path);
  let target: SshUri;
  if (mapped !== undefined) {
    target = parseSshUri(mapped);
  } else {
    if (/^[a-z][a-z\d+.-]*:/iu.test(path)) throw outside(path);
    target = { ...root, path: posix.isAbsolute(path) ? path : posix.join(root.path, path) };
  }
  if (target.host !== root.host || target.port !== root.port || target.user !== root.user) throw outside(path);
  if (target.path.split('/').includes('..')) throw outside(path);
  const absolute = posix.normalize(target.path);
  const prefix = root.path.endsWith('/') ? root.path : `${root.path}/`;
  if (absolute !== root.path && !absolute.startsWith(prefix)) throw outside(path);
  return posix.relative(root.path, absolute);
}

function outside(path: string) {
  return new RemoteError('workspace-file/outside-workspace', `"${path}" is outside the remote workspace or contains a parent traversal`, { path });
}

function directoryEntry(entry: HelperListing['entries'][number]): WorkspaceDirectoryEntry {
  if (typeof entry?.name !== 'string' || !entry.name || entry.name === '.' || entry.name === '..'
    || entry.name.includes('/') || entry.name.includes('\0') || typeof entry.metadata?.type !== 'string') {
    throw new Error('invalid remote file-tree entry');
  }
  const type = entry.metadata.type === 'file' || entry.metadata.type === 'directory' ? entry.metadata.type : 'other';
  const size = entry.metadata.size;
  return {
    name: entry.name,
    type,
    ...(type === 'file' && typeof size === 'number' && Number.isSafeInteger(size) && size >= 0 ? { size } : {}),
  };
}

function listError(error: unknown, path: string): unknown {
  if (!(error instanceof RemoteHelperRpcError)) return error;
  if (error.code === 'E_OUTSIDE_ROOT') return outside(path);
  if (error.code === 'E_NOT_FOUND') return new RemoteError('workspace-file/not-found', error.message, { path }, { cause: error });
  if (error.code === 'E_NOT_DIRECTORY' || error.code === 'E_SYMLINK') {
    return new RemoteError('workspace-file/not-directory', error.message, {
      path, kind: error.code === 'E_SYMLINK' ? 'symlink' : 'other',
    }, { cause: error });
  }
  return error;
}
