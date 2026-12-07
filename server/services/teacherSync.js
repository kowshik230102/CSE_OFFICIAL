'use strict';
/**
 * Official teacher directory synchronisation (https://pust.ac.bd/academic/departments).
 *  - Only the CSE faculty list is imported ("Faculty Members" and "Faculty Members (Contractual)");
 *    the "Officers" section and anything without an official profile link is ignored.
 *  - Only official/office contact details are kept; personal phone numbers and e-mails are not stored.
 *  - Detected additions / modifications / removals become PENDING changes; the directory changes only
 *    after an Admin approves each change. Nobody can create or edit teacher information manually.
 *  - A failed sync never touches existing records; Admins are notified and the job retries later.
 */
const crypto = require('crypto');
const config = require('../config');
const time = require('../core/time');
const { db, all, get, run, insert } = require('../core/db');
const settings = require('../core/settings');
const audit = require('../core/audit');
const { notify, audience } = require('../core/notify');
const { badRequest, notFound, conflict, upstream } = require('../core/errors');

const FIELDS = ['name', 'designation', 'qualifications', 'research_areas', 'office_phone', 'email', 'publication_count', 'photo_url', 'profile_url'];
const LABELS = { name: 'Name', designation: 'Designation', qualifications: 'Qualifications', research_areas: 'Research areas', office_phone: 'Office phone',
  email: 'Office e-mail', publication_count: 'Publication count', photo_url: 'Photograph', profile_url: 'Official profile link' };

// ------------------------------------------------------------------ HTML helpers
const decode = s => String(s || '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
const strip = s => decode(String(s || '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const absolute = (u, base) => { try { return new URL(decode(u).trim(), base).toString(); } catch { return null; } };

/** Parse the department teacher-list page. Returns [{ official_profile_id, name, designation, ... }]. */
function parseTeacherList(html, baseUrl = 'https://pust.ac.bd/') {
  const officersAt = html.search(/>\s*(<i[^>]*>\s*<\/i>\s*)?Officers\s*<\/h2>/i);
  const scope = officersAt > 0 ? html.slice(0, officersAt) : html;
  const contractualAt = scope.search(/Faculty Members\s*\(Contractual\)\s*<\/h2>/i);
  const re = /<h4[^>]*>\s*<a\s+href="([^"]*dept_teachers_profile\/(\d+))"[^>]*>([\s\S]*?)<br\s*\/?>\s*<span>([\s\S]*?)<\/a>/gi;
  const cards = new Map(); let chairmanId = null;
  let m; let prevEnd = 0;
  while ((m = re.exec(scope))) {
    const chunk = scope.slice(prevEnd, m.index);
    prevEnd = re.lastIndex;
    const id = m[2];
    const name = strip(m[3]);
    let designation = strip(m[4]);
    if (!name) continue;
    if (/^chairman$/i.test(designation)) { chairmanId = id; continue; }
    if (contractualAt > 0 && m.index > contractualAt && !/contract/i.test(designation)) designation = `${designation} (Contractual)`;
    const office = chunk.match(/fa-envelope[^>]*>\s*<\/i>\s*([^\s<]+@[^\s<]+)\s*\(Office\)/i);
    const photo = chunk.match(/class="front"[\s\S]*?<img[^>]*src="([^"]+)"/i);
    const pubs = chunk.match(/Total Publications:[\s\S]*?<span[^>]*>\s*(\d+)\s*<\/span>/i);
    const qual = chunk.match(/Qualification:\s*<\/b>\s*<\/p>\s*<p[^>]*>([\s\S]*?)<\/p>/i);
    const research = chunk.match(/Research Area:\s*<\/b>\s*<\/p>\s*<p[^>]*>([\s\S]*?)<\/p>/i);
    if (!cards.has(id)) {
      cards.set(id, {
        official_profile_id: id, name, designation: designation || null,
        qualifications: qual ? strip(qual[1]).replace(/\.\.\.+$|…$/, '').trim() || null : null,
        research_areas: research ? strip(research[1]).replace(/\.\.\.+$|…$/, '').replace(/,\s*$/, '').trim() || null : null,
        office_phone: null, email: office ? office[1].toLowerCase() : null,
        publication_count: pubs ? Number(pubs[1]) : null, photo_url: photo ? absolute(photo[1], baseUrl) : null, profile_url: absolute(m[1], baseUrl),
        truncated: true,
      });
    }
  }
  if (chairmanId && cards.has(chairmanId)) {
    const c = cards.get(chairmanId);
    if (!/chairman/i.test(c.designation || '')) c.designation = `${c.designation || ''} (Chairman)`.trim();
  }
  return [...cards.values()];
}

