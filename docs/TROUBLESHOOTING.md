# 安装与连接排错 / Troubleshooting

[中文快速开始](../README.md) · [English quick start](../README.en.md)

## 找不到 SSH 入口 / Missing SSH controls

- DSH 0.2：**设置 → 插件（或内置插件）→ SSH 连接**。DSH 0.3.0-rc.4 和 0.4.0-rc.1 / rc.2：左侧 **插件 → SSH 连接**。这两个位置对应同一块面板，不需要另装官方 Host。
- 0.14.0 发布包依赖旧设置页签。在 0.3.0-rc.4 上即使能安装，添加工作区时也可能只有本机目录。请保持原工作区数据，升级到 0.16.0；安装后核实当前 profile 已启用插件、运行版本已更新。请勿靠放宽兼容检查或删除工作区解决。

DSH 0.2: **Settings → Plugins (or Built-in plugins) → SSH connections**. DSH 0.3.0-rc.4 and 0.4.0-rc.1 / rc.2: **Plugins → SSH connections** in the sidebar. The 0.14.0 archive needs the old settings tab and may install without showing the SSH picker on 0.3. Upgrade to 0.16.0 and verify the active profile and running version. Do not remove existing workspaces or bypass compatibility checks.

## 重新添加后无法新建会话 / Cannot attach a session after re-adding a workspace

