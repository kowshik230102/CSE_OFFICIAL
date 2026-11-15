const express = require('express');
const crypto = require('crypto');
const multer = require('multer');
const xlsx = require('xlsx');
const { parse } = require('csv-parse/sync');
const { db } = require('../db/schema');
const { authenticateUser } = require('../middleware/auth');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }
});

function todayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function calendarStatus(semester, today = todayKey()) {
  if (semester.start_date > today) return 'UPCOMING';
  if (semester.end_date && semester.end_date < today) return 'RECENT';
  return 'RUNNING';
}

function gradeFor(total) {
  if (total === null || total === undefined) return { grade: '—', point: null };
  if (total >= 80) return { grade: 'A+', point: 4.00 };
  if (total >= 75) return { grade: 'A', point: 3.75 };
  if (total >= 70) return { grade: 'A-', point: 3.50 };
  if (total >= 65) return { grade: 'B+', point: 3.25 };
  if (total >= 60) return { grade: 'B', point: 3.00 };
  if (total >= 55) return { grade: 'B-', point: 2.75 };
  if (total >= 50) return { grade: 'C+', point: 2.50 };
  if (total >= 45) return { grade: 'C', point: 2.25 };
  if (total >= 40) return { grade: 'D', point: 2.00 };
  return { grade: 'F', point: 0.00 };
}

function assessmentSummary(row) {
  const entered = [row.ct1, row.ct2, row.ct3]
    .filter(value => value !== null && value !== undefined && value !== '')
    .map(Number)
    .filter(Number.isFinite)
    .sort((a, b) => b - a);
  const attendance = row.attendance === null || row.attendance === undefined || row.attendance === ''
    ? null : Number(row.attendance);
  const finalMarks = row.finalMarks === null || row.finalMarks === undefined || row.finalMarks === ''
    ? null : Number(row.finalMarks);
  const caComplete = entered.length >= 2 && Number.isFinite(attendance);
  const caMarks = caComplete ? Math.round((entered[0] + entered[1] + attendance) * 10) / 10 : null;
  const complete = caMarks !== null && Number.isFinite(finalMarks);
  const total = complete ? Math.round((caMarks + finalMarks) * 10) / 10 : null;
  return { ...row, best2: caComplete ? Math.round((entered[0] + entered[1]) * 10) / 10 : null, caMarks, total, complete, ...gradeFor(total) };
}

function getRoutineSources() {
  const sources = [];
  for (const routine of db.prepare(`SELECT id, routine_data FROM routines WHERE type = 'CLASS_ROUTINE' ORDER BY updated_at DESC`).all()) {
    try { sources.push(JSON.parse(routine.routine_data || '{}')); } catch (_) { /* skip malformed snapshot */ }
    // Published routine versions preserve a semester's teacher allocation after
    // it has naturally left the active routine at the end of its calendar date.
    for (const version of db.prepare(`SELECT routine_snapshot FROM routine_versions WHERE routine_id = ? ORDER BY created_at DESC`).all(routine.id)) {
      try { sources.push(JSON.parse(version.routine_snapshot || '{}')); } catch (_) { /* skip malformed snapshot */ }
    }
  }
  return sources;
}

function getCalendarSemester(semesterId) {
  return db.prepare(`
    SELECT sem.id, sem.session_id, sem.semester_name, sem.term_code, sem.start_date, sem.end_date,
           sem.class_start_date, sem.class_end_date, sess.session_name
    FROM semesters sem JOIN academic_sessions sess ON sess.id = sem.session_id
    WHERE sem.id = ? AND sem.term_code LIKE 'CAL-%'
      AND (sess.student_info_enabled = 1 OR EXISTS (SELECT 1 FROM students st WHERE st.current_session_id = sess.id))
  `).get(semesterId);
}

function routineSemester(semesterId) {
  for (const source of getRoutineSources()) {
    const found = (source.semesters || []).find(item => (item.semesterId || item.id) === semesterId);
    if (found) return found;
  }
  return null;
}

function routeCourse(semesterId, courseId) {
  const semester = routineSemester(semesterId);
  if (!semester) return null;
  return (semester.courses || []).find(course => (course.courseId || course.id) === courseId || course.id === courseId) || null;
}

