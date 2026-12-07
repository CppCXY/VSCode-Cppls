/**
 * The pure half of `cppls.switchHeaderContext`: the two method names, the answer's shape, and the decisions a test can
 * make without an editor — which candidates are usable, which one is in force, what the picker says about them, and
 * whether a range the server sent can be placed at all.
 *
 * The editor half is `switchHeaderContext.ts`, and the split is the one `inactiveRegionsModel` makes: a decision that
 * needs no `vscode` is tested in a plain Node process (`test/unit/switchHeaderContext.test.mjs`).
 *
 * ```text
 * textDocument/headerContext        { chosen, candidates }   the units that read this file
 * textDocument/switchHeaderContext  { chosen, candidates }   …after reading it in the chosen one
 * ```
 */

/** The read half: the units that read a header, and the one in force. */
export const HEADER_CONTEXT_METHOD = 'textDocument/headerContext';

/** The write half: read the file in a given unit, or go back to the project's resolution (`context: null`). */
export const SWITCH_HEADER_CONTEXT_METHOD = 'textDocument/switchHeaderContext';

export interface IServerPosition {
	line: number;
	character: number;
}

export interface IServerRange {
	start: IServerPosition;
	end: IServerPosition;
}

/** One unit that reads the file, at the `#include` line that names it (or `(0,0)` when it does not include it). */
export interface IHeaderContextLocation {
	uri: string;
	range: IServerRange;
}

/**
 * The server's answer.
 *
 * Both fields are optional here because a **client** has to tolerate an answer missing them — an older server answers
 * `null`, a malformed one `{}` — and the functions below turn that into a decision.
 */
export interface IHeaderContextAnswer {
	chosen?: IHeaderContextLocation | null;
	candidates?: IHeaderContextLocation[] | null;
}

/** One row of the picker, in the shape a test can compare. `index` is the candidate's, or `-1` for "Auto". */
export interface IHeaderContextPick {
	index: number;
	label: string;
	description?: string;
	detail?: string;
}

/** Is this something a client can open? The URI is the part that has to be there. */
export function is_usable(location: unknown): location is IHeaderContextLocation {
	if (typeof location !== 'object' || location === null) {
		return false;
	}
	const uri = (location as { uri?: unknown }).uri;
	return typeof uri === 'string' && uri.length > 0;
}

/**
 * A location's range, or `undefined` when it is not a position an editor can place.
 *
 * Validated rather than trusted: a range the server computed for text the client has since changed can name a line
 * that no longer exists, and VS Code clamps such a range onto the last line — which would point at a `#include` the
 * answer never meant. `undefined` makes the caller fall back to the top of the unit, which is the honest answer.
 */
export function range_of(
	location: IHeaderContextLocation | undefined | null,
): IServerRange | undefined {
	const range = location?.range;
	if (typeof range !== 'object' || range === null) {
		return undefined;
	}
	const valid = (position: IServerPosition | undefined): position is IServerPosition =>
		typeof position === 'object' &&
		position !== null &&
		Number.isInteger(position.line) &&
		position.line >= 0 &&
		Number.isInteger(position.character) &&
		position.character >= 0;
	if (!valid(range.start) || !valid(range.end)) {
		return undefined;
	}
	if (
		range.end.line < range.start.line ||
		(range.end.line === range.start.line && range.end.character < range.start.character)
	) {
		return undefined;
	}
	return range;
}

/** **The candidates, in the server's order**, with anything unusable dropped. */
export function candidates_of(
	answer: IHeaderContextAnswer | undefined | null,
): IHeaderContextLocation[] {
	const candidates = answer?.candidates;
	return Array.isArray(candidates) ? candidates.filter(is_usable) : [];
}

/**
 * **The environment in force** — the server's `chosen` when it named a usable one, and the first candidate otherwise.
 * The two agree when the server is well behaved (`chosen` *is* `candidates[0]`); this is what keeps them agreeing when
 * it is not.
 */
export function chosen_of(
	answer: IHeaderContextAnswer | undefined | null,
): IHeaderContextLocation | undefined {
	return is_usable(answer?.chosen) ? answer.chosen : candidates_of(answer)[0];
}

/** The index of the environment in force in [`candidates_of`]'s list, or `-1` when the list does not hold it. */
export function chosen_index(answer: IHeaderContextAnswer | undefined | null): number {
	const chosen = chosen_of(answer)?.uri;
	return candidates_of(answer).findIndex((candidate) => candidate.uri === chosen);
}

/**
 * **The picker's rows**: `Auto` first, then every unit, the one in force marked.
 *
 * `Auto` is always offered, because a reader who changed the context earlier needs a way back to the project's own
 * resolution — and it says what that resolution *is* in its description, so choosing it is not a blind click. `name_of`
 * decides what a row is called (the editor passes the workspace-relative path, a test the URI).
 */
export function pick_items(
	answer: IHeaderContextAnswer | undefined | null,
	name_of: (uri: string) => string,
): IHeaderContextPick[] {
	const candidates = candidates_of(answer);
	const chosen = chosen_index(answer);
	const items: IHeaderContextPick[] = [
		{
			index: -1,
			label: '$(sync) Auto',
			description:
				chosen >= 0
					? `the project's resolution — ${name_of(candidates[chosen].uri)}`
					: "the project's resolution",
		},
	];
	for (const [index, candidate] of candidates.entries()) {
		const line = range_of(candidate)?.start.line;
		items.push({
			index,
			label: `${index === chosen ? '$(check) ' : '$(file) '}${name_of(candidate.uri)}`,
			description:
				line === undefined || line === 0 ? undefined : `#include on line ${line + 1}`,
			detail: candidate.uri,
		});
	}
	return items;
}
