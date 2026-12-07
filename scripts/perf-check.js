'use strict';
/**
 * Timing check with FICTIONAL data in a temporary folder; real data is never touched.
 * Builds a department-sized data set (extra sessions with 90 imported students each, a 95-student course and a
 * sign-in account for every student), then times imports, account creation, search, attendance for the whole
 * class (also with every mark sent at the same moment), the assessment table, exports, reports, a notice to
 * everyone and a burst of requests from several people using the same course. It ends with the size of the web
 * app that a phone downloads. Passwords are hashed at the production cost (11), as on the real server.
 * The numbers depend on the machine: run it on the server itself.
 * Usage: node scripts/perf-check.js [--sessions=12] [--concurrency=50] [--signins=30]
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { performance } = require('perf_hooks');
const { prepare, startApp, removeDir, server } = require('../tests/helpers');

const args = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=') || true]; }));
const SESSIONS = Number(args.sessions || 12);
const CONCURRENCY = Number(args.concurrency || 50);
const SIGNINS = Number(args.signins || 30);
const PER_SESSION = 90;

/** Size of the built web app: what a phone downloads on the first visit, and all page scripts together. */
function webAppSize() {
  const dist = path.join(__dirname, '..', 'client', 'dist');
  const index = path.join(dist, 'index.html');
  if (!fs.existsSync(index)) return null;
  const html = fs.readFileSync(index, 'utf8');
  const firstVisit = [index, ...[...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.(?:js|css))"/g)].map(m => path.join(dist, m[1]))];
  const everything = fs.readdirSync(path.join(dist, 'assets')).filter(f => /\.(js|css)$/.test(f)).map(f => path.join(dist, 'assets', f));
  const kb = (list, gzip) => Math.round(list.reduce((n, p) => n + (gzip ? zlib.gzipSync(fs.readFileSync(p)).length : fs.statSync(p).size), 0) / 1024);
  return { firstRaw: kb(firstVisit, false), firstGzip: kb(firstVisit, true), allRaw: kb(everything, false), allGzip: kb(everything, true), files: everything.length };
}

(async () => {
  const { dir } = prepare({ env: { PASSWORD_HASH_COST: '11' } });
  const app = await startApp();
  const rows = [];
  const timed = async (label, fn) => {
    const t = performance.now();
    const r = await fn();
    rows.push([label, performance.now() - t]);
    if (r && r.status >= 400) throw new Error(`${label}: ${r.status} ${r.text.slice(0, 300)}`);
    return r;
  };
  /** Runs fn while another person keeps using the portal, and records how long each of their requests waits. */
  const observed = async fn => {
    let busy = true;
    const waits = [];
    const other = app.client();
    const watcher = (async () => {
      while (busy) {
        const t0 = performance.now();
        await other.get('/api/health');
        waits.push(performance.now() - t0);
        await new Promise(r => setTimeout(r, 50));
      }
    })();
    try { return { result: await fn(), waits }; } finally { busy = false; await watcher; }
  };
  const longest = waits => `${Math.round(Math.max(...waits))} ms (${waits.length} requests)`;
  const csv = (prefix, n) => ['Name,Registration Number,Father Name,Mother Name,Contact Number,District']
    .concat(Array.from({ length: n }, (_, i) => `${prefix} Student ${i + 1},${prefix}-${String(i + 1).padStart(4, '0')},${prefix} Father ${i + 1},${prefix} Mother ${i + 1},017${String(i + 1).padStart(8, '0')},Pabna`)).join('\n');
  const importInto = async (c, sessionId, prefix, n, label) => {
    const form = new FormData();
    form.append('session_id', sessionId);
    form.append('file', new Blob([csv(prefix, n)], { type: 'text/csv' }), 'students.csv');
    const pre = await timed(`${label}: preview`, () => c.request('POST', '/api/students/import', { form }));
    await timed(`${label}: confirm`, () => c.post(`/api/students/import/${pre.body.id}/confirm`, { rows: pre.body.rows }));
  };
  try {
    const admin = app.client(); await admin.login('admin');
    const teacher = app.client(); await teacher.login('teacher1');
    const course = app.db.get(`SELECT o.*, s.session_id FROM course_offerings o JOIN semesters s ON s.id = o.semester_id JOIN academic_sessions a ON a.id = s.session_id
      WHERE o.course_code = 'CSE 1101' AND a.name = '2025-2026' AND s.status = 'RUNNING'`);
    const inCourse = () => app.db.get('SELECT COUNT(*) AS n FROM enrollments WHERE offering_id = ?', course.id).n;
    await importInto(admin, course.session_id, 'PERFRUN', 95 - inCourse(), `Import into the running session (${95 - inCourse()} rows)`);

    const firstYear = app.db.get('SELECT MIN(start_year) AS y FROM academic_sessions').y;
    for (let k = 1; k <= SESSIONS; k++) {
      const s = await admin.post('/api/sessions', { startYear: firstYear - k });
      if (s.status !== 201) throw new Error(s.text);
      await importInto(admin, s.body.id, `PERF${k}`, PER_SESSION, k === 1 ? `Import ${PER_SESSION} rows into a new session` : `Import ${PER_SESSION} rows (session ${k})`);
    }
    const total = app.db.get('SELECT COUNT(*) AS n FROM students').n;
    const enrolled = inCourse();
    console.log(`Data set: ${total} students in ${app.db.get('SELECT COUNT(*) AS n FROM academic_sessions').n} sessions; CSE 1101 has ${enrolled} students.\n`);

    // Sign-in accounts. The running session's new students get real accounts through the API, which is timed.
    // The older sessions' students get accounts written straight into the database with one shared password hash:
    // hashing about a thousand passwords takes roughly two minutes and is not what this check measures.
    const newcomers = app.db.get('SELECT COUNT(*) AS n FROM students s LEFT JOIN users u ON u.student_id = s.id WHERE s.session_id = ? AND u.id IS NULL', course.session_id).n;
    const made = await observed(() => timed(`Create sign-in accounts for ${newcomers} students`, () => admin.post('/api/students/accounts', { session_id: course.session_id })));
    const created = made.result;
    const hash = app.db.get("SELECT password_hash FROM users WHERE role = 'STUDENT' LIMIT 1").password_hash;
    const stamp = new Date().toISOString();
    app.db.tx(() => {
      for (const st of app.db.all('SELECT s.* FROM students s LEFT JOIN users u ON u.student_id = s.id WHERE u.id IS NULL')) {
        app.db.insert('users', { id: crypto.randomUUID(), username: st.roll_no, password_hash: hash, role: 'STUDENT', status: 'ACTIVE', display_name: st.name,
          department_id: st.department_id, student_id: st.id, must_change_password: 1, created_at: stamp, updated_at: stamp });
      }
    });

    await timed(`Student list, page 1 (${total} students)`, () => admin.get('/api/students?page=1&pageSize=50'));
    await timed('Student search by name', () => admin.get('/api/students?q=Student%2077'));
    await timed('Student search by roll prefix', () => admin.get('/api/students?q=2601'));
    await timed(`Student export, Excel (${total} rows)`, () => admin.get('/api/students/export?format=xlsx&columns=roll_no,name,registration_no,district'));

    const today = server('core/time').today();
    const entries = app.db.all('SELECT student_id FROM enrollments WHERE offering_id = ?', course.id).map(e => ({ studentId: e.student_id, status: 'P' }));
    await timed(`Start attendance (${enrolled} students)`, () => teacher.post(`/api/attendance/${course.id}/start`, { date: today }));
    await timed(`Mark all ${enrolled} present at once`, () => teacher.post(`/api/attendance/${course.id}/bulk`, { date: today, entries }));
    await timed('Change one mark (mobile view)', () => teacher.post(`/api/attendance/${course.id}/mark`, { date: today, student_id: entries[0].studentId, status: 'A' }));
    // Concurrent attendance entry: every student's mark is sent at the same moment, as from several devices.
    const together = entries.map((e, i) => ({ id: e.studentId, status: i % 4 ? 'P' : 'A' }));
    const t1 = performance.now();
    const sent = await Promise.all(together.map(x => teacher.post(`/api/attendance/${course.id}/mark`, { date: today, student_id: x.id, status: x.status })));
    rows.push([`Mark ${enrolled} students at the same moment`, performance.now() - t1]);
    const stored = new Map(app.db.all('SELECT student_id, status FROM attendance_records WHERE offering_id = ? AND class_date = ?', course.id, today).map(r => [r.student_id, r.status]));
    const marksRefused = sent.filter(r => r.status !== 200).length;
    const marksWrong = together.filter(x => stored.get(x.id) !== x.status).length;

    await timed(`Assessment table (${enrolled} students)`, () => teacher.get(`/api/assessment/${course.id}`));
    await timed('Assessment export, PDF', () => teacher.get(`/api/assessment/${course.id}/export?format=pdf`));
    await timed('Reports: students', () => admin.get('/api/reports/students'));
    await timed('Reports: attendance', () => admin.get('/api/reports/attendance'));
    await timed('Report export, PDF (course-wise attendance)', () => admin.get('/api/reports/export/attendance-courses?format=pdf'));
    await timed('Admin dashboard', () => admin.get('/api/home'));

    // Students of the new batch sign in with their temporary passwords at the same moment; another person's request
    // is sent right after theirs.
    const batch = created.body.slice(0, SIGNINS);
    const other = app.client();
    const t2 = performance.now();
    const logins = Promise.all(batch.map(a => app.client().post('/api/auth/login', { username: a.username, password: a.temporary_password })));
    const otherWait = other.get('/api/health').then(() => performance.now() - t2);
    const signinFailed = (await logins).filter(r => r.status !== 200).length;
    const signinAll = performance.now() - t2;
    const waitedBehind = await otherWait;

    const accounts = app.db.get("SELECT COUNT(*) AS n FROM users WHERE status = 'ACTIVE'").n;
    const notice = await timed(`Notice to everyone (${accounts} accounts)`, () => admin.post('/api/notices', {
      title: 'Timing check notice', body: 'Fictional notice for the timing check.', category: 'DEPARTMENT', audience: 'ALL' }));
    const reached = app.db.get("SELECT COUNT(*) AS n FROM notifications WHERE source_type = 'notice' AND source_id = ?", notice.body.id).n;

    // Several people using the same course at once: the teacher, the Admin and signed-in students of the course.
    const online = [];
    for (const u of app.db.all(`SELECT u.username FROM users u JOIN enrollments e ON e.student_id = u.student_id
        WHERE e.offering_id = ? AND u.must_change_password = 0 AND u.status = 'ACTIVE' ORDER BY u.username LIMIT 8`, course.id)) {
      const c = app.client(); await c.login(u.username); online.push(c);
    }
    const requests = [
      () => teacher.get(`/api/assessment/${course.id}`),
      () => admin.get('/api/students?page=1&pageSize=50'),
      ...online.flatMap(c => [() => c.get(`/api/courses/${course.id}/resources`), () => c.get('/api/me/assessment')]),
    ];
    const t = performance.now();
    const burst = await Promise.all(Array.from({ length: CONCURRENCY }, (_, i) => {
      const t0 = performance.now();
      return requests[i % requests.length]().then(r => ({ status: r.status, ms: performance.now() - t0 }));
    }));
    const all = performance.now() - t;
    const ms = burst.map(b => b.ms).sort((a, b) => a - b);
    const failed = burst.filter(b => b.status !== 200).length;

    console.log('Operation'.padEnd(56), 'Time');
    for (const [label, v] of rows) console.log(label.padEnd(56), `${Math.round(v)} ms`);
    console.log(`\nWhile the accounts were created, another person's requests waited at most ${longest(made.waits)}.`);
    console.log(`${batch.length} students signing in at the same moment: all done in ${Math.round(signinAll)} ms, failed ${signinFailed};`,
      `another person's request sent right after them was answered after ${Math.round(waitedBehind)} ms.`);
    console.log(`Marks sent at the same moment: ${enrolled}; refused ${marksRefused}; stored wrongly ${marksWrong}.`);
    console.log(`Notice to everyone: ${reached} in-app notifications created.`);
    console.log(`${CONCURRENCY} requests at the same moment from ${2 + online.length} people using CSE 1101 (assessment table, student list,`,
      `course resources, own marks): all done in ${Math.round(all)} ms; median ${Math.round(ms[Math.floor(ms.length / 2)])} ms,`,
      `slowest ${Math.round(ms[ms.length - 1])} ms, failed ${failed}.`);
    const size = webAppSize();
    if (size) {
      console.log(`Web app download: first visit ${size.firstRaw} kB (${size.firstGzip} kB compressed);`,
        `all ${size.files} script and style files together ${size.allRaw} kB (${size.allGzip} kB compressed). Each page loads only its own part.`);
    } else console.log('Web app download: not measured (run "npm run build" first).');
  } finally {
    await app.stop();
    removeDir(dir);
  }
})().catch(e => { console.error(e.message); process.exit(1); });
