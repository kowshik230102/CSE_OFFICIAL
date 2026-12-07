'use strict';
/**
 * Command-line backup tools.
 *   npm run backup                 create + verify a backup (server may be running)
 *   npm run backup -- --verify=ID  verify an existing backup
 *   npm run backup -- --test       restore-test the newest backup
 *   npm run backup -- --list       list backups
 *   npm run backup -- --restore=FILE --confirm=RESTORE
 *                                  disaster recovery with the SERVER STOPPED: replace the database and
 *                                  uploads by a backup file (a path, or a file name in the backup folder).
 *                                  Works even if the current database is damaged. The current data is
 *                                  moved to <DATA_DIR>/pre-restore-<time>/, never deleted.
 */
const args = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=') || true]; }));

/** True when a portal server answers on the configured port (restoring under a running server would corrupt data). */
async function serverRunning(config) {
  const host = ['0.0.0.0', '::', ''].includes(config.HOST) ? '127.0.0.1' : config.HOST;
  try {
    const r = await fetch(`http://${host.includes(':') ? `[${host}]` : host}:${config.PORT}/api/health`, { signal: AbortSignal.timeout(2000) });
    return r.ok;
  } catch { return false; }
}

(async () => {
  const db = require('../server/core/db');
  const config = require('../server/config');
  const backup = require('../server/services/backup');
  if (args.restore) {
    if (await serverRunning(config)) throw new Error(`A portal server is answering on port ${config.PORT}. Stop it first, then run the restore again.`);
    const r = backup.restoreOffline(String(args.restore), { confirmText: args.confirm === true ? '' : String(args.confirm || '') });
    console.log(`Restored ${r.restoredFrom} (${r.files} files).`);
    console.log(`Records in the restored database: ${Object.entries(r.counts).map(([k, v]) => `${k} ${v ?? '-'}`).join(', ')}.`);
    console.log(`The previous database and uploads were moved to: ${r.previousData}`);
    console.log('Delete that folder yourself once the restored data has been checked. Then start the server.');
    db.close();
    return;
  }
  db.open();
  if (args.list) {
    for (const b of backup.list()) console.log(`${b.created_at}  ${b.status.padEnd(8)} ${b.kind.padEnd(11)} ${b.encrypted ? 'enc' : 'PLAIN'}  ${(b.size_bytes / 1048576 || 0).toFixed(2)} MB  ${b.id}  ${b.file_name}`);
  } else if (args.verify) {
    console.log(backup.verify(String(args.verify)));
  } else if (args.test) {
    console.log(backup.restoreTest({}));
  } else {
    const b = await backup.create({ kind: 'MANUAL' });
    console.log(`Backup ${b.file_name}: ${b.status} (${b.file_count} files, ${(b.size_bytes / 1048576).toFixed(2)} MB, ${b.encrypted ? 'encrypted' : 'NOT encrypted — set BACKUP_ENCRYPTION_KEY'})`);
  }
  db.close();
})().catch(e => { console.error(e.message); process.exit(1); });
