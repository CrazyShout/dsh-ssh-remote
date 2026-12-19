import { describe, expect, it, vi } from 'vitest';
import { SshRemoteService } from '../src/registry.js';

function status(state: 'connected' | 'disconnected') {
  return {
    alias: 'gpu',
    state,
    attempt: 0,
    helperSha256: 'a'.repeat(64),
    helperVersion: state === 'connected' ? '0.3.0' : undefined,
    sessionId: state === 'connected' ? 'session-1' : undefined,
    capabilities: state === 'connected' ? { filesystem: { supported: true } } : undefined,
  };
}

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
describe('SshRemoteService helper lifecycle facade', () => {
  it.each(['connectHost', 'retryHost'] as const)('stops %s without waiting for its handshake', async method => {
    const started = deferred(), release = deferred();
    const connect = vi.fn(async (_alias: string, signal?: AbortSignal) => {
      started.resolve();
      await Promise.race([release.promise, new Promise<void>((_, reject) => {
        signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
      })]);
    });
    const helpers = { client: connect, retry: connect, close: vi.fn(async () => {}), status: () => status('disconnected') };
    const service = Object.create(SshRemoteService.prototype) as SshRemoteService;
    Object.defineProperties(service, {
      helpers: { value: helpers }, hostOperations: { value: new Map() }, assertHelperAlias: { value: () => {} },
    });
    const connecting = service[method]('gpu').catch(e => e);
    await started.promise;
    const stopped = service.disconnectHost('gpu');
    try {
      await vi.waitFor(() => expect(helpers.close).toHaveBeenCalledWith('gpu'), { timeout: 500 });
      expect((await connecting).name).toBe('AbortError');
      expect((await stopped).status).toBe('disconnected');
    } finally { release.resolve(); await Promise.allSettled([connecting, stopped]); }
  });

  it.each(['details', 'save'] as const)('does not queue disconnect behind a journal status read after %s', async source => {
    const started = deferred(), release = deferred();
    const helpers = {
      journalStatus: vi.fn(async () => { started.resolve(); await release.promise; return {}; }),
      close: vi.fn(async () => {}), client: vi.fn(async () => ({})), status: () => status('disconnected'),
    };
    const service = Object.create(SshRemoteService.prototype) as SshRemoteService;
    Object.defineProperties(service, {
      helpers: { value: helpers }, hostOperations: { value: new Map() }, assertHelperAlias: { value: () => {} },
      helperSettings: { value: { maxOperations: () => 4096, setMaxOperations: async () => 4096 } },
    });
    const reading = source === 'save' ? service.setJournalSettings('gpu', 4096) : service.journalSettings('gpu');
    await started.promise;
    helpers.close.mockClear();
    const stopping = service.disconnectHost('gpu');
    try {
      await vi.waitFor(() => expect(helpers.close).toHaveBeenCalledWith('gpu'), { timeout: 500 });
      expect((await stopping).status).toBe('disconnected');
    } finally { release.resolve(); await Promise.allSettled([reading, stopping]); }
  });

  it('exposes connect, disconnect, retry and redacted diagnostics views', async () => {
    let current = status('disconnected');
    const helpers = {
      client: vi.fn(async () => { current = status('connected'); return {}; }),
      close: vi.fn(async () => { current = status('disconnected'); }),
      retry: vi.fn(async () => { current = status('connected'); return {}; }),
      refreshEnvironment: vi.fn(async () => {}),
      status: vi.fn(() => current),
      diagnostics: vi.fn(() => ({
        ...current,
        assetPath: '/plugin/helper.py',
        hello: { platform: { system: 'Linux', machine: 'x86_64', home: '/private-home', shell: '/custom-shell' } },
        stderr: 'permission denied',
        lastConnectedAt: 10,
        lastHealthAt: 11,
        nextRetryAt: 0,
      })),
    };
    const service = Object.create(SshRemoteService.prototype) as SshRemoteService;
    Object.defineProperties(service, {
      helpers: { value: helpers },
      hostOperations: { value: new Map() },
      helperSettings: { value: { maxOperations: vi.fn(() => 4096), setMaxOperations: vi.fn() } },
      assertHelperAlias: { value: () => {} },
    });

    await expect(service.connectHost('gpu')).resolves.toMatchObject({
      status: 'connected', version: '0.3.0', sessionId: 'session-1', error: '',
    });
    await expect(service.disconnectHost('gpu')).resolves.toMatchObject({ status: 'disconnected' });
    expect(await service.diagnostics('gpu')).not.toHaveProperty('remotePlatform');
    await expect(service.retryHost('gpu')).resolves.toMatchObject({ status: 'connected' });
    const diagnostic = await service.diagnostics('gpu');
    expect(diagnostic.remotePlatform).toEqual({ system: 'Linux', machine: 'x86_64' });
    expect(diagnostic).not.toHaveProperty('hello');
    expect(diagnostic).toMatchObject({
      alias: 'gpu', helperSha256: 'a'.repeat(64), stderr: 'permission denied', lastHealthAt: 11,
    });
    expect(helpers.client).toHaveBeenCalledWith('gpu', expect.any(AbortSignal));
    expect(helpers.close).toHaveBeenCalledWith('gpu');
    expect(helpers.retry).toHaveBeenCalledWith('gpu', expect.any(AbortSignal));
  });

  it('persists a journal limit, reconnects that host and returns live usage', async () => {
    let configured = 4096;
    const order: string[] = [];
    const helpers = {
      journalStatus: vi.fn(async () => ({ effectiveMaxOperations: configured, operations: 2 })),
      close: vi.fn(async () => { order.push('close'); }),
      client: vi.fn(async () => { order.push('connect'); return {}; }),
    };
    const helperSettings = {
      maxOperations: vi.fn(() => configured),
      setMaxOperations: vi.fn(async (_alias: string, value: number) => {
        order.push('save');
        configured = value;
        return value;
      }),
    };
    const service = Object.create(SshRemoteService.prototype) as SshRemoteService;
    Object.defineProperties(service, {
      helpers: { value: helpers },
      hostOperations: { value: new Map() },
      helperSettings: { value: helperSettings },
      assertHelperAlias: { value: () => {} },
    });

    await expect(service.setJournalSettings('gpu', 32_768)).resolves.toEqual({
      configuredMaxOperations: 32_768,
      effectiveMaxOperations: 32_768,
      operations: 2,
    });
    expect(helperSettings.setMaxOperations).toHaveBeenCalledWith('gpu', 32_768);
    expect(order).toEqual(['save', 'close', 'connect']);
    await expect(service.setJournalSettings('gpu', 1023)).rejects.toThrow(/integer from/u);
    await expect(service.setJournalSettings('gpu', 32_769)).rejects.toThrow(/integer from/u);
    expect(helperSettings.setMaxOperations).toHaveBeenCalledTimes(1);
    expect(helpers.close).toHaveBeenCalledTimes(1);
  });
  it('serializes save-and-reconnect against a later disconnect for the same alias', async () => {
    const releaseConnect = deferred();
    let clientCalls = 0;
    let closeCalls = 0;
    const helpers = {
      journalStatus: vi.fn(async () => ({ effectiveMaxOperations: 8192, operations: 0 })),
      close: vi.fn(async () => { closeCalls += 1; }),
      status: vi.fn(() => status('disconnected')),
      client: vi.fn(async () => {
        clientCalls += 1;
        if (clientCalls === 1) await releaseConnect.promise;
        return {};
      }),
    };
    const helperSettings = {
      maxOperations: vi.fn(() => 8192),
      setMaxOperations: vi.fn(async () => 8192),
    };
    const service = Object.create(SshRemoteService.prototype) as SshRemoteService;
    Object.defineProperties(service, {
      helpers: { value: helpers },
      helperSettings: { value: helperSettings },
      hostOperations: { value: new Map() },
      assertHelperAlias: { value: () => {} },
    });

    const saving = service.setJournalSettings('gpu', 8192);
    await vi.waitFor(() => expect(clientCalls).toBe(1));
    const disconnecting = service.disconnectHost('gpu');
    await new Promise(resolve => setTimeout(resolve, 10));
    expect(closeCalls).toBe(1);
    releaseConnect.resolve();
    await saving;
    await disconnecting;
    expect(closeCalls).toBe(2);
  });
  it('re-probes the live environment without reconnecting the helper', async () => {
    let current = status('connected');
    const helpers = {
      refreshEnvironment: vi.fn(async () => {
        current = {
          ...status('connected'),
          environment: { search: { available: true, path: '/usr/bin/rg', version: 'ripgrep 14.1.1' } },
        };
      }),
      status: vi.fn(() => current),
    };
    const service = Object.create(SshRemoteService.prototype) as SshRemoteService;
    Object.defineProperties(service, {
      helpers: { value: helpers },
      hostOperations: { value: new Map() },
      helperSettings: { value: { maxOperations: vi.fn(() => 4096), setMaxOperations: vi.fn() } },
      assertHelperAlias: { value: () => {} },
    });

    await expect(service.refreshEnvironment('gpu')).resolves.toMatchObject({
      status: 'connected',
      environment: { search: { available: true, path: '/usr/bin/rg' } },
    });
    expect(helpers.refreshEnvironment).toHaveBeenCalledWith('gpu');
  });
});
