# Feature checklist

Status of each section of the master project prompt (Parts B–V), checked on 7 December 2026.

| Status | Meaning |
|---|---|
| **Done** | Implemented and exercised by automated tests or by hand in a browser. |
| **Done · confirm** | Implemented with a default taken from the provided documents; the department must confirm the rule (Settings marks it). |
| **Partial** | Works within stated limits; the limit is described. |
| **Needs input** | Cannot be completed without information or files the department has not provided. |

How each item was checked is in [TEST-REPORT.md](TEST-REPORT.md). The guides are in [guides/](guides/).

## B. Project foundation

| § | Item | Status | Notes |
|---|---|---|---|
| 4 | Academic structure: sessions, 8 semesters (4 years × 2 terms), course offerings from the syllabus | Done | |

## C. User roles and permissions

| § | Item | Status | Notes |
|---|---|---|---|
| 5.1–5.4 | Admin, Teacher, Staff, Student roles | Done | Menus are built from permissions; every API route checks them again. |
| 5.5 | Permission matrix | Done | 38 permissions; generated table in [PERMISSIONS.md](PERMISSIONS.md). |

## D. Control system and academic management

| § | Item | Status | Notes |
|---|---|---|---|
| 6 | Central control (Settings, Admin dashboard, Approval center) | Done | Every settings change is audited. |
| 7 | Session and semester initialization | Done | A session creates its 8 semesters, all Upcoming. |
| 8 | Semester lifecycle automation (Asia/Dhaka) | Done | Status follows confirmed dates. Manual override with return to AUTO. Missed runs are recovered. |

## E. Student information

| § | Item | Status | Notes |
|---|---|---|---|
| 9 | Student fields | Done | |
| 9.1 | Roll number YYDDRR | Done · confirm | YY defaults to the session's second year (matches the spec's examples; the spec text says starting year). |
| 10 | Import (XLSX, CSV, PDF, DOCX/DOC, image with OCR) with preview; editing | Done | Mismatches are errors and are never matched silently. OCR was not tested with real scans. |
| 11 | Academic progress tracking | Done | Semester progress per student, shown under **My progress**. |
| 12 | Search and filters (session, year, semester, district, status) | Done | Server-side, paginated. |
| 13 | Printing (columns, widths, title, paper, font, spacing, signatures) and CSV/Excel/PDF export | Done | Exports are audited. |

## F. Teacher information

| § | Item | Status | Notes |
|---|---|---|---|
| 14 | Official teacher directory sync with Admin approval; officers excluded; no manual edits | Done | Tested with synthetic copies of the website's pages. A live sync from the deployed server has not been run yet. |

## G. Course and syllabus

| § | Item | Status | Notes |
|---|---|---|---|
| 15 | Master syllabus with 8 semester views | Done | The provided official syllabus PDF is loaded by setup. |

## H. Academic calendar

| § | Item | Status | Notes |
|---|---|---|---|
| 16 | Calendar upload (PDF, DOCX, DOC), extraction, review, Admin confirmation, versions | Done | Unclear dates stay empty and are never guessed. |
| 16.1 | AI-assisted extraction | Partial | Implemented and optional (Claude API, off by default). Not tried with a real API key. |
| 16.2 | Automatic academic preparation from confirmed dates | Done | |
| 16.3 | Calendar management (replace, versions, history) | Done | |
| — | Real calendars | Needs input | No academic calendars were provided, so no real semester dates are set. |

## I. Routine management

| § | Item | Status | Notes |
|---|---|---|---|
| 17.1–17.3 | Class routine builder: draft, drag and drop grid, versions, publish | Done | Teaching days default to Sat–Thu (**Done · confirm**: an older routine used Sat–Wed). |
| 17.4 | Validation and conflict detection (teacher, room, semester, break) | Done | |
| 17.5 | Remove a semester's routine | Done | |
| 17.6 | Exam routine (theory and lab, publish, notify) | Done · confirm | Viva and project courses are left out until the department decides. |
| 17.7 | Routine printing | Done | |

