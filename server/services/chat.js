'use strict';
/**
 * Communication rooms: one per session, per semester and per course.
 * Isolation rules:
 *   Student  - rooms of their own session (plus course rooms of courses they are enrolled in, e.g. retakes).
 *   Teacher  - course rooms of their assigned courses, and the semester/session rooms of those courses.
 *   Admin    - every room (moderation).
 *   Staff    - no room access (department notices are used instead).
 * Messages are stored permanently; deletion is a soft delete visible as "removed".
 */
const crypto = require('crypto');
const time = require('../core/time');
const { all, get, run, insert } = require('../core/db');
const audit = require('../core/audit');
const events = require('../core/events');
const { notify } = require('../core/notify');
const { badRequest, notFound, forbidden } = require('../core/errors');
const access = require('./access');

function room(id) {
  const r = get(`SELECT r.*, a.name AS session_name, se.name AS semester_name, se.term_code, o.course_code, o.title AS course_title
                 FROM chat_rooms r JOIN academic_sessions a ON a.id = r.session_id LEFT JOIN semesters se ON se.id = r.semester_id
                 LEFT JOIN course_offerings o ON o.id = r.offering_id WHERE r.id = ?`, id);
  if (!r) throw notFound('Room');
  return r;
}

function teacherScope(user) {
  const rows = all(`SELECT o.id AS offering_id, o.semester_id, se.session_id FROM course_assignments ca JOIN course_offerings o ON o.id = ca.offering_id
                    JOIN semesters se ON se.id = o.semester_id WHERE ca.teacher_id = ? AND ca.is_active = 1`, user.teacher_id || '');
  return { offerings: new Set(rows.map(r => r.offering_id)), semesters: new Set(rows.map(r => r.semester_id)), sessions: new Set(rows.map(r => r.session_id)) };
}

function canAccess(user, r) {
  if (!user) return false;
  if (user.role === 'ADMIN') return true;
  if (user.role === 'STUDENT') {
    const st = access.studentOf(user);
    if (!st) return false;
    if (r.session_id === st.session_id) return true;
    return r.kind === 'COURSE' && !!get("SELECT 1 FROM enrollments WHERE student_id = ? AND offering_id = ? AND status <> 'DROPPED'", st.id, r.offering_id);
  }
  if (user.role === 'TEACHER') {
    const sc = teacherScope(user);
    if (r.kind === 'COURSE') return sc.offerings.has(r.offering_id);
    if (r.kind === 'SEMESTER') return sc.semesters.has(r.semester_id);
    return sc.sessions.has(r.session_id);
  }
  return false;
}

function assertRoom(user, roomId) {
  const r = room(roomId);
  if (!canAccess(user, r)) throw forbidden('You do not have access to this room.');
  return r;
}

/** Users who can read a room (for real-time delivery). */
function members(r) {
  const ids = new Set(all("SELECT id FROM users WHERE role = 'ADMIN' AND status = 'ACTIVE'").map(x => x.id));
  const students = r.kind === 'COURSE'
    ? all(`SELECT u.id FROM users u JOIN students s ON s.id = u.student_id WHERE u.status = 'ACTIVE' AND (s.session_id = ? OR s.id IN
           (SELECT student_id FROM enrollments WHERE offering_id = ? AND status <> 'DROPPED'))`, r.session_id, r.offering_id)
    : all("SELECT u.id FROM users u JOIN students s ON s.id = u.student_id WHERE u.status = 'ACTIVE' AND s.session_id = ?", r.session_id);
  students.forEach(x => ids.add(x.id));
  const teacherSql = r.kind === 'COURSE' ? 'o.id = ?' : r.kind === 'SEMESTER' ? 'o.semester_id = ?' : 'se.session_id = ?';
  const key = r.kind === 'COURSE' ? r.offering_id : r.kind === 'SEMESTER' ? r.semester_id : r.session_id;
  all(`SELECT DISTINCT u.id FROM course_assignments ca JOIN course_offerings o ON o.id = ca.offering_id JOIN semesters se ON se.id = o.semester_id
       JOIN users u ON u.teacher_id = ca.teacher_id WHERE ca.is_active = 1 AND u.status = 'ACTIVE' AND ${teacherSql}`, key).forEach(x => ids.add(x.id));
  return [...ids];
}

