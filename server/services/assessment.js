'use strict';
/**
 * Regular (continuous) assessment. CT marks are stored; everything else (best two, attendance
 * marks, Total CA, grade, grade point, position) is computed on every read from the stored marks,
 * the live attendance records and the configured rules, so it is always consistent.
 *
 * Edit rights: Admin (all courses, any time); the assigned teacher (own courses, Running semester).
 * View: any signed-in user for authorised courses. The table never shows student names.
 */
const crypto = require('crypto');
const time = require('../core/time');
const { db, all, get, run } = require('../core/db');
const settings = require('../core/settings');
const audit = require('../core/audit');
const events = require('../core/events');
const { notify, audience } = require('../core/notify');
const { badRequest, forbidden, staleVersion } = require('../core/errors');
const access = require('./access');
const calc = require('./calc');
const importers = require('./importers');

function rules() {
  return { assessment: settings.get('assessment'), attendanceRule: settings.get('attendanceRule'), gradingScale: settings.get('gradingScale') };
}

function canView(user, o) {
  if (['ADMIN', 'STAFF', 'TEACHER'].includes(user.role)) return true; // other teachers & staff: view-only
  if (user.role === 'STUDENT') return access.canViewOffering(user, o);
  return false;
}

function editState(user, o) {
  if (user.role === 'ADMIN') return { canEdit: true };
  if (user.role === 'TEACHER' && access.isAssignedTeacher(user, o.id)) {
    return o.semester_status === 'RUNNING' ? { canEdit: true } : { canEdit: false, reason: `Marks can be edited by the course teacher only while the semester is running (now ${o.semester_status.toLowerCase()}). Contact an Admin for corrections.` };
  }
  return { canEdit: false, reason: 'View only. Only the assigned course teacher or an Admin can edit these marks.' };
}

function computeRows(offeringId) {
  const students = all(`SELECT s.id AS studentId, s.roll_no, s.registration_no, e.type AS enrollment_type, m.ct1, m.ct2, m.ct3, m.version, m.updated_at
                        FROM enrollments e JOIN students s ON s.id = e.student_id
                        LEFT JOIN assessment_marks m ON m.offering_id = e.offering_id AND m.student_id = e.student_id
                        WHERE e.offering_id = ? AND e.status <> 'DROPPED' ORDER BY s.roll_no`, offeringId);
  const att = require('./attendance').totals(offeringId);
  const rows = students.map(s => ({ ...s, ...(att.get(s.studentId) || { present: 0, total: 0 }) }));
  return calc.computeAssessment(rows, rules());
}

function table(offeringId, user) {
  const o = access.offering(offeringId);
  if (!canView(user, o)) throw forbidden('You do not have access to this course.');
  const r = rules();
  const rows = computeRows(offeringId).map(x => ({
    student_id: x.studentId, roll_no: x.roll_no, registration_no: x.registration_no, enrollment_type: x.enrollment_type,
    ct1: x.ct1, ct2: x.ct2, ct3: x.ct3, best_two: x.bestTwo, attendance_percent: x.attendancePercent, attendance_marks: x.attendanceMarks,
    total_ca: x.totalCA, grade: x.grade, grade_point: x.gradePoint, position: x.position, version: x.version || 0, updated_at: x.updated_at || null,
    is_me: user.role === 'STUDENT' && user.student_id === x.studentId,
  }));
  const teachers = all(`SELECT COALESCE(t.name, x.name) AS name FROM course_assignments ca LEFT JOIN teachers t ON t.id = ca.teacher_id
                        LEFT JOIN external_teachers x ON x.id = ca.external_teacher_id WHERE ca.offering_id = ? AND ca.is_active = 1`, offeringId).map(t => t.name);
  return {
    offering: { id: o.id, course_code: o.course_code, title: o.title, credit: o.credit, course_type: o.course_type, semester_id: o.semester_id,
      semester_name: o.semester_name, session_name: o.session_name, semester_status: o.semester_status, teachers },
    rows, ...editState(user, o),
    rules: { ...r.assessment, gradingSource: r.gradingScale.source, gradingRequiresConfirmation: r.gradingScale.requiresConfirmation,
      attendanceSource: r.attendanceRule.source, attendanceRequiresConfirmation: r.attendanceRule.requiresConfirmation, bands: r.gradingScale.bands },
  };
}

