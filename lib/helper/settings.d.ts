/** Validate the configurable operation journal capacity without silently clamping it. */
export declare function normalizeOperationJournalMax(value: unknown): number;
/** Store per-SSH-alias helper settings in one private, atomically replaced file. */
export declare class HelperSettingsStore {
    private readonly file;
    private readonly entries;
    private queue;
    constructor(file: string);
    maxOperations(alias: string): number;
    setMaxOperations(alias: string, value: unknown): Promise<number>;
    dispose(): Promise<void>;
}
//# sourceMappingURL=settings.d.ts.map