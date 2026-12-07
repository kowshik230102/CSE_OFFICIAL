'use strict';
/**
 * Backups: encrypted at rest, checksummed, verified, restore-tested, Admin-only, and a restore always
 * keeps a pre-restore copy (fictional seeded data; a random throw-away encryption key per run).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { prepare, startApp, removeDir, server } = require('../helpers');

const { dir } = prepare({ env: { BACKUP_ENCRYPTION_KEY: crypto.randomBytes(24).toString('hex') } });
let app;
const clients = {};
const as = async username => {
  if (!clients[username]) { clients[username] = app.client(); await clients[username].login(username); }
  return clients[username];
};
const cse1101 = () => app.db.get(`SELECT o.id FROM course_offerings o JOIN semesters s ON s.id = o.semester_id JOIN academic_sessions a ON a.id = s.session_id
  WHERE o.course_code = 'CSE 1101' AND a.name = '2025-2026' AND s.status = 'RUNNING'`).id;
async function upload(title, content) {
  const form = new FormData();
  form.append('title', title);
  form.append('category', 'LECTURE_NOTE');
  form.append('file', new Blob([content], { type: 'text/plain' }), `${title.replace(/\W+/g, '-')}.txt`);
  const r = await (await as('teacher1')).request('POST', `/api/courses/${cse1101()}/resources`, { form });
  assert.equal(r.status, 201, r.text);
  return r.body.id;
}

let backupRow;
const BEFORE = 'Kept by the backup (automated test file)';
const AFTER = 'Uploaded after the backup (automated test file)';
let keptResource;

test.before(async () => { app = await startApp(); });
test.after(async () => { await app.stop(); removeDir(dir); });

test('a backup is encrypted, checksummed and verified', async () => {
  keptResource = await upload('Kept lecture', BEFORE);
  const admin = await as('admin');
  const r = await admin.post('/api/backups', {});
  assert.equal(r.status, 201, r.text);
  backupRow = r.body;
  assert.equal(backupRow.encrypted, 1);
  assert.equal(backupRow.status, 'VERIFIED');
  assert.match(backupRow.sha256, /^[0-9a-f]{64}$/);

  const buf = fs.readFileSync(path.join(server('config').BACKUP_DIR, backupRow.file_name));
  assert.equal(buf.subarray(0, 6).toString(), 'CSEBK1');
  assert.equal(buf[6], 1, 'encrypted flag');
  for (const plain of ['SQLite format 3', 'Demo Teacher Alpha', BEFORE]) assert.ok(!buf.includes(plain), `"${plain}" must not be readable in the file`);

  const status = (await admin.get('/api/backups')).body.status;
  assert.equal(status.encryptionConfigured, true);
  assert.equal(status.last.id, backupRow.id);
});

test('a modified backup file is detected', () => {
  const backup = server('services/backup');
  const buf = Buffer.from(fs.readFileSync(path.join(server('config').BACKUP_DIR, backupRow.file_name)));
  buf[buf.length - 1] ^= 0xff;
  assert.throws(() => backup.unpack(buf), /Decryption failed/);
  assert.doesNotThrow(() => backup.unpack(fs.readFileSync(path.join(server('config').BACKUP_DIR, backupRow.file_name))));
});

test('the restore test opens the newest backup in a temporary place and checks it', async () => {
  const r = await (await as('admin')).post('/api/backups/restore-test', {});
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true, JSON.stringify(r.body));
  assert.equal(r.body.integrity, 'ok');
  assert.ok(r.body.counts.users > 0 && r.body.counts.students > 0);
  assert.ok(r.body.files >= 2, 'database and uploaded files');
});

test('only the Admin can list, download or restore backups', async () => {
  for (const u of ['teacher1', 'staff', '260101']) {
    const c = await as(u);
    assert.equal((await c.get('/api/backups')).status, 403, u);
    assert.equal((await c.get(`/api/backups/${backupRow.id}/download`)).status, 403, u);
    assert.equal((await c.post(`/api/backups/${backupRow.id}/restore`, { confirm: 'RESTORE' })).status, 403, u);
  }
  const admin = await as('admin');
  const d = await admin.get(`/api/backups/${backupRow.id}/download`);
  assert.equal(d.status, 200);
  assert.equal(d.buf.subarray(0, 6).toString(), 'CSEBK1');
  assert.ok(app.db.get("SELECT 1 FROM audit_logs WHERE module = 'Backup & Recovery' AND action = 'DOWNLOAD' AND record_id = ?", backupRow.id), 'downloads are audited');
});

test('a restore needs the typed confirmation, keeps a pre-restore copy and brings back files', async () => {
  const admin = await as('admin');
  const later = await admin.post('/api/notices', { title: 'Notice written after the backup', body: 'Automated test.', category: 'DEPARTMENT', audience: 'ALL' });
  assert.equal(later.status, 201);
  const laterResource = await upload('Later lecture', AFTER);
  const laterKey = app.db.get('SELECT f.storage_key FROM resources r JOIN files f ON f.id = r.file_id WHERE r.id = ?', laterResource).storage_key;

  const refused = await admin.post(`/api/backups/${backupRow.id}/restore`, { confirm: 'restore' });
  assert.equal(refused.status, 400);
  assert.equal(app.db.get("SELECT COUNT(*) AS n FROM notices WHERE title = 'Notice written after the backup'").n, 1, 'nothing changed without the confirmation');

  const r = await admin.post(`/api/backups/${backupRow.id}/restore`, { confirm: 'RESTORE' });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.ok, true);
  assert.match(r.body.preRestoreBackup, /pre_restore\.cseb$/);

  assert.equal(app.db.get("SELECT COUNT(*) AS n FROM notices WHERE title = 'Notice written after the backup'").n, 0, 'data is back at the backup point');
  assert.equal(app.db.get('SELECT 1 FROM resources WHERE id = ?', laterResource), undefined);
  assert.ok(!fs.existsSync(path.join(server('config').UPLOAD_DIR, laterKey)), 'files uploaded after the backup are gone as well');

  const pre = app.db.get("SELECT * FROM backups WHERE kind = 'PRE_RESTORE' AND file_name = ?", r.body.preRestoreBackup);
  assert.ok(pre, 'the pre-restore backup is listed in the restored database');
  assert.ok(fs.existsSync(path.join(server('config').BACKUP_DIR, pre.file_name)));
  const hist = app.db.get('SELECT * FROM restore_history WHERE backup_id = ?', backupRow.id);
  assert.equal(hist.status, 'SUCCESS');
  assert.equal(hist.pre_restore_backup_id, pre.id);

  const student = await as('260104');
  const kept = await student.get(`/api/resources/${keptResource}/download`);
  assert.equal(kept.status, 200, 'files from before the backup are restored');
  assert.equal(kept.text, BEFORE);

  const verify = await admin.get('/api/audit/verify');
  assert.equal(verify.body.ok, true, 'the audit chain still verifies after a restore');
  assert.ok(app.db.get("SELECT 1 FROM audit_logs WHERE module = 'Backup & Recovery' AND action = 'RESTORE' AND record_id = ?", backupRow.id));
});
