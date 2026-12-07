'use strict';
/** Server entry point: database, base data, background jobs, HTTP server. */
const fs = require('fs');
const path = require('path');
const config = require('./config');
const time = require('./core/time');
const db = require('./core/db');
const jobs = require('./core/jobs');
const settings = require('./core/settings');
const { createApp } = require('./app');
const { ensureBaseData } = require('./bootstrap');

function registerJobs() {
  const academic = require('./services/academic');
  const classes = require('./services/classes');
  const routine = require('./services/routine');
  const notify = require('./core/notify');
  const teacherSync = require('./services/teacherSync');
  const backup = require('./services/backup');

  jobs.register('semester-lifecycle', { interval: 60e3, description: 'Re-evaluates semester status from Asia/Dhaka dates (recovers missed runs)', fn: () => academic.lifecycleTick() });
  jobs.register('class-reminders', { interval: 30e3, description: 'Sends class reminders to teachers (5 min before, repeats every 15 min)', fn: () => classes.reminderTick() });
  jobs.register('notification-delivery', { interval: 20e3, description: 'Delivers queued Web Push and e-mail notifications with retries', fn: () => notify.processDeliveries() });
  jobs.register('class-instances', { interval: 6 * 3600e3, description: 'Keeps dated class instances in line with the published routine', fn: () => routine.regenerateAll() });
  jobs.register('teacher-sync', {
    interval: () => settings.get('teacherSync').intervalHours * 3600e3,
    description: 'Checks the official website for CSE teacher changes (Admin approval required)',
    fn: async () => {
      if (!settings.get('teacherSync').enabled) return { skipped: 'disabled in settings' };
      if (config.DISABLE_TEACHER_SYNC_NETWORK) return { skipped: 'network access disabled (DISABLE_TEACHER_SYNC_NETWORK)' };
      return teacherSync.runSync({});
    },
  });
  jobs.register('backup', {
    interval: () => settings.get('backup').intervalHours * 3600e3,
    description: 'Creates an encrypted, verified backup',
    fn: async () => (settings.get('backup').enabled ? backup.create({ kind: 'AUTO' }).then(b => ({ id: b.id, status: b.status })) : { skipped: 'disabled in settings' }),
  });
  jobs.register('backup-restore-test', {
    interval: () => settings.get('backup').restoreTestIntervalDays * 864e5,
    description: 'Restores the newest backup into a temporary location and checks it',
    fn: () => backup.restoreTest({}),
  });
  jobs.register('cleanup', {
    interval: 24 * 3600e3, description: 'Removes expired sessions, old login attempts and temporary files',
    fn: () => {
      const nowIso = time.iso();
      const old = new Date(time.now().getTime() - 180 * 864e5).toISOString();
      const a = db.run('DELETE FROM auth_sessions WHERE expires_at < ? OR (revoked_at IS NOT NULL AND revoked_at < ?)', nowIso, old).changes;
      const b = db.run('DELETE FROM login_attempts WHERE created_at < ?', old).changes;
      const c = db.run('DELETE FROM password_reset_tokens WHERE expires_at < ?', nowIso).changes;
      let t = 0;
      if (fs.existsSync(config.TMP_DIR)) for (const f of fs.readdirSync(config.TMP_DIR)) { fs.rmSync(path.join(config.TMP_DIR, f), { recursive: true, force: true }); t++; }
      return { sessions: a, loginAttempts: b, resetTokens: c, tmp: t };
    },
  });
}

async function main() {
  db.open();
  const base = await ensureBaseData();
  if (base.syllabusSeeded) console.log('[setup] Official master syllabus imported and published.');
  if (!db.get("SELECT 1 FROM users WHERE role = 'ADMIN'")) console.warn('[setup] No Admin account exists yet. Run "npm run setup" to create the first Admin account.');
  registerJobs();
  if (!config.DISABLE_SCHEDULER) jobs.start();
  const app = createApp();
  const server = app.listen(config.PORT, config.HOST, () => {
    console.log(`CSE Academic Portal listening on http://${config.HOST === '0.0.0.0' ? 'localhost' : config.HOST}:${config.PORT} (${config.NODE_ENV}, time zone ${time.TZ})`);
    if (!config.BACKUP_ENCRYPTION_KEY) console.warn('[security] BACKUP_ENCRYPTION_KEY is not set: backups will NOT be encrypted.');
    if (config.isProd && !config.COOKIE_SECURE) console.warn('[security] COOKIE_SECURE is off in production. Serve the site over HTTPS and enable it.');
  });
  server.requestTimeout = 10 * 60e3; // large uploads / restores
  const shutdown = sig => {
    console.log(`[server] ${sig} received, shutting down…`);
    jobs.stop();
    server.close(() => { db.close(); process.exit(0); });
    setTimeout(() => { db.close(); process.exit(0); }, 8000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (require.main === module) {
  main().catch(e => { console.error('[fatal]', e); process.exit(1); });
}

module.exports = { main, registerJobs };
