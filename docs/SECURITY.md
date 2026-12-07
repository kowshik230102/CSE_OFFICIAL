# Security

What the portal does to protect accounts and data, where it is implemented, and which automated test checks it.
Test names refer to `tests/unit/*.test.js` and `tests/integration/*.test.js`; results are in
[TEST-REPORT.md](TEST-REPORT.md). This is a description of the implemented controls, not an independent security
audit or penetration test (none was done).

## 1. Security checklist

| # | Control | Implementation | Checked by test |
|---|---|---|---|
| 1 | Passwords are stored only as bcrypt hashes (cost 11). | `core/auth.js` | security: "passwords are stored as bcrypt hashes" |
| 2 | Password policy: 8–128 characters, letters and digits, must not contain the username. | `core/auth.js` | security: "password policy" |
| 3 | Temporary passwords are random, shown once, and must be changed before anything else works. | `core/auth.js`, `services/users.js` | security: "temporary passwords satisfy the password policy…"; auth: "a temporary password must be changed before anything else" |
| 4 | Sessions: a random token in an httpOnly, SameSite=Lax cookie (Secure in production). Only its SHA-256 hash is stored. Sessions expire after 12 h. | `core/auth.js` | auth: "sign-in sets an httpOnly session cookie and a separate CSRF token" |
| 5 | Sign-out, suspension and password resets end the sessions on the server. | `core/auth.js`, `services/users.js` | auth: "signing out ends the session on the server", "suspending an account signs it out and blocks sign-in" |
| 6 | CSRF: double-submit token (`csrf` cookie + `x-csrf-token` header) on every change. | `core/auth.js` | auth: "changes are refused without the CSRF token" |
| 7 | Brute force: account lockout after 5 failures for 15 min (Admin notified). Failed sign-ins limited to 100 per network address (`LOGIN_IP_FAILURE_LIMIT`) and 10 per account name per 15 min. Successful sign-ins do not count, so many people behind one campus address can sign in. | `core/auth.js`, `routes/auth.js` | auth: "wrong passwords lock the account; attempted passwords are never logged"; ratelimit: all three tests |
| 8 | Password reset by e-mail: single-use link, valid 30 min, only its hash stored, never in the audit trail. The answer does not reveal whether an account exists. Limited to 10 requests per hour per IP, counted separately from sign-ins. | `services/users.js` | email: "a password-reset link is e-mailed and works only once"; ratelimit: "password-reset requests have their own limit…" |
| 9 | Console recovery of an Admin account is audited and gives only a temporary password. | `scripts/reset-admin.js` | recovery: "reset-admin gives a locked-out Admin a temporary password…" |
| 10 | Authorization on the server for every route (permission matrix), plus scope rules in the services. | `core/permissions.js`, `routes/*`, `services/access.js` | access: "each role reaches only its own functions" (direct API requests, including students and Staff trying to change marks, attendance, sessions, settings and calendar confirmation) and the other access tests |
| 11 | Nobody, including the Admin, can create, edit or delete teacher records. | no such endpoints exist | access: "nobody, including Admin, can create, edit or delete teacher information" |
| 12 | Students see only their own record, attendance and marks, and only their session's rooms and files. | `services/access.js` | access: "students see only their own record", "communication rooms are isolated by session and course" |
| 13 | Teachers change marks only for their own courses, and only while the semester is Running. | `services/assessment.js` | access: "teachers can change marks only in their own courses" |
| 14 | The assessment table shows roll and registration numbers, never names. | `services/assessment.js` | access: "the assessment table shows roll numbers, not student names" |
| 15 | Files: extension, file signature and size checks; optional ClamAV scan; random storage names; served only through the API after an access check, with `nosniff`, `Content-Disposition` and `no-store`. | `core/files.js` | access: "course files are served only to people with access, never from a public URL" |
| 16 | Security headers: Content-Security-Policy (scripts only from the portal, no plugins, no framing by other sites), HSTS in production, `Referrer-Policy: same-origin`. | `server/app.js` (helmet) | — (configuration) |
| 17 | Input validation on every route; error messages never show internal details. | `core/validate.js`, `core/errors.js` | covered indirectly by the integration tests |
| 18 | Audit trail: append-only, hash-chained, protected by database triggers. Secrets (passwords, tokens, hashes, keys) are redacted before writing. | `core/audit.js`, migration triggers | security: "audit entries never keep passwords, tokens or other secrets"; auth: "the audit trail is append-only and its hash chain verifies" (also: the API has no way to change or delete entries, not even for the Admin) |
| 19 | Backups: AES-256-GCM encryption, checksums, integrity check, restore test. Restore needs typed confirmation and makes a pre-restore copy. Downloads are audited and Admin-only. | `services/backup.js` | backup: all five tests; recovery: console restore tests |
| 20 | Private data stays private: teachers' bookings only for the owner; feedback only for the sender and the Admin. | services | access: "feedback is visible to its sender and the Admin only" |
| 21 | Students are told a class is happening only after the teacher confirms it. | `services/classes.js` | access: "students are told a class is confirmed only after the teacher confirms it" |
| 22 | Clearing a notification never deletes the record it points to. | `services/inbox.js` | access: "clearing a notification never deletes the notice it points to" |