/** Rooms the user can access, with unread counts and the latest message. */
function listRooms(user) {
  let rows;
  if (user.role === 'ADMIN') rows = all('SELECT id FROM chat_rooms');
  else if (user.role === 'STUDENT') {
    const st = access.studentOf(user);
    if (!st) return [];
    rows = all(`SELECT id FROM chat_rooms WHERE session_id = ? OR (kind = 'COURSE' AND offering_id IN
                (SELECT offering_id FROM enrollments WHERE student_id = ? AND status <> 'DROPPED'))`, st.session_id, st.id);
  } else if (user.role === 'TEACHER') {
    const sc = teacherScope(user);
    rows = all('SELECT * FROM chat_rooms').filter(r => (r.kind === 'COURSE' && sc.offerings.has(r.offering_id))
      || (r.kind === 'SEMESTER' && sc.semesters.has(r.semester_id)) || (r.kind === 'SESSION' && sc.sessions.has(r.session_id)));
  } else return [];
  const out = rows.map(({ id }) => {
    const r = room(id);
    const read = get('SELECT last_read_at FROM chat_reads WHERE room_id = ? AND user_id = ?', id, user.id);
    const unread = get(`SELECT COUNT(*) AS n FROM chat_messages WHERE room_id = ? AND deleted_at IS NULL AND (author_id IS NULL OR author_id <> ?) AND created_at > ?`,
      id, user.id, read ? read.last_read_at : '').n;
    const last = get(`SELECT m.body, m.kind, m.created_at, m.deleted_at, u.display_name AS author_name FROM chat_messages m LEFT JOIN users u ON u.id = m.author_id
                      WHERE m.room_id = ? ORDER BY m.created_at DESC LIMIT 1`, id);
    const semStatus = r.semester_id ? (get('SELECT status FROM semesters WHERE id = ?', r.semester_id) || {}).status : null;
    return { ...r, unread, semester_status: semStatus, last: last ? { ...last, body: last.deleted_at ? 'Message removed' : last.body.slice(0, 140) } : null };
  });
  const kindOrder = { SESSION: 0, SEMESTER: 1, COURSE: 2 };
  return out.sort((a, b) => (b.semester_status === 'RUNNING') - (a.semester_status === 'RUNNING') || (b.session_name || '').localeCompare(a.session_name || '')
    || kindOrder[a.kind] - kindOrder[b.kind] || (a.name || '').localeCompare(b.name || ''));
}

/** Course room (created on demand so teachers can post before the semester starts). */
function roomForOffering(offeringId, user) {
  const o = access.offering(offeringId);
  run(`INSERT OR IGNORE INTO chat_rooms (id, kind, session_id, semester_id, offering_id, name, created_at) VALUES (?, 'COURSE', ?, ?, ?, ?, ?)`,
    crypto.randomUUID(), o.session_id, o.semester_id, o.id, `${o.course_code} ${o.title}`, time.iso());
  const r = get("SELECT id FROM chat_rooms WHERE kind = 'COURSE' AND offering_id = ?", o.id);
  return assertRoom(user, r.id);
}

function shape(m, user) {
  const removed = !!m.deleted_at;
  return {
    id: m.id, room_id: m.room_id, parent_id: m.parent_id, kind: m.kind, body: removed ? null : m.body, removed,
    author_id: m.author_id, author_name: m.author_name || (m.kind === 'SYSTEM' ? 'System' : 'Unknown'), author_role: m.author_role,
    created_at: m.created_at, edited_at: m.edited_at, mine: !!user && m.author_id === user.id, reply_count: m.reply_count || 0,
  };
}

const MSG = `SELECT m.*, u.display_name AS author_name, u.role AS author_role,
  (SELECT COUNT(*) FROM chat_messages r WHERE r.parent_id = m.id AND r.deleted_at IS NULL) AS reply_count
  FROM chat_messages m LEFT JOIN users u ON u.id = m.author_id`;

