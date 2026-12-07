'use strict';
/**
 * Pure business-rule calculations (no database access) — unit tested in tests/unit.
 */

// ------------------------------------------------------------------ academic structure
const ORD = ['', '1st', '2nd', '3rd', '4th'];
const termCode = (year, term) => `Y${year}S${term}`;
const semesterName = (year, term) => `${ORD[year]} Year ${ORD[term]} Semester`;
const shortTerm = (year, term) => `${year}-${term}`;
const seqOf = (year, term) => (year - 1) * 2 + term;
const fromSeq = seq => ({ year: Math.ceil(seq / 2), term: seq % 2 === 1 ? 1 : 2 });
const sessionName = startYear => `${startYear}-${startYear + 1}`;

// ------------------------------------------------------------------ roll numbers (YYDDRR)
function rollYearFor(startYear, yearSource = 'SECOND_YEAR') {
  const y = yearSource === 'FIRST_YEAR' ? startYear : startYear + 1;
  return String(y % 100).padStart(2, '0');
}
function rollNumber(rollYear, deptCode, serial, digits = 2) {
  if (!/^\d{2}$/.test(String(rollYear))) throw new Error('Invalid roll year');
  if (!/^\d{2}$/.test(String(deptCode))) throw new Error('Invalid department code');
  if (!Number.isInteger(serial) || serial < 1 || serial >= 10 ** digits) throw new Error(`Serial must be between 1 and ${10 ** digits - 1}`);
  return `${rollYear}${deptCode}${String(serial).padStart(digits, '0')}`;
}
function parseRoll(roll, digits = 2) {
  const m = String(roll || '').trim().match(new RegExp(`^(\\d{2})(\\d{2})(\\d{${digits}})$`));
  if (!m) return null;
  return { rollYear: m[1], deptCode: m[2], serial: Number(m[3]) };
}

// ------------------------------------------------------------------ semester lifecycle
/**
 * Date-derived status. Before start: UPCOMING; start <= today < end: RUNNING; today >= end: COMPLETED.
 * Missing start date => UPCOMING. Missing end date => RUNNING once started.
 */
function statusFromDates(startDate, endDate, today) {
  if (!startDate || today < startDate) return 'UPCOMING';
  if (endDate && today >= endDate) return 'COMPLETED';
  return 'RUNNING';
}

// ------------------------------------------------------------------ assessment
const round2 = n => Math.round(n * 100) / 100;

/** Sum of the best `bestOf` entered CT marks (missing CTs are not counted). */
function bestCtTotal(cts, bestOf = 2) {
  const vals = cts.filter(v => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v))).map(Number);
  vals.sort((a, b) => b - a);
  return round2(vals.slice(0, bestOf).reduce((s, v) => s + v, 0));
}

function attendancePercent(present, total) {
  if (!total) return null;
  return round2((present / total) * 100);
}

/** Attendance marks from the configured band table (syllabus §8.6 by default). */
function attendanceMarks(percent, rule) {
  if (percent === null || percent === undefined) return 0;
  let p = Number(percent);
  if (rule.percentRounding === 'ROUND') p = Math.round(p);
  else if (rule.percentRounding === 'FLOOR') p = Math.floor(p);
  const bands = [...rule.bands].sort((a, b) => b.minPercent - a.minPercent);
  for (const b of bands) if (p >= b.minPercent) return b.marks;
  return 0;
}

/** Letter grade & grade point from the configured scale (percentage of max). */
function gradeFor(total, max, scale) {
  if (total === null || total === undefined || !max) return { grade: null, gradePoint: null, percent: null };
  const percent = round2((total / max) * 100);
  const bands = [...scale.bands].sort((a, b) => b.minPercent - a.minPercent);
  for (const b of bands) if (percent >= b.minPercent) return { grade: b.grade, gradePoint: b.gradePoint, percent };
  const last = bands[bands.length - 1];
  return { grade: last.grade, gradePoint: last.gradePoint, percent };
}

/** Standard competition ranking ("1224"): equal values share a position, next position skips. */
function competitionRank(values) {
  const indexed = values.map((v, i) => ({ v, i })).filter(x => x.v !== null && x.v !== undefined);
  indexed.sort((a, b) => b.v - a.v);
  const ranks = new Array(values.length).fill(null);
  indexed.forEach((x, pos) => {
    ranks[x.i] = pos > 0 && indexed[pos - 1].v === x.v ? ranks[indexed[pos - 1].i] : pos + 1;
  });
  return ranks;
}

/**
 * Compute the full regular-assessment table for one course offering.
 * rows: [{ studentId, ct1, ct2, ct3, present, total }]
 */
function computeAssessment(rows, { assessment, attendanceRule, gradingScale }) {
  const computed = rows.map(r => {
    const best = bestCtTotal([r.ct1, r.ct2, r.ct3], assessment.bestOf);
    const pct = attendancePercent(r.present || 0, r.total || 0);
    const att = attendanceMarks(pct, attendanceRule);
    const total = round2(best + att);
    const g = gradeFor(total, assessment.totalMax, gradingScale);
    const ctEntered = [r.ct1, r.ct2, r.ct3].filter(v => v !== null && v !== undefined).length;
    return { ...r, bestTwo: best, attendancePercent: pct, attendanceMarks: att, totalCA: total, grade: g.grade, gradePoint: g.gradePoint, ctEntered };
  });
  const ranks = competitionRank(computed.map(c => c.totalCA));
  computed.forEach((c, i) => { c.position = ranks[i]; });
  return computed;
}

// ------------------------------------------------------------------ routine helpers
function coveredPeriods(periods, startId, span) {
  const idx = periods.findIndex(p => p.id === startId);
  if (idx < 0 || periods[idx].isBreak) return null;
  const out = [];
  for (let i = 0; i < span; i++) {
    const p = periods[idx + i];
    if (!p || p.isBreak) return null;
    out.push(p);
  }
  return out;
}

/** Teacher short code from a name (e.g. "Md. Shafiul Azam" -> "MSA", "Dr. Md. Abdur Rahim" -> "Dr. MAR"). */
function teacherShortCode(name) {
  if (!name) return '';
  const n = name.trim();
  const isDr = /^dr\.?\s/i.test(n);
  const cleaned = n.replace(/^(dr|prof|professor|mr|mrs|ms|engr)\.?\s+/i, '').replace(/[()]/g, '');
  const initials = cleaned.split(/[\s.\-]+/).filter(Boolean).map(p => p[0].toUpperCase()).join('');
  return (isDr ? 'Dr. ' : '') + (initials || n.slice(0, 3).toUpperCase());
}

module.exports = {
  termCode, semesterName, shortTerm, seqOf, fromSeq, sessionName,
  rollYearFor, rollNumber, parseRoll, statusFromDates,
  round2, bestCtTotal, attendancePercent, attendanceMarks, gradeFor, competitionRank, computeAssessment,
  coveredPeriods, teacherShortCode,
};
