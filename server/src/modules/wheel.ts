import { randomInt } from 'node:crypto';
import type { Ctx } from '../context.js';
import { parsePairs } from '../config.js';
import { one } from '../db/db.js';
import { credit } from './ledger.js';
import { createIntent, onPaid } from './payments.js';

/** Prizes and their chances, exactly as shown to users before they pay */
export function wheelOdds(ctx: Ctx) {
  const prizes = parsePairs(ctx.cfg.WHEEL_PRIZES);
  const total = prizes.reduce((s, [, w]) => s + w, 0);
  const rows = prizes.map(([coins, w]) => ({ coins, chance: w / total }));
  return {
    priceTon: ctx.cfg.WHEEL_PRICE_TON,
    prizes: rows.map((r) => ({ coins: r.coins, percent: Math.round(r.chance * 10000) / 100 })),
    expectedCoins: Math.round(rows.reduce((s, r) => s + r.coins * r.chance, 0)),
  };
}

/** Pick a prize. `roll` is uniform in [0,1). */
export function pickPrize(ctx: Ctx, roll: number) {
  const prizes = parsePairs(ctx.cfg.WHEEL_PRIZES);
  const total = prizes.reduce((s, [, w]) => s + w, 0);
  let acc = 0;
  for (const [coins, w] of prizes) {
    acc += w / total;
    if (roll < acc) return coins;
  }
  return prizes[prizes.length - 1][0];
}

export const buySpin = (ctx: Ctx, userId: number) => createIntent(ctx, userId, 'wheel', ctx.cfg.WHEEL_PRICE_TON);

onPaid('wheel', async (ctx, db, intent) => {
  const roll = randomInt(0, 2 ** 32) / 2 ** 32;
  const prize = pickPrize(ctx, roll);
  await db.query('INSERT INTO wheel_spins (user_id, intent_memo, prize, roll) VALUES ($1,$2,$3,$4)', [
    intent.user_id,
    intent.memo,
    prize,
    roll,
  ]);
  await credit(db, Number(intent.user_id), 'mined', prize, 'wheel', intent.memo);
});

export async function spinResult(ctx: Ctx, userId: number, memo: string) {
  return one(ctx.db, 'SELECT prize::float AS prize, created_at FROM wheel_spins WHERE user_id=$1 AND intent_memo=$2', [
    userId,
    memo,
  ]);
}

export async function mySpins(ctx: Ctx, userId: number) {
  return (
    await ctx.db.query(
      'SELECT prize::float AS prize, created_at FROM wheel_spins WHERE user_id=$1 ORDER BY id DESC LIMIT 20',
      [userId],
    )
  ).rows;
}
