import { describe, expect, it } from 'vitest';
import { setLocale } from '$lib/i18n';
import { defaultEffort, effortLabel, nearestEffort, stepStop, stopAt, tickLayout } from './effort';

describe('effort helpers', () => {
	it('defaults to the provider default, else medium, else the first tier', () => {
		expect(defaultEffort(['default', 'none', 'low', 'medium', 'high', 'xhigh'])).toBe('default');
		expect(defaultEffort(['none', 'low', 'default'])).toBe('default');
		expect(defaultEffort(['low', 'medium', 'high'])).toBe('medium');
		expect(defaultEffort(['low', 'high'])).toBe('low');
		expect(defaultEffort([])).toBe('');
		// An ACP agent's unset value: none of the tiers.
		expect(defaultEffort(['low', 'medium', 'high', 'max'], 'default')).toBe('default');
		expect(defaultEffort(['minimal', 'low', 'high'], 'auto')).toBe('auto');
	});

	it('rounds a saved effort to what the new model offers, as the engine does', () => {
		const gpt = ['none', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra'];
		const kimi = ['low', 'medium', 'high'];
		const deepseek = ['low', 'medium', 'high', 'max'];
		// Offered: kept.
		expect(nearestEffort('max', gpt)).toBe('max');
		expect(nearestEffort('ultra', gpt)).toBe('ultra');
		// Above the model's top: its highest tier, not the start effort.
		expect(nearestEffort('max', kimi)).toBe('high');
		expect(nearestEffort('ultra', kimi)).toBe('high');
		expect(nearestEffort('ultra', deepseek)).toBe('max');
		// Between two tiers: the next higher one.
		expect(nearestEffort('xhigh', deepseek)).toBe('max');
		expect(nearestEffort('none', kimi)).toBe('low');
		// Nothing chosen yet, "default", or an unknown word: the start effort.
		expect(nearestEffort('', kimi)).toBe('medium');
		expect(nearestEffort('default', kimi)).toBe('medium');
		expect(nearestEffort('turbo', deepseek)).toBe('medium');
		expect(nearestEffort('high', ['default', 'none'])).toBe('default');
		expect(nearestEffort('high', [])).toBe('');
		// An ACP agent's unset value stays its own start.
		expect(nearestEffort('auto', ['low', 'high'], 'auto')).toBe('auto');
	});

	it('labels efforts', () => {
		expect(effortLabel('ultra')).toBe('Ultra');
		expect(effortLabel('max')).toBe('Max');
		expect(effortLabel('high')).toBe('High');
		expect(effortLabel('xhigh')).toBe('XHigh');
		setLocale('en');
		expect(effortLabel('default')).toBe('Default');
		expect(effortLabel('auto')).toBe('Auto');
		setLocale('zh');
		expect(effortLabel('default')).toBe('默认');
		expect(effortLabel('auto')).toBe('自动');
		expect(effortLabel('')).toBe('');
	});

	it('snaps a pointer to the nearest stop', () => {
		// 5 stops over 0..100 → at 0, 25, 50, 75, 100
		expect(stopAt(0, 0, 100, 5)).toBe(0);
		expect(stopAt(12, 0, 100, 5)).toBe(0);
		expect(stopAt(13, 0, 100, 5)).toBe(1);
		expect(stopAt(60, 0, 100, 5)).toBe(2);
		expect(stopAt(-40, 0, 100, 5)).toBe(0);
		expect(stopAt(400, 0, 100, 5)).toBe(4);
		expect(stopAt(50, 0, 100, 1)).toBe(0);
	});

	it('steps with arrow / Home / End keys, clamped', () => {
		expect(stepStop('ArrowLeft', 0, 4)).toBe(0);
		expect(stepStop('ArrowRight', 1, 4)).toBe(2);
		expect(stepStop('ArrowRight', 3, 4)).toBe(3);
		expect(stepStop('Home', 2, 4)).toBe(0);
		expect(stepStop('End', 0, 4)).toBe(3);
		expect(stepStop('Enter', 1, 4)).toBeNull();
	});

	// Ticket #97: gpt-6.3-astra's seven stops in the 340px model menu (a
	// 312px pill) drew "Ultra" and "Persistent" on top of each other.
	describe('stop labels', () => {
		// Label widths at 11px (Inter), Low … Persistent.
		const seven = [22, 41, 26, 34, 25, 29, 56];
		const overlaps = (lay: { left: number; shown: boolean }[], widths: number[], gap: number) => {
			const boxes = lay.map((b, i) => ({ ...b, right: b.left + widths[i] })).filter((b) => b.shown);
			return boxes.some((a, i) => boxes.some((b, j) => i !== j && a.left < b.right + gap && b.left < a.right + gap));
		};

		it('never overlaps, never leaves the pill, always shows the pick and fits as many as it can', () => {
			for (const span of [180, 240, 280, 312, 400, 600])
				for (const widths of [seven, [30, 30], [56], [90, 90, 90, 90, 90, 90, 90, 90], [22, 41, 26, 34, 25, 29, 56, 56]])
					for (let sel = -1; sel < widths.length; sel++) {
						const lay = tickLayout(widths, span, sel, 12);
						const at = `span ${span}, ${widths.length} stops, selected ${sel}`;
						expect(overlaps(lay, widths, 6), at).toBe(false);
						for (const [i, b] of lay.entries()) {
							expect(b.left, at).toBeGreaterThanOrEqual(0);
							expect(b.left + Math.min(widths[i], span), at).toBeLessThanOrEqual(span + 1e-9);
						}
						if (sel >= 0) expect(lay[sel].shown, at).toBe(true);
						// Each hidden label would have touched a shown one.
						for (const [i, b] of lay.entries())
							if (!b.shown) {
								const forced = lay.map((x, j) => ({ ...x, shown: x.shown || j === i }));
								expect(overlaps(forced, widths, 6), `${at}: label ${i} hidden with room`).toBe(true);
							}
					}
		});

		it('shows every label when they fit, the pick and the ends when they do not', () => {
			expect(tickLayout(seven, 600, 5, 12).every((b) => b.shown)).toBe(true);
			// 312px: "Ultra" picked, "Persistent" has no room beside it.
			const ultra = tickLayout(seven, 312, 5, 12);
			expect(ultra[5].shown).toBe(true);
			expect(ultra[0].shown).toBe(true);
			expect(ultra[6].shown).toBe(false);
			// "Max" picked: both ends show, Ultra gives way to Persistent.
			const max = tickLayout(seven, 312, 4, 12);
			expect([max[0].shown, max[4].shown, max[5].shown, max[6].shown]).toEqual([true, true, false, true]);
			// The last label ends at the pill's edge, the first starts in it.
			expect(max[6].left + seven[6]).toBe(312);
			expect(max[0].left).toBe(1);
		});

		it('hides all labels until they are measured', () => {
			expect(tickLayout([22, 0, 26], 300, 0, 12).every((b) => !b.shown)).toBe(true);
			expect(tickLayout(seven, 0, 0, 12).every((b) => !b.shown)).toBe(true);
		});
	});
});
