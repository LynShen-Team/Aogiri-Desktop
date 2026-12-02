import { describe, expect, it } from 'vitest';
import type { EggMe } from './api';
import { lockedShort, eggBlock, extraChance, fundsMissed, fundsShortFen, yuan } from './eligibility';

const base = (over: Partial<EggMe> = {}): EggMe =>
	({
		campaign: { id: 'r', name: 'r', models: [], day: { index: 1, count: 2, resets_at: 0 }, per_user_cap_tokens: 0, pool_tokens: 100, pool_used_tokens: 10, starts_at: 0, ends_at: 0, state: 'running' },
		checks: [
			{ key: 'funds', ok: true },
			{ key: 'account_age', ok: true },
			{ key: 'one_per_person', ok: true }
		],
		membership: 'none',
		blocked: null,
		my_used_tokens: 0,
		key: null,
		api_base_url: '',
		usage: [],
		tiers: [],
		pity_left: { sr: null, ssr: null, ur: null },
		pack: { period: 1, name: 'p' },
		today: null,
		next_draw_at: 0,
		collection: [],
		packs: [],
		...over
	}) as EggMe;

describe('why a pack cannot be opened', () => {
	it('lets an eligible or joined user draw', () => {
		expect(eggBlock(base())).toBeNull();
		expect(eggBlock(base({ membership: 'joined', checks: [{ key: 'funds', ok: false }] }))).toBeNull();
	});
	it('says what is missing of the balance, as the live gateway answers for a new account', () => {
		const me = base({ checks: [{ key: 'funds', ok: false, balance_fen: 0, min_balance_fen: 2000, min_plan: 'Sprout' }, { key: 'account_age', ok: true }, { key: 'one_per_person', ok: true }] });
		expect(eggBlock(me)).toEqual({ kind: 'funds', min_fen: 2000, short_fen: 2000, plan: 'Sprout', missed: { balance: null, own: null } });
	});
	it('puts holds and the pool before the requirements', () => {
		expect(eggBlock(base({ membership: 'review' }))?.kind).toBe('review');
		expect(eggBlock(base({ checks: [{ key: 'one_per_person', ok: false }] }))?.kind).toBe('linked');
		expect(eggBlock(base({ blocked: 'low_balance', membership: 'joined' }))?.kind).toBe('low_balance');
		const empty = base();
		empty.campaign!.pool_used_tokens = 100;
		expect(eggBlock(empty)?.kind).toBe('pool');
	});
	it('says nothing once today is drawn', () => {
		expect(eggBlock(base({ banned: { reason: 'refund', at: 0 }, today: { card: {} as never, others: [], expires_at: 0 } }))).toBeNull();
	});
	it('writes yuan', () => {
		expect(yuan(2000)).toBe('20');
		expect(yuan(1250)).toBe('12.50');
	});
});

describe('whether an extra chance can open a pack now', () => {
	const drawn = { card: {} as never, others: [], expires_at: 0 };
	const withChances = (n: number, campaign: Partial<NonNullable<EggMe['campaign']>> = {}) => {
		const me = base({ membership: 'joined', today: drawn, chances: { enabled: true, available: n } });
		Object.assign(me.campaign!, campaign);
		return me;
	};
	it('has nothing to say without a chance', () => {
		expect(extraChance(withChances(0))).toEqual({ kind: 'none' });
		expect(extraChance(base({ chances: null }))).toEqual({ kind: 'none' });
		expect(extraChance(withChances(0, { pool_used_tokens: 100, state: 'paused' }))).toEqual({ kind: 'none' });
	});
	it('opens one while the round runs and the pool can still pay', () => {
		expect(extraChance(withChances(2))).toEqual({ kind: 'open', n: 2 });
	});
	it('waits while today’s pool is drawn out, and says when the round ends today', () => {
		expect(extraChance(withChances(1, { pool_used_tokens: 100 }))).toEqual({ kind: 'dry', n: 1, lastDay: false });
		expect(extraChance(withChances(1, { pool_used_tokens: 120 }))).toMatchObject({ kind: 'dry' });
		expect(extraChance(withChances(1, { pool_used_tokens: 100, day: { index: 2, count: 2, resets_at: 0 } }))).toEqual({ kind: 'dry', n: 1, lastDay: true });
	});
	it('waits while the round is paused, and stops once it has ended', () => {
		expect(extraChance(withChances(1, { state: 'paused' }))).toEqual({ kind: 'stopped', n: 1, state: 'paused' });
		expect(extraChance(withChances(1, { state: 'paused', pool_used_tokens: 100 }))).toEqual({ kind: 'stopped', n: 1, state: 'paused' });
		expect(extraChance(withChances(1, { state: 'ended' }))).toEqual({ kind: 'stopped', n: 1, state: 'ended' });
	});
});

