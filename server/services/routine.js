'use strict';
/**
 * Department class routine.
 *  - One routine stream with immutable PUBLISHED versions and at most one editable DRAFT.
 *  - Save (draft edits) and Publish are separate; only publishing changes the public schedule.
 *  - Grid structure (days, periods, break, rooms) comes from settings.routine, copied from the
 *    previous routine project.
 *  - Publishing validates conflicts, applies course-teacher assignments, regenerates dated class
 *    instances (past instances are never modified) and notifies affected users.
 *  - "Remove semester" hides one semester from the public schedule without deleting history.
 */
const crypto = require('crypto');
const time = require('../core/time');
const { db, all, get, run, insert } = require('../core/db');
const settings = require('../core/settings');
const audit = require('../core/audit');
const { notify, audience } = require('../core/notify');
const { badRequest, notFound, conflict, staleVersion } = require('../core/errors');
const calc = require('./calc');

function config() {
  const r = settings.get('routine');
  return { days: r.days, periods: r.periods, theoryRooms: r.theoryRooms, labRooms: r.labRooms, signatures: r.signatures, source: r.source };
}

const SLOT_SELECT = `SELECT sl.*, o.course_code, o.title AS course_title, o.credit, o.course_type, o.required_weekly_hours,
  se.term_code, se.year_no, se.term_no, se.name AS semester_name, a.name AS session_name,
  t.name AS teacher_name, t.designation AS teacher_designation,
  x.name AS ext_teacher_name, x.dept_code AS ext_dept_code, xd.name AS ext_dept_name,
  COALESCE(tc.short_code, xc.short_code) AS teacher_code
  FROM routine_slots sl JOIN course_offerings o ON o.id = sl.offering_id JOIN semesters se ON se.id = sl.semester_id
  JOIN academic_sessions a ON a.id = se.session_id
  LEFT JOIN teachers t ON t.id = sl.teacher_id LEFT JOIN external_teachers x ON x.id = sl.external_teacher_id
  LEFT JOIN external_departments xd ON xd.code = x.dept_code
  LEFT JOIN teacher_codes tc ON tc.teacher_key = 'T:' || sl.teacher_id LEFT JOIN teacher_codes xc ON xc.teacher_key = 'X:' || sl.external_teacher_id`;

function decorateSlot(s, periods) {
  const cov = calc.coveredPeriods(periods, s.period_id, s.span) || [];
  const teacherName = s.teacher_name || s.ext_teacher_name || null;
  return {
    ...s, covered: cov.map(p => p.id), start_time: cov[0] ? cov[0].start : null, end_time: cov.length ? cov[cov.length - 1].end : null,
    teacher_name: teacherName, teacher_code: s.teacher_code || (teacherName ? calc.teacherShortCode(teacherName) : null),
    short_term: calc.shortTerm(s.year_no, s.term_no),
  };
}

function versionRow(id) {
  const v = get(`SELECT v.*, cu.display_name AS created_by_name, uu.display_name AS updated_by_name, pu.display_name AS published_by_name
                 FROM routine_versions v LEFT JOIN users cu ON cu.id = v.created_by LEFT JOIN users uu ON uu.id = v.updated_by
                 LEFT JOIN users pu ON pu.id = v.published_by WHERE v.id = ?`, id);
  if (!v) throw notFound('Routine version');
  return v;
}

function versionSemesters(versionId) {
  return all(`SELECT rvs.*, se.name, se.term_code, se.year_no, se.term_no, se.status, se.session_id, a.name AS session_name, u.display_name AS removed_by_name
              FROM routine_version_semesters rvs JOIN semesters se ON se.id = rvs.semester_id JOIN academic_sessions a ON a.id = se.session_id
              LEFT JOIN users u ON u.id = rvs.removed_by WHERE rvs.version_id = ? ORDER BY se.year_no, se.term_no`, versionId)
    .map(s => ({ ...s, short_term: calc.shortTerm(s.year_no, s.term_no) }));
}

function getVersion(id, { publicOnly = false } = {}) {
  const v = versionRow(id);
  const cfg = config();
  let semesters = versionSemesters(id);
  if (publicOnly) semesters = semesters.filter(s => s.is_public);
  const semIds = new Set(semesters.map(s => s.semester_id));
  const slots = all(`${SLOT_SELECT} WHERE sl.version_id = ? ORDER BY se.year_no, se.term_no`, id)
    .filter(s => semIds.has(s.semester_id)).map(s => decorateSlot(s, cfg.periods));
  return { ...v, semesters, slots, config: cfg };
}

