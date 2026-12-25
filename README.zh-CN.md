# OpenCode v2 TUI

[English](README.md) | **简体中文**

<!-- 上传前：把本文件与 package.json 里的 ThinkDonk 替换成你的 GitHub 用户名 -->

[![CI](https://github.com/ThinkDonk/vscode-opencode-v2/actions/workflows/ci.yml/badge.svg)](https://github.com/ThinkDonk/vscode-opencode-v2/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

> 非官方扩展，与 opencode 项目没有隶属或背书关系。

在 VS Code 里运行 [opencode](https://opencode.ai) **v2** 的 TUI，并把当前文件或选区以 `@path#Lx-Ly` 引用注入会话。

## 这是什么

一个面向 **opencode v2** 的 VS Code 扩展。它在 VS Code 里运行 opencode 的终端界面（TUI），并把当前文件或选区以 `@path#Lx-Ly` 引用注入会话。

扩展在集成终端里启动裸 `opencode` 命令，通过终端环境标记调用方并默认隐藏会话标签，用 `terminal.sendText` 发送引用和粘贴按键。没有 HTTP 客户端、不解析 stdout、不探测版本，详见[实现方式](#实现方式)。

对应 `@opencode/cli` 的 v2 版本线，也就是直接运行 `opencode` 就进入 TUI 的那一套。

## 命令与键位

| 命令 | Windows / Linux | macOS |
|------|-----------------|-------|
| Open opencode | `Ctrl+Esc` | `Cmd+Esc` |
| Open opencode in new tab | `Ctrl+Shift+Esc` | `Cmd+Shift+Esc` |
| Add file reference to opencode | `Ctrl+Alt+K` | `Cmd+Alt+K` |
| 粘贴到本地 OpenCode 输入框 | `Ctrl+V` | `Cmd+V` |
| 把选中的文件加入 opencode | 资源管理器右键／命令面板 | 同左 |
| 把错误／警告加入 opencode | 编辑器右键／命令面板／诊断快速修复 | 同左 |
| 为选区使用 opencode 提示词模板 | 编辑器右键／命令面板 | 同左 |

- **Open opencode**：已有名为 `opencode` 的终端就复用它（聚焦并把当前引用送进去），没有就分屏新建并启动 TUI。
- **Open opencode in new tab**：总是新建一个终端。编辑器标题栏按钮执行的也是这个命令。
- **Add file reference to opencode**：只注入到正在运行的终端，不会顺带启动一个。

引用格式与 opencode 的 `@` 语法一致：`@src/main.ts`，选中单行是 `@src/main.ts#L37`，多行是 `@src/main.ts#L37-42`。写入时不带结尾换行，你可以继续补内容再发送。

### 粘贴截图和图片文件

等 OpenCode 输入框出现，点击输入框，按 `Ctrl+V`（macOS 用 `Cmd+V`）。截图成功加入后会显示 `[Image 1]` 等附件标记。可以继续粘贴文字或其他图片，按回车才发送。

在 Windows 资源管理器中也可以复制一张或多张本地图片后直接粘贴。支持 PNG、JPG、JPEG、GIF、WebP 和 AVIF。只处理全部为图片的盘符路径列表。若系统限制运行 Windows PowerShell，可在资源管理器选择「复制为路径」再粘贴。

快捷键只在名称匹配、获得焦点且处于备用屏幕的本地终端中生效。普通终端、远程窗口和右键粘贴沿用 VS Code 的行为。若自定义了 `terminal.integrated.commandsToSkipShell`，请在现有列表中保留 `ocv2.paste`。将快捷键直接交给 shell 或改绑 OpenCode 的 `prompt.paste` 可能影响粘贴。

### 批量添加文件

在资源管理器选中一个或多个文件，右键选择 **把选中的文件加入 opencode**。也可以从命令面板运行此命令，在文件选择框中多选。引用会去重、保留选择顺序，以空格分隔；含空格的路径使用双引号包裹，例如 `"@src/my file.ts"`。

只接受工作区内已存在的文件。如果选择中包含文件夹、已删除的文件、工作区外文件或路径含控制字符的文件，整批都不写入终端。

### 添加错误／警告

在诊断的快速修复中选择 **让 opencode 分析此问题…**（编辑器灯泡，或「问题」面板条目的快速修复）。也可以从编辑器右键或命令面板运行 **把错误／警告加入 opencode**，选择当前文件的一条或多条问题。

草稿包含文件与行号引用、严重程度、可用的诊断来源／编号和问题文本。加入前可以编辑。多行诊断会合并为单行，不包含「信息」和「提示」级别。这里只读取 VS Code 已报告的问题，不会执行编译器或检查工具。

### 使用选区模板

选中代码，从编辑器右键或命令面板选择 **为选区使用 opencode 提示词模板**。支持 **解释代码、检查问题、生成测试、重构建议**，选定后可以编辑提示词。打开选择框前会固定原文件和选中的行号。

以上三个功能都要求已有配置名称对应的终端，且 OpenCode TUI 已就绪。内容只加入当前输入框，不代按回车。取消选择或编辑不会写入终端；如果原终端在弹窗期间关闭，也不会把草稿转给另一个会话。

> 键位用 `key` 声明 Windows/Linux、用 `mac` 单独覆盖 macOS，所以 `Ctrl+Esc`、`Ctrl+Alt+K` 在非 macOS 平台上同样可用。

## 安装

需要 `PATH` 里有 opencode v2 CLI（`opencode --version` 应输出 `2.x`）。

在扩展市场里搜索 **OpenCode v2 TUI**，或者直接执行：

```bash
code --install-extension ThinkDonk.vscode-opencode-v2
```

也可以从源码构建：

```bash
npm install
npm run package
code --install-extension vscode-opencode-v2-<version>.vsix
```

装完执行一次 `Developer: Reload Window`。

扩展列表、编辑器标题栏和新建终端统一使用 OpenCode 标志，标题栏和终端图标适配浅色／深色主题。已有终端保留原图标，新建终端即可看到更新。图标来源及许可见 [images/NOTICE.md](images/NOTICE.md)。

## 设置项

| 设置 | 默认 | 说明 |
|------|------|------|
| `ocv2.binary` | `opencode` | 启动 TUI 的命令，可填完整路径或带参数，例如 `opencode --standalone` |
| `ocv2.terminalName` | `opencode` | 终端名，用于判定是否复用会话。保持默认可复用你手动开的那个终端 |
| `ocv2.injectOnLaunch` | `false` | 新建终端时也注入引用。默认关闭，原因见下 |
| `ocv2.hideSessionTabs` | `true` | 在新建终端中隐藏 OpenCode 的会话标签栏；关闭后跟随 OpenCode 自身设置 |
| `ocv2.nativePaste` | `true` | 由本地 OpenCode 处理粘贴快捷键。关闭后立即恢复 VS Code 原有行为 |

### 会话标签

新建终端默认隐藏 OpenCode 顶部那一排会话标题，不删除历史会话；仍可在 OpenCode 中通过 `/sessions` 查找以前的会话。外层 VS Code 的终端标签继续保留。

安装此版本或修改 `ocv2.hideSessionTabs` 后，请执行 **在新建标签页中打开 opencode**（或点击编辑器标题栏按钮）。复用已有终端不会改变其布局。将 `ocv2.hideSessionTabs` 设为 `false` 后，新建终端会跟随 OpenCode 自身的标签设置。

## 实现方式

只走终端。扩展启动裸 `opencode`（不带任何参数），设置 `OPENCODE_CALLER=vscode`，并用 `terminal.sendText` 把引用写进正在运行的 TUI。它从不调用 opencode 的 HTTP 接口、不解析它的输出、也不探测装的是哪个版本。

粘贴时，扩展发送 Ctrl+V 控制字符，由 OpenCode 读取系统剪贴板。Windows 剪贴板没有文本时，扩展会先用系统自带的 Windows PowerShell 查询文件列表。对于支持的图片文件，扩展通过终端的括号粘贴协议一次传入路径，由 OpenCode 读取附件。扩展不保存截图、不改写剪贴板。若读取期间切换终端或窗口失焦，本次操作取消。

启用 `ocv2.hideSessionTabs` 时，每个新建终端会收到包含 `tabs.mode: "off"` 与 `tabs.enabled: false` 的 `OPENCODE_CLI_CONFIG_CONTENT`。OpenCode 将它覆盖合并到全局 `cli.json`；扩展不修改该文件或会话存储。扩展进程继承的、或当前平台 `terminal.integrated.env.*` 中设置的其他内联 JSON 配置会保留，仅覆盖这两个标签开关。关闭此设置后不覆盖内联环境配置。

## 已知边界

- **启动那一刻不注入引用**。终端刚创建时 TUI 还没接管 stdin，此时发送的字符可能被 shell 当命令执行。安全流程是先 `Ctrl+Esc` 起 TUI，再 `Ctrl+Alt+K` 送引用。确实想冒这个险就把 `ocv2.injectOnLaunch` 设为 `true`。
- **不提供服务端集成**。一切都走终端，所以需要 opencode HTTP 服务的能力 —— 比如在编辑器里预览 diff、会话接口 —— 不在范围内。
- **复用判定只看终端名**。你自己开的、名字等于配置值（默认 `opencode`）的终端会被复用；想要隔离就改 `ocv2.terminalName`。
- **不做版本探测**。把 `ocv2.binary` 指向别的构建，它就只是把它启起来。
- **标签显隐在新建终端时生效**。复用的终端保留原环境；如果 shell 启动脚本或自定义启动命令重新设置 `OPENCODE_CLI_CONFIG_CONTENT`，可能覆盖标签设置。
- **内联配置须为标准 JSON**。隐藏标签时，已有 `OPENCODE_CLI_CONFIG_CONTENT` 必须是不含注释或尾逗号的 JSON 对象，`tabs`（如有）也须为对象。无法合并时提示并取消创建终端；修正该值，或关闭 `ocv2.hideSessionTabs` 后即可按原环境启动。
- **引用是普通文本**。扩展不创建结构化附件，也不复制编辑器尚未保存的内容，请先保存改动。路径采用 VS Code 的工作区相对形式（多根工作区会带工作区文件夹名称），请保持 OpenCode 工作目录一致，并在提交前检查引用。
- **草稿为单行**。诊断换行会合并；编辑后的草稿如果包含换行或终端控制字符，则不会发送。扩展不会读取或清空终端已有输入，向已有草稿追加时请检查分隔空格。

## 开发

```bash
npm install
npm run compile      # tsc -p . → out/extension.js
npm test             # 编译 + 冒烟测试
npm run package      # vsce package → vscode-opencode-v2-<version>.vsix
```

`npm test` 跑的是 `test/smoke.js`，一个零依赖冒烟测试：通过 `Module._load` 钩子注入假的 `vscode` 模块，加载编译产物 `out/extension.js`。覆盖终端复用和启动行为、默认隐藏标签与关闭开关、内联配置保留与异常值、引用格式、批量选择及无效文件、诊断动作与草稿、四个模板、取消、弹窗期间终端关闭和中英文文案。它不能证明真实 OpenCode TUI 已隐藏标签或正确接收内容。

交互验证时，在 VS Code 里打开本目录按 `F5`：

1. 打开工作区并新建 OpenCode 终端，等待输入框出现，确认会话标签栏已隐藏；用 `Ctrl+Alt+K` 加入选区引用。
2. 从资源管理器加入多个文件，检查 TUI 输入框里的引用。
3. 使用一条真实诊断的快速修复，编辑草稿，核对 TUI 中的文件、行号和问题文本。
4. 逐个使用选区模板，并分别取消选择和编辑步骤。确认加入草稿不会自动提交。
5. 在 OpenCode 输入框粘贴截图和文字。在 Windows 再从资源管理器复制含空格、中文文件名的多张图片并粘贴。确认附件数量、文字和原有草稿正确，切换到普通终端或关闭 `ocv2.nativePaste` 后验证默认粘贴行为。

打包检查必须确认包含 `out/extension.js` 和两个 `package.nls*.json`，不包含 `src/`、`test/`、`.github/` 和 `node_modules/`。

## 许可

MIT，见 [LICENSE](LICENSE)。
