import { randomBytes } from 'node:crypto';
import { beginCell, toNano } from '@ton/core';
import type { Ctx } from '../context.js';
import { UserError } from '../context.js';
import type { Db } from '../db/db.js';
import { one } from '../db/db.js';

export type Purpose = 'nft' | 'wheel' | 'contest' | 'swap_fee';

/** Called once a payment is confirmed on-chain, inside the same DB transaction */
export type Fulfiller = (ctx: Ctx, db: Db, intent: any) => Promise<void>;
const fulfillers = new Map<Purpose, Fulfiller>();
export const onPaid = (p: Purpose, f: Fulfiller) => fulfillers.set(p, f);

/** A comment payload TON Connect can attach to the transfer */
export const commentPayload = (memo: string) =>
  beginCell().storeUint(0, 32).storeStringTail(memo).endCell().toBoc().toString('base64');

/**
 * Ask the user to send `amountTon` to the treasury with a unique comment.
 * The Mini App passes the returned message straight to TON Connect sendTransaction.
 */
export async function createIntent(ctx: Ctx, userId: number, purpose: Purpose, amountTon: number, meta: object = {}) {
  if (!ctx.cfg.TREASURY_ADDRESS) throw new UserError('not_configured', 'payments are not configured', 503);
  const memo = `${purpose}:${randomBytes(6).toString('hex')}`;
  const amountNano = toNano(amountTon.toString());
  const expires = new Date(ctx.now().getTime() + ctx.cfg.PAYMENT_INTENT_TTL_SEC * 1000);
  await ctx.db.query(
    `INSERT INTO payment_intents (memo, user_id, purpose, amount_nano, expires_at, meta) VALUES ($1,$2,$3,$4,$5,$6)`,
    [memo, userId, purpose, amountNano.toString(), expires, JSON.stringify(meta)],
  );
  return {
    memo,
    expiresAt: expires,
    transaction: {
      validUntil: Math.floor(expires.getTime() / 1000),
      messages: [{ address: ctx.cfg.TREASURY_ADDRESS, amount: amountNano.toString(), payload: commentPayload(memo) }],
    },
  };
}

/**
 * Read new incoming transfers to the treasury and settle the matching intents.
 * A transfer counts when its comment equals an intent memo and it pays at least the asked amount.
 * Late payments (after the intent expired) are still honoured: the user paid.
 */
export async function scanPayments(ctx: Ctx) {
  const cur = await one(ctx.db, `SELECT value FROM chain_cursor WHERE key='treasury_lt'`);
  const txs = await ctx.chain.getIncomingTransfers(cur?.value);
  let settled = 0;
  for (const t of txs) {
    await ctx.db.tx(async (db) => {
      const intent = t.comment
        ? await one(db, `SELECT * FROM payment_intents WHERE memo=$1 AND status IN ('pending','expired') FOR UPDATE`, [t.comment])
        : undefined;
      if (intent && t.amountNano >= BigInt(intent.amount_nano)) {
        const dup = await one(db, 'SELECT 1 FROM payment_intents WHERE tx_hash=$1', [t.hash]);
        if (!dup) {
          await db.query(`UPDATE payment_intents SET status='paid', tx_hash=$2, from_address=$3 WHERE memo=$1`, [
            intent.memo,
            t.hash,
            t.from,
          ]);
          const f = fulfillers.get(intent.purpose);
          if (f) await f(ctx, db, { ...intent, tx_hash: t.hash, from_address: t.from });
          await db.query(`UPDATE payment_intents SET status='fulfilled' WHERE memo=$1`, [intent.memo]);
          settled++;
        }
      }
      await db.query(
        `INSERT INTO chain_cursor (key, value) VALUES ('treasury_lt',$1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`,
        [t.lt],
      );
    });
  }
  await ctx.db.query(`UPDATE payment_intents SET status='expired' WHERE status='pending' AND expires_at < $1`, [ctx.now()]);
  return { seen: txs.length, settled };
}

export async function intentStatus(ctx: Ctx, userId: number, memo: string) {
  const i = await one(ctx.db, 'SELECT memo, purpose, status, meta FROM payment_intents WHERE memo=$1 AND user_id=$2', [
    memo,
    userId,
  ]);
  if (!i) throw new UserError('not_found', 'payment not found', 404);
  return i;
}
