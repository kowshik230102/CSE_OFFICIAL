'use strict';
/**
 * Disaster recovery from the server console, using the real scripts in separate processes on an empty
 * installation: restoring a backup file when the database is damaged
 * (npm run backup -- --restore=FILE --confirm=RESTORE) and resetting a locked-out Admin (npm run reset-admin).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const net = require('net');
const http = require('http');
const path = require('path');
const { execFile } = require('child_process');
const Database = require('better-sqlite3');
const { ROOT, prepare, startApp, removeDir } = require('../helpers');

const { dir } = prepare({ seed: false, env: { BACKUP_ENCRYPTION_KEY: 'recovery-test-key-0001', HOST: '127.0.0.1' } });
const DB = path.join(dir, 'academic.sqlite');
let idlePort; // a port nobody listens on, so the scripts see no running server
const freePort = () => new Promise(resolve => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
});
// Asynchronous on purpose: a synchronous spawn would block the fake server used below.
const run = (script, args = [], env = {}) => new Promise(resolve => {
  execFile(process.execPath, [path.join(ROOT, 'scripts', script), ...args], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, PORT: String(idlePort), ...env } },
    (err, stdout, stderr) => resolve({ status: err ? (typeof err.code === 'number' ? err.code : 1) : 0, stdout, stderr }));
});
const withDb = fn => { const c = new Database(DB); try { return fn(c); } finally { c.close(); } };

let backupName;
test.before(async () => {
  idlePort = await freePort();
  const setup = await run('setup.js');
  assert.equal(setup.status, 0, setup.stderr);
  const made = await run('backup.js');
  assert.equal(made.status, 0, made.stderr);
  backupName = (made.stdout.match(/Backup (backup-\S+\.cseb): VERIFIED/) || [])[1];
  assert.ok(backupName, `an encrypted, verified backup was made: ${made.stdout}`);
});
test.after(() => removeDir(dir));

test('a console restore needs --confirm=RESTORE and refuses while a server is running', async () => {
  const before = fs.readFileSync(DB);
  const unconfirmed = await run('backup.js', [`--restore=${backupName}`]);
  assert.equal(unconfirmed.status, 1);
  assert.match(unconfirmed.stderr, /--confirm=RESTORE/);

  const fake = http.createServer((req, res) => { res.setHeader('content-type', 'application/json'); res.end('{"ok":true}'); });
  await new Promise(resolve => fake.listen(0, '127.0.0.1', resolve));
  try {
    const busy = await run('backup.js', [`--restore=${backupName}`, '--confirm=RESTORE'], { PORT: String(fake.address().port) });
    assert.equal(busy.status, 1);
    assert.match(busy.stderr, /Stop it first/);
  } finally { await new Promise(resolve => fake.close(resolve)); }

  const missing = await run('backup.js', ['--restore=backup-does-not-exist.cseb', '--confirm=RESTORE']);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /not found/);
  assert.ok(fs.readFileSync(DB).equals(before), 'the database was not touched');
});

test('a damaged database is restored from the backup file, and the damaged data is kept aside', async () => {
  const damaged = Buffer.from('this is not a database '.repeat(300));
  fs.writeFileSync(DB, damaged);
  for (const s of ['-wal', '-shm']) fs.rmSync(DB + s, { force: true });

  const r = await run('backup.js', [`--restore=${backupName}`, '--confirm=RESTORE']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, new RegExp(`Restored ${backupName.replace(/\./g, '\\.')}`));
  const aside = fs.readdirSync(dir).filter(n => n.startsWith('pre-restore-'));
  assert.equal(aside.length, 1, 'one folder with the previous data');
  assert.ok(fs.readFileSync(path.join(dir, aside[0], 'academic.sqlite')).equals(damaged), 'the damaged file is kept, not deleted');

  withDb(c => {
    assert.equal(c.pragma('integrity_check', { simple: true }), 'ok');
    assert.equal(c.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'ADMIN'").get().n, 1);
    assert.ok(c.prepare("SELECT COUNT(*) AS n FROM syllabus_courses").get().n > 0, 'the master syllabus from setup is back');
    const history = c.prepare('SELECT * FROM restore_history').all();
    assert.equal(history.length, 1);
    assert.match(history[0].note, /server console/);
    const used = c.prepare('SELECT status FROM backups WHERE file_name = ?').get(backupName);
    assert.equal(used.status, 'CREATED', 'the backup the copy came from is no longer shown as running');
    const last = c.prepare('SELECT action, actor_role FROM audit_logs ORDER BY id DESC LIMIT 1').get();
    assert.deepEqual(last, { action: 'RESTORE', actor_role: 'SYSTEM' });
  });
});

test('reset-admin gives a locked-out Admin a temporary password that must be changed', async () => {
  const unknown = await run('reset-admin.js', ['--username=nobody']);
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /No Admin account/);

  withDb(c => c.prepare("UPDATE users SET failed_login_count = 5, locked_until = '2999-01-01T00:00:00.000Z' WHERE username = 'admin'").run());
  const r = await run('reset-admin.js', ['--username=admin']);
  assert.equal(r.status, 0, r.stderr);
  const temp = (r.stdout.match(/Temporary password:\s+(\S+)/) || [])[1];
  assert.ok(temp, 'the temporary password is printed once');

  const app = await startApp();
  try {
    const admin = app.client();
    const login = await admin.login('admin', temp);
    assert.equal(login.body.user.must_change_password, true, 'the account is unlocked and must change the password');
    assert.equal((await admin.get('/api/audit')).status, 403, 'nothing else works before the password is changed');
    assert.equal((await admin.post('/api/auth/change-password', { current: temp, next: 'Office-test-pass-93' })).status, 200);
    const reset = app.db.get("SELECT actor_role, summary FROM audit_logs WHERE action = 'PASSWORD_RESET' ORDER BY id DESC LIMIT 1");
    assert.equal(reset.actor_role, 'SYSTEM');
    assert.match(reset.summary, /server console/);
    assert.equal((await admin.get('/api/audit/verify')).body.ok, true, 'the audit chain verifies after the console restore and reset');
  } finally { await app.stop(); }
});
