'use strict';
/**
 * Time helpers. Every academic date/time decision uses the institution time zone
 * (Asia/Dhaka by default). A clock override exists for automated tests only.
 */
const TZ = process.env.APP_TIMEZONE || 'Asia/Dhaka';
let override = null;

function now() {
  return override ? new Date(override()) : new Date();
}
function iso(d = now()) { return d.toISOString(); }

function setClock(value) {
  if (process.env.NODE_ENV !== 'test') throw new Error('Clock override is only available in tests');
  if (value === null) { override = null; return; }
  const base = new Date(value).getTime();
  const started = Date.now();
  override = () => base + (Date.now() - started);
}

const fmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', weekday: 'long',
});

/** Local calendar parts of an instant in the institution time zone. */
function local(d = now()) {
  const parts = Object.fromEntries(fmt.formatToParts(d).map(p => [p.type, p.value]));
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
    weekday: parts.weekday,
  };
}
const today = () => local().date;

/** Offset (minutes) of TZ from UTC at the given instant. */
function offsetMinutes(d) {
  const p = Object.fromEntries(fmt.formatToParts(d).map(x => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUtc - d.getTime()) / 60000);
}

/** Convert a local date ('YYYY-MM-DD') and time ('HH:MM') in TZ to a UTC Date. */
function zoned(dateStr, timeStr = '00:00') {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const off1 = offsetMinutes(new Date(guess));
  const t = guess - off1 * 60000;
  const off2 = offsetMinutes(new Date(t));
  return new Date(off2 === off1 ? t : guess - off2 * 60000);
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function weekdayOf(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return DAY_NAMES[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}
function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}
function daysBetween(a, b) {
  const pa = a.split('-').map(Number); const pb = b.split('-').map(Number);
  return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
}
function isValidDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}
function isValidTime(s) { return typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s); }
/** "13:05" -> "1:05 PM", for text shown to people. Invalid input is returned unchanged. */
function clock12(t) {
  if (!isValidTime(t)) return t || '';
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}
const toMinutes = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

module.exports = { TZ, now, iso, setClock, local, today, zoned, weekdayOf, addDays, daysBetween, isValidDate, isValidTime, toMinutes, clock12, DAY_NAMES };