function listVersions() {
  return all(`SELECT v.id, v.version_no, v.title, v.academic_year, v.effective_from, v.status, v.change_summary, v.created_at, v.updated_at, v.published_at,
              cu.display_name AS created_by_name, uu.display_name AS updated_by_name, pu.display_name AS published_by_name, v.based_on_id,
              (SELECT COUNT(*) FROM routine_slots s WHERE s.version_id = v.id) AS slot_count
              FROM routine_versions v LEFT JOIN users cu ON cu.id = v.created_by LEFT JOIN users uu ON uu.id = v.updated_by
              LEFT JOIN users pu ON pu.id = v.published_by ORDER BY v.version_no DESC`);
}

const activeVersionRow = () => get("SELECT * FROM routine_versions WHERE status = 'PUBLISHED' ORDER BY version_no DESC LIMIT 1");
const draftRow = () => get("SELECT * FROM routine_versions WHERE status = 'DRAFT' ORDER BY version_no DESC LIMIT 1");

/** The public department routine (published version, public semesters only). */
function getActive() {
  const v = activeVersionRow();
  return v ? getVersion(v.id, { publicOnly: true }) : null;
}

// ------------------------------------------------------------------ drafts
function createDraft(user, { basedOnId, title } = {}) {
  if (draftRow()) throw conflict('A draft routine already exists. Continue editing it or discard it first.');
  const base = basedOnId ? versionRow(basedOnId) : activeVersionRow();
  const id = crypto.randomUUID();
  const nowIso = time.iso();
  const versionNo = (get('SELECT MAX(version_no) AS n FROM routine_versions').n || 0) + 1;
  db().transaction(() => {
    insert('routine_versions', {
      id, version_no: versionNo, title: title || (base ? base.title : 'Class Routine'), academic_year: base ? base.academic_year : null,
      effective_from: null, status: 'DRAFT', based_on_id: base ? base.id : null, created_by: user.id, created_at: nowIso, updated_by: user.id, updated_at: nowIso,
    });
    if (base) {
      // Copy only semesters that are still current (not completed/archived) and public.
      const sems = all(`SELECT rvs.*, se.status FROM routine_version_semesters rvs JOIN semesters se ON se.id = rvs.semester_id WHERE rvs.version_id = ?`, base.id)
        .filter(s => s.is_public && ['UPCOMING', 'RUNNING'].includes(s.status));
      for (const s of sems) run('INSERT INTO routine_version_semesters (version_id, semester_id, sort_order) VALUES (?, ?, ?)', id, s.semester_id, s.sort_order);
      const keep = new Set(sems.map(s => s.semester_id));
      for (const sl of all('SELECT * FROM routine_slots WHERE version_id = ?', base.id).filter(x => keep.has(x.semester_id))) {
        insert('routine_slots', { ...sl, id: crypto.randomUUID(), version_id: id, created_at: nowIso, updated_at: nowIso });
      }
    }
  })();
  audit.record({ actor: user, module: 'Routines', action: 'CREATE', recordType: 'routine_version', recordId: id, recordLabel: `Routine v${versionNo} (draft)`,
    summary: base ? `Created draft v${versionNo} based on v${base.version_no}` : `Created new draft routine v${versionNo}` });
  return getVersion(id);
}

function assertDraft(id, lockVersion) {
  const v = versionRow(id);
  if (v.status !== 'DRAFT') throw conflict('Only a draft routine can be edited. Create a new draft to make changes.');
  if (lockVersion !== undefined && lockVersion !== null && Number(lockVersion) !== v.lock_version) throw staleVersion();
  return v;
}
function touch(id, user) {
  run('UPDATE routine_versions SET updated_by = ?, updated_at = ?, lock_version = lock_version + 1 WHERE id = ?', user.id, time.iso(), id);
}

function updateDraftMeta(id, { title, academic_year, effective_from, lock_version }, user) {
  const v = assertDraft(id, lock_version);
  run('UPDATE routine_versions SET title = COALESCE(?, title), academic_year = ?, effective_from = ? WHERE id = ?', title || null, academic_year ?? v.academic_year, effective_from ?? v.effective_from, id);
  touch(id, user);
  audit.record({ actor: user, module: 'Routines', action: 'UPDATE', recordType: 'routine_version', recordId: id, recordLabel: `Routine v${v.version_no} (draft)`,
    summary: 'Updated routine details', ...audit.diff({ title: v.title, academic_year: v.academic_year, effective_from: v.effective_from }, { title: title || v.title, academic_year: academic_year ?? v.academic_year, effective_from: effective_from ?? v.effective_from }) });
  return getVersion(id);
}

