'use strict';
/**
 * Database access. All modules call db() instead of holding a connection so that an
 * Admin restore can swap the underlying SQLite file safely.
 */
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const config = require('../config');

let conn = null;
const MIGRATIONS_DIR = path.join(__dirname, '..', 'db', 'migrations');

function migrate(c) {
  c.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)');
  const applied = new Set(c.prepare('SELECT version FROM schema_migrations').all().map(r => r.version));
  const files = fs.readdirSync(MIGRATIONS_DIR).filter(f => /^\d+_.+\.sql$/.test(f)).sort();
  for (const file of files) {
    const version = parseInt(file, 10);
    if (applied.has(version)) continue;
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    c.transaction(() => {
      c.exec(sql);
      c.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)').run(version, file, new Date().toISOString());
    })();
  }
}

function open(file = config.DB_PATH) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const c = new Database(file);
  c.pragma('journal_mode = WAL');
  c.pragma('foreign_keys = ON');
  c.pragma('busy_timeout = 5000');
  c.pragma('synchronous = NORMAL');
  migrate(c);
  conn = c;
  return c;
}

function db() {
  if (!conn) open();
  return conn;
}

function close() {
  if (conn) {
    try { conn.pragma('wal_checkpoint(TRUNCATE)'); } catch { /* ignore */ }
    conn.close();
    conn = null;
  }
}

/** Run fn inside a transaction (nested calls become savepoints). */
function tx(fn) {
  return db().transaction(fn)();
}

const all = (sql, ...p) => db().prepare(sql).all(...p);
const get = (sql, ...p) => db().prepare(sql).get(...p);
const run = (sql, ...p) => db().prepare(sql).run(...p);

/** Insert a row from an object. */
function insert(table, row) {
  const keys = Object.keys(row);
  const sql = `INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(k => '@' + k).join(',')})`;
  return db().prepare(sql).run(normalize(row));
}

/** Update a row by id with optimistic concurrency when expectedVersion is given. */
function update(table, id, changes, expectedVersion) {
  const keys = Object.keys(changes);
  if (!keys.length) return { changes: 0 };
  const sets = keys.map(k => `${k} = @${k}`);
  let where = 'id = @__id';
  const params = { ...normalize(changes), __id: id };
  if (expectedVersion !== undefined && expectedVersion !== null) {
    sets.push('version = version + 1');
    where += ' AND version = @__ver';
    params.__ver = expectedVersion;
  }
  return db().prepare(`UPDATE ${table} SET ${sets.join(', ')} WHERE ${where}`).run(params);
}

function normalize(row) {
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    if (v === undefined) out[k] = null;
    else if (typeof v === 'boolean') out[k] = v ? 1 : 0;
    else if (v !== null && typeof v === 'object' && !(v instanceof Buffer)) out[k] = JSON.stringify(v);
    else out[k] = v;
  }
  return out;
}

module.exports = { db, open, close, tx, all, get, run, insert, update, migrate };
