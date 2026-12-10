import type { Ctx } from '../context.js';
import { UserError } from '../context.js';
import { one } from '../db/db.js';
import { createIntent, onPaid } from './payments.js';

/**
 * The boost NFT. Its effect (NFT_RATE instead of BASE_RATE in the daily conversion) comes from owning
 * an item of NFT_COLLECTION_ADDRESS in the linked wallet, checked in the daily snapshot. So it can also be
 * bought or sold on any NFT market.
 */
export async function nftInfo(ctx: Ctx, userId: number) {
  const w = await one(ctx.db, 'SELECT address FROM wallets WHERE user_id=$1', [userId]);
  const owns = w ? await ctx.chain.ownsCollectionNft(w.address).catch(() => false) : false;
  const pending = await one(ctx.db, `SELECT status FROM nft_mints WHERE user_id=$1 ORDER BY id DESC LIMIT 1`, [userId]);
  return {
    priceTon: ctx.cfg.NFT_PRICE_TON,
    baseRate: ctx.cfg.BASE_RATE,
    nftRate: ctx.cfg.NFT_RATE,
    owns,
    mint: pending?.status ?? null,
    available: !!ctx.cfg.NFT_COLLECTION_ADDRESS,
  };
}

export async function buyNft(ctx: Ctx, userId: number) {
  if (!ctx.cfg.NFT_COLLECTION_ADDRESS) throw new UserError('not_configured', 'NFT sale is not open yet', 503);
  const w = await one(ctx.db, 'SELECT address FROM wallets WHERE user_id=$1', [userId]);
  if (!w) throw new UserError('no_wallet', 'link and verify a wallet first');
  return createIntent(ctx, userId, 'nft', ctx.cfg.NFT_PRICE_TON, { owner: w.address });
}

onPaid('nft', async (ctx, db, intent) => {
  await db.query('INSERT INTO nft_mints (user_id, intent_memo, owner) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [
    intent.user_id,
    intent.memo,
    intent.meta?.owner ?? intent.from_address,
  ]);
});

/** Mint paid NFTs from the treasury (the treasury must own the collection) */
export async function processMints(ctx: Ctx, max = 10) {
  if (!ctx.treasury || !ctx.cfg.NFT_COLLECTION_ADDRESS) return { minted: 0 };
  let minted = 0;
  const rows = (await ctx.db.query(`SELECT * FROM nft_mints WHERE status='pending' ORDER BY id LIMIT $1`, [max])).rows;
  for (const m of rows) {
    try {
      const { index } = await ctx.treasury.mintNft(m.owner);
      await ctx.db.query(`UPDATE nft_mints SET status='minted', item_index=$2 WHERE id=$1`, [m.id, index.toString()]);
      minted++;
    } catch (e) {
      await ctx.db.query(`UPDATE nft_mints SET status='failed', error=$2 WHERE id=$1`, [m.id, String(e).slice(0, 500)]);
    }
  }
  return { minted };
}
