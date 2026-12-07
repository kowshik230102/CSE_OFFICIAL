'use strict';
/**
 * Encrypted, verified backups with tested restore.
 *
 * Backup file format (.cseb):
 *   "CSEBK1" | 1 byte flags (1 = encrypted) | [12-byte IV | 16-byte GCM tag] | payload
 *   payload = gzip( u32 headerLength | header JSON | file blobs... )
 *   header = { createdAt, app, files: [{ path, size, sha256 }] } — path "db/academic.sqlite" or "uploads/<key>"
 * Encryption: AES-256-GCM with a key derived (scrypt) from BACKUP_ENCRYPTION_KEY. Without the key the
 * backup is stored unencrypted and the dashboard warns about it.
 * Verification: decrypt, decompress, check every SHA-256, then open the database copy and run
 * PRAGMA integrity_check. Restore always creates a PRE_RESTORE backup first.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const config = require('../config');
const time = require('../core/time');
const dbm = require('../core/db');
const audit = require('../core/audit');
const settings = require('../core/settings');
const { notify, audience } = require('../core/notify');
const { notFound, conflict, badRequest } = require('../core/errors');

const MAGIC = Buffer.from('CSEBK1');
const SALT = 'pust-cse-academic-portal-backup-v1';

function key() {
  if (!config.BACKUP_ENCRYPTION_KEY) return null;
  return crypto.scryptSync(config.BACKUP_ENCRYPTION_KEY, SALT, 32);
}

function walk(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, base, out);
    else out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
}

async function snapshotDb(target) {
  await dbm.db().backup(target); // consistent online copy (better-sqlite3 backup API)
}

function pack(entries) {
  const header = { createdAt: time.iso(), app: 'pust-cse-academic-portal', files: entries.map(e => ({ path: e.path, size: e.buf.length, sha256: crypto.createHash('sha256').update(e.buf).digest('hex') })) };
  const h = Buffer.from(JSON.stringify(header));
  const len = Buffer.alloc(4); len.writeUInt32BE(h.length);
  const gz = zlib.gzipSync(Buffer.concat([len, h, ...entries.map(e => e.buf)]), { level: 6 });
  const k = key();
  if (!k) return { data: Buffer.concat([MAGIC, Buffer.from([0]), gz]), encrypted: false, header };
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', k, iv);
  const enc = Buffer.concat([c.update(gz), c.final()]);
  return { data: Buffer.concat([MAGIC, Buffer.from([1]), iv, c.getAuthTag(), enc]), encrypted: true, header };
}

function unpack(buf) {
  if (!buf.subarray(0, 6).equals(MAGIC)) throw new Error('Not a portal backup file.');
  const encrypted = buf[6] === 1;
  let gz;
  if (encrypted) {
    const k = key();
    if (!k) throw new Error('This backup is encrypted; BACKUP_ENCRYPTION_KEY is not configured.');
    const iv = buf.subarray(7, 19); const tag = buf.subarray(19, 35);
    const d = crypto.createDecipheriv('aes-256-gcm', k, iv);
    d.setAuthTag(tag);
    try { gz = Buffer.concat([d.update(buf.subarray(35)), d.final()]); } catch { throw new Error('Decryption failed (wrong key or corrupted file).'); }
  } else gz = buf.subarray(7);
  const raw = zlib.gunzipSync(gz);
  const hl = raw.readUInt32BE(0);
  const header = JSON.parse(raw.subarray(4, 4 + hl).toString());
  let off = 4 + hl;
  const files = [];
  for (const f of header.files) {
    const b = raw.subarray(off, off + f.size); off += f.size;
    const sha = crypto.createHash('sha256').update(b).digest('hex');
    if (sha !== f.sha256) throw new Error(`Checksum mismatch for ${f.path}.`);
    files.push({ path: f.path, buf: b });
  }
  return { header, files, encrypted };
}

function backupPath(row) { return path.join(config.BACKUP_DIR, row.file_name); }

function checkDatabaseCopy(buf) {
  const tmp = path.join(os.tmpdir(), `cse-verify-${crypto.randomUUID()}.sqlite`);
  fs.writeFileSync(tmp, buf);
  try {
    const Database = require('better-sqlite3');
    const c = new Database(tmp, { readonly: true });
    try {
      const ic = c.pragma('integrity_check', { simple: true });
      const tables = c.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table'").get().n;
      const counts = {};
      for (const t of ['users', 'students', 'teachers', 'academic_sessions', 'audit_logs']) {
        try { counts[t] = c.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n; } catch { counts[t] = null; }
      }
      return { integrity: ic, tables, counts };
    } finally { c.close(); }
  } finally { fs.rmSync(tmp, { force: true }); }
}

/** Create a backup. kind: AUTO | MANUAL | PRE_RESTORE */
async function create({ kind = 'MANUAL', user = null } = {}) {
  fs.mkdirSync(config.BACKUP_DIR, { recursive: true });
  const id = crypto.randomUUID();
  const stamp = time.iso().replace(/[:.]/g, '-');
  const fileName = `backup-${stamp}-${kind.toLowerCase()}.cseb`;
  dbm.run("INSERT INTO backups (id, kind, file_name, status, encrypted, created_by, created_at) VALUES (?, ?, ?, 'RUNNING', ?, ?, ?)", id, kind, fileName, key() ? 1 : 0, user ? user.id : null, time.iso());
  const tmpDb = path.join(os.tmpdir(), `cse-snap-${id}.sqlite`);
  try {
    await snapshotDb(tmpDb);
    const entries = [{ path: 'db/academic.sqlite', buf: fs.readFileSync(tmpDb) }];
    if (settings.get('backup').includeUploads) {
      for (const rel of walk(config.UPLOAD_DIR)) entries.push({ path: `uploads/${rel}`, buf: fs.readFileSync(path.join(config.UPLOAD_DIR, rel)) });
    }
    const packed = pack(entries);
    fs.writeFileSync(path.join(config.BACKUP_DIR, fileName), packed.data, { mode: 0o600 });
    dbm.run("UPDATE backups SET status = 'CREATED', size_bytes = ?, sha256 = ?, file_count = ? WHERE id = ?",
      packed.data.length, crypto.createHash('sha256').update(packed.data).digest('hex'), entries.length, id);
    const v = verify(id, { silent: true });
    audit.record({ actor: user, system: !user, module: 'Backup & Recovery', action: 'BACKUP', recordType: 'backup', recordId: id, recordLabel: fileName,
      summary: `${kind} backup created (${entries.length} files, ${(packed.data.length / 1048576).toFixed(2)} MB, ${packed.encrypted ? 'encrypted' : 'NOT encrypted'}); verification ${v.ok ? 'passed' : 'FAILED'}` });
    if (kind !== 'PRE_RESTORE') prune();
    return get(id);
  } catch (e) {
    dbm.run("UPDATE backups SET status = 'FAILED', error = ? WHERE id = ?", String(e.message).slice(0, 500), id);
    notify(audience.admins(), { category: 'SYSTEM', priority: 'CRITICAL', title: 'Backup failed', body: e.message, link: '/admin/backups', dedupeKey: `backupfail:${id}` });
    throw e;
  } finally { fs.rmSync(tmpDb, { force: true }); }
}

