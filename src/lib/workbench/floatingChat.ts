// Pure corner-anchor snapping and status snippet helpers for
// FloatingChatHost (SidePaneFullViewConversationHost pattern).

export type CornerAnchor = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';

/** Snap a dragged floating dock's center `(cx, cy)` to the nearest viewport corner. */
export function nearestCorner(cx: number, cy: number, viewportWidth: number, viewportHeight: number): CornerAnchor {
	const horizontal = cx < viewportWidth / 2 ? 'left' : 'right';
	const vertical = cy < viewportHeight / 2 ? 'top' : 'bottom';
	return `${vertical}-${horizontal}`;
}

/** Extract a concise 1-line preview of the latest assistant reply or user prompt
 *  for the collapsed floating dock pill. */
export function floatingChatSnippet(
	messages: readonly { kind: string; text?: string }[],
	maxLen = 72
): string {
	for (let i = messages.length - 1; i >= 0; i--) {
		const m = messages[i]!;
		if (m.kind !== 'assistant' && m.kind !== 'user') continue;
		const raw = (m.text ?? '').trim();
		if (!raw) continue;
		// Prefer the first non-empty line for assistant replies so the pill reads cleanly.
		const line = raw
			.split(/\r?\n/)
			.map((l) => l.trim().replace(/^#{1,6}\s+/, '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1'))
			.find((l) => l.length > 0);
		if (!line) continue;
		return line.length > maxLen ? `${line.slice(0, maxLen - 1)}…` : line;
	}
	return '';
}
