import { describe, expect, it } from 'vitest';
import { lightnessOf, schemeProblems } from '$lib/colorScheme';
import { CURATED_SCHEMES } from './schemePresets';

describe('CURATED_SCHEMES', () => {
	it('provides 7 WCAG-verified presets for both dark and light modes', () => {
		for (const mode of ['dark', 'light'] as const) {
			expect(CURATED_SCHEMES[mode]).toHaveLength(7);
			for (const preset of CURATED_SCHEMES[mode]) {
				expect(lightnessOf(preset.seeds.bg), `${mode}/${preset.name} lightness`).toBe(mode);
				expect(schemeProblems(preset.seeds), `${mode}/${preset.name} contrast`).toEqual([]);
			}
		}
	});
});
