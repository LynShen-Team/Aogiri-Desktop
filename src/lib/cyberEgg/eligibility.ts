// cyber-egg.spec.md CE-UI-2: why today's pack can't be opened, with the user's own numbers. The draw page shows the
// pack dimmed beside the one reason and its one fix; the first that applies wins.
import type { EggCampaign, EggCheck, EggMe } from './api';

export type EggBlock =
	| { kind: 'banned' | 'paused' | 'review' | 'refused' | 'linked' | 'low_balance' | 'ended' | 'pool' | 'no_base' | 'no_free' }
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
	if (poolDry(c)) return { kind: 'pool' };
	// CE-V11 (owner 2026-12-01 「前一天花过就行」): nothing held and no base draws today, for want of a paid call yesterday.
	const count = me.count;
	// CE-E1 v3 class D: a wallet balance under ¥20 gives no free draws, so with nothing held there is nothing to open.
	if (count && count.daily.free_draws_ok === false && count.available <= 0 && !me.checks.some((x) => x.key === 'funds' && !x.ok))
		return { kind: 'no_free' };
	if (count?.daily.needs_paid_day && count.daily.paid_yesterday === false && count.available <= 0 && !me.checks.some((x) => x.key === 'funds' && !x.ok))
		return { kind: 'no_base' };
	if (me.membership === 'joined') return null;
	const funds = me.checks.find((x) => x.key === 'funds' && !x.ok);
	if (funds) {
		const min = funds.min_balance_fen ?? 0;
		return { kind: 'funds', min_fen: min, short_fen: fundsShortFen(funds), plan: funds.min_plan ?? null, missed: fundsMissed(funds) };
	}
	const age = me.checks.find((x) => x.key === 'account_age' && !x.ok);
	if (age) return { kind: 'age', days: age.min_account_days ?? 0, at: age.eligible_at ?? null };
	return null;
}

/** CE-D5: today's pool can no longer pay a top-tier draw in full, so no pack opens until 00:00; the gateway then
 *  reports the pool as all used. */
export function poolDry(c: EggCampaign): boolean {
	return c.pool_tokens !== undefined && c.pool_used_tokens !== undefined && c.pool_used_tokens >= c.pool_tokens;
}

export type EggExtraChance =
	| { kind: 'none' }
	/** Another pack can be opened now. */
	| { kind: 'open'; n: number }
	/** Today's pool is drawn out: the chances wait for 00:00, unless the round ends today. */
	| { kind: 'dry'; n: number; lastDay: boolean }
	/** The round is paused or over. */
	| { kind: 'stopped'; n: number; state: 'paused' | 'ended' };

/** CE-H2: whether this user's extra chances can open a pack now, and if not, why (the result page says it instead of
 *  offering a pack the gateway would refuse). */
export function extraChance(me: EggMe): EggExtraChance {
	const n = me.chances?.available ?? 0;
	const c = me.campaign;
	// A round that has not started has nothing to open and nothing to explain.
	if (n <= 0 || !c || c.state === 'scheduled') return { kind: 'none' };
	if (c.state !== 'running') return { kind: 'stopped', n, state: c.state };
	if (poolDry(c)) return { kind: 'dry', n, lastDay: c.day.index >= c.day.count };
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
