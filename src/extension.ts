// src/extension.ts

import * as vscode from 'vscode';
import axios from 'axios';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { handleWriteFile } from './FileManager';
import { AgentViewProvider } from './providers/AgentViewProvider';
import { ChatViewProvider } from './providers/ChatViewProvider';
import { AgentSession } from './state/AgentSession';

type ChatRequestInput = string | {
    displayPrompt: string;
    prompt: string;
};

const execFileAsync = promisify(execFile);

export function activate(context: vscode.ExtensionContext) {
    const session = new AgentSession();
    const chatViewProvider = new ChatViewProvider(session);
    const agentViewProvider = new AgentViewProvider(session);

    // ১. সাইডবার ভিউগুলো রেজিস্টার করা
    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider("coder.chatView", chatViewProvider, {
            webviewOptions: {
                retainContextWhenHidden: true
            }
        }),
        vscode.window.registerWebviewViewProvider("coder.agentView", agentViewProvider, {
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
        session.addUserMessage(userPrompt);
        session.addAgentActivity('Task queued', userPrompt);
        session.setRunning(true, "Planning next step");
        await runAgentLoop(userPrompt, session);
    });

    const chatDisposable = vscode.commands.registerCommand('coder.sendChat', async (chatInput?: ChatRequestInput) => {
        const defaultPrompt = typeof chatInput === 'string' ? chatInput : chatInput?.prompt;
        const displayPrompt = typeof chatInput === 'string' ? chatInput : chatInput?.displayPrompt;
        const userPrompt = defaultPrompt || await vscode.window.showInputBox({
            prompt: "What would you like to ask in chat?"
        });

        if (!userPrompt) {
            return;
        }

        session.addUserMessage(displayPrompt || userPrompt);
        session.addChatActivity('Chat request', displayPrompt || userPrompt);
        session.setRunning(true, "Thinking");
        await runChatRequest(userPrompt, session);
    });

    const chatWithSelectionDisposable = vscode.commands.registerCommand('coder.chatWithSelection', async () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
            vscode.window.showWarningMessage("Open a file and select some code first.");
            return;
        }

        const selectedCode = editor.document.getText(editor.selection).trim();
        if (!selectedCode) {
            vscode.window.showWarningMessage("Select some code first.");
            return;
        }

        const question = await vscode.window.showInputBox({
            prompt: "What do you want to ask about the selected code?",
            placeHolder: "Explain this code, find a bug, refactor it, optimize it..."
        });

        if (!question) {
            return;
        }

        const filePath = vscode.workspace.asRelativePath(editor.document.uri);
        const prompt = buildSelectionChatPrompt(question, selectedCode, filePath);
        await vscode.commands.executeCommand('coder.sendChat', {
            displayPrompt: question,
            prompt
        });
    });

    const selectFilesDisposable = vscode.commands.registerCommand('coder.selectContextFiles', async () => {
        const selectedFiles = await pickContextFiles(session.getSnapshot().selectedFiles);
        if (!selectedFiles) {
            return;
        }

        session.setSelectedFiles(selectedFiles);

        if (selectedFiles.length > 0) {
            session.addChatActivity('Context files selected', selectedFiles.join(', '));
            session.addAgentActivity('Context files selected', selectedFiles.join(', '));
        } else {
            session.addChatActivity('Context files cleared', 'Chat will fall back to the active editor.');
            session.addAgentActivity('Context files cleared', 'The agent will fall back to the active editor.');
        }
    });

    const copyCodeDisposable = vscode.commands.registerCommand('coder.copyCodeSnippet', async (code: string) => {
        await vscode.env.clipboard.writeText(code ?? '');
        vscode.window.showInformationMessage("Code snippet copied.");
    });

    const insertCodeDisposable = vscode.commands.registerCommand('coder.insertCodeSnippet', async (code: string) => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
            vscode.window.showWarningMessage("Open a file to insert the code snippet.");
            return;
        }

        await editor.edit(editBuilder => {
            for (const selection of editor.selections) {
                editBuilder.replace(selection, code ?? '');
            }
        });

        vscode.window.showInformationMessage("Code snippet inserted at the cursor.");
    });

    const gitCommitMessageDisposable = vscode.commands.registerCommand('coder.generateGitCommitMessage', async () => {
        const repositoryRoot = await getRepositoryRoot();
        if (!repositoryRoot) {
            vscode.window.showWarningMessage("No Git repository is available.");
            return;
        }

        const changes = await getGitChanges(repositoryRoot.fsPath);
        if (!changes || changes.files.length === 0 || !changes.diff.trim()) {
            vscode.window.showWarningMessage("No git changes found to summarize.");
            return;
        }

        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: "Generating Commit Message...",
            cancellable: false
        }, async progress => {
            try {
                progress.report({ message: "Reviewing git diff" });
                const response = await axios.post("http://localhost:8081/api/code/git-commit-message", {
                    changes: changes.diff,
                    files: changes.files
                });

                const responseData = parseChatResponse(response.data);
                const commitMessage = extractCommitMessage(responseData);
                const repository = await getGitRepository(repositoryRoot.fsPath);

                if (repository?.inputBox) {
                    repository.inputBox.value = commitMessage;
                    vscode.window.showInformationMessage("Git commit message generated.");
                    return;
                }

                await vscode.env.clipboard.writeText(commitMessage);
                vscode.window.showWarningMessage("Git commit box was not available. The generated message was copied to the clipboard.");
            } catch (error: any) {
                vscode.window.showErrorMessage("Commit Message Error: " + error.message);
            }
        });
    });

    context.subscriptions.push(
        disposable,
        chatDisposable,
        chatWithSelectionDisposable,
        selectFilesDisposable,
        copyCodeDisposable,
        insertCodeDisposable,
        gitCommitMessageDisposable
    );
}

