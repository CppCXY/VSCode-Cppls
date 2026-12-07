/**
 * **Switch Header Context** — the right-click question "which file does this one belong to?".
 *
 * A header has no compilation of its own; the server resolves the translation unit that interprets it from
 * `[header_context]`, the source beside it, or the include graph (`textDocument/switchHeaderContext`). This command is
 * the reader's end of that answer:
 *
 * ```text
 * widget.h  ──▶  widget.cpp    at the `#include` that names it (or at its top)
 * widget.cpp ─▶  widget.h      the header this source is the context of
 * several readers ─▶ a quick pick, the resolved context first
 * ```
 *
 * The decision half is `switchHeaderContextModel.ts` — what is usable, which is the target, what the picker says —
 * and it is tested without an editor. This file is the part that needs `vscode`: send, pick, open.
 */

import * as vscode from 'vscode';

import type { CpplsLanguageClient } from './client';
import {
	IHeaderContextAnswer,
	IHeaderContextLocation,
	SWITCH_HEADER_CONTEXT_METHOD,
	candidates_of,
	pick_items,
	range_of,
	target_of,
} from './switchHeaderContextModel';

/**
 * The command's whole body.
 *
 * A failure of the request is reported as a warning and **not** as a failed command: an older server answers
 * `MethodNotFound`, which is a fact about the installation, not about the file the reader asked about.
 */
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

	let answer: IHeaderContextAnswer | undefined;
	try {
		answer = await languageClient.sendRequest<IHeaderContextAnswer>(
			SWITCH_HEADER_CONTEXT_METHOD,
			{ textDocument: { uri: editor.document.uri.toString() } },
		);
	} catch (error) {
		outputChannel?.warn(`switchHeaderContext failed: ${String(error)}`);
		void vscode.window.showWarningMessage(
			'cppls: the language server does not answer `textDocument/switchHeaderContext` (too old a server?).',
		);
		return;
	}

	const candidates = candidates_of(answer);
	if (candidates.length === 0) {
		void vscode.window.setStatusBarMessage('cppls: no header context for this file', 4000);
		return;
	}

	let chosen = target_of(answer);
	if (candidates.length > 1) {
		const items = pick_items(answer, name_of_a_uri).map((pick) => ({
			...pick,
			// The row's text is the model's; the location is the caller's, keyed by the position it came from.
			location: candidates[pick.index],
		}));
		const picked = await vscode.window.showQuickPick(items, {
			title: 'Switch Header Context',
			placeHolder: 'The translation unit that reads this header, or the header this source is the context of',
			matchOnDescription: true,
		});
		if (!picked) {
			return;
		}
		chosen = picked.location;
	}
	if (!chosen) {
		return;
	}
	await reveal(chosen, editor);
}

/**
 * **Open the counterpart at the place the relation is written**, beside the file the reader came from.
 *
 * A range the model rejected (text the server's answer is older than) opens the file at its top rather than at a
 * clamped line — the fallback `range_of` exists for.
 */
async function reveal(location: IHeaderContextLocation, from: vscode.TextEditor): Promise<void> {
	const uri = vscode.Uri.parse(location.uri);
	const document = await vscode.workspace.openTextDocument(uri);
	const range = range_of(location);
	const selection = range
		? new vscode.Range(
				range.start.line,
				range.start.character,
				range.end.line,
				range.end.character,
			)
		: new vscode.Range(0, 0, 0, 0);
	await vscode.window.showTextDocument(document, {
		preview: false,
		viewColumn: from.viewColumn ?? vscode.ViewColumn.Active,
		selection,
	});
}

/**
 * What a candidate is called in the picker: the workspace-relative path, or the path itself for a file outside it.
 *
 * `asRelativePath` already answers the path for a file outside the workspace on recent versions, and the comparison
 * keeps an older one from printing a `../..`-laden label.
 */
function name_of_a_uri(uri: string): string {
	const parsed = vscode.Uri.parse(uri);
	const relative = vscode.workspace.asRelativePath(parsed, false);
	return relative === parsed.fsPath ? parsed.path : relative;
}
