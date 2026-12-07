import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Pin, Plus } from 'lucide-react';
import { useCan } from '../auth.jsx';
import { api, fmtDateTime, labelOf, qs } from '../lib.js';
import { Async, Badge, Button, Card, Empty, Field, Modal, Page, useAction, useAsync, useDialog, useForm, useSubmit } from '../ui.jsx';
import { SemesterSelect } from '../shared.jsx';

const AUDIENCE = { ALL: 'Everyone', SESSION: 'One session (students) + teachers', SEMESTER: 'One semester (students) + teachers', TEACHERS: 'Teachers', STAFF: 'Staff' };
const CATEGORIES = ['DEPARTMENT', 'ACADEMIC', 'EXAM', 'EVENT', 'HOLIDAY', 'OTHER'];

const audienceText = n => (n.audience === 'SESSION' ? `Session ${n.session_name || ''}` : n.audience === 'SEMESTER' ? `${n.semester_name || 'Semester'}` : AUDIENCE[n.audience] || n.audience);

export function Notices() {
  const can = useCan();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const state = useAsync(() => api.get(`/api/notices${qs({ q: query, limit: 100 })}`), [query]);
  const [creating, setCreating] = useState(false);
  return (
    <Page title="Notice board" subtitle="Department notices. Each notice is shown only to its audience."
      actions={can('notices.manage') && <Button icon={Plus} onClick={() => setCreating(true)}>New notice</Button>}>
      <form className="filters" onSubmit={e => { e.preventDefault(); setQuery(q.trim()); }}>
        <Field label="Search"><input value={q} onChange={e => setQ(e.target.value)} placeholder="Title or text" /></Field>
        <Button type="submit" variant="secondary" style={{ alignSelf: 'flex-end' }}>Search</Button>
      </form>
      <Card pad={false}>
        <Async state={state}>
          {rows => (rows.length ? (
            <ul className="list" style={{ padding: '0 1rem' }}>
              {rows.map(n => (
                <li key={n.id}>
                  <Link to={`/notices/${n.id}`} style={{ color: 'inherit', display: 'block' }}>
                    <div className="row-between"><span className="list-item-title">{n.is_pinned ? <Pin size={14} style={{ marginRight: 4 }} /> : null}{n.title}</span><span className="small muted">{fmtDateTime(n.created_at)}</span></div>
                    <div className="small muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.body}</div>
                    <div className="row mt-s"><Badge>{labelOf(n.category)}</Badge><Badge tone="blue">{audienceText(n)}</Badge><span className="small muted">{n.author_name}</span></div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <Empty>{query ? 'No notice matches the search.' : 'No notices yet.'}</Empty>)}
        </Async>
      </Card>
      {creating && <NoticeForm onClose={() => setCreating(false)} onSaved={n => { setCreating(false); navigate(`/notices/${n.id}`); }} />}
    </Page>
  );
}

export function NoticeDetail() {
  const { id } = useParams();
  const can = useCan();
  const navigate = useNavigate();
  const state = useAsync(() => api.get(`/api/notices/${id}`), [id]);
  const [editing, setEditing] = useState(false);
  const [run] = useAction();
  const dialog = useDialog();
  const remove = async () => {
    if (!(await dialog({ title: 'Remove this notice?', message: 'It disappears from the notice board. The record stays in the audit history.', danger: true, confirmLabel: 'Remove' }))) return;
    const r = await run(() => api.del(`/api/notices/${id}`), 'Notice removed.');
    if (r) navigate('/notices');
  };
  return (
    <Async state={state}>
      {n => (
        <Page title={n.title} back={{ to: '/notices', label: 'Notice board' }}
          actions={can('notices.manage') && <><Button variant="secondary" onClick={() => setEditing(true)}>Edit</Button><Button variant="danger" onClick={remove}>Remove</Button></>}>
          <Card>
            <div className="row mb"><Badge>{labelOf(n.category)}</Badge><Badge tone="blue">{audienceText(n)}</Badge>{n.is_pinned ? <Badge tone="amber">Pinned</Badge> : null}</div>
            <div className="pre-line">{n.body}</div>
            <p className="small muted mt">Published by {n.author_name} · {fmtDateTime(n.created_at)}{n.updated_at !== n.created_at ? ` · edited ${fmtDateTime(n.updated_at)}` : ''}</p>
          </Card>
          {editing && <NoticeForm notice={n} onClose={() => setEditing(false)} onSaved={x => { setEditing(false); state.setData(x); }} />}
        </Page>
      )}
    </Async>
  );
}

function NoticeForm({ notice, onClose, onSaved }) {
  const sessions = useAsync(() => api.get('/api/sessions'), []);
  const semesters = useAsync(() => api.get('/api/semesters'), []);
  const form = useForm({
    title: notice ? notice.title : '', body: notice ? notice.body : '', category: notice ? notice.category : 'DEPARTMENT', audience: notice ? notice.audience : 'ALL',
    session_id: notice ? notice.session_id || '' : '', semester_id: notice ? notice.semester_id || '' : '', is_pinned: notice ? !!notice.is_pinned : false,
  });
  const [submit, busy] = useSubmit(form);
  const v = form.values;
  const save = async () => {
    const r = await submit(() => (notice ? api.patch(`/api/notices/${notice.id}`, v) : api.post('/api/notices', v)), notice ? 'Notice updated.' : 'Notice published; its audience was notified.');
    if (r) onSaved(r);
  };
  return (
    <Modal title={notice ? 'Edit notice' : 'New notice'} wide onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={busy} onClick={save}>{notice ? 'Save' : 'Publish'}</Button></>}>
      <div className="form-grid">
        <Field label="Title" error={form.errors.title} className="span-2"><input {...form.bind('title')} maxLength={200} /></Field>
        <Field label="Category"><select {...form.bind('category')}>{[...new Set([...CATEGORIES, v.category])].map(c => <option key={c} value={c}>{labelOf(c)}</option>)}</select></Field>
        <Field label="Audience" error={form.errors.audience}><select {...form.bind('audience')}>{Object.entries(AUDIENCE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        {v.audience === 'SESSION' && (
          <Field label="Session" error={form.errors.session_id}><select {...form.bind('session_id')}><option value="">Choose…</option>{(sessions.data || []).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        )}
        {v.audience === 'SEMESTER' && (
          <Field label="Semester" error={form.errors.semester_id}><SemesterSelect sessions={sessions.data} semesters={semesters.data} value={v.semester_id} onChange={x => form.set('semester_id', x)} allowEmpty="Choose…" /></Field>
        )}
        <Field label="Text" error={form.errors.body} className="span-2"><textarea rows={8} {...form.bind('body')} /></Field>
      </div>
      <label className="check mt-s"><input type="checkbox" checked={!!v.is_pinned} onChange={e => form.set('is_pinned', e.target.checked)} /> Pin to the top of the board</label>
      {!notice && <p className="small muted mt-s">Publishing sends a notification to everyone in the audience.</p>}
    </Modal>
  );
}
