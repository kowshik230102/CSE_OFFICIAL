const fs = require('fs');
const path = require('path');

const rawText = fs.readFileSync(path.join(__dirname, 'extracted_syllabus.txt'), 'utf8');
const cleanText = rawText
  .replace(/\r\n/g, '\n')
  .replace(/-- \d+ of 56 --/g, '')
  .replace(/\(Session: 2017-2018\) Department of Computer Science and Engineering \(Page \d+ of 56\)/g, '');

const { COURSE_SPECS, PREREQUISITES } = require('./build_complete_curriculum');

const termDefinitions = [
  { termCode: 'Y1S1', year: 1, semester: 1, name: '1st Year 1st Semester', requiredCredits: 19.50 },
  { termCode: 'Y1S2', year: 1, semester: 2, name: '1st Year 2nd Semester', requiredCredits: 19.50 },
  { termCode: 'Y2S1', year: 2, semester: 1, name: '2nd Year 1st Semester', requiredCredits: 20.25 },
  { termCode: 'Y2S2', year: 2, semester: 2, name: '2nd Year 2nd Semester', requiredCredits: 19.25 },
  { termCode: 'Y3S1', year: 3, semester: 1, name: '3rd Year 1st Semester', requiredCredits: 21.00 },
  { termCode: 'Y3S2', year: 3, semester: 2, name: '3rd Year 2nd Semester', requiredCredits: 22.00 },
  { termCode: 'Y4S1', year: 4, semester: 1, name: '4th Year 1st Semester', requiredCredits: 21.00 },
  { termCode: 'Y4S2', year: 4, semester: 2, name: '4th Year 2nd Semester', requiredCredits: 22.50 }
];

const termCourseMap = {
  'Y1S1': ['CSE 1101', 'CSE 1102', 'CSE 1103', 'CSE 1104', 'MATH 1101', 'PHY 1101', 'HUM 1101', 'HUM 1102', 'CSE 1150'],
  'Y1S2': ['ME 1200', 'CSE 1200', 'CSE 1201', 'CSE 1202', 'CSE 1203', 'EEE 1201', 'EEE 1202', 'MATH 1201', 'HUM 1201', 'CSE 1250'],
  'Y2S1': ['CSE 2101', 'CSE 2102', 'CSE 2103', 'CSE 2104', 'EEE 2101', 'EEE 2102', 'MATH 2101', 'STAT 2101', 'CSE 2150'],
  'Y2S2': ['CSE 2200', 'CSE 2201', 'CSE 2202', 'CSE 2203', 'CSE 2205', 'CSE 2206', 'MATH 2201', 'STAT 2201', 'CSE 2250'],
  'Y3S1': ['CSE 3101', 'CSE 3103', 'CSE 3104', 'CSE 3105', 'CSE 3106', 'CSE 3107', 'CSE 3108', 'ECE 3101', 'ECE 3102', 'CSE 3150'],
  'Y3S2': ['CSE 3200', 'CSE 3201', 'CSE 3203', 'CSE 3204', 'CSE 3205', 'CSE 3206', 'CSE 3207', 'CSE 3208', 'CSE 3209', 'CSE 3210', 'CSE 3250'],
  'Y4S1': ['CSE 4100', 'CSE 4101', 'CSE 4102', 'CSE 4103', 'CSE 4104', 'CSE 4105', 'CSE 4106', 'CSE 4107', 'CSE 4109', 'CSE 4111', 'CSE 4113', 'HUM 4101', 'CSE 4150'],
  'Y4S2': ['CSE 4200', 'CSE 4201', 'CSE 4202', 'CSE 4203', 'CSE 4204', 'CSE 4205', 'CSE 4206', 'CSE 4207', 'CSE 4209', 'CSE 4211', 'CSE 4213', 'HUM 4201', 'CSE 4250']
};

const startIndex = cleanText.indexOf('YEAR-1 TERM-1 B. Sc. ENGINEERING COURSES');
let syllabusText = cleanText.substring(startIndex);

// Stop before CHAIRMAN OF THE DEPARTMENT
const chairIdx = syllabusText.indexOf('CHAIRMAN OF THE DEPARTMENT');
if (chairIdx !== -1) {
  syllabusText = syllabusText.substring(0, chairIdx);
}

const allCourseCodes = Object.keys(COURSE_SPECS);
const courseLocs = [];

for (const code of allCourseCodes) {
  const regex = new RegExp(`\\b${code.replace(' ', '\\s+')}(?:[:\\s]|$)[^\\n]*`, 'g');
  let match;
  let found = null;
  while ((match = regex.exec(syllabusText)) !== null) {
    const snippet = syllabusText.substring(match.index, match.index + 250);
    if (/Credits:/i.test(snippet) || /Contact Hours:/i.test(snippet) || /Viva-Voce/i.test(snippet)) {
      found = { code, index: match.index };
      break;
    }
  }
  if (found) {
    courseLocs.push(found);
  }
}
courseLocs.sort((a, b) => a.index - b.index);

