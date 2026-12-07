import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { api, COURSE_TYPES, fmtDay, fmtNum, fmtTime, labelOf, todayDhaka } from '../lib.js';
import { Async, Badge, Button, Card, Empty, Field, KV, Notice, Page, Table, Tabs, useAction, useAsync, useDialog } from '../ui.jsx';
import { CourseResources } from './Resources.jsx';
import { AttendanceGrid } from './Attendance.jsx';
import { AssessmentView } from './Assessment.jsx';

export function MyCourses() {
  const { user } = useAuth();
  if (user.role === 'TEACHER' || user.role === 'STUDENT') return <OwnCourses role={user.role} />;
  return <AllCourses />;
}

function OwnCourses({ role }) {
  const navigate = useNavigate();
  const state = useAsync(() => api.get('/api/courses/mine'), []);
  return (
    <Page title="My courses" subtitle={role === 'TEACHER' ? 'Courses assigned to you (through the published routine or by the department).' : 'Courses of your current and past semesters.'}>
      <Card pad={false}>
        <Async state={state}>
          {rows => (
            <Table rows={rows} onRowClick={c => navigate(`/courses/${c.id}`)} empty="No courses yet."
              columns={[
                { key: 'course_code', label: 'Course', render: c => <><b>{c.course_code}</b> {c.title}</> },
                { key: 'type', label: 'Type', render: c => COURSE_TYPES[c.course_type] || c.course_type },
                { key: 'credit', label: 'Credit', className: 'right', render: c => fmtNum(c.credit) },
                { key: 'semester', label: 'Semester', render: c => `${c.session_name} · ${c.semester_name}` },
                { key: 'status', label: 'Status', render: c => <Badge tone={c.semester_status === 'RUNNING' ? 'green' : 'gray'}>{c.semester_status === 'RUNNING' ? 'Running' : c.semester_status === 'UPCOMING' ? 'Upcoming' : 'Completed'}</Badge> },
                role === 'TEACHER' && { key: 'held', label: 'Classes held', className: 'right', render: c => c.classes_held ?? '—' },
              ].filter(Boolean)} />
          )}
        </Async>
      </Card>
    </Page>
  );
}

function AllCourses() {
  const navigate = useNavigate();
  const sessions = useAsync(() => api.get('/api/sessions'), []);
  const semesters = useAsync(() => api.get('/api/semesters'), []);
  const [sessId, setSessId] = useState('');
  const [semId, setSemId] = useState('');
  const semsOf = sid => (semesters.data || []).filter(x => x.session_id === sid);
  useEffect(() => {
    if (!semId && semesters.data && semesters.data.length) {
      const r = semesters.data.find(s => s.status === 'RUNNING') || semesters.data[0];
      setSessId(r.session_id);
      setSemId(r.id);
    }
  }, [semesters.data, semId]);
  // Sessions: running (in progress), previous (every semester completed or archived) and not started yet.
  const sessionGroup = sid => {
    const st = semsOf(sid).map(x => x.status);
    if (st.length && st.every(x => x === 'COMPLETED' || x === 'ARCHIVED')) return 'previous';
    if (!st.length || st.every(x => x === 'UPCOMING')) return 'new';
    return 'running';
  };
  const SESSION_GROUPS = [['running', 'Running sessions'], ['previous', 'Previous sessions'], ['new', 'Not started yet']];
  const SEMESTER_GROUPS = [['Running', ['RUNNING']], ['Previous', ['COMPLETED', 'ARCHIVED']], ['Upcoming', ['UPCOMING']]];
  const pickSession = sid => {
    setSessId(sid);
    const list = semsOf(sid);
    const r = list.find(x => x.status === 'RUNNING') || [...list].reverse().find(x => x.status === 'COMPLETED' || x.status === 'ARCHIVED') || list[0];
    setSemId(r ? r.id : '');
  };
  const courses = useAsync(() => (semId ? api.get(`/api/semesters/${semId}/courses`) : Promise.resolve([])), [semId]);
  return (
    <Page title="Courses" subtitle="Courses offered in each semester, from the master syllabus. Open a course for its teachers, attendance, assessment and resources.">
      <div className="filters">
        <Field label="Session">
          <select value={sessId} onChange={e => pickSession(e.target.value)}>
            {SESSION_GROUPS.map(([g, label]) => {
              const list = (sessions.data || []).filter(s => sessionGroup(s.id) === g);
              return list.length ? <optgroup key={g} label={label}>{list.map(s => <option key={s.id} value={s.id}>Session {s.name}</option>)}</optgroup> : null;
            })}
          </select>
        </Field>
        <Field label="Semester">
          <select value={semId} onChange={e => setSemId(e.target.value)}>
            {SEMESTER_GROUPS.map(([label, statuses]) => {
              const list = semsOf(sessId).filter(x => statuses.includes(x.status));
              return list.length ? <optgroup key={label} label={label}>{list.map(x => <option key={x.id} value={x.id}>{x.name} ({labelOf(x.status)})</option>)}</optgroup> : null;
            })}
          </select>
        </Field>
      </div>
      <Card pad={false}>
        <Async state={courses}>
          {rows => (
            <Table rows={rows} onRowClick={c => navigate(`/courses/${c.id}`)} rowClass={c => (c.is_active ? '' : 'row-muted')} empty="No courses."
              columns={[
                { key: 'course_code', label: 'Course', render: c => <><b>{c.course_code}</b> {c.title}</> },
                { key: 'type', label: 'Type', render: c => `${COURSE_TYPES[c.course_type] || c.course_type}${c.option_group ? ' · Optional' : ''}` },
                { key: 'credit', label: 'Credit', className: 'right', render: c => fmtNum(c.credit) },
                { key: 'teachers', label: 'Teachers', render: c => (c.teachers.length ? c.teachers.map(t => t.name).join(', ') : <span className="muted">Not assigned</span>) },
                { key: 'student_count', label: 'Students', className: 'right' },
                { key: 'active', label: 'Active', render: c => (c.is_active ? 'Yes' : 'No') },
              ]} />
          )}
        </Async>
      </Card>
    </Page>
  );
}

