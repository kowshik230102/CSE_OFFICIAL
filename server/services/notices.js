'use strict';
/** Department notice board (Admin/Staff publish; audience-filtered for readers). */
const crypto = require('crypto');
const time = require('../core/time');
const { all, get, run, insert } = require('../core/db');
const audit = require('../core/audit');
const { notify, audience } = require('../core/notify');
const { badRequest, notFound } = require('../core/errors');
const access = require('./access');

const AUDIENCES = ['ALL', 'SESSION', 'SEMESTER', 'TEACHERS', 'STAFF'];
const SELECT = `SELECT n.*, u.display_name AS author_name, a.name AS session_name, se.name AS semester_name FROM notices n
  LEFT JOIN users u ON u.id = n.author_id LEFT JOIN academic_sessions a ON a.id = n.session_id LEFT JOIN semesters se ON se.id = n.semester_id`;

function visibleWhere(user) {
  if (['ADMIN', 'STAFF'].includes(user.role)) return { sql: '1=1', p: [] };
  if (user.role === 'TEACHER') return { sql: "n.audience IN ('ALL','TEACHERS','SESSION','SEMESTER')", p: [] };
  const st = access.studentOf(user);
  if (!st) return { sql: "n.audience = 'ALL'", p: [] };
  return { sql: "(n.audience = 'ALL' OR (n.audience = 'SESSION' AND n.session_id = ?) OR (n.audience = 'SEMESTER' AND n.semester_id IN (SELECT id FROM semesters WHERE session_id = ?)))", p: [st.session_id, st.session_id] };
}

function list(user, { limit = 50, q } = {}) {
  const w = visibleWhere(user);
  const p = [...w.p];
  let extra = '';
  if (q) { extra = ' AND (n.title LIKE ? OR n.body LIKE ?)'; p.push(`%${q}%`, `%${q}%`); }
  return all(`${SELECT} WHERE n.deleted_at IS NULL AND ${w.sql}${extra} ORDER BY n.is_pinned DESC, n.created_at DESC LIMIT ?`, ...p, Math.min(Number(limit) || 50, 200));
}

function getNotice(id, user) {
  const w = visibleWhere(user);
  const n = get(`${SELECT} WHERE n.id = ? AND n.deleted_at IS NULL AND ${w.sql}`, id, ...w.p);
  if (!n) throw notFound('Notice');
  return n;
}

function clean(data) {
  const title = String(data.title || '').trim();
  const body = String(data.body || '').trim();
  const fields = {};
  if (!title) fields.title = 'Required';
  if (!body) fields.body = 'Required';
  if (title.length > 200) fields.title = 'At most 200 characters';
  if (body.length > 10000) fields.body = 'At most 10000 characters';
  const aud = data.audience || 'ALL';
  if (!AUDIENCES.includes(aud)) fields.audience = 'Invalid audience';
  if (aud === 'SESSION' && !data.session_id) fields.session_id = 'Choose a session';
  if (aud === 'SEMESTER' && !data.semester_id) fields.semester_id = 'Choose a semester';
  if (Object.keys(fields).length) throw badRequest('Please correct the highlighted fields.', { fields });
  let sessionId = aud === 'SESSION' ? data.session_id : null;
  const semesterId = aud === 'SEMESTER' ? data.semester_id : null;
  if (semesterId) {
    const s = get('SELECT session_id FROM semesters WHERE id = ?', semesterId);
    if (!s) throw notFound('Semester');
    sessionId = s.session_id;
  }
  if (sessionId && !get('SELECT 1 FROM academic_sessions WHERE id = ?', sessionId)) throw notFound('Session');
  return { title, body, audience: aud, session_id: sessionId, semester_id: semesterId, category: String(data.category || 'DEPARTMENT').slice(0, 40), is_pinned: data.is_pinned ? 1 : 0 };
}

function recipients(n) {
  switch (n.audience) {
    case 'ALL': return audience.everyone();
    case 'TEACHERS': return [...audience.allTeachers(), ...audience.admins()];
    case 'STAFF': return [...audience.staff(), ...audience.admins()];
    case 'SESSION': return [...audience.sessionStudents(n.session_id), ...audience.allTeachers()];
    case 'SEMESTER': return [...audience.semesterStudents(n.semester_id), ...audience.allTeachers()];
    default: return [];
  }
}

function create(data, user) {
  const row = clean(data);
  const id = crypto.randomUUID();
  const nowIso = time.iso();
  insert('notices', { id, ...row, author_id: user.id, created_at: nowIso, updated_at: nowIso });
  audit.record({ actor: user, module: 'Notice Board', action: 'PUBLISH', recordType: 'notice', recordId: id, recordLabel: row.title, summary: `Published notice "${row.title}" (${row.audience})`, after: row });
  notify(recipients(row).filter(x => x !== user.id), { category: 'NOTICE', title: row.title, body: row.body.slice(0, 300), link: `/notices/${id}`, sourceType: 'notice', sourceId: id, dedupeKey: `notice:${id}` });
  return getNotice(id, user);
}

function update(id, data, user) {
  const old = get('SELECT * FROM notices WHERE id = ? AND deleted_at IS NULL', id);
  if (!old) throw notFound('Notice');
  const row = clean({ ...old, ...data });
  run('UPDATE notices SET title = ?, body = ?, audience = ?, session_id = ?, semester_id = ?, category = ?, is_pinned = ?, updated_at = ? WHERE id = ?',
    row.title, row.body, row.audience, row.session_id, row.semester_id, row.category, row.is_pinned, time.iso(), id);
  audit.record({ actor: user, module: 'Notice Board', action: 'UPDATE', recordType: 'notice', recordId: id, recordLabel: row.title, summary: 'Edited notice',
    ...audit.diff({ title: old.title, body: old.body, audience: old.audience, is_pinned: old.is_pinned }, { title: row.title, body: row.body, audience: row.audience, is_pinned: row.is_pinned }) });
  return getNotice(id, user);
}

function remove(id, user) {
  const old = get('SELECT * FROM notices WHERE id = ? AND deleted_at IS NULL', id);
  if (!old) throw notFound('Notice');
  run('UPDATE notices SET deleted_at = ? WHERE id = ?', time.iso(), id);
  audit.record({ actor: user, module: 'Notice Board', action: 'DELETE', recordType: 'notice', recordId: id, recordLabel: old.title, summary: `Removed notice "${old.title}"`, before: { title: old.title } });
  return { ok: true };
}

module.exports = { AUDIENCES, list, getNotice, create, update, remove };