// Helper to group modules if too many or split if too few
function balanceModules(rawModules, targetMin = 4, targetMax = 6) {
  if (!rawModules || rawModules.length === 0) return [];
  if (rawModules.length >= targetMin && rawModules.length <= targetMax) {
    return rawModules;
  }
  if (rawModules.length > targetMax) {
    const result = [];
    const step = rawModules.length / targetMax;
    for (let i = 0; i < targetMax; i++) {
      const start = Math.floor(i * step);
      const end = Math.floor((i + 1) * step);
      const slice = rawModules.slice(start, end);
      const titles = slice.map(s => s.title).join(' & ');
      const desc = slice.map(s => s.description).join('; ');
      result.push({ title: titles, description: desc });
    }
    return result;
  }
  return rawModules;
}

const fullCourses = [];

for (let i = 0; i < courseLocs.length; i++) {
  const cur = courseLocs[i];
  const next = courseLocs[i + 1];
  const block = syllabusText.substring(cur.index, next ? next.index : syllabusText.length).trim();
  const spec = COURSE_SPECS[cur.code];

  let termCode = 'Y1S1';
  let yearNum = 1;
  let semNum = 1;
  for (const t of termDefinitions) {
    if (termCourseMap[t.termCode].includes(cur.code)) {
      termCode = t.termCode;
      yearNum = t.year;
      semNum = t.semester;
      break;
    }
  }

  const lines = block.split('\n');
  let bodyStart = 1;
  for (let j = 1; j <= 3 && j < lines.length; j++) {
    if (/Credits:/i.test(lines[j]) || /Contact Hours:/i.test(lines[j])) {
      bodyStart = j + 1;
    }
  }

  const remaining = lines.slice(bodyStart).join('\n').trim();

  let content = remaining;
  let books = [];
  const recMatch = remaining.match(/Recommended Books:?\s*([\s\S]*)$/i);
  if (recMatch) {
    content = remaining.substring(0, recMatch.index).trim();
    let bText = recMatch[1].trim();
    const fIdx = bText.indexOf('CHAIRMAN');
    if (fIdx !== -1) bText = bText.substring(0, fIdx).trim();
    books = bText.split('\n')
      .map(b => b.replace(/^\d+[\.\)]\s*/, '').trim())
      .filter(b => b.length > 2 && !b.startsWith('--') && !b.includes('Department of Computer Science'));
  }

  const cleanOutline = content
    .replace(/\s+/g, ' ')
    .trim() || `${spec.title} curriculum outline and laboratory objectives.`;

  // Parse modules
  const paragraphs = content.split(/\n(?=[A-Z][A-Za-z0-9\s,\/–—\(\)\-]+:)/);
  let modules = [];

  if (paragraphs.length > 1) {
    for (const p of paragraphs) {
      const colIdx = p.indexOf(':');
      if (colIdx > 0 && colIdx < 65) {
        const title = p.substring(0, colIdx).trim().replace(/\s+/g, ' ');
        const desc = p.substring(colIdx + 1).trim().replace(/\s+/g, ' ');
        modules.push({ title, description: desc });
      } else {
        modules.push({ title: 'Topic', description: p.trim().replace(/\s+/g, ' ') });
      }
    }
    modules = balanceModules(modules, 4, 6);
  } else if (spec.type === 'Theory') {
    const parts = content.split(/;\s*/).map(p => p.trim()).filter(Boolean);
    if (parts.length >= 4) {
      const numModules = Math.min(5, Math.max(3, Math.ceil(parts.length / 3)));
      const chunkSize = Math.ceil(parts.length / numModules);
      for (let k = 0; k < parts.length; k += chunkSize) {
        const chunk = parts.slice(k, k + chunkSize).join('; ');
        const firstWords = chunk.split(/\s+/).slice(0, 4).join(' ').replace(/[,;:]/g, '');
        modules.push({
          title: firstWords || `Unit ${Math.floor(k / chunkSize) + 1}`,
          description: chunk
        });
      }
    } else {
      modules.push({
        title: `${spec.title} Theoretical Foundations`,
        description: cleanOutline
      });
    }
  } else if (spec.type === 'Sessional') {
    if (content.toLowerCase().includes('sessional works based on') || !content) {
      const baseTheory = content.replace(/sessional works based on/i, '').trim() || cur.code;
      modules = [
        { title: 'Laboratory Environment & Tool Setup', description: `Setup development toolchain, runtime environments, and foundational experimentation for ${spec.title}.` },
        { title: 'Core Implementation & Problem Solving', description: `Design, implement, and benchmark algorithmic problems and laboratory exercises aligned with ${baseTheory}.` },
        { title: 'Comprehensive Project Development', description: `End-to-end software/hardware project design, documentation, testing, and team presentation.` },
        { title: 'Testing, Debugging & Performance Optimization', description: `System testing, edge-case evaluation, code profiling, and defense of project deliverables.` }
      ];
    } else {
      const parts = content.split(/;\s*/).map(p => p.trim()).filter(Boolean);
      if (parts.length >= 3) {
        for (let k = 0; k < parts.length; k++) {
          modules.push({
            title: `Lab Module ${k + 1}`,
            description: parts[k]
          });
        }
        modules = balanceModules(modules, 3, 5);
      } else {
        modules = [
          { title: 'Laboratory Practical Experiments', description: content.replace(/\s+/g, ' ') },
          { title: 'Comprehensive Project Implementation', description: 'Hands-on project development, documentation, and technical demonstration.' }
        ];
      }
    }
  } else {
    // Viva
    modules = [{
      title: 'Comprehensive Oral Examination',
      description: `Oral defense and assessment covering theoretical understanding, analytical reasoning, and practical competencies across ${termCode} courses.`
    }];
  }

  // Calculate contact hours
  const targetTheoryHours = spec.thH > 0 ? Math.round(spec.credits * 14) : 0;
  const targetLabHours = spec.lbH > 0 ? Math.round(spec.credits * 28) : 0;

  const numCOs = modules.length;
  const outlineEntries = modules.map((m, idx) => {
    let theoryHr = 0;
    let labHr = 0;

    if (targetTheoryHours > 0) {
      const baseH = Math.floor(targetTheoryHours / numCOs);
      const remH = targetTheoryHours % numCOs;
      theoryHr = baseH + (idx < remH ? 1 : 0);
    }

    if (targetLabHours > 0) {
      const baseL = Math.floor(targetLabHours / numCOs);
      const remL = targetLabHours % numCOs;
      labHr = baseL + (idx < remL ? 1 : 0);
    }

    return {
      sequenceNo: idx + 1,
      coCode: `CO ${idx + 1}`,
      topic: `${m.title}: ${m.description}`,
      theoryContactHours: theoryHr,
      labContactHours: labHr
    };
  });

  fullCourses.push({
    courseCode: cur.code,
    courseTitle: spec.title,
    creditHours: spec.credits,
    courseType: spec.type,
    year: yearNum,
    semester: semNum,
    termCode,
    contactHours: spec.contact,
    prerequisite: PREREQUISITES[cur.code] || null,
    isOptional: Boolean(spec.isOptional),
    electiveGroup: spec.electiveGroup || null,
    syllabusOutline: cleanOutline,
    recommendedBooks: books,
    outlineEntries
  });
}