/** Top-level messages, newest page first (returned oldest -> newest). */
function messages(roomId, user, { before, limit = 50 } = {}) {
  const r = assertRoom(user, roomId);
  const lim = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const rows = all(`${MSG} WHERE m.room_id = ? AND m.parent_id IS NULL ${before ? 'AND m.created_at < ?' : ''} ORDER BY m.created_at DESC LIMIT ?`,
    roomId, ...(before ? [before] : []), lim);
  const list = rows.reverse().map(m => shape(m, user));
  if (['ADMIN', 'TEACHER'].includes(user.role)) {
    const memberCount = members(r).length;
    for (const m of list) {
      if (m.kind === 'NOTICE') m.seen_count = get('SELECT COUNT(*) AS n FROM chat_reads WHERE room_id = ? AND last_read_at >= ? AND user_id IS NOT ?', roomId, m.created_at, m.author_id).n;
      if (m.kind === 'NOTICE') m.member_count = memberCount - 1;
    }
  }
  return { room: r, messages: list, hasMore: rows.length === lim };
}

function thread(messageId, user) {
  const parent = get(`${MSG} WHERE m.id = ?`, messageId);
  if (!parent) throw notFound('Message');
  assertRoom(user, parent.room_id);
  const replies = all(`${MSG} WHERE m.parent_id = ? ORDER BY m.created_at`, messageId).map(m => shape(m, user));
  return { message: shape(parent, user), replies };
}

function post(roomId, user, { body, parent_id, kind = 'MESSAGE' }) {
  const r = assertRoom(user, roomId);
  const text = String(body || '').trim();
  if (!text) throw badRequest('Write a message first.');
  if (text.length > 4000) throw badRequest('Messages can be at most 4000 characters.');
  if (!['MESSAGE', 'NOTICE'].includes(kind)) throw badRequest('Invalid message type.');
  if (kind === 'NOTICE' && !['ADMIN', 'TEACHER'].includes(user.role)) throw forbidden('Only teachers can post notices.');
  let parent = null;
  if (parent_id) {
    parent = get('SELECT * FROM chat_messages WHERE id = ?', parent_id);
    if (!parent || parent.room_id !== roomId) throw badRequest('The message you are replying to is not in this room.');
    if (parent.parent_id) parent = get('SELECT * FROM chat_messages WHERE id = ?', parent.parent_id); // keep threads one level deep
    if (parent.deleted_at) throw badRequest('That message was removed.');
    if (kind === 'NOTICE') kind = 'MESSAGE';
  }
  const id = crypto.randomUUID();
  const nowIso = time.iso();
  insert('chat_messages', { id, room_id: roomId, parent_id: parent ? parent.id : null, author_id: user.id, kind, body: text, created_at: nowIso });
  run(`INSERT INTO chat_reads (room_id, user_id, last_read_at) VALUES (?, ?, ?) ON CONFLICT(room_id, user_id) DO UPDATE SET last_read_at = excluded.last_read_at`, roomId, user.id, nowIso);
  const m = shape(get(`${MSG} WHERE m.id = ?`, id), null);
  const memberIds = members(r);
  events.sendToUsers(memberIds, 'chat-message', { roomId, message: m });
  const where = r.kind === 'COURSE' ? `${r.course_code}` : r.name;
  if (kind === 'NOTICE') {
    notify(memberIds.filter(x => x !== user.id), { category: 'NOTICE', title: `Notice in ${where}`, body: `${user.display_name}: ${text.slice(0, 200)}`,
      link: `/rooms/${roomId}`, sourceType: 'chat_message', sourceId: id, dedupeKey: `chatnotice:${id}` });
  } else if (parent && parent.author_id && parent.author_id !== user.id) {
    notify([parent.author_id], { category: 'DISCUSSION', title: `New reply in ${where}`, body: `${user.display_name}: ${text.slice(0, 200)}`,
      link: `/rooms/${roomId}?thread=${parent.id}`, sourceType: 'chat_message', sourceId: id, dedupeKey: `chatreply:${id}` });
  } else if (user.role === 'STUDENT' && r.kind === 'COURSE') {
    const teachers = all(`SELECT u.id FROM course_assignments ca JOIN users u ON u.teacher_id = ca.teacher_id WHERE ca.offering_id = ? AND ca.is_active = 1 AND u.status = 'ACTIVE'`, r.offering_id).map(x => x.id);
    notify(teachers, { category: 'DISCUSSION', title: `New messages in ${where}`, body: `${user.display_name}: ${text.slice(0, 200)}`,
      link: `/rooms/${roomId}`, dedupeKey: `chatroom:${roomId}:${nowIso.slice(0, 13)}` });
  }
  return { ...m, mine: true };
}

