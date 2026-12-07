# Architecture

One Node.js process serves the API and the built web app, runs the background jobs and pushes live updates. All
data is in one SQLite database file plus a folder of uploaded files. There is no separate database server, cache
or queue to run.

Reference documents generated from the code (`npm run docs`): [API](API.md) (199 endpoints),
[permission matrix](PERMISSIONS.md), [database schema and ER diagram](DATABASE.md),
[module dependency map](MODULES.md).

## 1. Components

```mermaid
flowchart LR
  subgraph Devices
    B["Browser or installed app<br/>React 19 PWA + service worker"]
  end
  subgraph Server
    P["HTTPS reverse proxy<br/>(nginx or Caddy)"]
    N["Node.js 20.11+ / Express 5<br/>routes → services → core"]
    J["Background jobs<br/>(same process)"]
    D[("SQLite (WAL)<br/>academic.sqlite")]
    F[["uploads/"]]
    K[["backups/<br/>encrypted .cseb"]]
  end
  W["pust.ac.bd<br/>official teacher directory"]
  M["SMTP server<br/>(optional)"]
  WP["Browser push services"]
  AI["Claude API<br/>(optional calendar extraction)"]
  B <-- "HTTPS: JSON API, server-sent events" --> P <--> N
  N <--> D
  N <--> F
  J --> D
  J --> K
  J -- "daily check" --> W
  J --> M
  J --> WP
  N -. "only if enabled" .-> AI
  WP --> B
```

| Part | Technology | Notes |
|---|---|---|
| Web app | React 19, React Router 7, Vite 8, plain CSS, lucide icons | Built into `client/dist` by `npm run build` and served by the same server. Installable PWA; the service worker keeps an offline shell and receives push alerts. |
| HTTP server | Express 5, helmet (strict Content-Security-Policy) | `server/app.js`. JSON bodies up to 3 MB; uploads through multer. |
| Database | better-sqlite3, WAL mode, foreign keys on | One file, `DATA_DIR/academic.sqlite`. Numbered migrations in `server/db/migrations/` run at start-up. |
| Files | Local disk outside the web root | `DATA_DIR/uploads/`. Served only through the API after an access check. |
| Documents | pdf-parse, mammoth, word-extractor, exceljs, csv-parse, pdfkit, pdf-lib, tesseract.js (optional) | Reading imports and calendars; producing PDF and Excel exports. |
| Notifications | in-app + server-sent events, web-push (VAPID), nodemailer | Push and e-mail need configuration; in-app always works. |
| AI (optional) | `@anthropic-ai/sdk` | Calendar extraction only, off by default. Results always go through the same review and Admin confirmation. |

## 2. Folders

```
server/
  index.js          start-up: database, base data, background jobs, HTTP server
  app.js            Express application (middleware order, routes, static web app)
  config.js         settings from environment variables (.env)
  bootstrap.js      base data: CSE department row, official master syllabus
  core/             database, auth, permissions, audit, notifications, events, jobs, files, time, validation, errors
  routes/           HTTP endpoints grouped by area (permission checks)
  services/         business rules (scope checks, calculations, imports, exports, backups)
  db/migrations/    SQL schema (001_init.sql: 56 tables, 2 triggers)
  db/seed/          the official syllabus PDF loaded by setup
client/
  src/              App, Shell (menus), pages/, shared components
  public/           service worker, manifest, icons
scripts/            setup, demo seed and start, backup and restore, reset-admin, docs generator, icons
tests/              unit/ and integration/ (node:test), fixtures/ (synthetic pages)
docs/               guides/, generated references, architecture, deployment, security, features, test report
```

## 3. Request lifecycle

Every API request passes the same chain (`server/app.js`):

1. **helmet**: security headers and a strict Content-Security-Policy (scripts only from the portal itself).
2. **HTTPS redirect** when `FORCE_HTTPS=true`. `TRUST_PROXY` makes client IPs and `secure` cookies work behind the proxy.
3. **Body parsing** with size limits (JSON 3 MB, forms 1 MB).
4. `GET /api/health` answers without authentication.
5. **authenticate**: the `sid` cookie is hashed (SHA-256) and looked up in `auth_sessions`. Expired or revoked
   sessions are ignored.
6. **CSRF**: every request other than GET/HEAD must send the `csrf` cookie value in the `x-csrf-token` header.
7. **Rate limit**: 600 requests per minute per signed-in user (per IP before sign-in). Sign-in and password reset
   have stricter limits with their own counters: only failed sign-ins count (100 per network address and 10 per
   account name per 15 minutes), and an account locks after 5 failed passwords. Password checks run without
   blocking the server, so other requests are answered while many people sign in.
8. `/api/auth/*` (sign-in, password change and reset). Everything else requires a signed-in user. Accounts with a
   temporary password get 403 until the password is changed.
9. **Route guard**: `requirePerm(...)` checks the role permission (see [PERMISSIONS.md](PERMISSIONS.md)).
10. **Service**: validates the input, applies scope rules (`services/access.js`: a teacher only reaches assigned
    courses, a student only their own session and record), checks the `version` of edited records, and writes in
    a transaction.
11. **Side effects**: an audit record (hash-chained), notifications (`core/notify.js`) and a live event
    (`core/events.js`) to connected browsers.
