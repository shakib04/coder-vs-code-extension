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

                    .activity-list {
                        display: grid;
                        gap: 8px;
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

                    <div class="panel">
                        <div class="activity-title">Recent Activity</div>
                        <div id="activityList" class="activity-list"></div>
                    </div>
                </div>

                <script>
                    const statusRow = document.getElementById('statusRow');
                    const statusText = document.getElementById('statusText');
                    const draftText = document.getElementById('draftText');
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

                    window.addEventListener('message', event => {
                        if (event.data?.type !== 'hydrate') {
                            return;
                        }

                        const { prompt, statusText: stateText, isRunning, activity } = event.data;
                        statusRow.dataset.running = String(Boolean(isRunning));
                        statusText.textContent = typeof stateText === 'string' ? stateText : 'Ready';
                        draftText.textContent = prompt || 'No draft yet.';
                        renderActivity(Array.isArray(activity) ? activity : []);
                    });
                </script>
            </body>
            </html>
        `;
    }
}
