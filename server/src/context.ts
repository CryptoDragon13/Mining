import type { Config } from './config.js';
import type { Db } from './db/db.js';
import type { ChainReader, TreasurySender } from './modules/chain.js';

export interface Ctx {
  db: Db;
  cfg: Config;
  chain: ChainReader;
  treasury: TreasurySender | null; // null when no mnemonic configured
  telegram: { isChannelMember(userId: number): Promise<boolean> };
  now: () => Date;
}

/** UTC calendar day, e.g. "2026-12-10" */
export const dayOf = (d: Date) => d.toISOString().slice(0, 10);

export const round9 = (n: number) => Math.round(n * 1e9) / 1e9;

export class UserError extends Error {
  constructor(public code: string, message = code, public status = 400) {
    super(message);
  }
}
