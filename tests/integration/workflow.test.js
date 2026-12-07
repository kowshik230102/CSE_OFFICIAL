'use strict';
/**
 * End-to-end academic workflow on an empty installation, through the HTTP API only (fictional data):
 * Admin creates a session (8 semesters) → a teacher uploads the academic calendar (PDF) → dates are
 * extracted and the Admin confirms them → the semester becomes Running → students are imported from a
 * file → the teacher builds and publishes the routine → the teacher's and students' classes appear →
 * attendance flows into the assessment table → CT marks → the student sees the result → class
 * cancel/restore notifies the students → the semester ends and the next one starts on its confirmed date,
 * as the student's progress shows → every step is in the audit trail.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { prepare, startApp, removeDir, server } = require('../helpers');

const { dir } = prepare({ seed: false });
let app, time;
const c = {};          // signed-in clients: admin, teacher, students[]
const ctx = {};        // ids shared between the steps

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const spoken = iso => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

/** Sign in with a one-time password and set a permanent one, as every new user must. */
async function firstSignIn(username, temporary, next) {
  const client = app.client();
  await client.login(username, temporary);
  const r = await client.post('/api/auth/change-password', { current: temporary, next });
  assert.equal(r.status, 200, r.text);
  return client;
}

function calendarPdf(lines) {
  const PDFDocument = require('pdfkit');
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const parts = [];
    doc.on('data', b => parts.push(b));
    doc.on('end', () => resolve(Buffer.concat(parts)));
    doc.on('error', reject);
    doc.fontSize(12);
    for (const l of lines) doc.text(l);
    doc.end();
  });
}

test.before(async () => {
  app = await startApp();
  time = server('core/time');
  const boot = server('services/users').bootstrapAdmin();
  c.admin = await firstSignIn(boot.username, boot.temporaryPassword, 'Chair-office-2468');
  // The teacher directory comes from the official website (a synthetic copy here) and needs Admin approval.
  const sync = server('services/teacherSync');
  const html = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'teacher-list.html'), 'utf8');
  const adminUser = app.db.get("SELECT * FROM users WHERE role = 'ADMIN'");
  await sync.runSync({ user: adminUser, fetcher: async url => (/dept_teachers_profile/.test(url) ? '<html></html>' : html) });
  const ids = app.db.all("SELECT id FROM teacher_sync_changes WHERE status = 'PENDING'").map(x => x.id);
  assert.equal((await c.admin.post('/api/teachers/sync/changes/review-many', { ids, decision: 'APPROVE' })).status, 200);
  ctx.teacher = app.db.get("SELECT * FROM teachers WHERE official_profile_id = '102'");
  const acc = await c.admin.post('/api/users', { role: 'TEACHER', teacher_id: ctx.teacher.id, username: 'fixture.two' });
  assert.equal(acc.status, 201, acc.text);
  c.teacher = await firstSignIn('fixture.two', acc.body.temporaryPassword, 'Lecture-hall-1357');
});
test.after(async () => { await app.stop(); removeDir(dir); });

test('creating a session creates its 8 semesters, all Upcoming', async () => {
  ctx.year = Number(time.today().slice(0, 4));
  const r = await c.admin.post('/api/sessions', { startYear: ctx.year });
  assert.equal(r.status, 201, r.text);
  ctx.session = r.body;
  const s = await c.admin.get(`/api/sessions/${ctx.session.id}`);
  assert.equal(s.body.semesters.length, 8);
  assert.ok(s.body.semesters.every(x => x.status === 'UPCOMING'), 'no semester starts before its dates are known');
  ctx.sem1 = s.body.semesters.find(x => x.seq === 1);
  ctx.sem2 = s.body.semesters.find(x => x.seq === 2);
  const sem = await c.admin.get(`/api/semesters/${ctx.sem1.id}`);
  assert.ok(sem.body.courses.length > 0, 'courses come from the master syllabus');
  ctx.course = sem.body.courses.find(x => x.course_type === 'THEORY' && /^CSE/.test(x.course_code));
  assert.ok(ctx.course);
});

