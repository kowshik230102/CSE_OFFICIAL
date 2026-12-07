'use strict';
/**
 * Course resources (part of each course in the Teacher Portal) and threaded discussions.
 *  - Official materials: Admin or the assigned Teacher upload/edit/replace/delete/reorder.
 *  - Student contributions: separate list, uploaded by course students, moderated by the teacher/Admin.
 *  - Students of the course's session (or enrolled students) can view, preview, download and reply.
 * Deleted items are soft-deleted; replaced files are kept in resource_file_history.
 */
const crypto = require('crypto');
const time = require('../core/time');
const { db, all, get, run, insert } = require('../core/db');
const audit = require('../core/audit');
const files = require('../core/files');
const settings = require('../core/settings');
const { notify, audience } = require('../core/notify');
const { badRequest, notFound, forbidden, conflict, staleVersion } = require('../core/errors');
const access = require('./access');

const OFFICIAL = ['LECTURE_NOTE', 'SLIDE', 'ASSIGNMENT', 'LAB_MATERIAL', 'NOTICE', 'OTHER'];
const LABELS = { LECTURE_NOTE: 'Lecture Note', SLIDE: 'Slides', ASSIGNMENT: 'Assignment', LAB_MATERIAL: 'Lab Material', NOTICE: 'Important Notice',
  OTHER: 'Other', STUDENT_CONTRIBUTION: 'Student Contribution' };

const SELECT = `SELECT r.*, f.original_name, f.ext, f.size_bytes, f.mime_type, u.display_name AS uploader_name, u.role AS uploader_role,
  o.course_code, o.title AS course_title, se.name AS semester_name, a.name AS session_name,
  (SELECT COUNT(*) FROM resource_replies rr WHERE rr.resource_id = r.id AND rr.deleted_at IS NULL) AS reply_count,
  (SELECT COUNT(*) FROM resource_file_history h WHERE h.resource_id = r.id) AS replaced_count
  FROM resources r LEFT JOIN files f ON f.id = r.file_id JOIN users u ON u.id = r.uploaded_by JOIN course_offerings o ON o.id = r.offering_id
  JOIN semesters se ON se.id = o.semester_id JOIN academic_sessions a ON a.id = se.session_id`;

function canManage(user, offeringId) {
  return user.role === 'ADMIN' || access.isAssignedTeacher(user, offeringId);
}

function load(id) {
  const r = get(`${SELECT} WHERE r.id = ?`, id);
  if (!r) throw notFound('Resource');
  return r;
}

/** Load a resource the user may see (students: approved items or their own contributions). */
function visible(id, user) {
  const r = load(id);
  if (r.deleted_at && !canManage(user, r.offering_id)) throw notFound('Resource');
  access.assertViewOffering(user, r.offering_id);
  if (r.is_student_contribution && r.moderation_status !== 'APPROVED' && !canManage(user, r.offering_id) && r.uploaded_by !== user.id) throw notFound('Resource');
  return r;
}

function list(offeringId, user, { includeDeleted = false } = {}) {
  const o = access.assertViewOffering(user, offeringId);
  const manage = canManage(user, offeringId);
  const rows = all(`${SELECT} WHERE r.offering_id = ? ${includeDeleted && manage ? '' : 'AND r.deleted_at IS NULL'} ORDER BY r.is_student_contribution, r.sort_order, r.created_at`, offeringId);
  const official = rows.filter(r => !r.is_student_contribution);
  const contributions = rows.filter(r => r.is_student_contribution && (manage || r.moderation_status === 'APPROVED' || r.uploaded_by === user.id));
  return {
    offering: { id: o.id, course_code: o.course_code, title: o.title, semester_name: o.semester_name, session_name: o.session_name, semester_status: o.semester_status },
    canManage: manage, canContribute: user.role === 'STUDENT', official, contributions,
    pendingCount: manage ? contributions.filter(c => c.moderation_status === 'PENDING').length : 0,
  };
}

function checkText({ title, description }) {
  const t = String(title || '').trim();
  if (!t) throw badRequest('Enter a title.', { fields: { title: 'Required' } });
  if (t.length > 200) throw badRequest('The title is too long (max 200 characters).');
  if (description && String(description).length > 5000) throw badRequest('The description is too long (max 5000 characters).');
  return { title: t, description: description ? String(description).trim() : null };
}

