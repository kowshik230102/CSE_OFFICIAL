import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { api, fmtDate, fmtDayYear, fmtPct, fmtTime, labelOf, onEvent } from '../lib.js';
import { Async, Badge, Card, Empty, Notice, Page, Stat, StatusBadge, Table, useAsync } from '../ui.jsx';
import { ClassCard, NotificationItem, RoutineGrid, TeacherLegend } from '../shared.jsx';
import { useEffect } from 'react';

export function Home() {
  const { user } = useAuth();
  const state = useAsync(() => api.get('/api/home'), []);
  useEffect(() => {
    const offs = ['class-status', 'notification', 'attendance', 'assessment'].map(n => onEvent(n, () => state.reload()));
    return () => offs.forEach(f => f());
  }, [state.reload]);
  return (
    <Async state={state}>
      {d => d.role === 'ADMIN' ? <AdminHome d={d} user={user} /> : d.role === 'TEACHER' ? <TeacherHome d={d} user={user} reload={state.reload} />
        : d.role === 'STAFF' ? <StaffHome d={d} user={user} /> : <StudentHome d={d} user={user} />}
    </Async>
  );
}

function Notifications({ items }) {
  return (
    <Card title="Recent notifications" actions={<Link to="/notifications" className="small">All notifications</Link>}>
      {items && items.length ? <ul className="list">{items.map(n => <NotificationItem key={n.id} n={n} />)}</ul> : <Empty>No notifications.</Empty>}
    </Card>
  );
}

function NoticesCard({ notices }) {
  return (
    <Card title="Notice board" actions={<Link to="/notices" className="small">All notices</Link>}>
      {notices && notices.length ? (
        <ul className="list">{notices.map(n => (
          <li key={n.id}><Link to={`/notices/${n.id}`} className="list-item-title">{n.is_pinned ? '📌 ' : ''}{n.title}</Link>
            <div className="small muted">{fmtDate(n.created_at)} · {n.author_name}{n.session_name ? ` · Session ${n.session_name}` : ''}</div></li>
        ))}</ul>
      ) : <Empty>No notices.</Empty>}
    </Card>
  );
}

function AdminHome({ d, user }) {
  const o = d.overview;
  return (
    <Page title={`Welcome, ${user.display_name}`} subtitle="Department overview">
      <div className="stats">
        <Stat label="Active students" value={o.totals.students} to="/students" />
        <Stat label="Teachers (official directory)" value={o.totals.teachers} to="/teachers" />
        <Stat label="Active sessions" value={o.totals.activeSessions} to="/sessions" />
        <Stat label="Running semesters" value={o.totals.runningSemesters} to="/sessions" />
        <Stat label="Courses running" value={o.totals.activeCourses} to="/courses" />
        <Stat label="Waiting for approval" value={o.pending.total} to="/admin/approvals" tone={o.pending.total ? 'amber' : undefined} />
      </div>
      {o.alerts && o.alerts.length > 0 && (
        <Card title="Needs attention" className="mb">
          <ul className="list">
            {o.alerts.map((a, i) => (
              <li key={i} className="row"><AlertTriangle size={16} color={a.level === 'error' ? '#b91c1c' : '#b45309'} />
                {a.link ? <Link to={a.link}>{a.text}</Link> : a.text}</li>
            ))}
          </ul>
        </Card>
      )}
      <div className="grid-2 mt">
        <Card title="Running semesters">
          <Table rows={o.running} empty="No semester is running. Set semester dates or confirm an academic calendar."
            columns={[
              { key: 'session_name', label: 'Session' },
              { key: 'name', label: 'Semester', render: s => <Link to={`/semesters/${s.id}`}>{s.name}</Link> },
              { key: 'dates', label: 'Dates', render: s => `${fmtDate(s.start_date)} – ${fmtDate(s.end_date)}`, nowrap: true },
              { key: 'courses', label: 'Courses', className: 'right' },
              { key: 'students', label: 'Students', className: 'right' },
            ]} />
        </Card>
        <Notifications items={d.notifications} />
      </div>
    </Page>
  );
}

function slotSemesters(slots) {
  const m = new Map();
  for (const s of slots || []) if (!m.has(s.semester_id)) m.set(s.semester_id, { semester_id: s.semester_id, short_term: s.short_term, name: s.semester_name, session_name: s.session_name, year_no: s.year_no, term_no: s.term_no });
  return [...m.values()].sort((a, b) => (a.year_no - b.year_no) || (a.term_no - b.term_no));
}

