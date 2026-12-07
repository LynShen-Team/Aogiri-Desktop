// cyber-egg.spec.md CE-UI-2: why today's pack can't be opened, with the user's own numbers. The draw page shows the
// pack dimmed beside the one reason and its one fix; the first that applies wins.
import type { EggCampaign, EggCheck, EggMe } from './api';

export type EggBlock =
	| { kind: 'banned' | 'paused' | 'review' | 'refused' | 'linked' | 'low_balance' | 'ended' | 'pool' | 'no_free' }
	/** CE-V3 (gateway v2): nothing held can open a pack now; the gateway would answer 409 `cyber_egg_no_chance`. */
	| { kind: 'no_chance' }
	/** CE-E1, CE-E1a: the paid balance (or a plan) the round asks for, the one top-up that meets it, and each condition
	 *  missed with its own numbers. */
	| { kind: 'funds'; min_fen: number; short_fen: number; plan: string | null; missed: FundsMissed }
	/** CE-E2: the account becomes old enough on `at` (ms). */
	| { kind: 'age'; days: number; at: number | null };

/** The reason this user can't open a pack now; null when it can (or has drawn today). */
export function eggBlock(me: EggMe): EggBlock | null {
	const c = me.campaign;
	if (!c || me.today) return null;
	if (me.banned) return { kind: 'banned' };
	if (me.paused) return { kind: 'paused' };
	if (me.membership === 'review') return { kind: 'review' };
	if (me.membership === 'refused') return { kind: 'refused' };
	if (me.checks.some((x) => x.key === 'one_per_person' && !x.ok)) return { kind: 'linked' };
	// CE-E1 v3: class B (real spend under ¥10) still draws, without tokens; only class C is kept out.
	if (me.blocked === 'low_balance' && me.blocked_reason !== 'spend') return { kind: 'low_balance' };
	if (c.state !== 'running') return { kind: 'ended' };
	// CE-V8: from v2 (`me.count`) the pool only counts; it never stops a draw.
	if (!me.count && poolDry(c)) return { kind: 'pool' };
	// The B14 rule (owner 2026-12-03: calls never hold draws back): a wallet balance under ¥20 and no VIP level give no
	// free draw of a day, so with nothing held there is nothing to open.
	const count = me.count;
	if (count && count.daily.free_draws_ok === false && count.daily.draws <= 0 && count.available <= 0 && !me.checks.some((x) => x.key === 'funds' && !x.ok))
		return { kind: 'no_free' };
	const funds = me.checks.find((x) => x.key === 'funds' && !x.ok);
	const fundsBlock = (check: EggCheck): EggBlock => ({
		kind: 'funds',
		min_fen: check.min_balance_fen ?? 0,
		short_fen: fundsShortFen(check),
		plan: check.min_plan ?? null,
		missed: fundsMissed(check)
	});
	// CE-V3: a joined player with nothing it can draw now (owner 2026-12-07: five cards dealt, then 「没有可用的额外机会了」);
	// when the funds rule is what holds its chances back, that rule and its fix.
	if (count && me.membership === 'joined' && usable(me) <= 0) return funds ? fundsBlock(funds) : { kind: 'no_chance' };
	if (me.membership === 'joined') return null;
	if (funds) return fundsBlock(funds);
	const age = me.checks.find((x) => x.key === 'account_age' && !x.ok);
	if (age) return { kind: 'age', days: age.min_account_days ?? 0, at: age.eligible_at ?? null };
	return null;
}

/** CE-D5: today's pool can no longer pay a top-tier draw in full, so no pack opens until 00:00; the gateway then
 *  reports the pool as all used. */
export function poolDry(c: EggCampaign): boolean {
	return c.pool_tokens !== undefined && c.pool_used_tokens !== undefined && c.pool_used_tokens >= c.pool_tokens;
}

/**
 * The draws this user can open now. A v2 gateway (CE-V3 `me.count`): the chances held, less those that wait for the
 * funds rule while it fails (those draws get 403, not a card). The gateway sends `needs_funds` as 0 while the rule
 * holds. A gateway before v2: CE-H3's extra chances.
 *
 * Never `me.chances.available` on v2: since the CE-V9 carry its `used` counts only `kind = 'bonus'` draws, which v2
 * never writes, so it stays at what was carried (or grows with invites and top-ups) after every chance is drawn
 * (owner 2026-12-07: 「还有 3 次额外机会」, then 409 `cyber_egg_no_chance`).
 */
export function usable(me: EggMe): number {
	const count = me.count;
	if (count) return Math.max(0, count.available - Math.max(0, count.needs_funds ?? 0));
	return Math.max(0, me.chances?.available ?? 0);
}

/** The extra draws: what is usable beyond today's own pack (on v2 one of the held chances is today's until it is
 *  drawn; before v2 CE-H3's chances were extra already). */
export function extraDraws(me: EggMe): number {
	const n = usable(me);
	return me.count && !me.today ? Math.max(0, n - 1) : n;
}

/** CE-V3: chances held that can't open a pack now, for one short line: those waiting for the funds rule, and the
 *  draws 00:00 brings (less any the cap of `keep_max` would lapse). Both 0 before v2.
 *
 *  The gateway works `count.tomorrow` out from the VIP level and the funds rule only, never from the round's end, so
 *  00:00 brings nothing on the round's last day (or once it is paused or over): no 「明天 +N 次」 then. */
