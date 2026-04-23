import * as vscode from 'vscode';
import * as path from 'path';

export async function handleWriteFile(content: string, relativeFilePath: string) {
    // ১. ওয়ার্কস্পেস রুট পাথ খুঁজে বের করা
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders) {
        vscode.window.showErrorMessage("No workspace folder open!");
        return;
    }

    const rootPath = workspaceFolders[0].uri.fsPath;
    
    // ২. পূর্ণাঙ্গ পাথ তৈরি করা (যেমন: C:/project/src/newFile.ts)
    const fullPath = path.isAbsolute(relativeFilePath) 
        ? relativeFilePath 
        : path.join(rootPath, relativeFilePath);

    const fileUri = vscode.Uri.file(fullPath);

    // ৩. ফোল্ডার যদি না থাকে তবে তৈরি করা (Recursive)
    const directory = path.dirname(fullPath);
    await vscode.workspace.fs.createDirectory(vscode.Uri.file(directory));

    // ৪. আণবিক পরিবর্তন (Atomic Edit) ব্যবহার করে ফাইল লেখা
    const edit = new vscode.WorkspaceEdit();
    
    // ফাইলটি অলরেডি থাকলে তা ওভাররাইট হবে, না থাকলে তৈরি হবে
    // এখানে আমরা ০ থেকে শেষ পর্যন্ত সব রিপ্লেস করছি
    edit.createFile(fileUri, { overwrite: true, ignoreIfExists: false });
    
    // নতুন কন্টেন্ট যোগ করা
    const textEdit = vscode.TextEdit.insert(new vscode.Position(0, 0), content);
    edit.set(fileUri, [textEdit]);

    // পরিবর্তনটি অ্যাপ্লাই করা
    await vscode.workspace.applyEdit(edit);
    
    // ফাইলটি এডিটরে ওপেন করে দেখানো (ইউজার ফ্রেন্ডলি এক্সপেরিয়েন্স)
    const doc = await vscode.workspace.openTextDocument(fileUri);
    await vscode.window.showTextDocument(doc);
}