/** Parse an official profile page (full qualifications, research interests, office contacts). */
function parseProfile(html) {
  const out = {};
  const name = html.match(/<h2[^>]*color:\s*#0fbcf9[^>]*>([\s\S]*?)<\/h2>/i);
  if (name) out.name = strip(name[1]);
  const qual = html.match(/<h4[^>]*color:\s*#0CAA01[^>]*>([\s\S]*?)<\/h4>/i);
  if (qual) out.qualifications = strip(qual[1]) || null;
  const desig = html.match(/<\/h4>\s*<p[^>]*font-size:\s*18px[^>]*>([\s\S]*?)<\/p>/i);
  if (desig) out.designation = strip(desig[1]) || null;
  const officeMail = html.match(/mailto:([^"'\s>]+)["'][^>]*>\s*[^<]*\(Office\)/i);
  if (officeMail) out.email = officeMail[1].toLowerCase();
  const officePhone = html.match(/href="tel:([^"]+)"[^>]*>\s*[^<]*\(Office\)/i);
  if (officePhone) out.office_phone = officePhone[1].trim();
  const pubs = html.match(/Total Publications:\s*(\d+)/i);
  if (pubs) out.publication_count = Number(pubs[1]);
  const ri = html.match(/id="Research_Interest"[\s\S]*?<ul>([\s\S]*?)<\/ul>/i);
  if (ri) {
    const items = (ri[1].match(/<li[\s\S]*?<\/li>/gi) || []).map(strip).filter(Boolean);
    if (items.length) out.research_areas = items.join('; ');
  }
  return out;
}

/** Parse the departments page: [{ code: 'D01', name }]. */
function parseDepartments(html) {
  const re = /dept_teachers\/(D\d{2})"\s*>\s*([^<]{2,120})<\/a>/gi;
  const out = new Map(); let m;
  while ((m = re.exec(html))) { const name = strip(m[2]); if (name && !out.has(m[1])) out.set(m[1], { code: m[1], name }); }
  return [...out.values()];
}

// ------------------------------------------------------------------ network
async function defaultFetcher(url) {
  if (config.DISABLE_TEACHER_SYNC_NETWORK) throw new Error('Network access for teacher sync is disabled on this server (DISABLE_TEACHER_SYNC_NETWORK).');
  const res = await fetch(url, { headers: { 'User-Agent': 'PUST-CSE-Academic-Portal/1.0 (directory sync)', Accept: 'text/html' }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} while fetching ${url}`);
  return res.text();
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

function normalized(t) {
  const o = {};
  for (const f of FIELDS) o[f] = t[f] === undefined || t[f] === '' ? null : t[f];
  return o;
}
const hashOf = t => crypto.createHash('sha256').update(JSON.stringify(normalized(t))).digest('hex');

// ------------------------------------------------------------------ sync
async function runSync({ user = null, fetcher = defaultFetcher } = {}) {
  const cfg = settings.get('teacherSync');
  const listUrl = cfg.teacherListUrl.replace('{code}', cfg.departmentCode);
  const runId = crypto.randomUUID();
  insert('teacher_sync_runs', { id: runId, source_url: listUrl, status: 'RUNNING', started_at: time.iso(), triggered_by: user ? user.id : null });
  try {
    const html = await fetcher(listUrl);
    const fetched = parseTeacherList(html, listUrl);
    if (!fetched.length) throw new Error('No teacher profiles were found on the official page. The page layout may have changed; existing records were kept.');
    const warnings = [];
    if (cfg.fetchProfiles) {
      for (const t of fetched) {
        try {
          const p = parseProfile(await fetcher(cfg.profileUrl.replace('{id}', t.official_profile_id)));
          for (const [k, v] of Object.entries(p)) if (v !== null && v !== undefined && v !== '' && k !== 'designation') t[k] = v;
          if (p.designation && !t.designation) t.designation = p.designation;
          t.truncated = false;
        } catch (e) { warnings.push(`${t.name}: profile page could not be read (${e.message}); list-page values used.`); }
        if (fetcher === defaultFetcher) await sleep(300);
      }
    }
    const counts = detectChanges(runId, fetched);
    run(`UPDATE teacher_sync_runs SET status = 'SUCCESS', finished_at = ?, fetched_count = ?, added_count = ?, modified_count = ?, removed_count = ?, error = ? WHERE id = ?`,
      time.iso(), fetched.length, counts.ADDED, counts.MODIFIED, counts.REMOVED, warnings.length ? warnings.join('\n').slice(0, 4000) : null, runId);
    const total = counts.ADDED + counts.MODIFIED + counts.REMOVED;
    if (total) {
      notify(audience.admins(), { category: 'SYSTEM', title: 'Teacher directory changes need review', body: `${counts.ADDED} new, ${counts.MODIFIED} modified, ${counts.REMOVED} removed profile(s) detected on the official website.`,
        link: '/admin/approvals', dedupeKey: `tsync:${runId}` });
    }
    audit.record({ actor: user, system: !user, module: 'Teacher Directory', action: 'SYNC', recordType: 'teacher_sync_run', recordId: runId,
      summary: `Website sync: ${fetched.length} profiles read; ${total} change(s) waiting for approval`, after: counts });
    return { runId, status: 'SUCCESS', fetched: fetched.length, ...counts, warnings };
  } catch (e) {
    run("UPDATE teacher_sync_runs SET status = 'FAILED', finished_at = ?, error = ? WHERE id = ?", time.iso(), String(e.message || e).slice(0, 2000), runId);
    notify(audience.admins(), { category: 'SYSTEM', priority: 'CRITICAL', title: 'Teacher directory sync failed', body: `${e.message}. Existing teacher records were kept; the sync will retry automatically.`,
      link: '/admin/monitoring', dedupeKey: `tsyncfail:${time.iso().slice(0, 13)}` });
    audit.record({ actor: user, system: !user, module: 'Teacher Directory', action: 'SYNC_FAILED', recordType: 'teacher_sync_run', recordId: runId, summary: `Website sync failed: ${e.message}` });
    const err = upstream(`Teacher directory sync failed: ${e.message}`); err.runId = runId;
    throw err;
  }
}

/** Compare fetched profiles with the directory and record PENDING changes. */
function detectChanges(runId, fetched) {
  const counts = { ADDED: 0, MODIFIED: 0, REMOVED: 0 };
  const nowIso = time.iso();
  const current = new Map(all('SELECT * FROM teachers').map(t => [t.official_profile_id, t]));
  const seen = new Set();
  const propose = (pid, type, before, after, changed) => {
    const afterJson = after ? JSON.stringify(normalized(after)) : null;
    const same = get(`SELECT id, status FROM teacher_sync_changes WHERE official_profile_id = ? AND change_type = ? AND IFNULL(after_json, '') = IFNULL(?, '')
                      AND status IN ('PENDING', 'REJECTED') ORDER BY created_at DESC LIMIT 1`, pid, type, afterJson);
    if (same) return; // already waiting, or the Admin already rejected exactly this change
    run("UPDATE teacher_sync_changes SET status = 'SUPERSEDED' WHERE official_profile_id = ? AND status = 'PENDING'", pid);
    insert('teacher_sync_changes', { id: crypto.randomUUID(), run_id: runId, official_profile_id: pid, change_type: type,
      before_json: before ? JSON.stringify(normalized(before)) : null, after_json: afterJson, changed_fields: changed ? changed.join(',') : null, status: 'PENDING', created_at: nowIso });
    counts[type]++;
  };
  db().transaction(() => {
    for (const t of fetched) {
      seen.add(t.official_profile_id);
      const cur = current.get(t.official_profile_id);
      if (!cur || !cur.is_active) { propose(t.official_profile_id, 'ADDED', cur && !cur.is_active ? cur : null, t); continue; }
      if (cur.source_hash !== hashOf(t)) {
        const changed = FIELDS.filter(f => JSON.stringify(cur[f] ?? null) !== JSON.stringify(t[f] ?? null));
        if (changed.length) propose(t.official_profile_id, 'MODIFIED', cur, t, changed);
      } else {
        // Website still matches: any stale pending change for this profile is superseded.
        run("UPDATE teacher_sync_changes SET status = 'SUPERSEDED' WHERE official_profile_id = ? AND status = 'PENDING'", t.official_profile_id);
      }
    }
    for (const [pid, cur] of current) if (cur.is_active && !seen.has(pid)) propose(pid, 'REMOVED', cur, null);
    run('UPDATE teachers SET last_synced_at = ? WHERE official_profile_id IN (' + ([...seen].map(() => '?').join(',') || "''") + ')', nowIso, ...seen);
  })();
  return counts;
}

function listChanges({ status = 'PENDING' } = {}) {
  return all(`SELECT c.*, r.started_at AS run_started_at, u.display_name AS reviewed_by_name FROM teacher_sync_changes c JOIN teacher_sync_runs r ON r.id = c.run_id
              LEFT JOIN users u ON u.id = c.reviewed_by ${status ? 'WHERE c.status = ?' : ''} ORDER BY c.created_at DESC LIMIT 500`, ...(status ? [status] : []))
    .map(c => ({ ...c, before: c.before_json ? JSON.parse(c.before_json) : null, after: c.after_json ? JSON.parse(c.after_json) : null,
      changed: c.changed_fields ? c.changed_fields.split(',').map(f => ({ field: f, label: LABELS[f] || f })) : [] }));
}

function review(changeId, { approve, note }, user) {
  const c = get('SELECT * FROM teacher_sync_changes WHERE id = ?', changeId);
  if (!c) throw notFound('Change');
  if (c.status !== 'PENDING') throw conflict('This change has already been reviewed or superseded.');
  const nowIso = time.iso();
  const after = c.after_json ? JSON.parse(c.after_json) : null;
  const before = c.before_json ? JSON.parse(c.before_json) : null;
  const dept = get("SELECT id FROM departments WHERE code = 'CSE'");
  db().transaction(() => {
    if (approve) {
      const cur = get('SELECT * FROM teachers WHERE official_profile_id = ?', c.official_profile_id);
      if (c.change_type === 'REMOVED') {
        if (cur) run('UPDATE teachers SET is_active = 0, approved_by = ?, approved_at = ?, updated_at = ? WHERE id = ?', user.id, nowIso, nowIso, cur.id);
      } else if (cur) {
        run(`UPDATE teachers SET ${FIELDS.map(f => `${f} = @${f}`).join(', ')}, is_active = 1, source_hash = @hash, last_synced_at = @now, approved_by = @user, approved_at = @now, updated_at = @now WHERE id = @id`,
          { ...normalized(after), hash: hashOf(after), now: nowIso, user: user.id, id: cur.id });
      } else {
        insert('teachers', { id: crypto.randomUUID(), department_id: dept.id, official_profile_id: c.official_profile_id, ...normalized(after), is_active: 1,
          source_hash: hashOf(after), last_synced_at: nowIso, approved_by: user.id, approved_at: nowIso, created_at: nowIso, updated_at: nowIso });
      }
    }
    run('UPDATE teacher_sync_changes SET status = ?, reviewed_by = ?, reviewed_at = ?, review_note = ? WHERE id = ?', approve ? 'APPROVED' : 'REJECTED', user.id, nowIso, note || null, changeId);
  })();
  const label = (after || before || {}).name || c.official_profile_id;
  audit.record({ actor: user, module: 'Teacher Directory', action: approve ? `APPROVE_${c.change_type}` : `REJECT_${c.change_type}`, recordType: 'teacher',
    recordId: c.official_profile_id, recordLabel: label, summary: `${approve ? 'Approved' : 'Rejected'} website change (${c.change_type.toLowerCase()}) for ${label}${note ? ` — ${note}` : ''}`,
    before, after });
  return get('SELECT * FROM teacher_sync_changes WHERE id = ?', changeId);
}

function reviewMany(ids, decision, user) {
  const results = [];
  for (const id of ids) {
    try { review(id, decision, user); results.push({ id, ok: true }); } catch (e) { results.push({ id, ok: false, error: e.message }); }
  }
  return results;
}

function directory({ includeInactive = false } = {}) {
  return all(`SELECT t.*, (SELECT short_code FROM teacher_codes WHERE teacher_key = 'T:' || t.id) AS short_code,
              (SELECT u.id FROM users u WHERE u.teacher_id = t.id) AS user_id FROM teachers t ${includeInactive ? '' : 'WHERE t.is_active = 1'}
              ORDER BY t.is_active DESC, CASE WHEN t.designation LIKE '%Chairman%' THEN 0 WHEN t.designation LIKE 'Professor%' THEN 1 WHEN t.designation LIKE 'Associate%' THEN 2
              WHEN t.designation LIKE 'Assistant%' THEN 3 WHEN t.designation LIKE 'Lecturer%' THEN 4 ELSE 5 END, t.name`);
}

function teacher(id) {
  const t = get('SELECT * FROM teachers WHERE id = ?', id);
  if (!t) throw notFound('Teacher');
  return t;
}

function runs(limit = 20) {
  return all('SELECT r.*, u.display_name AS triggered_by_name FROM teacher_sync_runs r LEFT JOIN users u ON u.id = r.triggered_by ORDER BY r.started_at DESC LIMIT ?', limit);
}

// ------------------------------------------------------------------ other departments (read-only mirror for non-department classes)
async function syncExternal({ user = null, fetcher = defaultFetcher } = {}) {
  const cfg = settings.get('teacherSync');
  let depts;
  try { depts = parseDepartments(await fetcher(cfg.departmentsUrl)).filter(d => d.code !== cfg.departmentCode); } catch (e) {
    throw upstream(`The official departments page could not be read: ${e.message}`);
  }
  if (!depts.length) throw upstream('No departments were found on the official departments page.');
  const nowIso = time.iso(); let teachers = 0; const failed = [];
  for (const d of depts) {
    let list;
    try { list = parseTeacherList(await fetcher(cfg.teacherListUrl.replace('{code}', d.code)), cfg.departmentsUrl); } catch (e) { failed.push(`${d.name}: ${e.message}`); continue; }
    if (fetcher === defaultFetcher) await sleep(300);
    db().transaction(() => {
      run('INSERT INTO external_departments (code, name, synced_at) VALUES (?, ?, ?) ON CONFLICT(code) DO UPDATE SET name = excluded.name, synced_at = excluded.synced_at', d.code, d.name, nowIso);
      const ids = new Set();
      for (const t of list) {
        ids.add(t.official_profile_id);
        run(`INSERT INTO external_teachers (id, dept_code, official_profile_id, name, designation, is_active, synced_at) VALUES (?, ?, ?, ?, ?, 1, ?)
             ON CONFLICT(official_profile_id) DO UPDATE SET dept_code = excluded.dept_code, name = excluded.name, designation = excluded.designation, is_active = 1, synced_at = excluded.synced_at`,
        crypto.randomUUID(), d.code, t.official_profile_id, t.name, t.designation, nowIso);
        teachers++;
      }
      if (list.length) {
        for (const x of all('SELECT id, official_profile_id FROM external_teachers WHERE dept_code = ? AND is_active = 1', d.code)) {
          if (!ids.has(x.official_profile_id)) run('UPDATE external_teachers SET is_active = 0, synced_at = ? WHERE id = ?', nowIso, x.id);
        }
      }
    })();
  }
  audit.record({ actor: user, system: !user, module: 'Teacher Directory', action: 'SYNC_EXTERNAL', summary: `Synced other departments' teacher lists: ${depts.length} departments, ${teachers} teachers${failed.length ? `, ${failed.length} failed` : ''}` });
  return { departments: depts.length, teachers, failed };
}

function externalDepartments() {
  return all(`SELECT d.*, (SELECT COUNT(*) FROM external_teachers x WHERE x.dept_code = d.code AND x.is_active = 1) AS teacher_count FROM external_departments d ORDER BY d.name`);
}
function externalTeachers(deptCode) {
  return all('SELECT * FROM external_teachers WHERE dept_code = ? AND is_active = 1 ORDER BY name', deptCode);
}

module.exports = {
  FIELDS, LABELS, parseTeacherList, parseProfile, parseDepartments, runSync, detectChanges, listChanges, review, reviewMany, directory, teacher, runs,
  syncExternal, externalDepartments, externalTeachers, hashOf,
};
