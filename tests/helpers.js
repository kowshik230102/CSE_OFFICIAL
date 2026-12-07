'use strict';
/**
 * Test helpers.
 *
 * Integration tests run the real Express application in-process on a random local port. Each test
 * file gets its own temporary data folder, filled by scripts/seed-demo.js with FICTIONAL data
 * (demo teachers, demo students). The real storage/ folder and .env file are never used.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const server = rel => require(path.join(ROOT, 'server', rel));

// Password given to every seeded test account (test-only value for fictional accounts).
const PASSWORD = 'Test-pass-2468';

/**
 * Create an isolated data folder and set the environment. Must run before any server module is
 * required, because the configuration is read once at load time.
 */
function prepare({ seed = true, env = {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cse-portal-test-'));
  Object.assign(process.env, {
    NODE_ENV: 'test', SKIP_ENV_FILE: '1', DATA_DIR: dir, DISABLE_SCHEDULER: 'true', DISABLE_TEACHER_SYNC_NETWORK: 'true',
    BACKUP_ENCRYPTION_KEY: '', SMTP_HOST: '', VAPID_PUBLIC_KEY: '', VAPID_PRIVATE_KEY: '', AI_EXTRACTION_ENABLED: 'false',
  }, env);
  let seedOutput = '';
  if (seed) {
    seedOutput = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'seed-demo.js')], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, DEMO_DATA_DIR: dir, DEMO_PASSWORD: PASSWORD },
    });
  }
  return { dir, seedOutput };
}

/** Open the database, make sure base data exists and start the HTTP server on a random port. */
async function startApp() {
  const db = server('core/db');
  db.open();
  await server('bootstrap').ensureBaseData();
  const { createApp } = server('app');
  const http = await new Promise((resolve, reject) => {
    const s = createApp().listen(0, '127.0.0.1', () => resolve(s));
    s.on('error', reject);
  });
  const base = `http://127.0.0.1:${http.address().port}`;
  return {
    base,
    db,
    client: () => new Client(base),
    stop: () => new Promise(resolve => {
      if (http.closeAllConnections) http.closeAllConnections();
      http.close(() => { try { db.close(); } catch { /* already closed */ } resolve(); });
    }),
  };
}

function removeDir(dir) {
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Windows may still hold a file briefly */ }
}

/** Minimal browser-like HTTP client: keeps cookies and sends the CSRF header like the web app does. */
class Client {
  constructor(base) { this.base = base; this.cookies = new Map(); }

  async request(method, url, { body, form, csrf = true, headers = {} } = {}) {
    const h = { ...headers };
    if (this.cookies.size) h.cookie = [...this.cookies].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('; ');
    if (csrf && !['GET', 'HEAD'].includes(method) && this.cookies.has('csrf')) h['x-csrf-token'] = this.cookies.get('csrf');
    let payload;
    if (form) payload = form;
    else if (body !== undefined) { h['content-type'] = 'application/json'; payload = JSON.stringify(body); }
    const res = await fetch(this.base + url, { method, headers: h, body: payload, redirect: 'manual' });
    const setCookie = res.headers.getSetCookie();
    for (const c of setCookie) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      const name = pair.slice(0, i).trim();
      const value = decodeURIComponent(pair.slice(i + 1).trim());
      if (!value || /expires=thu, 01 jan 1970/i.test(c)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    const text = buf.toString('utf8');
    let json = null;
    if ((res.headers.get('content-type') || '').includes('json')) { try { json = JSON.parse(text); } catch { json = null; } }
    return { status: res.status, body: json, text, buf, headers: res.headers, setCookie };
  }

  get(url, o) { return this.request('GET', url, o); }
  post(url, body = {}, o = {}) { return this.request('POST', url, { ...o, body }); }
  put(url, body = {}, o = {}) { return this.request('PUT', url, { ...o, body }); }
  patch(url, body = {}, o = {}) { return this.request('PATCH', url, { ...o, body }); }
  del(url, o) { return this.request('DELETE', url, o); }

  async login(username, password = PASSWORD) {
    server('core/auth').resetRateLimits();
    const r = await this.post('/api/auth/login', { username, password });
    if (r.status !== 200) throw new Error(`Sign-in as ${username} failed: ${r.status} ${r.text}`);
    return r;
  }
}

module.exports = { ROOT, PASSWORD, server, prepare, startApp, removeDir, Client };
