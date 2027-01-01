import type { Context } from '@deepseek-ai/cordis';

// After $mount our own namespace exists. Use that public service as a
// capability check, including for optional namespaces that may load later.
export function usesLocations(ctx: Context): boolean {
  return ctx.get?.('remote:sshRemote') !== undefined;
}

export function remoteKey(ctx: Context, namespace: string): string {
  return (usesLocations(ctx) ? 'remote:' : 'remote.') + namespace;
}
