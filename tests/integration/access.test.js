'use strict';
/**
 * Role permissions, data privacy, communication-room isolation, protected files, honest class status
 * and notification clearing (fictional seeded data: teacher1 = "Demo Teacher Alpha" teaches CSE 1101
 * of session 2025-2026; students 2601xx belong to 2025-2026 and 2501xx to 2024-2025).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { prepare, startApp, removeDir } = require('../helpers');

const { dir } = prepare();
let app;
const clients = {};
const as = async username => {
  if (!clients[username]) { clients[username] = app.client(); await clients[username].login(username); }
  return clients[username];
};
const offering = (code, session) => app.db.get(`SELECT o.* FROM course_offerings o JOIN semesters s ON s.id = o.semester_id
  JOIN academic_sessions a ON a.id = s.session_id WHERE o.course_code = ? AND a.name = ? AND s.status = 'RUNNING'`, code, session);
const studentId = roll => app.db.get('SELECT id FROM students WHERE roll_no = ?', roll).id;

test.before(async () => { app = await startApp(); });
test.after(async () => { await app.stop(); removeDir(dir); });

test('each role reaches only its own functions', async () => {
  const student = await as('260101');
  const staff = await as('staff');
  const teacher = await as('teacher1');
  const cse1101 = offering('CSE 1101', '2025-2026');
  const marks = `/api/assessment/${cse1101.id}/students/${studentId('260101')}`;
  const checks = [
    [student, 'GET', '/api/students', 403],
    [student, 'PUT', marks, 403],
    [student, 'POST', `/api/attendance/${cse1101.id}/mark`, 403],
    [staff, 'PUT', marks, 403],
    [staff, 'POST', '/api/sessions', 403],
    [staff, 'PATCH', `/api/semesters/${cse1101.semester_id}/status`, 403],
    [staff, 'POST', '/api/calendars/1/confirm', 403],
    [staff, 'PUT', '/api/settings/attendance', 403],
    [teacher, 'POST', '/api/calendars/1/confirm', 403],
    [teacher, 'PUT', '/api/settings/attendance', 403],
    [student, 'GET', '/api/users', 403],
    [student, 'GET', '/api/reports/students', 403],
    [student, 'GET', '/api/routine/draft', 403],
    [student, 'POST', '/api/notices', 403],
    [student, 'POST', `/api/attendance/${cse1101.id}/start`, 403],
    [staff, 'POST', `/api/attendance/${cse1101.id}/start`, 403],
    [staff, 'GET', '/api/backups', 403],
    [teacher, 'GET', '/api/users', 403],
    [teacher, 'GET', '/api/settings', 403],
    [teacher, 'POST', '/api/notices', 403],
    [teacher, 'GET', '/api/students', 200],
    [staff, 'GET', '/api/students', 200],
    [student, 'GET', '/api/reports/me', 200],
  ];
  for (const [c, method, url, expected] of checks) {
    const r = method === 'GET' ? await c.get(url) : await c.request(method, url, { body: {} });
    assert.equal(r.status, expected, `${method} ${url}`);
  }
});

test('nobody, including Admin, can create, edit or delete teacher information', async () => {
  const admin = await as('admin');
  const t = app.db.get('SELECT id FROM teachers LIMIT 1');
  assert.equal((await admin.post('/api/teachers', { name: 'Invented Teacher', designation: 'Professor' })).status, 404);
  assert.equal((await admin.patch(`/api/teachers/${t.id}`, { designation: 'Professor' })).status, 404);
  assert.equal((await admin.put(`/api/teachers/${t.id}`, { designation: 'Professor' })).status, 404);
  assert.equal((await admin.del(`/api/teachers/${t.id}`)).status, 404);
  assert.equal(app.db.get("SELECT COUNT(*) AS n FROM teachers WHERE name = 'Invented Teacher'").n, 0);
  assert.equal((await admin.get('/api/teachers')).status, 200);
});

test('students see only their own record', async () => {
  const student = await as('260101');
  assert.equal((await student.get(`/api/students/${studentId('260101')}`)).status, 200);
  assert.equal((await student.get(`/api/students/${studentId('260102')}`)).status, 403);
});

test('the assessment table shows roll numbers, not student names', async () => {
  const teacher = await as('teacher1');
  const cse1101 = offering('CSE 1101', '2025-2026');
  const r = await teacher.get(`/api/assessment/${cse1101.id}`);
  assert.equal(r.status, 200);
  assert.ok(r.body.rows.length > 0);
  for (const row of r.body.rows) {
    assert.ok(row.roll_no);
    assert.equal(row.name, undefined);
  }
  assert.doesNotMatch(JSON.stringify(r.body.rows), /Demo Student/);
  assert.equal((await (await as('260101')).get(`/api/assessment/${cse1101.id}`)).status, 200, 'enrolled student');
  assert.equal((await (await as('250101')).get(`/api/assessment/${cse1101.id}`)).status, 403, 'student of another session');
});

test('teachers can change marks only in their own courses', async () => {
  const cse1101 = offering('CSE 1101', '2025-2026');
  const sid = studentId('260103');
  const other = await as('teacher2');
  assert.equal((await other.put(`/api/assessment/${cse1101.id}/students/${sid}`, { ct3: 9 })).status, 403);
  const own = await as('teacher1');
  const before = (await own.get(`/api/assessment/${cse1101.id}`)).body.rows.find(r => r.student_id === sid);
  const r = await own.put(`/api/assessment/${cse1101.id}/students/${sid}`, { ct3: 9, version: before.version });
  assert.equal(r.status, 200, r.text);
  const stale = await own.put(`/api/assessment/${cse1101.id}/students/${sid}`, { ct3: 8, version: before.version });
  assert.equal(stale.status, 409, 'an outdated copy cannot overwrite newer marks');
  assert.equal(stale.body.error.code, 'STALE_VERSION');
});

test('communication rooms are isolated by session and course', async () => {
  const student = await as('260101');
  const st = app.db.get("SELECT * FROM students WHERE roll_no = '260101'");
  const rooms = (await student.get('/api/rooms')).body;
  assert.ok(rooms.length > 0);
  for (const r of rooms) {
    const enrolled = r.offering_id && app.db.get("SELECT 1 FROM enrollments WHERE student_id = ? AND offering_id = ? AND status <> 'DROPPED'", st.id, r.offering_id);
    assert.ok(r.session_id === st.session_id || enrolled, `unexpected room ${r.name}`);
  }
  const otherRoom = app.db.get('SELECT id FROM chat_rooms WHERE offering_id = ?', offering('CSE 2201', '2024-2025').id);
  assert.equal((await student.get(`/api/rooms/${otherRoom.id}/messages`)).status, 403);
  assert.equal((await student.post(`/api/rooms/${otherRoom.id}/messages`, { body: 'hello' })).status, 403);

  const teacher = await as('teacher1');
  const gammaRoom = app.db.get('SELECT id FROM chat_rooms WHERE offering_id = ?', offering('CSE 1103', '2025-2026').id);
  assert.equal((await teacher.get(`/api/rooms/${gammaRoom.id}/messages`)).status, 403, 'not the teacher of CSE 1103');

  const staff = await as('staff');
  assert.deepEqual((await staff.get('/api/rooms')).body, [], 'staff have no communication rooms');
  assert.equal((await staff.get(`/api/rooms/${gammaRoom.id}/messages`)).status, 403);
});

test('only the author edits a message; removal by Admin keeps a visible placeholder', async () => {
  const roomId = app.db.get('SELECT id FROM chat_rooms WHERE offering_id = ?', offering('CSE 1101', '2025-2026').id).id;
  const author = await as('260102');
  const posted = await author.post(`/api/rooms/${roomId}/messages`, { body: 'Question from the automated test' });
  assert.equal(posted.status, 201, posted.text);
  const id = posted.body.id;
  const classmate = await as('260103');
  assert.equal((await classmate.patch(`/api/messages/${id}`, { body: 'changed' })).status, 403);
  assert.equal((await classmate.del(`/api/messages/${id}`)).status, 403);
  assert.equal((await author.patch(`/api/messages/${id}`, { body: 'Edited question' })).status, 200);
  const admin = await as('admin');
  assert.equal((await admin.del(`/api/messages/${id}`)).status, 200);
  const list = (await classmate.get(`/api/rooms/${roomId}/messages`)).body.messages;
  const m = list.find(x => x.id === id);
  assert.equal(m.removed, true);
  assert.equal(m.body, null, 'the removed text is not sent to members');
  assert.ok(app.db.get("SELECT 1 FROM audit_logs WHERE action = 'MODERATE_DELETE' AND record_id = ?", id));
});

test('course files are served only to people with access, never from a public URL', async () => {
  const cse1101 = offering('CSE 1101', '2025-2026');
  const teacher = await as('teacher1');
  const content = 'Lecture 1 notes (automated test file)';
  const form = new FormData();
  form.append('title', 'Lecture 1 notes');
  form.append('category', 'LECTURE_NOTE');
  form.append('file', new Blob([content], { type: 'text/plain' }), 'lecture-1.txt');
  const created = await teacher.request('POST', `/api/courses/${cse1101.id}/resources`, { form });
  assert.equal(created.status, 201, created.text);
  const resId = created.body.id;

  const fake = new FormData();
  fake.append('title', 'Fake PDF');
  fake.append('category', 'OTHER');
  fake.append('file', new Blob(['not really a pdf'], { type: 'application/pdf' }), 'fake.pdf');
  assert.equal((await teacher.request('POST', `/api/courses/${cse1101.id}/resources`, { form: fake })).status, 400, 'content must match the file type');

  const enrolled = await as('260104');
  const ok = await enrolled.get(`/api/resources/${resId}/download`);
  assert.equal(ok.status, 200);
  assert.equal(ok.text, content);
  assert.equal((await (await as('250104')).get(`/api/resources/${resId}/download`)).status, 403, 'student of another session');
  assert.equal((await app.client().get(`/api/resources/${resId}/download`)).status, 401, 'not signed in');

  const file = app.db.get('SELECT f.storage_key FROM resources r JOIN files f ON f.id = r.file_id WHERE r.id = ?', resId);
  for (const url of [`/uploads/${file.storage_key}`, `/storage/uploads/${file.storage_key}`, `/${file.storage_key}`]) {
    const r = await app.client().get(url);
    assert.ok(!r.text.includes(content), `${url} must not expose the file`);
  }
});

test('students are told a class is confirmed only after the teacher confirms it', async () => {
  const teacher = await as('teacher1');
  const today = require('../../server/core/time').today();
  const addDays = require('../../server/core/time').addDays;
  const from = addDays(today, 1);
  const to = addDays(today, 8);
  const classes = (await teacher.get(`/api/teacher/classes?from=${from}&to=${to}`)).body;
  const ci = classes.find(c => c.course_code === 'CSE 1101' && c.status === 'SCHEDULED');
  assert.ok(ci, 'teacher1 has an upcoming CSE 1101 class');

  const student = await as('260105');
  const seen = async () => (await student.get(`/api/student/classes?from=${from}&to=${to}`)).body.find(c => c.id === ci.id).student_status;
  assert.equal((await seen()).code, 'SCHEDULED');
  assert.match((await seen()).label, /not yet confirmed/);

  assert.equal((await (await as('teacher2')).post(`/api/classes/${ci.id}/respond`, { response: 'ON_TIME' })).status, 403, 'another teacher cannot confirm it');
  assert.equal((await student.post(`/api/classes/${ci.id}/respond`, { response: 'ON_TIME' })).status, 403);
  assert.equal((await teacher.post(`/api/classes/${ci.id}/respond`, { response: 'ON_TIME' })).status, 200);
  assert.equal((await seen()).code, 'CONFIRMED');
});

test('clearing a notification never deletes the notice it points to', async () => {
  const student = await as('260106');
  const list = (await student.get('/api/notifications?pageSize=100')).body.items;
  const n = list.find(x => x.source_type === 'notice');
  assert.ok(n, 'the student was notified about a notice');
  assert.equal((await student.post('/api/notifications/clear', { ids: [n.id] })).status, 200);
  const after = (await student.get('/api/notifications?pageSize=100')).body.items;
  assert.ok(!after.some(x => x.id === n.id));
  assert.equal((await student.get(`/api/notices/${n.source_id}`)).status, 200, 'the notice is still there');
  assert.ok(app.db.get('SELECT 1 FROM notifications WHERE id = ?', n.id), 'the notification row is kept (only marked cleared)');
});

test('feedback is visible to its sender and the Admin only', async () => {
  const sender = await as('260107');
  const r = await sender.post('/api/feedback', { category: 'REQUEST', subject: 'Test request', body: 'Please add more practice problems.' });
  assert.equal(r.status, 201, r.text);
  assert.ok((await sender.get('/api/feedback')).body.some(f => f.id === r.body.id));
  assert.ok(!(await (await as('260108')).get('/api/feedback')).body.some(f => f.id === r.body.id));
  const admin = await as('admin');
  assert.ok((await admin.get('/api/feedback')).body.some(f => f.id === r.body.id));
  assert.equal((await admin.post(`/api/feedback/${r.body.id}/respond`, { response: 'Added to the plan.', close: true })).status, 200);
  assert.equal((await (await as('260108')).post(`/api/feedback/${r.body.id}/respond`, { response: 'x' })).status, 403);
});

test("teachers' reports cover only their own courses", async () => {
  const teacher = await as('teacher1');
  const r = await teacher.get('/api/reports/attendance?semester_status=');
  assert.equal(r.status, 200);
  assert.ok(r.body.courses.length > 0);
  for (const c of r.body.courses) assert.match(c.teachers, /Demo Teacher Alpha/);
});
