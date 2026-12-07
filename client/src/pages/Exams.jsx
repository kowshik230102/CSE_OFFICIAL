import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { History, Pencil, Printer, Trash2 } from 'lucide-react';
import { useAuth, useCan } from '../auth.jsx';
import { api, fmtDateTime, fmtDayYear, fmtTime, labelOf, qs } from '../lib.js';
import { Async, Badge, Button, Card, Empty, Field, Modal, Notice, Page, StatusBadge, Table, Tabs, useAction, useAsync, useDialog, useForm, useSubmit } from '../ui.jsx';
import { SemesterSelect } from '../shared.jsx';

const TYPES = [{ key: 'THEORY', label: 'Theory exams' }, { key: 'LAB', label: 'Lab exams' }];

export function Exams() {
  const can = useCan();
  const manage = can('routine.manage');
  const [tab, setTab] = useState(manage ? 'schedule' : 'view');
  return (
    <Page title="Exam routine" subtitle={manage ? 'Schedule theory and lab exams per semester, then publish them to students and teachers.' : 'Published exam schedule.'}>
      {manage && <Tabs value={tab} onChange={setTab} tabs={[{ key: 'schedule', label: 'Schedule exams' }, { key: 'view', label: 'Exam routine' }]} />}
      {tab === 'schedule' ? <ExamBoard /> : <ExamList manage={manage} />}
    </Page>
  );
}

function ExamBoard() {
  const sessions = useAsync(() => api.get('/api/sessions'), []);
  const semesters = useAsync(() => api.get('/api/semesters'), []);
  const [sessionId, setSessionId] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [type, setType] = useState('THEORY');
  const [editing, setEditing] = useState(null); // { course } or { exam }
  const [historyOf, setHistoryOf] = useState(null);
  const [run, busy] = useAction();
  const dialog = useDialog();
  useEffect(() => {
    if (!sessionId && sessions.data && sessions.data.length) setSessionId((sessions.data.find(s => s.status !== 'ARCHIVED') || sessions.data[0]).id);
  }, [sessions.data, sessionId]);
  const board = useAsync(() => (sessionId || semesterId ? api.get(`/api/exams/board${qs({ session_id: sessionId, semester_id: semesterId, exam_type: type })}`) : Promise.resolve(null)), [sessionId, semesterId, type]);
  const sems = (semesters.data || []).filter(s => !sessionId || s.session_id === sessionId);

  const remove = async e => {
    if (!(await dialog({ title: `Remove ${e.course_code} from the exam routine?`, message: e.status === 'PUBLISHED' ? 'This entry is published: students and teachers are told it was withdrawn. The course goes back to the pending list.' : 'The course goes back to the pending list.', danger: true, confirmLabel: 'Remove' }))) return;
    const r = await run(() => api.del(`/api/exams/${e.id}`), 'Entry removed.');
    if (r) board.reload();
  };
  const publish = async b => {
    const drafts = b.scheduled.filter(e => e.status === 'DRAFT').length;
    if (!(await dialog({ title: `Publish ${drafts} exam entr${drafts === 1 ? 'y' : 'ies'}?`, message: `${b.semester.session_name} · ${b.semester.name}. Students of the semester and the course teachers are notified.${b.pending.length ? `\n\n${b.pending.length} course(s) are still pending and will not be published.` : ''}`, confirmLabel: 'Publish' }))) return;
    const r = await run(() => api.post('/api/exams/publish', { semester_id: b.semester.id, exam_type: type }), x => `Published ${x.published} entr${x.published === 1 ? 'y' : 'ies'}.`);
    if (r) board.reload();
  };

  return (
    <>
      <div className="filters">
        <Field label="Session">
          <select value={sessionId} onChange={e => { setSessionId(e.target.value); setSemesterId(''); }}>
            {(sessions.data || []).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
        <Field label="Semester" hint="Automatic: the running semester, else the next upcoming one.">
          <select value={semesterId} onChange={e => setSemesterId(e.target.value)}>
            <option value="">Automatic</option>
            {sems.map(s => <option key={s.id} value={s.id}>{s.name} ({labelOf(s.status)})</option>)}
          </select>
        </Field>
        <Field label="Exam type">
          <select value={type} onChange={e => setType(e.target.value)}>{TYPES.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}</select>
        </Field>
      </div>
      <Notice tone="info">Viva and project courses are not listed here. Whether they need an exam-routine entry is a department decision to confirm.</Notice>
      <Async state={board}>
        {b => (!b || !b.semester ? <Empty>No semester found for this session.</Empty> : (
          <div className="grid-2">
            <Card title={`Pending courses · ${b.semester.name}`}>
              {b.pending.length ? (
                <ul className="list">
                  {b.pending.map(o => (
                    <li key={o.id} className="row-between">
                      <div><b>{o.course_code}</b> {o.title}<div className="small muted">{o.credit} credit · {labelOf(o.course_type)}</div></div>
                      <Button size="sm" onClick={() => setEditing({ course: o })}>Schedule</Button>
                    </li>
                  ))}
                </ul>
              ) : <Empty>Every {type === 'LAB' ? 'lab' : 'theory'} course of this semester is scheduled.</Empty>}
            </Card>
            <Card title="Scheduled" actions={b.scheduled.some(e => e.status === 'DRAFT') && <Button size="sm" busy={busy} onClick={() => publish(b)}>Publish drafts</Button>}>
              <Table dense rows={b.scheduled} empty="Nothing scheduled yet." columns={[
                { key: 'exam_date', label: 'Date', nowrap: true, render: e => fmtDayYear(e.exam_date) },
                { key: 'time', label: 'Time', nowrap: true, render: e => `${fmtTime(e.start_time)}–${fmtTime(e.end_time)}` },
                { key: 'course_code', label: 'Course', render: e => <><b>{e.course_code}</b><div className="small muted">{e.course_title}</div></> },
                { key: 'room', label: 'Room' },
                { key: 'status', label: 'Status', render: e => <StatusBadge status={e.status} /> },
                { key: 'act', label: '', nowrap: true, render: e => (
                  <div className="row">
                    <button className="icon-btn" title="Edit" aria-label="Edit" onClick={() => setEditing({ exam: e })}><Pencil size={15} /></button>
                    <button className="icon-btn" title="History" aria-label="History" onClick={() => setHistoryOf(e)}><History size={15} /></button>
                    <button className="icon-btn" title="Remove" aria-label="Remove" onClick={() => remove(e)}><Trash2 size={15} /></button>
                  </div>
                ) },
              ]} />
              {b.scheduled.some(e => e.status === 'PUBLISHED') && <p className="small muted mt-s">Editing a published entry notifies the students and teachers immediately.</p>}
            </Card>
          </div>
        ))}
      </Async>
      {editing && <ExamForm type={type} target={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); board.reload(); }} />}
      {historyOf && <ExamHistory exam={historyOf} onClose={() => setHistoryOf(null)} />}
    </>
  );
}

