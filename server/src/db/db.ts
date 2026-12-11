import pg from 'pg';
import schema from './schema.js';

export interface Db {
  query<T = any>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  tx<T>(fn: (db: Db) => Promise<T>): Promise<T>;
}

export function pgDb(url: string): Db & { pool: pg.Pool } {
  // Small pool: on serverless each instance holds its own connections
  const pool = new pg.Pool({ connectionString: url, max: Number(process.env.PG_POOL_MAX ?? 5) });
  const wrap = (c: pg.Pool | pg.PoolClient): Db => ({
    query: (sql, params) => c.query(sql, params as any[]) as any,
    tx: async (fn) => fn(wrap(c)),
  });
  return {
    pool,
    query: (sql, params) => pool.query(sql, params as any[]) as any,
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const r = await fn(wrap(client));
        await client.query('COMMIT');
        return r;
      } catch (e) {
        await client.query('ROLLBACK');
        throw e;
      } finally {
        client.release();
      }
    },
  };
}

export const schemaSql = () => schema;

/**
 * Temporary in-memory Postgres (PGlite) for running without DATABASE_URL.
 * Everything is lost when the server instance restarts, so this is only for trying the app out.
 */
export async function memoryDb(): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  const pg = new PGlite();
  await pg.exec(schema); // exec, because PGlite's query() takes one statement at a time
  const wrap = (q: { query: (s: string, p?: any[]) => Promise<any> }): Db => ({
    query: (s, p) => q.query(s, p as any[]),
    tx: (fn) => fn(wrap(q)),
  });
  return {
    query: (s, p) => pg.query(s, p as any[]) as any,
    tx: (fn) => pg.transaction((t) => fn(wrap(t))),
  };
}

/** First row or undefined */
export async function one<T = any>(db: Db, sql: string, params?: unknown[]): Promise<T | undefined> {
  return (await db.query<T>(sql, params)).rows[0];
}
