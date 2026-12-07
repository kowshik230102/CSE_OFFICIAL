import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Check, Printer, X } from 'lucide-react';
import { api, download, fmtDate, fmtDay, fmtPct, onEvent, todayDhaka } from '../lib.js';
import { Async, Badge, Button, Card, Empty, Field, Notice, Page, Stat, Table, useAction, useAsync, useDialog } from '../ui.jsx';

export function TakeAttendance() {
  const { offeringId } = useParams();
  const [params, setParams] = useSearchParams();
  const date = params.get('date') || todayDhaka();
  const state = useAsync(() => api.get(`/api/attendance/${offeringId}/sheet?date=${date}`), [offeringId, date]);
  const [run, busy] = useAction();
  const dialog = useDialog();
  const sheet = state.data;

  useEffect(() => onEvent('attendance', e => { if (e.offeringId === offeringId) state.reload(); }), [offeringId, state.reload]);

  const start = async () => {
    const r = await run(() => api.post(`/api/attendance/${offeringId}/start`, { date }), 'Attendance started.');
    if (r) state.reload();
  };
  const mark = async (studentId, status, advance = true) => {
    // Optimistic update so marking feels instant on a phone.
    state.setData(s => ({ ...s, students: s.students.map(x => (x.id === studentId ? { ...x, status } : x)) }));
    const r = await run(() => api.post(`/api/attendance/${offeringId}/mark`, { date, student_id: studentId, status, advance }));
    if (r) state.setData(s => ({ ...s, cursor: r.cursor, stats: r.stats, students: s.students.map(x => (x.id === studentId ? { ...x, ...r.student } : x)) }));
    else state.reload();
  };
  const jump = async studentId => {
    state.setData(s => ({ ...s, cursor: studentId }));
    run(() => api.post(`/api/attendance/${offeringId}/cursor`, { date, student_id: studentId }));
  };
  const allPresent = async () => {
    const remaining = sheet.students.filter(s => !s.status);
    if (!remaining.length) return;
    if (!(await dialog({ title: `Mark ${remaining.length} remaining student(s) present?` }))) return;
    const r = await run(() => api.post(`/api/attendance/${offeringId}/bulk`, { date, entries: remaining.map(s => ({ student_id: s.id, status: 'P' })) }), 'Saved.');
    if (r) state.setData(r);
  };
  const removeDay = async () => {
    if (!(await dialog({ title: `Delete all attendance of ${fmtDate(date)}?`, message: 'Use this only if attendance was started on the wrong date. The change is recorded in the audit trail.', input: 'Type DELETE to confirm', match: 'DELETE', danger: true, confirmLabel: 'Delete' }))) return;
    const r = await run(() => api.del(`/api/attendance/${offeringId}/dates/${date}`), 'Attendance of that date was deleted.');
    if (r !== undefined) state.reload();
  };

  return (
    <Async state={state}>
      {() => {
        const o = sheet.offering;
        const cur = sheet.students.find(s => s.id === sheet.cursor) || sheet.students.find(s => !s.status);
        const st = sheet.stats;
        return (
          <Page title={`Attendance · ${o.course_code}`} subtitle={`${o.title} · ${o.session_name} · ${o.semester_name}`} back={{ to: `/courses/${o.id}/attendance`, label: 'Course attendance' }}
            actions={<Field label="Class date"><input type="date" value={date} max={todayDhaka()} onChange={e => setParams({ date: e.target.value })} /></Field>}>
            {o.semester_status !== 'RUNNING' && <Notice tone="warning">This semester is not running; attendance can only be viewed.</Notice>}
            {!sheet.started ? (
              <Card>
                <p>Attendance for <b>{fmtDay(date)}</b> has not been started.</p>
                <p className="small muted">Starting attendance tells students that the class is being held.</p>
                {o.semester_status === 'RUNNING' && <Button busy={busy} onClick={start}>Start attendance</Button>}
              </Card>
            ) : (
              <>
                <div className="att-head">
                  <div className="row-between">
                    <div className="small"><b>{st.completed}</b> of {st.total} marked · <span className="tone-green badge">{st.present} present</span> <span className="tone-red badge">{st.absent} absent</span></div>
                    <div className="row">
                      <Button size="sm" variant="secondary" disabled={busy || !st.remaining} onClick={allPresent}>Remaining present</Button>
                      <Button size="sm" variant="ghost" disabled={busy} onClick={removeDay}>Delete date</Button>
                    </div>
                  </div>
                  <div className="progress mt-s"><span style={{ width: `${st.total ? (st.completed / st.total) * 100 : 0}%` }} /></div>
                </div>
                {cur ? (
                  <Card className="mb">
                    <div className="att-current">
                      <div className="att-roll">{cur.roll_no}</div>
                      <div className="att-name">{cur.name}{cur.enrollment_type && cur.enrollment_type !== 'REGULAR' ? ` · ${cur.enrollment_type.toLowerCase()}` : ''}</div>
                      <div className="small muted">So far: {cur.present}/{cur.total} ({fmtPct(cur.percent)})</div>
                      {cur.status && <div className="mt-s"><Badge tone={cur.status === 'P' ? 'green' : 'red'}>Marked {cur.status === 'P' ? 'present' : 'absent'}</Badge></div>}
                      <div className="att-buttons">
                        <Button variant="success" icon={Check} onClick={() => mark(cur.id, 'P')}>Present</Button>
                        <Button variant="danger" icon={X} onClick={() => mark(cur.id, 'A')}>Absent</Button>
                      </div>
                    </div>
                  </Card>
                ) : <Notice tone="success" title="All students are marked.">Tap a roll below to change a mark.</Notice>}
                <Card title="All students" actions={<span className="small muted">Tap to select · long lists scroll</span>}>
                  <div className="att-list">
                    {sheet.students.map(s => (
                      <button key={s.id} className={`att-cell ${s.status || ''} ${cur && cur.id === s.id ? 'cur' : ''}`} onClick={() => jump(s.id)}
                        onDoubleClick={() => mark(s.id, s.status === 'P' ? 'A' : 'P', false)} title="Tap to select, double-tap to toggle">
                        <b>{s.roll_no}</b>{s.status ? (s.status === 'P' ? 'Present' : 'Absent') : '—'}
                      </button>
                    ))}
                  </div>
                </Card>
              </>
            )}
          </Page>
        );
      }}
    </Async>
  );
}

