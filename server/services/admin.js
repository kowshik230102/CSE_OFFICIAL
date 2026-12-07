'use strict';
/** Admin: Approval Center, System Monitoring, configurable settings and the audit interface. */
const fs = require('fs');
const config = require('../config');
const time = require('../core/time');
const { db, all, get, run } = require('../core/db');
const audit = require('../core/audit');
const jobs = require('../core/jobs');
const files = require('../core/files');
const events = require('../core/events');
const settings = require('../core/settings');
const { CATEGORIES } = require('../core/notify');
const { badRequest, notFound } = require('../core/errors');

// ------------------------------------------------------------------ approval center
function approvals() {
  return {
    calendars: all(`SELECT c.id, c.version_no, c.uploaded_at, c.extraction_method, c.issues_json, s.name AS semester_name, a.name AS session_name, u.display_name AS uploaded_by_name
                    FROM academic_calendars c JOIN semesters s ON s.id = c.semester_id JOIN academic_sessions a ON a.id = s.session_id LEFT JOIN users u ON u.id = c.uploaded_by
                    WHERE c.status = 'PENDING_REVIEW' ORDER BY c.uploaded_at`).map(c => {
      const issues = JSON.parse(c.issues_json || '[]');
      return { ...c, issues_json: undefined, errors: issues.filter(i => i.level === 'error').length, warnings: issues.filter(i => i.level === 'warning').length };
    }),
    teacherSync: all(`SELECT id, official_profile_id, change_type, changed_fields, before_json, after_json, created_at FROM teacher_sync_changes WHERE status = 'PENDING' ORDER BY created_at`)
      .map(c => ({ ...c, name: (JSON.parse(c.after_json || c.before_json || '{}')).name || c.official_profile_id, before_json: undefined, after_json: undefined })),
    studentImports: all(`SELECT i.id, i.created_at, i.source_type, i.summary_json, a.name AS session_name, f.original_name, u.display_name AS created_by_name
                         FROM student_imports i JOIN academic_sessions a ON a.id = i.session_id LEFT JOIN files f ON f.id = i.file_id LEFT JOIN users u ON u.id = i.created_by
                         WHERE i.status = 'PREVIEW' ORDER BY i.created_at`).map(i => ({ ...i, summary: JSON.parse(i.summary_json || '{}'), summary_json: undefined })),
    corrections: all(`SELECT c.id, c.field, c.current_value, c.requested_value, c.reason, c.created_at, s.roll_no, s.name AS student_name, a.name AS session_name
                      FROM correction_requests c JOIN students s ON s.id = c.student_id JOIN academic_sessions a ON a.id = s.session_id WHERE c.status = 'PENDING' ORDER BY c.created_at`),
  };
}

// ------------------------------------------------------------------ monitoring
function monitoring() {
  const since = new Date(time.now().getTime() - 7 * 864e5).toISOString();
  const dbSize = p => { try { return fs.statSync(p).size; } catch { return 0; } };
  const lifecycle = get("SELECT * FROM scheduler_runs WHERE task = 'semester-lifecycle'");
  return {
    serverTime: { utc: time.iso(), local: time.local(), timezone: time.TZ },
    jobs: jobs.list(),
    failures: all('SELECT * FROM job_failures WHERE resolved_at IS NULL ORDER BY created_at DESC LIMIT 100'),
    semesterAutomation: {
      lastRun: lifecycle || null,
      byStatus: all('SELECT status, COUNT(*) AS n FROM semesters GROUP BY status'),
      manualOverrides: all(`SELECT s.id, s.name, s.status, a.name AS session_name FROM semesters s JOIN academic_sessions a ON a.id = s.session_id WHERE s.status_mode = 'MANUAL'`),
      recentTransitions: all(`SELECT l.*, s.name AS semester_name, a.name AS session_name FROM semester_status_log l JOIN semesters s ON s.id = l.semester_id
                              JOIN academic_sessions a ON a.id = s.session_id ORDER BY l.id DESC LIMIT 15`),
    },
    calendars: {
      pending: get("SELECT COUNT(*) AS n FROM academic_calendars WHERE status = 'PENDING_REVIEW'").n,
      recent: all(`SELECT c.id, c.status, c.version_no, c.extraction_method, c.uploaded_at, c.confirmed_at, s.name AS semester_name, a.name AS session_name
                   FROM academic_calendars c JOIN semesters s ON s.id = c.semester_id JOIN academic_sessions a ON a.id = s.session_id ORDER BY c.uploaded_at DESC LIMIT 10`),
    },
    notifications: {
      byStatus: all('SELECT channel, status, COUNT(*) AS n FROM notification_deliveries WHERE created_at >= ? GROUP BY channel, status', since),
      queued: get("SELECT COUNT(*) AS n FROM notification_deliveries WHERE status = 'PENDING'").n,
      failed: all(`SELECT d.id, d.channel, d.attempts, d.last_error, d.created_at, n.title, u.username FROM notification_deliveries d JOIN notifications n ON n.id = d.notification_id
                   JOIN users u ON u.id = n.user_id WHERE d.status = 'FAILED' ORDER BY d.created_at DESC LIMIT 50`),
      emailConfigured: !!config.SMTP.host, realtimeConnections: events.connectedCount(),
    },
    sync: {
      lastAttendance: get('SELECT MAX(updated_at) AS t, COUNT(*) AS n FROM attendance_records'),
      lastAssessment: get('SELECT MAX(updated_at) AS t, COUNT(*) AS n FROM assessment_marks'),
      teacherSync: get('SELECT * FROM teacher_sync_runs ORDER BY started_at DESC LIMIT 1') || null,
      note: 'Assessment totals are computed from attendance on every read, so they cannot drift out of sync.',
    },
    database: {
      path: config.DB_PATH, sizeBytes: dbSize(config.DB_PATH), walBytes: dbSize(config.DB_PATH + '-wal'),
      quickCheck: db().pragma('quick_check', { simple: true }), journalMode: db().pragma('journal_mode', { simple: true }),
      migrations: all('SELECT version, name, applied_at FROM schema_migrations ORDER BY version'),
    },
    storage: { ...files.storageStats(), uploadDir: config.UPLOAD_DIR },
    backup: require('./backup').status(),
  };
}

