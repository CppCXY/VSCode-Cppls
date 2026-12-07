// Unit tests for the pure half of `cppls.switchHeaderContext`: which candidates are usable, which one is in force,
// and what the picker says. The module is free of `vscode`, so all of it runs in a plain Node.js process.
//
// Run with `npm run test:unit` (which compiles `src/` to `out/` first).

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const model = require('../../out/switchHeaderContextModel.js');

const {
	HEADER_CONTEXT_METHOD,
	SWITCH_HEADER_CONTEXT_METHOD,
	candidates_of,
	chosen_index,
	chosen_of,
	pick_items,
	range_of,
} = model;

const AT = (line, character = 0) => ({ line, character });
const RANGE = (start, end) => ({ start, end });
const SITE = (uri, range = RANGE(AT(0), AT(0))) => ({ uri, range });

const A = SITE('file:///p/src/a.c', RANGE(AT(1), AT(20)));
const B = SITE('file:///p/src/b.c', RANGE(AT(1), AT(20)));

test('the two methods are the ones the server answers', () => {
	assert.equal(HEADER_CONTEXT_METHOD, 'textDocument/headerContext');
	assert.equal(SWITCH_HEADER_CONTEXT_METHOD, 'textDocument/switchHeaderContext');
});

test('an unusable candidate is dropped rather than offered', () => {
	const answer = { candidates: [A, {}, null, { uri: '' }, { uri: 42 }, B] };
	assert.deepEqual(candidates_of(answer), [A, B]);
});

test('a missing or empty answer has no candidates', () => {
	assert.deepEqual(candidates_of(undefined), []);
	assert.deepEqual(candidates_of(null), []);
	assert.deepEqual(candidates_of({}), []);
	assert.deepEqual(candidates_of({ candidates: null }), []);
});

test('the environment in force is the answer chosen', () => {
	assert.equal(chosen_of({ chosen: B, candidates: [A, B] }), B);
});

test('without a chosen the first candidate answers, the way the server orders them', () => {
	assert.deepEqual(chosen_of({ chosen: null, candidates: [A, B] }), A);
	assert.deepEqual(chosen_of({ candidates: [B, A] }), B);
	assert.equal(chosen_of({ chosen: { uri: '' }, candidates: [] }), undefined);
});

test('the chosen one is found by URI, not by object identity', () => {
	// JSON gives `chosen` and `candidates[0]` as equal objects, not the same object.
	const answer = { chosen: SITE(A.uri, A.range), candidates: [SITE(A.uri, A.range), B] };
	assert.equal(chosen_index(answer), 0);
	assert.equal(chosen_index({ candidates: [A, B] }), 0);
	// A chosen unit the list does not hold marks no row: the picker shows the list it was given, and `Auto` stays the
	// way back to a resolution the server and the client disagree about.
	assert.equal(chosen_index({ chosen: { uri: 'file:///p/elsewhere.c' }, candidates: [A, B] }), -1);
});

test('a usable range is handed through', () => {
	assert.deepEqual(range_of(A), RANGE(AT(1), AT(20)));
});

test('a range an editor cannot place is rejected, so the unit opens at its top', () => {
	assert.equal(range_of(SITE('file:///p/a.h', RANGE(AT(-1), AT(0)))), undefined);
	assert.equal(range_of(SITE('file:///p/a.h', RANGE(AT(0), AT(1.5)))), undefined);
	assert.equal(range_of(SITE('file:///p/a.h', RANGE(AT(2), AT(1)))), undefined);
	assert.equal(range_of(SITE('file:///p/a.h', RANGE(AT(2, 5), AT(2, 1)))), undefined);
	assert.equal(range_of({ uri: 'file:///p/a.h' }), undefined);
	assert.equal(range_of(undefined), undefined);
});

test('the picker offers Auto first and marks the environment in force', () => {
	const answer = { chosen: B, candidates: [B, A] };
	const items = pick_items(answer, (uri) => uri.replace('file:///p/src/', ''));

	assert.deepEqual(
		items.map((item) => [item.index, item.label, item.description]),
		[
			[-1, '$(sync) Auto', "the project's resolution — b.c"],
			[0, '$(check) b.c', '#include on line 2'],
			[1, '$(file) a.c', '#include on line 2'],
		],
	);
});

test('Auto says what the resolution is, and is the only row when nothing reads the file', () => {
	const items = pick_items({ candidates: [] }, (uri) => uri);
	assert.deepEqual(items, [
		{ index: -1, label: '$(sync) Auto', description: "the project's resolution" },
	]);
});