## J. Regular assessment

| § | Item | Status | Notes |
|---|---|---|---|
| 18.1 | Assessment table without student names | Done | Roll and registration numbers only. |
| 18.2 | Calculation: best 2 of 3 CTs + attendance marks = 30; grade | Done · confirm | Grade scale from syllabus §9.1; a grade from continuous assessment alone is indicative. |
| 18.3 | Position (1, 2, 2, 4) | Done | |
| 18.4 | Editing and synchronization (live updates, versions) | Done | Teachers only in their own courses while the semester is Running. |
| 18.5 | Import marks from XLSX/CSV with checks | Done | |
| 18.6 | Permissions | Done | |
| 18.7 | Printing and export (Excel, PDF) | Done | |

## K. Attendance

| § | Item | Status | Notes |
|---|---|---|---|
| 19.1 | Mobile interface (one student at a time, auto-advance, auto-save, resume) | Done | |
| 19.2 | Laptop interface (grid) | Done | |
| 19.3 | Synchronization between devices | Done | Server-sent events. |
| 19.4 | Automatic percentage and marks | Done · confirm | Bands from syllabus §8.6; rounding of fractional percentages is not stated (default: none). |
| 19.5 | Attendance marks flow into the assessment | Done | |

## L. Teacher–student communication

| § | Item | Status | Notes |
|---|---|---|---|
| 20 | Session, semester and course rooms | Done | Isolated by session and course. Staff have no rooms. |
| 20.1 | Automatic class reminder (5 min before) | Done | Lead and repeat times in Settings. |
| 20.2 | No-response handling (seen status, repeats every 15 min, stops on attendance, delay, cancel) | Done | Students see "confirmed" only after the teacher confirms or starts attendance. |
| 20.3 | Real-time messages, replies, history, isolation, push, read status | Done | |

## M. Teacher portal

| § | Item | Status | Notes |
|---|---|---|---|
| 21–21.2 | Homepage, department routine, personal routine | Done | |
| 21.3 | Assigned course list with scheduled, held, remaining and days left | Done | |
| 21.4 | Class details; cancel one or several dates (optional reason); restore | Done | |
| — | Private bookings, visible only to the owner | Done | |

## N. Course resources and discussion

| § | Item | Status | Notes |
|---|---|---|---|
| 22–22.2 | Resources (files or text, categories, file history, order, restore), threaded replies, student contributions with moderation, access only for course members | Done | |

## O. Student dashboard

| § | Item | Status | Notes |
|---|---|---|---|
| 23–23.5 | Today's classes, routine, updates, academic information, notices, resources, correction requests, feedback, notification history, academic history | Done | |

## P. Staff portal

| § | Item | Status | Notes |
|---|---|---|---|
| 24 | Students, imports, printing, corrections, routines, notices, reports | Done | |

## Q. Admin dashboard

| § | Item | Status | Notes |
|---|---|---|---|
| 25.1 | Overview | Done | Figures come from live records. |
| 25.2 | Quick actions | Partial | Dashboard tiles open students, teachers, sessions, courses and approvals; the other actions are in the menu, not separate buttons. |
| 25.3 | Academic management | Done | |
| 25.4 | Approval center | Done | |
| 25.5 | System monitoring | Done | |

## R. Audit history

| § | Item | Status | Notes |
|---|---|---|---|
| 26–26.3 | Complete trail with before/after values, search, export, hash chain, append-only (triggers) | Done | Secrets are redacted. |

## S. Notification center

| § | Item | Status | Notes |
|---|---|---|---|
| 27.1–27.2 | Categories, role-based delivery | Done | |
| 27.3 | Channels: in-app, Web Push, e-mail | Partial | In-app is tested. E-mail is tested against a local SMTP stub. Web Push is implemented, but on real phones it is untested. "Mobile push" comes through the installable PWA (Web Push); there is no native app. |
| 27.4 | Interface: filters, mark read, clear (never deletes the source), preferences, quiet hours | Done | |
| 27.5 | Reliability: queue, retries with back-off, duplicate prevention, monitoring | Done | |

