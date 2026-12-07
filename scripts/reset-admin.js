'use strict';
/**
 * Admin account recovery from the server console, for when no Admin can sign in (for example the only
 * Admin forgot the password and e-mail is not configured). Prints a new temporary password ONCE; it must
 * be changed at the next sign-in. The account is unlocked, its sessions are signed out and the reset is
 * recorded in the audit trail. Other accounts are reset by an Admin in the web app (Users).
 * Usage: npm run reset-admin -- --username=admin
 */
const args = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=') || true]; }));

(async () => {
  if (!args.username || args.username === true) throw new Error('Usage: npm run reset-admin -- --username=<admin username>');
  const db = require('../server/core/db');
  db.open();
  try {
    const r = require('../server/services/users').consoleResetAdmin(String(args.username));
    console.log(`Username:           ${r.username}`);
    console.log(`Temporary password: ${r.temporaryPassword}`);
    console.log('Sign in and change it now. It is not stored anywhere in plain text.');
  } finally { db.close(); }
})().catch(e => { console.error(e.message); process.exit(1); });