function assignedTeacher(course) {
  const teacher = course?.teacher || {};
  return teacher.type === 'department' && teacher.teacherId ? teacher : null;
}

function canEdit(req, course) {
  const teacher = assignedTeacher(course);
  const isChair = req.user.role === 'ADMIN' || req.user.email === 'chair.cse_pust@gmail.com';
  return isChair || Boolean(teacher && req.user.teacherId === teacher.teacherId);
}

function serializeCourse(course) {
  const teacher = assignedTeacher(course);
  return {
    id: course.courseId || course.id,
    course_id: course.courseId || course.id,
    course_code: course.courseCode || course.course_code,
    course_title: course.courseTitle || course.course_title,
    credit_hours: Number(course.creditHours ?? course.credit_hours ?? 0),
    course_type: course.courseType || course.course_type || 'Theory',
    is_assigned: Boolean(teacher),
    assigned_teacher_id: teacher?.teacherId || null,
    assigned_teacher_name: teacher?.teacherName || null,
    assigned_teacher_designation: teacher?.designation || null,
    assignment_note: teacher ? null : 'Assign a department teacher in Create Routine to open this assessment.'
  };
}

router.get('/sessions', authenticateUser, (req, res) => {
  try {
    const today = todayKey();
    const rows = db.prepare(`
      SELECT sess.id, sess.session_name, sess.start_date, sess.end_date,
             sem.id AS semester_id, sem.semester_name, sem.start_date AS semester_start_date,
             sem.end_date AS semester_end_date, sem.class_start_date, sem.class_end_date
      FROM academic_sessions sess
      JOIN semesters sem ON sem.session_id = sess.id
      WHERE (sess.student_info_enabled = 1 OR EXISTS (SELECT 1 FROM students st WHERE st.current_session_id = sess.id))
        AND sem.term_code LIKE 'CAL-%' AND sem.start_date IS NOT NULL
      ORDER BY sem.start_date DESC, sem.created_at DESC
    `).all();
    const studentCounts = new Map(db.prepare(`SELECT current_session_id, COUNT(*) AS count FROM students GROUP BY current_session_id`).all().map(r => [r.current_session_id, r.count]));
    const grouped = new Map();
    for (const row of rows) {
      if (!grouped.has(row.id)) grouped.set(row.id, { id: row.id, session_name: row.session_name, start_date: row.start_date, end_date: row.end_date, student_count: studentCounts.get(row.id) || 0, semesters: [] });
      grouped.get(row.id).semesters.push({ id: row.semester_id, semester_name: row.semester_name, start_date: row.semester_start_date, end_date: row.semester_end_date, class_start_date: row.class_start_date, class_end_date: row.class_end_date });
    }
    const sessions = [...grouped.values()].map(session => {
      const semesters = session.semesters.map(semester => ({ ...semester, calendar_status: calendarStatus(semester, today) }));
      const running = semesters.find(semester => semester.calendar_status === 'RUNNING');
      const upcoming = semesters.find(semester => semester.calendar_status === 'UPCOMING');
      const current = running || upcoming || semesters[0] || null;
      const group = running || upcoming ? 'running' : 'recent';
      return { ...session, group, session_status: running ? 'RUNNING' : upcoming ? 'UPCOMING' : 'PASSED', current_semester: current, semester_count: semesters.length };
    }).sort((a, b) => (a.group === b.group ? String(b.start_date || '').localeCompare(String(a.start_date || '')) : a.group === 'running' ? -1 : 1));
    return res.json({ running: sessions.filter(s => s.group === 'running'), recent: sessions.filter(s => s.group === 'recent') });
  } catch (error) { return res.status(500).json({ error: `Failed to load assessment sessions: ${error.message}` }); }
});

