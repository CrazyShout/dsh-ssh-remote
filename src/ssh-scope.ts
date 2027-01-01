import type { WorkspaceFileScope } from '@deepseek-ai/dsh-api-workspace-files';
import type { RemotePathResolver } from './runtime-router.js';

/** One authorized root binding of the DSH 0.4 `WorkspaceFileScope`. */
export interface WorkspaceRootBindingLike {
  readonly host?: { readonly kind?: string; readonly id?: string };
  readonly rootDir?: string;
}

/**
 * The scope shape understood by this plugin across DSH generations:
 * DSH 0.4 replaced `workspaceRoot` with an authorized `roots` list, while older
 * DSH builds and plugin-internal scope objects still carry `workspaceRoot`.
 */
export interface WorkspaceScopeCompat {
  readonly sessionId: string;
  readonly workspaceRoot?: string;
  readonly roots?: readonly WorkspaceRootBindingLike[];
}

/**
 * Return the local anchor directory of an SSH workspace from an authorized
 * scope. For DSH 0.4 the anchor is the `roots` entry that maps to a registered
 * SSH anchor; non-SSH roots (including official execution hosts) are skipped.
 */
export function workspaceRootOf(
  scope: WorkspaceScopeCompat | WorkspaceFileScope | undefined,
  resolveRemotePath: RemotePathResolver,
): string | undefined {
  const compat = scope as WorkspaceScopeCompat | undefined;
  if (compat?.roots === undefined) return compat?.workspaceRoot;
  let anchor: string | undefined;
  for (const binding of compat.roots) {
    if (binding?.host?.kind !== 'local' || typeof binding.rootDir !== 'string') continue;
    if (resolveRemotePath(binding.rootDir) === undefined) continue;
    if (anchor !== undefined && anchor !== binding.rootDir) throw new Error('Ambiguous SSH workspace roots');
    anchor = binding.rootDir;
  }
  return anchor;
}

/** Remote `ssh://` URI for the SSH root binding, or undefined when none maps. */
export function remoteRootUriOf(
  scope: WorkspaceScopeCompat | WorkspaceFileScope | undefined,
  resolveRemotePath: RemotePathResolver,
): string | undefined {
  const root = workspaceRootOf(scope, resolveRemotePath);
  if (root === undefined) return undefined;
  return root.startsWith('ssh://') ? root : resolveRemotePath(root);
}
