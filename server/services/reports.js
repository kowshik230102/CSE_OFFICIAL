'use strict';
/**
 * Analytics & reports, computed from live database records only (no invented figures).
 * Role scope:
 *   Admin   - all department analytics.
 *   Teacher - courses assigned to them.
 *   Staff   - administrative reports (students, courses and class counts); no marks or attendance analytics.
 *   Student - own analytics only (see studentOwn).
 * Teacher statistics are descriptive (assigned courses, scheduled/held classes) — no rankings.
 */
const time = require('../core/time');
const { all, get } = require('../core/db');
const settings = require('../core/settings');
const { forbidden } = require('../core/errors');
const calc = require('./calc');
const access = require('./access');

const avg = arr => { const v = arr.filter(x => x !== null && x !== undefined && Number.isFinite(Number(x))).map(Number); return v.length ? calc.round2(v.reduce((s, x) => s + x, 0) / v.length) : null; };

/** Offerings matching filters within the user's scope. */
function offerings(user, f = {}) {
  const where = ['o.is_active = 1']; const p = [];
  if (f.session_id) { where.push('se.session_id = ?'); p.push(f.session_id); }
  if (f.semester_id) { where.push('se.id = ?'); p.push(f.semester_id); }
  if (f.year) { where.push('se.year_no = ?'); p.push(Number(f.year)); }
  if (f.term) { where.push('se.term_no = ?'); p.push(Number(f.term)); }
  if (f.offering_id) { where.push('o.id = ?'); p.push(f.offering_id); }
  if (f.semester_status) { where.push('se.status = ?'); p.push(f.semester_status); }
  if (user.role === 'TEACHER') { where.push('o.id IN (SELECT offering_id FROM course_assignments WHERE teacher_id = ? AND is_active = 1)'); p.push(user.teacher_id || ''); }
  else if (f.teacher_id) { where.push('o.id IN (SELECT offering_id FROM course_assignments WHERE teacher_id = ? AND is_active = 1)'); p.push(f.teacher_id); }
  return all(`SELECT o.id, o.course_code, o.title, o.credit, o.course_type, o.semester_id, se.name AS semester_name, se.term_code, se.year_no, se.term_no, se.seq,
              se.status AS semester_status, se.start_date, se.end_date, se.session_id, a.name AS session_name, a.start_year,
              (SELECT GROUP_CONCAT(COALESCE(t.name, x.name), ', ') FROM course_assignments ca LEFT JOIN teachers t ON t.id = ca.teacher_id
               LEFT JOIN external_teachers x ON x.id = ca.external_teacher_id WHERE ca.offering_id = o.id AND ca.is_active = 1) AS teachers
              FROM course_offerings o JOIN semesters se ON se.id = o.semester_id JOIN academic_sessions a ON a.id = se.session_id
              WHERE ${where.join(' AND ')} ORDER BY a.start_year DESC, se.seq, o.sort_order, o.course_code`, ...p);
}

function requireRole(user, roles) { if (!roles.includes(user.role)) throw forbidden('This report is not available for your role.'); }

