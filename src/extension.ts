// src/extension.ts

import * as vscode from 'vscode';
import axios from 'axios';
import { SidebarProvider } from './SidebarProvider';
import { handleWriteFile } from './FileManager';

export function activate(context: vscode.ExtensionContext) {
    const sidebarProvider = new SidebarProvider(context.extensionUri);

    // ১. সাইডবার রেজিস্টার করা
    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider("coder.chatView", sidebarProvider, {
            webviewOptions: {
                retainContextWhenHidden: true
            }
        })
    );

    // ২. কমান্ড রেজিস্টার করা (Sidebar বা Command Palette থেকে কল করা যাবে)
    let disposable = vscode.commands.registerCommand('coder.runAgent', async (sidebarPrompt?: string) => {
        const userPrompt = sidebarPrompt || await vscode.window.showInputBox({
            prompt: "What task should the Agent perform?"
        });

        if (!userPrompt) {
            return;
        }
        sidebarProvider.addUserMessage(userPrompt);
        sidebarProvider.setRunning(true, "Planning next step");
        await runAgentLoop(userPrompt, sidebarProvider);
    });

    context.subscriptions.push(disposable);
}

async function runAgentLoop(prompt: string, sidebarProvider: SidebarProvider) {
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
            if (token.isCancellationRequested) {
                sidebarProvider.setStatus("Cancelled");
                sidebarProvider.addAssistantMessage("Stopped the current run.");
                break;
            }

            try {
                const editor = vscode.window.activeTextEditor;
                const contextCode = editor ? editor.document.getText() : "";
                sidebarProvider.setStatus(`Reviewing ${editor?.document.fileName ? vscode.workspace.asRelativePath(editor.document.fileName) : 'current workspace'}`);

                // এপিআই কল
                const response = await axios.post(API_URL, {
                    prompt: prompt,
                    context: contextCode,
                    filePath: editor?.document.fileName,
                    iteration: iterationCount
                });

                // জাভা ব্যাকএন্ড যদি সরাসরি স্ট্রিং পাঠায় তবে তা পার্স করা
                const responseData = typeof response.data === 'string' ? JSON.parse(response.data) : response.data;
                const { action, content, command, message, path: targetPath } = responseData;

                if (message) {
                    progress.report({ message: message });
                    sidebarProvider.setStatus(message);
                }

                // এপিআই-এর ইন্সট্রাকশন অনুযায়ী কাজ করা
                if (action === 'write_file' && content) {
                    const finalPath = targetPath || editor?.document.fileName || "new_file.ts";
                    await handleWriteFile(content, finalPath);
                    sidebarProvider.addAssistantMessage(`Updated ${vscode.workspace.asRelativePath(finalPath)}.`);
                } else if (action === 'run_terminal' && command) {
                    await handleTerminalCommand(command);
                    sidebarProvider.addAssistantMessage(`Ran terminal command: ${command}`);
                } else if (action === 'stop' || !action) {
                    isTaskFinished = true;
                    sidebarProvider.addAssistantMessage(message || "Task complete.");
                    sidebarProvider.clearPrompt();
                    sidebarProvider.setRunning(false, "Finished");
                    vscode.window.showInformationMessage("✅ Agent has finished the task!");
                    break;
                }

                iterationCount++;

                // ১ সেকেন্ড বিরতি যেন এপিআই রেসপন্স প্রসেস হতে পারে
                await new Promise(resolve => setTimeout(resolve, 1000));

            } catch (error: any) {
                sidebarProvider.addAssistantMessage(`Agent error: ${error.message}`);
                sidebarProvider.setRunning(false, "Error");
                vscode.window.showErrorMessage("Agent Error: " + error.message);
                isTaskFinished = true;
            }
        }

        if (iterationCount >= MAX_ITERATIONS && !isTaskFinished) {
            sidebarProvider.addAssistantMessage("Stopped after reaching the maximum number of iterations.");
            sidebarProvider.setRunning(false, "Iteration limit reached");
            vscode.window.showWarningMessage("Agent stopped: Maximum iterations reached.");
        }
    });

    if (!isTaskFinished) {
        sidebarProvider.setRunning(false, "Ready");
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
