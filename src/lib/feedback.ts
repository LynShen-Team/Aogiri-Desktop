// A bug report's logs: the end of the engine's and the daemon's logs,
// with secrets and the user's name in paths taken out, gzipped into one
// attachment of the ticket (backend: application/gzip, at most 8 MB).

export type FeedbackCategory = 'bug' | 'feature' | 'other';
export const FEEDBACK_CATEGORIES: readonly FeedbackCategory[] = ['bug', 'feature', 'other'] as const;

export type FeedbackStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export const FEEDBACK_STATUSES: readonly FeedbackStatus[] = ['open', 'in_progress', 'resolved', 'closed'] as const;

export interface FeedbackTicket {
	id: string;
	ticket_no: string;
	title: string;
	status: FeedbackStatus;
	category: FeedbackCategory;
	created_at: string;
}

export function normalizeFeedbackCategory(raw: unknown): FeedbackCategory {
	if (raw === 'feature' || raw === 'idea') return 'feature';
	if (raw === 'other') return 'other';
	return 'bug';
}

export function normalizeFeedbackStatus(raw: unknown): FeedbackStatus {
	const value = typeof raw === 'string' ? raw.trim().toLowerCase().replace(/-/g, '_') : '';
	if (value === 'in_progress' || value === 'resolved' || value === 'closed') return value;
	return 'open';
}

function asObject(v: unknown): Record<string, unknown> | null {
	return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function extractList(body: unknown): unknown[] {
	if (Array.isArray(body)) return body;
	const obj = asObject(body);
	if (!obj) return [];
	for (const key of ['tickets', 'items', 'data']) {
		const v = obj[key];
		if (Array.isArray(v)) return v;
		const nested = asObject(v);
		if (nested) {
			if (Array.isArray(nested.tickets)) return nested.tickets;
			if (Array.isArray(nested.items)) return nested.items;
		}
	}
	return [];
}

/** Parses GET /api/desktop/feedback responses into normalized tickets. */
export function parseFeedbackTickets(body: unknown): FeedbackTicket[] {
	const out: FeedbackTicket[] = [];
	for (const raw of extractList(body)) {
		const item = asObject(raw);
		if (!item) continue;
		const rawNo = item.ticket_no ?? item.number ?? item.no;
		const ticketNo = rawNo == null ? '' : String(rawNo).trim().replace(/^#/, '');
		const id = item.id != null ? String(item.id) : ticketNo;
		const title = typeof item.title === 'string' ? item.title.trim() : typeof item.subject === 'string' ? item.subject.trim() : '';
		if (!id && !title) continue;
		out.push({
			id: id || `${out.length}`,
			ticket_no: ticketNo,
			title,
			status: normalizeFeedbackStatus(item.status ?? item.state),
			category: normalizeFeedbackCategory(item.category),
			created_at: typeof item.created_at === 'string' ? item.created_at : typeof item.updated_at === 'string' ? item.updated_at : ''
		});
	}
	return out;
}

/** Patterns of secrets a log line can carry, and what replaces them. */
const SECRETS: [RegExp, string][] = [
	[/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, '$1 [redacted]'],
	[/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, '[redacted-jwt]'],
	[/\b(sk|jcp|ghp|gho|xox[abp]|pk)[-_][A-Za-z0-9_-]{12,}/g, '[redacted-key]'],
	[/("?(?:access_token|refresh_token|id_token|api_key|apikey|api-key|authorization|password|secret|token|key)"?\s*[:=]\s*)("[^"]*"|[^\s,&}]+)/gi, '$1[redacted]'],
	[/(\/Users\/|\/home\/)[^/\s"']+/g, '$1~'],
	[/([A-Za-z]:\\\\?Users\\\\?)[^\\\s"']+/g, '$1~']
];

export function redact(text: string): string {
	return SECRETS.reduce((out, [pattern, to]) => out.replace(pattern, to), text);
}

/** The logs as one text, each under its name, redacted. */
export function logBundle(logs: { name: string; text: string }[]): string {
	return logs.map((log) => `===== ${log.name} =====\n${redact(log.text)}`).join('\n\n');
}

/** `text` gzipped, as a data URL a ticket attachment takes. */
export async function gzipDataURL(text: string): Promise<string> {
	const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
	const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
	let binary = '';
	for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return `data:application/gzip;base64,${btoa(binary)}`;
}
