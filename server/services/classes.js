'use strict';
/**
 * Dated class instances: class reminders (5 minutes before, repeated every 15 minutes until the
 * class ends or attendance starts), teacher responses (On Time / Delay / Cancel), seen status,
 * cancellation/restoration of individual dates, teacher course lists and private bookings.
 *
 * Students are never told a class is happening unless the teacher confirmed it or attendance started.
 */
const crypto = require('crypto');
const time = require('../core/time');
const { db, all, get, run, insert } = require('../core/db');
const settings = require('../core/settings');
const audit = require('../core/audit');
const events = require('../core/events');
const { notify, audience } = require('../core/notify');
const { badRequest, notFound, forbidden, conflict } = require('../core/errors');
const access = require('./access');

const SELECT = `SELECT ci.*, o.course_code, o.title AS course_title, o.course_type, se.name AS semester_name, se.term_code,
  a.name AS session_name, se.session_id, t.name AS teacher_name, x.name AS ext_teacher_name
  FROM class_instances ci JOIN course_offerings o ON o.id = ci.offering_id JOIN semesters se ON se.id = ci.semester_id
  JOIN academic_sessions a ON a.id = se.session_id LEFT JOIN teachers t ON t.id = ci.teacher_id
  LEFT JOIN external_teachers x ON x.id = ci.external_teacher_id`;

/** Status text shown to students. */
function studentStatus(ci, nowD = time.now()) {
  if (ci.status === 'CANCELLED') return { code: 'CANCELLED', label: 'Cancelled' + (ci.cancel_reason ? ` — ${ci.cancel_reason}` : '') };
  if (ci.status === 'SUPERSEDED') return { code: 'SUPERSEDED', label: 'Removed by a routine change' };
  const ended = new Date(ci.end_at) <= nowD;
  if (ci.attendance_started_at) return { code: 'HELD', label: ended ? 'Held (attendance taken)' : 'In progress (attendance started)' };
  if (ended) return { code: 'ENDED', label: ci.teacher_response === 'ON_TIME' ? 'Time over (teacher had confirmed)' : 'Time over (not confirmed by the teacher)' };
  if (ci.teacher_response === 'ON_TIME') return { code: 'CONFIRMED', label: 'Confirmed by the teacher: on time' };
  if (ci.teacher_response === 'DELAYED') return { code: 'DELAYED', label: `Delayed by the teacher: expected at ${time.clock12(ci.delayed_until)}` };
  if (!ci.teacher_id) return { code: 'SCHEDULED', label: 'Scheduled' };
  if (ci.seen_at) return { code: 'SEEN', label: 'Teacher has seen the reminder but has not confirmed yet' };
  if (ci.reminder_count > 0) return { code: 'UNCONFIRMED', label: 'Not yet confirmed by the teacher' };
  return { code: 'SCHEDULED', label: 'Scheduled (not yet confirmed)' };
}

function decorate(ci) {
  if (!ci) return ci;
  return { ...ci, teacher_name: ci.teacher_name || ci.ext_teacher_name || null, student_status: studentStatus(ci) };
}

function load(id) {
  const ci = get(`${SELECT} WHERE ci.id = ?`, id);
  if (!ci) throw notFound('Class');
  return ci;
}

function loadOwn(id, user) {
  const ci = load(id);
  if (user.role !== 'TEACHER' || !user.teacher_id || ci.teacher_id !== user.teacher_id) throw forbidden('Only the teacher assigned to this class can do this.');
  return ci;
}

function log(instanceId, action, actorId, data) {
  run('INSERT INTO class_instance_log (instance_id, action, actor_id, data_json, created_at) VALUES (?, ?, ?, ?, ?)',
    instanceId, action, actorId || null, data ? JSON.stringify(data) : null, time.iso());
}

function broadcast(ci) {
  const users = [...audience.offeringStudents(ci.offering_id), ...audience.offeringTeachers(ci.offering_id)];
  events.sendToUsers(users, 'class-status', decorate(load(ci.id)));
}

const label = ci => `${ci.course_code} · ${ci.class_date} ${ci.start_time}`;

