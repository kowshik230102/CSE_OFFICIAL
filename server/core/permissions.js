'use strict';
/**
 * Central permission matrix (single source of truth for backend authorization,
 * the frontend route guards, and the generated permission documentation).
 *
 * A role listed for a permission has the base right. Some permissions are further
 * "scoped" (e.g. a Teacher may edit marks only for courses assigned to them in a
 * Running semester). Scoped rules are enforced in the services named in `scope`.
 */
const { forbidden, unauthorized } = require('./errors');

const ROLES = ['ADMIN', 'TEACHER', 'STAFF', 'STUDENT'];
const ALL = ROLES;

const PERMISSIONS = {
  // ---- Accounts & system
  'users.manage': { module: 'User Management', label: 'Create/suspend user accounts, reset passwords', roles: ['ADMIN'] },
  'settings.manage': { module: 'System Settings', label: 'Change system-wide and academic configuration', roles: ['ADMIN'] },
  'audit.view': { module: 'Audit History', label: 'View and export audit history', roles: ['ADMIN'] },
  'backup.manage': { module: 'Backup & Recovery', label: 'Create, verify, test and restore backups', roles: ['ADMIN'] },
  'monitoring.view': { module: 'System Monitoring', label: 'View job, storage, database and delivery status; retry jobs', roles: ['ADMIN'] },
  'approvals.view': { module: 'Approval Center', label: 'Review items that require approval', roles: ['ADMIN'] },

  // ---- Sessions, semesters, calendar
  'sessions.view': { module: 'Sessions & Semesters', label: 'View sessions and semesters', roles: ALL },
  'sessions.manage': { module: 'Sessions & Semesters', label: 'Create/edit sessions and semesters, change dates and status', roles: ['ADMIN', 'TEACHER'] },
  'calendar.view': { module: 'Academic Calendar', label: 'View and download academic calendars', roles: ALL },
  'calendar.upload': { module: 'Academic Calendar', label: 'Upload calendars and correct extracted data', roles: ['ADMIN', 'TEACHER'] },
  'calendar.confirm': { module: 'Academic Calendar', label: 'Confirm extracted data, edit dates, remove/replace calendars', roles: ['ADMIN'] },

  // ---- Students
  'students.view': { module: 'Student Information', label: 'View/search all student information', roles: ['ADMIN', 'TEACHER', 'STAFF'], scope: 'Students see only their own record' },
  'students.edit': { module: 'Student Information', label: 'Add and edit student information, import, print', roles: ['ADMIN', 'TEACHER', 'STAFF'] },
  'corrections.review': { module: 'Student Information', label: 'Review student correction requests', roles: ['ADMIN', 'STAFF'] },
  'corrections.submit': { module: 'Student Information', label: 'Submit correction requests for own record', roles: ['STUDENT'] },

  // ---- Teachers
  'teachers.view': { module: 'Teacher Directory', label: 'View the official teacher directory', roles: ALL },
  'teachers.review': { module: 'Teacher Directory', label: 'Run website sync, approve/reject detected changes (no manual edits for anyone)', roles: ['ADMIN'] },

  // ---- Courses & syllabus
  'courses.view': { module: 'Courses & Syllabus', label: 'View courses and syllabus, download PDFs', roles: ALL },
  'courses.edit': { module: 'Courses & Syllabus', label: 'Edit course offering information (electives, weekly hours, notes, assignments)', roles: ['ADMIN', 'TEACHER'] },
  'syllabus.manage': { module: 'Courses & Syllabus', label: 'Replace/publish the master syllabus', roles: ['ADMIN'] },

  // ---- Routines
  'routine.view': { module: 'Routines', label: 'View published class and exam routines', roles: ALL },
  'routine.manage': { module: 'Routines', label: 'Create, edit, publish and remove class/exam routines', roles: ['ADMIN', 'TEACHER', 'STAFF'] },
  'bookings.manage': { module: 'Teacher Portal', label: 'Manage own private non-department bookings (visible only to the owner)', roles: ['TEACHER'] },
  'classes.respond': { module: 'Teacher Portal', label: 'Respond to class reminders, cancel/restore own classes', roles: ['TEACHER'], scope: 'Only classes assigned to the teacher' },

  // ---- Attendance & assessment
  'attendance.view': { module: 'Attendance', label: 'View attendance', roles: ALL, scope: 'Teachers: assigned courses; Students: own records' },
  'attendance.take': { module: 'Attendance', label: 'Take and edit attendance', roles: ['ADMIN', 'TEACHER'], scope: 'Teachers: assigned courses only' },
  'assessment.view': { module: 'Regular Assessment', label: 'View assessment records', roles: ALL, scope: 'Students: own session courses' },
  'assessment.edit': { module: 'Regular Assessment', label: 'Enter/edit CT marks, import marks', roles: ['ADMIN', 'TEACHER'], scope: 'Teachers: assigned courses in Running semesters only' },

  // ---- Collaboration
  'resources.view': { module: 'Course Resources', label: 'View and download course resources', roles: ALL, scope: 'Students: own session courses' },
  'resources.manage': { module: 'Course Resources', label: 'Upload, edit, replace, delete course resources', roles: ['ADMIN', 'TEACHER'], scope: 'Teachers: assigned courses only' },
  'resources.reply': { module: 'Course Resources', label: 'Reply in resource discussions', roles: ALL, scope: 'Course members only' },
  'chat.access': { module: 'Communication', label: 'Use communication rooms', roles: ALL, scope: 'Students: own session rooms; Teachers: rooms of assigned courses/sessions' },
  'chat.moderate': { module: 'Communication', label: 'Moderate all communication rooms', roles: ['ADMIN'] },
  'notices.manage': { module: 'Notice Board', label: 'Publish department notices', roles: ['ADMIN', 'STAFF'] },

  // ---- Reports
  'reports.view': { module: 'Analytics & Reports', label: 'View analytics and export reports', roles: ['ADMIN', 'TEACHER', 'STAFF'], scope: 'Teachers: assigned courses; Staff: administrative reports' },
  'reports.own': { module: 'Analytics & Reports', label: 'View own academic analytics', roles: ['STUDENT'] },
  'feedback.submit': { module: 'Feedback', label: 'Submit feedback and requests', roles: ALL },
  'feedback.review': { module: 'Feedback', label: 'Respond to feedback', roles: ['ADMIN'] },
};

function can(user, perm) {
  if (!user) return false;
  const p = PERMISSIONS[perm];
  if (!p) throw new Error(`Unknown permission ${perm}`);
  return p.roles.includes(user.role);
}

function assert(user, perm, message) {
  if (!user) throw unauthorized();
  if (!can(user, perm)) throw forbidden(message);
}

/** Express middleware factory. */
const requirePerm = (...perms) => (req, _res, next) => {
  try {
    if (!req.user) throw unauthorized();
    if (!perms.some(p => can(req.user, p))) throw forbidden();
    next();
  } catch (e) { next(e); }
};

function permissionsFor(role) {
  return Object.keys(PERMISSIONS).filter(k => PERMISSIONS[k].roles.includes(role));
}

module.exports = { ROLES, PERMISSIONS, can, assert, requirePerm, permissionsFor };