export function CourseDetail() {
  const { id, tab: tabParam } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const state = useAsync(() => api.get(`/api/courses/${id}`), [id]);
  const tab = tabParam || 'overview';
  const setTab = t => navigate(t === 'overview' ? `/courses/${id}` : `/courses/${id}/${t}`, { replace: true });
  return (
    <Async state={state}>
      {c => {
        const showData = c.canViewCourseData !== false;
        return (
          <Page title={`${c.course_code} · ${c.title}`} subtitle={`${c.session_name} · ${c.semester_name} · ${COURSE_TYPES[c.course_type] || c.course_type} · ${fmtNum(c.credit)} credit`}
            back={{ to: '/courses', label: 'Courses' }}
            actions={c.canTeach && c.semester_status === 'RUNNING' && <>
              <Link className="btn btn-primary" to={`/attendance/${c.id}`}>Take attendance</Link>
              {c.course_type === 'THEORY' && <Link className="btn btn-secondary" to={`/assessment/${c.id}`}>Assessment</Link>}
            </>}>
            <Tabs value={tab} onChange={setTab} tabs={[
              { key: 'overview', label: 'Overview' },
              { key: 'classes', label: 'Classes' },
              showData && { key: 'attendance', label: 'Attendance' },
              showData && c.course_type === 'THEORY' && { key: 'assessment', label: 'Assessment' },
              { key: 'resources', label: 'Resources' },
              user.role !== 'STAFF' && { key: 'discussion', label: 'Discussion' },
            ]} />
            {tab === 'overview' && <Overview c={c} />}
            {tab === 'classes' && <CourseClasses c={c} />}
            {tab === 'attendance' && <AttendanceGrid offeringId={c.id} />}
            {tab === 'assessment' && <AssessmentView offeringId={c.id} embedded />}
            {tab === 'resources' && <CourseResources offeringId={c.id} />}
            {tab === 'discussion' && <Discussion offeringId={c.id} />}
          </Page>
        );
      }}
    </Async>
  );
}

function Overview({ c }) {
  return (
    <div className="stack">
      <Card>
        <KV items={[
          ['Course code', c.course_code], ['Credit', fmtNum(c.credit)], ['Contact hours', c.contact_hours_text], ['Weekly hours in routine', c.required_weekly_hours],
          ['Prerequisite', c.prerequisite], ['Students enrolled', c.student_count], ['Semester status', c.semester_status && c.semester_status.toLowerCase()],
        ]} />
      </Card>
      <Card title="Teachers">
        {c.teachers.length ? (
          <ul className="list">{c.teachers.map(t => (
            <li key={t.id}>{t.teacher_id ? <Link to={`/teachers/${t.teacher_id}`}><b>{t.name}</b></Link> : <b>{t.name}</b>}
              <div className="small muted">{[t.designation, t.dept_name, t.email].filter(Boolean).join(' · ')}</div></li>
          ))}</ul>
        ) : <Empty>No teacher assigned yet.</Empty>}
      </Card>
      {c.description && (
        <Card title="Syllabus content">
          <p className="pre-line">{c.description}</p>
          {c.syllabus_version_id && <a className="small" href={`/api/syllabus/versions/${c.syllabus_version_id}/terms/${c.term_code}/file?inline=1`} target="_blank" rel="noreferrer">Open the official syllabus pages (PDF)</a>}
        </Card>
      )}
    </div>
  );
}

