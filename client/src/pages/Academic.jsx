import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Plus, Upload } from 'lucide-react';
import { useCan } from '../auth.jsx';
import { api, COURSE_TYPES, fmtDate, fmtDateTime, labelOf } from '../lib.js';
import { Async, Badge, Button, Card, Field, KV, Modal, Notice, Page, StatusBadge, Table, useAction, useAsync, useDialog, useForm, useSubmit } from '../ui.jsx';

export function Sessions() {
  const can = useCan();
  const navigate = useNavigate();
  const state = useAsync(() => api.get('/api/sessions'), []);
  const [open, setOpen] = useState(false);
  const form = useForm({ startYear: String(new Date().getFullYear()) });
  const [submit, busy] = useSubmit(form);
  const create = async e => {
    e.preventDefault();
    const s = await submit(() => api.post('/api/sessions', { startYear: Number(form.values.startYear) }), 'Session created with its 8 semesters.');
    if (s) { setOpen(false); navigate(`/sessions/${s.id}`); }
  };
  return (
    <Page title="Sessions & semesters" subtitle="Each session has 8 semesters (4 years × 2 terms). Status changes automatically from the semester dates (Asia/Dhaka)."
      actions={can('sessions.manage') && <Button icon={Plus} onClick={() => setOpen(true)}>New session</Button>}>
      <Card pad={false}>
        <Async state={state}>
          {rows => (
            <Table rows={rows} onRowClick={s => navigate(`/sessions/${s.id}`)} empty="No sessions yet. Create the first session."
              columns={[
                { key: 'name', label: 'Session', render: s => <b>{s.name}</b> },
                { key: 'roll_year', label: 'Roll prefix', render: s => <span className="mono">{s.roll_year}01xx</span> },
                { key: 'running_semester', label: 'Current semester', render: s => s.running_semester || <span className="muted">None running</span> },
                { key: 'student_count', label: 'Students', className: 'right' },
                { key: 'status', label: 'Status', render: s => <StatusBadge status={s.status} /> },
              ]} />
          )}
        </Async>
      </Card>
      {open && (
        <Modal title="Create a session" onClose={() => setOpen(false)} small
          footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button busy={busy} onClick={create}>Create</Button></>}>
          <form onSubmit={create}>
            <Field label="Starting year" error={form.errors.startYear} hint={`Session ${form.values.startYear}-${Number(form.values.startYear) + 1}`}>
              <input type="number" min="2000" max="2100" {...form.bind('startYear')} autoFocus />
            </Field>
          </form>
          <p className="small muted mt">The roll prefix is set by the roll-number rule in Settings (marked for confirmation). Semester dates are not invented: enter them or confirm an academic calendar.</p>
        </Modal>
      )}
    </Page>
  );
}

export function SessionDetail() {
  const { id } = useParams();
  const can = useCan();
  const navigate = useNavigate();
  const session = useAsync(() => api.get(`/api/sessions/${id}`), [id]);
  const sems = useAsync(() => api.get(`/api/semesters?session_id=${id}`), [id]);
  const [run, busy] = useAction();
  const dialog = useDialog();
  const toggleArchive = async () => {
    const s = session.data;
    const next = s.status === 'ARCHIVED' ? 'ACTIVE' : 'ARCHIVED';
    if (!(await dialog({ title: next === 'ARCHIVED' ? 'Archive this session?' : 'Re-activate this session?', message: next === 'ARCHIVED' ? 'Archived sessions stay readable but are hidden from daily work.' : '' }))) return;
    const r = await run(() => api.patch(`/api/sessions/${id}/status`, { status: next }), 'Session updated.');
    if (r) session.reload();
  };
  return (
    <Async state={session}>
      {s => (
        <Page title={`Session ${s.name}`} back={{ to: '/sessions', label: 'Sessions' }} subtitle={`Roll year ${s.roll_year}`}
          actions={<>
            <Link className="btn btn-secondary" to={`/students?session_id=${s.id}`}>Students</Link>
            {can('sessions.manage') && <Button variant="secondary" busy={busy} onClick={toggleArchive}>{s.status === 'ARCHIVED' ? 'Re-activate' : 'Archive'}</Button>}
          </>}>
          <Card pad={false} title="Semesters">
            <Async state={sems}>
              {rows => (
                <Table rows={rows} onRowClick={x => navigate(`/semesters/${x.id}`)}
                  columns={[
                    { key: 'name', label: 'Semester', render: x => <b>{x.name}</b> },
                    { key: 'dates', label: 'Dates', render: x => x.start_date ? `${fmtDate(x.start_date)} – ${fmtDate(x.end_date)}` : <span className="muted">Not set{x.expected_start_date ? ` (expected start ${fmtDate(x.expected_start_date)})` : ''}</span> },
                    { key: 'course_count', label: 'Courses', className: 'right' },
                    { key: 'calendar', label: 'Academic calendar', render: x => x.calendar_status ? <StatusBadge status={x.calendar_status} /> : <span className="muted">None</span> },
                    { key: 'status', label: 'Status', render: x => <span className="row"><StatusBadge status={x.status} />{x.status_mode === 'MANUAL' && <Badge tone="amber">Manual</Badge>}</span> },
                  ]} />
              )}
            </Async>
          </Card>
        </Page>
      )}
    </Async>
  );
}

