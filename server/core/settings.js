'use strict';
/**
 * Configurable settings with documented defaults. Institutional rules carry their
 * source. Rules not verified against an official document are flagged
 * `requiresConfirmation: true` and shown as such in the Control Panel.
 */
const { db } = require('./db');
const time = require('./time');

const DEFAULTS = {
  institution: {
    universityName: 'Pabna University of Science and Technology',
    universityAddress: 'Pabna-6300, Bangladesh',
    departmentName: 'Department of Computer Science and Engineering',
    departmentShort: 'CSE',
  },

  // Roll format YYDDRR. The specification's examples (22-23 session -> 2301xx) use the
  // second year of the session; set yearSource to FIRST_YEAR if the rule text applies instead.
  roll: { departmentCode: '01', yearSource: 'SECOND_YEAR', serialDigits: 2, requiresConfirmation: true,
    note: 'Specification text says "session starting year" but its examples (22-23 -> 230101) use the second year. Default follows the examples.' },

  // Official grading scale — Syllabus for B.Sc. Engineering (Session 2017-2018), Section 9.1, page 9.
  gradingScale: {
    source: 'Official CSE syllabus (Session 2017-2018), Section 9.1 "Letter Grade and Grade Point", page 9',
    requiresConfirmation: false,
    bands: [
      { minPercent: 80, grade: 'A+', gradePoint: 4.00, interpretation: 'Outstanding' },
      { minPercent: 75, grade: 'A', gradePoint: 3.75, interpretation: 'Excellent' },
      { minPercent: 70, grade: 'A-', gradePoint: 3.50, interpretation: 'Very Good' },
      { minPercent: 65, grade: 'B+', gradePoint: 3.25, interpretation: 'Good' },
      { minPercent: 60, grade: 'B', gradePoint: 3.00, interpretation: 'Satisfactory' },
      { minPercent: 55, grade: 'B-', gradePoint: 2.75, interpretation: 'Below Satisfactory' },
      { minPercent: 50, grade: 'C+', gradePoint: 2.50, interpretation: 'Average' },
      { minPercent: 45, grade: 'C', gradePoint: 2.25, interpretation: 'Pass' },
      { minPercent: 40, grade: 'D', gradePoint: 2.00, interpretation: 'Poor' },
      { minPercent: 0, grade: 'F', gradePoint: 0.00, interpretation: 'Fail' },
    ],
  },

  // Attendance marks — same syllabus, Section 8.6 "Class Participation", page 9 (marks out of 10).
  attendanceRule: {
    source: 'Official CSE syllabus (Session 2017-2018), Section 8.6 "Class Participation", page 9',
    maxMarks: 10,
    // The syllabus bands are whole percentages (e.g. "85% to 89%"). A fractional percentage
    // such as 89.5% is compared as-is (it is below 90, so it earns 9). Change to ROUND if the
    // department rounds percentages before applying the table.
    percentRounding: 'NONE',
    requiresConfirmation: true,
    note: 'Bands are from the syllabus; how fractional percentages are rounded is not stated in the syllabus and needs department confirmation.',
    bands: [
      { minPercent: 90, marks: 10 },
      { minPercent: 85, marks: 9 },
      { minPercent: 80, marks: 8 },
      { minPercent: 75, marks: 7 },
      { minPercent: 70, marks: 6 },
      { minPercent: 65, marks: 5 },
      { minPercent: 60, marks: 4 },
      { minPercent: 0, marks: 0 },
    ],
  },

  // Regular assessment structure (from the project specification; theory courses in the
  // syllabus §8.4 allot 10% class participation + 20% class tests = 30% continuous assessment).
  assessment: { ctMax: 10, ctCount: 3, bestOf: 2, attendanceMax: 10, totalMax: 30 },

  attendance: { lowAttendanceWarningPercent: 60 },

  // Routine grid copied from the previous routine project (server/utils/scheduleConfig.js):
  // 7 one-hour periods 09:00-17:00 with the 13:00-14:00 break, rooms 501-504, ACL, S/W, Network Lab.
  // Days: the specification says Saturday-Thursday; the previous project used Saturday-Wednesday.
  routine: {
    source: 'Previous routine project (CSE_OFFICIAL_FRESH/server/utils/scheduleConfig.js)',
    days: ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'],
    daysRequireConfirmation: true,
    periods: [
      { id: 'p1', label: '1st', start: '09:00', end: '10:00' },
      { id: 'p2', label: '2nd', start: '10:00', end: '11:00' },
      { id: 'p3', label: '3rd', start: '11:00', end: '12:00' },
      { id: 'p4', label: '4th', start: '12:00', end: '13:00' },
      { id: 'break', label: 'BREAK', start: '13:00', end: '14:00', isBreak: true },
      { id: 'p5', label: '5th', start: '14:00', end: '15:00' },
      { id: 'p6', label: '6th', start: '15:00', end: '16:00' },
      { id: 'p7', label: '7th', start: '16:00', end: '17:00' },
    ],
    theoryRooms: ['501', '502', '503', '504'],
    labRooms: ['ACL', 'S/W', 'Network Lab'],
    signatures: ['Member Secretary, Academic Routine Committee, Department of CSE, PUST', 'Chairman, Department of Computer Science and Engineering, PUST'],
  },

  reminders: { leadMinutes: 5, repeatMinutes: 15 },

  notifications: { emailCategories: ['ACADEMIC', 'SYSTEM'], defaultQuietHours: null },

  backup: { enabled: true, intervalHours: 24, retainCount: 14, includeUploads: true, restoreTestIntervalDays: 7 },

  teacherSync: {
    enabled: true,
    intervalHours: 24,
    departmentsUrl: 'https://pust.ac.bd/academic/departments',
    teacherListUrl: 'https://pust.ac.bd/academic/departments/dept_teachers/{code}',
    profileUrl: 'https://pust.ac.bd/academic/departments/dept_teachers/dept_teachers_profile/{id}',
    departmentCode: 'D01',
    fetchProfiles: true,
  },

  uploads: {
    maxSizeMB: 25,
    resourceExtensions: ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'csv', 'txt', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'zip'],
  },
};

const cache = new Map();

function get(key) {
  if (cache.has(key)) return cache.get(key);
  const row = db().prepare('SELECT value_json FROM settings WHERE key = ?').get(key);
  const value = row ? { ...DEFAULTS[key], ...JSON.parse(row.value_json) } : DEFAULTS[key];
  cache.set(key, value);
  return value;
}

function set(key, value, userId) {
  if (!(key in DEFAULTS)) throw new Error('Unknown setting ' + key);
  db().prepare(`INSERT INTO settings (key, value_json, updated_by, updated_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_by = excluded.updated_by, updated_at = excluded.updated_at`)
    .run(key, JSON.stringify(value), userId || null, time.iso());
  cache.delete(key);
  return get(key);
}

function all() {
  const out = {};
  for (const k of Object.keys(DEFAULTS)) out[k] = get(k);
  return out;
}

const clearCache = () => cache.clear();

module.exports = { DEFAULTS, get, set, all, clearCache };