async function create(offeringId, user, data, file) {
  const contribution = user.role === 'STUDENT';
  let o;
  if (contribution) o = access.assertViewOffering(user, offeringId);
  else {
    o = access.assertTeach(user, offeringId, { action: 'manage resources of this course' });
  }
  const category = contribution ? 'STUDENT_CONTRIBUTION' : data.category;
  if (!contribution && !OFFICIAL.includes(category)) throw badRequest('Choose a category.', { fields: { category: 'Required' } });
  const text = checkText(data);
  if (!file && !text.description) throw badRequest('Attach a file or write a description.');
  if (contribution && !file) throw badRequest('Attach the file you want to contribute.');
  let stored = null;
  if (file) stored = await files.save(file, { purpose: 'RESOURCE', allowed: settings.get('uploads').resourceExtensions, userId: user.id });
  const id = crypto.randomUUID();
  const nowIso = time.iso();
  const order = (get('SELECT MAX(sort_order) AS m FROM resources WHERE offering_id = ? AND is_student_contribution = ?', offeringId, contribution ? 1 : 0).m || 0) + 1;
  insert('resources', {
    id, offering_id: offeringId, category, ...text, file_id: stored ? stored.id : null, uploaded_by: user.id, is_student_contribution: contribution ? 1 : 0,
    moderation_status: contribution ? 'PENDING' : 'APPROVED', sort_order: order, created_at: nowIso, updated_at: nowIso,
  });
  audit.record({ actor: user, module: 'Course Resources', action: contribution ? 'CONTRIBUTE' : 'CREATE', recordType: 'resource', recordId: id,
    recordLabel: `${o.course_code} · ${text.title}`, summary: `${contribution ? 'Submitted student contribution' : `Added ${LABELS[category]}`} "${text.title}"${stored ? ` (${stored.original_name})` : ''}` });
  if (contribution) {
    notify(audience.offeringTeachers(offeringId), { category: 'RESOURCES', title: `Student contribution to review: ${o.course_code}`, body: `${user.display_name}: ${text.title}`,
      link: `/courses/${offeringId}/resources`, sourceType: 'resource', sourceId: id, dedupeKey: `contrib:${id}` });
  } else {
    notify([...audience.offeringStudents(offeringId), ...audience.semesterStudents(o.semester_id)], { category: 'RESOURCES', title: `New ${LABELS[category].toLowerCase()}: ${o.course_code}`,
      body: text.title, link: `/courses/${offeringId}/resources`, sourceType: 'resource', sourceId: id, dedupeKey: `res:${id}` });
  }
  return load(id);
}

function assertManageResource(user, r) {
  if (r.is_student_contribution) {
    if (r.uploaded_by === user.id && r.moderation_status === 'PENDING') return;
    if (!canManage(user, r.offering_id)) throw forbidden('Only the assigned teacher or an Admin can change this contribution.');
    return;
  }
  if (!canManage(user, r.offering_id)) throw forbidden('Only the assigned teacher or an Admin can manage these resources.');
}

function update(id, user, data) {
  const r = load(id);
  if (r.deleted_at) throw conflict('This resource was deleted.');
  assertManageResource(user, r);
  const text = checkText({ title: data.title ?? r.title, description: data.description === undefined ? r.description : data.description });
  const category = r.is_student_contribution ? r.category : (data.category || r.category);
  if (!r.is_student_contribution && !OFFICIAL.includes(category)) throw badRequest('Invalid category.');
  const res = run('UPDATE resources SET title = ?, description = ?, category = ?, updated_at = ?, version = version + 1 WHERE id = ? AND version = ?',
    text.title, text.description, category, time.iso(), id, data.version ?? r.version);
  if (!res.changes) throw staleVersion();
  audit.record({ actor: user, module: 'Course Resources', action: 'UPDATE', recordType: 'resource', recordId: id, recordLabel: `${r.course_code} · ${r.title}`,
    summary: 'Edited resource', ...audit.diff({ title: r.title, description: r.description, category: r.category }, { ...text, category }) });
  return load(id);
}