function get(id) {
  const b = dbm.get('SELECT b.*, u.display_name AS created_by_name FROM backups b LEFT JOIN users u ON u.id = b.created_by WHERE b.id = ?', id);
  if (!b) throw notFound('Backup');
  return b;
}

function list() {
  return dbm.all('SELECT b.*, u.display_name AS created_by_name FROM backups b LEFT JOIN users u ON u.id = b.created_by ORDER BY b.created_at DESC LIMIT 200')
    .map(b => ({ ...b, exists: b.status !== 'DELETED' && fs.existsSync(backupPath(b)) }));
}

function verify(id, { silent = false, user = null } = {}) {
  const b = get(id);
  try {
    const buf = fs.readFileSync(backupPath(b));
    if (b.sha256 && crypto.createHash('sha256').update(buf).digest('hex') !== b.sha256) throw new Error('The backup file was modified or corrupted (file checksum mismatch).');
    const { files } = unpack(buf);
    const dbFile = files.find(f => f.path === 'db/academic.sqlite');
    if (!dbFile) throw new Error('The backup does not contain the database.');
    const check = checkDatabaseCopy(dbFile.buf);
    if (check.integrity !== 'ok') throw new Error(`Database integrity check failed: ${check.integrity}`);
    dbm.run("UPDATE backups SET status = 'VERIFIED', verified_at = ?, error = NULL WHERE id = ?", time.iso(), id);
    if (!silent) audit.record({ actor: user, system: !user, module: 'Backup & Recovery', action: 'VERIFY', recordType: 'backup', recordId: id, recordLabel: b.file_name, summary: 'Backup verified (checksums and database integrity OK)' });
    return { ok: true, files: files.length, ...check };
  } catch (e) {
    dbm.run("UPDATE backups SET status = 'FAILED', error = ? WHERE id = ?", String(e.message).slice(0, 500), id);
    if (!silent) audit.record({ actor: user, system: !user, module: 'Backup & Recovery', action: 'VERIFY', recordType: 'backup', recordId: id, recordLabel: b.file_name, summary: `Backup verification FAILED: ${e.message}` });
    return { ok: false, error: e.message };
  }
}

