'use strict';
/**
 * Student information: roll generation (YYDDRR, fixed after assignment), manual entry and
 * updates with field-level audit, global search with filters, imports (Excel/CSV/PDF/Word/OCR)
 * through an editable preview that must be confirmed, correction requests, and student login
 * provisioning with one-time temporary passwords.
 */
const crypto = require('crypto');
const time = require('../core/time');
const { db, all, get, run, insert } = require('../core/db');
const settings = require('../core/settings');
const audit = require('../core/audit');
const auth = require('../core/auth');
const files = require('../core/files');
const { notify, audience } = require('../core/notify');
const { badRequest, notFound, conflict, forbidden, staleVersion } = require('../core/errors');
const calc = require('./calc');
const importers = require('./importers');

const FIELDS = ['registration_no', 'name', 'father_name', 'mother_name', 'contact_no', 'father_contact_no', 'mother_contact_no', 'present_address', 'permanent_address', 'district'];
const LABELS = {
  roll_no: 'Roll', registration_no: 'Registration Number', name: 'Name', father_name: 'Father Name', mother_name: 'Mother Name',
  contact_no: 'Contact Number', father_contact_no: 'Father Contact Number', mother_contact_no: 'Mother Contact Number',
  present_address: 'Present Address', permanent_address: 'Permanent Address', district: 'District',
};
const PHONE_FIELDS = ['contact_no', 'father_contact_no', 'mother_contact_no'];

function deptCode() { return settings.get('roll').departmentCode; }
function serialDigits() { return settings.get('roll').serialDigits; }

function session(id) {
  const s = get('SELECT * FROM academic_sessions WHERE id = ?', id);
  if (!s) throw notFound('Academic session');
  return s;
}

const SELECT = `SELECT s.*, a.name AS session_name, a.start_year, se.name AS current_semester, COALESCE(se.year_no, 1) AS year_no,
  COALESCE(se.term_no, 1) AS term_no, se.status AS current_semester_status, u.id AS user_id, u.status AS account_status
  FROM students s JOIN academic_sessions a ON a.id = s.session_id LEFT JOIN semesters se ON se.id = s.current_semester_id
  LEFT JOIN users u ON u.student_id = s.id`;

function getStudent(id) {
  const s = get(`${SELECT} WHERE s.id = ?`, id);
  if (!s) throw notFound('Student');
  return s;
}

function nextSerial(sessionId) {
  return (get('SELECT MAX(serial_no) AS m FROM students WHERE session_id = ?', sessionId).m || 0) + 1;
}

function previewRoll(sessionId) {
  const s = session(sessionId);
  const serial = nextSerial(sessionId);
  return { roll_no: calc.rollNumber(s.roll_year, deptCode(), serial, serialDigits()), serial_no: serial, roll_year: s.roll_year, department_code: deptCode() };
}

function clean(data) {
  const out = {};
  for (const f of FIELDS) {
    if (!(f in data)) continue;
    let v = data[f] === null || data[f] === undefined ? null : String(data[f]).replace(/\s+/g, ' ').trim();
    if (v === '') v = null;
    if (v && PHONE_FIELDS.includes(f)) v = v.replace(/[^\d+\-\s]/g, '').replace(/\s+/g, '');
    out[f] = v;
  }
  return out;
}

function fieldProblems(r) {
  const p = {};
  if (!r.name) p.name = 'Name is required.';
  if (!r.registration_no) p.registration_no = 'Registration number is required.';
  else if (!/^[A-Za-z0-9\-/]{3,30}$/.test(r.registration_no)) p.registration_no = 'Registration number may contain only letters, digits, - and /.';
  for (const f of PHONE_FIELDS) if (r[f] && !/^\+?[\d-]{6,20}$/.test(r[f])) p[f] = 'Enter a valid phone number.';
  return p;
}

