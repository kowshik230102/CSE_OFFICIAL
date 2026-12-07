# Admin guide

For the department's system administrator. The Admin has every permission in the
[permission matrix](../PERMISSIONS.md) except the two teacher-only ones (private bookings and responding to class
reminders). Menu names below are written in **bold** exactly as they appear in the portal.

## 1. First sign-in

1. Whoever installs the server runs `npm run setup` once (see [DEPLOYMENT.md](../DEPLOYMENT.md)). It creates the
   database, loads the official master syllabus and creates the first Admin account (username `admin` unless
   another one is given). The temporary password is printed once and is never stored in plain text.
2. Sign in and choose a new password: at least 8 characters, letters and digits, and not containing the username.
3. Five wrong passwords lock an account for 15 minutes (both numbers are set in `.env`). The Admin is notified and
   can unlock it earlier in **Users**.

**Lost Admin password.** Another Admin resets it in **Users → Reset password**. If no Admin can sign in and e-mail
is not configured, the server operator runs `npm run reset-admin -- --username=admin` on the server. It prints a
new temporary password once; the reset is recorded in the audit trail.

## 2. Setting up a new installation

Do these steps in this order. Each one is recorded in the **Audit trail**.

| # | Where | What to do |
|---|---|---|
| 1 | **Settings** | Check every group marked "needs confirmation" against official department decisions (see section 9) and press **Save**. **Load defaults** only fills the form; nothing is saved until you press **Save**. |
| 2 | **Teacher sync** | Press **Check website now**. Approve or reject each proposed teacher. Only teachers listed under CSE on the official website are proposed; officers are never imported. **Update other departments** loads other departments' teacher lists; they are used only to choose teachers of non-CSE courses. |
| 3 | **Users** | Create accounts for Staff and Teachers. A teacher account is linked to an approved directory record. The temporary password is shown once: give it to the person privately. |
| 4 | **Syllabus** | Setup has already loaded the official master syllabus. Check it, and replace it only when a new syllabus is officially approved. |
| 5 | **Sessions & semesters** | Create each session (for example 2022-2023). Its 8 semesters (4 years × 2 terms) are created automatically. |
| 6 | Semester page → **Upload and extract** | Upload the academic calendar issued by the administration (PDF, DOCX or DOC), or enter official dates by hand. Then open the calendar, check every date against the file, **Save corrections** and **Confirm calendar** (or **Reject**). Dates the document does not state clearly are left empty, never guessed. |
| 7 | **Students → Import** | Upload the student list (XLSX, CSV, PDF, DOCX/DOC, or a PNG/JPG image read by OCR). Press **Read file** and check the preview: rows with errors must be fixed or excluded, and unknown students are never matched silently. Then import. **Cancel import** discards the preview. |
| 8 | **Students → Create accounts** | Filter the list by session, then create the missing student accounts. The username is the roll number. Temporary passwords are shown only once: use **Print** to make one slip per student. Each account takes about 0.1 s to prepare (about 10 seconds for 90 students); the portal keeps working for everyone meanwhile. |
| 9 | **Routine builder** | **Create draft**, add the semesters it covers (button **Semesters**), place the classes and **Save**. Clashes of the same teacher, room or semester are checked on save. Press **Publish** when it is final. Teachers placed in the published routine are assigned to those courses automatically. |
| 10 | Semester page → **Assign** | Assign teachers to courses that are not in the weekly routine. |
| 11 | **Exam routine** | Schedule the theory and lab exams of each semester, then publish them. Two exams of one semester, or two exams in one room, cannot be put at the same time. |

Semester status (Upcoming, Running, Completed) follows the confirmed dates automatically (Asia/Dhaka time). To hold
a semester in a status by hand, change its status mode on the semester page; choose **AUTO** to let the dates
decide again.

## 3. Approval center

**Approval center** lists everything that waits for an Admin decision. Nothing in it is applied until it is
reviewed:

- academic calendars waiting for review (with the number of extraction errors and warnings);
- teacher directory changes found on the official website (new, changed or removed teachers);
- student imports still in preview;
- students' correction requests (Staff can also review these).

## 4. Users

