import type { Ctx } from '../context.js';
import { round9, UserError } from '../context.js';
import { one } from '../db/db.js';
import { credit, balance } from './ledger.js';
import { levelDaily, levelForBalance, levelMinBalance } from './levels.js';

/** Live on-chain coin balance of the user's linked wallet (0 if no wallet) */
export async function walletBalance(ctx: Ctx, userId: number) {
  const w = await one<{ address: string }>(ctx.db, 'SELECT address FROM wallets WHERE user_id=$1', [userId]);
  if (!w) return 0;
  return ctx.chain.getJettonBalance(w.address);
}

/** Coins accrued in the current session so far */
function accrued(ctx: Ctx, u: { session_start: Date | null; session_level: number }, at: Date) {
  if (!u.session_start) return 0;
  const maxMs = ctx.cfg.MINING_SESSION_HOURS * 3600_000;
  const ms = Math.min(Math.max(at.getTime() - new Date(u.session_start).getTime(), 0), maxMs);
  return round9((levelDaily(ctx.cfg, u.session_level) * ms) / 86_400_000);
}

export async function miningStatus(ctx: Ctx, userId: number) {
  const u = await one(ctx.db, 'SELECT session_start, session_level, session_balance FROM users WHERE id=$1', [userId]);
  if (!u) throw new UserError('no_user', 'user not found', 404);
  const now = ctx.now();
  const bal = await walletBalance(ctx, userId);
  const liveLevel = levelForBalance(ctx.cfg, bal);
  const start = u.session_start ? new Date(u.session_start) : null;
  const end = start ? new Date(start.getTime() + ctx.cfg.MINING_SESSION_HOURS * 3600_000) : null;
  return {
    walletBalance: bal,
    level: liveLevel,
    nextLevelAt: liveLevel < ctx.cfg.LEVEL_MAX ? levelMinBalance(ctx.cfg, liveLevel + 1) : null,
    daily: levelDaily(ctx.cfg, liveLevel),
    nextDaily: liveLevel < ctx.cfg.LEVEL_MAX ? levelDaily(ctx.cfg, liveLevel + 1) : null,
    session: start
      ? {
          start,
          end,
          level: u.session_level,
          daily: levelDaily(ctx.cfg, u.session_level),
          accrued: accrued(ctx, u, now),
          full: now >= end!,
        }
      : null,
    mined: await balance(ctx.db, userId, 'mined'),
    claimable: await balance(ctx.db, userId, 'claimable'),
  };
}

/**
 * Collect what the current session mined, then start a new session.
 * The session pays at the level of the LOWER of the balance when it started and the balance now,
 * so moving coins into the wallet just for a moment gains nothing.
 */
export async function claimAndRestart(ctx: Ctx, userId: number) {
  const bal = await walletBalance(ctx, userId);
  const now = ctx.now();
  return ctx.db.tx(async (db) => {
    const u = await one(db, 'SELECT * FROM users WHERE id=$1 FOR UPDATE', [userId]);
    if (!u) throw new UserError('no_user', 'user not found', 404);
    if (u.is_banned) throw new UserError('banned', 'account suspended', 403);
    let got = 0;
    if (u.session_start) {
      const held = Math.min(Number(u.session_balance), bal);
      const level = Math.min(u.session_level, levelForBalance(ctx.cfg, held));
      got = accrued(ctx, { session_start: u.session_start, session_level: level }, now);
      if (got > 0) await credit(db, userId, 'mined', got, 'mining', new Date(u.session_start).toISOString());
    }
    const level = levelForBalance(ctx.cfg, bal);
    await db.query('UPDATE users SET session_start=$2, session_level=$3, session_balance=$4 WHERE id=$1', [
      userId,
      now,
      level,
      bal.toFixed(9),
    ]);
    return { claimed: got, level };
  });
}
