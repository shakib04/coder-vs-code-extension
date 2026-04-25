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
                return;
            }

            if (data.type === 'copyCode') {
                vscode.commands.executeCommand('coder.copyCodeSnippet', data.value ?? '');
                return;
            }

            if (data.type === 'insertCode') {
                vscode.commands.executeCommand('coder.insertCodeSnippet', data.value ?? '');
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
                        grid-template-rows: auto auto auto 1fr auto;
                        min-height: 100vh;
                        gap: 12px;
                        padding: 14px;
                    }

                    .hero {
                        display: grid;
                        gap: 4px;
                    }

                    .topbar {
                        display: flex;
                        align-items: flex-start;
                        justify-content: space-between;
                        gap: 12px;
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

                    .context-bar {
                        display: flex;
                        align-items: center;
                        gap: 8px;
                        min-width: 0;
                    }

                    .context-actions {
                        display: flex;
                        gap: 8px;
                        flex: 0 0 auto;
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
                        flex-wrap: nowrap;
                        gap: 6px;
                        overflow-x: auto;
                        min-width: 0;
                        scrollbar-width: none;
                    }

                    .file-list::-webkit-scrollbar {
                        display: none;
                    }

                    .file-pill {
                        display: inline-flex;
                        align-items: center;
                        max-width: 160px;
                        overflow: hidden;
                        text-overflow: ellipsis;
                        white-space: nowrap;
                        border: 1px solid var(--vscode-widget-border, var(--vscode-input-border));
                        border-radius: 999px;
                        padding: 4px 8px;
                        font-size: 11px;
                        background: color-mix(in srgb, var(--vscode-button-background) 10%, var(--vscode-editor-background));
                    }

                    .file-empty {
                        font-size: 11px;
                        color: var(--vscode-descriptionForeground);
                    }

                    .activity-panel {
                        display: grid;
                        gap: 8px;
                        padding: 10px 12px;
                        border: 1px solid var(--vscode-widget-border, transparent);
                        border-radius: 8px;
                        background: color-mix(in srgb, var(--vscode-editor-background) 92%, transparent);
                    }

                    .activity-title {
                        font-size: 11px;
                        letter-spacing: 0.08em;
                        text-transform: uppercase;
                        color: var(--vscode-descriptionForeground);
                    }

                    .activity-list {
                        display: grid;
                        gap: 8px;
                    }

                    .activity-item {
                        display: grid;
                        gap: 2px;
                    }

                    .activity-label {
                        font-size: 12px;
                        font-weight: 600;
                    }

                    .activity-detail {
                        font-size: 12px;
                        line-height: 1.4;
                        color: var(--vscode-descriptionForeground);
                        word-break: break-word;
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
                        width: fit-content;
                        max-width: min(92%, 680px);
                        padding: 10px 12px;
                        border-radius: 8px;
                        border: 1px solid var(--vscode-widget-border, transparent);
                    }

                    .message[data-role="assistant"] {
                        align-self: flex-start;
                        background: color-mix(in srgb, var(--vscode-editor-background) 92%, transparent);
                    }

                    .message[data-role="user"] {
                        align-self: flex-end;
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

                    .message-text[data-format="html"] {
                        white-space: normal;
                    }

                    .message-text[data-format="html"] pre {
                        position: relative;
                        overflow-x: auto;
                        margin: 0;
                        padding: 40px 10px 10px;
                        border-radius: 8px;
                        background: color-mix(in srgb, var(--vscode-editor-background) 88%, black);
                    }

                    .message-text[data-format="html"] code {
                        font-family: var(--vscode-editor-font-family);
                    }

                    .code-toolbar {
                        position: absolute;
                        top: 8px;
                        right: 8px;
                        display: flex;
                        gap: 6px;
                    }

                    .code-action {
                        border: 1px solid color-mix(in srgb, var(--vscode-widget-border, var(--vscode-input-border)) 70%, transparent);
                        border-radius: 6px;
                        padding: 3px 8px;
                        background: color-mix(in srgb, var(--vscode-editor-background) 88%, transparent);
                        color: var(--vscode-foreground);
                        font: inherit;
                        font-size: 11px;
                        cursor: pointer;
                    }

                    .code-action:hover {
                        background: color-mix(in srgb, var(--vscode-button-background) 12%, var(--vscode-editor-background));
                    }

                    .message-text[data-format="html"] p:first-child,
                    .message-text[data-format="html"] h1:first-child,
                    .message-text[data-format="html"] h2:first-child,
                    .message-text[data-format="html"] h3:first-child {
                        margin-top: 0;
                    }

                    .message-text[data-format="html"] p:last-child,
                    .message-text[data-format="html"] ul:last-child,
                    .message-text[data-format="html"] ol:last-child,
                    .message-text[data-format="html"] pre:last-child {
                        margin-bottom: 0;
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
                    <div class="topbar">
                        <div class="hero">
                            <div class="eyebrow">Chat</div>
                            <div class="title">Talk To Your Workspace</div>
                            <div class="subtitle">Keep the task thread alive while you move across files and edits.</div>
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

                    <div class="context-bar">
                        <div class="context-actions">
                            <button id="pickFilesBtn" class="ghost-button" type="button">Select Files</button>
                            <button id="clearFilesBtn" class="ghost-button" type="button">Clear Files</button>
                        </div>
                        <div id="fileList" class="file-list"></div>
                    </div>

                    <div class="activity-panel">
                        <div class="activity-title">Recent Activity</div>
                        <div id="activityList" class="activity-list"></div>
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
                    const activityList = document.getElementById('activityList');
                    const thread = document.getElementById('thread');
                    const statusEl = document.getElementById('status');
                    const statusTextEl = document.getElementById('statusText');

                    const sanitizeHtml = (html) => {
                        const template = document.createElement('template');
                        template.innerHTML = html;

                        for (const element of template.content.querySelectorAll('script, iframe, object, embed, link, meta')) {
                            element.remove();
                        }

                        for (const element of template.content.querySelectorAll('*')) {
                            for (const attribute of [...element.attributes]) {
                                const name = attribute.name.toLowerCase();
                                const value = attribute.value.trim().toLowerCase();

                                if (name.startsWith('on')) {
                                    element.removeAttribute(attribute.name);
                                    continue;
                                }

                                if ((name === 'href' || name === 'src') && value.startsWith('javascript:')) {
                                    element.removeAttribute(attribute.name);
                                }
                            }
                        }

                        return template.innerHTML;
                    };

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
                            text.dataset.format = entry.format === 'html' ? 'html' : 'text';

                            if (entry.format === 'html' && entry.role === 'assistant') {
                                text.innerHTML = sanitizeHtml(entry.text);
                            } else {
                                text.textContent = entry.text;
                            }

                            message.append(role, text);
                            thread.appendChild(message);
                        }

                        enhanceCodeBlocks();
                        thread.scrollTop = thread.scrollHeight;
                    };

                    const enhanceCodeBlocks = () => {
                        for (const pre of thread.querySelectorAll('.message-text[data-format="html"] pre')) {
                            if (pre.querySelector('.code-toolbar')) {
                                continue;
                            }

                            const code = pre.querySelector('code');
                            const snippet = code ? code.textContent || '' : pre.textContent || '';
                            const toolbar = document.createElement('div');
                            toolbar.className = 'code-toolbar';

                            const copyButton = document.createElement('button');
                            copyButton.className = 'code-action';
                            copyButton.type = 'button';
                            copyButton.textContent = 'Copy';
                            copyButton.addEventListener('click', () => {
                                vscode.postMessage({ type: 'copyCode', value: snippet });
                            });

                            const insertButton = document.createElement('button');
                            insertButton.className = 'code-action';
                            insertButton.type = 'button';
                            insertButton.textContent = 'Insert';
                            insertButton.addEventListener('click', () => {
                                vscode.postMessage({ type: 'insertCode', value: snippet });
                            });

                            toolbar.append(copyButton, insertButton);
                            pre.prepend(toolbar);
                        }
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

                    const renderActivity = (activity) => {
                        activityList.replaceChildren();

                        for (const entry of activity) {
                            const item = document.createElement('div');
                            item.className = 'activity-item';

                            const label = document.createElement('div');
                            label.className = 'activity-label';
                            label.textContent = entry.label;

                            const detail = document.createElement('div');
                            detail.className = 'activity-detail';
                            detail.textContent = entry.detail;

                            item.append(label, detail);
                            activityList.appendChild(item);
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

                        const { prompt, history, isRunning, selectedFiles, statusText, chatActivity } = event.data;
                        promptInput.value = typeof prompt === 'string' ? prompt : '';
                        askBtn.disabled = Boolean(isRunning);
                        pickFilesBtn.disabled = Boolean(isRunning);
                        clearFilesBtn.disabled = Boolean(isRunning);
                        statusEl.dataset.running = String(Boolean(isRunning));
                        statusTextEl.textContent = typeof statusText === 'string' ? statusText : 'Ready';
                        renderThread(Array.isArray(history) ? history : []);
                        renderSelectedFiles(selectedFiles);
                        renderActivity(Array.isArray(chatActivity) ? chatActivity : []);
                    });
                </script>
            </body>
            </html>
        `;
    }
}
