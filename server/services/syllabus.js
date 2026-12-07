'use strict';
/**
 * Master syllabus management: import a syllabus PDF as a DRAFT version (parsed + 8 semester
 * views + per-semester PDF extracts of the original pages), preview, publish (previous version
 * becomes SUPERSEDED, all views regenerate automatically), and apply to upcoming semesters.
 */
const crypto = require('crypto');
const { PDFDocument } = require('pdf-lib');
const time = require('../core/time');
const { db, all, get, run, insert } = require('../core/db');
const files = require('../core/files');
const audit = require('../core/audit');
const { badRequest, notFound, conflict } = require('../core/errors');
const parser = require('./syllabusParser');
const calc = require('./calc');

function deptId() { return get("SELECT id FROM departments WHERE code = 'CSE'").id; }

async function buildExtract(original, pageNums) {
  const src = await PDFDocument.load(original, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, pageNums.map(n => n - 1));
  pages.forEach(p => out.addPage(p));
  out.setTitle('Syllabus extract');
  return Buffer.from(await out.save());
}

/** Import a syllabus PDF (already stored as fileRow) as a new DRAFT version. */
async function importVersion(fileRow, user, { note } = {}) {
  const buffer = files.readBuffer(fileRow.id);
  let pages;
  try { pages = await parser.extractPages(buffer); } catch (e) { throw badRequest('The PDF could not be read: ' + e.message); }
  if (!pages.length || pages.every(p => !p.text.trim())) throw badRequest('No text could be extracted from this PDF (it may be a scanned image). The original file is preserved, but semester views cannot be generated automatically.');
  const parsed = parser.parseSyllabus(pages);
  if (parsed.terms.every(t => !t.courses.length)) throw badRequest('No semester course tables were recognised in this PDF. Please check that it is the departmental syllabus.');

  const extracts = {};
  for (const t of parsed.terms) {
    if (t.pages.length) extracts[t.termCode] = await buildExtract(buffer, t.pages);
  }
  const dept = deptId();
  const versionNo = (get('SELECT MAX(version_no) AS v FROM syllabus_versions WHERE department_id = ?', dept).v || 0) + 1;
  const id = crypto.randomUUID();
  db().transaction(() => {
    insert('syllabus_versions', {
      id, department_id: dept, version_no: versionNo,
      title: `Syllabus for B.Sc. Engineering${parsed.sessionLabel ? ' (Session ' + parsed.sessionLabel + ')' : ''}`,
      session_label: parsed.sessionLabel, file_id: fileRow.id, status: 'DRAFT', page_count: parsed.totalPages,
      page_map_json: JSON.stringify({ generalPages: parsed.generalPages, terms: parsed.terms.map(t => ({ termCode: t.termCode, summaryPage: t.summaryPage, detailPages: t.detailPages, pages: t.pages })) }),
      parse_report_json: JSON.stringify({ ok: parsed.ok, issues: parsed.issues, terms: parsed.terms.map(t => ({ termCode: t.termCode, stated: t.stated, sums: t.sums, loadLine: t.loadLine, courseCount: t.courses.length })) }),
      created_by: user ? user.id : null, created_at: time.iso(), note: note || null,
    });
    for (const t of parsed.terms) {
      for (const c of t.courses) {
        insert('syllabus_courses', {
          id: crypto.randomUUID(), syllabus_version_id: id, year_no: t.yearNo, term_no: t.termNo, term_code: t.termCode,
          serial_no: c.serial_no, course_code: c.course_code, title: c.title, prerequisite: c.prerequisite,
          theory_hours: c.theory_hours, lab_hours: c.lab_hours, lab_hours_text: c.lab_hours_text, credit: c.credit,
          course_type: c.course_type, option_group: c.option_group, contact_hours_text: c.contact_hours_text,
          description: c.description, detail_pages: c.detail_pages,
        });
      }
      let fileId = null;
      if (extracts[t.termCode]) {
        fileId = files.saveGenerated(extracts[t.termCode], {
          name: `CSE_Syllabus_${calc.shortTerm(t.yearNo, t.termNo)}_${calc.semesterName(t.yearNo, t.termNo).replace(/\s+/g, '_')}.pdf`,
          ext: 'pdf', purpose: 'SYLLABUS_EXTRACT', userId: user && user.id,
        }).id;
      }
      insert('syllabus_semester_views', {
        id: crypto.randomUUID(), syllabus_version_id: id, term_code: t.termCode,
        title: `${calc.semesterName(t.yearNo, t.termNo)} (Year-${t.yearNo}, Term-${t.termNo})`,
        pages_json: JSON.stringify(t.pages), text: t.text, file_id: fileId, generated_at: time.iso(),
      });
    }
  })();
  audit.record({ actor: user, system: !user, module: 'Courses & Syllabus', action: 'IMPORT', recordType: 'syllabus_version', recordId: id,
    recordLabel: `Syllabus version ${versionNo}`, summary: `Imported syllabus PDF "${fileRow.original_name}" as draft version ${versionNo}`,
    after: { versionNo, sessionLabel: parsed.sessionLabel, pages: parsed.totalPages, courses: parsed.terms.reduce((n, t) => n + t.courses.length, 0) } });
  return getVersion(id);
}