function TeacherHome({ d, user, reload }) {
  if (d.notLinked) {
    return <Page title={`Welcome, ${user.display_name}`}><Notice tone="warning" title="Account not linked">Your account is not linked to a teacher profile of the official directory. Please contact the Admin.</Notice></Page>;
  }
  const cfg = d.departmentRoutine ? d.departmentRoutine.config : null;
  return (
    <Page title={`Welcome, ${user.display_name}`} subtitle={`${d.weekday}, ${fmtDate(d.today)}`}>
      <div className="grid-2">
        <Card title="Today's classes" actions={<Link to="/teacher/classes" className="small">All my classes</Link>}>
          {d.todayClasses.length ? d.todayClasses.map(ci => <ClassCard key={ci.id} ci={ci} teacherActions onChanged={reload} />) : <Empty>No classes today.</Empty>}
        </Card>
        <Card title="Next 7 days">
          {d.upcomingClasses && d.upcomingClasses.length ? d.upcomingClasses.map(ci => <ClassCard key={ci.id} ci={ci} showDate />) : <Empty>No upcoming classes.</Empty>}
        </Card>
      </div>
      <Card title="My courses" className="mt">
        <Table rows={d.courses} empty="No courses are assigned to you in a running semester."
          columns={[
            { key: 'course_code', label: 'Course', render: c => <Link to={`/courses/${c.id}`}><b>{c.course_code}</b> {c.title}</Link> },
            { key: 'sem', label: 'Session · Semester', render: c => `${c.session_name} · ${c.semester_name}` },
            { key: 'students', label: 'Students', className: 'right' },
            { key: 'scheduled', label: 'Scheduled', className: 'right', render: c => c.total_scheduled },
            { key: 'held', label: 'Held', className: 'right', render: c => c.classes_held },
            { key: 'remaining', label: 'Remaining', className: 'right', render: c => c.remaining_scheduled },
            { key: 'days', label: 'Days left', className: 'right', render: c => (c.days_remaining === null || c.days_remaining === undefined ? '—' : c.days_remaining) },
            { key: 'actions', label: '', render: c => (
              <div className="row">
                <Link className="btn btn-sm btn-primary" to={`/attendance/${c.id}`}>Attendance</Link>
                {c.course_type === 'THEORY' && <Link className="btn btn-sm btn-secondary" to={`/assessment/${c.id}`}>Assessment</Link>}
                <Link className="btn btn-sm btn-secondary" to={`/courses/${c.id}/resources`}>Resources</Link>
              </div>) },
          ]} />
      </Card>
      {cfg && d.personal.slots.length > 0 && (
        <Card title="My weekly routine" className="mt" actions={<Link to="/routine" className="small">Department routine</Link>}>
          <RoutineGrid config={cfg} semesters={slotSemesters(d.personal.slots)} slots={d.personal.slots} />
          <TeacherLegend slots={d.personal.slots} />
          {d.personal.conflicts && d.personal.conflicts.length > 0 && <Notice tone="warning" title="Private bookings overlap with classes">{d.personal.conflicts.map(c => c.message || c).join('\n')}</Notice>}
        </Card>
      )}
      <div className="grid-2 mt">
        <Card title="My exam duties / exams of my courses">
          <Table rows={d.exams} empty="No published exams for your courses."
            columns={[
              { key: 'exam_date', label: 'Date', render: e => fmtDayYear(e.exam_date), nowrap: true },
              { key: 'time', label: 'Time', render: e => `${fmtTime(e.start_time)}–${fmtTime(e.end_time)}`, nowrap: true },
              { key: 'course_code', label: 'Course' },
              { key: 'room', label: 'Room' },
            ]} />
        </Card>
        <NoticesCard notices={d.notices} />
      </div>
      <div className="mt"><Notifications items={d.notifications} /></div>
    </Page>
  );
}

