// Offscreen `inert`-clone zero-flicker responsive toolbar fit (ZCode pattern).
// Measures overflow against a hidden, `inert` clone only when the real toolbar
// overflows or is already compact, then sets `data-composer-compact="0|1|2|3"`
// on the real toolbar so CSS progressively shortens/hides lower-priority labels
// without EVER unmounting real buttons, losing hover, or closing open popovers.

export type CompactLevel = 0 | 1 | 2 | 3;
export const COMPACT_LEVELS: readonly CompactLevel[] = [0, 1, 2, 3];

/** Choose the least-compact level in `[0, 1, 2, 3]` that does not overflow.
 *  Fast-paths when `currentLevel === 0` and level 0 already fits. */
export function pickCompactLevel(
	measureOverflow: (level: CompactLevel) => boolean,
	currentLevel: CompactLevel
): CompactLevel {
	if (currentLevel === 0 && !measureOverflow(0)) return 0;
	for (const level of COMPACT_LEVELS) {
		if (!measureOverflow(level)) return level;
	}
	return 3;
}

const POPOVER_SELECTOR = '.pop, [role="menu"], [role="dialog"], [role="listbox"]';

/** Observe a composer footer toolbar and maintain its `data-composer-compact`
 *  attribute (`"0" | "1" | "2" | "3"`) with zero flicker. */
export function observeComposerToolbarFit(toolbar: HTMLElement): () => void {
	let current: CompactLevel = 0;
	let raf = 0;
	toolbar.dataset.composerCompact = '0';

	const measure = () => {
		raf = 0;
		const width = toolbar.clientWidth;
		if (width <= 0) return;

		// Fast path: already at level 0 and not overflowing -> no clone needed.
		const realOverflows = toolbar.scrollWidth > width + 1;
		if (current === 0 && !realOverflows) return;

		const parent = toolbar.parentElement;
		if (!parent) return;

		const clone = toolbar.cloneNode(true) as HTMLElement;
		clone.setAttribute('aria-hidden', 'true');
		if ('inert' in clone) (clone as HTMLElement & { inert: boolean }).inert = true;
		clone.setAttribute('inert', '');
		// Strip open floating popovers from the clone so their width never distorts measurement.
		for (const pop of clone.querySelectorAll(POPOVER_SELECTOR)) pop.remove();
		Object.assign(clone.style, {
			position: 'fixed',
			top: '-9999px',
			left: '-9999px',
			width: `${width}px`,
			maxWidth: `${width}px`,
			visibility: 'hidden',
			pointerEvents: 'none',
			contain: 'layout style'
		});

		parent.appendChild(clone);
		let next: CompactLevel = current;
		try {
			next = pickCompactLevel((level) => {
				clone.dataset.composerCompact = String(level);
				return clone.scrollWidth > clone.clientWidth + 1;
			}, current);
		} finally {
			clone.remove();
		}

		if (next !== current) {
			current = next;
			toolbar.dataset.composerCompact = String(next);
		}
	};

	const schedule = () => {
		if (!raf) raf = requestAnimationFrame(measure);
	};

	const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
	ro?.observe(toolbar);

	// Re-measure when toolbar buttons/labels change (e.g. model switch, branch change).
	const mo =
		typeof MutationObserver === 'undefined'
			? null
			: new MutationObserver((records) => {
					for (const r of records) {
						if (r.type === 'attributes' && r.target === toolbar && r.attributeName === 'data-composer-compact') continue;
						schedule();
						return;
					}
				});
	mo?.observe(toolbar, { childList: true, subtree: true, characterData: true });

	schedule();

	return () => {
		cancelAnimationFrame(raf);
		ro?.disconnect();
		mo?.disconnect();
	};
}
