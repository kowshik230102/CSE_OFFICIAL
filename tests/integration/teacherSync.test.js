'use strict';
/**
 * Teacher directory: records come only from the official website (synthetic fixture pages here), every
 * addition, change and removal waits for Admin approval, officers are never imported, and a failed sync
 * keeps the existing records. Starts from an empty installation (no demo data).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { prepare, startApp, removeDir, server } = require('../helpers');

const { dir } = prepare({ seed: false });
const fixture = name => fs.readFileSync(path.join(__dirname, '..', 'fixtures', name), 'utf8');
const LIST = fixture('teacher-list.html');
const CHANGED = fixture('teacher-list-changed.html');
const PROFILE_101 = fixture('teacher-profile.html');
const fetcherFor = list => async url => {
  if (/dept_teachers_profile\/101$/.test(url)) return PROFILE_101;
  if (/dept_teachers_profile\//.test(url)) return '<html><body></body></html>';
  return list;
};

let app, sync, adminUser, admin;
const teacherRow = pid => app.db.get('SELECT * FROM teachers WHERE official_profile_id = ?', pid);
const pending = () => app.db.all("SELECT * FROM teacher_sync_changes WHERE status = 'PENDING' ORDER BY official_profile_id");

test.before(async () => {
  app = await startApp();
  sync = server('services/teacherSync');
  // First run: the setup script creates the Admin with a one-time password that must be changed.
  const boot = server('services/users').bootstrapAdmin();
  admin = app.client();
  await admin.login(boot.username, boot.temporaryPassword);
  assert.equal((await admin.post('/api/auth/change-password', { current: boot.temporaryPassword, next: 'Office-test-pass-91' })).status, 200, 'a new password that does not contain the username');
  adminUser = app.db.get("SELECT * FROM users WHERE role = 'ADMIN'");
});
test.after(async () => { await app.stop(); removeDir(dir); });

test('a new installation has no teachers, and a sync only proposes them', async () => {
  assert.equal(app.db.get('SELECT COUNT(*) AS n FROM teachers').n, 0, 'no invented teacher records');
  const r = await sync.runSync({ user: adminUser, fetcher: fetcherFor(LIST) });
  assert.equal(r.status, 'SUCCESS');
  assert.equal(r.fetched, 3);
  assert.deepEqual([r.ADDED, r.MODIFIED, r.REMOVED], [3, 0, 0]);
  assert.equal(app.db.get('SELECT COUNT(*) AS n FROM teachers').n, 0, 'nothing is added before approval');
  assert.deepEqual(pending().map(c => c.official_profile_id), ['101', '102', '103'], 'the officer (901) is never proposed');

  const note = app.db.get("SELECT * FROM notifications WHERE user_id = ? AND title = 'Teacher directory changes need review'", adminUser.id);
  assert.ok(note, 'the Admin is told that changes wait for review');
  const list = await admin.get('/api/teachers/sync/changes');
  assert.equal(list.status, 200);
  assert.equal(list.body.length, 3);
  const dirList = await admin.get('/api/teachers');
  assert.equal(dirList.status, 200);
  assert.equal((Array.isArray(dirList.body) ? dirList.body : dirList.body.teachers).length, 0);
});

test('approved changes enter the directory with the official details; a rejected one stays out', async () => {
  const byPid = Object.fromEntries(pending().map(c => [c.official_profile_id, c.id]));
  assert.equal((await admin.post(`/api/teachers/sync/changes/${byPid['101']}/review`, { approve: true })).status, 200);
  assert.equal((await admin.post(`/api/teachers/sync/changes/${byPid['102']}/review`, { approve: true })).status, 200);
  assert.equal((await admin.post(`/api/teachers/sync/changes/${byPid['103']}/review`, { approve: false, note: 'Checking with the office first' })).status, 200);
  assert.equal((await admin.post(`/api/teachers/sync/changes/${byPid['103']}/review`, { approve: true })).status, 409, 'a reviewed change cannot be reviewed again');

  const one = teacherRow('101');
  assert.equal(one.designation, 'Professor (Chairman)');
  assert.match(one.qualifications, /^Ph\.D\. in Computer Science/, 'the full profile replaces the shortened list text');
  assert.equal(one.office_phone, '+8800000000000');
  assert.equal(one.approved_by, adminUser.id);
  assert.equal(teacherRow('102').email, 'person.two@example.edu');
  assert.equal(teacherRow('103'), undefined, 'rejected');
  assert.equal(teacherRow('901'), undefined, 'officer');

  const again = await sync.runSync({ user: adminUser, fetcher: fetcherFor(LIST) });
  assert.deepEqual([again.ADDED, again.MODIFIED, again.REMOVED], [0, 0, 0], 'an unchanged website proposes nothing, and a rejected change is not proposed again');
  assert.ok(app.db.get("SELECT 1 FROM audit_logs WHERE module = 'Teacher Directory' AND action = 'REJECT_ADDED' AND record_id = '103'"));
});

test('website edits and removals also wait for approval; removed teachers are kept as inactive', async () => {
  const r = await sync.runSync({ user: adminUser, fetcher: fetcherFor(CHANGED) });
  assert.deepEqual([r.ADDED, r.MODIFIED, r.REMOVED], [0, 1, 1]);
  assert.equal(teacherRow('102').designation, 'Assistant Professor', 'unchanged until approved');
  assert.equal(teacherRow('101').is_active, 1, 'still listed until the removal is approved');
  const mod = pending().find(c => c.official_profile_id === '102');
  assert.equal(mod.change_type, 'MODIFIED');
  assert.ok(mod.changed_fields.split(',').includes('designation'));

  const res = await admin.post('/api/teachers/sync/changes/review-many', { ids: pending().map(c => c.id), decision: 'APPROVE' });
  assert.equal(res.status, 200);
  assert.ok(res.body.every(x => x.ok));
  assert.equal(teacherRow('102').designation, 'Associate Professor');
  assert.equal(teacherRow('101').is_active, 0);
  assert.equal(app.db.get('SELECT COUNT(*) AS n FROM teachers').n, 2, 'history is kept: nothing is deleted');
});

test('a failed sync keeps every record and tells the Admin why', async () => {
  const before = JSON.stringify(app.db.all('SELECT * FROM teachers ORDER BY official_profile_id'));
  // This test server has no network access for the sync, like a website outage.
  const r = await admin.post('/api/teachers/sync', {});
  assert.equal(r.status, 502);
  assert.equal(r.body.error.code, 'UPSTREAM_FAILED');
  assert.match(r.body.error.message, /Teacher directory sync failed: .*disabled/);

  await assert.rejects(sync.runSync({ user: adminUser, fetcher: async () => '<html><body><p>Under maintenance</p></body></html>' }), /No teacher profiles were found/);
  assert.equal(JSON.stringify(app.db.all('SELECT * FROM teachers ORDER BY official_profile_id')), before, 'existing records were kept');
  assert.equal(pending().length, 0);
  const runs = app.db.all("SELECT * FROM teacher_sync_runs WHERE status = 'FAILED'");
  assert.equal(runs.length, 2);
  assert.ok(app.db.get("SELECT 1 FROM notifications WHERE user_id = ? AND title = 'Teacher directory sync failed' AND priority = 'CRITICAL'", adminUser.id));
});
