'use strict';
/**
 * Parser for the official PUST CSE syllabus PDF.
 * Detects, from the document itself:
 *  - the course list table of each Year/Term (course code, title, prerequisite, theory & lab
 *    hours per week, credit), including "List of Optional Courses" tables;
 *  - the detailed course-content pages for each Year/Term;
 *  - per-course detail sections ("CSE 1101: Computer Fundamentals", credits, contact hours, content).
 * It never invents data: anything it cannot read is reported in `issues`, and the original
 * PDF pages are always kept for faithful viewing.
 */

async function extractPages(buffer) {
  const { PDFParse } = require('pdf-parse');
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const r = await parser.getText();
    return r.pages.map(p => ({ num: p.num, text: p.text || '' }));
  } finally {
    await parser.destroy().catch(() => {});
  }
}

const HEADER_RE = /^\(Session:[^)]*\).*\(Page \d+ of \d+\)\s*$/i;
const cleanPageText = text => text.split('\n').filter(l => !HEADER_RE.test(l.trim())).join('\n').replace(/[ \t]+/g, ' ').trim();

const num = s => {
  if (s === undefined || s === null) return 0;
  const str = String(s).trim();
  if (/^\d+\/\d+$/.test(str)) { const [a, b] = str.split('/').map(Number); return b ? a / b : 0; }
  return Number(str) || 0;
};

function classify(title, theory, lab) {
  if (/viva/i.test(title)) return 'VIVA';
  if (/project|thesis/i.test(title)) return 'PROJECT';
  if (lab > 0 && theory === 0) return 'LAB';
  return 'THEORY';
}

const NUM_TOKEN = '(\\d+(?:\\.\\d+)?(?:\\/\\d+)?)';
const TRIPLE_RE = new RegExp(`\\s${NUM_TOKEN}\\s+${NUM_TOKEN}\\s+(\\d+(?:\\.\\d+)?)\\s*$`);
const SINGLE_RE = /\s(\d+(?:\.\d+)?)\s*$/;

/** Split a flattened table body into rows that start with "<serial> <CODE NNNN>" or "<serial> Optional". */
function splitRows(flat) {
  const re = /(?:^|\s)(\d{1,2})\s+(?=(?:[A-Z]{2,5}\s*\d{4}\b)|Optional)/g;
  const starts = [];
  let m;
  while ((m = re.exec(flat))) starts.push({ index: m.index + (m[0].startsWith(' ') ? 1 : 0), serial: Number(m[1]), bodyStart: re.lastIndex });
  return starts.map((s, i) => ({ serial: s.serial, body: flat.slice(s.bodyStart, i + 1 < starts.length ? starts[i + 1].index : flat.length).trim() }));
}

function parseRow(row, issues, where) {
  const body = row.body.replace(/\s+/g, ' ').trim();
  const opt = body.match(/^Optional\s*[-–—]?\s*([IVX]+)\b(.*)$/i);
  if (opt) {
    const t = (' ' + opt[2]).match(TRIPLE_RE);
    return { kind: 'OPTIONAL_SLOT', serial: row.serial, group: `Optional-${opt[1].toUpperCase()}`,
      theory: t ? num(t[1]) : 0, lab: t ? num(t[2]) : 0, labText: t ? t[2] : null, credit: t ? num(t[3]) : 0 };
  }
  const head = body.match(/^([A-Z]{2,5})\s*(\d{4})\s+(.*)$/);
  if (!head) { issues.push({ level: 'warning', where, message: `Could not read table row: "${body.slice(0, 80)}"` }); return null; }
  const code = `${head[1]} ${head[2]}`;
  let rest = ' ' + head[3];
  let theory = 0; let lab = 0; let labText = null; let credit;
  const t = rest.match(TRIPLE_RE);
  if (t) { theory = num(t[1]); lab = num(t[2]); labText = t[2]; credit = num(t[3]); rest = rest.slice(0, t.index); }
  else {
    const s = rest.match(SINGLE_RE);
    if (!s) { issues.push({ level: 'warning', where, message: `No credit value found for ${code}` }); return null; }
    credit = num(s[1]); rest = rest.slice(0, s.index);
  }
  const prereqs = [];
  for (;;) {
    const pre = rest.match(/\s([A-Z]{2,5})\s*(\d{4})\s*[,&]?\s*(?:and)?\s*$/);
    if (!pre) break;
    prereqs.unshift(`${pre[1]} ${pre[2]}`);
    rest = rest.slice(0, pre.index);
  }
  const prerequisite = prereqs.length ? prereqs.join(', ') : null;
  const title = rest.replace(/\s+/g, ' ').replace(/\s+([,.])/g, '$1').replace(/Co- ordinate/g, 'Co-ordinate').trim();
  return { kind: 'COURSE', serial: row.serial, code, title, prerequisite, theory, lab, labText, credit, type: classify(title, theory, lab) };
}