function setDraftSemesters(id, semesterIds, user) {
  const v = assertDraft(id);
  const current = new Set(all('SELECT semester_id FROM routine_version_semesters WHERE version_id = ?', id).map(r => r.semester_id));
  const wanted = new Set(semesterIds);
  for (const sid of wanted) {
    const s = get('SELECT status FROM semesters WHERE id = ?', sid);
    if (!s) throw badRequest('Unknown semester');
    if (['COMPLETED', 'ARCHIVED'].includes(s.status)) throw badRequest('Completed or archived semesters cannot be added to a routine.');
  }
  db().transaction(() => {
    for (const sid of current) if (!wanted.has(sid)) {
      run('DELETE FROM routine_slots WHERE version_id = ? AND semester_id = ?', id, sid);
      run('DELETE FROM routine_version_semesters WHERE version_id = ? AND semester_id = ?', id, sid);
    }
    let i = 0;
    for (const sid of wanted) if (!current.has(sid)) run('INSERT INTO routine_version_semesters (version_id, semester_id, sort_order) VALUES (?, ?, ?)', id, sid, i++);
  })();
  touch(id, user);
  audit.record({ actor: user, module: 'Routines', action: 'UPDATE', recordType: 'routine_version', recordId: id, recordLabel: `Routine v${v.version_no} (draft)`,
    summary: 'Changed semesters in draft', before: { semesters: [...current] }, after: { semesters: [...wanted] } });
  return getVersion(id);
}

function checkSlotShape(cfg, { day, period_id, span }) {
  if (!cfg.days.includes(day)) throw badRequest(`Day must be one of ${cfg.days.join(', ')}.`);
  const cov = calc.coveredPeriods(cfg.periods, period_id, span);
  if (!cov) throw badRequest('This placement crosses the break or the end of the day, or starts in the break.');
  return cov;
}

function addSlot(versionId, data, user) {
  const v = assertDraft(versionId, data.lock_version);
  const cfg = config();
  const span = data.span || 1;
  checkSlotShape(cfg, { day: data.day, period_id: data.period_id, span });
  const o = get('SELECT * FROM course_offerings WHERE id = ?', data.offering_id);
  if (!o) throw notFound('Course');
  if (!get('SELECT 1 FROM routine_version_semesters WHERE version_id = ? AND semester_id = ?', versionId, o.semester_id)) throw badRequest('Add this semester to the routine first.');
  if (!o.is_active) throw badRequest('This course is not active in the semester.');
  if (o.course_type === 'VIVA') throw badRequest('Viva voce is not scheduled in the weekly routine.');
  // Reuse the teacher already assigned to the same course in this draft when not given.
  let teacherId = data.teacher_id || null; let extId = data.external_teacher_id || null;
  if (!teacherId && !extId) {
    const prev = get('SELECT teacher_id, external_teacher_id FROM routine_slots WHERE version_id = ? AND offering_id = ? AND (teacher_id IS NOT NULL OR external_teacher_id IS NOT NULL) LIMIT 1', versionId, o.id);
    if (prev) { teacherId = prev.teacher_id; extId = prev.external_teacher_id; }
  }
  const room = data.room || defaultRoom(cfg, o, versionId, data.day, data.period_id, span);
  const id = crypto.randomUUID(); const nowIso = time.iso();
  insert('routine_slots', { id, version_id: versionId, semester_id: o.semester_id, offering_id: o.id, day: data.day, period_id: data.period_id, span, room,
    teacher_id: teacherId, external_teacher_id: extId, created_at: nowIso, updated_at: nowIso });
  touch(versionId, user);
  audit.record({ actor: user, module: 'Routines', action: 'ADD_SLOT', recordType: 'routine_version', recordId: versionId, recordLabel: `Routine v${v.version_no} (draft)`,
    summary: `Placed ${o.course_code} on ${data.day} ${data.period_id} (${span}h) room ${room || '-'}`, after: { offering: o.course_code, day: data.day, period: data.period_id, span, room } });
  return slotWithIssues(versionId, id);
}

