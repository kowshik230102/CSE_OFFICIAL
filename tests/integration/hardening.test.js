'use strict';
/**
 * Attack-style requests made directly to the API (SQL injection, HTML/script injection, disguised uploads),
 * the privacy of teachers' bookings, and the exam-routine rules (fictional seeded data: teacher1 teaches
 * CSE 1101 of 2025-2026; students 2601xx belong to 2025-2026 and 2501xx to 2024-2025).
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
const running = (code, session) => app.db.get(`SELECT o.* FROM course_offerings o JOIN semesters s ON s.id = o.semester_id
  JOIN academic_sessions a ON a.id = s.session_id WHERE o.course_code = ? AND a.name = ? AND s.status = 'RUNNING'`, code, session);
const upload = (c, offeringId, name, content, fields = {}) => {
  const form = new FormData();
  for (const [k, v] of Object.entries({ title: 'Week 1 notes', category: 'LECTURE_NOTE', ...fields })) form.append(k, v);
  form.append('file', new Blob([content]), name);
  return c.request('POST', `/api/courses/${offeringId}/resources`, { form });
};

test.before(async () => { app = await startApp(); });
test.after(async () => { await app.stop(); removeDir(dir); });

test('search text cannot change the SQL statements', async () => {
  const staff = await as('staff');
  const all = await staff.get('/api/students');
  assert.equal(all.status, 200);
  assert.ok(all.body.total > 0);
  for (const q of ["' OR '1'='1", '%\' OR 1=1 --', "x'; DROP TABLE students; --", '" OR ""="']) {
    const r = await staff.get(`/api/students?q=${encodeURIComponent(q)}`);
    assert.equal(r.status, 200, q);
    assert.equal(r.body.total, 0, `no student matches ${q}`);
  }
  assert.equal(app.db.get('SELECT COUNT(*) AS n FROM students').n, all.body.total, 'the students table is intact');
  assert.equal((await staff.get(`/api/notices?q=${encodeURIComponent("' OR 1=1 --")}`)).status, 200);
});

test('HTML and script text is kept as plain text and the pages forbid inline scripts', async () => {
  const admin = await as('admin');
  const title = '<img src=x onerror=alert(1)>';
  const body = '<script>alert("x")</script> Classes resume on Sunday.';
  const made = await admin.post('/api/notices', { title, body, category: 'DEPARTMENT', audience: 'ALL' });
  assert.equal(made.status, 201, made.text);
  const read = await (await as('260101')).get(`/api/notices/${made.body.id}`);
  assert.equal(read.status, 200);
  assert.match(read.headers.get('content-type'), /application\/json/);
  assert.equal(read.body.title, title, 'stored exactly as typed; the web app shows it as text, never as markup');
  assert.equal(read.body.body, body);
  const page = await app.client().get('/');
  const csp = page.headers.get('content-security-policy') || '';
  assert.match(csp, /script-src 'self'/);
  assert.doesNotMatch(csp, /script-src[^;]*'unsafe-inline'/);
  assert.match(csp, /object-src 'none'/);
});

test('uploads are checked by type and content, and files stay inside the course', async () => {
  const teacher = await as('teacher1');
  const cse1101 = running('CSE 1101', '2025-2026');
  const fake = await upload(teacher, cse1101.id, 'notes.pdf', 'MZ this is a program, not a PDF');
  assert.equal(fake.status, 400);
  assert.match(fake.body.error.message, /does not match/);
  for (const name of ['setup.exe', 'page.html', 'script.js', 'image.svg']) {
    const r = await upload(teacher, cse1101.id, name, 'anything');
    assert.equal(r.status, 400, name);
    assert.match(r.body.error.message, /Unsupported file type/, name);
  }
  const ok = await upload(teacher, cse1101.id, 'notes.pdf', '%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n');
  assert.equal(ok.status, 201, ok.text);
  assert.equal((await (await as('260101')).get(`/api/courses/${cse1101.id}/resources`)).status, 200, 'a student of the course sees the list');
  const other = await (await as('250101')).get(`/api/courses/${cse1101.id}/resources`);
  assert.ok([403, 404].includes(other.status), 'a student of another session does not');
});

test("a teacher's private bookings are visible only to that teacher", async () => {
  const t1 = await as('teacher1');
  const made = await t1.post('/api/teacher/bookings', { title: 'Thesis committee meeting', day: 'Sunday', start_time: '15:00', end_time: '16:00', location: 'Room 404' });
  assert.equal(made.status, 201, made.text);
  assert.ok((await t1.get('/api/teacher/bookings')).text.includes('Thesis committee meeting'));
  const t2 = await as('teacher2');
  assert.ok(!(await t2.get('/api/teacher/bookings')).text.includes('Thesis committee meeting'), 'another teacher does not see it');
  assert.equal((await t2.put(`/api/teacher/bookings/${made.body.id}`, { title: 'Changed', day: 'Monday', start_time: '09:00', end_time: '10:00' })).status, 404);
  assert.equal((await t2.del(`/api/teacher/bookings/${made.body.id}`)).status, 404);
  for (const who of ['admin', 'staff', '260101']) assert.equal((await (await as(who)).get('/api/teacher/bookings')).status, 403, who);
});

test('the exam routine refuses clashes and shows students only published entries', async () => {
  const staff = await as('staff');
  const a = running('CSE 1101', '2025-2026');
  const b = app.db.get("SELECT * FROM course_offerings WHERE semester_id = ? AND course_type = 'THEORY' AND id <> ? AND is_active = 1 AND id NOT IN (SELECT offering_id FROM exam_schedules WHERE status <> 'REMOVED') ORDER BY course_code LIMIT 1", a.semester_id, a.id);
  const c = app.db.get(`SELECT o.* FROM course_offerings o JOIN semesters s ON s.id = o.semester_id JOIN academic_sessions x ON x.id = s.session_id
    WHERE s.id <> ? AND o.course_type = 'THEORY' AND o.is_active = 1 AND o.id NOT IN (SELECT offering_id FROM exam_schedules WHERE status <> 'REMOVED') ORDER BY x.start_year DESC, o.course_code LIMIT 1`, a.semester_id);
  assert.ok(a && b && c, 'two theory courses of one semester and one of another semester, none scheduled yet');
  const day = app.db.get("SELECT date('now', '+40 day') AS d").d;
  const exam = (o, start, end, room) => staff.post('/api/exams', { offering_id: o.id, exam_type: 'THEORY', exam_date: day, start_time: start, end_time: end, room });

  const first = await exam(a, '10:00', '13:00', '501');
  assert.equal(first.status, 201, first.text);
  const sameSemester = await exam(b, '11:00', '14:00', '502');
  assert.equal(sameSemester.status, 409);
  assert.match(sameSemester.body.error.message, /already scheduled for this semester/);
  const sameRoom = await exam(c, '12:00', '15:00', '501');
  assert.equal(sameRoom.status, 409);
  assert.match(sameRoom.body.error.message, /Room 501 is already used/);
  assert.equal((await exam(c, '12:00', '15:00', '503')).status, 201, 'another room is fine');
  assert.equal((await exam(a, '14:00', '15:00', '504')).status, 409, 'a course is scheduled only once');

  const student = await as('260101');
  const seen = () => student.get('/api/exams').then(r => r.body.map(e => e.offering_id));
  assert.ok(!(await seen()).includes(a.id), 'drafts are not shown to students');
  const pub = await staff.post('/api/exams/publish', { semester_id: a.semester_id, exam_type: 'THEORY' });
  assert.equal(pub.status, 200, pub.text);
  assert.equal(pub.body.published, 1);
  assert.ok((await seen()).includes(a.id), 'published entries are shown');
  const studentUser = app.db.get("SELECT id FROM users WHERE username = '260101'");
  assert.ok(app.db.get("SELECT 1 FROM notifications WHERE user_id = ? AND category = 'ACADEMIC' AND title LIKE 'Theory exam routine published%'", studentUser.id), 'students are notified');
  assert.equal((await student.post('/api/exams', { offering_id: a.id, exam_type: 'THEORY', exam_date: day, start_time: '09:00', end_time: '10:00', room: '505' })).status, 403);
});
