// Unit tests for the pure half of `cppls.showFileContext`: the status-bar line, the tooltip, and the page.
//
// Run with `npm run test:unit` (which compiles `src/` to `out/` first).

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const model = require('../../out/fileContextModel.js');

const { FILE_CONTEXT_METHOD, context_status_text, context_tooltip, escape_html, file_name, has_context, render_file_context } =
	model;

const ANSWER = {
	path: 'E:/proj/src/a.c',
	language: 'C++',
	standard: 'c++20',
	compiler: {
		path: 'C:/llvm/bin/clang++.exe',
		version: 'clang version 18.1.8',
		source: 'named by the compile database',
		note: null,
	},
	includePaths: [
		{ path: 'E:/proj/include', system: false },
		{ path: 'C:/llvm/include', system: true },
	],
	defines: ['VALUE=1'],
	undefines: ['OTHER'],
	database: 'E:/proj/compile_commands.json',
	arguments: ['clang++', '-std=c++20', '-DVALUE=1', '-Iinclude', '-c', 'src/a.c'],
	directory: 'E:/proj',
	header: null,
};

const HEADER_ANSWER = {
	...ANSWER,
	path: 'E:/proj/include/items.h',
	header: {
		unit: 'E:/proj/src/a.c',
		origin: 'a file that includes it',
		candidates: 2,
	},
};

test('the method is the extension method the server declares', () => {
	assert.equal(FILE_CONTEXT_METHOD, 'cppls/fileContext');
});

test('html escapes the characters a path or a macro can contain', () => {
	assert.equal(escape_html('<script>alert("x&y")</script>'), '&lt;script&gt;alert(&quot;x&amp;y&quot;)&lt;/script&gt;');
});

test('a path is named by its last segment on either separator', () => {
	assert.equal(file_name('E:/proj/include/items.h'), 'items.h');
	assert.equal(file_name('E:\\proj\\include\\items.h'), 'items.h');
	assert.equal(file_name('items.h'), 'items.h');
});

test('an empty answer is not a context', () => {
	assert.equal(has_context(undefined), false);
	assert.equal(has_context(null), false);
	assert.equal(has_context({}), false);
	assert.equal(has_context({ language: '' }), false);
	assert.equal(has_context(ANSWER), true);
});

test('the status line is language, standard and, for a header, the unit it is read through', () => {
	assert.equal(context_status_text(ANSWER), 'C++ · c++20');
	assert.equal(context_status_text(HEADER_ANSWER), 'C++ · c++20 · ctx a.c');
	assert.equal(context_status_text({ path: 'x.c', language: 'C' }), 'C');
	assert.equal(context_status_text(undefined), '');
});

test('the tooltip names the reason the context was chosen and how the compiler was found', () => {
	const header = context_tooltip(HEADER_ANSWER);
	assert.match(header, /Read as C\+\+ \(c\+\+20\)\./);
	assert.match(header, /Header context: E:\/proj\/src\/a\.c/);
	assert.match(header, /Chosen by a file that includes it — 2 unit\(s\)/);
	assert.match(header, /Compiler: C:\/llvm\/bin\/clang\+\+\.exe \(named by the compile database\)/);
	assert.match(header, /Click to show the file context\./);
	assert.equal(context_tooltip(undefined), 'cppls: no file context yet');
});

test('the page shows the command, the include paths and the header context', () => {
	const page = render_file_context(HEADER_ANSWER);
	assert.match(page, /<h1>items\.h<\/h1>/);
	assert.match(page, /<dd>C\+\+ · <code>c\+\+20<\/code><\/dd>/);
	assert.match(page, /clang\+\+ -std=c\+\+20 -DVALUE=1 -Iinclude -c src\/a\.c/);
	assert.match(page, /E:\/proj\/include/);
	assert.match(page, /C:\/llvm\/include<\/code><\/td><td>system/);
	assert.match(page, /<code>VALUE=1<\/code>/);
	assert.match(page, /<code>OTHER<\/code>/);
	assert.match(page, /E:\/proj\/compile_commands\.json/);
	assert.match(page, /a\.c<\/code>/);
	assert.match(page, /a file that includes it/);
	assert.match(page, /2 unit\(s\) could read it/);
	assert.match(page, /command:cppls\.switchHeaderContext/);
});

test('the page shows a source as its own translation unit', () => {
	const page = render_file_context(ANSWER);
	assert.match(page, /This file is its own translation unit/);
	assert.doesNotMatch(page, /command:cppls\.switchHeaderContext/);
});

test('a value the server sent cannot inject markup', () => {
	const hostile = {
		...ANSWER,
		defines: ['<script>alert(1)</script>'],
		includePaths: [{ path: '<img src=x onerror=alert(1)>', system: false }],
	};
	const page = render_file_context(hostile);
	assert.doesNotMatch(page, /<script>alert\(1\)<\/script>/);
	assert.match(page, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
	assert.doesNotMatch(page, /<img src=x/);
});

test('an old server, or a file with nothing to say, gives a page rather than a crash', () => {
	for (const answer of [undefined, null, {}]) {
		const page = render_file_context(answer);
		assert.match(page, /The server answered no file context/);
	}
	const sparse = render_file_context({ path: 'x.c', language: 'C', compiler: null, includePaths: null, defines: null });
	assert.doesNotMatch(sparse, /undefined|null/);
});
