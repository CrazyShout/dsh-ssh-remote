import { remoteKey } from './remote-key.js';
import { Workbench } from './workbench.js';
import { mountConnectionStatus } from './connection-status.js';
import { installLocale, localized, t } from './locale.js';
import type { WorkspaceId } from '@deepseek-ai/dsh-api-remotes/client';
import type { Context as ClientContext } from '@deepseek-ai/cordis';
import type { SlotMap } from '@deepseek-ai/dsh-client-ui-slots';
import type {} from '@deepseek-ai/dsh-api-workspace-controller/client';
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client';
import type {} from '@deepseek-ai/dsh-client-ui-settings/client';
import TYPERT_REMOTE from './typert.remote-client.js';
import { mountNativePanels } from './native-panels.js';
import { mountSessionMarkdownImages } from './markdown-preview.js';
import { mountRemoteEditor } from './editor.js';
import { mountQuickOpen } from './quick-open.js';
import { mountPortForwards } from './port-forwards.js';
import { mountTransfers } from './transfers.js';
import { mountTerminalState } from './terminal-state.js';
import { mountPluginUpdates } from './updates.js';
import { mountBranchSwitch } from './branch-switch.js';
import type { EditorBridge } from './file-search-types.js';

import type { DirectoryService } from 'dsh-ssh-remote/ssh';
import { SshDirectoryFlow } from './directory-flow.js';
import { SshRemotePanel } from './connection-settings.js';
export { SshDirectoryFlow, SshRemotePanel };
export const name = 'dsh-ssh-remote-client';
export const inject = ['remote', 'locale'];

// The two SDK generations declare different tabs. Slot injection waits for
// the runtime owner; the component must type-check against either SDK.
const pluginTabs = ['settings.plugins.tab', 'plugins.tab'] as const;
type PluginTab = Extract<typeof pluginTabs[number], keyof SlotMap>;

export async function apply(ctx: ClientContext) {
  const releases: Array<() => void | Promise<void>> = [];
  const dispose = async () => {
    const failures: unknown[] = [];
    for (const release of releases.splice(0).reverse()) {
      try { await release(); } catch (error) { failures.push(error); }
    }
    if (failures.length) throw new AggregateError(failures, 'SSH client cleanup failed');
  };
  try {
    releases.push(installLocale(ctx.locale));
    const workbench = new Workbench();
    releases.push(await ctx.remote.$mount(TYPERT_REMOTE));
    releases.push(mountBranchSwitch(ctx));
    releases.push(mountConnectionStatus(ctx));
    const ui = ctx.inject([remoteKey(ctx, 'sshRemote'), 'slots', 'workspaces', 'sshConnectionStatus'], (scope) => {
      // The official Remote supports cancellation; UiWorkspace's convenience
      // method currently drops that signal. Keep its fallback for compositions
      // without this optional namespace, without blocking the rest of the UI.
      let pickNative: ((signal?: AbortSignal) => Promise<string | null>) | undefined;
      const nativePicker = scope.inject([remoteKey(ctx, 'directoryPicker')], next => {
        const picker = next.remote.directoryPicker;
        const adapter = async (signal?: AbortSignal) => {
          const result = await picker.pick(signal);
          if (!result.ok) throw new Error(`directory picker failed: ${result.error.message}`);
          return result.value;
        };
        pickNative = adapter;
        return () => { if (pickNative === adapter) pickNative = undefined; };
      });
      const settings = (pluginTabs as readonly PluginTab[]).map(name =>
        scope.slots.inject(name, () => scope.slots.register({
          name, id: 'ssh-remote', order: 20, label: () => t('SSH 连接'),
          inject: () => ({ ssh: scope.remote.sshRemote, connectionStatus: scope.sshConnectionStatus }),
        }, localized(SshRemotePanel))),
      );
      const mountUi = (scope: ClientContext, directories: DirectoryService) => {
        const ssh = scope.remote.sshRemote;
        const flowInject = () => ({
          ssh,
          pickLocal: (signal?: AbortSignal) => {
            // Match the stock native slot: Desktop owns a window-parented
            // dialog bridge; bypassing it incorrectly sends Desktop to the
            // Web host's external OS chooser instead.
            const desktop = (globalThis as typeof globalThis & {
              __DSH_DIRECTORY_PICKER__?: { pick(): Promise<string | null> };
            }).__DSH_DIRECTORY_PICKER__;
            return desktop === undefined
              ? pickNative?.(signal) ?? directories.pickDirectory()
              : desktop.pick();
          },
          // The composed picker's browse capability (in-app listing/creation).
          // Served only when the host composes the `-browse` backend; chooseLocal
          // probes for it and falls back to the native chooser only on the
          // explicit capability-unavailable signal (`directory-picker-unavailable`).
          listLocal: (path?: string) => directories.listDirectory(path),
          createLocalDirectory: (path: string, name: string) =>
            directories.createDirectory(path, name),
          createWorkspace: (input: { path: string }) => scope.workspaces.create(input),
          renameWorkspace: (workspaceId: WorkspaceId, title: string) =>
            scope.workspaces.rename(workspaceId, title),
        });

        // Neither picker should depend on a settings page or on the other
        // picker being present. Lower priority shadows the local-only flow.
        // DSH 0.4 added the `workspace.picker` and Edit workspace dialog holes;
        // older SDK typings do not declare them, and a slot injection without a
        // declaration simply waits until the runtime owner declares it.
        const slots = [
          'conversation.hero.workspace.directoryFlow',
          'sidebar.workspaces.directoryFlow',
          'workspace.picker.directoryFlow',
          'workspace.dialogs.directoryFlow',
        ] as const;
        type DirectorySlot = Extract<typeof slots[number], keyof SlotMap>;
        const flows = (slots as readonly DirectorySlot[]).map(name => scope.slots.inject(name, () =>
          scope.slots.register({ name, priority: -100, inject: flowInject }, localized(SshDirectoryFlow)),
        ));
        return () => { for (const dispose of flows.reverse()) dispose(); };
      };
      // DSH 0.2.0 split directory UI operations into `ctx.uiWorkspace`
      // (UiWorkspace), separate from `ctx.workspaces` (IWorkspaces).
      const directories = scope.inject(['uiWorkspace'], next => mountUi(
        next,
        (next as ClientContext & { uiWorkspace: DirectoryService }).uiWorkspace,
      ));
      return async () => {
        await directories.dispose();
        for (const dispose of settings.reverse()) dispose();
        await nativePicker.dispose();
      };
    });
    releases.push(async () => { await ui.dispose(); });
    releases.push(mountNativePanels(ctx, workbench));
    releases.push(mountSessionMarkdownImages(ctx));
    const editorBridge: EditorBridge = {};
    releases.push(mountRemoteEditor(ctx, editorBridge));
    releases.push(mountQuickOpen(ctx, editorBridge, workbench));
    releases.push(mountPortForwards(ctx, workbench));
    releases.push(mountTransfers(ctx, workbench));
    releases.push(mountTerminalState(ctx, workbench));
    releases.push(mountPluginUpdates(ctx));
    await ui;
  } catch (error) {
    try { await dispose(); } catch (cleanup) { throw new AggregateError([error, cleanup], 'SSH client activation and cleanup failed'); }
    throw error;
  }

  return dispose;
}