function assertEdit(user, offeringId) {
  const o = access.offering(offeringId);
  const st = editState(user, o);
  if (!st.canEdit) throw forbidden(st.reason);
  return o;
}

function checkValue(v, max, field) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > max) throw badRequest(`${field.toUpperCase()} must be between 0 and ${max}.`, { fields: { [field]: `0–${max}` } });
  return Math.round(n * 100) / 100;
}

function applyChange(o, studentId, changes, version, user, nowIso) {
  if (!get("SELECT 1 FROM enrollments WHERE offering_id = ? AND student_id = ? AND status <> 'DROPPED'", o.id, studentId)) throw badRequest('This student is not enrolled in the course.');
  let m = get('SELECT * FROM assessment_marks WHERE offering_id = ? AND student_id = ?', o.id, studentId);
  if (!m) {
    run('INSERT OR IGNORE INTO assessment_marks (id, offering_id, student_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', crypto.randomUUID(), o.id, studentId, nowIso, nowIso);
    m = get('SELECT * FROM assessment_marks WHERE offering_id = ? AND student_id = ?', o.id, studentId);
  }
  if (version !== undefined && version !== null && Number(version) !== 0 && Number(version) !== m.version) throw staleVersion();
  const before = {}; const after = {};
  for (const k of ['ct1', 'ct2', 'ct3']) if (k in changes && changes[k] !== m[k]) { before[k] = m[k]; after[k] = changes[k]; }
  if (!Object.keys(after).length) return null;
  const sets = Object.keys(after).map(k => `${k} = @${k}`).join(', ');
  run(`UPDATE assessment_marks SET ${sets}, updated_by = @user, updated_at = @now, version = version + 1 WHERE id = @id`, { ...after, user: user.id, now: nowIso, id: m.id });
  return { before, after, markId: m.id };
}

function announce(o, studentIds, user) {
  const viewers = [...audience.offeringTeachers(o.id), ...audience.admins()];
  events.sendToUsers(viewers, 'assessment', { offeringId: o.id });
  const sessionStudents = audience.sessionStudents(o.session_id);
  events.sendToUsers(sessionStudents, 'assessment', { offeringId: o.id });
  const hour = time.iso().slice(0, 13);
  const users = studentIds.length ? all(`SELECT id FROM users WHERE student_id IN (${studentIds.map(() => '?').join(',')})`, ...studentIds).map(r => r.id) : [];
  for (const uid of users) {
    notify([uid], { category: 'ASSESSMENT', title: `${o.course_code}: CT marks updated`, body: `Your class test marks in ${o.title} were updated.`,
      link: `/assessment/${o.id}`, dedupeKey: `ct:${o.id}:${uid}:${hour}` });
  }
}

/** Save one student's CT marks (each CT can be saved independently). */
function updateMarks(offeringId, studentId, data, user) {
  const o = assertEdit(user, offeringId);
  const max = settings.get('assessment').ctMax;
  const changes = {};
  for (const k of ['ct1', 'ct2', 'ct3']) if (k in data) changes[k] = checkValue(data[k], max, k);
  const nowIso = time.iso();
  let res;
  db().transaction(() => { res = applyChange(o, studentId, changes, data.version, user, nowIso); })();
  if (res) {
    const st = get('SELECT roll_no FROM students WHERE id = ?', studentId);
    audit.record({ actor: user, module: 'Regular Assessment', action: 'UPDATE_MARKS', recordType: 'assessment_marks', recordId: res.markId,
      recordLabel: `${o.course_code} · Roll ${st.roll_no}`, summary: `Updated ${Object.keys(res.after).map(k => k.toUpperCase()).join(', ')}`, before: res.before, after: res.after });
    announce(o, [studentId], user);
  }
  return table(offeringId, user).rows.find(r => r.student_id === studentId);
}