export function SemesterDetail() {
  const { id } = useParams();
  const can = useCan();
  const state = useAsync(() => api.get(`/api/semesters/${id}`), [id]);
  const cals = useAsync(() => api.get(`/api/semesters/${id}/calendars`), [id]);
  const [editDates, setEditDates] = useState(false);
  const [upload, setUpload] = useState(false);
  const [assignFor, setAssignFor] = useState(null);
  const [run, busy] = useAction();
  const dialog = useDialog();

  const setStatus = async s => {
    const status = await dialog({ title: 'Change semester status', message: 'Choose AUTO to let the dates decide again. A manual status stays until you switch back to automatic.', input: 'New status (AUTO, UPCOMING, RUNNING, COMPLETED, ARCHIVED)', required: true, defaultValue: s.status_mode === 'MANUAL' ? 'AUTO' : s.status });
    if (!status) return;
    const note = status.toUpperCase() === 'AUTO' ? undefined : await dialog({ title: 'Reason for the manual change', input: 'Reason', required: true, multiline: true });
    if (status.toUpperCase() !== 'AUTO' && !note) return;
    const r = await run(() => api.patch(`/api/semesters/${id}/status`, { status: status.toUpperCase(), note }), 'Status updated.');
    if (r) state.reload();
  };
  const toggleCourse = async c => {
    const r = await run(() => api.patch(`/api/courses/${c.id}`, { is_active: !c.is_active }), c.is_active ? 'Course deactivated.' : 'Course activated; enrolled students were added.');
    if (r) state.reload();
  };
  const removeAssignment = async (c, t) => {
    if (!(await dialog({ title: `Remove ${t.name} from ${c.course_code}?`, danger: true, confirmLabel: 'Remove' }))) return;
    const r = await run(() => api.del(`/api/courses/${c.id}/assignments/${t.id}`), 'Teacher removed from the course.');
    if (r) state.reload();
  };

  return (
    <Async state={state}>
      {s => (
        <Page title={s.name} subtitle={`Session ${s.session_name}`} back={{ to: `/sessions/${s.session_id}`, label: `Session ${s.session_name}` }}
          actions={can('sessions.manage') && <>
            <Button variant="secondary" onClick={() => setEditDates(true)}>Set dates</Button>
            <Button variant="secondary" busy={busy} onClick={() => setStatus(s)}>Status</Button>
          </>}>
          <Card>
            <KV items={[
              ['Status', <span className="row" key="st"><StatusBadge status={s.status} />{s.status_mode === 'MANUAL' ? <Badge tone="amber">Manual override</Badge> : <Badge>Automatic</Badge>}</span>],
              ['Start date', s.start_date ? fmtDate(s.start_date) : 'Not set'],
              ['End date', s.end_date ? fmtDate(s.end_date) : 'Not set'],
              ['Expected start', s.expected_start_date ? `${fmtDate(s.expected_start_date)} (${labelOf(s.expected_start_source)})` : null],
              ['Courses', s.courses.filter(c => c.is_active).length],
            ]} />
            {!s.start_date && <Notice tone="info">No dates yet. Dates are never guessed: upload the academic calendar or enter the dates.</Notice>}
          </Card>

          <Card title="Academic calendar" className="mt" actions={can('calendar.upload') && <Button size="sm" icon={Upload} onClick={() => setUpload(true)}>Upload calendar</Button>}>
            <Async state={cals}>
              {c => (
                <>
                  {c.current ? (
                    <>
                      <p>Confirmed version {c.current.version_no} ({c.current.original_name}) — confirmed {fmtDateTime(c.current.confirmed_at)} by {c.current.confirmed_by_name || '—'}.
                        {' '}<a href={`/api/calendars/${c.current.id}/file?inline=1`} target="_blank" rel="noreferrer">View file</a></p>
                      <Table dense rows={c.current.events || []} columns={[
                        { key: 'start_date', label: 'Date', render: e => `${fmtDate(e.start_date)}${e.end_date && e.end_date !== e.start_date ? ` – ${fmtDate(e.end_date)}` : ''}`, nowrap: true },
                        { key: 'title', label: 'Event' }, { key: 'kind', label: 'Type', render: e => labelOf(e.kind) },
                      ]} />
                    </>
                  ) : <p className="muted">No confirmed calendar.</p>}
                  {c.versions.length > 0 && (
                    <>
                      <div className="section-title">All versions</div>
                      <Table dense rows={c.versions} columns={[
                        { key: 'version_no', label: 'Version', render: v => <Link to={`/calendar/${v.id}`}>v{v.version_no}</Link> },
                        { key: 'original_name', label: 'File' },
                        { key: 'uploaded_at', label: 'Uploaded', render: v => `${fmtDateTime(v.uploaded_at)} · ${v.uploaded_by_name || ''}` },
                        { key: 'status', label: 'Status', render: v => <StatusBadge status={v.status} /> },
                      ]} />
                    </>
                  )}
                </>
              )}
            </Async>
          </Card>

          <Card title="Courses" className="mt" pad={false}>
            <Table rows={s.courses} rowClass={c => (c.is_active ? '' : 'row-muted')}
              columns={[
                { key: 'course_code', label: 'Course', render: c => <Link to={`/courses/${c.id}`}><b>{c.course_code}</b> {c.title}</Link> },
                { key: 'type', label: 'Type', render: c => `${COURSE_TYPES[c.course_type] || c.course_type}${c.option_group ? ' · Optional' : ''}` },
                { key: 'credit', label: 'Credit', className: 'right' },
                { key: 'teachers', label: 'Teachers', render: c => (
                  <div>
                    {c.teachers.length ? c.teachers.map(t => (
                      <div key={t.id} className="small">{t.name}{t.dept_name ? ` (${t.dept_name})` : ''} <Badge tone={t.source === 'ROUTINE' ? 'blue' : 'gray'}>{labelOf(t.source)}</Badge>
                        {can('courses.edit') && t.source !== 'ROUTINE' && <button className="link-btn small" onClick={() => removeAssignment(c, t)}> remove</button>}</div>
                    )) : <span className="muted small">Not assigned</span>}
                    {can('courses.edit') && c.is_active ? <button className="link-btn small" onClick={() => setAssignFor(c)}>+ assign</button> : null}
                  </div>) },
                { key: 'student_count', label: 'Students', className: 'right' },
                { key: 'active', label: 'Active', render: c => c.option_group && can('courses.edit')
                  ? <Button size="sm" variant="secondary" disabled={busy} onClick={() => toggleCourse(c)}>{c.is_active ? 'Deactivate' : 'Activate'}</Button>
                  : (c.is_active ? 'Yes' : 'No') },
              ]} />
          </Card>

          <Card title="Status history" className="mt">
            <Table dense rows={s.statusLog} empty="No status changes yet." columns={[
              { key: 'created_at', label: 'When', render: l => fmtDateTime(l.created_at), nowrap: true },
              { key: 'change', label: 'Change', render: l => `${labelOf(l.from_status || '—')} → ${labelOf(l.to_status)}` },
              { key: 'trigger', label: 'Trigger', render: l => labelOf(l.trigger) },
              { key: 'note', label: 'Note' },
            ]} />
          </Card>

          {editDates && <DatesModal s={s} onClose={() => setEditDates(false)} onSaved={() => { setEditDates(false); state.reload(); }} />}
          {upload && <CalendarUpload semester={s} onClose={() => setUpload(false)} />}
          {assignFor && <AssignTeacher course={assignFor} onClose={() => setAssignFor(null)} onSaved={() => { setAssignFor(null); state.reload(); }} />}
        </Page>
      )}
    </Async>
  );
}

