import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCtx } from './helpers.js';
import { buildApi } from '../src/api.js';

test('api: rejects requests without Telegram auth; serves the app with it', async () => {
  const { ctx } = await makeCtx({ ALLOW_DEV_AUTH: 'true', NODE_ENV: 'test', ADMIN_IDS: '9' } as any);
  const app = buildApi(ctx);
  assert.equal((await app.inject({ url: '/api/me' })).statusCode, 401);
  const h = { authorization: 'dev 5' };
  const me = (await app.inject({ url: '/api/me', headers: h })).json();
  assert.equal(me.user.id, 5);
  assert.equal(me.mining.level, 1);
  assert.equal((await app.inject({ method: 'POST', url: '/api/mining/claim', headers: h })).statusCode, 200);
  const levels = (await app.inject({ url: '/api/levels?page=1', headers: h })).json();
  assert.equal(levels.rows.length, 20);
  assert.equal(levels.pages, 25);
  const w = await app.inject({ method: 'POST', url: '/api/withdraw', headers: h, payload: { amount: 500 } });
  assert.equal(w.statusCode, 400);
  assert.equal(w.json().error, 'no_wallet');
  assert.equal((await app.inject({ url: '/api/admin/suspicious', headers: h })).statusCode, 403);
  assert.equal((await app.inject({ url: '/api/admin/suspicious', headers: { authorization: 'dev 9' } })).statusCode, 200);
  for (const url of ['/api/tasks', '/api/friends', '/api/leaderboard', '/api/wheel', '/api/contest', '/api/nft', '/api/history'])
    assert.equal((await app.inject({ url, headers: h })).statusCode, 200, url);
  await app.close();
});

test('api: dev auth is off in production', async () => {
  const { ctx } = await makeCtx({ ALLOW_DEV_AUTH: 'true', NODE_ENV: 'production' } as any);
  const app = buildApi(ctx);
  assert.equal((await app.inject({ url: '/api/me', headers: { authorization: 'dev 5' } })).statusCode, 401);
  await app.close();
});
