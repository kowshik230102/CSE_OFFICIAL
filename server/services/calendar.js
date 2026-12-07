'use strict';
/**
 * Academic calendars (one active calendar per semester, full version history).
 * Upload (PDF/DOC/DOCX) -> original preserved -> dates/events extracted (rules, optionally AI)
 * -> structured, editable preview with missing / ambiguous / conflicting issues -> Admin confirms.
 * Confirming sets the semester dates (lifecycle re-evaluated, records never deleted), stores the
 * events (holidays skip generated classes) and prepares the next semester's start date.
 * Missing dates are never invented: they stay empty and are reported.
 */
const crypto = require('crypto');
const time = require('../core/time');
const { db, all, get, run, insert } = require('../core/db');
const audit = require('../core/audit');
const files = require('../core/files');
const { notify, audience } = require('../core/notify');
const { badRequest, notFound, conflict } = require('../core/errors');
const importers = require('./importers');
const ai = require('./aiExtract');

const KINDS = ['SEMESTER_START', 'SEMESTER_END', 'NEXT_SEMESTER_START', 'CLASS_END', 'EXAM', 'HOLIDAY', 'RESULT', 'OTHER'];
const KIND_LABELS = { SEMESTER_START: 'Semester start', SEMESTER_END: 'Semester end', NEXT_SEMESTER_START: 'Next semester start', CLASS_END: 'Last class',
  EXAM: 'Examination', HOLIDAY: 'Holiday / closure', RESULT: 'Result', OTHER: 'Other' };

// ------------------------------------------------------------------ date recognition (day-first)
const MONTHS = { jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12 };
const MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const ORD = '(?:st|nd|rd|th)?';
const SEP = '\\s*(?:-|–|—|to|till|until|through)\\s*';
const WEEKDAYS = /\b(sat(urday)?|sun(day)?|mon(day)?|tue(s(day)?)?|wed(nesday)?|thu(rs(day)?)?|fri(day)?)\b\.?/gi;

const pad = n => String(n).padStart(2, '0');
function mk(y, m, d) {
  const s = `${y}-${pad(m)}-${pad(d)}`;
  return time.isValidDate(s) ? s : null;
}
const fullYear = y => (String(y).length === 2 ? 2000 + Number(y) : Number(y));