function DatesModal({ s, onClose, onSaved }) {
  const form = useForm({ start_date: s.start_date || '', end_date: s.end_date || '' });
  const [submit, busy] = useSubmit(form);
  const save = async () => {
    const r = await submit(() => api.patch(`/api/semesters/${s.id}/dates`, { ...form.values, version: s.version }), 'Dates saved; status re-checked.');
    if (r) onSaved();
  };
  return (
    <Modal title={`Dates · ${s.name}`} onClose={onClose} small footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={busy} onClick={save}>Save</Button></>}>
      <div className="form-grid">
        <Field label="Start date" error={form.errors.start_date}><input type="date" {...form.bind('start_date')} /></Field>
        <Field label="End date" error={form.errors.end_date}><input type="date" {...form.bind('end_date')} /></Field>
      </div>
      <p className="small muted mt">Only enter official dates. The status (upcoming / running / completed) follows these dates automatically.</p>
    </Modal>
  );
}

function CalendarUpload({ semester, onClose }) {
  const navigate = useNavigate();
  const ai = useAsync(() => api.get('/api/calendar/ai'), []);
  const [file, setFile] = useState(null);
  const [useAI, setUseAI] = useState(false);
  const [note, setNote] = useState('');
  const [run, busy] = useAction();
  const send = async () => {
    const c = await run(() => api.upload(`/api/semesters/${semester.id}/calendars`, { file, useAI: useAI ? 'true' : 'false', note }), 'Calendar uploaded. Review the extracted dates.');
    if (c) navigate(`/calendar/${c.id}`);
  };
  return (
    <Modal title={`Upload academic calendar · ${semester.name}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={busy} disabled={!file} onClick={send}>Upload and extract</Button></>}>
      <div className="stack">
        <Field label="Calendar file" hint="PDF or Word (.docx/.doc), as issued by the administration. Scanned PDFs have no readable text: enter their dates by hand in the review."><input type="file" accept=".pdf,.docx,.doc" onChange={e => setFile(e.target.files[0] || null)} /></Field>
        {ai.data && ai.data.enabled && <label className="check"><input type="checkbox" checked={useAI} onChange={e => setUseAI(e.target.checked)} /> Use AI-assisted extraction (Claude). Every value is still shown for review.</label>}
        <Field label="Note (optional)"><input value={note} onChange={e => setNote(e.target.value)} /></Field>
        <Notice tone="info">Nothing changes until an Admin reviews and confirms the extracted dates.</Notice>
      </div>
    </Modal>
  );
}

function AssignTeacher({ course, onClose, onSaved }) {
  const teachers = useAsync(() => api.get('/api/teachers'), []);
  const depts = useAsync(() => api.get('/api/external/departments'), []);
  const [mode, setMode] = useState('dept');
  const [dept, setDept] = useState('');
  const ext = useAsync(() => (dept ? api.get(`/api/external/departments/${encodeURIComponent(dept)}/teachers`) : Promise.resolve([])), [dept]);
  const [teacherId, setTeacherId] = useState('');
  const [run, busy] = useAction();
  const save = async () => {
    const body = mode === 'dept' ? { teacher_id: teacherId } : { external_teacher_id: teacherId };
    const r = await run(() => api.post(`/api/courses/${course.id}/assignments`, body), 'Teacher assigned.');
    if (r) onSaved();
  };
  return (
    <Modal title={`Assign a teacher · ${course.course_code}`} onClose={onClose} small
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={busy} disabled={!teacherId} onClick={save}>Assign</Button></>}>
      <div className="stack">
        <div className="row">
          <label className="check"><input type="radio" checked={mode === 'dept'} onChange={() => { setMode('dept'); setTeacherId(''); }} /> CSE teacher</label>
          <label className="check"><input type="radio" checked={mode === 'ext'} onChange={() => { setMode('ext'); setTeacherId(''); }} /> Teacher of another department</label>
        </div>
        {mode === 'dept' ? (
          <Field label="Teacher (official directory)">
            <select value={teacherId} onChange={e => setTeacherId(e.target.value)}>
              <option value="">Choose…</option>
              {(teachers.data || []).map(t => <option key={t.id} value={t.id}>{t.name} — {t.designation}</option>)}
            </select>
          </Field>
        ) : (
          <>
            <Field label="Department" hint={depts.data && !depts.data.length ? 'No other departments loaded yet. An Admin can load them from Teacher sync.' : undefined}>
              <select value={dept} onChange={e => { setDept(e.target.value); setTeacherId(''); }}>
                <option value="">Choose…</option>
                {(depts.data || []).map(d => <option key={d.code} value={d.code}>{d.name}</option>)}
              </select>
            </Field>
            <Field label="Teacher">
              <select value={teacherId} onChange={e => setTeacherId(e.target.value)} disabled={!dept}>
                <option value="">Choose…</option>
                {(ext.data || []).map(t => <option key={t.id} value={t.id}>{t.name}{t.designation ? ` — ${t.designation}` : ''}</option>)}
              </select>
            </Field>
          </>
        )}
        <p className="small muted">Teachers placed in the published routine are assigned automatically; use this for courses outside the weekly routine.</p>
      </div>
    </Modal>
  );
}