// ------------------------------------------------------------------ overview (Admin dashboard)
function overview() {
  const n = (sql, ...p) => get(sql, ...p).n;
  const pending = {
    calendars: n("SELECT COUNT(*) AS n FROM academic_calendars WHERE status = 'PENDING_REVIEW'"),
    teacherSync: n("SELECT COUNT(*) AS n FROM teacher_sync_changes WHERE status = 'PENDING'"),
    studentImports: n("SELECT COUNT(*) AS n FROM student_imports WHERE status = 'PREVIEW'"),
    corrections: n("SELECT COUNT(*) AS n FROM correction_requests WHERE status = 'PENDING'"),
    contributions: n("SELECT COUNT(*) AS n FROM resources WHERE is_student_contribution = 1 AND moderation_status = 'PENDING' AND deleted_at IS NULL"),
  };
  const alerts = [];
  const failures = n('SELECT COUNT(*) AS n FROM job_failures WHERE resolved_at IS NULL');
  if (failures) alerts.push({ level: 'error', text: `${failures} unresolved background job failure(s).`, link: '/admin/monitoring' });
  const failedDeliveries = n("SELECT COUNT(*) AS n FROM notification_deliveries WHERE status = 'FAILED' AND created_at >= ?", new Date(time.now().getTime() - 7 * 864e5).toISOString());
  if (failedDeliveries) alerts.push({ level: 'warning', text: `${failedDeliveries} notification deliveries failed in the last 7 days.`, link: '/admin/monitoring' });
  const lastBackup = get("SELECT * FROM backups WHERE status IN ('CREATED','VERIFIED') ORDER BY created_at DESC LIMIT 1");
  const b = settings.get('backup');
  if (b.enabled && (!lastBackup || time.now() - new Date(lastBackup.created_at) > (b.intervalHours * 2) * 3600e3)) alerts.push({ level: 'warning', text: lastBackup ? `The last successful backup is from ${lastBackup.created_at.slice(0, 10)}.` : 'No successful backup exists yet.', link: '/admin/backups' });
  const sync = get('SELECT * FROM teacher_sync_runs ORDER BY started_at DESC LIMIT 1');
  if (sync && sync.status === 'FAILED') alerts.push({ level: 'warning', text: 'The last teacher directory sync failed; existing records were kept.', link: '/admin/teachers' });
  if (!sync) alerts.push({ level: 'info', text: 'The teacher directory has not been synchronised from the official website yet.', link: '/admin/teachers' });
  const noDates = n("SELECT COUNT(*) AS n FROM semesters s JOIN academic_sessions a ON a.id = s.session_id WHERE a.status = 'ACTIVE' AND s.status = 'UPCOMING' AND s.start_date IS NULL AND s.seq = (SELECT MIN(seq) FROM semesters x WHERE x.session_id = s.session_id AND x.status = 'UPCOMING')");
  if (noDates) alerts.push({ level: 'info', text: `${noDates} upcoming semester(s) have no start date yet (upload the academic calendar or set dates).`, link: '/sessions' });
  const cfg = [['roll', 'Roll number year rule'], ['attendanceRule', 'Attendance percentage rounding']].filter(([k]) => settings.get(k).requiresConfirmation);
  if (settings.get('routine').daysRequireConfirmation) cfg.push(['routine', 'Routine working days']);
  if (cfg.length) alerts.push({ level: 'info', text: `Settings waiting for department confirmation: ${cfg.map(c => c[1]).join(', ')}.`, link: '/admin/settings' });
  return {
    totals: {
      students: n("SELECT COUNT(*) AS n FROM students WHERE status = 'ACTIVE'"),
      teachers: n('SELECT COUNT(*) AS n FROM teachers WHERE is_active = 1'),
      activeSessions: n("SELECT COUNT(*) AS n FROM academic_sessions WHERE status = 'ACTIVE'"),
      runningSemesters: n("SELECT COUNT(*) AS n FROM semesters WHERE status = 'RUNNING'"),
      activeCourses: n("SELECT COUNT(*) AS n FROM course_offerings o JOIN semesters s ON s.id = o.semester_id WHERE o.is_active = 1 AND s.status = 'RUNNING'"),
      users: n("SELECT COUNT(*) AS n FROM users WHERE status = 'ACTIVE'"),
    },
    pending: { ...pending, total: Object.values(pending).reduce((a, b) => a + b, 0) },
    alerts,
    running: all(`SELECT s.id, s.name, s.term_code, s.start_date, s.end_date, a.name AS session_name, a.id AS session_id,
                  (SELECT COUNT(*) FROM course_offerings o WHERE o.semester_id = s.id AND o.is_active = 1) AS courses,
                  (SELECT COUNT(*) FROM students st WHERE st.session_id = a.id AND st.status = 'ACTIVE') AS students
                  FROM semesters s JOIN academic_sessions a ON a.id = s.session_id WHERE s.status = 'RUNNING' ORDER BY a.start_year DESC`),
  };
}

