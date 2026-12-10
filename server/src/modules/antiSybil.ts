import type { Ctx } from '../context.js';

/**
 * Built-in protections (enforced elsewhere):
 *  - Telegram initData is signature-checked on every request
 *  - wallet ownership proven with ton_proof; one wallet per account, and a wallet can never move to another account
 *  - mining pays at the lower of the balance at session start and at claim; the daily conversion uses the
 *    lower of two consecutive snapshots, so borrowing coins for a moment gains nothing
 *  - a referral pays only after the invitee held TIER1_MIN for REFERRAL_HOLD_DAYS snapshots
 *  - banned accounts earn nothing and cannot withdraw
 *
 * This file adds reports an admin reviews before banning.
 */

/** Referrers with many invitees who joined in a short burst and never linked a wallet */
export async function suspiciousReferrers(ctx: Ctx, minBurst = 20) {
  return (
    await ctx.db.query(
      `SELECT r.referrer_id, date_trunc('hour', r.created_at) AS hour, COUNT(*)::int AS joined,
              COUNT(w.user_id)::int AS with_wallet
       FROM referrals r LEFT JOIN wallets w ON w.user_id = r.invitee_id
       GROUP BY r.referrer_id, hour
       HAVING COUNT(*) >= $1 AND COUNT(w.user_id) * 5 < COUNT(*)
       ORDER BY joined DESC LIMIT 100`,
      [minBurst],
    )
  ).rows;
}

/** Wallets that funded several accounts' wallets is a chain-level check left to an indexer; here we flag
 *  accounts whose wallet holds exactly the same balance as many others on the same day (a sign of one person
 *  spreading coins across sock-puppets). */
export async function cloneBalances(ctx: Ctx, day: string, minGroup = 10) {
  return (
    await ctx.db.query(
      `SELECT balance::float AS balance, COUNT(*)::int AS accounts, array_agg(user_id) AS users
       FROM snapshots WHERE day=$1 AND balance > 0 GROUP BY balance HAVING COUNT(*) >= $2 ORDER BY accounts DESC`,
      [day, minGroup],
    )
  ).rows;
}

export async function setBanned(ctx: Ctx, userId: number, banned: boolean, reason = '') {
  await ctx.db.query(
    `UPDATE users SET is_banned=$2, flags = CASE WHEN $3 = '' THEN flags ELSE array_append(flags, $3) END WHERE id=$1`,
    [userId, banned, reason],
  );
}

/** Simple in-memory rate limiter per key */
export function rateLimiter(perMinute: number) {
  const hits = new Map<string, number[]>();
  return (key: string) => {
    const now = Date.now();
    const arr = (hits.get(key) ?? []).filter((t) => now - t < 60_000);
    arr.push(now);
    hits.set(key, arr);
    return arr.length <= perMinute;
  };
}
