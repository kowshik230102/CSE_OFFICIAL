# Deployment, backup and recovery

How to install the portal on a server, keep it running, back it up, recover it and upgrade it. The examples use a
Linux server with nginx or Caddy; Windows Server works the same way with NSSM or pm2 as the service manager.

## 1. Requirements

- Node.js 20.11 or newer (tested with 24.20.0). No database server is needed.
- A domain name and an HTTPS certificate. Push alerts, installing the app and secure cookies need HTTPS.
- Disk space for the database, uploads and backups. Put backups on a second disk if possible.
- Outbound internet access from the server for:
  - `https://pust.ac.bd` (teacher directory sync);
  - your SMTP server (optional e-mail);
  - browser push services (optional push alerts);
  - the Claude API (optional calendar extraction).
- `better-sqlite3` ships prebuilt binaries for common platforms. On an unusual platform, `npm install` needs
  build tools (Python, a C++ compiler).

## 2. Install

```
npm ci
npm run build
cp .env.example .env          # Windows: copy .env.example .env
```

Edit `.env` (section 3), then:

```
npm run setup
npm start
```

`npm run setup` creates the database, loads the official master syllabus and creates the first Admin. It prints a
one-time temporary password, which must be changed at the first sign-in. Then follow the
[Admin guide](guides/ADMIN.md), section 2.

Trying it out first? `npm run seed:demo` and `npm run demo` start a separate copy with fictional demo data in
`storage-demo/`. Real data is never touched.

## 3. Configuration (`.env`)

The Default column shows the value in `.env.example`, or the built-in default for variables that are not listed
there. A variable left out of `.env` falls back to the built-in default; in particular `NODE_ENV` then becomes
`development` and `TRUST_PROXY` is off, so keep both lines.

| Variable | Default | Meaning |
|---|---|---|
| `NODE_ENV` | `production` | Keep `production` on a real server. |
| `PORT`, `HOST` | `5000`, `0.0.0.0` | Where the Node server listens. Behind a proxy on the same machine use `HOST=127.0.0.1`. |
| `APP_BASE_URL` | — | Public HTTPS address, used in e-mails and links. |
| `TRUST_PROXY` | `1` | Number of proxies in front of the server, so client IPs (rate limits, audit) and HTTPS detection are right. |
| `FORCE_HTTPS` | `false` | Redirect plain HTTP to HTTPS inside the app. Usually the proxy does this. |
| `COOKIE_SECURE` | `true` in production | Session cookies only over HTTPS. |
| `DATA_DIR` | `storage` | Database (`academic.sqlite`), `uploads/`, `tmp/`, generated push keys (`vapid.json`). |
| `BACKUP_DIR` | `DATA_DIR/backups` | Point it at a second disk. |
| `BACKUP_ENCRYPTION_KEY` | empty | **Required for encrypted backups.** A long random value. Without it, backups are stored unencrypted and the Admin is warned. |
| `SESSION_TTL_HOURS` | `12` | Sign-in session length. |
| `LOGIN_MAX_FAILURES`, `LOGIN_LOCK_MINUTES` | `5`, `15` | Account lockout. |
| `PASSWORD_HASH_COST` | `11` | bcrypt cost of stored passwords, about 0.1 s per password. Do not lower it. |
| `LOGIN_IP_FAILURE_LIMIT` | `100` | Failed sign-ins allowed from one network address per 15 minutes; successful sign-ins do not count. Many people can share one campus address, so keep it generous. |
| `SMTP_*` | empty | E-mail alerts and self-service password reset. |
| `VAPID_*` | generated | Web Push keys. Generated into `DATA_DIR/vapid.json` if empty. |
| `ANTHROPIC_API_KEY`, `AI_EXTRACTION_ENABLED`, `AI_MODEL` | off | Optional AI calendar extraction. Results still need review and Admin confirmation. |
| `CLAMSCAN_PATH` | empty | Path to `clamscan` for virus scanning of uploads. |
| `OCR_ENABLED` | `true` | OCR for image imports (needs the optional `tesseract.js` package). |
| `PDF_FONT_PATH` | empty | A Unicode TTF font (for example Noto Sans Bengali) for Bangla text in server-made PDFs. |
| `DISABLE_SCHEDULER`, `DISABLE_TEACHER_SYNC_NETWORK` | `false` | Development and testing switches. Keep them `false` in production. |