/** System line in a course room (class status changes). Failures never block the caller. */
function postSystem(offeringId, body) {
  try {
    const r = get("SELECT id FROM chat_rooms WHERE kind = 'COURSE' AND offering_id = ?", offeringId);
    if (!r) return null;
    const id = crypto.randomUUID();
    insert('chat_messages', { id, room_id: r.id, parent_id: null, author_id: null, kind: 'SYSTEM', body: String(body).slice(0, 1000), created_at: time.iso() });
    const full = room(r.id);
    events.sendToUsers(members(full), 'chat-message', { roomId: r.id, message: shape(get(`${MSG} WHERE m.id = ?`, id), null) });
    return id;
  } catch (e) { console.error('[chat] system message failed', e.message); return null; }
}

function edit(messageId, user, body) {
  const m = get('SELECT * FROM chat_messages WHERE id = ?', messageId);
  if (!m || m.deleted_at) throw notFound('Message');
  assertRoom(user, m.room_id);
  if (m.author_id !== user.id) throw forbidden('You can edit only your own messages.');
  const text = String(body || '').trim();
  if (!text || text.length > 4000) throw badRequest('Messages must be 1–4000 characters.');
  run('UPDATE chat_messages SET body = ?, edited_at = ? WHERE id = ?', text, time.iso(), messageId);
  const r = room(m.room_id);
  events.sendToUsers(members(r), 'chat-update', { roomId: m.room_id, message: shape(get(`${MSG} WHERE m.id = ?`, messageId), null) });
  return shape(get(`${MSG} WHERE m.id = ?`, messageId), user);
}

function remove(messageId, user) {
  const m = get(`${MSG} WHERE m.id = ?`, messageId);
  if (!m || m.deleted_at) throw notFound('Message');
  const r = assertRoom(user, m.room_id);
  const own = m.author_id === user.id;
  if (!own && user.role !== 'ADMIN') throw forbidden('You can remove only your own messages.');
  run('UPDATE chat_messages SET deleted_at = ?, deleted_by = ? WHERE id = ?', time.iso(), user.id, messageId);
  if (!own) {
    audit.record({ actor: user, module: 'Communication', action: 'MODERATE_DELETE', recordType: 'chat_message', recordId: messageId,
      recordLabel: `${r.name}`, summary: `Removed a message by ${m.author_name || 'unknown'}`, before: { body: m.body.slice(0, 500) } });
  }
  events.sendToUsers(members(r), 'chat-update', { roomId: m.room_id, message: shape(get(`${MSG} WHERE m.id = ?`, messageId), null) });
  return { ok: true };
}

function markRead(roomId, user) {
  assertRoom(user, roomId);
  const nowIso = time.iso();
  run(`INSERT INTO chat_reads (room_id, user_id, last_read_at) VALUES (?, ?, ?) ON CONFLICT(room_id, user_id) DO UPDATE SET last_read_at = excluded.last_read_at`, roomId, user.id, nowIso);
  return { ok: true, last_read_at: nowIso };
}

function unreadTotal(user) {
  return listRooms(user).reduce((n, r) => n + r.unread, 0);
}

module.exports = { room, canAccess, assertRoom, members, listRooms, roomForOffering, messages, thread, post, postSystem, edit, remove, markRead, unreadTotal };
