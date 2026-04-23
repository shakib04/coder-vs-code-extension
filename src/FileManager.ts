import * as vscode from 'vscode';

export class FileManager {
    // ফাইল পড়া
    static async readFile(filePath: string): Promise<string> {
        const uri = vscode.Uri.file(filePath);
        const data = await vscode.workspace.fs.readFile(uri);
        return Buffer.from(data).toString('utf8');
    }

    // ফাইল লেখা (Atomic Edit)
    static async writeFile(filePath: string, content: string) {
        const uri = vscode.Uri.file(filePath);
        const edit = new vscode.WorkspaceEdit();
        
        // ফাইল না থাকলে তৈরি করবে, থাকলে রিপ্লেস করবে
        edit.createFile(uri, { overwrite: true, ignoreIfExists: false });
        const fullRange = new vscode.Range(0, 0, 100000, 0); // simplification
        edit.replace(uri, fullRange, content);
        
        await vscode.workspace.applyEdit(edit);
        await vscode.workspace.saveAll();
    }
}