import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { useCan } from '../auth.jsx';
import { api, fmtDateTime, labelOf } from '../lib.js';
import { Async, Badge, Button, Card, Empty, Field, KV, Notice, Page, StatusBadge, Table, Tabs, useAction, useAsync, useDialog } from '../ui.jsx';

export function Teachers() {
  const can = useCan();
  const navigate = useNavigate();
  const state = useAsync(() => api.get('/api/teachers'), []);
  const [q, setQ] = useState('');
  const [run] = useAction();
  const dialog = useDialog();
  const setCode = async t => {
    const code = await dialog({ title: `Routine code for ${t.name}`, message: 'A short code (e.g. initials) printed in the class routine. Leave empty to use automatic initials.', input: 'Code', defaultValue: t.short_code || '' });
    if (code === null) return;
    const r = await run(() => api.put(`/api/teacher-codes/${encodeURIComponent(`T:${t.id}`)}`, { code }), 'Routine code saved.');
    if (r) state.reload();
  };
  return (
    <Page title="Teachers" subtitle="Official CSE teacher directory, synchronised from the university website and approved by the Admin. It cannot be edited by hand.">
      <div className="filters"><Field label="Search"><input value={q} onChange={e => setQ(e.target.value)} placeholder="Name, designation or research area" /></Field></div>
      <Card pad={false}>
        <Async state={state}>
          {rows => {
            const ql = q.trim().toLowerCase();
            const list = ql ? rows.filter(t => [t.name, t.designation, t.research_areas].some(x => x && x.toLowerCase().includes(ql))) : rows;
            return (
              <Table rows={list} onRowClick={t => navigate(`/teachers/${t.id}`)} empty={rows.length ? 'No teacher matches the search.' : 'The directory is empty. The Admin must run the website sync and approve the teacher list.'}
                columns={[
                  { key: 'name', label: 'Name', render: t => <b>{t.name}</b> },
                  { key: 'designation', label: 'Designation' },
                  { key: 'research_areas', label: 'Research areas', render: t => <span className="small">{t.research_areas || '—'}</span> },
                  { key: 'email', label: 'Office e-mail', render: t => t.email || '—' },
                  can('routine.manage') && { key: 'short_code', label: 'Routine code', render: t => <button className="link-btn" onClick={e => { e.stopPropagation(); setCode(t); }}>{t.short_code || 'set'}</button> },
                ].filter(Boolean)} />
            );
          }}
        </Async>
      </Card>
    </Page>
  );
}

export function TeacherProfile() {
  const { id } = useParams();
  const state = useAsync(() => api.get(`/api/teachers/${id}`), [id]);
  return (
    <Async state={state}>
      {t => (
        <Page title={t.name} subtitle={t.designation} back={{ to: '/teachers', label: 'Teachers' }}
          actions={t.profile_url && <a className="btn btn-secondary" href={t.profile_url} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Official profile</a>}>
          {!t.is_active && <Notice tone="warning">This teacher is no longer listed on the official website.</Notice>}
          <Card>
            <div className="row" style={{ alignItems: 'flex-start', gap: '1.2rem' }}>
              {t.photo_url && <img src={t.photo_url} alt="" style={{ width: 110, height: 130, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }} referrerPolicy="no-referrer" />}
              <div style={{ flex: 1, minWidth: 240 }}>
                <KV items={[
                  ['Designation', t.designation], ['Office e-mail', t.email], ['Office phone', t.office_phone], ['Publications', t.publication_count],
                  ['Qualifications', t.qualifications], ['Research areas', t.research_areas], ['Last synchronised', fmtDateTime(t.last_synced_at)],
                ]} />
              </div>
            </div>
          </Card>
          {Array.isArray(t.courses) && (
            <Card title="Courses this semester" className="mt">
              <Table rows={t.courses} empty="No courses in running semesters." columns={[
                { key: 'course_code', label: 'Course', render: c => <Link to={`/courses/${c.id || c.offering_id}`}>{c.course_code} {c.title}</Link> },
                { key: 'semester_name', label: 'Semester', render: c => `${c.session_name || ''} ${c.semester_name || ''}` },
              ]} />
            </Card>
          )}
          <p className="small muted mt">Teacher information comes only from the official website (pust.ac.bd) after Admin approval. Personal phone numbers are not stored.</p>
        </Page>
      )}
    </Async>
  );
}

