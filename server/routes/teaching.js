'use strict';
/** Attendance, regular assessment and course resources. */
const { Router, ah, requirePerm, upload, roles, bool } = require('./common');
const files = require('../core/files');
const audit = require('../core/audit');
const { badRequest, forbidden } = require('../core/errors');
const attendance = require('../services/attendance');
const assessment = require('../services/assessment');
const resources = require('../services/resources');
const exporter = require('../services/exporter');

const r = Router();

// ---------------------------------------------------------------- attendance
r.get('/attendance/:offeringId/sheet', requirePerm('attendance.view'), ah((req, res) => res.json(attendance.sheet(req.params.offeringId, req.query.date, req.user))));
r.post('/attendance/:offeringId/start', requirePerm('attendance.take'), ah((req, res) => res.json(attendance.start(req.params.offeringId, req.body.date, req.user))));
r.post('/attendance/:offeringId/mark', requirePerm('attendance.take'), ah((req, res) => {
  const { date, student_id: studentId, status, advance } = req.body || {};
  res.json(attendance.mark(req.params.offeringId, date, studentId, status, req.user, { advance: advance !== false }));
}));
r.post('/attendance/:offeringId/cursor', requirePerm('attendance.take'), ah((req, res) => res.json(attendance.setCursor(req.params.offeringId, req.body.date, req.body.student_id, req.user))));
r.post('/attendance/:offeringId/bulk', requirePerm('attendance.take'), ah((req, res) => res.json(attendance.bulk(req.params.offeringId, req.body.date, req.body.entries, req.user))));
r.delete('/attendance/:offeringId/dates/:date', requirePerm('attendance.take'), ah((req, res) => res.json(attendance.removeDate(req.params.offeringId, req.params.date, req.user))));
r.get('/attendance/:offeringId/grid', requirePerm('attendance.view'), ah((req, res) => res.json(attendance.grid(req.params.offeringId, req.user))));
r.get('/attendance/:offeringId/export', requirePerm('attendance.view'), ah(async (req, res) => {
  const g = attendance.grid(req.params.offeringId, req.user);
  const dates = g.dates;
  const rows = g.rows.map(x => ({ ...x, ...Object.fromEntries(dates.map(d => [`d_${d}`, x.cells[d] || ''])) }));
  const o = g.offering || {};
  audit.record({ req, module: 'Attendance', action: 'EXPORT', recordType: 'course_offering', recordId: req.params.offeringId, summary: `Exported attendance sheet (${(req.query.format || 'pdf').toUpperCase()})` });
  await exporter.send(res, req.query.format || 'pdf', {
    title: `Attendance — ${o.course_code || ''} ${o.title || ''}`.trim(), subtitle: [o.session_name && `Session ${o.session_name}`, o.semester_name].filter(Boolean).join(' · '),
    orientation: 'landscape', fontSize: dates.length > 25 ? 6 : 7.5, sheetName: 'Attendance',
    columns: [{ key: 'roll_no', label: 'Roll', width: 0.9 }, ...dates.map(d => ({ key: `d_${d}`, label: d.slice(5), width: 0.4 })),
      { key: 'present', label: 'P', width: 0.4 }, { key: 'total', label: 'Total', width: 0.45 }, { key: 'percent', label: '%', width: 0.5 }, { key: 'marks', label: 'Marks', width: 0.5 }],
    rows,
  }, `attendance-${o.course_code || 'course'}`);
}));
r.get('/me/attendance', roles('STUDENT'), ah((req, res) => res.json(attendance.forStudent(req.user.student_id || '-', { semesterId: req.query.semester_id }))));