/** Find date mentions in one line. Returns [{ start, end, from, to, flags[] }] ordered by position. */
function findDates(line, defaultYear) {
  const found = [];
  const taken = [];
  const claim = (i, j) => { if (taken.some(([a, b]) => i < b && a < j)) return false; taken.push([i, j]); return true; };
  const add = (m, from, to, flags = []) => { if (from && claim(m.index, m.index + m[0].length)) found.push({ start: m.index, end: m.index + m[0].length, from, to: to && to !== from ? to : null, flags }); };
  const scan = (re, fn) => { re.lastIndex = 0; let m; while ((m = re.exec(line))) fn(m); };

  // 12-15 January 2025 / 12 to 15 Jan, 2025
  scan(new RegExp(`\\b(\\d{1,2})${ORD}${SEP}(\\d{1,2})${ORD}\\s+${MON}[,\\s]+(\\d{4})\\b`, 'gi'), m => {
    const mo = MONTHS[m[3].toLowerCase().replace('.', '')]; const y = Number(m[4]);
    add(m, mk(y, mo, m[1]), mk(y, mo, m[2]));
  });
  // 12 January - 15 February 2025
  scan(new RegExp(`\\b(\\d{1,2})${ORD}\\s+${MON}${SEP}(\\d{1,2})${ORD}\\s+${MON}[,\\s]+(\\d{4})\\b`, 'gi'), m => {
    const y = Number(m[5]);
    add(m, mk(y, MONTHS[m[2].toLowerCase().replace('.', '')], m[1]), mk(y, MONTHS[m[4].toLowerCase().replace('.', '')], m[3]));
  });
  // January 12-15, 2025
  scan(new RegExp(`\\b${MON}\\s+(\\d{1,2})${ORD}${SEP}(\\d{1,2})${ORD}[,\\s]+(\\d{4})\\b`, 'gi'), m => {
    const mo = MONTHS[m[1].toLowerCase().replace('.', '')]; const y = Number(m[4]);
    add(m, mk(y, mo, m[2]), mk(y, mo, m[3]));
  });
  // 12 January 2025 / 12th of Jan, 2025
  scan(new RegExp(`\\b(\\d{1,2})${ORD}\\s*(?:of\\s+)?${MON}[,\\s]+(\\d{4})\\b`, 'gi'), m => {
    add(m, mk(Number(m[3]), MONTHS[m[2].toLowerCase().replace('.', '')], m[1]));
  });
  // January 12, 2025
  scan(new RegExp(`\\b${MON}\\s+(\\d{1,2})${ORD}[,\\s]+(\\d{4})\\b`, 'gi'), m => {
    add(m, mk(Number(m[3]), MONTHS[m[1].toLowerCase().replace('.', '')], m[2]));
  });
  // 12/01/2025, 12-01-2025, 12.01.25 (day first)
  scan(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})\b/g, m => {
    let d = Number(m[1]); let mo = Number(m[2]); const flags = [];
    if (mo > 12 && d <= 12) { [d, mo] = [mo, d]; flags.push('MONTH_FIRST'); }
    else if (d <= 12 && mo <= 12 && d !== mo) flags.push('DAY_FIRST_ASSUMED');
    if (m[3].length === 2) flags.push('TWO_DIGIT_YEAR');
    add(m, mk(fullYear(m[3]), mo, d), null, flags);
  });
  // 12 January (no year) -> year inferred from the document, flagged for review
  if (defaultYear) {
    scan(new RegExp(`\\b(\\d{1,2})${ORD}${SEP}(\\d{1,2})${ORD}\\s+${MON}\\b(?![,\\s]*\\d{4})`, 'gi'), m => {
      const mo = MONTHS[m[3].toLowerCase().replace('.', '')];
      add(m, mk(defaultYear, mo, m[1]), mk(defaultYear, mo, m[2]), ['YEAR_INFERRED']);
    });
    scan(new RegExp(`\\b(\\d{1,2})${ORD}\\s*(?:of\\s+)?${MON}\\b(?![,\\s]*\\d{4})`, 'gi'), m => {
      add(m, mk(defaultYear, MONTHS[m[2].toLowerCase().replace('.', '')], m[1]), null, ['YEAR_INFERRED']);
    });
  }
  found.sort((a, b) => a.start - b.start);
  // Two single dates joined by "to" / "-" form a range.
  const merged = [];
  for (const f of found) {
    const prev = merged[merged.length - 1];
    if (prev && !prev.to && !f.to && new RegExp(`^${SEP}$`, 'i').test(line.slice(prev.end, f.start)) && f.from >= prev.from) {
      prev.to = f.from; prev.end = f.end; prev.flags = [...new Set([...prev.flags, ...f.flags])];
    } else merged.push({ ...f });
  }
  return merged;
}

function classify(title) {
  const t = title.toLowerCase();
  if (/\b(next|following|subsequent)\s+(semester|term)\b/.test(t)) return 'NEXT_SEMESTER_START';
  if (/\b(semester|term)\s+(will\s+)?(end|close|conclude)s?\b|\bend\s+of\s+(the\s+)?(semester|term)\b|\bsemester\s+closing\b/.test(t)) return 'SEMESTER_END';
  if (/\blast\s+(day\s+of\s+)?class|\bclass(es)?\s+(will\s+)?(end|close|conclude)s?\b|\bend\s+of\s+class(es)?\b|\bclosing\s+of\s+class(es)?\b/.test(t)) return 'CLASS_END';
  if (/\bclass(es)?\s+(will\s+)?(start|begin|commence)s?\b|\bcommencement\s+of\s+(the\s+)?(class(es)?|semester|term)\b|\b(semester|term)\s+(will\s+)?(start|begin|commence)s?\b|\b(beginning|start)\s+of\s+(the\s+)?(semester|term|class(es)?)\b/.test(t)) return 'SEMESTER_START';
  if (/\bresults?\b/.test(t)) return 'RESULT';
  if (/\b(exam(ination)?s?|tests?|viva|quiz|mid[-\s]?term|final|form\s+fill(up|-up)?|admit\s+card)\b/.test(t)) return 'EXAM';
  if (/\b(holiday|vacation|eid|puja|durga|closed|recess|leave|day\s+off|independence|victory|language|martyrs?|new\s+year|pohela|ashura|buddha|purnima|christmas|shab|janmashtami|may\s+day|mourning|break)\b/.test(t)) return 'HOLIDAY';
  return 'OTHER';
}