export function TeacherSync() {
  const [tab, setTab] = useState('PENDING');
  const runs = useAsync(() => api.get('/api/teachers/sync/runs'), []);
  const changes = useAsync(() => api.get(`/api/teachers/sync/changes?status=${tab === 'ALL' ? '' : tab}`), [tab]);
  const depts = useAsync(() => api.get('/api/external/departments'), []);
  const [selected, setSelected] = useState(new Set());
  const [run, busy] = useAction();
  const dialog = useDialog();

  const syncNow = async () => {
    const r = await run(() => api.post('/api/teachers/sync', {}), x => `Website read: ${x.fetched} profiles; ${x.ADDED} new, ${x.MODIFIED} modified, ${x.REMOVED} removed.`);
    runs.reload(); changes.reload();
    return r;
  };
  const syncExternal = async () => {
    const r = await run(() => api.post('/api/external/sync', {}), 'Other departments\' teacher lists were updated (used only for non-department course teachers).');
    if (r) depts.reload();
  };
  const decide = async (ids, approve) => {
    const note = approve ? '' : await dialog({ title: `Reject ${ids.length} change(s)?`, input: 'Reason (kept in the audit trail)', required: true, multiline: true, danger: true, confirmLabel: 'Reject' });
    if (!approve && !note) return;
    const r = await run(() => api.post('/api/teachers/sync/changes/review-many', { ids, decision: approve ? 'APPROVE' : 'REJECT', note }), x => {
      const bad = x.filter(y => !y.ok).length;
      return `${x.length - bad} change(s) ${approve ? 'approved' : 'rejected'}${bad ? `, ${bad} failed` : ''}.`;
    });
    if (r) { setSelected(new Set()); changes.reload(); }
  };
  const toggle = id => setSelected(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const last = runs.data && runs.data[0];

  return (
    <Page title="Teacher directory sync" subtitle="Only teachers listed under the CSE department on the official website are imported; officers are excluded. Every change needs your approval."
      actions={<><Button icon={RefreshCw} busy={busy} onClick={syncNow}>Check website now</Button><Button variant="secondary" disabled={busy} onClick={syncExternal}>Update other departments</Button></>}>
      {last && last.status === 'FAILED' && <Notice tone="error" title="The last sync failed">{last.error} Existing teacher records were kept.</Notice>}
      {last && last.status === 'SUCCESS' && last.error && <Notice tone="warning" title="Last sync warnings">{last.error}</Notice>}
      <Tabs value={tab} onChange={t => { setTab(t); setSelected(new Set()); }} tabs={[{ key: 'PENDING', label: 'Waiting for approval' }, { key: 'APPROVED', label: 'Approved' }, { key: 'REJECTED', label: 'Rejected' }, { key: 'ALL', label: 'All' }]} />
      <Card pad={false} actions={tab === 'PENDING' && changes.data && changes.data.length > 0 && <>
        <Button size="sm" variant="secondary" onClick={() => setSelected(new Set(selected.size === changes.data.length ? [] : changes.data.map(c => c.id)))}>{selected.size === changes.data.length ? 'Select none' : 'Select all'}</Button>
        <Button size="sm" variant="success" disabled={!selected.size} busy={busy} onClick={() => decide([...selected], true)}>Approve selected</Button>
        <Button size="sm" variant="danger" disabled={!selected.size || busy} onClick={() => decide([...selected], false)}>Reject selected</Button>
      </>} title="Detected changes">
        <Async state={changes}>
          {rows => rows.length ? (
            <ul className="list" style={{ padding: '0 1rem' }}>
              {rows.map(c => {
                const t = c.after || c.before || {};
                return (
                  <li key={c.id}>
                    <div className="row" style={{ alignItems: 'flex-start' }}>
                      {c.status === 'PENDING' && <input type="checkbox" checked={selected.has(c.id)} onChange={() => toggle(c.id)} aria-label="Select change" style={{ marginTop: 4 }} />}
                      <div style={{ flex: 1 }}>
                        <div className="row"><b>{t.name}</b><Badge tone={c.change_type === 'ADDED' ? 'green' : c.change_type === 'REMOVED' ? 'red' : 'amber'}>{labelOf(c.change_type)}</Badge><StatusBadge status={c.status} /></div>
                        <div className="small muted">{t.designation} · detected {fmtDateTime(c.created_at)}{t.profile_url && <> · <a href={t.profile_url} target="_blank" rel="noreferrer">official profile</a></>}</div>
                        {c.change_type === 'MODIFIED' && c.changed.length > 0 && (
                          <table className="data dense mt-s"><thead><tr><th>Field</th><th>Current</th><th>On the website</th></tr></thead>
                            <tbody>{c.changed.map(f => <tr key={f.field}><td>{f.label}</td><td className="small">{String((c.before || {})[f.field] ?? '—')}</td><td className="small"><b>{String((c.after || {})[f.field] ?? '—')}</b></td></tr>)}</tbody></table>
                        )}
                        {c.change_type === 'ADDED' && <div className="small">{[t.qualifications, t.research_areas, t.email].filter(Boolean).join(' · ')}</div>}
                        {c.review_note && <div className="small">Note: {c.review_note} ({c.reviewed_by_name})</div>}
                      </div>
                      {c.status === 'PENDING' && <div className="row"><Button size="sm" variant="success" disabled={busy} onClick={() => decide([c.id], true)}>Approve</Button><Button size="sm" variant="secondary" disabled={busy} onClick={() => decide([c.id], false)}>Reject</Button></div>}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : <Empty>{tab === 'PENDING' ? 'Nothing waits for approval.' : 'No changes.'}</Empty>}
        </Async>
      </Card>
      <Card title="Sync history" className="mt" pad={false}>
        <Async state={runs}>
          {rows => (
            <Table dense rows={rows} empty="The website has not been checked yet." columns={[
              { key: 'started_at', label: 'Started', render: r => fmtDateTime(r.started_at) },
              { key: 'status', label: 'Result', render: r => <StatusBadge status={r.status} /> },
              { key: 'counts', label: 'Read / new / modified / removed', render: r => `${r.fetched_count ?? '—'} / ${r.added_count ?? 0} / ${r.modified_count ?? 0} / ${r.removed_count ?? 0}` },
              { key: 'by', label: 'Triggered by', render: r => r.triggered_by_name || 'Scheduler' },
              { key: 'error', label: 'Message', render: r => <span className="small">{r.error || ''}</span> },
            ]} />
          )}
        </Async>
      </Card>
      <p className="small muted mt">Other departments loaded: {depts.data ? depts.data.length : '…'} (used only to pick teachers of non-CSE courses).</p>
    </Page>
  );
}
