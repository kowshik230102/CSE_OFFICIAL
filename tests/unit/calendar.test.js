'use strict';
process.env.NODE_ENV = 'test';
process.env.SKIP_ENV_FILE = '1';

const test = require('node:test');
const assert = require('node:assert/strict');
const calendar = require('../../server/services/calendar');

const dates = (line, year = 2025) => calendar.findDates(line, year).map(d => ({ from: d.from, to: d.to, flags: d.flags }));

test('recognises the common date formats (day first, as used in Bangladesh)', () => {
  assert.deepEqual(dates('Classes will start on 12 January 2025'), [{ from: '2025-01-12', to: null, flags: [] }]);
  assert.deepEqual(dates('Classes start on 12th of Jan, 2025'), [{ from: '2025-01-12', to: null, flags: [] }]);
  assert.deepEqual(dates('Last class: March 5, 2025'), [{ from: '2025-03-05', to: null, flags: [] }]);
  assert.deepEqual(dates('Semester final exam 20/04/2025'), [{ from: '2025-04-20', to: null, flags: [] }]);
});

test('recognises date ranges', () => {
  assert.deepEqual(dates('Mid-term examination: 12-15 January 2025'), [{ from: '2025-01-12', to: '2025-01-15', flags: [] }]);
  assert.deepEqual(dates('Eid-ul-Fitr vacation 28 March to 3 April 2025'), [{ from: '2025-03-28', to: '2025-04-03', flags: [] }]);
  assert.deepEqual(dates('Final exam January 12-15, 2025'), [{ from: '2025-01-12', to: '2025-01-15', flags: [] }]);
});

test('uncertain dates are flagged for review instead of being silently trusted', () => {
  assert.deepEqual(dates('Form fill-up 01/02/25'), [{ from: '2025-02-01', to: null, flags: ['DAY_FIRST_ASSUMED', 'TWO_DIGIT_YEAR'] }]);
  assert.deepEqual(dates('Result publication 04/20/2025'), [{ from: '2025-04-20', to: null, flags: ['MONTH_FIRST'] }]);
  assert.deepEqual(dates('Victory Day 16 December'), [{ from: '2025-12-16', to: null, flags: ['YEAR_INFERRED'] }]);
  assert.deepEqual(dates('Victory Day 16 December', null), [], 'without any year in the document no date is produced');
  assert.deepEqual(dates('Holiday on 31 February 2025'), [], 'impossible dates are rejected');
});

test('event titles are classified', () => {
  assert.equal(calendar.classify('Commencement of classes'), 'SEMESTER_START');
  assert.equal(calendar.classify('Semester will end'), 'SEMESTER_END');
  assert.equal(calendar.classify('Next semester begins'), 'NEXT_SEMESTER_START');
  assert.equal(calendar.classify('Last day of classes'), 'CLASS_END');
  assert.equal(calendar.classify('Mid-term exam'), 'EXAM');
  assert.equal(calendar.classify('Eid holiday'), 'HOLIDAY');
  assert.equal(calendar.classify('Result publication'), 'RESULT');
  assert.equal(calendar.classify('Annual sports'), 'OTHER');
});

test('extracts the key semester dates from a calendar text', () => {
  const text = [
    'ACADEMIC CALENDAR 2025 - 1st Year 1st Semester',
    'Commencement of classes 12 January 2025',
    'Last class 30 April 2025',
    'Semester final examination 10-24 May 2025',
    'Semester ends 31 May 2025',
    'Next semester classes start 15 June 2025',
    'Victory Day (holiday) 16 December',
  ].join('\n');
  const r = calendar.extractRules(text);
  assert.equal(r.semester_start, '2025-01-12');
  assert.equal(r.semester_end, '2025-05-31', 'the semester end is not taken from the last class date');
  assert.equal(r.next_semester_start, '2025-06-15');
  assert.deepEqual(r.candidates.class_end, ['2025-04-30']);
  const exam = r.events.find(e => e.kind === 'EXAM');
  assert.equal(exam.start_date, '2025-05-10');
  assert.equal(exam.end_date, '2025-05-24');
  const victory = r.events.find(e => e.kind === 'HOLIDAY');
  assert.deepEqual(victory.flags, ['YEAR_INFERRED']);
  const issues = calendar.analyze(r, null, {});
  assert.equal(issues.filter(i => i.level === 'error').length, 0);
  assert.ok(issues.some(i => i.level === 'warning' && /no year/.test(i.message)), 'the inferred year is reported');
});

test('missing or conflicting dates are never invented', () => {
  const r = calendar.extractRules('Classes start 12 January 2025\nClasses start 19 January 2025\nHoliday 21 February 2025');
  assert.equal(r.semester_start, null, 'two different start dates: none is chosen');
  assert.deepEqual(r.candidates.semester_start, ['2025-01-12', '2025-01-19']);
  assert.equal(r.semester_end, null, 'no end date in the text: left empty');
  assert.equal(r.next_semester_start, null);
  const issues = calendar.analyze(r, null, {});
  assert.deepEqual(issues.filter(i => i.level === 'error').map(i => i.field).sort(), ['semester_end', 'semester_start']);
  assert.ok(issues.find(i => i.field === 'semester_start').message.includes('2025-01-12, 2025-01-19'));
  assert.ok(issues.some(i => i.level === 'warning' && i.field === 'next_semester_start'));
});

test('review checks dates entered by people', () => {
  const issues = calendar.analyze({ semester_start: '2025-06-01', semester_end: '2025-01-01', next_semester_start: '2025-03-01', events: [
    { title: 'Exam', kind: 'EXAM', start_date: '2025-02-30', end_date: null, flags: [] },
    { title: '', kind: 'WHATEVER', start_date: '2025-02-01', end_date: '2025-01-01', flags: [] },
  ] }, null, {});
  const fields = issues.filter(i => i.level === 'error').map(i => i.field);
  for (const f of ['semester_end', 'events.0.start_date', 'events.1.title', 'events.1.kind', 'events.1.end_date']) assert.ok(fields.includes(f), `expected an error for ${f}`);
});
