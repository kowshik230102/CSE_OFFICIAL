'use strict';
/** Class routine builder, exam routine, class instances (reminder responses) and teacher bookings. */
const { Router, ah, requirePerm, roles, can } = require('./common');
const time = require('../core/time');
const { notFound, forbidden, badRequest } = require('../core/errors');
const routine = require('../services/routine');
const exams = require('../services/exams');
const classes = require('../services/classes');

const r = Router();

// ---------------------------------------------------------------- class routine
r.get('/routine', requirePerm('routine.view'), ah((req, res) => {
  const active = routine.getActive();
  if (!active) return res.json({ active: null, config: routine.config() });
  // Students and teachers only ever see the public department routine; private bookings are never included here.
  res.json({ active });
}));
r.get('/routine/config', requirePerm('routine.view'), (req, res) => res.json(routine.config()));
r.get('/routine/versions', requirePerm('routine.manage'), ah((req, res) => res.json(routine.listVersions())));
r.get('/routine/versions/:id', requirePerm('routine.view'), ah((req, res) => {
  const v = routine.getVersion(req.params.id);
  if (!can(req.user, 'routine.manage') && v.status !== 'PUBLISHED') throw notFound('Routine version');
  res.json(can(req.user, 'routine.manage') ? v : routine.getVersion(req.params.id, { publicOnly: true }));
}));
r.get('/routine/draft', requirePerm('routine.manage'), ah((req, res) => {
  const d = routine.draftRow();
  res.json(d ? routine.getVersion(d.id) : null);
}));
r.post('/routine/drafts', requirePerm('routine.manage'), ah((req, res) => res.status(201).json(routine.createDraft(req.user, { basedOnId: req.body.basedOnId, title: req.body.title }))));
r.patch('/routine/versions/:id', requirePerm('routine.manage'), ah((req, res) => res.json(routine.updateDraftMeta(req.params.id, req.body || {}, req.user))));
r.put('/routine/versions/:id/semesters', requirePerm('routine.manage'), ah((req, res) => {
  if (!Array.isArray(req.body.semesterIds)) throw badRequest('Provide the list of semesters.');
  res.json(routine.setDraftSemesters(req.params.id, req.body.semesterIds, req.user));
}));
r.post('/routine/versions/:id/slots', requirePerm('routine.manage'), ah((req, res) => res.status(201).json(routine.addSlot(req.params.id, req.body || {}, req.user))));
r.patch('/routine/slots/:id', requirePerm('routine.manage'), ah((req, res) => res.json(routine.updateSlot(req.params.id, req.body || {}, req.user))));
r.delete('/routine/slots/:id', requirePerm('routine.manage'), ah((req, res) => res.json(routine.deleteSlot(req.params.id, req.user, req.query.lock_version))));
r.post('/routine/versions/:id/assign', requirePerm('routine.manage'), ah((req, res) => res.json(routine.assignTeacher(req.params.id, req.body.offering_id, req.body || {}, req.user))));
r.get('/routine/versions/:id/validate', requirePerm('routine.manage'), ah((req, res) => res.json(routine.validate(req.params.id))));
r.post('/routine/versions/:id/publish', requirePerm('routine.manage'), ah((req, res) => res.json(routine.publish(req.params.id, req.user, {
  acknowledgeWarnings: !!req.body.acknowledgeWarnings, effective_from: req.body.effective_from }))));
r.post('/routine/versions/:id/discard', requirePerm('routine.manage'), ah((req, res) => { routine.discardDraft(req.params.id, req.user); res.json({ ok: true }); }));
r.post('/routine/semesters/:id/remove', requirePerm('routine.manage'), ah((req, res) => res.json(routine.removeSemester(req.params.id, req.user))));
r.post('/routine/semesters/:id/restore', requirePerm('routine.manage'), ah((req, res) => res.json(routine.removeSemester(req.params.id, req.user, { restore: true }))));
r.put('/teacher-codes/:key', requirePerm('routine.manage'), ah((req, res) => res.json({ code: routine.setTeacherCode(req.params.key, req.body.code, req.user) })));