// ------------------------------------------------------------------ reminders
function reminderTick() {
  const nowD = time.now(); const nowIso = nowD.toISOString();
  const cfg = settings.get('reminders');
  run('UPDATE class_instances SET next_reminder_at = NULL WHERE next_reminder_at IS NOT NULL AND end_at <= ?', nowIso);
  const due = all(`${SELECT} WHERE ci.status = 'SCHEDULED' AND ci.teacher_id IS NOT NULL AND ci.next_reminder_at IS NOT NULL
                   AND ci.next_reminder_at <= ? AND ci.end_at > ? AND ci.attendance_started_at IS NULL`, nowIso, nowIso);
  let sent = 0;
  for (const ci of due) {
    const n = ci.reminder_count + 1;
    const nextD = new Date(nowD.getTime() + cfg.repeatMinutes * 60e3);
    const next = nextD < new Date(ci.end_at) ? nextD.toISOString() : null;
    const r = run('UPDATE class_instances SET reminder_count = ?, last_reminder_at = ?, next_reminder_at = ?, updated_at = ? WHERE id = ? AND reminder_count = ?',
      n, nowIso, next, nowIso, ci.id, ci.reminder_count);
    if (!r.changes) continue; // processed concurrently
    log(ci.id, 'REMINDER', null, { n });
    const userId = audience.teacherUser(ci.teacher_id);
    if (!userId) continue;
    const mins = Math.round((new Date(ci.start_at) - nowD) / 60000);
    let title;
    if (ci.teacher_response === 'DELAYED') title = `Delayed class: ${ci.course_code} (expected ${time.clock12(ci.delayed_until)})`;
    else if (mins > 0) title = `Class in ${mins} min: ${ci.course_code}`;
    else title = `${ci.course_code} class ${ci.teacher_response === 'ON_TIME' ? 'confirmed — attendance not started' : 'not yet confirmed'}`;
    notify([userId], {
      category: 'CLASS', priority: 'CRITICAL', title,
      body: `${ci.course_title} (${ci.course_code}) · ${ci.semester_name}, ${ci.session_name} · ${time.clock12(ci.start_time)}–${time.clock12(ci.end_time)} · Room ${ci.room || 'not set'}`,
      link: `/teacher/classes/${ci.id}`, sourceType: 'class_instance', sourceId: ci.id, dedupeKey: `remind:${ci.id}:${n}`,
    });
    events.sendToUsers([userId], 'class-reminder', decorate(load(ci.id)));
    sent++;
  }
  return { due: due.length, sent };
}

function markSeen(id, user) {
  const ci = loadOwn(id, user);
  if (!ci.seen_at) {
    run('UPDATE class_instances SET seen_at = ?, updated_at = ? WHERE id = ? AND seen_at IS NULL', time.iso(), time.iso(), id);
    log(id, 'SEEN', user.id);
    broadcast(ci);
  }
  return decorate(load(id));
}

/** Teacher response from the reminder: ON_TIME, DELAYED (minutes or HH:MM) or CANCEL. */
function respond(id, user, { response, delayMinutes, delayedUntil, reason }) {
  const ci = loadOwn(id, user);
  if (ci.status !== 'SCHEDULED') throw conflict('This class is no longer scheduled (it may have been cancelled or changed).');
  const nowD = time.now(); const nowIso = nowD.toISOString();
  if (new Date(ci.end_at) <= nowD) throw conflict('This class time has already ended.');
  if (response === 'CANCEL') return cancel([id], user, reason)[0];
  let msg;
  if (response === 'ON_TIME') {
    run(`UPDATE class_instances SET teacher_response = 'ON_TIME', delayed_until = NULL, responded_at = ?, seen_at = COALESCE(seen_at, ?), updated_at = ? WHERE id = ?`, nowIso, nowIso, nowIso, id);
    msg = { title: `${ci.course_code}: class on time`, body: `${ci.course_title} starts at ${time.clock12(ci.start_time)} in room ${ci.room || 'not set'} — confirmed by the teacher.` };
  } else if (response === 'DELAYED') {
    let until = delayedUntil;
    if (!until) {
      const mins = Number(delayMinutes);
      if (!Number.isFinite(mins) || mins < 1 || mins > 240) throw badRequest('Enter the expected delay in minutes (1–240) or the expected start time.');
      const base = Math.max(nowD.getTime(), new Date(ci.start_at).getTime());
      until = time.local(new Date(base + mins * 60e3)).time;
    }
    if (!time.isValidTime(until)) throw badRequest('Enter a valid expected start time (HH:MM).');
    const untilAt = time.zoned(ci.class_date, until);
    if (untilAt <= nowD) throw badRequest('The expected start time must be in the future.');
    if (untilAt >= new Date(ci.end_at)) throw badRequest(`The delay goes past the scheduled end (${time.clock12(ci.end_time)}). Cancel the class instead.`);
    run(`UPDATE class_instances SET teacher_response = 'DELAYED', delayed_until = ?, next_reminder_at = ?, responded_at = ?, seen_at = COALESCE(seen_at, ?), updated_at = ? WHERE id = ?`,
      until, untilAt.toISOString(), nowIso, nowIso, nowIso, id);
    msg = { title: `${ci.course_code}: class delayed`, body: `${ci.course_title} is delayed. Expected start: ${time.clock12(until)} (room ${ci.room || 'not set'}).` };
  } else throw badRequest('Unknown response.');
  log(id, `RESPOND_${response}`, user.id, { delayedUntil: delayedUntil || null, delayMinutes: delayMinutes || null });
  audit.record({ actor: user, module: 'Classes', action: `RESPOND_${response}`, recordType: 'class_instance', recordId: id, recordLabel: label(ci),
    summary: msg.title, before: { teacher_response: ci.teacher_response, delayed_until: ci.delayed_until }, after: { teacher_response: response, delayed_until: response === 'DELAYED' ? get('SELECT delayed_until FROM class_instances WHERE id = ?', id).delayed_until : null } });
  notify(audience.offeringStudents(ci.offering_id), { category: 'CLASS', ...msg, link: '/student', sourceType: 'class_instance', sourceId: id, dedupeKey: `resp:${id}:${nowIso}` });
  require('./chat').postSystem(ci.offering_id, `${msg.title}. ${msg.body}`);
  broadcast(ci);
  return decorate(load(id));
}