async function replaceFile(id, user, file) {
  const r = load(id);
  if (r.deleted_at) throw conflict('This resource was deleted.');
  assertManageResource(user, r);
  const stored = await files.save(file, { purpose: 'RESOURCE', allowed: settings.get('uploads').resourceExtensions, userId: user.id });
  const nowIso = time.iso();
  db().transaction(() => {
    if (r.file_id) insert('resource_file_history', { id: crypto.randomUUID(), resource_id: id, file_id: r.file_id, replaced_by: user.id, replaced_at: nowIso });
    run('UPDATE resources SET file_id = ?, updated_at = ?, version = version + 1 WHERE id = ?', stored.id, nowIso, id);
  })();
  audit.record({ actor: user, module: 'Course Resources', action: 'REPLACE_FILE', recordType: 'resource', recordId: id, recordLabel: `${r.course_code} · ${r.title}`,
    summary: `Replaced file ${r.original_name || '(none)'} with ${stored.original_name} (previous file kept in history)` });
  if (!r.is_student_contribution) {
    notify([...audience.offeringStudents(r.offering_id)], { category: 'RESOURCES', title: `Updated: ${r.course_code} ${r.title}`, body: 'A new file version was uploaded.',
      link: `/courses/${r.offering_id}/resources`, sourceType: 'resource', sourceId: id, dedupeKey: `resrep:${id}:${nowIso}` });
  }
  return load(id);
}

function remove(id, user) {
  const r = load(id);
  if (r.deleted_at) return { ok: true };
  assertManageResource(user, r);
  run('UPDATE resources SET deleted_at = ?, deleted_by = ?, version = version + 1 WHERE id = ?', time.iso(), user.id, id);
  audit.record({ actor: user, module: 'Course Resources', action: 'DELETE', recordType: 'resource', recordId: id, recordLabel: `${r.course_code} · ${r.title}`,
    summary: `Deleted resource "${r.title}" (kept in history, hidden from students)` });
  return { ok: true };
}

function restoreDeleted(id, user) {
  const r = load(id);
  if (!r.deleted_at) return load(id);
  if (!canManage(user, r.offering_id)) throw forbidden();
  run('UPDATE resources SET deleted_at = NULL, deleted_by = NULL, version = version + 1 WHERE id = ?', id);
  audit.record({ actor: user, module: 'Course Resources', action: 'RESTORE', recordType: 'resource', recordId: id, recordLabel: `${r.course_code} · ${r.title}`, summary: `Restored resource "${r.title}"` });
  return load(id);
}

function reorder(offeringId, user, orderedIds) {
  if (!canManage(user, offeringId)) throw forbidden();
  if (!Array.isArray(orderedIds) || !orderedIds.length) throw badRequest('Provide the new order.');
  const own = new Set(all('SELECT id FROM resources WHERE offering_id = ? AND is_student_contribution = 0', offeringId).map(r => r.id));
  if (orderedIds.some(i => !own.has(i))) throw badRequest('The list contains items from another course.');
  db().transaction(() => orderedIds.forEach((rid, i) => run('UPDATE resources SET sort_order = ? WHERE id = ?', i + 1, rid)))();
  audit.record({ actor: user, module: 'Course Resources', action: 'REORDER', recordType: 'course_offering', recordId: offeringId, summary: `Reordered ${orderedIds.length} resources` });
  return list(offeringId, user);
}

function moderate(id, user, { approve, note }) {
  const r = load(id);
  if (!r.is_student_contribution) throw badRequest('Only student contributions are moderated.');
  if (!canManage(user, r.offering_id)) throw forbidden();
  const status = approve ? 'APPROVED' : 'REJECTED';
  run('UPDATE resources SET moderation_status = ?, updated_at = ?, version = version + 1 WHERE id = ?', status, time.iso(), id);
  audit.record({ actor: user, module: 'Course Resources', action: approve ? 'APPROVE_CONTRIBUTION' : 'REJECT_CONTRIBUTION', recordType: 'resource', recordId: id,
    recordLabel: `${r.course_code} · ${r.title}`, summary: `${approve ? 'Approved' : 'Rejected'} student contribution "${r.title}"${note ? ` — ${note}` : ''}`,
    before: { moderation_status: r.moderation_status }, after: { moderation_status: status } });
  notify([r.uploaded_by], { category: 'RESOURCES', title: `Your contribution was ${approve ? 'approved' : 'not approved'}`, body: `${r.course_code}: ${r.title}${note ? ` — ${note}` : ''}`,
    link: `/courses/${r.offering_id}/resources`, dedupeKey: `mod:${id}:${status}` });
  return load(id);
}

function fileHistory(id, user) {
  const r = load(id);
  if (!canManage(user, r.offering_id)) throw forbidden();
  return all(`SELECT h.*, f.original_name, f.size_bytes, f.ext, u.display_name AS replaced_by_name FROM resource_file_history h JOIN files f ON f.id = h.file_id
              LEFT JOIN users u ON u.id = h.replaced_by WHERE h.resource_id = ? ORDER BY h.replaced_at DESC`, id);
}