/** Save several rows at once (grid). Rows with stale versions are reported, others saved. */
function bulkUpdate(offeringId, rows, user) {
  const o = assertEdit(user, offeringId);
  const max = settings.get('assessment').ctMax;
  const nowIso = time.iso();
  const saved = []; const conflicts = [];
  for (const r of rows) {
    const changes = {};
    for (const k of ['ct1', 'ct2', 'ct3']) if (k in r) changes[k] = checkValue(r[k], max, k);
    try {
      let res;
      db().transaction(() => { res = applyChange(o, r.student_id, changes, r.version, user, nowIso); })();
      if (res) saved.push({ studentId: r.student_id, ...res });
    } catch (e) {
      if (e.code === 'STALE_VERSION') conflicts.push(r.student_id); else throw e;
    }
  }
  if (saved.length) {
    const rolls = new Map(all(`SELECT id, roll_no FROM students WHERE id IN (${saved.map(() => '?').join(',')})`, ...saved.map(s => s.studentId)).map(s => [s.id, s.roll_no]));
    audit.record({ actor: user, module: 'Regular Assessment', action: 'UPDATE_MARKS', recordType: 'course_offering', recordId: o.id,
      recordLabel: `${o.course_code} (${o.semester_name}, ${o.session_name})`, summary: `Updated CT marks of ${saved.length} student(s)`,
      before: saved.map(s => ({ roll: rolls.get(s.studentId), ...s.before })), after: saved.map(s => ({ roll: rolls.get(s.studentId), ...s.after })) });
    announce(o, saved.map(s => s.studentId), user);
  }
  return { saved: saved.length, conflicts, table: table(offeringId, user) };
}

// ------------------------------------------------------------------ import (CSV / Excel)
const ALIASES = {
  roll: ['roll', 'rollno', 'rollnumber', 'studentroll', 'id', 'studentid'],
  registration: ['reg', 'regno', 'registration', 'registrationno', 'registrationnumber'],
  ct1: ['ct1', 'classtest1', 'test1', 'ct01'],
  ct2: ['ct2', 'classtest2', 'test2', 'ct02'],
  ct3: ['ct3', 'classtest3', 'test3', 'ct03'],
};

async function importPreview(offeringId, file, user) {
  const o = assertEdit(user, offeringId);
  const ext = (String(file.originalname || '').split('.').pop() || '').toLowerCase();
  if (!['csv', 'xlsx'].includes(ext)) throw badRequest('Upload a .csv or .xlsx file (save older .xls files as .xlsx first).');
  const rows = await importers.readRows(file.buffer, ext);
  const m = importers.mapColumns(rows, ALIASES, { requiredAny: ['roll'] });
  if (!m) throw badRequest('No "Roll" column was found. The first rows must contain a header with Roll and CT1/CT2/CT3 columns.');
  if (!['ct1', 'ct2', 'ct3'].some(k => m.map[k] !== undefined)) throw badRequest('No CT1/CT2/CT3 columns were found.');
  const max = settings.get('assessment').ctMax;
  const enrolled = all(`SELECT s.id, s.roll_no, s.registration_no FROM enrollments e JOIN students s ON s.id = e.student_id
                        WHERE e.offering_id = ? AND e.status <> 'DROPPED'`, offeringId);
  const byRoll = new Map(enrolled.map(s => [s.roll_no, s]));
  const current = new Map(all('SELECT * FROM assessment_marks WHERE offering_id = ?', offeringId).map(x => [x.student_id, x]));
  const out = []; const seen = new Set();
  for (let i = m.headerRow + 1; i < rows.length; i++) {
    const r = rows[i];
    const roll = String(r[m.map.roll] || '').replace(/\.0$/, '').trim();
    if (!roll) continue;
    const row = { line: i + 1, roll_no: roll, registration_no: m.map.registration !== undefined ? String(r[m.map.registration] || '').trim() : null, issues: [], status: 'OK' };
    const st = byRoll.get(roll);
    if (!st) { row.status = 'ERROR'; row.issues.push('Roll is not enrolled in this course (extra ID) — it will not be imported.'); }
    else if (row.registration_no && row.registration_no !== st.registration_no) { row.status = 'ERROR'; row.issues.push(`Registration number does not match roll ${roll} (expected ${st.registration_no}).`); }
    if (seen.has(roll)) { row.status = 'ERROR'; row.issues.push('Duplicate roll in the file.'); }
    seen.add(roll);
    for (const k of ['ct1', 'ct2', 'ct3']) {
      if (m.map[k] === undefined) continue;
      const raw = String(r[m.map[k]] ?? '').trim();
      if (raw === '' || /^(ab|absent|-)$/i.test(raw)) { row[k] = null; continue; }
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0 || n > max) { row.status = 'ERROR'; row.issues.push(`${k.toUpperCase()} "${raw}" is not a number between 0 and ${max}.`); row[k] = raw; continue; }
      row[k] = Math.round(n * 100) / 100;
      const cur = st && current.get(st.id);
      if (cur && cur[k] !== null && cur[k] !== row[k] && row.status !== 'ERROR') { row.issues.push(`${k.toUpperCase()} will change ${cur[k]} → ${row[k]}.`); if (row.status === 'OK') row.status = 'CHANGE'; }
    }
    if (st) row.student_id = st.id;
    out.push(row);
  }
  const missing = enrolled.filter(s => !seen.has(s.roll_no)).map(s => s.roll_no).sort();
  return {
    offering: { id: o.id, course_code: o.course_code, title: o.title },
    columns: Object.keys(m.map).filter(k => k.startsWith('ct')), ignoredColumns: m.ignored, rows: out, missingRolls: missing,
    summary: { total: out.length, ok: out.filter(r => r.status !== 'ERROR').length, errors: out.filter(r => r.status === 'ERROR').length, changes: out.filter(r => r.status === 'CHANGE').length, missing: missing.length },
  };
}

