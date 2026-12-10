import { loadConfig } from './config.js';
import { pgDb, schemaSql } from './db/db.js';
import { buildApi } from './api.js';
import { buildBot, isChannelMember } from './bot.js';
import { TonApiReader, TonTreasury } from './modules/chain.js';
import type { Ctx } from './context.js';
import { runDaily } from './modules/daily.js';
import { scanPayments } from './modules/payments.js';
import { processWithdrawals } from './modules/withdrawals.js';
import { processMints } from './modules/nft.js';
import { rollContests } from './modules/contest.js';
import './modules/wheel.js';

const cfg = loadConfig();
if (!cfg.DATABASE_URL) throw new Error('DATABASE_URL is not set');
if (!cfg.BOT_TOKEN) throw new Error('BOT_TOKEN is not set');

const db = pgDb(cfg.DATABASE_URL);
await db.query(schemaSql());
const bot = buildBot(cfg);
const ctx: Ctx = {
  db,
  cfg,
  chain: new TonApiReader(cfg),
  treasury: cfg.TREASURY_MNEMONIC ? new TonTreasury(cfg) : null,
  telegram: { isChannelMember: (id) => isChannelMember(bot, cfg.CHANNEL_USERNAME, id) },
  now: () => new Date(),
};

const api = buildApi(ctx);
await api.listen({ port: cfg.PORT, host: '0.0.0.0' });
bot.start();

/** Run `fn` every `ms`, never overlapping itself */
function every(name: string, ms: number, fn: () => Promise<unknown>) {
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      await fn();
    } catch (e) {
      console.error(`[${name}]`, e);
    } finally {
      busy = false;
    }
  };
  setInterval(tick, ms);
  tick();
}

every('payments', 15_000, () => scanPayments(ctx));
every('withdrawals', 60_000, () => processWithdrawals(ctx));
every('nft-mints', 60_000, () => processMints(ctx));
every('contests', 60_000, () => rollContests(ctx));
// The daily job is idempotent; checking hourly means it runs soon after midnight UTC
every('daily', 3_600_000, () => runDaily(ctx));