/** Parse one "Year-n, Term-m ... Courses" summary page. */
function parseSummaryPage(page, yearNo, termNo, issues) {
  const where = `page ${page.num}`;
  const lines = page.text.split('\n').map(l => l.trim()).filter(Boolean);
  const headIdx = lines.findIndex(l => /Year-?\s*\d\s*,?\s*Term-?\s*\d.*Courses/i.test(l));
  const totalIdx = lines.findIndex((l, i) => i > headIdx && /^Total\b/i.test(l));
  if (headIdx < 0 || totalIdx < 0) { issues.push({ level: 'error', where, message: 'Course table not found' }); return null; }
  const creditHdr = lines.findIndex((l, i) => i > headIdx && /^Credit$/i.test(l));
  const bodyLines = lines.slice((creditHdr > headIdx ? creditHdr : headIdx) + 1, totalIdx);
  const rows = splitRows(bodyLines.join(' ')).map(r => parseRow(r, issues, where)).filter(Boolean);
  const totalNums = lines[totalIdx].replace(/^Total\s*/i, '').trim().split(/\s+/).map(Number);
  const stated = { theory: totalNums[0], lab: totalNums[1], credit: totalNums[2] };
  const loadLine = lines.find(l => /Load\s*=/.test(l)) || null;

  // Optional course lists after the main table
  const optional = [];
  const rest = lines.slice(totalIdx + 1);
  let group = null; let buf = [];
  const flush = () => {
    if (group && buf.length) {
      const hdr = buf.findIndex(l => /^Credit$/i.test(l));
      const body = buf.slice(hdr >= 0 ? hdr + 1 : 0).join(' ');
      for (const r of splitRows(body)) {
        const p = parseRow(r, issues, where);
        if (p && p.kind === 'COURSE') optional.push({ ...p, optionGroup: group });
      }
    }
    buf = [];
  };
  for (const l of rest) {
    const g = l.match(/^Optional\s*[-–—]?\s*([IVX]+)\s*$/i);
    if (g) { flush(); group = `Optional-${g[1].toUpperCase()}`; continue; }
    if (group) buf.push(l);
  }
  flush();

  const sum = rows.reduce((a, r) => ({ theory: a.theory + r.theory, credit: a.credit + r.credit }), { theory: 0, credit: 0 });
  const labSum = rows.reduce((a, r) => a + r.lab, 0);
  const checks = [];
  const close = (a, b) => Math.abs(a - b) < 0.001;
  if (!close(sum.credit, stated.credit)) checks.push({ level: 'error', where, message: `Credit total mismatch: rows add up to ${sum.credit}, document states ${stated.credit}` });
  if (!close(sum.theory, stated.theory)) checks.push({ level: 'warning', where, message: `Theory hours total mismatch: rows add up to ${sum.theory}, document states ${stated.theory}` });
  if (!close(labSum, stated.lab)) checks.push({ level: 'info', where, message: `Source document: lab hours column adds up to ${labSum} but the printed total is ${stated.lab}. Shown as printed in the original PDF.` });
  issues.push(...checks);
  return { rows, optional, stated, loadLine, sums: { theory: sum.theory, lab: labSum, credit: Math.round(sum.credit * 100) / 100 } };
}

/** Find per-course detail sections ("CODE NNNN: Title" + "Credits: x Contact Hours: ...") in a range of pages. */
function parseDetails(pages) {
  const sections = [];
  let current = null;
  for (const p of pages) {
    const lines = cleanPageText(p.text).split('\n');
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i].trim();
      // Header is normally "CODE NNNN: Title"; some headings in the PDF omit the colon.
      const h = l.match(/^([A-Z]{2,5})\s*(\d{4})\s*(?::\s*|\s+)([A-Za-z].+)$/);
      const next = (lines[i + 1] || '') + ' ' + (lines[i + 2] || '');
      if (h && /Credits?\s*:/i.test(next)) {
        if (current) sections.push(current);
        current = { code: `${h[1]} ${h[2]}`, title: h[3].replace(/\s+/g, ' ').trim(), credits: null, contactHours: null, lines: [], pages: [p.num] };
        continue;
      }
      if (!current) continue;
      if (!current.pages.includes(p.num)) current.pages.push(p.num);
      const c = l.match(/Credits?\s*:\s*([\d.]+)\s*(?:Contact Hours\s*:\s*(.+))?/i);
      if (c && current.credits === null) { current.credits = Number(c[1]); current.contactHours = c[2] ? c[2].replace(/\s+/g, ' ').trim() : null; continue; }
      if (/^YEAR-?\s*\d\s*TERM-?\s*\d/i.test(l)) continue;
      current.lines.push(lines[i]);
    }
  }
  if (current) sections.push(current);
  return sections.map(s => ({ code: s.code, title: s.title, credits: s.credits, contactHours: s.contactHours, pages: s.pages,
    description: s.lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() }));
}

