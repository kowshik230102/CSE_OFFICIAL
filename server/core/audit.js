'use strict';
/**
 * Append-only, tamper-evident audit trail.
 * Each entry stores a SHA-256 hash of its content chained to the previous entry's hash.
 * Database triggers reject UPDATE/DELETE on audit_logs, and there is no API to modify it.
 */
const crypto = require('crypto');
const { db } = require('./db');
const time = require('./time');

const SECRET_KEYS = /pass(word)?|token|secret|hash|csrf|cookie|authorization|p256dh|auth_key|private/i;
const GENESIS = '0'.repeat(64);

function redact(value, depth = 0) {
  if (value === null || value === undefined) return value;
  if (depth > 6) return '[depth]';
  if (Array.isArray(value)) return value.slice(0, 200).map(v => redact(v, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = SECRET_KEYS.test(k) ? '[REDACTED]' : redact(v, depth + 1);
    return out;
  }
  if (typeof value === 'string' && value.length > 4000) return value.slice(0, 4000) + '…';
  return value;
}

/** Return {before, after} containing only fields whose values changed. */
function diff(before = {}, after = {}, fields) {
  const keys = fields || [...new Set([...Object.keys(before || {}), ...Object.keys(after || {})])];
  const b = {}; const a = {};
  for (const k of keys) {
    const bv = before ? before[k] : undefined;
    const av = after ? after[k] : undefined;
    if (JSON.stringify(bv ?? null) !== JSON.stringify(av ?? null)) { b[k] = bv ?? null; a[k] = av ?? null; }
  }
  return { before: b, after: a, changed: Object.keys(a) };
}

function canonical(entry) {
  return JSON.stringify([entry.created_at, entry.actor_id, entry.actor_role, entry.module, entry.action,
    entry.record_type, entry.record_id, entry.record_label, entry.summary, entry.before_json, entry.after_json, entry.ip]);
}

/**
 * Record an audit event.
 * @param {object} e { actor|req, module, action, recordType, recordId, recordLabel, summary, before, after }
 */
function record(e) {
  const actor = e.actor || (e.req && e.req.user) || null;
  const entry = {
    created_at: time.iso(),
    actor_id: actor ? actor.id : null,
    actor_name: actor ? actor.display_name || actor.name || actor.username : (e.system ? 'System' : null),
    actor_role: actor ? actor.role : (e.system ? 'SYSTEM' : null),
    module: e.module,
    action: e.action,
    record_type: e.recordType || null,
    record_id: e.recordId != null ? String(e.recordId) : null,
    record_label: e.recordLabel || null,
    summary: e.summary || null,
    before_json: e.before === undefined ? null : JSON.stringify(redact(e.before)),
    after_json: e.after === undefined ? null : JSON.stringify(redact(e.after)),
    ip: e.req ? (e.req.ip || null) : (e.ip || null),
    user_agent: e.req ? String(e.req.headers['user-agent'] || '').slice(0, 300) : null,
  };
  const c = db();
  const write = c.transaction(() => {
    const prev = c.prepare('SELECT hash FROM audit_logs ORDER BY id DESC LIMIT 1').get();
    entry.prev_hash = prev ? prev.hash : GENESIS;
    entry.hash = crypto.createHash('sha256').update(entry.prev_hash + canonical(entry)).digest('hex');
    const keys = Object.keys(entry);
    c.prepare(`INSERT INTO audit_logs (${keys.join(',')}) VALUES (${keys.map(k => '@' + k).join(',')})`).run(entry);
  });
  write.immediate ? write.immediate() : write();
}

/** Verify the hash chain. Returns { ok, checked, brokenAt }. */
function verifyChain() {
  const rows = db().prepare('SELECT * FROM audit_logs ORDER BY id ASC').iterate();
  let prev = GENESIS; let checked = 0;
  for (const r of rows) {
    const expected = crypto.createHash('sha256').update(prev + canonical(r)).digest('hex');
    if (r.prev_hash !== prev || r.hash !== expected) return { ok: false, checked, brokenAt: r.id };
    prev = r.hash; checked++;
  }
  return { ok: true, checked, brokenAt: null };
}

module.exports = { record, diff, redact, verifyChain };
