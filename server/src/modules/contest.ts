import { createHash, randomBytes } from 'node:crypto';
import type { Ctx } from '../context.js';
import { round9, UserError } from '../context.js';
import type { Db } from '../db/db.js';
import { one } from '../db/db.js';
import { credit } from './ledger.js';
import { createIntent, onPaid } from './payments.js';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

/**
 * Winners are chosen fairly and anyone can check it:
 * the hash of a secret seed is published when the contest opens; when it closes the seed is revealed
 * and entrants are ordered by sha256(seed + ":" + userId). The first N win.
 */
export function drawWinners(seed: string, userIds: number[], n: number) {
  return [...userIds].sort((a, b) => sha(`${seed}:${a}`).localeCompare(sha(`${seed}:${b}`))).slice(0, n);
}

/** Close contests that ended, open a new one if none is running. Returns the open contest. */
export async function rollContests(ctx: Ctx) {
  const now = ctx.now();
  const ended = (await ctx.db.query(`SELECT * FROM contests WHERE status='open' AND ends_at <= $1`, [now])).rows;
  for (const c of ended) await closeContest(ctx, Number(c.id));
  let open = await one(ctx.db, `SELECT * FROM contests WHERE status='open' ORDER BY id DESC LIMIT 1`);
  if (!open) {
    const seed = randomBytes(32).toString('hex');
    open = await one(
      ctx.db,
      `INSERT INTO contests (starts_at, ends_at, pool, winners_count, seed_hash, seed)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [now, new Date(now.getTime() + ctx.cfg.CONTEST_DAYS * 86_400_000), ctx.cfg.CONTEST_POOL, ctx.cfg.CONTEST_WINNERS, sha(seed), seed],
    );
  }
  return open;
}

async function closeContest(ctx: Ctx, id: number) {
  await ctx.db.tx(async (db) => {
    const c = await one(db, `SELECT * FROM contests WHERE id=$1 AND status='open' FOR UPDATE`, [id]);
    if (!c) return;
    const entrants = (await db.query('SELECT user_id FROM contest_entries WHERE contest_id=$1', [id])).rows.map((r) =>
      Number(r.user_id),
    );
    const winners = drawWinners(c.seed, entrants, c.winners_count);
    const prize = round9(Number(c.pool) / c.winners_count);
    for (const [i, uid] of winners.entries()) {
      await db.query('INSERT INTO contest_winners (contest_id, user_id, place, prize) VALUES ($1,$2,$3,$4)', [id, uid, i + 1, prize]);
      await credit(db, uid, 'mined', prize, 'contest', String(id));
    }
    await db.query(`UPDATE contests SET status='closed' WHERE id=$1`, [id]);
  });
}

/** Successful referrals that joined during this contest */
async function contestReferrals(db: Db, userId: number, c: any) {
  const r = await one(
    db,
    `SELECT COUNT(*)::int AS n FROM referrals WHERE referrer_id=$1 AND qualified_at IS NOT NULL
     AND created_at >= $2 AND created_at < $3`,
    [userId, c.starts_at, c.ends_at],
  );
  return r?.n ?? 0;
}

export async function contestInfo(ctx: Ctx, userId: number) {
  const c = await rollContests(ctx);
  const entries = await one(ctx.db, 'SELECT COUNT(*)::int AS n FROM contest_entries WHERE contest_id=$1', [c.id]);
  const mine = await one(ctx.db, 'SELECT 1 FROM contest_entries WHERE contest_id=$1 AND user_id=$2', [c.id, userId]);
  const last = await one(ctx.db, `SELECT * FROM contests WHERE status='closed' ORDER BY id DESC LIMIT 1`);
  return {
    id: Number(c.id),
    endsAt: c.ends_at,
    pool: Number(c.pool),
    winners: c.winners_count,
    prizeEach: round9(Number(c.pool) / c.winners_count),
    entryTon: ctx.cfg.CONTEST_ENTRY_TON,
    requiredReferrals: ctx.cfg.CONTEST_REQUIRED_REFERRALS,
    myReferrals: await contestReferrals(ctx.db, userId, c),
    entered: !!mine,
    entrants: entries?.n ?? 0,
    seedHash: c.seed_hash,
    previous: last
      ? {
          id: Number(last.id),
          seed: last.seed,
          seedHash: last.seed_hash,
          winners: (
            await ctx.db.query(
              `SELECT w.place, w.prize::float AS prize, COALESCE(u.first_name, u.username) AS name
               FROM contest_winners w JOIN users u ON u.id=w.user_id WHERE contest_id=$1 ORDER BY place`,
              [last.id],
            )
          ).rows,
        }
      : null,
  };
}

export async function joinContest(ctx: Ctx, userId: number) {
  const c = await rollContests(ctx);
  if (await one(ctx.db, 'SELECT 1 FROM contest_entries WHERE contest_id=$1 AND user_id=$2', [c.id, userId]))
    throw new UserError('already_entered');
  const refs = await contestReferrals(ctx.db, userId, c);
  if (refs < ctx.cfg.CONTEST_REQUIRED_REFERRALS)
    throw new UserError('need_referrals', `need ${ctx.cfg.CONTEST_REQUIRED_REFERRALS} successful referrals this week`);
  return createIntent(ctx, userId, 'contest', ctx.cfg.CONTEST_ENTRY_TON, { contestId: Number(c.id) });
}

onPaid('contest', async (ctx, db, intent) => {
  const contestId = Number(intent.meta?.contestId);
  const c = await one(db, `SELECT status FROM contests WHERE id=$1`, [contestId]);
  // Paid after the contest closed: enter the one running now instead
  const target = c?.status === 'open' ? contestId : Number((await one(db, `SELECT id FROM contests WHERE status='open' ORDER BY id DESC LIMIT 1`))?.id);
  if (!target) return;
  await db.query(
    `INSERT INTO contest_entries (contest_id, user_id, intent_memo) VALUES ($1,$2,$3) ON CONFLICT (contest_id, user_id) DO NOTHING`,
    [target, intent.user_id, intent.memo],
  );
});
