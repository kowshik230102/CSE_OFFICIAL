// API client, formatting helpers and the real-time event stream.

let csrfToken = '';
export const setCsrf = t => { csrfToken = t || ''; };

export class ApiError extends Error {
  constructor(status, body) {
    const e = (body && body.error) || {};
    super(e.message || (status === 0 ? 'The server could not be reached. Check your connection.' : `Request failed (${status}).`));
    this.status = status;
    this.code = e.code;
    this.details = e.details || null;
    this.fields = (e.details && e.details.fields) || {};
  }
}

async function request(method, url, body, { form, signal } = {}) {
  const headers = { Accept: 'application/json' };
  if (method !== 'GET') headers['x-csrf-token'] = csrfToken;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  let res;
  try { res = await fetch(url, { method, headers, body: payload, credentials: 'same-origin', signal }); } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ApiError(0, null);
  }
  const type = res.headers.get('content-type') || '';
  const data = type.includes('application/json') ? await res.json().catch(() => null) : await res.text();
  if (!res.ok) {
    const err = new ApiError(res.status, typeof data === 'object' ? data : null);
    if (res.status === 401 && !url.startsWith('/api/auth/login')) window.dispatchEvent(new CustomEvent('auth:expired'));
    throw err;
  }
  return data;
}

export const api = {
  get: (url, opts) => request('GET', url, undefined, opts),
  post: (url, body) => request('POST', url, body === undefined ? {} : body),
  put: (url, body) => request('PUT', url, body === undefined ? {} : body),
  patch: (url, body) => request('PATCH', url, body === undefined ? {} : body),
  del: (url, body) => request('DELETE', url, body),
  upload: (url, fields) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) if (v !== undefined && v !== null) fd.append(k, v);
    return request('POST', url, undefined, { form: fd });
  },
};

/** Build a query string, skipping empty values. */
export function qs(params = {}) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') p.set(k, Array.isArray(v) ? v.join(',') : String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
}

/** Download a file served by the API (cookies authenticate the request). */
export function download(url) {
  const a = document.createElement('a');
  a.href = url; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
}

// ------------------------------------------------------------------ formatting (Asia/Dhaka)
const TZ = 'Asia/Dhaka';
const dateFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' });
const dayFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: '2-digit', month: 'short' });
const weekdayFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long' });
const dtFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true });

const asDate = d => (d ? new Date(`${String(d).slice(0, 10)}T00:00:00Z`) : null);
export const fmtDate = d => { const x = asDate(d); return x && !Number.isNaN(x.getTime()) ? dateFmt.format(x) : '—'; };
export const fmtDay = d => { const x = asDate(d); return x && !Number.isNaN(x.getTime()) ? dayFmt.format(x) : '—'; };
export const fmtWeekday = d => { const x = asDate(d); return x && !Number.isNaN(x.getTime()) ? weekdayFmt.format(x) : '—'; };
/** "Tue 13 Apr 2027": weekday, day, month and year (for dates that may fall in another year). */
export const fmtDayYear = d => (d ? `${fmtDay(d)} ${String(d).slice(0, 4)}` : '—');
export const fmtDateTime = iso => { if (!iso) return '—'; const x = new Date(iso); return Number.isNaN(x.getTime()) ? '—' : dtFmt.format(x); };
export const fmtClock = iso => { if (!iso) return '—'; const x = new Date(iso); return Number.isNaN(x.getTime()) ? '—' : timeFmt.format(x); };
export function fmtTime(hhmm) {
  if (!hhmm) return '—';
  const [h, m] = String(hhmm).split(':').map(Number);
  if (Number.isNaN(h)) return hhmm;
  return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}
export const fmtNum = (n, digits = 2) => (n === null || n === undefined || n === '' ? '—' : Number(n).toLocaleString('en-US', { maximumFractionDigits: digits }));

