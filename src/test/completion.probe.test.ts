import * as assert from 'assert';
import * as vscode from 'vscode';

/**
 * What does VS Code actually get for the keystroke a reader types?
 *
 * `vscode.executeCompletionItemProvider` runs the same provider chain the suggest widget runs, so a list that comes
 * back empty here and non-empty in the server's log is a client-side failure — and the probe says where.
 */
suite('completion probe', () => {
	test('the list at `k` reaches VS Code', async function () {
		this.timeout(180000);
		const extension = vscode.extensions.getExtension('CppCXY.cppls');
		assert.ok(extension, 'the extension is installed');
		await extension.activate();
		console.log('extension activated; server state:', (extension.exports as any)?.state);

		const uri = vscode.Uri.file('E:/neovim/src/nvim/channel.c');
		const document = await vscode.workspace.openTextDocument(uri);
		const editor = await vscode.window.showTextDocument(document);
		console.log('opened', document.uri.fsPath, 'language', document.languageId);

		const lines = document.getText().split('\n');
		const start = lines.findIndex((line) => line.startsWith('Array channel_all_info('));
		let returned = -1;
		for (let index = start; index < lines.length; index++) {
			if (lines[index].trim() === 'return ret;') {
				returned = index;
				break;
			}
		}
		assert.ok(returned > 0, 'the return statement is in the file');
		const line = returned - 1;
		console.log('inserting k at line', line + 1, 'text', JSON.stringify(lines[line]));

		await editor.edit((builder) => builder.insert(new vscode.Position(line, 2), 'k'));
		const at = new vscode.Position(line, 3);

		let items: vscode.CompletionItem[] = [];
		let lastCount = -1;
		const deadline = Date.now() + 150000;
		while (Date.now() < deadline) {
			const list = await vscode.commands.executeCommand<vscode.CompletionList>(
				'vscode.executeCompletionItemProvider',
				uri,
				at,
			);
			items = list?.items ?? [];
			if (items.length !== lastCount) {
				console.log(`completion items: ${items.length} (isIncomplete ${list?.isIncomplete})`);
				lastCount = items.length;
			}
			if (items.length > 0) {
				break;
			}
			await new Promise((resolve) => setTimeout(resolve, 2000));
		}

		console.log('first labels:', items.slice(0, 8).map((item) => item.label));
		if (items.length > 0) {
			const first = items[0];
			console.log('first item range:', JSON.stringify(first.range), 'textEdit:', JSON.stringify(first.textEdit));
		}
		assert.ok(items.length > 0, 'a completion list was expected from the server');
	});
});