// ------------------------------------------------------------------ student analytics
function studentStats(user, f = {}) {
  requireRole(user, ['ADMIN', 'STAFF']);
  const w = ['1=1']; const p = [];
  if (f.session_id) { w.push('s.session_id = ?'); p.push(f.session_id); }
  if (f.status) { w.push('s.status = ?'); p.push(f.status); }
  const W = w.join(' AND ');
  return {
    bySession: all(`SELECT a.name AS session, COUNT(s.id) AS students, SUM(s.status = 'ACTIVE') AS active FROM academic_sessions a
                    LEFT JOIN students s ON s.session_id = a.id ${f.session_id ? 'WHERE a.id = ?' : ''} GROUP BY a.id ORDER BY a.start_year DESC`, ...(f.session_id ? [f.session_id] : [])),
    byYearSemester: all(`SELECT COALESCE(se.name, 'Not started') AS semester, COALESCE(se.year_no, 0) AS year_no, COALESCE(se.term_no, 0) AS term_no, COUNT(*) AS students
                         FROM students s LEFT JOIN semesters se ON se.id = s.current_semester_id WHERE ${W} AND s.status = 'ACTIVE'
                         GROUP BY se.year_no, se.term_no ORDER BY year_no, term_no`, ...p),
    byDistrict: all(`SELECT COALESCE(NULLIF(TRIM(s.district), ''), 'Not recorded') AS district, COUNT(*) AS students FROM students s WHERE ${W} GROUP BY 1 ORDER BY students DESC, district`, ...p),
    byStatus: all(`SELECT s.status, COUNT(*) AS students FROM students s WHERE ${W} GROUP BY s.status`, ...p),
    completion: all(`SELECT a.name AS session, se.name AS semester, se.seq, se.status AS semester_status, SUM(p.status = 'RUNNING') AS running, SUM(p.status = 'COMPLETED') AS completed
                     FROM student_semester_progress p JOIN semesters se ON se.id = p.semester_id JOIN academic_sessions a ON a.id = se.session_id
                     ${f.session_id ? 'WHERE a.id = ?' : ''} GROUP BY se.id ORDER BY a.start_year DESC, se.seq`, ...(f.session_id ? [f.session_id] : [])),
  };
}

// ------------------------------------------------------------------ attendance analytics
function attendanceRows(offeringId, f) {
  const p = [offeringId]; let range = '';
  if (f.from) { range += ' AND r.class_date >= ?'; p.push(f.from); }
  if (f.to) { range += ' AND r.class_date <= ?'; p.push(f.to); }
  const totals = new Map(all(`SELECT r.student_id, SUM(r.status = 'P') AS present, COUNT(*) AS total FROM attendance_records r WHERE r.offering_id = ?${range} GROUP BY r.student_id`, ...p)
    .map(r => [r.student_id, r]));
  const rule = settings.get('attendanceRule');
  return all(`SELECT s.id, s.roll_no, s.registration_no FROM enrollments e JOIN students s ON s.id = e.student_id WHERE e.offering_id = ? AND e.status <> 'DROPPED' ORDER BY s.roll_no`, offeringId)
    .map(s => {
      const t = totals.get(s.id) || { present: 0, total: 0 };
      const pct = calc.attendancePercent(t.present, t.total);
      return { student_id: s.id, roll_no: s.roll_no, registration_no: s.registration_no, present: t.present, total: t.total, percent: pct, marks: pct === null ? null : calc.attendanceMarks(pct, rule) };
    });
}

