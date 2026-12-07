'use strict';
/**
 * Attendance. The mobile view (one student at a time, auto-advance, auto-save, resume from the
 * saved cursor) and the laptop grid use the same records. UNIQUE(offering, student, date) prevents
 * duplicates; an offering already identifies session + semester + course.
 *
 * Percentage = present / dates on which the student has a record. Marks use the configured rule
 * (syllabus §8.6 bands). Regular Assessment reads these values live, so a change here immediately
 * updates attendance marks, Total CA, grade, grade point and position.
 *
 * Audit: starting a date, every correction of an existing record, bulk changes and date removal
 * are audited. First-time marks are stored with recorded_by/recorded_at on the record itself.
 */
const crypto = require('crypto');
const time = require('../core/time');
const { db, all, get, run, insert } = require('../core/db');
const settings = require('../core/settings');
const audit = require('../core/audit');
const events = require('../core/events');
const { notify, audience } = require('../core/notify');
const { badRequest, notFound, forbidden } = require('../core/errors');
const access = require('./access');
const calc = require('./calc');

function roster(offeringId) {
  return all(`SELECT s.id, s.roll_no, s.registration_no, s.name, e.type AS enrollment_type FROM enrollments e JOIN students s ON s.id = e.student_id
              WHERE e.offering_id = ? AND e.status <> 'DROPPED' ORDER BY s.roll_no`, offeringId);
}

function assertView(user, offeringId) {
  const o = access.offering(offeringId);
  if (['ADMIN', 'STAFF'].includes(user.role)) return o;
  if (user.role === 'TEACHER' && access.isAssignedTeacher(user, offeringId)) return o;
  throw forbidden('Only the assigned teacher, Staff or an Admin can view the attendance sheet of this course.');
}

function checkDate(o, date) {
  if (!time.isValidDate(date)) throw badRequest('Choose a valid date.');
  if (date > time.today()) throw badRequest('Attendance cannot be taken for a future date.');
  if (o.start_date && date < o.start_date) throw badRequest(`The semester starts on ${o.start_date}.`);
}

function notifyChange(o, studentIds, payload) {
  const teacherUsers = audience.offeringTeachers(o.id);
  events.sendToUsers([...teacherUsers, ...audience.admins()], 'attendance', { offeringId: o.id, ...payload });
  if (studentIds && studentIds.length) {
    const studentUsers = all(`SELECT id FROM users WHERE student_id IN (${studentIds.map(() => '?').join(',')})`, ...studentIds).map(r => r.id);
    events.sendToUsers(studentUsers, 'attendance', { offeringId: o.id, date: payload.date });
  }
  events.sendToUsers([...teacherUsers, ...audience.admins()], 'assessment', { offeringId: o.id });
}

function dateRow(offeringId, date) {
  return get('SELECT * FROM attendance_dates WHERE offering_id = ? AND class_date = ?', offeringId, date);
}

/** Per-student totals over all dates of the course. */
function totals(offeringId) {
  const rows = all(`SELECT student_id, SUM(status = 'P') AS present, COUNT(*) AS total FROM attendance_records WHERE offering_id = ? GROUP BY student_id`, offeringId);
  return new Map(rows.map(r => [r.student_id, { present: r.present || 0, total: r.total || 0 }]));
}

function sheetStats(offeringId, date, students) {
  const recs = all('SELECT student_id, status FROM attendance_records WHERE offering_id = ? AND class_date = ?', offeringId, date);
  const map = new Map(recs.map(r => [r.student_id, r.status]));
  const present = recs.filter(r => r.status === 'P').length;
  const course = get(`SELECT SUM(status = 'P') AS p, COUNT(*) AS n FROM attendance_records WHERE offering_id = ?`, offeringId);
  return {
    map,
    stats: {
      total: students.length, completed: recs.length, remaining: Math.max(0, students.length - recs.length), present, absent: recs.length - present,
      datePercent: calc.attendancePercent(present, recs.length), coursePercent: calc.attendancePercent(course.p || 0, course.n || 0),
    },
  };
}

