import type { SchemeSeeds } from '$lib/colorScheme';

export type SchemePreset = {
	name: string;
	seeds: SchemeSeeds;
};

/** 7 curated high-contrast presets per mode (+ built-in 默认 = 8 tiles in a 4×2 grid). */
export const CURATED_SCHEMES: Record<'dark' | 'light', SchemePreset[]> = {
	dark: [
		{ name: '暖炭', seeds: { bg: '#1b1816', text: '#f3eee7', accent: '#f0a465', link: '#f0a465' } },
		{ name: '石板', seeds: { bg: '#141820', text: '#eef2f8', accent: '#eef2f8', link: '#93c5fd' } },
		{ name: '松林', seeds: { bg: '#121a16', text: '#e9f2ed', accent: '#e9f2ed', link: '#6ee7b7' } },
		{ name: '墨蓝', seeds: { bg: '#121622', text: '#edf1fa', accent: '#8ab4f8', link: '#93c5fd' } },
		{ name: '暮紫', seeds: { bg: '#191521', text: '#f1ecf8', accent: '#f1ecf8', link: '#c4b5fd' } },
		{ name: '红木', seeds: { bg: '#1d1516', text: '#f5ecec', accent: '#f5ecec', link: '#fda4af' } },
		{ name: '纯黑', seeds: { bg: '#0c0c0d', text: '#f0f0f2', accent: '#f0f0f2', link: '#a78bfa' } }
	],
	light: [
		{ name: '羊皮', seeds: { bg: '#f6f0e4', text: '#1a140e', accent: '#1a140e', link: '#9a3412' } },
		{ name: '冷雾', seeds: { bg: '#f2f5f9', text: '#121822', accent: '#121822', link: '#1d4ed8' } },
		{ name: '青瓷', seeds: { bg: '#eff6f2', text: '#101b15', accent: '#101b15', link: '#0f766e' } },
		{ name: '樱纸', seeds: { bg: '#f9f2f4', text: '#1e1216', accent: '#1e1216', link: '#be123c' } },
		{ name: '薰衣草', seeds: { bg: '#f4f2fa', text: '#171324', accent: '#171324', link: '#6d28d9' } },
		{ name: '沙砾', seeds: { bg: '#f3efe9', text: '#1b1713', accent: '#1b1713', link: '#92400e' } },
		{ name: '纯白', seeds: { bg: '#ffffff', text: '#111111', accent: '#111111', link: '#4f46e5' } }
	]
};
