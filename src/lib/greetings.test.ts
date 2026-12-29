import { beforeEach, describe, expect, it } from 'vitest';
import { pickGreeting, resetGreetingCache, sessionGreeting } from './greetings';

describe('greetings', () => {
	beforeEach(() => {
		resetGreetingCache();
	});

	it('returns non-empty headlines for zh and en', () => {
		expect(pickGreeting('zh', undefined, 14).trim().length).toBeGreaterThan(0);
		expect(pickGreeting('en', undefined, 14).trim().length).toBeGreaterThan(0);
	});

	it('never repeats the same headline consecutively', () => {
		let prev = pickGreeting('zh', undefined, 14);
		for (let i = 0; i < 40; i++) {
			const next = pickGreeting('zh', undefined, 14);
			expect(next).not.toBe(prev);
			prev = next;
		}
		let prevEn = pickGreeting('en', undefined, 23);
		for (let i = 0; i < 40; i++) {
			const next = pickGreeting('en', undefined, 23);
			expect(next).not.toBe(prevEn);
			prevEn = next;
		}
	});

	it('keeps sessionGreeting stable per session and locale', () => {
		const first = sessionGreeting('s-alpha', 'zh', 9);
		expect(sessionGreeting('s-alpha', 'zh', 9)).toBe(first);
		const en = sessionGreeting('s-alpha', 'en', 9);
		expect(en).not.toBe(first);
		expect(sessionGreeting('s-alpha', 'en', 9)).toBe(en);
	});

	it('varies greetings across different sessions', () => {
		const seen = new Set<string>();
		for (let i = 0; i < 20; i++) {
			seen.add(sessionGreeting(`s-${i}`, 'zh', 15));
		}
		expect(seen.size).toBeGreaterThan(1);
	});
});
