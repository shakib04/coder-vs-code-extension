//src/FileManager.ts

import * as vscode from 'vscode';
import * as path from 'path';

export async function handleWriteFile(content: string, relativeFilePath: string) {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders) {
        throw new Error("No workspace folder found. Please open a folder first.");
    }

    const rootUri = workspaceFolders[0].uri;
    // রিলেটিভ পাথ থেকে ফুল ইউরি (URI) তৈরি
    const fileUri = vscode.Uri.joinPath(rootUri, relativeFilePath);
    const directoryUri = vscode.Uri.file(path.dirname(fileUri.fsPath));

    try {
        // ১. ডিরেক্টরি না থাকলে রিকার্সিভলি তৈরি করা
        await vscode.workspace.fs.createDirectory(directoryUri);

        // ২. Atomic Edit শুরু করা
        const edit = new vscode.WorkspaceEdit();

        // ৩. ফাইলটি চেক করা - আছে কি নেই?
        let fileExists = true;
        try {
            await vscode.workspace.fs.stat(fileUri);
        } catch {
            fileExists = false;
        }

        if (!fileExists) {
            // ফাইল না থাকলে নতুন ফাইল তৈরি করার কমান্ড যোগ করা
            edit.createFile(fileUri, { ignoreIfExists: true });
            // একদম শুরুতে কন্টেন্ট ইনসার্ট করা
            edit.insert(fileUri, new vscode.Position(0, 0), content);
        } else {
            // ফাইল থাকলে পুরো কন্টেন্ট রিপ্লেস করা (Claude Code স্টাইল)
            const document = await vscode.workspace.openTextDocument(fileUri);
            const fullRange = new vscode.Range(
                document.positionAt(0),
                document.positionAt(document.getText().length)
            );
            edit.replace(fileUri, fullRange, content);
        }

        // ৪. সব পরিবর্তন একসাথে অ্যাপ্লাই করা
        const success = await vscode.workspace.applyEdit(edit);

        if (success) {
            // ৫. ফাইলটি সেভ করা এবং এডিটরে ফোকাস করা
            const doc = await vscode.workspace.openTextDocument(fileUri);
            await doc.save();
            await vscode.window.showTextDocument(doc, { preview: false });
        }

    } catch (error: any) {
        vscode.window.showErrorMessage(`File Write Failed: ${error.message}`);
        throw error;
    }
}