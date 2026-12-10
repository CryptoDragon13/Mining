import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Ctx } from '../context.js';
import { UserError } from '../context.js';
import { one } from '../db/db.js';
import { credit } from './ledger.js';

export interface TgUser {
  id: number;
  username?: string;
  first_name?: string;
  language_code?: string;
}

/**
 * Verify Telegram Mini App initData (https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app)
 * Returns the user and start_param, or throws.
 */
export function verifyInitData(initData: string, botToken: string, maxAgeSec: number, now = new Date()) {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) throw new UserError('bad_init_data', 'missing hash', 401);
  params.delete('hash');
  const check = [...params.entries()]
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = createHmac('sha256', secret).update(check).digest();
  const given = Buffer.from(hash, 'hex');
  if (given.length !== expected.length || !timingSafeEqual(given, expected))
    throw new UserError('bad_init_data', 'bad signature', 401);
  const authDate = Number(params.get('auth_date'));
  if (!authDate || now.getTime() / 1000 - authDate > maxAgeSec)
    throw new UserError('bad_init_data', 'init data expired', 401);
  const user = JSON.parse(params.get('user') ?? 'null') as TgUser | null;
  if (!user?.id) throw new UserError('bad_init_data', 'no user', 401);
  return { user, startParam: params.get('start_param') ?? undefined };
}

/** "ref_12345" -> 12345 */
export function parseRefParam(p?: string): number | undefined {
  const m = p?.match(/^ref_(\d{1,20})$/);
  return m ? Number(m[1]) : undefined;
}

/**
 * Create the user on first visit (recording the referrer), or refresh profile fields.
 * The referrer can only be set once, at creation, and never to oneself.
 */
export async function upsertUser(ctx: Ctx, tg: TgUser, referrerId?: number) {
  return ctx.db.tx(async (db) => {
    const existing = await one(db, 'SELECT * FROM users WHERE id=$1', [tg.id]);
    if (existing) {
      await db.query('UPDATE users SET username=$2, first_name=$3 WHERE id=$1', [
        tg.id,
        tg.username ?? null,
        tg.first_name ?? null,
      ]);
      return { ...existing, username: tg.username ?? null, first_name: tg.first_name ?? null, created: false };
    }
    let ref: number | null = null;
    if (referrerId && referrerId !== tg.id) {
      const r = await one(db, 'SELECT id FROM users WHERE id=$1 AND NOT is_banned', [referrerId]);
      if (r) ref = referrerId;
    }
    const lang = tg.language_code?.startsWith('ar') ? 'ar' : tg.language_code === 'ru' ? 'ru' : tg.language_code ? 'en' : 'ar';
    const row = await one(
      db,
      `INSERT INTO users (id, username, first_name, language, referrer_id) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [tg.id, tg.username ?? null, tg.first_name ?? null, lang, ref],
    );
    if (ref) await db.query('INSERT INTO referrals (invitee_id, referrer_id) VALUES ($1,$2)', [tg.id, ref]);
    if (ctx.cfg.WELCOME_BONUS > 0) await credit(db, tg.id, 'mined', ctx.cfg.WELCOME_BONUS, 'welcome', 'welcome');
    return { ...row, created: true };
  });
}

export const LANGS = ['ar', 'en', 'ru'] as const;

export async function setLanguage(ctx: Ctx, userId: number, lang: string) {
  if (!(LANGS as readonly string[]).includes(lang)) throw new UserError('bad_language');
  await ctx.db.query('UPDATE users SET language=$2 WHERE id=$1', [userId, lang]);
}
