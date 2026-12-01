// The memory-report page is a pure function of the server's answer, so its numbers, its detail guidance and its
// escaping can be checked without an extension host. `npm run test:unit` compiles `src/` to `out/` first.

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const memory = require('../../out/memoryReport.js');

const { MEMORY_REPORT_METHOD, formatBytes, renderMemoryReport } = memory;

function answer(overrides = {}) {
	return {
		totalBytes: 12 * 1024 * 1024,
		processId: 42,
		generatedAtMs: 0,
		version: '0.6.0',
		workspace: '/p/<workspace>',
		processMemory: {
			workingSetBytes: 16 * 1024 * 1024,
			privateBytes: 20 * 1024 * 1024,
			privateWorkingSetBytes: 18 * 1024 * 1024,
		},
		text: 'summaries 3 | declarations 10',
		report: {
			vfsFiles: 2,
			vfsTextBytes: 1024,
			vfsLineIndexBytes: 128,
			summaries: 3,
			summaryBytes: 8 * 1024 * 1024,
			declarations: 10,
			declarationsWithDetail: 9,
			declarationDetailBytes: 2 * 1024 * 1024,
			cookedFiles: 1,
			cookedBytes: 1024 * 1024,
			cookedBudgetBytes: 256 * 1024 * 1024,
			cookedEvictions: 0,
			definitions: 0,
			definitionBytes: 0,
			units: 1,
			unitBytes: 0,
			renderings: 0,
			renderingBytes: 0,
			views: 0,
			viewBytes: 0,
			deadMacroDecisions: 0,
			deadMacroBytes: 0,
			directiveSignatures: 0,
			includeSearches: 0,
			unitsRead: 1,
			walkCacheEntries: 0,
			walkCacheBytes: 0,
			walksByContentEntries: 0,
			walksByContentBytes: 0,
			sharedTimelineBytes: 0,
			indexNamesBytes: 0,
			indexNamePostings: 0,
			indexScopePostings: 0,
			indexEdges: 0,
			indexEdgeBytes: 0,
			indexMemberLists: 0,
			indexMemberListBytes: 0,
			indexMemoEntries: 0,
			indexMemoBytes: 0,
			indexNamesEntries: 0,
			indexScopeEntries: 0,
			prefetched: 0,
			prefetchedBytes: 0,
			...overrides,
		},
	};
}

test('the method is the one the server declares', () => {
	assert.equal(MEMORY_REPORT_METHOD, 'cppls/memoryReport');
});

test('byte counts use the unit a reader expects', () => {
	assert.equal(formatBytes(0), '0 B');
	assert.equal(formatBytes(1024), '1.0 KB');
	assert.equal(formatBytes(1536), '1.5 KB');
	assert.equal(formatBytes(12 * 1024 * 1024), '12.0 MB');
});

test('the page shows the detail ratio and names the risk at ninety percent', () => {
	const html = renderMemoryReport(answer());
	assert.match(html, /90% with boxed detail/);
	assert.match(html, /side table|largely offset/);
});

test('the page shows the OS process memory beside the tracked estimate', () => {
	const html = renderMemoryReport(answer());
	assert.match(html, /Process memory/);
	assert.match(html, /Task Manager shows/);
	assert.match(html, /18\.0 MB/);
	assert.match(html, /12\.0 MB/);
	assert.match(html, /6\.0 MB/);
});

test('the page escapes workspace and log text rather than injecting it', () => {
	const html = renderMemoryReport(answer());
	assert.ok(html.includes('/p/&lt;workspace&gt;'));
	assert.ok(!html.includes('<workspace>'));
	assert.ok(html.includes('summaries 3 | declarations 10'));
});

test('a report with no declarations has no division by zero', () => {
	const html = renderMemoryReport(
		answer({ declarations: 0, declarationsWithDetail: 0, declarationDetailBytes: 0 }),
	);
	assert.match(html, /0% with boxed detail/);
});