/** Validate an explicit roll for a session; returns the serial. */
function rollSerial(s, roll) {
  const parsed = calc.parseRoll(roll, serialDigits());
  if (!parsed) throw badRequest(`Roll ${roll} is not in the YYDDRR format.`);
  if (parsed.rollYear !== s.roll_year || parsed.deptCode !== deptCode()) throw badRequest(`Roll ${roll} does not belong to session ${s.name} (expected ${s.roll_year}${deptCode()}xx).`);
  if (parsed.serial < 1) throw badRequest('Roll serial must start from 01.');
  return parsed.serial;
}

function create(data, user, { silent = false } = {}) {
  const s = session(data.session_id);
  const row = clean(data);
  const problems = fieldProblems(row);
  if (Object.keys(problems).length) throw badRequest('Please correct the highlighted fields.', { fields: problems });
  let serial;
  if (data.roll_no) serial = rollSerial(s, String(data.roll_no).trim());
  else serial = nextSerial(s.id);
  const roll = calc.rollNumber(s.roll_year, deptCode(), serial, serialDigits());
  if (get('SELECT 1 FROM students WHERE roll_no = ?', roll)) throw conflict(`Roll ${roll} is already assigned.`);
  if (get('SELECT 1 FROM students WHERE registration_no = ?', row.registration_no)) throw conflict(`Registration number ${row.registration_no} already exists.`);
  const id = crypto.randomUUID(); const nowIso = time.iso();
  insert('students', { id, department_id: s.department_id, session_id: s.id, roll_no: roll, serial_no: serial, ...row, status: 'ACTIVE',
    created_by: user ? user.id : null, created_at: nowIso, updated_at: nowIso });
  if (!silent) {
    audit.record({ actor: user, module: 'Student Information', action: 'CREATE', recordType: 'student', recordId: id, recordLabel: `Roll ${roll}`,
      summary: `Added student ${row.name} (roll ${roll}, session ${s.name})`, after: { roll_no: roll, ...row } });
  }
  require('./academic').onStudentAdded(id);
  return getStudent(id);
}

function update(id, data, user) {
  const cur = getStudent(id);
  if ('roll_no' in data && data.roll_no !== cur.roll_no) throw badRequest('Roll numbers are fixed after assignment and cannot be changed.');
  const changes = clean(data);
  const merged = { ...cur, ...changes };
  const problems = fieldProblems(merged);
  if (Object.keys(problems).length) throw badRequest('Please correct the highlighted fields.', { fields: problems });
  if (changes.registration_no && changes.registration_no !== cur.registration_no && get('SELECT 1 FROM students WHERE registration_no = ? AND id <> ?', changes.registration_no, id)) {
    throw conflict(`Registration number ${changes.registration_no} already exists.`);
  }
  const d = audit.diff(Object.fromEntries(FIELDS.map(f => [f, cur[f]])), { ...Object.fromEntries(FIELDS.map(f => [f, cur[f]])), ...changes });
  if (!d.changed.length) return cur;
  const r = run(`UPDATE students SET ${d.changed.map(f => `${f} = @${f}`).join(', ')}, updated_at = @now, version = version + 1 WHERE id = @id AND version = @version`,
    { ...Object.fromEntries(d.changed.map(f => [f, changes[f]])), now: time.iso(), id, version: data.version ?? cur.version });
  if (!r.changes) throw staleVersion();
  audit.record({ actor: user, module: 'Student Information', action: 'UPDATE', recordType: 'student', recordId: id, recordLabel: `Roll ${cur.roll_no}`,
    summary: `Updated ${d.changed.map(f => LABELS[f]).join(', ')}`, before: d.before, after: d.after });
  if (changes.name && cur.user_id) run('UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?', changes.name, time.iso(), cur.user_id);
  return getStudent(id);
}

