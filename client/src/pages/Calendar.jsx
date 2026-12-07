import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { useCan } from '../auth.jsx';
import { api, fmtDate, fmtDateTime, labelOf } from '../lib.js';
import { Async, Badge, Button, Card, Empty, Field, KV, Notice, Page, StatusBadge, Table, useAction, useAsync, useDialog } from '../ui.jsx';

const KINDS = ['SEMESTER_START', 'SEMESTER_END', 'NEXT_SEMESTER_START', 'CLASS_END', 'EXAM', 'HOLIDAY', 'RESULT', 'OTHER'];
const KIND_LABELS = { SEMESTER_START: 'Semester start', SEMESTER_END: 'Semester end', NEXT_SEMESTER_START: 'Next semester start', CLASS_END: 'Last class', EXAM: 'Examination', HOLIDAY: 'Holiday / closure', RESULT: 'Result', OTHER: 'Other' };

export function CalendarEvents() {
  const [days, setDays] = useState(180);
  const state = useAsync(() => api.get(`/api/calendar/events?days=${days}`), [days]);
  return (
    <Page title="Academic calendar" subtitle="Events from confirmed academic calendars only.">
      <div className="filters">
        <Field label="Show the next"><select value={days} onChange={e => setDays(Number(e.target.value))}><option value={60}>60 days</option><option value={180}>6 months</option><option value={400}>13 months</option></select></Field>
      </div>
      <Card pad={false}>
        <Async state={state}>
          {rows => (
            <Table rows={rows} empty="No confirmed calendar events in this period."
              columns={[
                { key: 'start_date', label: 'Date', nowrap: true, render: e => `${fmtDate(e.start_date)}${e.end_date && e.end_date !== e.start_date ? ` – ${fmtDate(e.end_date)}` : ''}` },
                { key: 'title', label: 'Event' },
                { key: 'kind', label: 'Type', render: e => KIND_LABELS[e.kind] || labelOf(e.kind) },
                { key: 'semester', label: 'Semester', render: e => [e.session_name, e.semester_name].filter(Boolean).join(' · ') || '—' },
              ]} />
          )}
        </Async>
      </Card>
    </Page>
  );
}

