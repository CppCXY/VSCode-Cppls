/**
 * **Switch Header Context** — read the current header in the translation unit the reader chooses.
 *
 * A header has no compilation of its own; the server resolves one for it — `[header_context]`, the source beside it,
 * or a file that includes it — and that resolution decides what its macros, include paths and language are. The
 * command lists those units and tells the server which one to use:
 *
 * ```text
 * Auto                        the project's own resolution (and this is a way back to it)
 * src/a.c                     read the header as a.c's translation unit reads it
 * src/b.c                     …or as b.c's
 * ```
 *
 * The analysis then answers about the header in the chosen environment — diagnostics, inlay hints, semantic tokens,
 * inactive regions — and the server asks the editor to ask again for the pull channels. Inactive regions are a push the
 * server re-publishes on its own, so nothing here has to repaint them.
 */

import * as vscode from 'vscode';

import type { CpplsLanguageClient } from './client';
import {
	HEADER_CONTEXT_METHOD,
	IHeaderContextAnswer,
	SWITCH_HEADER_CONTEXT_METHOD,
	candidates_of,
	chosen_of,
	pick_items,
} from './switchHeaderContextModel';

export async function switchHeaderContext(
	client: CpplsLanguageClient | undefined,
	outputChannel: vscode.LogOutputChannel | undefined,
): Promise<void> {
	const editor = vscode.window.activeTextEditor;
	if (!editor) {
		return;
	}
	const languageClient = client?.languageClient;
	if (!languageClient) {
		void vscode.window.setStatusBarMessage('cppls: the language server is not running', 4000);
		return;
	}
	const document = editor.document;
	const request = { textDocument: { uri: document.uri.toString() } };

	let answer: IHeaderContextAnswer | undefined;
	try {
		answer = await languageClient.sendRequest<IHeaderContextAnswer>(
			HEADER_CONTEXT_METHOD,
			request,
		);
	} catch (error) {
		outputChannel?.warn(`headerContext failed: ${String(error)}`);
		void vscode.window.showWarningMessage(
			'cppls: the language server does not answer `textDocument/headerContext` (too old a server?).',
		);
		return;
	}

	const candidates = candidates_of(answer);
	if (candidates.length === 0) {
		// **A file that compiles itself has no environment to choose** — a `.cpp` is its own translation unit, and a
		// header no unit reads has no other one. The message says which, rather than a picker of nothing.
		void vscode.window.setStatusBarMessage(
			'cppls: this file has no include context to switch (it is nobody\'s header)',
			4000,
		);
		return;
	}

	const items = pick_items(answer, name_of_a_uri).map((pick) => ({
		...pick,
		// `Auto` names no unit; every other row is the candidate at its index.
		context: pick.index < 0 ? undefined : candidates[pick.index],
	}));
	const picked = await vscode.window.showQuickPick(items, {
		title: 'Switch Header Context',
		placeHolder: 'The translation unit that reads this header, or the project\'s own resolution',
		matchOnDescription: true,
	});
	if (!picked) {
		return;
	}

	let switched: IHeaderContextAnswer | undefined;
	try {
		switched = await languageClient.sendRequest<IHeaderContextAnswer>(
			SWITCH_HEADER_CONTEXT_METHOD,
			{ ...request, context: picked.context ?? null },
		);
	} catch (error) {
		outputChannel?.warn(`switchHeaderContext failed: ${String(error)}`);
		void vscode.window.showWarningMessage(
			'cppls: the language server does not answer `textDocument/switchHeaderContext` (too old a server?).',
		);
		return;
	}

	const chosen = chosen_of(switched);
	void vscode.window.setStatusBarMessage(
		chosen
			? `cppls: header context — ${name_of_a_uri(chosen.uri)}`
			: 'cppls: header context — the project\'s resolution',
		4000,
	);
}

/**
 * What a candidate is called in the picker: the workspace-relative path, or the path itself for a file outside it.
 *
 * `asRelativePath` already answers the path for a file outside the workspace on recent versions; the comparison keeps
 * an older one from printing a `../..`-laden label.
 */
function name_of_a_uri(uri: string): string {
	const parsed = vscode.Uri.parse(uri);
	const relative = vscode.workspace.asRelativePath(parsed, false);
	return relative === parsed.fsPath ? parsed.path : relative;
}