function setStatus(id, status, user) {
  const cur = getStudent(id);
  if (!['ACTIVE', 'INACTIVE', 'GRADUATED'].includes(status)) throw badRequest('Invalid status.');
  run('UPDATE students SET status = ?, updated_at = ?, version = version + 1 WHERE id = ?', status, time.iso(), id);
  if (cur.user_id && status !== 'ACTIVE') run("UPDATE users SET status = 'SUSPENDED', updated_at = ? WHERE id = ?", time.iso(), cur.user_id);
  audit.record({ actor: user, module: 'Student Information', action: 'STATUS_CHANGE', recordType: 'student', recordId: id, recordLabel: `Roll ${cur.roll_no}`,
    summary: `Student status ${cur.status} → ${status}`, before: { status: cur.status }, after: { status } });
  return getStudent(id);
}

/** Hard delete is allowed only for records entered by mistake (no academic history). */
function remove(id, user) {
  const cur = getStudent(id);
  const used = get(`SELECT (SELECT COUNT(*) FROM attendance_records WHERE student_id = @id) + (SELECT COUNT(*) FROM assessment_marks WHERE student_id = @id AND (ct1 IS NOT NULL OR ct2 IS NOT NULL OR ct3 IS NOT NULL)) AS n`, { id }).n;
  if (used) throw conflict('This student already has attendance or assessment records. Set the status to Inactive instead of deleting.');
  db().transaction(() => {
    if (cur.user_id) {
      run('DELETE FROM auth_sessions WHERE user_id = ?', cur.user_id);
      run('UPDATE users SET student_id = NULL, status = ?, updated_at = ? WHERE id = ?', 'SUSPENDED', time.iso(), cur.user_id);
    }
    for (const t of ['assessment_marks', 'enrollments', 'student_semester_progress', 'correction_requests']) run(`DELETE FROM ${t} WHERE student_id = ?`, id);
    run('DELETE FROM students WHERE id = ?', id);
  })();
  audit.record({ actor: user, module: 'Student Information', action: 'DELETE', recordType: 'student', recordId: id, recordLabel: `Roll ${cur.roll_no}`,
    summary: `Deleted student record ${cur.name} (roll ${cur.roll_no}) entered by mistake`, before: Object.fromEntries(['roll_no', ...FIELDS].map(f => [f, cur[f]])) });
  return { ok: true };
}

// ------------------------------------------------------------------ search
function search(f = {}) {
  const where = []; const p = {};
  if (f.q) {
    const q = String(f.q).trim().replace(/[\\%_]/g, m => '\\' + m);
    where.push("(s.roll_no LIKE @q ESCAPE '\\' OR s.name LIKE @q ESCAPE '\\' OR s.registration_no LIKE @q ESCAPE '\\')");
    p.q = `%${q}%`;
  }
  if (f.session_id) { where.push('s.session_id = @session'); p.session = f.session_id; }
  if (f.year) { where.push('COALESCE(se.year_no, 1) = @year'); p.year = Number(f.year); }
  if (f.term) { where.push('COALESCE(se.term_no, 1) = @term'); p.term = Number(f.term); }
  if (f.district) { where.push('s.district = @district COLLATE NOCASE'); p.district = f.district; }
  if (f.status) { where.push('s.status = @status'); p.status = f.status; }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = get(`SELECT COUNT(*) AS n FROM students s LEFT JOIN semesters se ON se.id = s.current_semester_id ${w}`, p).n;
  const pageSize = Math.min(Number(f.pageSize) || 50, 5000);
  const page = Math.max(Number(f.page) || 1, 1);
  const rows = all(`${SELECT} ${w} ORDER BY a.start_year DESC, s.serial_no LIMIT @limit OFFSET @offset`, { ...p, limit: pageSize, offset: (page - 1) * pageSize });
  return { total, page, pageSize, rows };
}

function districts() {
  return all("SELECT DISTINCT district FROM students WHERE district IS NOT NULL AND district <> '' ORDER BY district COLLATE NOCASE").map(r => r.district);
}

