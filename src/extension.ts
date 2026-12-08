/**
 * Entry point of the cppls VS Code extension.
 *
 * Activation starts a language client for C/C++ documents. Depending on the
 * environment it either spawns the bundled `server/cpp_ls` over stdio or, when
 * the `CPPLS_DEV` environment variable is set, connects to a development server
 * listening on TCP port 5009.
 */

import * as vscode from 'vscode';
import { State } from 'vscode-languageclient/node';

import { CpplsLanguageClient, createTraceOutputChannel } from './client';
import {
	CONFIG_SECTION,
	ENV_DEV,
	ENV_DEV_PORT,
	ENV_SERVER_PATH,
	isDevModeEnabled,
	readDevEnvValue,
} from './config';
import { probeTcpPort } from './connection';
import { describePlanDetails, statusBarText } from './plan';
import { MEMORY_REPORT_METHOD, MemoryReportAnswer, renderMemoryReport } from './memoryReport';
import { serverSearchPaths } from './serverPath';
import { readServerConfig, describeServerConfig } from './settings';
import { file_context_of, showFileContext } from './fileContext';
import { context_status_text, context_tooltip, has_context } from './fileContextModel';
import { switchHeaderContext } from './switchHeaderContext';
import { IServerLocation, IServerPosition } from './lspCustom';

let outputChannel: vscode.LogOutputChannel | undefined;
let traceChannel: vscode.LogOutputChannel | undefined;
let client: CpplsLanguageClient | undefined;
let statusBar: vscode.StatusBarItem | undefined;
let memoryReportPanel: vscode.WebviewPanel | undefined;
let contextStatusBar: vscode.StatusBarItem | undefined;

export async function activate(context: vscode.ExtensionContext): Promise<void> {
	outputChannel = vscode.window.createOutputChannel('cppls', { log: true });
	// The visible channel is a normal log channel; the language client gets the façade that reports `Trace` and writes
	// the trace lines as ordinary output — see `createTraceOutputChannel`.
	const traceOutput = vscode.window.createOutputChannel('cppls (LSP trace)', { log: true });
	traceChannel = createTraceOutputChannel(traceOutput);
	context.subscriptions.push(outputChannel, traceChannel);

	client = new CpplsLanguageClient(
		context.extensionPath,
		String(context.extension.packageJSON.version ?? '0.0.1'),
		outputChannel,
		traceChannel,
	);
	context.subscriptions.push(client);

	statusBar = vscode.window.createStatusBarItem('cppls.status', vscode.StatusBarAlignment.Right, 100);
	statusBar.name = 'Cpp Language Server';
	statusBar.command = 'cppls.showServerInfo';
	statusBar.show();
	context.subscriptions.push(statusBar);

	registerCommands(context);

	// **The environment the active file is read in**, at a glance: the language and standard, and for a header the unit
	// that gives it its environment. It is a request rather than client math because the answer belongs to the server.
	contextStatusBar = vscode.window.createStatusBarItem('cppls.context', vscode.StatusBarAlignment.Right, 99);
	contextStatusBar.name = 'CppLS File Context';
	contextStatusBar.command = 'cppls.showFileContext';
	contextStatusBar.hide();
	context.subscriptions.push(contextStatusBar, vscode.window.onDidChangeActiveTextEditor(() => void updateContextStatusBar()));
	context.subscriptions.push(vscode.window.onDidChangeVisibleTextEditors(() => void updateContextStatusBar()));

	// Keep the status bar and the LSP trace level in sync with the settings.
	context.subscriptions.push(
		vscode.workspace.onDidChangeConfiguration((event) => {
			if (!event.affectsConfiguration(CONFIG_SECTION)) {
				return;
			}
			updateStatusBar();
			if (event.affectsConfiguration(`${CONFIG_SECTION}.trace.server`)) {
				void client?.applyTrace();
			}
			if (event.affectsConfiguration(`${CONFIG_SECTION}.inactiveRegions.enabled`)) {
				// The flag is negotiated in `initialize`, so the client has to reconnect for the server to start (or
				// stop) sending the notification. The old ranges are cleared at once — a setting that was turned off
				// must not leave the grey behind while the restart waits.
				client?.inactiveRegions.clearAll();
				void vscode.window.setStatusBarMessage(
					'cppls: restart the language server for the inactive-region setting to take effect',
					5000,
				);
			}
		}),
	);

	// Decorations belong to an editor, so a document that becomes visible after its notification arrived has to be
	// decorated again — and one that is closed has to lose its ranges even if the server's `didClose` answer is late.
	context.subscriptions.push(
		vscode.window.onDidChangeVisibleTextEditors(() => client?.inactiveRegions.apply()),
		vscode.workspace.onDidCloseTextDocument((document) =>
			client?.inactiveRegions.clear(document.uri.toString()),
		),
	);

	logEnvironmentSummary(context);
	updateStatusBar();
	void updateContextStatusBar();

	// Fire and forget: activation must not fail because the server is missing.
	void client.start().then(() => {
		// React to later state changes (crashes, restarts, reconnects).
		const languageClient = client?.languageClient;
		if (languageClient) {
			context.subscriptions.push(
				languageClient.onDidChangeState(() => {
					updateStatusBar();
				}),
			);
		}
		updateStatusBar();
		void updateContextStatusBar();
	});
}

