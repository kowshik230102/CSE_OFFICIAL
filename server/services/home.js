'use strict';
/** Role dashboards (data for the home pages). Everything comes from live records. */
const time = require('../core/time');
const { all, get } = require('../core/db');
const settings = require('../core/settings');
const access = require('./access');

function recentNotifications(userId, limit = 8) {
  return all('SELECT id, category, title, body, link, priority, created_at, read_at FROM notifications WHERE user_id = ? AND cleared_at IS NULL ORDER BY created_at DESC LIMIT ?', userId, limit);
}

function admin(user) {
  return { overview: require('./reports').overview(), notifications: recentNotifications(user.id, 6) };
}

function teacher(user) {
  const classes = require('./classes');
  const today = time.today();
  const routine = require('./routine').getActive();
  const out = {
    today, weekday: time.local().weekday,
    departmentRoutine: routine, myTeacherId: user.teacher_id || null,
    notifications: recentNotifications(user.id, 8),
    notices: require('./notices').list(user, { limit: 5 }),
  };
  if (!user.teacher_id) return { ...out, notLinked: true, courses: [], todayClasses: [], personal: { slots: [], bookings: [], conflicts: [] }, exams: [] };
  return {
    ...out,
    personal: classes.personalRoutine(user),
    courses: classes.teacherCourses(user.teacher_id),
    todayClasses: classes.forTeacherBetween(user.teacher_id, today, today),
    upcomingClasses: classes.forTeacherBetween(user.teacher_id, time.addDays(today, 1), time.addDays(today, 7)).slice(0, 15),
    exams: require('./exams').forTeacher(user.teacher_id),
  };
}

function student(user) {
  const st = access.studentOf(user);
  if (!st) return { notLinked: true };
  const today = time.today();
  const session = get('SELECT * FROM academic_sessions WHERE id = ?', st.session_id);
  const running = get("SELECT * FROM semesters WHERE session_id = ? AND status = 'RUNNING' ORDER BY seq DESC LIMIT 1", st.session_id);
  const routine = require('./routine').getActive();
  const mySlots = routine && running ? routine.slots.filter(s => s.semester_id === running.id) : [];
  const courses = running ? all(`SELECT o.id, o.course_code, o.title, o.credit, o.course_type, o.syllabus_course_id,
      (SELECT GROUP_CONCAT(COALESCE(t.name, x.name), ', ') FROM course_assignments ca LEFT JOIN teachers t ON t.id = ca.teacher_id
       LEFT JOIN external_teachers x ON x.id = ca.external_teacher_id WHERE ca.offering_id = o.id AND ca.is_active = 1) AS teachers,
      (SELECT GROUP_CONCAT(COALESCE(t.id, ''), ',') FROM course_assignments ca LEFT JOIN teachers t ON t.id = ca.teacher_id WHERE ca.offering_id = o.id AND ca.is_active = 1) AS teacher_ids,
      (SELECT id FROM chat_rooms r WHERE r.kind = 'COURSE' AND r.offering_id = o.id) AS room_id
      FROM course_offerings o WHERE o.semester_id = ? AND o.is_active = 1 ORDER BY o.sort_order, o.course_code`, running.id) : [];
  const attendance = running ? require('./attendance').forStudent(st.id, { semesterId: running.id }).map(a => ({ ...a, dates: undefined })) : [];
  const assessment = running ? require('./assessment').forStudent(st.id).filter(a => a.semester_id === running.id) : [];
  return {
    today, student: { id: st.id, roll_no: st.roll_no, registration_no: st.registration_no, name: st.name, session_name: session.name },
    runningSemester: running || null,
    nextSemester: running ? null : get("SELECT * FROM semesters WHERE session_id = ? AND status = 'UPCOMING' ORDER BY seq LIMIT 1", st.session_id) || null,
    personalRoutine: { slots: mySlots, config: routine ? routine.config : require('./routine').config() },
    departmentRoutineAvailable: !!routine,
    todayClasses: require('./classes').forStudentBetween(st.id, today, today),
    upcomingClasses: require('./classes').forStudentBetween(st.id, time.addDays(today, 1), time.addDays(today, 3)),
    updates: recentNotifications(user.id, 10),
    attendance, assessment, courses,
    lowAttendanceThreshold: settings.get('attendance').lowAttendanceWarningPercent,
    resources: require('./resources').recentForStudent(user, 6),
    rooms: require('./chat').listRooms(user).slice(0, 8),
    notices: require('./notices').list(user, { limit: 5 }),
    exams: require('./exams').forStudent(st.id),
    calendarEvents: running ? require('./calendar').upcomingEvents({ semesterIds: [running.id], days: 45 }) : [],
    corrections: all('SELECT * FROM correction_requests WHERE student_id = ? ORDER BY created_at DESC LIMIT 5', st.id),
  };
}

function staff(user) {
  const n = (sql, ...p) => get(sql, ...p).n;
  const draft = get("SELECT id, version_no, title, updated_at FROM routine_versions WHERE status = 'DRAFT' ORDER BY version_no DESC LIMIT 1");
  return {
    totals: {
      students: n("SELECT COUNT(*) AS n FROM students WHERE status = 'ACTIVE'"),
      sessions: n("SELECT COUNT(*) AS n FROM academic_sessions WHERE status = 'ACTIVE'"),
      runningSemesters: n("SELECT COUNT(*) AS n FROM semesters WHERE status = 'RUNNING'"),
      pendingCorrections: n("SELECT COUNT(*) AS n FROM correction_requests WHERE status = 'PENDING'"),
    },
    routineDraft: draft || null,
    activeRoutine: get("SELECT id, version_no, title, published_at FROM routine_versions WHERE status = 'PUBLISHED' ORDER BY version_no DESC LIMIT 1") || null,
    corrections: all(`SELECT c.*, s.roll_no, s.name AS student_name FROM correction_requests c JOIN students s ON s.id = c.student_id WHERE c.status = 'PENDING' ORDER BY c.created_at LIMIT 10`),
    notifications: recentNotifications(user.id, 8),
    notices: require('./notices').list(user, { limit: 5 }),
  };
}

function forUser(user) {
  switch (user.role) {
    case 'ADMIN': return { role: 'ADMIN', ...admin(user) };
    case 'TEACHER': return { role: 'TEACHER', ...teacher(user) };
    case 'STAFF': return { role: 'STAFF', ...staff(user) };
    default: return { role: 'STUDENT', ...student(user) };
  }
}

module.exports = { forUser, admin, teacher, student, staff };
