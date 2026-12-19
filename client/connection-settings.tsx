import { t } from './locale.js';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button, Input, Pill, PathLabel } from '@deepseek-ai/dsh-client-ui-primitives';
import { GettingStarted } from './start-guide.js';
import { cardStyle, PanelHeader } from './presentation.js';
import type { SshRemote, SshConfig, HelperHostDiagnostics, HelperJournalSettings } from 'dsh-ssh-remote/ssh';
import { isOperationJournalLimit, OPERATION_JOURNAL_MIN, OPERATION_JOURNAL_MAX } from 'dsh-ssh-remote/ssh-schema';
import type { ConnectionStatusStore } from './connection-status.js';
import { usePageVisible } from './workbench.js';
import { withReadDeadline, withMutationDeadline, messageOf, subtleText, dimmedText, helperStateLabel, helperCapabilitySummary, searchSummary, localizeSourceText } from './connection-ui.js';
import { MigrationWizard } from './migration.js';
type HostAction = 'connect' | 'disconnect' | 'retry' | 'diagnostics';
function HostDiagnostics({ snapshot, close }: { snapshot: HelperHostDiagnostics; close: () => void }) {
    const { remotePlatform, capabilities, status } = snapshot;
    const live = status === 'connected' || status === 'degraded';
    const execution = capabilities.process;
    const sandbox = live && execution && typeof execution === 'object' && 'sandbox' in execution ? execution.sandbox : undefined;
    return <div style={{ ...subtleText, display: 'grid', gap: 6, marginTop: 8, overflowWrap: 'anywhere' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong>{snapshot.alias}{t('· 诊断')}</strong>
        <Button size="sm" variant="ghost" onClick={close}>{t('关闭')}</Button>
      </div>
      {live && remotePlatform && <div>{t('远端系统：{value1}', { value1: [remotePlatform.system, remotePlatform.machine].filter(Boolean).join(' · ') })}</div>}
      {sandbox === 'bwrap' && <div>{t('远端沙箱：bubblewrap')}</div>}
      {sandbox === 'none' && <div>{t('远端沙箱：不可用')}</div>}
      {!live && <div>{helperStateLabel(status)}</div>}
      <details>
        <summary style={{ cursor: 'pointer' }}>{t('原始诊断')}</summary>
        <div style={dimmedText}>{t('assetPath 是 DSH 所在机器上的安装源，不是远端执行路径。')}</div>
        <pre style={{ margin: '8px 0 0', maxHeight: 260, overflow: 'auto', whiteSpace: 'pre-wrap', fontSize: 11 }}>
          {JSON.stringify(snapshot, null, 2)}
        </pre>
      </details>
    </div>;
}

export function SshRemotePanel({ ssh, connectionStatus }: {
    ssh: SshRemote;
    connectionStatus: ConnectionStatusStore;
}) {
    const [config, setConfig] = useState<SshConfig | null>(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [actions, setActions] = useState<Record<string, HostAction | undefined>>({});
    const [hostErrors, setHostErrors] = useState<Record<string, string | undefined>>({});
    const [details, setDetails] = useState<Record<string, HelperHostDiagnostics | undefined>>({});
    const clearDetails = (alias: string) => setDetails(current => current[alias] ? { ...current, [alias]: undefined } : current);
    const [journalDetails, setJournalDetails] = useState<Record<string, HelperJournalSettings | undefined>>({});
    const [journalDrafts, setJournalDrafts] = useState<Record<string, string | undefined>>({});
    const [journalBusy, setJournalBusy] = useState<Record<string, boolean | undefined>>({});
    const [journalErrors, setJournalErrors] = useState<Record<string, string | undefined>>({});
    const epoch = useRef(0);
    const mounted = useRef(false);
    const actionEpochs = useRef(new Map<string, number>());
    const journalEpochs = useRef(new Map<string, symbol>());
    const expandedHosts = useRef(new Set<string>());
    // Any host action invalidates status/config snapshots already in flight.
    const statusRevision = useRef(0);
    const visible = usePageVisible();
    const snapshot = useSyncExternalStore(connectionStatus.subscribe, connectionStatus.getSnapshot, connectionStatus.getSnapshot);
    const aliases = config?.hosts.map(host => host.alias).join('\0') ?? '';
    useEffect(() => {
        if (!visible || !aliases)
            return;
        const releases = aliases.split('\0').map(alias => connectionStatus.retain(`settings\0${alias}`));
        return () => {
            for (const release of releases)
                release();
        };
    }, [connectionStatus, visible, aliases]);
    useEffect(() => {
        if (!visible)
            return;
        setConfig(current => current === null ? current : {
            ...current,
            hosts: current.hosts.map(host => ({
                ...host,
                helper: actionEpochs.current.has(host.alias) ? host.helper : snapshot.hosts[host.alias] ?? host.helper,
            })),
        });
        for (const alias of aliases.split('\0')) {
            if (snapshot.hosts[alias]?.environment?.search.available === false)
                void connectionStatus.recheckHost(alias);
        }
    }, [snapshot, connectionStatus, visible, aliases]);
    async function load(showLoading = true) {
        const request = ++epoch.current;
        const revision = statusRevision.current;
        if (showLoading)
            setLoading(true);
        try {
            const result = await withReadDeadline(ssh.config(), t('SSH 配置读取'));
            if (!mounted.current || epoch.current !== request)
                return;
            if (result.ok) {
                setConfig(current => revision === statusRevision.current || current === null ? result.value : {
                    ...result.value,
                    hosts: result.value.hosts.map(host => ({
                        ...host,
                        helper: current.hosts.find(previous => previous.alias === host.alias)?.helper ?? host.helper,
                    })),
                });
                setError('');
            }
            else
                setError(result.error.message);
        }
        catch (reason) {
            if (mounted.current && epoch.current === request)
                setError(messageOf(reason));
        }
        finally {
            if (mounted.current && showLoading && epoch.current === request)
                setLoading(false);
        }
    }
    useEffect(() => {
        mounted.current = true;
        setDetails({});
        void load();
        return () => {
            mounted.current = false;
            epoch.current += 1;
            statusRevision.current += 1;
            actionEpochs.current.clear();
            journalEpochs.current.clear();
            expandedHosts.current.clear();
        };
    }, [ssh]);
    async function loadJournal(alias: string, clearError = true): Promise<void> {
        const request = Symbol();
        journalEpochs.current.set(alias, request);
        const isCurrent = () => mounted.current && journalEpochs.current.get(alias) === request;
        if (clearError) setJournalErrors(current => ({ ...current, [alias]: undefined }));
        try {
            const result = await withReadDeadline(ssh.journalSettings(alias), t('操作日志状态读取'));
            if (!isCurrent())
                return;
            if (!result.ok)
                setJournalErrors(current => ({ ...current, [alias]: result.error.message }));
            else {
                setJournalDetails(current => ({ ...current, [alias]: result.value }));
            }
        }
        catch (reason) {
            if (isCurrent())
                setJournalErrors(current => ({ ...current, [alias]: messageOf(reason) }));
        }
    }

    async function saveJournal(alias: string): Promise<void> {
        const host = config?.hosts.find(item => item.alias === alias);
        const raw = journalDrafts[alias] ?? String((journalDetails[alias] ?? host?.journal)?.configuredMaxOperations ?? '');
        const maxOperations = Number(raw);
        if (!isOperationJournalLimit(maxOperations)) {
            setJournalErrors(current => ({ ...current, [alias]: t('请输入 {value1} 至 {value2} 的整数。', { value1: String(OPERATION_JOURNAL_MIN), value2: String(OPERATION_JOURNAL_MAX) }) }));
            return;
        }
        const request = Symbol();
        journalEpochs.current.set(alias, request);
        const isCurrent = () => mounted.current && journalEpochs.current.get(alias) === request;
        let refreshAfterFailure = false;
        clearDetails(alias);
        setJournalBusy(current => ({ ...current, [alias]: true }));
        setJournalErrors(current => ({ ...current, [alias]: undefined }));
        try {
            const result = await withMutationDeadline(ssh.setJournalSettings(alias, maxOperations), t('应用操作日志容量并重连'));
            if (!isCurrent())
                return;
            if (!result.ok) {
                refreshAfterFailure = true;
                setJournalErrors(current => ({ ...current, [alias]: result.error.message }));
            }
            else {
                setJournalDetails(current => ({ ...current, [alias]: result.value }));
                setJournalDrafts(current => ({ ...current, [alias]: undefined }));
                setConfig(current => current === null ? current : {
                    ...current,
                    hosts: current.hosts.map(item => item.alias === alias ? {
                        ...item,
                        journal: { configuredMaxOperations: result.value.configuredMaxOperations },
                    } : item),
                });
                connectionStatus.refresh();
            }
        }
        catch (reason) {
            refreshAfterFailure = true;
            if (isCurrent())
                setJournalErrors(current => ({ ...current, [alias]: messageOf(reason) }));
        }
        finally {
            if (isCurrent()) {
                setJournalBusy(current => ({ ...current, [alias]: false }));
                if (refreshAfterFailure) void loadJournal(alias, false);
            }
        }
    }

    async function runHostAction(alias: string, action: HostAction): Promise<void> {
        const request = ++statusRevision.current;
        actionEpochs.current.set(alias, request);
        clearDetails(alias);
        const isCurrent = () => mounted.current && actionEpochs.current.get(alias) === request;
        setActions(current => ({ ...current, [alias]: action }));
        setHostErrors(current => ({ ...current, [alias]: undefined }));
        if (action === 'connect' || action === 'retry') {
            setConfig(current => current === null ? current : {
                ...current,
                hosts: current.hosts.map(host => host.alias === alias ? {
                    ...host,
                    helper: { ...host.helper, status: action === 'retry' ? 'reconnecting' : 'connecting', error: '' },
                } : host),
            });
        }
        try {
            const operation = action === 'connect'
                ? ssh.connectHost(alias)
                : action === 'disconnect'
                    ? ssh.disconnectHost(alias)
                    : action === 'retry'
                        ? ssh.retryHost(alias)
                        : ssh.diagnostics(alias);
            const result = await (action === 'diagnostics'
                ? withReadDeadline(operation, t('连接诊断'))
                : withMutationDeadline(operation, t('主机操作')));
            if (!isCurrent())
                return;
            if (!result.ok)
                setHostErrors(current => ({ ...current, [alias]: result.error.message }));
            else {
                if (action === 'diagnostics') {
                    const diagnostic = result.value as HelperHostDiagnostics;
                    setDetails(current => ({ ...current, [alias]: diagnostic }));
                }
                setConfig(current => current === null ? current : {
                    ...current,
                    hosts: current.hosts.map(host => host.alias === alias ? { ...host, helper: result.value } : host),
                });
            }
        }
        catch (reason) {
            if (isCurrent())
                setHostErrors(current => ({ ...current, [alias]: messageOf(reason) }));
        }
        finally {
            if (isCurrent()) {
                actionEpochs.current.delete(alias);
                statusRevision.current += 1;
                setActions(current => ({ ...current, [alias]: undefined }));
                connectionStatus.refresh();
                if (expandedHosts.current.has(alias)) void loadJournal(alias);
            }
        }
    }
    return (<div style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: 12, maxWidth: 760 }}>
      <PanelHeader title={t('SSH 连接')}>
        <Button variant="outline" size="sm" disabled={loading} onClick={() => void load()}>
          {loading ? t('刷新中…') : t('刷新')}
        </Button>
      </PanelHeader>

      {config && (<div style={{ padding: 10, border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 8 }}>
          <div style={subtleText}>{t('SSH 配置文件')}</div>
          <PathLabel path={config.configPath} style={{ fontSize: 12 }}/>
          {!config.configExists && <div style={{ marginTop: 6, ...subtleText }}>{t('请创建该文件并添加具体 Host 后刷新。')}</div>}
        </div>)}

      {config?.hosts.length === 0 && config.configExists && <div style={subtleText}>{t('没有发现具体 SSH Host alias。')}</div>}
      <GettingStarted expanded={config?.hosts.length === 0}/>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {config?.hosts.map((host) => {
            const action = actions[host.alias];
            const busy = action !== undefined;
            const canStop = action === 'connect' || action === 'retry'
                || ['connected', 'degraded', 'installing', 'connecting', 'reconnecting'].includes(host.helper.status);
            const live = !snapshot.unavailable && ['connected', 'degraded'].includes(host.helper.status);
            const saved = journalDetails[host.alias] ?? host.journal;
            const journal: HelperJournalSettings = live ? saved : { configuredMaxOperations: saved.configuredMaxOperations };
            const journalDraft = journalDrafts[host.alias] ?? String(journal.configuredMaxOperations);
            const journalMismatch = journal.effectiveMaxOperations !== undefined && journal.effectiveMaxOperations !== journal.configuredMaxOperations;
            const unchanged = Number(journalDraft) === journal.configuredMaxOperations && !journalMismatch;
            const journalLoading = journalBusy[host.alias] === true;
            const diagnostic = details[host.alias];
            return (<div key={host.alias} role="group" aria-label={t('SSH 主机 {value1}', { value1: host.alias })} style={cardStyle}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ fontWeight: 600 }}>{host.alias}</div>
                <span style={{ ...dimmedText, color: host.helper.status === 'error' ? 'var(--dsw-alias-label-error)' : undefined }}>
                  {snapshot.unavailable && !busy ? t('状态未知') : helperStateLabel(host.helper.status)}
                </span>
              </div>
              <div style={{ ...subtleText, overflowWrap: 'anywhere' }}>
                {host.user ? `${host.user}@` : ''}{host.host}:{host.port}
              </div>
              {live && host.helper.environment?.search.available === false && <div style={subtleText}>{searchSummary(host.helper)}</div>}
              {(hostErrors[host.alias] || host.helper.error) && <div role="alert" style={{ marginTop: 6, color: 'var(--dsw-alias-label-error)', fontSize: 12 }}>{localizeSourceText(hostErrors[host.alias] || host.helper.error)}</div>}
              {host.helper.hint && <div style={{ marginTop: 6, ...subtleText }}>{localizeSourceText(host.helper.hint)}</div>}
              <details onToggle={(event) => {
                  if (!event.currentTarget.open) {
                      expandedHosts.current.delete(host.alias);
                  } else if (!expandedHosts.current.has(host.alias)) {
                      expandedHosts.current.add(host.alias);
                      if (!journalLoading) void loadJournal(host.alias);
                  }
              }}><summary style={subtleText}>{t('连接详情')}</summary>
                {live && <div style={dimmedText}>Helper {host.helper.version || t('尚未握手')} · {helperCapabilitySummary(host.helper.capabilities)}</div>}
                {live && host.helper.environment?.search.available !== false && <div style={subtleText}>{searchSummary(host.helper)}</div>}
              {(host.proxyJump || host.proxyCommand || host.identityFile) && (<div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {host.proxyJump && <Pill>ProxyJump: {host.proxyJump}</Pill>}
                  {host.proxyCommand && <Pill>ProxyCommand</Pill>}
                  {host.identityFile && <Pill>{t('已配置密钥路径')}</Pill>}
                </div>)}
                <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--dsw-alias-border-l2)', display: 'grid', gap: 7 }}>
                  <strong style={{ fontSize: 12 }}>{t('Helper 操作日志')}</strong>
                  <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
                    <span>{t('操作日志上限')}</span>
                    <Input aria-label={t('操作日志上限')} type="number" min={OPERATION_JOURNAL_MIN} max={OPERATION_JOURNAL_MAX} step={1}
                      value={journalDraft} disabled={journalLoading}
                      onChange={(event) => setJournalDrafts(current => ({ ...current, [host.alias]: event.target.value }))}/>
                  </label>
                  <div style={subtleText}>{t('上限 {value1}；增大容量会增加远端 helper 的内存占用。', { value1: String(OPERATION_JOURNAL_MAX) })}</div>
                  <div style={dimmedText}>{t('配置值：{value1}', { value1: String(journal.configuredMaxOperations) })}</div>
                  {journal.effectiveMaxOperations !== undefined && <div style={dimmedText}>{t('实际生效：{value1}', { value1: String(journal.effectiveMaxOperations) })}</div>}
                  {journal.operations !== undefined && journal.effectiveMaxOperations !== undefined && <div style={dimmedText}>{t('当前占用：{value1} / {value2}', { value1: String(journal.operations), value2: String(journal.effectiveMaxOperations) })}</div>}
                  {journalMismatch &&
                    <div role="alert" style={{ ...subtleText, color: 'var(--dsw-alias-state-warn-primary)' }}>{t('远端 helper 未应用该配置，请确认 helper 已升级到 0.13.6 或更新版本。')}</div>}
                  <div><Button size="sm" variant="outline" disabled={journalLoading || busy || unchanged} onClick={() => void saveJournal(host.alias)}>
                    {journalLoading ? t('正在应用…') : t('保存并重连')}
                  </Button></div>
                  {journalErrors[host.alias] && <div role="alert" style={{ ...subtleText, color: 'var(--dsw-alias-label-error)' }}>{localizeSourceText(journalErrors[host.alias])}</div>}
                  <div style={subtleText}>{t('应用后会断开并重连该主机，影响所有共享此 helper 的会话、终端和转发。')}</div>
                </div>
              </details>
              <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {canStop ? (<Button size="sm" variant="outline" disabled={action === 'disconnect' || journalLoading} onClick={() => void runHostAction(host.alias, 'disconnect')}>
                    {action === 'disconnect' ? t('正在停止…') : t('停止 / 断开')}
                  </Button>) : (<Button size="sm" variant="primary" disabled={busy || journalLoading} onClick={() => void runHostAction(host.alias, 'connect')}>
                    {busy ? t('处理中…') : t('连接')}
                  </Button>)}
                {(host.helper.status === 'error' || host.helper.status === 'reconnecting' || host.helper.status === 'connecting') &&
                    <Button size="sm" variant="outline" disabled={busy || journalLoading} onClick={() => void runHostAction(host.alias, 'retry')}>{t('重试')}</Button>}
                <Button size="sm" variant="ghost" disabled={busy || journalLoading} onClick={() => void runHostAction(host.alias, 'diagnostics')}>{t('诊断')}</Button>
              </div>
              {['connected', 'degraded'].includes(host.helper.status) &&
                    <small style={subtleText}>{t('断开会结束此连接管理的终端和转发，并中断传输。')}</small>}
              {!snapshot.unavailable && diagnostic && diagnostic.status === host.helper.status && diagnostic.sessionId === host.helper.sessionId &&
                    <HostDiagnostics snapshot={diagnostic} close={() => clearDetails(host.alias)}/>}
            </div>);
        })}
      </div>

      {config && config.legacyHostCount > 0 && (<MigrationWizard ssh={ssh} onComplete={() => void load()}/>)}
      {error && <div role="alert" style={{ color: 'var(--dsw-alias-label-error)' }}>{localizeSourceText(error)}</div>}
    </div>);
}