export function CalendarReview() {
  const { id } = useParams();
  const can = useCan();
  const state = useAsync(() => api.get(`/api/calendars/${id}`), [id]);
  const sem = useAsync(() => (state.data ? api.get(`/api/semesters/${state.data.semester_id}`) : Promise.resolve(null)), [state.data && state.data.semester_id]);
  const [draft, setDraft] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [applyDates, setApplyDates] = useState(true);
  const [applyNext, setApplyNext] = useState(true);
  const [run, busy] = useAction();
  const dialog = useDialog();

  useEffect(() => {
    if (state.data) { setDraft(JSON.parse(JSON.stringify(state.data.reviewed || state.data.extracted || { events: [] }))); setDirty(false); }
  }, [state.data]);

  const c = state.data;
  const editable = c && c.status === 'PENDING_REVIEW' && can('calendar.upload');
  const issues = (c && c.issues) || [];
  const issueFor = field => issues.filter(i => i.field === field || (field && i.field && i.field.startsWith(`${field}.`)));
  const set = (k, v) => { setDraft(d => ({ ...d, [k]: v })); setDirty(true); };
  const setEvent = (i, k, v) => { setDraft(d => ({ ...d, events: d.events.map((e, j) => (j === i ? { ...e, [k]: v } : e)) })); setDirty(true); };

  const save = async () => {
    const r = await run(() => api.put(`/api/calendars/${id}/review`, draft), 'Corrections saved and re-checked.');
    if (r) state.reload();
  };
  const confirm = async () => {
    if (dirty) { const r = await run(() => api.put(`/api/calendars/${id}/review`, draft)); if (!r) return; }
    if (!(await dialog({ title: 'Confirm this academic calendar?', message: `${applyDates ? 'The semester dates will be updated and the status re-checked. ' : ''}${applyNext ? 'The expected start of the next semester will be recorded. ' : ''}Students and teachers will be notified.` }))) return;
    const r = await run(() => api.post(`/api/calendars/${id}/confirm`, { applyDates, applyNextStart: applyNext }), 'Calendar confirmed.');
    if (r) state.reload();
  };
  const reject = async () => {
    const note = await dialog({ title: 'Reject this upload?', input: 'Reason', required: true, multiline: true, danger: true, confirmLabel: 'Reject' });
    if (!note) return;
    const r = await run(() => api.post(`/api/calendars/${id}/reject`, { note }), 'Upload rejected.');
    if (r) state.reload();
  };

  return (
    <Async state={state}>
      {() => (
        <Page title={`Academic calendar v${c.version_no}`} subtitle={sem.data ? `${sem.data.session_name} · ${sem.data.name}` : ''}
          back={{ to: `/semesters/${c.semester_id}`, label: 'Semester' }}
          actions={<a className="btn btn-secondary" href={`/api/calendars/${id}/file?inline=1`} target="_blank" rel="noreferrer">Open original file</a>}>
          <Card>
            <KV items={[
              ['Status', <StatusBadge key="s" status={c.status} />], ['File', c.original_name], ['Extraction', c.method === 'AI' ? 'AI-assisted (Claude)' : c.method ? labelOf(c.method) : 'Rule-based'],
              ['Uploaded', `${fmtDateTime(c.uploaded_at)} · ${c.uploaded_by_name || '—'}`], c.confirmed_at && ['Confirmed', `${fmtDateTime(c.confirmed_at)} · ${c.confirmed_by_name || '—'}`], c.note && ['Note', c.note],
            ]} />
          </Card>
          {c.status === 'PENDING_REVIEW' && <Notice tone="info" title="Review before confirming">Check every date against the original file. Dates that the document does not state clearly are left empty, never guessed.</Notice>}
          {issues.length > 0 && (
            <Card title={`Checks (${issues.filter(i => i.level === 'error').length} blocking)`} className="mt">
              <ul className="list">{issues.map((i, k) => <li key={k} className="row"><Badge tone={i.level === 'error' ? 'red' : i.level === 'warning' ? 'amber' : 'blue'}>{i.level}</Badge><span>{i.message}</span></li>)}</ul>
            </Card>
          )}
          {draft && (
            <>
              <Card title="Key dates" className="mt">
                <div className="form-grid">
                  {[['semester_start', 'Semester start'], ['semester_end', 'Semester end'], ['next_semester_start', 'Next semester start']].map(([k, label]) => {
                    const cand = c.extracted && c.extracted.candidates && c.extracted.candidates[k];
                    return (
                      <Field key={k} label={label} error={issueFor(k).filter(i => i.level === 'error').map(i => i.message).join(' ')}
                        hint={cand && cand.length > 1 ? `Several dates found: ${cand.map(fmtDate).join(', ')}` : cand && cand.length === 1 ? `Found in document: ${fmtDate(cand[0])}` : 'Not found in the document'}>
                        <input type="date" value={draft[k] || ''} disabled={!editable} onChange={e => set(k, e.target.value || null)} />
                      </Field>
                    );
                  })}
                </div>
              </Card>
              <Card title={`Events (${draft.events.length})`} className="mt" pad={false}
                actions={editable && <Button size="sm" variant="secondary" icon={Plus} onClick={() => { set('events', [...draft.events, { kind: 'OTHER', title: '', start_date: null, end_date: null, flags: [] }]); }}>Add event</Button>}>
                {draft.events.length ? (
                  <div className="table-wrap">
                    <table className="data dense">
                      <thead><tr><th>Type</th><th>Title</th><th>Start</th><th>End</th><th>Source text / checks</th>{editable && <th />}</tr></thead>
                      <tbody>
                        {draft.events.map((e, i) => {
                          const evIssues = issueFor(`events.${i}`);
                          return (
                            <tr key={e.id || i} className={evIssues.some(x => x.level === 'error') ? 'row-error' : evIssues.some(x => x.level === 'warning') ? 'row-warn' : ''}>
                              <td><select value={e.kind} disabled={!editable} onChange={x => setEvent(i, 'kind', x.target.value)}>{KINDS.map(k => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}</select></td>
                              <td style={{ minWidth: 220 }}><input value={e.title || ''} disabled={!editable} onChange={x => setEvent(i, 'title', x.target.value)} /></td>
                              <td><input type="date" value={e.start_date || ''} disabled={!editable} onChange={x => setEvent(i, 'start_date', x.target.value || null)} /></td>
                              <td><input type="date" value={e.end_date || ''} disabled={!editable} onChange={x => setEvent(i, 'end_date', x.target.value || null)} /></td>
                              <td className="small" style={{ minWidth: 220 }}>
                                {e.source_text && <div className="muted">“{e.source_text}”</div>}
                                {evIssues.map((x, k) => <div key={k} className={x.level === 'error' ? 'field-error' : ''}>{x.message}</div>)}
                              </td>
                              {editable && <td><button className="icon-btn" aria-label="Delete event" onClick={() => set('events', draft.events.filter((_, j) => j !== i))}><Trash2 size={16} /></button></td>}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : <Empty>No events were recognised. Add them manually from the original file.</Empty>}
              </Card>
              {editable && (
                <Card className="mt">
                  <div className="row-between">
                    <div className="stack" style={{ gap: '.3rem' }}>
                      {can('calendar.confirm') && <>
                        <label className="check"><input type="checkbox" checked={applyDates} onChange={e => setApplyDates(e.target.checked)} /> Apply the semester start and end dates</label>
                        <label className="check"><input type="checkbox" checked={applyNext} onChange={e => setApplyNext(e.target.checked)} /> Record the expected start of the next semester</label>
                      </>}
                    </div>
                    <div className="row">
                      <Button variant="secondary" busy={busy} disabled={!dirty} onClick={save}>Save corrections</Button>
                      {can('calendar.confirm') && <Button variant="danger" disabled={busy} onClick={reject}>Reject</Button>}
                      {can('calendar.confirm') ? <Button busy={busy} onClick={confirm}>Confirm calendar</Button> : <span className="small muted">An Admin will confirm it.</span>}
                    </div>
                  </div>
                </Card>
              )}
            </>
          )}
          {c.status !== 'PENDING_REVIEW' && <p className="small muted mt">To change a confirmed calendar, upload a new version from the <Link to={`/semesters/${c.semester_id}`}>semester page</Link>.</p>}
        </Page>
      )}
    </Async>
  );
}
