# Changelog

本项目的版本变更记录，格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [Unreleased]

## [0.2.3] - 2026-12-25

### Fixed

- 在聚焦的本地 OpenCode 全屏终端内，`Ctrl+V`（macOS 为 `Cmd+V`）交给 TUI 处理，支持粘贴截图和文字
- 支持从 Windows 资源管理器复制一张或多张本地图片并粘贴为附件，保留含空格及中文的路径，不自动发送
- 新增 `ocv2.nativePaste` 开关。关闭后恢复默认粘贴，切换终端或窗口失焦时取消尚未完成的粘贴

## [0.2.2] - 2026-10-20

### Changed

- 插件新建的 OpenCode 终端默认隐藏会话标签栏，保留历史会话，可通过 `/sessions` 查找
- 新增 `ocv2.hideSessionTabs` 设置，关闭后新建终端跟随 OpenCode 自身配置；已有终端需重新创建才能应用变化
- 使用终端环境传入标签开关，保留其他内联 JSON 配置，不修改全局配置文件或会话数据；无法合并时提示并取消创建终端
- 补充中英文设置、使用说明与默认隐藏、关闭开关、环境合并和终端复用的冒烟测试

## [0.2.1] - 2026-10-13

### Changed

- 扩展列表图标改为 OpenCode 标志，编辑器标题栏与新建终端同步使用适配浅色／深色主题的标志
- 补充图标来源、许可与已有终端需要新建才能更新图标的说明

## [0.2.0] - 2026-10-13

### Added

- 资源管理器右键与命令面板批量添加文件引用，支持多选、去重和含空格路径；无效文件使整批取消
- 诊断快速修复及当前文件错误／警告多选，生成带文件、行号、来源和编号的可编辑草稿
- 选区提示词模板：解释代码、检查问题、生成测试、重构建议，加入前可编辑
- 新功能只写入原有终端，不自动提交；取消弹窗或原终端关闭时不发送
- 中英文命令、提示、模板文案与对应冒烟测试

### Fixed

- 选区在下一行第 0 列结束时，不再把该行计入引用
- 运行时提示根据 VS Code 界面语言选择中文或英文兜底
- 诊断换行合并为单行；拒绝带控制字符的路径与编辑后的草稿

## [0.1.0] - 2026-09-21

首个版本。

### Added

- 三个命令：`Open opencode`（复用或新建名为 `opencode` 的终端并启动 v2 TUI）、`Open opencode in new tab`（总是新建）、`Add file reference to opencode`（把当前文件/选区引用注入已运行的终端）
- 键位 `Ctrl+Esc` / `Ctrl+Shift+Esc` / `Ctrl+Alt+K`，`mac` 平台分别覆盖为 `Cmd+Esc` / `Cmd+Shift+Esc` / `Cmd+Alt+K`
- 编辑器标题栏按钮
- 设置项 `ocv2.binary`、`ocv2.terminalName`、`ocv2.injectOnLaunch`
- 启动时设置 `OPENCODE_CALLER=vscode`
- 零依赖冒烟测试 `test/smoke.js`（伪造 `vscode` 模块，9 条断言）

### Notes

- 只走终端通道：不调用 opencode 的 HTTP 接口、不解析 stdout、不探测版本，因此不受 CLI 接口变更影响
- 终端复用依据名字 `opencode`；需要隔离时改 `ocv2.terminalName`

[Unreleased]: https://github.com/ThinkDonk/vscode-opencode-v2/compare/v0.2.3...HEAD
[0.2.3]: https://github.com/ThinkDonk/vscode-opencode-v2/compare/v0.2.2...v0.2.3
[0.2.2]: https://github.com/ThinkDonk/vscode-opencode-v2/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/ThinkDonk/vscode-opencode-v2/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/ThinkDonk/vscode-opencode-v2/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/ThinkDonk/vscode-opencode-v2/releases/tag/v0.1.0
