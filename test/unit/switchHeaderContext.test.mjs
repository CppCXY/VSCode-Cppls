// Unit tests for the pure half of `cppls.switchHeaderContext`: which candidates are usable, which one is the target,
// and what the picker says. The module is free of `vscode`, so all of it runs in a plain Node.js process.
//
// Run with `npm run test:unit` (which compiles `src/` to `out/` first), after `npm run compile`.

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const model = require('../../out/switchHeaderContextModel.js');

const {
	SWITCH_HEADER_CONTEXT_METHOD,
	candidates_of,
	pick_items,
	range_of,
	target_of,
} = model;

const AT = (line, character = 0) => ({ line, character });
const RANGE = (start, end) => ({ start, end });
const LOCATION = (uri, range = RANGE(AT(0), AT(0))) => ({ uri, range });

const HEADER = LOCATION('file:///p/widget.h');
const SOURCE = LOCATION('file:///p/widget.cpp', RANGE(AT(1), AT(20)));
const OTHER = LOCATION('file:///p/other.cpp', RANGE(AT(2), AT(12)));

test('the method is the one the server answers', () => {
	assert.equal(SWITCH_HEADER_CONTEXT_METHOD, 'textDocument/switchHeaderContext');
});

test('an unusable candidate is dropped rather than opened', () => {
	const answer = {
		candidates: [HEADER, {}, null, { uri: '' }, { uri: 42 }, SOURCE],
	};
	assert.deepEqual(candidates_of(answer), [HEADER, SOURCE]);
});

test('a missing or empty answer has no candidates', () => {
	assert.deepEqual(candidates_of(undefined), []);
	assert.deepEqual(candidates_of(null), []);
	assert.deepEqual(candidates_of({}), []);
	assert.deepEqual(candidates_of({ candidates: null }), []);
});

test('the target is the answer target', () => {
	const answer = { target: SOURCE, candidates: [SOURCE, OTHER] };
	assert.equal(target_of(answer), SOURCE);
});

test('without a target the first candidate is the answer', () => {
	// The server always sends `target === candidates[0]`; this is what keeps a client honest when it does not.
	assert.deepEqual(target_of({ target: null, candidates: [SOURCE, OTHER] }), SOURCE);
	assert.deepEqual(target_of({ candidates: [SOURCE, OTHER] }), SOURCE);
});

test('an answer with nothing usable has no target', () => {
	assert.equal(target_of({ target: null, candidates: [] }), undefined);
	assert.equal(target_of({ target: { uri: '' }, candidates: [{}] }), undefined);
});

test('a usable range is handed through', () => {
	assert.deepEqual(range_of(SOURCE), RANGE(AT(1), AT(20)));
});

test('a range an editor cannot place is rejected, so the file opens at its top', () => {
	// A negative line, a fractional character, an inverted range and a missing range: VS Code clamps the first three
	// onto a real position, which would put the cursor where the answer never meant.
	assert.equal(range_of(LOCATION('file:///p/a.h', RANGE(AT(-1), AT(0)))), undefined);
	assert.equal(range_of(LOCATION('file:///p/a.h', RANGE(AT(0), AT(1.5)))), undefined);
	assert.equal(range_of(LOCATION('file:///p/a.h', RANGE(AT(2), AT(1)))), undefined);
	assert.equal(range_of(LOCATION('file:///p/a.h', RANGE(AT(2, 5), AT(2, 1)))), undefined);
	assert.equal(range_of({ uri: 'file:///p/a.h' }), undefined);
	assert.equal(range_of(undefined), undefined);
});

test('the picker marks the resolved context and lists the rest', () => {
	const answer = { target: SOURCE, candidates: [SOURCE, OTHER] };
	const items = pick_items(answer, (uri) => uri.replace('file:///p/', ''));

	assert.deepEqual(
		items.map((item) => [item.index, item.label, item.description]),
		[
			[0, '$(check) widget.cpp', 'the resolved context'],
			[1, '$(file) other.cpp', undefined],
		],
	);
});

test('the first row is the target even when the server named it as a separate copy', () => {
	// JSON gives `target` and `candidates[0]` as equal objects, not the same object: the mark is by URI, not identity.
	const answer = {
		target: LOCATION(SOURCE.uri, SOURCE.range),
		candidates: [LOCATION(SOURCE.uri, SOURCE.range), OTHER],
	};
	const items = pick_items(answer, (uri) => uri);
	assert.equal(items[0].description, 'the resolved context');
	assert.equal(items[1].description, undefined);
});
