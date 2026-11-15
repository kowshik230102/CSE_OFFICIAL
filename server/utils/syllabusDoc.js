/**
 * Server-side Syllabus Document Generator
 * Generates Word (.doc) and HTML for PUST CSE Syllabus
 */
const { CURRICULUM_METADATA, SEMESTERS_METADATA, CURRICULUM_COURSES } = require('../db/curriculumData');

function formatCourseOutlines(course) {
  const entries = Array.isArray(course.outline_entries) && course.outline_entries.length > 0
    ? course.outline_entries
    : Array.isArray(course.outlineEntries) ? course.outlineEntries : [];

  if (entries.length === 0) {
    return `<p style="font-size: 10pt; color: #475569; font-style: italic; margin: 4px 0;">Course content breakdown aligned with general syllabus specifications.</p>`;
  }

  const rows = entries.map((entry, idx) => {
    const coCode = entry.co_code || entry.coCode || `CO ${idx + 1}`;
    const topic = entry.topic || '';
    const thHours = Number(entry.theory_contact_hours ?? entry.theoryContactHours ?? 0);
    const lbHours = Number(entry.lab_contact_hours ?? entry.labContactHours ?? 0);

    return `
      <tr>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px; font-weight: bold; color: #1e3a8a; text-align: center; vertical-align: top; width: 60px; font-size: 9.5pt;">${coCode}</td>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px; font-size: 9.5pt; color: #1e293b; vertical-align: top; line-height: 1.4;">${topic}</td>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px; text-align: center; vertical-align: top; width: 65px; font-size: 9.5pt; color: #334155;">${thHours > 0 ? thHours + ' hrs' : '-'}</td>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px; text-align: center; vertical-align: top; width: 65px; font-size: 9.5pt; color: #334155;">${lbHours > 0 ? lbHours + ' hrs' : '-'}</td>
      </tr>
    `;
  }).join('');

  const totalTh = entries.reduce((s, e) => s + Number(e.theory_contact_hours ?? e.theoryContactHours ?? 0), 0);
  const totalLb = entries.reduce((s, e) => s + Number(e.lab_contact_hours ?? e.labContactHours ?? 0), 0);

  return `
    <table style="width: 100%; border-collapse: collapse; margin: 8px 0 12px 0; background-color: #ffffff;">
      <thead>
        <tr style="background-color: #f1f5f9; color: #0f172a;">
          <th style="border: 1px solid #cbd5e1; padding: 6px 8px; font-size: 9pt; width: 60px;">CO Code</th>
          <th style="border: 1px solid #cbd5e1; padding: 6px 8px; font-size: 9pt; text-align: left;">Course Outcome / Topic Description</th>
          <th style="border: 1px solid #cbd5e1; padding: 6px 8px; font-size: 9pt; width: 65px;">Theory</th>
          <th style="border: 1px solid #cbd5e1; padding: 6px 8px; font-size: 9pt; width: 65px;">Lab</th>
        </tr>
      </thead>
      <tbody>
        ${rows}
        <tr style="background-color: #f8fafc; font-weight: bold;">
          <td colspan="2" style="border: 1px solid #cbd5e1; padding: 6px 8px; text-align: right; font-size: 9pt;">Total Contact Hours:</td>
          <td style="border: 1px solid #cbd5e1; padding: 6px 8px; text-align: center; font-size: 9pt; color: #0369a1;">${totalTh > 0 ? totalTh + ' hrs' : '-'}</td>
          <td style="border: 1px solid #cbd5e1; padding: 6px 8px; text-align: center; font-size: 9pt; color: #7c3aed;">${totalLb > 0 ? totalLb + ' hrs' : '-'}</td>
        </tr>
      </tbody>
    </table>
  `;
}

function formatBooks(books) {
  if (!books || books.length === 0) return '';
  const list = books.map(b => `<li style="margin-bottom: 3px; font-size: 9.5pt; color: #334155;">${b}</li>`).join('');
  return `
    <div style="margin-top: 8px;">
      <strong style="font-size: 9.5pt; color: #0f172a;">Recommended Books & References:</strong>
      <ol style="margin: 4px 0 10px 20px; padding: 0;">${list}</ol>
    </div>
  `;
}

