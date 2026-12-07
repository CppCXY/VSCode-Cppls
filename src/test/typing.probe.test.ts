import * as assert from 'assert';
import * as vscode from 'vscode';

/**
 * Does the suggest widget OPEN for a typed `k`, and hold the server's list?
 *
 * `executeCompletionItemProvider` proves the list reaches VS Code (that probe passes). This types the character the
 * way a reader does and then accepts whichever item the widget has selected: if nothing is inserted, the widget was
 * never open — and with the user's full extension set that is exactly what happens.
 */
suite('typing probe', () => {
	test('typing `k` opens the suggest widget and it can be accepted', async function () {
		this.timeout(240000);

		const configuration = vscode.workspace.getConfiguration('editor');
		await configuration.update('suggest.selectionMode', 'always', vscode.ConfigurationTarget.Global);
		await configuration.update('quickSuggestions', true, vscode.ConfigurationTarget.Global);

		const extension = vscode.extensions.getExtension('CppCXY.cppls');
		assert.ok(extension, 'the extension is installed');
		await extension.activate();

		const uri = vscode.Uri.file('E:/neovim/src/nvim/channel.c');
		const document = await vscode.workspace.openTextDocument(uri);
		const editor = await vscode.window.showTextDocument(document);
		await vscode.commands.executeCommand('workbench.action.focusActiveEditorGroup');

		const lines = document.getText().split('\n');
		const start = lines.findIndex((line) => line.startsWith('Array channel_all_info('));
		let returned = -1;
		for (let index = start; index < lines.length; index++) {
			if (lines[index].trim() === 'return ret;') {
				returned = index;
				break;
			}
		}
		assert.ok(returned > 0);
		const line = returned - 1;
		console.log('line before typing:', JSON.stringify(lines[line]));

		// **Wait until the server answers**, or the probe measures start-up: a loaded window attaches the client and
		// indexes for seconds, and a `k` typed before then has no provider to ask.
		const readiness = Date.now() + 120000;
		let ready = 0;
		while (Date.now() < readiness) {
			const list = await vscode.commands.executeCommand<vscode.CompletionList>(
				'vscode.executeCompletionItemProvider',
				uri,
				new vscode.Position(line, 0),
			);
			ready = list?.items?.length ?? 0;
			if (ready > 0) {
				break;
			}
			await new Promise((resolve) => setTimeout(resolve, 2000));
		}
		console.log('server ready, items at the line start:', ready);

		// **The character, through the editor's own `type` command** — and a retry, because a window that just opened
		// may not have given the editor the keyboard yet, and a `type` that went nowhere proves nothing.
		let typed = false;
		for (let attempt = 0; attempt < 8 && !typed; attempt++) {
			editor.selection = new vscode.Selection(line, 0, line, 0);
			await new Promise((resolve) => setTimeout(resolve, 300));
			await vscode.commands.executeCommand('type', { text: 'k' });
			await new Promise((resolve) => setTimeout(resolve, 1500));
			typed = document.lineAt(line).text === 'k';
			if (!typed) {
				// Undo whatever the attempt left behind before trying again.
				await vscode.commands.executeCommand('undo');
				await new Promise((resolve) => setTimeout(resolve, 300));
			}
		}
		if (!typed) {
			console.log('could not type into the editor; this window is not usable for the probe');
			this.skip();
			return;
		}
		console.log('after typing:', JSON.stringify(document.lineAt(line).text));
		await new Promise((resolve) => setTimeout(resolve, 600));

		await vscode.commands.executeCommand('acceptSelectedSuggestion');
		await new Promise((resolve) => setTimeout(resolve, 800));
		const after = document.lineAt(line).text;
		console.log('after accepting:', JSON.stringify(after));
		await vscode.commands.executeCommand('undo');
		await vscode.commands.executeCommand('undo');
		assert.notStrictEqual(after, 'k', 'the suggest widget had nothing to accept — it never opened, or it held no items');
	});
});


