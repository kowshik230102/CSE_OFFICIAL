# Teacher guide

For teachers of the Department of CSE. Menu names are written in **bold** exactly as they appear in the portal.
The portal works in a phone browser too, and can be installed as an app (section 11).

## 1. Your account

- The Admin creates your account and links it to your record in the official teacher directory. Your name,
  designation and photo come from the university website. If something is wrong there, tell the Admin: the record
  changes only when the website changes and the Admin approves it. Nobody can edit it by hand.
- At the first sign-in, replace the temporary password: at least 8 characters, letters and digits, and not
  containing your username.
- Forgot your password? **Send reset link** on the sign-in page works when e-mail is set up on the server and your
  account has an e-mail address. Otherwise ask the Admin to reset it.

## 2. Dashboard

**Dashboard** shows today's classes and the **My courses** table. For each course it shows **Scheduled** (classes
in the published routine for this semester), **Held**, **Remaining** and **Days left** (days until the semester's
end date; "—" when the date is not set yet).

## 3. Classes and reminders

You get a reminder shortly before each class: 5 minutes before by default, repeated every 15 minutes until you
answer, start attendance, or the class time ends. Open **My classes** and choose one of these:

| Button | What happens |
|---|---|
| **On time** | The class is confirmed. Students see it as confirmed. |
| **Delay** | Enter the minutes late. Students are told immediately. |
| **Cancel** | Only this date is cancelled; the routine and the other dates stay as they are. A reason is optional and is shown to students. Students are told immediately. |
| **Restore** | Undo a cancellation. Students are told. |
| **Attendance** | Opens attendance for this class. Starting attendance also confirms the class. |

Students see a class as confirmed only after you confirm it or start attendance. They are never told that a class
is happening when you have not confirmed it.

To cancel several future dates at once, open the course (**My courses** → course → **Classes**), tick the dates
and press **Cancel selected**. You can tick only your own scheduled dates for which attendance has not started.
Opening a class from **My classes** also lists the course's other dates.

## 4. Attendance

1. Open the class (or the course's **Attendance** tab) and press **Start attendance**. This tells students that the
   class is being held.
2. Mark each roll **Present** or **Absent**. On a phone, tap a roll to change its mark.
   **Remaining present** marks everyone not yet marked as present.
3. If attendance was started on the wrong date, use **Delete date**. The change is recorded in the audit trail.

You can take attendance only for courses assigned to you, and only while the semester is Running. Afterwards it can
be viewed but not changed. The attendance marks use the bands in Settings (syllabus §8.6), which the department
must still confirm.

## 5. Regular assessment

Open the course's **Assessment** tab. With the current settings each course has 3 class tests of 10 marks. The best
2 count, and attendance marks (out of 10) are added, for a total of 30. The table shows the grade and the position.
It uses roll and registration numbers only, never student names.

- Type the marks and press **Save**. Students of the course are notified.
- Or use **Import from file** with an `.xlsx` or `.csv` file. Columns: **Roll** (required), **Registration**
  (optional, checked if present), **CT1**, **CT2**, **CT3**. An empty cell, `AB` or `-` means no mark. Press
  **Check file** first. Unknown rolls and mismatched registration numbers are shown as errors and are never
  imported. Then press **Import**.
- **Excel** and **PDF** export the table.

You can change marks only for courses assigned to you and only while the semester is Running.

## 6. Course resources

In the course's **Resources** tab, add a file (PDF, Office documents, images, text or ZIP; 25 MB at most by default)
with a title, category and description, or a text-only item (for example a short note with a web address in the
description). You can **Edit** it, replace the file (the old file stays in
the history), reorder with **Move up** and **Move down**, or **Delete** it (it is hidden from students and can be
restored). Students and teachers of the course can **Reply** under each resource. Files are served only to members
of the course, never through a public link.

Students can also contribute files. They wait under **Student contributions** (with the number waiting for
review) and are shown to the class only after you **Approve** them. **Reject** asks for a reason, which is sent to
the student.

## 7. Messages

**Messages** has the rooms of the sessions, semesters and courses you teach. Messages are kept permanently. You can
edit your own messages. The Admin can remove a message, and a "removed" placeholder stays.

## 8. Private bookings

**Private bookings** holds your own weekly commitments (meetings, other duties). Only you can see them, not even the
Admin. They are checked against your routine classes so that clashes are shown.

## 9. Department duties that teachers may be given

Teachers also have these rights, for work the department gives them:

- **Routine builder** and **Exam routine**: prepare drafts and publish them (see the [Admin guide](ADMIN.md), section 2).
- **Sessions & semesters**: create sessions and enter official semester dates.
- Upload an academic calendar and correct the extracted dates. Only the Admin can confirm it.
- **Students**: add, edit, import, export and print student information.
- Course information such as electives, weekly hours and notes.

## 10. Reports

**Reports** shows figures for the courses assigned to you, computed from recorded attendance and marks. Empty
sections mean nothing was recorded yet. Nothing is estimated, and teachers are not ranked.

## 11. Notifications and the app

- **Notifications** lists your alerts. Clearing an alert removes it from the list only; the class, notice or other
  record it points to is not changed.
- **Profile & alerts**: choose the categories you want, set quiet hours (ordinary push alerts wait until they end;
  critical alerts still arrive) and turn on push alerts for this device. E-mail alerts work when the server has
  e-mail configured.
- Push alerts and installing the portal as an app need the HTTPS address of the portal in Chrome, Edge or Firefox.
  On a phone use the browser menu, then **Install app** or **Add to Home screen**.

## 12. Feedback

**Feedback** sends feedback, a request or a problem report to the Admin. You are notified when the Admin responds.