/** Periodic restore test: restore the newest backup into a temporary location and check it. */
function restoreTest({ user = null } = {}) {
  const b = dbm.get("SELECT * FROM backups WHERE status IN ('CREATED','VERIFIED') ORDER BY created_at DESC LIMIT 1");
  if (!b) return { ok: false, error: 'No backup available to test.' };
  const tmpDir = path.join(os.tmpdir(), `cse-restore-test-${crypto.randomUUID()}`);
  let result;
  try {
    const { files } = unpack(fs.readFileSync(backupPath(b)));
    fs.mkdirSync(tmpDir, { recursive: true });
    for (const f of files) {
      const target = path.join(tmpDir, f.path);
      if (!path.resolve(target).startsWith(path.resolve(tmpDir))) throw new Error('Unsafe path in backup.');
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, f.buf);
    }
    const check = checkDatabaseCopy(fs.readFileSync(path.join(tmpDir, 'db', 'academic.sqlite')));
    result = { ok: check.integrity === 'ok', files: files.length, ...check };
  } catch (e) { result = { ok: false, error: e.message }; }
  finally { fs.rmSync(tmpDir, { recursive: true, force: true }); }
  dbm.run('UPDATE backups SET restore_tested_at = ?, restore_test_result = ? WHERE id = ?', time.iso(), JSON.stringify(result), b.id);
  audit.record({ actor: user, system: !user, module: 'Backup & Recovery', action: 'RESTORE_TEST', recordType: 'backup', recordId: b.id, recordLabel: b.file_name,
    summary: `Restore test ${result.ok ? 'passed' : 'FAILED'}${result.error ? `: ${result.error}` : ''}` });
  if (!result.ok) notify(audience.admins(), { category: 'SYSTEM', priority: 'CRITICAL', title: 'Backup restore test failed', body: result.error || 'Integrity check failed', link: '/admin/backups', dedupeKey: `rtest:${b.id}:${time.today()}` });
  return result;
}

/** Full restore (database + uploaded files). A PRE_RESTORE backup is created first. */
async function restore(id, user, { confirmText } = {}) {
  if (confirmText !== 'RESTORE') throw badRequest('Type RESTORE to confirm. The current data will be replaced by the backup.');
  const b = get(id);
  const buf = fs.readFileSync(backupPath(b));
  const { files } = unpack(buf);
  const dbFile = files.find(f => f.path === 'db/academic.sqlite');
  if (!dbFile) throw conflict('The backup does not contain the database.');
  const check = checkDatabaseCopy(dbFile.buf);
  if (check.integrity !== 'ok') throw conflict(`The backup database failed its integrity check: ${check.integrity}`);
  const pre = await create({ kind: 'PRE_RESTORE', user });
  const actorSnapshot = { id: user.id, display_name: user.display_name, role: user.role, username: user.username };
  const restoreId = crypto.randomUUID();
  // Swap the database file.
  dbm.close();
  for (const suffix of ['', '-wal', '-shm']) fs.rmSync(config.DB_PATH + suffix, { force: true });
  fs.writeFileSync(config.DB_PATH, dbFile.buf);
  // Replace uploads when the backup contains them.
  const uploadFiles = files.filter(f => f.path.startsWith('uploads/'));
  if (uploadFiles.length) {
    const staging = `${config.UPLOAD_DIR}.restore-${Date.now()}`;
    for (const f of uploadFiles) {
      const target = path.join(staging, f.path.slice('uploads/'.length));
      if (!path.resolve(target).startsWith(path.resolve(staging))) continue;
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, f.buf);
    }
    const old = `${config.UPLOAD_DIR}.old-${Date.now()}`;
    if (fs.existsSync(config.UPLOAD_DIR)) fs.renameSync(config.UPLOAD_DIR, old);
    fs.renameSync(staging, config.UPLOAD_DIR);
    fs.rmSync(old, { recursive: true, force: true });
  }
  dbm.open();
  settings.clearCache();
  // Record the restore in the restored database (its history continues from the backup point).
  const nowIso = time.iso();
  dbm.run(`INSERT OR IGNORE INTO backups (id, kind, file_name, size_bytes, sha256, encrypted, file_count, status, created_by, created_at)
           VALUES (?, 'PRE_RESTORE', ?, ?, ?, ?, ?, 'CREATED', NULL, ?)`, pre.id, pre.file_name, pre.size_bytes, pre.sha256, pre.encrypted, pre.file_count, pre.created_at);
  rescan();
  dbm.run('INSERT INTO restore_history (id, backup_id, pre_restore_backup_id, status, performed_by, performed_at, note) VALUES (?, ?, ?, ?, ?, ?, ?)',
    restoreId, id, pre.id, 'SUCCESS', actorSnapshot.id, nowIso, `Restored ${b.file_name} (${files.length} files)`);
  audit.record({ actor: actorSnapshot, module: 'Backup & Recovery', action: 'RESTORE', recordType: 'backup', recordId: id, recordLabel: b.file_name,
    summary: `Restored backup ${b.file_name}; pre-restore backup ${pre.file_name} was created first` });
  return { ok: true, restoredFrom: b.file_name, preRestoreBackup: pre.file_name };
}