遇到 `workspace-attach-failed`，且详情提到本机找不到远端目录时，不要删除项目、映射或会话文件。使用包含 [#47](https://github.com/CrazyShout/dsh-ssh-remote/issues/47) 修复的 0.16.0 或更新版本，重启 DSH，直接在原工作区新建会话。此修复不重写旧会话。若仍失败，请提供 DSH、插件版本及脱敏后的报错。

If `workspace-attach-failed` mentions a remote directory missing locally, keep the project, mappings and sessions. Restart DSH with 0.16.0 or later (#47) and create a session in the existing workspace. Old session records are not rewritten. If it persists, report both versions and the redacted error.

## 工作区重名 / Conflicting workspace names

从 0.13.8 起，相同主机上的同名目录会先尝试添加父目录；仍重名时使用完整路径，例如 `/ · host` 和 `/root · host`。已成功采用的候选名称会保留，重复打开不自动缩短。只改变显示名称，不更改远端路径、工作区身份或会话。

关闭目录选择窗口后，不再发起后续命名请求。已经发送的请求仍可能完成，插件不会声称已撤销，也不会删除已创建的工作区。如果全部候选名已被其他工作区占用，会显示错误；可从官方工作区菜单调整冲突的显示名称后重试。超时或其他错误不会触发换名重试。

English: 0.13.8 tries parent-qualified names and then a literal full path for conflicting SSH workspaces. Existing candidate names stay stable. Closing/replacing the flow stops additional rename requests, not mutations already sent. Exhausted names, timeout/unknown outcomes and unrelated errors remain visible; no directory/session deletion or automatic rollback occurs.

## Git 查询暂时冷却 / Git probe cooldown

从 0.13.7 起，`REMOTE_GIT_PROBE_COOLDOWN` 表示同一个远端工作区、同一条只读 Git 查询及环境刚刚发生了可执行程序/SSH 类失败。这不是整台主机断线，也不会停止终端或拦住其他项目。等待约 2 秒后刷新；一次只放行一条恢复查询。若提示恢复查询仍在运行，等待该查询完成或按原功能取消，不会后台自动重试。

从插件连接设置重新连接成功后立即清除冷却；普通心跳不等于 Git 已修复。更改查询或明确传入的环境不会沿用旧失败。请查看首次错误来修复真实原因；冷却不替代缺失的 Git、SSH 或沙箱依赖。

English: the cache is limited to identical read-only probes in one workspace/environment. It clears on helper reconnection, or admits one recovery query after 2 seconds. It does not auto-retry, mark the whole host offline, stop terminals, or throttle writes. A still-running recovery query retains its own DSH cancellation/lifecycle. Inspect the original failure; throttling does not fix missing dependencies.

## 操作日志达到上限 / Operation journal is full

0.15.0 起可调整容量。旧版用户可先暂停同一主机上的写入，等待记录过期（至少 10 分钟，取决于会话保留时间）。需要立即清空时，先保存工作、暂停传输，再明确断开并重新连接；不要重复提交结果未知的写操作。

These settings are available from 0.15.0. On older builds, pause writes to this host and let receipts expire (at least 10 minutes, depending on session retention). For an immediate reset, save work and pause transfers before disconnecting and reconnecting. Do not resubmit writes whose outcome is unknown.

如果远端工具报 `E_RESOURCE_LIMIT: operation journal is full`，在 **SSH 连接** 面板展开对应主机的“连接详情”，把 **Helper 操作日志上限** 调到所需值并保存。默认 4096，允许 1024–32768；增大容量会增加远端 helper 的内存占用。应用该值会断开并重连这个 SSH alias，影响所有共享此 helper 的会话、终端和转发。

保存后应同时看到“配置值”和握手后的“实际生效”相同。若实际生效值仍小于配置值（旧 helper 通常为 4096），说明远端 helper 尚未更新；升级插件并重新连接该主机。不要用“重试”代替“保存并重连”，重试会恢复旧 journal；也不要只等待而不停止同一 alias 上的其他写操作，因为共享 journal 会被其他会话继续填充。

If the remote tool reports `E_RESOURCE_LIMIT: operation journal is full`, open **SSH connections**, expand **Connection details** for that host, change **Helper operation journal limit**, and save. The default is 4096, with a hard range of 1024–32768. Higher values use more remote helper memory. Applying the value disconnects and reconnects that SSH alias for every session, terminal and forward sharing the helper. The effective value must match the configured value after handshake. An effective value below the configured value, usually 4096 for an old helper, means the remote helper is still old.

## 分支切换或远端搜索失败 / Branch switch or remote search fails

“切换分支”只在 **已映射的 SSH 工作区、DSH Forge 已启用、会话尚未开始首轮、当前目录是可写的 Git checkout** 时出现。已有对话不会显示该控件，这是 Forge 的会话边界，不是连接失败。

菜单打开时只读取并显示本地分支；输入搜索词后才会对 `origin`（其次 `upstream`，再按名称）执行 `git ls-remote`，搜索不写入 refs；选定远端分支后才 fetch 该 head。HTTPS/SSH 认证、主机不可达或远端拒绝 fetch 会显示在菜单内，本地分支仍可使用。选择远端分支会创建同名本地跟踪分支；同名本地分支已存在时不会覆盖。

切换完成后会自动对所选分支执行 `git pull --ff-only`。没有配置 upstream 的分支会跳过自动更新；网络失败、未提交修改冲突或本地/远端已分叉时，只显示更新失败原因，不会 reset、merge、rebase 或 stash。只读会话、Agent 忙或首轮已开始时不会执行写操作。受限命令失败时，还需确认远端 Git 和 bubblewrap 可用。

English: opening the control reads local branches only. A search query then runs `git ls-remote` against `origin`, then `upstream` and other remotes, listing names without updating refs; only the selected head is fetched upon switching. Authentication, reachability and fetch errors are shown without hiding local branches. A remote selection creates a same-named local tracking branch and never overwrites an existing local branch. After switching, an upstream branch is updated with `git pull --ff-only`; missing upstreams are skipped, while network, dirty-worktree or divergent failures are reported without reset, merge, rebase, stash or forced checkout.

## Windows 远程 Git 面板报 127 / Windows Git path sent to Linux

#49 / #50：如果 SSH 文件和终端正常，但 Git 面板报 `git rev-parse failed (127)`，并包含本机 `git.EXE` 或 `DeepSeek Harness.exe` 路径，请升级到 0.13.6。新版将 Windows 可执行路径映射为远端命令，并把已知的 Windows ACL 包装转换为远端受限执行；不会仅剥掉包装后无保护地运行。

远端仍需 Git；受限模式还需 Linux 与可用的 bubblewrap。不存在本机执行或自动提升为完全权限的回退。自定义/开发态 runner 或未知包装参数会明确拒绝，不能靠忽略参数来兼容。POSIX 路径（包括 `/opt/tool.exe`）保持原样；本补丁不承诺转换所有本机平台的自定义启动器。

English: 0.13.6 fixes Windows Git/ACL runner paths reaching a Linux SSH workspace. It preserves the selected restricted policy and fails closed for unknown wrapper options, missing bwrap or mismatched SSH roots. Remote Git is still required; POSIX paths are not normalized by filename extension. This targets the published Windows ACL runner, not arbitrary custom launchers or every Host platform.

## 已安装 bubblewrap，仍报 E_SANDBOX_UNAVAILABLE / Installed bwrap is not enough

受限命令的探测不仅检查 `bwrap --version`，还实际执行 `--bind-fd`、PID namespace 和私有 `/tmp` 挂载。上游 [0.9.0](https://github.com/containers/bubblewrap/releases/tag/v0.9.0) 没有 `--bind-fd`；它在 [0.10.0](https://github.com/containers/bubblewrap/releases/tag/v0.10.0) 加入，并回补到 [0.6.3](https://github.com/containers/bubblewrap/releases/tag/v0.6.3) 及部分发行版。因此不能只按版本号判断。

先在同一个 SSH 主机检查（把 `devbox` 换成你的 alias）：

```sh
ssh devbox 'uname -s; command -v bwrap; bwrap --version; bwrap --help | grep -- --bind-fd'
```

- 没有 `--bind-fd`：更新远端发行版的 bubblewrap，使其提供该能力。插件不会自动安装软件或放开权限。
- 已有该参数：保留插件诊断中的失败阶段及退出码，检查远端 namespace / 挂载策略；简单的 `--ro-bind / / /bin/true` 成功并不能证明完整探测通过。
- 诊断里的 `assetPath` 是 DSH 所在机器上的安装源，看到 Mac 路径不表示命令在 Mac 上运行。helper 通过 SSH 在远端运行，代码位于 `~/.local/share/dsh-remote-helper/releases/<sha256>/helper.py`。0.15.0 起，已连接主机的“诊断”里显示握手报告的远端系统与架构（`remotePlatform`）；旧版没有这个字段。
- 查看 `capabilities.process.sandbox`：`bwrap` 表示远端探测通过，`none` 表示本次探测没有可用的受限沙箱。这不是对每条命令的成功保证；注意区分 SSH 连通与具体命令是否获准。
- 探测结果按 helper daemon 缓存。更新 bubblewrap 后，先保存工作、停止该连接的任务再断开；等旧 helper 的空闲保留期结束后重新连接，或使用含新 helper 哈希的插件版本。仅刷新页面不保证重做探测。不要清空其他任务的 helper 目录，也不要改成 full-access 来冒充修复。

The diagnostics field `assetPath` is the installer source on the DSH host. A Mac path does not locate the running helper. Version 0.15.0 shows the connected helper's reported system and architecture (`remotePlatform`). In `capabilities.process.sandbox`, `bwrap` means the remote probe passed; `none` means no supported sandbox was available. Neither establishes that a particular command will succeed.

English: the sandbox probe executes `--bind-fd`, PID namespaces and private `/tmp` mounts, not just a version check. Upstream 0.9.0 lacks FD binds; 0.10.0 introduces them and older distribution packages may backport them. Check the actual help output on the SSH host. If the option exists, investigate the reported probe exit/timeout and the host namespace/mount policy. The helper runs remotely under `~/.local/share/dsh-remote-helper`, not on the Mac or under `~/.dsh-workspace`. Probe results are cached for the daemon lifetime; after changing bwrap, stop this connection's work and let its disconnected daemon expire before reconnecting (or use a plugin with a new helper hash). A page refresh is not a fresh probe. Restricted execution stays fail-closed.

## 子代理搜索报 ripgrep provider failure / Child search loses SSH routing

[Issue #42](https://github.com/CrazyShout/dsh-ssh-remote/issues/42)：DSH 0.2.2-rc.1 + 插件 0.13.3 创建子代理时，官方工作目录服务将 SSH 占位目录规范化成不带主机身份的 POSIX 路径。后续 glob/grep 可能把该目录当成本机路径；这不代表远端缺少 rg。

升级到 0.13.4 并按安装结果重载后，目录仍通过官方服务验证和记录，但保留可路由的 SSH 身份。已有子会话若保留了原工作区映射，下一次目录检查会恢复路由；不必删会话、改 SSH 端口或重新安装 rg。缺少原映射的日志不能靠路径猜测主机，应从对应 SSH 工作区新建会话。

English: 0.13.4 adapts the official working-directory service so child initialization and `cd` retain SSH identity. Existing POSIX-only cwd state is repaired through the public setter when the original Session workspace still has its mapping. No host is guessed from a bare path, and local Sessions remain local. This does not require reinstalling ripgrep or changing SSH configuration.

## 与 DSH-better-sidebar 同时使用 / Using DSH-better-sidebar

[Issue #40](https://github.com/CrazyShout/dsh-ssh-remote/issues/40)：第三方文件树可能只显示空目录，代码文件也可能打不开。

已核对 `dsh-better-sidebar 0.28.2` 的发布包：它接管 `files` 页签和代码文件的预览，但文件树与编辑器直接读取本机 `node:fs`，不经过 DSH 的 `workspaceFiles` / `fs` 服务。SSH 工作区的本机目录只是占位目录，不是远程文件的镜像，所以这种读取方式看不到远端内容。**当前不能宣称两个插件的文件管理功能完全兼容。**

[0.35.1 的请求分发](https://github.com/omdsh-dev/DSH-better-sidebar/blob/v0.35.1/src/host/routes/api-dispatch.ts#L165) 仍调用[本机目录读取](https://github.com/omdsh-dev/DSH-better-sidebar/blob/v0.35.1/src/host/fs/fs-tree.ts#L169)。这和 SSH 能否连上是两个不同的问题。

临时处理：在 **设置 → 侧边卡片 → 标签页** 关闭 **文件 / Files**（内部标识 `editor`）。不必关闭其他页签；请勿与“文件预览”开关混淆。其公开实现会同时让出文件树和编辑器，恢复 DSH 自带的文件树、只读预览；这会影响该插件在本地工作区的文件管理功能，不只是 SSH 会话。请先保存它的编辑草稿，再改设置；不要直接编辑或覆盖整份插件配置。

0.13.4 已让“远程工作台 → 快速打开”的预览明确选择官方 `text` 类型，防止被只支持本机路径的第三方编辑器抢走；显式“编辑”仍使用 SSH 编辑器。**这没有把 better-sidebar 的文件树改成远程文件树。** 在对方提供远程文件服务接口之前，不要用其文件页向 SSH 占位目录上传、重命名或删除文件来操作远端。

English: better-sidebar 0.28.2 replaces the `files` page and code preview but reads Host files through `node:fs`, bypassing the DSH services routed over SSH. An SSH anchor is not a local mirror. Save drafts, then turn off **Settings → Side card → Tabs → Files** (`editor`), not the File viewers switch. This restores the DSH file tree and preview. Other tabs can stay enabled, but local file management by better-sidebar is also disabled. [better-sidebar 0.35.1 still reads directories locally](https://github.com/omdsh-dev/DSH-better-sidebar/blob/v0.35.1/src/host/fs/fs-tree.ts#L169). SSH Remote 0.13.4 explicitly selects the native `text` preview from remote quick-open, retaining the SSH editor for explicit edits. It does not provide a remote backend for the third-party file tree. Full coexistence remains open in #40.

## 远程 run_code 与控制连接 / Remote PTC and control transport

0.13.1 修复旧版将本机 Node、bootstrap 和 sandbox runner 路径发送到远端、并丢失独立控制通道的问题（#35）。保持官方 PTC provider，无需改成其他执行器。远端仍需要可用的 Node：

```sh
ssh devbox 'sh -lc "command -v node; node --version"'
```

若报 `E_NODE_RUNTIME_UNSUPPORTED`，登录 PATH 选中的 Node 没有 `stripTypeScriptTypes`（例如系统 Node 12 与 NVM Node 24 并存）。请让远端登录环境选择受支持 Node，或在远程专用 profile 中显式配置官方 PTC launch；不要把本机绝对路径当作远端路径。插件不会自动安装 Node 或修改 PATH。`E_SANDBOX_UNAVAILABLE` 需修复远端 bubblewrap，不应通过自动提升权限绕过。

升级会产生新的 helper 内容哈希。保存工作后重载并重连；旧 daemon 不会被强制结束，也不会原地获得认证修复（#36）。认证错误应检查当前包/连接是否匹配，不删除凭据、关闭校验或清空所有 helper 目录来“修复”。

English: use the official PTC provider with remote Node supporting TypeScript
stripping. A bundled Desktop Node is not a remote runtime. A stale login PATH can
select an older system Node despite a newer NVM installation. Correct that
environment or use an explicit official launch configuration in a remote-only
profile. No automatic installation, local execution or full-access fallback is
performed. Reload/reconnect after upgrading; existing old daemons are not patched
in place. Authentication errors must not be worked around by disabling checks or
deleting control credentials. The security boundary excludes unrestricted
programs already running as the same Unix account.

## 0.11.1：fish、目录路径与远程技能

- fish/tcsh 主机在 helper 安装时报引号语法错误：升级到 0.11.1 后重试，无需更改登录 shell。仍需要远端 PATH 中的 Python 3.8+。fish 的命令状态 hook 不在本次范围，原生终端仍可使用。
- 路径输入停顿 300 ms 后自动导航，Enter / 前往可立即提交。输入法组词时不导航；失败保留原列表，修改或刷新后重试。尚未确认的输入不能用“打开此文件夹”误提交旧目录。
- 远程会话原生 `/` 菜单现在发现远端项目 `.dsh/skills`、`.agents/skills`（最近 Git 根目录；无 Git 时为当前工作区），以及远端用户 `~/.dsh/skills`、`~/.agents/skills`。`~/.dsh/skills/.system` 排除。支持目录包 `name/SKILL.md` 与平铺 `.md`，必须包含有效的 YAML `name` 和 `description`。
- 保留 DSH 的 `disable-model-invocation` / `user-invocable` 开关。远端同类别同名技能优先；未被覆盖的本机与内置技能保留。原始内容不复制到本机；路径和相对资源指向该远程会话，不自动运行 skill 脚本。
- 正文按需重新读取，目录缓存最多 60 秒；通过插件保存/上传后会失效。外部编辑后等缓存过期再打开菜单。没有远程文件 watcher 或 SSH 轮询。
- 单个技能最多 256 KiB；一次发现最多 1000 个候选文件、8 MiB 内容，最多四路读取。权限不足、超限会记录 `remote skills` 诊断并返回“不完整”，不会声称目录确实为空。单个格式错误文件被忽略，其他技能继续发现。
- 目前不跟随符号链接，不自动发现自定义远端 `DSH_HOME` / `DSH_AGENTS_HOME` 或其他技能目录。Windows 路径/注册表回归不等于完整 Windows Desktop/SSH 验收。

English: 0.11.1 fixes fish/tcsh script transport and debounces directory navigation. Remote skills use DSH's public provider, the four default project/user roots, native invocation flags and remote resource paths. Catalogs expire within 60 seconds without SSH polling; limits are 256 KiB per skill and 1000 files / 8 MiB per scan, with at most four reads. Permission/budget failures are incomplete observations. Symlinks and custom remote home overrides are not followed; full Windows Desktop acceptance remains outside the targeted Windows regression.

## 先确定问题发生在哪一步

| 现象 | 下一步 |
| --- | --- |
| 下载失败、GitHub 不通 | 从 Release 下载 .tgz 后用其绝对路径安装；仍需联网获取运行依赖。 |
| 安装器要求依赖构建确认 | 先检查显示的包名。官方界面支持确认并重试；不想构建可选原生模块时按下方精确禁用。 |
| 安装成功但没有 SSH 入口 | 确认安装在正在使用的 Web/Desktop profile、已启用，并完整重启对应 DSH。 |
| 主机未出现在添加工作区中 | 在本机 OpenSSH 配置中添加具体 Host alias；只有通配符的 Host 不是可选择的主机。 |
| Permission denied、密码或 MFA 提示 | 先在终端完成 SSH 身份认证；后台连接使用 BatchMode=yes，不能回答交互提示。 |
| 主机指纹不匹配 | 在终端核对远端主机身份，按自己的 SSH 策略处理；不要关闭主机校验。 |
| 缺少 Python | 在远端安装 Python 3.8+，让 SSH 登录环境能找到它，然后重试连接。 |
| 文件能预览，但搜索不可用 | 远端安装 rg；Git 工作区索引还需要 Git。在相同登录环境检查 PATH。 |
| 受限模式无法运行命令 | 需要 Linux 与可用的 bubblewrap；这不影响基础文件浏览和人工终端。 |
| 历史加载提示 v0 或 unknown message source | 属于 DSH 历史格式兼容问题，重新安装 SSH 插件不会迁移历史。 |

高级 SSH 选项仍放在本机配置中，例如 Port、IdentityFile、ProxyJump；不用在插件里重复填一遍。
可先用 `ssh -o BatchMode=yes devbox true` 检查后台认证是否可用。

## 旧 DSH 与安装失败排查

仍需保留 DSH `0.1.x` 时，先保留原有可用组合。插件 `0.3.1` 是旧版候选，其声明范围为
`>=0.1.1-rc.2 <0.2.0`；这不等于每个 `0.1.x` 版本都已实测。需要试用时应先备份 profile，
并固定提交，不要安装当前主分支：

```sh
dsh plugin --profile web add 'github:CrazyShout/dsh-ssh-remote#1432649a3227b78bc1309100333ec4887bb571e2'
```

安装失败时，从 DSH 输出的 **diagnostics 路径**查看 `pnpm.log` 中的首个实际错误：

- `installation rejected` / `incompatible with dsh`：先解决 DSH 与插件版本不匹配；
  放行构建脚本不能解决 API 不兼容。
- `ERR_PNPM_GIT_DEP_PREPARE_NOT_ALLOWED` 或 `ERR_PNPM_IGNORED_BUILDS`：核对日志明确
  指出的包名和版本，可能是其他依赖。仅在审查那个包的脚本后决定是否精确授权，不要全局放行。
- Git、网络、registry 或权限错误：按对应错误处理；它们不是构建脚本问题。

若实际错误是 `Ignored build scripts: cpu-features@0.0.10, ssh2@1.17.0`，可以在该
profile 的 `pnpm-workspace.yaml` 中**合并**以下设置，然后重试原安装命令（安装包和 Git 均适用）：

```yaml
allowBuilds:
  'cpu-features@0.0.10': false
  'ssh2@1.17.0': false
```

保留原文件的其他字段和其他包的决策，不要重复创建 `allowBuilds` 键或覆盖整个文件。
若 pnpm 自动写入了 `cpu-features: set this to true or false` 和 `ssh2: set this to true or false`，
用上面的两个精确版本条目替换这两条待决项。
默认 Web 路径是 `~/.dsh/profiles/web/pnpm-workspace.yaml`，设置了 `DSH_HOME` 时以
实际 diagnostics 所属 profile 为准。这里的 `false` 是**明确禁用**，不是授权：这两个
版本的脚本只构建可选原生能力，`ssh2` 可以使用 JavaScript/Node crypto 实现，默认
system OpenSSH helper 路径不依赖这些原生模块。此策略已在 pnpm `11.21.0` 与 DSH
`0.2.0-rc.2` 的隔离 profile 验证；不同依赖版本应重新检查，不要照搬版本号。
不建议为此全局关闭脚本检查，也不要把同一 profile 中其他插件所需的构建全部跳过。

**CLI 重试成功但没有入口？** DSH `0.2.0-rc.2` 的 CLI 会保留首次构建被拦截时已下载的依赖，
再次安装可能不自动启用它。打开 DSH 的 **插件** 页面，启用 **dsh-ssh-remote** 组合包，然后重启。
不要通过反复重装或改 SSH 配置来解决这个启用状态问题。

DSH `0.1.7-rc.2` 和 `0.2.0-rc.2` 会在 Git 安装失败后附带通用的
“git-hosted plugins … prepare … allowBuilds” 提示。**仅有这句话不能确定失败原因**，
也不意味着本插件有 `prepare` 脚本。提交 Issue 时，请附上原始安装命令、各组件版本及
首个错误附近的日志；分享前删除 token、凭据和不希望公开的路径。


## English

0.11.0 no longer depends on ssh2/cpu-features. The exact optional-build workaround below applies only when rolling back to 0.10.2. Do not attribute other plugins’ build prompts to this version. Legacy hosts require the [explicit migration](MIGRATION-0.11.md).

Start with the first error, not the last generic hint. Check the running DSH profile and restart after installation. Desktop carries its own runtime; a separate CLI installation does not update it.

- Download: if GitHub is unreachable, download the release .tgz elsewhere and install its absolute local path. Runtime dependencies still require network access.
- Connection: use a concrete OpenSSH Host alias and prepare non-interactive authentication with `ssh -o BatchMode=yes devbox true`.
- Missing Python: install Python 3.8+ on the remote host and verify its login PATH.
- Search: install remote rg, and Git for Git workspace discovery. These are not required to establish the base connection.
- Restricted processes: require Linux and a usable bubblewrap runner. Human terminals retain the SSH account's permissions.
- Old v0 history errors belong to DSH history conversion, not plugin installation.

## 更新检查与远端 Node / Updates and remote Node

- 0.13.3 的“检查更新”同时刷新本机安装与运行版本。安装后激活失败不等于文件没有更新，先看这两个版本和失败详情。
- 上次结果未知时，仍可检查版本。只有官方已找不到那个活动请求、当前版本也已重新读取，才会提供“结束这次提示”。结束提示不取消安装、不回退，也不自动重装。
- 恢复记录损坏或超限会明确提示；先核对版本，按官方插件页处理。不要靠反复点更新掩盖旧错误。详情中的日志路径来自 DSH；完整输出不存入恢复记录。
- In 0.13.3, Check for updates also refreshes installation facts. Dismissing a confirmed orphaned notice only removes local UI state; it never cancels, rolls back or automatically retries an installation. Unreadable records remain visible, and full output stays in the official installer log.

- 更新检查在运行 DSH 的 **Host** 发起，不在浏览器或 SSH 远端发起。展开插件详情中的“更新排错建议”，区分版本元数据、校验清单，以及 `ECONNRESET` / `ENOTFOUND` / 超时 / HTTP 限流；不要通过关闭 TLS 校验解决。
- 自动检查开启时，失败后在页面可见时约五分钟复查，成功后回到六小时间隔；关闭自动检查或隐藏页面不会继续轮询。手动“检查更新”跳过缓存。源码链接只检查，不被安装包覆盖。
- `run_code` 需要远端登录环境中的 Node，Desktop 自带 Node 不能代替。先比较 `ssh devbox 'node --version'` 与 `ssh devbox 'bash -lc "node --version"'`。若 NVM 位于 `.bashrc` 的非交互提前返回之后，DSH 可能仍选中旧系统 Node。由用户选择已安装的新版本，并让其 bin 目录在对应 shell 的非交互 PATH 中可见；插件不自动改 shell 配置。
- Update checks run on the DSH host, not in the browser or on the SSH server. Check the sanitized failure stage/code in plugin details and the host's proxy environment. TLS verification stays enabled. Failed visible automatic checks recover after five minutes; successful checks return to six hours.
- Remote PTC needs Node on the remote login PATH. An NVM setup placed after Bash's noninteractive return may leave that PATH on an old system Node. Select a suitable installed runtime explicitly and check both SSH command and login-shell versions; this is not a reason to reinstall the plugin.

## Older DSH versions and installation failures

If you must keep DSH `0.1.x`, preserve your existing working combination first.
Plugin `0.3.1` is a legacy candidate with declared support for
`>=0.1.1-rc.2 <0.2.0`, not a claim that every `0.1.x` release has been tested.
Back up the profile before trying it and pin the commit instead of installing
the current main branch:

```sh
dsh plugin --profile web add 'github:CrazyShout/dsh-ssh-remote#1432649a3227b78bc1309100333ec4887bb571e2'
```

On failure, open `pnpm.log` at the **diagnostics path printed by DSH** and find
the first actual error:

- `installation rejected` / `incompatible with dsh`: resolve the DSH/plugin
  version mismatch first. Approving build scripts cannot fix API incompatibility.
- `ERR_PNPM_GIT_DEP_PREPARE_NOT_ALLOWED` or `ERR_PNPM_IGNORED_BUILDS`: check the
  exact package and version named in the log; it may be another dependency.
  Review that package's scripts before granting an exact approval, never a
  blanket approval.
- Git, network, registry, or permission errors: address that error rather than
  changing build permissions.

If the actual error is `Ignored build scripts: cpu-features@0.0.10, ssh2@1.17.0`,
**merge** these settings into that profile's `pnpm-workspace.yaml`, then retry
the original install command (tarballs and Git sources both apply):

```yaml
allowBuilds:
  'cpu-features@0.0.10': false
  'ssh2@1.17.0': false
```

Keep unrelated fields and other packages' decisions; do not duplicate the
`allowBuilds` key or replace the whole file. The default Web path is
`~/.dsh/profiles/web/pnpm-workspace.yaml`; with a custom `DSH_HOME`, use the
profile containing the reported diagnostics instead. `false` **denies** these
builds, not approves them. These versions only build optional native features;
`ssh2` can use its JavaScript/Node crypto implementation, and the default system
OpenSSH helper does not depend on these native modules. This policy was tested
in an isolated pnpm `11.21.0` / DSH `0.2.0-rc.2` profile. Reassess other
dependency versions instead of copying version numbers blindly. Do not disable
script checks globally or skip all builds needed by other plugins in the same
profile.

If pnpm wrote `cpu-features: set this to true or false` and `ssh2: set this to true or false`,
replace those two undecided entries with the exact-version entries above.
After a blocked-build CLI retry, DSH `0.2.0-rc.2` may leave the already-downloaded bundle disabled.
Enable **dsh-ssh-remote** on the official **Plugins** page and restart; do not change SSH settings to fix this.

DSH `0.1.7-rc.2` and `0.2.0-rc.2` append a generic “git-hosted plugins …
prepare … allowBuilds” hint after failed Git installs. **That hint alone does
not identify the cause** or prove this plugin has a `prepare` script. When
filing an issue, include the original command, component versions, and the log
around the first error. Redact tokens, credentials, and private paths before
sharing it.