function StudentHome({ d, user }) {
  if (d.notLinked) {
    return <Page title={`Welcome, ${user.display_name}`}><Notice tone="warning" title="Account not linked">Your account is not linked to a student record. Please contact the department office.</Notice></Page>;
  }
  const sem = d.runningSemester;
  const low = (d.attendance || []).filter(a => a.percent !== null && a.percent < d.lowAttendanceThreshold);
  const semRow = sem ? [{ semester_id: sem.id, short_term: `${sem.year_no}-${sem.term_no}`, name: sem.name }] : [];
  return (
    <Page title={`Welcome, ${d.student.name}`} subtitle={`Roll ${d.student.roll_no} · Session ${d.student.session_name}${sem ? ` · ${sem.name}` : ''}`}>
      {!sem && <Notice tone="info" title="No running semester">{d.nextSemester ? `Your next semester (${d.nextSemester.name}) ${d.nextSemester.start_date ? `starts on ${fmtDate(d.nextSemester.start_date)}` : 'has no confirmed start date yet'}.` : 'There is no running semester for your session right now.'}</Notice>}
      {low.length > 0 && <Notice tone="warning" title="Low attendance">{low.map(a => `${a.course_code}: ${fmtPct(a.percent)}`).join(', ')} — below {d.lowAttendanceThreshold}%.</Notice>}
      <div className="grid-2">
        <Card title="Today's classes" actions={<Link to="/student/classes" className="small">All classes</Link>}>
          {d.todayClasses.length ? d.todayClasses.map(ci => <ClassCard key={ci.id} ci={ci} />) : <Empty>No classes today.</Empty>}
          <p className="small muted mt-s">A class shows as confirmed only after the teacher confirms it.</p>
        </Card>
        <Card title="Updates" actions={<Link to="/notifications" className="small">All</Link>}>
          {d.updates && d.updates.length ? <ul className="list">{d.updates.map(n => <NotificationItem key={n.id} n={n} />)}</ul> : <Empty>No updates.</Empty>}
        </Card>
      </div>
      {sem && d.personalRoutine.slots.length > 0 && (
        <Card title={`Class routine · ${sem.name}`} className="mt" actions={<Link to="/routine" className="small">Full department routine</Link>}>
          <RoutineGrid config={d.personalRoutine.config} semesters={semRow} slots={d.personalRoutine.slots} />
          <TeacherLegend slots={d.personalRoutine.slots} />
        </Card>
      )}
      <Card title="My courses" className="mt">
        <Table rows={d.courses} empty="No courses in a running semester."
          columns={[
            { key: 'course_code', label: 'Course', render: c => <Link to={`/courses/${c.id}`}><b>{c.course_code}</b> {c.title}</Link> },
            { key: 'credit', label: 'Credit', className: 'right' },
            { key: 'teachers', label: 'Teacher(s)', render: c => c.teachers || <span className="muted">Not assigned yet</span> },
            { key: 'att', label: 'Attendance', render: c => { const a = (d.attendance || []).find(x => x.offering_id === c.id); return a && a.total ? <span className={a.percent < d.lowAttendanceThreshold ? 'tone-red badge' : ''}>{fmtPct(a.percent)} ({a.present}/{a.total})</span> : <span className="muted">No classes recorded</span>; } },
            { key: 'links', label: '', render: c => <div className="row"><Link to={`/courses/${c.id}/resources`} className="btn btn-sm btn-secondary">Resources</Link>{c.room_id && <Link to={`/rooms/${c.room_id}`} className="btn btn-sm btn-secondary">Discussion</Link>}</div> },
          ]} />
      </Card>
      <div className="grid-2 mt">
        <Card title="Exam routine" actions={<Link to="/routines/exam" className="small">Open</Link>}>
          <Table rows={d.exams || []} empty="No published exam routine yet."
            columns={[
              { key: 'exam_date', label: 'Date', render: e => fmtDayYear(e.exam_date), nowrap: true },
              { key: 'time', label: 'Time', render: e => `${fmtTime(e.start_time)}–${fmtTime(e.end_time)}`, nowrap: true },
              { key: 'course_code', label: 'Course' }, { key: 'room', label: 'Room' },
            ]} />
        </Card>
        <Card title="Academic calendar" actions={<Link to="/calendar" className="small">Open</Link>}>
          <Table rows={d.calendarEvents || []} empty="No confirmed calendar events."
            columns={[
              { key: 'start_date', label: 'Date', render: e => `${fmtDate(e.start_date)}${e.end_date && e.end_date !== e.start_date ? ` – ${fmtDate(e.end_date)}` : ''}` },
              { key: 'title', label: 'Event' },
            ]} />
        </Card>
      </div>
      <div className="grid-2 mt">
        <Card title="New course materials">
          {d.resources && d.resources.length ? <ul className="list">{d.resources.map(r => (
            <li key={r.id}><Link to={`/courses/${r.offering_id}/resources?item=${r.id}`} className="list-item-title">{r.title}</Link>
              <div className="small muted">{r.course_code} · {labelOf(r.category)} · {fmtDate(r.created_at)}</div></li>
          ))}</ul> : <Empty>No materials yet.</Empty>}
        </Card>
        <NoticesCard notices={d.notices} />
      </div>
    </Page>
  );
}

function StaffHome({ d, user }) {
  return (
    <Page title={`Welcome, ${user.display_name}`} subtitle="Department office">
      <div className="stats">
        <Stat label="Active students" value={d.totals.students} to="/students" />
        <Stat label="Active sessions" value={d.totals.sessions} to="/sessions" />
        <Stat label="Running semesters" value={d.totals.runningSemesters} to="/sessions" />
        <Stat label="Correction requests" value={d.totals.pendingCorrections} to="/students/corrections" tone={d.totals.pendingCorrections ? 'amber' : undefined} />
      </div>
      <div className="grid-2">
        <Card title="Class routine">
          {d.activeRoutine ? <p>Published: <Link to="/routine">{d.activeRoutine.title} (version {d.activeRoutine.version_no})</Link>, {fmtDate(d.activeRoutine.published_at)}</p> : <p className="muted">No routine has been published yet.</p>}
          {d.routineDraft ? <p>A draft is in progress: <Link to="/routine/builder">continue editing</Link></p> : <Link to="/routine/builder">Start a new routine draft</Link>}
        </Card>
        <Card title="Pending correction requests" actions={<Link to="/students/corrections" className="small">Review</Link>}>
          <Table rows={d.corrections} empty="No pending requests." columns={[
            { key: 'roll_no', label: 'Roll' }, { key: 'field', label: 'Field', render: c => labelOf(c.field) }, { key: 'created_at', label: 'Requested', render: c => fmtDate(c.created_at) },
          ]} />
        </Card>
      </div>
      <div className="grid-2 mt">
        <NoticesCard notices={d.notices} />
        <Notifications items={d.notifications} />
      </div>
    </Page>
  );
}

export { StatusBadge, Badge };
