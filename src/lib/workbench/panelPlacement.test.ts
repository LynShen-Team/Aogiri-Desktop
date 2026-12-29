import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultPanelPlace, getPanelPlace, resetPanelPlaces, setPanelPlace } from './panelPlacement';

describe('panelPlacement', () => {
	beforeEach(() => {
		const store = new Map<string, string>();
		vi.stubGlobal('localStorage', {
			getItem: (k: string) => store.get(k) ?? null,
			setItem: (k: string, v: string) => void store.set(k, v),
			removeItem: (k: string) => void store.delete(k)
		});
		resetPanelPlaces();
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('assigns smart defaults per panel type', () => {
		expect(defaultPanelPlace('files')).toBe('side');
		expect(defaultPanelPlace('git')).toBe('side');
		expect(defaultPanelPlace('browser')).toBe('side');
		expect(defaultPanelPlace('plan')).toBe('side');
		expect(defaultPanelPlace('term')).toBe('bottom');
		expect(defaultPanelPlace('agents')).toBe('bottom');
		expect(defaultPanelPlace('goal')).toBe('modal');
		expect(defaultPanelPlace('team')).toBe('modal');
		expect(defaultPanelPlace('unknown-panel')).toBe('side');
	});

	it('persists overrides and clears them when reset to default', () => {
		expect(getPanelPlace('term')).toBe('bottom');
		setPanelPlace('term', 'side');
		expect(getPanelPlace('term')).toBe('side');
		setPanelPlace('goal', 'bottom');
		expect(getPanelPlace('goal')).toBe('bottom');
		setPanelPlace('term', 'bottom');
		expect(getPanelPlace('term')).toBe('bottom');
	});
});
