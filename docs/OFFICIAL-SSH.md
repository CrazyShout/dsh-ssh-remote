# 官方 SSH Environment：试用、迁移与回退 / Trial, migration and rollback

2026-12-08：基于 [DSH 0.2.3-alpha.4](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.2.3-alpha.4) 的[官方界面文档](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.3-alpha.4/packages/experimental/client-ui-environment/README.md)和[SSH 提供方说明](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.3-alpha.4/packages/experimental/environment-ssh/README.md)。不是对未来版本的兼容承诺。

官方 **Environment** 可以在新会话中选择 SSH 主机与远端目录，让支持该环境的工具运行在 SSH 主机，并沿用沙箱策略。它默认关闭。在这个版本，文件树、手动打开的终端和差异视图仍使用本机项目。也尚未验证有接管本插件端口转发、可续传文件传输或旧工作区映射的官方迁移路径。要用整套远程工作区的用户请先保留本插件与已验证版本。

1. 先保存文件、完成传输，并停止仍在使用的终端和转发；不要直接卸载或删除目录。退出对应的 DSH 实例后备份其数据目录（通常是 `~/.dsh`，以实际 `DSH_HOME` 为准），包括会话、profile 和 `ssh-workspace-anchors.json`。备份可能含敏感内容，不要提交到 Git 或公开上传。保留原始远端目录和 SSH 配置。
2. 在独立数据目录／配置中使用支持 Environment 的 DSH，不同时加载本插件。启用实验性 **Environment**，从新会话选择正确的 SSH alias 和实际远端目录。按当前官方说明检查远端 Node 版本、主机指纹；首次运行可能部署官方 daemon 和搜索依赖。
3. 在临时目录确认 Agent 的文件、搜索与 Shell 在正确主机、正确目录、预期权限下运行。手动文件面板、PTY、传输、端口及历史续聊必须单独验证；不要用本机面板操作远端路径。没有经过验证的自动导入，旧会话保留给旧配置使用。
4. 需要回退时关掉试用实例，切回原数据目录、原 DSH 版本和 [0.14.0 安装包](https://github.com/CrazyShout/dsh-ssh-remote/releases/tag/v0.14.0)。不要把 alpha 写过的会话记录覆盖进旧数据。保留原锚点映射、SSH 配置和远端仓库，不需要手动删除共享 helper 或它的缓存。

## English

As documented for 0.2.3-alpha.4, the opt-in official Environment selects the host and directory for supported agent tools in a new session. The file tree, interactive terminals and diffs still refer to the local project. We have not verified a migration for existing workspace mappings, session history, resumable transfers or port forwards. The repository is not archived.

Finish writes and transfers before changing configurations. Quit the relevant instance, back up its actual DSH data directory privately (including sessions, profiles and `ssh-workspace-anchors.json`), and keep the original SSH configuration and remote checkout. Trial the official feature with separate DSH data and without this plugin. Verify the host key, remote runtime, real directory and sandbox, then test with disposable files. Do not assume a local UI panel points to the SSH target. For rollback, close the trial and reopen the original configuration with its previously working DSH and pinned plugin release. Do not overwrite old history with alpha logs or delete shared helpers for rollback.
