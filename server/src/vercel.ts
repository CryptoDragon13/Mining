/**
 * Vercel entry: one serverless function serves the API (Fastify) and Telegram's webhook.
 * Nothing runs between requests; daily work comes from Vercel Cron (/api/cron/daily).
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createHash } from 'node:crypto';
import { webhookCallback } from 'grammy';
import { loadConfig, type Config } from './config.js';
import { createApp } from './app.js';
import { buildApi } from './api.js';

type App = Awaited<ReturnType<typeof createApp>>;
type Ready = {
  app: App;
  api: ReturnType<typeof buildApi>;
  onUpdate: (req: IncomingMessage, res: ServerResponse) => Promise<void>;
  webhookError: string | null;
};
let ready: Promise<Ready> | null = null;

/**
 * Telegram only accepts A-Z a-z 0-9 _ - in a webhook secret, so whatever was configured is hashed into hex.
 * Without TELEGRAM_WEBHOOK_SECRET it is derived from the bot token, so the webhook works either way.
 */
const webhookSecret = (cfg: Config) =>
  createHash('sha256').update(`webhook:${cfg.TELEGRAM_WEBHOOK_SECRET || cfg.BOT_TOKEN}`).digest('hex');

const hostOf = (req: IncomingMessage) =>
  ((req.headers['x-forwarded-host'] as string) ?? req.headers.host ?? '').split(',')[0].trim();

async function ensureWebhook(app: App, host: string): Promise<string | null> {
  if (!host || host.startsWith('localhost')) return 'no public host';
  const url = `https://${host}/api/telegram`;
  try {
    const info = await app.bot.api.getWebhookInfo();
    if (info.url !== url) await app.bot.api.setWebhook(url, { secret_token: webhookSecret(app.ctx.cfg) });
    return null;
  } catch (e) {
    console.error('setWebhook failed', e);
    return String((e as Error).message ?? e);
  }
}

async function init(host: string): Promise<Ready> {
  const cfg = loadConfig();
  // The Mini App is served from this same deployment, so fall back to it when WEBAPP_URL is missing or not https
  if (!cfg.WEBAPP_URL.startsWith('https://') && host && !host.startsWith('localhost')) cfg.WEBAPP_URL = `https://${host}`;
  // Wallet proofs are signed for the domain the Mini App runs on, which is this deployment unless set explicitly
  if (!process.env.TON_PROOF_DOMAIN && host && !host.startsWith('localhost')) cfg.TON_PROOF_DOMAIN = host;
  const app = await createApp(cfg);
  // Referral links need the bot's username; ask Telegram for it when it was not set
  if (!process.env.BOT_USERNAME) {
    const me = await app.bot.api.getMe().catch(() => null);
    if (me?.username) cfg.BOT_USERNAME = me.username;
  }
  const api = buildApi(app.ctx);
  await api.ready();
  const webhookError = await ensureWebhook(app, host);
  const cb = webhookCallback(app.bot, 'http', { secretToken: webhookSecret(cfg) });
  return { app, api, webhookError, onUpdate: (req, res) => cb(req, res) as Promise<void> };
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body, null, 2));
}

/** What is set and what is broken, without revealing any secret value */
async function health(req: IncomingMessage, res: ServerResponse) {
  const env = process.env;
  const vars = ['BOT_TOKEN', 'BOT_USERNAME', 'DATABASE_URL', 'WEBAPP_URL', 'TON_PROOF_DOMAIN', 'TELEGRAM_WEBHOOK_SECRET', 'CRON_SECRET', 'CHANNEL_USERNAME', 'ADMIN_IDS', 'TREASURY_ADDRESS', 'TONAPI_KEY', 'JETTON_MASTER_ADDRESS'];
  const out: any = { host: hostOf(req), env: Object.fromEntries(vars.map((v) => [v, !!env[v]])) };
  if (env.WEBAPP_URL && !env.WEBAPP_URL.startsWith('https://')) out.warning = 'WEBAPP_URL must start with https://';
  try {
    ready ??= init(hostOf(req));
    const r = await ready;
    out.database = r.app.temporaryDb ? 'temporary (in memory, wiped on restart: set DATABASE_URL to keep data)' : 'ok';
    // Retry the webhook on every health check until it is set
    const err = await ensureWebhook(r.app, hostOf(req));
    r.webhookError = err;
    const me = await r.app.bot.api.getMe().catch((e) => ({ error: String(e.message ?? e) }));
    const info = await r.app.bot.api.getWebhookInfo().catch((e) => ({ error: String(e.message ?? e) }));
    out.bot = 'username' in me ? `@${me.username}` : me;
    out.webhook = 'url' in info
      ? {
          url: info.url || null,
          expected: `https://${hostOf(req)}/api/telegram`,
          pending_updates: info.pending_update_count,
          last_error: info.last_error_message ?? null,
          last_error_at: info.last_error_date ? new Date(info.last_error_date * 1000).toISOString() : null,
          set_error: err,
        }
      : info;
    out.ok = !!out.webhook?.url && out.webhook.url === out.webhook.expected && !out.webhook.last_error && 'username' in me;
    json(res, 200, out);
  } catch (e) {
    ready = null;
    out.ok = false;
    out.error = String((e as Error).message ?? e);
    json(res, 500, out);
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  // vercel.json rewrites /api/<path> to this function as ?__path=<path>
  const u = new URL(req.url ?? '/', 'http://x');
  const path = u.searchParams.get('__path');
  if (path !== null) {
    u.searchParams.delete('__path');
    const q = u.searchParams.toString();
    req.url = `/api/${path}${q ? `?${q}` : ''}`;
  }
  if (req.url === '/api/health' || req.url?.startsWith('/api/health?')) return health(req, res);
  try {
    ready ??= init(hostOf(req));
    const r = await ready;
    if (req.url?.startsWith('/api/telegram')) {
      // Only Telegram knows the secret; refuse anything else before touching the bot
      if (req.headers['x-telegram-bot-api-secret-token'] !== webhookSecret(r.app.ctx.cfg)) return json(res, 401, { error: 'bad secret' });
      return await r.onUpdate(req, res);
    }
    r.api.server.emit('request', req, res);
  } catch (e) {
    ready = null; // retry setup on the next request
    console.error(e);
    json(res, 500, { error: 'server_error', message: String((e as Error).message ?? e) });
  }
}
