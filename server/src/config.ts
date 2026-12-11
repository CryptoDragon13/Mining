import { z } from 'zod';

const num = (d: number) => z.coerce.number().default(d);

const schema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: num(8080),
  DATABASE_URL: z.string().default(''),

  // Telegram
  BOT_TOKEN: z.string().default(''),
  BOT_USERNAME: z.string().default('my_mining_bot'),
  WEBAPP_URL: z.string().default('http://localhost:5173'),
  CHANNEL_USERNAME: z.string().default('@my_channel'),
  INIT_DATA_MAX_AGE_SEC: num(86400),
  ADMIN_IDS: z.string().default(''), // comma-separated Telegram ids
  TELEGRAM_WEBHOOK_SECRET: z.string().default(''), // any long random string; Telegram sends it back with each update
  CRON_SECRET: z.string().default(''), // Vercel sends it as "Authorization: Bearer ..." to cron routes
  ALLOW_DEV_AUTH: z.string().default('false'), // "Authorization: dev <id>" for local UI work; never in production

  // TON network
  TON_NETWORK: z.enum(['mainnet', 'testnet']).default('testnet'),
  TONAPI_KEY: z.string().default(''),
  TONCENTER_API_KEY: z.string().default(''),
  JETTON_MASTER_ADDRESS: z.string().default(''), // the coin; set when it launches
  JETTON_DECIMALS: num(9),
  TREASURY_ADDRESS: z.string().default(''),
  TREASURY_MNEMONIC: z.string().default(''), // NEVER commit
  NFT_COLLECTION_ADDRESS: z.string().default(''),
  TON_PROOF_DOMAIN: z.string().default('localhost:5173'),

  // Holding tiers (whole coins)
  TIER1_MIN: num(2500),
  TIER2_MIN: num(5000),

  COIN_SYMBOL: z.string().default('COIN'),

  // Mining levels: level L needs a wallet balance of LEVEL_BAL_COEF*(L-1)^LEVEL_BAL_EXP
  // and mines LEVEL_BASE_DAILY + LEVEL_DAILY_COEF*(L-1)^LEVEL_DAILY_EXP coins a day. Level 1 is free.
  LEVEL_MAX: num(500),
  LEVEL_BASE_DAILY: num(600),
  LEVEL_DAILY_COEF: num(90),
  LEVEL_DAILY_EXP: num(1.5),
  LEVEL_BAL_COEF: num(116),
  LEVEL_BAL_EXP: num(2.2),
  MINING_SESSION_HOURS: num(8), // mining stops until the user opens the app and claims

  // Each day, this fraction of the mined balance becomes withdrawable (holders of TIER1_MIN+ only)
  BASE_RATE: num(0.01),
  NFT_RATE: num(0.025),

  // Daily distribution: cycles through this list, one entry per day.
  // "all:100" = first 100 eligible holders, "top:200" = top 200 by rank.
  DISTRIBUTION_SCHEDULE: z.string().default('all:100,top:200'),
  DAILY_DISTRIBUTION_CAP: num(1_000_000), // max coins paid per day across all users

  // Referrals
  REFERRAL_REWARD: num(250),
  REFERRAL_MILESTONES: z.string().default('5:1000,10:2500,25:7500,50:20000'),
  REFERRAL_HOLD_DAYS: num(3), // invitee must hold tier1 for this many daily snapshots

  // Tasks
  CHANNEL_JOIN_REWARD: num(100),
  DAILY_LOGIN_REWARD: num(10),
  WELCOME_BONUS: num(0),

  // Ranking weights
  RANK_W_REFERRAL: num(100),
  RANK_W_HOLD_PER_100: num(1),
  RANK_W_ACTIVE_DAY: num(10),

  // Paid features (TON)
  NFT_PRICE_TON: num(3),
  WHEEL_PRICE_TON: num(0.5),
  CONTEST_ENTRY_TON: num(0.05),
  PAYMENT_INTENT_TTL_SEC: num(1800),

  // Wheel prizes "coins:weight", weights are shown to users as percentages
  WHEEL_PRIZES: z.string().default('100:40,250:30,500:18,1000:8,5000:3,25000:1'),

  // Contest
  CONTEST_REQUIRED_REFERRALS: num(5),
  CONTEST_POOL: num(500_000),
  CONTEST_WINNERS: num(20),
  CONTEST_DAYS: num(7),

  // Withdrawals
  MIN_WITHDRAW: num(100),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  return schema.parse(env);
}

export function parsePairs(s: string): Array<[number, number]> {
  return s
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const [a, b] = p.split(':').map(Number);
      if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error(`bad pair "${p}"`);
      return [a, b] as [number, number];
    });
}

export function parseSchedule(s: string): Array<{ mode: 'all' | 'top'; limit: number }> {
  return s.split(',').map((p) => {
    const [mode, limit] = p.trim().split(':');
    if (mode !== 'all' && mode !== 'top') throw new Error(`bad schedule entry "${p}"`);
    return { mode, limit: Number(limit) };
  });
}