function ExamForm({ type, target, onClose, onSaved }) {
  const { publicSettings } = useAuth();
  const rooms = useMemo(() => {
    const r = (publicSettings && publicSettings.routine) || {};
    return [...(type === 'LAB' ? r.labRooms || [] : []), ...(r.theoryRooms || [])];
  }, [publicSettings, type]);
  const e = target.exam;
  const form = useForm(e ? { exam_date: e.exam_date, start_time: e.start_time, end_time: e.end_time, room: e.room } : { exam_date: '', start_time: '10:00', end_time: '13:00', room: '' });
  const [submit, busy] = useSubmit(form);
  const save = async () => {
    const v = form.values;
    const r = await submit(() => (e ? api.patch(`/api/exams/${e.id}`, { ...v, version: e.version }) : api.post('/api/exams', { ...v, offering_id: target.course.id, exam_type: type })), e ? 'Exam entry updated.' : 'Exam scheduled as a draft.');
    if (r) onSaved();
  };
  const c = e ? { course_code: e.course_code, title: e.course_title } : target.course;
  return (
    <Modal title={`${e ? 'Edit' : 'Schedule'} ${c.course_code}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={busy} onClick={save}>Save</Button></>}>
      <p className="muted">{c.title}</p>
      <div className="form-grid">
        <Field label="Date" error={form.errors.exam_date}><input type="date" {...form.bind('exam_date')} /></Field>
        <Field label="Room" error={form.errors.room}><input list="exam-rooms" {...form.bind('room')} /><datalist id="exam-rooms">{rooms.map(r => <option key={r} value={r} />)}</datalist></Field>
        <Field label="Start" error={form.errors.start_time}><input type="time" {...form.bind('start_time')} /></Field>
        <Field label="End" error={form.errors.end_time}><input type="time" {...form.bind('end_time')} /></Field>
      </div>
      <p className="small muted mt">The system blocks two exams of the same semester at the same time and two exams in the same room at the same time.</p>
    </Modal>
  );
}

function ExamHistory({ exam, onClose }) {
  const state = useAsync(() => api.get(`/api/exams/${exam.id}/history`), [exam.id]);
  return (
    <Modal title={`History · ${exam.course_code}`} onClose={onClose} wide>
      <Async state={state}>
        {rows => (rows.length ? (
          <ul className="list">{rows.map(h => <li key={h.id}><div className="row-between"><b>{labelOf(h.action)}</b><span className="small muted">{fmtDateTime(h.created_at)}</span></div><div className="small">{h.summary}</div><div className="small muted">{h.actor_name} ({labelOf(h.actor_role)})</div></li>)}</ul>
        ) : <Empty>No history.</Empty>)}
      </Async>
    </Modal>
  );
}

function ExamList({ manage }) {
  const { user } = useAuth();
  const sessions = useAsync(() => (user.role === 'STUDENT' ? Promise.resolve([]) : api.get('/api/sessions')), [user.role]);
  const semesters = useAsync(() => (user.role === 'STUDENT' ? Promise.resolve([]) : api.get('/api/semesters')), [user.role]);
  const [semesterId, setSemesterId] = useState('');
  const [type, setType] = useState('');
  const [drafts, setDrafts] = useState(false);
  const state = useAsync(() => api.get(`/api/exams${qs({ semester_id: semesterId, exam_type: type, include_drafts: manage && drafts ? '1' : '' })}`), [semesterId, type, drafts, manage]);
  const groups = useMemo(() => {
    const m = new Map();
    for (const e of state.data || []) {
      const k = `${e.session_name} · ${e.semester_name}`;
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(e);
    }
    return [...m.entries()];
  }, [state.data]);
  return (
    <>
      <div className="filters">
        {user.role !== 'STUDENT' && (
          <Field label="Semester"><SemesterSelect sessions={sessions.data} semesters={semesters.data} value={semesterId} onChange={setSemesterId} allowEmpty="All semesters" /></Field>
        )}
        <Field label="Type">
          <select value={type} onChange={e => setType(e.target.value)}><option value="">Theory and lab</option>{TYPES.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}</select>
        </Field>
        {manage && <label className="check" style={{ alignSelf: 'flex-end' }}><input type="checkbox" checked={drafts} onChange={e => setDrafts(e.target.checked)} /> Include drafts</label>}
        <Link className="btn btn-secondary" style={{ alignSelf: 'flex-end' }} to={`/print/exams${qs({ semester_id: semesterId, exam_type: type, drafts: manage && drafts ? '1' : '' })}`} target="_blank"><Printer size={15} /> Print</Link>
      </div>
      <Async state={state}>
        {() => (groups.length ? groups.map(([title, rows]) => (
          <Card key={title} title={title} className="mb" pad={false}>
            <Table dense rows={rows} columns={[
              { key: 'exam_date', label: 'Date', nowrap: true, render: e => fmtDayYear(e.exam_date) },
              { key: 'time', label: 'Time', nowrap: true, render: e => `${fmtTime(e.start_time)}–${fmtTime(e.end_time)}` },
              { key: 'course_code', label: 'Course code' },
              { key: 'course_title', label: 'Course title' },
              { key: 'exam_type', label: 'Type', render: e => labelOf(e.exam_type) },
              { key: 'room', label: 'Room' },
              manage && { key: 'status', label: 'Status', render: e => (e.status === 'PUBLISHED' ? <Badge tone="green">Published</Badge> : <Badge tone="amber">Draft</Badge>) },
            ].filter(Boolean)} />
          </Card>
        )) : <Empty>No exams have been published{user.role === 'STUDENT' ? ' for your session' : ''} yet.</Empty>)}
      </Async>
    </>
  );
}
