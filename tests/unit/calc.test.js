'use strict';
process.env.NODE_ENV = 'test';
process.env.SKIP_ENV_FILE = '1';

const test = require('node:test');
const assert = require('node:assert/strict');
const calc = require('../../server/services/calc');
const { DEFAULTS } = require('../../server/core/settings');

test('academic structure names and sequence numbers', () => {
  assert.equal(calc.termCode(2, 1), 'Y2S1');
  assert.equal(calc.semesterName(1, 2), '1st Year 2nd Semester');
  assert.equal(calc.semesterName(4, 1), '4th Year 1st Semester');
  assert.equal(calc.shortTerm(3, 2), '3-2');
  assert.equal(calc.sessionName(2025), '2025-2026');
  for (let seq = 1; seq <= 8; seq++) {
    const { year, term } = calc.fromSeq(seq);
    assert.equal(calc.seqOf(year, term), seq);
  }
});

test('roll numbers use the YYDDRR format', () => {
  // Default (needs department confirmation): the second year of the session, as in the specification's examples.
  assert.equal(calc.rollYearFor(2022), '23');
  assert.equal(calc.rollYearFor(2022, 'FIRST_YEAR'), '22');
  assert.equal(calc.rollNumber('23', '01', 1), '230101');
  assert.equal(calc.rollNumber('23', '01', 45), '230145');
  assert.throws(() => calc.rollNumber('23', '01', 0));
  assert.throws(() => calc.rollNumber('23', '01', 100));
  assert.throws(() => calc.rollNumber('2023', '01', 1));
  assert.throws(() => calc.rollNumber('23', '1', 1));
  assert.deepEqual(calc.parseRoll('230145'), { rollYear: '23', deptCode: '01', serial: 45 });
  assert.equal(calc.parseRoll('23014'), null);
  assert.equal(calc.parseRoll('abc'), null);
  assert.equal(calc.parseRoll(''), null);
});

test('semester status is derived from the dates', () => {
  assert.equal(calc.statusFromDates(null, null, '2026-01-01'), 'UPCOMING');
  assert.equal(calc.statusFromDates('2026-01-10', '2026-06-30', '2026-01-09'), 'UPCOMING');
  assert.equal(calc.statusFromDates('2026-01-10', '2026-06-30', '2026-01-10'), 'RUNNING');
  assert.equal(calc.statusFromDates('2026-01-10', '2026-06-30', '2026-06-29'), 'RUNNING');
  assert.equal(calc.statusFromDates('2026-01-10', '2026-06-30', '2026-06-30'), 'COMPLETED');
  assert.equal(calc.statusFromDates('2026-01-10', null, '2027-01-01'), 'RUNNING', 'no end date: stays running');
});

test('best class-test total ignores missing tests', () => {
  assert.equal(calc.bestCtTotal([8, 3, 9], 2), 17);
  assert.equal(calc.bestCtTotal([8, null, undefined], 2), 8);
  assert.equal(calc.bestCtTotal([null, null, null], 2), 0);
  assert.equal(calc.bestCtTotal([7.5, 7.25, 1], 2), 14.75);
  assert.equal(calc.bestCtTotal(['', 5, 'x'], 2), 5);
});

test('attendance percentage and marks follow the configured rule', () => {
  const rule = DEFAULTS.attendanceRule;
  assert.equal(calc.attendancePercent(0, 0), null, 'no classes recorded: no percentage');
  assert.equal(calc.attendancePercent(2, 3), 66.67);
  assert.equal(calc.attendanceMarks(100, rule), 10);
  assert.equal(calc.attendanceMarks(90, rule), 10);
  assert.equal(calc.attendanceMarks(89.5, rule), 9, 'fractions are not rounded up by default');
  assert.equal(calc.attendanceMarks(89.5, { ...rule, percentRounding: 'ROUND' }), 10);
  assert.equal(calc.attendanceMarks(60, rule), 4);
  assert.equal(calc.attendanceMarks(59.99, rule), 0);
  assert.equal(calc.attendanceMarks(null, rule), 0);
});

test('grades come from the configured scale', () => {
  const scale = DEFAULTS.gradingScale;
  assert.deepEqual(calc.gradeFor(24, 30, scale), { grade: 'A+', gradePoint: 4, percent: 80 });
  assert.equal(calc.gradeFor(15, 30, scale).grade, 'C+');
  assert.equal(calc.gradeFor(11.9, 30, scale).grade, 'F');
  assert.deepEqual(calc.gradeFor(null, 30, scale), { grade: null, gradePoint: null, percent: null });
});

test('positions use standard competition ranking (1, 2, 2, 4)', () => {
  assert.deepEqual(calc.competitionRank([25, 20, 20, 10]), [1, 2, 2, 4]);
  assert.deepEqual(calc.competitionRank([10, null, 30]), [2, null, 1]);
  assert.deepEqual(calc.competitionRank([]), []);
});

test('regular assessment table', () => {
  const rows = calc.computeAssessment([
    { studentId: 'a', ct1: 8, ct2: 9, ct3: 2, present: 10, total: 10 },
    { studentId: 'b', ct1: 5, ct2: null, ct3: null, present: 6, total: 10 },
    { studentId: 'c', ct1: null, ct2: null, ct3: null, present: 0, total: 0 },
  ], { assessment: DEFAULTS.assessment, attendanceRule: DEFAULTS.attendanceRule, gradingScale: DEFAULTS.gradingScale });
  const [a, b, c] = rows;
  assert.equal(a.bestTwo, 17); assert.equal(a.attendanceMarks, 10); assert.equal(a.totalCA, 27); assert.equal(a.position, 1); assert.equal(a.ctEntered, 3);
  assert.equal(b.bestTwo, 5); assert.equal(b.attendancePercent, 60); assert.equal(b.attendanceMarks, 4); assert.equal(b.totalCA, 9); assert.equal(b.position, 2);
  assert.equal(c.attendancePercent, null); assert.equal(c.ctEntered, 0); assert.equal(c.totalCA, 0);
});

test('routine periods covered by a class never cross the break', () => {
  const periods = DEFAULTS.routine.periods;
  assert.deepEqual(calc.coveredPeriods(periods, 'p2', 3).map(p => p.id), ['p2', 'p3', 'p4']);
  assert.equal(calc.coveredPeriods(periods, 'p4', 2), null, 'would run into the break');
  assert.equal(calc.coveredPeriods(periods, 'break', 1), null);
  assert.equal(calc.coveredPeriods(periods, 'p7', 2), null, 'past the last period');
  assert.equal(calc.coveredPeriods(periods, 'nope', 1), null);
});

test('teacher short codes', () => {
  assert.equal(calc.teacherShortCode('Md. Shafiul Azam'), 'MSA');
  assert.equal(calc.teacherShortCode('Dr. Md. Abdur Rahim'), 'Dr. MAR');
  assert.equal(calc.teacherShortCode(''), '');
});