To generate a key for `BACKUP_ENCRYPTION_KEY`:

```
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Keep a copy of `.env` (it holds the backup key, the SMTP password and any push keys) somewhere safe **outside** the
server and outside the backup folder. A backup cannot be restored without the key that encrypted it.

## 4. HTTPS reverse proxy

The proxy terminates HTTPS and forwards to Node. Three rules matter:

- `/api/events` is a long-lived server-sent event stream: **turn off proxy buffering** for it, and do not compress
  it. The server sends a keep-alive comment every 25 seconds.
- Allow request bodies of about 30 MB, because uploads may be up to 25 MB by default.
- Compress the other responses (gzip or zstd). The Node server does not compress, and compression makes the web
  app's scripts several times smaller for phones on mobile data.

**Caddy** (gets certificates automatically):

```
portal.example.edu.bd {
    request_body {
        max_size 30MB
    }
    @compress not path /api/events
    encode @compress zstd gzip
    reverse_proxy 127.0.0.1:5000 {
        flush_interval -1
    }
}
```

**nginx**:

```
server {
    listen 80;
    server_name portal.example.edu.bd;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name portal.example.edu.bd;
    ssl_certificate     /etc/letsencrypt/live/portal.example.edu.bd/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/portal.example.edu.bd/privkey.pem;
    client_max_body_size 30m;
    gzip on;
    gzip_types text/css application/javascript text/javascript application/json application/manifest+json image/svg+xml;

    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;

    location /api/events {
        proxy_pass http://127.0.0.1:5000;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_buffering off;
        proxy_read_timeout 1h;
    }

    location / {
        proxy_pass http://127.0.0.1:5000;
    }
}
```

With the proxy on the same machine, set `HOST=127.0.0.1`, `TRUST_PROXY=1` and `COOKIE_SECURE=true` in `.env`.

## 5. Keep it running

**systemd** (Linux). Create `/etc/systemd/system/cse-portal.service`:

```
[Unit]
Description=PUST CSE Academic Portal
After=network.target

[Service]
Type=simple
User=cseportal
WorkingDirectory=/opt/cse-academic-portal
ExecStart=/usr/bin/node server/index.js
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Then run `sudo systemctl enable --now cse-portal`. Logs: `journalctl -u cse-portal`. Run the service as its own
user, and allow only that user to read `.env`, `DATA_DIR` and `BACKUP_DIR`.

**Windows**: install the service with NSSM (`nssm install CSEPortal`), with the path to `node.exe`, the argument
`server\index.js` and the project folder as the start-up directory. Or use pm2 (`pm2 start server/index.js --name
cse-portal`, then `pm2 save`).

**Health check**: `GET /api/health` answers `{"ok": true, "time": ...}` without signing in, so an uptime monitor can
use it. Inside the portal, **Monitoring** shows background jobs, failures, notification delivery and backups.

## 6. Backup and recovery

### What is backed up

Each backup file (`backup-<time>-<kind>.cseb`) holds a consistent copy of the database and, by default, all
uploaded files. It is compressed and, when `BACKUP_ENCRYPTION_KEY` is set, encrypted (AES-256-GCM). Every file
inside has a SHA-256 checksum. After a backup is made it is decrypted, every checksum is checked and the database
copy passes an SQLite integrity check.

**Not** in the backup: `.env` and `DATA_DIR/vapid.json`. Keep copies of them separately (section 3). If
`vapid.json` is lost, new push keys are generated, and users must turn push alerts on again.

### Schedule and retention

Default (Admin → **Settings → Backups**):

- a backup every 24 hours, keeping the newest 14;
- a restore test every 7 days;
- pre-restore backups are never pruned.