function generateServerSyllabusHtml({ semesters, isFull = true, targetTermCode = 'ALL' }) {
  const selectedSemesters = isFull
    ? semesters
    : semesters.filter(s => (s.term_code || s.termCode) === targetTermCode);

  const titleText = isFull
    ? 'FULL UNDERGRADUATE CURRICULUM SYLLABUS'
    : `SEMESTER SYLLABUS (${targetTermCode})`;

  const currentDate = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

  const summaryRows = semesters.map(s => {
    const term = s.term_code || s.termCode;
    const name = s.semester_name || s.name;
    const courses = s.courses || [];
    const credits = s.total_credits || s.totalCredits || courses.reduce((acc, c) => acc + (c.credit_hours || c.creditHours || 0), 0);
    return `
      <tr>
        <td style="border: 1px solid #cbd5e1; padding: 6px 10px; font-weight: bold;">${term}</td>
        <td style="border: 1px solid #cbd5e1; padding: 6px 10px;">${name}</td>
        <td style="border: 1px solid #cbd5e1; padding: 6px 10px; text-align: center;">${courses.length}</td>
        <td style="border: 1px solid #cbd5e1; padding: 6px 10px; text-align: center; font-weight: bold;">${Number(credits).toFixed(2)}</td>
      </tr>
    `;
  }).join('');

  const totalAllCredits = semesters.reduce((acc, s) => acc + (s.total_credits || s.totalCredits || (s.courses || []).reduce((cAcc, c) => cAcc + (c.credit_hours || c.creditHours || 0), 0)), 0);

  const semesterSections = selectedSemesters.map(sem => {
    const semName = sem.semester_name || sem.name;
    const termCode = sem.term_code || sem.termCode;
    const courses = sem.courses || [];
    const semCredits = sem.total_credits || sem.totalCredits || courses.reduce((acc, c) => acc + (c.credit_hours || c.creditHours || 0), 0);

    const tableRows = courses.map((c, idx) => {
      const code = c.course_code || c.courseCode;
      const title = c.course_title || c.courseTitle;
      const cr = Number(c.credit_hours || c.creditHours || 0).toFixed(2);
      const type = c.course_type || c.courseType || 'Theory';
      const contact = c.contact_hours || c.contactHours || (type === 'Theory' ? '3L+0P' : '0L+3P');
      const isOpt = c.is_optional === 1 || c.isOptional;
      const prereq = c.prerequisite || '-';

      return `
        <tr>
          <td style="border: 1px solid #cbd5e1; padding: 6px; text-align: center; font-size: 9pt;">${idx + 1}</td>
          <td style="border: 1px solid #cbd5e1; padding: 6px; font-weight: bold; color: #1e3a8a; font-size: 9.5pt;">${code}</td>
          <td style="border: 1px solid #cbd5e1; padding: 6px; font-size: 9.5pt; font-weight: 600;">${title} ${isOpt ? '<span style="color: #be185d; font-size: 8pt;">[Elective]</span>' : ''}</td>
          <td style="border: 1px solid #cbd5e1; padding: 6px; text-align: center; font-size: 9pt;">${prereq}</td>
          <td style="border: 1px solid #cbd5e1; padding: 6px; text-align: center; font-size: 9pt;">${type}</td>
          <td style="border: 1px solid #cbd5e1; padding: 6px; text-align: center; font-size: 9pt;">${contact}</td>
          <td style="border: 1px solid #cbd5e1; padding: 6px; text-align: center; font-weight: bold; font-size: 9.5pt;">${cr}</td>
        </tr>
      `;
    }).join('');

    const detailedCourses = courses.map(c => {
      const code = c.course_code || c.courseCode;
      const title = c.course_title || c.courseTitle;
      const cr = Number(c.credit_hours || c.creditHours || 0).toFixed(2);
      const type = c.course_type || c.courseType || 'Theory';
      const contact = c.contact_hours || c.contactHours || (type === 'Theory' ? '3L+0P' : '0L+3P');
      const syllabus = c.syllabus_outline || c.syllabusOutline || '';
      const books = c.recommended_books || c.recommendedBooks || [];
      const prereq = c.prerequisite ? ` | <strong>Prerequisite:</strong> ${c.prerequisite}` : '';

      return `
        <div style="margin-bottom: 24px; padding: 14px; border: 1px solid #e2e8f0; border-radius: 6px; background-color: #fafbfc; page-break-inside: avoid;">
          <div style="border-bottom: 2px solid #2563eb; padding-bottom: 6px; margin-bottom: 10px;">
            <h3 style="margin: 0; color: #1e3a8a; font-size: 13pt; font-weight: bold;">${code}: ${title}</h3>
            <div style="font-size: 9.5pt; color: #475569; margin-top: 4px;">
              <strong>Credits:</strong> ${cr} | <strong>Contact Hours:</strong> ${contact} | <strong>Type:</strong> ${type}${prereq}
            </div>
          </div>

          ${syllabus ? `
            <div style="margin-bottom: 10px;">
              <strong style="font-size: 9.5pt; color: #0f172a;">Course Overview / Narrative Syllabus:</strong>
              <p style="margin: 4px 0 8px 0; font-size: 9.5pt; line-height: 1.5; color: #334155; text-align: justify;">${syllabus}</p>
            </div>
          ` : ''}

          <div>
            <strong style="font-size: 9.5pt; color: #0f172a;">Course Outcomes (CO) & Topic Distribution:</strong>
            ${formatCourseOutlines(c)}
          </div>

          ${formatBooks(books)}
        </div>
      `;
    }).join('');

    return `
      <div style="margin-top: 30px; page-break-before: always;">
        <div style="background-color: #1e3a8a; color: #ffffff; padding: 10px 14px; border-radius: 4px; margin-bottom: 12px;">
          <h2 style="margin: 0; font-size: 14pt; letter-spacing: 0.5px;">${semName.toUpperCase()} (${termCode})</h2>
          <div style="font-size: 9.5pt; opacity: 0.9; margin-top: 3px;">
            Total Courses: ${courses.length} &nbsp;|&nbsp; Semester Credits: ${Number(semCredits).toFixed(2)} Credits
          </div>
        </div>

        <h4 style="margin: 12px 0 6px 0; font-size: 10.5pt; color: #0f172a;">Semester Course Distribution Table</h4>
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
          <thead>
            <tr style="background-color: #f1f5f9; color: #0f172a;">
              <th style="border: 1px solid #cbd5e1; padding: 6px; width: 35px;">S/N</th>
              <th style="border: 1px solid #cbd5e1; padding: 6px; width: 90px;">Course No</th>
              <th style="border: 1px solid #cbd5e1; padding: 6px; text-align: left;">Course Title</th>
              <th style="border: 1px solid #cbd5e1; padding: 6px; width: 85px;">Pre-Requisite</th>
              <th style="border: 1px solid #cbd5e1; padding: 6px; width: 75px;">Type</th>
              <th style="border: 1px solid #cbd5e1; padding: 6px; width: 80px;">Contact</th>
              <th style="border: 1px solid #cbd5e1; padding: 6px; width: 55px;">Credit</th>
            </tr>
          </thead>
          <tbody>
            ${tableRows}
            <tr style="background-color: #f8fafc; font-weight: bold;">
              <td colspan="6" style="border: 1px solid #cbd5e1; padding: 6px 10px; text-align: right;">Semester Total Credits:</td>
              <td style="border: 1px solid #cbd5e1; padding: 6px; text-align: center; color: #1e3a8a;">${Number(semCredits).toFixed(2)}</td>
            </tr>
          </tbody>
        </table>

        <h4 style="margin: 20px 0 10px 0; font-size: 11pt; color: #1e3a8a; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px;">
          Detailed Course Syllabus & Course Outcomes (CO) Breakdown
        </h4>
        ${detailedCourses}
      </div>
    `;
  }).join('');

  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <title>${titleText} - Department of CSE, PUST</title>
      <style>
        body { font-family: 'Segoe UI', Tahoma, Arial, sans-serif; color: #1e293b; line-height: 1.45; margin: 0; padding: 24px; background-color: #ffffff; }
        .header { text-align: center; border-bottom: 3px double #1e3a8a; padding-bottom: 16px; margin-bottom: 24px; }
        .univ-name { font-size: 17pt; font-weight: 800; color: #0f172a; text-transform: uppercase; margin: 0; }
        .dept-name { font-size: 13pt; font-weight: 700; color: #1e3a8a; margin: 4px 0 0 0; }
        .degree-name { font-size: 11pt; color: #334155; margin: 4px 0 0 0; font-weight: 600; }
        .doc-title { font-size: 13pt; font-weight: 800; color: #2563eb; margin: 10px 0 0 0; letter-spacing: 0.5px; }
        .meta-info { font-size: 9pt; color: #64748b; margin-top: 4px; }
        table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
        th, td { border: 1px solid #cbd5e1; }
      </style>
    </head>
    <body>
      <div class="header">
        <h1 class="univ-name">Pabna University of Science and Technology</h1>
        <h2 class="dept-name">Department of Computer Science & Engineering (CSE)</h2>
        <div class="degree-name">Bachelor of Science in Computer Science and Engineering [B.Sc. Engg. (CSE)]</div>
        <div class="doc-title">${titleText}</div>
        <div class="meta-info">Official Academic Curriculum &bull; Session 2017-2018 Onwards &bull; Generated: ${currentDate}</div>
      </div>

      ${isFull ? `
        <div style="margin-bottom: 24px;">
          <h3 style="color: #1e3a8a; font-size: 12pt; border-bottom: 2px solid #e2e8f0; padding-bottom: 4px; margin-top: 0;">
            1. DEGREE CURRICULUM OVERVIEW & CREDIT DISTRIBUTION
          </h3>
          <p style="font-size: 9.5pt; color: #334155; line-height: 1.5; margin: 6px 0 12px 0;">
            The Department of Computer Science & Engineering offers a 4-year undergraduate program spread over 8 semesters. A total of <strong>165.0 Credits</strong> are required to successfully complete the degree of Bachelor of Science in Computer Science and Engineering [B.Sc. Engg. (CSE)].
          </p>

          <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
            <thead>
              <tr style="background-color: #f1f5f9; color: #0f172a;">
                <th style="border: 1px solid #cbd5e1; padding: 7px; width: 100px;">Term Code</th>
                <th style="border: 1px solid #cbd5e1; padding: 7px; text-align: left;">Semester Name</th>
                <th style="border: 1px solid #cbd5e1; padding: 7px; width: 100px;">Total Courses</th>
                <th style="border: 1px solid #cbd5e1; padding: 7px; width: 110px;">Required Credits</th>
              </tr>
            </thead>
            <tbody>
              ${summaryRows}
              <tr style="background-color: #f8fafc; font-weight: bold;">
                <td colspan="3" style="border: 1px solid #cbd5e1; padding: 8px 10px; text-align: right;">Total Degree Graduation Credits:</td>
                <td style="border: 1px solid #cbd5e1; padding: 8px 10px; text-align: center; color: #1e3a8a; font-size: 10.5pt;">${Number(totalAllCredits).toFixed(2)}</td>
              </tr>
            </tbody>
          </table>

          <h3 style="color: #1e3a8a; font-size: 12pt; border-bottom: 2px solid #e2e8f0; padding-bottom: 4px;">
            2. UNIFORM GRADING SYSTEM
          </h3>
          <table style="width: 70%; border-collapse: collapse; margin: 10px 0 24px 0;">
            <thead>
              <tr style="background-color: #f1f5f9; color: #0f172a;">
                <th style="border: 1px solid #cbd5e1; padding: 6px; text-align: left;">Numerical Marks Range</th>
                <th style="border: 1px solid #cbd5e1; padding: 6px; text-align: center; width: 100px;">Letter Grade</th>
                <th style="border: 1px solid #cbd5e1; padding: 6px; text-align: center; width: 100px;">Grade Point</th>
              </tr>
            </thead>
            <tbody>
              ${CURRICULUM_METADATA.gradingSystem.map(g => `
                <tr>
                  <td style="border: 1px solid #cbd5e1; padding: 5px 8px;">${g.marksRange}</td>
                  <td style="border: 1px solid #cbd5e1; padding: 5px 8px; text-align: center; font-weight: bold;">${g.grade}</td>
                  <td style="border: 1px solid #cbd5e1; padding: 5px 8px; text-align: center;">${g.gradePoint}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : ''}

      ${semesterSections}

      <table style="width: 100%; border: none; margin-top: 40px; page-break-inside: avoid;">
        <tr style="border: none;">
          <td style="border: none; width: 45%; text-align: center; font-size: 9.5pt;">
            <br/><br/><br/>
            _________________________________________<br/>
            <strong>Chairman</strong><br/>
            Curriculum Development Committee<br/>
            Department of CSE, PUST
          </td>
          <td style="border: none; width: 10%;"></td>
          <td style="border: none; width: 45%; text-align: center; font-size: 9.5pt;">
            <br/><br/><br/>
            _________________________________________<br/>
            <strong>Chairman</strong><br/>
            Department of Computer Science & Engineering<br/>
            Pabna University of Science and Technology
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;
}

function generateWordBlobHtml({ semesters, isFull = true, targetTermCode = 'ALL' }) {
  const htmlContent = generateServerSyllabusHtml({ semesters, isFull, targetTermCode });
  return `
    <html xmlns:o='urn:schemas-microsoft-com:office:office'
          xmlns:w='urn:schemas-microsoft-com:office:word'
          xmlns='http://www.w3.org/TR/REC-html40'>
    <head>
      <meta charset='utf-8'>
      <!--[if gte mso 9]>
      <xml>
        <w:WordDocument>
          <w:View>Print</w:View>
          <w:Zoom>100</w:Zoom>
          <w:DoNotOptimizeForBrowser/>
        </w:WordDocument>
      </xml>
      <![endif]-->
      <style>
        body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 10pt; line-height: 1.4; color: #1e293b; }
        table { border-collapse: collapse; width: 100%; margin-bottom: 15px; }
        th, td { border: 1px solid #cbd5e1; padding: 6px; }
        th { background-color: #f1f5f9; font-weight: bold; }
      </style>
    </head>
    <body>
      ${htmlContent}
    </body>
    </html>
  `;
}

module.exports = {
  generateServerSyllabusHtml,
  generateWordBlobHtml
};
