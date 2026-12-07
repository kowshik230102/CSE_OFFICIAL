import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Plus, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { api, download, fmtBytes, fmtDateTime, labelOf, qs, ROLE_LABELS, timeAgo } from '../lib.js';
import { Async, Badge, Button, Card, Empty, Field, KV, Modal, Notice, Page, Pagination, Stat, StatusBadge, Table, Tabs, useAction, useAsync, useDialog, useForm, useSubmit } from '../ui.jsx';

// ------------------------------------------------------------------ approval center
export function Approvals() {
  const state = useAsync(() => api.get('/api/approvals'), []);
  return (
    <Page title="Approval center" subtitle="Everything that waits for an Admin decision. Nothing here is applied until it is reviewed.">
      <Async state={state}>
        {a => (
          <div className="stack">
            <Card title={`Academic calendars (${a.calendars.length})`}>
              {a.calendars.length ? (
                <ul className="list">{a.calendars.map(c => (
                  <li key={c.id} className="row-between">
                    <div><Link to={`/calendar/${c.id}`}><b>{c.session_name} · {c.semester_name}</b></Link> <span className="small muted">version {c.version_no} · {labelOf(c.extraction_method)} · uploaded by {c.uploaded_by_name || '—'} {timeAgo(c.uploaded_at)}</span></div>
                    <div className="row">{c.errors > 0 && <Badge tone="red">{c.errors} error(s)</Badge>}{c.warnings > 0 && <Badge tone="amber">{c.warnings} warning(s)</Badge>}<Link className="btn btn-sm btn-primary" to={`/calendar/${c.id}`}>Review</Link></div>
                  </li>
                ))}</ul>
              ) : <Empty>No calendar waits for confirmation.</Empty>}
            </Card>
            <Card title={`Teacher directory changes (${a.teacherSync.length})`} actions={a.teacherSync.length > 0 && <Link className="btn btn-sm btn-primary" to="/admin/teachers">Review all</Link>}>
              {a.teacherSync.length ? (
                <ul className="list">{a.teacherSync.map(c => <li key={c.id} className="row-between"><span><b>{c.name}</b> <Badge tone={c.change_type === 'ADDED' ? 'green' : c.change_type === 'REMOVED' ? 'red' : 'amber'}>{labelOf(c.change_type)}</Badge></span><span className="small muted">{timeAgo(c.created_at)}</span></li>)}</ul>
              ) : <Empty>No teacher change waits for approval.</Empty>}
            </Card>
            <Card title={`Student imports in preview (${a.studentImports.length})`}>
              {a.studentImports.length ? (
                <ul className="list">{a.studentImports.map(i => (
                  <li key={i.id} className="row-between">
                    <div><b>{i.session_name}</b> · {i.original_name || labelOf(i.source_type)} <span className="small muted">by {i.created_by_name || '—'} {timeAgo(i.created_at)}</span>
                      {i.summary && <div className="row small mt-s"><Badge tone="green">{i.summary.new ?? 0} new</Badge><Badge tone="red">{i.summary.errors ?? 0} errors</Badge></div>}</div>
                    <Link className="btn btn-sm btn-primary" to={`/students/import/${i.id}`}>Open</Link>
                  </li>
                ))}</ul>
              ) : <Empty>No import is waiting.</Empty>}
            </Card>
            <Card title={`Student correction requests (${a.corrections.length})`} actions={a.corrections.length > 0 && <Link className="btn btn-sm btn-primary" to="/students/corrections">Review</Link>}>
              {a.corrections.length ? (
                <Table dense rows={a.corrections} columns={[
                  { key: 'roll_no', label: 'Roll' }, { key: 'session_name', label: 'Session' }, { key: 'field', label: 'Field', render: c => labelOf(c.field) },
                  { key: 'change', label: 'Requested change', render: c => <span className="small">{c.current_value || '—'} → <b>{c.requested_value}</b></span> },
                  { key: 'created_at', label: 'Sent', render: c => timeAgo(c.created_at) },
                ]} />
              ) : <Empty>No correction request is waiting.</Empty>}
            </Card>
          </div>
        )}
      </Async>
    </Page>
  );
}

