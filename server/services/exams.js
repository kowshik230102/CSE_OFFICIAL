'use strict';
/**
 * Exam routine: Session -> exam type (Theory/Lab) -> pending courses -> date, start/end time, room.
 * A scheduled course leaves the pending list. Entries are drafts until published; edits to a
 * published entry notify students. Removed entries are kept (status REMOVED) and every change
 * is in the audit trail, which is also the per-entry history.
 */
const crypto = require('crypto');
const time = require('../core/time');
const { db, all, get, run, insert } = require('../core/db');
const audit = require('../core/audit');
const { notify, audience } = require('../core/notify');
const { badRequest, notFound, conflict, staleVersion } = require('../core/errors');

const TYPES = { THEORY: ['THEORY'], LAB: ['LAB'] };

function semesterFor(sessionId, semesterId) {
  if (semesterId) {
    const s = get('SELECT s.*, a.name AS session_name FROM semesters s JOIN academic_sessions a ON a.id = s.session_id WHERE s.id = ?', semesterId);
    if (!s) throw notFound('Semester');
    return s;
  }
  if (!sessionId) throw badRequest('Select an academic session.');
  // Default: the running semester; otherwise the next upcoming one; otherwise the latest completed.
  return get(`SELECT s.*, a.name AS session_name FROM semesters s JOIN academic_sessions a ON a.id = s.session_id WHERE s.session_id = ?
              ORDER BY CASE s.status WHEN 'RUNNING' THEN 0 WHEN 'UPCOMING' THEN 1 WHEN 'COMPLETED' THEN 2 ELSE 3 END,
                       CASE WHEN s.status = 'UPCOMING' THEN s.seq ELSE -s.seq END LIMIT 1`, sessionId) || null;
}

const SELECT = `SELECT e.*, o.course_code, o.title AS course_title, o.course_type, o.credit, s.name AS semester_name, s.term_code, s.session_id,
  a.name AS session_name, cu.display_name AS created_by_name, uu.display_name AS updated_by_name, pu.display_name AS published_by_name
  FROM exam_schedules e JOIN course_offerings o ON o.id = e.offering_id JOIN semesters s ON s.id = e.semester_id JOIN academic_sessions a ON a.id = s.session_id
  LEFT JOIN users cu ON cu.id = e.created_by LEFT JOIN users uu ON uu.id = e.updated_by LEFT JOIN users pu ON pu.id = e.published_by`;

function getExam(id) {
  const e = get(`${SELECT} WHERE e.id = ?`, id);
  if (!e) throw notFound('Exam schedule entry');
  return e;
}

/** Courses of the chosen session/semester and type, split into pending and scheduled. */
function board({ sessionId, semesterId, examType }) {
  if (!TYPES[examType]) throw badRequest('Select the exam type (Theory or Lab).');
  const s = semesterFor(sessionId, semesterId);
  if (!s) return { semester: null, pending: [], scheduled: [] };
  const types = TYPES[examType];
  const offerings = all(`SELECT * FROM course_offerings WHERE semester_id = ? AND is_active = 1 AND course_type IN (${types.map(() => '?').join(',')}) ORDER BY sort_order, course_code`, s.id, ...types);
  const scheduled = all(`${SELECT} WHERE e.semester_id = ? AND e.exam_type = ? AND e.status <> 'REMOVED' ORDER BY e.exam_date, e.start_time`, s.id, examType);
  const done = new Set(scheduled.map(e => e.offering_id));
  return { semester: s, pending: offerings.filter(o => !done.has(o.id)), scheduled };
}

function checkShape({ exam_date, start_time, end_time, room }) {
  const fields = {};
  if (!time.isValidDate(exam_date)) fields.exam_date = 'Enter a valid exam date.';
  if (!time.isValidTime(start_time)) fields.start_time = 'Enter a valid start time (HH:MM).';
  if (!time.isValidTime(end_time)) fields.end_time = 'Enter a valid end time (HH:MM).';
  if (!fields.start_time && !fields.end_time && end_time <= start_time) fields.end_time = 'The end time must be after the start time.';
  if (!room || !String(room).trim()) fields.room = 'Enter the room.';
  if (Object.keys(fields).length) throw badRequest('Please correct the highlighted fields.', { fields });
}

/** Students of one semester cannot sit two exams at once; a room cannot host two exams at once. */
function conflicts({ id, semester_id, exam_date, start_time, end_time, room }) {
  const overlapping = all(`${SELECT} WHERE e.status <> 'REMOVED' AND e.exam_date = ? AND e.start_time < ? AND ? < e.end_time AND e.id IS NOT ?`,
    exam_date, end_time, start_time, id || null);
  const out = [];
  for (const e of overlapping) {
    if (e.semester_id === semester_id) out.push(`${e.course_code} (${e.start_time}–${e.end_time}) is already scheduled for this semester at that time.`);
    else if (String(e.room).trim().toLowerCase() === String(room).trim().toLowerCase()) out.push(`Room ${e.room} is already used by ${e.course_code} (${e.session_name}, ${e.start_time}–${e.end_time}).`);
  }
  return out;
}

