import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  HelperSettingsStore,
  normalizeOperationJournalMax,
} from '../src/helper/settings.js';
import {
  OPERATION_JOURNAL_DEFAULT_MAX,
  OPERATION_JOURNAL_MIN,
  OPERATION_JOURNAL_MAX,
} from '../shared/ssh-schema.js';

const temporary: string[] = [];

async function fixture(): Promise<{ root: string; file: string }> {
  const root = await mkdtemp(join(tmpdir(), 'dsh-helper-settings-'));
  temporary.push(root);
  return { root, file: join(root, 'ssh-helper-settings.json') };
}

afterEach(async () => {
  await Promise.all(temporary.splice(0).map(path => rm(path, { recursive: true, force: true })));
});

describe('helper journal settings', () => {
  it('uses the default and persists independent host values atomically', async () => {
    const { file } = await fixture();
    const store = new HelperSettingsStore(file);
    expect(store.maxOperations('alpha')).toBe(OPERATION_JOURNAL_DEFAULT_MAX);
    await store.setMaxOperations('alpha', 8192);
    await store.setMaxOperations('beta', 32768);
    expect(store.maxOperations('alpha')).toBe(8192);
    expect(store.maxOperations('beta')).toBe(32768);
    await store.dispose();

    const restored = new HelperSettingsStore(file);
    expect(restored.maxOperations('alpha')).toBe(8192);
    expect(restored.maxOperations('beta')).toBe(32768);
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({
      version: 1,
      hosts: {
        alpha: { maxOperations: 8192 },
        beta: { maxOperations: 32768 },
      },
    });
    await restored.dispose();
  });

  it('rejects out-of-range values and accepts both boundaries', () => {
    expect(OPERATION_JOURNAL_DEFAULT_MAX).toBe(4096);
    expect(normalizeOperationJournalMax(OPERATION_JOURNAL_MIN)).toBe(OPERATION_JOURNAL_MIN);
    expect(normalizeOperationJournalMax(OPERATION_JOURNAL_MAX)).toBe(OPERATION_JOURNAL_MAX);
    for (const value of [OPERATION_JOURNAL_MAX + 1, OPERATION_JOURNAL_MIN - 1, 1.5, '4096', Number.MAX_SAFE_INTEGER, null]) {
      expect(() => normalizeOperationJournalMax(value)).toThrow(/integer from 1024 to 32768/u);
    }
  });

  it('fails closed when the settings file is corrupt', async () => {
    const { file } = await fixture();
    await writeFile(file, '{"version":1,"hosts":{"gpu":{"maxOperations":12}}}');
    expect(() => new HelperSettingsStore(file)).toThrow(/Cannot restore SSH helper settings/u);
  });

  it('keeps the previous in-memory value when persistence fails', async () => {
    const { root } = await fixture();
    const blocker = join(root, 'blocked-parent');
    await writeFile(blocker, 'not a directory');
    const store = new HelperSettingsStore(join(blocker, 'settings.json'));
    await expect(store.setMaxOperations('alpha', 8192)).rejects.toBeDefined();
    expect(store.maxOperations('alpha')).toBe(OPERATION_JOURNAL_DEFAULT_MAX);
    await store.dispose();
  });
  it('merges concurrent writes from separate host instances through the file lock', async () => {
    const { file } = await fixture();
    const first = new HelperSettingsStore(file);
    const second = new HelperSettingsStore(file);
    await Promise.all([
      first.setMaxOperations('alpha', 4096),
      second.setMaxOperations('beta', 8192),
    ]);
    const restored = new HelperSettingsStore(file);
    expect(restored.maxOperations('alpha')).toBe(4096);
    expect(restored.maxOperations('beta')).toBe(8192);
    await Promise.all([first.dispose(), second.dispose(), restored.dispose()]);
  });
});
