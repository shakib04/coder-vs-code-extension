import * as vscode from 'vscode';

type ChatRole = 'user' | 'assistant';

type ChatEntry = {
    role: ChatRole;
    text: string;
};

export class SidebarProvider implements vscode.WebviewViewProvider {
    private _view?: vscode.WebviewView;
    private _currentPrompt = '';
    private _statusText = 'Ready';
    private _isRunning = false;
    private _history: ChatEntry[] = [
        {
            role: 'assistant',
            text: 'Describe a change, bug fix, or refactor and I will keep working through it.'
        }
    ];

    constructor(private readonly _extensionUri: vscode.Uri) {}

    resolveWebviewView(webviewView: vscode.WebviewView) {
        this._view = webviewView;
        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this._extensionUri]
        };

        webviewView.webview.html = this.getHtml();
        this.postState();

        webviewView.webview.onDidReceiveMessage(data => {
            if (data.type === 'promptChanged') {
                this._currentPrompt = data.value ?? '';
                return;
            }

            if (data.type === 'ask') {
                this._currentPrompt = data.value ?? '';
                vscode.commands.executeCommand('coder.runAgent', this._currentPrompt);
                return;
            }

            if (data.type === 'quickPrompt') {
                this._currentPrompt = data.value ?? '';
                this.postState();
            }
        });
    }

    setRunning(isRunning: boolean, statusText?: string) {
        this._isRunning = isRunning;
        if (statusText) {
            this._statusText = statusText;
        } else if (!isRunning) {
            this._statusText = 'Ready';
        }
        this.postState();
    }

    setStatus(statusText: string) {
        this._statusText = statusText;
        this.postState();
    }

    addUserMessage(text: string) {
        this._history.push({ role: 'user', text });
        this.trimHistory();
        this.postState();
    }

    addAssistantMessage(text: string) {
        this._history.push({ role: 'assistant', text });
        this.trimHistory();
        this.postState();
    }

    clearPrompt() {
        this._currentPrompt = '';
        this.postState();
    }

    private trimHistory() {
        const maxEntries = 24;
        if (this._history.length > maxEntries) {
            this._history = this._history.slice(this._history.length - maxEntries);
        }
    }

    private postState() {
        this._view?.webview.postMessage({
            type: 'hydrate',
            prompt: this._currentPrompt,
            statusText: this._statusText,
            isRunning: this._isRunning,
            history: this._history
        });
    }

    private getHtml() {
        return `
            <!DOCTYPE html>
            <html lang="en">
            <head>
                <meta charset="UTF-8" />
                <meta name="viewport" content="width=device-width, initial-scale=1.0" />
                <style>
                    :root {
                        color-scheme: light dark;
                    }

                    * {
                        box-sizing: border-box;
                    }

                    body {
                        margin: 0;
                        min-height: 100vh;
                        font-family: var(--vscode-font-family);
                        color: var(--vscode-foreground);
                        background:
                            radial-gradient(circle at top, color-mix(in srgb, var(--vscode-button-background) 14%, transparent) 0%, transparent 48%),
                            var(--vscode-sideBar-background);
                    }

                    .app {
                        display: grid;
                        grid-template-rows: auto auto 1fr auto;
                        min-height: 100vh;
                        gap: 12px;
                        padding: 14px;
                    }

                    .topbar {
                        display: flex;
                        align-items: flex-start;
                        justify-content: space-between;
                        gap: 12px;
                    }

                    .title-block {
                        display: grid;
                        gap: 4px;
                    }

                    .eyebrow {
                        font-size: 11px;
                        letter-spacing: 0.08em;
                        text-transform: uppercase;
                        color: var(--vscode-descriptionForeground);
                    }

                    .title {
                        font-size: 18px;
                        font-weight: 600;
                        line-height: 1.2;
                    }

                    .subtitle {
                        font-size: 12px;
                        line-height: 1.4;
                        color: var(--vscode-descriptionForeground);
                    }

                    .status {
                        flex: 0 0 auto;
                        display: inline-flex;
                        align-items: center;
                        gap: 8px;
                        min-height: 32px;
                        padding: 8px 10px;
                        border: 1px solid var(--vscode-widget-border, transparent);
                        border-radius: 8px;
                        background: color-mix(in srgb, var(--vscode-editor-background) 84%, transparent);
                        color: var(--vscode-foreground);
                        font-size: 12px;
                    }

                    .status-dot {
                        width: 8px;
                        height: 8px;
                        border-radius: 999px;
                        background: var(--vscode-terminal-ansiGreen);
                        box-shadow: 0 0 0 3px color-mix(in srgb, var(--vscode-terminal-ansiGreen) 16%, transparent);
                    }

                    .status[data-running="true"] .status-dot {
                        background: var(--vscode-terminal-ansiYellow);
                        box-shadow: 0 0 0 3px color-mix(in srgb, var(--vscode-terminal-ansiYellow) 18%, transparent);
                    }

                    .quick-prompts {
                        display: flex;
                        gap: 8px;
                        overflow-x: auto;
                        padding-bottom: 2px;
                        scrollbar-width: none;
                    }

                    .quick-prompts::-webkit-scrollbar {
                        display: none;
                    }

                    .chip {
                        flex: 0 0 auto;
                        border: 1px solid var(--vscode-widget-border, var(--vscode-input-border));
                        border-radius: 999px;
                        background: color-mix(in srgb, var(--vscode-editor-background) 86%, transparent);
                        color: var(--vscode-foreground);
                        padding: 8px 11px;
                        font: inherit;
                        font-size: 12px;
                        cursor: pointer;
                    }

                    .chip:hover {
                        background: color-mix(in srgb, var(--vscode-button-background) 12%, var(--vscode-editor-background));
                    }

                    .thread {
                        overflow-y: auto;
                        padding-right: 4px;
                        display: flex;
                        flex-direction: column;
                        gap: 10px;
                    }

                    .message {
                        max-width: 100%;
                        display: grid;
                        gap: 6px;
                        padding: 10px 12px;
                        border-radius: 8px;
                        border: 1px solid var(--vscode-widget-border, transparent);
                    }

                    .message[data-role="assistant"] {
                        background: color-mix(in srgb, var(--vscode-editor-background) 92%, transparent);
                    }

                    .message[data-role="user"] {
                        background: color-mix(in srgb, var(--vscode-button-background) 16%, var(--vscode-editor-background));
                    }

                    .message-role {
                        font-size: 11px;
                        letter-spacing: 0.08em;
                        text-transform: uppercase;
                        color: var(--vscode-descriptionForeground);
                    }

                    .message-text {
                        font-size: 13px;
                        line-height: 1.5;
                        white-space: pre-wrap;
                        word-break: break-word;
                    }

                    .composer {
                        border: 1px solid var(--vscode-input-border);
                        border-radius: 8px;
                        background: color-mix(in srgb, var(--vscode-input-background) 90%, transparent);
                        overflow: hidden;
                    }

                    .composer textarea {
                        width: 100%;
                        min-height: 96px;
                        max-height: 220px;
                        resize: vertical;
                        border: 0;
                        outline: none;
                        padding: 12px 12px 8px;
                        background: transparent;
                        color: var(--vscode-input-foreground);
                        font: inherit;
                        line-height: 1.45;
                    }

                    .composer-footer {
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        gap: 10px;
                        padding: 0 10px 10px;
                    }

                    .hint {
                        font-size: 11px;
                        color: var(--vscode-descriptionForeground);
                    }

                    .actions {
                        display: flex;
                        align-items: center;
                        gap: 8px;
                    }

                    .ghost-button,
                    .primary-button {
                        border-radius: 8px;
                        padding: 8px 12px;
                        font: inherit;
                        font-size: 12px;
                        cursor: pointer;
                    }

                    .ghost-button {
                        border: 1px solid var(--vscode-widget-border, var(--vscode-input-border));
                        background: transparent;
                        color: var(--vscode-foreground);
                    }

                    .primary-button {
                        border: none;
                        background: var(--vscode-button-background);
                        color: var(--vscode-button-foreground);
                    }

                    .primary-button:hover {
                        background: var(--vscode-button-hoverBackground);
                    }

                    .ghost-button:hover {
                        background: color-mix(in srgb, var(--vscode-foreground) 7%, transparent);
                    }

                    button:disabled {
                        cursor: default;
                        opacity: 0.6;
                    }
                </style>
            </head>
            <body>
                <div class="app">
                    <div class="topbar">
                        <div class="title-block">
                            <div class="eyebrow">Coder Agent</div>
                            <div class="title">Chat With Your Workspace</div>
                            <div class="subtitle">Keep a running thread while you move across files and edits.</div>
                        </div>
                        <div id="status" class="status" data-running="false">
                            <span class="status-dot"></span>
                            <span id="statusText">Ready</span>
                        </div>
                    </div>

                    <div class="quick-prompts">
                        <button class="chip" data-prompt="Fix the bug in the current file and explain the change.">Fix bug</button>
                        <button class="chip" data-prompt="Refactor the selected code to improve readability.">Refactor</button>
                        <button class="chip" data-prompt="Add tests for the current feature and patch failures.">Add tests</button>
                    </div>

                    <div id="thread" class="thread"></div>

                    <div class="composer">
                        <textarea id="prompt" placeholder="Ask the agent to inspect, edit, refactor, or debug..."></textarea>
                        <div class="composer-footer">
                            <div class="hint">Enter to send, Shift+Enter for a new line</div>
                            <div class="actions">
                                <button id="clearBtn" class="ghost-button" type="button">Clear</button>
                                <button id="askBtn" class="primary-button" type="button">Send</button>
                            </div>
                        </div>
                    </div>
                </div>

                <script>
                    const vscode = acquireVsCodeApi();
                    const promptInput = document.getElementById('prompt');
                    const askBtn = document.getElementById('askBtn');
                    const clearBtn = document.getElementById('clearBtn');
                    const thread = document.getElementById('thread');
                    const statusEl = document.getElementById('status');
                    const statusTextEl = document.getElementById('statusText');
                    const savedState = vscode.getState() || {};

                    const renderThread = (history) => {
                        thread.replaceChildren();

                        for (const entry of history) {
                            const message = document.createElement('div');
                            message.className = 'message';
                            message.dataset.role = entry.role;

                            const role = document.createElement('div');
                            role.className = 'message-role';
                            role.textContent = entry.role === 'user' ? 'You' : 'Agent';

                            const text = document.createElement('div');
                            text.className = 'message-text';
                            text.textContent = entry.text;

                            message.append(role, text);
                            thread.appendChild(message);
                        }

                        thread.scrollTop = thread.scrollHeight;
                    };

                    const applyState = (state) => {
                        const prompt = typeof state.prompt === 'string' ? state.prompt : '';
                        const statusText = typeof state.statusText === 'string' ? state.statusText : 'Ready';
                        const isRunning = Boolean(state.isRunning);
                        const history = Array.isArray(state.history) ? state.history : [];

                        promptInput.value = prompt;
                        statusTextEl.textContent = statusText;
                        statusEl.dataset.running = String(isRunning);
                        askBtn.disabled = isRunning;
                        renderThread(history);
                        vscode.setState({ ...savedState, ...state });
                    };

                    const syncPromptState = () => {
                        const value = promptInput.value;
                        const nextState = { ...(vscode.getState() || {}), prompt: value };
                        vscode.setState(nextState);
                        vscode.postMessage({ type: 'promptChanged', value });
                    };

                    const submitPrompt = () => {
                        const value = promptInput.value.trim();
                        if (!value || askBtn.disabled) {
                            return;
                        }

                        vscode.setState({ ...(vscode.getState() || {}), prompt: value });
                        vscode.postMessage({ type: 'ask', value });
                    };

                    promptInput.value = typeof savedState.prompt === 'string' ? savedState.prompt : '';
                    if (Array.isArray(savedState.history)) {
                        renderThread(savedState.history);
                    }
                    if (typeof savedState.statusText === 'string') {
                        statusTextEl.textContent = savedState.statusText;
                    }
                    statusEl.dataset.running = String(Boolean(savedState.isRunning));
                    askBtn.disabled = Boolean(savedState.isRunning);

                    promptInput.addEventListener('input', syncPromptState);
                    promptInput.addEventListener('keydown', event => {
                        if (event.key === 'Enter' && !event.shiftKey) {
                            event.preventDefault();
                            submitPrompt();
                        }
                    });

                    askBtn.addEventListener('click', submitPrompt);

                    clearBtn.addEventListener('click', () => {
                        promptInput.value = '';
                        syncPromptState();
                        promptInput.focus();
                    });

                    for (const chip of document.querySelectorAll('.chip')) {
                        chip.addEventListener('click', () => {
                            const value = chip.dataset.prompt || '';
                            promptInput.value = value;
                            syncPromptState();
                            promptInput.focus();
                        });
                    }

                    window.addEventListener('message', event => {
                        if (event.data?.type === 'hydrate') {
                            applyState(event.data);
                        }
                    });
                </script>
            </body>
            </html>
        `;
    }
}
