import { describe, expect, it } from 'vitest';
import { floatingChatSnippet, nearestCorner } from './floatingChat';

describe('nearestCorner', () => {
	it('snaps dragged coordinates to the nearest viewport corner', () => {
		expect(nearestCorner(100, 100, 1200, 800)).toBe('top-left');
		expect(nearestCorner(1000, 100, 1200, 800)).toBe('top-right');
		expect(nearestCorner(100, 700, 1200, 800)).toBe('bottom-left');
		expect(nearestCorner(1000, 700, 1200, 800)).toBe('bottom-right');
	});
});

describe('floatingChatSnippet', () => {
	it('returns a concise stripped 1-line preview of the latest reply or prompt', () => {
		expect(
			floatingChatSnippet([
				{ kind: 'user', text: 'Fix bug' },
				{ kind: 'tool', text: 'ignored' },
				{ kind: 'assistant', text: '## **Fixed** `toolbarFit.ts`\nMore details below' }
			])
		).toBe('Fixed toolbarFit.ts');
		expect(floatingChatSnippet([{ kind: 'assistant', text: 'a'.repeat(100) }], 20)).toBe(`${'a'.repeat(19)}…`);
		expect(floatingChatSnippet([{ kind: 'tool', text: 'x' }])).toBe('');
	});
});