async function runAgentLoop(prompt: string, session: AgentSession) {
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
                session.setStatus("Cancelled");
                session.addAgentActivity('Run cancelled', 'The current task was stopped from the progress notification.');
                session.addAssistantMessage("Stopped the current run.");
                break;
            }

            try {
                const contextSelection = await getAgentContext(session.getSnapshot().selectedFiles);
                const contextCode = contextSelection.context;
                const currentTarget = contextSelection.label;
                session.setStatus(`Reviewing ${currentTarget}`);
                session.addAgentActivity('Context synced', `Using ${currentTarget} for iteration ${iterationCount + 1}.`);

                // এপিআই কল
                const response = await axios.post(API_URL, {
                    prompt: prompt,
                    context: contextCode,
                    filePath: contextSelection.primaryFilePath,
                    selectedFiles: contextSelection.selectedFiles,
                    iteration: iterationCount
                });

                // জাভা ব্যাকএন্ড যদি সরাসরি স্ট্রিং পাঠায় তবে তা পার্স করা
                const responseData = typeof response.data === 'string' ? JSON.parse(response.data) : response.data;
                const { action, content, command, message, path: targetPath } = responseData;

                if (message) {
                    progress.report({ message: message });
                    session.setStatus(message);
                }

                // এপিআই-এর ইন্সট্রাকশন অনুযায়ী কাজ করা
                if (action === 'write_file' && content) {
                    const finalPath = targetPath || contextSelection.primaryFilePath || "new_file.ts";
                    await handleWriteFile(content, finalPath);
                    session.addAgentActivity('File updated', vscode.workspace.asRelativePath(finalPath));
                    session.addAssistantMessage(`Updated ${vscode.workspace.asRelativePath(finalPath)}.`);
                } else if (action === 'run_terminal' && command) {
                    await handleTerminalCommand(command);
                    session.addAgentActivity('Terminal command', command);
                    session.addAssistantMessage(`Ran terminal command: ${command}`);
                } else if (action === 'stop' || !action) {
                    isTaskFinished = true;
                    session.addAgentActivity('Run complete', message || 'Task complete.');
                    session.addAssistantMessage(message || "Task complete.");
                    session.clearPrompt();
                    session.setRunning(false, "Finished");
                    vscode.window.showInformationMessage("✅ Agent has finished the task!");
                    break;
                }

                iterationCount++;

                // ১ সেকেন্ড বিরতি যেন এপিআই রেসপন্স প্রসেস হতে পারে
                await new Promise(resolve => setTimeout(resolve, 1000));

            } catch (error: any) {
                session.addAgentActivity('Run failed', error.message);
                session.addAssistantMessage(`Agent error: ${error.message}`);
                session.setRunning(false, "Error");
                vscode.window.showErrorMessage("Agent Error: " + error.message);
                isTaskFinished = true;
            }
        }

        if (iterationCount >= MAX_ITERATIONS && !isTaskFinished) {
            session.addAgentActivity('Iteration limit reached', 'The agent stopped after hitting the maximum loop count.');
            session.addAssistantMessage("Stopped after reaching the maximum number of iterations.");
            session.setRunning(false, "Iteration limit reached");
            vscode.window.showWarningMessage("Agent stopped: Maximum iterations reached.");
        }
    });

    if (!isTaskFinished) {
        session.setRunning(false, "Ready");
    }
}