function updateSlot(slotId, data, user) {
  const s = get('SELECT * FROM routine_slots WHERE id = ?', slotId);
  if (!s) throw notFound('Routine slot');
  const v = assertDraft(s.version_id, data.lock_version);
  const cfg = config();
  const next = {
    day: data.day ?? s.day, period_id: data.period_id ?? s.period_id, span: data.span ?? s.span,
    room: data.room !== undefined ? (data.room || null) : s.room,
    teacher_id: data.teacher_id !== undefined ? data.teacher_id || null : s.teacher_id,
    external_teacher_id: data.external_teacher_id !== undefined ? data.external_teacher_id || null : s.external_teacher_id,
  };
  if (next.teacher_id && next.external_teacher_id) throw badRequest('Choose either a department teacher or a non-department teacher.');
  checkSlotShape(cfg, next);
  run('UPDATE routine_slots SET day = ?, period_id = ?, span = ?, room = ?, teacher_id = ?, external_teacher_id = ?, updated_at = ? WHERE id = ?',
    next.day, next.period_id, next.span, next.room, next.teacher_id, next.external_teacher_id, time.iso(), slotId);
  touch(s.version_id, user);
  const o = get('SELECT course_code FROM course_offerings WHERE id = ?', s.offering_id);
  audit.record({ actor: user, module: 'Routines', action: 'UPDATE_SLOT', recordType: 'routine_version', recordId: s.version_id, recordLabel: `Routine v${v.version_no} (draft)`,
    summary: `Changed ${o.course_code} slot`, ...audit.diff({ day: s.day, period_id: s.period_id, span: s.span, room: s.room, teacher_id: s.teacher_id, external_teacher_id: s.external_teacher_id }, next) });
  return slotWithIssues(s.version_id, slotId);
}

function deleteSlot(slotId, user, lockVersion) {
  const s = get('SELECT * FROM routine_slots WHERE id = ?', slotId);
  if (!s) throw notFound('Routine slot');
  const v = assertDraft(s.version_id, lockVersion);
  run('DELETE FROM routine_slots WHERE id = ?', slotId);
  touch(s.version_id, user);
  const o = get('SELECT course_code FROM course_offerings WHERE id = ?', s.offering_id);
  audit.record({ actor: user, module: 'Routines', action: 'REMOVE_SLOT', recordType: 'routine_version', recordId: s.version_id, recordLabel: `Routine v${v.version_no} (draft)`,
    summary: `Removed ${o.course_code} from ${s.day} ${s.period_id}`, before: { day: s.day, period: s.period_id, span: s.span, room: s.room } });
  return { ok: true };
}

/** Assign one teacher to every slot of a course in the draft. */
function assignTeacher(versionId, offeringId, { teacher_id, external_teacher_id }, user) {
  const v = assertDraft(versionId);
  if (teacher_id && external_teacher_id) throw badRequest('Choose either a department teacher or a non-department teacher.');
  if (teacher_id && !get('SELECT 1 FROM teachers WHERE id = ? AND is_active = 1', teacher_id)) throw badRequest('Unknown or inactive teacher.');
  if (external_teacher_id && !get('SELECT 1 FROM external_teachers WHERE id = ?', external_teacher_id)) throw badRequest('Unknown non-department teacher.');
  const o = get('SELECT course_code FROM course_offerings WHERE id = ?', offeringId);
  const r = run('UPDATE routine_slots SET teacher_id = ?, external_teacher_id = ?, updated_at = ? WHERE version_id = ? AND offering_id = ?',
    teacher_id || null, external_teacher_id || null, time.iso(), versionId, offeringId);
  touch(versionId, user);
  audit.record({ actor: user, module: 'Routines', action: 'ASSIGN_TEACHER', recordType: 'routine_version', recordId: versionId, recordLabel: `Routine v${v.version_no} (draft)`,
    summary: `Assigned teacher for ${o ? o.course_code : offeringId} (${r.changes} slots)`, after: { teacher_id: teacher_id || null, external_teacher_id: external_teacher_id || null } });
  return getVersion(versionId);
}

function defaultRoom(cfg, o, versionId, day, periodId, span) {
  const isLab = ['LAB', 'PROJECT'].includes(o.course_type);
  const candidates = isLab ? [...cfg.labRooms, ...cfg.theoryRooms] : [...cfg.theoryRooms, ...cfg.labRooms];
  const cov = new Set((calc.coveredPeriods(cfg.periods, periodId, span) || []).map(p => p.id));
  const busy = all('SELECT room, period_id, span FROM routine_slots WHERE version_id = ? AND day = ?', versionId, day)
    .filter(s => (calc.coveredPeriods(cfg.periods, s.period_id, s.span) || []).some(p => cov.has(p.id))).map(s => (s.room || '').toLowerCase());
  return candidates.find(r => !busy.includes(r.toLowerCase())) || null;
}

function slotWithIssues(versionId, slotId) {
  const cfg = config();
  const slot = decorateSlot(get(`${SLOT_SELECT} WHERE sl.id = ?`, slotId), cfg.periods);
  const result = validate(versionId);
  const issues = result.errors.filter(e => (e.slotIds || []).includes(slotId));
  return { slot, issues, lock_version: versionRow(versionId).lock_version, summary: { errors: result.errors.length, warnings: result.warnings.length } };
}

