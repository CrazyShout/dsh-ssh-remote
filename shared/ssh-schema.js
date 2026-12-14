/** Shared wire identity, with independent Host/client validation. No validation runtime is bundled. */
export const OPERATION_JOURNAL_DEFAULT_MAX = 4096;
export const OPERATION_JOURNAL_MAX = 32768;
export const OPERATION_JOURNAL_MIN = 1024;

/** Only configured values are bounded here; older helpers can report a different active limit. */
export function isOperationJournalLimit(value) {
  return typeof value === 'number' && Number.isInteger(value)
    && value >= OPERATION_JOURNAL_MIN && value <= OPERATION_JOURNAL_MAX;
}

export function sshInvocations(schemas) {
  const methods = [
    ['config', [], 'SshConfig'], ['statuses', [], 'HelperHostStatuses'],
    ['workspaceInfo', ['path'], 'RemoteWorkspaceInfo'], ['browse', ['alias', 'path'], 'RemoteDirectoryListing'],
    ['createDirectory', ['alias', 'parent', 'name'], 'string'],
    ['materializeWorkspace', ['alias', 'remotePath'], 'SshWorkspaceAnchor'],
    ['connectHost', ['alias'], 'HelperHostStatus'], ['disconnectHost', ['alias'], 'HelperHostStatus'],
    ['retryHost', ['alias'], 'HelperHostStatus'], ['diagnostics', ['alias'], 'HelperHostDiagnostics'],
    ['journalSettings', ['alias'], 'HelperJournalSettings'], ['setJournalSettings', ['alias', 'maxOperations'], 'HelperJournalSettings'],
    ['refreshEnvironment', ['alias'], 'HelperHostStatus'],
    ['migrationPreview', ['selections'], 'MigrationPreview'], ['migrationApply', ['token'], 'MigrationResult'],
    ['migrationRollback', ['id'], 'boolean'],
  ];
  return methods.map(([method, parameters, result]) => ({
    id: `dsh-ssh-remote#sshRemote/${method}`, service: 'sshRemote', namespace: 'sshRemote', method,
    invocation: { kind: 'direct' }, parameters: parameters.map(name => ({ name, wire: name, source: 'json',
      codec: { mode: 'strict', typeSymbol: `dsh-ssh-remote#${name}`, create: () => schemas[name] ?? schemas.string } })),
    result: { mode: 'strict', typeSymbol: result === 'string' || result === 'boolean' ? result : `dsh-ssh-remote#${result}`, create: () => schemas[result] },
    sourceLocation: { file: 'src/registry.ts', line: 1, column: 1 },
  }));
}
