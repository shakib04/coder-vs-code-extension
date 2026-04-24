import * as vscode from 'vscode';
import * as path from 'path';

export async function handleWriteFile(content: string, filePathReceived: string) {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders) {
        throw new Error("No workspace folder found.");
    }

    const rootPath = workspaceFolders[0].uri.fsPath;
    let fileUri: vscode.Uri;

    // ১. চেক করা পাথটি কি Absolute (পুরো) নাকি Relative
    if (path.isAbsolute(filePathReceived)) {
        // যদি এপিআই পুরো পাথ পাঠায়, তবে সরাসরি সেটি ব্যবহার করুন
        fileUri = vscode.Uri.file(filePathReceived);
    } else {
        // যদি রিলেটিভ পাথ হয়, তবে রুট পাথের সাথে যুক্ত করুন
        fileUri = vscode.Uri.joinPath(workspaceFolders[0].uri, filePathReceived);
    }

    const directoryUri = vscode.Uri.file(path.dirname(fileUri.fsPath));

    try {
        // ২. ডিরেক্টরি তৈরি (রিকার্সিভলি)
        await vscode.workspace.fs.createDirectory(directoryUri);

        const edit = new vscode.WorkspaceEdit();
        
        let fileExists = true;
        try {
            await vscode.workspace.fs.stat(fileUri);
        } catch {
            fileExists = false;
        }

        if (!fileExists) {
            edit.createFile(fileUri, { ignoreIfExists: true });
            edit.insert(fileUri, new vscode.Position(0, 0), content);
        } else {
            const document = await vscode.workspace.openTextDocument(fileUri);
            const fullRange = new vscode.Range(
                document.positionAt(0),
                document.positionAt(document.getText().length)
            );
            edit.replace(fileUri, fullRange, content);
        }

        const success = await vscode.workspace.applyEdit(edit);

        if (success) {
            const doc = await vscode.workspace.openTextDocument(fileUri);
            await doc.save();
            await vscode.window.showTextDocument(doc, { preview: false });
        }
    } catch (error: any) {
        vscode.window.showErrorMessage(`File Write Failed: ${error.message}`);
        throw error;
    }
}