console.log(`Generated ${fullCourses.length} complete curriculum courses.`);
fs.writeFileSync(path.join(__dirname, 'generated_curriculum_courses.json'), JSON.stringify(fullCourses, null, 2), 'utf8');

// Also generate official curriculumData.js
const curriculumDataJs = `/**
 * Official B.Sc. Engineering Curriculum of the Department of Computer Science & Engineering (CSE)
 * Pabna University of Science and Technology (PUST)
 * Standard 4-Year (8 Semesters) Undergraduate Degree Curriculum (165.0 Credits)
 * Session 2017-2018 Onwards
 */

const CURRICULUM_METADATA = {
  degree: 'Bachelor of Science in Computer Science and Engineering [B.Sc. Engg. (CSE)]',
  department: 'Department of Computer Science & Engineering',
  university: 'Pabna University of Science and Technology, Pabna-6300',
  session: 'Session 2017-2018 Onwards',
  totalYears: 4,
  totalSemesters: 8,
  minGraduationCredits: 165.0,
  courseTypes: ['Theory', 'Sessional', 'Viva'],
  gradingSystem: [
    { grade: 'A+', gradePoint: 4.00, marksRange: '80% and above' },
    { grade: 'A',  gradePoint: 3.75, marksRange: '75% to less than 80%' },
    { grade: 'A-', gradePoint: 3.50, marksRange: '70% to less than 75%' },
    { grade: 'B+', gradePoint: 3.25, marksRange: '65% to less than 70%' },
    { grade: 'B',  gradePoint: 3.00, marksRange: '60% to less than 65%' },
    { grade: 'B-', gradePoint: 2.75, marksRange: '55% to less than 60%' },
    { grade: 'C+', gradePoint: 2.50, marksRange: '50% to less than 55%' },
    { grade: 'C',  gradePoint: 2.25, marksRange: '45% to less than 50%' },
    { grade: 'D',  gradePoint: 2.00, marksRange: '40% to less than 45%' },
    { grade: 'F',  gradePoint: 0.00, marksRange: 'Less than 40%' }
  ]
};

const SEMESTERS_METADATA = ${JSON.stringify(termDefinitions, null, 2)};

const CURRICULUM_COURSES = ${JSON.stringify(fullCourses, null, 2)};

module.exports = {
  CURRICULUM_METADATA,
  SEMESTERS_METADATA,
  CURRICULUM_COURSES
};
`;

fs.writeFileSync(path.join(__dirname, 'curriculumData.js'), curriculumDataJs, 'utf8');
console.log('Saved curriculumData.js successfully.');
