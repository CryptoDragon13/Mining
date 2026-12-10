import Fastify, { type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import { z } from 'zod';
import type { Ctx } from './context.js';
import { dayOf, UserError } from './context.js';
import { one } from './db/db.js';
import { parseRefParam, setLanguage, upsertUser, verifyInitData } from './modules/identity.js';
import { createProofPayload, friendly, getWallet, verifyAndLinkWallet } from './modules/wallet.js';
import { claimAndRestart, miningStatus } from './modules/mining.js';
import { levelPage } from './modules/levels.js';
import { checkChannelJoin, dailyLogin, taskList } from './modules/tasks.js';
import { friends } from './modules/referrals.js';
import { leaderboard, myRank } from './modules/ranking.js';
import { history } from './modules/ledger.js';
import { myWithdrawals, queuePosition, refundWithdrawal, requestWithdrawal } from './modules/withdrawals.js';
import { buySpin, mySpins, spinResult, wheelOdds } from './modules/wheel.js';
import { contestInfo, joinContest } from './modules/contest.js';
import { buyNft, nftInfo } from './modules/nft.js';
import { buildSwap, swapQuote } from './modules/swap.js';
import { intentStatus } from './modules/payments.js';
import { cloneBalances, rateLimiter, setBanned, suspiciousReferrers } from './modules/antiSybil.js';
import { lastDistributions, runDaily } from './modules/daily.js';

declare module 'fastify' {
  interface FastifyRequest {
    userId: number;
  }
}

export function buildApi(ctx: Ctx) {
  const app = Fastify({ logger: ctx.cfg.NODE_ENV !== 'test' });
  app.register(cors, { origin: true });
  const limit = rateLimiter(120);
  const admins = new Set(ctx.cfg.ADMIN_IDS.split(',').map((s) => Number(s.trim())).filter(Boolean));
  const devAuth = ctx.cfg.ALLOW_DEV_AUTH === 'true' && ctx.cfg.NODE_ENV !== 'production';

  app.setErrorHandler((err: any, _req, reply) => {
    if (err instanceof UserError) return reply.status(err.status).send({ error: err.code, message: err.message });
    if (err instanceof z.ZodError) return reply.status(400).send({ error: 'bad_request', message: err.message });
    if (err.statusCode && err.statusCode < 500) return reply.status(err.statusCode).send({ error: 'bad_request', message: err.message });
    app.log.error(err);
    return reply.status(500).send({ error: 'server_error' });
  });

  /** Every /api route needs a valid Telegram initData (or dev id when enabled) */
  app.addHook('preHandler', async (req: FastifyRequest) => {
    if (!req.url.startsWith('/api/')) return;
    const h = req.headers.authorization ?? '';
    if (devAuth && h.startsWith('dev ')) {
      const id = Number(h.slice(4));
      await upsertUser(ctx, { id, first_name: `Dev ${id}` });
      req.userId = id;
    } else if (h.startsWith('tma ')) {
      const { user, startParam } = verifyInitData(h.slice(4), ctx.cfg.BOT_TOKEN, ctx.cfg.INIT_DATA_MAX_AGE_SEC, ctx.now());
      await upsertUser(ctx, user, parseRefParam(startParam));
      req.userId = user.id;
    } else throw new UserError('unauthorized', 'open the app from Telegram', 401);
    if (!limit(String(req.userId))) throw new UserError('rate_limited', 'slow down', 429);
    if (req.url.startsWith('/api/admin/') && !admins.has(req.userId)) throw new UserError('forbidden', 'admins only', 403);
  });

  app.get('/health', async () => ({ ok: true }));

  app.get('/api/me', async (req) => {
    const u = await one(ctx.db, 'SELECT id, username, first_name, language, is_banned FROM users WHERE id=$1', [req.userId]);
    const w = await getWallet(ctx, req.userId);
    return {
      user: { ...u, id: Number(u.id) },
      coin: ctx.cfg.COIN_SYMBOL,
      wallet: w ? { address: friendly(w.address, ctx.cfg.TON_NETWORK === 'testnet'), verifiedAt: w.verified_at } : null,
      mining: await miningStatus(ctx, req.userId),
      tiers: { tier1: ctx.cfg.TIER1_MIN, tier2: ctx.cfg.TIER2_MIN },
      rank: await myRank(ctx, req.userId),
      channel: ctx.cfg.CHANNEL_USERNAME,
      isAdmin: admins.has(req.userId),
    };
  });

  app.post('/api/language', async (req) => {
    const { language } = z.object({ language: z.string() }).parse(req.body);
    await setLanguage(ctx, req.userId, language);
    return { ok: true };
  });

  // Mining
  app.post('/api/mining/claim', async (req) => claimAndRestart(ctx, req.userId));
  app.get('/api/levels', async (req) => {
    const { page } = z.object({ page: z.coerce.number().int().min(1).default(1) }).parse(req.query);
    return levelPage(ctx.cfg, page);
  });

  // Tasks
  app.get('/api/tasks', async (req) => taskList(ctx, req.userId));
  app.post('/api/tasks/login', async (req) => dailyLogin(ctx, req.userId));
  app.post('/api/tasks/channel', async (req) => checkChannelJoin(ctx, req.userId));

  // Friends & ranking
  app.get('/api/friends', async (req) => friends(ctx, req.userId));
  app.get('/api/leaderboard', async (req) => ({ top: await leaderboard(ctx, 100), me: await myRank(ctx, req.userId) }));
  app.get('/api/distributions', async () => lastDistributions(ctx));

  // Wallet
  app.get('/api/wallet/proof-payload', async () => ({ payload: await createProofPayload(ctx) }));
  app.post('/api/wallet/verify', async (req) => {
    const body = z
      .object({
        address: z.string(),
        publicKey: z.string().optional(),
        walletStateInit: z.string().optional(),
        proof: z.object({
          timestamp: z.number(),
          domain: z.object({ lengthBytes: z.number(), value: z.string() }),
          payload: z.string(),
          signature: z.string(),
        }),
      })
      .parse(req.body);
    const r = await verifyAndLinkWallet(ctx, req.userId, body);
    return { address: friendly(r.address, ctx.cfg.TON_NETWORK === 'testnet') };
  });

  // Withdrawals & history
  app.post('/api/withdraw', async (req) => {
    const { amount } = z.object({ amount: z.number().positive() }).parse(req.body);
    const w = await requestWithdrawal(ctx, req.userId, amount);
    return { ...w, position: await queuePosition(ctx, w.id) };
  });
  app.get('/api/withdrawals', async (req) => myWithdrawals(ctx, req.userId));
  app.get('/api/history', async (req) => history(ctx.db, req.userId));

  // Paid features
  app.get('/api/wheel', async (req) => ({ ...wheelOdds(ctx), spins: await mySpins(ctx, req.userId) }));
  app.post('/api/wheel/buy', async (req) => buySpin(ctx, req.userId));
  app.get('/api/payments/:memo', async (req) => {
    const { memo } = z.object({ memo: z.string() }).parse(req.params);
    const i = await intentStatus(ctx, req.userId, memo);
    return { ...i, spin: i.purpose === 'wheel' ? await spinResult(ctx, req.userId, memo) : undefined };
  });
  app.get('/api/contest', async (req) => contestInfo(ctx, req.userId));
  app.post('/api/contest/join', async (req) => joinContest(ctx, req.userId));
  app.get('/api/nft', async (req) => nftInfo(ctx, req.userId));
  app.post('/api/nft/buy', async (req) => buyNft(ctx, req.userId));

  // Swap
  const swapBody = z.object({ direction: z.enum(['ton_to_coin', 'coin_to_ton']), amount: z.number().positive() });
  app.post('/api/swap/quote', async (req) => {
    const b = swapBody.parse(req.body);
    return swapQuote(ctx, b.direction, b.amount);
  });
  app.post('/api/swap/build', async (req) => {
    const b = swapBody.parse(req.body);
    return buildSwap(ctx, req.userId, b.direction, b.amount);
  });

  // Admin
  app.get('/api/admin/suspicious', async () => ({
    referrers: await suspiciousReferrers(ctx),
    cloneBalances: await cloneBalances(ctx, dayOf(ctx.now())),
  }));
  app.post('/api/admin/ban', async (req) => {
    const b = z.object({ userId: z.number(), banned: z.boolean(), reason: z.string().default('') }).parse(req.body);
    await setBanned(ctx, b.userId, b.banned, b.reason);
    return { ok: true };
  });
  app.post('/api/admin/refund', async (req) => {
    const { id } = z.object({ id: z.number() }).parse(req.body);
    await refundWithdrawal(ctx, id);
    return { ok: true };
  });
  app.post('/api/admin/run-daily', async () => runDaily(ctx));

  return app;
}