// ------------------------------------------------------------------ validation
function validate(versionId) {
  const cfg = config();
  const semesters = versionSemesters(versionId).filter(s => s.is_public);
  const semIds = new Set(semesters.map(s => s.semester_id));
  const slots = all(`${SLOT_SELECT} WHERE sl.version_id = ?`, versionId).filter(s => semIds.has(s.semester_id)).map(s => decorateSlot(s, cfg.periods));
  const errors = []; const warnings = [];
  const label = s => `${s.course_code} (${s.short_term}) ${s.day} ${s.start_time || s.period_id}`;

  for (const s of slots) {
    if (!cfg.days.includes(s.day) || !s.covered.length) errors.push({ type: 'INVALID_SLOT', message: `${label(s)}: invalid day/period or crosses the break.`, slotIds: [s.id] });
    if (!s.room) warnings.push({ type: 'ROOM_UNASSIGNED', message: `${label(s)}: no room assigned.`, slotIds: [s.id] });
  }
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i]; const b = slots[j];
      if (a.day !== b.day) continue;
      const overlap = a.covered.filter(p => b.covered.includes(p));
      if (!overlap.length) continue;
      const when = `${a.day} ${overlap.map(p => (cfg.periods.find(x => x.id === p) || {}).start).join(', ')}`;
      if (a.offering_id === b.offering_id) errors.push({ type: 'DUPLICATE_PLACEMENT', message: `${a.course_code} (${a.short_term}) is placed twice at ${when}.`, slotIds: [a.id, b.id] });
      else if (a.semester_id === b.semester_id) errors.push({ type: 'SEMESTER_CONFLICT', message: `${a.short_term}: ${a.course_code} and ${b.course_code} overlap at ${when}.`, slotIds: [a.id, b.id] });
      const sameTeacher = (a.teacher_id && a.teacher_id === b.teacher_id) || (a.external_teacher_id && a.external_teacher_id === b.external_teacher_id);
      if (sameTeacher && a.offering_id !== b.offering_id) errors.push({ type: 'TEACHER_CONFLICT', message: `${a.teacher_name} is scheduled for ${a.course_code} (${a.short_term}) and ${b.course_code} (${b.short_term}) at ${when}.`, slotIds: [a.id, b.id] });
      if (a.room && b.room && a.room.trim().toLowerCase() === b.room.trim().toLowerCase() && a.offering_id !== b.offering_id) {
        errors.push({ type: 'ROOM_CONFLICT', message: `Room ${a.room} is double-booked: ${a.course_code} (${a.short_term}) and ${b.course_code} (${b.short_term}) at ${when}.`, slotIds: [a.id, b.id] });
      }
    }
  }
  const progress = [];
  for (const sem of semesters) {
    const offerings = all("SELECT * FROM course_offerings WHERE semester_id = ? AND is_active = 1 AND course_type <> 'VIVA' ORDER BY sort_order", sem.semester_id);
    for (const o of offerings) {
      const mine = slots.filter(s => s.offering_id === o.id);
      const scheduled = mine.reduce((n, s) => n + s.covered.length, 0);
      const required = o.required_weekly_hours || 0;
      const teacherless = mine.filter(s => !s.teacher_id && !s.external_teacher_id);
      progress.push({ offering_id: o.id, semester_id: sem.semester_id, short_term: sem.short_term, course_code: o.course_code, title: o.title, credit: o.credit,
        course_type: o.course_type, required, scheduled, remaining: Math.max(0, required - scheduled) });
      if (required > 0 && scheduled < required) warnings.push({ type: 'HOURS_INCOMPLETE', message: `${o.course_code} (${sem.short_term}): ${scheduled} of ${required} weekly hours scheduled.`, offeringId: o.id });
      if (scheduled > Math.ceil(required) && required > 0) warnings.push({ type: 'HOURS_EXCEEDED', message: `${o.course_code} (${sem.short_term}): ${scheduled} hours scheduled, syllabus requires ${required}.`, offeringId: o.id });
      if (teacherless.length) warnings.push({ type: 'TEACHER_UNASSIGNED', message: `${o.course_code} (${sem.short_term}): ${teacherless.length} slot(s) without a teacher.`, offeringId: o.id, slotIds: teacherless.map(s => s.id) });
    }
  }
  return { errors, warnings, progress, ok: errors.length === 0 };
}