router.get('/sessions/:sessionId/semesters', authenticateUser, (req, res) => {
  try {
    const today = todayKey();
    const session = db.prepare('SELECT id, session_name FROM academic_sessions s WHERE id = ? AND (student_info_enabled = 1 OR EXISTS (SELECT 1 FROM students st WHERE st.current_session_id = s.id))').get(req.params.sessionId);
    if (!session) return res.status(404).json({ error: 'Session not found.' });
    const semesters = db.prepare(`
      SELECT id, semester_name, term_code, start_date, end_date, class_start_date, class_end_date
      FROM semesters WHERE session_id = ? AND term_code LIKE 'CAL-%' AND start_date <= ?
      ORDER BY start_date ASC, created_at ASC
    `).all(session.id, today).map(semester => ({ ...semester, calendar_status: calendarStatus(semester, today) }));
    return res.json({ session, semesters });
  } catch (error) { return res.status(500).json({ error: `Failed to load semesters: ${error.message}` }); }
});

router.get('/semesters/:semesterId/courses', authenticateUser, (req, res) => {
  try {
    const semester = getCalendarSemester(req.params.semesterId);
    if (!semester) return res.status(404).json({ error: 'Calendar semester not found.' });
    const linked = routineSemester(semester.id);
    const courses = (linked?.courses || []).filter(course => course.isIncluded !== false).map(serializeCourse);
    return res.json({ semester: { ...semester, calendar_status: calendarStatus(semester) }, courses });
  } catch (error) { return res.status(500).json({ error: `Failed to load routine courses: ${error.message}` }); }
});

router.get('/semesters/:semesterId/courses/:courseId/marks', authenticateUser, (req, res) => {
  try {
    const semester = getCalendarSemester(req.params.semesterId);
    const sourceCourse = routeCourse(req.params.semesterId, req.params.courseId);
    if (!semester || !sourceCourse) return res.status(404).json({ error: 'This course is not available in the selected calendar routine.' });
    const course = serializeCourse(sourceCourse);
    if (!course.is_assigned) return res.status(409).json({ error: 'This course has no routine teacher assignment yet.' });
    const students = db.prepare(`
      SELECT st.id, st.student_roll, st.registration_no, u.first_name || ' ' || u.last_name AS student_name
      FROM students st JOIN users u ON u.id = st.user_id
      WHERE st.current_session_id = ? ORDER BY st.student_roll ASC
    `).all(semester.session_id);
    const marks = db.prepare(`SELECT student_id, ct1, ct2, ct3, attendance, final_marks FROM regular_assessment_marks WHERE calendar_semester_id = ? AND course_id = ?`).all(semester.id, course.course_id);
    const markMap = new Map(marks.map(mark => [mark.student_id, mark]));
    const rows = students.map(student => assessmentSummary({
      studentId: student.id, studentRoll: student.student_roll, registrationNo: student.registration_no, studentName: student.student_name,
      ct1: markMap.get(student.id)?.ct1 ?? null, ct2: markMap.get(student.id)?.ct2 ?? null, ct3: markMap.get(student.id)?.ct3 ?? null,
      attendance: markMap.get(student.id)?.attendance ?? null, finalMarks: markMap.get(student.id)?.final_marks ?? null
    }));
    const ranked = rows.filter(row => row.complete).sort((a, b) => b.total - a.total);
    let position = 0;
    ranked.forEach((row, index) => { if (index === 0 || row.total < ranked[index - 1].total) position = index + 1; row.position = position; });
    const positions = new Map(ranked.map(row => [row.studentId, row.position]));
    return res.json({ semester: { ...semester, calendar_status: calendarStatus(semester) }, course, canEdit: canEdit(req, sourceCourse), matrix: rows.map(row => ({ ...row, position: positions.get(row.studentId) || null })), finalMaxMarks: 70 });
  } catch (error) { return res.status(500).json({ error: `Failed to load assessment report: ${error.message}` }); }
});