/**
 * Parse the whole syllabus.
 * @param {{num:number,text:string}[]} pages
 */
function parseSyllabus(pages) {
  const issues = [];
  const total = pages.length;
  const first = pages[0] ? pages[0].text : '';
  const sm = first.match(/Session\s*(\d{4}\s*-\s*\d{4})/i);
  const sessionLabel = sm ? sm[1].replace(/\s/g, '') : null;
  if (!sessionLabel) issues.push({ level: 'warning', where: 'page 1', message: 'Syllabus session label not found on the first page.' });

  const summaryPages = {}; const detailStart = {};
  for (const p of pages) {
    const s = p.text.match(/Year-?\s*(\d)\s*,?\s*Term-?\s*(\d)\s*B\.?\s*Sc\.?\s*Engineering Courses/i);
    if (s && !summaryPages[`${s[1]}-${s[2]}`]) summaryPages[`${s[1]}-${s[2]}`] = p.num;
    const d = p.text.match(/YEAR-?\s*(\d)\s*TERM-?\s*(\d)\s*B\.?\s*S[cC]\.?\s*ENGINEERING COURSES?/);
    if (d && !detailStart[`${d[1]}-${d[2]}`]) detailStart[`${d[1]}-${d[2]}`] = p.num;
  }

  const order = [];
  for (let y = 1; y <= 4; y++) for (let t = 1; t <= 2; t++) order.push(`${y}-${t}`);
  const firstSummary = Math.min(...Object.values(summaryPages).filter(Boolean));
  const generalPages = Number.isFinite(firstSummary) ? Array.from({ length: firstSummary - 1 }, (_, i) => i + 1) : [];

  const terms = order.map((key, idx) => {
    const [yearNo, termNo] = key.split('-').map(Number);
    const termCode = `Y${yearNo}S${termNo}`;
    const summaryPage = summaryPages[key] || null;
    const ds = detailStart[key] || null;
    let detailPages = [];
    if (ds) {
      const nextStarts = order.slice(idx + 1).map(k => detailStart[k]).filter(Boolean);
      const end = nextStarts.length ? nextStarts[0] : total;
      for (let n = ds; n <= end; n++) detailPages.push(n);
    }
    if (!summaryPage) issues.push({ level: 'error', where: termCode, message: `Course list for Year-${yearNo} Term-${termNo} not found.` });
    if (!ds) issues.push({ level: 'warning', where: termCode, message: `Detailed course content for Year-${yearNo} Term-${termNo} not found.` });
    const termIssues = [];
    const summary = summaryPage ? parseSummaryPage(pages[summaryPage - 1], yearNo, termNo, termIssues) : null;
    issues.push(...termIssues.map(i => ({ ...i, term: termCode })));
    const details = parseDetails(detailPages.map(n => pages[n - 1]));
    const detailMap = new Map(details.map(d => [d.code, d]));
    const courses = [];
    if (summary) {
      for (const r of summary.rows.filter(r => r.kind === 'COURSE')) courses.push(toCourse(r, null, detailMap));
      for (const r of summary.optional) courses.push(toCourse(r, r.optionGroup, detailMap));
      for (const c of courses) {
        if (c.course_type !== 'VIVA' && !c.description) {
          issues.push({ level: 'info', term: termCode, where: termCode, message: `No detailed content section found for ${c.course_code}.` });
        }
      }
    }
    const pagesForView = [...new Set([summaryPage, ...detailPages].filter(Boolean))];
    const viewText = pagesForView.map(n => cleanPageText(pages[n - 1].text)).join('\n\n');
    return {
      termCode, yearNo, termNo, title: `Year-${yearNo}, Term-${termNo}`, summaryPage, detailPages, pages: pagesForView,
      courses, optionalSlots: summary ? summary.rows.filter(r => r.kind === 'OPTIONAL_SLOT') : [],
      stated: summary ? summary.stated : null, sums: summary ? summary.sums : null, loadLine: summary ? summary.loadLine : null, text: viewText,
    };
  });

  return { sessionLabel, totalPages: total, generalPages, terms, issues,
    ok: !issues.some(i => i.level === 'error') && terms.every(t => t.courses.length > 0) };
}

function toCourse(r, optionGroup, detailMap) {
  const d = detailMap.get(r.code);
  return {
    serial_no: r.serial, course_code: r.code, title: r.title || (d && d.title) || r.code, prerequisite: r.prerequisite || null,
    theory_hours: r.theory, lab_hours: r.lab, lab_hours_text: r.labText, credit: r.credit, course_type: r.type,
    option_group: optionGroup, contact_hours_text: d ? d.contactHours : null, description: d ? d.description : null,
    detail_pages: d ? d.pages.join(',') : null, detail_title: d ? d.title : null,
  };
}

module.exports = { extractPages, parseSyllabus, parseSummaryPage, parseDetails, cleanPageText, splitRows, parseRow };
