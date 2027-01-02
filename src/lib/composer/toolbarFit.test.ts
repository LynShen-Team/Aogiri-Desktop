import { describe, expect, it } from 'vitest';
import { COMPACT_LEVELS, pickCompactLevel, type CompactLevel } from './toolbarFit';

describe('pickCompactLevel', () => {
	it('fast-paths level 0 without probing higher levels when already at level 0 and fitting', () => {
		const probed: CompactLevel[] = [];
		const level = pickCompactLevel((lvl) => {
			probed.push(lvl);
			return false;
		}, 0);
		expect(level).toBe(0);
		expect(probed).toEqual([0]);
	});

	it('picks the least-compact level that fits when narrower', () => {
		expect(pickCompactLevel((lvl) => lvl < 1, 0)).toBe(1);
		expect(pickCompactLevel((lvl) => lvl < 2, 0)).toBe(2);
		expect(pickCompactLevel((lvl) => lvl < 3, 1)).toBe(3);
	});

	it('expands back down to level 0 when the pane widens again', () => {
		expect(pickCompactLevel(() => false, 3)).toBe(0);
		expect(pickCompactLevel((lvl) => lvl < 1, 3)).toBe(1);
	});

	it('clamps to max compact level 3 when even level 3 overflows', () => {
		expect(pickCompactLevel(() => true, 0)).toBe(3);
		expect(COMPACT_LEVELS).toEqual([0, 1, 2, 3]);
	});
});
