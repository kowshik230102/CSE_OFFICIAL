# PUST CSE Academic Portal

Department Academic Management & Teacher–Student Collaboration System for the Department of CSE,
Pabna University of Science and Technology. One web app (installable PWA) for Admin, Teacher, Staff and Student.

## What it does

Sessions with 8 semesters and automatic lifecycle (Asia/Dhaka) · academic calendar upload (PDF/DOC/DOCX) with
rule-based or optional AI extraction, review and Admin confirmation · student records (YYDDRR rolls, import from
Excel/CSV/PDF/Word/image with preview, search, filters, printing with column choice and widths) · teacher directory
synced only from the official website with Admin approval (nobody can edit it by hand) · master syllabus with
8 semester views · class routine builder (drag and drop, conflict checks, versions, publish, remove semester) ·
exam routine · class reminders with On time / Delay / Cancel and honest student status · mobile and laptop
attendance · regular assessment (best two CTs + attendance marks, grade, position) · course resources with threaded
replies · session/semester/course rooms · notices · notification centre (in-app, Web Push, e-mail) · dashboards,
approvals, monitoring, reports (PDF/Excel/print) · append-only audit trail with hash chain · encrypted, verified
backups with tested restore.

## Requirements

Node.js 20.11 or newer (tested with 24.20.0). No separate database server (SQLite file).

## Try the demo (fictional data only)

```
npm install
npm run build
npm run seed:demo
npm run demo
```

Open http://localhost:5000. The seed prints the demo usernames and a password once. Demo data lives in
`storage-demo/` and never touches real data.

## Install for real use

```
npm install
npm run build
copy .env.example .env        (edit it: at least BACKUP_ENCRYPTION_KEY, APP_BASE_URL)
npm run setup                 (creates the database and the first Admin; prints a one-time password)
npm start
```

Then sign in as Admin, change the password, open **Teacher sync → Check website now** and approve the CSE teacher
list, create sessions, upload calendars, import students and build the routine.

Run it behind an HTTPS reverse proxy (nginx/Caddy) with `TRUST_PROXY=1` and `COOKIE_SECURE=true`; turn off proxy
buffering for `/api/events` (live updates). Keep it running with a service manager (systemd, pm2 or NSSM on Windows).
Push notifications and PWA install need HTTPS.

## Backups

Automatic encrypted backups (default every 24 h, keep 14; change in Settings) of the database and uploaded files,
each verified, plus a weekly restore test. Admin → Backups can create, verify, download and restore (a pre-restore
backup is always made first). Command line: `npm run backup`, `npm run backup -- --list`, `npm run backup -- --test`.
Keep `BACKUP_ENCRYPTION_KEY` safe: encrypted backups cannot be restored without it. Point `BACKUP_DIR` at a
separate disk and copy backups off the server.

## Optional settings (.env)

SMTP (e-mail notifications and password reset) · VAPID keys (generated automatically if empty) ·
`ANTHROPIC_API_KEY` + `AI_EXTRACTION_ENABLED=true` for AI calendar extraction (results still need Admin review) ·
OCR for image imports (tesseract.js) · `PDF_FONT_PATH` for Bangla text in server-made PDFs · `CLAMSCAN_PATH` for
virus scanning of uploads.

## Tests

`npm test` runs 72 automated tests: 35 unit and 37 integration. They cover calculations, calendar parsing,
teacher sync, security, permissions, backups and restore, and one end-to-end academic workflow.
Last run: **72 passed, 0 failed** (Node 24.20.0, 7 Dec 2026). The web UI was also checked by hand in a browser
on desktop and mobile widths. Not verified: Web Push and PWA install on real phones, e-mail delivery,
AI extraction with a real key, OCR, and a live sync against the official website from a deployed server.

Reference docs (generated from the code with `npm run docs`): [API](docs/API.md),
[permission matrix](docs/PERMISSIONS.md), [database schema and ER diagram](docs/DATABASE.md).

## Items the department must confirm (not invented)

- Routine days: Saturday–Thursday (the spec) vs Saturday–Wednesday (the old routine project). Default Sat–Thu; Settings.
- Roll year YY: default is the session's second year (matches the spec's examples 22–23 → 2301xx); the spec text says starting year.
- Attendance marks bands come from the syllabus (§8.6); rounding of fractional percentages is not stated (default: no rounding).
- Grading scale is from the syllabus (§9.1); grades on continuous assessment alone are indicative only.
- Viva and Project courses are left out of the exam routine.
- No academic calendars were provided, so no real semester dates are set.

## Known limitations

- Per-role user guides (Admin/Teacher/Staff/Student) and separate architecture/deployment documents are not written yet.
- Mobile push works through the PWA (Web Push); there is no native mobile app.
- Performance with very large data sets was not load-tested.