/** Course attendance register (dates × students) with export and print. */
export function AttendanceGrid({ offeringId }) {
  const state = useAsync(() => api.get(`/api/attendance/${offeringId}/grid`), [offeringId]);
  useEffect(() => onEvent('attendance', e => { if (e.offeringId === offeringId) state.reload(); }), [offeringId, state.reload]);
  return (
    <Async state={state}>
      {g => (
        <div className="stack">
          <div className="stats">
            <Stat label="Class days recorded" value={g.dates.length} />
            <Stat label="Students" value={g.rows.length} />
            <Stat label={`Below ${g.lowAttendanceThreshold}%`} value={g.rows.filter(r => r.percent !== null && r.percent < g.lowAttendanceThreshold).length} tone="red" />
          </div>
          {g.rule && g.rule.requiresConfirmation && <Notice tone="warning" title="Attendance marks rule needs confirmation">Marks use the bands configured in Settings ({g.rule.source}). The department must confirm them.</Notice>}
          <Card title="Attendance register" pad={false} actions={<>
            {g.canEdit && <Link className="btn btn-sm btn-primary" to={`/attendance/${offeringId}`}>Take attendance</Link>}
            <Button size="sm" variant="secondary" onClick={() => download(`/api/attendance/${offeringId}/export?format=xlsx`)}>Excel</Button>
            <Button size="sm" variant="secondary" onClick={() => download(`/api/attendance/${offeringId}/export?format=pdf`)}>PDF</Button>
            <Link className="btn btn-sm btn-secondary" to={`/print/attendance/${offeringId}`} target="_blank"><Printer size={14} /> Print</Link>
          </>}>
            {g.rows.length ? (
              <div className="table-wrap">
                <table className="data dense att-grid">
                  <thead>
                    <tr><th>Roll</th><th>Name</th>{g.dates.map(d => <th key={d} title={d}>{fmtDate(d).slice(0, 6)}</th>)}<th>Present</th><th>%</th><th>Marks</th></tr>
                  </thead>
                  <tbody>
                    {g.rows.map(r => (
                      <tr key={r.id} className={r.percent !== null && r.percent < g.lowAttendanceThreshold ? 'row-warn' : ''}>
                        <td className="mono">{r.roll_no}</td><td className="nowrap">{r.name}</td>
                        {g.dates.map(d => <td key={d} className={r.cells[d] || ''}>{r.cells[d] || ''}</td>)}
                        <td className="right">{r.present}/{r.total}</td><td className="right">{fmtPct(r.percent)}</td><td className="right">{r.marks ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <Empty>No students enrolled.</Empty>}
          </Card>
        </div>
      )}
    </Async>
  );
}

export function MyAttendance() {
  const state = useAsync(() => api.get('/api/me/attendance'), []);
  const settings = useAsync(() => api.get('/api/settings/public'), []);
  const threshold = settings.data ? settings.data.attendance.lowAttendanceWarningPercent : 60;
  const [open, setOpen] = useState(null);
  return (
    <Page title="My attendance" subtitle="Attendance recorded by your course teachers.">
      <Card pad={false}>
        <Async state={state}>
          {rows => (
            <Table rows={rows} rowKey="offering_id" empty="No attendance has been recorded yet." onRowClick={r => setOpen(open === r.offering_id ? null : r.offering_id)}
              rowClass={r => (r.percent !== null && r.percent < threshold ? 'row-warn' : '')}
              columns={[
                { key: 'course_code', label: 'Course', render: r => <><b>{r.course_code}</b> {r.title}</> },
                { key: 'semester_name', label: 'Semester' },
                { key: 'att', label: 'Present', className: 'right', render: r => `${r.present}/${r.total}` },
                { key: 'percent', label: 'Percentage', className: 'right', render: r => (r.percent !== null && r.percent < threshold ? <Badge tone="red">{fmtPct(r.percent)}</Badge> : fmtPct(r.percent)) },
                { key: 'marks', label: 'Marks', className: 'right', render: r => r.marks ?? '—' },
                { key: 'dates', label: 'Class days', render: r => (open === r.offering_id ? (
                  <div className="small">{(r.dates || []).map(d => <span key={d.class_date} className={`badge ${d.status === 'P' ? 'tone-green' : 'tone-red'}`} style={{ margin: 2 }}>{fmtDate(d.class_date).slice(0, 6)} {d.status}</span>)}</div>
                ) : <span className="small muted">Show</span>) },
              ]} />
          )}
        </Async>
      </Card>
      <p className="small muted mt">Courses below {threshold}% are highlighted. Contact your course teacher if a record looks wrong.</p>
    </Page>
  );
}
