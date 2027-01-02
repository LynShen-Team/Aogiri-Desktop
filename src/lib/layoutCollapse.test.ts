import { describe, expect, it } from 'vitest';
import {
	SIDEBAR_MIN_CHAT_WIDTH,
	SIDE_PANEL_MIN_CHAT_WIDTH,
	decideWindowAutoCollapse,
	hasHorizontalSplit
} from './layoutCollapse';
import type { TileNode } from './workbench/tiles';

describe('decideWindowAutoCollapse', () => {
	it('does nothing when the window widens or stays the same width (never force-reopens)', () => {
		expect(
			decideWindowAutoCollapse({
				windowWidth: 1000,
				prevWindowWidth: 900,
				chatWidth: 300,
				hasSidePanel: true,
				sidePanelWidth: 320,
				sidebarOpen: true
			})
		).toEqual({ collapseSidePanel: false, collapseSidebar: false });

		expect(
			decideWindowAutoCollapse({
				windowWidth: 900,
				prevWindowWidth: 900,
				chatWidth: 300,
				hasSidePanel: true,
				sidePanelWidth: 320,
				sidebarOpen: true
			})
		).toEqual({ collapseSidePanel: false, collapseSidebar: false });
	});

	it('collapses only the side panel first when chat drops below 440px and reclaiming it keeps chat >= 360px', () => {
		expect(
			decideWindowAutoCollapse({
				windowWidth: 960,
				prevWindowWidth: 1100,
				chatWidth: SIDE_PANEL_MIN_CHAT_WIDTH - 20,
				hasSidePanel: true,
				sidePanelWidth: 300,
				sidebarOpen: true
			})
		).toEqual({ collapseSidePanel: true, collapseSidebar: false });
	});

	it('collapses both side panel and sidebar when even reclaiming the side panel stays below 360px', () => {
		expect(
			decideWindowAutoCollapse({
				windowWidth: 560,
				prevWindowWidth: 700,
				chatWidth: 200,
				hasSidePanel: true,
				sidePanelWidth: 140,
				sidebarOpen: true
			})
		).toEqual({ collapseSidePanel: true, collapseSidebar: true });
	});

	it('collapses the left sidebar when no side panel is open and chat drops below 360px', () => {
		expect(
			decideWindowAutoCollapse({
				windowWidth: 600,
				prevWindowWidth: 720,
				chatWidth: SIDEBAR_MIN_CHAT_WIDTH - 10,
				hasSidePanel: false,
				sidePanelWidth: 0,
				sidebarOpen: true
			})
		).toEqual({ collapseSidePanel: false, collapseSidebar: true });
	});

	it('keeps everything open while chat width stays comfortable', () => {
		expect(
			decideWindowAutoCollapse({
				windowWidth: 1150,
				prevWindowWidth: 1200,
				chatWidth: 520,
				hasSidePanel: true,
				sidePanelWidth: 360,
				sidebarOpen: true
			})
		).toEqual({ collapseSidePanel: false, collapseSidebar: false });
	});
});

describe('hasHorizontalSplit', () => {
	const leaf = (id: string): TileNode => ({ kind: 'leaf', id, tabs: [], active: '' });
	it('detects horizontal (row) splits only', () => {
		expect(hasHorizontalSplit(null)).toBe(false);
		expect(hasHorizontalSplit(leaf('a'))).toBe(false);
		expect(hasHorizontalSplit({ kind: 'split', id: 's1', dir: 'col', ratio: 0.6, a: leaf('a'), b: leaf('b') })).toBe(false);
		expect(hasHorizontalSplit({ kind: 'split', id: 's1', dir: 'row', ratio: 0.6, a: leaf('a'), b: leaf('b') })).toBe(true);
		expect(
			hasHorizontalSplit({
				kind: 'split',
				id: 's1',
				dir: 'col',
				ratio: 0.7,
				a: { kind: 'split', id: 's2', dir: 'row', ratio: 0.5, a: leaf('a'), b: leaf('b') },
				b: leaf('c')
			})
		).toBe(true);
	});
});