/** File row for download/preview after access checks. historyFileId: an older version (managers only). */
function fileFor(id, user, historyFileId) {
  const r = visible(id, user);
  if (historyFileId) {
    if (!canManage(user, r.offering_id)) throw forbidden();
    const h = get('SELECT f.* FROM resource_file_history h JOIN files f ON f.id = h.file_id WHERE h.resource_id = ? AND h.file_id = ?', id, historyFileId);
    if (!h) throw notFound('File');
    return h;
  }
  if (!r.file_id) throw notFound('File');
  return get('SELECT * FROM files WHERE id = ?', r.file_id);
}

// ------------------------------------------------------------------ threaded replies
function replies(resourceId, user) {
  visible(resourceId, user);
  const rows = all(`SELECT rr.*, u.display_name AS author_name, u.role AS author_role FROM resource_replies rr JOIN users u ON u.id = rr.author_id
                    WHERE rr.resource_id = ? ORDER BY rr.created_at`, resourceId);
  const byId = new Map(rows.map(r => [r.id, { ...r, body: r.deleted_at ? null : r.body, removed: !!r.deleted_at, mine: r.author_id === user.id, children: [] }]));
  const roots = [];
  for (const r of byId.values()) {
    if (r.parent_id && byId.has(r.parent_id)) byId.get(r.parent_id).children.push(r);
    else roots.push(r);
  }
  return roots;
}

function reply(resourceId, user, { body, parent_id }) {
  const r = visible(resourceId, user);
  if (r.deleted_at) throw conflict('This resource was deleted.');
  const text = String(body || '').trim();
  if (!text) throw badRequest('Write a reply first.');
  if (text.length > 4000) throw badRequest('Replies can be at most 4000 characters.');
  let parent = null;
  if (parent_id) {
    parent = get('SELECT * FROM resource_replies WHERE id = ? AND resource_id = ?', parent_id, resourceId);
    if (!parent) throw badRequest('The reply you are answering is not part of this discussion.');
  }
  const id = crypto.randomUUID();
  insert('resource_replies', { id, resource_id: resourceId, parent_id: parent ? parent.id : null, author_id: user.id, body: text, created_at: time.iso() });
  const recipients = new Set();
  if (parent && parent.author_id !== user.id) recipients.add(parent.author_id);
  if (r.uploaded_by !== user.id) recipients.add(r.uploaded_by);
  if (user.role === 'STUDENT') audience.offeringTeachers(r.offering_id).forEach(t => recipients.add(t));
  recipients.delete(user.id);
  notify([...recipients], { category: 'DISCUSSION', title: `Reply on ${r.course_code}: ${r.title}`, body: `${user.display_name}: ${text.slice(0, 200)}`,
    link: `/courses/${r.offering_id}/resources?item=${resourceId}`, sourceType: 'resource_reply', sourceId: id, dedupeKey: `rreply:${id}` });
  return replies(resourceId, user);
}

function deleteReply(replyId, user) {
  const rr = get('SELECT rr.*, r.offering_id FROM resource_replies rr JOIN resources r ON r.id = rr.resource_id WHERE rr.id = ?', replyId);
  if (!rr || rr.deleted_at) throw notFound('Reply');
  const own = rr.author_id === user.id;
  if (!own && !canManage(user, rr.offering_id)) throw forbidden('You can delete only your own replies.');
  run('UPDATE resource_replies SET deleted_at = ? WHERE id = ?', time.iso(), replyId);
  if (!own) audit.record({ actor: user, module: 'Course Resources', action: 'MODERATE_REPLY', recordType: 'resource_reply', recordId: replyId, summary: 'Removed a discussion reply', before: { body: rr.body.slice(0, 500) } });
  return { ok: true };
}

/** Recent official materials across the courses a student can see (dashboard). */
function recentForStudent(user, limit = 8) {
  const st = access.studentOf(user);
  if (!st) return [];
  return all(`${SELECT} WHERE r.deleted_at IS NULL AND r.is_student_contribution = 0 AND (se.session_id = ? OR r.offering_id IN
              (SELECT offering_id FROM enrollments WHERE student_id = ? AND status <> 'DROPPED')) ORDER BY r.created_at DESC LIMIT ?`, st.session_id, st.id, limit);
}

module.exports = { OFFICIAL, LABELS, list, create, update, replaceFile, remove, restoreDeleted, reorder, moderate, fileHistory, fileFor, replies, reply, deleteReply, recentForStudent, canManage };