export function deactivate(): Thenable<void> | undefined {
	// `context.subscriptions` disposes the client, but `dispose()` is synchronous and `stop()` is not: awaiting it
	// here lets VS Code deliver `shutdown`/`exit` before the host goes away, instead of leaving the server process
	// to be killed with it.
	return client?.stop();
}

function registerCommands(context: vscode.ExtensionContext): void {
	context.subscriptions.push(
		vscode.commands.registerCommand('cppls.restartServer', async () => {
			if (!client) {
				return;
			}
			const ok = await client.restart();
			updateStatusBar();
			void vscode.window.setStatusBarMessage(
				ok ? 'cppls: language server restarted' : 'cppls: language server failed to start',
				5000,
			);
		}),

		vscode.commands.registerCommand('cppls.stopServer', async () => {
			await client?.stop();
			updateStatusBar();
			void vscode.window.showInformationMessage('cppls: language server stopped.');
		}),

		vscode.commands.registerCommand('cppls.showLogs', () => {
			outputChannel?.show(true);
		}),

		vscode.commands.registerCommand('cppls.showServerInfo', async () => {
			const config = readServerConfig();
			const details = describePlanDetails(isRunning() ? client?.currentPlan : undefined, isRunning(), {
				searched: serverSearchPaths(context.extensionPath, config.serverPath),
			});

			const picked = await vscode.window.showInformationMessage(
				details.replace(/\n/g, '  \n'),
				{ modal: true },
				'Memory Report',
				'Show Logs',
				'Restart',
			);
			if (picked === 'Memory Report') {
				await showMemoryReport();
			} else if (picked === 'Show Logs') {
				outputChannel?.show(true);
			} else if (picked === 'Restart') {
				await vscode.commands.executeCommand('cppls.restartServer');
			}
		}),

		// **Switch between a source and its header** — clangd's `textDocument/switchSourceHeader`, which is an
		// extension method rather than part of the protocol. The server answers one URI or `null`.
		vscode.commands.registerCommand('cppls.switchheadersource', async () => {
			const editor = vscode.window.activeTextEditor;
			if (!editor || !client) {
				return;
			}
			let counterpart: string | null | undefined;
			try {
				counterpart = await client.languageClient!.sendRequest<string | null>('textDocument/switchSourceHeader', {
					textDocument: { uri: editor.document.uri.toString() },
				});
			} catch (error) {
				outputChannel?.warn(`switchSourceHeader failed: ${String(error)}`);
				void vscode.window.showWarningMessage(
					'cppls: the language server does not answer `textDocument/switchSourceHeader` (too old a server?).',
				);
				return;
			}
			if (!counterpart) {
				void vscode.window.setStatusBarMessage(
					'cppls: no source/header pair for this file',
					4000,
				);
				return;
			}
			const document = await vscode.workspace.openTextDocument(vscode.Uri.parse(counterpart));
			await vscode.window.showTextDocument(document, { preview: false });
		}),

		vscode.commands.registerCommand('cppls.checkDevServer', async () => {
			const port = readServerConfig().devPort;
			const probe = await probeTcpPort(port, { timeoutMs: 1000 });
			if (probe.reachable) {
				void vscode.window.showInformationMessage(`cppls: a server is listening on 127.0.0.1:${port}.`);
			} else {
				void vscode.window.showWarningMessage(
					`cppls: nothing is listening on 127.0.0.1:${port} (${probe.reason ?? 'unknown reason'}).`,
				);
			}
		}),

		vscode.commands.registerCommand('cppls.showMemoryReport', showMemoryReport),

		vscode.commands.registerCommand('cppls.switchHeaderContext', async () => {
			await switchHeaderContext(client, outputChannel);
			// The header's environment changed without the document changing, so the status bar has to be asked again.
			await updateContextStatusBar();
		}),

		vscode.commands.registerCommand('cppls.showFileContext', async () =>
			showFileContext(client, outputChannel),
		),

		vscode.commands.registerCommand('cppls.showReferences', showReferences)
	);
}

/// A request in flight, so a slow answer for a previous editor cannot overwrite the current one.
let contextStatusRequest = 0;

/**
 * **Refresh the file-context item** for the file in the active editor.
 *
 * The answer is the server's (`cppls/fileContext`), because every field in it — the compiler, the command, the header
 * context — is a fact only the analysis holds. Nothing is cached: the item is hidden rather than left stale when there
 * is no server, no editor, or no answer yet, and a request that was overtaken by a newer one is dropped.
 */
