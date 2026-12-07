# Staff guide (department office)

For the department office. Menu names are written in **bold** exactly as they appear in the portal.

**Staff can:** keep student information (add, edit, import, export, print), review students' correction
requests, prepare and publish the class and exam routines, publish notices, and view administrative reports.
Staff can also view sessions, calendars, the syllabus, courses, the teacher directory, attendance, assessment
and course resources.

**Staff cannot:** create login accounts or reset passwords (the Admin does), take attendance or enter marks, edit
teacher records (nobody can), or use the discussion rooms (**Messages**). See the
[permission matrix](../PERMISSIONS.md).

## 1. Your account

The Admin creates your account. At the first sign-in, replace the temporary password: at least 8 characters,
letters and digits, and not containing your username. If you forget it, **Send reset link** works when e-mail is
set up; otherwise ask the Admin.

## 2. Student information

**Students** lets you search by name, roll or registration number and filter by **Session**, **Year**,
**Semester**, **District** and **Status**.

- **Add student**: enter one student. Roll numbers follow the roll-number rule in Settings
  (YY + department code + serial).
- Open a student to see and edit the record. If someone else saved the same record meanwhile, your save is refused
  with a message, so that changes are never overwritten silently. Reload and try again.
- A student record can be deleted only if it was entered by mistake (no attendance and no marks). This cannot be
  undone.
- **Export / print**: choose the columns, a title, the orientation and the font size. Then download **CSV**,
  **Excel** or **PDF**, or open the **Print view**. The current search and filters are used. Every export is
  recorded in the audit trail.

### Print view

The print view has a toolbar with **Title**, **Paper** (A4 portrait or landscape), **Font size**, **Cell spacing**,
**Column widths** (in percent; leave a column empty for automatic width, or press **Automatic widths**) and
**Signatures**. Press **Print / save as PDF** and choose your printer or "Save as PDF". The class routine, exam
routine and attendance sheets have a similar print view.

## 3. Importing students

1. **Students → Import**. Choose the session and the file: Excel (`.xlsx`), CSV, PDF, Word (`.docx`/`.doc`) or an
   image (`.png`/`.jpg`) read by OCR. Open old `.xls` files in Excel and save them as `.xlsx` first.
2. Press **Read file**. The preview shows each row with its state. Rows with errors must be fixed or excluded,
   then checked again. Columns the portal does not use are listed and ignored.
3. A row matches an existing student only when the roll and the registration number agree. If the roll or the
   registration number already belongs to a different student, the row is an error; it is never matched or
   imported silently. Each row is marked **new**, **update** (an existing student whose details differ, when you
   choose to update existing records), already present, **error** or excluded. A new row without a roll number
   gets one from the roll-number rule.
4. Text read by OCR can contain mistakes: check every value against the original.
5. Import the checked rows, or press **Cancel import** to discard the preview (nothing is saved). Imports still in
   preview also appear in the Admin's Approval center.

## 4. Correction requests

Students can ask for a correction of their own record (field, correct value, reason or proof).
**Correction requests** lists them. Open one, compare it with the office records, then approve or reject it with
a note. Nothing changes until it is approved. The student is notified either way, and the change is recorded in
the audit trail.

## 5. Class routine and exam routine

- **Routine builder**: **Create draft** (optionally from a copy of an earlier routine), add the semesters it covers
  with **Semesters**, place the classes and **Save**. Clashes of the same teacher, room or semester are checked on
  save. **Publish** makes the routine visible to students and teachers; until then nobody else sees the draft.
  **Discard** retires a draft without touching the published routine. Removing a semester from a draft deletes its
  slots in that draft.
- **Exam routine**: add the theory and lab exams of each semester and publish them. Editing a published entry
  notifies students and teachers immediately. Two exams of one semester, or two exams in one room, cannot be at
  the same time.

## 6. Notice board

**Notice board** → new notice: title, category, audience (everyone; teachers; staff; one session's students and
teachers; one semester's students and teachers) and text. A notice is shown only to its audience, and its readers
are notified. **Remove** takes a notice off the board.

## 7. Reports

**Reports** shows administrative figures computed from recorded data. You can export them to PDF and Excel. Empty sections mean nothing was recorded yet; nothing is estimated.

## 8. Notifications and feedback

- **Notifications** lists your alerts. Clearing an alert removes it from the list only, never the record behind it.
- **Profile & alerts**: choose alert categories, quiet hours and push alerts for this device. Push works on the
  portal's HTTPS address in Chrome, Edge or Firefox.
- **Feedback** sends feedback, a request or a problem report to the Admin.