function getVersion(id) {
  const v = get(`SELECT v.*, u.display_name AS created_by_name, p.display_name AS published_by_name
                 FROM syllabus_versions v LEFT JOIN users u ON u.id = v.created_by LEFT JOIN users p ON p.id = v.published_by WHERE v.id = ?`, id);
  if (!v) throw notFound('Syllabus version');
  v.page_map = JSON.parse(v.page_map_json || '{}');
  v.report = JSON.parse(v.parse_report_json || '{}');
  delete v.page_map_json; delete v.parse_report_json;
  return v;
}

function listVersions() {
  return all(`SELECT v.id, v.version_no, v.title, v.session_label, v.status, v.page_count, v.created_at, v.published_at, v.note, v.file_id,
              u.display_name AS created_by_name, p.display_name AS published_by_name
              FROM syllabus_versions v LEFT JOIN users u ON u.id = v.created_by LEFT JOIN users p ON p.id = v.published_by
              ORDER BY v.version_no DESC`);
}

function published() {
  return get("SELECT * FROM syllabus_versions WHERE status = 'PUBLISHED' ORDER BY version_no DESC LIMIT 1");
}

function semesterView(versionId, termCode) {
  const view = get('SELECT * FROM syllabus_semester_views WHERE syllabus_version_id = ? AND term_code = ?', versionId, termCode);
  if (!view) throw notFound('Semester syllabus');
  const courses = all('SELECT * FROM syllabus_courses WHERE syllabus_version_id = ? AND term_code = ? ORDER BY option_group IS NOT NULL, option_group, serial_no', versionId, termCode);
  const v = getVersion(versionId);
  const term = (v.page_map.terms || []).find(t => t.termCode === termCode) || {};
  const report = (v.report.terms || []).find(t => t.termCode === termCode) || {};
  return { ...view, pages: JSON.parse(view.pages_json), courses, stated: report.stated, sums: report.sums, loadLine: report.loadLine, summaryPage: term.summaryPage, detailPages: term.detailPages };
}

/** Publish a draft version; optionally refresh offerings of UPCOMING semesters (Running/Completed are never touched). */
function publish(versionId, user, { applyToUpcoming = true } = {}) {
  const v = getVersion(versionId);
  if (v.status !== 'DRAFT') throw conflict('Only a draft syllabus version can be published.');
  const prev = published();
  let refreshed = 0;
  db().transaction(() => {
    if (prev) run("UPDATE syllabus_versions SET status = 'SUPERSEDED' WHERE id = ?", prev.id);
    run("UPDATE syllabus_versions SET status = 'PUBLISHED', published_by = ?, published_at = ? WHERE id = ?", user ? user.id : null, time.iso(), versionId);
    if (applyToUpcoming) {
      const sems = all("SELECT s.* FROM semesters s WHERE s.status = 'UPCOMING'");
      for (const s of sems) { refreshed += syncOfferings(s, versionId); }
      run("UPDATE academic_sessions SET syllabus_version_id = ? WHERE id IN (SELECT session_id FROM semesters WHERE status = 'UPCOMING' GROUP BY session_id HAVING COUNT(*) = 8)", versionId);
    }
  })();
  audit.record({ actor: user, system: !user, module: 'Courses & Syllabus', action: 'PUBLISH', recordType: 'syllabus_version', recordId: versionId,
    recordLabel: `Syllabus version ${v.version_no}`, summary: `Published syllabus version ${v.version_no}${prev ? ` (replaced version ${prev.version_no})` : ''}; ${refreshed} upcoming course offerings refreshed`,
    before: prev ? { publishedVersion: prev.version_no } : null, after: { publishedVersion: v.version_no } });
  return getVersion(versionId);
}

