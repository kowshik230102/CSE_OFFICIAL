'use strict';
process.env.NODE_ENV = 'test';
process.env.SKIP_ENV_FILE = '1';
delete process.env.APP_TIMEZONE;

const test = require('node:test');
const assert = require('node:assert/strict');
const time = require('../../server/core/time');

test('the institution time zone is Asia/Dhaka (UTC+6, no daylight saving)', () => {
  assert.equal(time.TZ, 'Asia/Dhaka');
  assert.equal(time.zoned('2026-12-07', '09:00').toISOString(), '2026-12-07T03:00:00.000Z');
  assert.equal(time.zoned('2026-06-15', '00:30').toISOString(), '2026-06-14T18:30:00.000Z');
  const l = time.local(new Date('2026-12-06T18:30:00Z'));
  assert.equal(l.date, '2026-12-07', 'after 18:00 UTC it is already the next day in Dhaka');
  assert.equal(l.time, '00:30');
  assert.equal(l.weekday, 'Monday');
});

test('calendar arithmetic', () => {
  assert.equal(time.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(time.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(time.addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(time.daysBetween('2026-01-01', '2026-12-31'), 364);
  assert.equal(time.weekdayOf('2026-12-07'), 'Monday');
  assert.equal(time.weekdayOf('2026-12-12'), 'Saturday');
});

test('date and time validation', () => {
  assert.equal(time.isValidDate('2028-02-29'), true);
  assert.equal(time.isValidDate('2027-02-29'), false);
  assert.equal(time.isValidDate('2026-13-01'), false);
  assert.equal(time.isValidDate('07/12/2026'), false);
  assert.equal(time.isValidDate(null), false);
  assert.equal(time.isValidTime('09:05'), true);
  assert.equal(time.isValidTime('23:59'), true);
  assert.equal(time.isValidTime('24:00'), false);
  assert.equal(time.isValidTime('9:05'), false);
  assert.equal(time.toMinutes('13:05'), 785);
});

test('12-hour clock for messages', () => {
  assert.equal(time.clock12('09:15'), '9:15 AM');
  assert.equal(time.clock12('12:00'), '12:00 PM');
  assert.equal(time.clock12('00:05'), '12:05 AM');
  assert.equal(time.clock12('13:05'), '1:05 PM');
  assert.equal(time.clock12('bad'), 'bad');
  assert.equal(time.clock12(null), '');
});

test('the test clock override is refused outside tests', () => {
  const saved = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try { assert.throws(() => time.setClock('2026-01-01T00:00:00Z')); } finally { process.env.NODE_ENV = saved; }
  time.setClock('2026-01-01T00:00:00Z');
  assert.equal(time.today(), '2026-01-01');
  time.setClock(null);
});