function history(id) {
  return {
    progress: all(`SELECT p.*, se.name AS semester_name, se.seq, se.start_date, se.end_date FROM student_semester_progress p JOIN semesters se ON se.id = p.semester_id
                   WHERE p.student_id = ? ORDER BY se.seq`, id),
    enrollments: all(`SELECT e.*, o.course_code, o.title, o.credit, se.name AS semester_name, se.seq FROM enrollments e JOIN course_offerings o ON o.id = e.offering_id
                      JOIN semesters se ON se.id = o.semester_id WHERE e.student_id = ? ORDER BY se.seq, o.sort_order`, id),
  };
}

// ------------------------------------------------------------------ import
const ALIASES = {
  roll_no: ['roll', 'rollno', 'rollnumber', 'id', 'idno', 'studentid', 'idrollno', 'classroll', 'idroll'],
  registration_no: ['reg', 'regno', 'registration', 'registrationno', 'registrationnumber', 'regnumber'],
  name: ['name', 'studentname', 'studentsname', 'nameofstudent', 'nameofthestudent', 'fullname'],
  father_name: ['fathername', 'fathersname', 'nameoffather', 'father'],
  mother_name: ['mothername', 'mothersname', 'nameofmother', 'mother'],
  contact_no: ['contact', 'contactno', 'contactnumber', 'mobile', 'mobileno', 'mobilenumber', 'phone', 'phoneno', 'studentcontact', 'studentmobile', 'studentcontactno', 'cell'],
  father_contact_no: ['fathercontact', 'fathercontactno', 'fathercontactnumber', 'fathersmobile', 'fathermobile', 'fatherphone', 'fathersphone', 'fathersmobileno', 'fatherscontact', 'fatherscontactno', 'fathermobileno'],
  mother_contact_no: ['mothercontact', 'mothercontactno', 'mothercontactnumber', 'mothersmobile', 'mothermobile', 'motherphone', 'mothersphone', 'mothersmobileno', 'motherscontact', 'motherscontactno', 'mothermobileno'],
  present_address: ['presentaddress', 'currentaddress', 'address', 'mailingaddress'],
  permanent_address: ['permanentaddress', 'homeaddress', 'permanent'],
  district: ['district', 'homedistrict', 'dist'],
};

/** Turn document text into rows: tab / '|' / 2+ space separated columns. */
function textToRows(text) {
  return String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
    if (l.includes('\t')) return l.split('\t').map(c => c.trim());
    if (l.includes('|')) return l.split('|').map(c => c.trim()).filter((c, i, a) => !(c === '' && (i === 0 || i === a.length - 1)));
    return l.split(/\s{2,}/).map(c => c.trim());
  });
}

async function docxRows(buffer) {
  const mammoth = require('mammoth');
  const { value: html } = await mammoth.convertToHtml({ buffer });
  const rows = [];
  for (const tr of html.match(/<tr[\s\S]*?<\/tr>/g) || []) {
    const cells = (tr.match(/<t[dh][\s\S]*?<\/t[dh]>/g) || []).map(c => c.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim());
    rows.push(cells);
  }
  return rows;
}

async function pdfRows(buffer) {
  const { PDFParse } = require('pdf-parse');
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    if (typeof parser.getTable === 'function') {
      try {
        const t = await parser.getTable();
        const rows = [];
        for (const page of t.pages || []) for (const table of page.tables || []) for (const r of table) rows.push(r.map(c => String(c ?? '').replace(/\s+/g, ' ').trim()));
        if (rows.length > 1) return rows;
      } catch { /* fall back to text */ }
    }
    const r = await parser.getText();
    return textToRows(r.pages.map(p => p.text).join('\n'));
  } finally { await parser.destroy(); }
}

