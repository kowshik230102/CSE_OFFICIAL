const fs = require('fs');

const rawText = fs.readFileSync('server/db/extracted_syllabus.txt', 'utf8');

const cleanText = rawText
  .replace(/\r\n/g, '\n')
  .replace(/-- \d+ of 56 --/g, '')
  .replace(/\(Session: 2017-2018\) Department of Computer Science and Engineering \(Page \d+ of 56\)/g, '');

const { COURSE_SPECS, PREREQUISITES } = (() => {
  // We can require the previous file or define here
  const mod = require('./build_complete_curriculum.js');
  return mod;
})();

// Helper to find syllabus block for each course
// Search for course code from page 19 onwards (idx 26500+)
const startIndex = cleanText.indexOf('YEAR-1 TERM-1 B. Sc. ENGINEERING COURSES');
const syllabusText = cleanText.substring(startIndex);

// Map of all course positions in syllabusText
const courseCodes = Object.keys(COURSE_SPECS);
const coursePositions = [];

for (const code of courseCodes) {
  // Regex: code followed by colon or space, then course title or newline
  const regex = new RegExp(`\\b${code.replace(' ', '\\s+')}(?:[:\\s]|$)[^\\n]*`, 'g');
  let match;
  let found = null;
  while ((match = regex.exec(syllabusText)) !== null) {
    // Check if within next 200 chars there is 'Credits:' or 'Contact Hours:'
    const snippet = syllabusText.substring(match.index, match.index + 250);
    if (/Credits:/i.test(snippet) || /Contact Hours:/i.test(snippet) || /Viva-Voce/i.test(snippet)) {
      found = { code, index: match.index, line: match[0].trim() };
      break;
    }
  }
  if (found) {
    coursePositions.push(found);
  } else {
    console.warn('Could not locate course block for:', code);
  }
}

// Sort by position in syllabusText
coursePositions.sort((a, b) => a.index - b.index);
console.log(`Located ${coursePositions.length} out of ${courseCodes.length} course blocks in syllabus.`);

// Now extract syllabus body for each course
const courseData = {};

for (let i = 0; i < coursePositions.length; i++) {
  const current = coursePositions[i];
  const next = coursePositions[i + 1];
  const block = syllabusText.substring(current.index, next ? next.index : syllabusText.length).trim();
  
  // Parse block
  // First 1-2 lines: Course Code, Title, Credits, Contact Hours
  const lines = block.split('\n');
  let bodyStartIndex = 1;
  let creditsLine = '';
  for (let j = 1; j <= 3 && j < lines.length; j++) {
    if (/Credits:/i.test(lines[j]) || /Contact Hours:/i.test(lines[j])) {
      creditsLine += ' ' + lines[j].trim();
      bodyStartIndex = j + 1;
    }
  }

  const remaining = lines.slice(bodyStartIndex).join('\n').trim();
  
  // Separate "Recommended Books:"
  let content = remaining;
  let books = [];
  const recMatch = remaining.match(/Recommended Books:?\s*([\s\S]*)$/i);
  if (recMatch) {
    content = remaining.substring(0, recMatch.index).trim();
    const booksText = recMatch[1].trim();
    books = booksText.split('\n')
      .map(b => b.replace(/^\d+[\.\)]\s*/, '').trim())
      .filter(b => b.length > 0);
  }

  // Parse modules from content
  // In many courses, topics are written as:
  // "Topic Name: Topic content here..."
  // Or separated by paragraphs
  const paragraphs = content.split(/\n(?=[A-Z][A-Za-z0-9\s,\/–—\(\)\-]+:)/);
  const rawModules = [];
  
  if (paragraphs.length > 1) {
    for (const p of paragraphs) {
      const colIdx = p.indexOf(':');
      if (colIdx > 0 && colIdx < 60) {
        const topicTitle = p.substring(0, colIdx).trim().replace(/\n/g, ' ');
        const topicDesc = p.substring(colIdx + 1).trim().replace(/\n/g, ' ');
        rawModules.push({ title: topicTitle, description: topicDesc });
      } else {
        rawModules.push({ title: 'Topic', description: p.trim().replace(/\n/g, ' ') });
      }
    }
  } else {
    // Single block or sessional/viva
    if (content.trim()) {
      // Split by semicolon or sentence if long
      const parts = content.split(/;\s*/).map(p => p.trim()).filter(Boolean);
      if (parts.length > 3) {
        // Group into 3-4 chunks
        const chunkSize = Math.ceil(parts.length / 4);
        for (let k = 0; k < parts.length; k += chunkSize) {
          const chunk = parts.slice(k, k + chunkSize).join('; ');
          rawModules.push({
            title: `Module ${Math.floor(k / chunkSize) + 1}`,
            description: chunk
          });
        }
      } else {
        rawModules.push({
          title: 'Course Outline',
          description: content.replace(/\n/g, ' ')
        });
      }
    }
  }

  courseData[current.code] = {
    code: current.code,
    content: content.replace(/\n/g, ' '),
    modules: rawModules,
    books
  };
}

console.log('Sample parsed course CSE 1101:');
console.log(JSON.stringify(courseData['CSE 1101'], null, 2));

console.log('Sample parsed course CSE 2101:');
console.log(JSON.stringify(courseData['CSE 2101'], null, 2));