function cleanTitle(s) {
  return s.replace(WEEKDAYS, ' ').replace(/\(\s*\)/g, ' ').replace(/^[\s\d.)\-:|•*]+/, '').replace(/[\s|:,;\-–—]+$/g, '').replace(/\s+/g, ' ').trim();
}

/** Rule-based extraction. Returns { semester_start, semester_end, next_semester_start, events, notes, candidates }. */
function extractRules(text) {
  const lines = String(text || '').split(/\r?\n/).map(l => l.replace(/\t/g, '  ').trim()).filter(Boolean);
  const years = {};
  for (const m of String(text).matchAll(/\b(20\d{2})\b/g)) years[m[1]] = (years[m[1]] || 0) + 1;
  const defaultYear = Object.keys(years).sort((a, b) => years[b] - years[a])[0];
  const events = [];
  let lastTitle = '';
  for (const line of lines) {
    const dates = findDates(line, defaultYear ? Number(defaultYear) : null);
    let rest = line;
    for (const d of [...dates].reverse()) rest = rest.slice(0, d.start) + ' ' + rest.slice(d.end);
    const title = cleanTitle(rest);
    if (!dates.length) {
      if (/[A-Za-z]{3,}/.test(title) && title.length <= 200) lastTitle = title;
      continue;
    }
    const useTitle = /[A-Za-z]{3,}/.test(title) ? title : lastTitle;
    if (!useTitle) continue;
    for (const d of dates) {
      events.push({ id: crypto.randomUUID(), kind: classify(useTitle), title: useTitle.slice(0, 200), start_date: d.from, end_date: d.to,
        source_text: line.slice(0, 300), flags: d.flags });
    }
  }
  const pick = kind => [...new Set(events.filter(e => e.kind === kind).map(e => (kind === 'SEMESTER_END' || kind === 'CLASS_END') ? (e.end_date || e.start_date) : e.start_date))];
  const starts = pick('SEMESTER_START'); const ends = pick('SEMESTER_END'); const nexts = pick('NEXT_SEMESTER_START');
  return {
    semester_start: starts.length === 1 ? starts[0] : null,
    semester_end: ends.length === 1 ? ends[0] : null,
    next_semester_start: nexts.length === 1 ? nexts[0] : null,
    events, notes: [],
    candidates: { semester_start: starts, semester_end: ends, next_semester_start: nexts, class_end: pick('CLASS_END') },
  };
}