/**
 * Disaster recovery from the server console (npm run backup -- --restore=FILE --confirm=RESTORE), with the
 * server stopped. Works even when the current database is damaged or missing, so it cannot rely on a
 * PRE_RESTORE backup (that needs a working database). Instead the current database files and uploads are
 * moved, never deleted, into DATA_DIR/pre-restore-<time>/. `file` is a path or a file name in BACKUP_DIR.
 */
function restoreOffline(file, { confirmText } = {}) {
  if (confirmText !== 'RESTORE') throw badRequest('Add --confirm=RESTORE. The current data will be replaced by the backup.');
  const src = [path.resolve(String(file || '')), path.join(config.BACKUP_DIR, path.basename(String(file || '')))].find(p => file && fs.existsSync(p) && fs.statSync(p).isFile());
  if (!src) throw notFound(`Backup file not found: ${file}`);
  const name = path.basename(src);
  const { files } = unpack(fs.readFileSync(src));
  const dbFile = files.find(f => f.path === 'db/academic.sqlite');
  if (!dbFile) throw conflict('The backup does not contain the database.');
  const check = checkDatabaseCopy(dbFile.buf);
  if (check.integrity !== 'ok') throw conflict(`The backup database failed its integrity check: ${check.integrity}`);

  dbm.close();
  const aside = path.join(config.DATA_DIR, `pre-restore-${time.iso().replace(/[:.]/g, '-')}`);
  fs.mkdirSync(aside, { recursive: true });
  // Stage the uploads first, so that a failure here leaves the current data untouched.
  const uploadFiles = files.filter(f => f.path.startsWith('uploads/'));
  const staging = `${config.UPLOAD_DIR}.restore-${Date.now()}`;
  for (const f of uploadFiles) {
    const target = path.join(staging, f.path.slice('uploads/'.length));
    if (!path.resolve(target).startsWith(path.resolve(staging))) continue;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, f.buf);
  }
  const moved = [];
  try {
    for (const suffix of ['', '-wal', '-shm']) {
      const from = config.DB_PATH + suffix;
      const to = path.join(aside, path.basename(config.DB_PATH) + suffix);
      if (fs.existsSync(from)) { fs.renameSync(from, to); moved.push([from, to]); }
    }
  } catch (e) {
    for (const [from, to] of moved.reverse()) { try { fs.renameSync(to, from); } catch { /* stays in the pre-restore folder */ } }
    fs.rmSync(staging, { recursive: true, force: true });
    throw conflict(`The current database could not be moved (${e.code || e.message}). Stop the server and try again.`);
  }
  fs.mkdirSync(path.dirname(config.DB_PATH), { recursive: true });
  fs.writeFileSync(config.DB_PATH, dbFile.buf);
  if (uploadFiles.length) {
    if (fs.existsSync(config.UPLOAD_DIR)) fs.renameSync(config.UPLOAD_DIR, path.join(aside, 'uploads'));
    fs.renameSync(staging, config.UPLOAD_DIR);
  }

  dbm.open();
  settings.clearCache();
  rescan();
  const row = dbm.get('SELECT id FROM backups WHERE file_name = ?', name);
  dbm.run('INSERT INTO restore_history (id, backup_id, pre_restore_backup_id, status, performed_by, performed_at, note) VALUES (?, ?, NULL, ?, NULL, ?, ?)',
    crypto.randomUUID(), row ? row.id : name, 'SUCCESS', time.iso(), `Restored ${name} (${files.length} files) from the server console; previous data moved to ${path.basename(aside)}`);
  audit.record({ system: true, module: 'Backup & Recovery', action: 'RESTORE', recordType: 'backup', recordId: row ? row.id : null, recordLabel: name,
    summary: `Restored backup ${name} from the server console; the previous data was moved to ${path.basename(aside)}` });
  return { ok: true, restoredFrom: name, files: files.length, previousData: aside, counts: check.counts };
}

