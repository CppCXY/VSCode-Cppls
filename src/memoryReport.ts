/**
 * The memory-report page: the server's own accounting, rendered outside the status bar.
 *
 * `MemoryReport` is a value in the analysis crate (and a line in the server log); the extension asks for it with the
 * custom `cppls/memoryReport` request and renders the same numbers here. The page also shows the **OS process
 * counters** from the same answer: the analysis's estimate is deliberately a table-by-table lower bound, so the
 * difference from Task Manager's "Memory" is data, not a contradiction. Keeping the renderer free of `vscode` is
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

/** The OS counters; any field can be absent on a platform without the API. */
export interface ProcessMemory {
	workingSetBytes?: number;
	privateBytes?: number;
	privateWorkingSetBytes?: number;
}

export interface MemoryReportAnswer {
	report: MemoryReport;
	totalBytes: number;
	processId: number;
	generatedAtMs: number;
	version: string;
	workspace?: string;
	processMemory?: ProcessMemory;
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

function escapeHtml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

function count(value: number): string {
	return Number.isFinite(value) ? value.toLocaleString() : '—';
}

function row(name: string, entries: string, bytes?: number, hint?: string): string {
	return `<tr><td>${escapeHtml(name)}${hint ? `<span class="row-hint">${escapeHtml(hint)}</span>` : ''}</td><td class="number">${escapeHtml(entries)}</td><td class="number">${bytes === undefined ? '' : formatBytes(bytes)}</td></tr>`;
}

function card(label: string, value: string, hint: string, accent = false): string {
	return `<div class="card${accent ? ' accent' : ''}"><div class="label">${escapeHtml(label)}</div><div class="value">${escapeHtml(value)}</div><div class="hint">${escapeHtml(hint)}</div></div>`;
}

/**
 * The page. No scripts: all data is interpolated into static HTML, so the panel runs with `enableScripts: false`.
 * Command links are enabled by the panel (`enableCommandUris`), which is how Refresh and Restart work.
 */
export function renderMemoryReport(answer: MemoryReportAnswer): string {
	const report = answer.report;
	const ratio = report.declarations === 0 ? 0 : Math.round((report.declarationsWithDetail / report.declarations) * 100);
	const indexBytes =
		report.indexNamesBytes + report.indexEdgeBytes + report.indexMemberListBytes + report.indexMemoBytes;
	const process = answer.processMemory ?? {};
	const processBytes = process.privateWorkingSetBytes ?? process.workingSetBytes ?? process.privateBytes;
	const processHint =
		process.privateWorkingSetBytes !== undefined
			? 'Task Manager private working set'
			: process.workingSetBytes !== undefined
				? 'OS resident set'
				: process.privateBytes !== undefined
					? 'OS private bytes'
					: 'not available on this platform';
	const unaccounted = processBytes === undefined ? undefined : Math.max(0, processBytes - answer.totalBytes);
	const generated = answer.generatedAtMs > 0 ? new Date(answer.generatedAtMs).toISOString() : 'unknown';
	const workspace = answer.workspace ? escapeHtml(answer.workspace) : 'none';
	const guidance =
		ratio >= 90
			? 'The detail box is present on almost every declaration. The inline-width saving is mostly offset by one allocation per fact and a pointer chase; this is the range where a side table or a different split is worth measuring.'
			: 'Most declarations have no boxed detail, so the narrower DeclFact is paying for itself.';
	const delta =
		processBytes === undefined
			? 'The OS counters are not available here, so only the tracked part is shown.'
			: unaccounted === undefined
				? ''
				: `Task Manager shows <strong>${formatBytes(processBytes)}</strong>; the report tracks <strong>${formatBytes(answer.totalBytes)}</strong> of it. The remaining <strong>${formatBytes(unaccounted)}</strong> is allocator headers and spare capacity, code, thread stacks, static data and caches the report does not enumerate.`;

	return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
	:root { color-scheme: light dark; }
	* { box-sizing: border-box; }
	body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); background: var(--vscode-editor-background); padding: 22px 26px 40px; line-height: 1.45; max-width: 1280px; margin: 0 auto; }
	a { color: var(--vscode-textLink-foreground); text-decoration: none; }
	a:hover { text-decoration: underline; }
	.hero { display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; flex-wrap: wrap; padding-bottom: 18px; border-bottom: 1px solid var(--vscode-panel-border); }
	.eyebrow { color: var(--vscode-textLink-foreground); font-size: .76rem; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; }
	h1 { font-size: 1.65rem; font-weight: 650; letter-spacing: -.02em; margin: 3px 0 8px; }
	.meta { display: flex; flex-wrap: wrap; gap: 6px 16px; color: var(--vscode-descriptionForeground); font-size: .84rem; }
	.meta span { white-space: nowrap; }
	.actions { display: flex; gap: 8px; flex-wrap: wrap; padding-top: 8px; }
	.actions a { border: 1px solid var(--vscode-button-border, var(--vscode-panel-border)); border-radius: 4px; padding: 5px 11px; font-size: .84rem; background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); }
	.actions a.primary { background: var(--vscode-button-background); color: var(--vscode-button-foreground); border-color: var(--vscode-button-background); }
	.actions a:hover { text-decoration: none; filter: brightness(1.08); }
	.note { margin: 16px 0 0; padding: 11px 13px; border-left: 3px solid var(--vscode-textLink-foreground); background: var(--vscode-textBlockQuote-background); font-size: .9rem; }
	.note strong { color: var(--vscode-foreground); }
	.cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 10px; margin: 18px 0 6px; }
	.card { position: relative; border: 1px solid var(--vscode-panel-border); border-radius: 7px; padding: 12px 13px 11px; background: var(--vscode-sideBar-background); overflow: hidden; }
	.card.accent { border-color: var(--vscode-textLink-foreground); }
	.card.accent:before { content: ""; position: absolute; inset: 0 auto 0 0; width: 3px; background: var(--vscode-textLink-foreground); }
	.card .label { color: var(--vscode-descriptionForeground); font-size: .73rem; font-weight: 600; letter-spacing: .055em; text-transform: uppercase; }
	.card .value { font-size: 1.42rem; font-weight: 650; letter-spacing: -.02em; margin: 5px 0 2px; }
	.card .hint { color: var(--vscode-descriptionForeground); font-size: .78rem; }
	.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 14px; margin-top: 18px; }
	.panel { border: 1px solid var(--vscode-panel-border); border-radius: 7px; padding: 13px 14px; background: var(--vscode-editorWidget-background, var(--vscode-sideBar-background)); }
	h2 { font-size: .95rem; font-weight: 650; margin: 0 0 10px; }
	table { border-collapse: collapse; width: 100%; }
	th, td { text-align: left; padding: 5px 6px; border-bottom: 1px solid var(--vscode-panel-border); vertical-align: top; }
	tr:last-child td { border-bottom: 0; }
	th { color: var(--vscode-descriptionForeground); font-weight: 550; font-size: .78rem; }
	td { font-size: .86rem; }
	td.number { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
	.row-hint { display: block; color: var(--vscode-descriptionForeground); font-size: .75rem; margin-top: 1px; }
	.guidance { margin: 11px 0 0; color: var(--vscode-descriptionForeground); font-size: .84rem; }
	details { margin-top: 18px; border-top: 1px solid var(--vscode-panel-border); padding-top: 12px; }
	summary { cursor: pointer; color: var(--vscode-descriptionForeground); font-size: .85rem; }
	pre { white-space: pre-wrap; overflow-wrap: anywhere; background: var(--vscode-textCodeBlock-background); padding: 12px; border-radius: 4px; font-family: var(--vscode-editor-font-family); font-size: .82rem; margin-top: 10px; }
	@media (max-width: 640px) { body { padding: 14px; } .hero { gap: 10px; } h1 { font-size: 1.3rem; } }
</style>
</head>
<body>
<header class="hero">
	<div>
		<div class="eyebrow">Cpp Language Server</div>
		<h1>Memory report</h1>
		<div class="meta">
			<span>version ${escapeHtml(answer.version)}</span>
			<span>pid ${answer.processId}</span>
			<span>workspace ${workspace}</span>
			<span>generated ${escapeHtml(generated)}</span>
		</div>
	</div>
	<div class="actions">
		<a class="primary" href="command:cppls.showMemoryReport">Refresh</a>
		<a href="command:cppls.restartServer">Restart server</a>
	</div>
</header>

<p class="note">${delta || escapeHtml('The OS counters are not available here, so only the tracked part is shown.')}</p>

<section class="cards">
	${card('Process memory', processBytes === undefined ? 'unavailable' : formatBytes(processBytes), processHint, true)}
	${card('Tracked tables', formatBytes(answer.totalBytes), 'the analysis report below')}
	${card('Unaccounted', unaccounted === undefined ? '—' : formatBytes(unaccounted), 'allocator, stacks, code, spare capacity')}
	${card('Declarations', count(report.declarations), `${ratio}% with boxed detail`)}
	${card('Cooked readings', formatBytes(report.cookedBytes), `${count(report.cookedFiles)} file(s), budget ${formatBytes(report.cookedBudgetBytes)}`)}
	${card('Summaries', formatBytes(report.summaryBytes), `${count(report.summaries)} file(s)`)}
</section>

<div class="grid">
	<section class="panel">
		<h2>Process counters</h2>
		<table>
			<tr><th>Counter</th><th class="number">Bytes</th></tr>
			${row('Private working set', process.privateWorkingSetBytes === undefined ? '—' : formatBytes(process.privateWorkingSetBytes), undefined, 'Task Manager: Memory')}
			${row('Working set', process.workingSetBytes === undefined ? '—' : formatBytes(process.workingSetBytes), undefined, 'resident pages')}
			${row('Private bytes', process.privateBytes === undefined ? '—' : formatBytes(process.privateBytes), undefined, 'commit, not resident')}
		</table>
		<h2 style="margin-top:16px">Declarations and the detail box</h2>
		<table>
			<tr><th>Category</th><th class="number">Count</th><th class="number">Estimated</th></tr>
			${row('Declarations', count(report.declarations))}
			${row('…with boxed detail', count(report.declarationsWithDetail), report.declarationDetailBytes)}
			${row('…without detail', count(report.declarations - report.declarationsWithDetail))}
		</table>
		<p class="guidance">${escapeHtml(guidance)}</p>
	</section>

	<section class="panel">
		<h2>Readings</h2>
		<table>
			<tr><th>Table</th><th class="number">Entries</th><th class="number">Estimated</th></tr>
			${row('VFS text', count(report.vfsFiles), report.vfsTextBytes)}
			${row('VFS line indexes', count(report.vfsFiles), report.vfsLineIndexBytes)}
			${row('Summaries', count(report.summaries), report.summaryBytes)}
			${row('Cooked readings', count(report.cookedFiles), report.cookedBytes, `${count(report.cookedEvictions)} eviction(s)`)}
		</table>
		<h2 style="margin-top:16px">Caches</h2>
		<table>
			<tr><th>Table</th><th class="number">Entries</th><th class="number">Estimated</th></tr>
			${row('Macro definitions', count(report.definitions), report.definitionBytes)}
			${row('Translation units', count(report.units), report.unitBytes)}
			${row('Renderings', count(report.renderings), report.renderingBytes)}
			${row('Parse-tree views', count(report.views), report.viewBytes)}
			${row('Prepared read-ahead', count(report.prefetched), report.prefetchedBytes)}
		</table>
	</section>

	<section class="panel">
		<h2>Index and walks</h2>
		<table>
			<tr><th>Table</th><th class="number">Entries</th><th class="number">Estimated</th></tr>
			${row('Index tables', `${count(report.indexNamesEntries)} name(s)`, indexBytes)}
			${row('Name postings', count(report.indexNamePostings), report.indexNamesBytes)}
			${row('Scope postings', count(report.indexScopePostings))}
			${row('Include edges', count(report.indexEdges), report.indexEdgeBytes)}
			${row('Member lists', count(report.indexMemberLists), report.indexMemberListBytes)}
			${row('Guard/memo entries', count(report.indexMemoEntries), report.indexMemoBytes)}
			${row('Walk cache', count(report.walkCacheEntries), report.walkCacheBytes)}
			${row('Walks by content', count(report.walksByContentEntries), report.walksByContentBytes)}
			${row('Shared timelines', 'subtracted', report.sharedTimelineBytes)}
		</table>
	</section>

	<section class="panel">
		<h2>Bookkeeping</h2>
		<table>
			<tr><th>Item</th><th class="number">Entries</th><th class="number">Estimated</th></tr>
			${row('Dead-macro decisions', count(report.deadMacroDecisions), report.deadMacroBytes)}
			${row('Directive signatures', count(report.directiveSignatures))}
			${row('Include searches', count(report.includeSearches))}
			${row('Units read', count(report.unitsRead))}
		</table>
	</section>
</div>

<details>
	<summary>Server's printed report</summary>
	<pre>${escapeHtml(answer.text)}</pre>
</details>
</body>
</html>`;
}
