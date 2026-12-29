// Pure helpers for the composer's reasoning-effort slider.

import { t } from '$lib/i18n';

/** The effort the engine starts a model at (agent-core config.rs
 *  `default_effort`): "default" (the provider's own setting) when offered,
 *  else "medium", else the first tier. An ACP agent whose level can be left
 *  to it (`unset`, its `default_effort`: OpenCode's "default", oh-my-pi's
 *  "auto") starts there, which is none of the tiers. */
export function defaultEffort(efforts: string[], unset = ''): string {
	if (unset) return unset;
	return (['default', 'medium'].find((effort) => efforts.includes(effort)) ?? efforts[0]) || '';
}

/** Tiers from lowest to highest (agent-core config.rs `EFFORT_ORDER`). */
const EFFORT_ORDER = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra'];

/** The effort a model offering `efforts` runs a saved or requested
 *  `effort` at, as the engine rounds it on a switch (agent-core
 *  `nearest_effort`): the effort itself when offered, else the next higher
 *  tier, else the model's highest ("max" on a model that stops at "high"
 *  runs at "high"). Rounding down never lands on "none": a model whose only
 *  tier is "none" keeps thinking at its start effort. "default", a word
 *  that is no tier, or nothing to round to: the start effort
 *  (`defaultEffort`). */
export function nearestEffort(effort: string, efforts: string[], unset = ''): string {
	if (!effort || efforts.includes(effort)) return effort || defaultEffort(efforts, unset);
	const rank = (e: string) => EFFORT_ORDER.indexOf(e);
	const wanted = rank(effort);
	const ranked = efforts.filter((e) => rank(e) >= 0).sort((a, b) => rank(a) - rank(b));
	const up = ranked.find((e) => rank(e) > wanted);
	const top = ranked.filter((e) => e !== 'none').at(-1);
	return (wanted >= 0 && (up ?? top)) || defaultEffort(efforts, unset);
}

/** Display label: "high" → "High", "xhigh" → "XHigh"; "default" (send no
 *  thinking setting: LynShen CLI 0.7.1, or an ACP agent's own level) and an
 *  ACP agent's "auto" in the UI's language. */
export function effortLabel(effort: string): string {
	if (effort === 'xhigh') return 'XHigh';
	if (effort === 'default') return t('chat.effortDefault');
	if (effort === 'auto') return t('chat.effortAuto');
	return effort ? effort[0].toUpperCase() + effort.slice(1) : effort;
}

/** Visual tier (0..4) for kinetic effort indicators and composer styling. */
export type EffortLevel = 0 | 1 | 2 | 3 | 4;

export function effortTierLevel(effort: string, efforts: string[] = []): EffortLevel {
	switch (effort) {
		case 'none':
			return 0;
		case 'minimal':
		case 'low':
			return 1;
		case 'high':
			return 3;
		case 'xhigh':
		case 'max':
		case 'ultra':
			return 4;
		case 'medium':
		case 'default':
		case 'auto':
		case '':
			return 2;
		default: {
			const idx = efforts.indexOf(effort);
			if (efforts.length > 1 && idx === efforts.length - 1) return 4;
			if (idx >= 0 && efforts.length > 0) {
				const r = idx / Math.max(1, efforts.length - 1);
				return r <= 0.25 ? 1 : r <= 0.6 ? 2 : 3;
			}
			return 2;
		}
	}
}

/** Short one-line description for the currently selected effort tier. */
export function effortDesc(effort: string): string {
	switch (effort) {
		case 'none':
			return t('chat.effortDesc.none');
		case 'minimal':
		case 'low':
			return t('chat.effortDesc.low');
		case 'high':
			return t('chat.effortDesc.high');
		case 'xhigh':
		case 'max':
		case 'ultra':
			return t('chat.effortDesc.max');
		case 'auto':
			return t('chat.effortDesc.auto');
		case 'default':
			return t('chat.effortDesc.default');
		default:
			return t('chat.effortDesc.medium');
	}
}

/** Nearest stop index for a pointer at `x` over a track spanning
 *  [left, left + width] with `count` evenly spaced stops (ends included). */
export function stopAt(x: number, left: number, width: number, count: number): number {
	if (count <= 1 || width <= 0) return 0;
	const ratio = Math.min(1, Math.max(0, (x - left) / width));
	return Math.round(ratio * (count - 1));
}

/** Arrow / Home / End navigation over `count` stops; null for other keys. */
export function stepStop(key: string, idx: number, count: number): number | null {
	const last = count - 1;
	switch (key) {
		case 'ArrowLeft':
		case 'ArrowDown':
			return Math.max(0, idx - 1);
		case 'ArrowRight':
		case 'ArrowUp':
			return Math.min(last, idx + 1);
		case 'Home':
			return 0;
		case 'End':
			return last;
		default:
			return null;
	}
}

/** Where the slider's stop labels go and which of them show (ticket #97:
 *  seven stops in the 340px model menu ran "Ultra" into "Persistent").
 *  `widths` are the labels' measured widths, `span` the width the labels
 *  may use (the slider's pill), `inset` how far the first and last stops
 *  sit inside it. Each label centres on its stop, moved in just enough to
 *  stay inside the span. A label shows when it keeps `gap` from every label
 *  already shown, taken in this order: the selected stop, the first, the
 *  last, then the rest from low to high; so with room for all every label
 *  shows, and without it the selected one and the ends come first. An
 *  unmeasured label (width 0) hides them all for that frame. */
export function tickLayout(
	widths: number[],
	span: number,
	selected: number,
	inset = 0,
	gap = 6
): { left: number; shown: boolean }[] {
	const n = widths.length;
	const room = Math.max(0, span - 2 * inset);
	const boxes = widths.map((w, i) => {
		const x = inset + (n > 1 ? (i / (n - 1)) * room : 0);
		const left = Math.max(0, Math.min(x - w / 2, span - w));
		return { left, right: left + Math.min(w, span), shown: false };
	});
	if (!(span > 0) || widths.some((w) => !(w > 0))) return boxes.map((b) => ({ left: b.left, shown: false }));
	const order = [selected, 0, n - 1, ...widths.keys()].filter((i, k, all) => i >= 0 && i < n && all.indexOf(i) === k);
	for (const i of order) {
		const b = boxes[i];
		b.shown = !boxes.some((o) => o.shown && b.left < o.right + gap && o.left < b.right + gap);
	}
	return boxes.map((b) => ({ left: b.left, shown: b.shown }));
}