// ------------------------------------------------------------------ users
export function Users() {
  const { user: me } = useAuth();
  const [f, setF] = useState({ role: '', status: '', q: '' });
  const [query, setQuery] = useState(f);
  const state = useAsync(() => api.get(`/api/users${qs(query)}`), [query.role, query.status, query.q]);
  const [tab, setTab] = useState('accounts');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const [secret, setSecret] = useState(null);
  const [run] = useAction();
  const dialog = useDialog();
  const act = async (fn, msg) => { const r = await run(fn, msg); if (r) state.reload(); return r; };
  const reset = async u => {
    if (!(await dialog({ title: `Reset the password of ${u.username}?`, message: 'A new temporary password is created. The user must change it at the next sign-in, and their other sessions are signed out.', confirmLabel: 'Reset password' }))) return;
    const r = await act(() => api.post(`/api/users/${u.id}/reset-password`, {}));
    if (r) setSecret({ username: u.username, password: r.temporaryPassword });
  };
  const setStatus = async (u, status) => {
    if (status === 'SUSPENDED' && !(await dialog({ title: `Suspend ${u.username}?`, message: 'The user is signed out and cannot sign in until re-activated. Their records are kept.', danger: true, confirmLabel: 'Suspend' }))) return;
    act(() => api.post(`/api/users/${u.id}/status`, { status }), status === 'SUSPENDED' ? 'Account suspended.' : 'Account re-activated.');
  };
  return (
    <Page title="User accounts" subtitle="Accounts for Admin, Staff, Teachers (linked to the official directory) and Students (linked to their record)."
      actions={<Button icon={Plus} onClick={() => setCreating(true)}>New account</Button>}>
      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'accounts', label: 'Accounts' }, { key: 'logins', label: 'Sign-in history' }]} />
      {tab === 'logins' ? <LoginHistory /> : (
        <>
          <form className="filters" onSubmit={e => { e.preventDefault(); setQuery(f); }}>
            <Field label="Role"><select value={f.role} onChange={e => { const x = { ...f, role: e.target.value }; setF(x); setQuery(x); }}><option value="">All</option>{Object.entries(ROLE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
            <Field label="Status"><select value={f.status} onChange={e => { const x = { ...f, status: e.target.value }; setF(x); setQuery(x); }}><option value="">All</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option></select></Field>
            <Field label="Search"><input value={f.q} onChange={e => setF({ ...f, q: e.target.value })} placeholder="Name, username or e-mail" /></Field>
            <Button type="submit" variant="secondary" style={{ alignSelf: 'flex-end' }}>Search</Button>
          </form>
          <Card pad={false}>
            <Async state={state}>
              {rows => (
                <Table dense rows={rows} empty="No account matches." columns={[
                  { key: 'display_name', label: 'Name', render: u => <><b>{u.display_name}</b>{u.designation && <div className="small muted">{u.designation}</div>}</> },
                  { key: 'username', label: 'Username', className: 'mono' },
                  { key: 'role', label: 'Role', render: u => ROLE_LABELS[u.role] || u.role },
                  { key: 'status', label: 'Status', render: u => <>{<StatusBadge status={u.status} />}{u.locked_until && new Date(u.locked_until) > new Date() && <Badge tone="red">Locked</Badge>}{u.must_change_password ? <Badge tone="amber">Temp. password</Badge> : null}</> },
                  { key: 'last_login_at', label: 'Last sign-in', render: u => (u.last_login_at ? timeAgo(u.last_login_at) : 'Never') },
                  { key: 'act', label: '', nowrap: true, render: u => (
                    <div className="row" style={{ gap: '.3rem' }}>
                      <Button size="sm" variant="ghost" onClick={() => setEditing(u)}>Edit</Button>
                      <Button size="sm" variant="ghost" onClick={() => reset(u)}>Reset password</Button>
                      {u.locked_until && new Date(u.locked_until) > new Date() && <Button size="sm" variant="ghost" onClick={() => act(() => api.post(`/api/users/${u.id}/unlock`, {}), 'Account unlocked.')}>Unlock</Button>}
                      {u.id !== me.id && (u.status === 'ACTIVE'
                        ? <Button size="sm" variant="ghost" onClick={() => setStatus(u, 'SUSPENDED')}>Suspend</Button>
                        : <Button size="sm" variant="ghost" onClick={() => setStatus(u, 'ACTIVE')}>Activate</Button>)}
                    </div>
                  ) },
                ]} />
              )}
            </Async>
          </Card>
        </>
      )}
      {creating && <CreateAccount onClose={() => setCreating(false)} onCreated={r => { setCreating(false); state.reload(); setSecret({ username: r.user.username, password: r.temporaryPassword }); }} />}
      {editing && <EditAccount u={editing} me={me} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); state.reload(); }} />}
      {secret && (
        <Modal title="Temporary password" small onClose={() => setSecret(null)} footer={<Button onClick={() => setSecret(null)}>Done</Button>}>
          <Notice tone="warning">Shown only once. Give it to the user privately; they must change it at the first sign-in.</Notice>
          <KV items={[['Username', <span className="mono">{secret.username}</span>], ['Temporary password', <span className="mono">{secret.password}</span>]]} />
        </Modal>
      )}
    </Page>
  );
}

