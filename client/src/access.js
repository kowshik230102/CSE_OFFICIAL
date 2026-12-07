import { can } from './auth.jsx';

/**
 * Pages that belong to particular permissions or roles (the same rules as the menu and the server's permission
 * matrix). The server checks every request again; these rules only keep a person from landing on another role's
 * page, for example when someone signs in on a computer where another person was signed in before.
 * Paths that are not listed are open to every signed-in user, and the server decides what they may see there.
 */
const RULES = [
  [/^\/admin\/approvals(\/|$)/, u => can(u, 'approvals.view')],
  [/^\/admin\/teachers(\/|$)/, u => can(u, 'teachers.review')],
  [/^\/admin\/users(\/|$)/, u => can(u, 'users.manage')],
  [/^\/admin\/settings(\/|$)/, u => can(u, 'settings.manage')],
  [/^\/admin\/audit(\/|$)/, u => can(u, 'audit.view')],
  [/^\/admin\/monitoring(\/|$)/, u => can(u, 'monitoring.view')],
  [/^\/admin\/backups(\/|$)/, u => can(u, 'backup.manage')],
  [/^\/admin\/feedback(\/|$)/, u => can(u, 'feedback.review')],
  [/^\/students\/import(\/|$)/, u => can(u, 'students.edit')],
  [/^\/students\/corrections(\/|$)/, u => can(u, 'corrections.review')],
  [/^\/students(\/|$)/, u => can(u, 'students.view')],
  [/^\/print\/students(\/|$)/, u => can(u, 'students.view')],
  [/^\/student\/(profile|attendance|assessment|classes)(\/|$)/, u => u.role === 'STUDENT'],
  [/^\/teacher\/classes(\/|$)/, u => can(u, 'classes.respond')],
  [/^\/teacher\/bookings(\/|$)/, u => can(u, 'bookings.manage')],
  [/^\/routine\/builder(\/|$)/, u => can(u, 'routine.manage')],
  [/^\/attendance\//, u => can(u, 'attendance.take')],
];

/** Whether this user may open the page at this path (a path without the query string). */
export function mayOpen(user, path) {
  if (!user) return false;
  const rule = RULES.find(([re]) => re.test(path));
  return !rule || rule[1](user);
}
