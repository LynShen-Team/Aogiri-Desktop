// Smart auto-collapse on window resize based on actual primary conversation
// tile width. Triggered ONLY by `window.resize` (never by the conversation's
// own ResizeObserver, so manual splitter drags are never snapped back) and
// never force-reopens panels when the window widens again.

import type { TileNode } from './workbench/tiles';

export const SIDE_PANEL_MIN_CHAT_WIDTH = 440;
export const SIDEBAR_MIN_CHAT_WIDTH = 360;

export interface AutoCollapseInput {
	windowWidth: number;
	prevWindowWidth: number;
	/** Current measured width (px) of the primary conversation tile. */
	chatWidth: number;
	/** Whether a horizontal side panel is currently visible beside the conversation. */
	hasSidePanel: boolean;
	/** Measured width (px) of the side panel area that would be reclaimed if hidden. */
	sidePanelWidth: number;
	/** Whether the left navigation sidebar is currently expanded. */
	sidebarOpen: boolean;
}

export interface AutoCollapseDecision {
	collapseSidePanel: boolean;
	collapseSidebar: boolean;
}

/** Whether a mosaic tree currently has a horizontal (`dir === 'row'`) split. */
export function hasHorizontalSplit(node: TileNode | null): boolean {
	if (!node || node.kind === 'leaf') return false;
	if (node.dir === 'row') return true;
	return hasHorizontalSplit(node.a) || hasHorizontalSplit(node.b);
}

/** Decide whether to auto-collapse the secondary side panel and/or left sidebar
 *  when the window shrinks. Never collapses on widen, never reopens on widen. */
export function decideWindowAutoCollapse(input: AutoCollapseInput): AutoCollapseDecision {
	const { windowWidth, prevWindowWidth, chatWidth, hasSidePanel, sidePanelWidth, sidebarOpen } = input;
	// Only act when the window actually shrank and chat width is measured.
	if (windowWidth >= prevWindowWidth || chatWidth <= 0) {
		return { collapseSidePanel: false, collapseSidebar: false };
	}

	let collapseSidePanel = false;
	let projectedChatWidth = chatWidth;

	if (hasSidePanel && chatWidth < SIDE_PANEL_MIN_CHAT_WIDTH) {
		collapseSidePanel = true;
		projectedChatWidth += Math.max(0, sidePanelWidth);
	}

	const collapseSidebar = sidebarOpen && projectedChatWidth < SIDEBAR_MIN_CHAT_WIDTH;
	return { collapseSidePanel, collapseSidebar };
}
