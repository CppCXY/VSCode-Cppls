/**
 * The memory-report page: the server's own accounting, rendered outside the status bar.
 *
 * `MemoryReport` is a value in the analysis crate (and a line in the server log); the extension asks for it with the
 * custom `cppls/memoryReport` request and renders the same numbers here. Keeping the renderer free of `vscode` is
 * deliberate: the HTML is a pure function of the answer, so it can be tested in a plain Node process.
 */

/** The request the server declares as `MemoryReportRequest`. */
export const MEMORY_REPORT_METHOD = 'cppls/memoryReport';

/** The fields the page uses. The server serialises `MemoryReport` with camelCase names. */
export interface MemoryReport {
	vfsFiles: number;
	vfsTextBytes: number;
	vfsLineIndexBytes: number;
	summaries: number;
	summaryBytes: number;
	declarations: number;
	declarationsWithDetail: number;
	declarationDetailBytes: number;
	cookedFiles: number;
	cookedBytes: number;
	cookedBudgetBytes: number;
	cookedEvictions: number;
	definitions: number;
	definitionBytes: number;
	units: number;
	unitBytes: number;
	renderings: number;
	renderingBytes: number;
	views: number;
	viewBytes: number;
	deadMacroDecisions: number;
	deadMacroBytes: number;
	directiveSignatures: number;
	includeSearches: number;
	unitsRead: number;
	walkCacheEntries: number;
	walkCacheBytes: number;
	walksByContentEntries: number;
	walksByContentBytes: number;
	sharedTimelineBytes: number;
	indexNamesBytes: number;
	indexNamePostings: number;
	indexScopePostings: number;
	indexEdges: number;
	indexEdgeBytes: number;
	indexMemberLists: number;
	indexMemberListBytes: number;
	indexMemoEntries: number;
	indexMemoBytes: number;
	indexNamesEntries: number;
	indexScopeEntries: number;
	prefetched: number;
	prefetchedBytes: number;
}

export interface MemoryReportAnswer {
	report: MemoryReport;
	totalBytes: number;
	processId: number;
	generatedAtMs: number;
	version: string;
	workspace?: string;
	text: string;
}

/** Bytes in the unit a reader of a memory page expects. */
export function formatBytes(bytes: number): string {
	if (!Number.isFinite(bytes) || bytes <= 0) {
		return '0 B';
	}
	const units = ['B', 'KB', 'MB', 'GB', 'TB'];
	let value = bytes;
	let unit = 0;
	while (value >= 1024 && unit < units.length - 1) {
		value /= 1024;
		unit += 1;
	}
	return `${value >= 100 || unit === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[unit]}`;
}

/** Escape text that is about to become HTML. The report is the server's, but it contains paths and a log line. */
function escapeHtml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

/** One table row; `bytes` is optional for a count-only row. */
function row(name: string, count: string, bytes?: number): string {
	return `<tr><td>${escapeHtml(name)}</td><td class="number">${escapeHtml(count)}</td><td class="number">${
		bytes === undefined ? '' : formatBytes(bytes)
	}</td></tr>`;
}

/**
 * The page. No scripts: all data is interpolated into static HTML, which is why `enableScripts` is false where the
 * panel is created.
 */
