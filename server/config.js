'use strict';
/**
 * Central configuration. Values come from environment variables (optionally loaded
 * from a .env file in the project root). Nothing secret is hard-coded here.
 */
const path = require('path');

const ROOT = path.join(__dirname, '..');
if (!process.env.SKIP_ENV_FILE) {
  try { process.loadEnvFile(path.join(ROOT, '.env')); } catch { /* .env is optional */ }
}
const env = process.env;
const bool = (v, d = false) => (v === undefined || v === '' ? d : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase()));
const num = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));

const DATA_DIR = path.resolve(ROOT, env.DATA_DIR || 'storage');
const NODE_ENV = env.NODE_ENV || 'development';

module.exports = {
  ROOT,
  NODE_ENV,
  isProd: NODE_ENV === 'production',
  isTest: NODE_ENV === 'test',
  PORT: num(env.PORT, 5000),
  HOST: env.HOST || '0.0.0.0',
  APP_BASE_URL: env.APP_BASE_URL || `http://localhost:${num(env.PORT, 5000)}`,
  TRUST_PROXY: env.TRUST_PROXY || false,
  FORCE_HTTPS: bool(env.FORCE_HTTPS, false),

  DATA_DIR,
  DB_PATH: path.resolve(DATA_DIR, env.DB_FILE || 'academic.sqlite'),
  UPLOAD_DIR: path.resolve(DATA_DIR, 'uploads'),
  BACKUP_DIR: path.resolve(ROOT, env.BACKUP_DIR || path.join(DATA_DIR, 'backups')),
  TMP_DIR: path.resolve(DATA_DIR, 'tmp'),
  CLIENT_DIST: path.resolve(ROOT, 'client', 'dist'),

  SESSION_TTL_HOURS: num(env.SESSION_TTL_HOURS, 12),
  COOKIE_SECURE: bool(env.COOKIE_SECURE, NODE_ENV === 'production'),
  LOGIN_MAX_FAILURES: num(env.LOGIN_MAX_FAILURES, 5),
  // bcrypt cost for stored passwords: 11 takes about 0.1 s per password. Automated tests use 4 to run quickly.
  PASSWORD_HASH_COST: num(env.PASSWORD_HASH_COST, NODE_ENV === 'test' ? 4 : 11),
  LOGIN_LOCK_MINUTES: num(env.LOGIN_LOCK_MINUTES, 15),
  // Failed sign-ins allowed from one network address per 15 minutes (successful sign-ins do not count).
  LOGIN_IP_FAILURE_LIMIT: num(env.LOGIN_IP_FAILURE_LIMIT, 100),

  BACKUP_ENCRYPTION_KEY: env.BACKUP_ENCRYPTION_KEY || '',

  SMTP: {
    host: env.SMTP_HOST || '',
    port: num(env.SMTP_PORT, 587),
    secure: bool(env.SMTP_SECURE, false),
    user: env.SMTP_USER || '',
    pass: env.SMTP_PASS || '',
    from: env.SMTP_FROM || '',
  },
  VAPID: {
    publicKey: env.VAPID_PUBLIC_KEY || '',
    privateKey: env.VAPID_PRIVATE_KEY || '',
    subject: env.VAPID_SUBJECT || 'mailto:admin@example.invalid',
  },

  // Optional AI-assisted calendar extraction (Claude API). Off unless enabled; the SDK reads
  // ANTHROPIC_API_KEY (or an `ant auth login` profile) itself — the key is never stored here.
  AI: {
    enabled: bool(env.AI_EXTRACTION_ENABLED, !!env.ANTHROPIC_API_KEY),
    model: env.AI_MODEL || 'claude-opus-5-5',
  },
  CLAMSCAN_PATH: env.CLAMSCAN_PATH || '',
  OCR_ENABLED: bool(env.OCR_ENABLED, true),

  DISABLE_SCHEDULER: bool(env.DISABLE_SCHEDULER, NODE_ENV === 'test'),
  DISABLE_TEACHER_SYNC_NETWORK: bool(env.DISABLE_TEACHER_SYNC_NETWORK, NODE_ENV === 'test'),
};
