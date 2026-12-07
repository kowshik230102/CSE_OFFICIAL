import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Download, KeyRound, Plus, Printer, Upload } from 'lucide-react';
import { useAuth, useCan } from '../auth.jsx';
import { api, download, fmtDate, fmtDateTime, labelOf, qs } from '../lib.js';
import { Async, Button, Card, Empty, Field, KV, Modal, Notice, Page, Pagination, StatusBadge, Table, Tabs, useAction, useAsync, useDialog, useForm, useSubmit } from '../ui.jsx';

const FIELDS = ['registration_no', 'name', 'father_name', 'mother_name', 'contact_no', 'father_contact_no', 'mother_contact_no', 'present_address', 'permanent_address', 'district'];
const LABELS = { roll_no: 'Roll', registration_no: 'Registration number', name: 'Name', father_name: "Father's name", mother_name: "Mother's name", contact_no: 'Contact number',
  father_contact_no: "Father's contact", mother_contact_no: "Mother's contact", present_address: 'Present address', permanent_address: 'Permanent address', district: 'District',
  session_name: 'Session', current_semester: 'Current semester' };

function useFilters() {
  const [params, setParams] = useSearchParams();
  const f = Object.fromEntries(['q', 'session_id', 'year', 'term', 'district', 'status', 'page'].map(k => [k, params.get(k) || '']));
  const set = (k, v) => { const n = new URLSearchParams(params); if (v) n.set(k, v); else n.delete(k); if (k !== 'page') n.delete('page'); setParams(n, { replace: true }); };
  return [f, set];
}