async function rowsFromFile(file, ext) {
  if (['xlsx', 'csv'].includes(ext)) return { rows: await importers.readRows(file.buffer, ext), method: ext.toUpperCase() };
  if (ext === 'docx') {
    const rows = await docxRows(file.buffer);
    if (rows.length > 1) return { rows, method: 'WORD_TABLE' };
    return { rows: textToRows((await importers.extractText(file.buffer, ext)).text), method: 'WORD_TEXT' };
  }
  if (ext === 'pdf') return { rows: await pdfRows(file.buffer), method: 'PDF' };
  if (ext === 'doc') return { rows: textToRows((await importers.extractText(file.buffer, ext)).text), method: 'WORD_TEXT' };
  if (['png', 'jpg', 'jpeg'].includes(ext)) return { rows: textToRows((await importers.extractText(file.buffer, ext)).text), method: 'OCR' };
  throw badRequest(`Unsupported file type .${ext}. Use Excel (.xlsx), CSV, PDF, Word (.docx/.doc) or an image (.png/.jpg).`);
}

/** Validate preview rows against the session and existing records. Pure w.r.t. writes. */
function validateRows(s, rows, { updateExisting = false } = {}) {
  const seenReg = new Map(); const seenRoll = new Map();
  const out = rows.map((r, i) => {
    const row = { ...r, line: r.line ?? i + 1, issues: [], errors: {} };
    if (row.include === false) { row.state = 'EXCLUDED'; return row; }
    Object.assign(row, clean(row));
    if (row.roll_no) row.roll_no = String(row.roll_no).replace(/\.0$/, '').trim();
    const probs = fieldProblems(row);
    Object.assign(row.errors, probs);
    let rollRecord = null;
    if (row.roll_no) {
      try { rollSerial(s, row.roll_no); rollRecord = get('SELECT * FROM students WHERE roll_no = ?', row.roll_no); } catch (e) { row.errors.roll_no = e.message; }
    }
    const regRecord = row.registration_no ? get('SELECT * FROM students WHERE registration_no = ?', row.registration_no) : null;
    if (row.registration_no) {
      if (seenReg.has(row.registration_no)) row.errors.registration_no = `Duplicate registration number (also on line ${seenReg.get(row.registration_no)}).`;
      else seenReg.set(row.registration_no, row.line);
    }
    if (row.roll_no) {
      if (seenRoll.has(row.roll_no)) row.errors.roll_no = `Duplicate roll (also on line ${seenRoll.get(row.roll_no)}).`;
      else seenRoll.set(row.roll_no, row.line);
    }
    const sameStudent = (rollRecord && regRecord && rollRecord.id === regRecord.id)
      || (!row.roll_no && regRecord && regRecord.session_id === s.id);
    if (sameStudent) {
      const match = rollRecord || regRecord;
      row.existing_id = match.id; row.matched_roll = match.roll_no; row.state = updateExisting ? 'UPDATE' : 'EXISTS';
      const how = rollRecord ? 'same roll and registration' : `registration number matches roll ${match.roll_no}`;
      row.issues.push(updateExisting ? `Matches an existing student (${how}); changed fields will be updated.` : `Already exists (${how}); will be skipped.`);
    } else if (rollRecord || regRecord) {
      if (rollRecord) row.errors.roll_no = row.errors.roll_no || `Roll ${row.roll_no} belongs to ${rollRecord.name} with a different registration number.`;
      if (regRecord) row.errors.registration_no = row.errors.registration_no || `Registration ${row.registration_no} belongs to roll ${regRecord.roll_no} (${regRecord.name}).`;
    }
    if (Object.keys(row.errors).length) row.state = 'ERROR';
    else if (!row.state) row.state = 'NEW';
    if (!row.roll_no && row.state === 'NEW') row.issues.push('Roll will be generated automatically.');
    return row;
  });
  const summary = {
    total: out.length, new: out.filter(r => r.state === 'NEW').length, update: out.filter(r => r.state === 'UPDATE').length,
    exists: out.filter(r => r.state === 'EXISTS').length, errors: out.filter(r => r.state === 'ERROR').length, excluded: out.filter(r => r.state === 'EXCLUDED').length,
  };
  return { rows: out, summary };
}