test('an uploaded calendar is extracted, reviewed and confirmed; the semester then runs by itself', async () => {
  const today = time.today();
  ctx.start = time.addDays(today, -7);
  ctx.end = time.addDays(today, 150);
  ctx.next = time.addDays(today, 170);
  const pdf = await calendarPdf([
    'Pabna University of Science and Technology',
    `Academic Calendar - 1st Year 1st Semester, Session ${ctx.session.name}`,
    `Commencement of classes ${spoken(ctx.start)}`,
    `Semester ends ${spoken(ctx.end)}`,
    `Next semester classes start ${spoken(ctx.next)}`,
  ]);
  const form = new FormData();
  form.append('useAI', 'false');
  form.append('file', new Blob([pdf], { type: 'application/pdf' }), 'calendar.pdf');
  const up = await c.teacher.request('POST', `/api/semesters/${ctx.sem1.id}/calendars`, { form });
  assert.equal(up.status, 201, up.text);
  assert.equal(up.body.status, 'PENDING_REVIEW');
  assert.equal(up.body.reviewed.semester_start, ctx.start);
  assert.equal(up.body.reviewed.semester_end, ctx.end);
  assert.equal(up.body.reviewed.next_semester_start, ctx.next);
  assert.equal((await c.admin.get(`/api/semesters/${ctx.sem1.id}`)).body.status, 'UPCOMING', 'nothing changes before the Admin confirms');

  assert.equal((await c.teacher.post(`/api/calendars/${up.body.id}/confirm`, {})).status, 403, 'only the Admin confirms');
  const ok = await c.admin.post(`/api/calendars/${up.body.id}/confirm`, {});
  assert.equal(ok.status, 200, ok.text);

  const s1 = (await c.admin.get(`/api/semesters/${ctx.sem1.id}`)).body;
  assert.equal(s1.start_date, ctx.start);
  assert.equal(s1.end_date, ctx.end);
  assert.equal(s1.status, 'RUNNING');
  assert.ok(s1.statusLog.some(l => l.to_status === 'RUNNING'), 'the lifecycle change is recorded');
  const s2 = (await c.admin.get(`/api/semesters/${ctx.sem2.id}`)).body;
  assert.equal(s2.expected_start_date, ctx.next, 'the next semester is prepared from this calendar');
  assert.equal(s2.status, 'UPCOMING');
});

test('students are imported from a file after a preview, with YYDDRR roll numbers', async () => {
  const csv = ['Name,Registration Number,Father Name,Mother Name,Contact Number,District,Remarks',
    'Workflow Student A,WF-0001,Workflow Father A,Workflow Mother A,01700000001,Pabna,ignored column',
    'Workflow Student B,WF-0002,Workflow Father B,Workflow Mother B,01700000002,Natore,',
    'Workflow Student C,WF-0003,Workflow Father C,Workflow Mother C,01700000003,Pabna,'].join('\n');
  const form = new FormData();
  form.append('session_id', ctx.session.id);
  form.append('file', new Blob([csv], { type: 'text/csv' }), 'students.csv');
  const pre = await c.admin.request('POST', '/api/students/import', { form });
  assert.equal(pre.status, 201, pre.text);
  assert.equal(pre.body.rows.length, 3);
  assert.ok(pre.body.ignoredColumns.some(x => /remarks/i.test(x)), 'unneeded columns are reported and ignored');
  assert.equal(app.db.get('SELECT COUNT(*) AS n FROM students').n, 0, 'nothing is saved before confirmation');
  const done = await c.admin.post(`/api/students/import/${pre.body.id}/confirm`, { rows: pre.body.rows });
  assert.equal(done.status, 200, done.text);
  const yy = String((ctx.year + 1) % 100).padStart(2, '0');
  assert.deepEqual(done.body.rolls, [`${yy}0101`, `${yy}0102`, `${yy}0103`]);

  const course = (await c.admin.get(`/api/courses/${ctx.course.id}`)).body;
  assert.equal(course.student_count, 3, 'students of a running semester are enrolled in its courses');
  const accounts = await c.admin.post('/api/students/accounts', { session_id: ctx.session.id });
  assert.equal(accounts.status, 200, accounts.text);
  c.students = [];
  for (const [i, a] of accounts.body.entries()) c.students.push(await firstSignIn(a.username, a.temporary_password, `Study-desk-${i + 1}x`));
  ctx.studentIds = done.body.rolls.map(roll => app.db.get('SELECT id FROM students WHERE roll_no = ?', roll).id);
});