const norm = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Issues shown in the review screen. level: error (blocks applying dates), warning, info. */
function analyze(data, semester, { documentText, ruleCandidates } = {}) {
  const issues = [];
  const add = (level, field, message) => issues.push({ level, field, message });
  const c = ruleCandidates || data.candidates || {};
  for (const [field, label] of [['semester_start', 'Semester start date'], ['semester_end', 'Semester end date']]) {
    if (!data[field]) {
      const cands = c[field] || [];
      add('error', field, cands.length > 1 ? `${label}: the document mentions several possible dates (${cands.join(', ')}). Choose the correct one.` : `${label} was not found in the document. Enter it from the official calendar, or leave it empty and confirm without applying dates.`);
    } else if (!time.isValidDate(data[field])) add('error', field, `${label} is not a valid date.`);
  }
  if (!data.next_semester_start) add('warning', 'next_semester_start', 'Next semester start date was not found. The next semester cannot be prepared from this calendar.');
  else if (!time.isValidDate(data.next_semester_start)) add('error', 'next_semester_start', 'Next semester start date is not a valid date.');
  if (data.semester_start && data.semester_end && data.semester_end <= data.semester_start) add('error', 'semester_end', 'The semester end date must be after the start date.');
  if (data.semester_end && data.next_semester_start && data.next_semester_start < data.semester_end) add('warning', 'next_semester_start', 'The next semester starts before this semester ends. Check both dates.');
  if (c.class_end && c.class_end.length && !data.semester_end) add('info', 'semester_end', `Last class date(s) found: ${c.class_end.join(', ')}. The semester end date is a separate official date; do not use the last class date unless the calendar says so.`);
  if (semester) {
    if (semester.start_date && data.semester_start && semester.start_date !== data.semester_start) add('info', 'semester_start', `Currently set start date: ${semester.start_date}. Confirming will change it to ${data.semester_start}.`);
    if (semester.end_date && data.semester_end && semester.end_date !== data.semester_end) add('info', 'semester_end', `Currently set end date: ${semester.end_date}. Confirming will change it to ${data.semester_end}.`);
    if (semester.expected_start_date && data.semester_start && semester.expected_start_date !== data.semester_start) add('warning', 'semester_start', `The previous semester's calendar announced ${semester.expected_start_date} as this semester's start.`);
  }
  const docNorm = documentText ? norm(documentText) : null;
  (data.events || []).forEach((e, i) => {
    const where = `Event ${i + 1} (${e.title || 'untitled'})`;
    if (!e.title) add('error', `events.${i}.title`, `${where}: title is required.`);
    if (!KINDS.includes(e.kind)) add('error', `events.${i}.kind`, `${where}: unknown type.`);
    if (!time.isValidDate(e.start_date)) add('error', `events.${i}.start_date`, `${where}: invalid date.`);
    if (e.end_date && !time.isValidDate(e.end_date)) add('error', `events.${i}.end_date`, `${where}: invalid end date.`);
    if (e.end_date && e.start_date && e.end_date < e.start_date) add('error', `events.${i}.end_date`, `${where}: end date is before the start date.`);
    for (const f of e.flags || []) {
      if (f === 'YEAR_INFERRED') add('warning', `events.${i}.start_date`, `${where}: the document gives no year; the year was taken from the rest of the document. Verify it.`);
      if (f === 'DAY_FIRST_ASSUMED') add('info', `events.${i}.start_date`, `${where}: read as day/month (Bangladesh format).`);
      if (f === 'MONTH_FIRST') add('warning', `events.${i}.start_date`, `${where}: the date looks month-first (US format). Verify it.`);
      if (f === 'TWO_DIGIT_YEAR') add('info', `events.${i}.start_date`, `${where}: two-digit year read as 20YY.`);
      if (f === 'AI_QUOTE_NOT_FOUND') add('warning', `events.${i}.source_text`, `${where}: the AI-provided source text was not found in the document. Verify this event.`);
    }
    if (docNorm && e.source_text && !docNorm.includes(norm(e.source_text)) && !(e.flags || []).includes('AI_QUOTE_NOT_FOUND') && e.origin === 'AI') {
      add('warning', `events.${i}.source_text`, `${where}: source text not found in the document. Verify this event.`);
    }
  });
  return issues;
}

// ------------------------------------------------------------------ data access
function semester(id) {
  const s = get('SELECT s.*, a.name AS session_name FROM semesters s JOIN academic_sessions a ON a.id = s.session_id WHERE s.id = ?', id);
  if (!s) throw notFound('Semester');
  return s;
}

function decorate(c) {
  if (!c) return c;
  return {
    ...c, extracted: c.extracted_json ? JSON.parse(c.extracted_json) : null, reviewed: c.reviewed_json ? JSON.parse(c.reviewed_json) : null,
    issues: c.issues_json ? JSON.parse(c.issues_json) : [], extracted_json: undefined, reviewed_json: undefined, issues_json: undefined,
  };
}

const SELECT = `SELECT c.*, f.original_name, f.ext, f.size_bytes, uu.display_name AS uploaded_by_name, cu.display_name AS confirmed_by_name,
  mu.display_name AS updated_by_name, ru.display_name AS removed_by_name, s.name AS semester_name, a.name AS session_name
  FROM academic_calendars c JOIN files f ON f.id = c.file_id JOIN semesters s ON s.id = c.semester_id JOIN academic_sessions a ON a.id = s.session_id
  LEFT JOIN users uu ON uu.id = c.uploaded_by LEFT JOIN users cu ON cu.id = c.confirmed_by LEFT JOIN users mu ON mu.id = c.updated_by LEFT JOIN users ru ON ru.id = c.removed_by`;

function getCalendar(id) {
  const c = get(`${SELECT} WHERE c.id = ?`, id);
  if (!c) throw notFound('Academic calendar');
  return decorate(c);
}

function versions(semesterId) {
  return all(`${SELECT} WHERE c.semester_id = ? ORDER BY c.version_no DESC`, semesterId).map(c => ({ ...decorate(c), extracted: undefined }));
}

function current(semesterId) {
  const c = get(`${SELECT} WHERE c.semester_id = ? AND c.status = 'CONFIRMED' ORDER BY c.version_no DESC LIMIT 1`, semesterId);
  if (!c) return null;
  const events = all('SELECT * FROM calendar_events WHERE calendar_id = ? ORDER BY start_date', c.id);
  return { ...decorate(c), events };
}