/** Apply previewed rows (re-validated on the server; rows with errors are never applied). */
function importConfirm(offeringId, rows, columns, user) {
  const o = assertEdit(user, offeringId);
  const max = settings.get('assessment').ctMax;
  const enrolled = new Map(all(`SELECT s.id, s.roll_no, s.registration_no FROM enrollments e JOIN students s ON s.id = e.student_id
                                WHERE e.offering_id = ? AND e.status <> 'DROPPED'`, offeringId).map(s => [s.roll_no, s]));
  const cols = (columns || []).filter(c => ['ct1', 'ct2', 'ct3'].includes(c));
  const nowIso = time.iso();
  const applied = []; const skipped = [];
  const seen = new Set();
  db().transaction(() => {
    for (const r of rows) {
      const st = enrolled.get(String(r.roll_no));
      if (!st || seen.has(st.roll_no) || (r.registration_no && r.registration_no !== st.registration_no)) { skipped.push(r.roll_no); continue; }
      seen.add(st.roll_no);
      const changes = {};
      try { for (const k of cols) changes[k] = checkValue(r[k], max, k); } catch { skipped.push(r.roll_no); continue; }
      const res = applyChange(o, st.id, changes, null, user, nowIso);
      if (res) applied.push({ roll: st.roll_no, studentId: st.id, ...res });
    }
  })();
  audit.record({ actor: user, module: 'Regular Assessment', action: 'IMPORT', recordType: 'course_offering', recordId: o.id,
    recordLabel: `${o.course_code} (${o.semester_name}, ${o.session_name})`, summary: `Imported CT marks: ${applied.length} student(s) changed, ${skipped.length} row(s) skipped`,
    before: applied.map(a => ({ roll: a.roll, ...a.before })), after: applied.map(a => ({ roll: a.roll, ...a.after })) });
  if (applied.length) announce(o, applied.map(a => a.studentId), user);
  return { applied: applied.length, skipped, table: table(offeringId, user) };
}

/** A student's assessment results across courses (student portal / history). */
function forStudent(studentId) {
  const offerings = all(`SELECT o.id, o.course_code, o.title, o.credit, se.name AS semester_name, se.id AS semester_id, se.seq, se.status AS semester_status
                         FROM enrollments e JOIN course_offerings o ON o.id = e.offering_id JOIN semesters se ON se.id = o.semester_id
                         WHERE e.student_id = ? AND e.status <> 'DROPPED' ORDER BY se.seq DESC, o.sort_order`, studentId);
  return offerings.map(o => {
    const row = computeRows(o.id).find(r => r.studentId === studentId) || {};
    return { offering_id: o.id, course_code: o.course_code, title: o.title, credit: o.credit, semester_name: o.semester_name, semester_id: o.semester_id,
      semester_status: o.semester_status, ct1: row.ct1 ?? null, ct2: row.ct2 ?? null, ct3: row.ct3 ?? null, best_two: row.bestTwo ?? null,
      attendance_marks: row.attendanceMarks ?? null, attendance_percent: row.attendancePercent ?? null, total_ca: row.totalCA ?? null,
      grade: row.grade ?? null, grade_point: row.gradePoint ?? null, position: row.position ?? null };
  });
}

module.exports = { table, updateMarks, bulkUpdate, importPreview, importConfirm, forStudent, computeRows, editState };