export function Students() {
  const can = useCan();
  const navigate = useNavigate();
  const [f, set] = useFilters();
  const [q, setQ] = useState(f.q);
  useEffect(() => { const t = setTimeout(() => { if (q !== f.q) set('q', q); }, 350); return () => clearTimeout(t); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const page = Number(f.page) || 1;
  const state = useAsync(() => api.get(`/api/students${qs({ ...f, page, pageSize: 50 })}`), [JSON.stringify(f)]);
  const sessions = useAsync(() => api.get('/api/sessions'), []);
  const districts = useAsync(() => api.get('/api/students/districts'), []);
  const [adding, setAdding] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [accounts, setAccounts] = useState(null);
  const [run, busy] = useAction();
  const dialog = useDialog();

  const makeAccounts = async () => {
    if (!f.session_id) { await dialog({ title: 'Choose a session first', message: 'Filter the list by session, then create the missing student accounts of that session.', confirmLabel: 'OK' }); return; }
    if (!(await dialog({ title: 'Create login accounts', message: 'Accounts are created for active students of the selected session who do not have one. Each gets a temporary password that must be changed at first sign-in. The passwords are shown only once.' }))) return;
    const r = await run(() => api.post('/api/students/accounts', { sessionId: f.session_id }), x => `${x.length} account(s) created.`);
    if (r) { setAccounts(r); state.reload(); }
  };

  return (
    <Page title="Students" subtitle="Search, filter, export and print student information."
      actions={<>
        {can('students.edit') && <Button icon={Plus} onClick={() => setAdding(true)}>Add student</Button>}
        {can('students.edit') && <Link className="btn btn-secondary" to="/students/import"><Upload size={16} /> Import</Link>}
        {can('students.edit') && <Button variant="secondary" icon={Download} onClick={() => setExporting(true)}>Export / print</Button>}
        {can('users.manage') && <Button variant="secondary" icon={KeyRound} busy={busy} onClick={makeAccounts}>Create accounts</Button>}
      </>}>
      <div className="filters">
        <Field label="Search"><input value={q} onChange={e => setQ(e.target.value)} placeholder="Roll, name or registration" /></Field>
        <Field label="Session"><select value={f.session_id} onChange={e => set('session_id', e.target.value)}><option value="">All sessions</option>{(sessions.data || []).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        <Field label="Year"><select value={f.year} onChange={e => set('year', e.target.value)}><option value="">Any</option>{[1, 2, 3, 4].map(y => <option key={y} value={y}>Year {y}</option>)}</select></Field>
        <Field label="Semester"><select value={f.term} onChange={e => set('term', e.target.value)}><option value="">Any</option><option value="1">1st</option><option value="2">2nd</option></select></Field>
        <Field label="District"><select value={f.district} onChange={e => set('district', e.target.value)}><option value="">Any</option>{(districts.data || []).map(d => <option key={d} value={d}>{d}</option>)}</select></Field>
        <Field label="Status"><select value={f.status} onChange={e => set('status', e.target.value)}><option value="">Any</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option><option value="GRADUATED">Graduated</option></select></Field>
      </div>
      <Card pad={false}>
        <Async state={state}>
          {d => (
            <>
              <Table rows={d.rows} onRowClick={s => navigate(`/students/${s.id}`)} empty="No students match these filters."
                columns={[
                  { key: 'roll_no', label: 'Roll', className: 'mono', nowrap: true },
                  { key: 'name', label: 'Name', render: s => <b>{s.name}</b> },
                  { key: 'registration_no', label: 'Registration', className: 'mono' },
                  { key: 'session_name', label: 'Session' },
                  { key: 'current_semester', label: 'Semester', render: s => s.current_semester || '—' },
                  { key: 'district', label: 'District' },
                  { key: 'contact_no', label: 'Contact', className: 'nowrap' },
                  { key: 'status', label: 'Status', render: s => <StatusBadge status={s.status} /> },
                  { key: 'account', label: 'Account', render: s => (s.user_id ? <StatusBadge status={s.account_status} /> : <span className="muted small">None</span>) },
                ]} />
              <div className="card-body"><Pagination page={d.page} pageSize={d.pageSize} total={d.total} onChange={p => set('page', String(p))} /></div>
            </>
          )}
        </Async>
      </Card>
      {adding && <StudentForm sessions={sessions.data || []} defaultSession={f.session_id} onClose={() => setAdding(false)} onSaved={s => { setAdding(false); navigate(`/students/${s.id}`); }} />}
      {exporting && <ExportDialog filters={f} onClose={() => setExporting(false)} />}
      {accounts && <AccountsCreated list={accounts} onClose={() => setAccounts(null)} />}
    </Page>
  );
}

function AccountsCreated({ list, onClose }) {
  return (
    <Modal title="New student accounts" wide onClose={onClose} footer={<><Button variant="secondary" onClick={() => window.print()}>Print</Button><Button onClick={onClose}>Done</Button></>}>
      <Notice tone="warning">These temporary passwords are shown only now. Give each student their own slip; they must change the password at first sign-in.</Notice>
      <Table dense rows={list} rowKey="username" empty="All active students of this session already have accounts."
        columns={[{ key: 'roll_no', label: 'Roll' }, { key: 'name', label: 'Name' }, { key: 'username', label: 'Username' }, { key: 'temporary_password', label: 'Temporary password', className: 'mono' }]} />
    </Modal>
  );
}

function ExportDialog({ filters, onClose }) {
  const all = ['roll_no', ...FIELDS, 'session_name', 'current_semester'];
  const [cols, setCols] = useState(['roll_no', 'registration_no', 'name', 'contact_no', 'district']);
  const [orientation, setOrientation] = useState('landscape');
  const [fontSize, setFontSize] = useState('9');
  const [title, setTitle] = useState('Student Information');
  const toggle = c => setCols(x => (x.includes(c) ? x.filter(y => y !== c) : [...x, c]));
  const params = { ...filters, page: undefined, columns: all.filter(c => cols.includes(c)), orientation, fontSize, title };
  return (
    <Modal title="Export or print students" onClose={onClose}
      footer={<>
        <Link className="btn btn-secondary" to={`/print/students${qs(params)}`} target="_blank"><Printer size={15} /> Print view</Link>
        <Button variant="secondary" disabled={!cols.length} onClick={() => download(`/api/students/export${qs({ ...params, format: 'csv' })}`)}>CSV</Button>
        <Button variant="secondary" disabled={!cols.length} onClick={() => download(`/api/students/export${qs({ ...params, format: 'xlsx' })}`)}>Excel</Button>
        <Button disabled={!cols.length} onClick={() => download(`/api/students/export${qs({ ...params, format: 'pdf' })}`)}>PDF</Button>
      </>}>
      <div className="stack">
        <p className="small muted">The current search and filters are used. Exports are recorded in the audit trail.</p>
        <Field label="Columns">
          <div className="grid-auto" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '.3rem' }}>
            {all.map(c => <label key={c} className="check"><input type="checkbox" checked={cols.includes(c)} onChange={() => toggle(c)} /> {LABELS[c] || c}</label>)}
          </div>
        </Field>
        <div className="form-grid">
          <Field label="Title"><input value={title} onChange={e => setTitle(e.target.value)} /></Field>
          <Field label="Orientation"><select value={orientation} onChange={e => setOrientation(e.target.value)}><option value="landscape">A4 landscape</option><option value="portrait">A4 portrait</option></select></Field>
          <Field label="Font size (PDF)"><select value={fontSize} onChange={e => setFontSize(e.target.value)}>{['7', '8', '8.5', '9', '10', '11', '12'].map(s => <option key={s}>{s}</option>)}</select></Field>
        </div>
      </div>
    </Modal>
  );
}

function StudentForm({ sessions, defaultSession, student, onClose, onSaved }) {
  const form = useForm(student ? Object.fromEntries(FIELDS.map(k => [k, student[k] || ''])) : { session_id: defaultSession || '', roll_no: '', ...Object.fromEntries(FIELDS.map(k => [k, ''])) });
  const [submit, busy] = useSubmit(form);
  const next = useAsync(() => (!student && form.values.session_id ? api.get(`/api/students/next-roll?session_id=${form.values.session_id}`) : Promise.resolve(null)), [form.values.session_id]);
  const save = async () => {
    const body = { ...form.values };
    if (student) body.version = student.version;
    const r = await submit(() => (student ? api.patch(`/api/students/${student.id}`, body) : api.post('/api/students', body)), student ? 'Student updated.' : 'Student added.');
    if (r) onSaved(r);
  };
  return (
    <Modal title={student ? `Edit ${student.roll_no}` : 'Add a student'} wide onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={busy} onClick={save}>{student ? 'Save' : 'Add student'}</Button></>}>
      <div className="form-grid">
        {!student && (
          <>
            <Field label="Session" error={form.errors.session_id}><select {...form.bind('session_id')}><option value="">Choose…</option>{sessions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
            <Field label="Roll (optional)" error={form.errors.roll_no} hint={next.data ? `Leave empty for the next roll: ${next.data.roll_no}` : 'Generated automatically when empty'}><input {...form.bind('roll_no')} inputMode="numeric" /></Field>
          </>
        )}
        {FIELDS.map(k => (
          <Field key={k} label={LABELS[k]} error={form.errors[k]} className={k.endsWith('address') ? 'span-2' : ''}>
            {k.endsWith('address') ? <textarea rows={2} {...form.bind(k)} /> : <input {...form.bind(k)} inputMode={k.endsWith('contact_no') ? 'tel' : undefined} />}
          </Field>
        ))}
      </div>
    </Modal>
  );
}

export function StudentDetail() {
  const { id } = useParams();
  const can = useCan();
  const { user } = useAuth();
  const navigate = useNavigate();
  const state = useAsync(() => api.get(`/api/students/${id}`), [id]);
  const history = useAsync(() => api.get(`/api/students/${id}/history`), [id]);
  const sessions = useAsync(() => api.get('/api/sessions'), []);
  const [tab, setTab] = useState('info');
  const [editing, setEditing] = useState(false);
  const [run, busy] = useAction();
  const dialog = useDialog();
  const setStatus = async (s, status) => {
    if (!(await dialog({ title: `Mark ${s.roll_no} as ${labelOf(status).toLowerCase()}?`, message: status !== 'ACTIVE' ? 'The student account is suspended while the record is not active.' : '' }))) return;
    const r = await run(() => api.patch(`/api/students/${s.id}/status`, { status }), 'Status updated.');
    if (r) state.reload();
  };
  const remove = async s => {
    const ok = await dialog({ title: `Delete ${s.roll_no} permanently?`, message: 'Only possible for records entered by mistake (no attendance or marks). This cannot be undone.', input: `Type ${s.roll_no} to confirm`, match: s.roll_no, danger: true, confirmLabel: 'Delete' });
    if (!ok) return;
    const r = await run(() => api.del(`/api/students/${s.id}`), 'Student deleted.');
    if (r !== undefined) navigate('/students');
  };
  return (
    <Async state={state}>
      {s => (
        <Page title={s.name} subtitle={`Roll ${s.roll_no} · Session ${s.session_name}${s.current_semester ? ` · ${s.current_semester}` : ''}`} back={{ to: '/students', label: 'Students' }}
          actions={can('students.edit') && <>
            <Button variant="secondary" onClick={() => setEditing(true)}>Edit</Button>
            {s.status !== 'ACTIVE' && <Button variant="secondary" busy={busy} onClick={() => setStatus(s, 'ACTIVE')}>Mark active</Button>}
            {s.status === 'ACTIVE' && <Button variant="secondary" busy={busy} onClick={() => setStatus(s, 'INACTIVE')}>Mark inactive</Button>}
            {s.status === 'ACTIVE' && <Button variant="secondary" busy={busy} onClick={() => setStatus(s, 'GRADUATED')}>Graduated</Button>}
            {user.role === 'ADMIN' && <Button variant="danger" disabled={busy} onClick={() => remove(s)}>Delete</Button>}
          </>}>
          <Tabs value={tab} onChange={setTab} tabs={[{ key: 'info', label: 'Information' }, { key: 'progress', label: 'Semesters & courses' }]} />
          {tab === 'info' && (
            <Card>
              <KV items={[
                ['Roll', s.roll_no], ['Registration number', s.registration_no], ['Status', <StatusBadge key="s" status={s.status} />], ['Login account', s.user_id ? labelOf(s.account_status) : 'Not created'],
                ...FIELDS.filter(k => !['registration_no'].includes(k)).map(k => [LABELS[k], s[k]]),
                ['Added', fmtDateTime(s.created_at)], ['Last changed', fmtDateTime(s.updated_at)],
              ]} />
            </Card>
          )}
          {tab === 'progress' && (
            <Async state={history}>
              {h => (
                <div className="stack">
                  <Card title="Semester progress" pad={false}>
                    <Table rows={h.progress} empty="No semester has started for this student yet." columns={[
                      { key: 'semester_name', label: 'Semester' }, { key: 'status', label: 'Status', render: p => <StatusBadge status={p.status} /> },
                      { key: 'dates', label: 'Dates', render: p => (p.start_date ? `${fmtDate(p.start_date)} – ${fmtDate(p.end_date)}` : '—') },
                    ]} />
                  </Card>
                  <Card title="Course enrolments" pad={false}>
                    <Table rows={h.enrollments} empty="No enrolments." columns={[
                      { key: 'semester_name', label: 'Semester' }, { key: 'course', label: 'Course', render: e => <Link to={`/courses/${e.offering_id}`}>{e.course_code} {e.title}</Link> },
                      { key: 'enrollment_type', label: 'Type', render: e => labelOf(e.enrollment_type) }, { key: 'status', label: 'Status', render: e => <StatusBadge status={e.status} /> },
                    ]} />
                  </Card>
                </div>
              )}
            </Async>
          )}
          {editing && <StudentForm student={s} sessions={sessions.data || []} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); state.reload(); }} />}
        </Page>
      )}
    </Async>
  );
}

