const crypto = require('crypto');
const { db } = require('./schema');
const { CURRICULUM_COURSES } = require('./curriculumData');

function syncCurriculumDatabase() {
  console.log('Starting full sync of curriculum and course outline entries...');

  const officialMap = new Map();
  for (const c of CURRICULUM_COURSES) {
    const norm = c.courseCode.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    officialMap.set(norm, c);
  }

  const allCourses = db.prepare('SELECT id, course_code, semester_id, syllabus_outline FROM courses').all();

  const updateCourseStmt = db.prepare(`
    UPDATE courses
    SET course_title = ?,
        credit_hours = ?,
        course_type = ?,
        year = ?,
        semester = ?,
        term_code = ?,
        is_optional = ?,
        elective_group = ?,
        syllabus_outline = ?
    WHERE id = ?
  `);

  const deleteOutlineStmt = db.prepare(`DELETE FROM course_outline_entries WHERE course_id = ?`);
  const insertOutlineStmt = db.prepare(`
    INSERT INTO course_outline_entries (
      id, course_id, sequence_no, co_code, topic, theory_contact_hours, lab_contact_hours
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  let coursesUpdated = 0;
  let outlinesInserted = 0;

  const runSync = db.transaction(() => {
    for (const row of allCourses) {
      const norm = row.course_code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      const official = officialMap.get(norm);

      if (official) {
        updateCourseStmt.run(
          official.courseTitle,
          official.creditHours,
          official.courseType,
          official.year,
          official.semester,
          official.termCode,
          official.isOptional ? 1 : 0,
          official.electiveGroup || null,
          official.syllabusOutline,
          row.id
        );
        coursesUpdated++;

        // Sync outline entries
        deleteOutlineStmt.run(row.id);

        if (Array.isArray(official.outlineEntries)) {
          for (const entry of official.outlineEntries) {
            insertOutlineStmt.run(
              'coe-' + crypto.randomUUID(),
              row.id,
              entry.sequenceNo,
              entry.coCode,
              entry.topic,
              entry.theoryContactHours || 0,
              entry.labContactHours || 0
            );
            outlinesInserted++;
          }
        }
      } else {
        // Fallback for custom courses
        const existingOutlines = db.prepare('SELECT COUNT(*) as count FROM course_outline_entries WHERE course_id = ?').get(row.id);
        if (existingOutlines.count === 0) {
          insertOutlineStmt.run(
            'coe-' + crypto.randomUUID(),
            row.id,
            1,
            'CO 1',
            `Course Outline: ${row.syllabus_outline || row.course_code}`,
            3,
            0
          );
          outlinesInserted++;
        }
      }
    }
  });

  runSync();

  console.log(`Successfully updated ${coursesUpdated} courses and inserted ${outlinesInserted} CO outline entries!`);

  const totalOutlinesInDb = db.prepare('SELECT COUNT(*) as count FROM course_outline_entries').get().count;
  console.log('Total course_outline_entries in DB now:', totalOutlinesInDb);
}

if (require.main === module) {
  syncCurriculumDatabase();
}

module.exports = { syncCurriculumDatabase };
