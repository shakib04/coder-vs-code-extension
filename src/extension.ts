// extension.ts
import * as vscode from 'vscode';
import axios from 'axios';
import { SidebarProvider } from './SidebarProvider';

export function activate(context: vscode.ExtensionContext) {
    const sidebarProvider = new SidebarProvider(context.extensionUri);
    
    // Register Sidebar
    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider("coder.chatView", sidebarProvider)
    );

    // Update Command to accept an optional prompt from sidebar
    let disposable = vscode.commands.registerCommand('coder.runAgent', async (sidebarPrompt?: string) => {
        const userPrompt = sidebarPrompt || await vscode.window.showInputBox({ 
            prompt: "What task should the Agent perform?" 
        });

        if (!userPrompt) return;
        await runAgentLoop(userPrompt);
    });

    context.subscriptions.push(disposable);
}

async function runAgentLoop(prompt: string) {
    const API_URL = "http://localhost:8081/api/code";
    let isTaskFinished = false;

    // Show a progress bar so the user knows the agent is "thinking"
    await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: "Agent Operating...",
        cancellable: true
    }, async (progress) => {
        
        while (!isTaskFinished) {
            try {
                // 1. GATHER CONTEXT (Current File)
                const editor = vscode.window.activeTextEditor;
                const contextCode = editor ? editor.document.getText() : "";

                // 2. ASK THE LOCAL API
                const response = await axios.post(API_URL, {
                    prompt: prompt,
                    context: contextCode,
                    filePath: editor?.document.fileName
                });

                const { action, content, command, message } = response.data;
                progress.report({ message: message || "Executing action..." });

                // 3. ACT BASED ON API RESPONSE
                if (action === 'write_file') {
                    await handleWriteFile(content);
                } else if (action === 'run_terminal') {
                    await handleTerminalCommand(command);
                } else if (action === 'stop') {
                    isTaskFinished = true;
                    vscode.window.showInformationMessage("Task Completed!");
                }

            } catch (error: any) {
                vscode.window.showErrorMessage("Agent Error: " + error.message);
                break; 
            }
        }
    });
}

// Helper: Writing files safely
async function handleWriteFile(content: string) {
    const editor = vscode.window.activeTextEditor;
    if (editor) {
        const fullRange = new vscode.Range(
            editor.document.positionAt(0),
            editor.document.positionAt(editor.document.getText().length)
        );
        await editor.edit(editBuilder => {
            editBuilder.replace(fullRange, content);
        });
    }
}

// Helper: Running terminal commands
async function handleTerminalCommand(command: string) {
    const terminal = vscode.window.activeTerminal || vscode.window.createTerminal("Agent Terminal");
    terminal.show();
    terminal.sendText(command);
}