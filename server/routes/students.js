'use strict';
/** Student information, imports, printing/export and correction requests. */
const { Router, ah, requirePerm, upload, roles, bool } = require('./common');
const { forbidden, badRequest } = require('../core/errors');
const audit = require('../core/audit');
const students = require('../services/students');
const exporter = require('../services/exporter');

const r = Router();

const filters = q => ({ q: q.q, session_id: q.session_id, year: q.year, term: q.term, district: q.district, status: q.status });

r.get('/students', requirePerm('students.view'), ah((req, res) => res.json(students.search({ ...filters(req.query), page: req.query.page, pageSize: req.query.pageSize }))));
r.get('/students/districts', requirePerm('students.view'), ah((req, res) => res.json(students.districts())));
r.get('/students/next-roll', requirePerm('students.edit'), ah((req, res) => res.json(students.previewRoll(req.query.session_id))));
r.get('/students/fields', requirePerm('students.view'), (req, res) => res.json({ fields: ['roll_no', ...students.FIELDS], labels: students.LABELS }));

/** Printable/exportable list with selected columns (A4 portrait or landscape). */
r.get('/students/export', requirePerm('students.edit'), ah(async (req, res) => {
  const all = ['roll_no', ...students.FIELDS, 'session_name', 'current_semester'];
  const labels = { ...students.LABELS, session_name: 'Session', current_semester: 'Current Semester' };
  const cols = String(req.query.columns || 'roll_no,registration_no,name,contact_no,district').split(',').filter(c => all.includes(c));
  if (!cols.length) throw badRequest('Choose at least one column.');
  const data = students.search({ ...filters(req.query), page: 1, pageSize: 5000 });
  const widths = { name: 1.8, present_address: 2.4, permanent_address: 2.4, father_name: 1.5, mother_name: 1.5, registration_no: 1.1 };
  const format = req.query.format || 'pdf';
  audit.record({ req, module: 'Student Information', action: 'EXPORT', recordType: 'student_list', summary: `Exported ${data.rows.length} student record(s) as ${format.toUpperCase()} (${cols.join(', ')})` });
  await exporter.send(res, format, {
    title: req.query.title || 'Student Information', subtitle: req.query.subtitle || '', orientation: req.query.orientation === 'portrait' ? 'portrait' : 'landscape',
    fontSize: Number(req.query.fontSize) || 8.5, sheetName: 'Students',
    columns: [{ key: '__sl', label: 'SL', width: 0.35 }, ...cols.map(c => ({ key: c, label: labels[c] || c, width: widths[c] || 1 }))],
    rows: data.rows.map((row, i) => ({ ...row, __sl: i + 1 })),
  }, `students-${new Date().toISOString().slice(0, 10)}`);
}));

r.post('/students', requirePerm('students.edit'), ah((req, res) => res.status(201).json(students.create(req.body || {}, req.user))));
r.get('/students/import/:id', requirePerm('students.edit'), ah((req, res) => res.json(students.getImport(req.params.id))));
r.post('/students/import', requirePerm('students.edit'), upload(25), ah(async (req, res) => res.status(201).json(await students.importPreview(req.body.session_id, req.file, req.user))));
r.post('/students/import/:id/revalidate', requirePerm('students.edit'), ah((req, res) => res.json(students.revalidate(req.params.id, req.body.rows, { updateExisting: bool(req.body.updateExisting) }))));
r.post('/students/import/:id/confirm', requirePerm('students.edit'), ah((req, res) => res.json(students.importConfirm(req.params.id, req.body.rows, { updateExisting: bool(req.body.updateExisting) }, req.user))));
r.post('/students/import/:id/cancel', requirePerm('students.edit'), ah((req, res) => res.json(students.cancelImport(req.params.id, req.user))));
r.post('/students/accounts', requirePerm('users.manage'), ah(async (req, res) => res.json(await students.provisionAccounts({ sessionId: req.body.session_id, studentIds: req.body.student_ids }, req.user))));

// Own record for students; full record for staff roles.
r.get('/students/:id', ah((req, res) => {
  const u = req.user;
  if (u.role === 'STUDENT' ? u.student_id !== req.params.id : !['ADMIN', 'TEACHER', 'STAFF'].includes(u.role)) throw forbidden();
  res.json(students.getStudent(req.params.id));
}));
r.get('/students/:id/history', ah((req, res) => {
  const u = req.user;
  if (u.role === 'STUDENT' ? u.student_id !== req.params.id : !['ADMIN', 'TEACHER', 'STAFF'].includes(u.role)) throw forbidden();
  res.json(students.history(req.params.id));
}));
r.patch('/students/:id', requirePerm('students.edit'), ah((req, res) => res.json(students.update(req.params.id, req.body || {}, req.user))));
r.patch('/students/:id/status', requirePerm('students.edit'), ah((req, res) => res.json(students.setStatus(req.params.id, req.body.status, req.user))));
r.delete('/students/:id', roles('ADMIN'), ah((req, res) => res.json(students.remove(req.params.id, req.user))));

// Correction requests
r.get('/corrections', ah((req, res) => {
  if (req.user.role === 'STUDENT') return res.json(students.listCorrections({ studentId: req.user.student_id || '-' }));
  if (!['ADMIN', 'STAFF'].includes(req.user.role)) throw forbidden();
  res.json(students.listCorrections({ status: req.query.status || undefined }));
}));
r.post('/corrections', requirePerm('corrections.submit'), ah((req, res) => res.status(201).json(students.submitCorrection(req.user, req.body || {}))));
r.post('/corrections/:id/review', requirePerm('corrections.review'), ah((req, res) => res.json(students.reviewCorrection(req.params.id, { approve: !!req.body.approve, note: req.body.note }, req.user))));

module.exports = r;