// ------------------------------------------------------------------ publish / remove
function publish(versionId, user, { acknowledgeWarnings = false, effective_from } = {}) {
  const v = assertDraft(versionId);
  const semesters = versionSemesters(versionId);
  if (!semesters.length) throw badRequest('Add at least one semester before publishing.');
  const result = validate(versionId);
  if (result.errors.length) throw conflict('The routine has conflicts that must be fixed before publishing.', { errors: result.errors, warnings: result.warnings });
  if (result.warnings.length && !acknowledgeWarnings) throw conflict('Please review the warnings before publishing.', { errors: [], warnings: result.warnings, needsAcknowledgement: true });
  const prev = activeVersionRow();
  const prevSems = prev ? versionSemesters(prev.id).map(s => s.semester_id) : [];
  const nowIso = time.iso();
  const diffSummary = summarizeChanges(prev, versionId);
  db().transaction(() => {
    if (prev) run("UPDATE routine_versions SET status = 'SUPERSEDED' WHERE id = ?", prev.id);
    run(`UPDATE routine_versions SET status = 'PUBLISHED', published_by = ?, published_at = ?, updated_at = ?, effective_from = COALESCE(?, effective_from, ?),
         change_summary = ? WHERE id = ?`, user.id, nowIso, nowIso, effective_from || null, time.today(), diffSummary, versionId);
    applyAssignments(versionId, user);
  })();
  const touched = new Set([...semesters.map(s => s.semester_id), ...prevSems]);
  for (const sid of touched) regenerateInstancesForSemester(sid);
  audit.record({ actor: user, module: 'Routines', action: 'PUBLISH', recordType: 'routine_version', recordId: versionId, recordLabel: `Routine v${v.version_no}`,
    summary: `Published class routine v${v.version_no}${prev ? ` (replaces v${prev.version_no})` : ''}. ${diffSummary}`, after: { warningsAcknowledged: result.warnings.length } });
  const recipients = new Set(audience.allTeachers());
  for (const s of semesters) audience.semesterStudents(s.semester_id).forEach(id => recipients.add(id));
  notify([...recipients], { category: 'ROUTINE', title: 'Class routine updated', body: `Routine v${v.version_no} is now active. ${diffSummary}`, link: '/routine', dedupeKey: `routine:${versionId}` });
  return getVersion(versionId);
}

function summarizeChanges(prev, versionId) {
  if (!prev) return 'First published routine.';
  const key = s => `${s.offering_id}|${s.day}|${s.period_id}|${s.span}|${s.room}|${s.teacher_id || s.external_teacher_id || ''}`;
  const a = new Set(all('SELECT * FROM routine_slots WHERE version_id = ?', prev.id).map(key));
  const b = new Set(all('SELECT * FROM routine_slots WHERE version_id = ?', versionId).map(key));
  const added = [...b].filter(k => !a.has(k)).length; const removed = [...a].filter(k => !b.has(k)).length;
  return added || removed ? `${added} slot(s) added/changed, ${removed} slot(s) removed/changed.` : 'No slot changes.';
}

/** Course-teacher assignments follow the published routine (source ROUTINE). Manual assignments are kept. */
function applyAssignments(versionId, user) {
  const nowIso = time.iso();
  const semIds = versionSemesters(versionId).filter(s => s.is_public).map(s => s.semester_id);
  for (const sid of semIds) {
    const offerings = all('SELECT id FROM course_offerings WHERE semester_id = ?', sid);
    for (const o of offerings) {
      const wanted = all('SELECT DISTINCT teacher_id, external_teacher_id FROM routine_slots WHERE version_id = ? AND offering_id = ? AND (teacher_id IS NOT NULL OR external_teacher_id IS NOT NULL)', versionId, o.id);
      const key = r => `${r.teacher_id || ''}|${r.external_teacher_id || ''}`;
      const wantedKeys = new Set(wanted.map(key));
      const existing = all("SELECT * FROM course_assignments WHERE offering_id = ? AND is_active = 1 AND source = 'ROUTINE'", o.id);
      for (const e of existing) if (!wantedKeys.has(key(e))) run('UPDATE course_assignments SET is_active = 0, ended_at = ? WHERE id = ?', nowIso, e.id);
      const existingKeys = new Set(existing.map(key));
      for (const w of wanted) if (!existingKeys.has(key(w))) {
        insert('course_assignments', { id: crypto.randomUUID(), offering_id: o.id, teacher_id: w.teacher_id, external_teacher_id: w.external_teacher_id,
          source: 'ROUTINE', is_active: 1, assigned_by: user.id, assigned_at: nowIso });
      }
    }
  }
}

