import type { Ctx } from '../context.js';
import { round9, UserError } from '../context.js';
import { one } from '../db/db.js';
import { credit, balance } from './ledger.js';

/** Request a withdrawal of claimable coins to the linked wallet. Holders of TIER2_MIN go first in the queue. */
export async function requestWithdrawal(ctx: Ctx, userId: number, amount: number) {
  amount = round9(amount);
  if (!(amount >= ctx.cfg.MIN_WITHDRAW)) throw new UserError('min_withdraw', `minimum is ${ctx.cfg.MIN_WITHDRAW}`);
  return ctx.db.tx(async (db) => {
    const u = await one(db, 'SELECT is_banned FROM users WHERE id=$1 FOR UPDATE', [userId]);
    if (!u) throw new UserError('no_user', 'user not found', 404);
    if (u.is_banned) throw new UserError('banned', 'account suspended', 403);
    const w = await one(db, 'SELECT address FROM wallets WHERE user_id=$1', [userId]);
    if (!w) throw new UserError('no_wallet', 'link and verify a wallet first');
    const have = await balance(db, userId, 'claimable');
    if (amount > have) throw new UserError('insufficient', 'not enough withdrawable balance');
    const snap = await one(db, 'SELECT balance FROM snapshots WHERE user_id=$1 ORDER BY day DESC LIMIT 1', [userId]);
    const priority = Number(snap?.balance ?? 0) >= ctx.cfg.TIER2_MIN ? 2 : 1;
    const row = await one(
      db,
      'INSERT INTO withdrawals (user_id, amount, address, priority) VALUES ($1,$2,$3,$4) RETURNING id',
      [userId, amount.toFixed(9), w.address, priority],
    );
    await credit(db, userId, 'claimable', -amount, 'withdraw', String(row.id));
    return { id: Number(row.id), amount, priority };
  });
}

/**
 * Send queued withdrawals, highest priority first. A send that throws is marked "review" and NOT refunded
 * automatically: the transfer may have gone out, so an admin checks the chain before refunding.
 */
export async function processWithdrawals(ctx: Ctx, max = 20) {
  if (!ctx.treasury || !ctx.cfg.JETTON_MASTER_ADDRESS) return { sent: 0, skipped: 'treasury or coin not configured' };
  let sent = 0;
  for (let i = 0; i < max; i++) {
    const w = await ctx.db.tx(async (db) => {
      const row = await one(
        db,
        `SELECT * FROM withdrawals WHERE status='pending' ORDER BY priority DESC, created_at ASC LIMIT 1 FOR UPDATE SKIP LOCKED`,
      );
      if (row) await db.query(`UPDATE withdrawals SET status='sending' WHERE id=$1`, [row.id]);
      return row;
    });
    if (!w) break;
    try {
      const ref = await ctx.treasury.sendJetton(w.address, Number(w.amount), `withdraw #${w.id}`);
      await ctx.db.query(`UPDATE withdrawals SET status='sent', tx_ref=$2, sent_at=$3 WHERE id=$1`, [w.id, ref, ctx.now()]);
      sent++;
    } catch (e) {
      await ctx.db.query(`UPDATE withdrawals SET status='review', error=$2 WHERE id=$1`, [w.id, String(e).slice(0, 500)]);
    }
  }
  return { sent };
}

/** Admin: give the coins back for a withdrawal that did not go out */
export async function refundWithdrawal(ctx: Ctx, id: number) {
  return ctx.db.tx(async (db) => {
    const w = await one(db, `SELECT * FROM withdrawals WHERE id=$1 FOR UPDATE`, [id]);
    if (!w || !['review', 'pending'].includes(w.status)) throw new UserError('not_refundable');
    await db.query(`UPDATE withdrawals SET status='refunded' WHERE id=$1`, [id]);
    await credit(db, Number(w.user_id), 'claimable', Number(w.amount), 'withdraw_refund', String(id));
  });
}

export async function myWithdrawals(ctx: Ctx, userId: number) {
  return (
    await ctx.db.query(
      `SELECT id, amount::float AS amount, status, priority, created_at, sent_at FROM withdrawals
       WHERE user_id=$1 ORDER BY id DESC LIMIT 50`,
      [userId],
    )
  ).rows;
}

/** Place of a pending withdrawal in the queue (1 = next) */
export async function queuePosition(ctx: Ctx, id: number) {
  const r = await one(
    ctx.db,
    `SELECT COUNT(*)::int AS ahead FROM withdrawals q, withdrawals me
     WHERE me.id=$1 AND q.status='pending' AND (q.priority > me.priority OR (q.priority = me.priority AND q.created_at < me.created_at))`,
    [id],
  );
  return (r?.ahead ?? 0) + 1;
}
