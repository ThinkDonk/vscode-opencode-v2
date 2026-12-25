import * as vscode from "vscode"

// 只声明实际用到的 Node 接口，保持扩展零运行时依赖。
declare function require(path: "node:child_process"): {
  execFile(file: string, args: string[], options: { windowsHide: boolean; timeout: number },
    callback: (error: Error | null, stdout: string) => void): void
}
declare function require(path: string): Record<string, string>
declare const process: { platform: string; env: Record<string, string | undefined> }

/** opencode 用它识别调用方，官方扩展也设这个变量 */
const CALLER_ENV = { OPENCODE_CALLER: "vscode" }
const { execFile } = require("node:child_process")
const english: Record<string, string> = require("../package.nls.json")
const chinese: Record<string, string> = require("../package.nls.zh-cn.json")
const controlCharacters = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/

function text(key: string): string {
  return (/^zh-(cn|hans)$/i.test(vscode.env.language) ? chinese[key] : undefined) ?? english[key]
}

function fileRef(uri: vscode.Uri, range?: vscode.Range, includeEmptyRange = false): string | undefined {
  if (!vscode.workspace.getWorkspaceFolder(uri)) return undefined
  const path = vscode.workspace.asRelativePath(uri).replace(/\\/g, "/")
  if (controlCharacters.test(path)) return undefined
  let ref = `@${path}`
  if (range && (!range.isEmpty || includeEmptyRange)) {
    const start = range.start.line + 1
    // VS Code 的选区终点不包含在选区内；下一行第 0 列不应多算一行。
    const end = range.end.line + (range.end.character === 0 && range.end.line > range.start.line ? 0 : 1)
    ref += start === end ? `#L${start}` : `#L${start}-${end}`
  }
  return /[\s"]/.test(ref) ? JSON.stringify(ref) : ref
}

type Settings = {
  terminalName: string
  binary: string
  injectOnLaunch: boolean
  hideSessionTabs: boolean
  nativePaste: boolean
}

function settings(): Settings {
  const config = vscode.workspace.getConfiguration("ocv2")
  return {
    terminalName: config.get<string>("terminalName", "opencode"),
    binary: config.get<string>("binary", "opencode"),
    injectOnLaunch: config.get<boolean>("injectOnLaunch", false),
    hideSessionTabs: config.get<boolean>("hideSessionTabs", true),
    nativePaste: config.get<boolean>("nativePaste", true),
  }
}

/**
 * 当前编辑器在工作区内的引用文本：@path 或 @path#L3 或 @path#L3-9。
 * 没有活动编辑器、或文件不在任何工作区内时返回 undefined。
 */
function activeFileRef(): string | undefined {
  const editor = vscode.window.activeTextEditor
  if (!editor) return undefined
  return fileRef(editor.document.uri, editor.selection)
}

function findTerminal(name: string): vscode.Terminal | undefined {
  return vscode.window.terminals.find((terminal) => terminal.name === name)
}

function existingTerminal(): vscode.Terminal | undefined {
  const terminal = findTerminal(settings().terminalName)
  if (!terminal) void vscode.window.showWarningMessage(text("message.noTerminal"))
  return terminal
}

function pasteTarget(): vscode.Terminal | undefined {
  const terminal = vscode.window.activeTerminal
  if (!terminal || vscode.env.remoteName) return undefined
  const { nativePaste, terminalName } = settings()
  return nativePaste && terminal.name === terminalName ? terminal : undefined
}

// 资源管理器的“复制”提供文件列表。只在没有文本时查询，截图本身由 TUI 读取。
async function clipboardImages(): Promise<string[] | undefined> {
  if (process.platform !== "win32" || !process.env.SystemRoot || await vscode.env.clipboard.readText()) return
  const powershell = process.env.SystemRoot + "\\System32\\WindowsPowerShell\\v1.0\\powershell.exe"
  const script = [
    "$ErrorActionPreference = 'Stop'",
    "Add-Type -AssemblyName System.Windows.Forms",
    "[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)",
    "ConvertTo-Json -Compress -InputObject @([Windows.Forms.Clipboard]::GetFileDropList())",
  ].join("; ")
  const output = await new Promise<string>((resolve, reject) => {
    execFile(powershell, ["-NoProfile", "-NonInteractive", "-STA", "-Command", script],
      { windowsHide: true, timeout: 2500 }, (error, stdout) => error ? reject(error) : resolve(stdout))
  })
  const paths: unknown = JSON.parse(output)
  // 只接受本地图片，整批验证，禁止剪贴板中的字符提前结束粘贴或提交输入。
  if (!Array.isArray(paths) || !paths.length || !paths.every(path =>
    typeof path === "string" && !controlCharacters.test(path) &&
    /^[a-z]:\\[^"<>:|?*]+\.(png|jpe?g|gif|webp|avif)$/i.test(path))) return
  return paths
}

async function paste() {
  const terminal = pasteTarget()
  if (!terminal) return
  // 系统不支持读取文件列表时，仍让 OpenCode 处理原生 Ctrl+V。
  const paths = await clipboardImages().catch(() => undefined)
  if (!vscode.window.state.focused || terminal !== pasteTarget() || !vscode.window.terminals.includes(terminal)) return
  // 用终端的括号粘贴协议触发 TUI 的附件解析，普通 sendText(path) 只会逐字输入路径。
  const input = paths ? `\x1b[200~${paths.map(path => `"${path}"`).join(" ")}\x1b[201~` : "\x16"
  terminal.sendText(input, false)
}

// 异步选择期间终端可能已关闭。不要另建终端或把草稿转发给另一个会话。
function insert(terminal: vscode.Terminal, value: string) {
  if (!vscode.window.terminals.includes(terminal)) {
    void vscode.window.showWarningMessage(text("message.terminalClosed"))
    return
  }
  terminal.show()
  terminal.sendText(value, false)
}

async function addFiles(uri?: vscode.Uri, selectedUris?: vscode.Uri[]) {
  const terminal = existingTerminal()
  if (!terminal) return
  const uris = selectedUris?.length ? selectedUris : uri ? [uri] : await vscode.window.showOpenDialog({
    canSelectMany: true,
    canSelectFiles: true,
    canSelectFolders: false,
    openLabel: text("dialog.addFiles"),
    defaultUri: vscode.workspace.workspaceFolders?.[0]?.uri,
  })
  if (!uris?.length) return

  const refs: string[] = []
  const seen = new Set<string>()
  for (const selected of uris) {
    if (seen.has(selected.toString())) continue
    seen.add(selected.toString())
    const ref = fileRef(selected)
    try {
      if (!ref || !((await vscode.workspace.fs.stat(selected)).type & vscode.FileType.File)) {
        void vscode.window.showWarningMessage(text("message.invalidFiles"))
        return
      }
    } catch {
      void vscode.window.showWarningMessage(text("message.invalidFiles"))
      return
    }
    refs.push(ref)
  }
  insert(terminal, refs.join(" "))
}

function singleLine(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ").trim()
}

async function editDraft(terminal: vscode.Terminal, value: string) {
  const validate = (draft: string) => !draft.trim() || controlCharacters.test(draft)
    ? text("message.invalidDraft") : undefined
  const draft = await vscode.window.showInputBox({
    title: text("dialog.editDraft"),
    prompt: text("dialog.draftHelp"),
    value,
    valueSelection: [0, value.length],
    validateInput: validate,
  })
  if (draft === undefined) return
  const error = validate(draft)
  if (error) {
    void vscode.window.showWarningMessage(error)
    return
  }
  insert(terminal, draft.trim())
}

function isProblem(diagnostic: vscode.Diagnostic): boolean {
  return diagnostic.severity === vscode.DiagnosticSeverity.Error || diagnostic.severity === vscode.DiagnosticSeverity.Warning
}

function diagnosticText(diagnostic: vscode.Diagnostic): string {
  const severity = text(diagnostic.severity === vscode.DiagnosticSeverity.Error ? "diagnostic.error" : "diagnostic.warning")
  const code = typeof diagnostic.code === "object" ? diagnostic.code.value : diagnostic.code
  const origin = [diagnostic.source, code].filter(value => value !== undefined && value !== "").join(" ")
  return singleLine(`${severity}${origin ? ` [${origin}]` : ""}: ${diagnostic.message}`)
}

async function sendDiagnostics(uri?: vscode.Uri, diagnostic?: vscode.Diagnostic) {
  const terminal = existingTerminal()
  if (!terminal) return
  const target = uri ?? vscode.window.activeTextEditor?.document.uri
  if (!target || !fileRef(target)) {
    void vscode.window.showWarningMessage(text("message.noFile"))
    return
  }
  let selected: readonly vscode.Diagnostic[]
  if (diagnostic && isProblem(diagnostic)) {
    selected = [diagnostic]
  } else {
    const diagnostics = vscode.languages.getDiagnostics(target).filter(isProblem)
    if (!diagnostics.length) {
      void vscode.window.showInformationMessage(text("message.noDiagnostics"))
      return
    }
    const items = diagnostics.map(item => ({
      label: diagnosticText(item),
      description: `L${item.range.start.line + 1}:${item.range.start.character + 1}`,
      diagnostic: item,
    }))
    const picked = await vscode.window.showQuickPick(items, {
      title: text("dialog.diagnostics"),
      placeHolder: text("dialog.selectDiagnostics"),
      canPickMany: true,
      matchOnDescription: true,
    })
    if (!picked?.length) return
    selected = picked.map(item => item.diagnostic)
  }
  const problems: string[] = []
  for (const item of selected) {
    const ref = fileRef(target, item.range, true)
    if (!ref) {
      void vscode.window.showWarningMessage(text("message.noFile"))
      return
    }
    problems.push(`${ref} ${diagnosticText(item)}`)
  }
  await editDraft(terminal, `${text("prompt.diagnostics")} ${problems.join(" | ")}`)
}

function terminalEnv(hideSessionTabs: boolean): Record<string, string> | undefined {
  if (!hideSessionTabs) return { ...CALLER_ENV }
  const key = "OPENCODE_CLI_CONFIG_CONTENT"
  const platform = process.platform === "win32" ? "windows" : process.platform === "darwin" ? "osx" : "linux"
  const configured = vscode.workspace.getConfiguration("terminal.integrated")
    .get<Record<string, string | null>>(`env.${platform}`)?.[key]
  const inherited = configured === undefined ? process.env[key] : configured
  try {
    const config = JSON.parse(inherited || "{}")
    const isObject = (value: unknown) => value !== null && typeof value === "object" && !Array.isArray(value)
    if (!isObject(config) || (config.tabs !== undefined && !isObject(config.tabs))) throw new Error("Invalid CLI config")
    return {
      ...CALLER_ENV,
      // 同时覆盖新旧开关，保留用户的其他内联配置；不改全局 cli.json。
      [key]: JSON.stringify({ ...config, tabs: { ...config.tabs, mode: "off", enabled: false } }),
    }
  } catch {
    void vscode.window.showWarningMessage(text("message.invalidCliConfig"))
    return undefined
  }
}

function launch(name: string, binary: string, extensionUri: vscode.Uri, hideSessionTabs: boolean): vscode.Terminal | undefined {
  const env = terminalEnv(hideSessionTabs)
  if (!env) return undefined
  const terminal = vscode.window.createTerminal({
    name,
    location: { viewColumn: vscode.ViewColumn.Beside, preserveFocus: false },
    env,
    iconPath: {
      light: vscode.Uri.joinPath(extensionUri, "images", "icon-light.svg"),
      dark: vscode.Uri.joinPath(extensionUri, "images", "icon-dark.svg"),
    },
  })
  terminal.show()
  // v2 的裸 opencode 就是 TUI 入口，不能再带 v1 的 --port
  terminal.sendText(binary, true)
  return terminal
}

async function useTemplate() {
  const terminal = existingTerminal()
  if (!terminal) return
  const editor = vscode.window.activeTextEditor
  const ref = editor && fileRef(editor.document.uri, editor.selection)
  if (!ref) {
    void vscode.window.showWarningMessage(text("message.noFile"))
    return
  }
  if (editor.selection.isEmpty) {
    void vscode.window.showInformationMessage(text("message.selectCode"))
    return
  }
  // 打开选择框前固定原选区，切换编辑器或选区不会把请求指向别处。
  const template = await vscode.window.showQuickPick([
    { label: text("template.explain"), prompt: text("prompt.explain") },
    { label: text("template.review"), prompt: text("prompt.review") },
    { label: text("template.tests"), prompt: text("prompt.tests") },
    { label: text("template.refactor"), prompt: text("prompt.refactor") },
  ], {
    title: text("dialog.templates"),
    placeHolder: text("dialog.selectTemplate"),
  })
  if (template) await editDraft(terminal, `${ref} ${template.prompt}`)
}

export function activate(context: vscode.ExtensionContext) {
  function updatePasteContext() {
    void vscode.commands.executeCommand("setContext", "ocv2.pasteEnabled", !!pasteTarget())
  }
  updatePasteContext()

  function open(forceNew: boolean) {
    const { terminalName, binary, injectOnLaunch, hideSessionTabs } = settings()

    const existing = forceNew ? undefined : findTerminal(terminalName)
    if (existing) {
      const ref = activeFileRef()
      existing.show()
      if (ref) existing.sendText(ref, false)
      return
    }

    const terminal = launch(terminalName, binary, context.extensionUri, hideSessionTabs)
    if (!terminal) return
    const ref = activeFileRef()
    if (ref && injectOnLaunch) terminal.sendText(ref, false)
  }

  context.subscriptions.push(
    vscode.window.onDidChangeActiveTerminal(updatePasteContext),
    vscode.window.onDidChangeTerminalState(updatePasteContext),
    // 启动期间 VS Code 可能先显示 shell 名，随后才更新为配置的终端名。
    vscode.window.tabGroups.onDidChangeTabs(event => {
      if (event.changed.some(tab => tab.input instanceof vscode.TabInputTerminal)) updatePasteContext()
    }),
    vscode.workspace.onDidChangeConfiguration(event => {
      if (event.affectsConfiguration("ocv2")) updatePasteContext()
    }),
    vscode.commands.registerCommand("ocv2.paste", paste),
    vscode.commands.registerCommand("ocv2.openTerminal", () => open(false)),
    vscode.commands.registerCommand("ocv2.openNewTerminal", () => open(true)),
    vscode.commands.registerCommand("ocv2.addFilesToTerminal", addFiles),
    vscode.commands.registerCommand("ocv2.sendDiagnostics", sendDiagnostics),
    vscode.commands.registerCommand("ocv2.usePromptTemplate", useTemplate),
    vscode.languages.registerCodeActionsProvider("*", {
      provideCodeActions(document, _range, actionContext) {
        if (!fileRef(document.uri)) return []
        return actionContext.diagnostics.filter(isProblem).map(diagnostic => {
          const action = new vscode.CodeAction(text("action.diagnostic"), vscode.CodeActionKind.QuickFix)
          action.diagnostics = [diagnostic]
          action.command = {
            command: "ocv2.sendDiagnostics",
            title: action.title,
            arguments: [document.uri, diagnostic],
          }
          return action
        })
      },
    }, { providedCodeActionKinds: [vscode.CodeActionKind.QuickFix] }),
    vscode.commands.registerCommand("ocv2.addFilepathToTerminal", () => {
      const terminal = existingTerminal()
      if (!terminal) return
      const ref = activeFileRef()
      if (!ref) {
        void vscode.window.showWarningMessage(text("message.noFile"))
        return
      }
      terminal.show()
      terminal.sendText(ref, false)
    }),
  )
}

export function deactivate() {}
