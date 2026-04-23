// SidebarProvider.ts
import * as vscode from 'vscode';

export class SidebarProvider implements vscode.WebviewViewProvider {
    constructor(private readonly _extensionUri: vscode.Uri) {}

    resolveWebviewView(webviewView: vscode.WebviewView) {
        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this._extensionUri]
        };

        webviewView.webview.html = `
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
                <input type="text" id="prompt" placeholder="Ask the agent..." />
                <button id="askBtn">Ask Agent</button>
                <div id="log"></div>
                <script>
                    const vscode = acquireVsCodeApi();
                    document.getElementById('askBtn').addEventListener('click', () => {
                        const val = document.getElementById('prompt').value;
                        vscode.postMessage({ type: 'ask', value: val });
                    });
                </script>
            </body>
            </html>
        `;

        webviewView.webview.onDidReceiveMessage(data => {
            if (data.type === 'ask') {
                // Call the command we defined in extension.ts
                vscode.commands.executeCommand('coder.runAgent', data.value);
            }
        });
    }
}