/** Today's and future (or past) dates of a course. The assigned teacher can cancel several of their own dates at once and restore them. */
export function CourseClasses({ c }) {
  const { user } = useAuth();
  const canCancel = user.role === 'TEACHER' && c.canTeach;
  const open = x => new Date(x.end_at) > new Date();
  const mine = x => canCancel && x.teacher_id === user.teacher_id && open(x);
  const [from] = useState(() => todayDhaka());
  const [showPast, setShowPast] = useState(false);
  const state = useAsync(() => api.get(`/api/courses/${c.id}/classes`), [c.id]);
  const [selected, setSelected] = useState(new Set());
  const [run, busy] = useAction();
  const dialog = useDialog();
  const rows = useMemo(() => (state.data || []).filter(x => (showPast ? x.class_date < from : x.class_date >= from)), [state.data, showPast, from]);
  const toggle = id2 => setSelected(s => { const n = new Set(s); if (n.has(id2)) n.delete(id2); else n.add(id2); return n; });
  const cancelSelected = async () => {
    const reason = await dialog({ title: `Cancel ${selected.size} class(es)?`, message: 'Only the selected dates are cancelled; the routine and other dates stay as they are. Students are notified immediately.', input: 'Reason (optional, shown to students)', multiline: true, danger: true, confirmLabel: 'Cancel classes' });
    if (reason === null) return;
    const r = await run(() => api.post('/api/classes/cancel', { ids: [...selected], reason: reason || undefined }), 'Classes cancelled and students notified.');
    if (r) { setSelected(new Set()); state.reload(); }
  };
  const restore = async x => {
    const r = await run(() => api.post(`/api/classes/${x.id}/restore`, {}), 'Class restored; students were notified.');
    if (r) state.reload();
  };
  return (
    <Card pad={false} title={showPast ? 'Past classes' : 'Upcoming classes'} actions={<>
      <Button size="sm" variant="secondary" onClick={() => { setShowPast(p => !p); setSelected(new Set()); }}>{showPast ? 'Show upcoming' : 'Show past'}</Button>
      {canCancel && !showPast && <Button size="sm" variant="danger" disabled={!selected.size} busy={busy} onClick={cancelSelected}>Cancel selected</Button>}
    </>}>
      <Async state={state}>
        {() => (
          <Table rows={rows} empty={showPast ? 'No past classes.' : 'No upcoming classes. Classes appear once a routine is published.'}
            columns={[
              canCancel && !showPast && { key: 'sel', label: '', render: x => x.status === 'SCHEDULED' && mine(x) && !x.attendance_started_at && <input type="checkbox" checked={selected.has(x.id)} onChange={() => toggle(x.id)} aria-label={`Select ${x.class_date}`} /> },
              { key: 'class_date', label: 'Date', nowrap: true, render: x => fmtDay(x.class_date) },
              { key: 'time', label: 'Time', nowrap: true, render: x => `${fmtTime(x.start_time)}–${fmtTime(x.end_time)}` },
              { key: 'room', label: 'Room' },
              { key: 'teacher_name', label: 'Teacher', render: x => x.teacher_name || x.ext_teacher_name || '—' },
              { key: 'status', label: 'Status', render: x => <Badge tone={x.status === 'CANCELLED' ? 'red' : x.student_status && x.student_status.code === 'HELD' ? 'green' : 'blue'}>{x.student_status ? x.student_status.label : x.status}</Badge> },
              canCancel && !showPast && { key: 'act', label: '', render: x => x.status === 'CANCELLED' && mine(x) && <Button size="sm" variant="secondary" disabled={busy} onClick={() => restore(x)}>Restore</Button> },
            ].filter(Boolean)} />
        )}
      </Async>
      {canCancel && <div className="card-body small muted">Tick the dates to cancel, then “Cancel selected”. To confirm a class or report a delay, open it from “My classes”.</div>}
    </Card>
  );
}

function Discussion({ offeringId }) {
  const state = useAsync(() => api.get(`/api/courses/${offeringId}/room`), [offeringId]);
  return (
    <Async state={state}>
      {room => room ? (
        <Card><p>Course discussion room: <b>{room.name}</b></p><Link className="btn btn-primary" to={`/rooms/${room.id}`}>Open discussion</Link></Card>
      ) : <Notice>No discussion room for this course.</Notice>}
    </Async>
  );
}
