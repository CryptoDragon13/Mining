import type { Ctx } from '../context.js';
import { dayOf, round9 } from '../context.js';
import { parseSchedule } from '../config.js';
import { one } from '../db/db.js';
import { credit, balance } from './ledger.js';
import { leaderboard } from './ranking.js';
import { qualifyReferrals } from './referrals.js';

/** Record today's on-chain balance (and NFT ownership) of every linked wallet */
export async function snapshotAll(ctx: Ctx, day: string) {
  const ws = (await ctx.db.query('SELECT user_id, address FROM wallets')).rows;
  let ok = 0;
  for (const w of ws) {
    try {
      const [bal, nft] = await Promise.all([
        ctx.chain.getJettonBalance(w.address),
        ctx.chain.ownsCollectionNft(w.address),
      ]);
      await ctx.db.query(
        `INSERT INTO snapshots (user_id, day, balance, has_nft) VALUES ($1,$2,$3,$4)
         ON CONFLICT (user_id, day) DO UPDATE SET balance=EXCLUDED.balance, has_nft=EXCLUDED.has_nft`,
        [w.user_id, day, bal.toFixed(9), nft],
      );
      ok++;
    } catch (e) {
      console.error('snapshot failed', w.user_id, e);
    }
  }
  return ok;
}

export function scheduleFor(ctx: Ctx, day: string) {
  const sched = parseSchedule(ctx.cfg.DISTRIBUTION_SCHEDULE);
  const n = Math.floor(Date.parse(day + 'T00:00:00Z') / 86_400_000);
  return sched[n % sched.length];
}

/**
 * Holders eligible today: balance >= TIER1_MIN in BOTH today's and yesterday's snapshot
 * (the lower of the two counts), not banned.
 */
async function eligibleHolders(ctx: Ctx, day: string) {
  return (
    await ctx.db.query(
      `SELECT t.user_id, LEAST(t.balance, y.balance)::float AS held, (t.has_nft AND y.has_nft) AS has_nft, w.verified_at
       FROM snapshots t
       JOIN snapshots y ON y.user_id = t.user_id AND y.day = t.day - 1
       JOIN users u ON u.id = t.user_id AND NOT u.is_banned
       JOIN wallets w ON w.user_id = t.user_id
       WHERE t.day = $1 AND LEAST(t.balance, y.balance) >= $2`,
      [day, ctx.cfg.TIER1_MIN],
    )
  ).rows as Array<{ user_id: number; held: number; has_nft: boolean; verified_at: Date }>;
}

/**
 * Convert part of each recipient's mined balance into withdrawable coins:
 * 1% normally, NFT_RATE with the NFT. Who receives depends on the day's schedule entry:
 *   all:N -> first N eligible holders (tier2 first, then earliest verified wallet)
 *   top:N -> eligible holders among the top N of the leaderboard
 * If the total exceeds DAILY_DISTRIBUTION_CAP every payout is scaled down equally.
 * Runs once per day (the distributions row makes it idempotent).
 */
export async function distribute(ctx: Ctx, day: string) {
  if (await one(ctx.db, 'SELECT 1 FROM distributions WHERE day=$1', [day])) return null;
  const { mode, limit } = scheduleFor(ctx, day);
  let holders = await eligibleHolders(ctx, day);
  const tier = (h: { held: number }) => (h.held >= ctx.cfg.TIER2_MIN ? 2 : 1);
  if (mode === 'all') {
    holders.sort((a, b) => tier(b) - tier(a) || +new Date(a.verified_at) - +new Date(b.verified_at));
    holders = holders.slice(0, limit);
  } else {
    const top = new Set((await leaderboard(ctx, limit)).map((r) => Number(r.user_id)));
    holders = holders.filter((h) => top.has(Number(h.user_id)));
  }
  const plan: Array<{ userId: number; amount: number }> = [];
  for (const h of holders) {
    const mined = await balance(ctx.db, Number(h.user_id), 'mined');
    const rate = h.has_nft ? ctx.cfg.NFT_RATE : ctx.cfg.BASE_RATE;
    const amount = round9(mined * rate);
    if (amount > 0) plan.push({ userId: Number(h.user_id), amount });
  }
  const total = plan.reduce((s, p) => s + p.amount, 0);
  const scale = total > ctx.cfg.DAILY_DISTRIBUTION_CAP ? ctx.cfg.DAILY_DISTRIBUTION_CAP / total : 1;
  return ctx.db.tx(async (db) => {
    let paid = 0;
    for (const p of plan) {
      const a = round9(p.amount * scale);
      if (a <= 0) continue;
      await credit(db, p.userId, 'mined', -a, 'payout', day);
      await credit(db, p.userId, 'claimable', a, 'payout', day);
      paid += a;
    }
    await db.query(
      'INSERT INTO distributions (day, mode, user_limit, recipients, total, scale) VALUES ($1,$2,$3,$4,$5,$6)',
      [day, mode, limit, plan.length, round9(paid).toFixed(9), scale],
    );
    return { day, mode, limit, recipients: plan.length, total: round9(paid), scale };
  });
}

/** The whole daily job. Safe to run more than once a day. */
export async function runDaily(ctx: Ctx) {
  const day = dayOf(ctx.now());
  if (await one(ctx.db, 'SELECT 1 FROM distributions WHERE day=$1', [day])) return { day, skipped: 'already ran' };
  const snapshots = await snapshotAll(ctx, day);
  const referrals = await qualifyReferrals(ctx, day);
  const distribution = await distribute(ctx, day);
  return { day, snapshots, referrals, distribution };
}

export async function lastDistributions(ctx: Ctx, limit = 14) {
  return (
    await ctx.db.query(
      `SELECT to_char(day,'YYYY-MM-DD') AS day, mode, user_limit, recipients, total::float AS total, scale
       FROM distributions ORDER BY day DESC LIMIT $1`,
      [limit],
    )
  ).rows;
}