async function runChatRequest(prompt: string, session: AgentSession) {
    const API_URL = "http://localhost:8081/api/code/chat";

    await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: "Chat Running...",
        cancellable: false
    }, async progress => {
        try {
            const contextSelection = await getAgentContext(session.getSnapshot().selectedFiles);
            const contextLabel = `Chatting with ${contextSelection.label}`;
            session.setStatus(contextLabel);
            session.addChatActivity('Chat context', contextSelection.label);
            progress.report({ message: contextLabel });

            const response = await axios.post(API_URL, {
                prompt: prompt,
                context: contextSelection.context,
                filePath: contextSelection.primaryFilePath,
                selectedFiles: contextSelection.selectedFiles
            });

            const responseData = parseChatResponse(response.data);
            const reply = extractChatMessage(responseData);

            progress.report({ message: "Rendering response" });
            session.addAssistantMessage(reply, 'html');
            session.addChatActivity('Chat response', contextSelection.label);
            session.clearPrompt();
            session.setRunning(false, "Ready");
            vscode.window.showInformationMessage("Chat response received successfully.");
        } catch (error: any) {
            session.addChatActivity('Chat failed', error.message);
            session.addAssistantMessage(`Chat error: ${error.message}`);
            session.setRunning(false, "Error");
            vscode.window.showErrorMessage("Chat Error: " + error.message);
        }
    });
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

async function pickContextFiles(currentSelection: string[]) {
    const workspaceFiles = await vscode.workspace.findFiles(
        '**/*',
        '**/{node_modules,dist,out,.git,coverage,.next}/**',
        300
    );

    const items = workspaceFiles.map(file => {
        const relativePath = vscode.workspace.asRelativePath(file);
        return {
            label: relativePath,
            picked: currentSelection.includes(relativePath),
            uri: file
        };
    });

    const pickedItems = await vscode.window.showQuickPick(items, {
        canPickMany: true,
        title: 'Select files for agent context',
        placeHolder: 'Choose one or more files to include in the agent run'
    });

    if (!pickedItems) {
        return undefined;
    }

    return pickedItems.map(item => item.label);
}

async function getAgentContext(selectedFiles: string[]) {
    if (selectedFiles.length > 0) {
        const contextParts: string[] = [];
        const resolvedFiles: string[] = [];

        for (const relativePath of selectedFiles) {
            const fileUri = getWorkspaceFileUri(relativePath);
            if (!fileUri) {
                continue;
            }

            const content = await vscode.workspace.fs.readFile(fileUri);
            contextParts.push(`FILE: ${relativePath}\n${Buffer.from(content).toString('utf8')}`);
            resolvedFiles.push(fileUri.fsPath);
        }

        if (contextParts.length > 0) {
            return {
                context: contextParts.join('\n\n'),
                label: selectedFiles.join(', '),
                primaryFilePath: resolvedFiles[0],
                selectedFiles: resolvedFiles
            };
        }
    }

    const editor = vscode.window.activeTextEditor;
    return {
        context: editor ? editor.document.getText() : '',
        label: editor?.document.fileName
            ? vscode.workspace.asRelativePath(editor.document.fileName)
            : 'current workspace',
        primaryFilePath: editor?.document.fileName,
        selectedFiles: editor?.document.fileName ? [editor.document.fileName] : []
    };
}

function getWorkspaceFileUri(relativePath: string) {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder) {
        return undefined;
    }

    return vscode.Uri.joinPath(workspaceFolder.uri, relativePath);
}

function extractChatMessage(responseData: any) {
    if (typeof responseData === 'string') {
        return responseData;
    }

    if (typeof responseData?.message === 'string') {
        return responseData.message;
    }

    if (typeof responseData?.response === 'string') {
        return responseData.response;
    }

    if (typeof responseData?.content === 'string') {
        return responseData.content;
    }

    return JSON.stringify(responseData);
}