router.post('/semesters/:semesterId/courses/:courseId/marks', authenticateUser, (req, res) => {
  try {
    const semester = getCalendarSemester(req.params.semesterId);
    const sourceCourse = routeCourse(req.params.semesterId, req.params.courseId);
    if (!semester || !sourceCourse) return res.status(404).json({ error: 'This course is not available in the selected calendar routine.' });
    if (!assignedTeacher(sourceCourse)) return res.status(409).json({ error: 'Assign a teacher in the routine before entering marks.' });
    if (!canEdit(req, sourceCourse)) return res.status(403).json({ error: 'Only the routine-assigned teacher or an administrator may edit these marks.' });
    if (!Array.isArray(req.body.matrix)) return res.status(400).json({ error: 'Assessment matrix is required.' });
    const enrolled = new Set(db.prepare('SELECT id FROM students WHERE current_session_id = ?').all(semester.session_id).map(student => student.id));
    const courseId = sourceCourse.courseId || sourceCourse.id;
    const clean = value => value === '' || value === null || value === undefined ? null : Number(value);
    for (const row of req.body.matrix) for (const field of ['ct1', 'ct2', 'ct3', 'attendance']) { const value = clean(row[field]); if (value !== null && (!Number.isFinite(value) || value < 0 || value > 10)) return res.status(400).json({ error: `${field} must be between 0 and 10.` }); }
    for (const row of req.body.matrix) { const value = clean(row.finalMarks); if (value !== null && (!Number.isFinite(value) || value < 0 || value > 70)) return res.status(400).json({ error: 'Final marks must be between 0 and 70.' }); }
    const upsert = db.prepare(`
      INSERT INTO regular_assessment_marks (id, calendar_semester_id, course_id, student_id, ct1, ct2, ct3, attendance, final_marks, updated_by, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(calendar_semester_id, course_id, student_id) DO UPDATE SET
        ct1=excluded.ct1, ct2=excluded.ct2, ct3=excluded.ct3, attendance=excluded.attendance, final_marks=excluded.final_marks, updated_by=excluded.updated_by, updated_at=CURRENT_TIMESTAMP
    `);
    db.transaction(() => req.body.matrix.forEach(row => {
      if (!enrolled.has(row.studentId)) return;
      upsert.run(`ram-${crypto.randomUUID()}`, semester.id, courseId, row.studentId, clean(row.ct1), clean(row.ct2), clean(row.ct3), clean(row.attendance), clean(row.finalMarks), req.user.id);
    }))();
    return res.json({ message: 'Assessment marks saved successfully.' });
  } catch (error) { return res.status(500).json({ error: `Failed to save assessment marks: ${error.message}` }); }
});

// Download Pre-filled Assessment Template (Excel / CSV)
router.get('/semesters/:semesterId/courses/:courseId/template', authenticateUser, (req, res) => {
  try {
    const semester = getCalendarSemester(req.params.semesterId);
    const sourceCourse = routeCourse(req.params.semesterId, req.params.courseId);
    if (!semester || !sourceCourse) {
      return res.status(404).json({ error: 'Course or semester not found.' });
    }

    const course = serializeCourse(sourceCourse);
    const students = db.prepare(`
      SELECT st.id, st.student_roll, st.registration_no, u.first_name || ' ' || u.last_name AS student_name
      FROM students st JOIN users u ON u.id = st.user_id
      WHERE st.current_session_id = ? ORDER BY st.student_roll ASC
    `).all(semester.session_id);

    const marks = db.prepare(`SELECT student_id, ct1, ct2, ct3, attendance, final_marks FROM regular_assessment_marks WHERE calendar_semester_id = ? AND course_id = ?`).all(semester.id, course.course_id);
    const markMap = new Map(marks.map(m => [m.student_id, m]));

    const format = (req.query.format || 'xlsx').toLowerCase();
    const isLab = /lab|sessional/i.test(course.course_type || '');
    const finalHeader = isLab ? 'Lab Final /70' : 'Theory Final /70';

    const cleanCode = (course.course_code || 'Course').replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = `${cleanCode}_Assessment_Template`;

    if (format === 'csv') {
      let csv = 'SL,Roll,Student Name,CT-1 /10,CT-2 /10,CT-3 /10,Attendance /10,Final /70\n';
      students.forEach((s, idx) => {
        const m = markMap.get(s.id);
        const ct1 = m?.ct1 !== null && m?.ct1 !== undefined ? m.ct1 : '';
        const ct2 = m?.ct2 !== null && m?.ct2 !== undefined ? m.ct2 : '';
        const ct3 = m?.ct3 !== null && m?.ct3 !== undefined ? m.ct3 : '';
        const att = m?.attendance !== null && m?.attendance !== undefined ? m.attendance : '';
        const fin = m?.final_marks !== null && m?.final_marks !== undefined ? m.final_marks : '';
        csv += `${idx + 1},"${s.student_roll}","${s.student_name.replace(/"/g, '""')}",${ct1},${ct2},${ct3},${att},${fin}\n`;
      });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}.csv"`);
      return res.send(csv);
    } else {
      // Excel (.xlsx)
      const dataRows = students.map((s, idx) => {
        const m = markMap.get(s.id);
        return {
          'SL': idx + 1,
          'Roll': s.student_roll,
          'Student Name': s.student_name,
          'CT-1 /10': m?.ct1 ?? '',
          'CT-2 /10': m?.ct2 ?? '',
          'CT-3 /10': m?.ct3 ?? '',
          'Attendance /10': m?.attendance ?? '',
          [finalHeader]: m?.final_marks ?? ''
        };
      });

      const worksheet = xlsx.utils.json_to_sheet(dataRows);
      worksheet['!cols'] = [
        { wch: 6 },
        { wch: 16 },
        { wch: 28 },
        { wch: 12 },
        { wch: 12 },
        { wch: 12 },
        { wch: 16 },
        { wch: 18 }
      ];
      const workbook = xlsx.utils.book_new();
      xlsx.utils.book_append_sheet(workbook, worksheet, 'Marks Template');
      const buffer = xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}.xlsx"`);
      return res.send(buffer);
    }
  } catch (err) {
    return res.status(500).json({ error: 'Failed to generate template: ' + err.message });
  }
});