function schedule(data, user) {
  const o = get('SELECT o.*, s.name AS semester_name, a.name AS session_name FROM course_offerings o JOIN semesters s ON s.id = o.semester_id JOIN academic_sessions a ON a.id = s.session_id WHERE o.id = ?', data.offering_id);
  if (!o) throw notFound('Course');
  const examType = data.exam_type;
  if (!TYPES[examType] || !TYPES[examType].includes(o.course_type)) throw badRequest(`${o.course_code} is not a ${String(examType).toLowerCase()} course.`);
  const row = { exam_date: data.exam_date, start_time: data.start_time, end_time: data.end_time, room: String(data.room || '').trim().slice(0, 60) };
  checkShape(row);
  const existing = get('SELECT * FROM exam_schedules WHERE offering_id = ? AND exam_type = ?', o.id, examType);
  if (existing && existing.status !== 'REMOVED') throw conflict(`${o.course_code} is already scheduled. Edit the existing entry instead.`);
  const problems = conflicts({ id: existing && existing.id, semester_id: o.semester_id, ...row });
  if (problems.length) throw conflict(problems.join(' '), { conflicts: problems });
  const nowIso = time.iso();
  let id;
  if (existing) {
    id = existing.id;
    run(`UPDATE exam_schedules SET exam_date = ?, start_time = ?, end_time = ?, room = ?, status = 'DRAFT', published_by = NULL, published_at = NULL,
         updated_by = ?, updated_at = ?, version = version + 1 WHERE id = ?`, row.exam_date, row.start_time, row.end_time, row.room, user.id, nowIso, id);
  } else {
    id = crypto.randomUUID();
    insert('exam_schedules', { id, semester_id: o.semester_id, offering_id: o.id, exam_type: examType, ...row, status: 'DRAFT', created_by: user.id, created_at: nowIso, updated_by: user.id, updated_at: nowIso });
  }
  audit.record({ actor: user, module: 'Routines', action: 'EXAM_SCHEDULE', recordType: 'exam_schedule', recordId: id, recordLabel: `${o.session_name} · ${o.course_code} (${examType})`,
    summary: `Scheduled ${o.course_code} ${examType.toLowerCase()} exam on ${row.exam_date} ${row.start_time}–${row.end_time}, room ${row.room} (draft)`, after: row });
  return getExam(id);
}

function update(id, data, user) {
  const e = getExam(id);
  if (e.status === 'REMOVED') throw conflict('This entry was removed. Schedule the course again from the pending list.');
  const row = {
    exam_date: data.exam_date ?? e.exam_date, start_time: data.start_time ?? e.start_time, end_time: data.end_time ?? e.end_time,
    room: String(data.room ?? e.room).trim().slice(0, 60),
  };
  checkShape(row);
  const problems = conflicts({ id, semester_id: e.semester_id, ...row });
  if (problems.length) throw conflict(problems.join(' '), { conflicts: problems });
  const r = run(`UPDATE exam_schedules SET exam_date = ?, start_time = ?, end_time = ?, room = ?, updated_by = ?, updated_at = ?, version = version + 1
                 WHERE id = ? AND version = ?`, row.exam_date, row.start_time, row.end_time, row.room, user.id, time.iso(), id, data.version ?? e.version);
  if (!r.changes) throw staleVersion();
  const d = audit.diff({ exam_date: e.exam_date, start_time: e.start_time, end_time: e.end_time, room: e.room }, row);
  audit.record({ actor: user, module: 'Routines', action: 'EXAM_UPDATE', recordType: 'exam_schedule', recordId: id, recordLabel: `${e.session_name} · ${e.course_code} (${e.exam_type})`,
    summary: `Changed ${e.course_code} exam (${d.changed.join(', ') || 'no changes'})${e.status === 'PUBLISHED' ? ' — published entry, students notified' : ''}`, ...d });
  if (e.status === 'PUBLISHED' && d.changed.length) {
    notify([...audience.semesterStudents(e.semester_id), ...audience.offeringTeachers(e.offering_id)], {
      category: 'ACADEMIC', title: `Exam changed: ${e.course_code}`, body: `${e.course_title} ${e.exam_type.toLowerCase()} exam: ${row.exam_date}, ${row.start_time}–${row.end_time}, room ${row.room}.`,
      link: '/routines/exam', sourceType: 'exam_schedule', sourceId: id, dedupeKey: `examchg:${id}:${time.iso()}` });
  }
  return getExam(id);
}