/** Upcoming confirmed events (for dashboards). */
function upcomingEvents({ semesterIds, days = 60 } = {}) {
  const from = time.today(); const to = time.addDays(from, days);
  const filter = semesterIds && semesterIds.length ? `AND e.semester_id IN (${semesterIds.map(() => '?').join(',')})` : '';
  return all(`SELECT e.*, s.name AS semester_name, a.name AS session_name FROM calendar_events e JOIN academic_calendars c ON c.id = e.calendar_id
              JOIN semesters s ON s.id = e.semester_id JOIN academic_sessions a ON a.id = s.session_id
              WHERE c.status = 'CONFIRMED' AND COALESCE(e.end_date, e.start_date) >= ? AND e.start_date <= ? ${filter} ORDER BY e.start_date LIMIT 50`,
  from, to, ...(semesterIds || []));
}

// ------------------------------------------------------------------ workflow
async function upload(semesterId, file, user, { useAI = false, note } = {}) {
  const s = semester(semesterId);
  const stored = await files.save(file, { purpose: 'CALENDAR', allowed: ['pdf', 'doc', 'docx'], userId: user.id });
  let text = '';
  let method = 'RULES';
  const extractNotes = [];
  try { text = (await importers.extractText(file.buffer, stored.ext)).text || ''; } catch (e) { extractNotes.push(`Text could not be extracted: ${e.message}`); }
  if (!text.trim()) extractNotes.push('No text could be read from this document (it may be a scanned image). Enter the dates manually from the original file.');
  const rules = extractRules(text);
  let extracted = rules;
  if (useAI && text.trim()) {
    try {
      const r = await ai.extractCalendar(text, { semesterLabel: `${s.name}, session ${s.session_name}` });
      const docNorm = norm(text);
      const valid = d => (d && time.isValidDate(d) ? d : null);
      extracted = {
        semester_start: valid(r.data.semester_start), semester_end: valid(r.data.semester_end), next_semester_start: valid(r.data.next_semester_start),
        events: r.data.events.filter(e => time.isValidDate(e.start_date)).map(e => ({
          id: crypto.randomUUID(), kind: KINDS.includes(e.kind) ? e.kind : 'OTHER', title: String(e.title || '').slice(0, 200), start_date: e.start_date,
          end_date: valid(e.end_date), source_text: String(e.source_text || '').slice(0, 300), origin: 'AI',
          flags: docNorm.includes(norm(e.source_text)) ? [] : ['AI_QUOTE_NOT_FOUND'],
        })),
        notes: [...(r.data.notes || []), `Extracted with ${r.model}${r.fallbackUsed ? ' (fallback model)' : ''}.`],
        candidates: rules.candidates,
      };
      for (const f of ['semester_start', 'semester_end', 'next_semester_start']) {
        if (extracted[f] && rules[f] && extracted[f] !== rules[f]) extracted.notes.push(`Cross-check: the rule-based reading found ${f.replace(/_/g, ' ')} = ${rules[f]}, the AI found ${extracted[f]}. Verify against the document.`);
      }
      method = 'AI';
    } catch (e) {
      extractNotes.push(`${e.message} The rule-based extraction is shown instead.`);
    }
  }
  extracted.notes = [...(extracted.notes || []), ...extractNotes];
  const issues = analyze(extracted, s, { documentText: text, ruleCandidates: rules.candidates });
  const id = crypto.randomUUID();
  const versionNo = (get('SELECT MAX(version_no) AS v FROM academic_calendars WHERE semester_id = ?', semesterId).v || 0) + 1;
  db().transaction(() => {
    run("UPDATE academic_calendars SET status = 'SUPERSEDED' WHERE semester_id = ? AND status = 'PENDING_REVIEW'", semesterId);
    insert('academic_calendars', { id, semester_id: semesterId, version_no: versionNo, file_id: stored.id, status: 'PENDING_REVIEW', extraction_method: method,
      extracted_json: JSON.stringify(extracted), reviewed_json: JSON.stringify(extracted), issues_json: JSON.stringify(issues),
      text_excerpt: text.slice(0, 20000), uploaded_by: user.id, uploaded_at: time.iso(), note: note || null });
  })();
  audit.record({ actor: user, module: 'Academic Calendar', action: 'UPLOAD', recordType: 'academic_calendar', recordId: id, recordLabel: `${s.session_name} · ${s.name} v${versionNo}`,
    summary: `Uploaded calendar ${stored.original_name} (${method === 'AI' ? 'AI-assisted' : 'rule-based'} extraction, ${extracted.events.length} events, ${issues.filter(i => i.level === 'error').length} blocking issue(s))` });
  notify(audience.admins(), { category: 'ACADEMIC', title: `Calendar needs confirmation: ${s.name}`, body: `${s.session_name}: ${extracted.events.length} event(s) extracted; ${issues.filter(i => i.level !== 'info').length} item(s) to check.`,
    link: `/calendar/${id}`, dedupeKey: `calup:${id}` });
  return getCalendar(id);
}

