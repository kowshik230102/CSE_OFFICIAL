'use strict';
/**
 * Course resources and their discussion: who is told about new items and replies, and how student contributions
 * are moderated (fictional seeded data: teacher1 teaches CSE 1101 of 2025-2026; students 2601xx belong to
 * 2025-2026 and 2501xx to 2024-2025).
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
const notified = (username, category, title) => !!app.db.get(`SELECT 1 FROM notifications n JOIN users u ON u.id = n.user_id
  WHERE u.username = ? AND n.category = ? AND n.title LIKE ?`, username, category, title);
const PDF = '%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n';

test.before(async () => { app = await startApp(); });
test.after(async () => { await app.stop(); removeDir(dir); });

test('a new resource reaches the course students, and replies notify the people in the discussion', async () => {
  const teacher = await as('teacher1');
  const student = await as('260101');
  const cse1101 = running('CSE 1101', '2025-2026');
  const form = new FormData();
  form.append('title', 'Week 2 reading list');
  form.append('category', 'LECTURE_NOTE');
  form.append('description', 'Chapters 3 and 4 of the course textbook.');
  const made = await teacher.request('POST', `/api/courses/${cse1101.id}/resources`, { form });
  assert.equal(made.status, 201, made.text);
  assert.ok(notified('260101', 'RESOURCES', 'New %: CSE 1101'), 'students of the course are told');
  assert.ok(!notified('250101', 'RESOURCES', 'New %: CSE 1101'), 'students of another session are not');

  const asked = await student.post(`/api/resources/${made.body.id}/replies`, { body: 'Is chapter 4 needed for CT 2?' });
  assert.equal(asked.status, 201, asked.text);
  assert.ok(notified('teacher1', 'DISCUSSION', 'Reply on CSE 1101: Week 2 reading list'), 'the teacher is told about the question');
  const question = asked.body.find(r => r.body === 'Is chapter 4 needed for CT 2?');
  const answer = await teacher.post(`/api/resources/${made.body.id}/replies`, { body: 'Yes, sections 4.1 to 4.3.', parent_id: question.id });
  assert.equal(answer.status, 201, answer.text);
  assert.ok(notified('260101', 'DISCUSSION', 'Reply on CSE 1101: Week 2 reading list'), 'the student is told about the answer');
  const thread = (await student.get(`/api/resources/${made.body.id}/replies`)).body;
  assert.equal(thread.length, 1);
  assert.equal(thread[0].children[0].body, 'Yes, sections 4.1 to 4.3.', 'the answer is threaded under the question');

  const outsider = await as('250101');
  assert.ok([403, 404].includes((await outsider.get(`/api/resources/${made.body.id}/replies`)).status), 'another session cannot read the discussion');
  assert.ok([403, 404].includes((await outsider.post(`/api/resources/${made.body.id}/replies`, { body: 'Hello' })).status), 'or write in it');
});

test('a student contribution waits for the teacher, and the class sees it only after approval', async () => {
  const teacher = await as('teacher1');
  const author = await as('260102');
  const classmate = await as('260101');
  const cse1101 = running('CSE 1101', '2025-2026');
  const form = new FormData();
  form.append('title', 'My CT 1 revision notes');
  form.append('file', new Blob([PDF]), 'revision.pdf');
  const sent = await author.request('POST', `/api/courses/${cse1101.id}/resources`, { form });
  assert.equal(sent.status, 201, sent.text);
  assert.equal(sent.body.moderation_status, 'PENDING');
  assert.ok(notified('teacher1', 'RESOURCES', 'Student contribution to review: CSE 1101'));
  const seen = async c => (await c.get(`/api/courses/${cse1101.id}/resources`)).body.contributions.map(r => r.id);
  assert.ok(!(await seen(classmate)).includes(sent.body.id), 'classmates do not see it yet');
  assert.ok((await seen(author)).includes(sent.body.id), 'the author sees it, waiting for review');
  assert.equal((await classmate.post(`/api/resources/${sent.body.id}/moderate`, { approve: true })).status, 403, 'students cannot approve');
  const ok = await teacher.post(`/api/resources/${sent.body.id}/moderate`, { approve: true });
  assert.equal(ok.status, 200, ok.text);
  assert.ok(notified('260102', 'RESOURCES', 'Your contribution was approved%'));
  assert.ok((await seen(classmate)).includes(sent.body.id), 'approved contributions are shown to the class');
});
