import { AsyncLocalStorage } from 'node:async_hooks';
// Session persistence and native file consumers need paths which the Host can
// resolve again. A process launch still needs its real POSIX cwd. Associate
// the two only for a target resolved inside one such operation, not by URI.
const paths = new AsyncLocalStorage();
export function withAnchorPaths(run) {
    return paths.run({ targets: new WeakMap() }, async () => {
        const scope = paths.getStore();
        try {
            return await run();
        }
        finally {
            scope.targets = undefined;
        } // Ignore callbacks inherited by long-lived sessions.
    });
}
export function rememberAnchor(path, uri, result) {
    const active = paths.getStore();
    if (!active?.targets || path === uri)
        return result;
    return result.then(target => {
        if (String(target.targetKey) !== uri)
            throw new Error('SSH anchor no longer resolves to its registered target');
        active.targets?.set(target, path);
        return target;
    });
}
export function projectedPath(target) {
    return paths.getStore()?.targets?.get(target);
}
//# sourceMappingURL=anchor-projection.js.map