function resolveFailure(id, user) {
  const f = get('SELECT * FROM job_failures WHERE id = ?', id);
  if (!f) throw notFound('Job failure');
  run('UPDATE job_failures SET resolved_at = ?, resolved_by = ? WHERE id = ?', time.iso(), user.id, id);
  audit.record({ actor: user, module: 'System Monitoring', action: 'RESOLVE_FAILURE', recordType: 'job_failure', recordId: id, recordLabel: f.task, summary: `Marked failure of ${f.task} as resolved` });
  return { ok: true };
}

async function runJob(name, user) {
  const r = await jobs.runTask(name, { manual: true });
  audit.record({ actor: user, module: 'System Monitoring', action: 'RUN_JOB', recordType: 'job', recordId: name, recordLabel: name, summary: `Ran ${name} manually: ${r.ok ? 'success' : r.skipped ? 'skipped (already running)' : `failed — ${r.error}`}` });
  return r;
}

function retryDeliveries(user, ids) {
  const where = ids && ids.length ? `AND id IN (${ids.map(() => '?').join(',')})` : '';
  const r = run(`UPDATE notification_deliveries SET status = 'PENDING', attempts = 0, next_attempt_at = ?, last_error = NULL WHERE status = 'FAILED' ${where}`, time.iso(), ...(ids || []));
  audit.record({ actor: user, module: 'System Monitoring', action: 'RETRY_DELIVERIES', summary: `Re-queued ${r.changes} failed notification deliveries` });
  return { requeued: r.changes };
}

// ------------------------------------------------------------------ settings
const DAY_NAMES = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const num = (v, lo, hi, field) => { const n = Number(v); if (!Number.isFinite(n) || n < lo || n > hi) throw badRequest(`${field} must be between ${lo} and ${hi}.`); return n; };
const strArr = (v, field) => { if (!Array.isArray(v) || v.some(x => typeof x !== 'string' || !x.trim())) throw badRequest(`${field} must be a list of names.`); return v.map(x => x.trim()); };

