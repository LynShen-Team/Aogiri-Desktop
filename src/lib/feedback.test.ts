import { describe, expect, it } from 'vitest';
import {
	FEEDBACK_CATEGORIES,
	FEEDBACK_STATUSES,
	gzipDataURL,
	logBundle,
	normalizeFeedbackCategory,
	normalizeFeedbackStatus,
	parseFeedbackTickets,
	redact
} from './feedback';

describe('feedback categories and tickets', () => {
	it('supports bug, feature, and other categories matching the gateway', () => {
		expect(FEEDBACK_CATEGORIES).toEqual(['bug', 'feature', 'other']);
		expect(normalizeFeedbackCategory('bug')).toBe('bug');
		expect(normalizeFeedbackCategory('feature')).toBe('feature');
		expect(normalizeFeedbackCategory('idea')).toBe('feature');
		expect(normalizeFeedbackCategory('other')).toBe('other');
		expect(normalizeFeedbackCategory('unknown')).toBe('bug');
	});

	it('parses tickets across all 4 states and response envelopes', () => {
		expect(FEEDBACK_STATUSES).toEqual(['open', 'in_progress', 'resolved', 'closed']);
		expect(normalizeFeedbackStatus('open')).toBe('open');
		expect(normalizeFeedbackStatus('in_progress')).toBe('in_progress');
		expect(normalizeFeedbackStatus('in-progress')).toBe('in_progress');
		expect(normalizeFeedbackStatus('resolved')).toBe('resolved');
		expect(normalizeFeedbackStatus('closed')).toBe('closed');
		expect(normalizeFeedbackStatus('other')).toBe('open');

		const parsed = parseFeedbackTickets({
			tickets: [
				{ id: 't1', ticket_no: 101, title: 'Login issue', status: 'open', category: 'bug', created_at: '2026-12-27T01:00:00Z' },
				{ id: 't2', ticket_no: '#102', title: 'Dark theme tweak', status: 'in_progress', category: 'feature' },
				{ id: 't3', ticket_no: '103', title: 'Billing question', status: 'resolved', category: 'other' },
				{ id: 't4', ticket_no: '104', title: 'Done', status: 'closed', category: 'other' }
			]
		});
		expect(parsed).toEqual([
			{ id: 't1', ticket_no: '101', title: 'Login issue', status: 'open', category: 'bug', created_at: '2026-12-27T01:00:00Z' },
			{ id: 't2', ticket_no: '102', title: 'Dark theme tweak', status: 'in_progress', category: 'feature', created_at: '' },
			{ id: 't3', ticket_no: '103', title: 'Billing question', status: 'resolved', category: 'other', created_at: '' },
			{ id: 't4', ticket_no: '104', title: 'Done', status: 'closed', category: 'other', created_at: '' }
		]);
		expect(parseFeedbackTickets({ data: [{ id: 'd1', ticket_no: 5, title: 'Hi', state: 'resolved', category: 'other' }] })).toHaveLength(1);
		expect(parseFeedbackTickets(null)).toEqual([]);
	});
});

describe('feedback logs', () => {
	it('take secrets and the user name out', () => {
		const line = [
			'Authorization: Bearer abcdef0123456789',
			'{"access_token":"tok-very-secret","model":"gpt-6"}',
			'key=sk-ant-0123456789abcdef0123 url=https://x?token=abc123&page=2',
			'jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijkl',
			'cwd /Users/alice/dev/app and /home/bob/x and C:\\Users\\carol\\proj'
		].join('\n');
		const out = redact(line);
		for (const secret of ['abcdef0123456789', 'tok-very-secret', 'sk-ant-0123456789', 'abc123', 'eyJhbGci', 'alice', 'bob', 'carol'])
			expect(out).not.toContain(secret);
		expect(out).toContain('"model":"gpt-6"');
		expect(out).toContain('page=2');
		expect(out).toContain('/Users/~/dev/app');
	});

	it('bundles the logs under their names and gzips them', async () => {
		const text = logBundle([
			{ name: 'lynshen.log', text: 'one' },
			{ name: 'daemon.log', text: 'two' }
		]);
		expect(text).toBe('===== lynshen.log =====\none\n\n===== daemon.log =====\ntwo');
		const url = await gzipDataURL(text);
		expect(url.startsWith('data:application/gzip;base64,')).toBe(true);
		const bytes = Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0));
		const back = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
		expect(back).toBe(text);
	});
});
