/**
 * The pure half of `cppls.switchHeaderContext`: the method name, the answer's shape, and the decisions a test can make
 * without an editor — which candidates are usable, which one is the target, and what a picker should say about them.
 *
 * The editor half is `switchHeaderContext.ts`, and the split is the one `inactiveRegionsModel` makes: a decision that
 * needs no `vscode` is tested in a plain Node process (`test/unit/switchHeaderContext.test.mjs`).
 */

export const SWITCH_HEADER_CONTEXT_METHOD = 'textDocument/switchHeaderContext';

export interface IServerPosition {
	line: number;
	character: number;
}

export interface IServerRange {
	start: IServerPosition;
	end: IServerPosition;
}

/** One file the header-context relation joins, at the place the relation is written. */
export interface IHeaderContextLocation {
	uri: string;
	range: IServerRange;
}

/**
 * The server's answer: the file to open, and every file the relation joins (the target first).
 *
 * Both fields are optional here because a **client** has to tolerate an answer that is missing them — an older server
 * answers `null`, a malformed one answers `{}` — and the functions below are what turn that into a decision.
 */
export interface IHeaderContextAnswer {
	target?: IHeaderContextLocation | null;
	candidates?: IHeaderContextLocation[] | null;
}

/** One row of the picker, in the shape a test can compare. */
export interface IHeaderContextPick {
	/** The position in [`candidates_of`]'s list, so the caller can map the pick back to the location it was given. */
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
 * The range is validated rather than trusted: a range the server computed for text the client has since changed can
 * name a line that no longer exists, and VS Code clamps such a range onto the last line — which would put the cursor
 * somewhere the answer never meant. `undefined` makes the caller open the file at its top, which is the honest
 * fallback.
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
 * **The file the command should open** — the server's target when it named one that is usable, and the first
 * candidate otherwise. The two agree when the server is well-behaved (`target` *is* `candidates[0]`), and this is the
 * rule that keeps them agreeing when it is not.
 */
export function target_of(
	answer: IHeaderContextAnswer | undefined | null,
): IHeaderContextLocation | undefined {
	return is_usable(answer?.target) ? answer.target : candidates_of(answer)[0];
}

/**
 * **The picker's rows**, the target first.
 *
 * The first row is marked and described as the resolved context, because that is the file a plain switch would have
 * opened: a reader who opens the list is choosing *another* context, and the list has to say which one is the answer.
 * `name_of` decides what a row is called — the editor passes the workspace-relative path, a test passes the URI.
 */
export function pick_items(
	answer: IHeaderContextAnswer | undefined | null,
	name_of: (uri: string) => string,
): IHeaderContextPick[] {
	const candidates = candidates_of(answer);
	// By **URI**, not by object identity: the server's `target` is its own copy of the first candidate, and a client
	// that compared references would mark nothing.
	const target = target_of(answer)?.uri;
	return candidates.map((candidate, index) => {
		const is_target = candidate.uri === target;
		return {
			index,
			label: `${is_target ? '$(check) ' : '$(file) '}${name_of(candidate.uri)}`,
			description: is_target ? 'the resolved context' : undefined,
		};
	});
}
