import type { Config } from './config.js';
import { pgDb, schemaSql } from './db/db.js';
import { buildBot, isChannelMember } from './bot.js';
import { TonApiReader, TonTreasury } from './modules/chain.js';
import type { Ctx } from './context.js';
import './modules/wheel.js';
import './modules/contest.js';
import './modules/nft.js';

/** Everything the API, the bot and the jobs share. Applies the schema once. */
export async function createApp(cfg: Config) {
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
  return { ctx, bot, db };
}
