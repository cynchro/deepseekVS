import * as vscode from 'vscode';
import * as path from 'path';
import * as os from 'os';
import * as fs from 'fs';
import { ChatViewProvider } from './chatPanel';

// ── helpers ───────────────────────────────────────────────────────────────────

function getDeepPath(): string {
  const cfg = vscode.workspace.getConfiguration('deepseek');
  const custom: string = cfg.get('deepPath') ?? '';
  if (custom && fs.existsSync(custom)) return custom;

  // PATH fallback
  const ext = process.platform === 'win32' ? '.exe' : '';
  const inPath = which(`deep${ext}`);
  if (inPath) return inPath;

  // ~/.local/bin fallback (Linux/macOS)
  const local = path.join(os.homedir(), '.local', 'bin', `deep${ext}`);
  if (fs.existsSync(local)) return local;

  return 'deep'; // last resort — let the shell sort it out
}

function which(cmd: string): string | null {
  const dirs = (process.env.PATH ?? '').split(path.delimiter);
  for (const dir of dirs) {
    const full = path.join(dir, cmd);
    if (fs.existsSync(full)) return full;
  }
  return null;
}

function workspaceDir(): string {
  const cfg = vscode.workspace.getConfiguration('deepseek');
  const override: string = cfg.get('outputDir') ?? '';
  if (override) return override;
  const folders = vscode.workspace.workspaceFolders;
  return folders?.[0]?.uri.fsPath ?? os.homedir();
}

let _terminal: vscode.Terminal | undefined;

function getTerminal(): vscode.Terminal {
  if (!_terminal || _terminal.exitStatus !== undefined) {
    _terminal = vscode.window.createTerminal({
      name: 'DeepSeek CLI',
      cwd: workspaceDir(),
    });
  }
  return _terminal;
}

function runInTerminal(cmd: string, cwd?: string): void {
  const term = getTerminal();
  if (cwd) term.sendText(`cd "${cwd}" && ${cmd}`);
  else term.sendText(cmd);
  term.show(false); // false = no robar el foco del editor
}

let _output: vscode.OutputChannel | undefined;

function getOutput(): vscode.OutputChannel {
  if (!_output) _output = vscode.window.createOutputChannel('DeepSeek CLI');
  return _output;
}

// ── status bar ────────────────────────────────────────────────────────────────

function createStatusBar(): vscode.StatusBarItem {
  const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  item.text = '$(hubot) DeepSeek';
  item.tooltip = 'DeepSeek CLI — click para comandos';
  item.command = 'workbench.action.quickOpen';
  item.show();
  return item;
}

// ── comandos ──────────────────────────────────────────────────────────────────

async function cmdBuild(uri?: vscode.Uri): Promise<void> {
  const task = await vscode.window.showInputBox({
    prompt: 'Describí el proyecto a generar',
    placeHolder: 'ej: una API REST en FastAPI con autenticación JWT',
    ignoreFocusOut: true,
  });
  if (!task) return;

  const cfg = vscode.workspace.getConfiguration('deepseek');
  const model: string = cfg.get('defaultModel') ?? 'deepseek-chat';
  const cwd = uri?.fsPath ?? workspaceDir();
  const deep = getDeepPath();

  runInTerminal(`"${deep}" build "${task.replace(/"/g, '\\"')}" --model ${model}`, cwd);
}

async function cmdAsk(): Promise<void> {
  const question = await vscode.window.showInputBox({
    prompt: 'Preguntale algo a DeepSeek',
    placeHolder: 'ej: ¿cómo implemento un rate limiter en Redis?',
    ignoreFocusOut: true,
  });
  if (!question) return;

  const cfg = vscode.workspace.getConfiguration('deepseek');
  const model: string = cfg.get('defaultModel') ?? 'deepseek-chat';
  const deep = getDeepPath();

  runInTerminal(`"${deep}" ask "${question.replace(/"/g, '\\"')}" --model ${model}`);
}

