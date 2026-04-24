// SidebarProvider.ts
import * as vscode from 'vscode';

export class SidebarProvider implements vscode.WebviewViewProvider {
    private _view?: vscode.WebviewView;
    private _currentPrompt = '';

    constructor(private readonly _extensionUri: vscode.Uri) {}

    resolveWebviewView(webviewView: vscode.WebviewView) {
        this._view = webviewView;
        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this._extensionUri]
        };

        webviewView.webview.html = this.getHtml();

        webviewView.webview.onDidReceiveMessage(data => {
            if (data.type === 'promptChanged') {
                this._currentPrompt = data.value ?? '';
                return;
            }

            if (data.type === 'ask') {
                this._currentPrompt = data.value ?? '';
                vscode.commands.executeCommand('coder.runAgent', this._currentPrompt);
            }
        });
    }

    private getHtml() {
        const escapedPrompt = this.escapeHtml(this._currentPrompt);

        return `
            <!DOCTYPE html>
            <html lang="en">
            <head>
                <style>
                    body { font-family: sans-serif; padding: 10px; color: var(--vscode-foreground); }
                    input { width: 100%; background: var(--vscode-input-background); color: var(--vscode-input-foreground); border: 1px solid var(--vscode-input-border); padding: 5px; }
                    button { width: 100%; margin-top: 10px; cursor: pointer; background: var(--vscode-button-background); color: var(--vscode-button-foreground); border: none; padding: 8px; }
                    #log { margin-top: 15px; font-size: 0.9em; opacity: 0.8; }
                </style>
            </head>
            <body>
                <input type="text" id="prompt" placeholder="Ask the agent..." value="${escapedPrompt}" />
                <button id="askBtn">Ask Agent</button>
                <div id="log"></div>
                <script>
                    const vscode = acquireVsCodeApi();
                    const promptInput = document.getElementById('prompt');
                    const savedState = vscode.getState();

                    if (savedState && typeof savedState.prompt === 'string') {
                        promptInput.value = savedState.prompt;
                    }

                    const syncPromptState = () => {
                        const value = promptInput.value;
                        vscode.setState({ prompt: value });
                        vscode.postMessage({ type: 'promptChanged', value });
                    };

                    promptInput.addEventListener('input', syncPromptState);

                    document.getElementById('askBtn').addEventListener('click', () => {
                        const val = promptInput.value;
                        vscode.setState({ prompt: val });
                        vscode.postMessage({ type: 'ask', value: val });
                    });
                </script>
            </body>
            </html>
        `;
    }

    private escapeHtml(value: string) {
        return value
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }
}