function attendanceStats(user, f = {}) {
  requireRole(user, ['ADMIN', 'TEACHER']);
  const threshold = Number(f.threshold) || settings.get('attendance').lowAttendanceWarningPercent;
  const min = f.min_percent !== undefined && f.min_percent !== '' ? Number(f.min_percent) : null;
  const max = f.max_percent !== undefined && f.max_percent !== '' ? Number(f.max_percent) : null;
  const courses = []; const low = []; const marksDist = {}; const bySemester = new Map(); const bySession = new Map(); const students = [];
  for (const o of offerings(user, f)) {
    const rows = attendanceRows(o.id, f);
    const withData = rows.filter(r => r.percent !== null);
    const held = get(`SELECT COUNT(*) AS n FROM attendance_dates WHERE offering_id = ?${f.from ? ' AND class_date >= ?' : ''}${f.to ? ' AND class_date <= ?' : ''}`, o.id, ...(f.from ? [f.from] : []), ...(f.to ? [f.to] : [])).n;
    const a = avg(withData.map(r => r.percent));
    courses.push({ offering_id: o.id, course_code: o.course_code, title: o.title, session_name: o.session_name, semester_name: o.semester_name, teachers: o.teachers,
      students: rows.length, classes_held: held, average_percent: a, below_threshold: withData.filter(r => r.percent < threshold).length });
    for (const r of withData) {
      marksDist[r.marks] = (marksDist[r.marks] || 0) + 1;
      if (r.percent < threshold) low.push({ ...r, course_code: o.course_code, session_name: o.session_name, semester_name: o.semester_name });
      if ((min === null || r.percent >= min) && (max === null || r.percent <= max)) students.push({ ...r, course_code: o.course_code, session_name: o.session_name, semester_name: o.semester_name });
      const sk = `${o.session_name}|${o.semester_name}`;
      if (!bySemester.has(sk)) bySemester.set(sk, { session_name: o.session_name, semester_name: o.semester_name, values: [] });
      bySemester.get(sk).values.push(r.percent);
      if (!bySession.has(o.session_name)) bySession.set(o.session_name, []);
      bySession.get(o.session_name).push(r.percent);
    }
  }
  return {
    threshold, courses, lowAttendance: low.sort((a, b) => a.percent - b.percent), students: f.include_students ? students : undefined,
    marksDistribution: Object.entries(marksDist).map(([marks, count]) => ({ marks: Number(marks), count })).sort((a, b) => b.marks - a.marks),
    semesterAverages: [...bySemester.values()].map(s => ({ session_name: s.session_name, semester_name: s.semester_name, average_percent: avg(s.values), records: s.values.length })),
    sessionAverages: [...bySession.entries()].map(([session_name, v]) => ({ session_name, average_percent: avg(v), records: v.length })),
  };
}