/** Mobile sheet for one date: roster with statuses, resume cursor and progress. */
function sheet(offeringId, date, user) {
  const o = assertView(user, offeringId);
  const students = roster(offeringId);
  const d = dateRow(offeringId, date);
  const { map, stats } = sheetStats(offeringId, date, students);
  const tot = totals(offeringId);
  let cursor = d && d.cursor_student_id;
  if (!cursor || !students.some(s => s.id === cursor)) {
    const firstUnmarked = students.find(s => !map.has(s.id));
    cursor = firstUnmarked ? firstUnmarked.id : null;
  }
  return {
    offering: { id: o.id, course_code: o.course_code, title: o.title, semester_name: o.semester_name, session_name: o.session_name, semester_status: o.semester_status },
    date, started: !!d, started_at: d ? d.started_at : null, cursor,
    students: students.map(s => {
      const t = tot.get(s.id) || { present: 0, total: 0 };
      return { ...s, status: map.get(s.id) || null, present: t.present, total: t.total, percent: calc.attendancePercent(t.present, t.total) };
    }),
    stats,
  };
}

/** Start (or reopen) attendance for a date. Stops class reminders for that class. */
function start(offeringId, date, user) {
  const o = access.assertTeach(user, offeringId, { requireRunning: true, action: 'take attendance' });
  checkDate(o, date);
  if (!dateRow(offeringId, date)) {
    const nowIso = time.iso();
    let instanceId = null;
    if (date === time.today()) instanceId = require('./classes').onAttendanceStarted(offeringId, date, user);
    else {
      const ci = get("SELECT id FROM class_instances WHERE offering_id = ? AND class_date = ? AND status = 'SCHEDULED' ORDER BY start_at LIMIT 1", offeringId, date);
      instanceId = ci ? ci.id : null;
    }
    run(`INSERT OR IGNORE INTO attendance_dates (id, offering_id, class_date, class_instance_id, started_by, started_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      crypto.randomUUID(), offeringId, date, instanceId, user.id, nowIso, nowIso);
    audit.record({ actor: user, module: 'Attendance', action: 'START', recordType: 'attendance_date', recordId: `${offeringId}:${date}`,
      recordLabel: `${o.course_code} · ${date}`, summary: `Started attendance for ${o.course_code} (${o.semester_name}, ${o.session_name}) on ${date}` });
  } else if (date === time.today()) {
    require('./classes').onAttendanceStarted(offeringId, date, user);
  }
  return sheet(offeringId, date, user);
}

function upsert(o, date, studentId, status, user, nowIso) {
  const existing = get('SELECT * FROM attendance_records WHERE offering_id = ? AND student_id = ? AND class_date = ?', o.id, studentId, date);
  if (existing) {
    if (existing.status === status) return { changed: false, corrected: false, before: existing.status };
    run('UPDATE attendance_records SET status = ?, recorded_by = ?, updated_at = ?, version = version + 1 WHERE id = ?', status, user.id, nowIso, existing.id);
    return { changed: true, corrected: true, before: existing.status };
  }
  const d = dateRow(o.id, date);
  insert('attendance_records', { id: crypto.randomUUID(), offering_id: o.id, attendance_date_id: d.id, student_id: studentId, class_date: date,
    status, recorded_by: user.id, recorded_at: nowIso, updated_at: nowIso });
  return { changed: true, corrected: false, before: null };
}

/** Mark one student (mobile). Saves immediately and advances the cursor. */
function mark(offeringId, date, studentId, status, user, { advance = true } = {}) {
  if (!['P', 'A'].includes(status)) throw badRequest('Status must be P (present) or A (absent).');
  const o = access.assertTeach(user, offeringId, { requireRunning: true, action: 'take attendance' });
  checkDate(o, date);
  const students = roster(offeringId);
  const idx = students.findIndex(s => s.id === studentId);
  if (idx < 0) throw badRequest('This student is not enrolled in the course.');
  if (!dateRow(offeringId, date)) start(offeringId, date, user);
  const nowIso = time.iso();
  let result;
  db().transaction(() => {
    result = upsert(o, date, studentId, status, user, nowIso);
    const next = advance ? (students[idx + 1] ? students[idx + 1].id : null) : studentId;
    run('UPDATE attendance_dates SET cursor_student_id = ?, updated_at = ? WHERE offering_id = ? AND class_date = ?', next, nowIso, offeringId, date);
  })();
  const st = students[idx];
  if (result.corrected) {
    audit.record({ actor: user, module: 'Attendance', action: 'CORRECT', recordType: 'attendance_record', recordId: `${offeringId}:${studentId}:${date}`,
      recordLabel: `${o.course_code} · Roll ${st.roll_no} · ${date}`, summary: `Attendance corrected ${result.before} → ${status}`,
      before: { status: result.before }, after: { status } });
    const su = get('SELECT id FROM users WHERE student_id = ?', studentId);
    if (su) notify([su.id], { category: 'ATTENDANCE', title: `${o.course_code}: attendance updated`, body: `Your attendance on ${date} was changed to ${status === 'P' ? 'Present' : 'Absent'}.`, link: '/student/attendance', dedupeKey: `attcorr:${offeringId}:${studentId}:${date}:${nowIso}` });
  }
  if (result.changed) notifyChange(o, [studentId], { date, studentId, status });
  const view = sheet(offeringId, date, user);
  return { cursor: view.cursor, stats: view.stats, student: view.students.find(s => s.id === studentId) };
}

function setCursor(offeringId, date, studentId, user) {
  access.assertTeach(user, offeringId, { requireRunning: true, action: 'take attendance' });
  run('UPDATE attendance_dates SET cursor_student_id = ?, updated_at = ? WHERE offering_id = ? AND class_date = ?', studentId || null, time.iso(), offeringId, date);
  return { cursor: studentId || null };
}

/** Date-wise sheet save / "mark all" (laptop). entries: [{ studentId, status }] */
function bulk(offeringId, date, entries, user) {
  const o = access.assertTeach(user, offeringId, { requireRunning: true, action: 'take attendance' });
  checkDate(o, date);
  const enrolled = new Set(roster(offeringId).map(s => s.id));
  for (const e of entries) {
    if (!enrolled.has(e.studentId)) throw badRequest('One of the students is not enrolled in the course.');
    if (!['P', 'A'].includes(e.status)) throw badRequest('Status must be P or A.');
  }
  if (!dateRow(offeringId, date)) start(offeringId, date, user);
  const nowIso = time.iso();
  const corrections = []; let created = 0;
  db().transaction(() => {
    for (const e of entries) {
      const r = upsert(o, date, e.studentId, e.status, user, nowIso);
      if (r.corrected) corrections.push({ studentId: e.studentId, before: r.before, after: e.status });
      else if (r.changed) created++;
    }
  })();
  if (corrections.length || created) {
    audit.record({ actor: user, module: 'Attendance', action: 'BULK_UPDATE', recordType: 'attendance_date', recordId: `${offeringId}:${date}`,
      recordLabel: `${o.course_code} · ${date}`, summary: `Saved date-wise sheet: ${created} new mark(s), ${corrections.length} correction(s)`,
      before: corrections.map(c => ({ student: c.studentId, status: c.before })), after: corrections.map(c => ({ student: c.studentId, status: c.after })) });
    notifyChange(o, entries.map(e => e.studentId), { date, bulk: true });
  }
  return sheet(offeringId, date, user);
}

/** Remove a date created by mistake (records are kept in the audit trail). */
function removeDate(offeringId, date, user) {
  const o = access.assertTeach(user, offeringId, { requireRunning: true, action: 'change attendance' });
  const d = dateRow(offeringId, date);
  if (!d) throw notFound('Attendance date');
  const recs = all('SELECT student_id, status FROM attendance_records WHERE attendance_date_id = ?', d.id);
  db().transaction(() => {
    run('DELETE FROM attendance_records WHERE attendance_date_id = ?', d.id);
    run('DELETE FROM attendance_dates WHERE id = ?', d.id);
  })();
  audit.record({ actor: user, module: 'Attendance', action: 'DELETE_DATE', recordType: 'attendance_date', recordId: `${offeringId}:${date}`,
    recordLabel: `${o.course_code} · ${date}`, summary: `Removed attendance date ${date} (${recs.length} records)`, before: recs, after: null });
  notifyChange(o, recs.map(r => r.student_id), { date, removed: true });
  return { ok: true };
}

/** Laptop grid: rows = students, columns = dates, with percentage and marks. */
function grid(offeringId, user) {
  const o = assertView(user, offeringId);
  const rule = settings.get('attendanceRule');
  const students = roster(offeringId);
  const dates = all('SELECT class_date, started_at FROM attendance_dates WHERE offering_id = ? ORDER BY class_date', offeringId).map(d => d.class_date);
  const recs = all('SELECT student_id, class_date, status FROM attendance_records WHERE offering_id = ?', offeringId);
  const byStudent = new Map();
  for (const r of recs) {
    if (!byStudent.has(r.student_id)) byStudent.set(r.student_id, {});
    byStudent.get(r.student_id)[r.class_date] = r.status;
  }
  const rows = students.map(s => {
    const cells = byStudent.get(s.id) || {};
    const vals = Object.values(cells);
    const present = vals.filter(v => v === 'P').length;
    const pct = calc.attendancePercent(present, vals.length);
    return { ...s, cells, present, total: vals.length, unmarked: dates.length - vals.length, percent: pct, marks: calc.attendanceMarks(pct, rule) };
  });
  const lowThreshold = settings.get('attendance').lowAttendanceWarningPercent;
  return {
    offering: { id: o.id, course_code: o.course_code, title: o.title, credit: o.credit, semester_name: o.semester_name, session_name: o.session_name, semester_status: o.semester_status },
    dates, rows, rule: { maxMarks: rule.maxMarks, bands: rule.bands, requiresConfirmation: rule.requiresConfirmation, source: rule.source },
    canEdit: user.role === 'ADMIN' || (access.isAssignedTeacher(user, offeringId) && o.semester_status === 'RUNNING'),
    lowAttendanceThreshold: lowThreshold,
  };
}

/** A student's own attendance across courses (student portal). */
function forStudent(studentId, { semesterId } = {}) {
  const rule = settings.get('attendanceRule');
  const rows = all(`SELECT o.id AS offering_id, o.course_code, o.title, se.name AS semester_name, se.id AS semester_id, se.status AS semester_status,
                    SUM(r.status = 'P') AS present, COUNT(r.id) AS total
                    FROM enrollments e JOIN course_offerings o ON o.id = e.offering_id JOIN semesters se ON se.id = o.semester_id
                    LEFT JOIN attendance_records r ON r.offering_id = o.id AND r.student_id = e.student_id
                    WHERE e.student_id = ? AND e.status <> 'DROPPED' ${semesterId ? 'AND se.id = ?' : ''}
                    GROUP BY o.id ORDER BY se.seq DESC, o.sort_order`, studentId, ...(semesterId ? [semesterId] : []));
  return rows.map(r => {
    const pct = calc.attendancePercent(r.present || 0, r.total || 0);
    const dates = all('SELECT class_date, status FROM attendance_records WHERE offering_id = ? AND student_id = ? ORDER BY class_date', r.offering_id, studentId);
    return { ...r, present: r.present || 0, percent: pct, marks: calc.attendanceMarks(pct, rule), dates };
  });
}

module.exports = { roster, sheet, start, mark, setCursor, bulk, removeDate, grid, forStudent, totals };
