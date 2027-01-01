import { describe, expect, it } from 'vitest';
import { remoteRootUriOf, workspaceRootOf } from '../src/ssh-scope.js';

const resolver = (path: string): string | undefined =>
  path.startsWith('/anchors/') ? `ssh://host${path}` : undefined;

describe('workspace scope compatibility', () => {
  it('keeps the legacy workspaceRoot form', () => {
    const scope = { sessionId: 's', workspaceRoot: '/anchors/project' };
    expect(workspaceRootOf(scope, resolver)).toBe('/anchors/project');
    expect(remoteRootUriOf(scope, resolver)).toBe('ssh://host/anchors/project');
  });

  it('derives the SSH anchor from DSH 0.4 roots', () => {
    const scope = {
      sessionId: 's',
      roots: [
        { host: { kind: 'local' }, rootDir: '/plain/local' },
        { host: { kind: 'local' }, rootDir: '/anchors/project' },
      ],
    };
    expect(workspaceRootOf(scope, resolver)).toBe('/anchors/project');
    expect(remoteRootUriOf(scope, resolver)).toBe('ssh://host/anchors/project');
  });

  it('never picks a stale legacy root or arbitrarily selects a host', () => {
    const scope = { sessionId: 's', workspaceRoot: '/anchors/stale' };
    expect(workspaceRootOf({ ...scope, roots: [] }, resolver)).toBeUndefined();
    expect(workspaceRootOf({ ...scope, roots: [{ rootDir: '/anchors/unknown' }] }, resolver)).toBeUndefined();
    const roots = ['a', 'b'].map(name => ({ host: { kind: 'local' }, rootDir: '/anchors/' + name }));
    expect(() => workspaceRootOf({ ...scope, roots }, resolver)).toThrow('Ambiguous');
  });

  it('ignores official execution-host bindings', () => {
    const scope = {
      sessionId: 's',
      roots: [{ host: { kind: 'exec-host', id: 'h' }, rootDir: '/anchors/project' }],
    };
    expect(workspaceRootOf(scope, resolver)).toBeUndefined();
    expect(remoteRootUriOf(scope, resolver)).toBeUndefined();
  });

  it('returns undefined when no root maps to an SSH anchor', () => {
    const scope = { sessionId: 's', roots: [{ host: { kind: 'local' }, rootDir: '/plain/local' }] };
    expect(workspaceRootOf(scope, resolver)).toBeUndefined();
    expect(remoteRootUriOf(scope, resolver)).toBeUndefined();
  });
});