// ------------------------------------------------------------------ assessment analytics
function assessmentStats(user, f = {}) {
  requireRole(user, ['ADMIN', 'TEACHER']);
  const assessment = require('./assessment');
  const minCA = f.min_total !== undefined && f.min_total !== '' ? Number(f.min_total) : null;
  const maxCA = f.max_total !== undefined && f.max_total !== '' ? Number(f.max_total) : null;
  const courses = []; const grades = {}; const gps = {}; const bestTwoDist = {}; const semesters = new Map(); const positions = [];
  for (const o of offerings(user, f)) {
    const rows = assessment.computeRows(o.id);
    const entered = rows.filter(r => r.ctEntered > 0);
    const filtered = entered.filter(r => (minCA === null || r.totalCA >= minCA) && (maxCA === null || r.totalCA <= maxCA));
    courses.push({
      offering_id: o.id, course_code: o.course_code, title: o.title, session_name: o.session_name, semester_name: o.semester_name, teachers: o.teachers,
      students: rows.length, with_marks: entered.length,
      ct1_avg: avg(rows.map(r => r.ct1)), ct2_avg: avg(rows.map(r => r.ct2)), ct3_avg: avg(rows.map(r => r.ct3)),
      best_two_avg: avg(entered.map(r => r.bestTwo)), attendance_marks_avg: avg(rows.map(r => r.attendanceMarks)), total_ca_avg: avg(entered.map(r => r.totalCA)),
      highest: entered.length ? Math.max(...entered.map(r => r.totalCA)) : null, lowest: entered.length ? Math.min(...entered.map(r => r.totalCA)) : null,
    });
    for (const r of entered) {
      grades[r.grade] = (grades[r.grade] || 0) + 1;
      gps[r.gradePoint] = (gps[r.gradePoint] || 0) + 1;
      const bin = `${Math.floor(r.bestTwo / 4) * 4}–${Math.floor(r.bestTwo / 4) * 4 + 4}`;
      bestTwoDist[bin] = (bestTwoDist[bin] || 0) + 1;
      const sk = `${o.session_name}|${o.semester_name}`;
      if (!semesters.has(sk)) semesters.set(sk, { session_name: o.session_name, semester_name: o.semester_name, seq: o.seq, start_year: o.start_year, values: [] });
      semesters.get(sk).values.push(r.totalCA);
    }
    if (f.include_positions) {
      for (const r of filtered) positions.push({ course_code: o.course_code, session_name: o.session_name, roll_no: r.roll_no, registration_no: r.registration_no, total_ca: r.totalCA, grade: r.grade, position: r.position });
    }
  }
  const order = settings.get('gradingScale').bands.map(b => b.grade);
  return {
    courses,
    gradeDistribution: order.map(g => ({ grade: g, count: grades[g] || 0 })),
    gradePointDistribution: Object.entries(gps).map(([gp, count]) => ({ grade_point: Number(gp), count })).sort((a, b) => b.grade_point - a.grade_point),
    bestTwoDistribution: Object.entries(bestTwoDist).map(([range, count]) => ({ range, count })).sort((a, b) => parseFloat(a.range) - parseFloat(b.range)),
    semesterComparison: [...semesters.values()].sort((a, b) => b.start_year - a.start_year || a.seq - b.seq).map(s => ({ session_name: s.session_name, semester_name: s.semester_name, total_ca_avg: avg(s.values), students: s.values.length })),
    positions: f.include_positions ? positions.sort((a, b) => a.course_code.localeCompare(b.course_code) || (a.position || 999) - (b.position || 999)) : undefined,
  };
}

// ------------------------------------------------------------------ course & teacher analytics
function courseStats(user, f = {}) {
  requireRole(user, ['ADMIN', 'TEACHER', 'STAFF']);
  const nowIso = time.iso();
  const courses = offerings(user, f).map(o => {
    const c = get(`SELECT SUM(status = 'SCHEDULED') AS scheduled, SUM(status = 'CANCELLED') AS cancelled, SUM(status = 'SCHEDULED' AND start_at > ?) AS remaining
                   FROM class_instances WHERE offering_id = ?`, nowIso, o.id);
    const row = { offering_id: o.id, course_code: o.course_code, title: o.title, session_name: o.session_name, semester_name: o.semester_name, semester_status: o.semester_status,
      teachers: o.teachers, students: get("SELECT COUNT(*) AS n FROM enrollments WHERE offering_id = ? AND status <> 'DROPPED'", o.id).n,
      scheduled: c.scheduled || 0, cancelled: c.cancelled || 0, remaining: c.remaining || 0, held: get('SELECT COUNT(*) AS n FROM attendance_dates WHERE offering_id = ?', o.id).n };
    if (user.role !== 'STAFF') {
      const att = attendanceRows(o.id, {}).filter(r => r.percent !== null);
      row.attendance_avg = avg(att.map(r => r.percent));
      const ca = require('./assessment').computeRows(o.id).filter(r => r.ctEntered > 0);
      row.total_ca_avg = avg(ca.map(r => r.totalCA));
    }
    return row;
  });
  let teachers;
  if (user.role !== 'TEACHER') {
    teachers = all(`SELECT t.id, t.name, t.designation, COUNT(DISTINCT ca.offering_id) AS assigned_courses FROM teachers t
                    LEFT JOIN course_assignments ca ON ca.teacher_id = t.id AND ca.is_active = 1 ${f.session_id ? 'AND ca.offering_id IN (SELECT o.id FROM course_offerings o JOIN semesters s ON s.id = o.semester_id WHERE s.session_id = ?)' : ''}
                    WHERE t.is_active = 1 GROUP BY t.id ORDER BY t.name`, ...(f.session_id ? [f.session_id] : []))
      .map(t => {
        const c = get(`SELECT SUM(status = 'SCHEDULED') AS scheduled, SUM(status = 'SCHEDULED' AND start_at > ?) AS remaining FROM class_instances WHERE teacher_id = ?`, nowIso, t.id);
        const held = get('SELECT COUNT(*) AS n FROM attendance_dates d JOIN course_assignments ca ON ca.offering_id = d.offering_id AND ca.teacher_id = ? AND ca.is_active = 1', t.id).n;
        return { ...t, scheduled: c.scheduled || 0, remaining: c.remaining || 0, held };
      });
  }
  return { courses, teachers };
}

