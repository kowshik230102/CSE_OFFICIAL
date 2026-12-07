'use strict';
process.env.NODE_ENV = 'test';
process.env.SKIP_ENV_FILE = '1';

const test = require('node:test');
const assert = require('node:assert/strict');
const audit = require('../../server/core/audit');
const auth = require('../../server/core/auth');
const { ROLES, PERMISSIONS, can, permissionsFor } = require('../../server/core/permissions');

test('audit entries never keep passwords, tokens or other secrets', () => {
  const r = audit.redact({
    username: 'teacher1', password: 'x1', newPassword: 'x2', password_hash: 'h', token: 't', csrf_token: 'c',
    nested: { refresh_token: 'r', authorization: 'Bearer z', keep: 'ok', list: [{ secret: 's', name: 'n' }] },
  });
  assert.equal(r.username, 'teacher1');
  for (const k of ['password', 'newPassword', 'password_hash', 'token', 'csrf_token']) assert.equal(r[k], '[REDACTED]', k);
  assert.equal(r.nested.refresh_token, '[REDACTED]');
  assert.equal(r.nested.authorization, '[REDACTED]');
  assert.equal(r.nested.keep, 'ok');
  assert.deepEqual(r.nested.list, [{ secret: '[REDACTED]', name: 'n' }]);
  assert.equal(audit.redact('x'.repeat(5000)).length, 4001, 'very long values are shortened');
});

test('audit diff keeps only the changed fields', () => {
  const d = audit.diff({ name: 'A', phone: '1', district: 'Pabna' }, { name: 'A', phone: '2', district: 'Pabna' });
  assert.deepEqual(d, { before: { phone: '1' }, after: { phone: '2' }, changed: ['phone'] });
  assert.deepEqual(audit.diff({ a: null }, { a: undefined }).changed, [], 'null and missing are the same');
});

test('password policy', () => {
  assert.deepEqual(auth.passwordProblems('Abcdefg1', 'teacher1'), []);
  assert.ok(auth.passwordProblems('short1', 'u').includes('be at least 8 characters long'));
  assert.ok(auth.passwordProblems('onlyletters', 'u').includes('contain both letters and digits'));
  assert.ok(auth.passwordProblems('12345678', 'u').includes('contain both letters and digits'));
  assert.ok(auth.passwordProblems('xx230101yy', '230101').includes('not contain the username'));
  assert.throws(() => auth.assertPasswordPolicy('weak', 'u'), e => e.status === 400 && e.message === 'Password must be at least 8 characters long and contain both letters and digits.');
  assert.throws(() => auth.assertPasswordPolicy('Teacher1pass', 'teacher1'), e => e.message === 'Password must not contain the username.');
});

test('temporary passwords satisfy the password policy and are not repeated', () => {
  const seen = new Set();
  for (let i = 0; i < 200; i++) {
    const p = auth.temporaryPassword();
    assert.match(p, /^[A-Za-z0-9]{4}-[A-Za-z0-9]{5}$/);
    assert.deepEqual(auth.passwordProblems(p, 'someone'), [], p);
    seen.add(p);
  }
  assert.equal(seen.size, 200);
});

test('passwords are stored as bcrypt hashes', () => {
  const h = auth.hashPassword('Abcdefg1');
  assert.match(h, /^\$2[aby]\$/);
  assert.ok(!h.includes('Abcdefg1'));
  assert.equal(auth.verifyPassword('Abcdefg1', h), true);
  assert.equal(auth.verifyPassword('Abcdefg2', h), false);
  assert.equal(auth.verifyPassword('Abcdefg1', 'not-a-hash'), false);
});

test('cookie parsing', () => {
  assert.deepEqual(auth.parseCookies('sid=abc; csrf=a%2Bb; broken'), { sid: 'abc', csrf: 'a+b' });
  assert.deepEqual(auth.parseCookies(undefined), {});
});

test('permission matrix', () => {
  for (const [key, p] of Object.entries(PERMISSIONS)) {
    assert.ok(p.roles.length > 0, key);
    for (const r of p.roles) assert.ok(ROLES.includes(r), `${key}: unknown role ${r}`);
  }
  // Teacher information comes only from the official website: there is no permission to edit it, not even for Admin.
  assert.deepEqual(Object.keys(PERMISSIONS).filter(k => k.startsWith('teachers.')).sort(), ['teachers.review', 'teachers.view']);
  for (const k of ['users.manage', 'settings.manage', 'audit.view', 'backup.manage', 'teachers.review', 'calendar.confirm', 'feedback.review']) {
    assert.deepEqual(PERMISSIONS[k].roles, ['ADMIN'], `${k} is Admin only`);
  }
  const student = { role: 'STUDENT' };
  assert.equal(can(student, 'students.view'), false);
  assert.equal(can(student, 'attendance.take'), false);
  assert.equal(can(student, 'reports.own'), true);
  assert.equal(can({ role: 'STAFF' }, 'attendance.take'), false);
  assert.equal(can({ role: 'TEACHER' }, 'users.manage'), false);
  assert.equal(can(null, 'sessions.view'), false);
  assert.throws(() => can(student, 'no.such.permission'));
  assert.ok(permissionsFor('ADMIN').length > permissionsFor('STUDENT').length);
});