function cleanReviewed(data) {
  const ev = Array.isArray(data.events) ? data.events : [];
  return {
    semester_start: data.semester_start || null, semester_end: data.semester_end || null, next_semester_start: data.next_semester_start || null,
    events: ev.slice(0, 300).map(e => ({ id: e.id || crypto.randomUUID(), kind: KINDS.includes(e.kind) ? e.kind : 'OTHER', title: String(e.title || '').trim().slice(0, 200),
      start_date: e.start_date || null, end_date: e.end_date || null, source_text: e.source_text ? String(e.source_text).slice(0, 300) : null,
      flags: Array.isArray(e.flags) ? e.flags.filter(f => typeof f === 'string') : [], origin: e.origin === 'AI' ? 'AI' : undefined })),
    notes: Array.isArray(data.notes) ? data.notes.map(String).slice(0, 50) : [],
  };
}

/** Save corrections to the preview (authorized users) — nothing is applied until an Admin confirms. */
function saveReview(id, data, user) {
  const c = getCalendar(id);
  if (c.status !== 'PENDING_REVIEW') throw conflict('Only a calendar waiting for review can be corrected. Upload a new version to make changes.');
  const reviewed = cleanReviewed(data);
  const s = semester(c.semester_id);
  const issues = analyze(reviewed, s, { ruleCandidates: c.extracted && c.extracted.candidates });
  run('UPDATE academic_calendars SET reviewed_json = ?, issues_json = ?, updated_by = ?, updated_at = ? WHERE id = ?', JSON.stringify(reviewed), JSON.stringify(issues), user.id, time.iso(), id);
  audit.record({ actor: user, module: 'Academic Calendar', action: 'REVIEW_EDIT', recordType: 'academic_calendar', recordId: id, recordLabel: `${s.session_name} · ${s.name} v${c.version_no}`,
    summary: 'Corrected extracted calendar data', ...audit.diff(
      { semester_start: c.reviewed.semester_start, semester_end: c.reviewed.semester_end, next_semester_start: c.reviewed.next_semester_start, events: c.reviewed.events.length },
      { semester_start: reviewed.semester_start, semester_end: reviewed.semester_end, next_semester_start: reviewed.next_semester_start, events: reviewed.events.length }) });
  return getCalendar(id);
}

