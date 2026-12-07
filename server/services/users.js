'use strict';
/**
 * Sign-in, password management and user accounts.
 * Teacher accounts are linked to records of the official teacher directory (teacher data itself is
 * never edited here). Student accounts are linked to student records (username = roll number).
 * Temporary passwords are shown once to the Admin and never stored or logged in plain text.
 */
const crypto = require('crypto');
const config = require('../config');
const time = require('../core/time');
const { db, all, get, run, insert } = require('../core/db');
const auth = require('../core/auth');
const audit = require('../core/audit');
const { notify, audience, sendEmail } = require('../core/notify');
const { permissionsFor } = require('../core/permissions');
const { badRequest, notFound, forbidden, conflict, unauthorized, AppError } = require('../core/errors');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function publicUser(u) {
  if (!u) return null;
  const out = {
    id: u.id, username: u.username, email: u.email, role: u.role, status: u.status, display_name: u.display_name, phone: u.phone,
    teacher_id: u.teacher_id, student_id: u.student_id, must_change_password: !!u.must_change_password,
    quiet_hours_start: u.quiet_hours_start, quiet_hours_end: u.quiet_hours_end,
  };
  if (u.teacher_id) out.teacher = get('SELECT id, name, designation, email, photo_url FROM teachers WHERE id = ?', u.teacher_id) || null;
  if (u.student_id) {
    out.student = get(`SELECT s.id, s.roll_no, s.registration_no, s.name, s.session_id, a.name AS session_name, s.current_semester_id,
                       se.name AS current_semester_name, se.status AS current_semester_status
                       FROM students s JOIN academic_sessions a ON a.id = s.session_id LEFT JOIN semesters se ON se.id = s.current_semester_id WHERE s.id = ?`, u.student_id) || null;
  }
  out.permissions = permissionsFor(u.role);
  return out;
}

function recordAttempt(username, ip, success, reason) {
  run('INSERT INTO login_attempts (username, ip, success, reason, created_at) VALUES (?, ?, ?, ?, ?)', String(username || '').slice(0, 100), ip || null, success ? 1 : 0, reason || null, time.iso());
}

async function login({ username, password }, req, res) {
  const uname = String(username || '').trim();
  if (!uname || !password) throw badRequest('Enter your username and password.');
  let u = get('SELECT * FROM users WHERE username = ?', uname);
  const fail = (reason, message = 'Incorrect username or password.') => {
    recordAttempt(uname, req.ip, false, reason);
    audit.record({ req, module: 'Authentication', action: 'LOGIN_FAILED', recordType: 'user', recordId: u ? u.id : null, recordLabel: uname, summary: `Failed sign-in (${reason})` });
    throw new AppError(401, 'LOGIN_FAILED', message);
  };
  if (!u) fail('unknown user');
  const locked = () => {
    const nowD = time.now();
    if (!u.locked_until || new Date(u.locked_until) <= nowD) return;
    const mins = Math.ceil((new Date(u.locked_until) - nowD) / 60e3);
    recordAttempt(uname, req.ip, false, 'locked');
    throw new AppError(423, 'ACCOUNT_LOCKED', `Too many failed attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}, or ask an Admin to unlock the account.`);
  };
  locked();
  // Checking a password takes about 0.1 s. Doing it without blocking keeps the portal answering everyone else
  // when many people sign in at once. The account is read again afterwards: other sign-ins may have changed it.
  const ok = await auth.verifyPasswordAsync(String(password), u.password_hash);
  u = get('SELECT * FROM users WHERE id = ?', u.id);
  locked();
  const nowD = time.now();
  if (!ok) {
    const failures = u.failed_login_count + 1;
    const lock = failures >= config.LOGIN_MAX_FAILURES;
    run('UPDATE users SET failed_login_count = ?, locked_until = ? WHERE id = ?', lock ? 0 : failures, lock ? new Date(nowD.getTime() + config.LOGIN_LOCK_MINUTES * 60e3).toISOString() : u.locked_until, u.id);
    if (lock) {
      notify(audience.admins(), { category: 'SYSTEM', title: 'Account locked after failed sign-ins', body: `${u.username} (${u.role}) was locked for ${config.LOGIN_LOCK_MINUTES} minutes after ${config.LOGIN_MAX_FAILURES} failed attempts.`,
        link: '/admin/users', dedupeKey: `lock:${u.id}:${time.iso().slice(0, 13)}` });
    }
    fail(lock ? 'wrong password; account locked' : 'wrong password');
  }
  if (u.status !== 'ACTIVE') fail('suspended account', 'This account is suspended. Contact the department office.');
  run('UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = ? WHERE id = ?', time.iso(), u.id);
  recordAttempt(uname, req.ip, true, null);
  const s = auth.createSession(res, u, req);
  audit.record({ actor: u, req, module: 'Authentication', action: 'LOGIN', recordType: 'user', recordId: u.id, recordLabel: u.username, summary: 'Signed in' });
  return { user: publicUser(get('SELECT * FROM users WHERE id = ?', u.id)), csrf: s.csrf };
}

