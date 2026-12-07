'use strict';
/** Sessions, semesters, academic calendars, syllabus, course offerings and the teacher directory. */
const { Router, ah, requirePerm, upload, bool } = require('./common');
const { get } = require('../core/db');
const files = require('../core/files');
const { notFound, badRequest, forbidden } = require('../core/errors');
const academic = require('../services/academic');
const calendar = require('../services/calendar');
const ai = require('../services/aiExtract');
const syllabus = require('../services/syllabus');
const courses = require('../services/courses');
const teacherSync = require('../services/teacherSync');
const access = require('../services/access');

const r = Router();

// ---------------------------------------------------------------- sessions & semesters
r.get('/sessions', requirePerm('sessions.view'), ah((req, res) => res.json(academic.listSessions())));
r.post('/sessions', requirePerm('sessions.manage'), ah((req, res) => res.status(201).json(academic.createSession({ startYear: Number(req.body.startYear) }, req.user))));
r.get('/sessions/:id', requirePerm('sessions.view'), ah((req, res) => res.json({ ...academic.getSession(req.params.id), semesters: academic.listSemesters(req.params.id) })));
r.patch('/sessions/:id/status', requirePerm('sessions.manage'), ah((req, res) => res.json(academic.setSessionStatus(req.params.id, req.body.status, req.user))));

r.get('/semesters', requirePerm('sessions.view'), ah((req, res) => res.json(academic.listSemesters(req.query.session_id || null))));
r.get('/semesters/:id', requirePerm('sessions.view'), ah((req, res) => {
  const s = academic.getSemester(req.params.id);
  const out = { ...s, courses: courses.forSemester(s.id, { includeInactive: req.user.role !== 'STUDENT' }), calendar: calendar.current(s.id) };
  if (req.user.role !== 'STUDENT') out.statusLog = academic.statusLog(s.id);
  res.json(out);
}));
r.patch('/semesters/:id/dates', requirePerm('sessions.manage'), ah((req, res) => {
  const { start_date, end_date, version } = req.body || {};
  res.json(academic.updateSemesterDates(req.params.id, { start_date: start_date || null, end_date: end_date || null, version }, req.user));
}));
r.patch('/semesters/:id/status', requirePerm('sessions.manage'), ah((req, res) => res.json(academic.setSemesterStatus(req.params.id, req.body.status, req.user, req.body.note))));

// ---------------------------------------------------------------- academic calendars
r.get('/calendar/ai', requirePerm('calendar.view'), (req, res) => res.json({ enabled: ai.enabled() }));
r.get('/calendar/events', requirePerm('calendar.view'), ah((req, res) => {
  const ids = req.query.semester_id ? [req.query.semester_id] : undefined;
  res.json(calendar.upcomingEvents({ semesterIds: ids, days: Math.min(Number(req.query.days) || 120, 400) }));
}));
r.get('/semesters/:id/calendars', requirePerm('calendar.view'), ah((req, res) => {
  const current = calendar.current(req.params.id);
  const canManage = ['ADMIN', 'TEACHER'].includes(req.user.role);
  res.json({ current, versions: canManage ? calendar.versions(req.params.id) : [] });
}));
r.post('/semesters/:id/calendars', requirePerm('calendar.upload'), upload(30), ah(async (req, res) => {
  res.status(201).json(await calendar.upload(req.params.id, req.file, req.user, { useAI: bool(req.body.useAI), note: req.body.note }));
}));
r.get('/calendars/:id', requirePerm('calendar.view'), ah((req, res) => {
  const c = calendar.getCalendar(req.params.id);
  if (!['ADMIN', 'TEACHER'].includes(req.user.role) && c.status !== 'CONFIRMED') throw notFound('Academic calendar');
  if (!['ADMIN', 'TEACHER'].includes(req.user.role)) { delete c.extracted; delete c.text_excerpt; delete c.issues; }
  res.json(c);
}));
r.put('/calendars/:id/review', requirePerm('calendar.upload'), ah((req, res) => res.json(calendar.saveReview(req.params.id, req.body || {}, req.user))));
r.post('/calendars/:id/confirm', requirePerm('calendar.confirm'), ah((req, res) => res.json(calendar.confirm(req.params.id, req.user, {
  applyDates: req.body.applyDates !== false, applyNextStart: req.body.applyNextStart !== false }))));
r.post('/calendars/:id/reject', requirePerm('calendar.confirm'), ah((req, res) => res.json(calendar.reject(req.params.id, req.user, req.body.note))));
r.post('/calendars/:id/remove', requirePerm('calendar.confirm'), ah((req, res) => res.json(calendar.remove(req.params.id, req.user, req.body.note))));
r.get('/calendars/:id/file', requirePerm('calendar.view'), ah((req, res) => {
  const c = get('SELECT * FROM academic_calendars WHERE id = ?', req.params.id);
  if (!c) throw notFound('Academic calendar');
  if (!['ADMIN', 'TEACHER'].includes(req.user.role) && c.status !== 'CONFIRMED') throw notFound('Academic calendar');
  files.send(res, get('SELECT * FROM files WHERE id = ?', c.file_id), { inline: bool(req.query.inline) });
}));