/** Admin confirmation: activates this version and applies dates. */
function confirm(id, user, { applyDates = true, applyNextStart = true } = {}) {
  const c = getCalendar(id);
  if (c.status !== 'PENDING_REVIEW') throw conflict('This calendar is not waiting for confirmation.');
  const s = semester(c.semester_id);
  const r = c.reviewed;
  const issues = analyze(r, s, { ruleCandidates: c.extracted && c.extracted.candidates });
  const blocking = issues.filter(i => i.level === 'error' && (applyDates || !['semester_start', 'semester_end'].includes(i.field)));
  if (blocking.length) throw badRequest('Fix the highlighted problems before confirming.', { issues: blocking });
  const prev = get("SELECT * FROM academic_calendars WHERE semester_id = ? AND status = 'CONFIRMED'", s.id);
  const nowIso = time.iso();
  db().transaction(() => {
    if (prev) run("UPDATE academic_calendars SET status = 'SUPERSEDED' WHERE id = ?", prev.id);
    run("UPDATE academic_calendars SET status = 'CONFIRMED', confirmed_by = ?, confirmed_at = ?, issues_json = ? WHERE id = ?", user.id, nowIso, JSON.stringify(issues), id);
    for (const e of r.events) {
      insert('calendar_events', { id: crypto.randomUUID(), calendar_id: id, semester_id: s.id, kind: e.kind, title: e.title, start_date: e.start_date, end_date: e.end_date || null, source_text: e.source_text || null });
    }
  })();
  const academic = require('./academic');
  const applied = [];
  if (applyDates && r.semester_start && r.semester_end) {
    if (s.start_date !== r.semester_start || s.end_date !== r.semester_end) {
      academic.updateSemesterDates(s.id, { start_date: r.semester_start, end_date: r.semester_end }, user, 'CALENDAR');
      applied.push(`dates ${r.semester_start} → ${r.semester_end}`);
    } else require('./routine').regenerateInstancesForSemester(s.id);
  } else require('./routine').regenerateInstancesForSemester(s.id);
  if (r.next_semester_start) {
    const next = get('SELECT * FROM semesters WHERE session_id = ? AND seq = ?', s.session_id, s.seq + 1);
    if (next) {
      run('UPDATE semesters SET expected_start_date = ?, expected_start_source = ?, updated_at = ? WHERE id = ?', r.next_semester_start, `Calendar v${c.version_no} of ${s.name}`, nowIso, next.id);
      applied.push(`next semester expected start ${r.next_semester_start}`);
      if (applyNextStart && !next.start_date && next.status === 'UPCOMING') {
        academic.updateSemesterDates(next.id, { start_date: r.next_semester_start, end_date: next.end_date }, user, 'CALENDAR');
        applied.push(`${next.name} start date set (early preparation)`);
      }
    }
  }
  audit.record({ actor: user, module: 'Academic Calendar', action: 'CONFIRM', recordType: 'academic_calendar', recordId: id, recordLabel: `${s.session_name} · ${s.name} v${c.version_no}`,
    summary: `Confirmed calendar v${c.version_no}${prev ? ` (replaces v${prev.version_no})` : ''}: ${r.events.length} events${applied.length ? '; ' + applied.join('; ') : ''}`,
    before: { start_date: s.start_date, end_date: s.end_date }, after: { start_date: r.semester_start, end_date: r.semester_end, next_semester_start: r.next_semester_start } });
  const recipients = [...audience.semesterStudents(s.id), ...audience.allTeachers()];
  notify(recipients, { category: 'ACADEMIC', title: `Academic calendar: ${s.name} (${s.session_name})`, body: r.semester_start ? `Semester: ${r.semester_start} to ${r.semester_end || '—'}.` : 'The academic calendar was published.',
    link: `/calendar/${id}`, dedupeKey: `calconf:${id}` });
  return getCalendar(id);
}

function reject(id, user, note) {
  const c = getCalendar(id);
  if (c.status !== 'PENDING_REVIEW') throw conflict('This calendar is not waiting for review.');
  run("UPDATE academic_calendars SET status = 'REJECTED', updated_by = ?, updated_at = ?, note = COALESCE(?, note) WHERE id = ?", user.id, time.iso(), note || null, id);
  audit.record({ actor: user, module: 'Academic Calendar', action: 'REJECT', recordType: 'academic_calendar', recordId: id, recordLabel: `${c.session_name} · ${c.semester_name} v${c.version_no}`, summary: `Rejected calendar upload${note ? ` — ${note}` : ''}` });
  return getCalendar(id);
}

/** Remove a calendar (kept in history). Semester dates are kept; holidays from it stop applying. */
function remove(id, user, note) {
  const c = getCalendar(id);
  if (!['CONFIRMED', 'PENDING_REVIEW'].includes(c.status)) throw conflict('This calendar is not active.');
  run("UPDATE academic_calendars SET status = 'REMOVED', removed_by = ?, removed_at = ?, note = COALESCE(?, note) WHERE id = ?", user.id, time.iso(), note || null, id);
  if (c.status === 'CONFIRMED') require('./routine').regenerateInstancesForSemester(c.semester_id);
  audit.record({ actor: user, module: 'Academic Calendar', action: 'REMOVE', recordType: 'academic_calendar', recordId: id, recordLabel: `${c.session_name} · ${c.semester_name} v${c.version_no}`,
    summary: `Removed calendar v${c.version_no} (original file and history kept; semester dates unchanged)${note ? ` — ${note}` : ''}` });
  return getCalendar(id);
}

module.exports = { KINDS, KIND_LABELS, findDates, classify, extractRules, analyze, getCalendar, versions, current, upcomingEvents, upload, saveReview, confirm, reject, remove };