/** Cancel one or more of the teacher's own class dates. Only those instances change. */
function cancel(ids, user, reason) {
  if (!Array.isArray(ids) || !ids.length) throw badRequest('Select at least one class date.');
  const nowD = time.now(); const nowIso = nowD.toISOString();
  const rows = ids.map(id => loadOwn(id, user));
  for (const ci of rows) {
    if (ci.status !== 'SCHEDULED') throw conflict(`${label(ci)} is not scheduled.`);
    if (new Date(ci.end_at) <= nowD) throw conflict(`${label(ci)} has already ended.`);
    if (ci.attendance_started_at) throw conflict(`Attendance was already taken for ${label(ci)}.`);
  }
  const why = reason ? String(reason).slice(0, 300) : null;
  db().transaction(() => {
    for (const ci of rows) {
      run(`UPDATE class_instances SET status = 'CANCELLED', teacher_response = 'CANCELLED', next_reminder_at = NULL, cancel_reason = ?, cancelled_by = ?, cancelled_at = ?, updated_at = ? WHERE id = ?`,
        why, user.id, nowIso, nowIso, ci.id);
      log(ci.id, 'CANCEL', user.id, { reason: why });
    }
  })();
  for (const ci of rows) {
    audit.record({ actor: user, module: 'Classes', action: 'CANCEL', recordType: 'class_instance', recordId: ci.id, recordLabel: label(ci),
      summary: `Cancelled class ${label(ci)}${why ? ` — ${why}` : ''}`, before: { status: 'SCHEDULED' }, after: { status: 'CANCELLED', reason: why } });
    notify(audience.offeringStudents(ci.offering_id), { category: 'CLASS', title: `${ci.course_code}: class cancelled (${ci.class_date})`,
      body: `${ci.course_title} on ${ci.class_date} at ${time.clock12(ci.start_time)} is cancelled${why ? `: ${why}` : '.'}`, link: '/student', sourceType: 'class_instance', sourceId: ci.id, dedupeKey: `cancel:${ci.id}:${nowIso}` });
    require('./chat').postSystem(ci.offering_id, `Class on ${ci.class_date} at ${time.clock12(ci.start_time)} is cancelled${why ? `: ${why}` : '.'}`);
    broadcast(ci);
  }
  return rows.map(ci => decorate(load(ci.id)));
}

function restore(id, user) {
  const ci = loadOwn(id, user);
  const nowD = time.now(); const nowIso = nowD.toISOString();
  if (ci.status !== 'CANCELLED') throw conflict('Only a cancelled class can be restored.');
  if (new Date(ci.end_at) <= nowD) throw conflict('This class time has already passed.');
  const lead = settings.get('reminders').leadMinutes;
  const firstReminder = new Date(Math.max(new Date(ci.start_at).getTime() - lead * 60e3, nowD.getTime())).toISOString();
  run(`UPDATE class_instances SET status = 'SCHEDULED', teacher_response = 'NONE', delayed_until = NULL, seen_at = NULL, responded_at = NULL,
       next_reminder_at = ?, restored_by = ?, restored_at = ?, updated_at = ? WHERE id = ?`, ci.teacher_id ? firstReminder : null, user.id, nowIso, nowIso, id);
  log(id, 'RESTORE', user.id);
  audit.record({ actor: user, module: 'Classes', action: 'RESTORE', recordType: 'class_instance', recordId: id, recordLabel: label(ci),
    summary: `Restored class ${label(ci)}`, before: { status: 'CANCELLED' }, after: { status: 'SCHEDULED' } });
  notify(audience.offeringStudents(ci.offering_id), { category: 'CLASS', title: `${ci.course_code}: class restored (${ci.class_date})`,
    body: `${ci.course_title} on ${ci.class_date} at ${time.clock12(ci.start_time)} is scheduled again (room ${ci.room || 'not set'}).`, link: '/student', sourceType: 'class_instance', sourceId: id, dedupeKey: `restore:${id}:${nowIso}` });
  require('./chat').postSystem(ci.offering_id, `Class on ${ci.class_date} at ${time.clock12(ci.start_time)} is scheduled again (room ${ci.room || 'not set'}).`);
  broadcast(ci);
  return decorate(load(id));
}