function discard(versionId, user) {
  const v = getVersion(versionId);
  if (v.status !== 'DRAFT') throw conflict('Only a draft can be discarded.');
  run("UPDATE syllabus_versions SET status = 'DISCARDED' WHERE id = ?", versionId);
  audit.record({ actor: user, module: 'Courses & Syllabus', action: 'DISCARD', recordType: 'syllabus_version', recordId: versionId, recordLabel: `Syllabus version ${v.version_no}`, summary: 'Discarded draft syllabus version' });
}

/**
 * Create/refresh course offerings of one semester from a syllabus version.
 * Existing offerings are updated in place (history kept); courses absent from the new
 * version are deactivated, never deleted. Optional (elective) courses start inactive.
 */
function syncOfferings(semester, versionId) {
  const courses = all('SELECT * FROM syllabus_courses WHERE syllabus_version_id = ? AND term_code = ?', versionId, semester.term_code);
  const nowIso = time.iso();
  let n = 0;
  const seen = new Set();
  for (const c of courses) {
    seen.add(c.course_code);
    const required = c.course_type === 'VIVA' ? 0 : (c.theory_hours || 0) + (c.lab_hours || 0);
    const existing = get('SELECT id, is_active FROM course_offerings WHERE semester_id = ? AND course_code = ?', semester.id, c.course_code);
    if (existing) {
      run(`UPDATE course_offerings SET syllabus_course_id = ?, title = ?, credit = ?, theory_hours = ?, lab_hours = ?, course_type = ?,
           option_group = ?, required_weekly_hours = ?, sort_order = ?, updated_at = ?, version = version + 1 WHERE id = ?`,
      c.id, c.title, c.credit, c.theory_hours, c.lab_hours, c.course_type, c.option_group, required,
      (c.option_group ? 100 : 0) + (c.serial_no || 0), nowIso, existing.id);
    } else {
      insert('course_offerings', {
        id: crypto.randomUUID(), semester_id: semester.id, syllabus_course_id: c.id, course_code: c.course_code, title: c.title,
        credit: c.credit, theory_hours: c.theory_hours, lab_hours: c.lab_hours, course_type: c.course_type, option_group: c.option_group,
        required_weekly_hours: required, sort_order: (c.option_group ? 100 : 0) + (c.serial_no || 0), is_active: c.option_group ? 0 : 1,
        created_at: nowIso, updated_at: nowIso,
      });
    }
    n++;
  }
  const stale = all('SELECT id, course_code FROM course_offerings WHERE semester_id = ? AND is_active = 1', semester.id).filter(o => !seen.has(o.course_code));
  for (const o of stale) run('UPDATE course_offerings SET is_active = 0, updated_at = ?, notes = COALESCE(notes, \'\') || ? WHERE id = ?', nowIso, ' [Not in published syllabus]', o.id);
  return n;
}

/** First-run: import and publish the bundled official syllabus. */
async function seedOfficial(pdfPath) {
  if (get('SELECT 1 FROM syllabus_versions LIMIT 1')) return null;
  const fs = require('fs');
  const buffer = fs.readFileSync(pdfPath);
  const fileRow = await files.save({ buffer, originalname: 'CSE Full Syllabus (Session 2017-2018).pdf' }, { purpose: 'SYLLABUS', allowed: ['pdf'], userId: null });
  const v = await importVersion(fileRow, null, { note: 'Official departmental syllabus supplied with the project (source of truth).' });
  return publish(v.id, null, { applyToUpcoming: true });
}

module.exports = { importVersion, getVersion, listVersions, published, semesterView, publish, discard, syncOfferings, seedOfficial, buildExtract };
