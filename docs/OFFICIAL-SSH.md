# 官方 SSH：试用、迁移与回退 / Trial, migration and rollback

[DSH 0.3.0-rc.4 官方文档](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.4/packages/experimental/client-ui-exec-host/README.zh.md)将这项功能称为 **主机 / Host**。它让新会话的工具在指定 SSH 主机与目录运行，界面里的文件树、手动终端和差异视图仍指向本机。早期 [0.2.3-alpha.4](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.3-alpha.4/packages/experimental/client-ui-environment/README.md) 称为 **Environment**，配置方式不同。

只需要远程工具执行时，可先单独试用官方 Host。官方方案目前没有已验证的旧工作区映射、历史会话、可续传文件传输或端口转发迁移路径。需要这些能力时，请保留本插件和已验证版本。

1. 先保存文件、完成传输，并停止仍在使用的终端和转发；不要直接卸载或删除目录。退出对应的 DSH 实例后备份其数据目录（通常是 `~/.dsh`，以实际 `DSH_HOME` 为准），包括会话、profile 和 `ssh-workspace-anchors.json`。备份可能含敏感内容，不要提交到 Git 或公开上传。保留原始远端目录和 SSH 配置。
2. 只在独立数据目录中试用，不同时加载本插件。0.3.0-rc.4 默认关闭 Host，插件页没有对应卡片。按上述文档把 `@deepseek-ai/dsh-client-ui-exec-host` 加入**试用 profile** 的 `dsh.profile.bundles`。先核对已信任的主机指纹，再从新会话选择目标和目录。首次读取目录会连接 SSH，受支持平台默认可能安装 Node。
3. 在临时目录确认 Agent 的文件、搜索与 Shell 在正确主机、正确目录、预期权限下运行。手动文件面板、PTY、传输、端口及历史续聊必须单独验证；不要用本机面板操作远端路径。没有经过验证的自动导入，旧会话保留给旧配置使用。
4. 需要回退时关掉试用实例，切回原数据目录、原 DSH 版本和原插件包（例如 DSH 0.2 搭配 [0.14.0](https://github.com/CrazyShout/dsh-ssh-remote/releases/tag/v0.14.0)）。不要用试用实例的会话记录覆盖旧数据。保留原锚点映射、SSH 配置和远端仓库，不需要手动删除共享 helper 或它的缓存。

## English

DSH [0.3.0-rc.4 Host](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.4/packages/experimental/client-ui-exec-host/README.md) runs agent tools on a chosen host and directory. The file tree, interactive terminals and diffs remain local. Host is opt-in, not a plugin card: add `@deepseek-ai/dsh-client-ui-exec-host` to `dsh.profile.bundles` in a **separate trial profile**. Check the host key before browsing; the first directory read connects, and supported targets may get Node installed by default. Older 0.2.3-alpha.4 used Environment. We have not verified migration of workspace mappings, session history, resumable transfers or port forwards.

Finish writes and transfers before changing configurations. Quit the relevant instance, back up its actual DSH data directory privately (including sessions, profiles and `ssh-workspace-anchors.json`), and keep the original SSH configuration and remote checkout. Trial the official feature with separate DSH data and without this plugin. Verify the host key, remote runtime, real directory and sandbox, then test with disposable files. Do not assume a local UI panel points to the SSH target. For rollback, close the trial and reopen the original configuration with its previously working DSH and pinned plugin release. Do not overwrite old history with alpha logs or delete shared helpers for rollback.
