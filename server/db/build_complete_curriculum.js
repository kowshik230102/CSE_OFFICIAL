const fs = require('fs');

const rawText = fs.readFileSync('server/db/extracted_syllabus.txt', 'utf8');

const cleanText = rawText
  .replace(/\r\n/g, '\n')
  .replace(/-- \d+ of 56 --/g, '')
  .replace(/\(Session: 2017-2018\) Department of Computer Science and Engineering \(Page \d+ of 56\)/g, '');

const termDefinitions = [
  { termCode: 'Y1S1', year: 1, semester: 1, name: '1st Year 1st Semester', marker: /YEAR-1\s+TERM-1\s+B\.\s*Sc\.\s*ENGINEERING COURSES/i },
  { termCode: 'Y1S2', year: 1, semester: 2, name: '1st Year 2nd Semester', marker: /YEAR-1\s+TERM-2\s+B\.\s*Sc\.\s*ENGINEERING COURSES/i },
  { termCode: 'Y2S1', year: 2, semester: 1, name: '2nd Year 1st Semester', marker: /YEAR-2\s+TERM-1\s+B\.\s*Sc\.\s*ENGINEERING COURSES/i },
  { termCode: 'Y2S2', year: 2, semester: 2, name: '2nd Year 2nd Semester', marker: /YEAR-2\s+TERM-2\s+B\.\s*Sc\.\s*ENGINEERING COURSES/i },
  { termCode: 'Y3S1', year: 3, semester: 1, name: '3rd Year 1st Semester', marker: /YEAR-3\s+TERM-1\s+B\.\s*Sc\.\s*ENGINEERING COURSES/i },
  { termCode: 'Y3S2', year: 3, semester: 2, name: '3rd Year 2nd Semester', marker: /YEAR-3\s+TERM-2\s+B\.\s*Sc\.\s*ENGINEERING COURSE/i },
  { termCode: 'Y4S1', year: 4, semester: 1, name: '4th Year 1st Semester', marker: /YEAR-4\s+TERM-1\s+B\.\s*Sc\.\s*ENGINEERING COURSES/i },
  { termCode: 'Y4S2', year: 4, semester: 2, name: '4th Year 2nd Semester', marker: /YEAR-4\s+TERM-2\s+B\.\s*Sc\.\s*ENGINEERING COURSES/i }
];

// Official prerequisite mapping from pages 11-18
const PREREQUISITES = {
  'CSE 1201': 'CSE 1103',
  'CSE 2101': 'CSE 1103',
  'CSE 2103': 'CSE 1201',
  'CSE 2200': 'CSE 1103, CSE 1201',
  'CSE 2201': 'CSE 2101',
  'CSE 3101': 'CSE 2205',
  'CSE 3103': 'CSE 2203',
  'CSE 3207': 'MATH 2201',
  'CSE 3209': 'CSE 3101',
  'CSE 4200': 'CSE 4100',
  'CSE 4205': 'CSE 3209'
};

