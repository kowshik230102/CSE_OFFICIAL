'use strict';
/**
 * Notification Center for the signed-in user: list/filter, unread counts, mark read, clear
 * (clearing hides the notification only; academic records are never touched), preferences,
 * quiet hours and Web Push subscriptions.
 */
const crypto = require('crypto');
const time = require('../core/time');
const { db, all, get, run } = require('../core/db');
const audit = require('../core/audit');
const { CATEGORIES, vapidKeys } = require('../core/notify');
const config = require('../config');
const { badRequest } = require('../core/errors');

function list(user, { unread = false, category, page = 1, pageSize = 30 } = {}) {
  const where = ['user_id = ?', 'cleared_at IS NULL']; const p = [user.id];
  if (unread) where.push('read_at IS NULL');
  if (category && CATEGORIES[category]) { where.push('category = ?'); p.push(category); }
  const size = Math.min(Math.max(Number(pageSize) || 30, 1), 100);
  const pg = Math.max(Number(page) || 1, 1);
  const total = get(`SELECT COUNT(*) AS n FROM notifications WHERE ${where.join(' AND ')}`, ...p).n;
  const items = all(`SELECT n.*, (SELECT GROUP_CONCAT(channel || ':' || status) FROM notification_deliveries d WHERE d.notification_id = n.id) AS delivery
                     FROM notifications n WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT ? OFFSET ?`, ...p, size, (pg - 1) * size);
  // Listing marks items as seen (not read).
  const unseen = items.filter(i => !i.seen_at).map(i => i.id);
  if (unseen.length) run(`UPDATE notifications SET seen_at = ? WHERE id IN (${unseen.map(() => '?').join(',')})`, time.iso(), ...unseen);
  // A teacher who has seen a class reminder has "seen" it even without responding.
  if (user.role === 'TEACHER') {
    const classes = require('./classes');
    const ids = new Set(items.filter(x => x.source_type === 'class_instance' && x.category === 'CLASS').map(x => x.source_id));
    for (const id of ids) {
      const ci = get('SELECT teacher_id, seen_at FROM class_instances WHERE id = ?', id);
      if (ci && !ci.seen_at && ci.teacher_id === user.teacher_id) { try { classes.markSeen(id, user); } catch { /* not the owner */ } }
    }
  }
  return { items, total, page: pg, pageSize: size, counts: counts(user) };
}

function counts(user) {
  const rows = all('SELECT category, COUNT(*) AS n FROM notifications WHERE user_id = ? AND cleared_at IS NULL AND read_at IS NULL GROUP BY category', user.id);
  const byCategory = Object.fromEntries(rows.map(r => [r.category, r.n]));
  return { unread: rows.reduce((s, r) => s + r.n, 0), byCategory };
}

function markRead(user, ids) {
  if (!Array.isArray(ids) || !ids.length) throw badRequest('Nothing selected.');
  const nowIso = time.iso();
  run(`UPDATE notifications SET read_at = COALESCE(read_at, ?), seen_at = COALESCE(seen_at, ?) WHERE user_id = ? AND id IN (${ids.map(() => '?').join(',')})`, nowIso, nowIso, user.id, ...ids);
  return counts(user);
}

function markAllRead(user, category) {
  const nowIso = time.iso();
  run(`UPDATE notifications SET read_at = ?, seen_at = COALESCE(seen_at, ?) WHERE user_id = ? AND read_at IS NULL AND cleared_at IS NULL ${category ? 'AND category = ?' : ''}`,
    nowIso, nowIso, user.id, ...(category ? [category] : []));
  return counts(user);
}

function clear(user, ids) {
  const nowIso = time.iso();
  if (ids === 'ALL') run('UPDATE notifications SET cleared_at = ?, read_at = COALESCE(read_at, ?) WHERE user_id = ? AND cleared_at IS NULL', nowIso, nowIso, user.id);
  else {
    if (!Array.isArray(ids) || !ids.length) throw badRequest('Nothing selected.');
    run(`UPDATE notifications SET cleared_at = ?, read_at = COALESCE(read_at, ?) WHERE user_id = ? AND id IN (${ids.map(() => '?').join(',')})`, nowIso, nowIso, user.id, ...ids);
  }
  return counts(user);
}

function prefs(user) {
  const rows = all('SELECT * FROM notification_prefs WHERE user_id = ?', user.id);
  const map = Object.fromEntries(rows.map(r => [r.category, r]));
  const u = get('SELECT quiet_hours_start, quiet_hours_end FROM users WHERE id = ?', user.id);
  return {
    categories: Object.entries(CATEGORIES).map(([key, label]) => ({
      key, label, inApp: map[key] ? !!map[key].in_app : true, push: map[key] ? !!map[key].push : true, email: map[key] ? !!map[key].email : false,
    })),
    quietHours: { start: u.quiet_hours_start, end: u.quiet_hours_end },
    emailAvailable: !!config.SMTP.host,
    pushPublicKey: vapidKeys().publicKey,
    pushSubscriptions: get('SELECT COUNT(*) AS n FROM push_subscriptions WHERE user_id = ?', user.id).n,
    note: 'Critical class reminders and mandatory system/academic notices are always delivered, even during quiet hours or when a category is turned off.',
  };
}

function setPrefs(user, { categories, quietHours }) {
  const before = prefs(user);
  db().transaction(() => {
    for (const c of categories || []) {
      if (!CATEGORIES[c.key]) continue;
      run(`INSERT INTO notification_prefs (user_id, category, in_app, push, email) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(user_id, category) DO UPDATE SET in_app = excluded.in_app, push = excluded.push, email = excluded.email`,
      user.id, c.key, c.inApp === false ? 0 : 1, c.push === false ? 0 : 1, c.email ? 1 : 0);
    }
    if (quietHours !== undefined) {
      const s = quietHours && quietHours.start; const e = quietHours && quietHours.end;
      if ((s && !time.isValidTime(s)) || (e && !time.isValidTime(e)) || (!!s !== !!e)) throw badRequest('Quiet hours need both a valid start and end time (HH:MM), or neither.');
      run('UPDATE users SET quiet_hours_start = ?, quiet_hours_end = ?, updated_at = ? WHERE id = ?', s || null, e || null, time.iso(), user.id);
    }
  })();
  const after = prefs(user);
  audit.record({ actor: user, module: 'Notifications', action: 'PREFERENCES', recordType: 'user', recordId: user.id, recordLabel: user.username,
    summary: 'Changed notification preferences', before: { categories: before.categories, quietHours: before.quietHours }, after: { categories: after.categories, quietHours: after.quietHours } });
  return after;
}

function subscribePush(user, sub, userAgent) {
  if (!sub || typeof sub.endpoint !== 'string' || !/^https:\/\//.test(sub.endpoint) || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) throw badRequest('Invalid push subscription.');
  run(`INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, user_agent, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent, failure_count = 0`,
  crypto.randomUUID(), user.id, sub.endpoint, sub.keys.p256dh, sub.keys.auth, String(userAgent || '').slice(0, 300), time.iso());
  return { ok: true };
}

function unsubscribePush(user, endpoint) {
  run('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?', user.id, String(endpoint || ''));
  return { ok: true };
}

module.exports = { list, counts, markRead, markAllRead, clear, prefs, setPrefs, subscribePush, unsubscribePush };
