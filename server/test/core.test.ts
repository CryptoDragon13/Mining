import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import nacl from 'tweetnacl';
import { beginCell, contractAddress, storeStateInit } from '@ton/core';
import { makeCtx, userWithWallet, snap, addr, H, D } from './helpers.js';
import { loadConfig } from '../src/config.js';
import { verifyInitData, upsertUser, parseRefParam } from '../src/modules/identity.js';
import { levelDaily, levelForBalance, levelMinBalance } from '../src/modules/levels.js';
import { claimAndRestart, miningStatus } from '../src/modules/mining.js';
import { balance, credit } from '../src/modules/ledger.js';
import { dailyLogin, checkChannelJoin } from '../src/modules/tasks.js';
import { qualifyReferrals } from '../src/modules/referrals.js';
import { distribute, scheduleFor } from '../src/modules/daily.js';
import { leaderboard } from '../src/modules/ranking.js';
import { requestWithdrawal, processWithdrawals, queuePosition } from '../src/modules/withdrawals.js';
import { createProofPayload, proofMessageHash, verifyAndLinkWallet } from '../src/modules/wallet.js';

test('initData: valid signature passes, tampered fails, old fails', () => {
  const token = '123:ABC';
  const now = new Date('2026-12-10T12:00:00Z');
  const fields: Record<string, string> = {
    auth_date: String(Math.floor(now.getTime() / 1000) - 60),
    user: JSON.stringify({ id: 42, first_name: 'Mo' }),
    start_param: 'ref_7',
  };
  const check = Object.keys(fields).sort().map((k) => `${k}=${fields[k]}`).join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(token).digest();
  const hash = createHmac('sha256', secret).update(check).digest('hex');
  const data = new URLSearchParams({ ...fields, hash }).toString();
  const r = verifyInitData(data, token, 86400, now);
  assert.equal(r.user.id, 42);
  assert.equal(parseRefParam(r.startParam), 7);
  assert.throws(() => verifyInitData(data.replace('Mo', 'Xo'), token, 86400, now));
  assert.throws(() => verifyInitData(data, token, 86400, new Date(now.getTime() + 2 * D)));
});

test('levels match the reference table', () => {
  const cfg = loadConfig({});
  const table: Array<[number, number, number]> = [
    [1, 0, 600], [2, 116, 690], [3, 533, 854], [4, 1300, 1066], [5, 2447, 1317],
    [10, 14572, 3021], [20, 75411, 8025], [39, 346500, 21602], [60, 912123, 41232],
  ];
  for (const [l, bal, daily] of table) {
    assert.ok(Math.abs(levelMinBalance(cfg, l) - bal) <= Math.max(1, bal * 0.005), `level ${l} balance ${levelMinBalance(cfg, l)} vs ${bal}`);
    assert.ok(Math.abs(levelDaily(cfg, l) - daily) <= daily * 0.005, `level ${l} daily ${levelDaily(cfg, l)} vs ${daily}`);
  }
  assert.equal(levelForBalance(cfg, 0), 1);
  assert.equal(levelForBalance(cfg, 115), 1);
  assert.equal(levelForBalance(cfg, 116), 2);
  assert.equal(levelForBalance(cfg, levelMinBalance(cfg, 20)), 20);
  assert.equal(levelForBalance(cfg, levelMinBalance(cfg, 20) - 1), 19);
  assert.equal(levelForBalance(cfg, 1e15), 500);
});

test('mining: level 1 is free; session caps at 8h; pays at the lower balance', async () => {
  const { ctx, chain, advance } = await makeCtx();
  await upsertUser(ctx, { id: 1 });
  await claimAndRestart(ctx, 1); // start
  advance(24 * H);
  const r = await claimAndRestart(ctx, 1);
  assert.equal(r.claimed, 200); // 600/day * 8h
  // With a wallet at level 20, but coins removed before claiming -> paid at the lower level
  const a = await userWithWallet(ctx, 2);
  chain.balances.set(a, 80000);
  await claimAndRestart(ctx, 2);
  chain.balances.set(a, 0);
  advance(4 * H);
  const r2 = await claimAndRestart(ctx, 2);
  assert.equal(r2.claimed, 100); // level 1: 600 * 4/24
  chain.balances.set(a, 80000);
  await claimAndRestart(ctx, 2);
  advance(4 * H);
  assert.ok(Math.abs((await claimAndRestart(ctx, 2)).claimed - levelDaily(ctx.cfg, 20) / 6) < 1e-6);
  const st = await miningStatus(ctx, 2);
  assert.equal(st.level, 20);
  assert.equal(st.session?.level, 20);
});