async function cmdUpdate(uri?: vscode.Uri): Promise<void> {
  const change = await vscode.window.showInputBox({
    prompt: 'Describí el cambio a aplicar al proyecto',
    placeHolder: 'ej: agrega autenticación con Google OAuth',
    ignoreFocusOut: true,
  });
  if (!change) return;

  const cwd = uri?.fsPath ?? workspaceDir();
  const deep = getDeepPath();
  runInTerminal(`"${deep}" update "${change.replace(/"/g, '\\"')}"`, cwd);
}

function cmdFix(): void {
  const deep = getDeepPath();
  runInTerminal(`"${deep}" fix`);
}

function cmdBalance(): void {
  const deep = getDeepPath();
  runInTerminal(`"${deep}" balance`);
}

function cmdHistory(): void {
  const deep = getDeepPath();
  runInTerminal(`"${deep}" history`);
}

function cmdShow(): void {
  const deep = getDeepPath();
  runInTerminal(`"${deep}" show`);
}

function cmdDoctor(): void {
  const deep = getDeepPath();
  runInTerminal(`"${deep}" doctor`);
}

function cmdRepl(): void {
  const deep = getDeepPath();
  runInTerminal(`"${deep}"`);
}

function cmdServe(): void {
  // Serve necesita su propio terminal para no bloquear el principal
  const term = vscode.window.createTerminal({
    name: 'DeepSeek Serve',
    cwd: workspaceDir(),
  });
  const deep = getDeepPath();
  term.sendText(`"${deep}" serve`);
  term.show(false);
}

function cmdSetKey(): void {
  const deep = getDeepPath();
  // set-key es interactivo → terminal
  const term = vscode.window.createTerminal({ name: 'DeepSeek Config' });
  term.sendText(`"${deep}" config set-key`);
  term.show(true); // sí robar foco: el usuario tiene que tipear
}

function cmdUpgrade(): void {
  const deep = getDeepPath();
  runInTerminal(`"${deep}" upgrade`);
}

// ── activate / deactivate ────────────────────────────────────────────────────

export function activate(context: vscode.ExtensionContext): void {
  const statusBar = createStatusBar();
  context.subscriptions.push(statusBar);

  // ── chat panel ─────────────────────────────────────────────────────────────
  const chatProvider = new ChatViewProvider(context.extensionUri, context);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(ChatViewProvider.viewId, chatProvider)
  );

  // Comando para mandar código seleccionado al chat
  context.subscriptions.push(
    vscode.commands.registerCommand('deep.askSelection', () => {
      const editor = vscode.window.activeTextEditor;
      const selection = editor?.selection;
      const text = editor?.document.getText(selection);
      if (text?.trim()) {
        chatProvider.insert('```\n' + text + '\n```\n');
      }
      chatProvider.focus();
    })
  );

  const cmds: [string, (...args: any[]) => any][] = [
    ['deep.repl',    cmdRepl],
    ['deep.build',   cmdBuild],
    ['deep.ask',     cmdAsk],
    ['deep.update',  cmdUpdate],
    ['deep.fix',     cmdFix],
    ['deep.balance', cmdBalance],
    ['deep.history', cmdHistory],
    ['deep.show',    cmdShow],
    ['deep.doctor',  cmdDoctor],
    ['deep.setKey',  cmdSetKey],
    ['deep.serve',   cmdServe],
    ['deep.upgrade', cmdUpgrade],
  ];

  for (const [id, fn] of cmds) {
    context.subscriptions.push(vscode.commands.registerCommand(id, fn));
  }

  // Limpiar terminal al cerrar
  context.subscriptions.push(
    vscode.window.onDidCloseTerminal(t => {
      if (t === _terminal) _terminal = undefined;
    })
  );

  // Verificar que 'deep' esté instalado (una sola vez por sesión)
  const deep = getDeepPath();
  if (deep === 'deep' && !which('deep')) {
    vscode.window.showWarningMessage(
      "DeepSeek CLI: no se encontró el comando 'deep'.",
      'Ver instrucciones'
    ).then(choice => {
      if (choice) {
        vscode.env.openExternal(
          vscode.Uri.parse('https://github.com/cynchro/deepseekCLI#instalación')
        );
      }
    });
  }
}

export function deactivate(): void {
  _output?.dispose();
}