const VALIDATORS = {
  institution: v => ({ universityName: String(v.universityName || '').trim(), universityAddress: String(v.universityAddress || '').trim(), departmentName: String(v.departmentName || '').trim(), departmentShort: String(v.departmentShort || '').trim() }),
  roll: v => {
    if (!['FIRST_YEAR', 'SECOND_YEAR'].includes(v.yearSource)) throw badRequest('Choose which session year forms YY.');
    if (!/^\d{2}$/.test(String(v.departmentCode))) throw badRequest('Department code must be two digits.');
    return { departmentCode: String(v.departmentCode), yearSource: v.yearSource, serialDigits: num(v.serialDigits, 2, 3, 'Serial digits'), requiresConfirmation: !!v.requiresConfirmation, note: v.note || settings.DEFAULTS.roll.note };
  },
  gradingScale: v => {
    const bands = (v.bands || []).map(b => ({ minPercent: num(b.minPercent, 0, 100, 'Minimum %'), grade: String(b.grade || '').trim(), gradePoint: num(b.gradePoint, 0, 4, 'Grade point'), interpretation: String(b.interpretation || '') }));
    if (!bands.length || bands.some(b => !b.grade)) throw badRequest('Every grade band needs a letter grade.');
    if (!bands.some(b => b.minPercent === 0)) throw badRequest('The lowest band must start at 0%.');
    return { source: String(v.source || ''), requiresConfirmation: !!v.requiresConfirmation, bands: bands.sort((a, b) => b.minPercent - a.minPercent) };
  },
  attendanceRule: v => {
    const maxMarks = num(v.maxMarks, 1, 100, 'Maximum marks');
    const bands = (v.bands || []).map(b => ({ minPercent: num(b.minPercent, 0, 100, 'Minimum %'), marks: num(b.marks, 0, maxMarks, 'Marks') }));
    if (!bands.some(b => b.minPercent === 0)) throw badRequest('The lowest band must start at 0%.');
    if (!['NONE', 'ROUND', 'FLOOR'].includes(v.percentRounding)) throw badRequest('Choose how percentages are rounded.');
    return { source: String(v.source || ''), maxMarks, percentRounding: v.percentRounding, requiresConfirmation: !!v.requiresConfirmation, note: v.note || '', bands: bands.sort((a, b) => b.minPercent - a.minPercent) };
  },
  assessment: v => ({ ctMax: num(v.ctMax, 1, 100, 'CT maximum'), ctCount: 3, bestOf: num(v.bestOf, 1, 3, 'Best of'), attendanceMax: num(v.attendanceMax, 0, 100, 'Attendance maximum'), totalMax: num(v.totalMax, 1, 300, 'Total maximum') }),
  attendance: v => ({ lowAttendanceWarningPercent: num(v.lowAttendanceWarningPercent, 1, 100, 'Warning threshold') }),
  routine: v => {
    const days = strArr(v.days, 'Days');
    if (days.some(d => !DAY_NAMES.includes(d))) throw badRequest('Unknown day name.');
    const ids = new Set();
    const periods = (v.periods || []).map(p => {
      if (!p.id || ids.has(p.id)) throw badRequest('Each period needs a unique id.');
      ids.add(p.id);
      if (!time.isValidTime(p.start) || !time.isValidTime(p.end) || p.end <= p.start) throw badRequest(`Period ${p.label || p.id}: invalid time range.`);
      return { id: String(p.id), label: String(p.label || p.id), start: p.start, end: p.end, ...(p.isBreak ? { isBreak: true } : {}) };
    });
    for (let i = 1; i < periods.length; i++) if (periods[i].start < periods[i - 1].end) throw badRequest('Periods must be in time order without overlaps.');
    return { source: String(v.source || settings.DEFAULTS.routine.source), days, daysRequireConfirmation: !!v.daysRequireConfirmation, periods,
      theoryRooms: strArr(v.theoryRooms, 'Theory rooms'), labRooms: strArr(v.labRooms, 'Lab rooms'), signatures: strArr(v.signatures || [], 'Signatures') };
  },
  reminders: v => ({ leadMinutes: num(v.leadMinutes, 1, 60, 'Reminder lead time'), repeatMinutes: num(v.repeatMinutes, 5, 120, 'Repeat interval') }),
  notifications: v => ({ emailCategories: (v.emailCategories || []).filter(c => CATEGORIES[c]), defaultQuietHours: null }),
  backup: v => ({ enabled: !!v.enabled, intervalHours: num(v.intervalHours, 1, 168, 'Backup interval'), retainCount: num(v.retainCount, 1, 365, 'Backups kept'), includeUploads: !!v.includeUploads, restoreTestIntervalDays: num(v.restoreTestIntervalDays, 1, 90, 'Restore test interval') }),
  teacherSync: v => {
    for (const k of ['departmentsUrl', 'teacherListUrl', 'profileUrl']) if (!/^https:\/\/[^\s]+$/.test(String(v[k] || ''))) throw badRequest(`${k} must be an https URL.`);
    return { enabled: !!v.enabled, intervalHours: num(v.intervalHours, 1, 720, 'Sync interval'), departmentsUrl: v.departmentsUrl, teacherListUrl: v.teacherListUrl, profileUrl: v.profileUrl,
      departmentCode: String(v.departmentCode || 'D01'), fetchProfiles: v.fetchProfiles !== false };
  },
  uploads: v => {
    const exts = (v.resourceExtensions || []).map(e => String(e).toLowerCase()).filter(e => files.MIME[e]);
    if (!exts.length) throw badRequest('Allow at least one file type.');
    return { maxSizeMB: num(v.maxSizeMB, 1, 100, 'Maximum upload size'), resourceExtensions: exts };
  },
};

function getSettings() {
  return { values: settings.all(), defaults: settings.DEFAULTS, editable: Object.keys(VALIDATORS) };
}