export function heldLater(me: EggMe): { needsFunds: number; tomorrow: number } {
	const count = me.count;
	if (!count) return { needsFunds: 0, tomorrow: 0 };
	const needsFunds = Math.max(0, count.needs_funds ?? 0);
	return { needsFunds, tomorrow: hasTomorrow(me) && count.tomorrow ? Math.max(0, (count.tomorrow.total ?? 0) - Math.max(0, count.tomorrow.over ?? 0)) : 0 };
}

/** The round runs on past 00:00: running now, not on its last day, and not ending before the next draws come. */
function hasTomorrow(me: EggMe): boolean {
	const c = me.campaign;
	if (!c || c.state !== 'running' || c.day.index >= c.day.count) return false;
	const at = me.count?.tomorrow?.at;
	return !(at && c.ends_at && c.ends_at <= at);
}

/** The reason an extra pack (CE-H2) can't be opened: nothing usable is left (the result page offers one only while
 *  some is, but `me` may have changed since). Counted from every chance usable now, today's own included: the gateway
 *  ignores `bonus` and draws any held one, so a bonus stage left open past 00:00 (when `me.today` turns null) still
 *  opens on the new day's chance. */
export function bonusBlock(me: EggMe): EggBlock | null {
	return usable(me) > 0 ? null : { kind: 'no_chance' };
}

/** A pack opens now for a player in a running round (the store's `canDraw`: 「今天可抽」 in the navigator). */
export function canOpenPack(me: EggMe): boolean {
	if (me.blocked || me.banned || me.paused) return false;
	if (me.count) {
		// CE-V3 (gateway v2): while a chance it can draw is held, today's pack drawn or not; the pool never stops one
		// (CE-V8).
		if (usable(me) <= 0) return false;
	} else if (me.today || (me.campaign && poolDry(me.campaign))) {
		// Before v2: one pack a day, none once today's pool is drawn out (CE-D5).
		return false;
	}
	if (me.membership === 'review' || me.membership === 'refused') return false;
	// Not joined yet: a first draw joins, once every requirement is met (CE-E1..E3).
	return me.membership === 'joined' || me.checks.every((c) => c.ok);
}

export type EggExtraChance =
	| { kind: 'none' }
	/** Another pack can be opened now. */
	| { kind: 'open'; n: number }
	/** Today's pool is drawn out: the chances wait for 00:00, unless the round ends today (before v2 only). */
	| { kind: 'dry'; n: number; lastDay: boolean }
	/** The round is paused or over. */
	| { kind: 'stopped'; n: number; state: 'paused' | 'ended' };

/** CE-H2: whether this user's extra chances can open a pack now, and if not, why (the result page says it instead of
 *  offering a pack the gateway would refuse). */
export function extraChance(me: EggMe): EggExtraChance {
	const n = extraDraws(me);
	const c = me.campaign;
	// A round that has not started has nothing to open and nothing to explain.
	if (n <= 0 || !c || c.state === 'scheduled') return { kind: 'none' };
	if (c.state !== 'running') return { kind: 'stopped', n, state: c.state };
	// CE-V8: from v2 the pool never stops a draw.
	if (!me.count && poolDry(c)) return { kind: 'dry', n, lastDay: c.day.index >= c.day.count };
	return { kind: 'open', n };
}

/** CE-E1a: the funds conditions a user misses; both null when the gateway is older than B6 (it gives neither). */
export interface FundsMissed {
	/** The wallet balance must stay at the minimum: what it is, and what it misses. */
	balance: { now_fen: number; short_fen: number } | null;
	/** What the user topped up themself must reach the minimum: what it is, and what it misses. */
	own: { own_fen: number; short_fen: number } | null;
}

export function fundsMissed(check: EggCheck | undefined): FundsMissed {
	if (!check || check.ok) return { balance: null, own: null };
	return {
		balance:
			check.balance_ok === false
				? { now_fen: check.balance_fen ?? 0, short_fen: Math.max(1, check.balance_short_fen ?? 1) }
				: null,
		own:
			check.own_topup_ok === false
				? { own_fen: check.own_topup_fen ?? 0, short_fen: Math.max(1, check.own_topup_short_fen ?? 1) }
				: null
	};
}

/** CE-E1a: the one top-up that meets the funds rule; never 0 while it is missed (an older gateway rounds the balance,
 *  so ¥19.996 used to come out as 「还差 ¥0.00」). */
export function fundsShortFen(check: EggCheck | undefined): number {
	if (!check || check.ok) return 0;
	if (check.short_fen !== undefined) return Math.max(1, check.short_fen);
	const have = Math.min(check.balance_fen ?? 0, check.own_topup_fen ?? check.balance_fen ?? 0);
	return Math.max(1, (check.min_balance_fen ?? 0) - have);
}

/** CE-E1 v3 (owner 2026-12-02 「tokens哪里显示暂不可调用」): while the tokens are locked (no real spend), the real
 *  spend of the last `days` days and what it still misses; null when they can be used. */
export function lockedShort(me: EggMe): { now_fen: number; short_fen: number; days: number } | null {
	const funds = me.checks.find((x) => x.key === 'funds');
	if (funds?.rule !== 'classes' || funds.tokens_ok !== false) return null;
	return { now_fen: funds?.spend_fen ?? 0, short_fen: Math.max(1, funds?.spend_short_fen ?? 1), days: funds?.spend_days ?? 30 };
}

/** Fen as yuan for a sentence: 2000 → "20", 1250 → "12.50". */
export const yuan = (fen: number) => (fen % 100 === 0 ? String(fen / 100) : (fen / 100).toFixed(2));