function logout(req, res) {
  if (req.authSession) run('UPDATE auth_sessions SET revoked_at = ? WHERE id = ?', time.iso(), req.authSession.id);
  auth.clearSessionCookies(res);
  if (req.user) audit.record({ req, module: 'Authentication', action: 'LOGOUT', recordType: 'user', recordId: req.user.id, recordLabel: req.user.username, summary: 'Signed out' });
  return { ok: true };
}

function me(user) {
  return publicUser(get('SELECT * FROM users WHERE id = ?', user.id));
}

function changePassword(user, { current, next }, req) {
  const u = get('SELECT * FROM users WHERE id = ?', user.id);
  if (!auth.verifyPassword(String(current || ''), u.password_hash)) throw badRequest('The current password is incorrect.', { fields: { current: 'Incorrect password' } });
  auth.assertPasswordPolicy(next, u.username);
  if (auth.verifyPassword(String(next), u.password_hash)) throw badRequest('Choose a password different from the current one.');
  run('UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = ?, version = version + 1 WHERE id = ?', auth.hashPassword(next), time.iso(), u.id);
  auth.revokeUserSessions(u.id, req.authSession && req.authSession.id);
  audit.record({ req, module: 'Authentication', action: 'PASSWORD_CHANGE', recordType: 'user', recordId: u.id, recordLabel: u.username, summary: 'Changed own password (other sessions signed out)' });
  return me(user);
}

/** Self-service reset by e-mail (only when SMTP is configured). Always answers the same way. */
async function requestReset({ username }) {
  const generic = { ok: true, message: 'If the account exists and has an e-mail address, a reset link has been sent. Otherwise ask an Admin to reset your password.' };
  if (!config.SMTP.host) return { ...generic, emailAvailable: false };
  const u = get("SELECT * FROM users WHERE username = ? AND status = 'ACTIVE'", String(username || '').trim());
  if (!u || !u.email) return generic;
  const token = auth.randomToken(32);
  run('INSERT INTO password_reset_tokens (id, user_id, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?)',
    crypto.randomUUID(), u.id, auth.sha256(token), time.iso(), new Date(time.now().getTime() + 30 * 60e3).toISOString());
  try {
    await sendEmail(u.email, 'Password reset — CSE PUST Academic Portal',
      `A password reset was requested for ${u.username}.\n\nOpen this link within 30 minutes to choose a new password:\n${config.APP_BASE_URL}/reset-password?token=${token}\n\nIf you did not request this, ignore this e-mail.`);
  } catch (e) { console.error('[auth] reset e-mail failed:', e.message); }
  audit.record({ system: true, module: 'Authentication', action: 'RESET_REQUEST', recordType: 'user', recordId: u.id, recordLabel: u.username, summary: 'Password reset link requested' });
  return generic;
}