// ---------------------------------------------------------------- master syllabus
r.get('/syllabus', requirePerm('courses.view'), ah((req, res) => {
  const p = syllabus.published();
  res.json({ published: p ? syllabus.getVersion(p.id) : null, versions: req.user.role === 'ADMIN' ? syllabus.listVersions() : [] });
}));
r.get('/syllabus/versions/:id', requirePerm('courses.view'), ah((req, res) => {
  const v = syllabus.getVersion(req.params.id);
  if (v.status !== 'PUBLISHED' && req.user.role !== 'ADMIN') throw notFound('Syllabus version');
  res.json(v);
}));
r.get('/syllabus/versions/:id/terms/:term', requirePerm('courses.view'), ah((req, res) => {
  const v = syllabus.getVersion(req.params.id);
  if (v.status !== 'PUBLISHED' && req.user.role !== 'ADMIN') throw notFound('Syllabus version');
  res.json(syllabus.semesterView(req.params.id, req.params.term));
}));
r.get('/syllabus/versions/:id/file', requirePerm('courses.view'), ah((req, res) => {
  const v = syllabus.getVersion(req.params.id);
  if (v.status !== 'PUBLISHED' && req.user.role !== 'ADMIN') throw notFound('Syllabus version');
  files.send(res, get('SELECT * FROM files WHERE id = ?', v.file_id), { inline: bool(req.query.inline) });
}));
r.get('/syllabus/versions/:id/terms/:term/file', requirePerm('courses.view'), ah((req, res) => {
  const v = syllabus.getVersion(req.params.id);
  if (v.status !== 'PUBLISHED' && req.user.role !== 'ADMIN') throw notFound('Syllabus version');
  const view = get('SELECT file_id FROM syllabus_semester_views WHERE syllabus_version_id = ? AND term_code = ?', req.params.id, req.params.term);
  if (!view || !view.file_id) throw notFound('Semester syllabus file');
  files.send(res, get('SELECT * FROM files WHERE id = ?', view.file_id), { inline: bool(req.query.inline) });
}));
r.post('/syllabus/versions', requirePerm('syllabus.manage'), upload(40), ah(async (req, res) => {
  const stored = await files.save(req.file, { purpose: 'SYLLABUS', allowed: ['pdf'], userId: req.user.id });
  res.status(201).json(await syllabus.importVersion(stored, req.user, { note: req.body.note }));
}));
r.post('/syllabus/versions/:id/publish', requirePerm('syllabus.manage'), ah((req, res) => res.json(syllabus.publish(req.params.id, req.user, { applyToUpcoming: req.body.applyToUpcoming !== false }))));
r.post('/syllabus/versions/:id/discard', requirePerm('syllabus.manage'), ah((req, res) => { syllabus.discard(req.params.id, req.user); res.json({ ok: true }); }));

// ---------------------------------------------------------------- course offerings
r.get('/semesters/:id/courses', requirePerm('courses.view'), ah((req, res) => res.json(courses.forSemester(req.params.id, { includeInactive: req.user.role !== 'STUDENT' }))));
r.get('/courses/mine', ah((req, res) => res.json(courses.mine(req.user))));
r.get('/courses/:id', requirePerm('courses.view'), ah((req, res) => res.json(courses.detail(req.params.id, req.user))));
r.patch('/courses/:id', requirePerm('courses.edit'), ah((req, res) => res.json(courses.update(req.params.id, req.body || {}, req.user))));
r.post('/courses/:id/assignments', requirePerm('courses.edit'), ah((req, res) => res.json(courses.assign(req.params.id, req.body || {}, req.user))));
r.delete('/courses/:id/assignments/:aid', requirePerm('courses.edit'), ah((req, res) => res.json(courses.unassign(req.params.id, req.params.aid, req.user))));

// ---------------------------------------------------------------- teacher directory (read-only + Admin review of website changes)
r.get('/teachers', requirePerm('teachers.view'), ah((req, res) => res.json(teacherSync.directory({ includeInactive: req.user.role === 'ADMIN' && bool(req.query.includeInactive) }))));
r.get('/teachers/sync/runs', requirePerm('teachers.review'), ah((req, res) => res.json(teacherSync.runs(30))));
r.get('/teachers/sync/changes', requirePerm('teachers.review'), ah((req, res) => res.json(teacherSync.listChanges({ status: req.query.status || 'PENDING' }))));
r.post('/teachers/sync', requirePerm('teachers.review'), ah(async (req, res) => res.json(await teacherSync.runSync({ user: req.user }))));
r.post('/teachers/sync/changes/review-many', requirePerm('teachers.review'), ah((req, res) => {
  if (!Array.isArray(req.body.ids) || !['APPROVE', 'REJECT'].includes(req.body.decision)) throw badRequest('Select changes and a decision.');
  res.json(teacherSync.reviewMany(req.body.ids, { approve: req.body.decision === 'APPROVE', note: req.body.note }, req.user));
}));
r.post('/teachers/sync/changes/:id/review', requirePerm('teachers.review'), ah((req, res) => res.json(teacherSync.review(req.params.id, { approve: !!req.body.approve, note: req.body.note }, req.user))));
r.get('/teachers/:id', requirePerm('teachers.view'), ah((req, res) => {
  const t = teacherSync.teacher(req.params.id);
  if (!t.is_active && req.user.role !== 'ADMIN') throw notFound('Teacher');
  res.json(t);
}));
r.get('/external/departments', requirePerm('routine.manage', 'courses.edit'), ah((req, res) => res.json(teacherSync.externalDepartments())));
r.get('/external/departments/:code/teachers', requirePerm('routine.manage', 'courses.edit'), ah((req, res) => res.json(teacherSync.externalTeachers(req.params.code))));
r.post('/external/sync', requirePerm('teachers.review'), ah(async (req, res) => res.json(await teacherSync.syncExternal({ user: req.user }))));

// Students' own course pages need offering-level access checks.
r.get('/courses/:id/access', ah((req, res) => {
  const o = access.offering(req.params.id);
  if (!access.canViewOffering(req.user, o)) throw forbidden('You do not have access to this course.');
  res.json({ ok: true, canTeach: req.user.role === 'ADMIN' || access.isAssignedTeacher(req.user, o.id) });
}));

module.exports = r;