// ------------------------------------------------------------------ student's own analytics
function studentOwn(user) {
  const st = access.studentOf(user);
  if (!st) throw forbidden();
  const assessment = require('./assessment').forStudent(st.id);
  const attendance = require('./attendance').forStudent(st.id);
  const progress = all(`SELECT se.name AS semester, se.seq, se.status AS semester_status, p.status, p.started_at, p.completed_at FROM student_semester_progress p
                        JOIN semesters se ON se.id = p.semester_id WHERE p.student_id = ? ORDER BY se.seq`, st.id);
  return { assessment, attendance: attendance.map(a => ({ ...a, dates: undefined })), progress, threshold: settings.get('attendance').lowAttendanceWarningPercent };
}

// ------------------------------------------------------------------ export specifications
function exportSpec(kind, user, f = {}) {
  const sub = [f.session_id && (get('SELECT name FROM academic_sessions WHERE id = ?', f.session_id) || {}).name && `Session ${get('SELECT name FROM academic_sessions WHERE id = ?', f.session_id).name}`,
    f.semester_id && (get('SELECT name FROM semesters WHERE id = ?', f.semester_id) || {}).name, f.from && `From ${f.from}`, f.to && `To ${f.to}`].filter(Boolean).join(' · ');
  switch (kind) {
    case 'attendance-courses': {
      const r = attendanceStats(user, f);
      return { title: 'Course-wise Attendance Report', subtitle: sub, rows: r.courses, columns: [
        { key: 'session_name', label: 'Session', width: 1 }, { key: 'semester_name', label: 'Semester', width: 1.4 }, { key: 'course_code', label: 'Code', width: 0.8 },
        { key: 'title', label: 'Course', width: 2.2 }, { key: 'teachers', label: 'Teacher(s)', width: 1.8 }, { key: 'students', label: 'Students', width: 0.7 },
        { key: 'classes_held', label: 'Classes held', width: 0.7 }, { key: 'average_percent', label: 'Avg %', width: 0.6 }, { key: 'below_threshold', label: `Below ${r.threshold}%`, width: 0.7 }] };
    }
    case 'attendance-low': {
      const r = attendanceStats(user, f);
      return { title: `Low Attendance (below ${r.threshold}%)`, subtitle: sub, orientation: 'portrait', rows: r.lowAttendance, columns: [
        { key: 'session_name', label: 'Session', width: 1 }, { key: 'course_code', label: 'Course', width: 0.9 }, { key: 'roll_no', label: 'Roll', width: 0.8 },
        { key: 'registration_no', label: 'Registration', width: 1 }, { key: 'present', label: 'Present', width: 0.6 }, { key: 'total', label: 'Recorded', width: 0.6 },
        { key: 'percent', label: '%', width: 0.5 }, { key: 'marks', label: 'Marks', width: 0.5 }] };
    }
    case 'assessment-courses': {
      const r = assessmentStats(user, f);
      return { title: 'Course-wise Assessment Report', subtitle: sub, rows: r.courses, columns: [
        { key: 'session_name', label: 'Session', width: 1 }, { key: 'semester_name', label: 'Semester', width: 1.3 }, { key: 'course_code', label: 'Code', width: 0.8 },
        { key: 'title', label: 'Course', width: 2 }, { key: 'students', label: 'Students', width: 0.6 }, { key: 'ct1_avg', label: 'CT1 avg', width: 0.6 },
        { key: 'ct2_avg', label: 'CT2 avg', width: 0.6 }, { key: 'ct3_avg', label: 'CT3 avg', width: 0.6 }, { key: 'best_two_avg', label: 'Best 2 avg', width: 0.7 },
        { key: 'total_ca_avg', label: 'Total CA avg', width: 0.7 }, { key: 'highest', label: 'Highest', width: 0.6 }, { key: 'lowest', label: 'Lowest', width: 0.6 }] };
    }
    case 'assessment-positions': {
      const r = assessmentStats(user, { ...f, include_positions: true });
      return { title: 'Course-wise Student Position (Regular Assessment)', subtitle: sub, orientation: 'portrait', rows: r.positions, columns: [
        { key: 'course_code', label: 'Course', width: 0.9 }, { key: 'session_name', label: 'Session', width: 1 }, { key: 'roll_no', label: 'Roll', width: 0.8 },
        { key: 'registration_no', label: 'Registration', width: 1 }, { key: 'total_ca', label: 'Total CA', width: 0.7 }, { key: 'grade', label: 'Grade', width: 0.5 }, { key: 'position', label: 'Position', width: 0.6 }] };
    }
    case 'courses': {
      const r = courseStats(user, f);
      const cols = [{ key: 'session_name', label: 'Session', width: 1 }, { key: 'semester_name', label: 'Semester', width: 1.3 }, { key: 'course_code', label: 'Code', width: 0.8 },
        { key: 'title', label: 'Course', width: 2 }, { key: 'teachers', label: 'Teacher(s)', width: 1.7 }, { key: 'students', label: 'Students', width: 0.6 },
        { key: 'scheduled', label: 'Scheduled', width: 0.7 }, { key: 'held', label: 'Held', width: 0.5 }, { key: 'remaining', label: 'Remaining', width: 0.7 }, { key: 'cancelled', label: 'Cancelled', width: 0.7 }];
      if (user.role !== 'STAFF') cols.push({ key: 'attendance_avg', label: 'Attendance avg %', width: 0.8 }, { key: 'total_ca_avg', label: 'Total CA avg', width: 0.7 });
      return { title: 'Course Summary Report', subtitle: sub, rows: r.courses, columns: cols };
    }
    case 'students-district': {
      const r = studentStats(user, f);
      return { title: 'Student District Distribution', subtitle: sub, orientation: 'portrait', rows: r.byDistrict, columns: [{ key: 'district', label: 'District', width: 2 }, { key: 'students', label: 'Students', width: 1 }] };
    }
    case 'students-sessions': {
      const r = studentStats(user, f);
      return { title: 'Session-wise Student Count', subtitle: sub, orientation: 'portrait', rows: r.bySession, columns: [{ key: 'session', label: 'Session', width: 1.5 }, { key: 'students', label: 'Students', width: 1 }, { key: 'active', label: 'Active', width: 1 }] };
    }
    case 'academic-summary': {
      const o = overview();
      const rows = [
        { item: 'Active students', value: o.totals.students }, { item: 'Teachers (official directory)', value: o.totals.teachers },
        { item: 'Active sessions', value: o.totals.activeSessions }, { item: 'Running semesters', value: o.totals.runningSemesters },
        { item: 'Courses in running semesters', value: o.totals.activeCourses },
        ...o.running.map(s => ({ item: `Running: ${s.session_name} · ${s.name}`, value: `${s.courses} courses, ${s.students} students (${s.start_date || '—'} to ${s.end_date || '—'})` })),
      ];
      requireRole(user, ['ADMIN']);
      return { title: 'Academic Summary Report', subtitle: sub, orientation: 'portrait', rows, columns: [{ key: 'item', label: 'Item', width: 2 }, { key: 'value', label: 'Value', width: 2 }] };
    }
    default: { const e = new Error('Unknown report.'); e.status = 400; throw e; }
  }
}

module.exports = { offerings, overview, studentStats, attendanceStats, assessmentStats, courseStats, studentOwn, exportSpec };
