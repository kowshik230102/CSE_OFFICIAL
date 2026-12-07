'use strict';
/**
 * Course offerings of each semester (created from the published master syllabus).
 * Admin/Teacher can activate electives, adjust required weekly hours and notes, and add manual
 * teacher assignments (e.g. project/viva supervision). Routine-based assignments come from publishing.
 * Course titles, codes and credits always come from the syllabus and are not edited here.
 */
const crypto = require('crypto');
const time = require('../core/time');
const { all, get, run, insert } = require('../core/db');
const audit = require('../core/audit');
const { badRequest, notFound, conflict, staleVersion } = require('../core/errors');
const access = require('./access');

const SELECT = `SELECT o.*, se.name AS semester_name, se.term_code, se.status AS semester_status, se.session_id, a.name AS session_name,
  sc.description, sc.prerequisite, sc.contact_hours_text, sc.lab_hours_text, sc.detail_pages, sc.syllabus_version_id,
  (SELECT COUNT(*) FROM enrollments e WHERE e.offering_id = o.id AND e.status <> 'DROPPED') AS student_count
  FROM course_offerings o JOIN semesters se ON se.id = o.semester_id JOIN academic_sessions a ON a.id = se.session_id
  LEFT JOIN syllabus_courses sc ON sc.id = o.syllabus_course_id`;

function teachersOf(offeringId) {
  return all(`SELECT ca.id, ca.source, ca.assigned_at, ca.teacher_id, ca.external_teacher_id, COALESCE(t.name, x.name) AS name, COALESCE(t.designation, x.designation) AS designation,
              t.email, t.photo_url, x.dept_code, xd.name AS dept_name FROM course_assignments ca LEFT JOIN teachers t ON t.id = ca.teacher_id
              LEFT JOIN external_teachers x ON x.id = ca.external_teacher_id LEFT JOIN external_departments xd ON xd.code = x.dept_code
              WHERE ca.offering_id = ? AND ca.is_active = 1 ORDER BY ca.assigned_at`, offeringId);
}

function forSemester(semesterId, { includeInactive = true } = {}) {
  return all(`${SELECT} WHERE o.semester_id = ? ${includeInactive ? '' : 'AND o.is_active = 1'} ORDER BY o.sort_order, o.course_code`, semesterId)
    .map(o => ({ ...o, description: undefined, teachers: teachersOf(o.id) }));
}

function detail(offeringId, user) {
  const o = get(`${SELECT} WHERE o.id = ?`, offeringId);
  if (!o) throw notFound('Course');
  return {
    ...o, teachers: teachersOf(o.id),
    canEdit: user.role === 'ADMIN' || user.role === 'TEACHER',
    isAssignedTeacher: access.isAssignedTeacher(user, o.id),
    canTeach: user.role === 'ADMIN' || access.isAssignedTeacher(user, o.id),
    canViewCourseData: access.canViewOffering(user, o.id),
  };
}

function update(offeringId, data, user) {
  const o = get('SELECT o.*, se.status AS semester_status, se.name AS semester_name, a.name AS session_name FROM course_offerings o JOIN semesters se ON se.id = o.semester_id JOIN academic_sessions a ON a.id = se.session_id WHERE o.id = ?', offeringId);
  if (!o) throw notFound('Course');
  const changes = {};
  if (data.required_weekly_hours !== undefined) {
    const h = Number(data.required_weekly_hours);
    if (!Number.isFinite(h) || h < 0 || h > 20) throw badRequest('Weekly hours must be between 0 and 20.');
    changes.required_weekly_hours = h;
  }
  if (data.notes !== undefined) changes.notes = data.notes ? String(data.notes).slice(0, 1000) : null;
  if (data.is_active !== undefined) {
    const active = data.is_active ? 1 : 0;
    if (!o.option_group && !active && o.syllabus_course_id) throw badRequest('Compulsory syllabus courses cannot be deactivated. Only optional (elective) courses can be switched on or off.');
    if (!active && get('SELECT 1 FROM attendance_records WHERE offering_id = ? LIMIT 1', offeringId)) throw conflict('Attendance has been recorded for this course; it cannot be deactivated.');
    changes.is_active = active;
  }
  if (!Object.keys(changes).length) return detail(offeringId, user);
  const r = run(`UPDATE course_offerings SET ${Object.keys(changes).map(k => `${k} = @${k}`).join(', ')}, updated_at = @u, version = version + 1 WHERE id = @id AND version = @v`,
    { ...changes, u: time.iso(), id: offeringId, v: data.version ?? o.version });
  if (!r.changes) throw staleVersion();
  audit.record({ actor: user, module: 'Courses & Syllabus', action: 'UPDATE', recordType: 'course_offering', recordId: offeringId, recordLabel: `${o.session_name} · ${o.course_code}`,
    summary: `Updated course offering ${o.course_code}`, ...audit.diff(o, { ...o, ...changes }, Object.keys(changes)) });
  if (changes.is_active === 1 && !o.is_active) require('./academic').onOfferingActivated(offeringId);
  return detail(offeringId, user);
}