/** Called when attendance starts for a course date: stops reminders for that class. */
function onAttendanceStarted(offeringId, classDate, user) {
  const nowD = time.now(); const nowIso = nowD.toISOString();
  const list = all("SELECT * FROM class_instances WHERE offering_id = ? AND class_date = ? AND status = 'SCHEDULED' ORDER BY start_at", offeringId, classDate);
  if (!list.length) return null;
  const current = list.find(ci => new Date(ci.start_at).getTime() - 60 * 60e3 <= nowD.getTime() && nowD < new Date(ci.end_at)) || list[0];
  if (!current.attendance_started_at) {
    run('UPDATE class_instances SET attendance_started_at = ?, next_reminder_at = NULL, updated_at = ? WHERE id = ?', nowIso, nowIso, current.id);
    log(current.id, 'ATTENDANCE_STARTED', user ? user.id : null);
    broadcast(current);
  }
  return current.id;
}

// ------------------------------------------------------------------ views
function instance(id, user) {
  const ci = load(id);
  if (user.role === 'TEACHER' && ci.teacher_id !== user.teacher_id) throw forbidden();
  if (user.role === 'STUDENT') access.assertViewOffering(user, ci.offering_id);
  const history = all(`SELECT l.*, u.display_name AS actor_name FROM class_instance_log l LEFT JOIN users u ON u.id = l.actor_id
                       WHERE l.instance_id = ? ORDER BY l.id DESC`, id);
  return { ...decorate(ci), history: user.role === 'STUDENT' ? undefined : history };
}

/** Today + future class dates of a course (for the class-details dialog). */
function courseInstances(offeringId, user, { from } = {}) {
  if (user.role === 'TEACHER' && !access.isAssignedTeacher(user, offeringId)) throw forbidden();
  if (user.role === 'STUDENT') access.assertViewOffering(user, offeringId);
  return all(`${SELECT} WHERE ci.offering_id = ? AND ci.class_date >= ? AND ci.status <> 'SUPERSEDED' ORDER BY ci.start_at`, offeringId, from || time.today()).map(decorate);
}

function forTeacherBetween(teacherId, from, to) {
  return all(`${SELECT} WHERE ci.teacher_id = ? AND ci.class_date BETWEEN ? AND ? AND ci.status <> 'SUPERSEDED' ORDER BY ci.start_at`, teacherId, from, to).map(decorate);
}

function forStudentBetween(studentId, from, to) {
  const st = get('SELECT * FROM students WHERE id = ?', studentId);
  if (!st) return [];
  return all(`${SELECT} WHERE ci.class_date BETWEEN ? AND ? AND ci.status <> 'SUPERSEDED'
              AND (se.session_id = ? OR ci.offering_id IN (SELECT offering_id FROM enrollments WHERE student_id = ? AND status = 'ACTIVE'))
              ORDER BY ci.start_at`, from, to, st.session_id, st.id).map(decorate);
}

