import type { Config } from '../config.js';

/** Wallet balance needed for a level */
export function levelMinBalance(cfg: Config, level: number) {
  if (level <= 1) return 0;
  return Math.round(cfg.LEVEL_BAL_COEF * (level - 1) ** cfg.LEVEL_BAL_EXP);
}

/** Coins mined per day at a level */
export function levelDaily(cfg: Config, level: number) {
  return Math.round(cfg.LEVEL_BASE_DAILY + cfg.LEVEL_DAILY_COEF * (Math.max(level, 1) - 1) ** cfg.LEVEL_DAILY_EXP);
}

/** Highest level a wallet balance reaches */
export function levelForBalance(cfg: Config, balance: number) {
  let lo = 1,
    hi = cfg.LEVEL_MAX;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (levelMinBalance(cfg, mid) <= balance) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function levelRow(cfg: Config, level: number) {
  const daily = levelDaily(cfg, level);
  return { level, minBalance: levelMinBalance(cfg, level), daily, hourly: Math.round((daily / 24) * 10) / 10 };
}

export function levelPage(cfg: Config, page: number, size = 20) {
  const from = (page - 1) * size + 1;
  const to = Math.min(from + size - 1, cfg.LEVEL_MAX);
  const rows = [];
  for (let l = from; l <= to; l++) rows.push(levelRow(cfg, l));
  return { page, pages: Math.ceil(cfg.LEVEL_MAX / size), rows };
}
