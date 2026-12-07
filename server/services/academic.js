'use strict';
/**
 * Sessions, semesters and the semester lifecycle automation.
 *
 * Lifecycle rules (Asia/Dhaka dates): before start => UPCOMING; start <= today < end => RUNNING;
 * today >= end => COMPLETED; ARCHIVED is a manual historical state.
 * The scheduler re-evaluates every minute, so missed executions are recovered on the next run.
 * Transition side-effects are guarded by idempotency markers (running_initialized_at,
 * completed_processed_at) and INSERT OR IGNORE, so repeated runs never duplicate records.
 * Date changes re-evaluate immediately and never delete academic records.
 */
const crypto = require('crypto');
const time = require('../core/time');
const { db, all, get, run, insert } = require('../core/db');
const settings = require('../core/settings');
const audit = require('../core/audit');
const { notify, audience } = require('../core/notify');
const { badRequest, notFound, conflict, staleVersion } = require('../core/errors');
const calc = require('./calc');

function dept() { return get("SELECT * FROM departments WHERE code = 'CSE'"); }

// ------------------------------------------------------------------ queries
function listSessions() {
  return all(`SELECT a.*, (SELECT COUNT(*) FROM students s WHERE s.session_id = a.id AND s.status = 'ACTIVE') AS student_count,
              (SELECT term_code FROM semesters s WHERE s.session_id = a.id AND s.status = 'RUNNING' ORDER BY seq DESC LIMIT 1) AS running_term,
              (SELECT name FROM semesters s WHERE s.session_id = a.id AND s.status = 'RUNNING' ORDER BY seq DESC LIMIT 1) AS running_semester
              FROM academic_sessions a ORDER BY a.start_year DESC`);
}
function getSession(id) {
  const s = get('SELECT * FROM academic_sessions WHERE id = ?', id);
  if (!s) throw notFound('Academic session');
  return s;
}
function listSemesters(sessionId) {
  return all(`SELECT s.*, a.name AS session_name,
              (SELECT COUNT(*) FROM course_offerings o WHERE o.semester_id = s.id AND o.is_active = 1) AS course_count,
              (SELECT c.id FROM academic_calendars c WHERE c.semester_id = s.id AND c.status IN ('CONFIRMED','PENDING_REVIEW') ORDER BY c.version_no DESC LIMIT 1) AS calendar_id,
              (SELECT c.status FROM academic_calendars c WHERE c.semester_id = s.id AND c.status IN ('CONFIRMED','PENDING_REVIEW') ORDER BY c.version_no DESC LIMIT 1) AS calendar_status
              FROM semesters s JOIN academic_sessions a ON a.id = s.session_id
              ${sessionId ? 'WHERE s.session_id = ?' : ''} ORDER BY a.start_year DESC, s.seq`, ...(sessionId ? [sessionId] : []));
}
function getSemester(id) {
  const s = get('SELECT s.*, a.name AS session_name, a.start_year FROM semesters s JOIN academic_sessions a ON a.id = s.session_id WHERE s.id = ?', id);
  if (!s) throw notFound('Semester');
  return s;
}
function statusLog(semesterId) {
  return all(`SELECT l.*, u.display_name AS actor_name FROM semester_status_log l LEFT JOIN users u ON u.id = l.actor_id
              WHERE l.semester_id = ? ORDER BY l.id DESC`, semesterId);
}

