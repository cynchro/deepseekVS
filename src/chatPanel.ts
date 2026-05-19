import * as vscode from 'vscode';
import { loadApiKey, streamChat, Message } from './deepseekApi';

export class ChatViewProvider implements vscode.WebviewViewProvider {
  static readonly viewId = 'deepseek.chatView';

  private _view?: vscode.WebviewView;
  private _history: Message[] = [];
  private _cancelStream?: () => void;
  private readonly _out: vscode.OutputChannel;

  constructor(
    private readonly _extensionUri: vscode.Uri,
    private readonly _ctx: vscode.ExtensionContext
  ) {
    this._out = vscode.window.createOutputChannel('DeepSeek Chat');
  }

  private _nonce(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    return Array.from({ length: 32 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  }

  resolveWebviewView(
    webviewView: vscode.WebviewView,
    _wvCtx: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken
  ): void {
    this._view = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this._extensionUri, 'media')],
    };
    webviewView.webview.html = this._html(webviewView.webview);

    const listener = webviewView.webview.onDidReceiveMessage(
      async (msg: { type: string; text?: string; model?: string }) => {
        switch (msg.type) {
          case 'ready':
            this._post({ type: 'ready_ack' });
            break;
          case 'ask':
            await this._ask(msg.text ?? '', msg.model ?? 'deepseek-chat');
            break;
          case 'clear':
            this._history = [];
            break;
          case 'stop':
            this._cancelStream?.();
            this._cancelStream = undefined;
            this._post({ type: 'done' });
            break;
        }
      },
      undefined,
      this._ctx.subscriptions
    );

    // Cuando el webview se destruye limpiamos
    webviewView.onDidDispose(() => {
      listener.dispose();
      this._cancelStream?.();
    }, null, this._ctx.subscriptions);
  }

  insert(text: string): void { this._post({ type: 'insert', text }); }

  focus(): void {
    this._view?.show(true);
    this._post({ type: 'focus' });
  }

  private async _ask(text: string, model: string): Promise<void> {
    this._out.appendLine(`[_ask] text="${text}" model="${model}"`);

    const apiKey = loadApiKey();
    this._out.appendLine(`[_ask] apiKey found: ${Boolean(apiKey)}`);

    if (!apiKey) {
      const msg = 'No se encontró la API key. Ejecutá `deep config set-key` en la terminal.';
      this._post({ type: 'error', text: msg });
      vscode.window.showErrorMessage('DeepSeek: ' + msg);
      return;
    }

    if (this._history.length === 0) {
      this._history.push({
        role: 'system',
        content: 'Sos un asistente experto en programación y tecnología. Respondé en el mismo idioma de la pregunta.',
      });
    }
    this._history.push({ role: 'user', content: text });

    const cfg = vscode.workspace.getConfiguration('deepseek');
    const resolvedModel = model || (cfg.get<string>('defaultModel') ?? 'deepseek-chat');

    this._post({ type: 'thinking' });

    let content = '';

    this._cancelStream = streamChat(
      this._history,
      resolvedModel,
      apiKey,
      (token) => {
        content += token;
        this._post({ type: 'token', text: token });
      },
      () => {
        this._out.appendLine(`[streamChat] done, ${content.length} chars`);
        this._history.push({ role: 'assistant', content });
        this._cancelStream = undefined;
        this._post({ type: 'done' });
      },
      (err) => {
        this._out.appendLine(`[streamChat] error: ${err}`);
        this._cancelStream = undefined;
        this._post({ type: 'error', text: err });
        vscode.window.showErrorMessage('DeepSeek API: ' + err);
      }
    );
  }

  private _post(msg: object): void {
    this._out.appendLine(`[ext→webview] ${JSON.stringify(msg).slice(0, 80)}`);
    this._view?.webview.postMessage(msg);
  }

  // ── HTML ────────────────────────────────────────────────────────────────────

  private _html(webview: vscode.Webview): string {
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this._extensionUri, 'media', 'chat.js')
    );
    const csp = [
      `default-src 'none'`,
      `style-src 'unsafe-inline'`,
      `script-src ${webview.cspSource}`,
    ].join('; ');

    return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