// Bulk Upload Marks (Excel .xlsx / .xls or CSV .csv)
router.post('/semesters/:semesterId/courses/:courseId/upload-marks', authenticateUser, upload.single('file'), (req, res) => {
  try {
    const semester = getCalendarSemester(req.params.semesterId);
    const sourceCourse = routeCourse(req.params.semesterId, req.params.courseId);
    if (!semester || !sourceCourse) {
      return res.status(404).json({ error: 'This course is not available in the selected calendar routine.' });
    }
    if (!assignedTeacher(sourceCourse)) {
      return res.status(409).json({ error: 'Assign a teacher in the routine before entering marks.' });
    }
    if (!canEdit(req, sourceCourse)) {
      return res.status(403).json({ error: 'Only the routine-assigned teacher or an administrator may update these marks.' });
    }

    let parsedRows = [];
    if (req.file) {
      const origName = (req.file.originalname || '').toLowerCase();
      if (origName.endsWith('.xlsx') || origName.endsWith('.xls')) {
        const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const aoa = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: '' });
        if (!aoa || aoa.length === 0) {
          return res.status(400).json({ error: 'The uploaded Excel file contains no data.' });
        }
        let headerIdx = aoa.findIndex(row => Array.isArray(row) && row.some(cell => /roll|student_?roll|reg|id/i.test(String(cell || '').trim())));
        if (headerIdx === -1) headerIdx = 0;
        const headers = (aoa[headerIdx] || []).map(c => String(c || '').trim());
        for (let r = headerIdx + 1; r < aoa.length; r++) {
          const row = aoa[r];
          if (!Array.isArray(row) || row.every(c => c === '' || c === null || c === undefined)) continue;
          const obj = {};
          headers.forEach((h, cIdx) => {
            if (h) obj[h] = row[cIdx] !== undefined ? row[cIdx] : '';
          });
          parsedRows.push(obj);
        }
      } else {
        const text = req.file.buffer.toString('utf-8');
        const records = parse(text, {
          skip_empty_lines: true,
          trim: true,
          relax_column_count: true
        });
        if (!records || records.length === 0) {
          return res.status(400).json({ error: 'No data rows found in CSV file.' });
        }
        let headerIdx = records.findIndex(row => Array.isArray(row) && row.some(cell => /roll|student_?roll|reg|id/i.test(String(cell || '').trim())));
        if (headerIdx === -1) headerIdx = 0;
        const headers = (records[headerIdx] || []).map(c => String(c || '').trim());
        for (let r = headerIdx + 1; r < records.length; r++) {
          const row = records[r];
          if (!Array.isArray(row) || row.every(c => c === '')) continue;
          const obj = {};
          headers.forEach((h, cIdx) => {
            if (h) obj[h] = row[cIdx] !== undefined ? row[cIdx] : '';
          });
          parsedRows.push(obj);
        }
      }
    } else if (req.body.rawCsvText) {
      const records = parse(req.body.rawCsvText, {
        skip_empty_lines: true,
        trim: true,
        relax_column_count: true
      });
      if (!records || records.length === 0) {
        return res.status(400).json({ error: 'No data rows found in pasted CSV text.' });
      }
      let headerIdx = records.findIndex(row => Array.isArray(row) && row.some(cell => /roll|student_?roll|reg|id/i.test(String(cell || '').trim())));
      if (headerIdx === -1) headerIdx = 0;
      const headers = (records[headerIdx] || []).map(c => String(c || '').trim());
      for (let r = headerIdx + 1; r < records.length; r++) {
        const row = records[r];
        if (!Array.isArray(row) || row.every(c => c === '')) continue;
        const obj = {};
        headers.forEach((h, cIdx) => {
          if (h) obj[h] = row[cIdx] !== undefined ? row[cIdx] : '';
        });
        parsedRows.push(obj);
      }
    } else if (Array.isArray(req.body.rows)) {
      parsedRows = req.body.rows;
    } else {
      return res.status(400).json({ error: 'Please upload an Excel (.xlsx, .xls) or CSV (.csv) file.' });
    }

    if (!parsedRows || parsedRows.length === 0) {
      return res.status(400).json({ error: 'The uploaded file has no data rows.' });
    }

    // Get enrolled students
    const students = db.prepare(`
      SELECT st.id, st.student_roll, st.registration_no, u.first_name || ' ' || u.last_name AS student_name
      FROM students st JOIN users u ON u.id = st.user_id
      WHERE st.current_session_id = ? ORDER BY st.student_roll ASC
    `).all(semester.session_id);

    const exactMap = new Map();
    const alphaMap = new Map();
    const digitsMap = new Map();
    students.forEach(st => {
      const cleanRoll = String(st.student_roll || '').trim().toLowerCase();
      exactMap.set(cleanRoll, st);
      alphaMap.set(cleanRoll.replace(/[^a-z0-9]/g, ''), st);
      const digits = cleanRoll.replace(/\D/g, '');
      if (digits) digitsMap.set(digits, st);
      if (st.registration_no) {
        exactMap.set(String(st.registration_no).trim().toLowerCase(), st);
      }
    });

    const findStudent = (raw) => {
      if (raw === null || raw === undefined) return null;
      const str = String(raw).trim().toLowerCase();
      if (!str) return null;
      if (exactMap.has(str)) return exactMap.get(str);
      const alpha = str.replace(/[^a-z0-9]/g, '');
      if (alphaMap.has(alpha)) return alphaMap.get(alpha);
      const digits = str.replace(/\D/g, '');
      if (digits && digitsMap.has(digits)) return digitsMap.get(digits);
      return null;
    };

    // Detect columns from sample row
    const sampleKeys = Object.keys(parsedRows[0] || {});
    const normKey = s => String(s || '').toLowerCase().replace(/[\s_\-\/\.\(\)]+/g, '');

    let rollCol = null, nameCol = null, ct1Col = null, ct2Col = null, ct3Col = null, attCol = null, finalCol = null;
    for (const k of sampleKeys) {
      const n = normKey(k);
      if (!rollCol && (/^roll/.test(n) || /^studentroll/.test(n) || /^studentid/.test(n) || /^reg/.test(n) || n === 'id' || n === 'rollno')) {
        rollCol = k;
      } else if (!nameCol && (/^name/.test(n) || /^studentname/.test(n))) {
        nameCol = k;
      } else if (!ct1Col && (/ct1/.test(n) || /classtest1/.test(n) || /test1/.test(n) || /quiz1/.test(n) || n === 'ct01')) {
        ct1Col = k;
      } else if (!ct2Col && (/ct2/.test(n) || /classtest2/.test(n) || /test2/.test(n) || /quiz2/.test(n) || n === 'ct02')) {
        ct2Col = k;
      } else if (!ct3Col && (/ct3/.test(n) || /classtest3/.test(n) || /test3/.test(n) || /quiz3/.test(n) || n === 'ct03')) {
        ct3Col = k;
      } else if (!attCol && (/att/.test(n) || /presence/.test(n))) {
        attCol = k;
      } else if (!finalCol && (/final/.test(n) || /semesterfinal/.test(n) || /exam/.test(n))) {
        finalCol = k;
      }
    }

    if (!rollCol) {
      for (const k of sampleKeys) {
        if (normKey(k).includes('roll')) { rollCol = k; break; }
      }
    }

    if (!rollCol) {
      return res.status(400).json({
        error: 'Could not detect a Roll number column in the file. Please name the column "Roll" or "Student Roll".'
      });
    }

    const columnsPresent = {
      ct1: Boolean(ct1Col),
      ct2: Boolean(ct2Col),
      ct3: Boolean(ct3Col),
      attendance: Boolean(attCol),
      finalMarks: Boolean(finalCol)
    };

    if (!columnsPresent.ct1 && !columnsPresent.ct2 && !columnsPresent.ct3 && !columnsPresent.attendance && !columnsPresent.finalMarks) {
      return res.status(400).json({
        error: 'No mark columns (CT-1, CT-2, CT-3, Attendance, or Final) were detected in the file.'
      });
    }

    const cleanMark = (val, max, fieldName, roll) => {
      if (val === '' || val === null || val === undefined || val === '—' || val === '-') return null;
      const num = Number(val);
      if (!Number.isFinite(num)) {
        throw new Error(`Invalid non-numeric value "${val}" for ${fieldName} (Roll: ${roll}).`);
      }
      if (num < 0 || num > max) {
        throw new Error(`Mark ${num} for ${fieldName} (Roll: ${roll}) must be between 0 and ${max}.`);
      }
      return Math.round(num * 10) / 10;
    };

    const matchedEntries = [];
    const warnings = [];
    const seenRolls = new Set();

    parsedRows.forEach((row, idx) => {
      const rawRoll = row[rollCol];
      if (rawRoll === '' || rawRoll === null || rawRoll === undefined) return;
      const student = findStudent(rawRoll);
      if (!student) {
        warnings.push(`Row ${idx + 2}: Student roll "${rawRoll}" was not found in enrolled students.`);
        return;
      }
      if (seenRolls.has(student.id)) return;
      seenRolls.add(student.id);

      try {
        const ct1 = columnsPresent.ct1 ? cleanMark(row[ct1Col], 10, 'CT-1', rawRoll) : null;
        const ct2 = columnsPresent.ct2 ? cleanMark(row[ct2Col], 10, 'CT-2', rawRoll) : null;
        const ct3 = columnsPresent.ct3 ? cleanMark(row[ct3Col], 10, 'CT-3', rawRoll) : null;
        const att = columnsPresent.attendance ? cleanMark(row[attCol], 10, 'Attendance', rawRoll) : null;
        const finalMarks = columnsPresent.finalMarks ? cleanMark(row[finalCol], 70, 'Final Marks', rawRoll) : null;

        matchedEntries.push({
          studentId: student.id,
          studentRoll: student.student_roll,
          studentName: student.student_name,
          ct1,
          ct2,
          ct3,
          attendance: att,
          finalMarks
        });
      } catch (err) {
        warnings.push(`Row ${idx + 2}: ${err.message}`);
      }
    });

    if (matchedEntries.length === 0) {
      return res.status(400).json({
        error: 'No student rolls from the file could be matched with the enrolled students of this semester.',
        details: warnings
      });
    }

    const isDryRun = req.query.dryRun === 'true' || req.body.dryRun === true;
    const courseId = sourceCourse.courseId || sourceCourse.id;

    if (!isDryRun) {
      const setClauses = ['updated_by = excluded.updated_by', 'updated_at = CURRENT_TIMESTAMP'];
      if (columnsPresent.ct1) setClauses.push('ct1 = excluded.ct1');
      if (columnsPresent.ct2) setClauses.push('ct2 = excluded.ct2');
      if (columnsPresent.ct3) setClauses.push('ct3 = excluded.ct3');
      if (columnsPresent.attendance) setClauses.push('attendance = excluded.attendance');
      if (columnsPresent.finalMarks) setClauses.push('final_marks = excluded.final_marks');

      const upsert = db.prepare(`
        INSERT INTO regular_assessment_marks (
          id, calendar_semester_id, course_id, student_id, ct1, ct2, ct3, attendance, final_marks, updated_by, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(calendar_semester_id, course_id, student_id) DO UPDATE SET
          ${setClauses.join(', ')}
      `);

      db.transaction(() => {
        for (const entry of matchedEntries) {
          upsert.run(
            `ram-${crypto.randomUUID()}`,
            semester.id,
            courseId,
            entry.studentId,
            entry.ct1,
            entry.ct2,
            entry.ct3,
            entry.attendance,
            entry.finalMarks,
            req.user.id
          );
        }
      })();
    }

    // Return the fresh full matrix
    const currentMarks = db.prepare(`SELECT student_id, ct1, ct2, ct3, attendance, final_marks FROM regular_assessment_marks WHERE calendar_semester_id = ? AND course_id = ?`).all(semester.id, courseId);
    const markMap = new Map(currentMarks.map(m => [m.student_id, m]));

    // If dry run, overlay matched entries on top of current marks
    if (isDryRun) {
      matchedEntries.forEach(entry => {
        const existing = markMap.get(entry.studentId) || {};
        markMap.set(entry.studentId, {
          ...existing,
          ...(columnsPresent.ct1 ? { ct1: entry.ct1 } : {}),
          ...(columnsPresent.ct2 ? { ct2: entry.ct2 } : {}),
          ...(columnsPresent.ct3 ? { ct3: entry.ct3 } : {}),
          ...(columnsPresent.attendance ? { attendance: entry.attendance } : {}),
          ...(columnsPresent.finalMarks ? { final_marks: entry.finalMarks } : {})
        });
      });
    }

    const rows = students.map(student => {
      const m = markMap.get(student.id);
      return assessmentSummary({
        studentId: student.id,
        studentRoll: student.student_roll,
        registrationNo: student.registration_no,
        studentName: student.student_name,
        ct1: m?.ct1 ?? null,
        ct2: m?.ct2 ?? null,
        ct3: m?.ct3 ?? null,
        attendance: m?.attendance ?? null,
        finalMarks: m?.final_marks ?? null
      });
    });

    const ranked = rows.filter(row => row.complete).sort((a, b) => b.total - a.total);
    let position = 0;
    ranked.forEach((row, index) => {
      if (index === 0 || row.total < ranked[index - 1].total) position = index + 1;
      row.position = position;
    });
    const positions = new Map(ranked.map(row => [row.studentId, row.position]));

    const detectedColumns = [];
    if (columnsPresent.ct1) detectedColumns.push('CT-1');
    if (columnsPresent.ct2) detectedColumns.push('CT-2');
    if (columnsPresent.ct3) detectedColumns.push('CT-3');
    if (columnsPresent.attendance) detectedColumns.push('Attendance');
    if (columnsPresent.finalMarks) detectedColumns.push('Final Marks');

    return res.json({
      success: true,
      message: isDryRun
        ? `Successfully previewed marks for ${matchedEntries.length} student${matchedEntries.length === 1 ? '' : 's'}!`
        : `Successfully saved marks for ${matchedEntries.length} student${matchedEntries.length === 1 ? '' : 's'} to database!`,
      isDryRun,
      matchedCount: matchedEntries.length,
      totalStudents: students.length,
      detectedColumns,
      warnings: warnings.length > 0 ? warnings : null,
      matrix: rows.map(row => ({ ...row, position: positions.get(row.studentId) || null }))
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to process file upload: ' + err.message });
  }
});

module.exports = router;