function saveSetting(key, value, user) {
  if (!VALIDATORS[key]) throw badRequest('This setting cannot be changed.');
  const before = settings.get(key);
  const clean = VALIDATORS[key](value || {});
  const after = settings.set(key, clean, user.id);
  audit.record({ actor: user, module: 'System Settings', action: 'UPDATE', recordType: 'setting', recordId: key, recordLabel: key, summary: `Changed setting "${key}"`, ...audit.diff(before, after) });
  if (key === 'routine' || key === 'reminders') {
    try { require('./routine').regenerateAll(); } catch (e) { console.error('[settings] regenerate failed', e.message); }
  }
  return after;
}

// ------------------------------------------------------------------ audit interface
function auditWhere(f) {
  const where = []; const p = [];
  if (f.user) { where.push('(actor_name LIKE ? OR actor_id = ?)'); p.push(`%${f.user}%`, f.user); }
  if (f.record) { where.push('(record_label LIKE ? OR record_id = ? OR summary LIKE ?)'); p.push(`%${f.record}%`, f.record, `%${f.record}%`); }
  if (f.module) { where.push('module = ?'); p.push(f.module); }
  if (f.action) { where.push('action = ?'); p.push(f.action); }
  if (f.role) { where.push('actor_role = ?'); p.push(f.role); }
  if (f.from && time.isValidDate(f.from)) { where.push('created_at >= ?'); p.push(time.zoned(f.from, '00:00').toISOString()); }
  if (f.to && time.isValidDate(f.to)) { where.push('created_at < ?'); p.push(time.zoned(time.addDays(f.to, 1), '00:00').toISOString()); }
  return { sql: where.length ? 'WHERE ' + where.join(' AND ') : '', p };
}

function auditSearch(f = {}) {
  const w = auditWhere(f);
  const size = Math.min(Math.max(Number(f.pageSize) || 50, 1), 200);
  const page = Math.max(Number(f.page) || 1, 1);
  const total = get(`SELECT COUNT(*) AS n FROM audit_logs ${w.sql}`, ...w.p).n;
  const items = all(`SELECT * FROM audit_logs ${w.sql} ORDER BY id DESC LIMIT ? OFFSET ?`, ...w.p, size, (page - 1) * size)
    .map(r => ({ ...r, before: r.before_json ? JSON.parse(r.before_json) : null, after: r.after_json ? JSON.parse(r.after_json) : null, before_json: undefined, after_json: undefined, hash: undefined, prev_hash: undefined }));
  return { items, total, page, pageSize: size, modules: all('SELECT DISTINCT module FROM audit_logs ORDER BY module').map(r => r.module), actions: all('SELECT DISTINCT action FROM audit_logs ORDER BY action').map(r => r.action) };
}

function fmtValue(v) {
  if (v === null || v === undefined) return '';
  if (typeof v !== 'object') return String(v);
  return Object.entries(v).map(([k, x]) => `${k}: ${x === null || x === undefined ? '—' : typeof x === 'object' ? JSON.stringify(x) : x}`).join('; ').slice(0, 1500);
}

function auditExportSpec(f = {}) {
  const w = auditWhere(f);
  const rows = all(`SELECT * FROM audit_logs ${w.sql} ORDER BY id DESC LIMIT 20000`, ...w.p).map(r => {
    const l = time.local(new Date(r.created_at));
    return { when: `${l.date} ${l.time}`, user: r.actor_name || 'System', role: r.actor_role || '', module: r.module, action: r.action, record: r.record_label || r.record_id || '',
      summary: r.summary || '', before: fmtValue(r.before_json ? JSON.parse(r.before_json) : null), after: fmtValue(r.after_json ? JSON.parse(r.after_json) : null) };
  });
  const parts = [f.module && `Module: ${f.module}`, f.action && `Action: ${f.action}`, f.user && `User: ${f.user}`, f.record && `Record: ${f.record}`, f.from && `From ${f.from}`, f.to && `To ${f.to}`].filter(Boolean);
  return {
    title: 'Audit History', subtitle: parts.join(' · ') || 'All records', fontSize: 7, rows, sheetName: 'Audit',
    columns: [{ key: 'when', label: 'Date & time (Dhaka)', width: 1.1 }, { key: 'user', label: 'User', width: 1 }, { key: 'role', label: 'Role', width: 0.6 },
      { key: 'module', label: 'Module', width: 1 }, { key: 'action', label: 'Action', width: 0.9 }, { key: 'record', label: 'Record', width: 1.1 },
      { key: 'summary', label: 'Summary', width: 1.8 }, { key: 'before', label: 'Previous value', width: 1.5 }, { key: 'after', label: 'New value', width: 1.5 }],
  };
}

module.exports = { approvals, monitoring, resolveFailure, runJob, retryDeliveries, getSettings, saveSetting, auditSearch, auditExportSpec, VALIDATORS };
