import * as vscode from 'vscode';
import axios from 'axios';
import { SidebarProvider } from './SidebarProvider';

export function activate(context: vscode.ExtensionContext) {
    const sidebarProvider = new SidebarProvider(context.extensionUri);
    
    // ১. সাইডবার রেজিস্টার করা
    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider("coder.chatView", sidebarProvider)
    );

    // ২. কমান্ড রেজিস্টার করা (Sidebar বা Command Palette থেকে কল করা যাবে)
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
    const MAX_ITERATIONS = 10; // সর্বোচ্চ ১০ বার লুপ চলবে

    await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: "Agent Operating...",
        cancellable: true 
    }, async (progress, token) => {
        
        while (!isTaskFinished && iterationCount < MAX_ITERATIONS) {
            // ইউজার যদি 'Cancel' ক্লিক করে
            if (token.isCancellationRequested) break;

            try {
                const editor = vscode.window.activeTextEditor;
                const contextCode = editor ? editor.document.getText() : "";

                // এপিআই কল
                const response = await axios.post(API_URL, {
                    prompt: prompt,
                    context: contextCode,
                    filePath: editor?.document.fileName,
                    iteration: iterationCount
                });

                // জাভা ব্যাকএন্ড যদি সরাসরি স্ট্রিং পাঠায় তবে তা পার্স করা
                const responseData = typeof response.data === 'string' ? JSON.parse(response.data) : response.data;
                const { action, content, command, message } = responseData;
                
                if (message) {
                    progress.report({ message: message });
                }

                // এপিআই-এর ইন্সট্রাকশন অনুযায়ী কাজ করা
                if (action === 'write_file' && content) {
                    await handleWriteFile(content);
                } else if (action === 'run_terminal' && command) {
                    await handleTerminalCommand(command);
                } else if (action === 'stop' || !action) {
                    isTaskFinished = true;
                    vscode.window.showInformationMessage("✅ Agent has finished the task!");
                    break;
                }

                iterationCount++;
                
                // ১ সেকেন্ড বিরতি যেন এপিআই রেসপন্স প্রসেস হতে পারে
                await new Promise(resolve => setTimeout(resolve, 1000));

            } catch (error: any) {
                vscode.window.showErrorMessage("Agent Error: " + error.message);
                isTaskFinished = true; 
            }
        }

        if (iterationCount >= MAX_ITERATIONS && !isTaskFinished) {
            vscode.window.showWarningMessage("Agent stopped: Maximum iterations reached.");
        }
    });
}

// ফাইল লেখার হেল্পার ফাংশন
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

// টার্মিনাল কমান্ড চালানোর হেল্পার
let agentTerminal: vscode.Terminal | undefined;

async function handleTerminalCommand(command: string) {
    // আগের টার্মিনাল থাকলে সেটিই ব্যবহার করবে, নয়তো নতুন খুলবে
    if (!agentTerminal || agentTerminal.exitStatus !== undefined) {
        agentTerminal = vscode.window.createTerminal("Agent Terminal");
    }
    agentTerminal.show();
    agentTerminal.sendText(command);
}