'use strict';
/**
 * Rate limits on sign-in and password reset (fictional seeded data). All requests come from one network address,
 * like many students behind one campus network. LOGIN_IP_FAILURE_LIMIT is lowered to 12 here so that the limit
 * for that address is reached quickly.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { prepare, startApp, removeDir, server, PASSWORD } = require('../helpers');

const { dir } = prepare({ env: { LOGIN_IP_FAILURE_LIMIT: '12' } });
let app;
const resetLimits = () => server('core/auth').resetRateLimits();
const signIn = (username, password = PASSWORD) => app.client().post('/api/auth/login', { username, password });
const forgot = username => app.client().post('/api/auth/forgot', { username });

test.before(async () => { app = await startApp(); });
test.after(async () => { await app.stop(); removeDir(dir); });

test('successful sign-ins are not limited, so many people can sign in from one network address', async () => {
  resetLimits();
  for (let i = 1; i <= 16; i++) {
    const r = await signIn(['staff', 'teacher1', '260101', '260102'][i % 4]);
    assert.equal(r.status, 200, `sign-in ${i}: ${r.text}`);
  }
});

test('failed sign-ins are limited per network address and per account name', async () => {
  resetLimits();
  for (let i = 1; i <= 12; i++) assert.equal((await signIn(`nobody${i}`, 'Wrong-pass-1')).status, 401, `failure ${i}`);
  const blocked = await signIn('staff');
  assert.equal(blocked.status, 429, 'after 12 failures even the right password has to wait');
  assert.equal(blocked.body.error.code, 'RATE_LIMITED');
  assert.match(blocked.body.error.message, /from this network/);

  resetLimits();
  for (let i = 1; i <= 10; i++) assert.equal((await signIn('nobody', 'Wrong-pass-1')).status, 401, `failure ${i}`);
  const sameName = await signIn('nobody', 'Wrong-pass-1');
  assert.equal(sameName.status, 429);
  assert.match(sameName.body.error.message, /for this account/);
  assert.equal((await signIn('staff')).status, 200, 'other accounts on the same network still sign in');
});

test('password-reset requests have their own limit, which sign-ins do not use up', async () => {
  resetLimits();
  for (let i = 1; i <= 11; i++) assert.equal((await signIn('staff')).status, 200, `sign-in ${i}`);
  for (let i = 1; i <= 10; i++) assert.equal((await forgot('staff')).status, 200, `reset request ${i}`);
  const r = await forgot('staff');
  assert.equal(r.status, 429);
  assert.match(r.body.error.message, /Too many reset requests/);
});
