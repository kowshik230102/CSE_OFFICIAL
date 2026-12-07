'use strict';
process.env.NODE_ENV = 'test';
process.env.SKIP_ENV_FILE = '1';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const sync = require('../../server/services/teacherSync');

const fixture = name => fs.readFileSync(path.join(__dirname, '..', 'fixtures', name), 'utf8');
const BASE = 'https://pust.ac.bd/academic/departments/dept_teachers/D01';

test('reads CSE faculty members and ignores the Officers section', () => {
  const list = sync.parseTeacherList(fixture('teacher-list.html'), BASE);
  assert.deepEqual(list.map(t => t.official_profile_id), ['101', '102', '103']);
  assert.ok(!list.some(t => /officer/i.test(`${t.name} ${t.designation}`)), 'officers are never imported');
});

test('keeps the official details of each card', () => {
  const [one, two, three] = sync.parseTeacherList(fixture('teacher-list.html'), BASE);
  assert.equal(one.name, 'Dr. Fixture Person One');
  assert.equal(one.designation, 'Professor (Chairman)', 'the chairman card marks the professor card');
  assert.equal(one.email, 'person.one@example.edu');
  assert.equal(one.publication_count, 12);
  assert.equal(one.qualifications, 'Ph.D. (Fixture University)', 'list-page "..." truncation is removed');
  assert.equal(one.research_areas, 'Machine Learning, Computer Networks');
  assert.equal(one.photo_url, 'https://pust.ac.bd/images/teachers/fixture-101.jpg');
  assert.equal(one.profile_url, 'https://pust.ac.bd/academic/departments/dept_teachers/dept_teachers_profile/101');
  assert.equal(one.truncated, true);

  assert.equal(two.email, 'person.two@example.edu', 'e-mail addresses are lower-cased');
  assert.equal(two.profile_url, 'https://pust.ac.bd/academic/departments/dept_teachers/dept_teachers_profile/102', 'relative links become absolute');

  assert.equal(three.designation, 'Lecturer (Contractual)');
  assert.equal(three.email, null, 'missing values stay empty');
  assert.equal(three.publication_count, null);
});

test('an empty or changed page layout yields no teachers (existing records are then kept)', () => {
  assert.deepEqual(sync.parseTeacherList('<html><body><p>Maintenance</p></body></html>', BASE), []);
});

test('reads the full profile page', () => {
  const p = sync.parseProfile(fixture('teacher-profile.html'));
  assert.equal(p.name, 'Dr. Fixture Person One');
  assert.equal(p.designation, 'Professor');
  assert.match(p.qualifications, /^Ph\.D\. in Computer Science/);
  assert.equal(p.email, 'person.one@example.edu');
  assert.equal(p.office_phone, '+8800000000000');
  assert.equal(p.publication_count, 12);
  assert.equal(p.research_areas, 'Machine Learning; Computer Networks');
});

test('reads the department list', () => {
  const html = '<a href="https://pust.ac.bd/academic/departments/dept_teachers/D01">Computer Science and Engineering</a>'
    + '<a href="https://pust.ac.bd/academic/departments/dept_teachers/D07">Mathematics</a>'
    + '<a href="https://pust.ac.bd/academic/departments/dept_teachers/D07">Mathematics</a>';
  assert.deepEqual(sync.parseDepartments(html), [{ code: 'D01', name: 'Computer Science and Engineering' }, { code: 'D07', name: 'Mathematics' }]);
});

test('the change fingerprint ignores field order and empty strings', () => {
  const a = { name: 'X', designation: 'Lecturer', email: '' };
  const b = { designation: 'Lecturer', name: 'X', email: null };
  assert.equal(sync.hashOf(a), sync.hashOf(b));
  assert.notEqual(sync.hashOf(a), sync.hashOf({ ...a, designation: 'Professor' }));
});
