/**
 * Return the local anchor directory of an SSH workspace from an authorized
 * scope. For DSH 0.4 the anchor is the `roots` entry that maps to a registered
 * SSH anchor; non-SSH roots (including official execution hosts) are skipped.
 */
export function workspaceRootOf(scope, resolveRemotePath) {
    const compat = scope;
    if (typeof compat?.workspaceRoot === 'string')
        return compat.workspaceRoot;
    for (const binding of compat?.roots ?? []) {
        if (binding?.host?.kind === 'exec-host')
            continue;
        if (typeof binding?.rootDir !== 'string')
            continue;
        if (resolveRemotePath(binding.rootDir) !== undefined)
            return binding.rootDir;
    }
    return undefined;
}
/** Remote `ssh://` URI for the SSH root binding, or undefined when none maps. */
export function remoteRootUriOf(scope, resolveRemotePath) {
    const root = workspaceRootOf(scope, resolveRemotePath);
    if (root === undefined)
        return undefined;
    return root.startsWith('ssh://') ? root : resolveRemotePath(root);
}
//# sourceMappingURL=ssh-scope.js.map