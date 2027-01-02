![dsh-ssh-remote — Your remote workspace. Right here.](docs/images/banner.png)

[中文](README.md) · [Download 0.16.0](https://github.com/CrazyShout/dsh-ssh-remote/releases/tag/v0.16.0) · [Changelog](CHANGELOG.md) · [Troubleshooting](docs/TROUBLESHOOTING.md)

> **Already using DSH Host?** A DSH execution host and an SSH workspace are separate. To use this plugin, choose **Add workspace → SSH**. [Choosing between them](docs/OFFICIAL-SSH.md)

Open an SSH workspace inside DeepSeek Harness. Browse files and run commands in its native panels, with remote editing, `@` references, port forwarding and file transfers. Reuse `~/.ssh/config`; no full DSH installation is needed on the server.

**New in [0.16.0](docs/releases/0.16.0.md):** DSH 0.4.0-rc.1 and rc.2 support, including native file search and relative Markdown images. Re-adding an SSH workspace no longer prevents new sessions from opening.

## Install: copy, install, connect

Already have working **DSH** and an **SSH alias**? Start here. Desktop includes its runtime; you do not need to install Node separately.

**Updating?** Choose **Plugins → dsh-ssh-remote → Check for updates**. If you saw `workspace-attach-failed`, restart DSH after updating and create a session in the existing workspace. Keep your project and session files.

### Desktop / Web

1. Open **Plugins → Add plugin** in the sidebar and paste the full address below.
2. Choose **Install → Enable now**. Save your work and fully restart DSH after the first install or an upgrade from 0.11.x; follow the reported outcome for later updates.
3. Choose **Add workspace**, select your SSH host and folder, then use native **Workspace files** and **New terminal**.

~~~text
https://github.com/CrazyShout/dsh-ssh-remote/releases/download/v0.16.0/dsh-ssh-remote-0.16.0.tgz
~~~

No clone, build or manual plugin-directory copying. The installer still downloads runtime dependencies.

Expand **Getting started** in the official plugin details for connection steps. The UI follows DSH's language setting, with Chinese, English and Russian dictionaries and no separate switch. Russian must be offered by a DSH language pack.

> **Use the full address.** The npm package named `dsh-ssh-remote` belongs to another project. Desktop and Web have separate profiles and need separate installation.

### CLI / Web: one install command

~~~sh
dsh plugin --profile web add 'https://github.com/CrazyShout/dsh-ssh-remote/releases/download/v0.16.0/dsh-ssh-remote-0.16.0.tgz'
~~~

Restart `dsh web` afterwards; stop an existing server with Ctrl-C in its terminal first. **For Desktop, use the application's own Plugins page.**

<details>
<summary>Alternative sources and the install dialog</summary>

![A pinned release URL in the official plugin installer](docs/images/install.png)

Fixed Git tag (requires local Git):

~~~sh
dsh plugin --profile web add 'github:CrazyShout/dsh-ssh-remote#v0.16.0'
~~~

You can also download the release `.tgz` and enter its absolute path in Plugins. Verify downloads with `SHA256SUMS`. Review dependency-script prompts in the official installer, without globally allowing unknown scripts. Version 0.11.0 removed the `ssh2` / `cpu-features` native-build dependencies.

</details>

## Your everyday workflow

![Actual Web interface: the SSH remote workbench](docs/images/remote-tools.png)

| Task | Entry point |
| --- | --- |
| Browse and preview files | Native **Workspace files / 工作区文件** |
| Edit and save text | File-tab menu **编辑远程文本**, or **编辑** in quick open |
| Find and reference code | **SSH · host → 快速打开**, or native `@` |
| Run commands | Native **New terminal / 新建终端** |
| See cwd, exit status and context | Terminal-tab menu **查看 SSH 终端状态** |
| Access TensorBoard, Jupyter or a dev website | **远程工作台 → 端口转发** |
| Upload/download files and folders | **远程工作台 → 文件传输** |
| Search, switch or create a Git branch | **Switch branch** in a blank SSH session (requires Forge) |
| Use remote skills | Native `/` skill menu in a remote Session |

The **SSH · host** badge opens the unified workbench; blank Sessions show it above the composer. Local Sessions retain their original file and terminal behavior.

With Forge enabled, **Switch branch** appears in blank SSH sessions alongside the official worktree control. Local sessions are unchanged. Searching lists names without writing refs. Selecting a remote head fetches only that head and creates a same-named local tracking branch. After switching, the control runs `git pull --ff-only` for the selected branch. Branches without an upstream are skipped; network, conflict or divergence failures are reported without forcing an update. A new branch can also be created from the current `HEAD`. Writes use the Session's sandbox, execution directory and Agent maintenance. Read-only Sessions, started turns and busy Agents are refused; the control never runs `reset`, forced checkout or an automatic stash. The existing New worktree flow is preserved.

Connection dots: green = SSH/helper connected; amber = connecting or limited; hollow gray = disconnected or unknown; red = connection error. Hover or keyboard-focus for the full path and explanation. Green does not certify every remote feature.

## New to SSH?

Install DSH using the [official instructions](https://github.com/deepseek-ai/deepseek-harness), then configure a concrete local OpenSSH alias:

~~~sshconfig
Host devbox
  HostName your-server.example.com
  User your-user
~~~

Run `ssh devbox`, verify the host fingerprint on first login, then `exit`. The plugin uses non-interactive authentication, so also check:

~~~sh
ssh -o BatchMode=yes devbox true
~~~

Follow the three installation steps above and run `pwd` in a native terminal to verify the remote directory. No model message is needed. The first connection deploys the matching Python helper. For host diagnostics open **Settings → Plugins (or Built-in plugins) → SSH connections**. On DSH 0.3.0-rc.4 and 0.4.0-rc.1 / rc.2 use **Plugins → SSH connections** in the sidebar. Keep custom `Port`, `IdentityFile` and `ProxyJump` settings in OpenSSH, without duplicating them in the plugin.

**Trouble connecting?** Choose **Diagnostics** on that host to see its remote OS and sandbox. Disconnecting hides stale search and journal information. Leave the default 4,096 entries unless the [operation journal fills up](docs/TROUBLESHOOTING.md). Saving the limit reconnects this host, so save work and pause transfers first.

## Requirements and limits

Compatibility coverage: **0.2.0-rc.2 / 0.2.1-rc.2 / 0.2.1-rc.3 / 0.2.2-rc.1 / 0.2.2-rc.2 / 0.2.2-rc.3 / 0.3.0-rc.4 / 0.4.0-rc.1 / 0.4.0-rc.2**. See each Release's acceptance record; the plugin does not switch your DSH update channel.

| Purpose | Requirement |
| --- | --- |
| Desktop | Official DSH Desktop, with its bundled Node and package manager |
| CLI / Web | `dsh` and `pnpm` on PATH. The 0.2 matrix uses Node 22/24. DSH 0.3.0-rc.4 and 0.4.0-rc.1 / rc.2 require Node 24.x (at least 24.22.3) or 26.13.1 and newer |
| Basic remote connection | Local OpenSSH and non-interactive authentication; remote Python 3.8+ |
| Search and `@` completion | Remote ripgrep; Git workspace discovery also needs Git |
| Restricted model commands | Remote Linux and working bubblewrap with `--bind-fd` (upstream 0.10.0+ or a distribution backport); not required for browsing or human terminals |
| Remote `run_code` / PTC | Remote Node 22.13+ with `stripTypeScriptTypes`; restricted execution still requires bubblewrap. Desktop's bundled Node does not install Node on the remote host |

- Editing: complete UTF-8 files, **256 KiB** maximum. Save drafts before restarting.
- Transfers: **1 TiB per file/batch**; small real samples and simulated boundaries tested, not TB-scale throughput. Restart recovery requires source/destination reauthorization.
- Forwarding: currently validated on macOS / Linux hosts. Windows has no full Desktop/SSH acceptance.
- Skills: project and user `.dsh/skills` / `.agents/skills` by default, without following symlinks or automatically running scripts.
- DSH's Finder / local-application actions remain local; use preview and remote editing for SSH files.

See the [technical reference](docs/TECHNICAL.md) for detailed boundaries. Old SFTP/plugin-host configurations have a [migration guide](docs/MIGRATION-0.11.md). Existing OpenSSH aliases need no migration; upgrades never automatically rewrite SSH configuration.

**DSH 0.4:** Remote `patchText`, `deleteFile` and `moveFile` are not supported. The plugin rejects these calls rather than modifying local files. Use the remote editor for text changes or the remote terminal for moves and deletions.

## Update, roll back and remove

**In-app updates:** open **Plugins → dsh-ssh-remote → 检查更新 (Check for updates)**. Select **更新到… → 确认更新** to install a newer stable release without visiting this repository or copying another link. Automatic checks run every six hours while the page is visible; switch them off on the same page without losing manual checks. A new-version notice appears once and never starts installation by itself.

After a failed check, visible automatic checks resume in about five minutes. Expand troubleshooting for the failed stage and sanitized error code. No proxy switch, certificate bypass or repeated installation is performed.

Package installation uses DSH's official service, including dependency approvals and compatibility checks. Installed and running versions are shown separately. Save drafts and pause transfers first: **reloading the SSH plugin may end its terminals and port forwards. It never automatically restarts DSH.** If a response is lost, choose **重新确认结果** to reconcile the result instead of automatically reinstalling.

Check for updates also refreshes local installation facts. When the old request is no longer active in this DSH host and the current version has been read again, **Dismiss this notice** clears only the notice, not an installation. A new update still needs your confirmation. Short diagnostics and the official log path are available in Details; full logs are not stored in browser recovery records.

Source `link:` / local-directory installs show version information only and must be synchronized with Git; archives never replace them automatically. Version 0.11.2 and earlier need one manual installation of the current release to gain this feature. [Releases](https://github.com/CrazyShout/dsh-ssh-remote/releases) remain available for manual selection. If DSH refuses to replace a source directly, follow its plugin-page guidance; this feature does not remove the old package first. Web CLI users can still repeat `add` in the same profile.

**Rollback:** On a compatible DSH 0.2 or 0.3.0-rc.4 installation, use the 0.15.0 archive below. **Do not install 0.15.0 on DSH 0.4.** It lacks the new workspace APIs and the session attachment fix.

~~~sh
dsh plugin --profile web add 'https://github.com/CrazyShout/dsh-ssh-remote/releases/download/v0.15.0/dsh-ssh-remote-0.15.0.tgz'
~~~

Restart when requested; migrated OpenSSH settings remain. **Version 0.13.0 and earlier lack this release's control-connection authentication fix. Rollback is for isolated diagnostics, not a security-equivalent long-term alternative.**

**Disable / remove:** use the application's Plugins page. For Web, you can also stop the server and run:

~~~sh
dsh plugin --profile web remove dsh-ssh-remote
~~~

Removal does not delete remote projects, local conversations or SSH configuration. Remote workspaces need the plugin to work; reinstalling reuses saved mappings.

## Help and development

[Troubleshooting](docs/TROUBLESHOOTING.md) · [Report an issue](https://github.com/CrazyShout/dsh-ssh-remote/issues) · [Technical reference](docs/TECHNICAL.md) · [Roadmap](docs/ROADMAP.md) · [Release procedure](docs/RELEASING.md) · [Changelog](CHANGELOG.md)

Include plugin / DSH versions, Desktop or Web, installation source and the first actual error. Do not include credentials.

## License

CrazyShout's original work is source-available under [MITNC-1.0 (No Claude)](LICENSE). Section 2 defines the exclusion for Anthropic and related parties. Other users may use the software commercially under these terms. [Existing MIT contributions](docs/CONTRIBUTOR-LICENSE.md) by other authors and earlier releases retain their original terms.