function remove(id, user) {
  const b = get(id);
  fs.rmSync(backupPath(b), { force: true });
  dbm.run("UPDATE backups SET status = 'DELETED' WHERE id = ?", id);
  audit.record({ actor: user, module: 'Backup & Recovery', action: 'DELETE', recordType: 'backup', recordId: id, recordLabel: b.file_name, summary: 'Deleted backup file' });
  return { ok: true };
}

/** Keep the newest N automatic/manual backups (pre-restore backups are kept). */
function prune() {
  const keep = settings.get('backup').retainCount;
  const rows = dbm.all("SELECT * FROM backups WHERE kind IN ('AUTO','MANUAL') AND status IN ('CREATED','VERIFIED','FAILED') ORDER BY created_at DESC");
  for (const b of rows.slice(keep)) {
    fs.rmSync(backupPath(b), { force: true });
    dbm.run("UPDATE backups SET status = 'DELETED' WHERE id = ?", b.id);
  }
}

/**
 * Called right after a restore: register backup files present in the backup folder but unknown to the
 * restored database, and settle rows that were still RUNNING when that database copy was taken (the
 * backup a database copy belongs to is always RUNNING inside it).
 */
function rescan() {
  if (!fs.existsSync(config.BACKUP_DIR)) return 0;
  for (const b of dbm.all("SELECT id, file_name FROM backups WHERE status = 'RUNNING'")) {
    const p = path.join(config.BACKUP_DIR, b.file_name);
    if (!fs.existsSync(p)) { dbm.run("UPDATE backups SET status = 'FAILED', error = ? WHERE id = ?", 'File not found after restore', b.id); continue; }
    const buf = fs.readFileSync(p);
    dbm.run("UPDATE backups SET status = 'CREATED', size_bytes = ?, sha256 = ? WHERE id = ?", buf.length, crypto.createHash('sha256').update(buf).digest('hex'), b.id);
  }
  const known = new Set(dbm.all('SELECT file_name FROM backups').map(r => r.file_name));
  let added = 0;
  for (const name of fs.readdirSync(config.BACKUP_DIR).filter(n => /^backup-.+\.cseb$/.test(n) && !known.has(n))) {
    const buf = fs.readFileSync(path.join(config.BACKUP_DIR, name));
    const kind = /-pre_restore\.cseb$/.test(name) ? 'PRE_RESTORE' : /-auto\.cseb$/.test(name) ? 'AUTO' : 'MANUAL';
    dbm.run("INSERT INTO backups (id, kind, file_name, size_bytes, sha256, encrypted, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'CREATED', ?)",
      crypto.randomUUID(), kind, name, buf.length, crypto.createHash('sha256').update(buf).digest('hex'), buf[6] === 1 ? 1 : 0, fs.statSync(path.join(config.BACKUP_DIR, name)).mtime.toISOString());
    added++;
  }
  return added;
}

function history() {
  return dbm.all('SELECT r.*, u.display_name AS performed_by_name FROM restore_history r LEFT JOIN users u ON u.id = r.performed_by ORDER BY r.performed_at DESC');
}

function status() {
  const last = dbm.get("SELECT * FROM backups WHERE status IN ('CREATED','VERIFIED') ORDER BY created_at DESC LIMIT 1");
  const lastTest = dbm.get('SELECT restore_tested_at, restore_test_result, file_name FROM backups WHERE restore_tested_at IS NOT NULL ORDER BY restore_tested_at DESC LIMIT 1');
  return {
    encryptionConfigured: !!key(), directory: config.BACKUP_DIR, settings: settings.get('backup'), last,
    lastRestoreTest: lastTest ? { at: lastTest.restore_tested_at, file: lastTest.file_name, result: JSON.parse(lastTest.restore_test_result || '{}') } : null,
  };
}

module.exports = { create, get, list, verify, restoreTest, restore, restoreOffline, remove, prune, rescan, history, status, pack, unpack };
