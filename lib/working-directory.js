import { AsyncLocalStorage } from 'node:async_hooks';
import { posix } from 'node:path';
import { formatSshUri, parseSshUri } from './types.js';
/**
 * DSH canonicalizes child/cd directories with fs.processPath(). That is a
 * remote POSIX path, not an identity on a Windows/macOS Host. Keep the official
 * validation, serialization, change events and notices, but project directories
 * to registered anchors inside these two calls only. Ordinary file results and
 * process arguments still use the real remote path.
 */
export function installRemoteWorkingDirectoryRouter(directories, fs, resolve, executionPath) {
    const current = new AsyncLocalStorage();
    const activeRoute = () => { const route = current.getStore(); return route?.active ? route : undefined; };
    const original = { ensure: directories.ensure, set: directories.set,
        resolve: fs.resolve, stat: fs.stat, processPath: fs.processPath };
    const lifetime = new AbortController();
    const pending = new Set();
    let disposal;
    const mapped = (path) => path.startsWith('ssh://') ? path : resolve(path);
    const qualify = (path, root) => {
        const identity = parseSshUri(root);
        const uri = mapped(path);
        if (uri !== undefined) {
            const target = parseSshUri(uri);
            if (target.host !== identity.host || target.port !== identity.port || target.user !== identity.user) {
                throw new Error('SSH working directory belongs to a different host; switch workspaces instead.');
            }
            return uri;
        }
        return posix.isAbsolute(path) ? formatSshUri({ ...identity, path }) : path;
    };
    fs.resolve = function (path, options) {
        const route = activeRoute();
        if (route === undefined)
            return original.resolve.call(this, path, options);
        return original.resolve.call(this, qualify(path, route.root), {
            ...options, cwd: options?.cwd === undefined ? route.root : qualify(options.cwd, route.root),
        });
    };
    fs.stat = async function (target, signal) {
        const route = activeRoute();
        const info = await original.stat.call(this, target, signal);
        if (route !== undefined && info?.type === 'directory' && String(target.targetKey).startsWith('ssh://')) {
            signal?.throwIfAborted();
            route.paths.set(String(target.targetKey), await executionPath(String(target.targetKey)));
        }
        return info;
    };
    fs.processPath = function (target) {
        return activeRoute()?.paths.get(String(target.targetKey)) ?? original.processPath.call(this, target);
    };
    const run = (agent, signal, path, host) => {
        const origin = agent.session.header.cwd;
        const root = origin === undefined ? undefined : mapped(origin);
        if (root === undefined) {
            if (path !== undefined && mapped(path) !== undefined) {
                return Promise.reject(new Error('Cannot change a local Session into an SSH workspace; open the remote workspace first.'));
            }
            return current.run(undefined, () => path === undefined
                ? original.ensure.call(directories, agent, signal) : original.set.call(directories, agent, path, signal, host));
        }
        const control = signal === undefined ? lifetime.signal : AbortSignal.any([signal, lifetime.signal]);
        const route = { root, paths: new Map(), active: true };
        const result = current.run(route, async () => {
            control.throwIfAborted();
            const value = path === undefined ? await original.ensure.call(directories, agent, control)
                : await original.set.call(directories, agent, qualify(path, root), control, host);
            control.throwIfAborted();
            if (mapped(value) !== undefined)
                return value;
            // Repair previously persisted POSIX-only state via the public setter,
            // not by rewriting the session log or guessing a host from its path.
            return original.set.call(directories, agent, qualify(value, root), control, host);
        }).finally(() => { route.active = false; route.paths.clear(); });
        pending.add(result);
        void result.then(() => pending.delete(result), () => pending.delete(result));
        return result;
    };
    directories.ensure = (agent, signal) => run(agent, signal);
    directories.set = (agent, path, signal, host) => run(agent, signal, path, host);
    return { dispose() {
            return disposal ??= (async () => {
                lifetime.abort(new Error('SSH working-directory router disposed'));
                await Promise.allSettled(pending);
                directories.ensure = original.ensure;
                directories.set = original.set;
                fs.resolve = original.resolve;
                fs.stat = original.stat;
                fs.processPath = original.processPath;
            })();
        } };
}
//# sourceMappingURL=working-directory.js.map