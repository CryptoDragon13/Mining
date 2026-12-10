import { StonApiClient } from '@ston-fi/api';
import { dexFactory } from '@ston-fi/sdk';
import { TonClient } from '@ton/ton';
import { toNano } from '@ton/core';
import type { Ctx } from '../context.js';
import { UserError } from '../context.js';
import { one } from '../db/db.js';
import { commentPayload, createIntent } from './payments.js';

/** STON.fi's address for native TON */
const TON = 'EQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAM9c';

export type Direction = 'ton_to_coin' | 'coin_to_ton';

function assets(ctx: Ctx, dir: Direction) {
  if (!ctx.cfg.JETTON_MASTER_ADDRESS) throw new UserError('not_configured', 'swap opens after the coin launches', 503);
  return dir === 'ton_to_coin'
    ? { offer: TON, ask: ctx.cfg.JETTON_MASTER_ADDRESS, offerDecimals: 9 }
    : { offer: ctx.cfg.JETTON_MASTER_ADDRESS, ask: TON, offerDecimals: ctx.cfg.JETTON_DECIMALS };
}

const units = (amount: number, decimals: number) => BigInt(Math.round(amount * 10 ** decimals)).toString();

async function simulate(ctx: Ctx, dir: Direction, amount: number) {
  if (!(amount > 0)) throw new UserError('bad_amount');
  const a = assets(ctx, dir);
  return new StonApiClient().simulateSwap({
    offerAddress: a.offer,
    askAddress: a.ask,
    offerUnits: units(amount, a.offerDecimals),
    slippageTolerance: '0.01',
  });
}

export async function swapQuote(ctx: Ctx, dir: Direction, amount: number) {
  const s = await simulate(ctx, dir, amount);
  const askDecimals = dir === 'ton_to_coin' ? ctx.cfg.JETTON_DECIMALS : 9;
  return {
    direction: dir,
    offer: amount,
    receive: Number(s.askUnits) / 10 ** askDecimals,
    minReceive: Number(s.minAskUnits) / 10 ** askDecimals,
    priceImpact: Number(s.priceImpact),
    botFeeTon: ctx.cfg.SWAP_FEE_TON,
  };
}

/**
 * Build one TON Connect transaction with two messages: the STON.fi swap, and the bot fee
 * (SWAP_FEE_TON to the treasury). The wallet signs both together, so the fee is only paid with a swap.
 */
export async function buildSwap(ctx: Ctx, userId: number, dir: Direction, amount: number) {
  const w = await one<{ address: string }>(ctx.db, 'SELECT address FROM wallets WHERE user_id=$1', [userId]);
  if (!w) throw new UserError('no_wallet', 'link and verify a wallet first');
  const s = await simulate(ctx, dir, amount);
  const endpoint =
    ctx.cfg.TON_NETWORK === 'mainnet' ? 'https://toncenter.com/api/v2/jsonRPC' : 'https://testnet.toncenter.com/api/v2/jsonRPC';
  const client = new TonClient({ endpoint, apiKey: ctx.cfg.TONCENTER_API_KEY || undefined });
  const dex = dexFactory(s.router as any);
  const router = client.open((dex.Router as any).create(s.router.address));
  const proxyTon = (dex.pTON as any).create(s.router.ptonMasterAddress);
  const params =
    dir === 'ton_to_coin'
      ? await router.getSwapTonToJettonTxParams({
          userWalletAddress: w.address,
          proxyTon,
          offerAmount: s.offerUnits,
          askJettonAddress: s.askAddress,
          minAskAmount: s.minAskUnits,
        })
      : await router.getSwapJettonToTonTxParams({
          userWalletAddress: w.address,
          proxyTon,
          offerJettonAddress: s.offerAddress,
          offerAmount: s.offerUnits,
          minAskAmount: s.minAskUnits,
        });
  const fee = await createIntent(ctx, userId, 'swap_fee', ctx.cfg.SWAP_FEE_TON, { direction: dir, amount });
  await ctx.db.query('INSERT INTO swaps (user_id, direction, offer_nano, fee_memo) VALUES ($1,$2,$3,$4)', [
    userId,
    dir,
    s.offerUnits,
    fee.memo,
  ]);
  return {
    validUntil: fee.transaction.validUntil,
    messages: [
      {
        address: params.to.toString(),
        amount: params.value.toString(),
        payload: params.body?.toBoc().toString('base64'),
      },
      {
        address: ctx.cfg.TREASURY_ADDRESS,
        amount: toNano(ctx.cfg.SWAP_FEE_TON.toString()).toString(),
        payload: commentPayload(fee.memo),
      },
    ],
  };
}
