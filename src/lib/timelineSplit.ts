// ZCode-style timeline live-tail separation and low-overscan virtual windowing
// helpers for MessageList. Keeping the trailing active turn out of the
// virtualized frozen history means streaming token/height growth never forces
// virtualizer offset recalculation or history re-renders.

export const OVERSCAN_ROWS = 3;
const MAX_LIVE_TAIL_MESSAGES = 32;

export interface TimelineSplitInput<T extends { kind: string }> {
	messages: readonly T[];
	virtual: boolean;
	busy: boolean;
	active: T | null;
	/** Optional lookup returning the index of the head message of a tool group
	 *  that contains `index`, so the split boundary never bisects a tool group. */
	toolGroupHeadIndex?: (index: number) => number | undefined;
}

export interface TimelineSplit {
	/** Number of frozen history messages managed by the virtualizer (`0..frozenCount-1`). */
	frozenCount: number;
	/** Start index of the live tail rendered in normal DOM flow (`liveStart..messages.length-1`). */
	liveStart: number;
}

/** Split a virtualized conversation timeline into a frozen history prefix and a
 *  live streaming tail. When idle or non-virtualized, everything stays in one
 *  list (`frozenCount === messages.length`). */
export function splitConversationTimelineLiveTail<T extends { kind: string }>(
	input: TimelineSplitInput<T>
): TimelineSplit {
	const { messages, virtual, busy, active, toolGroupHeadIndex } = input;
	const n = messages.length;
	if (!virtual || (!busy && !active) || n === 0) {
		return { frozenCount: n, liveStart: n };
	}

	let liveStart = -1;
	// Prefer splitting at the start of the active trailing user turn when it is
	// reasonably bounded so the entire active turn flows naturally outside the
	// virtualized prefix.
	for (let i = n - 1; i >= 0; i--) {
		if (messages[i]!.kind === 'user') {
			if (i > 0 && n - i <= MAX_LIVE_TAIL_MESSAGES) liveStart = i;
			break;
		}
	}

	if (liveStart < 0 && active) {
		const idx = messages.lastIndexOf(active);
		if (idx > 0) liveStart = idx;
	}

	if (liveStart < 0) {
		liveStart = Math.max(0, n - 1);
	}

	// Never bisect a tool group across the frozen / live boundary.
	if (toolGroupHeadIndex && liveStart > 0 && liveStart < n) {
		const head = toolGroupHeadIndex(liveStart);
		if (head !== undefined && head < liveStart) {
			liveStart = n - head <= MAX_LIVE_TAIL_MESSAGES ? head : n;
		}
	}

	if (liveStart <= 0 || liveStart >= n) {
		return { frozenCount: n, liveStart: n };
	}
	return { frozenCount: liveStart, liveStart };
}

/** Compute the inclusive `[first, last]` window over `frozenCount` virtualized
 *  rows with lean row-based overscan (`OVERSCAN_ROWS = 3`). */
export function computeVirtualWindow(
	offsets: readonly number[],
	frozenCount: number,
	scrollTop: number,
	viewH: number,
	placed: boolean,
	overscanRows = OVERSCAN_ROWS
): { first: number; last: number } {
	if (frozenCount <= 0) return { first: 0, last: -1 };
	if (!placed) {
		const end = offsets[frozenCount] ?? 0;
		const need = Math.max(viewH || 800, 400);
		let first = frozenCount - 1;
		while (first > 0 && end - (offsets[first] ?? 0) < need) first--;
		first = Math.max(0, first - overscanRows);
		return { first, last: frozenCount - 1 };
	}
	const top = Math.max(0, scrollTop);
	const bottom = scrollTop + Math.max(viewH, 0);
	let first = 0;
	while (first < frozenCount - 1 && (offsets[first + 1] ?? 0) <= top) first++;
	let last = first;
	while (last < frozenCount - 1 && (offsets[last + 1] ?? 0) < bottom) last++;
	return {
		first: Math.max(0, first - overscanRows),
		last: Math.min(frozenCount - 1, last + overscanRows)
	};
}

/** Extract the latest non-empty trimmed single line from a streaming reasoning
 *  chunk, stripping lightweight markdown formatting prefixes so the single-line
 *  preview reads cleanly without raw syntax noise. */
export function reasoningPreviewLine(chunk: string): string {
	const lines = chunk.split(/\r?\n/);
	for (let i = lines.length - 1; i >= 0; i--) {
		const cleaned = lines[i]!
			.trim()
			.replace(/^#{1,6}\s+/, '')
			.replace(/^[-*+]\s+/, '')
			.replace(/^\d+\.\s+/, '')
			.replace(/\*\*([^*]+)\*\*/g, '$1')
			.replace(/`([^`]+)`/g, '$1')
			.replace(/\s+/g, ' ')
			.trim();
		if (cleaned) return cleaned;
	}
	return '';
}
