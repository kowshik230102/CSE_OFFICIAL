import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download } from 'lucide-react';
import { useAuth, useCan } from '../auth.jsx';
import { api, caView, download, fmtNum, fmtPct, labelOf, qs } from '../lib.js';
import { Async, Badge, Button, Card, Field, Notice, Page, Stat, Table, Tabs, useAsync } from '../ui.jsx';
import { SemesterSelect } from '../shared.jsx';

/**
 * Analytics computed live from the database. Every number comes from the API; nothing is estimated here.
 * Teacher figures are descriptive (assigned courses and classes) and are never ranked.
 */
export function Reports() {
  const { user } = useAuth();
  const can = useCan();
  if (!can('reports.view') && can('reports.own')) return <MyReport />;
  const r = user.role;
  const tabs = [
    r === 'ADMIN' && { key: 'overview', label: 'Overview' },
    ['ADMIN', 'STAFF'].includes(r) && { key: 'students', label: 'Students' },
    ['ADMIN', 'TEACHER'].includes(r) && { key: 'attendance', label: 'Attendance' },
    ['ADMIN', 'TEACHER'].includes(r) && { key: 'assessment', label: 'Assessment' },
    { key: 'courses', label: 'Courses & classes' },
  ].filter(Boolean);
  return <ReportTabs tabs={tabs} teacher={r === 'TEACHER'} />;
}

