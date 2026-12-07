'use strict';
/** Base data every installation needs: the CSE department row and the official master syllabus. */
const path = require('path');
const crypto = require('crypto');
const time = require('./core/time');
const { get, insert } = require('./core/db');

const SYLLABUS_PDF = path.join(__dirname, 'db', 'seed', 'official-syllabus-2017-2018.pdf');

function ensureDepartment() {
  let d = get("SELECT * FROM departments WHERE code = 'CSE'");
  if (!d) {
    insert('departments', { id: crypto.randomUUID(), code: 'CSE', roll_code: '01', name: 'Computer Science and Engineering', official_source_code: 'D01', created_at: time.iso() });
    d = get("SELECT * FROM departments WHERE code = 'CSE'");
  }
  return d;
}

async function ensureBaseData() {
  ensureDepartment();
  const seeded = await require('./services/syllabus').seedOfficial(SYLLABUS_PDF);
  return { syllabusSeeded: !!seeded };
}

module.exports = { ensureDepartment, ensureBaseData, SYLLABUS_PDF };
