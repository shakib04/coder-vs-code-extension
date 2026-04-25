import * as vscode from 'vscode';
import { AgentSession, AgentSessionSnapshot } from '../state/AgentSession';

export class AgentViewProvider implements vscode.WebviewViewProvider {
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
                vscode.commands.executeCommand('coder.runAgent', prompt);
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
                            radial-gradient(circle at top, color-mix(in srgb, var(--vscode-button-background) 13%, transparent) 0%, transparent 44%),
                            var(--vscode-sideBar-background);
                    }

                    .app {
                        display: grid;
                        gap: 12px;
                        min-height: 100vh;
                        padding: 14px;
                        align-content: start;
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

                    .panel {
                        display: grid;
                        gap: 10px;
                        border: 1px solid var(--vscode-widget-border, transparent);
                        border-radius: 8px;
                        padding: 12px;
                        background: color-mix(in srgb, var(--vscode-editor-background) 92%, transparent);
                    }

                    .status-row {
                        display: flex;
                        align-items: center;
                        gap: 10px;
                    }

                    .status-dot {
                        width: 10px;
                        height: 10px;
                        border-radius: 999px;
                        background: var(--vscode-terminal-ansiGreen);
                        box-shadow: 0 0 0 4px color-mix(in srgb, var(--vscode-terminal-ansiGreen) 16%, transparent);
                    }

                    .status-row[data-running="true"] .status-dot {
                        background: var(--vscode-terminal-ansiYellow);
                        box-shadow: 0 0 0 4px color-mix(in srgb, var(--vscode-terminal-ansiYellow) 18%, transparent);
                    }

                    .status-copy {
                        display: grid;
                        gap: 2px;
                    }

                    .status-label {
                        font-size: 11px;
                        letter-spacing: 0.08em;
                        text-transform: uppercase;
                        color: var(--vscode-descriptionForeground);
                    }

                    .status-text {
                        font-size: 13px;
                        line-height: 1.45;
                    }

                    .draft {
                        display: grid;
                        gap: 6px;
                    }

                    .draft-label,
                    .activity-title {
                        font-size: 11px;
                        letter-spacing: 0.08em;
                        text-transform: uppercase;
                        color: var(--vscode-descriptionForeground);
                    }

                    .draft-text {
                        font-size: 13px;
                        line-height: 1.45;
                        white-space: pre-wrap;
                        word-break: break-word;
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

                    .activity-list {
                        display: grid;
                        gap: 8px;
                    }

                    .composer {
                        border: 1px solid var(--vscode-input-border);
                        border-radius: 8px;
                        background: color-mix(in srgb, var(--vscode-input-background) 92%, transparent);
                        overflow: hidden;
                    }

                    textarea {
                        width: 100%;
                        min-height: 96px;
                        max-height: 200px;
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

                    .activity-item {
                        display: grid;
                        gap: 4px;
                        padding-top: 8px;
                        border-top: 1px solid color-mix(in srgb, var(--vscode-widget-border, var(--vscode-input-border)) 70%, transparent);
                    }

                    .activity-item:first-child {
                        padding-top: 0;
                        border-top: 0;
                    }

                    .activity-label {
                        font-size: 12px;
                        font-weight: 600;
                    }

                    .activity-detail {
                        font-size: 12px;
                        line-height: 1.45;
                        color: var(--vscode-descriptionForeground);
                        word-break: break-word;
                    }
                </style>
            </head>
            <body>
                <div class="app">
                    <div class="hero">
                        <div class="eyebrow">Agent</div>
                        <div class="title">Execution Panel</div>
                        <div class="subtitle">Watch the current run, prompt draft, and recent actions as they happen.</div>
                    </div>

                    <div class="panel">
                        <div id="statusRow" class="status-row" data-running="false">
                            <div class="status-dot"></div>
                            <div class="status-copy">
                                <div class="status-label">State</div>
                                <div id="statusText" class="status-text">Ready</div>
                            </div>
                        </div>
                    </div>

                    <div class="panel draft">
                        <div class="draft-label">Draft Prompt</div>
                        <div id="draftText" class="draft-text">No draft yet.</div>
                    </div>

                    <div class="panel draft">
                        <div class="draft-label">Selected Files</div>
                        <div class="actions">
                            <button id="pickFilesBtn" class="ghost-button" type="button">Select Files</button>
                            <button id="clearFilesBtn" class="ghost-button" type="button">Clear Files</button>
                        </div>
                        <div id="fileList" class="file-list"></div>
                    </div>

                    <div class="composer">
                        <textarea id="prompt" placeholder="Send a task from the Agent view..."></textarea>
                        <div class="composer-footer">
                            <div class="hint">Enter to send, Shift+Enter for a new line</div>
                            <div class="actions">
                                <button id="clearBtn" class="ghost-button" type="button">Clear</button>
                                <button id="askBtn" class="primary-button" type="button">Run</button>
                            </div>
                        </div>
                    </div>

                    <div class="panel">
                        <div class="activity-title">Recent Activity</div>
                        <div id="activityList" class="activity-list"></div>
                    </div>
                </div>

                <script>
                    const vscode = acquireVsCodeApi();
                    const statusRow = document.getElementById('statusRow');
                    const statusText = document.getElementById('statusText');
                    const draftText = document.getElementById('draftText');
                    const promptInput = document.getElementById('prompt');
                    const askBtn = document.getElementById('askBtn');
                    const clearBtn = document.getElementById('clearBtn');
                    const pickFilesBtn = document.getElementById('pickFilesBtn');
                    const clearFilesBtn = document.getElementById('clearFilesBtn');
                    const fileList = document.getElementById('fileList');
                    const activityList = document.getElementById('activityList');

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

                    window.addEventListener('message', event => {
                        if (event.data?.type !== 'hydrate') {
                            return;
                        }

                        const { prompt, statusText: stateText, isRunning, agentActivity, selectedFiles } = event.data;
                        statusRow.dataset.running = String(Boolean(isRunning));
                        statusText.textContent = typeof stateText === 'string' ? stateText : 'Ready';
                        draftText.textContent = prompt || 'No draft yet.';
                        promptInput.value = typeof prompt === 'string' ? prompt : '';
                        askBtn.disabled = Boolean(isRunning);
                        pickFilesBtn.disabled = Boolean(isRunning);
                        clearFilesBtn.disabled = Boolean(isRunning);
                        renderSelectedFiles(selectedFiles);
                        renderActivity(Array.isArray(agentActivity) ? agentActivity : []);
                    });
                </script>
            </body>
            </html>
        `;
    }
}
