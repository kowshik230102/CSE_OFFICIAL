/**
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

const SEMESTERS_METADATA = [
  {
    "termCode": "Y1S1",
    "year": 1,
    "semester": 1,
    "name": "1st Year 1st Semester",
    "requiredCredits": 19.5
  },
  {
    "termCode": "Y1S2",
    "year": 1,
    "semester": 2,
    "name": "1st Year 2nd Semester",
    "requiredCredits": 19.5
  },
  {
    "termCode": "Y2S1",
    "year": 2,
    "semester": 1,
    "name": "2nd Year 1st Semester",
    "requiredCredits": 20.25
  },
  {
    "termCode": "Y2S2",
    "year": 2,
    "semester": 2,
    "name": "2nd Year 2nd Semester",
    "requiredCredits": 19.25
  },
  {
    "termCode": "Y3S1",
    "year": 3,
    "semester": 1,
    "name": "3rd Year 1st Semester",
    "requiredCredits": 21
  },
  {
    "termCode": "Y3S2",
    "year": 3,
    "semester": 2,
    "name": "3rd Year 2nd Semester",
    "requiredCredits": 22
  },
  {
    "termCode": "Y4S1",
    "year": 4,
    "semester": 1,
    "name": "4th Year 1st Semester",
    "requiredCredits": 21
  },
  {
    "termCode": "Y4S2",
    "year": 4,
    "semester": 2,
    "name": "4th Year 2nd Semester",
    "requiredCredits": 22.5
  }
];

const CURRICULUM_COURSES = [
  {
    "courseCode": "CSE 1101",
    "courseTitle": "Computer Fundamentals",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 1,
    "semester": 1,
    "termCode": "Y1S1",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Computer Basics: Introduction to Computers; History and development of Computers; Generation of Computers; Types of Computers. Computer Hardware and Peripherals: Basic Units of Computer Hardware; Keyboard; Mouse; Internal structure of CPU; Functions of RAM; ROM and Cache memory; Basic functional mechanism of HDD and CD-ROM; Different types of Monitors; Impact and Non-impact Printers; Scanner; Plotter; Typical Computer specifications. Software: Classifications; System software; Operating system concepts and importance; Components and basic functions of DOS; Windows operating system; Application software and Utility programs; Computer Virus;Application software: text processing (MS-WORD; etc); Spread sheet (MS-EXCEL etc). Language: Machine language; Assembly language; High level language; Assembler;Translator; Interpreter and Compiler. Computer Networks: Computer networks and its goals; Basic concepts on LAN; MAN; WAN and Internet systems; Internet services; Functions of Modem in Internet. Computer Ethics: Computers in the workplace; Computer crime; Rules of communications;Privacy; Intellectual property. Cyber Crime: Jurisdiction and Cyber Crime; Criminal Justice in Bangladesh and Implications on Cyber Crime; Hacking, Malicious Spreading in Viruses; Password fraud, Cheating; Cyber Pornography; Protection of Copyrights and Intellectual Property right, Unsolicited e-Mail, Defamation, Harassment and e-Mail Abuse, Present Legal Protection. Cyber Law: Definition Nature, Scope, Utility of Cyber Law; Origin and Development of Cyber Law and Internet;",
    "recommendedBooks": [
      "Deborah G. Johnson ; Computer Ethics",
      "Sara Baase : Gift of Fire: Social, Legal and Ethical Issues for Computing",
      "Technology",
      "V.Rajaraman : Fundamentals of Computer",
      "Peter Norton : Computing Fundamentals",
      "V. D. Dudej: Information Technology & Cyber Laws, Commonwealth Publishers",
      "Vivck Sood: Cyber Law Simplified, Tata McGraw Hill Publications"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Computer Basics: Introduction to Computers; History and development of Computers; Generation of Computers; Types of Computers.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Computer Hardware and Peripherals: Basic Units of Computer Hardware; Keyboard; Mouse; Internal structure of CPU; Functions of RAM; ROM and Cache memory; Basic functional mechanism of HDD and CD-ROM; Different types of Monitors; Impact and Non-impact Printers; Scanner; Plotter; Typical Computer specifications.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Software & Language: Classifications; System software; Operating system concepts and importance; Components and basic functions of DOS; Windows operating system; Application software and Utility programs; Computer Virus;Application software: text processing (MS-WORD; etc); Spread sheet (MS-EXCEL etc).; Machine language; Assembly language; High level language; Assembler;Translator; Interpreter and Compiler.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Computer Networks: Computer networks and its goals; Basic concepts on LAN; MAN; WAN and Internet systems; Internet services; Functions of Modem in Internet.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Computer Ethics: Computers in the workplace; Computer crime; Rules of communications;Privacy; Intellectual property.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Cyber Crime & Cyber Law: Jurisdiction and Cyber Crime; Criminal Justice in Bangladesh and Implications on Cyber Crime; Hacking, Malicious Spreading in Viruses; Password fraud, Cheating; Cyber Pornography; Protection of Copyrights and Intellectual Property right, Unsolicited e-Mail, Defamation, Harassment and e-Mail Abuse, Present Legal Protection.; Definition Nature, Scope, Utility of Cyber Law; Origin and Development of Cyber Law and Internet;",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 1102",
    "courseTitle": "Computer Fundamentals Sessional",
    "creditHours": 1.5,
    "courseType": "Sessional",
    "year": 1,
    "semester": 1,
    "termCode": "Y1S1",
    "contactHours": "0L+3P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sessional works based on CSE 1101",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Environment & Tool Setup: Setup development toolchain, runtime environments, and foundational experimentation for Computer Fundamentals Sessional.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Core Implementation & Problem Solving: Design, implement, and benchmark algorithmic problems and laboratory exercises aligned with CSE 1101.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Comprehensive Project Development: End-to-end software/hardware project design, documentation, testing, and team presentation.",
        "theoryContactHours": 0,
        "labContactHours": 10
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Testing, Debugging & Performance Optimization: System testing, edge-case evaluation, code profiling, and defense of project deliverables.",
        "theoryContactHours": 0,
        "labContactHours": 10
      }
    ]
  },
  {
    "courseCode": "CSE 1103",
    "courseTitle": "Structured Programming Language",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 1,
    "semester": 1,
    "termCode": "Y1S1",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Introduction to computer programming: Algorithm; Writing; debugging and running programs using C compiler. C Basics: Different Data types and their range; Operator and operands and its precedence; Input/Output; Conditional operators; Loops nested structure; Error handling; Built-in functions. Functions and Arrays: Writing & calling of User – defined functions; Recursive functions; Scope of variables; Introduction to one-dimensional arrays; Multi- dimensional arrays and array manipulation. Pointers and Strings: Introduction to pointers; Pointers and array; Pointers and functions; String I/O; String-based built-in functions; String operations; Pointer and string. Files: Introduction to files in C/C++; opening; closing and updating binary and sequential files. Advanced topics: Operations on bits; Register variable; Pre-processors in C.",
    "recommendedBooks": [
      "E. Balagurusamy: Programming with ANSI C, Tata McGraw Hill",
      "Byron Gotfried : Programming with C",
      "Robert Lafore : Programming with C",
      "Herbert Schildt : Teach yourself C"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Introduction to computer programming: Algorithm; Writing; debugging and running programs using C compiler.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "C Basics: Different Data types and their range; Operator and operands and its precedence; Input/Output; Conditional operators; Loops nested structure; Error handling; Built-in functions.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Functions and Arrays: Writing & calling of User – defined functions; Recursive functions; Scope of variables; Introduction to one-dimensional arrays; Multi- dimensional arrays and array manipulation.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Pointers and Strings: Introduction to pointers; Pointers and array; Pointers and functions; String I/O; String-based built-in functions; String operations; Pointer and string.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Files: Introduction to files in C/C++; opening; closing and updating binary and sequential files.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Advanced topics: Operations on bits; Register variable; Pre-processors in C.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 1104",
    "courseTitle": "Structured Programming Language Sessional I",
    "creditHours": 1.5,
    "courseType": "Sessional",
    "year": 1,
    "semester": 1,
    "termCode": "Y1S1",
    "contactHours": "0L+3P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sessional works based on CSE 1103",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Environment & Tool Setup: Setup development toolchain, runtime environments, and foundational experimentation for Structured Programming Language Sessional I.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Core Implementation & Problem Solving: Design, implement, and benchmark algorithmic problems and laboratory exercises aligned with CSE 1103.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Comprehensive Project Development: End-to-end software/hardware project design, documentation, testing, and team presentation.",
        "theoryContactHours": 0,
        "labContactHours": 10
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Testing, Debugging & Performance Optimization: System testing, edge-case evaluation, code profiling, and defense of project deliverables.",
        "theoryContactHours": 0,
        "labContactHours": 10
      }
    ]
  },
  {
    "courseCode": "MATH 1101",
    "courseTitle": "Differential Calculus and Co-ordinate Geometry",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 1,
    "semester": 1,
    "termCode": "Y1S1",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Differential Calculus: Limit; Continuity and differentiability; Differentiation of explicit and implicit function and parametric equations; Significance of derivatives; Differentials; Successive differentiation of various types of functions; Leibnitz's theorem; Rolle's theorem; Mean value theorems; Taylor's theorem in finite and infinite forms; Maclaurin's theorem in finite and infinite forms; Langrange's form of remainders; Cauehy's form of remainder; Expansion of functions by differentiation and integration; Partial differentiation; Euler's theorem; Tangent and Normal; Maxima and Minima; Points of inflection and their applications; Evaluation of indeterminate forms by L'Hospitals rule. Co-ordinate Geometry: Transformation of co-ordinates axes and its uses; Equation of conics and its reduction to standard forms; Pair of straight lines; Homogeneous equations of second degree; Angle between a pair of straight lines; Pair of lines joining the origin to the point of intersection of two given curves; circles; System of circles; Orthogonal circles; Radical axis, radical center, properties of radical axes; Coaxial circles and limiting Department of Computer Science and Engineering points; Equations of parabola, ellipse and hyperbola in cartesian and polar co- ordinates.",
    "recommendedBooks": [
      "Das and Mukharjee : Differential calculus",
      "J.Edwards : Differential calculus",
      "H.H.Ashwith : Analytic geometry of conic systems",
      "M.L. Khanna : Solid Geometry"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Differential Calculus: Limit; Continuity and differentiability; Differentiation of explicit and implicit function and parametric equations; Significance of derivatives; Differentials; Successive differentiation of various types of functions; Leibnitz's theorem; Rolle's theorem; Mean value theorems; Taylor's theorem in finite and infinite forms; Maclaurin's theorem in finite and infinite forms; Langrange's form of remainders; Cauehy's form of remainder; Expansion of functions by differentiation and integration; Partial differentiation; Euler's theorem; Tangent and Normal; Maxima and Minima; Points of inflection and their applications; Evaluation of indeterminate forms by L'Hospitals rule.",
        "theoryContactHours": 21,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Co-ordinate Geometry: Transformation of co-ordinates axes and its uses; Equation of conics and its reduction to standard forms; Pair of straight lines; Homogeneous equations of second degree; Angle between a pair of straight lines; Pair of lines joining the origin to the point of intersection of two given curves; circles; System of circles; Orthogonal circles; Radical axis, radical center, properties of radical axes; Coaxial circles and limiting Department of Computer Science and Engineering points; Equations of parabola, ellipse and hyperbola in cartesian and polar co- ordinates.",
        "theoryContactHours": 21,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "PHY 1101",
    "courseTitle": "Physics",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 1,
    "semester": 1,
    "termCode": "Y1S1",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Structure of Matter: Structure of matter. Different types of bonds in solids: metallic, van dar waals’; Covalent and Ionic bond, Packing in solids: Inter atomic distances and forces of equilibrium, X-ray diffraction, Bragg’s law. Atomic Physics: Atom models: Thomson atom model, Rutherford atom model, Rutherford scattering formula, Electron orbits, Bohr atom model; Energy levels and spectra; Particle properties of waves. Waves and Oscillations: Oscillations: Simple harmonic motion, Composition of simple harmonic motions and Lissajous’ figures, Damped and Forced oscillations; Resonance; Waves: Wave properties of particle: de Broglie waves, Group velocity, Phase velocity; Travelling and Standing waves; Energy calculation of Traveling and Standing waves;Intensity of waves; Beats; Doppler effect. Theories of Light: Wave theory: Huygens wave theory; Huygen’s principle and construction; Superposition of light waves; Electromagnetic theory; Particle theory: Newton’s corpuscular theory, Quantum theory of light. Interference: Introduction; Conditions of Interference; Young’s double slit experiment; Fresnel’s biprism; Thin film Interference; Interference due to multiple reflection. Diffraction: Fresnel’s and Fraunhoper diffraction; Diffraction by single and double slit; Diffraction gratings. Polarization: Introduction; Methods of producing polarized light; Polarization by reflection and refraction; Polarization by double refraction; Constrauvtion of Nicol prism; Production and analysis of polarized light; Optical activity; Optics of crystals; Polarimeters.",
    "recommendedBooks": [
      "B.L. Theraja : Modern Physics",
      "Kenneth Krane : Modern Physics",
      "Brijlal : A textbook of Optics",
      "by J Peatross & Michel ware : Physics of light and optics",
      "S.P.Puri : Waves & Oscillations"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Structure of Matter: Structure of matter. Different types of bonds in solids: metallic, van dar waals’; Covalent and Ionic bond, Packing in solids: Inter atomic distances and forces of equilibrium, X-ray diffraction, Bragg’s law.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Atomic Physics: Atom models: Thomson atom model, Rutherford atom model, Rutherford scattering formula, Electron orbits, Bohr atom model; Energy levels and spectra; Particle properties of waves.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Waves and Oscillations: Oscillations: Simple harmonic motion, Composition of simple harmonic motions and Lissajous’ figures, Damped and Forced oscillations; Resonance; Waves: Wave properties of particle: de Broglie waves, Group velocity, Phase velocity; Travelling and Standing waves; Energy calculation of Traveling and Standing waves;Intensity of waves; Beats; Doppler effect.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Theories of Light: Wave theory: Huygens wave theory; Huygen’s principle and construction; Superposition of light waves; Electromagnetic theory; Particle theory: Newton’s corpuscular theory, Quantum theory of light.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Interference: Introduction; Conditions of Interference; Young’s double slit experiment; Fresnel’s biprism; Thin film Interference; Interference due to multiple reflection.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Diffraction & Polarization: Fresnel’s and Fraunhoper diffraction; Diffraction by single and double slit; Diffraction gratings.; Introduction; Methods of producing polarized light; Polarization by reflection and refraction; Polarization by double refraction; Constrauvtion of Nicol prism; Production and analysis of polarized light; Optical activity; Optics of crystals; Polarimeters.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "HUM 1101",
    "courseTitle": "Communicative English",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 1,
    "semester": 1,
    "termCode": "Y1S1",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Introduction: Parts of Speech (Changing); Sentence making rules; Different types of sentences; Tense; Right forms of verbs; Verb conjugation. Transformation of sentences: Different types of sentences; Converting degree; Appropriate preposition; Idioms & Phrase; Voice; Narration; Correction of sentences; WH Question; Completing sentences; Synonyms and Antonyms. English in Communication: Introductions one-self; Conversation & Dialogue; Group Discussion; Notations & Functions. Paragraph Writing: Amplification of Ideas; Structure and Classifications; Topic Sentence; Topic Developers; Topic Termination; Open-ended Paragraph; Close- ended Paragraph. Essay Writing: A Hints given Essay; Without hints Essay; Free hand Essay writing on current Issues. Reading Comprehension: Precise writing; Vocabulary building; Synonym & Antonym; Use of words in different Parts of Speech; True- False (Yes/No/ Not given); Fill in the Blanks; Tree Chart, Flow Chart. Business Writing: Agenda; Notice; Memo; Meeting Minutes; Quotation; Tender; Letter Writing: Job application, Resume; Formal & Informal letter; Letter to Newspaper; Report writing: Technical Report, Lab Report, Newspaper Report.",
    "recommendedBooks": [
      "Cambridge ESOL : Cambridge IELTS 1-9 Students Book with Answers",
      "Philpot, Sarah, Curnick, Lesley : New Headway Academic Skills: Reading,",
      "Writingand Study Skill, Oxford University Press ELT",
      "Martin Hewings : Cambridge Academic English, Cambridge UniversityPress",
      "Collins Education : Collins English Skills",
      "John Langan : College Writing Skills"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Introduction: Parts of Speech (Changing); Sentence making rules; Different types of sentences; Tense; Right forms of verbs; Verb conjugation.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Transformation of sentences: Different types of sentences; Converting degree; Appropriate preposition; Idioms & Phrase; Voice; Narration; Correction of sentences; WH Question; Completing sentences; Synonyms and Antonyms.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "English in Communication & Paragraph Writing: Introductions one-self; Conversation & Dialogue; Group Discussion; Notations & Functions.; Amplification of Ideas; Structure and Classifications; Topic Sentence; Topic Developers; Topic Termination; Open-ended Paragraph; Close- ended Paragraph.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Essay Writing: A Hints given Essay; Without hints Essay; Free hand Essay writing on current Issues.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Reading Comprehension: Precise writing; Vocabulary building; Synonym & Antonym; Use of words in different Parts of Speech; True- False (Yes/No/ Not given); Fill in the Blanks; Tree Chart, Flow Chart.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Business Writing & Letter Writing: Agenda; Notice; Memo; Meeting Minutes; Quotation; Tender;; Job application, Resume; Formal & Informal letter; Letter to Newspaper; Report writing: Technical Report, Lab Report, Newspaper Report.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "HUM 1102",
    "courseTitle": "Communicative English Sessional",
    "creditHours": 0.75,
    "courseType": "Sessional",
    "year": 1,
    "semester": 1,
    "termCode": "Y1S1",
    "contactHours": "0L+3/2P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Developing Reading Skill: Strategies of reading skimming, scanning, predicting, inferencing; Practicing comprehension from literary and non literary texts. Developing Writing Skill: Sentence variety; Generating sentences; Clarity and correctness of sentences; Linking sentences for paragraphs; Writing paragraphs, essays, reports, formal and informal letters. Developing Listening Skill: Listening to recorded texts, class lectures and learning to take notes. Developing Speaking Skill: Oral skills including communicative expressions for personal identification, life at home; Giving advice and opinion; Instruction and directions, requests, complains apologies; Describing people and places; Narrating events.",
    "recommendedBooks": [
      "Cambridge ESOL : Cambridge IELTS 1-9 Students Book with Answers",
      "Philpot, Sarah, Curnick, Lesley : New Headway Academic Skills: Reading,",
      "Writing and Study Skill, Oxford University Press ELT",
      "Martin Hewings : Cambridge Academic English, Cambridge University Press",
      "Collins Education : Collins English Skills",
      "John Langan : College Writing Skills"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Developing Reading Skill: Strategies of reading skimming, scanning, predicting, inferencing; Practicing comprehension from literary and non literary texts.",
        "theoryContactHours": 0,
        "labContactHours": 6
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Developing Writing Skill: Sentence variety; Generating sentences; Clarity and correctness of sentences; Linking sentences for paragraphs; Writing paragraphs, essays, reports, formal and informal letters.",
        "theoryContactHours": 0,
        "labContactHours": 5
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Developing Listening Skill: Listening to recorded texts, class lectures and learning to take notes.",
        "theoryContactHours": 0,
        "labContactHours": 5
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Developing Speaking Skill: Oral skills including communicative expressions for personal identification, life at home; Giving advice and opinion; Instruction and directions, requests, complains apologies; Describing people and places; Narrating events.",
        "theoryContactHours": 0,
        "labContactHours": 5
      }
    ]
  },
  {
    "courseCode": "CSE 1150",
    "courseTitle": "Viva-Voce",
    "creditHours": 0.75,
    "courseType": "Viva",
    "year": 1,
    "semester": 1,
    "termCode": "Y1S1",
    "contactHours": "0L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "YEAR-1 TERM-2 B. Sc. ENGINEERING COURSES",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Comprehensive Oral Examination: Oral defense and assessment covering theoretical understanding, analytical reasoning, and practical competencies across Y1S1 courses.",
        "theoryContactHours": 0,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "ME 1200",
    "courseTitle": "Engineering Drawing",
    "creditHours": 1,
    "courseType": "Sessional",
    "year": 1,
    "semester": 2,
    "termCode": "Y1S2",
    "contactHours": "0L+2P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Scale drawing, Isometric views, Orthographic view Missing line, Sectional view, Auxiliary view, Project on Engineering Drawing and CAD using Auto CAD.",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Practical Experiments: Scale drawing, Isometric views, Orthographic view Missing line, Sectional view, Auxiliary view, Project on Engineering Drawing and CAD using Auto CAD.",
        "theoryContactHours": 0,
        "labContactHours": 14
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Comprehensive Project Implementation: Hands-on project development, documentation, and technical demonstration.",
        "theoryContactHours": 0,
        "labContactHours": 14
      }
    ]
  },
  {
    "courseCode": "CSE 1200",
    "courseTitle": "Structured Programming Language Sessional II",
    "creditHours": 0.75,
    "courseType": "Sessional",
    "year": 1,
    "semester": 2,
    "termCode": "Y1S2",
    "contactHours": "0L+3/2P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Advanced sessional works based on Structured Programming Language.",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Environment & Tool Setup: Setup development toolchain, runtime environments, and foundational experimentation for Structured Programming Language Sessional II.",
        "theoryContactHours": 0,
        "labContactHours": 6
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Core Implementation & Problem Solving: Design, implement, and benchmark algorithmic problems and laboratory exercises aligned with Advanced  Structured Programming Language..",
        "theoryContactHours": 0,
        "labContactHours": 5
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Comprehensive Project Development: End-to-end software/hardware project design, documentation, testing, and team presentation.",
        "theoryContactHours": 0,
        "labContactHours": 5
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Testing, Debugging & Performance Optimization: System testing, edge-case evaluation, code profiling, and defense of project deliverables.",
        "theoryContactHours": 0,
        "labContactHours": 5
      }
    ]
  },
  {
    "courseCode": "CSE 1201",
    "courseTitle": "Object Oriented Programming",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 1,
    "semester": 2,
    "termCode": "Y1S2",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": "CSE 1103",
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Fundamentals of OOP: Introduction to Object Oriented Programming; Principles of Object Oriented Design;Advantages of OOP over structured programming. Classes and Objects: Structure of classless; Public, private and protected members; Array of objects; Nested member class and their object; Pointer objects and pointer members; Static class member and static class; Friend function. Constructor and destructors: Default constructor; Argumented constructor; Copy constructor; Dynamic constructor; Constructor function for derived class and their order of execution; Destructor. Inheritance: Inheritance basics; Single inheritance vs. multiple inheritance; Mode of inheritance; Virtual inheritance. Polymorphism: Abstract classes; run-time and compile time polymorphism; Virtual function overloading; Run Time Type Identification (RTTI); Unary and binary operator overloading. Advanced Topics:Exception Handling; Template functions and classes, Namespace; Standard Template Library, Multi-threaded programming. Reference Language: C++.",
    "recommendedBooks": [
      "Matt Weisfeld : The Object-Oriented Thought Process.",
      "Brett D. McLaughlin, Gary Pollice, Dave West: Head First Object-Oriented",
      "Analysis and Design.",
      "Martin Fowler : Refactoring: Improving the Design of Existing Code.",
      "Herbert Schildt : Teach Yourself C++."
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Fundamentals of OOP: Introduction to Object Oriented Programming; Principles of Object Oriented Design;Advantages of OOP over structured programming.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Classes and Objects: Structure of classless; Public, private and protected members; Array of objects; Nested member class and their object; Pointer objects and pointer members; Static class member and static class; Friend function.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Constructor and destructors: Default constructor; Argumented constructor; Copy constructor; Dynamic constructor; Constructor function for derived class and their order of execution; Destructor.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Inheritance: Inheritance basics; Single inheritance vs. multiple inheritance; Mode of inheritance; Virtual inheritance.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Polymorphism: Abstract classes; run-time and compile time polymorphism; Virtual function overloading; Run Time Type Identification (RTTI); Unary and binary operator overloading.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Advanced Topics & Reference Language: Exception Handling; Template functions and classes, Namespace; Standard Template Library, Multi-threaded programming.; C++.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 1202",
    "courseTitle": "Object Oriented Programming Sessional",
    "creditHours": 1.5,
    "courseType": "Sessional",
    "year": 1,
    "semester": 2,
    "termCode": "Y1S2",
    "contactHours": "0L+3P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sessional works based on CSE 1201",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Environment & Tool Setup: Setup development toolchain, runtime environments, and foundational experimentation for Object Oriented Programming Sessional.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Core Implementation & Problem Solving: Design, implement, and benchmark algorithmic problems and laboratory exercises aligned with CSE 1201.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Comprehensive Project Development: End-to-end software/hardware project design, documentation, testing, and team presentation.",
        "theoryContactHours": 0,
        "labContactHours": 10
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Testing, Debugging & Performance Optimization: System testing, edge-case evaluation, code profiling, and defense of project deliverables.",
        "theoryContactHours": 0,
        "labContactHours": 10
      }
    ]
  },
  {
    "courseCode": "CSE 1203",
    "courseTitle": "Discrete Mathematics",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 1,
    "semester": 2,
    "termCode": "Y1S2",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Logic and Proofs: Propositional Logic; Propositional Equivalences; Predicates and Quantifiers; Nested Quantifiers; Rules of Inference; Introduction to Proofs; Proof Methods and Strategy. Sets and Functions: Sets; Set Representations; Subsets; Power set; Cartesian Products; Set Identities; Operations on sets; Laws of set operation; Properties and laws of various set numbers; Functions; One-to-One and Onto functions; Inverse functions; Compositions of functions; Floor and ceiling functions. Induction and Recursion: Mathematical Induction; Strong Induction and Well- Ordering; Recursive Definitions and Structural Induction; Recursive Algorithms. Counting: Basics of counting; Pigeonhole Principle; Permutations and Combinations; Advanced Counting Techniques. Relations: Introduction to Relations; Functions as Relations; Properties of Relations; Combining Relations; Representing Relations: Matrices and Digraphs; Closures of Relations. Graph: Graphs and Graph models; Graph terminology and special types of Graphs; Representing Graphs; Isomorphism of Graphs; Connectivity; Graph Algorithms; Planner Graph; Graph Colouring. Trees: Introduction to trees; Properties of trees; Different types of trees; Application of trees; Tree traversal algorithms; Infix, Prefix and Postfix Notations ; Spanning trees.",
    "recommendedBooks": [
      "Kenneth H. Rosen: Discrete Mathematics and its Applications, Tata McGraw-",
      "Hill.",
      "Donald F. Stanat and David F. McAllister: Discrete Mathematics in Computer",
      "Science, Prentice Hall College Div.",
      "C. L. Liu: Elements of Discrete Mathematics, Tata McGraw-Hill.",
      "Norman L. Biggs: Discrete Mathematics, Oxford University Press.",
      "Thomas Koshy: Discrete Mathematics with Applications, Elsevier."
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Logic and Proofs: Propositional Logic; Propositional Equivalences; Predicates and Quantifiers; Nested Quantifiers; Rules of Inference; Introduction to Proofs; Proof Methods and Strategy.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Sets and Functions: Sets; Set Representations; Subsets; Power set; Cartesian Products; Set Identities; Operations on sets; Laws of set operation; Properties and laws of various set numbers; Functions; One-to-One and Onto functions; Inverse functions; Compositions of functions; Floor and ceiling functions.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Induction and Recursion: Mathematical Induction; Strong Induction and Well- Ordering; Recursive Definitions and Structural Induction; Recursive Algorithms.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Counting: Basics of counting; Pigeonhole Principle; Permutations and Combinations; Advanced Counting Techniques.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Relations: Introduction to Relations; Functions as Relations; Properties of Relations; Combining Relations; Representing Relations: Matrices and Digraphs; Closures of Relations.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Graph & Trees: Graphs and Graph models; Graph terminology and special types of Graphs; Representing Graphs; Isomorphism of Graphs; Connectivity; Graph Algorithms; Planner Graph; Graph Colouring.; Introduction to trees; Properties of trees; Different types of trees; Application of trees; Tree traversal algorithms; Infix, Prefix and Postfix Notations ; Spanning trees.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "EEE 1201",
    "courseTitle": "Basic Electrical Engineering",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 1,
    "semester": 2,
    "termCode": "Y1S2",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Electric current and Ohm’s law: Fundamental electrical concepts and measuring units; Electron drift velocity; Charge velocity and velocity of field propagation; Electric potential; Conductance and conductivity; Variation of resistivity with temperature; Ohm’s law; Resistors in series and parallel; Voltage divider rule; Short and open circuits; Kirchoff’s current law (KCL) and Kirchoff’s voltage law (KVL); Problems solved by these law. Networks Theorems: Independent and dependent sources; Superposition theorem; Millman’s theorem; Reciprocity theorem; Thevenin's theorem; Norton's theorem; Maximum power transfer theorem; Mesh and Node circuit analysis; Reduction of complicated networks; T and -section network. Alternating Current: General AC theory; AC power; Average and RMS value of AC voltage and current; Use of complex quantities in AC circuits; Resonant circuits; Q- value and bandwidth. DC Generator: Principles; construction; classification; armature winding; voltage build up; armature reactions and commutation; losses of efficiency; parallel operation of DC generators. DC Motor: Operation; types; losses and efficiency; starting; separately excited DC motor; permanent magnet DC motor; speed-torque characteristics; methods of starting and speed control; applications of DC motors. Transformer: Principle; construction; vector diagrams and voltage regulations; equivalent circuits; losses and efficiency.",
    "recommendedBooks": [
      "Charles K. Alexander, Matthew N.O. Sadiku : Fundamentals of Electric Circuits.",
      "Robert L. Boylestad : Introductory Circuit Analysis",
      "Rosenblatt,FRIEDMAN :Direct and Alternating Current Machinery",
      "B.L. Theraja :Textbook of Electrical Technology",
      "A. K. Sawhney : A Course in Electrical"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Electric current and Ohm’s law: Fundamental electrical concepts and measuring units; Electron drift velocity; Charge velocity and velocity of field propagation; Electric potential; Conductance and conductivity; Variation of resistivity with temperature; Ohm’s law; Resistors in series and parallel; Voltage divider rule; Short and open circuits; Kirchoff’s current law (KCL) and Kirchoff’s voltage law (KVL); Problems solved by these law.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Networks Theorems: Independent and dependent sources; Superposition theorem; Millman’s theorem; Reciprocity theorem; Thevenin's theorem; Norton's theorem; Maximum power transfer theorem; Mesh and Node circuit analysis; Reduction of complicated networks; T and -section network.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Alternating Current: General AC theory; AC power; Average and RMS value of AC voltage and current; Use of complex quantities in AC circuits; Resonant circuits; Q- value and bandwidth.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "DC Generator: Principles; construction; classification; armature winding; voltage build up; armature reactions and commutation; losses of efficiency; parallel operation of DC generators.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "DC Motor: Operation; types; losses and efficiency; starting; separately excited DC motor; permanent magnet DC motor; speed-torque characteristics; methods of starting and speed control; applications of DC motors.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Transformer: Principle; construction; vector diagrams and voltage regulations; equivalent circuits; losses and efficiency.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "EEE 1202",
    "courseTitle": "Basic Electrical Engineering Sessional",
    "creditHours": 1.5,
    "courseType": "Sessional",
    "year": 1,
    "semester": 2,
    "termCode": "Y1S2",
    "contactHours": "0L+3P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sessional works based on EEE 1201",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Environment & Tool Setup: Setup development toolchain, runtime environments, and foundational experimentation for Basic Electrical Engineering Sessional.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Core Implementation & Problem Solving: Design, implement, and benchmark algorithmic problems and laboratory exercises aligned with EEE 1201.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Comprehensive Project Development: End-to-end software/hardware project design, documentation, testing, and team presentation.",
        "theoryContactHours": 0,
        "labContactHours": 10
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Testing, Debugging & Performance Optimization: System testing, edge-case evaluation, code profiling, and defense of project deliverables.",
        "theoryContactHours": 0,
        "labContactHours": 10
      }
    ]
  },
  {
    "courseCode": "MATH 1201",
    "courseTitle": "Integral Calculus, Differential Equation and Series Solutions",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 1,
    "semester": 2,
    "termCode": "Y1S2",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Integral Calculus: Anti-derivative and Techniques of Indefinite integrals; Definite integrals: Geometric interpretation of definite integrals; Fundamental theorem of calculus I and II; General properties; Evaluation of definite integrals. Reduction formulas; Applications of definite integrals to find area and arc-length of 2-curves; Solid revolutions; Volume and surface area of hollow and solids bodies; Improper integrals; Convergence of improper integrals; Beta and gamma functions, their properties and applications to solve integrals. Ordinary Differential Equation: Degree and order of ordinary differential equations; Formation of differential equations; Solutions of first order differential equations by various methods; Solutions of general linear differential equations of second and higher orders with constant coefficients; Solution of homogeneous linear differential equations; Solution of higher order differential equations when the dependent of independent variables are absent; Solution of differential equation with constant coefficients by operator method; Differential equations with variable coefficients. Series Solution: Solution of differential equations in series by the method of Frobenius; Bessel’s functions, Legendre’s polynomials and their properties.",
    "recommendedBooks": [
      "Das and Mukharjee : Integral Calculus",
      "A.K.Hazra : Integral Calculus",
      "S L Ross : Differential Equations",
      "Frank Ayres : Differential Equations"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Integral Calculus: Anti-derivative and Techniques of Indefinite integrals; Definite integrals: Geometric interpretation of definite integrals; Fundamental theorem of calculus I and II; General properties; Evaluation of definite integrals. Reduction formulas; Applications of definite integrals to find area and arc-length of 2-curves; Solid revolutions; Volume and surface area of hollow and solids bodies; Improper integrals; Convergence of improper integrals; Beta and gamma functions, their properties and applications to solve integrals.",
        "theoryContactHours": 14,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Ordinary Differential Equation: Degree and order of ordinary differential equations; Formation of differential equations; Solutions of first order differential equations by various methods; Solutions of general linear differential equations of second and higher orders with constant coefficients; Solution of homogeneous linear differential equations; Solution of higher order differential equations when the dependent of independent variables are absent; Solution of differential equation with constant coefficients by operator method; Differential equations with variable coefficients.",
        "theoryContactHours": 14,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Series Solution: Solution of differential equations in series by the method of Frobenius; Bessel’s functions, Legendre’s polynomials and their properties.",
        "theoryContactHours": 14,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "HUM 1201",
    "courseTitle": "Economics",
    "creditHours": 2,
    "courseType": "Theory",
    "year": 1,
    "semester": 2,
    "termCode": "Y1S2",
    "contactHours": "2L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Basic Concepts of Economics: Definition and subject matter of Economics; Microeconomics vs macroeconomics; Law of Economics; Central economic problems of every society; Different economic systems; Economics and Engineering. Theory of Demand, Supply and Consumer Behavior: Law of Demand; Demand schedule and demand curve; Supply law, Supply schedule and supply curve; Shift in demand and supply; Equilibrium in the market; Elasticity of demand and supply Production and Costs and Theory of the Firm: Meaning of production; Factors of production; Concepts of total, average and marginal costs, fixed and variable costs. Basic Concepts of Macroeconomics: Growth; Unemployment; Inflation; Philips Curve, Business cycle; Circular flow of economics; Two, three and four sector economics. National Income accounting and determination: Concepts of GNP, GDP and national income; Methods of national income accounting; Problems of national income accounting; Keynesian model of national income determination; The multiplier; Effect of fiscal policy in the Keynesian model. Budgets of Bangladesh: The revenue at the capital budget; Income, expenditure of the government; direct and indirect taxes.",
    "recommendedBooks": [
      "K. K. Dewett: Modern Economic Theory",
      "H.L Ahuja: Advanced Economic Theory",
      "A. Asimakopulos: An Introduction To Economic Theory",
      "A. Koutsoyiannis: Modern Microeconomics"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Basic Concepts of Economics: Definition and subject matter of Economics; Microeconomics vs macroeconomics; Law of Economics; Central economic problems of every society; Different economic systems; Economics and Engineering.",
        "theoryContactHours": 5,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Theory of Demand, Supply and Consumer Behavior: Law of Demand; Demand schedule and demand curve; Supply law, Supply schedule and supply curve; Shift in demand and supply; Equilibrium in the market; Elasticity of demand and supply",
        "theoryContactHours": 5,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Production and Costs and Theory of the Firm: Meaning of production; Factors of production; Concepts of total, average and marginal costs, fixed and variable costs.",
        "theoryContactHours": 5,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Basic Concepts of Macroeconomics: Growth; Unemployment; Inflation; Philips Curve, Business cycle; Circular flow of economics; Two, three and four sector economics.",
        "theoryContactHours": 5,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "National Income accounting and determination: Concepts of GNP, GDP and national income; Methods of national income accounting; Problems of national income accounting; Keynesian model of national income determination; The multiplier; Effect of fiscal policy in the Keynesian model.",
        "theoryContactHours": 4,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Budgets of Bangladesh: The revenue at the capital budget; Income, expenditure of the government; direct and indirect taxes.",
        "theoryContactHours": 4,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 1250",
    "courseTitle": "Viva-Voce",
    "creditHours": 0.75,
    "courseType": "Viva",
    "year": 1,
    "semester": 2,
    "termCode": "Y1S2",
    "contactHours": "0L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "YEAR-2 TERM-1 B. Sc. ENGINEERING COURSES",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Comprehensive Oral Examination: Oral defense and assessment covering theoretical understanding, analytical reasoning, and practical competencies across Y1S2 courses.",
        "theoryContactHours": 0,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 2101",
    "courseTitle": "Data Structures",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 2,
    "semester": 1,
    "termCode": "Y2S1",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": "CSE 1103",
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Introduction: Concepts and Examples of Elementary Data Objects; Necessity of Structured Data; Types of Data Structure; Ideas on Linear and Nonlinear Data Structure. Linear Array: Linear Array& its representation in memory; Traversing LA; Insertion & Deletion in LA; Bubble Sort, Linear Search and binary Search; Multidimensional Array and its representation in memory; Algebra of matrices; Sparse matrices; Stack: Stack representation and applications; PUSH and POP operation on stack; Polish Notation, reverse polish notation; Evaluation of a postfix expression; Transforming infix expression into postfix expression. Queue: Its representation; Insertion & deletion in Queue; Priority Queues; Recursion [Factorial function, Fibonacci sequence, Ackermann function, Towers of Hanoi]. Linked List: Linked list and its representation in memory; Traversing, Searching, Insertion and Deletion operation on Linked list; Circular List; Header linked lists; Two way lists. Complexity: Algorithm and flow chart; Complexity of algorithms; Rate of growth; Big O notation; Complexity of Linear Search; Binary search and Bubble sort algorithm. Sorting: Insertion sort, selection sort, quick sort, merge sort; Searching and data modification; Hash function; Collision resolution, Chaining. Graphs: Introduction, Definitions and terminology, Graph representations, Traversals, Shortest path and transitive closure, Activity networks, Topological sort and critical paths, Graph Algorithms- Breadth First Search, Depth First Search, Minimum Spanning Tree, Kruskal and Prims Algorithm. Tree: Tree terminology; Representation of binary trees in memory; Traversing binary tree; Binary search tree; Insertion and deletion on binary search tree; Insertion and deletion on heap; Heap sort; B trees; General tree.",
    "recommendedBooks": [
      "Seymour Lipschetz : Data Structure",
      "Y. Langsam, Augenstein, A. M.Tanenbaum: Data Structures Using C and C++",
      "Edward M. Reingold : Data structures",
      "Robert Sedgwick : Algorithms in C",
      "Niklaus wirth : Algorithms and Data Structures Program"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Introduction: Concepts and Examples of Elementary Data Objects; Necessity of Structured Data; Types of Data Structure; Ideas on Linear and Nonlinear Data Structure.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Linear Array: Linear Array& its representation in memory; Traversing LA; Insertion & Deletion in LA; Bubble Sort, Linear Search and binary Search; Multidimensional Array and its representation in memory; Algebra of matrices; Sparse matrices; Stack: Stack representation and applications; PUSH and POP operation on stack; Polish Notation, reverse polish notation; Evaluation of a postfix expression; Transforming infix expression into postfix expression.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Queue & Linked List: Its representation; Insertion & deletion in Queue; Priority Queues; Recursion [Factorial function, Fibonacci sequence, Ackermann function, Towers of Hanoi].; Linked list and its representation in memory; Traversing, Searching, Insertion and Deletion operation on Linked list; Circular List; Header linked lists; Two way lists.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Complexity: Algorithm and flow chart; Complexity of algorithms; Rate of growth; Big O notation; Complexity of Linear Search; Binary search and Bubble sort algorithm.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Sorting: Insertion sort, selection sort, quick sort, merge sort; Searching and data modification; Hash function; Collision resolution, Chaining.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Graphs & Tree: Introduction, Definitions and terminology, Graph representations, Traversals, Shortest path and transitive closure, Activity networks, Topological sort and critical paths, Graph Algorithms- Breadth First Search, Depth First Search, Minimum Spanning Tree, Kruskal and Prims Algorithm.; Tree terminology; Representation of binary trees in memory; Traversing binary tree; Binary search tree; Insertion and deletion on binary search tree; Insertion and deletion on heap; Heap sort; B trees; General tree.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 2102",
    "courseTitle": "Data Structures Sessional",
    "creditHours": 1.5,
    "courseType": "Sessional",
    "year": 2,
    "semester": 1,
    "termCode": "Y2S1",
    "contactHours": "0L+3P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sessional works based on CSE 2101",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Environment & Tool Setup: Setup development toolchain, runtime environments, and foundational experimentation for Data Structures Sessional.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Core Implementation & Problem Solving: Design, implement, and benchmark algorithmic problems and laboratory exercises aligned with CSE 2101.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Comprehensive Project Development: End-to-end software/hardware project design, documentation, testing, and team presentation.",
        "theoryContactHours": 0,
        "labContactHours": 10
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Testing, Debugging & Performance Optimization: System testing, edge-case evaluation, code profiling, and defense of project deliverables.",
        "theoryContactHours": 0,
        "labContactHours": 10
      }
    ]
  },
  {
    "courseCode": "CSE 2103",
    "courseTitle": "Design Pattern and Java Programming",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 2,
    "semester": 1,
    "termCode": "Y2S1",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": "CSE 1201",
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Introduction: Java Programming Environment, Fundamental Programming Structures in Java, Object and Classes, Inheritance, Interfaces, Exceptions, Streams and I/O Programming, Polymorphism, Multi-threaded Programming. Design Tools: Introduction to UML, Identification of Scenarios and UML Use Case Diagrams, UML Interaction Diagram, Scenario Elements in terms of CRC Models. Design Patterns: Introduction, Creational Patterns - Abstract Factory, Builder, Factory Method, Prototype, Singleton; Structural Patterns - Adapter, Bridge, Composite, Decoder, Proxy, Facade, Flyweight; Behavioral Patterns- Chain, Command, Interpreter, Iterator, Mediator, Memento, Observer, State, Strategy, Visitor, Template Method. Java GUI Programming: Creating Windows, Events Handling, User Interface Components with Swing, Applets, Java Server Pages, Java Servlets, Java Beans, JDBC Programming. Java Network Programming: Client-Server Model, Socket Programming, Distributed Computing, RMI-based Application.",
    "recommendedBooks": [
      "Rajkumar Buyya, S. T. Selvi and X. Chu: Object –Oriented Programming with",
      "Java: Essentials and Applications, McGraw Hill",
      "Deitel & Deitel: Java How To Program, Prentice Hall",
      "McConnell: Code Complete: a practical handbook of software construction.",
      "E. Gamma (aka Gang Of Four): Design Patterns: Elements of Reusable OO",
      "Software.",
      "Cay S. Horstmann: Object-Oriented Design and Patterns"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Introduction: Java Programming Environment, Fundamental Programming Structures in Java, Object and Classes, Inheritance, Interfaces, Exceptions, Streams and I/O Programming, Polymorphism, Multi-threaded Programming.",
        "theoryContactHours": 9,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Design Tools: Introduction to UML, Identification of Scenarios and UML Use Case Diagrams, UML Interaction Diagram, Scenario Elements in terms of CRC Models.",
        "theoryContactHours": 9,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Design Patterns: Introduction, Creational Patterns - Abstract Factory, Builder, Factory Method, Prototype, Singleton; Structural Patterns - Adapter, Bridge, Composite, Decoder, Proxy, Facade, Flyweight; Behavioral Patterns- Chain, Command, Interpreter, Iterator, Mediator, Memento, Observer, State, Strategy, Visitor, Template Method.",
        "theoryContactHours": 8,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Java GUI Programming: Creating Windows, Events Handling, User Interface Components with Swing, Applets, Java Server Pages, Java Servlets, Java Beans, JDBC Programming.",
        "theoryContactHours": 8,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Java Network Programming: Client-Server Model, Socket Programming, Distributed Computing, RMI-based Application.",
        "theoryContactHours": 8,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 2104",
    "courseTitle": "Design Pattern and Java Programming Sessional",
    "creditHours": 1.5,
    "courseType": "Sessional",
    "year": 2,
    "semester": 1,
    "termCode": "Y2S1",
    "contactHours": "0L+3P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sessional works based on CSE 2103",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Environment & Tool Setup: Setup development toolchain, runtime environments, and foundational experimentation for Design Pattern and Java Programming Sessional.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Core Implementation & Problem Solving: Design, implement, and benchmark algorithmic problems and laboratory exercises aligned with CSE 2103.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Comprehensive Project Development: End-to-end software/hardware project design, documentation, testing, and team presentation.",
        "theoryContactHours": 0,
        "labContactHours": 10
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Testing, Debugging & Performance Optimization: System testing, edge-case evaluation, code profiling, and defense of project deliverables.",
        "theoryContactHours": 0,
        "labContactHours": 10
      }
    ]
  },
  {
    "courseCode": "EEE 2101",
    "courseTitle": "Electronic Devices and Circuits",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 2,
    "semester": 1,
    "termCode": "Y2S1",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Semiconductor Diodes: Energy bands in solids; Valence and conduction band; Classification of solids in terms of energy bands; Work function, Electron emission; Intrinsic and Extrinsic semiconductors, n-type and p-type semiconductors, P-N junction diodes and their V-I characteristics; Zener diode; Tunnel diode; Varactor diode; Thermistor; Photodiode and LDR; Transition and Diffusion capacity. Diode Circuits: Ideal rectifier concept; Half wave and Full wave rectifiers; High Precision rectifiers; Filters; Voltage regulators; Voltage doubler; Clippers; Clampers. Bipolar Junction Transistors: Working principle of PNP and NPN transistor; Transistor as an amplifier, Common-base, Common-emitter and Common Collector Configurations; Input and output characteristics of CB, CE, and CC transistor connections; Load line analysis; Operating point; Performance of transistor operation; Cutoff and Saturation points. Field-Effect Transistors (FET):Construction and classification; Principle of operation; Characteristic curves; Channel ohmic and pinch-off region; Characteristic parameters of the FET; Effect of temperature on FET, MOSFET, Classification of MOSFET, CMOS. Operational Amplifier: Difference amplifier CMRR, Ideal operational amplifier; Inverting amplifier, Non-inverting amplifier; Summing Amplifier, Integrator, Differentiator, Linear and non-linear applications of operational amplifier; Comparator and Converter; 741 monostable and bistable multivibrator. Oscillators: Positive feedback; Condition of oscillation; RC phase shift oscillator; Wein bridge oscillator; Resonant circuit oscillators; Crystal oscillator and Waveform generators. Others:Diode logic gates; Transistor switches; Transistor gates; MOS gates; Logic Families: TTL, ECL, IIL and CMOS logic with operation details; Propagation delay, product and noise immunity; Open collector and high impedance gates.",
    "recommendedBooks": [
      "Jacob Millman and Christos C. Halkias: Electronic Devices and Circuits.",
      "Albert D. Helfrick and William David Cooper: Modern Electronics",
      "Instrumentation and Measurement Techniques.",
      "Albert Paul Malvino: Electronic Principles."
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Semiconductor Diodes: Energy bands in solids; Valence and conduction band; Classification of solids in terms of energy bands; Work function, Electron emission; Intrinsic and Extrinsic semiconductors, n-type and p-type semiconductors, P-N junction diodes and their V-I characteristics; Zener diode; Tunnel diode; Varactor diode; Thermistor; Photodiode and LDR; Transition and Diffusion capacity.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Diode Circuits: Ideal rectifier concept; Half wave and Full wave rectifiers; High Precision rectifiers; Filters; Voltage regulators; Voltage doubler; Clippers; Clampers.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Bipolar Junction Transistors & Field-Effect Transistors (FET): Working principle of PNP and NPN transistor; Transistor as an amplifier, Common-base, Common-emitter and Common Collector Configurations; Input and output characteristics of CB, CE, and CC transistor connections; Load line analysis; Operating point; Performance of transistor operation; Cutoff and Saturation points.; Construction and classification; Principle of operation; Characteristic curves; Channel ohmic and pinch-off region; Characteristic parameters of the FET; Effect of temperature on FET, MOSFET, Classification of MOSFET, CMOS.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Operational Amplifier: Difference amplifier CMRR, Ideal operational amplifier; Inverting amplifier, Non-inverting amplifier; Summing Amplifier, Integrator, Differentiator, Linear and non-linear applications of operational amplifier; Comparator and Converter; 741 monostable and bistable multivibrator.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Oscillators: Positive feedback; Condition of oscillation; RC phase shift oscillator; Wein bridge oscillator; Resonant circuit oscillators; Crystal oscillator and Waveform generators.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Others & Families: Diode logic gates; Transistor switches; Transistor gates; MOS gates; Logic; TTL, ECL, IIL and CMOS logic with operation details; Propagation delay, product and noise immunity; Open collector and high impedance gates.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "EEE 2102",
    "courseTitle": "Electronic Devices and Circuits Sessional",
    "creditHours": 1.5,
    "courseType": "Sessional",
    "year": 2,
    "semester": 1,
    "termCode": "Y2S1",
    "contactHours": "0L+3P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sessional works based on EEE 2101",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Environment & Tool Setup: Setup development toolchain, runtime environments, and foundational experimentation for Electronic Devices and Circuits Sessional.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Core Implementation & Problem Solving: Design, implement, and benchmark algorithmic problems and laboratory exercises aligned with EEE 2101.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Comprehensive Project Development: End-to-end software/hardware project design, documentation, testing, and team presentation.",
        "theoryContactHours": 0,
        "labContactHours": 10
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Testing, Debugging & Performance Optimization: System testing, edge-case evaluation, code profiling, and defense of project deliverables.",
        "theoryContactHours": 0,
        "labContactHours": 10
      }
    ]
  },
  {
    "courseCode": "MATH 2101",
    "courseTitle": "Vector, Matrices and Linear Algebra",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 2,
    "semester": 1,
    "termCode": "Y2S1",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Vector Analysis: Vectors and scalars: definitions and fundamental laws, product of vectors, geometrical and physical interpretations, reciprocal vectors. Vector Geometry: equation of planes, straight lines and spheres. Vector differentiation, Vector differential operators, gradient, divergence, curl and their physical interpretations. Vector integration, Green's theorem, Gauss' theorem and Stokes’ theorem and their applications. Curvilinear co-ordinates. Matrices and Linear Algebra: Definitions and properties of different types of Matrices, operations for matrices and related theorems. Transpose of a matrix and inverse matrix, rank of a matrix. Matrix Decompositions: Introduction, LU decomposition, QR decomposition, Cholesky decomposition, Jordan Decomposition, Spectral decomposition, Singular value decomposition, Applications. System of linear equations: Echelon, normal and canonical forms of matrices. Consistency and solutions of homogeneous and non-homogeneous systems of linear equations by matrix methods. Vector spaces and subspaces, sum and direct sum, linear dependence and independence, basis and dimension. Liner transformation, kernel, image, nullity, rank. Matrix representation of linear operator, change of basis, similarity, matrices and linear mapping. Characteristic roots and characteristic vectors of linear transformations and applications.",
    "recommendedBooks": [
      "M.R.Spigel : Vector and Tensor Analysis",
      "Frank Ayres : Matrices",
      "M. R. Spiegel : Linear Algebra",
      "Seymour Lipschutz, Marc Lipson : Linear Algebra, Schaum’s Outline Series,",
      "McGraw-Hill"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Vector Analysis: Vectors and scalars: definitions and fundamental laws, product of vectors, geometrical and physical interpretations, reciprocal vectors. Vector",
        "theoryContactHours": 14,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Geometry: equation of planes, straight lines and spheres. Vector differentiation, Vector differential operators, gradient, divergence, curl and their physical interpretations. Vector integration, Green's theorem, Gauss' theorem and Stokes’ theorem and their applications. Curvilinear co-ordinates.",
        "theoryContactHours": 14,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Matrices and Linear Algebra: Definitions and properties of different types of Matrices, operations for matrices and related theorems. Transpose of a matrix and inverse matrix, rank of a matrix. Matrix Decompositions: Introduction, LU decomposition, QR decomposition, Cholesky decomposition, Jordan Decomposition, Spectral decomposition, Singular value decomposition, Applications. System of linear equations: Echelon, normal and canonical forms of matrices. Consistency and solutions of homogeneous and non-homogeneous systems of linear equations by matrix methods. Vector spaces and subspaces, sum and direct sum, linear dependence and independence, basis and dimension. Liner transformation, kernel, image, nullity, rank. Matrix representation of linear operator, change of basis, similarity, matrices and linear mapping. Characteristic roots and characteristic vectors of linear transformations and applications.",
        "theoryContactHours": 14,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "STAT 2101",
    "courseTitle": "Elementary Statistics and Probability",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 2,
    "semester": 1,
    "termCode": "Y2S1",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Statistics: Meaning and Scope, Variables and Attributes. Collections and presentation of statistical data. Frequency distribution and Graphical Representation. Analysis of Statistical Data: Location, Dispersion and their measures. Skewness, Kurtosis and their measures; Moment and cumulants. Elements of Probability: Sample Space, Events, Union and Intersection of Events. Probability of Events. Loss of probability. Frequency limit and probabilities. Addition law of probability. Application to Occupancy problems, Bose-Einstein statistics, Fermi-Dirac statistics, Conditional probabilities. Bayes probability, Chebysev's Inequality. Random Variables and Probability Distribution: Basic concepts. Discrete and continuous random variables. Density and distributional functions. Mathematical expectation and variance. conditional expectation and conditional variance, expected values and variance of the density distributions. Moments and cumulants generating functions, Characteristics function. Study of Binomial, Poisson, Normal, Geometric, Negative binomial, Hypergeometric, Multinomial, Cauchy and Wibul distribution.",
    "recommendedBooks": [
      "S.C. Gupta and V.K. Kapoor : Fundamentals of Mathematical Statistics",
      "R.N. Shill & S.C. Debnath : An introduction to the theory of Statistics",
      "M.G. Mostafa : Methods of Statistics",
      "Dr Manindra Kumar Roy : An Introduction to the theory of Probability"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Statistics: Meaning and Scope, Variables and Attributes. Collections and presentation of statistical data. Frequency distribution and Graphical Representation.",
        "theoryContactHours": 11,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Analysis of Statistical Data: Location, Dispersion and their measures. Skewness, Kurtosis and their measures; Moment and cumulants.",
        "theoryContactHours": 11,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Elements of Probability: Sample Space, Events, Union and Intersection of Events. Probability of Events. Loss of probability. Frequency limit and probabilities. Addition law of probability. Application to Occupancy problems, Bose-Einstein statistics, Fermi-Dirac statistics, Conditional probabilities. Bayes probability, Chebysev's Inequality.",
        "theoryContactHours": 10,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Random Variables and Probability Distribution: Basic concepts. Discrete and continuous random variables. Density and distributional functions. Mathematical expectation and variance. conditional expectation and conditional variance, expected values and variance of the density distributions. Moments and cumulants generating functions, Characteristics function. Study of Binomial, Poisson, Normal, Geometric, Negative binomial, Hypergeometric, Multinomial, Cauchy and Wibul distribution.",
        "theoryContactHours": 10,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 2150",
    "courseTitle": "Viva-Voce",
    "creditHours": 0.75,
    "courseType": "Viva",
    "year": 2,
    "semester": 1,
    "termCode": "Y2S1",
    "contactHours": "0L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "YEAR-2 TERM-2 B. Sc. ENGINEERING COURSES",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Comprehensive Oral Examination: Oral defense and assessment covering theoretical understanding, analytical reasoning, and practical competencies across Y2S1 courses.",
        "theoryContactHours": 0,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 2200",
    "courseTitle": "Analytical Programming Sessional",
    "creditHours": 1.5,
    "courseType": "Sessional",
    "year": 2,
    "semester": 2,
    "termCode": "Y2S2",
    "contactHours": "0L+3P Hrs/Week",
    "prerequisite": "CSE 1103, CSE 1201",
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Student will solve at least 30 problems (ACM-ICPC, NCPC, ICFP, UVA like) using C, C++ or Java. Among them at least three problems should be submitted from Geometry, Mathematics, String Processing, Tree, Graph and Sorting Techniques.",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Practical Experiments: Student will solve at least 30 problems (ACM-ICPC, NCPC, ICFP, UVA like) using C, C++ or Java. Among them at least three problems should be submitted from Geometry, Mathematics, String Processing, Tree, Graph and Sorting Techniques.",
        "theoryContactHours": 0,
        "labContactHours": 21
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Comprehensive Project Implementation: Hands-on project development, documentation, and technical demonstration.",
        "theoryContactHours": 0,
        "labContactHours": 21
      }
    ]
  },
  {
    "courseCode": "CSE 2201",
    "courseTitle": "Algorithms",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 2,
    "semester": 2,
    "termCode": "Y2S2",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": "CSE 2101",
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Asymptotic notations: Complexity analysis of algorithms, worst case, best case and average case. Sorting algorithms: Divide and Conquer approach, Merge Sort and Quick Sort Algorithm, complexity analysis, worst and average case analysis, Heap Construction Algorithm, Heap sort, Application of Heap: Priority Queue, Decision tree model and (worst case) lower bound on sorting, Sorting in linear time - radix sort, bucket sort, counting sort, etc. Graph algorithms: Representation of Graphs, Breadth First Search, Depth First Search, Minimum Spanning Tree, Kruskal and Prims Algorithm. Shortest Path algorithms: Dijkstra‟s Algorithm, Bellman-Ford Algorithm. Floyd Warshall Algorithm. Searching algorithms: Binary search trees, balanced binary search trees, AVL trees and redblacktrees, B-trees, skip lists, hashing. Priority queues, heaps, Interval trees. Dynamic Programming: Longest Common Subsequence (LCS), Matrix ChainMultiplication (MCM). Greedy Algorithm: Greedy Algorithm, Activity Selection Problem, Huffman Codes and its application, Knapsack problem, Traveling Salesperson Problem. Recurrences and Backtracking: Recurrences, NP-Hard and NP-Complete Problems,Backtracking, n-Queen Problem, Branch and Bounds. Reducibility between problems and NP-completeness: Lower bound theory, Discussion of different NP-complete problems like satisfiability, clique, vertex cover, independent set, Hamiltonian cycle, TSP, knapsack, set cover, bin packing, etc. Computational Geometry, Line Segment Properties, Convex Hull, Graham Scan Algorithm of Convex Hull.",
    "recommendedBooks": [
      "Cormen : Introduction to Algorithms",
      "Horowitz, Shanny : Computer Algorithms",
      "D. E. Knuth : The art of Computer Programming",
      "M. Allen : Data Structure and Algorithm analysis in C++."
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Asymptotic notations: Complexity analysis of algorithms, worst case, best case and average case.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Sorting algorithms & Topic: Divide and Conquer approach, Merge Sort and Quick Sort; Algorithm, complexity analysis, worst and average case analysis, Heap",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Construction Algorithm, Heap sort, Application of Heap & Graph algorithms: Priority Queue, Decision tree model and (worst case) lower bound on sorting, Sorting in linear time - radix sort, bucket sort, counting sort, etc.; Representation of Graphs, Breadth First Search, Depth First Search, Minimum Spanning Tree, Kruskal and Prims Algorithm.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Shortest Path algorithms & Searching algorithms: Dijkstra‟s Algorithm, Bellman-Ford Algorithm. Floyd Warshall Algorithm.; Binary search trees, balanced binary search trees, AVL trees and redblacktrees, B-trees, skip lists, hashing. Priority queues, heaps, Interval trees.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Dynamic Programming & Greedy Algorithm: Longest Common Subsequence (LCS), Matrix ChainMultiplication (MCM).; Greedy Algorithm, Activity Selection Problem, Huffman Codes and its application, Knapsack problem, Traveling Salesperson Problem.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Recurrences and Backtracking & Reducibility between problems and NP-completeness: Recurrences, NP-Hard and NP-Complete Problems,Backtracking, n-Queen Problem, Branch and Bounds.; Lower bound theory, Discussion of different NP-complete problems like satisfiability, clique, vertex cover, independent set, Hamiltonian cycle, TSP, knapsack, set cover, bin packing, etc. Computational Geometry, Line Segment Properties, Convex Hull, Graham Scan Algorithm of Convex Hull.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 2202",
    "courseTitle": "Algorithms Sessional",
    "creditHours": 1.5,
    "courseType": "Sessional",
    "year": 2,
    "semester": 2,
    "termCode": "Y2S2",
    "contactHours": "0L+3P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sessional works based on CSE 2201",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Environment & Tool Setup: Setup development toolchain, runtime environments, and foundational experimentation for Algorithms Sessional.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Core Implementation & Problem Solving: Design, implement, and benchmark algorithmic problems and laboratory exercises aligned with CSE 2201.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Comprehensive Project Development: End-to-end software/hardware project design, documentation, testing, and team presentation.",
        "theoryContactHours": 0,
        "labContactHours": 10
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Testing, Debugging & Performance Optimization: System testing, edge-case evaluation, code profiling, and defense of project deliverables.",
        "theoryContactHours": 0,
        "labContactHours": 10
      }
    ]
  },
  {
    "courseCode": "CSE 2203",
    "courseTitle": "Theory of Computation",
    "creditHours": 2,
    "courseType": "Theory",
    "year": 2,
    "semester": 2,
    "termCode": "Y2S2",
    "contactHours": "2L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Finite State Machine: Fundamental of finite state machine, state equivalence and minimization of machine, incompletely specified machine and minimal machine, merger graph and compatibility graph, finite memory and definite memory machine, information lossless machine and inverse machine. Finite Automata: Introduction to finite automata, structural representations, automata and complexity, An informal picture of finite automata, Deterministic finite automata, nondeterministic finite automata, an application (i.e. text search or other), finite automata with Epsilon-Transitions. Regular Expressions and Languages: Regular expressions, finite automata and regular expression, application of regular expressions, algebraic laws for regular expressions; Closure properties of regular language, Decision properties of regular languages, equivalence and minimization of automata. Context-Free Grammar and Languages: Context-free grammars, parse trees, application of context-free grammars, ambiguity in grammars and languages, Normal forma for contextfree grammars, the pumping lemma for context-free languages, closure properties of contextfree languages, decision properties of CFL’s. Pushdown Automata: Definition of the pushdown automata, the languages of a PDA, equivalence of PDA’s and CFG’s, deterministic pushdown automata. Introduction to Turing Machines: The turing machine, programming techniques for turing machines, Extensions to the basic turing machine, restricted turing machines, turing machines and computers.",
    "recommendedBooks": [
      "John E. Hopcroft, Rajeev Motwani, Jeffrt D. Ullman : Introduction to Automata",
      "Theory, Languages, and Computation, Pearson/Addison Wesley",
      "Shyamalendu Kandar : Express Learning: Automata Theory and Formal",
      "Languages, Pearson Education India",
      "Zvi Kohavi : Switching and Finite Automata"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Finite State Machine: Fundamental of finite state machine, state equivalence and minimization of machine, incompletely specified machine and minimal machine, merger graph and compatibility graph, finite memory and definite memory machine, information lossless machine and inverse machine.",
        "theoryContactHours": 5,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Finite Automata: Introduction to finite automata, structural representations, automata and complexity, An informal picture of finite automata, Deterministic finite automata, nondeterministic finite automata, an application (i.e. text search or other), finite automata with Epsilon-Transitions.",
        "theoryContactHours": 5,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Regular Expressions and Languages: Regular expressions, finite automata and regular expression, application of regular expressions, algebraic laws for regular expressions; Closure properties of regular language, Decision properties of regular languages, equivalence and minimization of automata.",
        "theoryContactHours": 5,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Context-Free Grammar and Languages: Context-free grammars, parse trees, application of context-free grammars, ambiguity in grammars and languages, Normal forma for contextfree grammars, the pumping lemma for context-free languages, closure properties of contextfree languages, decision properties of CFL’s.",
        "theoryContactHours": 5,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Pushdown Automata: Definition of the pushdown automata, the languages of a PDA, equivalence of PDA’s and CFG’s, deterministic pushdown automata.",
        "theoryContactHours": 4,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Introduction to Turing Machines: The turing machine, programming techniques for turing machines, Extensions to the basic turing machine, restricted turing machines, turing machines and computers.",
        "theoryContactHours": 4,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 2205",
    "courseTitle": "Digital Systems",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 2,
    "semester": 2,
    "termCode": "Y2S2",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Information and digital Systems: Introduction to digital systems, Number Systems, weighted and non-weighted codes, error detection code, Binary addition and subtraction, 2’s compliment methods. Boolean Algebra and Combinational Logic Circuits: Digital logic, Boolean algebra, Boolean function, Canonical forms, Karnaugh Maps, Minimization of Boolean functions, Logic gates and their truth tables, Design methodologies, Combinational logic circuit design, Arithmetic and data handling logic circuits. Decoders, Encoders, Multiplexer, Demultiplexer. Flip Flop and Sequential Logic Circuits: Transistor Latch, NAND gate latch, NOR gate latch, D latch. Clock signals and Clocked FFs: Clocked SR, JK and D Flip-Flops, Master/Slave JK FF, timing diagram of different FFs, Edge-triggered and level-triggered timing diagrams. , Counters, registers, memory devices and their applications. Counters and registers: asynchronous counters and synchronous counters and their applications. Synchronous and asynchronous logic circuit design, State diagram; Mealy and Moor machines, State minimization and assignments, Pulse mode logic, Fundamental mode logic, Races and Hazards in sequential circuits. Memory unit. 555 Timer: Architecture of 555 Timer, different application of 555 timer, 555 as monostable and bistable Multivibrators.",
    "recommendedBooks": [
      "Ronald J. Tocci, Neal S. Widmer and Gregory L. Moss : Digital Systems.",
      "M. Morris Mano : Digital Logic and Computer Design.",
      "V. K. Jain : An Introduction to Switching Theory and Digital Electronics, Khanna",
      "Publishers, New Delhi"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Information and digital Systems: Introduction to digital systems, Number Systems, weighted and non-weighted codes, error detection code, Binary addition and subtraction, 2’s compliment methods.",
        "theoryContactHours": 11,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Boolean Algebra and Combinational Logic Circuits: Digital logic, Boolean algebra, Boolean function, Canonical forms, Karnaugh Maps, Minimization of Boolean functions, Logic gates and their truth tables, Design methodologies, Combinational logic circuit design, Arithmetic and data handling logic circuits. Decoders, Encoders, Multiplexer, Demultiplexer.",
        "theoryContactHours": 11,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Flip Flop and Sequential Logic Circuits: Transistor Latch, NAND gate latch, NOR gate latch, D latch. Clock signals and Clocked FFs: Clocked SR, JK and D Flip-Flops, Master/Slave JK FF, timing diagram of different FFs, Edge-triggered and level-triggered timing diagrams. , Counters, registers, memory devices and their applications.",
        "theoryContactHours": 10,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Counters and registers: asynchronous counters and synchronous counters and their applications. Synchronous and asynchronous logic circuit design, State diagram; Mealy and Moor machines, State minimization and assignments, Pulse mode logic, Fundamental mode logic, Races and Hazards in sequential circuits. Memory unit. 555 Timer: Architecture of 555 Timer, different application of 555 timer, 555 as monostable and bistable Multivibrators.",
        "theoryContactHours": 10,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 2206",
    "courseTitle": "Digital Systems Sessional",
    "creditHours": 1.5,
    "courseType": "Sessional",
    "year": 2,
    "semester": 2,
    "termCode": "Y2S2",
    "contactHours": "0L+3P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sessional works based on CSE 2205",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Environment & Tool Setup: Setup development toolchain, runtime environments, and foundational experimentation for Digital Systems Sessional.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Core Implementation & Problem Solving: Design, implement, and benchmark algorithmic problems and laboratory exercises aligned with CSE 2205.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Comprehensive Project Development: End-to-end software/hardware project design, documentation, testing, and team presentation.",
        "theoryContactHours": 0,
        "labContactHours": 10
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Testing, Debugging & Performance Optimization: System testing, edge-case evaluation, code profiling, and defense of project deliverables.",
        "theoryContactHours": 0,
        "labContactHours": 10
      }
    ]
  },
  {
    "courseCode": "MATH 2201",
    "courseTitle": "Complex Analysis, Laplace and Fourier Transforms",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 2,
    "semester": 2,
    "termCode": "Y2S2",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Complex Analysis: Complex number system: Complex plane, the extended plane and its spherical representation (Riemann sphere). Complex function: Single and many valued function, Branch point, limit, continuity and differentiability of complex functions. Analytic functions: Necessary and sufficient conditions, Mobius transformation, Power series. Harmonic function. Complex Integration: Power series representation of analytic functions, zeros of analytic functions, Cauchy's theorem, Morera's theorem, Cauchy integral formula, Singularities and its classifications. Maximum modulus theorem, the homotopic version of cauchy's theorem and simple connectivity, the open Mapping theorem, Taylor's and Laurent series, Fundamental theorem of algebra, Rouches theorem. The argument principle, The Residue Theorem Contour integration. Conformal mapping, bilinear mapping. The application of the conformal mapping, Riemann Mapping theorem, Riemann zeta function, Analytic continuation, Riemann surface. Laplace Transform: Definition, existence and basic properties and related theorems. Inverse Laplace transform and convolution, Solution of linear differential equations with constant coefficients and linear systems. Fourier Series: Fourier integrals and applications. Fourier sine and cosine transforms, Complex Fourier transform, convolution theorem, Applications to boundary value problem.",
    "recommendedBooks": [
      "5. J. B. Conway : Functions of one complex variable",
      "M. R. Spigel : Theory and problems of Complex variables",
      "Rajput: Mathematical physics",
      "Spigel: Laplace Transforms"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Complex Analysis: Complex number system: Complex plane, the extended plane and its spherical representation (Riemann sphere). Complex function: Single and many valued function, Branch point, limit, continuity and differentiability of complex functions. Analytic functions: Necessary and sufficient conditions, Mobius transformation, Power series. Harmonic function. Complex Integration: Power series representation of analytic functions, zeros of analytic functions, Cauchy's theorem, Morera's theorem, Cauchy integral formula, Singularities and its classifications. Maximum modulus theorem, the homotopic version of cauchy's theorem and simple connectivity, the open Mapping theorem, Taylor's and Laurent series, Fundamental theorem of algebra, Rouches theorem. The argument principle, The Residue Theorem Contour integration. Conformal mapping, bilinear mapping. The application of the conformal mapping, Riemann Mapping theorem, Riemann zeta function, Analytic continuation, Riemann surface.",
        "theoryContactHours": 14,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Laplace Transform: Definition, existence and basic properties and related theorems. Inverse Laplace transform and convolution, Solution of linear differential equations with constant coefficients and linear systems.",
        "theoryContactHours": 14,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Fourier Series: Fourier integrals and applications. Fourier sine and cosine transforms, Complex Fourier transform, convolution theorem, Applications to boundary value problem.",
        "theoryContactHours": 14,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "STAT 2201",
    "courseTitle": "Theory of Statistics",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 2,
    "semester": 2,
    "termCode": "Y2S2",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sampling Distribution: Fisher’s Lemma, Study of 2-Distribution, T-Distribution and F-Distribution, Properties, uses and Applications, Distribution of sample correlation coefficient in the null case, Sampling Distribution of the Medians and Range. Elements of Point Estimations: Basic Concepts, Consistent estimates, unbiased estimates, Mean and variance of estimated Ideas of Efficiency, Principle of Maximum Likelihood, Illustration from Binomial, Poisson and Normal Distributions. Decision Rules: Statistical decisions, Statistical hypothesis: Critical region, best critical region, two types of errors, Procedure of test of hypothesis, most powerful test, and standard Errors. Test of Significance: Test of single mean and single variance, Comparison of two sample Means, proportions and variances, Bartlett's test for homogeneity of variances, Test for correlation and Regression coefficients, Exact test for 2×2 tables, Test for r×c tables, Three-way contingency tables, Large Sample Test of Significance, Non-Parametric Test, One Sample and two Sample Sign Test, Run Test and Rank Sum Test.",
    "recommendedBooks": [
      "R.N. Shill & S.C. Debnath : An introduction to the theory of Statistics",
      "M.G. Mostafa :Methods of Statistics",
      "Murry R. Spiegel : Theory and problems of Statistics",
      "S.P. Gupta : Advanced Practical Statistics"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Sampling Distribution: Fisher’s Lemma, Study of 2-Distribution, T-Distribution and F-Distribution, Properties, uses and Applications, Distribution of sample correlation coefficient in the null case, Sampling Distribution of the Medians and Range.",
        "theoryContactHours": 11,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Elements of Point Estimations: Basic Concepts, Consistent estimates, unbiased estimates, Mean and variance of estimated Ideas of Efficiency, Principle of Maximum Likelihood, Illustration from Binomial, Poisson and Normal Distributions.",
        "theoryContactHours": 11,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Decision Rules: Statistical decisions, Statistical hypothesis: Critical region, best critical region, two types of errors, Procedure of test of hypothesis, most powerful test, and standard Errors.",
        "theoryContactHours": 10,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Test of Significance: Test of single mean and single variance, Comparison of two sample Means, proportions and variances, Bartlett's test for homogeneity of variances, Test for correlation and Regression coefficients, Exact test for 2×2 tables, Test for r×c tables, Three-way contingency tables, Large Sample Test of Significance, Non-Parametric Test, One Sample and two Sample Sign Test, Run Test and Rank Sum Test.",
        "theoryContactHours": 10,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 2250",
    "courseTitle": "Viva-Voce",
    "creditHours": 0.75,
    "courseType": "Viva",
    "year": 2,
    "semester": 2,
    "termCode": "Y2S2",
    "contactHours": "0L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "YEAR-3 TERM-1 B. Sc. ENGINEERING COURSES",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Comprehensive Oral Examination: Oral defense and assessment covering theoretical understanding, analytical reasoning, and practical competencies across Y2S2 courses.",
        "theoryContactHours": 0,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 3101",
    "courseTitle": "Computer Architecture and Organization",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 3,
    "semester": 1,
    "termCode": "Y3S1",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": "CSE 2205",
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Concepts and Terminology: Digital computer components Hardware & Software and their dual nature, recent development, Role of Operating Systems (OS). Processor Design: Introduction: Processor organization, information representation, number formats; Fixed Point Arithmetic: Addition, subtraction, multiplication, division; ALU Design: Basic ALU organization, floating point arithmetic. Control Design: Hardwired control: Design methods, multiplier control unit, CPU control unit; Basic concept of Micro programmed Control, Control memory optimization. Memory Devices and its Organization: Different types of semiconductor memory, magnetic memory, optical memory, virtual memory, memory hierarchies; High- speed Memories: Interleaved memories, caches, associative memories. System Organization: Communications: Introduction, bus control; IO Systems: Programmed IO, DMA and interrupts, IO processors. Application HDL for microcomputer design: Description of Adder, ALU by using HDL, implementation of a simple microcomputer system using HDL.",
    "recommendedBooks": [
      "John P. Hayes: Computer Architecture and Organization",
      "Carl Hamacher, Zvonko Vranesic and Safwat Zaky: Computer Organization",
      "William Stallings: Computer Organization and Architecture: Designing for",
      "Performance"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Concepts and Terminology: Digital computer components Hardware & Software and their dual nature, recent development, Role of Operating Systems (OS).",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Processor Design: Introduction: Processor organization, information representation, number formats; Fixed Point Arithmetic: Addition, subtraction, multiplication, division; ALU Design: Basic ALU organization, floating point arithmetic.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Control Design: Hardwired control: Design methods, multiplier control unit, CPU control unit; Basic concept of Micro programmed Control, Control memory optimization.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Memory Devices and its Organization: Different types of semiconductor memory, magnetic memory, optical memory, virtual memory, memory hierarchies; High- speed Memories: Interleaved memories, caches, associative memories.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "System Organization: Communications: Introduction, bus control; IO Systems: Programmed IO, DMA and interrupts, IO processors.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Application HDL for microcomputer design: Description of Adder, ALU by using HDL, implementation of a simple microcomputer system using HDL.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 3103",
    "courseTitle": "Compiler Design",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 3,
    "semester": 1,
    "termCode": "Y3S1",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": "CSE 2203",
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Introduction: Introduction to Compiler, Compiler and Translator, Compiler Structure, Applications of Compiler Technology. Lexical Analysis: Token, Patterns and Lexeme, Parser and Symbol Table, Difficulties in Lexical Analysis, Error Reporting, Regular Expression and Regular Definition, Transition Diagrams, LEX. Syntax Analysis: CFGs, Ambiguity, Associativity, Precedence, Top Down Parsing, Recursive Descent Parsing, Transformation on the Grammars, Predictive Parsing, Bottom up Parsing, LR Parsers, YACC. Intermediate Code Generation: Intermediate Representations, Three-Address Code –Quadruples, Triples; Translation of Expressions, Type Checking, Control Flow – Short-Circuit Code, Jumping Code; Procedure Calls. Run Time Environments: Storage Organization, Activation Tree, Activation Record, Heap Storage Management, Garbage Collection. Code Generation: Issues, Basic Blocks and Flow graphs, Optimization of Basic Blocks, Register Allocation, DAG Representation of Programs, Code Generation from DAGs, Code Generation Algorithm, Peephole Optimization, Instruction Selection. Optimization: Sources of Optimization – Redundancy, Dead Code Elimination, Code Motion, Induction Variables; Data-Flow Analysis, Instruction-Level Parallelism.",
    "recommendedBooks": [
      "Alfred V. Aho, Monica S. Lam, Ravi Sethi, and Jeffrey D. Ullman : Compilers:",
      "Principles, Techniques, & Tools, Pearson Education.",
      "Allen I. Holub: Compiler Design in C, Prentice-Hall.",
      "Keith Cooper (Author), Linda Torczon: Engineering a Compiler, Morgan",
      "Kaufman, Elsevier.",
      "Ronald Mak: Writing Compilers and Interpreters: A Software Engineering",
      "Approach, Wiley Publishing."
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Introduction: Introduction to Compiler, Compiler and Translator, Compiler Structure, Applications of Compiler Technology.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Lexical Analysis: Token, Patterns and Lexeme, Parser and Symbol Table, Difficulties in Lexical Analysis, Error Reporting, Regular Expression and Regular Definition, Transition Diagrams, LEX.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Syntax Analysis: CFGs, Ambiguity, Associativity, Precedence, Top Down Parsing, Recursive Descent Parsing, Transformation on the Grammars, Predictive Parsing, Bottom up Parsing, LR Parsers, YACC.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Intermediate Code Generation: Intermediate Representations, Three-Address Code –Quadruples, Triples; Translation of Expressions, Type Checking, Control Flow – Short-Circuit Code, Jumping Code; Procedure Calls.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Run Time Environments: Storage Organization, Activation Tree, Activation Record, Heap Storage Management, Garbage Collection.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Code Generation & Optimization: Issues, Basic Blocks and Flow graphs, Optimization of Basic Blocks, Register Allocation, DAG Representation of Programs, Code Generation from DAGs, Code Generation Algorithm, Peephole Optimization, Instruction Selection.; Sources of Optimization – Redundancy, Dead Code Elimination, Code Motion, Induction Variables; Data-Flow Analysis, Instruction-Level Parallelism.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 3104",
    "courseTitle": "Compiler Design Sessional",
    "creditHours": 1.5,
    "courseType": "Sessional",
    "year": 3,
    "semester": 1,
    "termCode": "Y3S1",
    "contactHours": "0L+3P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sessional work based on CSE 3103",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Practical Experiments: Sessional work based on CSE 3103",
        "theoryContactHours": 0,
        "labContactHours": 21
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Comprehensive Project Implementation: Hands-on project development, documentation, and technical demonstration.",
        "theoryContactHours": 0,
        "labContactHours": 21
      }
    ]
  },
  {
    "courseCode": "CSE 3105",
    "courseTitle": "Numerical Methods",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 3,
    "semester": 1,
    "termCode": "Y3S1",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Approximations and Errors: Accuracy and Precision, Error Definitions, Round- Off Errors, Truncation Errors. Roots of Equations: Graphical Methods, The Bisection Method, The False-Position Method, Simple One-Point Iteration, The Newton-Raphson Method, The Secant Method. Systems of linear algebraic equations: Gauss Elimination, Solving Small Numbers of Equations, Naive Gauss Elimination, Pitfalls of Elimination Methods, Matrix Inversion and Gauss –Seidel, The Matrix Inverse, Error Analysis and System Condition. Curve Fitting: Linear Regression, Polynomial Regression, Multiple Linear Regression, Newton’s Divided-Difference Interpolating Polynomials, Lagrange Interpolating Polynomials, Coefficients of an Interpolating Polynomials, Curve Fitting with sinusoidal Functions. Numerical Differentiation and Integration : The Trapezoidal Rule, Simpson’s Rules, Integration with Unequal Segments, Romberg Integration, Gauss Quadrature, High-Accuracy Differentiation Formulas, Richardson Extrapolation, Derivatives of Unequally Spaced Data. Numerical Solutions of Ordinary Differential Equations: Euler’s Method, Modifications and Improvements of Euler’s Methods, Runge-Kutta Methods, Adaptive Runge-Kutta Methods. Introductory concept of eigen value and eigen vector.",
    "recommendedBooks": [
      "Steven C. Chapra, Raymond P. Canale : Numerical methods for engineers.",
      "S.S.Sastry : Numerical Differentiation and Integration of Introductory Methods of",
      "Numerical Analysis."
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Approximations and Errors: Accuracy and Precision, Error Definitions, Round- Off Errors, Truncation Errors. Roots of Equations: Graphical Methods, The Bisection Method, The False-Position Method, Simple One-Point Iteration, The Newton-Raphson Method, The Secant Method.",
        "theoryContactHours": 9,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Systems of linear algebraic equations: Gauss Elimination, Solving Small Numbers of Equations, Naive Gauss Elimination, Pitfalls of Elimination Methods, Matrix Inversion and Gauss –Seidel, The Matrix Inverse, Error Analysis and System Condition.",
        "theoryContactHours": 9,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Curve Fitting: Linear Regression, Polynomial Regression, Multiple Linear Regression, Newton’s Divided-Difference Interpolating Polynomials, Lagrange Interpolating Polynomials, Coefficients of an Interpolating Polynomials, Curve Fitting with sinusoidal Functions.",
        "theoryContactHours": 8,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Numerical Differentiation and Integration: The Trapezoidal Rule, Simpson’s Rules, Integration with Unequal Segments, Romberg Integration, Gauss Quadrature, High-Accuracy Differentiation Formulas, Richardson Extrapolation, Derivatives of Unequally Spaced Data.",
        "theoryContactHours": 8,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Numerical Solutions of Ordinary Differential Equations: Euler’s Method, Modifications and Improvements of Euler’s Methods, Runge-Kutta Methods, Adaptive Runge-Kutta Methods. Introductory concept of eigen value and eigen vector.",
        "theoryContactHours": 8,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 3106",
    "courseTitle": "Numerical Methods Sessional",
    "creditHours": 0.75,
    "courseType": "Sessional",
    "year": 3,
    "semester": 1,
    "termCode": "Y3S1",
    "contactHours": "0L+3/2P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sessional work based on CSE 3105",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Practical Experiments: Sessional work based on CSE 3105",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Comprehensive Project Implementation: Hands-on project development, documentation, and technical demonstration.",
        "theoryContactHours": 0,
        "labContactHours": 10
      }
    ]
  },
  {
    "courseCode": "CSE 3107",
    "courseTitle": "Database Management Systems",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 3,
    "semester": 1,
    "termCode": "Y3S1",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Concepts of database systems: Files and Databases, Database Management Systems; Transaction management, Structure of a DBMS, Applications. Entity-Relationship concepts: Entity types, Entity set, Attribute and key, Relationships, Relation types, Entity relationship, ER modeling, ER diagrams, Database design using ER diagrams, Enhanced Entity-Relationship (EER) model. Normalization: Normal forms, Normalized Relations and Database performance; Denormalization. Relational model: Structure of relational databases, Relational algebra, Relational algebra operations, Modification of the database, Introduction to views, Pitfalls in relational database design. SQL: Data Definition Language, Data Manipulation Language, Basics of SQL, Query designing in SQL using aggregate functions and nested queries, Embedded SQL, Triggers, Procedures; Indexes; Declarative Constrains and Database Triggers. Concurrency control: Lock based protocols, Timestamp based protocols, Validation based protocols, Deadlock. Recovery system: Failure classification, Storage structure, Recovery and atomicity, Logbased recovery, Recovery with concurrent transactions, Advanced recovery techniques, RAID model. Advanced database management systems: No SQL Systems, distributed systems, objectoriented System, Temporal, Database Security, Data Warehousing and Data Mining, Database Administration and Tuning.",
    "recommendedBooks": [
      "Abraham Silberschatz, Henry F. Korth, S. Sudarshan : Database System Concepts",
      "Morgan Kaufmann, Elsevier : Database Design – Know it all",
      "Eric Redmond, Jim R. Wilson : Seven Databases in Seven Weeks - A Guide to",
      "Modern Databases and the NoSQL Movement",
      "Thomas M. Connolly, Carolyn E. Begg. : Database Systems - A Practical",
      "Approach to Design, Implementation and Management"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Concepts of database systems: Files and Databases, Database Management Systems; Transaction management, Structure of a DBMS, Applications.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Entity-Relationship concepts: Entity types, Entity set, Attribute and key, Relationships, Relation types, Entity relationship, ER modeling, ER diagrams, Database design using ER diagrams, Enhanced Entity-Relationship (EER) model.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Normalization & Relational model: Normal forms, Normalized Relations and Database performance; Denormalization.; Structure of relational databases, Relational algebra, Relational algebra operations, Modification of the database, Introduction to views, Pitfalls in relational database design.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "SQL: Data Definition Language, Data Manipulation Language, Basics of SQL, Query designing in SQL using aggregate functions and nested queries, Embedded SQL, Triggers, Procedures; Indexes; Declarative Constrains and Database Triggers.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Concurrency control: Lock based protocols, Timestamp based protocols, Validation based protocols, Deadlock.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Recovery system & Advanced database management systems: Failure classification, Storage structure, Recovery and atomicity, Logbased recovery, Recovery with concurrent transactions, Advanced recovery techniques, RAID model.; No SQL Systems, distributed systems, objectoriented System, Temporal, Database Security, Data Warehousing and Data Mining, Database Administration and Tuning.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 3108",
    "courseTitle": "Database Management Systems Sessional",
    "creditHours": 1.5,
    "courseType": "Sessional",
    "year": 3,
    "semester": 1,
    "termCode": "Y3S1",
    "contactHours": "0L+3P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sessional works based on CSE 3107",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Environment & Tool Setup: Setup development toolchain, runtime environments, and foundational experimentation for Database Management Systems Sessional.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Core Implementation & Problem Solving: Design, implement, and benchmark algorithmic problems and laboratory exercises aligned with CSE 3107.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Comprehensive Project Development: End-to-end software/hardware project design, documentation, testing, and team presentation.",
        "theoryContactHours": 0,
        "labContactHours": 10
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Testing, Debugging & Performance Optimization: System testing, edge-case evaluation, code profiling, and defense of project deliverables.",
        "theoryContactHours": 0,
        "labContactHours": 10
      }
    ]
  },
  {
    "courseCode": "ECE 3101",
    "courseTitle": "Data Communication",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 3,
    "semester": 1,
    "termCode": "Y3S1",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Introduction: Data communication concept, Analog and digital data, spectrum and bandwidth, Transmission requirements, Data rate and channel capacity, Asynchronous and synchronous data transmission techniques, Error detection and correcting codes, Data compression algorithms, Transmission Media: Characteristics and applications of Twisted pairs coaxial cables and optical fibers,. Noise: Definition, Classification of noise, Noise due to several sources, Signal to noise ratio Data Encoding: Data and signal, RZL, NRZL, Manchester and differential Manchester encoding, ASK, FSK, PSK, QPSK, modems, sampling theorem, pulse Code modulation techniques, Delta modulation. Modulation Theory: Definition, Types of modulation: AM, FM, Comparison of FM and AM. Data transmission technique: Frequency division multiplexing, time division multiplexing, wavelength division multiplexing, Circuit switching, Packet switching, Hybrid switching. Optical fiber communication: Introduction, principle of light transmission in a fiber, modulation techniques.",
    "recommendedBooks": [
      "William Stallings : Data & Computer Communications, Prentic Hall Publication",
      "Behrouz A. Forouzan : Data Communications and Networking, McGraw-Hill",
      "John M. Senior : Optical Fiber Communications , Prentice-Hall of India Pvt Ltd"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Introduction: Data communication concept, Analog and digital data, spectrum and bandwidth, Transmission requirements, Data rate and channel capacity,",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Topic: Asynchronous and synchronous data transmission techniques, Error detection and correcting codes, Data compression algorithms,",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Transmission Media & Noise: Characteristics and applications of Twisted pairs coaxial cables and optical fibers,.; Definition, Classification of noise, Noise due to several sources, Signal to noise ratio",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Data Encoding: Data and signal, RZL, NRZL, Manchester and differential Manchester encoding, ASK, FSK, PSK, QPSK, modems, sampling theorem, pulse Code modulation techniques, Delta modulation.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Modulation Theory: Definition, Types of modulation: AM, FM, Comparison of FM and AM.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Data transmission technique & Optical fiber communication: Frequency division multiplexing, time division multiplexing, wavelength division multiplexing, Circuit switching, Packet switching, Hybrid switching.; Introduction, principle of light transmission in a fiber, modulation techniques.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "ECE 3102",
    "courseTitle": "Data Communication Sessional",
    "creditHours": 1.5,
    "courseType": "Sessional",
    "year": 3,
    "semester": 1,
    "termCode": "Y3S1",
    "contactHours": "0L+3P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sessional works based on ECE 3101",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Environment & Tool Setup: Setup development toolchain, runtime environments, and foundational experimentation for Data Communication Sessional.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Core Implementation & Problem Solving: Design, implement, and benchmark algorithmic problems and laboratory exercises aligned with ECE 3101.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Comprehensive Project Development: End-to-end software/hardware project design, documentation, testing, and team presentation.",
        "theoryContactHours": 0,
        "labContactHours": 10
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Testing, Debugging & Performance Optimization: System testing, edge-case evaluation, code profiling, and defense of project deliverables.",
        "theoryContactHours": 0,
        "labContactHours": 10
      }
    ]
  },
  {
    "courseCode": "CSE 3150",
    "courseTitle": "Viva-Voce",
    "creditHours": 0.75,
    "courseType": "Viva",
    "year": 3,
    "semester": 1,
    "termCode": "Y3S1",
    "contactHours": "0L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "YEAR-3 TERM-2 B. Sc. ENGINEERING COURSE",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Comprehensive Oral Examination: Oral defense and assessment covering theoretical understanding, analytical reasoning, and practical competencies across Y3S1 courses.",
        "theoryContactHours": 0,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 3200",
    "courseTitle": "Project",
    "creditHours": 1,
    "courseType": "Sessional",
    "year": 3,
    "semester": 2,
    "termCode": "Y3S2",
    "contactHours": "0L+2P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Students will develop projects with proper documentation as assigned by teacher.",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Practical Experiments: Students will develop projects with proper documentation as assigned by teacher.",
        "theoryContactHours": 0,
        "labContactHours": 14
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Comprehensive Project Implementation: Hands-on project development, documentation, and technical demonstration.",
        "theoryContactHours": 0,
        "labContactHours": 14
      }
    ]
  },
  {
    "courseCode": "CSE 3201",
    "courseTitle": "System Analysis and Design",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 3,
    "semester": 2,
    "termCode": "Y3S2",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Introduction: Introduction to information systems, general design consideration of information systems. Overview: system concepts and the information systems environment, information needs, the concepts of MIS, the system development life cycle, the role of the systems analysis. Systems Analysis: Systems planning and the initial investigation, information gathering, the tools of structured analysis, feasibility study, cost benefit analysis. Systems Design: The process and stages of systems design, input/output and forms design, file organization and data base design. System Implementation: system testing and quality assurance, implementation and software maintenance, hardware/software selection, project scheduling and software, Security, disaster/recovery, and ethics in system development. Case study: Case studies of various information systems such as: Library management system, inventory system, voter identity management system, payroll system, etc.",
    "recommendedBooks": [
      "E.M. Awad: System Analysis and Design",
      "P. Edwards: System Analysis & Design",
      "J.G. Burch Jr., F.R. Strater and G. Grundnitski: Information Systems: Theory and",
      "Practice",
      "G. Scott.: Principles of Management Information Systems"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Introduction: Introduction to information systems, general design consideration of information systems.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Overview: system concepts and the information systems environment, information needs, the concepts of MIS, the system development life cycle, the role of the systems analysis.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Systems Analysis: Systems planning and the initial investigation, information gathering, the tools of structured analysis, feasibility study, cost benefit analysis.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Systems Design: The process and stages of systems design, input/output and forms design, file organization and data base design.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "System Implementation: system testing and quality assurance, implementation and software maintenance, hardware/software selection, project scheduling and software, Security, disaster/recovery, and ethics in system development.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Case study: Case studies of various information systems such as: Library management system, inventory system, voter identity management system, payroll system, etc.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 3203",
    "courseTitle": "Operating Systems",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 3,
    "semester": 2,
    "termCode": "Y3S2",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Introduction: Introduction to Operating System, Evaluation of Operating Systems and Computer Architectures, Operating System Structure, Virtualization, System Boot Process. Process management: Concept of Process and Thread, Operations on Processes, Inter-Process Communication, Process Scheduling, CPU Scheduling, Process and Thread Synchronization, Concepts of Deadlock. Memory Management: Background, Logical vs. Physical Address Space, Swapping, Contiguous Memory Allocation, Segmentation, Paging, Demand Paging, Page Replacement, Thrashing. Storage Management: Concepts of File and File System, Directory and File System Structure, Directory and File System Implementation, Storage Allocation Methods to File, Free Space Management, Disk Management. I/O Management: I/O Hardware, Application I/O Interface, Kernel I/O Subsystem, Performance. Protection and Security: Basics of Protection and Security Problem, Access Rights, Access Matrix, Program Threats, System Threats. Case study: Case studies of Some Modern Operating Systems.",
    "recommendedBooks": [
      "Abraham Silberschatz, Peter Baer Galvin and Greg Gagne: Operating Systems",
      "Concepts, Wiley Publisher.",
      "Andrew S. Tanenbaum : Modern Operating Systems, Prentice-Hall.",
      "Thomas Anderson and Michael Dahlin: Operating Systems: Principles and",
      "Practice, Recursive Books.",
      "Silberschatz, Abraham and Peter Baer Galvin and Greg Gagne: Operating system",
      "concepts with Java, Wiley Publisher."
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Introduction: Introduction to Operating System, Evaluation of Operating Systems and Computer Architectures, Operating System Structure, Virtualization, System Boot Process.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Process management: Concept of Process and Thread, Operations on Processes, Inter-Process Communication, Process Scheduling, CPU Scheduling, Process and Thread Synchronization, Concepts of Deadlock.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Memory Management: Background, Logical vs. Physical Address Space, Swapping, Contiguous Memory Allocation, Segmentation, Paging, Demand Paging, Page Replacement, Thrashing.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Storage Management: Concepts of File and File System, Directory and File System Structure, Directory and File System Implementation, Storage Allocation Methods to File, Free Space Management, Disk Management.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "I/O Management: I/O Hardware, Application I/O Interface, Kernel I/O Subsystem, Performance.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Protection and Security & Case study: Basics of Protection and Security Problem, Access Rights, Access Matrix, Program Threats, System Threats.; Case studies of Some Modern Operating Systems.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 3204",
    "courseTitle": "Operating Systems Sessional",
    "creditHours": 1.5,
    "courseType": "Sessional",
    "year": 3,
    "semester": 2,
    "termCode": "Y3S2",
    "contactHours": "0L+3P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sessional works based on CSE 3203",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Environment & Tool Setup: Setup development toolchain, runtime environments, and foundational experimentation for Operating Systems Sessional.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Core Implementation & Problem Solving: Design, implement, and benchmark algorithmic problems and laboratory exercises aligned with CSE 3203.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Comprehensive Project Development: End-to-end software/hardware project design, documentation, testing, and team presentation.",
        "theoryContactHours": 0,
        "labContactHours": 10
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Testing, Debugging & Performance Optimization: System testing, edge-case evaluation, code profiling, and defense of project deliverables.",
        "theoryContactHours": 0,
        "labContactHours": 10
      }
    ]
  },
  {
    "courseCode": "CSE 3205",
    "courseTitle": "Web Engineering",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 3,
    "semester": 2,
    "termCode": "Y3S2",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Principles and techniques: Introduction and perspective: Evaluation of the web, Categories of web application, Evaluation of Web engineering, Web development process, Knowledge and skills for web development, Web engineering resources portal (WEP):A reference model. Web Application Development Methodologies: Web Applications, Web Application Components, Challenges of Web Application Development, Web Development Methodologies, the Advantages and Disadvantages. Relationship Analysis: A Technique to Enhance Systems Analysis for Web Development: Generic Relationship Taxonomy, Conducting a Relationship Analysis, Relationship Analysis Model: Theoretical Basis, Relationship Analysis Process, Web Maintenance and Evolution, Techniques and Methodologies. Internet and World Wide Web application, HTML, SGML, XML, DTD,PHP, Java Script, CGI Programming etc. E-Commerce Basics: E-Commerce Definition, Internet History and E-Commerce Development, Classification of E-Commerce, E-Commerce Challenges, E- Commerce Opportunities, Payment Processing- Electronic Payment Issues, E-Cash, Credit Card Issues, Merchant Accounts, Online Payment Services, Transaction Processing.",
    "recommendedBooks": [
      "Web Engineering: Roger Pressman",
      "Achyut S Godbole & Atul Kahate : Web Technologies",
      "David Kosiur: Understanding Electronic Commerce",
      "Dave W. Mercer, Allan Kent, Steven D. Nowicki: Beginning PHP 5"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Principles and techniques: Introduction and perspective: Evaluation of the web,",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Topic: Categories of web application, Evaluation of Web engineering, Web development process, Knowledge and skills for web development, Web engineering resources portal (WEP):A reference model.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Web Application Development Methodologies: Web Applications, Web Application Components, Challenges of Web Application Development, Web Development Methodologies, the Advantages and Disadvantages. Relationship",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Analysis: A Technique to Enhance Systems Analysis for Web Development:",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Topic: Generic Relationship Taxonomy, Conducting a Relationship Analysis, Relationship",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Analysis Model & E-Commerce Basics: Theoretical Basis, Relationship Analysis Process, Web Maintenance and Evolution, Techniques and Methodologies. Internet and World Wide Web application, HTML, SGML, XML, DTD,PHP, Java Script, CGI Programming etc.; E-Commerce Definition, Internet History and E-Commerce Development, Classification of E-Commerce, E-Commerce Challenges, E- Commerce Opportunities, Payment Processing- Electronic Payment Issues, E-Cash, Credit Card Issues, Merchant Accounts, Online Payment Services, Transaction Processing.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 3206",
    "courseTitle": "Web Engineering Sessional",
    "creditHours": 1.5,
    "courseType": "Sessional",
    "year": 3,
    "semester": 2,
    "termCode": "Y3S2",
    "contactHours": "0L+3P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sessional works based on CSE 3205",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Environment & Tool Setup: Setup development toolchain, runtime environments, and foundational experimentation for Web Engineering Sessional.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Core Implementation & Problem Solving: Design, implement, and benchmark algorithmic problems and laboratory exercises aligned with CSE 3205.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Comprehensive Project Development: End-to-end software/hardware project design, documentation, testing, and team presentation.",
        "theoryContactHours": 0,
        "labContactHours": 10
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Testing, Debugging & Performance Optimization: System testing, edge-case evaluation, code profiling, and defense of project deliverables.",
        "theoryContactHours": 0,
        "labContactHours": 10
      }
    ]
  },
  {
    "courseCode": "CSE 3207",
    "courseTitle": "Digital Signal Processing",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 3,
    "semester": 2,
    "termCode": "Y3S2",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": "MATH 2201",
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Introduction: Signals, systems and signal processing, classification of signals, the concept of frequency in continuous time and discrete time signals, analog to digital and digital to analog conversion. Discrete time signals and systems: Discrete time signals, discrete time systems, analysis of discrete time linear time invariant systems. Discrete time systems described by difference equations. Sampling and Reconstruction of signals: Sampling, A-D conversion, D-A conversion. The z-transform: Introduction, definition of the z-transform, z-transform and ROC of infinite duration sequence, properties of z-transform inversion of the z-transform, Frequencyanalysis of signals and systems: Frequency analysis of continuous time signals, Frequency analysis of discrete time signals, Properties of Fourier transform of discrete time signals. The Discrete Fourier Transform: The DFT, Properties of the DFT, Filtering method based on the DFT, Frequency analysis of signals using the DFT. Study of various types of filter. Fast Fourier Transform Algorithms: FFT algorithms, applications of FFT algorithm. Application of DSP: Speech processing, analysis and coding, Mat lab application to DSP.",
    "recommendedBooks": [
      "S Poornachandra, B Sasikala : Digital Signal Processing",
      "S salivahana: Digital Signal Processing",
      "Sanjit k. Mitra: Digital Signal Processing (A computer based approach)",
      "J. G. Prokis: Digital Signal Processing"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Introduction: Signals, systems and signal processing, classification of signals, the concept of frequency in continuous time and discrete time signals, analog to digital and digital to analog conversion. Discrete time signals and systems: Discrete time signals, discrete time systems, analysis of discrete time linear time invariant systems. Discrete time systems described by difference equations. Sampling and",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Reconstruction of signals: Sampling, A-D conversion, D-A conversion.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "The z-transform: Introduction, definition of the z-transform, z-transform and ROC of infinite duration sequence, properties of z-transform inversion of the z-transform,",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Frequencyanalysis of signals and systems: Frequency analysis of continuous time signals, Frequency analysis of discrete time signals, Properties of Fourier transform of discrete time signals.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "The Discrete Fourier Transform: The DFT, Properties of the DFT, Filtering method based on the DFT, Frequency analysis of signals using the DFT. Study of various types of filter.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Fast Fourier Transform Algorithms & Application of DSP: FFT algorithms, applications of FFT algorithm.; Speech processing, analysis and coding, Mat lab application to DSP.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 3208",
    "courseTitle": "Digital Signal Processing Sessional",
    "creditHours": 0.75,
    "courseType": "Sessional",
    "year": 3,
    "semester": 2,
    "termCode": "Y3S2",
    "contactHours": "0L+3/2P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sessional works based on CSE 3207",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Environment & Tool Setup: Setup development toolchain, runtime environments, and foundational experimentation for Digital Signal Processing Sessional.",
        "theoryContactHours": 0,
        "labContactHours": 6
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Core Implementation & Problem Solving: Design, implement, and benchmark algorithmic problems and laboratory exercises aligned with CSE 3207.",
        "theoryContactHours": 0,
        "labContactHours": 5
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Comprehensive Project Development: End-to-end software/hardware project design, documentation, testing, and team presentation.",
        "theoryContactHours": 0,
        "labContactHours": 5
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Testing, Debugging & Performance Optimization: System testing, edge-case evaluation, code profiling, and defense of project deliverables.",
        "theoryContactHours": 0,
        "labContactHours": 5
      }
    ]
  },
  {
    "courseCode": "CSE 3209",
    "courseTitle": "Microprocessors and Assembly Language",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 3,
    "semester": 2,
    "termCode": "Y3S2",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": "CSE 3101",
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Microcomputer System: Microprocessors and Microcomputers, Evolution of microprocessors, Microprocessors applications. Intel 8086 Microprocessor: Internal architecture, register structure, programming model, addressing modes, instruction set, assembly language programming, condition tests, branches; control structures; subroutine and parameter passage; macros I/O. Control signals; I/O port organization and accessing; 8086 family of chips, interrupts and interrupt Handling; Coprocessors. System design using 8086; on overview of Intel 80186, 80286, 80386, 80486 and Pentium microprocessors. RISC processors, 6800 and 68000 processors. Introduction of Assembly Language: Program structure and it components, few basic instruction, input/output instruction. Flag Register and Flow Control: The flag register, flow control instructions, conditional and unconditional jumps, branching and looping structures. Logic and Arithmetic Operation: Logic, Shift and Rotate Instruction, multiplication and division Instructions. Arrays and Data Structure: Arrays and related addressing modes, DUP operator, register indirect modes, Based and Indexed addressing modes, basic stack operations, procedures declaration, communication between procedures, calling a procedure. String Manipulation: The string instructions, director flag, moving a string, storing a string, Loading a string, scanning a string, comparing strings, substring operation.",
    "recommendedBooks": [
      "Ytha Yu and CharlersMarut: Assembly Language Programming and Organization",
      "of theIBM PC, McGraw-Hill",
      "Rafiquzzaman : Microprocessor and Microcomputer based System Design,Crc",
      "Press Publication",
      "D. V. Hall : Microprocessors and Interfacing, McGraw-Hill",
      "Y. Liu and G. A.Gibson: Microcomputer Systems: 8086/8088 Family, Prentice-",
      "Hall"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Microcomputer System: Microprocessors and Microcomputers, Evolution of microprocessors, Microprocessors applications. Intel 8086 Microprocessor: Internal architecture, register structure, programming model, addressing modes, instruction set, assembly language programming, condition tests, branches; control structures; subroutine and parameter passage; macros I/O. Control signals; I/O port organization and accessing; 8086 family of chips, interrupts and interrupt Handling; Coprocessors. System design using 8086; on overview of Intel 80186, 80286, 80386, 80486 and Pentium microprocessors. RISC processors, 6800 and 68000 processors.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Introduction of Assembly Language: Program structure and it components, few basic instruction, input/output instruction.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Flag Register and Flow Control: The flag register, flow control instructions, conditional and unconditional jumps, branching and looping structures.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Logic and Arithmetic Operation: Logic, Shift and Rotate Instruction, multiplication and division Instructions.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Arrays and Data Structure: Arrays and related addressing modes, DUP operator, register indirect modes, Based and Indexed addressing modes, basic stack operations, procedures declaration, communication between procedures, calling a procedure.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "String Manipulation: The string instructions, director flag, moving a string, storing a string, Loading a string, scanning a string, comparing strings, substring operation.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 3210",
    "courseTitle": "Microprocessors and Assembly Language Sessional",
    "creditHours": 1.5,
    "courseType": "Sessional",
    "year": 3,
    "semester": 2,
    "termCode": "Y3S2",
    "contactHours": "0L+3P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sessional works based on CSE 3209",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Environment & Tool Setup: Setup development toolchain, runtime environments, and foundational experimentation for Microprocessors and Assembly Language Sessional.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Core Implementation & Problem Solving: Design, implement, and benchmark algorithmic problems and laboratory exercises aligned with CSE 3209.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Comprehensive Project Development: End-to-end software/hardware project design, documentation, testing, and team presentation.",
        "theoryContactHours": 0,
        "labContactHours": 10
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Testing, Debugging & Performance Optimization: System testing, edge-case evaluation, code profiling, and defense of project deliverables.",
        "theoryContactHours": 0,
        "labContactHours": 10
      }
    ]
  },
  {
    "courseCode": "CSE 3250",
    "courseTitle": "Viva-Voce",
    "creditHours": 0.75,
    "courseType": "Viva",
    "year": 3,
    "semester": 2,
    "termCode": "Y3S2",
    "contactHours": "0L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "YEAR-4 TERM-1 B. SC. ENGINEERING COURSES",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Comprehensive Oral Examination: Oral defense and assessment covering theoretical understanding, analytical reasoning, and practical competencies across Y3S2 courses.",
        "theoryContactHours": 0,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 4100",
    "courseTitle": "Project / Thesis",
    "creditHours": 1.5,
    "courseType": "Sessional",
    "year": 4,
    "semester": 1,
    "termCode": "Y4S1",
    "contactHours": "0L+3P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Study and solution of problems in the field of Computer Science and Engineering. N.B.: The project / thesis topic selected in this course is to be continued in the",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Practical Experiments: Study and solution of problems in the field of Computer Science and Engineering. N.B.: The project / thesis topic selected in this course is to be continued in the",
        "theoryContactHours": 0,
        "labContactHours": 21
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Comprehensive Project Implementation: Hands-on project development, documentation, and technical demonstration.",
        "theoryContactHours": 0,
        "labContactHours": 21
      }
    ]
  },
  {
    "courseCode": "CSE 4200",
    "courseTitle": "Project / Thesis",
    "creditHours": 3,
    "courseType": "Sessional",
    "year": 4,
    "semester": 2,
    "termCode": "Y4S2",
    "contactHours": "0L+6P Hrs/Week",
    "prerequisite": "CSE 4100",
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "4200 course.",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Practical Experiments: 4200 course.",
        "theoryContactHours": 0,
        "labContactHours": 42
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Comprehensive Project Implementation: Hands-on project development, documentation, and technical demonstration.",
        "theoryContactHours": 0,
        "labContactHours": 42
      }
    ]
  },
  {
    "courseCode": "CSE 4101",
    "courseTitle": "Software Engineering",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 4,
    "semester": 1,
    "termCode": "Y4S1",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Introduction: Introduction to software and its nature, software engineering methods, professional and ethical responsibility of a software engineer. Software Process Model: Different types of software process model and their implementations, costs of software engineering. Software Requirement Analysis: Software Requirements analysis and their applications, software Prototyping, Basic concepts of different formal software specification. Design of Software: Software Design and its different techniques, Software configuration managements. System structuring, control models, modular decomposition, domain-specific architecture. Software Testing: Software Validation and Verification: Verification and validation planning, Software’s testing strategies and different type of testing techniques, Art of debugging. Software Quality Assurance: Management and its quality assurance, Software Cognitive fundamentals, Concepts of software reengineering and Web engineering. Advance Topics: Software reliability metrics, software reliability specification, statistical testing and reliability growth modeling, Use of CASE tools and technological support in engineering software, introduction to unified modeling language–UML.",
    "recommendedBooks": [
      "Ian Sommerville : Software Engineering",
      "Roger S. pressman : Software Engineering –A practitioner Approach"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Introduction: Introduction to software and its nature, software engineering methods, professional and ethical responsibility of a software engineer.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Software Process Model: Different types of software process model and their implementations, costs of software engineering.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Software Requirement Analysis: Software Requirements analysis and their applications, software Prototyping, Basic concepts of different formal software specification.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Design of Software: Software Design and its different techniques, Software configuration managements. System structuring, control models, modular decomposition, domain-specific architecture.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Software Testing: Software Validation and Verification: Verification and validation planning, Software’s testing strategies and different type of testing techniques, Art of debugging.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Software Quality Assurance & Advance Topics: Management and its quality assurance, Software Cognitive fundamentals, Concepts of software reengineering and Web engineering.; Software reliability metrics, software reliability specification, statistical testing and reliability growth modeling, Use of CASE tools and technological support in engineering software, introduction to unified modeling language–UML.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 4102",
    "courseTitle": "Software Engineering Sessional",
    "creditHours": 0.75,
    "courseType": "Sessional",
    "year": 4,
    "semester": 1,
    "termCode": "Y4S1",
    "contactHours": "0L+3/2P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sessional works based on CSE 4101",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Environment & Tool Setup: Setup development toolchain, runtime environments, and foundational experimentation for Software Engineering Sessional.",
        "theoryContactHours": 0,
        "labContactHours": 6
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Core Implementation & Problem Solving: Design, implement, and benchmark algorithmic problems and laboratory exercises aligned with CSE 4101.",
        "theoryContactHours": 0,
        "labContactHours": 5
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Comprehensive Project Development: End-to-end software/hardware project design, documentation, testing, and team presentation.",
        "theoryContactHours": 0,
        "labContactHours": 5
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Testing, Debugging & Performance Optimization: System testing, edge-case evaluation, code profiling, and defense of project deliverables.",
        "theoryContactHours": 0,
        "labContactHours": 5
      }
    ]
  },
  {
    "courseCode": "CSE 4103",
    "courseTitle": "Artificial Intelligence",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 4,
    "semester": 1,
    "termCode": "Y4S1",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Introduction: History of AI - Intelligent agents – Structure of agents and its functions - Problem spaces and search - Heuristic Search techniques – Best-first search - Problem reduction - Constraint satisfaction - Means Ends Analysis. Knowledge Representation: Approaches and issues in knowledge representation- Knowledge - Based Agent- Propositional Logic – Predicate logic – Unification – Resolution - Weak slot - filler structure – Strong slot - filler structure. Reasoning under uncertainty: Logics of non-monotonic reasoning - Implementation- Basic probability notation - Bayes rule – Certainty factors and rule based systems-Bayesian networks – Dempster - Shafer Theory - Fuzzy Logic. Planning and Learning: Planning with state space search - conditional planning- continuous planning - Multi-Agent planning. Forms of learning - inductive learning - Reinforcement Learning - learning decision trees - Neural Net learning and Genetic learning AI programming languages: Introduction to PROLOG, knowledge representation, domain, predicate, clauses, database, back tracking, unification, list, and compound object using prolog. Introduction to selected topics in AI: Neural Networks, Expert system, Robotics and Fuzzy logic",
    "recommendedBooks": [
      "Elaine Rich, Kevin Knight and Shivashankar B.Nair : Artificial Intelligence, Tata",
      "McGraw-Hill",
      "Staurt J. Russel and Peter Norvig : Artificial Intelligence: A modern Approach,",
      "PearsonEducation Asia",
      "Nils J. Nilsson : Principles of Artificial Intelligence, Narosa Publishing House",
      "L. H. Tsoukalas and R. E. Uhrig : Fuzzy and Neural Approches in Engineering"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Introduction: History of AI - Intelligent agents – Structure of agents and its functions - Problem spaces and search - Heuristic Search techniques – Best-first search - Problem reduction - Constraint satisfaction - Means Ends Analysis.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Knowledge Representation: Approaches and issues in knowledge representation- Knowledge - Based Agent- Propositional Logic – Predicate logic – Unification – Resolution - Weak slot - filler structure – Strong slot - filler structure.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Reasoning under uncertainty: Logics of non-monotonic reasoning - Implementation- Basic probability notation - Bayes rule – Certainty factors and rule based systems-Bayesian networks – Dempster - Shafer Theory - Fuzzy Logic.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Planning and Learning: Planning with state space search - conditional planning- continuous planning - Multi-Agent planning. Forms of learning - inductive learning - Reinforcement Learning - learning decision trees - Neural Net learning and",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Topic: Genetic learning",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "AI programming languages & Introduction to selected topics in AI: Introduction to PROLOG, knowledge representation, domain, predicate, clauses, database, back tracking, unification, list, and compound object using prolog.; Neural Networks, Expert system, Robotics and Fuzzy logic",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 4104",
    "courseTitle": "Artificial Intelligence Sessional",
    "creditHours": 1.5,
    "courseType": "Sessional",
    "year": 4,
    "semester": 1,
    "termCode": "Y4S1",
    "contactHours": "0L+3P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sessional work based on CSE 4103",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Practical Experiments: Sessional work based on CSE 4103",
        "theoryContactHours": 0,
        "labContactHours": 21
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Comprehensive Project Implementation: Hands-on project development, documentation, and technical demonstration.",
        "theoryContactHours": 0,
        "labContactHours": 21
      }
    ]
  },
  {
    "courseCode": "CSE 4105",
    "courseTitle": "Digital Image Processing",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 4,
    "semester": 1,
    "termCode": "Y4S1",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Introduction and Fundamental to Digital Image Processing: What is Digital Image Processing, Origin of Digital Image Processing, Examples that use Digital Image Processing, Fundamental steps in Digital Image Processing, Components of Digital Image Processing System, Image sensing and acquisition, Image sampling, quantization and representation, Basic relationship between pixels. Image Enhancement in the Spatial Domain & Frequency domain: Background, Basic gray level transformation, Histogram processing, Basics of spatial filtering, Smoothing and Sharpening Spatial filters, Introduction to Fourier Transform and the Frequency Domain, Discrete Fourier Transform. Smoothing and Sharpening Frequency-Domain filters. Image Restoration: Image Degradation/Restoration Process, Noise models, Restoration in presence of noise, Inverse Filtering, Minimum Mean Square Filtering, Geometric mean filter, Geometric transformations. Color Image Processing: Color Fundamentals, Color models, Basis of full color image processing, Color transformations. Image Compression: Fundamentals, Image compression models, Error free compression, Lossy compression. Morphological image processing: Preliminaries, Dilations and Erosion, opening and closing, Some basic morphological algorithms. Image Segmentation: Detection of Discontinuities, Edge linking and boundary detection, Thresholding, Region oriented segmentation. Representation, Description and Recognition: Representation-chain codes, polygonal approximation and skeletons, Boundary descriptors-simple descriptors, shape numbers, Regional descriptors- simple, topological descriptors, Pattern and Pattern classes-Recognition based on matching techniques.",
    "recommendedBooks": [
      "Rafeal C. Gonzalez & Richard E. Woods : Digital Image Processing",
      "A. K. Jain: Fundamentals of Digital Image Processing",
      "Mark S. Nixon & Albert S. Aguado: Feature Extraction and Image Processing",
      "William K. Pratt: Digital Image Processing"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Introduction and Fundamental to Digital Image Processing: What is Digital Image Processing, Origin of Digital Image Processing, Examples that use Digital Image Processing, Fundamental steps in Digital Image Processing, Components of Digital Image Processing System, Image sensing and acquisition, Image sampling, quantization and representation, Basic relationship between pixels. Image Enhancement in the Spatial Domain & Frequency domain: Background, Basic gray level transformation, Histogram processing, Basics of spatial filtering, Smoothing and Sharpening Spatial filters, Introduction to Fourier Transform and the Frequency Domain, Discrete Fourier Transform. Smoothing and Sharpening Frequency-Domain filters.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Image Restoration: Image Degradation/Restoration Process, Noise models, Restoration in presence of noise, Inverse Filtering, Minimum Mean Square Filtering, Geometric mean filter, Geometric transformations.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Color Image Processing: Color Fundamentals, Color models, Basis of full color image processing, Color transformations.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Image Compression: Fundamentals, Image compression models, Error free compression, Lossy compression.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Morphological image processing: Preliminaries, Dilations and Erosion, opening and closing, Some basic morphological algorithms.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Image Segmentation & Representation, Description and Recognition: Detection of Discontinuities, Edge linking and boundary detection, Thresholding, Region oriented segmentation.; Representation-chain codes, polygonal approximation and skeletons, Boundary descriptors-simple descriptors, shape numbers, Regional descriptors- simple, topological descriptors, Pattern and Pattern classes-Recognition based on matching techniques.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 4106",
    "courseTitle": "Digital Image Processing Sessional",
    "creditHours": 1.5,
    "courseType": "Sessional",
    "year": 4,
    "semester": 1,
    "termCode": "Y4S1",
    "contactHours": "0L+3P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sessional works based on CSE 4105",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Environment & Tool Setup: Setup development toolchain, runtime environments, and foundational experimentation for Digital Image Processing Sessional.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Core Implementation & Problem Solving: Design, implement, and benchmark algorithmic problems and laboratory exercises aligned with CSE 4105.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Comprehensive Project Development: End-to-end software/hardware project design, documentation, testing, and team presentation.",
        "theoryContactHours": 0,
        "labContactHours": 10
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Testing, Debugging & Performance Optimization: System testing, edge-case evaluation, code profiling, and defense of project deliverables.",
        "theoryContactHours": 0,
        "labContactHours": 10
      }
    ]
  },
  {
    "courseCode": "HUM 4101",
    "courseTitle": "Sociology and Bangladesh Studies",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 4,
    "semester": 1,
    "termCode": "Y4S1",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sociology: Sociological perspective: definition, nature, scope and importance of sociology; Sociology and scientific approach: methods of social research, stages of social research; Primary concepts of sociology: society, community, association, institution, group; Social evolution: stages in the evolution of human civilization; Culture: definition, characteristics, culture contents (material and non-material), cultural lag, culture and civilization; Industrial revolution: the growth of capitalism, features and social consequences, socialism; Some current social problems: crime, deviance, juvenile delinquency, youth unrest; Technology and society: effects of technological factors on social life. The Emergence of Bangladesh: Origin of the name ‘Bangladesh’, Language Movement (1948-1952), The United Front 1954: The Rise of the Bengali Nationalism, Quest for autonomy and Self-determination: Six Point Programme, Prelude to the War of Liberation in 1971: Anti-Ayub Movement and Mass upsurge in 1969, Election of 1970. The Liberation War of Bangladesh 1971: The great speech of Bangabandhu Sheikh Mujibur Rahman on 7th March 1971, Military crackdown and genocide, Formation of Bangladesh (Mujibnagar) Government and the Proclamation of Independence Order, significance of the PIO, The Liberation War : March 26, 1971  Dec 16, 1971, Regional and Global reactions: Role of India, the USA, the USSR and the UN. Government of Bangladesh: Constitution of the people’s republic of the Bangladesh 1972, Power and functions of the president and prime minister, Judiciary system of Bangladesh: power and functions of the High court and Appeal division, Administrative system of Bangladesh: historical background and emphasis on local government system.",
    "recommendedBooks": [
      "F.R.Khan : Principles of Sociology",
      "Anthony Giddens : Sociology",
      "R. C. Majumdar (ed.), The History of Bengal, vol. I",
      "Jadunath Sarkar (ed.), The History of Bengal, vol. II",
      "Sirajul Islam (ed.), History of Bangladesh 1704-1971, vols. I & II",
      "Government of Bangladesh, Constitution of Bangladesh"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Sociology & Culture: Sociological perspective: definition, nature, scope and importance of sociology; Sociology and scientific approach: methods of social research, stages of social research; Primary concepts of sociology: society, community, association, institution, group; Social evolution: stages in the evolution of human civilization;; definition, characteristics, culture contents (material and non-material), cultural lag, culture and civilization; Industrial revolution: the growth of capitalism, features and social consequences, socialism; Some current social problems: crime, deviance, juvenile delinquency, youth unrest; Technology and society: effects of technological factors on social life.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "The Emergence of Bangladesh & Movement (1948-1952), The United Front 1954: Origin of the name ‘Bangladesh’, Language; The Rise of the Bengali",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Nationalism, Quest for autonomy and Self-determination & Prelude to the War of Liberation in 1971: Six Point Programme,; Anti-Ayub Movement and Mass upsurge in 1969, Election of 1970.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "The Liberation War of Bangladesh 1971 & Topic: The great speech of Bangabandhu; Sheikh Mujibur Rahman on 7th March 1971, Military crackdown and genocide,",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Topic & Independence Order, significance of the PIO, The Liberation War: Formation of Bangladesh (Mujibnagar) Government and the Proclamation of; March 26, 1971  Dec 16, 1971, Regional and Global reactions: Role of India, the USA, the USSR and the UN.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Government of Bangladesh & Topic & Judiciary system of Bangladesh: Constitution of the people’s republic of the; Bangladesh 1972, Power and functions of the president and prime minister,; power and functions of the High court and Appeal division, Administrative system of Bangladesh: historical background and emphasis on local government system.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 4150",
    "courseTitle": "Viva-Voce",
    "creditHours": 0.75,
    "courseType": "Viva",
    "year": 4,
    "semester": 1,
    "termCode": "Y4S1",
    "contactHours": "0L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "OPTIONAL-I COURSES",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Comprehensive Oral Examination: Oral defense and assessment covering theoretical understanding, analytical reasoning, and practical competencies across Y4S1 courses.",
        "theoryContactHours": 0,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 4107",
    "courseTitle": "Computer Simulation and Modeling",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 4,
    "semester": 1,
    "termCode": "Y4S1",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": true,
    "electiveGroup": "Optional-I",
    "syllabusOutline": "Simulation modeling basics: systems, models and simulation; Classification of simulation models; Steps in a simulation study. Concepts in discrete-event simulation: event-scheduling vs. process-interaction approaches, time-advance mechanism, organization of a discrete-event simulation model; Continuous simulation models; Combined discreet continuous models; Monte Carlo simulation; Simulation of queuing systems. Building valid and credible simulation models: validation principles and techniques, statistical procedures for comparing real-world observations and simulated outputs, input modeling; Generating random numbers and random variates; Output analysis. Simulation languages; Analysis and modeling of some practical systems.",
    "recommendedBooks": [
      "Raj Jain : The Art of Computer Systems Performance Analysis",
      "Trivedi, K.S : Probability and Statistics with Reliability, Queueing and computer",
      "science Applications",
      "Law A.M, and Kelton, W.D : Simulation Modeling and Analysis"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Simulation modeling basics: systems, models and simulation; Classification of simulation models; Steps in a simulation study.",
        "theoryContactHours": 14,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Concepts in discrete-event simulation: event-scheduling vs. process-interaction approaches, time-advance mechanism, organization of a discrete-event simulation model; Continuous simulation models; Combined discreet continuous models; Monte Carlo simulation; Simulation of queuing systems.",
        "theoryContactHours": 14,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Building valid and credible simulation models: validation principles and techniques, statistical procedures for comparing real-world observations and simulated outputs, input modeling; Generating random numbers and random variates; Output analysis. Simulation languages; Analysis and modeling of some practical systems.",
        "theoryContactHours": 14,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 4109",
    "courseTitle": "Multimedia Technology",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 4,
    "semester": 1,
    "termCode": "Y4S1",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": true,
    "electiveGroup": "Optional-I",
    "syllabusOutline": "Multimedia systems: introduction; Coding and compression standards; Architecture issues in multimedia. Operating systems issues in multimedia: real-time OS issues, synchronization, interrupt handling. Database issues in multimedia: indexing and storing multimedia data, disk placement, disk scheduling, searching for a multimedia document. Networking issues in multimedia: Quality-of-service guarantees, resource reservation, traffic specification, haping and monitoring, admission control; Multicasting issues; Session directories; Protocols for controlling sessions; Security issues in multimedia: digital water-marking, partial encryption schemes for video streams. Multimedia applications: audio and video conferencing, video on demand, voice over IP. Networked virtual environment(NVE): Networked virtual environment overview; forms of distributed interaction; example systems; NVE technologies and challenges; origins of NVE.",
    "recommendedBooks": [
      "Ze-Nian Li and Mark S. Drew: Fundamentals of Multimedia",
      "John Villamil-Casanova and Louis Molina: Multimedia: An Introduction",
      "Tay Vaughan: Multimedia: Making It Work,"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Multimedia systems: introduction; Coding and compression standards; Architecture issues in multimedia.",
        "theoryContactHours": 9,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Operating systems issues in multimedia: real-time OS issues, synchronization, interrupt handling. Database issues in multimedia: indexing and storing multimedia data, disk placement, disk scheduling, searching for a multimedia document.",
        "theoryContactHours": 9,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Networking issues in multimedia: Quality-of-service guarantees, resource reservation, traffic specification, haping and monitoring, admission control; Multicasting issues; Session directories; Protocols for controlling sessions;",
        "theoryContactHours": 8,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Security issues in multimedia: digital water-marking, partial encryption schemes for video streams. Multimedia applications: audio and video conferencing, video on demand, voice over IP.",
        "theoryContactHours": 8,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Networked virtual environment(NVE): Networked virtual environment overview; forms of distributed interaction; example systems; NVE technologies and challenges; origins of NVE.",
        "theoryContactHours": 8,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 4111",
    "courseTitle": "Basic Graph Theory",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 4,
    "semester": 1,
    "termCode": "Y4S1",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": true,
    "electiveGroup": "Optional-I",
    "syllabusOutline": "Simple graphs, digraphs, subgraphs, vertex-degrees, walks, paths and cycles; Trees, spanning trees in graphs, distance in graphs; Complementary graphs, cut-vertices, bridges and blocks, k-connected graphs; Euler tours, Hamiltonian cycles, Chinese Postman Problem, Traveling Salesman Problem; Chromatic number, chromatic polynomials, chromatic index, Vizing’s theorem, planar graphs, perfect graphs.",
    "recommendedBooks": [
      "Russell Merris: Graph Theory",
      "Reinhard Diestel: Graph Theory(Graduate Texts in Mathematics)"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Simple graphs digraphs subgraphs: Simple graphs, digraphs, subgraphs, vertex-degrees, walks, paths and cycles; Trees,\nspanning trees in graphs, distance in graphs",
        "theoryContactHours": 14,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Complementary graphs cut-vertices bridges: Complementary graphs, cut-vertices,\nbridges and blocks, k-connected graphs; Euler tours, Hamiltonian cycles, Chinese\nPostman Problem, Traveling Salesman Problem",
        "theoryContactHours": 14,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Chromatic number chromatic polynomials: Chromatic number, chromatic\npolynomials, chromatic index, Vizing’s theorem, planar graphs, perfect graphs.",
        "theoryContactHours": 14,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 4113",
    "courseTitle": "Parallel and Distributed Processing",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 4,
    "semester": 1,
    "termCode": "Y4S1",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": true,
    "electiveGroup": "Optional-I",
    "syllabusOutline": "Parallel Processing: Importance, architecture, Hardware and software issues; Architectures for parallel processing - Classifications, Comparative Study of Different Architectures: hardware issues in parallel processing, parallel programming. Distributed Processing: Definition, Impact of distributed processing on organizations, pitfalls in distributed processing. Forms of Distributed Processing : Function distribution, Hierarchical distributed systems, Horizontal distributed systems, Strategy : strategies for distributed data processing, control of complexity, problem of incompatibility, centralization vs. decentralization, cost and benefit analysis; Design of Distributed Data: distributed data, location of data, multiple copies data, conflict analysis, database management, distributed databases and applications; Software and Network Strategy: Software strategy, the ISO seven layers, architectural interfaces, physical link control, network management etc.",
    "recommendedBooks": [
      "Timothy G. Mattson, Beverly A. Sanders, and Berna L. Massingill : Patterns for",
      "Parallel Programming.",
      "Shaobai Zhang , Xiefeng Cheng : Parallel distributed processing",
      "YEAR-4 TERM-2 B. Sc. ENGINEERING COURSES",
      "CSE 4200: Project / Thesis",
      "Credits: 3.0 Contact Hours: 0L+6P Hrs/Week",
      "Continuation of project / thesis topic undertaken in CSE 4100"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Parallel Processing: Importance, architecture, Hardware and software issues;",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Topic: Architectures for parallel processing - Classifications,",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Comparative Study of Different Architectures: hardware issues in parallel processing, parallel programming.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Distributed Processing: Definition, Impact of distributed processing on organizations, pitfalls in distributed processing.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Forms of Distributed Processing: Function distribution, Hierarchical distributed systems, Horizontal distributed systems, Strategy : strategies for distributed data processing, control of complexity, problem of incompatibility, centralization vs. decentralization, cost and benefit analysis;",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Design of Distributed Data & Software and Network Strategy: distributed data, location of data, multiple copies data, conflict analysis, database management, distributed databases and applications;; Software strategy, the ISO seven layers, architectural interfaces, physical link control, network management etc.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 4201",
    "courseTitle": "Computer Networks",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 4,
    "semester": 2,
    "termCode": "Y4S2",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Introduction: Definition, uses of computer networks, network topology, network media, network devices, different types of network: LAN, MAN, WAN etc. IP addressing: Classification of IP addressing, subnet mask, CIDR, private IP Address, public IP address, sub netting, VLSM etc. Network Model: OSI Reference Model, TCP/IT Reference Model, ATM Reference Model, functions of the layers of different models, Network Protocols working at different layers. Data Link Layer Design Issues and Framing: Character count, byte stuffing, bit stuffing, error detection: cyclic redundancy check, parity bit checking and correction: Hamming code, windowing protocols: go back N ARQ, selective repeat ARQ, elementary data link protocols, high-level data link control, point to point protocol, the medium access control sub-layer. Multiple Access: Random Access; ALOHA, CSMA, CSMA/CD, CSMA/CA, channelized access, CDMA, TDMA, FDMA, controlled access, reservation, poling, token passing, Ethernet, wireless LANs and Bluetooth. Switching: Circuit switching, packet switching, message switching, routing algorithms, virtual circuit and datagram, congestion control algorithms, quality of service, internetworking, internetworking devices etc. Network Layer Protocols: Address resolution protocol, internet protocol, internet control, message protocol, ipv6, routing information protocol, open shortest path first, border gateway protocol, user datagram protocol, transmission control protocol. Transport Layer: Services provided to the Session layer, Quality of service, Transmission Controls protocols, Connection management, Addressing, Establishing and Releasing Connection, Flow control and Buffering, Multiplexing, Transport layer in Public network and ARPANET. Session Layer: Services provided to the Presentation layer, Data exchange, Synchronization, Dialog and Activity management, OSI session service primitives. Presentation Layer: Data Compression techniques, Data Encryption Standard, Public key cryptography, Application Layer: File transfer Access and management, Electronic Mail, Client Server, Internet: Introduction to internet and intranets, internet protocols, Internet services and goals, Domain Name System (DNS) and Addresses, FTP, Telnet, World Wide Web (WWW), Internet Relay Chat (IRC), DHCP and BOOTP.",
    "recommendedBooks": [
      "William Stallings : Data & Computer Communications, Prentic Hall Publication",
      "Behrouz A. Forouzan : Data Communications and Networking, McGraw-Hill",
      "Andrew S. Tanenbaum : Computer Networks, Prentice Hall of India Pvt. Ltd"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Introduction & IP addressing: Definition, uses of computer networks, network topology, network media, network devices, different types of network: LAN, MAN, WAN etc.; Classification of IP addressing, subnet mask, CIDR, private IP Address, public IP address, sub netting, VLSM etc.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Network Model & Data Link Layer Design Issues and Framing: OSI Reference Model, TCP/IT Reference Model, ATM Reference Model, functions of the layers of different models, Network Protocols working at different layers.; Character count, byte stuffing, bit stuffing, error detection: cyclic redundancy check, parity bit checking and correction: Hamming code, windowing protocols: go back N ARQ, selective repeat ARQ, elementary data link protocols, high-level data link control, point to point protocol, the medium access control sub-layer.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Multiple Access & Switching: Random Access; ALOHA, CSMA, CSMA/CD, CSMA/CA, channelized access, CDMA, TDMA, FDMA, controlled access, reservation, poling, token passing, Ethernet, wireless LANs and Bluetooth.; Circuit switching, packet switching, message switching, routing algorithms, virtual circuit and datagram, congestion control algorithms, quality of service, internetworking, internetworking devices etc.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Network Layer Protocols & Transport Layer: Address resolution protocol, internet protocol, internet control, message protocol, ipv6, routing information protocol, open shortest path first, border gateway protocol, user datagram protocol, transmission control protocol.; Services provided to the Session layer, Quality of service, Transmission Controls protocols, Connection management, Addressing, Establishing and Releasing Connection, Flow control and Buffering, Multiplexing, Transport layer in Public network and ARPANET.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Session Layer & Presentation Layer: Services provided to the Presentation layer, Data exchange, Synchronization, Dialog and Activity management, OSI session service primitives.; Data Compression techniques, Data Encryption Standard,",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Topic & Application Layer & Server, Internet: Public key cryptography,; File transfer Access and management, Electronic Mail, Client; Introduction to internet and intranets, internet protocols, Internet services and goals, Domain Name System (DNS) and Addresses, FTP, Telnet, World Wide Web (WWW), Internet Relay Chat (IRC), DHCP and BOOTP.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 4202",
    "courseTitle": "Computer Networks Sessional",
    "creditHours": 1.5,
    "courseType": "Sessional",
    "year": 4,
    "semester": 2,
    "termCode": "Y4S2",
    "contactHours": "0L+3P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sessional works based on CSE 4201",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Environment & Tool Setup: Setup development toolchain, runtime environments, and foundational experimentation for Computer Networks Sessional.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Core Implementation & Problem Solving: Design, implement, and benchmark algorithmic problems and laboratory exercises aligned with CSE 4201.",
        "theoryContactHours": 0,
        "labContactHours": 11
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Comprehensive Project Development: End-to-end software/hardware project design, documentation, testing, and team presentation.",
        "theoryContactHours": 0,
        "labContactHours": 10
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Testing, Debugging & Performance Optimization: System testing, edge-case evaluation, code profiling, and defense of project deliverables.",
        "theoryContactHours": 0,
        "labContactHours": 10
      }
    ]
  },
  {
    "courseCode": "CSE 4203",
    "courseTitle": "Computer Graphics",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 4,
    "semester": 2,
    "termCode": "Y4S2",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Introduction: History, Application of Computer Graphics, Graphics I/O Devices and Types. Graphics Software Design: Survey of Desired Function, Toward a Universal Graphic Language, Display Files, Databases for Pictorial Applications. Graphics Techniques: Point-Plotting Techniques, Line Drawing, Geometric Transformations, Windowing and Clipping, Raster Graphics. Hardware for Computer Graphics: Typical Small and Large System, Graphic Terminals, Plotters, Graphic Display Processors, Device Independent Graphics Systems. Graphics Software: A Simple Graphic Package, Segmented Display Files, Geometric Models, Picture Structure. Interactive Graphics: Input Techniques, Event Handling, Three-Dimensional Graphics, Curves and Surfaces, 3-D Transformation. Hidden Surface Problem: Back Face Removal, Hidden-Line Removal Curved Surfaces, Describing Points, Lines And Polygons, Some Hints For Building Polygonal Models, Color Perception, RGBA and Color Index Mode, Dithering, Blending, 3-D Blending With The Depth Buffer, Antialiasing, Fog, Fog Equations, The OpenGL ARB. API Specifies: Data Types, Function Naming Conventions, Platform Independence, Drawing Shapes With OpenGL and DirectX. Drawing in Space: Points, Lines, Circle and Polygons. Co-ordinate Transformations: Understanding Transformations, Matrix Munching Projections, Matrix Manipulation Color Lighting and Materials, Texture Mapping.",
    "recommendedBooks": [
      "Donald Hearn, M. Pauline Baker: Computer Graphics with OpenGL",
      "Zhigang Xiang, Roy A. Plastock, : Theory and Problems of Computer Graphics",
      "James D. Foley , Andries van Dam , Steven K.. : Computer Graphics: Principles",
      "and Practice in C"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Introduction: History, Application of Computer Graphics, Graphics I/O Devices and Types.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Graphics Software Design & Graphics Techniques: Survey of Desired Function, Toward a Universal Graphic Language, Display Files, Databases for Pictorial Applications.; Point-Plotting Techniques, Line Drawing, Geometric Transformations, Windowing and Clipping, Raster Graphics.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Hardware for Computer Graphics & Graphics Software: Typical Small and Large System, Graphic Terminals, Plotters, Graphic Display Processors, Device Independent Graphics Systems.; A Simple Graphic Package, Segmented Display Files, Geometric Models, Picture Structure.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Interactive Graphics: Input Techniques, Event Handling, Three-Dimensional Graphics, Curves and Surfaces, 3-D Transformation.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Hidden Surface Problem & API Specifies: Back Face Removal, Hidden-Line Removal Curved Surfaces, Describing Points, Lines And Polygons, Some Hints For Building Polygonal Models, Color Perception, RGBA and Color Index Mode, Dithering, Blending, 3-D Blending With The Depth Buffer, Antialiasing, Fog, Fog Equations, The OpenGL ARB.; Data Types, Function Naming Conventions, Platform Independence, Drawing Shapes With OpenGL and DirectX.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Drawing in Space & Co-ordinate Transformations: Points, Lines, Circle and Polygons.; Understanding Transformations, Matrix Munching Projections, Matrix Manipulation Color Lighting and Materials, Texture Mapping.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 4204",
    "courseTitle": "Computer Graphics Sessional",
    "creditHours": 1.5,
    "courseType": "Sessional",
    "year": 4,
    "semester": 2,
    "termCode": "Y4S2",
    "contactHours": "0L+3P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sessional work based on CSE 4203",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Practical Experiments: Sessional work based on CSE 4203",
        "theoryContactHours": 0,
        "labContactHours": 21
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Comprehensive Project Implementation: Hands-on project development, documentation, and technical demonstration.",
        "theoryContactHours": 0,
        "labContactHours": 21
      }
    ]
  },
  {
    "courseCode": "CSE 4205",
    "courseTitle": "Interfacing and Microcontrollers",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 4,
    "semester": 2,
    "termCode": "Y4S2",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": "CSE 3209",
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Microprocessor Based System Design: Hardware and software interfacing in microcomputer system design, hardware and I/O design, building, debugging, testing and linking program modules, programming EPROM. Interfacing Components: 8284A programmable timer, bus architecture, bus timing, 8286 transceiver device, 8282 latches, 8288 bus controller, characteristics of memory and I/O interface, synchronous and asynchronous communication, serial I/O interface, 8251A communication interface, 8255A Programmable peripheral Interface. Interrupt System: Sources of interrupt, types of interrupt, handling interrupt request, interrupt vector and table, 8259A priority interrupt controller, daisy chain. I/O Controller and Peripheral Components: Interfacing ICs of I/O Devices, I/O ports, Programmable peripheral interface, DMA controller i.e. 8237A DMA Controller, interrupt controller, communication interface, interval timer, etc. Memory Device: Memory Terminology, CPU-Memory Connections, ROM Architectures and Time Diagram, Different type of ROM, Flash Memory, RAM Architectures and Time Diagram, Different type o RAM and Read/Write Cycle, Programmable Logic Device Architectures. Multi-processor configurations: co-processor configurations, Numeric data processor, I/O Processors. Analog and Digital Interface: Sensors, Transducers, D/A interface, A/D interface, AD and DA converters related chips, High power devices. Microcontrollers: Microcontroller basics, Introduction to microcontroller architecture, Microcontroller operations, Microcontroller families, 8051 microcontroller, microcontroller Programming, Arduino.",
    "recommendedBooks": [
      "Ytha Yu and Charlers Marut : Assembly Language Programming and",
      "Organization of the IBM PC, McGraw-Hill",
      "Barry B. Brey : The Intel Microprocessors 8086/8088,",
      "80186/80188,80286,80386,80486, Pentium, and Pentium Pro Processor,",
      "Architecture, Programming, And Interfacing, Pentic-Hall",
      "D. V. Hall : Microprocessors and Interfacing, McGraw-Hill",
      "Y. Liu and G. A. Gibson : Microcomputer Systems: 8086/8088 Family, Prentice-",
      "Hall"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Microprocessor Based System Design: Hardware and software interfacing in microcomputer system design, hardware and I/O design, building, debugging, testing and linking program modules, programming EPROM.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Interfacing Components: 8284A programmable timer, bus architecture, bus timing, 8286 transceiver device, 8282 latches, 8288 bus controller, characteristics of memory and I/O interface, synchronous and asynchronous communication, serial I/O interface, 8251A communication interface, 8255A Programmable peripheral Interface.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Interrupt System & I/O Controller and Peripheral Components: Sources of interrupt, types of interrupt, handling interrupt request, interrupt vector and table, 8259A priority interrupt controller, daisy chain.; Interfacing ICs of I/O Devices, I/O ports, Programmable peripheral interface, DMA controller i.e. 8237A DMA Controller, interrupt controller, communication interface, interval timer, etc.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Memory Device: Memory Terminology, CPU-Memory Connections, ROM Architectures and Time Diagram, Different type of ROM, Flash Memory, RAM Architectures and Time Diagram, Different type o RAM and Read/Write Cycle, Programmable Logic Device Architectures.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Multi-processor configurations: co-processor configurations, Numeric data processor, I/O Processors.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Analog and Digital Interface & Microcontrollers: Sensors, Transducers, D/A interface, A/D interface, AD and DA converters related chips, High power devices.; Microcontroller basics, Introduction to microcontroller architecture, Microcontroller operations, Microcontroller families, 8051 microcontroller, microcontroller Programming, Arduino.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 4206",
    "courseTitle": "Interfacing and Microcontrollers Sessional",
    "creditHours": 0.75,
    "courseType": "Sessional",
    "year": 4,
    "semester": 2,
    "termCode": "Y4S2",
    "contactHours": "0L+3/2P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Sessional works based on CSE 4205 (Interfacing, Microcontroller, Arduino)",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Laboratory Environment & Tool Setup: Setup development toolchain, runtime environments, and foundational experimentation for Interfacing and Microcontrollers Sessional.",
        "theoryContactHours": 0,
        "labContactHours": 6
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Core Implementation & Problem Solving: Design, implement, and benchmark algorithmic problems and laboratory exercises aligned with CSE 4205 (Interfacing, Microcontroller, Arduino).",
        "theoryContactHours": 0,
        "labContactHours": 5
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Comprehensive Project Development: End-to-end software/hardware project design, documentation, testing, and team presentation.",
        "theoryContactHours": 0,
        "labContactHours": 5
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Testing, Debugging & Performance Optimization: System testing, edge-case evaluation, code profiling, and defense of project deliverables.",
        "theoryContactHours": 0,
        "labContactHours": 5
      }
    ]
  },
  {
    "courseCode": "HUM 4201",
    "courseTitle": "Industrial Management and Accounting",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 4,
    "semester": 2,
    "termCode": "Y4S2",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "Industrial management: Administration, Management and organization, Authority and responsibility, Scientific management, Organization structure, organization chart, Span of control, Selection and recruitment of employees; training and its types, promotion, wage system and incentive; job-evaluation and merit rating, Plant layout, layout of physical facilities, Transportation and storage, Material handling, Maintenance, Maintenance policy, Production control in intermittent and continuous manufacturing industry, functions of production control, Purchasing procedures : Inventory-need and methods of control, Factors affecting inventory building-up, Economic lot size and reorder point. Accounting: Basic accounting principles, Objectives of Accounting, Transaction, Double Entry systems, Accounts and it’s classification, Journals Cash book, Ledger, Trial Balance, Financial statement. Cost Accounts & objectives; Costs; Classification, Preparation of cost sheet, Cost volume profit (CVP) analysis, Standard costing, Process costing.",
    "recommendedBooks": [
      "Kiseso : Accounting Principles",
      "Basu & Dus : Practice in accounting (Volume I )",
      "Garrison : Managerial Accounting"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Industrial management: Administration, Management and organization, Authority and responsibility, Scientific management, Organization structure, organization chart, Span of control, Selection and recruitment of employees; training and its types, promotion, wage system and incentive; job-evaluation and merit rating, Plant layout, layout of physical facilities, Transportation and storage, Material handling,",
        "theoryContactHours": 14,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Topic: Maintenance, Maintenance policy, Production control in intermittent and continuous manufacturing industry, functions of production control, Purchasing procedures : Inventory-need and methods of control, Factors affecting inventory building-up, Economic lot size and reorder point.",
        "theoryContactHours": 14,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Accounting: Basic accounting principles, Objectives of Accounting, Transaction, Double Entry systems, Accounts and it’s classification, Journals Cash book, Ledger, Trial Balance, Financial statement. Cost Accounts & objectives; Costs; Classification, Preparation of cost sheet, Cost volume profit (CVP) analysis, Standard costing, Process costing.",
        "theoryContactHours": 14,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 4250",
    "courseTitle": "Viva-Voce",
    "creditHours": 0.75,
    "courseType": "Viva",
    "year": 4,
    "semester": 2,
    "termCode": "Y4S2",
    "contactHours": "0L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": false,
    "electiveGroup": null,
    "syllabusOutline": "OPTIONAL-II COURSES",
    "recommendedBooks": [],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Comprehensive Oral Examination: Oral defense and assessment covering theoretical understanding, analytical reasoning, and practical competencies across Y4S2 courses.",
        "theoryContactHours": 0,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 4207",
    "courseTitle": "Cryptography and Network Security",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 4,
    "semester": 2,
    "termCode": "Y4S2",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": true,
    "electiveGroup": "Optional-II",
    "syllabusOutline": "Introduction: OSI Security Architecture - Classical Encryption techniques - Cipher Principles - Data Encryption Standard - Block Cipher Design Principles and Modes of Operation - Evaluation criteria for AES - AES Cipher - Triple DES - Placement of Encryption Function - Traffic Confidentiality. Public key cryptography: Key Management - Diffie-Hellman key Exchange - Elliptic Curve Architecture and Cryptography - Introduction to Number Theory - Confidentiality using Symmetric Encryption - Public Key Cryptography and RSA. Authentication and hash function: Authentication requirements - Authentication functions, Message Authentication Codes - Hash Functions - Security of Hash Functions and MACs - MD5 message Digest algorithm - Secure Hash Algorithm - RIPEMD - HMAC Digital Signatures - Authentication Protocols - Digital Signature Standard. Network security: Authentication Applications: Kerberos - X.509 Authentication Service - Electronic Mail Security - PGP - S/MIME - IP Security - Web Security. System level security: Intrusion detection - password management - Viruses and related Threats - Virus Counter measures - Firewall Design Principles - Trusted Systems.",
    "recommendedBooks": [
      "William Stallings : Cryptography and Network Security, Prentice Hall Inc.",
      "Wadlow : Process of Network Security, The Designing and Managing a Safe",
      "Network, Addison-Wesley"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Introduction: OSI Security Architecture - Classical Encryption techniques - Cipher Principles - Data Encryption Standard - Block Cipher Design Principles and Modes of Operation - Evaluation criteria for AES - AES Cipher - Triple DES - Placement of Encryption Function - Traffic Confidentiality.",
        "theoryContactHours": 9,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Public key cryptography: Key Management - Diffie-Hellman key Exchange - Elliptic Curve Architecture and Cryptography - Introduction to Number Theory - Confidentiality using Symmetric Encryption - Public Key Cryptography and RSA.",
        "theoryContactHours": 9,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Authentication and hash function: Authentication requirements - Authentication functions, Message Authentication Codes - Hash Functions - Security of Hash Functions and MACs - MD5 message Digest algorithm - Secure Hash Algorithm - RIPEMD - HMAC Digital Signatures - Authentication Protocols - Digital Signature Standard.",
        "theoryContactHours": 8,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Network security: Authentication Applications: Kerberos - X.509 Authentication Service - Electronic Mail Security - PGP - S/MIME - IP Security - Web Security.",
        "theoryContactHours": 8,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "System level security: Intrusion detection - password management - Viruses and related Threats - Virus Counter measures - Firewall Design Principles - Trusted Systems.",
        "theoryContactHours": 8,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 4209",
    "courseTitle": "VLSI Design",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 4,
    "semester": 2,
    "termCode": "Y4S2",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": true,
    "electiveGroup": "Optional-II",
    "syllabusOutline": "VLSI design methodology: top-down design approach, technology trends. MOS technology: Introduction to Microelectronics and MOS Technology, Basic Electrical Properties and Circuit Design Processes of MOS and Bi CMOS Circuits,, MOS, NMOS, CMOS inverters, pass transistor and pass gates, DC and transient characteristics. Overview of fabrication process: NMOS, PMOS, CMOS, Bi-CMOS process. NMOS and CMOS layout: Color plate Stick diagram, and design rules. CMOS circuit characteristics: Resistance and capacitance, rise and fall time, power estimation. Introduction to Bi-CMOS circuits: Shifter, an ALU Sub-System, adder, counter, multipliers, multiplexer. Data Path and memory structures, Buffer circuit design, DCVS Logic. Design and Test-Ability: Circuit partitioning, Floor planning and placement, Routing, Practical Aspects of Design Tools and Test-Ability MOS Design, Behavioral Description, Structural Description, Physical Description and Design Verification.",
    "recommendedBooks": [
      "Douglas A. Pucknell, Kamran Eshraghian : Basic VLSI Design",
      "Linda E. M. Brackendury : Design of VLSI Systems A Practical Introduction"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "VLSI design methodology: top-down design approach, technology trends.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "MOS technology: Introduction to Microelectronics and MOS Technology, Basic Electrical Properties and Circuit Design Processes of MOS and Bi CMOS Circuits,, MOS, NMOS, CMOS inverters, pass transistor and pass gates, DC and transient characteristics.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Overview of fabrication process: NMOS, PMOS, CMOS, Bi-CMOS process.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "NMOS and CMOS layout: Color plate Stick diagram, and design rules.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "CMOS circuit characteristics: Resistance and capacitance, rise and fall time, power estimation.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Introduction to Bi-CMOS circuits & Design and Test-Ability: Shifter, an ALU Sub-System, adder, counter, multipliers, multiplexer. Data Path and memory structures, Buffer circuit design, DCVS Logic.; Circuit partitioning, Floor planning and placement, Routing, Practical Aspects of Design Tools and Test-Ability MOS Design, Behavioral Description, Structural Description, Physical Description and Design Verification.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 4211",
    "courseTitle": "Wireless Communication",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 4,
    "semester": 2,
    "termCode": "Y4S2",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": true,
    "electiveGroup": "Optional-II",
    "syllabusOutline": "Introduction To Wireless Communication Systems: Evolution of mobile radio communications, examples of wireless comm. systems, paging systems, Cordless telephone systems, comparison of various wireless systems. Modern Wireless Communication Systems: Second generation cellular networks, third generation wireless networks, wireless in local loop, wireless local area networks, Blue tooth and Personal Area networks. Introduction to Cellular Mobile Systems: Spectrum Allocation, basic Cellular Systems, performance Criteria, Operation of cellular systems, analog cellular systems, digital Cellular Systems. Cellular System Design Fundamentals: Frequency Reuse, channel assignment strategies, handoff Strategies, Interference and system capacity, tracking and grade off service, improving coverage and capacity. Multiple Access Techniques for Wireless Communication: Introduction to Multiple Access, FDMA, TDMA, Spread Spectrum multiple Access, space division multiple access, packet ratio, capacity of a cellular systems. Wireless Networking: Difference between wireless and fixed telephone networks, development of wireless networks, fixed network transmission hierarchy, traffic routing in wireless networks, wireless data services, common channel signaling, ISDN (Integrated Services digital Networks), advanced intelligent networks. Wireless LAN Technogy - IEEE 802.11 Wireless LAN Standard - Bluetooth. Intelligent Cell Concept And Application: Intelligent cell concept, applications of intelligent micro-cell Systems, in-Building Communication, CDMA cellular Radio Networks.",
    "recommendedBooks": [
      "William Stallings : Wireless Communications and Networks",
      "Theodore S. Rappaport : Wireless Communications"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Introduction To Wireless Communication Systems: Evolution of mobile radio communications, examples of wireless comm. systems, paging systems, Cordless telephone systems, comparison of various wireless systems. Modern Wireless",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 2,
        "coCode": "CO 2",
        "topic": "Communication Systems: Second generation cellular networks, third generation wireless networks, wireless in local loop, wireless local area networks, Blue tooth and Personal Area networks.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 3,
        "coCode": "CO 3",
        "topic": "Introduction to Cellular Mobile Systems: Spectrum Allocation, basic Cellular Systems, performance Criteria, Operation of cellular systems, analog cellular systems, digital Cellular Systems. Cellular System Design Fundamentals: Frequency Reuse, channel assignment strategies, handoff Strategies, Interference and system capacity, tracking and grade off service, improving coverage and capacity.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 4,
        "coCode": "CO 4",
        "topic": "Multiple Access Techniques for Wireless Communication: Introduction to Multiple Access, FDMA, TDMA, Spread Spectrum multiple Access, space division multiple access, packet ratio, capacity of a cellular systems.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 5,
        "coCode": "CO 5",
        "topic": "Wireless Networking: Difference between wireless and fixed telephone networks, development of wireless networks, fixed network transmission hierarchy, traffic routing in wireless networks, wireless data services, common channel signaling, ISDN (Integrated Services digital Networks), advanced intelligent networks. Wireless LAN Technogy - IEEE 802.11 Wireless LAN Standard - Bluetooth.",
        "theoryContactHours": 7,
        "labContactHours": 0
      },
      {
        "sequenceNo": 6,
        "coCode": "CO 6",
        "topic": "Intelligent Cell Concept And Application: Intelligent cell concept, applications of intelligent micro-cell Systems, in-Building Communication, CDMA cellular Radio Networks.",
        "theoryContactHours": 7,
        "labContactHours": 0
      }
    ]
  },
  {
    "courseCode": "CSE 4213",
    "courseTitle": "Computational Geometry",
    "creditHours": 3,
    "courseType": "Theory",
    "year": 4,
    "semester": 2,
    "termCode": "Y4S2",
    "contactHours": "3L+0P Hrs/Week",
    "prerequisite": null,
    "isOptional": true,
    "electiveGroup": "Optional-II",
    "syllabusOutline": "Introduction: Historical perspective, algorithmic background, geometric preliminaries, models of Computation, Geometric searching, point location problem and range searching problems, Divide and conquer, amortization, multi-dimensional search, space sweep, duality and randomization. Convex hulls. Proximity, Closest pair problem, Intersection and union of rectangles, Voronoi and Delaunay diagrams, arrangements of lines and points, Geometry of rectangles, hidden surface removal, polygon triangulation, art gallery theorems, shortest paths, and lower- bounds.putation.",
    "recommendedBooks": [
      "M. d. Berg, O. Schwarzkopf, M. v. Kreveld and M. Overmars: Computational",
      "Geometry: Algorithms and Applications",
      "F. P. Preparata and M. I. Shamos: Computational Geometry: An Introduction",
      "J. O. Rourke: Computational Geometry in C"
    ],
    "outlineEntries": [
      {
        "sequenceNo": 1,
        "coCode": "CO 1",
        "topic": "Computational Geometry Theoretical Foundations: Introduction: Historical perspective, algorithmic background, geometric preliminaries, models of Computation, Geometric searching, point location problem and range searching problems, Divide and conquer, amortization, multi-dimensional search, space sweep, duality and randomization. Convex hulls. Proximity, Closest pair problem, Intersection and union of rectangles, Voronoi and Delaunay diagrams, arrangements of lines and points, Geometry of rectangles, hidden surface removal, polygon triangulation, art gallery theorems, shortest paths, and lower- bounds.putation.",
        "theoryContactHours": 42,
        "labContactHours": 0
      }
    ]
  }
];

module.exports = {
  CURRICULUM_METADATA,
  SEMESTERS_METADATA,
  CURRICULUM_COURSES
};