export function Corrections() {
  const [status, setStatus] = useState('PENDING');
  const state = useAsync(() => api.get(`/api/corrections${qs({ status: status === 'ALL' ? '' : status })}`), [status]);
  const [run, busy] = useAction();
  const dialog = useDialog();
  const review = async (c, approve) => {
    const note = await dialog({ title: approve ? 'Approve this correction?' : 'Reject this correction?', message: approve ? `The record will change: ${LABELS[c.field] || c.field} → “${c.requested_value}”.` : '', input: approve ? 'Note (optional)' : 'Reason (sent to the student)', required: !approve, multiline: true, danger: !approve, confirmLabel: approve ? 'Approve' : 'Reject' });
    if (note === null) return;
    const r = await run(() => api.post(`/api/corrections/${c.id}/review`, { approve, note }), approve ? 'Record corrected; the student was notified.' : 'Request rejected; the student was notified.');
    if (r) state.reload();
  };
  return (
    <Page title="Correction requests" subtitle="Students ask for corrections of their own record; nothing changes until a reviewer approves.">
      <Tabs value={status} onChange={setStatus} tabs={[{ key: 'PENDING', label: 'Pending' }, { key: 'APPROVED', label: 'Approved' }, { key: 'REJECTED', label: 'Rejected' }, { key: 'ALL', label: 'All' }]} />
      <Card pad={false}>
        <Async state={state}>
          {rows => (
            <Table rows={rows} empty="No requests." columns={[
              { key: 'roll_no', label: 'Student', render: c => <Link to={`/students/${c.student_id}`}>{c.roll_no} {c.student_name}</Link> },
              { key: 'field', label: 'Field', render: c => LABELS[c.field] || c.field },
              { key: 'change', label: 'Change', render: c => <><span className="muted">{c.current_value || '—'}</span> → <b>{c.requested_value}</b></> },
              { key: 'reason', label: 'Reason', render: c => <span className="small">{c.reason}</span> },
              { key: 'created_at', label: 'Requested', render: c => fmtDate(c.created_at), nowrap: true },
              { key: 'status', label: 'Status', render: c => <StatusBadge status={c.status} /> },
              { key: 'act', label: '', render: c => c.status === 'PENDING' && <div className="row"><Button size="sm" variant="success" disabled={busy} onClick={() => review(c, true)}>Approve</Button><Button size="sm" variant="secondary" disabled={busy} onClick={() => review(c, false)}>Reject</Button></div> },
            ]} />
          )}
        </Async>
      </Card>
    </Page>
  );
}

