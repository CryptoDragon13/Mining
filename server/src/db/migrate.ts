import { loadConfig } from '../config.js';
import { pgDb, schemaSql } from './db.js';

const cfg = loadConfig();
const db = pgDb(cfg.DATABASE_URL);
await db.query(schemaSql());
console.log('schema applied');
await db.pool.end();