test('tasks: login streak grows and only pays once a day; channel pays once', async () => {
  const { ctx, advance, channelMembers } = await makeCtx();
  await upsertUser(ctx, { id: 1 });
  assert.equal((await dailyLogin(ctx, 1)).reward, 10);
  assert.equal((await dailyLogin(ctx, 1)).already, true);
  advance(D);
  assert.equal((await dailyLogin(ctx, 1)).reward, 20);
  advance(3 * D); // streak broken
  assert.equal((await dailyLogin(ctx, 1)).streak, 1);
  assert.equal((await checkChannelJoin(ctx, 1)).joined, false);
  channelMembers.add(1);
  assert.equal((await checkChannelJoin(ctx, 1)).reward, 100);
  assert.equal((await checkChannelJoin(ctx, 1)).reward, 0);
  assert.equal(await balance(ctx.db, 1, 'mined'), 10 + 20 + 10 + 100);
});

test('referrals: no self-referral; pays after holding 3 days; milestones', async () => {
  const { ctx } = await makeCtx({ ...loadConfig({}), REFERRAL_MILESTONES: '2:1000' } as any);
  await upsertUser(ctx, { id: 1 }, 1);
  assert.equal((await ctx.db.query('SELECT COUNT(*)::int c FROM referrals')).rows[0].c, 0);
  for (const id of [2, 3, 4]) await userWithWallet(ctx, id, 1);
  for (const d of ['2026-12-08', '2026-12-09', '2026-12-10']) {
    await snap(ctx, 2, d, 2500);
    await snap(ctx, 3, d, 3000);
    await snap(ctx, 4, d, d === '2026-12-09' ? 100 : 2600); // dipped one day
  }
  assert.equal(await qualifyReferrals(ctx, '2026-12-10'), 2);
  assert.equal(await qualifyReferrals(ctx, '2026-12-10'), 0);
  assert.equal(await balance(ctx.db, 1, 'mined'), 250 * 2 + 1000);
});

test('distribution: 1% (NFT 2.5%) of mined becomes withdrawable; needs 2 days of holding; idempotent', async () => {
  const { ctx } = await makeCtx();
  for (const id of [1, 2, 3]) {
    await userWithWallet(ctx, id);
    await credit(ctx.db, id, 'mined', 10_000, 'mining', 'x');
  }
  await snap(ctx, 1, '2026-12-09', 2500);
  await snap(ctx, 1, '2026-12-10', 2500);
  await snap(ctx, 2, '2026-12-09', 6000, true);
  await snap(ctx, 2, '2026-12-10', 6000, true);
  await snap(ctx, 3, '2026-12-10', 9000); // only today -> not eligible
  const day = ['2026-12-10', '2026-12-11'].find((d) => scheduleFor(ctx, d).mode === 'all')!;
  if (day !== '2026-12-10') {
    for (const id of [1, 2]) await snap(ctx, id, day, id === 1 ? 2500 : 6000, id === 2);
    await snap(ctx, 3, day, 9000);
    await ctx.db.query(`DELETE FROM snapshots WHERE user_id=3 AND day='2026-12-10'`);
  }
  const r = await distribute(ctx, day);
  assert.equal(r?.recipients, 2);
  assert.equal(await balance(ctx.db, 1, 'claimable'), 100);
  assert.equal(await balance(ctx.db, 1, 'mined'), 9900);
  assert.equal(await balance(ctx.db, 2, 'claimable'), 250);
  assert.equal(await balance(ctx.db, 3, 'claimable'), 0);
  assert.equal(await distribute(ctx, day), null);
});

test('distribution: cap scales everyone down; all:N limits and puts tier2 first', async () => {
  const { ctx } = await makeCtx({ ...loadConfig({}), DAILY_DISTRIBUTION_CAP: 150, DISTRIBUTION_SCHEDULE: 'all:2' } as any);
  for (const id of [1, 2, 3]) {
    await userWithWallet(ctx, id);
    await credit(ctx.db, id, 'mined', 10_000, 'mining', 'x');
    const bal = id === 3 ? 5000 : 2500;
    await snap(ctx, id, '2026-12-09', bal);
    await snap(ctx, id, '2026-12-10', bal);
  }
  const r = await distribute(ctx, '2026-12-10');
  assert.equal(r?.recipients, 2);
  assert.equal(r?.scale, 0.75);
  assert.equal(await balance(ctx.db, 3, 'claimable'), 75); // tier2 included first
  assert.equal(await balance(ctx.db, 1, 'claimable'), 75);
  assert.equal(await balance(ctx.db, 2, 'claimable'), 0);
});