function CreateAccount({ onClose, onCreated }) {
  const candidates = useAsync(() => api.get('/api/users/teacher-candidates'), []);
  const form = useForm({ role: 'STAFF', display_name: '', username: '', email: '', phone: '', teacher_id: '', student_id: '' });
  const [submit, busy] = useSubmit(form);
  const [roll, setRoll] = useState('');
  const [found, setFound] = useState(null);
  const v = form.values;
  const lookup = async () => {
    try {
      const r = await api.get(`/api/students${qs({ q: roll.trim(), pageSize: 10 })}`);
      const s = r.rows.find(x => x.roll_no === roll.trim());
      setFound(s || false);
      form.set('student_id', s ? s.id : '');
    } catch { setFound(false); }
  };
  const save = async () => {
    const r = await submit(() => api.post('/api/users', v));
    if (r) onCreated(r);
  };
  return (
    <Modal title="New account" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={busy} onClick={save}>Create</Button></>}>
      <Field label="Role"><select {...form.bind('role')}>{Object.entries(ROLE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
      {v.role === 'TEACHER' && (
        <Field label="Teacher (official directory)" error={form.errors.teacher_id} className="mt-s" hint="Only approved directory teachers without an account are listed.">
          <select {...form.bind('teacher_id')}><option value="">Choose…</option>{(candidates.data || []).map(t => <option key={t.id} value={t.id}>{t.name} — {t.designation}</option>)}</select>
        </Field>
      )}
      {v.role === 'STUDENT' && (
        <div className="mt-s">
          <div className="row" style={{ alignItems: 'flex-end' }}>
            <Field label="Roll number" error={form.errors.student_id}><input value={roll} onChange={e => { setRoll(e.target.value); setFound(null); }} /></Field>
            <Button variant="secondary" onClick={lookup} disabled={!roll.trim()}>Find</Button>
          </div>
          {found && <p className="small">Student: <b>{found.name}</b> ({found.session_name})</p>}
          {found === false && <p className="small field-error">No student with this roll number.</p>}
          <p className="small muted">To create accounts for a whole session at once, use “Create accounts” on the Students page.</p>
        </div>
      )}
      {['ADMIN', 'STAFF'].includes(v.role) && (
        <div className="form-grid mt-s">
          <Field label="Name" error={form.errors.display_name}><input {...form.bind('display_name')} /></Field>
          <Field label="Username" error={form.errors.username} hint="Leave empty to use the e-mail address."><input {...form.bind('username')} autoComplete="off" /></Field>
          <Field label="E-mail" error={form.errors.email}><input type="email" {...form.bind('email')} /></Field>
          <Field label="Phone"><input {...form.bind('phone')} /></Field>
        </div>
      )}
      {v.role === 'TEACHER' && <Field label="Sign-in e-mail (optional)" className="mt-s" hint="Defaults to the office e-mail from the directory." error={form.errors.email}><input type="email" {...form.bind('email')} /></Field>}
    </Modal>
  );
}

function EditAccount({ u, me, onClose, onSaved }) {
  const form = useForm({ display_name: u.display_name, email: u.email || '', phone: u.phone || '', role: u.role });
  const [submit, busy] = useSubmit(form);
  const linked = !!(u.teacher_id || u.student_id);
  const save = async () => {
    const body = { email: form.values.email, phone: form.values.phone };
    if (!linked) body.display_name = form.values.display_name;
    if (['ADMIN', 'STAFF'].includes(u.role) && u.id !== me.id) body.role = form.values.role;
    const r = await submit(() => api.patch(`/api/users/${u.id}`, body), 'Account updated.');
    if (r) onSaved();
  };
  return (
    <Modal title={`Edit ${u.username}`} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={busy} onClick={save}>Save</Button></>}>
      <div className="form-grid">
        <Field label="Name" hint={linked ? 'Comes from the linked teacher/student record.' : undefined}><input {...form.bind('display_name')} disabled={linked} /></Field>
        {['ADMIN', 'STAFF'].includes(u.role) && u.id !== me.id && <Field label="Role"><select {...form.bind('role')}><option value="ADMIN">Admin</option><option value="STAFF">Staff</option></select></Field>}
        <Field label="E-mail" error={form.errors.email}><input type="email" {...form.bind('email')} /></Field>
        <Field label="Phone"><input {...form.bind('phone')} /></Field>
      </div>
    </Modal>
  );
}

