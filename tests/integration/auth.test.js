'use strict';
/** Sign-in, sessions, CSRF protection, lockout, temporary passwords and audit integrity (fictional seeded data). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { prepare, startApp, removeDir, server, PASSWORD } = require('../helpers');

const { dir, seedOutput } = prepare();
let app;
test.before(async () => { app = await startApp(); });
test.after(async () => { await app.stop(); removeDir(dir); });

const resetLimits = () => server('core/auth').resetRateLimits();

test('the fictional test data was created without skipped steps', () => {
  assert.match(seedOutput, /Demo accounts/);
  assert.doesNotMatch(seedOutput, /were skipped/);
});

test('nothing is available without signing in', async () => {
  const c = app.client();
  assert.equal((await c.get('/api/health')).status, 200);
  const me = await c.get('/api/auth/me');
  assert.equal(me.status, 401);
  assert.equal(me.body.error.code, 'UNAUTHORIZED');
  for (const url of ['/api/students', '/api/home', '/api/rooms', '/api/audit', '/api/backups', '/api/teachers']) {
    assert.equal((await c.get(url)).status, 401, url);
  }
});

test('sign-in sets an httpOnly session cookie and a separate CSRF token', async () => {
  const c = app.client();
  const r = await c.login('admin');
  const sid = r.setCookie.find(x => x.startsWith('sid='));
  assert.match(sid, /HttpOnly/i);
  assert.match(sid, /SameSite=Lax/i);
  const csrf = r.setCookie.find(x => x.startsWith('csrf='));
  assert.doesNotMatch(csrf, /HttpOnly/i, 'the web app must be able to read the CSRF cookie');
  assert.equal(r.body.user.username, 'admin');
  assert.equal(r.body.user.password_hash, undefined, 'password hashes never leave the server');
  // Only a hash of the session token is stored.
  const token = c.cookies.get('sid');
  assert.ok(app.db.get('SELECT 1 FROM auth_sessions WHERE token_hash = ?', server('core/auth').sha256(token)));
  assert.equal(app.db.get('SELECT 1 FROM auth_sessions WHERE token_hash = ?', token), undefined);
  const me = await c.get('/api/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.body.user.role, 'ADMIN');
});

test('changes are refused without the CSRF token', async () => {
  const c = app.client();
  await c.login('admin');
  const body = { title: 'CSRF test notice', body: 'Created by the automated tests.', category: 'DEPARTMENT', audience: 'ALL' };
  assert.equal((await c.post('/api/notices', body, { csrf: false })).status, 403);
  assert.equal((await c.post('/api/notices', body, { csrf: false, headers: { 'x-csrf-token': 'forged' } })).status, 403);
  assert.equal(app.db.get("SELECT COUNT(*) AS n FROM notices WHERE title = 'CSRF test notice'").n, 0);
  assert.equal((await c.post('/api/notices', body)).status, 201);
});

test('wrong passwords lock the account; attempted passwords are never logged', async () => {
  resetLimits();
  const c = app.client();
  const guess = 'Wrong-guess-735';
  for (let i = 0; i < 5; i++) {
    const r = await c.post('/api/auth/login', { username: 'teacher6', password: `${guess}${i}` });
    assert.equal(r.status, 401);
    assert.equal(r.body.error.code, 'LOGIN_FAILED');
  }
  const locked = await c.post('/api/auth/login', { username: 'teacher6', password: PASSWORD });
  assert.equal(locked.status, 423, 'locked even with the right password');
  const unknown = await c.post('/api/auth/login', { username: 'no-such-user', password: 'Whatever-1' });
  assert.equal(unknown.status, 401);
  assert.equal(unknown.body.error.message, 'Incorrect username or password.', 'unknown users get the same answer');

  for (const table of ['audit_logs', 'login_attempts', 'notifications']) {
    const dump = JSON.stringify(app.db.all(`SELECT * FROM ${table}`));
    assert.ok(!dump.includes(guess), `${table} must not contain attempted passwords`);
    assert.ok(!dump.includes(PASSWORD), `${table} must not contain passwords`);
  }

  const admin = app.client();
  await admin.login('admin');
  const t6 = app.db.get("SELECT id FROM users WHERE username = 'teacher6'");
  assert.equal((await admin.post(`/api/users/${t6.id}/unlock`, {})).status, 200);
  await app.client().login('teacher6');
});

test('a temporary password must be changed before anything else', async () => {
  const admin = app.client();
  await admin.login('admin');
  const created = await admin.post('/api/users', { role: 'STAFF', username: 'office2', display_name: 'Test Office Staff' });
  assert.equal(created.status, 201);
  const temp = created.body.temporaryPassword;
  assert.ok(temp && temp.length >= 8);
  assert.ok(!JSON.stringify(app.db.all('SELECT * FROM audit_logs')).includes(temp), 'the temporary password is not in the audit trail');
  assert.ok(!JSON.stringify(app.db.get("SELECT * FROM users WHERE username = 'office2'")).includes(temp), 'only a hash is stored');

  const u = app.client();
  await u.login('office2', temp);
  const blocked = await u.get('/api/home');
  assert.equal(blocked.status, 403);
  assert.match(blocked.body.error.message, /temporary password/);
  assert.equal((await u.post('/api/auth/change-password', { current: temp, next: 'short' })).status, 400);
  assert.equal((await u.post('/api/auth/change-password', { current: 'wrong', next: 'New-office-pass-77' })).status, 400);
  assert.equal((await u.post('/api/auth/change-password', { current: temp, next: 'New-office-pass-77' })).status, 200);
  assert.equal((await u.get('/api/home')).status, 200);
  resetLimits();
  assert.equal((await app.client().post('/api/auth/login', { username: 'office2', password: temp })).status, 401, 'the temporary password stops working');
});

test('signing out ends the session on the server', async () => {
  const c = app.client();
  await c.login('staff');
  const sid = c.cookies.get('sid');
  assert.equal((await c.post('/api/auth/logout', {})).status, 200);
  assert.equal(c.cookies.has('sid'), false);
  const replay = app.client();
  replay.cookies.set('sid', sid);
  assert.equal((await replay.get('/api/auth/me')).status, 401, 'an old cookie cannot be reused');
});

test('suspending an account signs it out and blocks sign-in', async () => {
  const admin = app.client();
  await admin.login('admin');
  const student = app.client();
  await student.login('250112');
  const u = app.db.get("SELECT id FROM users WHERE username = '250112'");
  assert.equal((await admin.post(`/api/users/${u.id}/status`, { status: 'SUSPENDED' })).status, 200);
  assert.equal((await student.get('/api/auth/me')).status, 401);
  resetLimits();
  assert.equal((await app.client().post('/api/auth/login', { username: '250112', password: PASSWORD })).status, 401);
  const self = app.db.get("SELECT id FROM users WHERE username = 'admin'");
  assert.equal((await admin.post(`/api/users/${self.id}/status`, { status: 'SUSPENDED' })).status, 403, 'Admins cannot suspend themselves');
  assert.equal((await admin.post(`/api/users/${u.id}/status`, { status: 'ACTIVE' })).status, 200);
  await app.client().login('250112');
});

test('the audit trail is append-only and its hash chain verifies', async () => {
  const admin = app.client();
  await admin.login('admin');
  const v = await admin.get('/api/audit/verify');
  assert.equal(v.status, 200);
  assert.equal(v.body.ok, true);
  assert.ok(v.body.checked > 10);
  assert.throws(() => app.db.run("UPDATE audit_logs SET summary = 'tampered' WHERE id = 1"));
  assert.throws(() => app.db.run('DELETE FROM audit_logs WHERE id = 1'));
  const first = app.db.get('SELECT id FROM audit_logs ORDER BY id LIMIT 1');
  for (const [method, url] of [['PUT', `/api/audit/${first.id}`], ['PATCH', `/api/audit/${first.id}`], ['DELETE', `/api/audit/${first.id}`], ['POST', '/api/audit']]) {
    assert.equal((await admin.request(method, url, { body: { summary: 'tampered' } })).status, 404, `${method} ${url}: no way to change the audit trail`);
  }
  const list = await admin.get('/api/audit?module=Authentication');
  assert.equal(list.status, 200);
  const student = app.client();
  await student.login('260101');
  assert.equal((await student.get('/api/audit')).status, 403);
  assert.equal((await student.get('/api/audit/verify')).status, 403);
});
