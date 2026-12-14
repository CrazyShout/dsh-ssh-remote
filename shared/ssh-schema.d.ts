export declare const OPERATION_JOURNAL_DEFAULT_MAX: 4096;
export declare const OPERATION_JOURNAL_MAX: 32768;
export declare const OPERATION_JOURNAL_MIN: 1024;
export function isOperationJournalLimit(value: unknown): value is number;
export function sshInvocations(schemas: Record<string, { parse(value: unknown): unknown }>): any[];