async function importPreview(sessionId, file, user) {
  const s = session(sessionId);
  const ext = (String(file.originalname || '').split('.').pop() || '').toLowerCase();
  const allowed = ['xlsx', 'csv', 'pdf', 'docx', 'doc', 'png', 'jpg', 'jpeg'];
  if (!allowed.includes(ext)) throw badRequest(`Unsupported file type .${ext}. Use Excel (.xlsx), CSV, PDF, Word (.docx/.doc) or an image (.png/.jpg).`);
  const stored = await files.save(file, { purpose: 'STUDENT_IMPORT', allowed, userId: user.id });
  let extracted;
  try { extracted = await rowsFromFile(file, ext); } catch (e) {
    notify(audience.admins(), { category: 'SYSTEM', title: 'Student import failed', body: `${stored.original_name}: ${e.message}`, link: '/students/import', dedupeKey: `impfail:${stored.id}` });
    throw badRequest(`The file could not be read: ${e.message}`);
  }
  const m = importers.mapColumns(extracted.rows, ALIASES, { requiredAny: ['name'] });
  if (!m || (m.map.registration_no === undefined && m.map.roll_no === undefined)) {
    throw badRequest('No student table was recognised. The file needs a header row with at least Name and Registration Number (or Roll) columns.', { method: extracted.method });
  }
  const rows = extracted.rows.slice(m.headerRow + 1)
    .filter(r => r.some(c => String(c || '').trim()))
    .map((r, i) => {
      const o = { line: m.headerRow + 2 + i };
      for (const [field, idx] of Object.entries(m.map)) o[field] = r[idx] !== undefined ? String(r[idx]).trim() : null;
      return o;
    })
    .filter(r => r.name || r.registration_no || r.roll_no);
  const v = validateRows(s, rows);
  const id = crypto.randomUUID();
  insert('student_imports', { id, session_id: s.id, file_id: stored.id, source_type: extracted.method, status: 'PREVIEW', rows_json: JSON.stringify(v.rows),
    issues_json: JSON.stringify({ ignoredColumns: m.ignored }), summary_json: JSON.stringify(v.summary), created_by: user.id, created_at: time.iso() });
  if (v.summary.errors) {
    notify(audience.admins(), { category: 'SYSTEM', title: 'Student import needs corrections', body: `${stored.original_name}: ${v.summary.errors} row(s) with errors in the preview.`, link: `/students/import/${id}`, dedupeKey: `imperr:${id}` });
  }
  return { id, session: { id: s.id, name: s.name, roll_year: s.roll_year }, method: extracted.method, columns: Object.keys(m.map), ignoredColumns: m.ignored,
    rows: v.rows, summary: v.summary, nextRoll: previewRoll(s.id).roll_no, ocrWarning: extracted.method === 'OCR' ? 'Text was read by OCR. Check every value carefully before confirming.' : null };
}

function getImport(id) {
  const imp = get('SELECT * FROM student_imports WHERE id = ?', id);
  if (!imp) throw notFound('Import');
  return { ...imp, rows: JSON.parse(imp.rows_json), summary: JSON.parse(imp.summary_json || '{}'), issues: JSON.parse(imp.issues_json || '{}') };
}

function revalidate(id, rows, opts) {
  const imp = getImport(id);
  if (imp.status !== 'PREVIEW') throw conflict('This import has already been processed.');
  return validateRows(session(imp.session_id), rows, opts);
}

