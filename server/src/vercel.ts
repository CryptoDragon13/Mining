/**
 * Vercel entry: one serverless function serves the API (Fastify) and Telegram's webhook.
 * Nothing runs between requests; daily work comes from Vercel Cron (/api/cron/daily).
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { webhookCallback } from 'grammy';
import { loadConfig } from './config.js';
import { createApp } from './app.js';
import { buildApi } from './api.js';

type Ready = { api: ReturnType<typeof buildApi>; onUpdate: (req: IncomingMessage, res: ServerResponse) => Promise<void> };
let ready: Promise<Ready> | null = null;

async function init(host: string): Promise<Ready> {
  const cfg = loadConfig();
  const { ctx, bot } = await createApp(cfg);
  const api = buildApi(ctx);
  await api.ready();
  // Point Telegram at this deployment once per cold start, if it isn't already
  if (cfg.TELEGRAM_WEBHOOK_SECRET && host) {
    const url = `https://${host}/api/telegram`;
    const info = await bot.api.getWebhookInfo().catch(() => null);
    if (info && info.url !== url)
      await bot.api.setWebhook(url, { secret_token: cfg.TELEGRAM_WEBHOOK_SECRET }).catch((e) => console.error('setWebhook', e));
  }
  const cb = webhookCallback(bot, 'http', { secretToken: cfg.TELEGRAM_WEBHOOK_SECRET || undefined });
  return { api, onUpdate: (req, res) => cb(req, res) as Promise<void> };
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
  const host = (req.headers['x-forwarded-host'] as string) ?? req.headers.host ?? '';
  try {
    ready ??= init(host);
    const r = await ready;
    if (req.url?.startsWith('/api/telegram')) {
      // Only Telegram knows the secret; refuse anything else before touching the bot
      const secret = loadConfig().TELEGRAM_WEBHOOK_SECRET;
      if (!secret || req.headers['x-telegram-bot-api-secret-token'] !== secret) {
        res.statusCode = 401;
        return res.end();
      }
      return await r.onUpdate(req, res);
    }
    r.api.server.emit('request', req, res);
  } catch (e) {
    ready = null; // retry setup on the next request
    console.error(e);
    res.statusCode = 500;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ error: 'server_error', message: String((e as Error).message ?? e) }));
  }
}
