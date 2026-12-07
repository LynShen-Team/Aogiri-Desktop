import { describe, expect, it } from 'vitest';
import type { EggMe } from './api';
import { bonusBlock, canOpenPack, extraDraws, heldLater, lockedShort, eggBlock, extraChance, fundsMissed, fundsShortFen, usable, yuan } from './eligibility';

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
		const count = (available: number) => ({ available, daily: { draws: 0, free_draws_ok: false } });
		expect(eggBlock(base({ class: 'd', membership: 'joined', count: count(0) }))?.kind).toBe('no_free');
		expect(eggBlock(base({ class: 'd', membership: 'joined', count: count(2) }))).toBeNull();
		// A VIP level still brings its draws (the B14 rule): not 「没有免费次数」; with today's draw held it opens.
		expect(eggBlock(base({ class: 'd', membership: 'joined', count: { available: 0, daily: { draws: 1, free_draws_ok: false } } }))).toEqual({ kind: 'no_chance' });
		expect(eggBlock(base({ class: 'd', membership: 'joined', count: { available: 1, daily: { draws: 1, free_draws_ok: false } } }))).toBeNull();
	});
});

describe('owner 2026-12-03: calls never hold the day\'s draws back', () => {
	it('says nothing about yesterday\'s calls, even from a B15 gateway', () => {
		// One chance held (today's), so only the paid-day flags are in question.
		const count = { available: 1, daily: { draws: 0, needs_paid_day: true, paid_yesterday: false } };
		expect(eggBlock(base({ membership: 'joined', count }))).toBeNull();
	});
});