function removeSemester(semesterId, user, { restore = false } = {}) {
  const v = activeVersionRow();
  if (!v) throw notFound('Published routine');
  const row = get('SELECT * FROM routine_version_semesters WHERE version_id = ? AND semester_id = ?', v.id, semesterId);
  if (!row) throw notFound('Semester in the published routine');
  const sem = get('SELECT s.*, a.name AS session_name FROM semesters s JOIN academic_sessions a ON a.id = s.session_id WHERE s.id = ?', semesterId);
  if (restore) run('UPDATE routine_version_semesters SET is_public = 1, removed_by = NULL, removed_at = NULL WHERE version_id = ? AND semester_id = ?', v.id, semesterId);
  else run('UPDATE routine_version_semesters SET is_public = 0, removed_by = ?, removed_at = ? WHERE version_id = ? AND semester_id = ?', user.id, time.iso(), v.id, semesterId);
  regenerateInstancesForSemester(semesterId);
  audit.record({ actor: user, module: 'Routines', action: restore ? 'RESTORE_SEMESTER' : 'REMOVE_SEMESTER', recordType: 'routine_version', recordId: v.id,
    recordLabel: `Routine v${v.version_no}`, summary: `${restore ? 'Restored' : 'Removed'} ${sem.name} (${sem.session_name}) ${restore ? 'to' : 'from'} the active public routine (history kept)` });
  notify(audience.semesterStudents(semesterId), { category: 'ROUTINE', title: restore ? 'Routine restored' : 'Routine removed from active schedule',
    body: `${sem.name}: the class routine was ${restore ? 'restored to' : 'removed from'} the active schedule.`, link: '/routine', dedupeKey: `routine-remove:${v.id}:${semesterId}:${restore ? 'r' : 'x'}:${time.iso().slice(0, 16)}` });
  return getActive();
}

function discardDraft(versionId, user) {
  const v = assertDraft(versionId);
  run("UPDATE routine_versions SET status = 'DISCARDED', updated_by = ?, updated_at = ? WHERE id = ?", user.id, time.iso(), versionId);
  audit.record({ actor: user, module: 'Routines', action: 'DISCARD', recordType: 'routine_version', recordId: versionId, recordLabel: `Routine v${v.version_no}`, summary: 'Discarded draft routine (kept in history)' });
}

// ------------------------------------------------------------------ class instances
function holidaysFor(semesterId) {
  return all(`SELECT e.start_date, COALESCE(e.end_date, e.start_date) AS end_date FROM calendar_events e JOIN academic_calendars c ON c.id = e.calendar_id
              WHERE e.semester_id = ? AND e.kind = 'HOLIDAY' AND c.status = 'CONFIRMED'`, semesterId);
}

/**
 * Bring the dated class instances of one semester in line with the active published routine.
 * Only instances that have not started yet are created/updated/superseded; past ones are untouched.
 * Cancellations are preserved when the same class (course, date, time) still exists.
 */