// ---------------------------------------------------------------- exam routine
r.get('/exams/board', requirePerm('routine.manage'), ah((req, res) => res.json(exams.board({ sessionId: req.query.session_id, semesterId: req.query.semester_id, examType: req.query.exam_type }))));
r.get('/exams', requirePerm('routine.view'), ah((req, res) => {
  const includeDrafts = can(req.user, 'routine.manage') && req.query.include_drafts === '1';
  let { session_id: sessionId } = req.query;
  if (req.user.role === 'STUDENT') sessionId = (require('../services/access').studentOf(req.user) || {}).session_id || '-';
  res.json(exams.list({ semesterId: req.query.semester_id, sessionId, examType: req.query.exam_type, includeDrafts }));
}));
r.post('/exams', requirePerm('routine.manage'), ah((req, res) => res.status(201).json(exams.schedule(req.body || {}, req.user))));
r.post('/exams/publish', requirePerm('routine.manage'), ah((req, res) => res.json(exams.publish(req.body || {}, req.user))));
r.patch('/exams/:id', requirePerm('routine.manage'), ah((req, res) => res.json(exams.update(req.params.id, req.body || {}, req.user))));
r.delete('/exams/:id', requirePerm('routine.manage'), ah((req, res) => res.json(exams.remove(req.params.id, req.user))));
r.get('/exams/:id/history', requirePerm('routine.manage'), ah((req, res) => res.json(exams.history(req.params.id))));

// ---------------------------------------------------------------- class instances
r.get('/classes/:id', ah((req, res) => res.json(classes.instance(req.params.id, req.user))));
r.post('/classes/:id/seen', roles('TEACHER'), ah((req, res) => res.json(classes.markSeen(req.params.id, req.user))));
r.post('/classes/:id/respond', requirePerm('classes.respond'), ah((req, res) => res.json(classes.respond(req.params.id, req.user, req.body || {}))));
r.post('/classes/cancel', requirePerm('classes.respond'), ah((req, res) => res.json(classes.cancel(req.body.ids, req.user, req.body.reason))));
r.post('/classes/:id/restore', requirePerm('classes.respond'), ah((req, res) => res.json(classes.restore(req.params.id, req.user))));
r.get('/courses/:id/classes', ah((req, res) => {
  if (req.user.role === 'STAFF') throw forbidden();
  res.json(classes.courseInstances(req.params.id, req.user, { from: req.query.from }));
}));

// Range views for calendars on the dashboards (max 62 days).
function range(q) {
  const from = time.isValidDate(q.from) ? q.from : time.today();
  let to = time.isValidDate(q.to) ? q.to : time.addDays(from, 6);
  if (time.daysBetween(from, to) > 62) to = time.addDays(from, 62);
  return { from, to };
}
r.get('/teacher/classes', roles('TEACHER'), ah((req, res) => { const { from, to } = range(req.query); res.json(classes.forTeacherBetween(req.user.teacher_id || '-', from, to)); }));
r.get('/student/classes', roles('STUDENT'), ah((req, res) => { const { from, to } = range(req.query); res.json(classes.forStudentBetween(req.user.student_id || '-', from, to)); }));

// ---------------------------------------------------------------- teacher portal: personal routine & private bookings (owner only)
r.get('/teacher/routine', roles('TEACHER'), ah((req, res) => res.json(classes.personalRoutine(req.user))));
r.get('/teacher/courses', roles('TEACHER'), ah((req, res) => res.json(classes.teacherCourses(req.user.teacher_id || '-'))));
r.get('/teacher/bookings', requirePerm('bookings.manage'), ah((req, res) => res.json(classes.listBookings(req.user))));
r.post('/teacher/bookings', requirePerm('bookings.manage'), ah((req, res) => res.status(201).json(classes.saveBooking(req.user, req.body || {}))));
r.put('/teacher/bookings/:id', requirePerm('bookings.manage'), ah((req, res) => res.json(classes.saveBooking(req.user, req.body || {}, req.params.id))));
r.delete('/teacher/bookings/:id', requirePerm('bookings.manage'), ah((req, res) => res.json(classes.deleteBooking(req.user, req.params.id))));

module.exports = r;