describe('owner 2026-12-07: extra draws come from what the gateway can draw now, not CE-H3\'s frozen count', () => {
	const drawn = { card: {} as never, others: [], expires_at: 0 };
	type Count = NonNullable<EggMe['count']>;
	const v2 = (count: Partial<Count>, over: Partial<EggMe> = {}) =>
		base({
			membership: 'joined',
			today: drawn,
			// CE-H3's figure as the gateway still sends it after the CE-V9 carry: 3, though all 3 were drawn.
			chances: { enabled: true, available: 3 },
			count: { available: 0, needs_funds: 0, keep_max: 7, tomorrow: { total: 0, over: 0 }, daily: { draws: 1, free_draws_ok: true }, ...count },
			...over
		});

	it('today drawn, 3 on the old count, nothing held: no extra pack, no 可抽', () => {
		const me = v2({ available: 0 });
		expect(usable(me)).toBe(0);
		expect(extraChance(me)).toEqual({ kind: 'none' });
		expect(canOpenPack(me)).toBe(false);
		expect(bonusBlock(me)).toEqual({ kind: 'no_chance' });
	});
	it('chances that wait for a failing funds rule are not usable', () => {
		const me = v2({ available: 2, needs_funds: 2 });
		expect(usable(me)).toBe(0);
		expect(extraChance(me)).toEqual({ kind: 'none' });
		expect(canOpenPack(me)).toBe(false);
		expect(heldLater(me)).toEqual({ needsFunds: 2, tomorrow: 0 });
	});
	it('two held: another pack, counted from the held ones', () => {
		const me = v2({ available: 2 }, { chances: { enabled: true, available: 0 } });
		expect(usable(me)).toBe(2);
		expect(extraChance(me)).toEqual({ kind: 'open', n: 2 });
		expect(canOpenPack(me)).toBe(true);
		expect(bonusBlock(me)).toBeNull();
	});
	it('the pool used beyond its size stops nothing on v2 (CE-V8)', () => {
		const me = v2({ available: 1 });
		me.campaign!.pool_used_tokens = 150;
		expect(extraChance(me)).toEqual({ kind: 'open', n: 1 });
		expect(canOpenPack(me)).toBe(true);
		const fresh = v2({ available: 1 }, { today: null });
		fresh.campaign!.pool_used_tokens = 150;
		expect(eggBlock(fresh)).toBeNull();
	});
	it('before today\'s pack one held chance is today\'s own, not an extra one', () => {
		const me = v2({ available: 1 }, { today: null });
		expect(usable(me)).toBe(1);
		expect(extraDraws(me)).toBe(0);
		expect(canOpenPack(me)).toBe(true);
		expect(extraDraws(v2({ available: 3 }, { today: null }))).toBe(2);
	});
	it('a joined player holding nothing gets no pack to tear, the funds rule first when it is what holds them', () => {
		expect(eggBlock(v2({ available: 0 }, { today: null }))).toEqual({ kind: 'no_chance' });
		const funds = { key: 'funds' as const, ok: false, min_balance_fen: 2000, balance_fen: 500, short_fen: 1500 };
		const held = v2({ available: 2, needs_funds: 2 }, { today: null, checks: [funds, { key: 'account_age', ok: true }, { key: 'one_per_person', ok: true }] });
		expect(eggBlock(held)?.kind).toBe('funds');
	});
	it('what 00:00 brings, less what the cap lapses', () => {
		expect(heldLater(v2({ tomorrow: { total: 2, over: 0 } }))).toEqual({ needsFunds: 0, tomorrow: 2 });
		expect(heldLater(v2({ tomorrow: { total: 3, over: 1 } }))).toEqual({ needsFunds: 0, tomorrow: 2 });
		expect(heldLater(base({ chances: { enabled: true, available: 3 } }))).toEqual({ needsFunds: 0, tomorrow: 0 });
	});
	it('no 「明天 +N 次」 when the round has no tomorrow', () => {
		const tomorrow = { at: 2_000, total: 1, over: 0 };
		// The round's last day: the gateway still counts tomorrow's daily draw.
		const last = v2({ tomorrow });
		last.campaign!.day = { index: 2, count: 2, resets_at: 2_000 };
		expect(heldLater(last)).toEqual({ needsFunds: 0, tomorrow: 0 });
		// Ending before 00:00 brings them.
		const ending = v2({ tomorrow });
		ending.campaign!.ends_at = 2_000;
		expect(heldLater(ending).tomorrow).toBe(0);
		// Paused or over.
		const paused = v2({ tomorrow });
		paused.campaign!.state = 'paused';
		expect(heldLater(paused).tomorrow).toBe(0);
		// The funds rule's wait is still said; a round that runs on still gets its +1.
		const held = v2({ tomorrow, available: 2, needs_funds: 2 });
		held.campaign!.day = { index: 2, count: 2, resets_at: 2_000 };
		expect(heldLater(held)).toEqual({ needsFunds: 2, tomorrow: 0 });
		const runsOn = v2({ tomorrow });
		runsOn.campaign!.ends_at = 90_000_000;
		expect(heldLater(runsOn)).toEqual({ needsFunds: 0, tomorrow: 1 });
	});
	it('a bonus stage left open past 00:00 still opens on the new day\'s chance', () => {
		// The gateway draws any held chance whatever `bonus` says; with `me.today` gone the day's own one is it.
		const me = v2({ available: 1 }, { today: null });
		expect(extraDraws(me)).toBe(0);
		expect(bonusBlock(me)).toBeNull();
		expect(bonusBlock(v2({ available: 0 }, { today: null }))).toEqual({ kind: 'no_chance' });
	});
	it('a gateway before v2 keeps CE-H3\'s count, one pack a day and the pool', () => {
		const old = base({ membership: 'joined', today: drawn, chances: { enabled: true, available: 2 } });
		expect(usable(old)).toBe(2);
		expect(extraChance(old)).toEqual({ kind: 'open', n: 2 });
		expect(canOpenPack(old)).toBe(false);
		expect(canOpenPack(base({ membership: 'joined' }))).toBe(true);
		const dry = base({ membership: 'joined' });
		dry.campaign!.pool_used_tokens = 100;
		expect(canOpenPack(dry)).toBe(false);
	});
});
