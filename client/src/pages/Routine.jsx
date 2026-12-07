import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { useAuth, useCan } from '../auth.jsx';
import { api, fmtDate, fmtDateTime, qs } from '../lib.js';
import { Async, Badge, Button, Card, Field, Notice, Page, Table, useAction, useAsync, useDialog } from '../ui.jsx';
import { RoutineGrid, TeacherLegend } from '../shared.jsx';

export function RoutineView() {
  const { user } = useAuth();
  const can = useCan();
  const state = useAsync(() => api.get('/api/routine'), []);
  const [hidden, setHidden] = useState(new Set());
  const [teacher, setTeacher] = useState(user.teacher_id || '');
  const manage = can('routine.manage');
  const full = useAsync(() => (manage && state.data && state.data.active ? api.get(`/api/routine/versions/${state.data.active.id}`) : Promise.resolve(null)), [manage, state.data && state.data.active && state.data.active.id]);
  const [run, busy] = useAction();
  const dialog = useDialog();

  const teachers = useMemo(() => {
    const m = new Map();
    for (const s of (state.data && state.data.active ? state.data.active.slots : [])) if (s.teacher_id) m.set(s.teacher_id, s.teacher_name);
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [state.data]);

  const toggleSemester = async (sem, remove) => {
    if (!(await dialog({ title: `${remove ? 'Remove' : 'Restore'} ${sem.short_term} (${sem.session_name})?`, message: remove ? 'Its future classes are removed and students/teachers are notified. Use this when a semester finishes its classes.' : 'Its classes are scheduled again from the routine.' }))) return;
    const r = await run(() => api.post(`/api/routine/semesters/${sem.semester_id}/${remove ? 'remove' : 'restore'}`, {}), remove ? 'Semester removed from the routine.' : 'Semester restored.');
    if (r) { state.reload(); full.reload(); }
  };

  return (
    <Async state={state}>
      {d => {
        const v = d.active;
        if (!v) {
          return (
            <Page title="Class routine" actions={manage && <Link className="btn btn-primary" to="/routine/builder">Open routine builder</Link>}>
              <Notice tone="info">No class routine has been published yet.</Notice>
            </Page>
          );
        }
        const sems = v.semesters.filter(s => !hidden.has(s.semester_id));
        const visibleIds = sems.map(s => s.semester_id);
        return (
          <Page title={v.title || 'Class routine'} subtitle={`Version ${v.version_no} · effective from ${fmtDate(v.effective_from)} · published ${fmtDateTime(v.published_at)}`}
            actions={<>
              <Link className="btn btn-secondary" to={`/print/routine${qs({ semesters: visibleIds.join(','), teacher })}`} target="_blank"><Printer size={16} /> Print</Link>
              {manage && <Link className="btn btn-primary" to="/routine/builder">Routine builder</Link>}
            </>}>
            {v.change_summary && <Notice tone="info" title="Latest change">{v.change_summary}</Notice>}
            <div className="filters">
              <Field label="Highlight teacher">
                <select value={teacher} onChange={e => setTeacher(e.target.value)}><option value="">None</option>{teachers.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select>
              </Field>
              <Field label="Semesters shown">
                <div className="row">
                  {v.semesters.map(s => (
                    <label key={s.semester_id} className="check" title={`${s.session_name} · ${s.name}`}>
                      <input type="checkbox" checked={!hidden.has(s.semester_id)} onChange={() => setHidden(h => { const n = new Set(h); if (n.has(s.semester_id)) n.delete(s.semester_id); else n.add(s.semester_id); return n; })} /> {s.short_term}
                    </label>
                  ))}
                </div>
              </Field>
            </div>
            <Card pad={false}>
              <div className="card-body">
                <RoutineGrid config={v.config} semesters={sems} slots={v.slots.filter(s => visibleIds.includes(s.semester_id))} slotClass={s => (teacher && s.teacher_id === teacher ? 'mine' : '')} />
                <TeacherLegend slots={v.slots.filter(s => visibleIds.includes(s.semester_id))} />
              </div>
            </Card>
            {manage && full.data && (
              <Card title="Semesters in the published routine" className="mt">
                <Table dense rows={full.data.semesters} rowKey="semester_id" columns={[
                  { key: 'short_term', label: 'Year-Term' }, { key: 'session_name', label: 'Session' }, { key: 'name', label: 'Semester' },
                  { key: 'is_public', label: 'Shown', render: s => (s.is_public ? <Badge tone="green">Shown</Badge> : <Badge tone="gray">Removed {s.removed_at ? fmtDate(s.removed_at) : ''}</Badge>) },
                  { key: 'act', label: '', render: s => <Button size="sm" variant="secondary" disabled={busy} onClick={() => toggleSemester(s, !!s.is_public)}>{s.is_public ? 'Remove' : 'Restore'}</Button> },
                ]} />
              </Card>
            )}
          </Page>
        );
      }}
    </Async>
  );
}
