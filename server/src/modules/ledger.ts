import type { Db } from '../db/db.js';
import { one } from '../db/db.js';
import { round9 } from '../context.js';

export type Bucket = 'mined' | 'claimable';

/** Add (or with a negative amount, remove) coins. Idempotent per (user, bucket, kind, ref). Returns true if newly written. */
export async function credit(db: Db, userId: number, bucket: Bucket, amount: number, kind: string, ref: string) {
  const r = await db.query(
    `INSERT INTO ledger (user_id, bucket, amount, kind, ref) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (user_id, bucket, kind, ref) DO NOTHING RETURNING id`,
    [userId, bucket, round9(amount).toFixed(9), kind, ref],
  );
  return r.rows.length > 0;
}

export async function balance(db: Db, userId: number, bucket: Bucket): Promise<number> {
  const r = await one<{ s: string | null }>(
    db,
    'SELECT SUM(amount) AS s FROM ledger WHERE user_id=$1 AND bucket=$2',
    [userId, bucket],
  );
  return Number(r?.s ?? 0);
}

export async function history(db: Db, userId: number, limit = 50) {
  return (
    await db.query(
      `SELECT bucket, kind, amount::float AS amount, ref, created_at FROM ledger
       WHERE user_id=$1 ORDER BY id DESC LIMIT $2`,
      [userId, limit],
    )
  ).rows;
}