function remove(id, user) {
  const e = getExam(id);
  if (e.status === 'REMOVED') return e;
  run("UPDATE exam_schedules SET status = 'REMOVED', updated_by = ?, updated_at = ?, version = version + 1 WHERE id = ?", user.id, time.iso(), id);
  audit.record({ actor: user, module: 'Routines', action: 'EXAM_REMOVE', recordType: 'exam_schedule', recordId: id, recordLabel: `${e.session_name} · ${e.course_code} (${e.exam_type})`,
    summary: `Removed ${e.course_code} exam entry (${e.exam_date} ${e.start_time}); course returned to the pending list`, before: { status: e.status }, after: { status: 'REMOVED' } });
  if (e.status === 'PUBLISHED') {
    notify([...audience.semesterStudents(e.semester_id), ...audience.offeringTeachers(e.offering_id)], {
      category: 'ACADEMIC', title: `Exam schedule withdrawn: ${e.course_code}`, body: `The ${e.exam_type.toLowerCase()} exam entry of ${e.course_title} (${e.exam_date}) was withdrawn. A new date will be announced.`,
      link: '/routines/exam', dedupeKey: `examrm:${id}:${time.iso()}` });
  }
  return getExam(id);
}

/** Publish all draft entries of a semester and exam type. */
function publish({ semester_id, exam_type }, user) {
  const s = get('SELECT s.*, a.name AS session_name FROM semesters s JOIN academic_sessions a ON a.id = s.session_id WHERE s.id = ?', semester_id);
  if (!s) throw notFound('Semester');
  if (!TYPES[exam_type]) throw badRequest('Select the exam type.');
  const drafts = all("SELECT * FROM exam_schedules WHERE semester_id = ? AND exam_type = ? AND status = 'DRAFT'", semester_id, exam_type);
  if (!drafts.length) throw conflict('There are no draft entries to publish.');
  const nowIso = time.iso();
  db().transaction(() => {
    for (const d of drafts) run("UPDATE exam_schedules SET status = 'PUBLISHED', published_by = ?, published_at = ?, version = version + 1 WHERE id = ?", user.id, nowIso, d.id);
  })();
  const pending = board({ semesterId: semester_id, examType: exam_type }).pending.length;
  audit.record({ actor: user, module: 'Routines', action: 'EXAM_PUBLISH', recordType: 'semester', recordId: semester_id, recordLabel: `${s.session_name} · ${s.name}`,
    summary: `Published ${drafts.length} ${exam_type.toLowerCase()} exam entr${drafts.length === 1 ? 'y' : 'ies'}${pending ? ` (${pending} course(s) still pending)` : ''}` });
  const teacherIds = [...new Set(drafts.flatMap(d => audience.offeringTeachers(d.offering_id)))];
  notify([...audience.semesterStudents(semester_id), ...teacherIds], {
    category: 'ACADEMIC', title: `${exam_type === 'LAB' ? 'Lab' : 'Theory'} exam routine published: ${s.name}`, body: `${s.session_name}: ${drafts.length} exam(s) scheduled.`,
    link: '/routines/exam', dedupeKey: `exampub:${semester_id}:${exam_type}:${nowIso}` });
  return { published: drafts.length, pending };
}

/** Published (or, for managers, all non-removed) entries for viewing/printing. */
function list({ semesterId, sessionId, examType, includeDrafts = false } = {}) {
  const where = ["e.status <> 'REMOVED'"]; const p = [];
  if (!includeDrafts) where.push("e.status = 'PUBLISHED'");
  if (semesterId) { where.push('e.semester_id = ?'); p.push(semesterId); }
  if (sessionId) { where.push('s.session_id = ?'); p.push(sessionId); }
  if (examType) { where.push('e.exam_type = ?'); p.push(examType); }
  return all(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY e.exam_date, e.start_time, a.start_year DESC`, ...p);
}

/** Upcoming published exams for a student's session. */
function forStudent(studentId) {
  const st = get('SELECT session_id FROM students WHERE id = ?', studentId);
  if (!st) return [];
  return all(`${SELECT} WHERE e.status = 'PUBLISHED' AND s.session_id = ? AND e.exam_date >= ? ORDER BY e.exam_date, e.start_time`, st.session_id, time.today());
}

function forTeacher(teacherId) {
  return all(`${SELECT} WHERE e.status = 'PUBLISHED' AND e.exam_date >= ? AND e.offering_id IN (SELECT offering_id FROM course_assignments WHERE teacher_id = ? AND is_active = 1)
              ORDER BY e.exam_date, e.start_time`, time.today(), teacherId);
}

function history(id) {
  getExam(id);
  return all(`SELECT id, created_at, actor_name, actor_role, action, summary, before_json, after_json FROM audit_logs
              WHERE record_type = 'exam_schedule' AND record_id = ? ORDER BY id DESC`, id);
}

module.exports = { TYPES, board, getExam, schedule, update, remove, publish, list, forStudent, forTeacher, history };