body{font-family:var(--vscode-font-family,system-ui);font-size:var(--vscode-font-size,13px);background:var(--vscode-sideBar-background,#1e1e1e);color:var(--vscode-editor-foreground,#ccc);display:flex;flex-direction:column;height:100vh;overflow:hidden}
#toolbar{display:flex;align-items:center;justify-content:space-between;padding:6px 10px;border-bottom:1px solid var(--vscode-sideBar-border,#333);flex-shrink:0}
#toolbar span{font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.05em;opacity:.7}
#btn-clear{background:none;border:none;cursor:pointer;color:var(--vscode-editor-foreground);opacity:.5;font-size:13px;padding:2px 6px;border-radius:3px}
#btn-clear:hover{opacity:1;background:var(--vscode-toolbar-hoverBackground,rgba(255,255,255,.07))}
#messages{flex:1;overflow-y:auto;padding:8px 0;display:flex;flex-direction:column;gap:2px}
#messages::-webkit-scrollbar{width:4px}
#messages::-webkit-scrollbar-thumb{background:var(--vscode-scrollbarSlider-background,#555);border-radius:2px}
.msg{padding:8px 12px;line-height:1.6;word-break:break-word}
.msg.user{background:var(--vscode-input-background,#2a2d2e);border-radius:6px;margin:0 8px;white-space:pre-wrap;font-size:12.5px}
.msg.user::before{content:'Vos';display:block;font-size:10px;font-weight:700;opacity:.5;margin-bottom:4px;text-transform:uppercase;letter-spacing:.05em}
.msg.assistant::before{content:'DeepSeek';display:block;font-size:10px;font-weight:700;opacity:.5;margin-bottom:4px;text-transform:uppercase;letter-spacing:.05em;color:var(--vscode-terminal-ansiCyan,#4ec9b0)}
.msg.assistant p{margin:.35em 0}.msg.assistant p:first-child{margin-top:0}.msg.assistant p:last-child{margin-bottom:0}
.msg.assistant h1,.msg.assistant h2,.msg.assistant h3{margin:.6em 0 .25em;font-size:1em;font-weight:700}
.msg.assistant ul,.msg.assistant ol{padding-left:1.4em;margin:.3em 0}.msg.assistant li{margin:.15em 0}
.msg code{font-family:var(--vscode-editor-font-family,monospace);font-size:.9em;background:var(--vscode-textCodeBlock-background,rgba(255,255,255,.08));padding:1px 5px;border-radius:3px}
.code-wrap{margin:.5em 0;border-radius:5px;overflow:hidden;border:1px solid var(--vscode-editorWidget-border,#3c3c3c)}
.code-header{display:flex;align-items:center;justify-content:space-between;padding:3px 10px;background:var(--vscode-editorGroupHeader-tabsBackground,#252526);font-size:11px;opacity:.7}
.code-wrap pre{margin:0;padding:10px 12px;overflow-x:auto;background:var(--vscode-textCodeBlock-background,#1e1e1e);font-family:var(--vscode-editor-font-family,monospace);font-size:12px;line-height:1.5}
.code-wrap pre code{background:none;padding:0}
.btn-copy{background:none;border:none;color:inherit;cursor:pointer;font-size:11px;padding:1px 6px;border-radius:3px;opacity:.6}
.btn-copy:hover{opacity:1;background:rgba(255,255,255,.08)}
.thinking{display:flex;gap:4px;padding:10px 12px}
.dot{width:6px;height:6px;border-radius:50%;background:var(--vscode-terminal-ansiCyan,#4ec9b0);animation:bounce .8s infinite}
.dot:nth-child(2){animation-delay:.15s}.dot:nth-child(3){animation-delay:.3s}
@keyframes bounce{0%,80%,100%{transform:translateY(0);opacity:.4}40%{transform:translateY(-5px);opacity:1}}
.cursor{display:inline-block;width:8px;height:13px;background:var(--vscode-terminal-ansiCyan,#4ec9b0);vertical-align:text-bottom;animation:blink .6s step-end infinite}
@keyframes blink{0%,100%{opacity:1}50%{opacity:0}}
#empty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;opacity:.3;pointer-events:none;user-select:none}
#empty svg{width:36px;height:36px}#empty p{font-size:12px;text-align:center}
#input-area{flex-shrink:0;padding:8px;border-top:1px solid var(--vscode-sideBar-border,#333);display:flex;flex-direction:column;gap:6px}
#input-wrap{display:flex;border:1px solid var(--vscode-input-border,#3c3c3c);border-radius:5px;overflow:hidden;background:var(--vscode-input-background,#3c3c3c)}
#input-wrap:focus-within{border-color:var(--vscode-focusBorder,#007fd4)}
#textarea{flex:1;background:transparent;border:none;outline:none;color:var(--vscode-input-foreground,#ccc);font-family:inherit;font-size:13px;padding:7px 9px;resize:none;min-height:36px;max-height:160px;overflow-y:auto;line-height:1.4}
#textarea::placeholder{opacity:.45}
#btn-send{background:var(--vscode-button-background,#0e639c);color:var(--vscode-button-foreground,#fff);border:none;cursor:pointer;padding:0 12px;font-size:15px;height:36px;align-self:flex-end}
#btn-send:hover{opacity:.85}#btn-send:disabled{opacity:.35;cursor:default}
#footer{display:flex;align-items:center;justify-content:space-between}
#model-select{background:var(--vscode-dropdown-background,#3c3c3c);color:var(--vscode-dropdown-foreground,#ccc);border:1px solid var(--vscode-dropdown-border,#3c3c3c);border-radius:3px;font-size:11px;padding:2px 5px}
#hint{font-size:10px;opacity:.35}
.msg.error{color:var(--vscode-errorForeground,#f48771)}
</style>
</head>
<body>
<div id="toolbar">
  <span>DeepSeek Chat</span>
  <button id="btn-clear" title="Limpiar">⊘</button>
</div>
<div id="messages">
  <div id="empty">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
    </svg>
    <p>Preguntá cualquier cosa<br>o describí un proyecto</p>
  </div>
</div>
<div id="input-area">
  <div id="input-wrap">
    <textarea id="textarea" placeholder="Preguntá algo… (Enter envía, Shift+Enter nueva línea)" rows="1"></textarea>
    <button id="btn-send">&#8593;</button>
  </div>
  <div id="footer">
    <select id="model-select">
      <option value="deepseek-chat">deepseek-chat</option>
      <option value="deepseek-reasoner">deepseek-reasoner</option>
    </select>
    <span id="hint">Shift+Enter = nueva línea</span>
  </div>
</div>
<script src="${scriptUri}"></script>
</body>
</html>`;
  }
}