export function renderMemoryReport(answer: MemoryReportAnswer): string {
	const report = answer.report;
	const ratio = report.declarations === 0 ? 0 : Math.round((report.declarationsWithDetail / report.declarations) * 100);
	const indexBytes =
		report.indexNamesBytes + report.indexEdgeBytes + report.indexMemberListBytes + report.indexMemoBytes;
	const generated = answer.generatedAtMs > 0 ? new Date(answer.generatedAtMs).toISOString() : 'unknown';
	const workspace = answer.workspace ? escapeHtml(answer.workspace) : 'none';
	const guidance =
		ratio >= 90
			? 'The boxed detail is present on almost every declaration; the inline-width saving is largely offset by one allocation per fact. This is the range to consider a side table or a different split.'
			: 'Most declarations have no boxed detail, so the narrower DeclFact is paying for itself.';

	return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
	:root { color-scheme: light dark; }
	body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); background: var(--vscode-editor-background); padding: 18px 22px; line-height: 1.45; }
	h1 { font-size: 1.35rem; font-weight: 600; margin: 0 0 4px; }
	h2 { font-size: 1rem; font-weight: 600; margin: 24px 0 8px; }
	.meta { color: var(--vscode-descriptionForeground); font-size: 0.9rem; margin-bottom: 18px; }
	.cards { display: flex; flex-wrap: wrap; gap: 10px; margin: 14px 0 6px; }
	.card { min-width: 150px; flex: 1 1 150px; border: 1px solid var(--vscode-panel-border); border-radius: 6px; padding: 10px 12px; background: var(--vscode-sideBar-background); }
	.card .label { color: var(--vscode-descriptionForeground); font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.04em; }
	.card .value { font-size: 1.2rem; font-weight: 600; margin-top: 3px; }
	.card .hint { color: var(--vscode-descriptionForeground); font-size: 0.8rem; margin-top: 3px; }
	table { border-collapse: collapse; width: 100%; max-width: 900px; }
	th, td { text-align: left; padding: 5px 8px; border-bottom: 1px solid var(--vscode-panel-border); }
	th { color: var(--vscode-descriptionForeground); font-weight: 500; }
	td.number { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
	.guidance { margin: 10px 0 0; padding: 9px 11px; border-left: 3px solid var(--vscode-focusBorder); background: var(--vscode-textBlockQuote-background); }
	pre { white-space: pre-wrap; overflow-wrap: anywhere; background: var(--vscode-textCodeBlock-background); padding: 12px; border-radius: 4px; font-family: var(--vscode-editor-font-family); font-size: 0.86rem; }
	a { color: var(--vscode-textLink-foreground); }
</style>
</head>
<body>
<h1>Cpp Language Server — memory report</h1>
<div class="meta">version ${escapeHtml(answer.version)} · process ${answer.processId} · workspace ${workspace} · generated ${escapeHtml(generated)}</div>

<div class="cards">
	<div class="card"><div class="label">Estimated total</div><div class="value">${formatBytes(answer.totalBytes)}</div><div class="hint">the tables below, summed</div></div>
	<div class="card"><div class="label">Summaries</div><div class="value">${formatBytes(report.summaryBytes)}</div><div class="hint">${report.summaries.toLocaleString()} file(s)</div></div>
	<div class="card"><div class="label">Declarations</div><div class="value">${report.declarations.toLocaleString()}</div><div class="hint">${ratio}% with boxed detail</div></div>
	<div class="card"><div class="label">Cooked readings</div><div class="value">${formatBytes(report.cookedBytes)}</div><div class="hint">${report.cookedFiles.toLocaleString()} file(s), budget ${formatBytes(report.cookedBudgetBytes)}</div></div>
</div>

<h2>Declarations and the detail box</h2>
<table>
	<tr><th>Category</th><th class="number">Count</th><th class="number">Estimated</th></tr>
	${row('Declarations', report.declarations.toLocaleString())}
	${row('…with boxed detail', report.declarationsWithDetail.toLocaleString(), report.declarationDetailBytes)}
	${row('…without detail', (report.declarations - report.declarationsWithDetail).toLocaleString())}
</table>
<p class="guidance">${escapeHtml(guidance)}</p>

<h2>Session tables</h2>
<table>
	<tr><th>Table</th><th class="number">Entries</th><th class="number">Estimated</th></tr>
	${row('VFS text', report.vfsFiles.toLocaleString(), report.vfsTextBytes)}
	${row('VFS line indexes', report.vfsFiles.toLocaleString(), report.vfsLineIndexBytes)}
	${row('Summaries', report.summaries.toLocaleString(), report.summaryBytes)}
	${row('Cooked readings', report.cookedFiles.toLocaleString(), report.cookedBytes)}
	${row('Cooked evictions', report.cookedEvictions.toLocaleString())}
	${row('Macro definitions', report.definitions.toLocaleString(), report.definitionBytes)}
	${row('Translation units', report.units.toLocaleString(), report.unitBytes)}
	${row('Renderings', report.renderings.toLocaleString(), report.renderingBytes)}
	${row('Parse-tree views', report.views.toLocaleString(), report.viewBytes)}
	${row('Prepared read-ahead', report.prefetched.toLocaleString(), report.prefetchedBytes)}
	${row('Index tables', `${report.indexNamesEntries.toLocaleString()} name(s)`, indexBytes)}
	${row('Walk cache', report.walkCacheEntries.toLocaleString(), report.walkCacheBytes)}
	${row('Walks by content', report.walksByContentEntries.toLocaleString(), report.walksByContentBytes)}
	${row('Shared timelines (subtracted)', '', report.sharedTimelineBytes)}
	${row('Dead-macro bookkeeping', report.deadMacroDecisions.toLocaleString(), report.deadMacroBytes)}
	${row('Directive signatures', report.directiveSignatures.toLocaleString())}
	${row('Include searches', report.includeSearches.toLocaleString())}
	${row('Units read', report.unitsRead.toLocaleString())}
</table>

<h2>Server's printed report</h2>
<pre>${escapeHtml(answer.text)}</pre>
</body>
</html>`;
}
