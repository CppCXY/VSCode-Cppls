/**
 * **Show File Context** — the page behind the status bar and the `cppls.showFileContext` command.
 *
 * A file's answers depend on a handful of facts that are invisible in the editor: the compiler whose headers and macros
 * it is read with, the command line and database that named them, the standard, and — for a header — the translation
 * unit that gives it its environment. When one of them is wrong, the symptom is a *different* answer, so the page exists
 * to make the environment inspectable rather than guessed at.
 *
 * The rendering is pure and lives in `fileContextModel.ts`; this file only sends the request and owns the panel.
 */

import * as vscode from 'vscode';

import type { CpplsLanguageClient } from './client';
import { FILE_CONTEXT_METHOD, IFileContext, render_file_context } from './fileContextModel';

/**
 * Ask the server how the file is read.
 *
 * `undefined` when there is no server, the request is not answered, or the document has no URI — the caller hides
 * what it was going to show rather than showing an error page.
 */
export async function file_context_of(
	client: CpplsLanguageClient | undefined,
	uri: vscode.Uri,
	outputChannel?: vscode.LogOutputChannel,
): Promise<IFileContext | undefined> {
	const languageClient = client?.languageClient;
	if (!languageClient) {
		return undefined;
	}
	try {
		return await languageClient.sendRequest<IFileContext>(FILE_CONTEXT_METHOD, {
			textDocument: { uri: uri.toString() },
		});
	} catch (error) {
		outputChannel?.warn(`fileContext failed: ${String(error)}`);
		return undefined;
	}
}

/** The panel, kept across invocations so a second request updates the page instead of opening another tab. */
let panel: vscode.WebviewPanel | undefined;

/**
 * Show the page for the file in the active editor.
 *
 * A server too old for `cppls/fileContext` is reported as a warning once, not as a failed command: the same shape as
 * `Switch Header Context` uses, because both are extension methods an older server simply does not have.
 */
export async function showFileContext(
	client: CpplsLanguageClient | undefined,
	outputChannel: vscode.LogOutputChannel | undefined,
): Promise<void> {
	const editor = vscode.window.activeTextEditor;
	if (!editor) {
		return;
	}
	if (!client?.languageClient) {
		void vscode.window.setStatusBarMessage('cppls: the language server is not running', 4000);
		return;
	}
	const answer = await file_context_of(client, editor.document.uri, outputChannel);
	if (!answer) {
		void vscode.window.showWarningMessage(
			'cppls: the language server does not answer `cppls/fileContext` (too old a server?).',
		);
		return;
	}
	open(answer);
}

/** Show an answer that was asked for elsewhere — the status bar asks once and caches nothing. */
export function open_file_context(answer: IFileContext): void {
	open(answer);
}

function open(answer: IFileContext): void {
	if (!panel) {
		panel = vscode.window.createWebviewPanel(
			'cppls.fileContext',
			'CppLS File Context',
			vscode.ViewColumn.Active,
			{ enableScripts: false, enableCommandUris: true, retainContextWhenHidden: true },
		);
		panel.onDidDispose(() => {
			panel = undefined;
		});
	}
	const name = answer.path.split(/[\\/]/).pop() ?? answer.path;
	panel.title = `CppLS File Context — ${name}`;
	panel.webview.html = render_file_context(answer);
	panel.reveal(vscode.ViewColumn.Active);
}
