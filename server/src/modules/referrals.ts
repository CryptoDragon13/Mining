import type { Ctx } from '../context.js';
import type { Db } from '../db/db.js';
import { parsePairs } from '../config.js';
import { credit } from './ledger.js';

export const referralLink = (ctx: Ctx, userId: number) =>
  `https://t.me/${ctx.cfg.BOT_USERNAME}?startapp=ref_${userId}`;

/**
 * A referral is "successful" once the invitee has a verified wallet that held at least TIER1_MIN
 * in each of the last REFERRAL_HOLD_DAYS daily snapshots. Then the referrer gets REFERRAL_REWARD,
 * plus any milestone bonus newly reached. Run after the daily snapshot.
 */
export async function qualifyReferrals(ctx: Ctx, day: string, db: Db = ctx.db) {
  const n = ctx.cfg.REFERRAL_HOLD_DAYS;
  const pending = (
    await db.query(
      `SELECT r.invitee_id, r.referrer_id FROM referrals r
       JOIN users i ON i.id = r.invitee_id AND NOT i.is_banned
       JOIN users f ON f.id = r.referrer_id AND NOT f.is_banned
       JOIN wallets w ON w.user_id = r.invitee_id
       WHERE r.qualified_at IS NULL
         AND (SELECT COUNT(*) FROM snapshots s
              WHERE s.user_id = r.invitee_id AND s.day > ($1::date - $2::int) AND s.day <= $1::date
                AND s.balance >= $3) >= $2`,
      [day, n, ctx.cfg.TIER1_MIN],
    )
  ).rows;
  const milestones = parsePairs(ctx.cfg.REFERRAL_MILESTONES);
  for (const p of pending) {
    await db.query('UPDATE referrals SET qualified_at=$2 WHERE invitee_id=$1', [p.invitee_id, ctx.now()]);
    await credit(db, Number(p.referrer_id), 'mined', ctx.cfg.REFERRAL_REWARD, 'referral', String(p.invitee_id));
    const count = Number(
      (await db.query('SELECT COUNT(*) AS c FROM referrals WHERE referrer_id=$1 AND qualified_at IS NOT NULL', [p.referrer_id]))
        .rows[0].c,
    );
    for (const [need, bonus] of milestones)
      if (count >= need) await credit(db, Number(p.referrer_id), 'mined', bonus, 'milestone', String(need));
  }
  return pending.length;
}

export async function friends(ctx: Ctx, userId: number) {
  const rows = (
    await ctx.db.query(
      `SELECT u.id, u.username, u.first_name, r.created_at, r.qualified_at,
              (w.user_id IS NOT NULL) AS wallet_linked
       FROM referrals r JOIN users u ON u.id = r.invitee_id
       LEFT JOIN wallets w ON w.user_id = u.id
       WHERE r.referrer_id=$1 ORDER BY r.created_at DESC LIMIT 200`,
      [userId],
    )
  ).rows;
  const qualified = rows.filter((r) => r.qualified_at).length;
  const milestones = parsePairs(ctx.cfg.REFERRAL_MILESTONES).map(([need, bonus]) => ({
    need,
    bonus,
    reached: qualified >= need,
  }));
  return {
    link: referralLink(ctx, userId),
    reward: ctx.cfg.REFERRAL_REWARD,
    holdRequirement: ctx.cfg.TIER1_MIN,
    holdDays: ctx.cfg.REFERRAL_HOLD_DAYS,
    total: rows.length,
    qualified,
    milestones,
    friends: rows.map((r) => ({
      name: r.first_name || r.username || `#${r.id}`,
      walletLinked: r.wallet_linked,
      qualified: !!r.qualified_at,
    })),
  };
}
