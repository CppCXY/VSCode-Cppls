/**
 * The pure half of `cppls.showFileContext`: the request name, the answer's shape, and the two renderings a test can
 * compare without an editor — the page and the status-bar line.
 *
 * The question the page answers is "why is this file read like this": which compiler's headers and macros are in
 * force, which command line and database named them, what the standard is, and — for a header — which translation unit
 * gives it its environment and which rule chose that unit. Every one of those is a fact the server already decided;
 * the page only prints them, which is why it is free of `vscode` and tested in a plain Node process.
 */

/** The extension method the server declares as `FileContextRequest`. */
export const FILE_CONTEXT_METHOD = 'cppls/fileContext';

export interface IFileContextCompiler {
	path?: string | null;
	version?: string | null;
	/** How it was chosen: `.cppls.toml`, the compile database, `CXX`/`CC`, the platform, `PATH`, or the system. */
	source: string;
	note?: string | null;
}

export interface IFileContextIncludePath {
	path: string;
	system: boolean;
}

/** The translation unit a header is read in, the rule that chose it, and how many units could have. */
export interface IFileContextHeader {
	unit: string;
	origin: string;
	candidates: number;
}

/** The server's `cppls/fileContext` answer. */
export interface IFileContext {
	path: string;
	/** `C`, `C++`, `CUDA C++`, `Unreal C++` or `Ascend C`. */
	language: string;
	standard?: string | null;
	compiler?: IFileContextCompiler | null;
	includePaths?: IFileContextIncludePath[] | null;
	defines?: string[] | null;
	undefines?: string[] | null;
	/** The compilation database the command came from. */
	database?: string | null;
	arguments?: string[] | null;
	directory?: string | null;
	header?: IFileContextHeader | null;
}

const HTML_ESCAPES: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&#39;',
};

/** Escape text for an HTML body or attribute. */
export function escape_html(text: string): string {
	return text.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]);
}

/** A path's last segment, whatever separator it was written with. */
export function file_name(path: string): string {
	const segments = path.split(/[\\/]/);
	return segments[segments.length - 1] || path;
}

/** Is there anything to show? An empty answer is an old server or a file the analysis has not read. */
export function has_context(answer: IFileContext | undefined | null): answer is IFileContext {
	return typeof answer?.language === 'string' && answer.language.length > 0;
}

/**
 * **The status-bar line**: the language and standard, and for a header the unit it is read through.
 *
 * Kept short because a status bar is a glance, not a page — `C++ · c++20 · ctx a.c`. The page (and the tooltip) carry
 * the rest.
 */
export function context_status_text(answer: IFileContext | undefined | null): string {
	if (!has_context(answer)) {
		return '';
	}
	const parts = [answer.language];
	if (answer.standard) {
		parts.push(answer.standard);
	}
	if (answer.header) {
		parts.push(`ctx ${file_name(answer.header.unit)}`);
	}
	return parts.join(' · ');
}

/** **The status bar's tooltip**: the same facts, with the paths and the reason the unit was chosen. */
export function context_tooltip(answer: IFileContext | undefined | null): string {
	if (!has_context(answer)) {
		return 'cppls: no file context yet';
	}
	const lines = [`Read as ${answer.language}${answer.standard ? ` (${answer.standard})` : ''}.`];
	if (answer.header) {
		lines.push(
			`Header context: ${answer.header.unit}`,
			`Chosen by ${answer.header.origin} — ${answer.header.candidates} unit(s) could read it.`,
		);
	}
	if (answer.compiler) {
		const compiler = answer.compiler;
		lines.push(`Compiler: ${compiler.path ?? 'none could be asked'} (${compiler.source}).`);
	}
	if (answer.database) {
		lines.push(`Command from ${answer.database}.`);
	}
	lines.push('Click to show the file context.');
	return lines.join('\n');
}

/** One `<dt>`/`<dd>` pair, when there is something to say. */
function row(term: string, value: string | undefined | null): string {
	return value === undefined || value === null || value === '' ? '' : `<dt>${term}</dt><dd>${value}</dd>`;
}

/**
 * **The page**: a pure function of the answer.
 *
 * Every value the server sent is escaped here rather than trusted: the answer contains paths, flags and macro values,
 * and a macro a project wrote may well contain `<`.
 */
