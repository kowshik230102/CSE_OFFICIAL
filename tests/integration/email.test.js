'use strict';
/**
 * E-mail over SMTP, against a minimal SMTP server stub on this machine (no mail leaves it): a password-reset
 * link is e-mailed and works once, and notifications are e-mailed to users who chose e-mail for a category.
 * Starts from an empty installation; the addresses use the reserved example.test domain.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('net');
const { prepare, startApp, removeDir, server } = require('../helpers');

/** Just enough SMTP for one client: no TLS, no AUTH. Collects envelope recipients and message data. */
function smtpStub() {
  const messages = [];
  const srv = net.createServer(sock => {
    sock.setEncoding('utf8');
    let buf = ''; let inData = false; let cur = null;
    const reply = s => sock.write(`${s}\r\n`);
    reply('220 stub ESMTP');
    sock.on('data', chunk => {
      buf += chunk;
      let i;
      while ((i = buf.indexOf('\r\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 2);
        if (inData) {
          if (line === '.') { inData = false; messages.push(cur); reply('250 OK queued'); } else cur.data += `${line.startsWith('..') ? line.slice(1) : line}\n`;
          continue;
        }
        const cmd = line.slice(0, 4).toUpperCase();
        if (cmd === 'EHLO' || cmd === 'HELO') reply('250 stub');
        else if (cmd === 'MAIL') { cur = { rcpt: [], data: '' }; reply('250 OK'); } else if (cmd === 'RCPT') { cur.rcpt.push(line); reply('250 OK'); } else if (cmd === 'DATA') { inData = true; reply('354 End data with <CR><LF>.<CR><LF>'); } else if (cmd === 'QUIT') { reply('221 Bye'); sock.end(); } else if (cmd === 'RSET' || cmd === 'NOOP') reply('250 OK');
        else reply('502 Not implemented');
      }
    });
    sock.on('error', () => {});
  });
  return new Promise(resolve => srv.listen(0, '127.0.0.1', () => resolve({
    port: srv.address().port, messages, close: () => new Promise(r => srv.close(r)),
  })));
}

const qp = s => Buffer.from(s.replace(/=\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString('utf8');
const words = s => s.replace(/\?=\s+=\?/g, '?==?').replace(/=\?UTF-8\?([QB])\?([^?]*)\?=/gi, (_, enc, t) => (enc.toUpperCase() === 'B'
  ? Buffer.from(t, 'base64').toString('utf8') : qp(t.replace(/_/g, ' '))));
function parse(msg) {
  const i = msg.data.indexOf('\n\n');
  const head = msg.data.slice(0, i).replace(/\n[ \t]+/g, ' ');
  const header = name => ((head.match(new RegExp(`^${name}:\\s*(.*)$`, 'im')) || [])[1] || '').trim();
  let body = msg.data.slice(i + 2);
  const cte = header('Content-Transfer-Encoding').toLowerCase();
  if (cte === 'quoted-printable') body = qp(body);
  else if (cte === 'base64') body = Buffer.from(body, 'base64').toString('utf8');
  return { rcpt: msg.rcpt.join(' '), subject: words(header('Subject')), body };
}

let smtp; let dir; let app; let admin;
test.before(async () => {
  smtp = await smtpStub();
  ({ dir } = prepare({ seed: false, env: { SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtp.port), SMTP_SECURE: 'false', SMTP_FROM: 'portal@example.test', APP_BASE_URL: 'https://portal.example.test' } }));
  app = await startApp();
  const boot = server('services/users').bootstrapAdmin();
  admin = app.client();
  await admin.login(boot.username, boot.temporaryPassword);
  assert.equal((await admin.post('/api/auth/change-password', { current: boot.temporaryPassword, next: 'Office-test-pass-91' })).status, 200);
  const made = await admin.post('/api/users', { role: 'STAFF', username: 'office.one', display_name: 'Office One', email: 'office.one@example.test' });
  assert.equal(made.status, 201, made.text);
});
test.after(async () => { if (app) await app.stop(); if (smtp) await smtp.close(); removeDir(dir); });

test('a password-reset link is e-mailed and works only once', async () => {
  const anon = app.client();
  const r = await anon.post('/api/auth/forgot', { username: 'office.one' });
  assert.equal(r.status, 200, r.text);
  assert.equal(smtp.messages.length, 1, 'one e-mail was sent');
  const m = parse(smtp.messages[0]);
  assert.match(m.rcpt, /office\.one@example\.test/);
  assert.match(m.subject, /Password reset/);
  const token = (m.body.match(/https:\/\/portal\.example\.test\/reset-password\?token=([A-Za-z0-9_-]+)/) || [])[1];
  assert.ok(token, `the link uses APP_BASE_URL: ${m.body}`);
  assert.notEqual(app.db.get('SELECT token_hash FROM password_reset_tokens').token_hash, token, 'only a hash of the token is stored');
  const leaked = app.db.get('SELECT COUNT(*) AS n FROM audit_logs WHERE summary LIKE ? OR after_json LIKE ? OR before_json LIKE ?', `%${token}%`, `%${token}%`, `%${token}%`).n;
  assert.equal(leaked, 0, 'the token never reaches the audit trail');

  assert.equal((await anon.post('/api/auth/reset', { token, password: 'Office-desk-2207' })).status, 200);
  assert.equal((await anon.post('/api/auth/reset', { token, password: 'Office-desk-2208' })).status, 400, 'the link works only once');
  const login = await app.client().login('office.one', 'Office-desk-2207');
  assert.equal(login.body.user.must_change_password, false);

  const unknown = await anon.post('/api/auth/forgot', { username: 'nobody' });
  assert.equal(unknown.status, 200);
  assert.equal(unknown.body.message, r.body.message, 'the answer does not reveal whether an account exists');
  assert.equal(smtp.messages.length, 1, 'no e-mail for an unknown account');
});

test('notifications are e-mailed to users who chose e-mail for a category', async () => {
  const staff = app.client();
  await staff.login('office.one', 'Office-desk-2207');
  const prefs = await staff.put('/api/notifications/prefs', { categories: [{ key: 'NOTICE', inApp: true, push: false, email: true }] });
  assert.equal(prefs.status, 200, prefs.text);
  const before = smtp.messages.length;
  const notice = await admin.post('/api/notices', { title: 'Office hours change', body: 'The office closes at 15:00 on Thursday.', category: 'DEPARTMENT', audience: 'STAFF' });
  assert.equal(notice.status, 201, notice.text);

  const result = await server('core/notify').processDeliveries();
  assert.equal(result.sent, 1, JSON.stringify(result));
  assert.equal(smtp.messages.length, before + 1);
  const m = parse(smtp.messages.at(-1));
  assert.match(m.rcpt, /office\.one@example\.test/);
  assert.equal(m.subject, '[CSE PUST] Office hours change');
  assert.ok(m.body.includes(`https://portal.example.test/notices/${notice.body.id}`), m.body);
  assert.deepEqual(app.db.get("SELECT status, attempts FROM notification_deliveries WHERE channel = 'EMAIL'"), { status: 'SENT', attempts: 1 });
});