// Accurate credits and contact hours from official table
const COURSE_SPECS = {
  // Y1S1
  'CSE 1101': { title: 'Computer Fundamentals', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 1102': { title: 'Computer Fundamentals Sessional', credits: 1.5, type: 'Sessional', contact: '0L+3P Hrs/Week', thH: 0, lbH: 3 },
  'CSE 1103': { title: 'Structured Programming Language', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 1104': { title: 'Structured Programming Language Sessional I', credits: 1.5, type: 'Sessional', contact: '0L+3P Hrs/Week', thH: 0, lbH: 3 },
  'MATH 1101': { title: 'Differential Calculus and Co-ordinate Geometry', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'PHY 1101': { title: 'Physics', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'HUM 1101': { title: 'Communicative English', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'HUM 1102': { title: 'Communicative English Sessional', credits: 0.75, type: 'Sessional', contact: '0L+3/2P Hrs/Week', thH: 0, lbH: 1.5 },
  'CSE 1150': { title: 'Viva-Voce', credits: 0.75, type: 'Viva', contact: '0L+0P Hrs/Week', thH: 0, lbH: 0 },

  // Y1S2
  'ME 1200': { title: 'Engineering Drawing', credits: 1.0, type: 'Sessional', contact: '0L+2P Hrs/Week', thH: 0, lbH: 2 },
  'CSE 1200': { title: 'Structured Programming Language Sessional II', credits: 0.75, type: 'Sessional', contact: '0L+3/2P Hrs/Week', thH: 0, lbH: 1.5 },
  'CSE 1201': { title: 'Object Oriented Programming', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 1202': { title: 'Object Oriented Programming Sessional', credits: 1.5, type: 'Sessional', contact: '0L+3P Hrs/Week', thH: 0, lbH: 3 },
  'CSE 1203': { title: 'Discrete Mathematics', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'EEE 1201': { title: 'Basic Electrical Engineering', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'EEE 1202': { title: 'Basic Electrical Engineering Sessional', credits: 1.5, type: 'Sessional', contact: '0L+3P Hrs/Week', thH: 0, lbH: 3 },
  'MATH 1201': { title: 'Integral Calculus, Differential Equation and Series Solutions', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'HUM 1201': { title: 'Economics', credits: 2.0, type: 'Theory', contact: '2L+0P Hrs/Week', thH: 2, lbH: 0 },
  'CSE 1250': { title: 'Viva-Voce', credits: 0.75, type: 'Viva', contact: '0L+0P Hrs/Week', thH: 0, lbH: 0 },

  // Y2S1
  'CSE 2101': { title: 'Data Structures', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 2102': { title: 'Data Structures Sessional', credits: 1.5, type: 'Sessional', contact: '0L+3P Hrs/Week', thH: 0, lbH: 3 },
  'CSE 2103': { title: 'Design Pattern and Java Programming', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 2104': { title: 'Design Pattern and Java Programming Sessional', credits: 1.5, type: 'Sessional', contact: '0L+3P Hrs/Week', thH: 0, lbH: 3 },
  'EEE 2101': { title: 'Electronic Devices and Circuits', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'EEE 2102': { title: 'Electronic Devices and Circuits Sessional', credits: 1.5, type: 'Sessional', contact: '0L+3P Hrs/Week', thH: 0, lbH: 3 },
  'MATH 2101': { title: 'Vector, Matrices and Linear Algebra', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'STAT 2101': { title: 'Elementary Statistics and Probability', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 2150': { title: 'Viva-Voce', credits: 0.75, type: 'Viva', contact: '0L+0P Hrs/Week', thH: 0, lbH: 0 },

  // Y2S2
  'CSE 2200': { title: 'Analytical Programming Sessional', credits: 1.5, type: 'Sessional', contact: '0L+3P Hrs/Week', thH: 0, lbH: 3 },
  'CSE 2201': { title: 'Algorithms', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 2202': { title: 'Algorithms Sessional', credits: 1.5, type: 'Sessional', contact: '0L+3P Hrs/Week', thH: 0, lbH: 3 },
  'CSE 2203': { title: 'Theory of Computation', credits: 2.0, type: 'Theory', contact: '2L+0P Hrs/Week', thH: 2, lbH: 0 },
  'CSE 2205': { title: 'Digital Systems', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 2206': { title: 'Digital Systems Sessional', credits: 1.5, type: 'Sessional', contact: '0L+3P Hrs/Week', thH: 0, lbH: 3 },
  'MATH 2201': { title: 'Complex Analysis, Laplace and Fourier Transforms', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'STAT 2201': { title: 'Theory of Statistics', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 2250': { title: 'Viva-Voce', credits: 0.75, type: 'Viva', contact: '0L+0P Hrs/Week', thH: 0, lbH: 0 },

  // Y3S1
  'CSE 3101': { title: 'Computer Architecture and Organization', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 3103': { title: 'Compiler Design', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 3104': { title: 'Compiler Design Sessional', credits: 1.5, type: 'Sessional', contact: '0L+3P Hrs/Week', thH: 0, lbH: 3 },
  'CSE 3105': { title: 'Numerical Methods', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 3106': { title: 'Numerical Methods Sessional', credits: 0.75, type: 'Sessional', contact: '0L+3/2P Hrs/Week', thH: 0, lbH: 1.5 },
  'CSE 3107': { title: 'Database Management Systems', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 3108': { title: 'Database Management Systems Sessional', credits: 1.5, type: 'Sessional', contact: '0L+3P Hrs/Week', thH: 0, lbH: 3 },
  'ECE 3101': { title: 'Data Communication', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'ECE 3102': { title: 'Data Communication Sessional', credits: 1.5, type: 'Sessional', contact: '0L+3P Hrs/Week', thH: 0, lbH: 3 },
  'CSE 3150': { title: 'Viva-Voce', credits: 0.75, type: 'Viva', contact: '0L+0P Hrs/Week', thH: 0, lbH: 0 },

  // Y3S2
  'CSE 3200': { title: 'Project', credits: 1.0, type: 'Sessional', contact: '0L+2P Hrs/Week', thH: 0, lbH: 2 },
  'CSE 3201': { title: 'System Analysis and Design', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 3203': { title: 'Operating Systems', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 3204': { title: 'Operating Systems Sessional', credits: 1.5, type: 'Sessional', contact: '0L+3P Hrs/Week', thH: 0, lbH: 3 },
  'CSE 3205': { title: 'Web Engineering', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 3206': { title: 'Web Engineering Sessional', credits: 1.5, type: 'Sessional', contact: '0L+3P Hrs/Week', thH: 0, lbH: 3 },
  'CSE 3207': { title: 'Digital Signal Processing', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 3208': { title: 'Digital Signal Processing Sessional', credits: 0.75, type: 'Sessional', contact: '0L+3/2P Hrs/Week', thH: 0, lbH: 1.5 },
  'CSE 3209': { title: 'Microprocessors and Assembly Language', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 3210': { title: 'Microprocessors and Assembly Language Sessional', credits: 1.5, type: 'Sessional', contact: '0L+3P Hrs/Week', thH: 0, lbH: 3 },
  'CSE 3250': { title: 'Viva-Voce', credits: 0.75, type: 'Viva', contact: '0L+0P Hrs/Week', thH: 0, lbH: 0 },

  // Y4S1
  'CSE 4100': { title: 'Project / Thesis', credits: 1.5, type: 'Sessional', contact: '0L+3P Hrs/Week', thH: 0, lbH: 3 },
  'CSE 4101': { title: 'Software Engineering', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 4102': { title: 'Software Engineering Sessional', credits: 0.75, type: 'Sessional', contact: '0L+3/2P Hrs/Week', thH: 0, lbH: 1.5 },
  'CSE 4103': { title: 'Artificial Intelligence', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 4104': { title: 'Artificial Intelligence Sessional', credits: 1.5, type: 'Sessional', contact: '0L+3P Hrs/Week', thH: 0, lbH: 3 },
  'CSE 4105': { title: 'Digital Image Processing', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 4106': { title: 'Digital Image Processing Sessional', credits: 1.5, type: 'Sessional', contact: '0L+3P Hrs/Week', thH: 0, lbH: 3 },
  'HUM 4101': { title: 'Sociology and Bangladesh Studies', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 4150': { title: 'Viva-Voce', credits: 0.75, type: 'Viva', contact: '0L+0P Hrs/Week', thH: 0, lbH: 0 },
  // Optional-I
  'CSE 4107': { title: 'Computer Simulation and Modeling', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0, isOptional: true, electiveGroup: 'Optional-I' },
  'CSE 4109': { title: 'Multimedia Technology', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0, isOptional: true, electiveGroup: 'Optional-I' },
  'CSE 4111': { title: 'Basic Graph Theory', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0, isOptional: true, electiveGroup: 'Optional-I' },
  'CSE 4113': { title: 'Parallel and Distributed Processing', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0, isOptional: true, electiveGroup: 'Optional-I' },

  // Y4S2
  'CSE 4200': { title: 'Project / Thesis', credits: 3.0, type: 'Sessional', contact: '0L+6P Hrs/Week', thH: 0, lbH: 6 },
  'CSE 4201': { title: 'Computer Networks', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 4202': { title: 'Computer Networks Sessional', credits: 1.5, type: 'Sessional', contact: '0L+3P Hrs/Week', thH: 0, lbH: 3 },
  'CSE 4203': { title: 'Computer Graphics', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 4204': { title: 'Computer Graphics Sessional', credits: 1.5, type: 'Sessional', contact: '0L+3P Hrs/Week', thH: 0, lbH: 3 },
  'CSE 4205': { title: 'Interfacing and Microcontrollers', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 4206': { title: 'Interfacing and Microcontrollers Sessional', credits: 0.75, type: 'Sessional', contact: '0L+3/2P Hrs/Week', thH: 0, lbH: 1.5 },
  'HUM 4201': { title: 'Industrial Management and Accounting', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0 },
  'CSE 4250': { title: 'Viva-Voce', credits: 0.75, type: 'Viva', contact: '0L+0P Hrs/Week', thH: 0, lbH: 0 },
  // Optional-II
  'CSE 4207': { title: 'Cryptography and Network Security', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0, isOptional: true, electiveGroup: 'Optional-II' },
  'CSE 4209': { title: 'VLSI Design', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0, isOptional: true, electiveGroup: 'Optional-II' },
  'CSE 4211': { title: 'Wireless Communication', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0, isOptional: true, electiveGroup: 'Optional-II' },
  'CSE 4213': { title: 'Computational Geometry', credits: 3.0, type: 'Theory', contact: '3L+0P Hrs/Week', thH: 3, lbH: 0, isOptional: true, electiveGroup: 'Optional-II' }
};

console.log('Total course specs defined:', Object.keys(COURSE_SPECS).length);
let totalCr = 0;
for (const k in COURSE_SPECS) {
  const c = COURSE_SPECS[k];
  // Calculate core credits
  if (!c.isOptional) totalCr += c.credits;
  else if (k === 'CSE 4107' || k === 'CSE 4207') totalCr += 3.0; // 1 elective chosen per group
}
console.log('Total Degree Credits (with 1 elective chosen each):', totalCr);

module.exports = { COURSE_SPECS, PREREQUISITES };