test('ranking orders by referrals, holdings and activity', async () => {
  const { ctx } = await makeCtx();
  await upsertUser(ctx, { id: 1 });
  await upsertUser(ctx, { id: 2 });
  await snap(ctx, 1, '2026-12-10', 50_000); // 500 pts
  await ctx.db.query('UPDATE users SET active_days=60 WHERE id=2'); // 600 pts
  const top = await leaderboard(ctx, 10);
  assert.deepEqual(top.map((r) => Number(r.user_id)), [2, 1]);
});

test('withdrawals: tier2 holders go first; failures wait for review', async () => {
  const { ctx, treasury } = await makeCtx();
  for (const [id, held] of [[1, 2500], [2, 5000]] as const) {
    await userWithWallet(ctx, id);
    await credit(ctx.db, id, 'claimable', 500, 'payout', 'd');
    await snap(ctx, id, '2026-12-10', held);
  }
  await assert.rejects(requestWithdrawal(ctx, 1, 50), /minimum/);
  await assert.rejects(requestWithdrawal(ctx, 1, 600), /not enough/);
  const w1 = await requestWithdrawal(ctx, 1, 200);
  const w2 = await requestWithdrawal(ctx, 2, 300);
  assert.equal(await queuePosition(ctx, w2.id), 1);
  assert.equal(await queuePosition(ctx, w1.id), 2);
  assert.equal(await balance(ctx.db, 1, 'claimable'), 300);
  await processWithdrawals(ctx);
  assert.deepEqual(treasury.sent.map((s) => s.to), [addr(2), addr(1)]);
  treasury.fail = true;
  await requestWithdrawal(ctx, 1, 100);
  await processWithdrawals(ctx);
  const st = (await ctx.db.query(`SELECT status FROM withdrawals ORDER BY id DESC LIMIT 1`)).rows[0].status;
  assert.equal(st, 'review');
  assert.equal(await balance(ctx.db, 1, 'claimable'), 200); // not refunded automatically
});

test('ton_proof: real signature links the wallet; a wallet cannot move to another account', async () => {
  const { ctx, chain } = await makeCtx({ ...loadConfig({}), TON_PROOF_DOMAIN: 'app.example' } as any);
  await upsertUser(ctx, { id: 1 });
  await upsertUser(ctx, { id: 2 });
  const kp = nacl.sign.keyPair();
  const address = addr(99);
  chain.keys.set(address, Buffer.from(kp.publicKey));
  const mk = async () => {
    const payload = await createProofPayload(ctx);
    const p = {
      address,
      proof: {
        timestamp: Math.floor(ctx.now().getTime() / 1000),
        domain: { lengthBytes: 11, value: 'app.example' },
        payload,
        signature: '',
      },
    };
    p.proof.signature = Buffer.from(nacl.sign.detached(proofMessageHash(p), kp.secretKey)).toString('base64');
    return p;
  };
  const p = await mk();
  assert.equal((await verifyAndLinkWallet(ctx, 1, p)).address, address);
  await assert.rejects(verifyAndLinkWallet(ctx, 1, p), /proof_payload/); // nonce reused
  await assert.rejects(verifyAndLinkWallet(ctx, 2, await mk()), /another account/);
  const bad = await mk();
  bad.proof.signature = Buffer.alloc(64).toString('base64');
  await assert.rejects(verifyAndLinkWallet(ctx, 1, bad), /proof_signature/);

  // Undeployed wallet: key comes from its stateInit
  const kp2 = nacl.sign.keyPair();
  const init = {
    code: beginCell().storeUint(1, 8).endCell(),
    data: beginCell().storeUint(0, 32).storeUint(698983191, 32).storeBuffer(Buffer.from(kp2.publicKey)).storeBit(0).endCell(),
  };
  const a2 = contractAddress(0, init).toRawString();
  const payload = await createProofPayload(ctx);
  const p2 = {
    address: a2,
    walletStateInit: beginCell().store(storeStateInit(init)).endCell().toBoc().toString('base64'),
    proof: { timestamp: Math.floor(ctx.now().getTime() / 1000), domain: { lengthBytes: 11, value: 'app.example' }, payload, signature: '' },
  };
  p2.proof.signature = Buffer.from(nacl.sign.detached(proofMessageHash(p2), kp2.secretKey)).toString('base64');
  assert.equal((await verifyAndLinkWallet(ctx, 2, p2)).address, a2);
});
