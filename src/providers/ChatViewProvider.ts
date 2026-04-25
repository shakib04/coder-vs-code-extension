import * as vscode from 'vscode';
import { AgentSession, AgentSessionSnapshot } from '../state/AgentSession';

export class ChatViewProvider implements vscode.WebviewViewProvider {
    private view?: vscode.WebviewView;
    private unsubscribe?: () => void;

    constructor(private readonly session: AgentSession) {}

    resolveWebviewView(webviewView: vscode.WebviewView) {
        this.view = webviewView;
        webviewView.webview.options = {
            enableScripts: true
        };

        webviewView.webview.html = this.getHtml();
        this.unsubscribe?.();
        this.unsubscribe = this.session.subscribe(snapshot => {
            this.postState(snapshot);
        });

        webviewView.onDidDispose(() => {
            this.view = undefined;
            this.unsubscribe?.();
            this.unsubscribe = undefined;
        });

        webviewView.webview.onDidReceiveMessage(data => {
            if (data.type === 'promptChanged') {
                this.session.setPrompt(data.value ?? '');
                return;
            }

            if (data.type === 'ask') {
                const prompt = (data.value ?? '').trim();
                this.session.setPrompt(prompt);
                vscode.commands.executeCommand('coder.sendChat', prompt);
                return;
            }

            if (data.type === 'quickPrompt') {
                this.session.setPrompt(data.value ?? '');
                return;
            }

            if (data.type === 'pickFiles') {
                vscode.commands.executeCommand('coder.selectContextFiles');
                return;
            }

            if (data.type === 'clearFiles') {
                this.session.clearSelectedFiles();
            }
        });
    }

    private postState(snapshot: AgentSessionSnapshot) {
        this.view?.webview.postMessage({
            type: 'hydrate',
            ...snapshot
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
                            linear-gradient(180deg, color-mix(in srgb, var(--vscode-button-background) 10%, transparent), transparent 28%),
                            var(--vscode-sideBar-background);
                    }

                    .app {
                        display: grid;
                        grid-template-rows: auto auto 1fr auto;
                        min-height: 100vh;
                        gap: 12px;
                        padding: 14px;
                    }

                    .hero {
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
                        line-height: 1.45;
                        color: var(--vscode-descriptionForeground);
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

                    .context-bar {
                        display: grid;
                        gap: 8px;
                    }

                    .context-actions {
                        display: flex;
                        gap: 8px;
                    }

                    .chip {
                        flex: 0 0 auto;
                        border: 1px solid var(--vscode-widget-border, var(--vscode-input-border));
                        border-radius: 999px;
                        background: color-mix(in srgb, var(--vscode-editor-background) 88%, transparent);
                        color: var(--vscode-foreground);
                        padding: 8px 11px;
                        font: inherit;
                        font-size: 12px;
                        cursor: pointer;
                    }

                    .chip:hover {
                        background: color-mix(in srgb, var(--vscode-button-background) 12%, var(--vscode-editor-background));
                    }

                    .file-list {
                        display: flex;
                        flex-wrap: wrap;
                        gap: 8px;
                    }

                    .file-pill {
                        display: inline-flex;
                        align-items: center;
                        max-width: 100%;
                        border: 1px solid var(--vscode-widget-border, var(--vscode-input-border));
                        border-radius: 999px;
                        padding: 6px 10px;
                        font-size: 12px;
                        background: color-mix(in srgb, var(--vscode-button-background) 10%, var(--vscode-editor-background));
                    }

                    .file-empty {
                        font-size: 12px;
                        color: var(--vscode-descriptionForeground);
                    }

                    .thread {
                        overflow-y: auto;
                        display: flex;
                        flex-direction: column;
                        gap: 10px;
                        padding-right: 4px;
                    }

                    .message {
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
                        background: color-mix(in srgb, var(--vscode-button-background) 15%, var(--vscode-editor-background));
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
                        background: color-mix(in srgb, var(--vscode-input-background) 92%, transparent);
                        overflow: hidden;
                    }

                    textarea {
                        width: 100%;
                        min-height: 104px;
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
                    <div class="hero">
                        <div class="eyebrow">Chat</div>
                        <div class="title">Talk To Your Workspace</div>
                        <div class="subtitle">Keep the task thread alive while you move across files and edits.</div>
                    </div>

                    <div class="quick-prompts">
                        <button class="chip" data-prompt="Fix the bug in the current file and explain the change.">Fix bug</button>
                        <button class="chip" data-prompt="Refactor the selected code to improve readability.">Refactor</button>
                        <button class="chip" data-prompt="Add tests for the current feature and patch failures.">Add tests</button>
                    </div>

                    <div class="context-bar">
                        <div class="context-actions">
                            <button id="pickFilesBtn" class="ghost-button" type="button">Select Files</button>
                            <button id="clearFilesBtn" class="ghost-button" type="button">Clear Files</button>
                        </div>
                        <div id="fileList" class="file-list"></div>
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
                    const pickFilesBtn = document.getElementById('pickFilesBtn');
                    const clearFilesBtn = document.getElementById('clearFilesBtn');
                    const fileList = document.getElementById('fileList');
                    const thread = document.getElementById('thread');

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

                    const renderSelectedFiles = (selectedFiles) => {
                        fileList.replaceChildren();

                        if (!Array.isArray(selectedFiles) || selectedFiles.length === 0) {
                            const empty = document.createElement('div');
                            empty.className = 'file-empty';
                            empty.textContent = 'Using the active editor when no files are selected.';
                            fileList.appendChild(empty);
                            return;
                        }

                        for (const file of selectedFiles) {
                            const pill = document.createElement('div');
                            pill.className = 'file-pill';
                            pill.textContent = file;
                            fileList.appendChild(pill);
                        }
                    };

                    const syncPromptState = () => {
                        vscode.postMessage({ type: 'promptChanged', value: promptInput.value });
                    };

                    const submitPrompt = () => {
                        const value = promptInput.value.trim();
                        if (!value || askBtn.disabled) {
                            return;
                        }

                        vscode.postMessage({ type: 'ask', value });
                    };

                    promptInput.addEventListener('input', syncPromptState);
                    promptInput.addEventListener('keydown', event => {
                        if (event.key === 'Enter' && !event.shiftKey) {
                            event.preventDefault();
                            submitPrompt();
                        }
                    });

                    askBtn.addEventListener('click', submitPrompt);
                    pickFilesBtn.addEventListener('click', () => vscode.postMessage({ type: 'pickFiles' }));
                    clearFilesBtn.addEventListener('click', () => vscode.postMessage({ type: 'clearFiles' }));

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
                        if (event.data?.type !== 'hydrate') {
                            return;
                        }

                        const { prompt, history, isRunning, selectedFiles } = event.data;
                        promptInput.value = typeof prompt === 'string' ? prompt : '';
                        askBtn.disabled = Boolean(isRunning);
                        pickFilesBtn.disabled = Boolean(isRunning);
                        clearFilesBtn.disabled = Boolean(isRunning);
                        renderThread(Array.isArray(history) ? history : []);
                        renderSelectedFiles(selectedFiles);
                    });
                </script>
            </body>
            </html>
        `;
    }
}