function LoginHistory() {
  const state = useAsync(() => api.get('/api/users/login-history?limit=200'), []);
  return (
    <Card pad={false}>
      <Async state={state}>
        {rows => <Table dense rows={rows} empty="No sign-ins recorded." columns={[
          { key: 'created_at', label: 'Time', render: r => fmtDateTime(r.created_at) }, { key: 'username', label: 'Username', className: 'mono' },
          { key: 'success', label: 'Result', render: r => (r.success ? <Badge tone="green">Signed in</Badge> : <Badge tone="red">Failed</Badge>) },
          { key: 'reason', label: 'Reason', render: r => labelOf(r.reason || '') || '—' }, { key: 'ip', label: 'IP address', className: 'mono' },
        ]} />}
      </Async>
    </Card>
  );
}

// ------------------------------------------------------------------ audit trail
const parseJson = v => { if (!v) return null; if (typeof v === 'object') return v; try { return JSON.parse(v); } catch { return v; } };

export function Audit() {
  const empty = { user: '', record: '', module: '', action: '', role: '', from: '', to: '' };
  const [f, setF] = useState(empty);
  const [query, setQuery] = useState(empty);
  const [page, setPage] = useState(1);
  const state = useAsync(() => api.get(`/api/audit${qs({ ...query, page, pageSize: 50 })}`), [query, page]);
  const [verify, setVerify] = useState(null);
  const [run, busy] = useAction();
  const [open, setOpen] = useState(null);
  const check = async () => { const r = await run(() => api.get('/api/audit/verify')); if (r) setVerify(r); };
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  return (
    <Page title="Audit trail" subtitle="Every change, sign-in, export and approval. Records are chained so that tampering can be detected; they cannot be edited here."
      actions={<Button variant="secondary" icon={ShieldCheck} busy={busy} onClick={check}>Verify integrity</Button>}>
      {verify && (verify.ok
        ? <Notice tone="success" title="Integrity check passed">{verify.checked} records checked; the chain is intact.</Notice>
        : <Notice tone="error" title="Integrity check failed">The chain breaks at record #{verify.brokenAt}. Records from that point may have been altered outside the application.</Notice>)}
      <form className="filters" onSubmit={e => { e.preventDefault(); setPage(1); setQuery(f); }}>
        <Field label="User"><input value={f.user} onChange={e => set('user', e.target.value)} placeholder="Name" /></Field>
        <Field label="Record"><input value={f.record} onChange={e => set('record', e.target.value)} placeholder="Course, roll, title…" /></Field>
        <Field label="Module"><select value={f.module} onChange={e => set('module', e.target.value)}><option value="">All</option>{(state.data ? state.data.modules : []).map(m => <option key={m}>{m}</option>)}</select></Field>
        <Field label="Action"><select value={f.action} onChange={e => set('action', e.target.value)}><option value="">All</option>{(state.data ? state.data.actions : []).map(m => <option key={m} value={m}>{labelOf(m)}</option>)}</select></Field>
        <Field label="Role"><select value={f.role} onChange={e => set('role', e.target.value)}><option value="">All</option>{Object.entries(ROLE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="From"><input type="date" value={f.from} onChange={e => set('from', e.target.value)} /></Field>
        <Field label="To"><input type="date" value={f.to} onChange={e => set('to', e.target.value)} /></Field>
        <div className="row" style={{ alignSelf: 'flex-end' }}>
          <Button type="submit">Filter</Button>
          <Button variant="secondary" onClick={() => { setF(empty); setQuery(empty); setPage(1); }}>Clear</Button>
        </div>
      </form>
      <Card pad={false} actions={<span className="row" style={{ gap: '.3rem' }}>
        {['pdf', 'xlsx', 'csv'].map(fmt => <Button key={fmt} size="sm" variant="secondary" icon={fmt === 'pdf' ? Download : undefined} onClick={() => download(`/api/audit/export${qs({ ...query, format: fmt })}`)}>{fmt === 'xlsx' ? 'Excel' : fmt.toUpperCase()}</Button>)}
      </span>} title="Records">
        <Async state={state}>
          {d => (
            <>
              <Table dense rows={d.items} empty="No record matches the filters." onRowClick={r => setOpen(r)} columns={[
                { key: 'created_at', label: 'Time', nowrap: true, render: r => fmtDateTime(r.created_at) },
                { key: 'actor_name', label: 'User', render: r => <>{r.actor_name || 'System'}<div className="small muted">{ROLE_LABELS[r.actor_role] || ''}</div></> },
                { key: 'module', label: 'Module' }, { key: 'action', label: 'Action', render: r => labelOf(r.action) },
                { key: 'record_label', label: 'Record', render: r => <span className="small">{r.record_label || '—'}</span> },
                { key: 'summary', label: 'Summary', render: r => <span className="small">{r.summary}</span> },
              ]} />
              <div className="card-body"><Pagination page={d.page} pageSize={d.pageSize} total={d.total} onChange={setPage} /></div>
            </>
          )}
        </Async>
      </Card>
      {open && (
        <Modal title={`${labelOf(open.action)} · ${open.module}`} wide onClose={() => setOpen(null)}>
          <KV items={[['Time', fmtDateTime(open.created_at)], ['User', `${open.actor_name || 'System'} (${ROLE_LABELS[open.actor_role] || '—'})`], ['Record', `${open.record_type || '—'} · ${open.record_label || open.record_id || '—'}`], ['Summary', open.summary], ['IP address', open.ip], ['Device', open.user_agent]]} />
          {(open.before || open.after) && (
            <div className="grid-2 mt">
              <div><div className="section-title">Before</div><pre className="small" style={{ whiteSpace: 'pre-wrap' }}>{JSON.stringify(parseJson(open.before), null, 2) || '—'}</pre></div>
              <div><div className="section-title">After</div><pre className="small" style={{ whiteSpace: 'pre-wrap' }}>{JSON.stringify(parseJson(open.after), null, 2) || '—'}</pre></div>
            </div>
          )}
        </Modal>
      )}
    </Page>
  );
}

// ------------------------------------------------------------------ monitoring
const every = ms => (ms >= 3600e3 ? `every ${Math.round(ms / 3600e3)} h` : ms >= 60e3 ? `every ${Math.round(ms / 60e3)} min` : `every ${Math.round(ms / 1000)} s`);

export function Monitoring() {
  const state = useAsync(() => api.get('/api/monitoring'), []);
  const [run, busy] = useAction();
  useEffect(() => { const t = setInterval(() => state.reload(), 30000); return () => clearInterval(t); }, [state.reload]);
  const runJob = async name => { const r = await run(() => api.post(`/api/monitoring/jobs/${encodeURIComponent(name)}/run`, {}), x => (x && x.ok === false ? `Job finished with an error: ${x.error || 'see failures'}` : 'Job finished.')); if (r) state.reload(); };
  const resolve = async id => { const r = await run(() => api.post(`/api/monitoring/failures/${id}/resolve`, {}), 'Marked as resolved.'); if (r) state.reload(); };
  const retry = async () => { const r = await run(() => api.post('/api/monitoring/deliveries/retry', {}), x => `${x.requeued} deliveries queued again.`); if (r) state.reload(); };
  return (
    <Page title="System monitoring" subtitle="Background jobs, failures, notification delivery, database and storage. Refreshes every 30 seconds."
      actions={<Button variant="secondary" icon={RefreshCw} onClick={state.reload}>Refresh</Button>}>
      <Async state={state}>
        {m => (
          <>
            <div className="stats">
              <Stat label="Server time (Dhaka)" value={`${m.serverTime.local.time}`} hint={`${m.serverTime.local.weekday}, ${m.serverTime.local.date}`} />
              <Stat label="Open job failures" value={m.failures.length} tone={m.failures.length ? 'red' : undefined} />
              <Stat label="Queued notifications" value={m.notifications.queued} />
              <Stat label="Live connections" value={m.notifications.realtimeConnections} />
              <Stat label="Database" value={fmtBytes(m.database.sizeBytes)} hint={`check: ${m.database.quickCheck}`} />
              <Stat label="Uploaded files" value={m.storage.files} hint={`${fmtBytes(m.storage.bytes)} · ${fmtBytes(m.storage.freeBytes)} free`} />
            </div>
            <Card title="Background jobs" className="mt" pad={false}>
              <Table dense rows={m.jobs} rowKey="task" columns={[
                { key: 'task', label: 'Job', render: j => <><b className="mono small">{j.task}</b><div className="small muted">{j.description}</div></> },
                { key: 'interval', label: 'Runs', render: j => every(j.intervalMs) },
                { key: 'last', label: 'Last run', render: j => (j.running ? <Badge tone="blue">Running</Badge> : j.last_run_at ? <>{timeAgo(j.last_run_at)} <StatusBadge status={j.last_status} /></> : 'Not yet') },
                { key: 'err', label: 'Last error', render: j => <span className="small">{j.last_status === 'FAILED' ? j.last_error : ''}</span> },
                { key: 'act', label: '', render: j => <Button size="sm" variant="secondary" disabled={busy || j.running} onClick={() => runJob(j.task)}>Run now</Button> },
              ]} />
            </Card>
            <Card title="Unresolved failures" className="mt" pad={false}>
              <Table dense rows={m.failures} empty="No unresolved failures." columns={[
                { key: 'created_at', label: 'Time', render: x => fmtDateTime(x.created_at) }, { key: 'task', label: 'Job', className: 'mono' },
                { key: 'error', label: 'Error', render: x => <span className="small">{x.error || x.message}</span> },
                { key: 'act', label: '', render: x => <Button size="sm" variant="secondary" onClick={() => resolve(x.id)}>Resolved</Button> },
              ]} />
            </Card>
            <div className="grid-2 mt">
              <Card title="Semester automation">
                <KV items={[['Semesters by status', m.semesterAutomation.byStatus.map(s => `${labelOf(s.status)}: ${s.n}`).join(' · ')], ['Manual overrides', m.semesterAutomation.manualOverrides.length]]} />
                <div className="section-title">Recent status changes</div>
                <ul className="list">{m.semesterAutomation.recentTransitions.slice(0, 8).map(t => <li key={t.id} className="small">{t.session_name} · {t.semester_name}: {labelOf(t.from_status)} → <b>{labelOf(t.to_status)}</b> <span className="muted">({labelOf(t.trigger)}, {timeAgo(t.created_at)})</span></li>)}</ul>
              </Card>
              <Card title="Notification delivery" actions={m.notifications.failed.length > 0 && <Button size="sm" variant="secondary" onClick={retry}>Retry failed</Button>}>
                <Table dense rows={m.notifications.byStatus} rowKey={r => `${r.channel}-${r.status}`} empty="No deliveries yet." columns={[{ key: 'channel', label: 'Channel' }, { key: 'status', label: 'Status', render: r => labelOf(r.status) }, { key: 'n', label: 'Count' }]} />
                <p className="small muted mt-s">E-mail: {m.notifications.emailConfigured ? 'configured' : 'not configured'}. Push is skipped for users without a registered device.</p>
              </Card>
              <Card title="Data sync">
                <KV items={[
                  ['Last attendance change', m.sync.lastAttendance && m.sync.lastAttendance.t ? `${timeAgo(m.sync.lastAttendance.t)} (${m.sync.lastAttendance.n} records)` : '—'],
                  ['Last assessment change', m.sync.lastAssessment && m.sync.lastAssessment.t ? `${timeAgo(m.sync.lastAssessment.t)} (${m.sync.lastAssessment.n} records)` : '—'],
                  ['Teacher directory sync', m.sync.teacherSync ? `${labelOf(m.sync.teacherSync.status)} · ${timeAgo(m.sync.teacherSync.started_at)}` : 'Never'],
                ]} />
                {m.sync.note && <p className="small muted mt-s">{m.sync.note}</p>}
              </Card>
              <Card title="Database & backups">
                <KV items={[
                  ['Journal mode', m.database.journalMode], ['Write-ahead log', fmtBytes(m.database.walBytes)], ['Migrations', m.database.migrations.map(x => x.name).join(', ')],
                  ['Backup encryption', m.backup.encryptionConfigured ? 'Configured' : 'Not configured'], ['Automatic backups', m.backup.settings.enabled ? `every ${m.backup.settings.intervalHours} h, keep ${m.backup.settings.retainCount}` : 'Off'],
                  ['Last restore test', m.backup.lastRestoreTest ? fmtDateTime(m.backup.lastRestoreTest.at) : 'Never'],
                ]} />
                <Link className="btn btn-sm btn-secondary mt-s" to="/admin/backups">Open backups</Link>
              </Card>
            </div>
          </>
        )}
      </Async>
    </Page>
  );
}

// ------------------------------------------------------------------ backups
export function Backups() {
  const state = useAsync(() => api.get('/api/backups'), []);
  const [run, busy] = useAction();
  const dialog = useDialog();
  const act = async (fn, msg) => { const r = await run(fn, msg); if (r) state.reload(); return r; };
  const restore = async b => {
    const ok = await dialog({ title: `Restore ${b.file_name}?`, message: 'All current data is replaced by this backup. A safety backup of the current data is made first. Everyone is signed out.', input: 'Confirmation', match: 'RESTORE', danger: true, confirmLabel: 'Restore' });
    if (!ok) return;
    const r = await act(() => api.post(`/api/backups/${b.id}/restore`, { confirm: ok }), x => `Restored from ${x.restoredFrom}. Safety backup: ${x.preRestoreBackup}.`);
    if (r) setTimeout(() => window.location.assign('/'), 1500);
  };
  const remove = async b => {
    if (!(await dialog({ title: `Delete ${b.file_name}?`, message: 'The backup file is deleted permanently. This cannot be undone.', danger: true, confirmLabel: 'Delete backup' }))) return;
    act(() => api.del(`/api/backups/${b.id}`), 'Backup deleted.');
  };
  return (
    <Page title="Backup & recovery" subtitle="Database and uploaded files in one backup file. Backups are checked after creation; a restore test runs on a copy, never on live data."
      actions={<><Button variant="secondary" disabled={busy} onClick={() => act(() => api.post('/api/backups/restore-test', {}), x => (x.ok ? 'Restore test passed.' : `Restore test failed: ${x.error}`))}>Run restore test</Button>
        <Button busy={busy} onClick={() => act(() => api.post('/api/backups', {}), 'Backup created.')}>Create backup now</Button></>}>
      <Async state={state}>
        {d => (
          <>
            {!d.status.encryptionConfigured && <Notice tone="warning" title="Backups are not encrypted">Set BACKUP_ENCRYPTION_KEY on the server so backup files are encrypted. Keep the key somewhere safe: without it an encrypted backup cannot be restored.</Notice>}
            <Card title="Status">
              <KV items={[
                ['Last good backup', d.status.last ? `${fmtDateTime(d.status.last.created_at)} (${d.status.last.file_name})` : 'None yet'],
                ['Automatic backups', d.status.settings.enabled ? `Every ${d.status.settings.intervalHours} h, the last ${d.status.settings.retainCount} kept` : 'Off'],
                ['Uploaded files included', d.status.settings.includeUploads ? 'Yes' : 'No'],
                ['Last restore test', d.status.lastRestoreTest ? `${fmtDateTime(d.status.lastRestoreTest.at)} · ${d.status.lastRestoreTest.result && d.status.lastRestoreTest.result.ok === false ? 'failed' : 'passed'}` : 'Never'],
              ]} />
              <p className="small muted mt-s">Copy backup files to another machine or drive regularly; a backup on the same disk does not protect against disk failure.</p>
            </Card>
            <Card title="Backup files" className="mt" pad={false}>
              <Table dense rows={d.backups} empty="No backups yet." columns={[
                { key: 'created_at', label: 'Created', nowrap: true, render: b => fmtDateTime(b.created_at) },
                { key: 'file_name', label: 'File', render: b => <span className="mono small">{b.file_name}</span> },
                { key: 'kind', label: 'Type', render: b => labelOf(b.kind) },
                { key: 'size_bytes', label: 'Size', render: b => fmtBytes(b.size_bytes) },
                { key: 'status', label: 'Status', render: b => <>{<StatusBadge status={b.status} />}{b.encrypted ? <Badge tone="green">Encrypted</Badge> : <Badge tone="amber">Not encrypted</Badge>}{!b.exists && b.status !== 'DELETED' && <Badge tone="red">File missing</Badge>}</> },
                { key: 'act', label: '', nowrap: true, render: b => (b.status === 'DELETED' || !b.exists ? null : (
                  <div className="row" style={{ gap: '.3rem' }}>
                    <Button size="sm" variant="ghost" onClick={() => act(() => api.post(`/api/backups/${b.id}/verify`, {}), x => (x.ok ? 'Backup verified.' : `Verification failed: ${x.error}`))}>Verify</Button>
                    <Button size="sm" variant="ghost" onClick={() => download(`/api/backups/${b.id}/download`)}>Download</Button>
                    <Button size="sm" variant="ghost" onClick={() => restore(b)}>Restore</Button>
                    <Button size="sm" variant="ghost" onClick={() => remove(b)}>Delete</Button>
                  </div>
                )) },
              ]} />
            </Card>
            <Card title="Restore history" className="mt" pad={false}>
              <Table dense rows={d.restores} empty="No restore has been performed." columns={[
                { key: 'performed_at', label: 'Time', render: r => fmtDateTime(r.performed_at) }, { key: 'status', label: 'Result', render: r => <StatusBadge status={r.status} /> },
                { key: 'performed_by_name', label: 'By' }, { key: 'note', label: 'Note', render: r => <span className="small">{r.note || ''}</span> },
              ]} />
            </Card>
          </>
        )}
      </Async>
    </Page>
  );
}