12. **Errors** go through one handler and are returned as `{"error": {"code", "message", "details"}}`.
    Unexpected errors are logged on the server, recorded as job failures and shown to the user only as a
    generic message.

Outside `/api`, the server sends the built web app. Unknown paths get `index.html`, and the browser router takes over.

## 4. Data model

The full schema with the ER diagram is in [DATABASE.md](DATABASE.md). The main chains:

- **Academic structure**: `academic_sessions` → 8 `semesters` (status Upcoming / Running / Completed from
  confirmed dates, or a manual override) → `academic_calendars` (versioned; one active per semester) and
  `calendar_events`.
- **Syllabus and courses**: `syllabus_versions` → `syllabus_courses` and `syllabus_semester_views` →
  `course_offerings` per semester → `course_assignments` (teachers).
- **Routine and classes**: `routine_versions` (draft, published, superseded, discarded) → slots → dated
  `class_instances` (generated from the published routine, with teacher responses, cancellations and reminder
  state, logged in `class_instance_log`) and `exam_schedules`. Teachers' `private_bookings` are checked
  against their classes.
- **People**: `teachers` (only from the official directory, through `teacher_sync_changes` approved by the Admin),
  `students` (one session each, roll YYDDRR, `enrollments` in course offerings) and `users` linked to either.
- **Teaching records**: `attendance_dates` and `attendance_records` per class; `assessment_marks` holds the
  class-test marks (best-of, attendance marks, grade and position are computed, not stored); `resources` with
  `resource_file_history` and `resource_replies`.
- **Communication**: rooms and messages, notices, `notifications` with per-channel `notification_deliveries`,
  feedback.
- **Operations**: `audit_logs` (append-only, hash chain, triggers block UPDATE and DELETE), `backups`,
  `restore_history`, `scheduler_runs`, `job_failures`, `settings`.

Times are stored as ISO-8601 UTC. Academic dates (YYYY-MM-DD) and every "today" or "now" decision use Asia/Dhaka
(`core/time.js`). Records that several people may edit carry a `version` column. A save with an old version is
refused with `STALE_VERSION`, so changes are never overwritten silently.

## 5. Background jobs

Registered in `server/index.js`, run by `core/jobs.js` inside the server process. Each job records its last run in
`scheduler_runs`, so a job that was due while the server was down runs soon after start-up. Failures are stored in
`job_failures` and shown in **Monitoring**. `DISABLE_SCHEDULER=true` turns all jobs off (tests, demo).

| Job | Interval | What it does |
|---|---|---|
| `semester-lifecycle` | 60 s | Re-evaluates semester status from Asia/Dhaka dates; recovers missed runs. |
| `class-reminders` | 30 s | Sends class reminders to teachers (5 min before; repeats every 15 min until answered). |
| `notification-delivery` | 20 s | Delivers queued push and e-mail notifications with retries. |
| `class-instances` | 6 h | Keeps the dated classes in line with the published routine. |
| `teacher-sync` | Settings (default 24 h) | Checks the official website for CSE teacher changes; every change waits for Admin approval. |
| `backup` | Settings (default 24 h) | Creates an encrypted, verified backup and prunes old ones. |
| `backup-restore-test` | Settings (default 7 days) | Restores the newest backup into a temporary folder and checks it. |
| `cleanup` | 24 h | Removes expired sessions, old login attempts and temporary files. |

## 6. Live updates and notifications

- `GET /api/events` is a server-sent event stream for each signed-in browser tab. It carries new notifications,
  chat messages, class status, attendance and assessment changes, so open pages update without reloading. The
  proxy must not buffer this path (see [DEPLOYMENT.md](DEPLOYMENT.md)).
- `notify()` checks the recipients' roles and scope and applies each user's category and channel preferences. It
  removes duplicates with a dedupe key and stores the in-app notification. Push and e-mail deliveries are queued.
- Quiet hours delay ordinary push alerts. Critical alerts (for example a failed backup check or a failed teacher
  sync) are always delivered.
- Clearing a notification deletes only the notification, never the notice, class, exam or other record it refers to.

## 7. Files and documents

Uploads are checked for extension, file signature (magic bytes) and size (Settings → Uploads), optionally scanned
with ClamAV (`CLAMSCAN_PATH`) and stored under random names with a SHA-256 checksum. They are served only through
API endpoints that check access, with `Content-Disposition`, `nosniff` and `no-store` headers; there are no public
file URLs. Calendar and import files
are read on the server; an import shows a preview and saves nothing until it is confirmed.

## 8. Design decisions

- **SQLite in one process.** A department-sized system (hundreds of users, thousands of records a semester) does not
  need a database server. One process keeps installation, backup and restore simple. Limit: the server cannot be
  scaled out to several machines without moving to a client-server database.
- **No invented institutional rules.** Grading, attendance marks, roll format and routine days are settings with a
  source and a "needs confirmation" flag. Nothing is guessed when a document does not state it.
- **Teacher data only from the official website**, with an Admin approval step for every change.
- **Server-side authority.** The web app hides actions a user cannot take, but every rule is enforced again in the
  routes and services.
- **Generated reference docs** (`npm run docs`), so the API list, permissions, schema and module map match the code.