## T. Analytics and reports

| § | Item | Status | Notes |
|---|---|---|---|
| 28.1–28.7 | Admin, student, attendance, assessment, course analytics; reports with filters, PDF and Excel export | Done | Computed from recorded data only. Teachers are not ranked. |

## U. Security and database

| § | Item | Status | Notes |
|---|---|---|---|
| 29 | Authentication and security | Done | See [SECURITY.md](SECURITY.md). No two-factor sign-in. |
| 30 | Database architecture | Done | 56 tables; [DATABASE.md](DATABASE.md). |
| 31 | Backup and recovery | Done | Encrypted, verified, restore-tested; console disaster recovery. See [DEPLOYMENT.md](DEPLOYMENT.md#6-backup-and-recovery). |
| 32 | File storage | Done | |
| 33 | Performance and reliability | Partial | Indexes, pagination, server-side search, background jobs, retries, live updates and monitoring are done. A timing check with 1,187 fictional students (imports, attendance for 95 students at once, reports, a notice to 1,195 accounts, 50 simultaneous requests, 30 simultaneous sign-ins) found two places where password hashing held up every other user; both were fixed (see the test report). Not load-tested over a real network or on the department's server. |

## V. UI/UX

| § | Item | Status | Notes |
|---|---|---|---|
| 34 | Clean, responsive interface; PWA | Partial | Checked by hand at desktop and phone widths, and at tablet width (768 × 1024) by measuring 62 screens of the Student, Teacher and Admin roles: nothing is cut off and no page scrolls sideways (wide tables scroll inside their own box; print previews keep the paper width). Table rows that open a record also work with the keyboard. Not checked on real phones or tablets; app install and push not verified. |

## Documentation (final delivery)

| Item | Where |
|---|---|
| User guides: Admin, Teacher, Staff, Student | [guides/](guides/) |
| Architecture, module dependency map | [ARCHITECTURE.md](ARCHITECTURE.md), [MODULES.md](MODULES.md) |
| ER diagram and schema, API, role/permission matrix | [DATABASE.md](DATABASE.md), [API.md](API.md), [PERMISSIONS.md](PERMISSIONS.md) |
| Deployment, backup and recovery | [DEPLOYMENT.md](DEPLOYMENT.md) |
| Security checklist | [SECURITY.md](SECURITY.md) |
| Test summary and testing checklist | [TEST-REPORT.md](TEST-REPORT.md) |

## Known limitations

- No native mobile app; mobile alerts use the installable PWA (Web Push). On iPhone, push needs the app installed to
  the home screen (iOS 16.4 or newer).
- One server process with SQLite: right for a department, but it cannot be spread over several servers without
  changing the database.
- No two-factor sign-in.
- Not verified yet: Web Push and app install on real phones, real e-mail delivery through the department's SMTP
  server, AI extraction with a real key, OCR on real scans, a live teacher sync from the deployed server, load
  over a real network, and real phones and tablets (only emulated screen sizes were used).

## Dependencies on the department

- Academic calendars for each semester (none provided).
- Confirmation of the rules marked "needs confirmation" (roll year, teaching days, attendance bands and rounding,
  grading on continuous assessment, viva and project exams).
- The server, domain, HTTPS certificate, SMTP account and backup storage.

## Roadmap (suggested next steps)

1. Go live on the server (DEPLOYMENT.md checklist) and run the first live teacher sync.
2. Confirm the pending rules in Settings; upload the current semesters' calendars.
3. Try push alerts and app install on a few Android and iPhone devices; set up SMTP.
4. Run `scripts/perf-check.js` on the server, and watch Monitoring during the first weeks.
5. Possible later additions: two-factor sign-in for Admin accounts, separate quick-action buttons on the Admin
   dashboard, and a native app only if Web Push proves insufficient.
