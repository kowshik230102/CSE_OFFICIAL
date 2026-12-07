'use strict';
/**
 * Authentication: bcrypt password hashing, server-side sessions (httpOnly cookie holding a
 * random token; only its SHA-256 hash is stored), CSRF double-submit protection, account
 * lockout and IP rate limiting.
 */
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const config = require('../config');
const time = require('./time');
const { db, get, run } = require('./db');
const { unauthorized, forbidden, tooMany, badRequest } = require('./errors');

const COST = config.PASSWORD_HASH_COST;
const SID = 'sid';
const CSRF = 'csrf';

const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');
const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');

function hashPassword(pw) { return bcrypt.hashSync(pw, COST); }
/** Like hashPassword, but the server keeps answering other requests while it works (used for batches of accounts). */
function hashPasswordAsync(pw) { return bcrypt.hash(pw, COST); }
function verifyPassword(pw, hash) { try { return bcrypt.compareSync(pw, hash); } catch { return false; } }
/** Like verifyPassword, but the server keeps answering other requests while it works (used at sign-in). */
async function verifyPasswordAsync(pw, hash) { try { return await bcrypt.compare(pw, hash); } catch { return false; } }

function passwordProblems(pw, username) {
  const issues = [];
  if (typeof pw !== 'string' || pw.length < 8) issues.push('be at least 8 characters long');
  if (pw && pw.length > 128) issues.push('be at most 128 characters long');
  if (pw && !(/[A-Za-z]/.test(pw) && /\d/.test(pw))) issues.push('contain both letters and digits');
  if (pw && username && pw.toLowerCase().includes(String(username).toLowerCase())) issues.push('not contain the username');
  return issues;
}
function assertPasswordPolicy(pw, username) {
  const p = passwordProblems(pw, username);
  if (!p.length) return;
  const msg = `Password must ${p.length > 1 ? `${p.slice(0, -1).join(', ')} and ${p[p.length - 1]}` : p[0]}.`;
  throw badRequest(msg, { fields: { password: msg } });
}

/** Generate a readable temporary password (letters + digits). */
function temporaryPassword() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let s = '';
  const bytes = crypto.randomBytes(10);
  for (const b of bytes) s += alphabet[b % alphabet.length];
  return s.slice(0, 4) + '-' + s.slice(4, 8) + (bytes[0] % 10);
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    try { out[k] = decodeURIComponent(v); } catch { out[k] = v; }
  }
  return out;
}

function cookieOptions(httpOnly, maxAgeMs) {
  return { httpOnly, secure: config.COOKIE_SECURE, sameSite: 'lax', path: '/', maxAge: maxAgeMs };
}

function createSession(res, user, req) {
  const token = randomToken();
  const csrf = randomToken(18);
  const nowIso = time.iso();
  const expires = new Date(time.now().getTime() + config.SESSION_TTL_HOURS * 3600e3).toISOString();
  run(`INSERT INTO auth_sessions (id, user_id, token_hash, csrf_token, created_at, expires_at, last_seen_at, ip, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  crypto.randomUUID(), user.id, sha256(token), csrf, nowIso, expires, nowIso, req.ip || null, String(req.headers['user-agent'] || '').slice(0, 300));
  const maxAge = config.SESSION_TTL_HOURS * 3600e3;
  res.cookie(SID, token, cookieOptions(true, maxAge));
  res.cookie(CSRF, csrf, cookieOptions(false, maxAge));
  return { csrf, expiresAt: expires };
}

function clearSessionCookies(res) {
  res.clearCookie(SID, { path: '/' });
  res.clearCookie(CSRF, { path: '/' });
}

const USER_FIELDS = 'u.id, u.username, u.email, u.role, u.status, u.display_name, u.phone, u.teacher_id, u.student_id, u.must_change_password, u.department_id, u.quiet_hours_start, u.quiet_hours_end';

/** Attach req.user and req.authSession when a valid session cookie is present. */
function authenticate(req, _res, next) {
  try {
    req.cookies = parseCookies(req.headers.cookie);
    const token = req.cookies[SID];
    if (!token) return next();
    const s = get(`SELECT s.id AS sid, s.csrf_token, s.expires_at, s.last_seen_at, ${USER_FIELDS}
                   FROM auth_sessions s JOIN users u ON u.id = s.user_id
                   WHERE s.token_hash = ? AND s.revoked_at IS NULL`, sha256(token));
    if (!s) return next();
    const nowD = time.now();
    if (new Date(s.expires_at) <= nowD || s.status !== 'ACTIVE') return next();
    req.authSession = { id: s.sid, csrf: s.csrf_token };
    const { sid, csrf_token, expires_at, last_seen_at, ...user } = s;
    user.must_change_password = !!user.must_change_password;
    req.user = user;
    if (nowD - new Date(last_seen_at) > 60e3) run('UPDATE auth_sessions SET last_seen_at = ? WHERE id = ?', nowD.toISOString(), sid);
    next();
  } catch (e) { next(e); }
}

/** Reject state-changing requests whose CSRF header does not match the session. */
function csrfProtect(req, _res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (!req.authSession) return next();
  const header = req.headers['x-csrf-token'];
  if (!header || header !== req.authSession.csrf) return next(forbidden('Security token missing or invalid. Please reload the page.'));
  next();
}

function requireAuth(req, _res, next) {
  if (!req.user) return next(unauthorized());
  if (req.user.must_change_password && !req.path.startsWith('/auth/')) {
    return next(forbidden('You must change your temporary password before continuing.'));
  }
  next();
}

// ---- rate limiting (in-memory, per process) ----
// Every limiter keeps its own counters, so sign-ins never use up the allowance for password resets.
// With failuresOnly, a request that ends successfully (status below 400) is not counted: many people who share
// one network address, such as a campus network, can still sign in, while repeated wrong passwords are limited.
const buckets = new Map();
let limiterCount = 0;
function rateLimit({ windowMs, max, key = req => req.ip, message = 'Too many requests. Please wait and try again.', failuresOnly = false }) {
  const prefix = `${++limiterCount}:`;
  return (req, res, next) => {
    const k = prefix + key(req);
    const nowMs = Date.now();
    let b = buckets.get(k);
    if (!b || nowMs - b.start > windowMs) { b = { start: nowMs, count: 0 }; buckets.set(k, b); }
    b.count++;
    if (b.count > max) return next(tooMany(message));
    if (failuresOnly) res.on('finish', () => { if (res.statusCode < 400) b.count--; });
    next();
  };
}
setInterval(() => { const n = Date.now(); for (const [k, b] of buckets) if (n - b.start > 3600e3) buckets.delete(k); }, 600e3).unref();
const resetRateLimits = () => buckets.clear();

function revokeUserSessions(userId, exceptSessionId) {
  run('UPDATE auth_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL AND id IS NOT ?', time.iso(), userId, exceptSessionId || null);
}

function loadUser(id) {
  return get(`SELECT ${USER_FIELDS} FROM users u WHERE u.id = ?`, id);
}

module.exports = {
  sha256, randomToken, hashPassword, hashPasswordAsync, verifyPassword, verifyPasswordAsync, passwordProblems, assertPasswordPolicy, temporaryPassword,
  createSession, clearSessionCookies, authenticate, csrfProtect, requireAuth, rateLimit, resetRateLimits,
  revokeUserSessions, loadUser, parseCookies, db,
};
