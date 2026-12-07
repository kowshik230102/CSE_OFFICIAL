'use strict';
/**
 * Centralised notification service: role/session-validated recipients, per-user
 * category/channel preferences, quiet hours (critical notices always delivered),
 * duplicate prevention (dedupe keys), in-app storage, real-time push via SSE, and a
 * background delivery queue for Web Push and e-mail with retries.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const config = require('../config');
const time = require('./time');
const { db, all, get, run } = require('./db');
const events = require('./events');

const CATEGORIES = {
  CLASS: 'Class Updates',
  ROUTINE: 'Routine Updates',
  ACADEMIC: 'Academic Updates',
  ATTENDANCE: 'Attendance',
  ASSESSMENT: 'Assessment',
  RESOURCES: 'Course Resources',
  DISCUSSION: 'Discussions & Replies',
  NOTICE: 'Department Notices',
  SYSTEM: 'System Alerts',
};

// ---------------------------------------------------------------- recipients
const audience = {
  admins: () => all("SELECT id FROM users WHERE role = 'ADMIN' AND status = 'ACTIVE'").map(r => r.id),
  staff: () => all("SELECT id FROM users WHERE role = 'STAFF' AND status = 'ACTIVE'").map(r => r.id),
  allTeachers: () => all("SELECT id FROM users WHERE role = 'TEACHER' AND status = 'ACTIVE'").map(r => r.id),
  everyone: () => all("SELECT id FROM users WHERE status = 'ACTIVE'").map(r => r.id),
  /** Student accounts of a session. */
  sessionStudents: sessionId => all(`SELECT u.id FROM users u JOIN students s ON s.id = u.student_id
      WHERE s.session_id = ? AND u.status = 'ACTIVE' AND s.status = 'ACTIVE'`, sessionId).map(r => r.id),
  semesterStudents: semesterId => all(`SELECT u.id FROM users u JOIN students s ON s.id = u.student_id
      JOIN semesters se ON se.session_id = s.session_id WHERE se.id = ? AND u.status = 'ACTIVE' AND s.status = 'ACTIVE'`, semesterId).map(r => r.id),
  /** Students enrolled in a course offering. */
  offeringStudents: offeringId => all(`SELECT u.id FROM enrollments e JOIN users u ON u.student_id = e.student_id
      WHERE e.offering_id = ? AND e.status = 'ACTIVE' AND u.status = 'ACTIVE'`, offeringId).map(r => r.id),
  offeringTeachers: offeringId => all(`SELECT u.id FROM course_assignments a JOIN users u ON u.teacher_id = a.teacher_id
      WHERE a.offering_id = ? AND a.is_active = 1 AND u.status = 'ACTIVE'`, offeringId).map(r => r.id),
  teacherUser: teacherId => (get("SELECT id FROM users WHERE teacher_id = ? AND status = 'ACTIVE'", teacherId) || {}).id,
};

// ---------------------------------------------------------------- preferences
function prefsFor(userId, category) {
  const p = get('SELECT in_app, push, email FROM notification_prefs WHERE user_id = ? AND category = ?', userId, category);
  return p ? { inApp: !!p.in_app, push: !!p.push, email: !!p.email } : { inApp: true, push: true, email: false };
}

function inQuietHours(user, d = time.now()) {
  if (!user.quiet_hours_start || !user.quiet_hours_end) return false;
  const t = time.toMinutes(time.local(d).time);
  const s = time.toMinutes(user.quiet_hours_start); const e = time.toMinutes(user.quiet_hours_end);
  return s <= e ? (t >= s && t < e) : (t >= s || t < e);
}
function quietHoursEnd(user, d = time.now()) {
  const loc = time.local(d);
  let date = loc.date;
  if (time.toMinutes(loc.time) >= time.toMinutes(user.quiet_hours_end)) date = time.addDays(date, 1);
  return time.zoned(date, user.quiet_hours_end).toISOString();
}

/**
 * Create notifications for users.
 * @returns number of notifications created (duplicates are ignored)
 */
