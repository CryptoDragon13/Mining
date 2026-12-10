import type { Ctx } from '../context.js';
import { dayOf, UserError } from '../context.js';
import { one } from '../db/db.js';
import { credit } from './ledger.js';

const STREAK_CAP = 7;

/** Daily check-in. Reward grows with the streak up to 7 days. Counts as one active day. */
export async function dailyLogin(ctx: Ctx, userId: number) {
  const today = dayOf(ctx.now());
  const yesterday = dayOf(new Date(ctx.now().getTime() - 86_400_000));
  return ctx.db.tx(async (db) => {
    const u = await one(db, `SELECT to_char(last_login_day,'YYYY-MM-DD') AS last, login_streak FROM users WHERE id=$1 FOR UPDATE`, [userId]);
    if (!u) throw new UserError('no_user', 'user not found', 404);
    if (u.last === today) return { already: true, streak: u.login_streak, reward: 0 };
    const streak = u.last === yesterday ? u.login_streak + 1 : 1;
    const reward = ctx.cfg.DAILY_LOGIN_REWARD * Math.min(streak, STREAK_CAP);
    await db.query(
      'UPDATE users SET last_login_day=$2, login_streak=$3, active_days=active_days+1 WHERE id=$1',
      [userId, today, streak],
    );
    await credit(db, userId, 'mined', reward, 'task', `login:${today}`);
    return { already: false, streak, reward };
  });
}

export async function checkChannelJoin(ctx: Ctx, userId: number) {
  const u = await one(ctx.db, 'SELECT channel_joined FROM users WHERE id=$1', [userId]);
  if (!u) throw new UserError('no_user', 'user not found', 404);
  if (u.channel_joined) return { joined: true, reward: 0 };
  if (!(await ctx.telegram.isChannelMember(userId))) return { joined: false, reward: 0 };
  await ctx.db.tx(async (db) => {
    await db.query('UPDATE users SET channel_joined=true WHERE id=$1', [userId]);
    await credit(db, userId, 'mined', ctx.cfg.CHANNEL_JOIN_REWARD, 'task', 'channel');
  });
  return { joined: true, reward: ctx.cfg.CHANNEL_JOIN_REWARD };
}

export async function taskList(ctx: Ctx, userId: number) {
  const u = await one(
    ctx.db,
    `SELECT channel_joined, login_streak, to_char(last_login_day,'YYYY-MM-DD') AS last FROM users WHERE id=$1`,
    [userId],
  );
  if (!u) throw new UserError('no_user', 'user not found', 404);
  const today = dayOf(ctx.now());
  return [
    { id: 'channel', reward: ctx.cfg.CHANNEL_JOIN_REWARD, done: u.channel_joined, channel: ctx.cfg.CHANNEL_USERNAME },
    {
      id: 'daily_login',
      reward: ctx.cfg.DAILY_LOGIN_REWARD * Math.min((u.last === today ? u.login_streak : u.login_streak + 1) || 1, STREAK_CAP),
      done: u.last === today,
      streak: u.login_streak,
    },
  ];
}