function parseChatResponse(responseData: unknown) {
    if (typeof responseData !== 'string') {
        return responseData;
    }

    const trimmedResponse = responseData.trim();
    if (!trimmedResponse) {
        return '';
    }

    if (trimmedResponse.startsWith('{') || trimmedResponse.startsWith('[')) {
        try {
            return JSON.parse(trimmedResponse);
        } catch {
            return responseData;
        }
    }

    return responseData;
}

function buildSelectionChatPrompt(question: string, selectedCode: string, filePath: string) {
    return [
        question,
        '',
        `Selected code from ${filePath}:`,
        '```',
        selectedCode,
        '```'
    ].join('\n');
}

async function getGitApi() {
    for (const extensionId of ['vscode.git', 'vscode.git-base']) {
        const gitExtension = vscode.extensions.getExtension(extensionId);
        if (!gitExtension) {
            continue;
        }

        const extensionExports = gitExtension.isActive ? gitExtension.exports : await gitExtension.activate();
        const api = extensionExports?.getAPI?.(1);
        if (api) {
            return api;
        }
    }

    try {
        return await vscode.commands.executeCommand<any>('git.api.getRepositories');
    } catch {
        return undefined;
    }
}

async function getRepositoryRoot() {
    const candidateUris = [
        vscode.window.activeTextEditor?.document.uri,
        vscode.workspace.workspaceFolders?.[0]?.uri
    ].filter((value): value is vscode.Uri => Boolean(value));

    for (const uri of candidateUris) {
        try {
            const { stdout } = await execFileAsync('git', ['rev-parse', '--show-toplevel'], {
                cwd: uri.fsPath
            });
            const rootPath = stdout.trim();
            if (rootPath) {
                return vscode.Uri.file(rootPath);
            }
        } catch {
            continue;
        }
    }

    return undefined;
}

async function getGitRepository(rootPath: string) {
    const gitApi = await getGitApi();
    const repositories = Array.isArray(gitApi?.repositories)
        ? gitApi.repositories
        : Array.isArray(gitApi)
            ? gitApi
            : [];

    return repositories.find((repository: any) => repository?.rootUri?.fsPath === rootPath);
}

async function getGitChanges(cwd: string) {
    const files = await getChangedFiles(cwd);
    if (files.length === 0) {
        return undefined;
    }

    const stagedDiff = await runGitCommand(cwd, ['diff', '--cached', '--no-ext-diff']);
    const unstagedDiff = await runGitCommand(cwd, ['diff', '--no-ext-diff']);
    const untrackedDiff = await getUntrackedDiff(cwd);
    const diff = [stagedDiff, unstagedDiff, untrackedDiff]
        .filter(part => part.trim().length > 0)
        .join('\n\n');

    return {
        files,
        diff
    };
}

async function getChangedFiles(cwd: string) {
    const { stdout } = await execFileAsync('git', ['status', '--short'], { cwd });
    return stdout
        .split('\n')
        .map(line => line.trim())
        .filter(Boolean)
        .map(line => {
            const normalized = line.slice(3).trim();
            const renamed = normalized.split(' -> ');
            return renamed[renamed.length - 1];
        });
}

async function getUntrackedDiff(cwd: string) {
    const { stdout } = await execFileAsync('git', ['ls-files', '--others', '--exclude-standard'], { cwd });
    const untrackedFiles = stdout
        .split('\n')
        .map(line => line.trim())
        .filter(Boolean);

    const diffs: string[] = [];
    for (const file of untrackedFiles) {
        const diff = await runGitCommand(cwd, ['diff', '--no-index', '--', '/dev/null', file], true);
        if (diff.trim()) {
            diffs.push(diff);
        }
    }

    return diffs.join('\n\n');
}

async function runGitCommand(cwd: string, args: string[], allowFailure = false) {
    try {
        const { stdout } = await execFileAsync('git', args, { cwd, maxBuffer: 10 * 1024 * 1024 });
        return stdout;
    } catch (error: any) {
        if (allowFailure && typeof error?.stdout === 'string') {
            return error.stdout;
        }
        throw error;
    }
}

function extractCommitMessage(responseData: any) {
    if (typeof responseData === 'string') {
        return responseData.trim();
    }

    if (typeof responseData?.message === 'string') {
        return responseData.message.trim();
    }

    if (typeof responseData?.response === 'string') {
        return responseData.response.trim();
    }

    if (typeof responseData?.content === 'string') {
        return responseData.content.trim();
    }

    return JSON.stringify(responseData).trim();
}