// ---------------------------------------------------------------- regular assessment
r.get('/assessment/:offeringId', requirePerm('assessment.view'), ah((req, res) => res.json(assessment.table(req.params.offeringId, req.user))));
r.put('/assessment/:offeringId/students/:studentId', requirePerm('assessment.edit'), ah((req, res) => res.json(assessment.updateMarks(req.params.offeringId, req.params.studentId, req.body || {}, req.user))));
r.post('/assessment/:offeringId/bulk', requirePerm('assessment.edit'), ah((req, res) => res.json(assessment.bulkUpdate(req.params.offeringId, req.body.rows, req.user))));
r.post('/assessment/:offeringId/import', requirePerm('assessment.edit'), upload(10), ah(async (req, res) => res.json(await assessment.importPreview(req.params.offeringId, req.file, req.user))));
r.post('/assessment/:offeringId/import/confirm', requirePerm('assessment.edit'), ah((req, res) => {
  if (!Array.isArray(req.body.rows)) throw badRequest('Nothing to import.');
  res.json(assessment.importConfirm(req.params.offeringId, req.body.rows, req.body.columns || ['ct1', 'ct2', 'ct3'], req.user));
}));
r.get('/assessment/:offeringId/export', requirePerm('assessment.view'), ah(async (req, res) => {
  if (req.user.role === 'STUDENT') throw forbidden('Use the print view to print your course table.');
  const t = assessment.table(req.params.offeringId, req.user);
  const o = t.offering;
  audit.record({ req, module: 'Regular Assessment', action: 'EXPORT', recordType: 'course_offering', recordId: o.id, recordLabel: o.course_code, summary: `Exported assessment table (${(req.query.format || 'pdf').toUpperCase()})` });
  await exporter.send(res, req.query.format || 'pdf', {
    title: `Regular Assessment — ${o.course_code} ${o.title}`, subtitle: `Session ${o.session_name} · ${o.semester_name}${o.teachers.length ? ` · ${o.teachers.join(', ')}` : ''}`,
    orientation: req.query.orientation === 'landscape' ? 'landscape' : 'portrait', fontSize: 8.5, sheetName: 'Assessment',
    columns: [{ key: 'roll_no', label: 'Roll', width: 0.9 }, { key: 'registration_no', label: 'Registration', width: 1.1 },
      { key: 'ct1', label: `CT1 (${t.rules.ctMax})`, width: 0.6 }, { key: 'ct2', label: `CT2 (${t.rules.ctMax})`, width: 0.6 }, { key: 'ct3', label: `CT3 (${t.rules.ctMax})`, width: 0.6 },
      { key: 'best_two', label: `Best two (${t.rules.ctMax * t.rules.bestOf})`, width: 0.8 }, { key: 'attendance_marks', label: `Attendance (${t.rules.attendanceMax})`, width: 0.8 },
      { key: 'total_ca', label: `Total CA (${t.rules.totalMax})`, width: 0.8 }, { key: 'grade', label: 'Grade', width: 0.5 }, { key: 'grade_point', label: 'GP', width: 0.5 }, { key: 'position', label: 'Position', width: 0.6 }],
    rows: t.rows, notes: [`Grading: ${t.rules.gradingSource}`],
  }, `assessment-${o.course_code}`);
}));
r.get('/me/assessment', roles('STUDENT'), ah((req, res) => res.json(assessment.forStudent(req.user.student_id || '-'))));

// ---------------------------------------------------------------- course resources & discussions
r.get('/courses/:id/resources', requirePerm('resources.view'), ah((req, res) => res.json(resources.list(req.params.id, req.user, { includeDeleted: bool(req.query.includeDeleted) }))));
r.post('/courses/:id/resources', upload(), ah(async (req, res) => {
  if (!['ADMIN', 'TEACHER', 'STUDENT'].includes(req.user.role)) throw forbidden();
  res.status(201).json(await resources.create(req.params.id, req.user, req.body || {}, req.file));
}));
r.post('/courses/:id/resources/order', requirePerm('resources.manage'), ah((req, res) => res.json(resources.reorder(req.params.id, req.user, req.body.ids))));
r.patch('/resources/:id', ah((req, res) => res.json(resources.update(req.params.id, req.user, req.body || {}))));
r.post('/resources/:id/file', upload(), ah(async (req, res) => res.json(await resources.replaceFile(req.params.id, req.user, req.file))));
r.delete('/resources/:id', ah((req, res) => res.json(resources.remove(req.params.id, req.user))));
r.post('/resources/:id/restore', requirePerm('resources.manage'), ah((req, res) => res.json(resources.restoreDeleted(req.params.id, req.user))));
r.post('/resources/:id/moderate', requirePerm('resources.manage'), ah((req, res) => res.json(resources.moderate(req.params.id, req.user, { approve: !!req.body.approve, note: req.body.note }))));
r.get('/resources/:id/history', requirePerm('resources.manage'), ah((req, res) => res.json(resources.fileHistory(req.params.id, req.user))));
r.get('/resources/:id/download', requirePerm('resources.view'), ah((req, res) => {
  const f = resources.fileFor(req.params.id, req.user, req.query.version);
  files.send(res, f, { inline: bool(req.query.inline) });
}));
r.get('/resources/:id/replies', requirePerm('resources.view'), ah((req, res) => res.json(resources.replies(req.params.id, req.user))));
r.post('/resources/:id/replies', requirePerm('resources.reply'), ah((req, res) => res.status(201).json(resources.reply(req.params.id, req.user, req.body || {}))));
r.delete('/resource-replies/:id', ah((req, res) => res.json(resources.deleteReply(req.params.id, req.user))));

module.exports = r;
