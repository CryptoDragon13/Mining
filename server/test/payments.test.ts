import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCtx, userWithWallet, addr, D } from './helpers.js';
import { upsertUser } from '../src/modules/identity.js';
import { scanPayments } from '../src/modules/payments.js';
import { buySpin, pickPrize, wheelOdds, spinResult } from '../src/modules/wheel.js';
import { contestInfo, drawWinners, joinContest, rollContests } from '../src/modules/contest.js';
import { buyNft, processMints } from '../src/modules/nft.js';
import { balance } from '../src/modules/ledger.js';

let lt = 1000;
const pay = (chain: any, memo: string, nano: bigint, from = addr(500)) =>
  chain.incoming.push({ hash: `h${lt}`, lt: String(lt++), from, amountNano: nano, comment: memo });

test('wheel: odds are published and add up to 100%; paid spin credits the prize once', async () => {
  const { ctx, chain } = await makeCtx();
  const odds = wheelOdds(ctx);
  assert.equal(Math.round(odds.prizes.reduce((s, p) => s + p.percent, 0)), 100);
  assert.equal(pickPrize(ctx, 0), 100);
  assert.equal(pickPrize(ctx, 0.9999), 25000);
  await upsertUser(ctx, { id: 1 });
  const intent = await buySpin(ctx, 1);
  assert.equal(intent.transaction.messages[0].amount, '500000000');
  pay(chain, intent.memo, 400_000_000n); // underpaid: ignored
  await scanPayments(ctx);
  assert.equal(await spinResult(ctx, 1, intent.memo), undefined);
  pay(chain, intent.memo, 500_000_000n);
  pay(chain, intent.memo, 500_000_000n); // a second payment for the same memo does not spin again
  const r = await scanPayments(ctx);
  assert.equal(r.settled, 1);
  const spin = await spinResult(ctx, 1, intent.memo);
  assert.ok(spin && spin.prize >= 100);
  assert.equal(await balance(ctx.db, 1, 'mined'), spin!.prize);
  assert.equal((await scanPayments(ctx)).seen, 0); // cursor moved on
});

test('contest: needs 5 successful referrals this week; paid entry; fair, checkable draw', async () => {
  const { ctx, chain, advance } = await makeCtx();
  await upsertUser(ctx, { id: 1 });
  await assert.rejects(joinContest(ctx, 1), /referrals/);
  for (let i = 10; i < 15; i++) {
    await userWithWallet(ctx, i, 1);
    await ctx.db.query('UPDATE referrals SET qualified_at=now() WHERE invitee_id=$1', [i]);
  }
  const intent = await joinContest(ctx, 1);
  assert.equal(intent.transaction.messages[0].amount, '50000000');
  pay(chain, intent.memo, 50_000_000n);
  await scanPayments(ctx);
  const info = await contestInfo(ctx, 1);
  assert.equal(info.entered, true);
  assert.equal(info.prizeEach, 25000);
  assert.equal((info as any).seed, undefined); // seed stays secret while open
  advance(8 * D);
  await rollContests(ctx);
  const after = await contestInfo(ctx, 1);
  assert.equal(after.previous?.winners.length, 1);
  assert.equal(await balance(ctx.db, 1, 'mined'), 25000);
  // anyone can recheck: the revealed seed hashes to the published hash and gives the same winners
  const { createHash } = await import('node:crypto');
  assert.equal(createHash('sha256').update(after.previous!.seed).digest('hex'), after.previous!.seedHash);
  assert.deepEqual(drawWinners('s', [1, 2, 3], 2), drawWinners('s', [3, 2, 1], 2));
});

test('nft: needs a wallet; payment queues a mint to the linked wallet', async () => {
  const { ctx, chain } = await makeCtx({ NFT_COLLECTION_ADDRESS: '0:' + 'c'.repeat(64) } as any);
  Object.assign(ctx.cfg, { TREASURY_ADDRESS: '0:' + 'f'.repeat(64) });
  await upsertUser(ctx, { id: 1 });
  await assert.rejects(buyNft(ctx, 1), /wallet/);
  await userWithWallet(ctx, 2);
  const intent = await buyNft(ctx, 2);
  pay(chain, intent.memo, 3_000_000_000n);
  await scanPayments(ctx);
  const m = (await ctx.db.query('SELECT * FROM nft_mints')).rows[0];
  assert.equal(m.owner, addr(2));
  assert.equal((await processMints(ctx)).minted, 1);
});