test('a published routine creates the classes the teacher and the students see', async () => {
  const cfg = (await c.teacher.get('/api/routine/config')).body;
  const todayName = time.weekdayOf(time.today());
  const day = cfg.days.includes(todayName) ? todayName : cfg.days[0];
  const draft = await c.teacher.post('/api/routine/drafts', { title: 'Class Routine (workflow test)' });
  assert.equal(draft.status, 201, draft.text);
  assert.equal((await c.teacher.put(`/api/routine/versions/${draft.body.id}/semesters`, { semesterIds: [ctx.sem1.id] })).status, 200);
  const period = cfg.periods.find(p => !p.isBreak);
  const slot = await c.teacher.post(`/api/routine/versions/${draft.body.id}/slots`, { offering_id: ctx.course.id, day, period_id: period.id, span: 1, room: cfg.theoryRooms[0], teacher_id: ctx.teacher.id });
  assert.equal(slot.status, 201, slot.text);
  const v = await c.teacher.get(`/api/routine/versions/${draft.body.id}/validate`);
  assert.equal(v.status, 200);
  assert.equal((await c.students[0].get('/api/routine')).body.active, null, 'a saved draft is not public');
  const pub = await c.teacher.post(`/api/routine/versions/${draft.body.id}/publish`, { acknowledgeWarnings: true, effective_from: ctx.start });
  assert.equal(pub.status, 200, pub.text);
  assert.ok((await c.students[0].get('/api/routine')).body.active, 'published routine is visible');

  const from = time.today(); const to = time.addDays(from, 13);
  const mine = (await c.teacher.get(`/api/teacher/classes?from=${from}&to=${to}`)).body;
  assert.ok(mine.length >= 1 && mine.every(x => x.offering_id === ctx.course.id));
  const theirs = (await c.students[0].get(`/api/student/classes?from=${from}&to=${to}`)).body;
  assert.ok(theirs.length >= 1);
  assert.match(theirs[0].student_status.label, /not yet confirmed|Scheduled/, 'students are not told a class is confirmed');
  ctx.future = mine.find(x => x.class_date > from);
});

test('attendance flows into the assessment table, and CT marks reach the student', async () => {
  const today = time.today();
  const off = ctx.course.id;
  assert.equal((await c.teacher.post(`/api/attendance/${off}/start`, { date: today })).status, 200);
  const marks = ['P', 'P', 'A'];
  for (let i = 0; i < 3; i++) {
    const r = await c.teacher.post(`/api/attendance/${off}/mark`, { date: today, student_id: ctx.studentIds[i], status: marks[i] });
    assert.equal(r.status, 200, r.text);
  }
  assert.equal((await c.students[0].post(`/api/attendance/${off}/mark`, { date: today, student_id: ctx.studentIds[0], status: 'A' })).status, 403);

  let table = (await c.teacher.get(`/api/assessment/${off}`)).body;
  const row = i => table.rows.find(r => r.student_id === ctx.studentIds[i]);
  assert.equal(row(0).attendance_percent, 100);
  assert.equal(row(0).attendance_marks, 10, '100% attendance earns 10 marks (syllabus bands)');
  assert.equal(row(2).attendance_marks, 0);

  const put = await c.teacher.put(`/api/assessment/${off}/students/${ctx.studentIds[0]}`, { ct1: 8, ct2: 6, ct3: 9, version: row(0).version });
  assert.equal(put.status, 200, put.text);
  assert.equal(put.body.best_two, 17);
  assert.equal(put.body.total_ca, 27);
  assert.equal(put.body.grade, 'A+', '27 of 30 = 90%');
  table = (await c.teacher.get(`/api/assessment/${off}`)).body;
  assert.equal(row(0).position, 1);

  const mineA = (await c.students[0].get('/api/me/assessment')).body.find(x => x.offering_id === off);
  assert.equal(mineA.total_ca, 27);
  assert.equal(mineA.attendance_marks, 10);
  const note = app.db.get("SELECT * FROM notifications WHERE user_id = (SELECT id FROM users WHERE student_id = ?) AND category = 'ASSESSMENT'", ctx.studentIds[0]);
  assert.ok(note, 'the student is notified about the new marks');
});

