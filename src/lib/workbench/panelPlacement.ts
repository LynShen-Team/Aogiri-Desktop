// Smart default dock placement per workbench panel, with localStorage overrides
// updated whenever the user repositions an already-open panel.

export type DockPlace = 'side' | 'bottom' | 'modal';

const STORAGE_KEY = 'aogiri-panel-places';

export const DEFAULT_PANEL_PLACE: Record<string, DockPlace> = {
	files: 'side',
	git: 'side',
	browser: 'side',
	plan: 'side',
	term: 'bottom',
	agents: 'bottom',
	goal: 'modal',
	team: 'modal'
};

function isDockPlace(value: unknown): value is DockPlace {
	return value === 'side' || value === 'bottom' || value === 'modal';
}

function readOverrides(): Record<string, DockPlace> {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return {};
		const parsed = JSON.parse(raw);
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
		const out: Record<string, DockPlace> = {};
		for (const [k, v] of Object.entries(parsed)) {
			if (isDockPlace(v)) out[k] = v;
		}
		return out;
	} catch {
		return {};
	}
}

/** The panel's built-in smart default placement. */
export function defaultPanelPlace(panel: string): DockPlace {
	return DEFAULT_PANEL_PLACE[panel] ?? 'side';
}

/** The panel's effective placement (user override if saved, else smart default). */
export function getPanelPlace(panel: string): DockPlace {
	const overrides = readOverrides();
	return overrides[panel] ?? defaultPanelPlace(panel);
}

/** Remember the user's chosen placement after repositioning an open panel. */
export function setPanelPlace(panel: string, place: DockPlace): void {
	const overrides = readOverrides();
	if (place === defaultPanelPlace(panel)) {
		delete overrides[panel];
	} else {
		overrides[panel] = place;
	}
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(overrides));
	} catch {
		/* ignore quota/private mode */
	}
}

/** Clear all saved panel placement overrides (used by tests). */
export function resetPanelPlaces(): void {
	try {
		localStorage.removeItem(STORAGE_KEY);
	} catch {
		/* ignore */
	}
}