async function updateContextStatusBar(): Promise<void> {
	const item = contextStatusBar;
	if (!item) {
		return;
	}
	const editor = vscode.window.activeTextEditor;
	if (!editor || !client?.languageClient || !isRunning()) {
		item.hide();
		return;
	}
	const mine = ++contextStatusRequest;
	const answer = await file_context_of(client, editor.document.uri, outputChannel);
	if (mine !== contextStatusRequest) {
		return;
	}
	if (!has_context(answer)) {
		item.hide();
		return;
	}
	item.text = context_status_text(answer);
	item.tooltip = context_tooltip(answer);
	item.show();
}

/**
 * **The memory page**, built from the server's own accounting rather than from a client-side estimate.
 *
 * The request is an extension method (`cppls/memoryReport`); a server too old for it answers `MethodNotFound`, which
 * is reported as a normal warning rather than a failed extension activation. The panel has no scripts, so the report
 * is rendered by a pure function (`renderMemoryReport`) from the answer.
 */
async function showMemoryReport(): Promise<void> {
	if (!client?.languageClient || !isRunning()) {
		void vscode.window.showWarningMessage('cppls: the language server is not running, so there is no memory report.');
		return;
	}

	let answer: MemoryReportAnswer;
	try {
		answer = await client.languageClient.sendRequest<MemoryReportAnswer>(MEMORY_REPORT_METHOD, {});
	} catch (error) {
		outputChannel?.warn(`memory report failed: ${String(error)}`);
		void vscode.window.showWarningMessage(
			'cppls: the language server does not answer the memory-report request (too old a server?).',
		);
		return;
	}

	if (!memoryReportPanel) {
		memoryReportPanel = vscode.window.createWebviewPanel(
			'cppls.memoryReport',
			'CppLS Memory Report',
			vscode.ViewColumn.One,
			{ enableScripts: false, enableCommandUris: true, retainContextWhenHidden: true },
		);
		memoryReportPanel.onDidDispose(() => {
			memoryReportPanel = undefined;
		});
	}

	memoryReportPanel.title = `CppLS Memory Report — ${answer.version}`;
	memoryReportPanel.webview.html = renderMemoryReport(answer);
	memoryReportPanel.reveal(vscode.ViewColumn.One);
}

function showReferences(uri: string, pos: IServerPosition, locations: IServerLocation[]) {
	const u = vscode.Uri.parse(uri);
	const p = new vscode.Position(pos.line, pos.character);
	const vscodeLocations = locations.map(loc =>
		new vscode.Location(
			vscode.Uri.parse(loc.uri),
			new vscode.Range(
				new vscode.Position(loc.range.start.line, loc.range.start.character),
				new vscode.Position(loc.range.end.line, loc.range.end.character)
			)));
	vscode.commands.executeCommand("editor.action.showReferences", u, p, vscodeLocations);
}

function isRunning(): boolean {
	return client?.state === State.Running;
}

function updateStatusBar(): void {
	if (!statusBar || !client) {
		return;
	}
	const running = isRunning();
	const plan = client.currentPlan;
	statusBar.text = statusBarText(plan, running);
	const tooltip = new vscode.MarkdownString(
		[
			'**Cpp Language Server**',
			'',
			describePlanDetails(plan, running, { searched: [] }).replace(/\n/g, '  \n'),
			'',
			'$(dashboard) [Memory Report](command:cppls.showMemoryReport)',
			'$(debug-restart) [Restart Language Server](command:cppls.restartServer)',
		].join('\n'),
	);
	// A command link in a MarkdownString is hidden unless the string is trusted; this is the extension's own static
	// command, not text from a workspace.
	tooltip.isTrusted = true;
	statusBar.tooltip = tooltip;
}

function logEnvironmentSummary(context: vscode.ExtensionContext): void {
	const config = readServerConfig();
	const devEnabled = isDevModeEnabled();

	outputChannel?.info('cppls extension activated.');
	outputChannel?.info(
		devEnabled
			? `${ENV_DEV} is set (${readDevEnvValue() || '1'}) - the TCP development server is preferred.`
			: `${ENV_DEV} is not set - the bundled server will be spawned over stdio.`,
	);
	outputChannel?.info(
		`Configuration: launchMode=${config.launchMode}, port=${config.devPort} ` +
			`(${ENV_DEV_PORT} overrides it), connectTimeout=${config.connectTimeoutMs}ms, trace=${config.traceServer}.`,
	);
	outputChannel?.debug(`Resolved: ${describeServerConfig(config)}`);
	outputChannel?.debug(
		`Server lookup order: ${serverSearchPaths(context.extensionPath, config.serverPath).join(' | ')}`,
	);
	if (!config.serverPath && !process.env[ENV_SERVER_PATH]) {
		outputChannel?.debug('No explicit server path configured; falling back to the search order above.');
	}
	if (!vscode.workspace.isTrusted) {
		outputChannel?.warn(
			'The workspace is not trusted: a `cppls.server.path` set by the workspace is ignored and the bundled server is used.',
		);
	}
}
