'use strict';
/**
 * Fills a SEPARATE demo database with fictional sample data so the portal can be tried out.
 * Nothing here is real: teachers, students, phone numbers and semester dates are invented for the
 * demo and are only ever written to the demo folder (default storage-demo/), never to storage/.
 *
 *   npm run seed:demo               create the demo data
 *   npm run seed:demo -- --reset    delete the previous demo data and create it again
 *   npm run demo                    start the server on the demo data
 *
 * All demo accounts share one password: DEMO_PASSWORD if set, otherwise a generated one that is
 * printed once at the end. Demo accounts do not have to change it at first sign-in.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DEMO_DIR = path.resolve(ROOT, process.env.DEMO_DATA_DIR || 'storage-demo');
const MARKER = path.join(DEMO_DIR, '.demo-data');

if (DEMO_DIR === path.resolve(ROOT, 'storage')) { console.error('Refusing to put demo data into the main storage folder.'); process.exit(1); }
if (fs.existsSync(DEMO_DIR) && fs.readdirSync(DEMO_DIR).length) {
  if (!process.argv.includes('--reset')) { console.error(`Demo data already exists in ${DEMO_DIR}.\nRun "npm run seed:demo -- --reset" to recreate it.`); process.exit(1); }
  if (!fs.existsSync(MARKER)) { console.error(`${DEMO_DIR} was not created by this script (no .demo-data marker), so it is not deleted.`); process.exit(1); }
  fs.rmSync(DEMO_DIR, { recursive: true, force: true });
}
fs.mkdirSync(DEMO_DIR, { recursive: true });
fs.writeFileSync(MARKER, 'Created by scripts/seed-demo.js — fictional demo data only.\n');

process.env.SKIP_ENV_FILE = '1';
process.env.DATA_DIR = DEMO_DIR;
process.env.DISABLE_TEACHER_SYNC_NETWORK = 'true';
process.env.DISABLE_SCHEDULER = 'true';

const db = require('../server/core/db');
const time = require('../server/core/time');
const auth = require('../server/core/auth');

// Deterministic pseudo-random numbers so every demo looks the same.
let seed = 20240607;
const rand = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = arr => arr[Math.floor(rand() * arr.length)];
const warnings = [];
const step = (label, fn) => { try { return fn(); } catch (e) { warnings.push(`${label}: ${e.message}`); return null; } };
const stepAsync = async (label, fn) => { try { return await fn(); } catch (e) { warnings.push(`${label}: ${e.message}`); return null; } };

// Fictional teachers, published through a synthetic copy of the official list page so they enter the
// directory the only allowed way: website sync + Admin approval.
const TEACHERS = [
  ['90001', 'Demo Teacher Alpha', 'Professor', 'Ph.D. in Computer Science (Demo University)', 'Machine Learning, Data Mining', 21],
  ['90002', 'Demo Teacher Beta', 'Associate Professor', 'Ph.D. in Computer Engineering (Demo University)', 'Computer Networks, IoT', 12],
  ['90003', 'Demo Teacher Gamma', 'Assistant Professor', 'M.Sc. in Computer Science (Demo University)', 'Software Engineering', 6],
  ['90004', 'Demo Teacher Delta', 'Assistant Professor', 'M.Sc. in CSE (Demo University)', 'Image Processing, Computer Vision', 8],
  ['90005', 'Demo Teacher Epsilon', 'Lecturer', 'B.Sc. in CSE (Demo University)', 'Algorithms, Competitive Programming', 2],
  ['90006', 'Demo Teacher Zeta', 'Lecturer', 'B.Sc. in CSE (Demo University)', 'Databases, Web Systems', 1],
];
const card = ([id, name, desig, qual, research, pubs]) => `
  <div class="card"><div class="front"></div>
    <p><b>Qualification:</b></p><p class="small">${qual}</p>
    <p><b>Research Area:</b></p><p class="small">${research}</p>
    <p><i class="fa fa-envelope"></i> ${name.toLowerCase().replace(/\s+/g, '.')}@example.edu (Office)</p>
    <p>Total Publications: <span class="badge">${pubs}</span></p>
    <h4><a href="https://pust.ac.bd/academic/departments/dept_teachers/dept_teachers_profile/${id}">${name}<br><span>${desig}</span></a></h4>
  </div>`;
const FIXTURE = `<html><body><h2>Faculty Members</h2>${TEACHERS.slice(0, 5).map(card).join('')}
  <h2>Faculty Members (Contractual)</h2>${TEACHERS.slice(5).map(card).join('')}
  <h2><i class="fa fa-users"></i> Officers</h2>${card(['99999', 'Demo Officer (must be ignored)', 'Section Officer', 'B.A.', 'None', 0])}</body></html>`;

const DISTRICTS = ['Pabna', 'Rajshahi', 'Dhaka', 'Bogura', 'Sirajganj', 'Natore', 'Kushtia', 'Rangpur'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const weekday = date => DAY_NAMES[new Date(`${date}T00:00:00Z`).getUTCDay()];

(async () => {
  db.open();
  await require('../server/bootstrap').ensureBaseData();
  const users = require('../server/services/users');
  const academic = require('../server/services/academic');
  const students = require('../server/services/students');
  const teacherSync = require('../server/services/teacherSync');
  const routine = require('../server/services/routine');

  users.bootstrapAdmin({ username: 'admin', display_name: 'Demo Administrator' });
  const admin = db.get("SELECT * FROM users WHERE username = 'admin'");
  console.log(`Demo data folder: ${DEMO_DIR}`);

  // 1. Teachers (sync from the synthetic page, then approve).
  await stepAsync('teacher sync', async () => {
    const r = await teacherSync.runSync({ user: admin, fetcher: async url => (/dept_teachers_profile/.test(url) ? '' : FIXTURE) });
    const ids = teacherSync.listChanges({ status: 'PENDING' }).map(c => c.id);
    teacherSync.reviewMany(ids, { approve: true, note: 'Demo data' }, admin);
    console.log(`• Teachers: ${r.fetched} read from the synthetic page and approved (the officer was ignored).`);
  });
  const teachers = db.all('SELECT * FROM teachers WHERE is_active = 1 ORDER BY official_profile_id');

  // 2. Two sessions with demo semester dates (relative to today so the demo always has running semesters).
  const today = time.today();
  const year = Number(today.slice(0, 4));
  const d = n => time.addDays(today, n);
  const semesters = sid => db.all('SELECT * FROM semesters WHERE session_id = ? ORDER BY seq', sid);
  const sA = step('session A', () => academic.createSession({ startYear: year - 2 }, admin));
  const sB = step('session B', () => academic.createSession({ startYear: year - 1 }, admin));
  const setDates = (sem, a, b) => step(`dates ${sem.name}`, () => academic.updateSemesterDates(sem.id, { start_date: d(a), end_date: d(b), version: sem.version }, admin));
  [[-660, -480], [-460, -280], [-260, -80], [-60, 120]].forEach(([a, b], i) => setDates(semesters(sA.id)[i], a, b));
  setDates(semesters(sB.id)[0], -30, 150);
  step('lifecycle', () => academic.lifecycleTick());
  console.log(`• Sessions: ${sA.name} and ${sB.name}, with demo semester dates.`);

  // 3. Students.
  let n = 0;
  const addStudents = (s, count) => {
    const ids = [];
    for (let i = 1; i <= count; i++) {
      n++;
      const st = step(`student ${n}`, () => students.create({
        session_id: s.id, registration_no: `DEMO-${s.start_year}-${String(i).padStart(3, '0')}`, name: `Demo Student ${String(n).padStart(2, '0')}`,
        father_name: `Demo Father ${String(n).padStart(2, '0')}`, mother_name: `Demo Mother ${String(n).padStart(2, '0')}`,
        contact_no: `0170000${String(1000 + n).slice(-4)}`, district: pick(DISTRICTS), present_address: 'Demo Hall, Demo Campus', permanent_address: 'Demo Village, Demo Upazila',
      }, admin, { silent: true }));
      if (st) ids.push(st.id);
    }
    return ids;
  };
  const idsA = addStudents(sA, 12);
  const idsB = addStudents(sB, 10);
  console.log(`• Students: ${idsA.length} in ${sA.name}, ${idsB.length} in ${sB.name}.`);

  // 4. Accounts.
  teachers.forEach((t, i) => step(`teacher account ${t.name}`, () => users.createAccount({ role: 'TEACHER', teacher_id: t.id, username: `teacher${i + 1}` }, admin)));
  step('staff account', () => users.createAccount({ role: 'STAFF', username: 'staff', display_name: 'Demo Office Staff' }, admin));
  await stepAsync('student accounts A', () => students.provisionAccounts({ sessionId: sA.id, studentIds: idsA }, admin));
  await stepAsync('student accounts B', () => students.provisionAccounts({ sessionId: sB.id, studentIds: idsB }, admin));
  const password = process.env.DEMO_PASSWORD || auth.temporaryPassword();
  db.run('UPDATE users SET password_hash = ?, must_change_password = 0', auth.hashPassword(password));

  // 5. Class routine for the running semesters.
  const running = db.all("SELECT * FROM semesters WHERE status = 'RUNNING' ORDER BY seq DESC");
  const cfg = routine.config();
  const draft = step('routine draft', () => routine.createDraft(admin, { title: 'Class Routine (demo)' }));
  const slotDays = new Map();
  if (draft && running.length) {
    step('routine semesters', () => routine.setDraftSemesters(draft.id, running.map(s => s.id), admin));
    const periods = cfg.periods;
    const busy = new Set();
    let tIdx = 0;
    const place = (o, span, teacherId, rooms, avoidDays) => {
      for (const day of cfg.days.filter(x => !avoidDays.has(x)).concat(cfg.days.filter(x => avoidDays.has(x)))) {
        for (let i = 0; i + span <= periods.length; i++) {
          const ps = periods.slice(i, i + span);
          if (ps.some(p => p.isBreak)) continue;
          const keys = ps.flatMap(p => [`S|${o.semester_id}|${day}|${p.id}`, ...(teacherId ? [`T|${teacherId}|${day}|${p.id}`] : [])]);
          if (keys.some(k => busy.has(k))) continue;
          for (const room of rooms) {
            const rk = ps.map(p => `R|${room}|${day}|${p.id}`);
            if (rk.some(k => busy.has(k))) continue;
            const ok = step(`slot ${o.course_code}`, () => routine.addSlot(draft.id, { offering_id: o.id, day, period_id: ps[0].id, span, room, teacher_id: teacherId }, admin));
            if (!ok) return false;
            [...keys, ...rk].forEach(k => busy.add(k));
            avoidDays.add(day);
            return true;
          }
        }
      }
      return false;
    };
    for (const sem of running) {
      const offerings = db.all("SELECT * FROM course_offerings WHERE semester_id = ? AND is_active = 1 AND course_type IN ('THEORY', 'LAB') ORDER BY course_code", sem.id);
      for (const o of offerings) {
        const teacherId = /^CSE/i.test(o.course_code) && teachers.length ? teachers[tIdx++ % teachers.length].id : null;
        const days = new Set();
        if (o.course_type === 'LAB') place(o, Math.min(3, Math.max(2, Math.round(o.required_weekly_hours || 3))), teacherId, cfg.labRooms, days);
        else for (let k = 0; k < Math.min(3, Math.max(2, Math.round(o.required_weekly_hours || 3))); k++) place(o, 1, teacherId, cfg.theoryRooms, days);
        slotDays.set(o.id, { days, teacherId });
      }
    }
    const pub = step('routine publish', () => routine.publish(draft.id, admin, { acknowledgeWarnings: true, effective_from: running.map(s => s.start_date).sort()[0] }));
    if (pub) console.log(`• Class routine published for ${running.length} running semester(s) (non-CSE courses are left without a teacher on purpose).`);
  }

  // 6. Attendance, regular assessment, resources and chat for courses taught by demo teachers.
  const attendance = require('../server/services/attendance');
  const assessment = require('../server/services/assessment');
  const resources = require('../server/services/resources');
  const chat = require('../server/services/chat');
  let marked = 0;
  for (const [offeringId, { days, teacherId }] of slotDays) {
    if (!teacherId) continue;
    const tu = db.get('SELECT * FROM users WHERE teacher_id = ?', teacherId);
    const o = db.get('SELECT o.*, s.start_date FROM course_offerings o JOIN semesters s ON s.id = o.semester_id WHERE o.id = ?', offeringId);
    const roster = db.all("SELECT student_id FROM enrollments WHERE offering_id = ? AND status <> 'DROPPED'", offeringId).map(r => r.student_id);
    const dates = [];
    for (let k = 35; k >= 1; k--) { const day = d(-k); if (day >= o.start_date && days.has(weekday(day))) dates.push(day); }
    for (const day of dates.slice(-6)) {
      if (!step(`attendance start ${o.course_code} ${day}`, () => attendance.start(offeringId, day, tu))) continue;
      for (const sid of roster) if (step(`attendance mark ${o.course_code}`, () => attendance.mark(offeringId, day, sid, rand() < 0.82 ? 'P' : 'A', tu, { advance: false }))) marked++;
    }
    if (o.course_type === 'THEORY') {
      for (const sid of roster) step(`assessment ${o.course_code}`, () => assessment.updateMarks(offeringId, sid, { ct1: 4 + Math.floor(rand() * 7), ct2: 3 + Math.floor(rand() * 8) }, tu));
    }
    await stepAsync(`resource ${o.course_code}`, () => resources.create(offeringId, tu, { title: `${o.course_code} course outline`, category: 'LECTURE_NOTE', description: 'Weekly topics, reading list and class-test plan for this course (demo text).' }, null));
    const room = db.get('SELECT id FROM chat_rooms WHERE offering_id = ?', offeringId);
    if (room) {
      step(`chat ${o.course_code}`, () => chat.post(room.id, tu, { body: `Welcome to ${o.course_code}. Questions about the course can be asked here.` }));
      const su = roster.length ? db.get('SELECT * FROM users WHERE student_id = ?', roster[0]) : null;
      if (su) step(`chat reply ${o.course_code}`, () => chat.post(room.id, su, { body: 'Thank you. Will the first class test cover chapters 1 and 2?' }));
    }
  }
  console.log(`• Attendance: ${marked} marks over the last few class days; class-test marks and course outlines added.`);

  // 7. Exam routine for the higher running semester (draft dates after the semester ends), published.
  const exams = require('../server/services/exams');
  const semA = running.find(s => s.session_id === sA.id);
  if (semA) {
    const theory = db.all("SELECT * FROM course_offerings WHERE semester_id = ? AND is_active = 1 AND course_type = 'THEORY' ORDER BY course_code", semA.id);
    theory.forEach((o, i) => step(`exam ${o.course_code}`, () => exams.schedule({ offering_id: o.id, exam_type: 'THEORY', exam_date: time.addDays(semA.end_date, 7 + i * 3), start_time: '10:00', end_time: '13:00', room: '501' }, admin)));
    step('exam publish', () => exams.publish({ semester_id: semA.id, exam_type: 'THEORY' }, admin));
    console.log(`• Exam routine: ${theory.length} theory exams scheduled and published for ${semA.name}.`);
  }

  // 8. Notices.
  const notices = require('../server/services/notices');
  step('notice 1', () => notices.create({ title: 'Welcome to the demo portal', body: 'This portal contains fictional demo data only. Explore the routine, attendance, assessment, resources and notices.', category: 'DEPARTMENT', audience: 'ALL' }, admin));
  step('notice 2', () => notices.create({ title: 'Class test schedule (demo)', body: 'Class tests for running courses will be announced by the course teachers.', category: 'DEPARTMENT', audience: 'SESSION', session_id: sB.id }, admin));

  const rolls = sid => db.all('SELECT roll_no FROM students WHERE session_id = ? ORDER BY roll_no', sid).map(r => r.roll_no);
  const rA = rolls(sA.id); const rB = rolls(sB.id);
  db.close();
  console.log('\nDemo accounts (all use the same password):');
  console.log('  admin                 Admin');
  console.log('  staff                 Staff');
  console.log(`  teacher1 … teacher${teachers.length}    Teachers`);
  if (rA.length) console.log(`  ${rA[0]} … ${rA[rA.length - 1]}       Students of ${sA.name} (username = roll number)`);
  if (rB.length) console.log(`  ${rB[0]} … ${rB[rB.length - 1]}       Students of ${sB.name}`);
  console.log(process.env.DEMO_PASSWORD ? '  Password: the value of DEMO_PASSWORD' : `  Password: ${password}   (shown only now; run the seed again with --reset to get a new one)`);
  console.log('\nStart the demo server with: npm run demo');
  if (warnings.length) { console.log(`\n${warnings.length} step(s) were skipped:`); for (const w of warnings) console.log(`  - ${w}`); }
})().catch(e => { console.error(e); process.exit(1); });
