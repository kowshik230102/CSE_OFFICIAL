'use strict';
/**
 * Background scheduler. Each task records its last run in scheduler_runs, so tasks that
 * were missed while the server was down are detected as "due" and run on the next tick
 * (missed-execution recovery). Task bodies are written to be idempotent. Failures are
 * stored in job_failures and reported to Admins (deduplicated per task per hour).
 */
const crypto = require('crypto');
const time = require('./time');
const { get, run } = require('./db');

const tasks = new Map();
const running = new Set();
let timer = null;

/** Register a task. interval: ms or a function returning ms (read from settings). */
function register(name, { interval, fn, description }) {
  tasks.set(name, { name, interval, fn, description });
}

function intervalOf(t) { return typeof t.interval === 'function' ? t.interval() : t.interval; }

function isDue(t) {
  const row = get('SELECT last_run_at FROM scheduler_runs WHERE task = ?', t.name);
  if (!row || !row.last_run_at) return true;
  const ms = intervalOf(t);
  if (!ms || ms <= 0) return false;
  return time.now() - new Date(row.last_run_at) >= ms;
}

async function runTask(name, { manual = false } = {}) {
  const t = tasks.get(name);
  if (!t) throw new Error('Unknown task ' + name);
  if (running.has(name)) return { skipped: true, reason: 'already running' };
  running.add(name);
  const started = Date.now();
  const startedIso = time.iso();
  try {
    const result = await t.fn({ manual });
    run(`INSERT INTO scheduler_runs (task, last_run_at, last_success_at, last_status, last_error, last_duration_ms, run_count)
         VALUES (?, ?, ?, 'SUCCESS', NULL, ?, 1)
         ON CONFLICT(task) DO UPDATE SET last_run_at = excluded.last_run_at, last_success_at = excluded.last_success_at,
         last_status = 'SUCCESS', last_error = NULL, last_duration_ms = excluded.last_duration_ms, run_count = run_count + 1`,
    name, startedIso, startedIso, Date.now() - started);
    return { ok: true, result };
  } catch (err) {
    run(`INSERT INTO scheduler_runs (task, last_run_at, last_status, last_error, last_duration_ms, run_count, failure_count)
         VALUES (?, ?, 'FAILED', ?, ?, 1, 1)
         ON CONFLICT(task) DO UPDATE SET last_run_at = excluded.last_run_at, last_status = 'FAILED', last_error = excluded.last_error,
         last_duration_ms = excluded.last_duration_ms, run_count = run_count + 1, failure_count = failure_count + 1`,
    name, startedIso, String(err && err.message || err).slice(0, 1000), Date.now() - started);
    recordFailure(name, err);
    return { ok: false, error: String(err && err.message || err) };
  } finally {
    running.delete(name);
  }
}

function recordFailure(task, err, payload) {
  try {
    run('INSERT INTO job_failures (id, task, error, payload_json, created_at) VALUES (?, ?, ?, ?, ?)',
      crypto.randomUUID(), task, String(err && (err.stack || err.message) || err).slice(0, 4000), payload ? JSON.stringify(payload) : null, time.iso());
    const notify = require('./notify');
    const hour = time.iso().slice(0, 13);
    notify.notify(notify.audience.admins(), {
      category: 'SYSTEM', title: `Background job failed: ${task}`, body: String(err && err.message || err).slice(0, 300),
      link: '/admin/monitoring', dedupeKey: `jobfail:${task}:${hour}`,
    });
  } catch (e) { console.error('[jobs] could not record failure', e); }
}

async function tick() {
  for (const t of tasks.values()) {
    if (running.has(t.name)) continue;
    let due = false;
    try { due = isDue(t); } catch (e) { console.error('[jobs] due check failed', t.name, e.message); }
    if (due) await runTask(t.name);
  }
}

function start(periodMs = 15000) {
  if (timer) return;
  setTimeout(() => tick().catch(e => console.error('[jobs] tick', e)), 3000).unref();
  timer = setInterval(() => tick().catch(e => console.error('[jobs] tick', e)), periodMs);
  timer.unref();
}
function stop() { if (timer) clearInterval(timer); timer = null; }

function list() {
  return [...tasks.values()].map(t => ({
    task: t.name, description: t.description, intervalMs: intervalOf(t), running: running.has(t.name),
    ...(get('SELECT * FROM scheduler_runs WHERE task = ?', t.name) || {}),
  }));
}

module.exports = { register, runTask, tick, start, stop, list, recordFailure };