function regenerateInstancesForSemester(semesterId) {
  const sem = get('SELECT * FROM semesters WHERE id = ?', semesterId);
  if (!sem) return { created: 0, superseded: 0 };
  const cfg = config();
  const v = activeVersionRow();
  const nowD = time.now(); const nowIso = nowD.toISOString();
  const pub = v ? get('SELECT is_public FROM routine_version_semesters WHERE version_id = ? AND semester_id = ?', v.id, semesterId) : null;
  const active = !!(v && pub && pub.is_public && sem.start_date && sem.end_date && ['UPCOMING', 'RUNNING'].includes(sem.status));
  const desired = new Map();
  if (active) {
    const slots = all('SELECT sl.* FROM routine_slots sl WHERE sl.version_id = ? AND sl.semester_id = ?', v.id, semesterId);
    const holidays = holidaysFor(semesterId);
    const first = sem.start_date > time.today() ? sem.start_date : time.today();
    for (let d = first; d < sem.end_date; d = time.addDays(d, 1)) {
      if (holidays.some(h => d >= h.start_date && d <= h.end_date)) continue;
      const wd = time.weekdayOf(d);
      for (const s of slots.filter(x => x.day === wd)) {
        const cov = calc.coveredPeriods(cfg.periods, s.period_id, s.span);
        if (!cov) continue;
        const startAt = time.zoned(d, cov[0].start);
        if (startAt <= nowD) continue;
        desired.set(`${s.offering_id}|${d}|${cov[0].start}`, { s, d, start: cov[0].start, end: cov[cov.length - 1].end, startAt, endAt: time.zoned(d, cov[cov.length - 1].end) });
      }
    }
  }
  let created = 0; let superseded = 0; let updated = 0;
  const lead = settings.get('reminders').leadMinutes;
  const firstReminder = want => (want.s.teacher_id ? new Date(want.startAt.getTime() - lead * 60e3).toISOString() : null);
  // Keep the reminder schedule consistent when the teacher changes: no teacher -> no reminders;
  // newly assigned teacher on an untouched instance -> schedule the first reminder.
  const REMINDER_SQL = `next_reminder_at = CASE WHEN @teacher IS NULL THEN NULL
      WHEN status = 'SCHEDULED' AND next_reminder_at IS NULL AND reminder_count = 0 AND attendance_started_at IS NULL THEN @first
      ELSE next_reminder_at END`;
  db().transaction(() => {
    const future = all("SELECT * FROM class_instances WHERE semester_id = ? AND start_at > ? AND status <> 'SUPERSEDED'", semesterId, nowIso);
    for (const inst of future) {
      const k = `${inst.offering_id}|${inst.class_date}|${inst.start_time}`;
      const want = desired.get(k);
      if (want) {
        db().prepare(`UPDATE class_instances SET routine_version_id = @v, slot_id = @slot, teacher_id = @teacher, external_teacher_id = @ext, end_time = @end,
                      end_at = @endAt, room = @room, ${REMINDER_SQL}, updated_at = @now WHERE id = @id`)
          .run({ v: v.id, slot: want.s.id, teacher: want.s.teacher_id, ext: want.s.external_teacher_id, end: want.end, endAt: want.endAt.toISOString(),
            room: want.s.room, first: firstReminder(want), now: nowIso, id: inst.id });
        desired.delete(k); updated++;
      } else {
        run("UPDATE class_instances SET status = 'SUPERSEDED', next_reminder_at = NULL, updated_at = ? WHERE id = ?", nowIso, inst.id);
        superseded++;
      }
    }
    for (const want of desired.values()) {
      const existing = get('SELECT id FROM class_instances WHERE offering_id = ? AND class_date = ? AND start_time = ?', want.s.offering_id, want.d, want.start);
      if (existing) {
        // A previously superseded class returns: schedule it again with a fresh reminder cycle.
        db().prepare(`UPDATE class_instances SET status = 'SCHEDULED', teacher_response = 'NONE', delayed_until = NULL, reminder_count = 0, seen_at = NULL,
                      routine_version_id = @v, slot_id = @slot, teacher_id = @teacher, external_teacher_id = @ext, end_time = @end, end_at = @endAt, room = @room,
                      next_reminder_at = @first, updated_at = @now WHERE id = @id AND status = 'SUPERSEDED'`)
          .run({ v: v.id, slot: want.s.id, teacher: want.s.teacher_id, ext: want.s.external_teacher_id, end: want.end, endAt: want.endAt.toISOString(),
            room: want.s.room, first: firstReminder(want), now: nowIso, id: existing.id });
        updated++; continue;
      }
      insert('class_instances', {
        id: crypto.randomUUID(), routine_version_id: v.id, slot_id: want.s.id, offering_id: want.s.offering_id, semester_id: semesterId,
        teacher_id: want.s.teacher_id, external_teacher_id: want.s.external_teacher_id, class_date: want.d, start_time: want.start, end_time: want.end,
        start_at: want.startAt.toISOString(), end_at: want.endAt.toISOString(), room: want.s.room, status: 'SCHEDULED',
        next_reminder_at: firstReminder(want), created_at: nowIso, updated_at: nowIso,
      });
      created++;
    }
  })();
  return { created, updated, superseded };
}

function regenerateAll() {
  const sems = all("SELECT id FROM semesters WHERE status IN ('UPCOMING','RUNNING') AND start_date IS NOT NULL AND end_date IS NOT NULL");
  let created = 0;
  for (const s of sems) created += regenerateInstancesForSemester(s.id).created;
  return { semesters: sems.length, created };
}

// ------------------------------------------------------------------ teacher views
function teacherSlots(teacherId) {
  const active = getActive();
  if (!active) return [];
  return active.slots.filter(s => s.teacher_id === teacherId);
}

function setTeacherCode(key, code, user) {
  if (!/^[TX]:/.test(key)) throw badRequest('Invalid teacher key');
  const c = String(code || '').trim().slice(0, 12);
  if (!c) { run('DELETE FROM teacher_codes WHERE teacher_key = ?', key); return null; }
  run(`INSERT INTO teacher_codes (teacher_key, short_code, updated_by, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(teacher_key) DO UPDATE SET short_code = excluded.short_code, updated_by = excluded.updated_by, updated_at = excluded.updated_at`, key, c, user.id, time.iso());
  audit.record({ actor: user, module: 'Routines', action: 'UPDATE', recordType: 'teacher_code', recordId: key, summary: `Routine short code set to ${c}` });
  return c;
}

module.exports = {
  config, getVersion, listVersions, getActive, createDraft, updateDraftMeta, setDraftSemesters, addSlot, updateSlot, deleteSlot, assignTeacher,
  validate, publish, removeSemester, discardDraft, regenerateInstancesForSemester, regenerateAll, teacherSlots, setTeacherCode, draftRow, activeVersionRow,
};