function ReportTabs({ tabs, teacher }) {
  const [tab, setTab] = useState(tabs[0].key);
  const sessions = useAsync(() => api.get('/api/sessions'), []);
  const semesters = useAsync(() => api.get('/api/semesters'), []);
  const [f, setF] = useState({ session_id: '', semester_id: '', semester_status: 'RUNNING' });
  const set = (k, v) => setF(x => ({ ...x, [k]: v, ...(k === 'session_id' ? { semester_id: '' } : {}) }));
  const sems = (semesters.data || []).filter(s => !f.session_id || s.session_id === f.session_id);
  return (
    <Page title="Analytics & reports" subtitle={teacher ? 'Figures for the courses assigned to you, computed from recorded data.' : 'Figures computed from recorded data. Empty sections mean nothing has been recorded yet.'}>
      <Tabs value={tab} onChange={setTab} tabs={tabs} />
      {tab !== 'overview' && (
        <div className="filters">
          <Field label="Session"><select value={f.session_id} onChange={e => set('session_id', e.target.value)}><option value="">All sessions</option>{(sessions.data || []).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
          {tab !== 'students' && (
            <>
              <Field label="Semester"><SemesterSelect sessions={(sessions.data || []).filter(s => !f.session_id || s.id === f.session_id)} semesters={sems} value={f.semester_id} onChange={v => set('semester_id', v)} allowEmpty="All semesters" /></Field>
              <Field label="Semester status"><select value={f.semester_status} onChange={e => set('semester_status', e.target.value)}><option value="RUNNING">Running</option><option value="COMPLETED">Completed</option><option value="UPCOMING">Upcoming</option><option value="">Any</option></select></Field>
            </>
          )}
        </div>
      )}
      {tab === 'overview' && <Overview />}
      {tab === 'students' && <StudentsReport f={{ session_id: f.session_id }} />}
      {tab === 'attendance' && <AttendanceReport f={f} />}
      {tab === 'assessment' && <AssessmentReport f={f} />}
      {tab === 'courses' && <CoursesReport f={f} teacher={teacher} />}
    </Page>
  );
}

function ExportButtons({ kind, f, label = 'Export' }) {
  const go = format => download(`/api/reports/export/${kind}${qs({ ...f, format })}`);
  return (
    <span className="row" style={{ gap: '.3rem' }}>
      <span className="small muted">{label}:</span>
      <Button size="sm" variant="secondary" icon={Download} onClick={() => go('pdf')}>PDF</Button>
      <Button size="sm" variant="secondary" onClick={() => go('xlsx')}>Excel</Button>
      <Button size="sm" variant="secondary" onClick={() => go('csv')}>CSV</Button>
    </span>
  );
}

const share = (n, total) => (total ? fmtPct(Math.round((n / total) * 1000) / 10) : '—');

function Distribution({ rows, labelKey, label, countKey = 'count' }) {
  const total = rows.reduce((s, r) => s + Number(r[countKey] || 0), 0);
  return <Table dense rows={rows} rowKey={labelKey} empty="No data recorded." columns={[{ key: labelKey, label }, { key: countKey, label: 'Count' }, { key: 'share', label: 'Share', render: r => share(Number(r[countKey] || 0), total) }]} />;
}

function Overview() {
  const state = useAsync(() => api.get('/api/reports/overview'), []);
  return (
    <Async state={state}>
      {o => (
        <>
          {o.alerts.map((a, i) => <Notice key={i} tone={a.level === 'error' ? 'error' : 'warning'}>{a.text} {a.link && <Link to={a.link}>Open</Link>}</Notice>)}
          <div className="stats">
            <Stat label="Active students" value={o.totals.students} to="/students" />
            <Stat label="Teachers (official directory)" value={o.totals.teachers} to="/teachers" />
            <Stat label="Active sessions" value={o.totals.activeSessions} to="/sessions" />
            <Stat label="Running semesters" value={o.totals.runningSemesters} />
            <Stat label="Courses in running semesters" value={o.totals.activeCourses} />
            <Stat label="Pending approvals" value={o.pending.total} to="/admin/approvals" tone={o.pending.total ? 'red' : undefined} />
          </div>
          <Card title="Running semesters" className="mt" pad={false} actions={<ExportButtons kind="academic-summary" f={{}} label="Academic summary" />}>
            <Table rows={o.running} empty="No semester is running." columns={[
              { key: 'session_name', label: 'Session' }, { key: 'name', label: 'Semester', render: s => <Link to={`/semesters/${s.id}`}>{s.name}</Link> },
              { key: 'dates', label: 'Dates', render: s => `${s.start_date || '—'} → ${s.end_date || '—'}` }, { key: 'courses', label: 'Courses' }, { key: 'students', label: 'Students' },
            ]} />
          </Card>
          <Card title="Waiting for approval" className="mt">
            <ul className="list">
              <li className="row-between"><Link to="/admin/approvals">Academic calendars</Link><b>{o.pending.calendars}</b></li>
              <li className="row-between"><Link to="/admin/teachers">Teacher directory changes</Link><b>{o.pending.teacherSync}</b></li>
              <li className="row-between"><Link to="/admin/approvals">Student imports (preview)</Link><b>{o.pending.studentImports}</b></li>
              <li className="row-between"><Link to="/students/corrections">Student correction requests</Link><b>{o.pending.corrections}</b></li>
              <li className="row-between"><span>Student resource contributions</span><b>{o.pending.contributions}</b></li>
            </ul>
          </Card>
        </>
      )}
    </Async>
  );
}

function StudentsReport({ f }) {
  const state = useAsync(() => api.get(`/api/reports/students${qs(f)}`), [f.session_id]);
  return (
    <Async state={state}>
      {d => (
        <div className="grid-2">
          <Card title="Students per session" pad={false} actions={<ExportButtons kind="students-sessions" f={f} />}>
            <Table dense rows={d.bySession} rowKey="session" columns={[{ key: 'session', label: 'Session' }, { key: 'students', label: 'Students' }, { key: 'active', label: 'Active', render: r => r.active || 0 }]} />
          </Card>
          <Card title="Active students by current semester" pad={false}>
            <Table dense rows={d.byYearSemester} rowKey="semester" columns={[{ key: 'semester', label: 'Semester' }, { key: 'students', label: 'Students' }]} />
          </Card>
          <Card title="Students by district" pad={false} actions={<ExportButtons kind="students-district" f={f} />}>
            <Distribution rows={d.byDistrict} labelKey="district" label="District" countKey="students" />
          </Card>
          <Card title="Students by status" pad={false}>
            <Table dense rows={d.byStatus} rowKey="status" columns={[{ key: 'status', label: 'Status', render: r => labelOf(r.status) }, { key: 'students', label: 'Students' }]} />
          </Card>
          <Card title="Semester progress" pad={false} className="span-all">
            <Table dense rows={d.completion} rowKey={r => `${r.session}-${r.seq}`} empty="No semester has started yet." columns={[
              { key: 'session', label: 'Session' }, { key: 'semester', label: 'Semester' }, { key: 'semester_status', label: 'Semester status', render: r => labelOf(r.semester_status) },
              { key: 'running', label: 'Students running', render: r => r.running || 0 }, { key: 'completed', label: 'Completed', render: r => r.completed || 0 },
            ]} />
          </Card>
        </div>
      )}
    </Async>
  );
}

const courseCell = c => <><b>{c.course_code}</b> <span className="small">{c.title}</span><div className="small muted">{c.session_name} · {c.semester_name}</div></>;

function AttendanceReport({ f }) {
  const state = useAsync(() => api.get(`/api/reports/attendance${qs(f)}`), [f.session_id, f.semester_id, f.semester_status]);
  return (
    <Async state={state}>
      {d => (
        <>
          <Card title="Course-wise attendance" pad={false} actions={<ExportButtons kind="attendance-courses" f={f} />}>
            <Table dense rows={d.courses} rowKey="offering_id" empty="No courses match the filters." columns={[
              { key: 'course', label: 'Course', render: courseCell }, { key: 'teachers', label: 'Teacher(s)', render: c => <span className="small">{c.teachers || '—'}</span> },
              { key: 'students', label: 'Students' }, { key: 'classes_held', label: 'Classes held' },
              { key: 'average_percent', label: 'Average', render: c => fmtPct(c.average_percent) },
              { key: 'below_threshold', label: `Below ${d.threshold}%`, render: c => (c.below_threshold ? <Badge tone="red">{c.below_threshold}</Badge> : c.classes_held ? 0 : '—') },
              { key: 'open', label: '', render: c => <Link className="small" to={`/courses/${c.offering_id}/attendance`}>Open</Link> },
            ]} />
          </Card>
          <Card title={`Students below ${d.threshold}% attendance`} className="mt" pad={false} actions={<ExportButtons kind="attendance-low" f={f} />}>
            <Table dense rows={d.lowAttendance} rowKey={r => `${r.student_id}-${r.course_code}`} empty="No student is below the threshold." columns={[
              { key: 'roll_no', label: 'Roll' }, { key: 'registration_no', label: 'Registration' }, { key: 'course_code', label: 'Course' },
              { key: 'present', label: 'Present / recorded', render: r => `${r.present} / ${r.total}` }, { key: 'percent', label: '%', render: r => fmtPct(r.percent) }, { key: 'marks', label: 'Marks', render: r => fmtNum(r.marks) },
            ]} />
          </Card>
          <div className="grid-2 mt">
            <Card title="Attendance marks distribution" pad={false}><Distribution rows={d.marksDistribution} labelKey="marks" label="Marks" /></Card>
            <Card title="Average attendance by semester" pad={false}>
              <Table dense rows={d.semesterAverages} rowKey={r => `${r.session_name}-${r.semester_name}`} columns={[{ key: 'session_name', label: 'Session' }, { key: 'semester_name', label: 'Semester' }, { key: 'average_percent', label: 'Average', render: r => fmtPct(r.average_percent) }]} />
            </Card>
          </div>
        </>
      )}
    </Async>
  );
}

function AssessmentReport({ f }) {
  const state = useAsync(() => api.get(`/api/reports/assessment${qs(f)}`), [f.session_id, f.semester_id, f.semester_status]);
  return (
    <Async state={state}>
      {d => (
        <>
          <Notice tone="info">Grades here are an indication computed from continuous-assessment marks only, using the configured grading scale. They are not final course grades.</Notice>
          <Card title="Course-wise assessment" pad={false} actions={<><ExportButtons kind="assessment-courses" f={f} /><ExportButtons kind="assessment-positions" f={f} label="Positions" /></>}>
            <Table dense rows={d.courses} rowKey="offering_id" empty="No courses match the filters." columns={[
              { key: 'course', label: 'Course', render: courseCell }, { key: 'students', label: 'Students' }, { key: 'with_marks', label: 'With marks' },
              { key: 'ct1_avg', label: 'CT1 avg', render: c => fmtNum(c.ct1_avg) }, { key: 'ct2_avg', label: 'CT2 avg', render: c => fmtNum(c.ct2_avg) }, { key: 'ct3_avg', label: 'CT3 avg', render: c => fmtNum(c.ct3_avg) },
              { key: 'best_two_avg', label: 'Best two avg', render: c => fmtNum(c.best_two_avg) }, { key: 'total_ca_avg', label: 'Total CA avg', render: c => fmtNum(c.total_ca_avg) },
              { key: 'range', label: 'Highest / lowest', render: c => (c.highest === null || c.highest === undefined ? '—' : `${fmtNum(c.highest)} / ${fmtNum(c.lowest)}`) },
              { key: 'open', label: '', render: c => <Link className="small" to={`/courses/${c.offering_id}/assessment`}>Open</Link> },
            ]} />
          </Card>
          <div className="grid-2 mt">
            <Card title="Indicative grade distribution" pad={false}><Distribution rows={d.gradeDistribution} labelKey="grade" label="Grade" /></Card>
            <Card title="Best-two CT total distribution" pad={false}><Distribution rows={d.bestTwoDistribution} labelKey="range" label="Range" /></Card>
          </div>
          <Card title="Average continuous assessment by semester" className="mt" pad={false}>
            <Table dense rows={d.semesterComparison} rowKey={r => `${r.session_name}-${r.semester_name}`} columns={[{ key: 'session_name', label: 'Session' }, { key: 'semester_name', label: 'Semester' }, { key: 'students', label: 'Student records' }, { key: 'total_ca_avg', label: 'Total CA avg', render: r => fmtNum(r.total_ca_avg) }]} />
          </Card>
        </>
      )}
    </Async>
  );
}

function CoursesReport({ f, teacher }) {
  const { user } = useAuth();
  const state = useAsync(() => api.get(`/api/reports/courses${qs(f)}`), [f.session_id, f.semester_id, f.semester_status]);
  const staff = user.role === 'STAFF';
  return (
    <Async state={state}>
      {d => (
        <>
          <Card title="Courses" pad={false} actions={<ExportButtons kind="courses" f={f} />}>
            <Table dense rows={d.courses} rowKey="offering_id" empty="No courses match the filters." columns={[
              { key: 'course', label: 'Course', render: courseCell }, { key: 'teachers', label: 'Teacher(s)', render: c => <span className="small">{c.teachers || '—'}</span> },
              { key: 'students', label: 'Students' }, { key: 'scheduled', label: 'Scheduled' }, { key: 'held', label: 'Held' }, { key: 'remaining', label: 'Remaining' }, { key: 'cancelled', label: 'Cancelled' },
              !staff && { key: 'attendance_avg', label: 'Attendance avg', render: c => fmtPct(c.attendance_avg) },
              !staff && { key: 'total_ca_avg', label: 'CA avg', render: c => fmtNum(c.total_ca_avg) },
            ].filter(Boolean)} />
          </Card>
          {!teacher && d.teachers && (
            <Card title="Teaching load (descriptive)" className="mt" pad={false}>
              <Table dense rows={[...d.teachers].sort((a, b) => a.name.localeCompare(b.name))} columns={[
                { key: 'name', label: 'Teacher', render: t => <Link to={`/teachers/${t.id}`}>{t.name}</Link> }, { key: 'designation', label: 'Designation' },
                { key: 'assigned_courses', label: 'Assigned courses' }, { key: 'scheduled', label: 'Scheduled classes' }, { key: 'held', label: 'Classes with attendance' }, { key: 'remaining', label: 'Remaining' },
              ]} />
              <p className="small muted card-body">Counts only, listed alphabetically. The system does not rank teachers.</p>
            </Card>
          )}
        </>
      )}
    </Async>
  );
}

function MyReport() {
  const state = useAsync(() => api.get('/api/reports/me'), []);
  return (
    <Page title="My progress" subtitle="Your own attendance and continuous assessment.">
      <Async state={state}>
        {d => (
          <>
            <Card title="Attendance" pad={false} actions={<Link className="btn btn-sm btn-secondary" to="/student/attendance">Details</Link>}>
              <Table dense rows={d.attendance} rowKey="offering_id" empty="No attendance recorded yet." columns={[
                { key: 'course_code', label: 'Course' }, { key: 'title', label: 'Title' }, { key: 'present', label: 'Present / recorded', render: r => `${r.present} / ${r.total}` },
                { key: 'percent', label: '%', render: r => (r.percent !== null && r.percent < d.threshold ? <Badge tone="red">{fmtPct(r.percent)}</Badge> : fmtPct(r.percent)) },
              ]} />
            </Card>
            <Card title="Continuous assessment" className="mt" pad={false} actions={<Link className="btn btn-sm btn-secondary" to="/student/assessment">Details</Link>}>
              <Table dense rows={d.assessment} rowKey="offering_id" empty="No marks recorded yet." columns={[
                { key: 'course_code', label: 'Course' }, { key: 'ct1', label: 'CT1', render: r => fmtNum(r.ct1) }, { key: 'ct2', label: 'CT2', render: r => fmtNum(r.ct2) }, { key: 'ct3', label: 'CT3', render: r => fmtNum(r.ct3) },
                { key: 'best_two', label: 'Best two', render: r => caView(r).best }, { key: 'attendance_marks', label: 'Attendance marks', render: r => caView(r).att }, { key: 'total_ca', label: 'Total', render: r => caView(r).total },
              ]} />
            </Card>
            <Card title="Semester progress" className="mt" pad={false}>
              <Table dense rows={d.progress} rowKey="seq" columns={[{ key: 'semester', label: 'Semester' }, { key: 'status', label: 'Status', render: r => labelOf(r.status) }]} />
            </Card>
          </>
        )}
      </Async>
    </Page>
  );
}