- **Create** an account for a Staff member or a Teacher. Student accounts are made from **Students → Create accounts**.
- **Reset password** issues a new temporary password and signs the user out everywhere.
- **Unlock** appears while an account is locked after failed sign-ins.
- **Suspend** signs the user out and blocks sign-in; the user's records are kept. You cannot suspend yourself,
  and at least one active Admin must remain.

## 5. Daily communication

- **Notice board**: publish a notice with a title, category, audience (everyone; teachers; staff; one session's
  students and teachers; one semester's students and teachers) and text. A notice is shown only to its audience.
  **Remove** takes it off the board; the removal is audited.
- **Messages**: session, semester and course rooms. As Admin you can remove any message; a "removed" placeholder
  stays. Messages are kept permanently. Staff do not have rooms.
- **Feedback inbox**: feedback, requests and problem reports from teachers, staff and students. Write a response
  (the sender is notified) and close the item when it is done.
- **Reports**: figures computed from recorded data, exportable to PDF and Excel. Empty sections mean no data was
  recorded; nothing is estimated, and teachers are not ranked.

## 6. Monitoring

**Monitoring** refreshes every 30 seconds and shows:

- **Background jobs**: last run and result of each scheduled job (semester status, class reminders, notification
  delivery, class generation, teacher sync, backups, restore tests, clean-up);
- **Unresolved failures**: mark a failure resolved after fixing its cause;
- **Semester automation**: status counts, semesters on manual status, recent status changes;
- **Notification delivery**: in-app, push and e-mail results. **Retry failed** queues failed deliveries again;
- **Data sync**: the last attendance and assessment changes and the last teacher-directory check;
- **Database & backups**: journal mode, migrations, whether backup encryption is configured, the backup schedule
  and the last restore test.

A failed teacher sync never changes existing records. The Admin gets a critical notification instead.

## 7. Audit trail

**Audit trail** records every change, sign-in, export, approval, backup and restore, with old and new values.
Use **Filter** and **Search**, then export the result. **Verify integrity** checks the hash chain that links the
records, so editing or deleting a record outside the application would be detected. Nobody can change or delete
an audit record through the application. Passwords, tokens and session secrets are never written to the trail.

## 8. Backup & recovery

**Backups** shows the backup status, the backup files and the restore history.

- Automatic backups of the database and uploaded files run every 24 hours. The newest 14 are kept, and a restore
  test runs every 7 days. Change these in **Settings → Backups**.
- Every backup is checked after it is made. A restore test unpacks the newest backup into a temporary copy and
  checks the database; live data is never touched.
- You can create a backup, verify one, download one (the download is audited) and restore one. To restore you must
  type `RESTORE`. A pre-restore backup of the current data is always made first, so a restore can be undone.
- Backups are encrypted only when `BACKUP_ENCRYPTION_KEY` is set on the server. Keep that key somewhere safe
  outside the server: an encrypted backup cannot be restored without it.

If the server itself cannot start (for example a damaged database), recovery is done on the server console. See
[DEPLOYMENT.md](../DEPLOYMENT.md#6-backup-and-recovery).

## 9. Settings the department must confirm

These defaults come from the provided documents. They are marked "needs confirmation" in **Settings** until the
department checks them:

- **Roll numbers**: the year part (YY) defaults to the second year of the session (2022-2023 → 23).
- **Class routine**: teaching days default to Saturday–Thursday; an older routine used Saturday–Wednesday.
- **Attendance marks**: the bands come from syllabus §8.6. Rounding of fractional percentages is not stated, so
  the default is no rounding.
- **Grading scale**: from syllabus §9.1. A grade computed from continuous assessment alone is only indicative.
- **Exam routine**: viva and project courses are left out until the department decides.
- **Academic calendars**: none were provided, so no real semester dates are set.

## 10. What nobody can do, including the Admin

- Create, edit or delete a teacher record. Teacher records change only when you approve a change found on the
  official website.
- Change or delete audit records.
- See teachers' private bookings.
- Confirm, delay or cancel a teacher's class. Only the assigned teacher answers class reminders.
- Show student names in the assessment table, which uses roll and registration numbers only.
