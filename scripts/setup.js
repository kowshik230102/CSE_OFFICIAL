'use strict';
/**
 * First-time setup:
 *   - creates the database (migrations), the CSE department row and imports the official master syllabus;
 *   - creates the first Admin account and prints its temporary password ONCE (it must be changed at first sign-in).
 * Usage: npm run setup [-- --admin-username=admin --admin-name="System Administrator" --admin-email=you@example.com]
 */
const args = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => {
  const [k, ...v] = a.slice(2).split('=');
  return [k, v.join('=') || true];
}));

(async () => {
  const db = require('../server/core/db');
  const config = require('../server/config');
  db.open();
  const { ensureBaseData } = require('../server/bootstrap');
  const base = await ensureBaseData();
  console.log(`Database: ${config.DB_PATH}`);
  console.log(base.syllabusSeeded ? 'Official master syllabus imported and published.' : 'Master syllabus already present.');
  const users = require('../server/services/users');
  const admin = users.bootstrapAdmin({ username: args['admin-username'] || 'admin', display_name: args['admin-name'] || 'System Administrator', email: args['admin-email'] || null });
  if (admin) {
    console.log('\nFirst Admin account created.');
    console.log(`  Username:           ${admin.username}`);
    console.log(`  Temporary password: ${admin.temporaryPassword}`);
    console.log('  You must change this password at the first sign-in. It is not stored anywhere in plain text.\n');
  } else {
    console.log('An Admin account already exists (no new account created).');
  }
  console.log('Next steps:');
  console.log('  1. Start the server: npm start   (or npm run dev during development)');
  console.log('  2. Sign in as Admin, open Teachers → "Check website now", and approve the CSE teacher list.');
  console.log('  3. Create sessions, upload academic calendars (or set semester dates), import students, build the routine.');
  db.close();
})().catch(e => { console.error(e); process.exit(1); });