/** Continuous-assessment figures for display: "—" until a CT mark or attendance has actually been recorded. */
export function caView(r) {
  const ct = [r.ct1, r.ct2, r.ct3].some(v => v !== null && v !== undefined && v !== '');
  const att = r.attendance_percent !== null && r.attendance_percent !== undefined;
  return { recorded: ct || att, best: ct ? fmtNum(r.best_two) : '—', att: att ? fmtNum(r.attendance_marks) : '—', total: ct || att ? fmtNum(r.total_ca) : '—' };
}
export const fmtPct = n => (n === null || n === undefined ? '—' : `${Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}%`);
export function fmtBytes(b) {
  if (b === null || b === undefined) return '—';
  const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; let n = Number(b);
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(i ? 1 : 0)} ${u[i]}`;
}
export function timeAgo(iso) {
  if (!iso) return '';
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return fmtDateTime(iso);
}
/** Today's date (YYYY-MM-DD) in Asia/Dhaka. */
export function todayDhaka() {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return p.slice(0, 10);
}
export function addDays(date, n) {
  const d = asDate(date); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const ROLE_LABELS = { ADMIN: 'Admin', TEACHER: 'Teacher', STAFF: 'Staff', STUDENT: 'Student' };
export const COURSE_TYPES = { THEORY: 'Theory', LAB: 'Lab', VIVA: 'Viva', PROJECT: 'Project' };

const TONES = {
  green: ['RUNNING', 'ACTIVE', 'PUBLISHED', 'APPROVED', 'CONFIRMED', 'SUCCESS', 'ON_TIME', 'P', 'OK', 'VERIFIED', 'SENT', 'DELIVERED', 'RESPONDED', 'COMPLETED_OK', 'HELD', 'NEW'],
  blue: ['UPCOMING', 'SCHEDULED', 'PREVIEW', 'RUNNING_JOB', 'QUEUED', 'UPDATE', 'REGULAR', 'INFO'],
  amber: ['DRAFT', 'PENDING', 'PENDING_REVIEW', 'DELAYED', 'NEEDS_CONFIRMATION', 'WARNING', 'EXISTS', 'PARTIAL', 'RETAKE', 'IMPROVEMENT', 'OPEN'],
  gray: ['COMPLETED', 'ARCHIVED', 'SUPERSEDED', 'INACTIVE', 'CLOSED', 'SKIPPED', 'EXCLUDED', 'REMOVED', 'DISCARDED', 'NONE', 'GRADUATED'],
  red: ['CANCELLED', 'REJECTED', 'FAILED', 'SUSPENDED', 'LOCKED', 'ERROR', 'A', 'DROPPED', 'CRITICAL', 'EXPIRED'],
};
export function toneOf(status) {
  const s = String(status || '').toUpperCase();
  for (const [tone, list] of Object.entries(TONES)) if (list.includes(s)) return tone;
  return 'gray';
}
export const labelOf = s => String(s || '').replace(/_/g, ' ').toLowerCase().replace(/^\w/, c => c.toUpperCase());

// ------------------------------------------------------------------ real-time events (Server-Sent Events)
const EVENT_NAMES = ['notification', 'chat-message', 'chat-update', 'class-status', 'class-reminder', 'attendance', 'assessment'];
let source = null;
const listeners = new Map();

function dispatch(name, ev) {
  let data = {};
  try { data = JSON.parse(ev.data || '{}'); } catch { /* ignore */ }
  for (const fn of listeners.get(name) || []) { try { fn(data); } catch { /* listener errors are ignored */ } }
}

export function startEvents() {
  if (source || typeof EventSource === 'undefined') return;
  source = new EventSource('/api/events');
  for (const n of EVENT_NAMES) source.addEventListener(n, ev => dispatch(n, ev));
}
export function stopEvents() { if (source) { source.close(); source = null; } }
export function onEvent(name, fn) {
  if (!listeners.has(name)) listeners.set(name, new Set());
  listeners.get(name).add(fn);
  return () => listeners.get(name).delete(fn);
}

// ------------------------------------------------------------------ Web Push
const b64ToBytes = b64 => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
};
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export async function enablePush(publicKey) {
  if (!pushSupported()) throw new Error('This browser does not support push notifications.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Notifications were not allowed in the browser.');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
  await api.post('/api/push/subscribe', sub.toJSON());
  return true;
}
export async function disablePush() {
  if (!pushSupported()) return;
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (sub) { await api.post('/api/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
}
export async function pushEnabled() {
  if (!pushSupported() || Notification.permission !== 'granted') return false;
  const reg = await navigator.serviceWorker.getRegistration();
  return !!(reg && await reg.pushManager.getSubscription());
}