describe('CE-E1a: the funds block names each missed condition', () => {
	it('a balance a fraction of a fen under ¥20 misses ¥0.01, never ¥0.00', () => {
		const check = { key: 'funds' as const, ok: false, min_balance_fen: 2000, balance_fen: 1999, own_topup_fen: 3500, balance_ok: false, balance_short_fen: 1, own_topup_ok: true, own_topup_short_fen: 0, short_fen: 1 };
		expect(fundsMissed(check)).toEqual({ balance: { now_fen: 1999, short_fen: 1 }, own: null });
		expect(fundsShortFen(check)).toBe(1);
		expect(yuan(fundsShortFen(check))).toBe('0.01');
	});

	it('both missed: both lines, the one top-up is the larger', () => {
		const check = { key: 'funds' as const, ok: false, min_balance_fen: 2000, balance_fen: 300, own_topup_fen: 500, balance_ok: false, balance_short_fen: 1700, own_topup_ok: false, own_topup_short_fen: 1500, short_fen: 1700 };
		expect(fundsMissed(check)).toEqual({ balance: { now_fen: 300, short_fen: 1700 }, own: { own_fen: 500, short_fen: 1500 } });
		expect(fundsShortFen(check)).toBe(1700);
	});

	it('an older gateway: no lines, and the top-up is never ¥0', () => {
		const check = { key: 'funds' as const, ok: false, min_balance_fen: 2000, balance_fen: 2000, own_topup_fen: 3500 };
		expect(fundsMissed(check)).toEqual({ balance: null, own: null });
		expect(fundsShortFen(check)).toBe(1);
	});
});

describe('CE-E1 v3 (owner 2026-12-02 「应该是A,B,C」): classes', () => {
	const funds = { key: 'funds' as const, ok: true, rule: 'classes' as const, class: 'b' as const, tokens_ok: false, spend_fen: 680, min_spend_fen: 1000, spend_days: 30, spend_ok: false, spend_short_fen: 320, balance_fen: 3500, own_topup_ok: true, own_topup_short_fen: 0, min_balance_fen: 2000, balance_ok: true, short_fen: 0 };

	it('a locked player still opens a pack, and says what unlocks the tokens', () => {
		const me = base({ class: 'b', membership: 'joined', blocked: 'low_balance', blocked_reason: 'spend', checks: [funds, { key: 'account_age', ok: true }, { key: 'one_per_person', ok: true }] });
		expect(eggBlock(me)).toBeNull();
		expect(lockedShort(me)).toEqual({ now_fen: 680, short_fen: 320, days: 30 });
	});
	it('class C is kept out with what is missing of its wallet balance', () => {
		const c = { ...funds, ok: false, class: 'c' as const, balance_fen: 500, balance_ok: false, balance_short_fen: 1500, short_fen: 1500 };
		const me = base({ class: 'c', checks: [c, { key: 'account_age', ok: true }, { key: 'one_per_person', ok: true }] });
		expect(eggBlock(me)).toEqual({ kind: 'funds', min_fen: 2000, short_fen: 1500, plan: null, missed: { balance: { now_fen: 500, short_fen: 1500 }, own: null } });
		expect(eggBlock(base({ class: 'c', membership: 'joined', blocked: 'low_balance', blocked_reason: 'prepaid' }))?.kind).toBe('low_balance');
		expect(lockedShort(me)).toEqual({ now_fen: 680, short_fen: 320, days: 30 });
	});
});

describe('CE-E1 v3 class D (owner 2026-12-02 「再加一个D」): no free draws, everything else', () => {
	it('says so when nothing is held, and stays out of the way otherwise', () => {
		const count = (available: number) => ({ available, daily: { draws: 0, needs_paid_day: true, paid_yesterday: true, free_draws_ok: false } });
		expect(eggBlock(base({ class: 'd', membership: 'joined', count: count(0) }))?.kind).toBe('no_free');
		expect(eggBlock(base({ class: 'd', membership: 'joined', count: count(2) }))).toBeNull();
	});
});

describe('CE-V11 (owner 2026-12-01 「前一天花过就行」): no base draws after a day without a paid call', () => {
	const count = (daily: Record<string, unknown>, available = 0) => ({ available, daily: { draws: 0, ...daily } });

	it('says so when nothing is held', () => {
		expect(eggBlock(base({ membership: 'joined', count: count({ needs_paid_day: true, paid_yesterday: false }) }))?.kind).toBe('no_base');
	});
	it('stays out of the way while something is held, yesterday was paid, or the round asks nothing', () => {
		expect(eggBlock(base({ membership: 'joined', count: count({ needs_paid_day: true, paid_yesterday: false }, 2) }))).toBeNull();
		expect(eggBlock(base({ membership: 'joined', count: count({ needs_paid_day: true, paid_yesterday: true }) }))).toBeNull();
		expect(eggBlock(base({ membership: 'joined', count: count({ needs_paid_day: false, paid_yesterday: false }) }))).toBeNull();
	});
});
