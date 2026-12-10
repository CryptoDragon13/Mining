/**
 * Local preview with no database server, no Telegram and no blockchain:
 * in-memory Postgres, a fake chain and dev auth. Open http://localhost:5173/?dev=1
 */
import { makeCtx, userWithWallet, snap } from '../test/helpers.js';
import { buildApi } from '../src/api.js';
import { credit } from '../src/modules/ledger.js';
import { claimAndRestart } from '../src/modules/mining.js';

const { ctx, chain, advance } = await makeCtx({
  ALLOW_DEV_AUTH: 'true',
  NODE_ENV: 'development',
  COIN_SYMBOL: 'COIN',
  NFT_COLLECTION_ADDRESS: '0:' + 'c'.repeat(64),
} as any);
Object.assign(ctx, { now: () => new Date() });

const a = await userWithWallet(ctx, 1);
chain.balances.set(a, 80_000);
await credit(ctx.db, 1, 'mined', 48_210.5, 'mining', 'seed');
await credit(ctx.db, 1, 'claimable', 1_240, 'payout', 'seed');
await snap(ctx, 1, new Date().toISOString().slice(0, 10), 80_000);
for (let i = 2; i < 14; i++) {
  await userWithWallet(ctx, i, 1);
  await ctx.db.query('UPDATE users SET first_name=$2, active_days=$3 WHERE id=$1', [i, ['Sara', 'Omar', 'Lina', 'Youssef', 'Nour', 'Karim', 'Hana', 'Ali', 'Mona', 'Tarek', 'Reem', 'Ziad'][i - 2], i * 3]);
  if (i < 9) await ctx.db.query('UPDATE referrals SET qualified_at=now() WHERE invitee_id=$1', [i]);
  await snap(ctx, i, new Date().toISOString().slice(0, 10), i * 4000);
}
await ctx.db.query(`UPDATE users SET first_name='Mohamed', active_days=21 WHERE id=1`);
await ctx.db.query(`UPDATE users SET session_start=now() - interval '3 hours', session_level=20, session_balance=80000 WHERE id=1`);

const app = buildApi(ctx);
await app.listen({ port: 8080 });
console.log('preview api on :8080');