/** Save the (edited) preview. All included rows must be valid; nothing is saved otherwise. */
function importConfirm(id, rows, { updateExisting = false } = {}, user) {
  const imp = getImport(id);
  if (imp.status !== 'PREVIEW') throw conflict('This import has already been processed.');
  const s = session(imp.session_id);
  const v = validateRows(s, rows, { updateExisting });
  if (v.summary.errors) throw badRequest(`${v.summary.errors} row(s) still have errors. Correct or exclude them before confirming.`, { rows: v.rows, summary: v.summary });
  const created = []; const updated = [];
  db().transaction(() => {
    const explicit = v.rows.filter(r => r.state === 'NEW' && r.roll_no);
    const generated = v.rows.filter(r => r.state === 'NEW' && !r.roll_no);
    for (const r of explicit) created.push(create({ ...r, session_id: s.id }, user, { silent: true }));
    for (const r of generated) created.push(create({ ...r, roll_no: undefined, session_id: s.id }, user, { silent: true }));
    for (const r of v.rows.filter(x => x.state === 'UPDATE')) {
      const cur = getStudent(r.existing_id);
      const changes = Object.fromEntries(FIELDS.filter(f => r[f] && r[f] !== cur[f]).map(f => [f, r[f]]));
      if (Object.keys(changes).length) updated.push(update(r.existing_id, { ...changes, version: cur.version }, user));
    }
    run("UPDATE student_imports SET status = 'CONFIRMED', rows_json = ?, summary_json = ?, confirmed_by = ?, confirmed_at = ? WHERE id = ?",
      JSON.stringify(v.rows), JSON.stringify({ ...v.summary, created: created.length, updated: updated.length }), user.id, time.iso(), id);
  })();
  audit.record({ actor: user, module: 'Student Information', action: 'IMPORT', recordType: 'student_import', recordId: id, recordLabel: `Session ${s.name}`,
    summary: `Imported ${created.length} new student(s), updated ${updated.length}, skipped ${v.summary.exists + v.summary.excluded}`,
    after: { created: created.map(c => c.roll_no), updated: updated.map(u => u.roll_no) } });
  return { created: created.length, updated: updated.length, skipped: v.summary.exists + v.summary.excluded, rolls: created.map(c => c.roll_no) };
}

function cancelImport(id, user) {
  const imp = getImport(id);
  if (imp.status !== 'PREVIEW') throw conflict('This import has already been processed.');
  run("UPDATE student_imports SET status = 'CANCELLED' WHERE id = ?", id);
  audit.record({ actor: user, module: 'Student Information', action: 'IMPORT_CANCEL', recordType: 'student_import', recordId: id, summary: 'Cancelled student import preview' });
  return { ok: true };
}

// ------------------------------------------------------------------ correction requests
const CORRECTABLE = FIELDS;

function submitCorrection(user, { field, requested_value, reason }) {
  if (user.role !== 'STUDENT' || !user.student_id) throw forbidden();
  if (!CORRECTABLE.includes(field)) throw badRequest('This field cannot be changed through a correction request.');
  const st = getStudent(user.student_id);
  if (get("SELECT 1 FROM correction_requests WHERE student_id = ? AND field = ? AND status = 'PENDING'", st.id, field)) throw conflict('You already have a pending request for this field.');
  const id = crypto.randomUUID();
  insert('correction_requests', { id, student_id: st.id, field, current_value: st[field], requested_value: String(requested_value).trim().slice(0, 500),
    reason: reason ? String(reason).slice(0, 1000) : null, status: 'PENDING', created_at: time.iso() });
  audit.record({ actor: user, module: 'Student Information', action: 'CORRECTION_REQUEST', recordType: 'correction_request', recordId: id, recordLabel: `Roll ${st.roll_no}`,
    summary: `Requested correction of ${LABELS[field]}`, before: { [field]: st[field] }, after: { [field]: requested_value } });
  notify([...audience.staff(), ...audience.admins()], { category: 'ACADEMIC', title: 'New student correction request', body: `Roll ${st.roll_no}: ${LABELS[field]}`, link: '/students/corrections', dedupeKey: `corr:${id}` });
  return get('SELECT * FROM correction_requests WHERE id = ?', id);
}

function listCorrections({ status, studentId } = {}) {
  const where = []; const p = [];
  if (status) { where.push('c.status = ?'); p.push(status); }
  if (studentId) { where.push('c.student_id = ?'); p.push(studentId); }
  return all(`SELECT c.*, s.roll_no, s.name, a.name AS session_name, u.display_name AS reviewed_by_name FROM correction_requests c
              JOIN students s ON s.id = c.student_id JOIN academic_sessions a ON a.id = s.session_id LEFT JOIN users u ON u.id = c.reviewed_by
              ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY c.status = 'PENDING' DESC, c.created_at DESC`, ...p)
    .map(c => ({ ...c, field_label: LABELS[c.field] || c.field }));
}