function resetWithToken({ token, password }) {
  const row = get('SELECT * FROM password_reset_tokens WHERE token_hash = ?', auth.sha256(String(token || '')));
  if (!row || row.used_at || new Date(row.expires_at) <= time.now()) throw badRequest('This reset link is invalid or has expired. Request a new one.');
  const u = get('SELECT * FROM users WHERE id = ?', row.user_id);
  auth.assertPasswordPolicy(password, u.username);
  db().transaction(() => {
    run('UPDATE users SET password_hash = ?, must_change_password = 0, failed_login_count = 0, locked_until = NULL, updated_at = ?, version = version + 1 WHERE id = ?', auth.hashPassword(password), time.iso(), u.id);
    run('UPDATE password_reset_tokens SET used_at = ? WHERE id = ?', time.iso(), row.id);
  })();
  auth.revokeUserSessions(u.id);
  audit.record({ actor: u, module: 'Authentication', action: 'PASSWORD_RESET', recordType: 'user', recordId: u.id, recordLabel: u.username, summary: 'Password reset with e-mailed link' });
  return { ok: true };
}

// ------------------------------------------------------------------ account management (Admin)
function list({ role, status, q } = {}) {
  const where = []; const p = [];
  if (role) { where.push('u.role = ?'); p.push(role); }
  if (status) { where.push('u.status = ?'); p.push(status); }
  if (q) { where.push('(u.username LIKE ? OR u.display_name LIKE ? OR u.email LIKE ?)'); p.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  return all(`SELECT u.id, u.username, u.email, u.role, u.status, u.display_name, u.phone, u.teacher_id, u.student_id, u.must_change_password,
              u.locked_until, u.last_login_at, u.created_at, t.designation, s.roll_no
              FROM users u LEFT JOIN teachers t ON t.id = u.teacher_id LEFT JOIN students s ON s.id = u.student_id
              ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY u.role, u.display_name LIMIT 2000`, ...p);
}

function getAccount(id) {
  const u = get('SELECT * FROM users WHERE id = ?', id);
  if (!u) throw notFound('User account');
  return u;
}

function activeAdminCount() { return get("SELECT COUNT(*) AS n FROM users WHERE role = 'ADMIN' AND status = 'ACTIVE'").n; }

function createAccount(data, admin) {
  const role = data.role;
  if (!['ADMIN', 'STAFF', 'TEACHER', 'STUDENT'].includes(role)) throw badRequest('Choose a role.');
  let displayName = String(data.display_name || '').trim();
  let email = data.email ? String(data.email).trim().toLowerCase() : null;
  let username = String(data.username || '').trim();
  let teacherId = null; let studentId = null;
  if (role === 'TEACHER') {
    const t = get('SELECT * FROM teachers WHERE id = ? AND is_active = 1', data.teacher_id || '');
    if (!t) throw badRequest('Choose the teacher from the official directory.', { fields: { teacher_id: 'Required' } });
    if (get('SELECT 1 FROM users WHERE teacher_id = ?', t.id)) throw conflict(`${t.name} already has an account.`);
    teacherId = t.id; displayName = t.name; email = email || (t.email ? t.email.toLowerCase() : null);
    username = username || email || '';
  } else if (role === 'STUDENT') {
    const s = get('SELECT * FROM students WHERE id = ?', data.student_id || '');
    if (!s) throw badRequest('Choose the student record.', { fields: { student_id: 'Required' } });
    if (get('SELECT 1 FROM users WHERE student_id = ?', s.id)) throw conflict(`Roll ${s.roll_no} already has an account.`);
    studentId = s.id; displayName = s.name; username = s.roll_no;
  } else {
    username = username || email || '';
  }
  const fields = {};
  if (!username) fields.username = 'Required';
  if (!displayName) fields.display_name = 'Required';
  if (email && !EMAIL_RE.test(email)) fields.email = 'Invalid e-mail address';
  if (Object.keys(fields).length) throw badRequest('Please correct the highlighted fields.', { fields });
  if (get('SELECT 1 FROM users WHERE username = ?', username)) throw conflict('An account with this username already exists.');
  const temp = auth.temporaryPassword();
  const id = crypto.randomUUID();
  const nowIso = time.iso();
  insert('users', {
    id, username, email, password_hash: auth.hashPassword(temp), role, status: 'ACTIVE', display_name: displayName.slice(0, 120), phone: data.phone ? String(data.phone).slice(0, 30) : null,
    department_id: get("SELECT id FROM departments WHERE code = 'CSE'").id, teacher_id: teacherId, student_id: studentId, must_change_password: 1, created_at: nowIso, updated_at: nowIso,
  });
  audit.record({ actor: admin, module: 'User Management', action: 'CREATE', recordType: 'user', recordId: id, recordLabel: username,
    summary: `Created ${role.toLowerCase()} account ${username}`, after: { username, role, display_name: displayName, email, teacher_id: teacherId, student_id: studentId } });
  return { user: publicUser(getAccount(id)), temporaryPassword: temp };
}

function updateAccount(id, data, admin) {
  const u = getAccount(id);
  const changes = {};
  if (data.display_name !== undefined && !u.teacher_id && !u.student_id) changes.display_name = String(data.display_name).trim().slice(0, 120);
  if (data.email !== undefined) {
    const e = data.email ? String(data.email).trim().toLowerCase() : null;
    if (e && !EMAIL_RE.test(e)) throw badRequest('Invalid e-mail address.', { fields: { email: 'Invalid' } });
    changes.email = e;
  }
  if (data.phone !== undefined) changes.phone = data.phone ? String(data.phone).slice(0, 30) : null;
  if (data.role !== undefined && data.role !== u.role) {
    if (!['ADMIN', 'STAFF'].includes(data.role) || !['ADMIN', 'STAFF'].includes(u.role)) throw badRequest('Only Admin and Staff accounts can switch roles. Teacher and student accounts are tied to their records.');
    if (u.role === 'ADMIN' && u.status === 'ACTIVE' && activeAdminCount() <= 1) throw conflict('At least one active Admin account is required.');
    if (u.id === admin.id) throw forbidden('You cannot change your own role.');
    changes.role = data.role;
  }
  if (!Object.keys(changes).length) return publicUser(u);
  run(`UPDATE users SET ${Object.keys(changes).map(k => `${k} = @${k}`).join(', ')}, updated_at = @updated_at, version = version + 1 WHERE id = @id`, { ...changes, updated_at: time.iso(), id });
  if (changes.role) auth.revokeUserSessions(id);
  audit.record({ actor: admin, module: 'User Management', action: changes.role ? 'PERMISSION_CHANGE' : 'UPDATE', recordType: 'user', recordId: id, recordLabel: u.username,
    summary: changes.role ? `Role changed ${u.role} → ${changes.role}` : 'Updated account details', ...audit.diff(u, { ...u, ...changes }, Object.keys(changes)) });
  return publicUser(getAccount(id));
}

function resetPassword(id, admin) {
  const u = getAccount(id);
  const temp = auth.temporaryPassword();
  run('UPDATE users SET password_hash = ?, must_change_password = 1, failed_login_count = 0, locked_until = NULL, updated_at = ?, version = version + 1 WHERE id = ?', auth.hashPassword(temp), time.iso(), id);
  auth.revokeUserSessions(id);
  audit.record({ actor: admin, module: 'User Management', action: 'PASSWORD_RESET', recordType: 'user', recordId: id, recordLabel: u.username, summary: 'Admin reset the password (temporary password issued; sessions signed out)' });
  return { temporaryPassword: temp };
}

function setStatus(id, status, admin) {
  const u = getAccount(id);
  if (!['ACTIVE', 'SUSPENDED'].includes(status)) throw badRequest('Invalid status.');
  if (u.id === admin.id) throw forbidden('You cannot suspend your own account.');
  if (status === 'SUSPENDED' && u.role === 'ADMIN' && activeAdminCount() <= 1) throw conflict('At least one active Admin account is required.');
  run('UPDATE users SET status = ?, updated_at = ?, version = version + 1 WHERE id = ?', status, time.iso(), id);
  if (status === 'SUSPENDED') auth.revokeUserSessions(id);
  audit.record({ actor: admin, module: 'User Management', action: status === 'SUSPENDED' ? 'SUSPEND' : 'ACTIVATE', recordType: 'user', recordId: id, recordLabel: u.username,
    summary: `${status === 'SUSPENDED' ? 'Suspended' : 'Re-activated'} account`, before: { status: u.status }, after: { status } });
  return publicUser(getAccount(id));
}

function unlock(id, admin) {
  const u = getAccount(id);
  run('UPDATE users SET failed_login_count = 0, locked_until = NULL WHERE id = ?', id);
  audit.record({ actor: admin, module: 'User Management', action: 'UNLOCK', recordType: 'user', recordId: id, recordLabel: u.username, summary: 'Unlocked account' });
  return publicUser(getAccount(id));
}

function teacherCandidates() {
  return all(`SELECT t.id, t.name, t.designation, t.email FROM teachers t WHERE t.is_active = 1 AND NOT EXISTS (SELECT 1 FROM users u WHERE u.teacher_id = t.id) ORDER BY t.name`);
}

function loginHistory({ limit = 200 } = {}) {
  return all('SELECT * FROM login_attempts ORDER BY id DESC LIMIT ?', Math.min(Number(limit) || 200, 1000));
}

/** First Admin account (setup script). Returns the temporary password once. */
function bootstrapAdmin({ username = 'admin', display_name = 'System Administrator', email = null } = {}) {
  if (get("SELECT 1 FROM users WHERE role = 'ADMIN'")) return null;
  const temp = auth.temporaryPassword();
  const id = crypto.randomUUID();
  const nowIso = time.iso();
  insert('users', { id, username, email, password_hash: auth.hashPassword(temp), role: 'ADMIN', status: 'ACTIVE', display_name, department_id: get("SELECT id FROM departments WHERE code = 'CSE'").id,
    must_change_password: 1, created_at: nowIso, updated_at: nowIso });
  audit.record({ system: true, module: 'User Management', action: 'CREATE', recordType: 'user', recordId: id, recordLabel: username, summary: 'Initial Admin account created by setup' });
  return { id, username, temporaryPassword: temp };
}

/**
 * Recovery from the server console (npm run reset-admin) when no Admin can sign in, for example when the
 * only Admin forgot the password and e-mail is not configured. Admin accounts only; everyone else is
 * reset by an Admin in the web app. Issues a temporary password, unlocks the account, signs out its
 * sessions and records the reset in the audit trail (as a system action).
 */
function consoleResetAdmin(username) {
  const u = get("SELECT * FROM users WHERE username = ? AND role = 'ADMIN'", String(username || '').trim());
  if (!u) throw notFound('No Admin account has this username.');
  if (u.status !== 'ACTIVE') throw conflict('This Admin account is suspended. Reset an active Admin account instead.');
  const temp = auth.temporaryPassword();
  run('UPDATE users SET password_hash = ?, must_change_password = 1, failed_login_count = 0, locked_until = NULL, updated_at = ?, version = version + 1 WHERE id = ?', auth.hashPassword(temp), time.iso(), u.id);
  auth.revokeUserSessions(u.id);
  audit.record({ system: true, module: 'User Management', action: 'PASSWORD_RESET', recordType: 'user', recordId: u.id, recordLabel: u.username,
    summary: 'Password reset from the server console (temporary password issued; sessions signed out)' });
  return { username: u.username, temporaryPassword: temp };
}

module.exports = {
  publicUser, login, logout, me, changePassword, requestReset, resetWithToken, list, getAccount, createAccount, updateAccount,
  resetPassword, setStatus, unlock, teacherCandidates, loginHistory, bootstrapAdmin, consoleResetAdmin, unauthorized,
};