Recommended in addition:

1. Set `BACKUP_DIR` to a second disk.
2. Copy the backup folder to another machine or to off-site storage every day (for example with `rsync` or
   `robocopy`, or the university's backup system). Backups on the same disk do not survive a disk failure.
3. Keep the encryption key separate from the backup copies.
4. Once a term, restore a backup on a spare machine (section "Disaster recovery") to practise.

### Command line

```
npm run backup                      # create and verify a backup now (the server may be running)
npm run backup -- --list            # list backups with their status
npm run backup -- --verify=<ID>     # verify a backup again
npm run backup -- --test            # restore-test the newest backup into a temporary folder
```

### Restore with the server running (normal case)

Admin → **Backups** → choose a backup → **Restore**, and type `RESTORE` to confirm. The portal first makes a
pre-restore backup of the current data, then replaces the database and the uploaded files. The restore is recorded
in the restore history and the audit trail. To undo it, restore the pre-restore backup.

### Disaster recovery (the server cannot start, or a new server)

Use this when the database is damaged or lost, or when moving to a new machine:

1. **Stop the server** (`sudo systemctl stop cse-portal`). The restore command refuses to run while a portal
   server answers on the configured port.
2. On a new machine: install the same version of the portal (section 2, without `npm run setup`) and put the old
   `.env` back. The `BACKUP_ENCRYPTION_KEY` must be the one that made the backup.
3. Copy the backup file into `BACKUP_DIR` (or anywhere on the machine).
4. Run:
   ```
   npm run backup -- --restore=<backup file name or path> --confirm=RESTORE
   ```
   The backup is decrypted and checked **before** anything changes. Then the current database and uploads (if any)
   are moved, not deleted, into `DATA_DIR/pre-restore-<time>/`, and the backup's data takes their place.
5. Start the server. Sign in as Admin. Run **Audit trail → Verify integrity**, check **Backups → Restore history**,
   and check a few records you know.
6. Delete the `pre-restore-<time>` folder yourself once the restored data is confirmed.

Anything recorded after the backup was made is not in the restored data. Tell users which day the data is from.

### Locked out of every Admin account

On the server:

```
npm run reset-admin -- --username=<admin username>
```

It prints a new temporary password once, unlocks the account and signs out its sessions. The reset is recorded in
the audit trail. The password must be changed at the next sign-in. Other accounts are reset by an Admin in
**Users**.

## 7. Upgrading

1. Make a backup: `npm run backup`.
2. Stop the server.
3. Replace the program files with the new version. Keep `.env`, `DATA_DIR` and `BACKUP_DIR`.
4. `npm ci` and `npm run build`.
5. Start the server. New database migrations run automatically at start-up (recorded in `schema_migrations`).
6. Check **Monitoring**, and run `npm test` on a copy if you changed the code.

If the new version does not work, stop it, put the old program files back and restore the backup from step 1
(section 6).

## 8. Before going live

- [ ] HTTPS works, and plain HTTP redirects to HTTPS.
- [ ] `.env`: `NODE_ENV=production`, `COOKIE_SECURE=true`, `TRUST_PROXY` set, `BACKUP_ENCRYPTION_KEY` set and
      stored safely, `APP_BASE_URL` correct.
- [ ] The Node port is not reachable from outside (`HOST=127.0.0.1` or a firewall).
- [ ] `.env`, `DATA_DIR` and `BACKUP_DIR` are readable only by the service account.
- [ ] `BACKUP_DIR` is on a second disk and copied off the server daily.
- [ ] The first Admin password was changed. Each Admin has their own account.
- [ ] **Teacher sync** ran and the CSE teacher list was approved.
- [ ] The Settings items marked "needs confirmation" were checked by the department.
- [ ] A manual backup, a restore test and **Audit trail → Verify integrity** all succeed.
- [ ] E-mail and push alerts were tried on real devices, if they are used.
- [ ] The MongoDB password in the old project's `server/config.js` was changed, because that file contained it in
      plain text. This portal does not use MongoDB.