function assign(offeringId, { teacher_id, external_teacher_id }, user) {
  const o = access.offering(offeringId);
  if (!!teacher_id === !!external_teacher_id) throw badRequest('Choose one teacher.');
  if (teacher_id && !get('SELECT 1 FROM teachers WHERE id = ? AND is_active = 1', teacher_id)) throw notFound('Teacher');
  if (external_teacher_id && !get('SELECT 1 FROM external_teachers WHERE id = ?', external_teacher_id)) throw notFound('Teacher');
  if (get('SELECT 1 FROM course_assignments WHERE offering_id = ? AND is_active = 1 AND teacher_id IS ? AND external_teacher_id IS ?', offeringId, teacher_id || null, external_teacher_id || null)) throw conflict('This teacher is already assigned.');
  const id = crypto.randomUUID();
  insert('course_assignments', { id, offering_id: offeringId, teacher_id: teacher_id || null, external_teacher_id: external_teacher_id || null, source: 'MANUAL', is_active: 1, assigned_by: user.id, assigned_at: time.iso() });
  const name = teacher_id ? get('SELECT name FROM teachers WHERE id = ?', teacher_id).name : get('SELECT name FROM external_teachers WHERE id = ?', external_teacher_id).name;
  audit.record({ actor: user, module: 'Courses & Syllabus', action: 'ASSIGN_TEACHER', recordType: 'course_offering', recordId: offeringId, recordLabel: `${o.session_name} · ${o.course_code}`,
    summary: `Assigned ${name} to ${o.course_code} (manual)`, after: { teacher: name } });
  return teachersOf(offeringId);
}

function unassign(offeringId, assignmentId, user) {
  const a = get('SELECT * FROM course_assignments WHERE id = ? AND offering_id = ? AND is_active = 1', assignmentId, offeringId);
  if (!a) throw notFound('Assignment');
  if (a.source === 'ROUTINE') throw conflict('This assignment comes from the published routine. Change the teacher in the routine builder and publish.');
  const o = access.offering(offeringId);
  run('UPDATE course_assignments SET is_active = 0, ended_at = ? WHERE id = ?', time.iso(), assignmentId);
  audit.record({ actor: user, module: 'Courses & Syllabus', action: 'UNASSIGN_TEACHER', recordType: 'course_offering', recordId: offeringId, recordLabel: `${o.session_name} · ${o.course_code}`, summary: 'Removed a manual teacher assignment' });
  return teachersOf(offeringId);
}

/** Courses visible to the user for navigation (teacher: assigned; student: own session; admin/staff: by semester). */
function mine(user) {
  if (user.role === 'TEACHER') return require('./classes').teacherCourses(user.teacher_id || '');
  if (user.role === 'STUDENT') {
    const st = access.studentOf(user);
    if (!st) return [];
    return all(`SELECT o.id, o.course_code, o.title, o.credit, o.course_type, se.name AS semester_name, se.status AS semester_status, se.seq, a.name AS session_name
                FROM course_offerings o JOIN semesters se ON se.id = o.semester_id JOIN academic_sessions a ON a.id = se.session_id
                WHERE o.is_active = 1 AND (se.session_id = ? OR o.id IN (SELECT offering_id FROM enrollments WHERE student_id = ? AND status <> 'DROPPED'))
                AND se.status IN ('RUNNING','COMPLETED','ARCHIVED') ORDER BY se.seq DESC, o.sort_order`, st.session_id, st.id);
  }
  return all(`SELECT o.id, o.course_code, o.title, o.credit, o.course_type, se.name AS semester_name, se.status AS semester_status, a.name AS session_name
              FROM course_offerings o JOIN semesters se ON se.id = o.semester_id JOIN academic_sessions a ON a.id = se.session_id
              WHERE o.is_active = 1 AND se.status = 'RUNNING' ORDER BY a.start_year DESC, se.seq, o.sort_order`);
}

module.exports = { forSemester, detail, update, assign, unassign, teachersOf, mine };
