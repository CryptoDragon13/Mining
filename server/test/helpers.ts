import { PGlite } from '@electric-sql/pglite';
import { loadConfig, type Config } from '../src/config.js';
import { schemaSql, type Db } from '../src/db/db.js';
import type { Ctx } from '../src/context.js';
import type { ChainReader, IncomingTransfer, TreasurySender } from '../src/modules/chain.js';
import '../src/modules/wheel.js';
import '../src/modules/contest.js';
import '../src/modules/nft.js';

export class FakeChain implements ChainReader {
  balances = new Map<string, number>();
  nfts = new Set<string>();
  keys = new Map<string, Buffer>();
  incoming: IncomingTransfer[] = [];
  async getJettonBalance(owner: string) {
    return this.balances.get(owner) ?? 0;
  }
  async ownsCollectionNft(owner: string) {
    return this.nfts.has(owner);
  }
  async getWalletPublicKey(a: string) {
    return this.keys.get(a) ?? null;
  }
  async getIncomingTransfers(afterLt?: string) {
    return this.incoming.filter((t) => !afterLt || BigInt(t.lt) > BigInt(afterLt));
  }
}

export class FakeTreasury implements TreasurySender {
  sent: Array<{ to: string; amount: number }> = [];
  fail = false;
  async sendJetton(to: string, amount: number) {
    if (this.fail) throw new Error('network down');
    this.sent.push({ to, amount });
    return `fake:${this.sent.length}`;
  }
  async mintNft() {
    return { ref: 'fake', index: 0n };
  }
}

export async function makeCtx(over: Partial<Config> = {}) {
  const pg = new PGlite();
  const wrap = (q: { query: (s: string, p?: any[]) => Promise<any> }): Db => ({
    query: (s, p) => q.query(s, p as any[]),
    tx: (fn) => fn(wrap(q)),
  });
  const db: Db = {
    query: (s, p) => pg.query(s, p as any[]) as any,
    tx: (fn) => pg.transaction((t) => fn(wrap(t))),
  };
  await pg.exec(schemaSql());
  let now = new Date('2026-12-10T12:00:00Z');
  const chain = new FakeChain();
  const treasury = new FakeTreasury();
  const channelMembers = new Set<number>();
  const ctx: Ctx = {
    db,
    cfg: {
      ...loadConfig({ NODE_ENV: 'test', TREASURY_ADDRESS: '0:' + 'f'.repeat(64), JETTON_MASTER_ADDRESS: '0:' + 'e'.repeat(64) }),
      ...over,
    },
    chain,
    treasury,
    telegram: { isChannelMember: async (id) => channelMembers.has(id) },
    now: () => now,
  };
  return {
    ctx,
    chain,
    treasury,
    channelMembers,
    setNow: (d: string | Date) => (now = new Date(d)),
    advance: (ms: number) => (now = new Date(now.getTime() + ms)),
  };
}

export const H = 3600_000;
export const D = 86_400_000;
export const addr = (n: number) => '0:' + n.toString(16).padStart(64, '0');

/** Create a user with a linked wallet, skipping ton_proof */
export async function userWithWallet(ctx: Ctx, id: number, referrer?: number) {
  const { upsertUser } = await import('../src/modules/identity.js');
  await upsertUser(ctx, { id, first_name: `U${id}` }, referrer);
  await ctx.db.query('INSERT INTO wallets (user_id, address) VALUES ($1,$2)', [id, addr(id)]);
  await ctx.db.query('INSERT INTO wallet_links (user_id, address) VALUES ($1,$2)', [id, addr(id)]);
  return addr(id);
}

export async function snap(ctx: Ctx, id: number, day: string, balance: number, nft = false) {
  await ctx.db.query(
    `INSERT INTO snapshots (user_id, day, balance, has_nft) VALUES ($1,$2,$3,$4)
     ON CONFLICT (user_id, day) DO UPDATE SET balance=EXCLUDED.balance, has_nft=EXCLUDED.has_nft`,
    [id, day, balance, nft],
  );
}
