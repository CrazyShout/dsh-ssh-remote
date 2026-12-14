import { existsSync, readFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { withFileLock, writeFileAtomic } from '@deepseek-ai/dsh-atomic-write';
import { OPERATION_JOURNAL_DEFAULT_MAX, OPERATION_JOURNAL_MIN, OPERATION_JOURNAL_MAX, isOperationJournalLimit, } from '../../shared/ssh-schema.js';
/** Validate the configurable operation journal capacity without silently clamping it. */
export function normalizeOperationJournalMax(value) {
    if (!isOperationJournalLimit(value)) {
        throw new Error(`operation journal maxOperations must be an integer from ${OPERATION_JOURNAL_MIN} to ${OPERATION_JOURNAL_MAX}`);
    }
    return value;
}
function readEntries(file) {
    const entries = new Map();
    if (!existsSync(file))
        return entries;
    const value = JSON.parse(readFileSync(file, 'utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new Error('expected an object');
    const stored = value;
    if (stored.version !== 1 || !stored.hosts || typeof stored.hosts !== 'object' || Array.isArray(stored.hosts)) {
        throw new Error('unsupported settings format');
    }
    for (const [alias, row] of Object.entries(stored.hosts)) {
        if (!alias || alias.length > 128 || !row || typeof row !== 'object' || Array.isArray(row)) {
            throw new Error('invalid host entry');
        }
        entries.set(alias, normalizeOperationJournalMax(row.maxOperations));
    }
    return entries;
}
function encodeEntries(entries) {
    const hosts = Object.fromEntries([...entries.entries()]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([alias, maxOperations]) => [alias, { maxOperations }]));
    return JSON.stringify({ version: 1, hosts }, null, 2) + '\n';
}
/** Store per-SSH-alias helper settings in one private, atomically replaced file. */
export class HelperSettingsStore {
    file;
    entries = new Map();
    queue = Promise.resolve();
    constructor(file) {
        this.file = file;
        try {
            for (const [alias, maxOperations] of readEntries(file))
                this.entries.set(alias, maxOperations);
        }
        catch (cause) {
            throw new Error(`Cannot restore SSH helper settings from ${file}; repair or remove the file before starting the plugin`, { cause });
        }
    }
    maxOperations(alias) {
        return this.entries.get(alias) ?? OPERATION_JOURNAL_DEFAULT_MAX;
    }
    async setMaxOperations(alias, value) {
        if (typeof alias !== 'string' || !alias || alias.length > 128)
            throw new Error('invalid SSH host alias');
        const maxOperations = normalizeOperationJournalMax(value);
        const pending = this.queue.then(async () => {
            await mkdir(dirname(this.file), { recursive: true, mode: 0o700 });
            await withFileLock(this.file, async () => {
                const entries = readEntries(this.file);
                entries.set(alias, maxOperations);
                await writeFileAtomic(this.file, encodeEntries(entries), { mode: 0o600, dirMode: 0o700 });
                this.entries.clear();
                for (const [key, limit] of entries)
                    this.entries.set(key, limit);
            });
            return maxOperations;
        });
        this.queue = pending.then(() => { }, () => { });
        return pending;
    }
    async dispose() {
        await this.queue;
        this.entries.clear();
    }
}
//# sourceMappingURL=settings.js.map