function reviewCorrection(id, { approve, note }, user) {
  const c = get('SELECT * FROM correction_requests WHERE id = ?', id);
  if (!c) throw notFound('Correction request');
  if (c.status !== 'PENDING') throw conflict('This request has already been reviewed.');
  const st = getStudent(c.student_id);
  if (approve) update(st.id, { [c.field]: c.requested_value, version: st.version }, user);
  run('UPDATE correction_requests SET status = ?, reviewed_by = ?, reviewed_at = ?, review_note = ? WHERE id = ?', approve ? 'APPROVED' : 'REJECTED', user.id, time.iso(), note || null, id);
  audit.record({ actor: user, module: 'Student Information', action: approve ? 'CORRECTION_APPROVE' : 'CORRECTION_REJECT', recordType: 'correction_request', recordId: id,
    recordLabel: `Roll ${st.roll_no}`, summary: `${approve ? 'Approved' : 'Rejected'} correction of ${LABELS[c.field]}${note ? ` — ${note}` : ''}` });
  if (st.user_id) notify([st.user_id], { category: 'ACADEMIC', title: `Correction request ${approve ? 'approved' : 'rejected'}`, body: `${LABELS[c.field]}${note ? `: ${note}` : ''}`, link: '/student/profile', dedupeKey: `corrrev:${id}` });
  return get('SELECT * FROM correction_requests WHERE id = ?', id);
}

// ------------------------------------------------------------------ student accounts
/**
 * Create login accounts (username = roll) with one-time temporary passwords for students
 * without an account. Passwords are returned once for printing and are never stored in plain text.
 */
async function provisionAccounts({ sessionId, studentIds }, user) {
  let list;
  if (studentIds && studentIds.length) list = studentIds.map(getStudent);
  else list = all(`${SELECT} WHERE s.session_id = ? AND s.status = 'ACTIVE' ORDER BY s.serial_no`, sessionId);
  const needed = list.filter(st => !st.user_id && st.status === 'ACTIVE' && !get('SELECT 1 FROM users WHERE username = ?', st.roll_no));
  // Each password takes about 0.1 s to hash. Hashing them one by one without blocking keeps the portal answering
  // everyone else while a whole batch is prepared; the accounts are then saved together.
  const prepared = [];
  for (const st of needed) {
    const pw = auth.temporaryPassword();
    prepared.push({ st, pw, hash: await auth.hashPasswordAsync(pw) });
  }
  const out = [];
  db().transaction(() => {
    for (const { st, pw, hash } of prepared) {
      // Another request may have created the account while the passwords were being prepared.
      if (get('SELECT 1 FROM users WHERE username = ? OR student_id = ?', st.roll_no, st.id)) continue;
      const nowIso = time.iso();
      insert('users', { id: crypto.randomUUID(), username: st.roll_no, email: null, password_hash: hash, role: 'STUDENT', status: 'ACTIVE',
        display_name: st.name, phone: st.contact_no, department_id: st.department_id, student_id: st.id, must_change_password: 1, created_at: nowIso, updated_at: nowIso });
      out.push({ roll_no: st.roll_no, name: st.name, session_name: st.session_name, username: st.roll_no, temporary_password: pw });
    }
  })();
  audit.record({ actor: user, module: 'User Management', action: 'CREATE', recordType: 'user', recordId: sessionId || 'selected', summary: `Created ${out.length} student login account(s) with temporary passwords`,
    after: { usernames: out.map(o => o.username) } });
  return out;
}

module.exports = {
  FIELDS, LABELS, getStudent, nextSerial, previewRoll, create, update, setStatus, remove, search, districts, history,
  importPreview, getImport, revalidate, importConfirm, cancelImport, validateRows, textToRows,
  submitCorrection, listCorrections, reviewCorrection, provisionAccounts,
};