export function render_file_context(answer: IFileContext | undefined | null): string {
	if (!has_context(answer)) {
		return page(
			'no context',
			'<p class="muted">The server answered no file context. It may be older than the request, or the file may not be analyzable.</p>',
		);
	}
	const compiler = answer.compiler;
	const compilerBlock = compiler
		? `<dl>
	${row('Path', escape_html(compiler.path ?? 'none — only the system header directories are known'))}
	${row('Version', compiler.version ? escape_html(compiler.version) : undefined)}
	${row('Chosen by', escape_html(compiler.source))}
	${row('Note', compiler.note ? escape_html(compiler.note) : undefined)}
</dl>`
		: '<p class="muted">No compiler could be asked, so only the system header directories are known.</p>';

	const includePaths = (answer.includePaths ?? [])
		.map(
			(include) =>
				`<tr><td><code>${escape_html(include.path)}</code></td><td>${include.system ? 'system' : 'user'}</td></tr>`,
		)
		.join('');
	const includeBlock = includePaths
		? `<table><thead><tr><th>Directory</th><th>Kind</th></tr></thead><tbody>${includePaths}</tbody></table>`
		: '<p class="muted">No include paths: the file is read against its own directory and the toolchain\'s headers.</p>';

	const defines = (answer.defines ?? []).map((define) => `<code>${escape_html(define)}</code>`).join(' ');
	const undefines = (answer.undefines ?? []).map((name) => `<code>${escape_html(name)}</code>`).join(' ');
	const macros = [row('Defined', defines), row('Undefined', undefines)].join('');

	const command = answer.arguments?.length
		? `<pre>${escape_html(answer.arguments.join(' '))}</pre>
<dl>
	${row('Working directory', answer.directory ? `<code>${escape_html(answer.directory)}</code>` : undefined)}
	${row('Database', answer.database ? `<code>${escape_html(answer.database)}</code>` : undefined)}
</dl>`
		: `<p class="muted">No compilation database names this file${answer.header ? ', so it is read with the command of the unit that includes it' : ''}.</p>`;

	const context = answer.header
		? `<dl>
	${row('Read in', `<code>${escape_html(answer.header.unit)}</code>`)}
	${row('Chosen by', escape_html(answer.header.origin))}
	${row('Candidates', `${answer.header.candidates} unit(s) could read it`)}
</dl>
<p><a href="command:cppls.switchHeaderContext">Switch Header Context…</a> changes the unit this file is read in.</p>`
		: '<p class="muted">This file is its own translation unit: it has no include context to choose.</p>';

	return page(
		escape_html(file_name(answer.path)),
		`<h1>${escape_html(file_name(answer.path))}</h1>
<p class="path"><code>${escape_html(answer.path)}</code></p>
<h2>Language</h2>
<dl>
	${row('Read as', escape_html(answer.language) + (answer.standard ? ` · <code>${escape_html(answer.standard)}</code>` : ''))}
</dl>
<h2>Compiler</h2>
${compilerBlock}
<h2>Command</h2>
${command}
<h2>Include paths</h2>
${includeBlock}
<h2>Macros</h2>
<dl>${macros}</dl>
<h2>Header context</h2>
${context}`,
	);
}

/** The page shell — the editor's own colours and fonts, and no scripts. */
function page(title: string, body: string): string {
	return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>CppLS File Context — ${title}</title>
<style>
	:root { color-scheme: light dark; }
	body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); background: var(--vscode-editor-background); padding: 22px 26px 40px; line-height: 1.45; max-width: 1100px; margin: 0 auto; }
	h1 { font-size: 1.35rem; margin: 0 0 4px; }
	h2 { font-size: 1rem; margin: 26px 0 8px; padding-bottom: 4px; border-bottom: 1px solid var(--vscode-panel-border); }
	.path { margin: 0 0 18px; color: var(--vscode-descriptionForeground); }
	dl { display: grid; grid-template-columns: max-content 1fr; gap: 4px 16px; margin: 0; }
	dt { color: var(--vscode-descriptionForeground); }
	dd { margin: 0; word-break: break-word; }
	code, pre { font-family: var(--vscode-editor-font-family); }
	pre { background: var(--vscode-textCodeBlock-background); padding: 10px 12px; border-radius: 4px; overflow-x: auto; white-space: pre-wrap; word-break: break-word; }
	table { border-collapse: collapse; width: 100%; }
	th, td { text-align: left; padding: 3px 8px 3px 0; vertical-align: top; word-break: break-word; }
	th { color: var(--vscode-descriptionForeground); font-weight: normal; }
	.muted { color: var(--vscode-descriptionForeground); }
	a { color: var(--vscode-textLink-foreground); text-decoration: none; }
	a:hover { text-decoration: underline; }
</style>
</head>
<body>
${body}
</body>
</html>`;
}
