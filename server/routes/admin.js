'use strict';
/** Dashboards, user accounts, settings, audit, monitoring, backups, approvals and reports. */
const { Router, ah, requirePerm, roles } = require('./common');
const audit = require('../core/audit');
const settings = require('../core/settings');
const { PERMISSIONS, ROLES } = require('../core/permissions');
const { forbidden } = require('../core/errors');
const home = require('../services/home');
const users = require('../services/users');
const admin = require('../services/admin');
const backup = require('../services/backup');
const reports = require('../services/reports');
const exporter = require('../services/exporter');
const files = require('../core/files');

const r = Router();

r.get('/home', ah((req, res) => res.json(home.forUser(req.user))));
r.get('/permissions', (req, res) => res.json({ roles: ROLES, permissions: PERMISSIONS }));

/** Rules everybody may read (needed to explain calculations and render grids). */
r.get('/settings/public', (req, res) => {
  const s = settings.all();
  res.json({ institution: s.institution, routine: s.routine, assessment: s.assessment, attendanceRule: s.attendanceRule, gradingScale: s.gradingScale,
    attendance: s.attendance, reminders: s.reminders, uploads: s.uploads, roll: { departmentCode: s.roll.departmentCode, yearSource: s.roll.yearSource, requiresConfirmation: s.roll.requiresConfirmation, note: s.roll.note } });
});

// ---------------------------------------------------------------- users
r.get('/users', requirePerm('users.manage'), ah((req, res) => res.json(users.list(req.query))));
r.get('/users/teacher-candidates', requirePerm('users.manage'), ah((req, res) => res.json(users.teacherCandidates())));
r.get('/users/login-history', requirePerm('users.manage'), ah((req, res) => res.json(users.loginHistory({ limit: req.query.limit }))));
r.post('/users', requirePerm('users.manage'), ah((req, res) => res.status(201).json(users.createAccount(req.body || {}, req.user))));
r.patch('/users/:id', requirePerm('users.manage'), ah((req, res) => res.json(users.updateAccount(req.params.id, req.body || {}, req.user))));
r.post('/users/:id/reset-password', requirePerm('users.manage'), ah((req, res) => res.json(users.resetPassword(req.params.id, req.user))));
r.post('/users/:id/status', requirePerm('users.manage'), ah((req, res) => res.json(users.setStatus(req.params.id, req.body.status, req.user))));
r.post('/users/:id/unlock', requirePerm('users.manage'), ah((req, res) => res.json(users.unlock(req.params.id, req.user))));

// ---------------------------------------------------------------- settings
r.get('/settings', requirePerm('settings.manage'), ah((req, res) => res.json(admin.getSettings())));
r.put('/settings/:key', requirePerm('settings.manage'), ah((req, res) => res.json(admin.saveSetting(req.params.key, req.body, req.user))));

// ---------------------------------------------------------------- audit
r.get('/audit', requirePerm('audit.view'), ah((req, res) => res.json(admin.auditSearch(req.query))));
r.get('/audit/verify', requirePerm('audit.view'), ah((req, res) => res.json(audit.verifyChain())));
r.get('/audit/export', requirePerm('audit.view'), ah(async (req, res) => {
  const format = req.query.format === 'xlsx' ? 'xlsx' : req.query.format === 'csv' ? 'csv' : 'pdf';
  const spec = admin.auditExportSpec(req.query);
  audit.record({ req, module: 'Audit History', action: 'EXPORT', summary: `Exported ${spec.rows.length} audit record(s) as ${format.toUpperCase()} (${spec.subtitle})` });
  await exporter.send(res, format, spec, `audit-${new Date().toISOString().slice(0, 10)}`);
}));

// ---------------------------------------------------------------- approvals & monitoring
r.get('/approvals', requirePerm('approvals.view'), ah((req, res) => res.json(admin.approvals())));
r.get('/monitoring', requirePerm('monitoring.view'), ah((req, res) => res.json(admin.monitoring())));
r.post('/monitoring/jobs/:name/run', requirePerm('monitoring.view'), ah(async (req, res) => res.json(await admin.runJob(req.params.name, req.user))));
r.post('/monitoring/failures/:id/resolve', requirePerm('monitoring.view'), ah((req, res) => res.json(admin.resolveFailure(req.params.id, req.user))));
r.post('/monitoring/deliveries/retry', requirePerm('monitoring.view'), ah((req, res) => res.json(admin.retryDeliveries(req.user, req.body.ids))));

// ---------------------------------------------------------------- backups
r.get('/backups', requirePerm('backup.manage'), ah((req, res) => res.json({ backups: backup.list(), status: backup.status(), restores: backup.history() })));
r.post('/backups', requirePerm('backup.manage'), ah(async (req, res) => res.status(201).json(await backup.create({ kind: 'MANUAL', user: req.user }))));
r.post('/backups/restore-test', requirePerm('backup.manage'), ah((req, res) => res.json(backup.restoreTest({ user: req.user }))));
r.post('/backups/:id/verify', requirePerm('backup.manage'), ah((req, res) => res.json(backup.verify(req.params.id, { user: req.user }))));
r.post('/backups/:id/restore', requirePerm('backup.manage'), ah(async (req, res) => res.json(await backup.restore(req.params.id, req.user, { confirmText: req.body.confirm }))));
r.delete('/backups/:id', requirePerm('backup.manage'), ah((req, res) => res.json(backup.remove(req.params.id, req.user))));
r.get('/backups/:id/download', requirePerm('backup.manage'), ah((req, res) => {
  const b = backup.get(req.params.id);
  const p = require('path').join(require('../config').BACKUP_DIR, b.file_name);
  audit.record({ req, module: 'Backup & Recovery', action: 'DOWNLOAD', recordType: 'backup', recordId: b.id, recordLabel: b.file_name, summary: 'Downloaded backup file' });
  res.download(p, b.file_name);
}));

// ---------------------------------------------------------------- analytics & reports
r.get('/reports/overview', roles('ADMIN'), ah((req, res) => res.json(reports.overview())));
r.get('/reports/students', requirePerm('reports.view'), ah((req, res) => res.json(reports.studentStats(req.user, req.query))));
r.get('/reports/attendance', requirePerm('reports.view'), ah((req, res) => res.json(reports.attendanceStats(req.user, req.query))));
r.get('/reports/assessment', requirePerm('reports.view'), ah((req, res) => res.json(reports.assessmentStats(req.user, req.query))));
r.get('/reports/courses', requirePerm('reports.view'), ah((req, res) => res.json(reports.courseStats(req.user, req.query))));
r.get('/reports/me', requirePerm('reports.own'), ah((req, res) => res.json(reports.studentOwn(req.user))));
r.get('/reports/export/:kind', requirePerm('reports.view'), ah(async (req, res) => {
  const format = ['xlsx', 'csv'].includes(req.query.format) ? req.query.format : 'pdf';
  const spec = reports.exportSpec(req.params.kind, req.user, req.query);
  if (req.query.orientation === 'portrait' || req.query.orientation === 'landscape') spec.orientation = req.query.orientation;
  audit.record({ req, module: 'Analytics & Reports', action: 'EXPORT', recordType: 'report', recordId: req.params.kind, summary: `Exported report "${spec.title}" as ${format.toUpperCase()}` });
  await exporter.send(res, format, spec, `${req.params.kind}-${new Date().toISOString().slice(0, 10)}`);
}));

// Storage info for the Admin (no file listing to avoid exposing private files).
r.get('/storage', requirePerm('monitoring.view'), ah((req, res) => res.json(files.storageStats())));

void forbidden;
module.exports = r;