/** Assigned course list with class counts for the teacher homepage. */
function teacherCourses(teacherId) {
  const today = time.today(); const nowIso = time.iso();
  const rows = all(`SELECT DISTINCT o.id, o.course_code, o.title, o.credit, o.course_type, o.semester_id, se.name AS semester_name, se.term_code,
                    se.status AS semester_status, se.start_date, se.end_date, a.name AS session_name, se.session_id, a.start_year
                    FROM course_assignments ca JOIN course_offerings o ON o.id = ca.offering_id JOIN semesters se ON se.id = o.semester_id
                    JOIN academic_sessions a ON a.id = se.session_id
                    WHERE ca.teacher_id = ? AND ca.is_active = 1 ORDER BY CASE se.status WHEN 'RUNNING' THEN 0 WHEN 'UPCOMING' THEN 1 ELSE 2 END, a.start_year DESC, o.course_code`, teacherId);
  return rows.map(o => {
    const c = get(`SELECT SUM(status = 'SCHEDULED') AS scheduled, SUM(status = 'CANCELLED') AS cancelled,
                   SUM(status = 'SCHEDULED' AND start_at > ?) AS remaining FROM class_instances WHERE offering_id = ?`, nowIso, o.id);
    const held = get('SELECT COUNT(*) AS n FROM attendance_dates WHERE offering_id = ?', o.id).n;
    return {
      ...o, total_scheduled: c.scheduled || 0, cancelled: c.cancelled || 0, remaining_scheduled: c.remaining || 0, classes_held: held,
      days_remaining: o.end_date ? Math.max(0, time.daysBetween(today, o.end_date)) : null,
      students: get("SELECT COUNT(*) AS n FROM enrollments WHERE offering_id = ? AND status <> 'DROPPED'", o.id).n,
    };
  });
}

// ------------------------------------------------------------------ private bookings (owner-only)
const overlaps = (a1, a2, b1, b2) => a1 < b2 && b1 < a2;

function bookingConflicts(teacherId, bookings) {
  const slots = require('./routine').teacherSlots(teacherId);
  const out = [];
  for (const b of bookings) {
    for (const s of slots) {
      if (s.day === b.day && s.start_time && overlaps(b.start_time, b.end_time, s.start_time, s.end_time)) {
        out.push({ booking_id: b.id, slot_id: s.id, message: `"${b.title}" (${b.day} ${time.clock12(b.start_time)}–${time.clock12(b.end_time)}) overlaps your department class ${s.course_code} (${s.short_term}) ${time.clock12(s.start_time)}–${time.clock12(s.end_time)}.` });
      }
    }
  }
  return out;
}

function ownTeacher(user) {
  if (user.role !== 'TEACHER' || !user.teacher_id) throw forbidden('Only teachers linked to the directory can manage private bookings.');
  return user.teacher_id;
}

function listBookings(user) {
  const tid = ownTeacher(user);
  const rows = all('SELECT * FROM private_bookings WHERE teacher_id = ? ORDER BY day, start_time', tid);
  return { bookings: rows, conflicts: bookingConflicts(tid, rows) };
}

function saveBooking(user, data, id) {
  const tid = ownTeacher(user);
  data = { ...data, title: String(data.title || '').trim().slice(0, 120), location: data.location ? String(data.location).slice(0, 120) : null, note: data.note ? String(data.note).slice(0, 500) : null };
  if (!data.title) throw badRequest('Enter a title for the booking.', { fields: { title: 'Required' } });
  if (!time.DAY_NAMES.includes(data.day)) throw badRequest('Choose a valid day.');
  if (!time.isValidTime(data.start_time) || !time.isValidTime(data.end_time)) throw badRequest('Enter valid start and end times (HH:MM).');
  if (!(data.end_time > data.start_time)) throw badRequest('The end time must be after the start time.');
  const nowIso = time.iso();
  if (id) {
    const b = get('SELECT * FROM private_bookings WHERE id = ? AND teacher_id = ?', id, tid);
    if (!b) throw notFound('Booking');
    run('UPDATE private_bookings SET title = ?, day = ?, start_time = ?, end_time = ?, location = ?, note = ?, updated_at = ? WHERE id = ?',
      data.title, data.day, data.start_time, data.end_time, data.location || null, data.note || null, nowIso, id);
  } else {
    id = crypto.randomUUID();
    insert('private_bookings', { id, teacher_id: tid, title: data.title, day: data.day, start_time: data.start_time, end_time: data.end_time,
      location: data.location || null, note: data.note || null, created_at: nowIso, updated_at: nowIso });
  }
  const row = get('SELECT * FROM private_bookings WHERE id = ?', id);
  return { booking: row, conflicts: bookingConflicts(tid, [row]) };
}

function deleteBooking(user, id) {
  const tid = ownTeacher(user);
  const r = run('DELETE FROM private_bookings WHERE id = ? AND teacher_id = ?', id, tid);
  if (!r.changes) throw notFound('Booking');
  return { ok: true };
}

function personalRoutine(user) {
  const tid = ownTeacher(user);
  const slots = require('./routine').teacherSlots(tid);
  const { bookings, conflicts } = listBookings(user);
  return { slots, bookings, conflicts };
}

module.exports = {
  studentStatus, decorate, reminderTick, markSeen, respond, cancel, restore, onAttendanceStarted, instance, courseInstances,
  forTeacherBetween, forStudentBetween, teacherCourses, listBookings, saveBooking, deleteBooking, personalRoutine, bookingConflicts,
};