test('cancelling and restoring a class date notifies the students and keeps the routine', async () => {
  assert.ok(ctx.future, 'a future class exists');
  const before = app.db.get('SELECT COUNT(*) AS n FROM class_instances WHERE offering_id = ?', ctx.course.id).n;
  const r = await c.teacher.post('/api/classes/cancel', { ids: [ctx.future.id] });
  assert.equal(r.status, 200, r.text);
  const titles = () => app.db.all("SELECT title FROM notifications WHERE user_id = (SELECT id FROM users WHERE student_id = ?) AND category = 'CLASS'", ctx.studentIds[1]).map(x => x.title);
  assert.ok(titles().some(t => /class cancelled/.test(t)));
  assert.equal((await c.teacher.post(`/api/classes/${ctx.future.id}/restore`, {})).status, 200);
  assert.ok(titles().some(t => /class restored/.test(t)));
  assert.equal(app.db.get('SELECT status FROM class_instances WHERE id = ?', ctx.future.id).status, 'SCHEDULED');
  assert.equal(app.db.get('SELECT COUNT(*) AS n FROM class_instances WHERE offering_id = ?', ctx.course.id).n, before, 'other dates are untouched');
});

test("the semester lifecycle moves the students' progress: semester 1 completes, semester 2 starts on its confirmed date", async () => {
  const progressOf = async (client, seq) => {
    const r = await client.get('/api/reports/me');
    assert.equal(r.status, 200, r.text);
    return r.body.progress.find(p => p.seq === seq);
  };
  // Sign-in sessions last 12 hours, so after each jump of the test clock people sign in again.
  const signIn = async (username, password) => { const client = app.client(); await client.login(username, password); return client; };
  const studentName = app.db.get('SELECT username FROM users WHERE student_id = ?', ctx.studentIds[0]).username;
  assert.equal((await progressOf(c.students[0], 1)).status, 'RUNNING', 'My progress shows semester 1 in progress');
  try {
    time.setClock(`${time.addDays(ctx.end, 1)}T06:00:00Z`);
    server('services/academic').lifecycleTick();
    const p1 = await progressOf(await signIn(studentName, 'Study-desk-1x'), 1);
    assert.equal(p1.semester_status, 'COMPLETED');
    assert.equal(p1.status, 'COMPLETED', 'My progress shows semester 1 completed');
    assert.ok(p1.completed_at);
    const s2 = (await (await signIn('admin', 'Chair-office-2468')).get(`/api/semesters/${ctx.sem2.id}`)).body;
    assert.equal(s2.start_date, ctx.next, 'the start date confirmed with the calendar');
    assert.equal(s2.status, 'UPCOMING', 'semester 2 waits for that date');

    time.setClock(`${ctx.next}T06:00:00Z`);
    server('services/academic').lifecycleTick();
    const p2 = await progressOf(await signIn(studentName, 'Study-desk-1x'), 2);
    assert.equal(p2.semester_status, 'RUNNING');
    assert.equal(p2.status, 'RUNNING', 'My progress shows semester 2 in progress');
  } finally {
    time.setClock(null);
  }
});

test('the Admin sees every step in the audit trail, with before and after values', async () => {
  const modules = new Set(app.db.all('SELECT DISTINCT module FROM audit_logs').map(x => x.module));
  for (const m of ['Teacher Directory', 'Academic Calendar', 'Student Information', 'Routines', 'Attendance', 'Regular Assessment', 'Classes', 'Authentication']) {
    assert.ok(modules.has(m), `audit has ${m} (has: ${[...modules].join(', ')})`);
  }
  const published = app.db.get("SELECT * FROM audit_logs WHERE module = 'Routines' AND action = 'PUBLISH' ORDER BY id DESC");
  assert.equal(published.actor_role, 'TEACHER', 'the teacher published the routine');
  const marks = app.db.get("SELECT * FROM audit_logs WHERE module = 'Regular Assessment' AND action = 'UPDATE_MARKS' ORDER BY id DESC");
  assert.equal(marks.actor_role, 'TEACHER');
  assert.deepEqual(JSON.parse(marks.after_json), { ct1: 8, ct2: 6, ct3: 9 });
  const res = await c.admin.get('/api/audit/verify');
  assert.equal(res.body.ok, true);
  const csv = await c.admin.get('/api/audit/export?format=xlsx');
  assert.equal(csv.status, 200, 'audit export works');
});
