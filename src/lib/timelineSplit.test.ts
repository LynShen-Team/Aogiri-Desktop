import { describe, expect, it } from 'vitest';
import {
	OVERSCAN_ROWS,
	computeVirtualWindow,
	reasoningPreviewLine,
	splitConversationTimelineLiveTail
} from './timelineSplit';

type StubMsg = { kind: string; id: number };
const mk = (kinds: string[]): StubMsg[] => kinds.map((kind, id) => ({ kind, id }));

describe('splitConversationTimelineLiveTail', () => {
	it('keeps everything in one list when not virtualized or idle', () => {
		const msgs = mk(['user', 'assistant', 'user', 'assistant']);
		expect(splitConversationTimelineLiveTail({ messages: msgs, virtual: false, busy: true, active: msgs[3]! })).toEqual({
			frozenCount: 4,
			liveStart: 4
		});
		expect(splitConversationTimelineLiveTail({ messages: msgs, virtual: true, busy: false, active: null })).toEqual({
			frozenCount: 4,
			liveStart: 4
		});
	});

	it('splits off the trailing active turn when virtualizing and streaming', () => {
		const msgs = mk([
			...Array.from({ length: 40 }, (_, i) => (i % 2 === 0 ? 'user' : 'assistant')),
			'user',
			'reasoning',
			'tool',
			'assistant'
		]);
		const res = splitConversationTimelineLiveTail({
			messages: msgs,
			virtual: true,
			busy: true,
			active: msgs.at(-1)!
		});
		expect(res).toEqual({ frozenCount: 40, liveStart: 40 });
	});

	it('falls back to the active streaming message when the trailing turn is very long', () => {
		const msgs = mk(['user', ...Array.from({ length: 45 }, () => 'tool'), 'assistant']);
		const res = splitConversationTimelineLiveTail({
			messages: msgs,
			virtual: true,
			busy: true,
			active: msgs.at(-1)!
		});
		expect(res).toEqual({ frozenCount: 46, liveStart: 46 });
	});

	it('does not bisect a tool group across the frozen/live boundary', () => {
		const msgs = mk(['user', 'assistant', 'tool', 'tool', 'tool']);
		const res = splitConversationTimelineLiveTail({
			messages: msgs,
			virtual: true,
			busy: true,
			active: null,
			// Indices 2..4 form one tool group headed at index 2.
			toolGroupHeadIndex: (idx) => (idx >= 2 ? 2 : undefined)
		});
		expect(res).toEqual({ frozenCount: 2, liveStart: 2 });
	});
});

describe('computeVirtualWindow', () => {
	it('uses lean row-based overscan (3 rows on each side) rather than large pixel buffers', () => {
		// 20 tall rows, 500px each -> total 10,000px.
		const offsets = Array.from({ length: 21 }, (_, i) => i * 500);
		// Viewport 600px at scrollTop 5000 covers rows 10..11; overscan 3 -> 7..14.
		const win = computeVirtualWindow(offsets, 20, 5000, 600, true, OVERSCAN_ROWS);
		expect(win).toEqual({ first: 7, last: 14 });
	});

	it('anchors at the end before initial placement', () => {
		const offsets = Array.from({ length: 51 }, (_, i) => i * 200);
		const win = computeVirtualWindow(offsets, 50, 0, 600, false, OVERSCAN_ROWS);
		expect(win.last).toBe(49);
		expect(win.first).toBeGreaterThanOrEqual(40);
	});
});

describe('reasoningPreviewLine', () => {
	it('extracts the latest non-empty trimmed line and strips markdown prefixes', () => {
		expect(reasoningPreviewLine('First line\n\n### **Checking** `MessageList.svelte`\n  \n')).toBe(
			'Checking MessageList.svelte'
		);
		expect(reasoningPreviewLine('- Inspecting virtualizer\n- Adjusting **overscan** to 3')).toBe(
			'Adjusting overscan to 3'
		);
		expect(reasoningPreviewLine('   \n\n  ')).toBe('');
	});
});