function notify(userIds, n) {
  const ids = [...new Set((userIds || []).filter(Boolean))];
  if (!ids.length) return 0;
  if (!CATEGORIES[n.category]) throw new Error('Unknown notification category ' + n.category);
  const critical = n.priority === 'CRITICAL';
  const nowIso = time.iso();
  let created = 0;
  const emailOn = !!config.SMTP.host;
  const users = all(`SELECT id, email, status, quiet_hours_start, quiet_hours_end FROM users WHERE id IN (${ids.map(() => '?').join(',')})`, ...ids);
  db().transaction(() => {
    for (const u of users) {
      if (u.status !== 'ACTIVE') continue;
      const pref = prefsFor(u.id, n.category);
      if (!pref.inApp && !critical) continue;
      const id = crypto.randomUUID();
      const r = run(`INSERT OR IGNORE INTO notifications (id, user_id, category, title, body, link, priority, source_type, source_id, dedupe_key, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, u.id, n.category, String(n.title).slice(0, 200), n.body ? String(n.body).slice(0, 2000) : null, n.link || null,
      critical ? 'CRITICAL' : 'NORMAL', n.sourceType || null, n.sourceId || null, n.dedupeKey || null, nowIso);
      if (!r.changes) continue;
      created++;
      const deferTo = !critical && inQuietHours(u) ? quietHoursEnd(u) : nowIso;
      const hasPush = get('SELECT 1 FROM push_subscriptions WHERE user_id = ? LIMIT 1', u.id);
      if (pref.push || critical) {
        run(`INSERT INTO notification_deliveries (id, notification_id, channel, status, next_attempt_at, created_at) VALUES (?, ?, 'PUSH', ?, ?, ?)`,
          crypto.randomUUID(), id, hasPush ? 'PENDING' : 'SKIPPED', deferTo, nowIso);
      }
      if ((pref.email || (critical && n.emailCritical)) && emailOn && u.email) {
        run(`INSERT INTO notification_deliveries (id, notification_id, channel, status, next_attempt_at, created_at) VALUES (?, ?, 'EMAIL', 'PENDING', ?, ?)`,
          crypto.randomUUID(), id, deferTo, nowIso);
      }
      events.sendToUsers([u.id], 'notification', { id, category: n.category, title: n.title, body: n.body, link: n.link, priority: critical ? 'CRITICAL' : 'NORMAL' });
    }
  })();
  return created;
}

// ---------------------------------------------------------------- delivery queue
let webpush = null;
let vapid = null;
function vapidKeys() {
  if (vapid) return vapid;
  if (config.VAPID.publicKey && config.VAPID.privateKey) { vapid = { publicKey: config.VAPID.publicKey, privateKey: config.VAPID.privateKey }; return vapid; }
  const file = path.join(config.DATA_DIR, 'vapid.json');
  try { vapid = JSON.parse(fs.readFileSync(file, 'utf8')); return vapid; } catch { /* generate */ }
  webpush = webpush || require('web-push');
  vapid = webpush.generateVAPIDKeys();
  fs.mkdirSync(config.DATA_DIR, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(vapid), { mode: 0o600 });
  return vapid;
}

let mailer = null;
function getMailer() {
  if (!config.SMTP.host) return null;
  if (!mailer) {
    mailer = require('nodemailer').createTransport({
      host: config.SMTP.host, port: config.SMTP.port, secure: config.SMTP.secure,
      auth: config.SMTP.user ? { user: config.SMTP.user, pass: config.SMTP.pass } : undefined,
    });
  }
  return mailer;
}

async function sendEmail(to, subject, text) {
  const m = getMailer();
  if (!m) throw new Error('E-mail is not configured (SMTP_HOST missing).');
  await m.sendMail({ from: config.SMTP.from || config.SMTP.user, to, subject, text });
}

const BACKOFF_MIN = [1, 5, 30, 120, 360];
async function processDeliveries(limit = 50) {
  const due = all(`SELECT d.*, n.user_id, n.title, n.body, n.link, n.category, u.email FROM notification_deliveries d
                   JOIN notifications n ON n.id = d.notification_id JOIN users u ON u.id = n.user_id
                   WHERE d.status = 'PENDING' AND d.next_attempt_at <= ? ORDER BY d.next_attempt_at LIMIT ?`, time.iso(), limit);
  let sent = 0; let failed = 0;
  for (const d of due) {
    try {
      if (d.channel === 'PUSH') {
        const subs = all('SELECT * FROM push_subscriptions WHERE user_id = ?', d.user_id);
        if (!subs.length) { run("UPDATE notification_deliveries SET status = 'SKIPPED', last_error = 'No push subscription' WHERE id = ?", d.id); continue; }
        webpush = webpush || require('web-push');
        const keys = vapidKeys();
        webpush.setVapidDetails(config.VAPID.subject, keys.publicKey, keys.privateKey);
        let okCount = 0; let lastErr = null;
        for (const s of subs) {
          try {
            await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
              JSON.stringify({ title: d.title, body: d.body || '', link: d.link || '/', category: d.category }), { TTL: 3600 });
            okCount++;
            run('UPDATE push_subscriptions SET last_success_at = ?, failure_count = 0 WHERE id = ?', time.iso(), s.id);
          } catch (e) {
            lastErr = e;
            if (e.statusCode === 404 || e.statusCode === 410) run('DELETE FROM push_subscriptions WHERE id = ?', s.id);
            else run('UPDATE push_subscriptions SET failure_count = failure_count + 1 WHERE id = ?', s.id);
          }
        }
        if (!okCount) throw lastErr || new Error('Push delivery failed');
      } else {
        await sendEmail(d.email, `[CSE PUST] ${d.title}`, `${d.body || ''}\n\nOpen: ${config.APP_BASE_URL}${d.link || '/'}`);
      }
      run("UPDATE notification_deliveries SET status = 'SENT', sent_at = ?, attempts = attempts + 1, last_error = NULL WHERE id = ?", time.iso(), d.id);
      sent++;
    } catch (e) {
      const attempts = d.attempts + 1;
      const final = attempts >= BACKOFF_MIN.length;
      const next = new Date(time.now().getTime() + BACKOFF_MIN[Math.min(attempts - 1, BACKOFF_MIN.length - 1)] * 60e3).toISOString();
      run('UPDATE notification_deliveries SET status = ?, attempts = ?, next_attempt_at = ?, last_error = ? WHERE id = ?',
        final ? 'FAILED' : 'PENDING', attempts, next, String(e && e.message || e).slice(0, 500), d.id);
      failed++;
    }
  }
  return { processed: due.length, sent, failed };
}

module.exports = { CATEGORIES, audience, notify, prefsFor, processDeliveries, vapidKeys, sendEmail, inQuietHours };