// ------------------------------------------------------------------ session creation
function createSession({ startYear }, user) {
  if (!Number.isInteger(startYear) || startYear < 2000 || startYear > 2100) throw badRequest('Enter a valid session starting year (e.g. 2024 for session 2024-2025).');
  const d = dept();
  if (get('SELECT 1 FROM academic_sessions WHERE department_id = ? AND start_year = ?', d.id, startYear)) throw conflict(`Session ${calc.sessionName(startYear)} already exists.`);
  const rollCfg = settings.get('roll');
  const syllabus = require('./syllabus').published();
  const id = crypto.randomUUID();
  const nowIso = time.iso();
  const semIds = [];
  db().transaction(() => {
    insert('academic_sessions', {
      id, department_id: d.id, name: calc.sessionName(startYear), start_year: startYear,
      roll_year: calc.rollYearFor(startYear, rollCfg.yearSource), status: 'ACTIVE', syllabus_version_id: syllabus ? syllabus.id : null,
      created_by: user ? user.id : null, created_at: nowIso, updated_at: nowIso,
    });
    for (let seq = 1; seq <= 8; seq++) {
      const { year, term } = calc.fromSeq(seq);
      const semId = crypto.randomUUID();
      semIds.push(semId);
      insert('semesters', {
        id: semId, session_id: id, seq, year_no: year, term_no: term, term_code: calc.termCode(year, term), name: calc.semesterName(year, term),
        status: 'UPCOMING', status_mode: 'AUTO', created_at: nowIso, updated_at: nowIso,
      });
      run(`INSERT INTO semester_status_log (semester_id, from_status, to_status, trigger, actor_id, note, created_at) VALUES (?, NULL, 'UPCOMING', 'CREATE', ?, 'Created with session', ?)`,
        semId, user ? user.id : null, nowIso);
      if (syllabus) require('./syllabus').syncOfferings({ id: semId, term_code: calc.termCode(year, term) }, syllabus.id);
    }
    insert('chat_rooms', { id: crypto.randomUUID(), kind: 'SESSION', session_id: id, name: `Session ${calc.sessionName(startYear)}`, created_at: nowIso });
  })();
  audit.record({ actor: user, module: 'Sessions & Semesters', action: 'CREATE', recordType: 'academic_session', recordId: id,
    recordLabel: `Session ${calc.sessionName(startYear)}`, summary: `Created session ${calc.sessionName(startYear)} with 8 semesters (Upcoming)`,
    after: { name: calc.sessionName(startYear), rollYear: calc.rollYearFor(startYear, rollCfg.yearSource), semesters: 8 } });
  return { ...getSession(id), semesters: listSemesters(id) };
}

function setSessionStatus(id, status, user) {
  const s = getSession(id);
  if (!['ACTIVE', 'ARCHIVED'].includes(status)) throw badRequest('Invalid status');
  run('UPDATE academic_sessions SET status = ?, updated_at = ?, version = version + 1 WHERE id = ?', status, time.iso(), id);
  audit.record({ actor: user, module: 'Sessions & Semesters', action: 'UPDATE', recordType: 'academic_session', recordId: id, recordLabel: `Session ${s.name}`,
    summary: `Session status ${s.status} → ${status}`, before: { status: s.status }, after: { status } });
  return getSession(id);
}

// ------------------------------------------------------------------ semester editing
function updateSemesterDates(id, { start_date, end_date, version }, user, trigger = 'DATE_CHANGE') {
  const s = getSemester(id);
  if (start_date && end_date && end_date <= start_date) throw badRequest('The end date must be after the start date.', { fields: { end_date: 'Must be after the start date.' } });
  if (s.status === 'ARCHIVED') throw conflict('Archived semesters cannot be changed. Restore it to automatic status first.');
  const r = run(`UPDATE semesters SET start_date = ?, end_date = ?, status_mode = 'AUTO', updated_at = ?, version = version + 1
                 WHERE id = ? ${version !== undefined && version !== null ? 'AND version = ?' : ''}`,
  start_date || null, end_date || null, time.iso(), id, ...(version !== undefined && version !== null ? [version] : []));
  if (!r.changes) throw staleVersion();
  audit.record({ actor: user, system: !user, module: 'Sessions & Semesters', action: 'UPDATE_DATES', recordType: 'semester', recordId: id,
    recordLabel: `${s.session_name} · ${s.name}`, summary: 'Semester dates changed; lifecycle re-evaluated',
    ...audit.diff({ start_date: s.start_date, end_date: s.end_date }, { start_date: start_date || null, end_date: end_date || null }) });
  evaluateSemester(getSemester(id), trigger, user);
  require('./routine').regenerateInstancesForSemester(id);
  return getSemester(id);
}

/** Manual status change (Teachers/Admins). 'AUTO' returns control to the scheduler. */
function setSemesterStatus(id, status, user, note) {
  const s = getSemester(id);
  if (status === 'AUTO') {
    run("UPDATE semesters SET status_mode = 'AUTO', updated_at = ?, version = version + 1 WHERE id = ?", time.iso(), id);
    audit.record({ actor: user, module: 'Sessions & Semesters', action: 'STATUS_AUTO', recordType: 'semester', recordId: id, recordLabel: `${s.session_name} · ${s.name}`, summary: 'Status returned to automatic (date-based) control' });
    evaluateSemester(getSemester(id), 'MANUAL', user);
    return getSemester(id);
  }
  if (!['UPCOMING', 'RUNNING', 'COMPLETED', 'ARCHIVED'].includes(status)) throw badRequest('Invalid status');
  run("UPDATE semesters SET status_mode = 'MANUAL', updated_at = ?, version = version + 1 WHERE id = ?", time.iso(), id);
  transition(getSemester(id), status, 'MANUAL', user, note || 'Manual status change');
  return getSemester(id);
}