/** Student: own record (read-only) and correction requests. */
export function MyRecord() {
  const { user } = useAuth();
  const state = useAsync(() => (user.student_id ? api.get(`/api/students/${user.student_id}`) : Promise.resolve(null)), [user.student_id]);
  const reqs = useAsync(() => api.get('/api/corrections'), []);
  const [asking, setAsking] = useState(false);
  if (!user.student_id) return <Page title="My record"><Notice tone="warning">Your account is not linked to a student record.</Notice></Page>;
  return (
    <Async state={state}>
      {s => (
        <Page title="My record" subtitle={`Roll ${s.roll_no} · Session ${s.session_name}`} actions={<Button onClick={() => setAsking(true)}>Request a correction</Button>}>
          <Card><KV items={[['Roll', s.roll_no], ...FIELDS.map(k => [LABELS[k], s[k]]), ['Current semester', s.current_semester]]} /></Card>
          <Card title="My correction requests" className="mt" pad={false}>
            <Async state={reqs}>
              {rows => rows.length ? (
                <Table rows={rows} columns={[
                  { key: 'field', label: 'Field', render: c => LABELS[c.field] || c.field }, { key: 'requested_value', label: 'Requested value' },
                  { key: 'created_at', label: 'Requested', render: c => fmtDate(c.created_at) }, { key: 'status', label: 'Status', render: c => <StatusBadge status={c.status} /> },
                  { key: 'review_note', label: 'Reviewer note', render: c => c.review_note || '—' },
                ]} />
              ) : <Empty>You have not requested any correction.</Empty>}
            </Async>
          </Card>
          {asking && <CorrectionForm s={s} onClose={() => setAsking(false)} onSaved={() => { setAsking(false); reqs.reload(); }} />}
        </Page>
      )}
    </Async>
  );
}

function CorrectionForm({ s, onClose, onSaved }) {
  const form = useForm({ field: 'name', requested_value: '', reason: '' });
  const [submit, busy] = useSubmit(form);
  const save = async () => {
    const r = await submit(() => api.post('/api/corrections', form.values), 'Request sent to the department office.');
    if (r) onSaved();
  };
  return (
    <Modal title="Request a correction" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={busy} onClick={save}>Send request</Button></>}>
      <div className="stack">
        <Field label="Field" error={form.errors.field}><select {...form.bind('field')}>{FIELDS.map(k => <option key={k} value={k}>{LABELS[k]}</option>)}</select></Field>
        <p className="small muted">Current value: <b>{s[form.values.field] || '—'}</b></p>
        <Field label="Correct value" error={form.errors.requested_value}><input {...form.bind('requested_value')} /></Field>
        <Field label="Reason / proof" error={form.errors.reason}><textarea rows={3} {...form.bind('reason')} placeholder="e.g. spelling as on the SSC certificate" /></Field>
      </div>
    </Modal>
  );
}
