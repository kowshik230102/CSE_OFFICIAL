'use strict';
/**
 * Scoped access rules shared by attendance, assessment, resources, chat and reports.
 *  - Admin: everything.
 *  - Staff: administrative read access (students, routines, reports); no marks/attendance edits.
 *  - Teacher: courses assigned to them (course_assignments, active).
 *  - Student: courses of their own session (or courses they are enrolled in, e.g. retakes).
 */
const { all, get } = require('../core/db');
const { forbidden, notFound, conflict } = require('../core/errors');

function offering(id) {
  const o = get(`SELECT o.*, se.session_id, se.status AS semester_status, se.name AS semester_name, se.term_code, se.start_date, se.end_date,
                 a.name AS session_name FROM course_offerings o JOIN semesters se ON se.id = o.semester_id
                 JOIN academic_sessions a ON a.id = se.session_id WHERE o.id = ?`, id);
  if (!o) throw notFound('Course');
  return o;
}

function studentOf(user) {
  if (!user || user.role !== 'STUDENT' || !user.student_id) return null;
  return get('SELECT * FROM students WHERE id = ?', user.student_id);
}

function isAssignedTeacher(user, offeringId) {
  if (!user || user.role !== 'TEACHER' || !user.teacher_id) return false;
  return !!get('SELECT 1 FROM course_assignments WHERE offering_id = ? AND teacher_id = ? AND is_active = 1', offeringId, user.teacher_id);
}

function teacherOfferingIds(user) {
  if (!user || !user.teacher_id) return [];
  return all('SELECT DISTINCT offering_id FROM course_assignments WHERE teacher_id = ? AND is_active = 1', user.teacher_id).map(r => r.offering_id);
}

function studentCanSee(user, o) {
  const st = studentOf(user);
  if (!st) return false;
  if (o.session_id === st.session_id) return true;
  return !!get("SELECT 1 FROM enrollments WHERE student_id = ? AND offering_id = ? AND status <> 'DROPPED'", st.id, o.id);
}

/** Can the user see course-level data (resources, roster-level views)? */
function canViewOffering(user, offeringOrId) {
  const o = typeof offeringOrId === 'string' ? offering(offeringOrId) : offeringOrId;
  if (!user) return false;
  if (['ADMIN', 'STAFF'].includes(user.role)) return true;
  if (user.role === 'TEACHER') return isAssignedTeacher(user, o.id);
  if (user.role === 'STUDENT') return studentCanSee(user, o);
  return false;
}

function assertViewOffering(user, offeringId) {
  const o = offering(offeringId);
  if (!canViewOffering(user, o)) throw forbidden('You do not have access to this course.');
  return o;
}

/**
 * Teaching actions (attendance, CT marks, resources). Admin always; the assigned Teacher only.
 * requireRunning: Teachers may only edit while the semester is Running (Admin may always correct).
 */
function assertTeach(user, offeringId, { requireRunning = false, action = 'edit this course' } = {}) {
  const o = offering(offeringId);
  if (user.role === 'ADMIN') return o;
  if (user.role !== 'TEACHER' || !isAssignedTeacher(user, o.id)) throw forbidden(`Only the assigned teacher or an Admin can ${action}.`);
  if (requireRunning && o.semester_status !== 'RUNNING') throw conflict(`This semester is ${o.semester_status.toLowerCase()}. Teachers can ${action} only while the semester is running; contact an Admin for corrections.`);
  return o;
}

module.exports = { offering, studentOf, isAssignedTeacher, teacherOfferingIds, canViewOffering, assertViewOffering, assertTeach };