// ------------------------------------------------------------------ lifecycle engine
function evaluateSemester(s, trigger = 'SCHEDULER', actor = null) {
  if (s.status === 'ARCHIVED') return null;
  let target = s.status;
  if (s.status_mode === 'AUTO') target = calc.statusFromDates(s.start_date, s.end_date, time.today());
  if (target !== s.status) transition(s, target, trigger, actor, trigger === 'SCHEDULER' ? 'Automatic transition by date' : null);
  const fresh = getSemester(s.id);
  // Idempotent side effects (also recovers if a previous run crashed half-way).
  if (fresh.status === 'RUNNING' && !fresh.running_initialized_at) initializeRunning(fresh);
  if (fresh.status === 'COMPLETED' && !fresh.completed_processed_at) processCompleted(fresh);
  return target !== s.status ? { semesterId: s.id, from: s.status, to: target } : null;
}

function transition(s, to, trigger, actor, note) {
  if (s.status === to) return;
  const nowIso = time.iso();
  db().transaction(() => {
    run('UPDATE semesters SET status = ?, updated_at = ?, version = version + 1 WHERE id = ? AND status = ?', to, nowIso, s.id, s.status);
    run('INSERT INTO semester_status_log (semester_id, from_status, to_status, trigger, actor_id, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      s.id, s.status, to, trigger, actor ? actor.id : null, note || null, nowIso);
  })();
  audit.record({ actor, system: !actor, module: 'Sessions & Semesters', action: 'STATUS_CHANGE', recordType: 'semester', recordId: s.id,
    recordLabel: `${s.session_name} · ${s.name}`, summary: `Semester status ${s.status} → ${to} (${trigger.toLowerCase().replace('_', ' ')})`,
    before: { status: s.status }, after: { status: to } });
  const fresh = getSemester(s.id);
  if (to === 'RUNNING') {
    if (!fresh.running_initialized_at) initializeRunning(fresh);
    notify(audience.semesterStudents(s.id), { category: 'ACADEMIC', title: `${s.name} is now running`, body: `Session ${s.session_name}: your ${s.name} has started.`, link: '/student', dedupeKey: `semrun:${s.id}:${fresh.start_date || ''}` });
  }
  if (to === 'COMPLETED' && !fresh.completed_processed_at) processCompleted(fresh);
}

/** Actions when a semester becomes Running: progress, enrolments, assessment records, rooms, class instances. */
function initializeRunning(s) {
  const nowIso = time.iso();
  const offerings = all('SELECT * FROM course_offerings WHERE semester_id = ? AND is_active = 1', s.id);
  const students = all("SELECT id FROM students WHERE session_id = ? AND status = 'ACTIVE'", s.session_id);
  db().transaction(() => {
    for (const st of students) enrollStudentInSemester(st.id, s, offerings, nowIso);
    ensureRooms(s, offerings, nowIso);
    run('UPDATE semesters SET running_initialized_at = ? WHERE id = ? AND running_initialized_at IS NULL', nowIso, s.id);
  })();
  require('./routine').regenerateInstancesForSemester(s.id);
  audit.record({ system: true, module: 'Regular Assessment', action: 'INITIALIZE', recordType: 'semester', recordId: s.id, recordLabel: `${s.session_name} · ${s.name}`,
    summary: `Semester running: ${students.length} students enrolled in ${offerings.length} courses; assessment records and rooms initialised` });
}

function enrollStudentInSemester(studentId, s, offerings, nowIso = time.iso()) {
  run(`INSERT INTO student_semester_progress (id, student_id, semester_id, status, started_at) VALUES (?, ?, ?, 'RUNNING', ?)
       ON CONFLICT(student_id, semester_id) DO NOTHING`, crypto.randomUUID(), studentId, s.id, nowIso);
  run('UPDATE students SET current_semester_id = ?, updated_at = ? WHERE id = ?', s.id, nowIso, studentId);
  for (const o of offerings) {
    run("INSERT OR IGNORE INTO enrollments (id, student_id, offering_id, type, status, created_at) VALUES (?, ?, ?, 'REGULAR', 'ACTIVE', ?)",
      crypto.randomUUID(), studentId, o.id, nowIso);
    run('INSERT OR IGNORE INTO assessment_marks (id, offering_id, student_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      crypto.randomUUID(), o.id, studentId, nowIso, nowIso);
  }
}

function ensureRooms(s, offerings, nowIso = time.iso()) {
  run(`INSERT OR IGNORE INTO chat_rooms (id, kind, session_id, semester_id, offering_id, name, created_at) VALUES (?, 'SEMESTER', ?, ?, NULL, ?, ?)`,
    crypto.randomUUID(), s.session_id, s.id, `${s.name} (${s.session_name})`, nowIso);
  for (const o of offerings) {
    run(`INSERT OR IGNORE INTO chat_rooms (id, kind, session_id, semester_id, offering_id, name, created_at) VALUES (?, 'COURSE', ?, ?, ?, ?, ?)`,
      crypto.randomUUID(), s.session_id, s.id, o.id, `${o.course_code} ${o.title}`, nowIso);
  }
}

/** Actions when a semester becomes Completed: close progress, prepare the next semester. */
function processCompleted(s) {
  const nowIso = time.iso();
  const next = get('SELECT * FROM semesters WHERE session_id = ? AND seq = ?', s.session_id, s.seq + 1);
  db().transaction(() => {
    run("UPDATE student_semester_progress SET status = 'COMPLETED', completed_at = ? WHERE semester_id = ? AND status = 'RUNNING'", nowIso, s.id);
    run("UPDATE enrollments SET status = 'COMPLETED' WHERE status = 'ACTIVE' AND type = 'REGULAR' AND offering_id IN (SELECT id FROM course_offerings WHERE semester_id = ?)", s.id);
    run('UPDATE semesters SET completed_processed_at = ? WHERE id = ? AND completed_processed_at IS NULL', nowIso, s.id);
  })();
  if (next && !next.start_date) {
    notify(audience.admins(), { category: 'ACADEMIC', title: `Prepare ${next.name} (${s.session_name})`,
      body: next.expected_start_date ? `Expected start date from the previous calendar: ${next.expected_start_date}. Confirm the dates or upload its calendar.` : 'The previous semester is completed. Set the dates or upload the academic calendar for the next semester.',
      link: '/sessions', dedupeKey: `prepare:${next.id}` });
  }
  audit.record({ system: true, module: 'Sessions & Semesters', action: 'COMPLETE', recordType: 'semester', recordId: s.id, recordLabel: `${s.session_name} · ${s.name}`,
    summary: `Semester completed; student progress closed${next ? `; next semester (${next.name}) prepared` : ''}` });
}

/** Scheduler entry point: evaluate all non-archived semesters. */
function lifecycleTick() {
  const sems = all("SELECT s.*, a.name AS session_name FROM semesters s JOIN academic_sessions a ON a.id = s.session_id WHERE s.status <> 'ARCHIVED'");
  const changes = [];
  for (const s of sems) {
    const c = evaluateSemester(s, 'SCHEDULER', null);
    if (c) changes.push(c);
  }
  return { evaluated: sems.length, changes };
}

/** Called when a student is added to a session: join any running semester. */
function onStudentAdded(studentId) {
  const st = get('SELECT * FROM students WHERE id = ?', studentId);
  const running = all("SELECT s.*, a.name AS session_name FROM semesters s JOIN academic_sessions a ON a.id = s.session_id WHERE s.session_id = ? AND s.status = 'RUNNING' AND s.running_initialized_at IS NOT NULL", st.session_id);
  for (const s of running) {
    const offerings = all('SELECT * FROM course_offerings WHERE semester_id = ? AND is_active = 1', s.id);
    db().transaction(() => enrollStudentInSemester(st.id, s, offerings))();
  }
}

/** Called when an offering is activated (e.g. elective chosen) in a running semester. */
function onOfferingActivated(offeringId) {
  const o = get('SELECT o.*, s.session_id, s.status, s.running_initialized_at, s.name AS sem_name FROM course_offerings o JOIN semesters s ON s.id = o.semester_id WHERE o.id = ?', offeringId);
  if (!o || o.status !== 'RUNNING' || !o.running_initialized_at) return;
  const s = getSemester(o.semester_id);
  const students = all("SELECT id FROM students WHERE session_id = ? AND status = 'ACTIVE'", o.session_id);
  db().transaction(() => {
    for (const st of students) enrollStudentInSemester(st.id, s, [o]);
    ensureRooms(s, [o]);
  })();
}

module.exports = {
  listSessions, getSession, listSemesters, getSemester, statusLog, createSession, setSessionStatus,
  updateSemesterDates, setSemesterStatus, evaluateSemester, lifecycleTick, onStudentAdded, onOfferingActivated, ensureRooms,
};
