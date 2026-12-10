import type { Ctx } from '../context.js';
import type { Db } from '../db/db.js';

/**
 * Rank score = successful referrals * W_REF + floor(held / 100) * W_HOLD + active days * W_ACTIVE
 * "held" is the latest daily snapshot of the wallet balance.
 */
export function rankSql(ctx: Ctx) {
  const c = ctx.cfg;
  return `
    WITH latest AS (
      SELECT DISTINCT ON (user_id) user_id, balance FROM snapshots ORDER BY user_id, day DESC
    ), refs AS (
      SELECT referrer_id, COUNT(*) AS n FROM referrals WHERE qualified_at IS NOT NULL GROUP BY referrer_id
    )
    SELECT u.id AS user_id, u.username, u.first_name,
           COALESCE(r.n,0)::int AS referrals,
           COALESCE(l.balance,0)::float AS held,
           u.active_days,
           (COALESCE(r.n,0) * ${Number(c.RANK_W_REFERRAL)}
            + FLOOR(COALESCE(l.balance,0) / 100) * ${Number(c.RANK_W_HOLD_PER_100)}
            + u.active_days * ${Number(c.RANK_W_ACTIVE_DAY)})::float AS score
    FROM users u
    LEFT JOIN refs r ON r.referrer_id = u.id
    LEFT JOIN latest l ON l.user_id = u.id
    WHERE NOT u.is_banned`;
}

export async function leaderboard(ctx: Ctx, limit = 100, db: Db = ctx.db) {
  const rows = (
    await db.query(`SELECT * FROM (${rankSql(ctx)}) s ORDER BY score DESC, user_id ASC LIMIT $1`, [limit])
  ).rows;
  return rows.map((r, i) => ({ ...r, place: i + 1 }));
}

export async function myRank(ctx: Ctx, userId: number) {
  const r = (
    await ctx.db.query(
      `SELECT * FROM (SELECT s.*, RANK() OVER (ORDER BY score DESC, user_id ASC) AS place FROM (${rankSql(ctx)}) s) x WHERE user_id=$1`,
      [userId],
    )
  ).rows[0];
  return r ? { ...r, place: Number(r.place) } : null;
}
