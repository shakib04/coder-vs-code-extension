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
    let iterationCount = 0;
    const MAX_ITERATIONS = 5; // আপনার লিনোভো পিসির সেফটির জন্য লিমিট দিন

    await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: "Agent Operating...",
        cancellable: true // ইউজার চাইলে স্টপ করতে পারবে
    }, async (progress, token) => {
        
        // token.onCancellationRequested(() => { isTaskFinished = true; });

        while (!isTaskFinished && iterationCount < MAX_ITERATIONS) {
            // ইউজার যদি নোটিফিকেশনের 'Cancel' বাটনে ক্লিক করে
            if (token.isCancellationRequested) break;

            try {
                const editor = vscode.window.activeTextEditor;
                const contextCode = editor ? editor.document.getText() : "";

                const response = await axios.post(API_URL, {
                    prompt: prompt,
                    context: contextCode,
                    filePath: editor?.document.fileName,
                    iteration: iterationCount // এপিআই-কে জানান এটা কততম কল
                });

                const { action, content, command, message } = response.data;
                
                if (message) progress.report({ message: message });

                // অ্যাকশন অনুযায়ী কাজ
                if (action === 'write_file') {
                    await handleWriteFile(content);
                    // ফাইল লেখার পর কি লুপ থামবে? 
                    // যদি এপিআই আরও কাজ করতে চায় তবে লুপ চলবে
                } else if (action === 'run_terminal') {
                    await handleTerminalCommand(command);
                } else if (action === 'stop' || !action) { // যদি এপিআই stop পাঠায় বা কিছু না পাঠায়
                    isTaskFinished = true;
                    vscode.window.showInformationMessage("Task Completed!");
                    break;
                }

                iterationCount++;
                
                // এপিআই-কে একটু শ্বাস নেওয়ার সময় দিন (১ সেকেন্ড বিরতি)
                await new Promise(resolve => setTimeout(resolve, 1000));

            } catch (error: any) {
                vscode.window.showErrorMessage("Agent Error: " + error.message);
                isTaskFinished = true; 
            }
        }

        if (iterationCount >= MAX_ITERATIONS) {
            vscode.window.showWarningMessage("Agent stopped: Maximum iterations reached.");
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
let agentTerminal: vscode.Terminal | undefined;

async function handleTerminalCommand(command: string) {
    if (!agentTerminal || agentTerminal.exitStatus !== undefined) {
        agentTerminal = vscode.window.createTerminal("Agent Terminal");
    }
    agentTerminal.show();
    agentTerminal.sendText(command);
}