## 2. Dependencies

`npm audit` on 7 December 2026, after upgrading `nodemailer` from 7 to 10.6.4 (which fixed a high-severity SMTP
command-injection advisory):

- **0 critical, 0 high, 7 moderate.** All 7 are in the dependency chain of `exceljs` 4.4.0 (Excel import and
  export): `uuid`, `glob`, `rimraf`, `archiver`, `archiver-utils`, `zip-stream` and `exceljs` itself.
- npm's only offered fix is to downgrade `exceljs` to 3.4.0, a breaking change, so it was not applied.
- Our assessment, not a formal audit: the advisories concern `uuid` v3/v5/v6 with a caller-supplied buffer and
  `glob` ignore patterns when the working directory contains braces. The portal writes workbooks in memory, so these
  code paths do not appear to be reachable from it. Re-check with `npm audit` whenever `exceljs` is updated.

Run `npm audit` before each deployment and after each upgrade.

## 3. Operating the server securely

See the go-live checklist in [DEPLOYMENT.md](DEPLOYMENT.md#8-before-going-live). The most important points:

- Serve only over HTTPS with `COOKIE_SECURE=true` and `TRUST_PROXY` set. Do not expose the Node port directly.
- Set `BACKUP_ENCRYPTION_KEY`. Keep `.env` readable only by the service account, with a copy stored off the server.
- Copy backups off the server. Use full-disk encryption on the server: the SQLite database file itself is not
  encrypted.
- Give each person their own account. Suspend accounts of people who leave; their records are kept.
- Check **Monitoring** and **Audit trail → Verify integrity** regularly.
- Change the MongoDB password found in plain text in the old routine project's `server/config.js`. This portal does
  not use MongoDB, but that password was exposed in the file.

## 4. Known limitations

- No two-factor sign-in.
- Rate limits and lockout counters for IPs are kept in memory, so they reset when the server restarts. Lockout of
  accounts is stored in the database and survives restarts.
- Rate limits work per network address. Where many people share one public address, one person making many failed
  sign-ins can block sign-in from that address for up to 15 minutes; raise `LOGIN_IP_FAILURE_LIMIT` if this
  happens. Behind a proxy `TRUST_PROXY` must be set, or every user appears to come from the proxy's address.
- Uploaded files are scanned for malware only when ClamAV is installed and `CLAMSCAN_PATH` is set.
- The database file is not encrypted at rest (use disk encryption).
- When AI calendar extraction is turned on, the text of an uploaded calendar is sent to the Claude API. It is off by
  default.
- Push alerts pass through the browser vendors' push services; their content is encrypted end to end by the Web
  Push protocol.
- No independent penetration test was done.

## 5. Reporting a problem

Report suspected security problems to the department's system administrator, not in a public channel. Use
**Feedback** in the portal only for non-sensitive reports.
