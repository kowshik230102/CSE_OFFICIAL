import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, Download, Eye, MessageCircle, Plus, Upload } from 'lucide-react';
import { api, fmtBytes, fmtDateTime, labelOf, timeAgo } from '../lib.js';
import { Async, Badge, Button, Card, Empty, Field, Modal, Notice, StatusBadge, Table, useAction, useAsync, useDialog, useForm, useSubmit } from '../ui.jsx';

const CATEGORIES = ['LECTURE_NOTE', 'SLIDE', 'ASSIGNMENT', 'LAB_MATERIAL', 'NOTICE', 'OTHER'];

export function CourseResources({ offeringId }) {
  const [params] = useSearchParams();
  const focus = params.get('item');
  const state = useAsync(() => api.get(`/api/courses/${offeringId}/resources`), [offeringId]);
  const [editing, setEditing] = useState(null); // null | 'new' | 'contribute' | resource
  const [run, busy] = useAction();
  const dialog = useDialog();

  const move = async (list, idx, dir) => {
    const ids = list.map(r => r.id);
    const j = idx + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[idx], ids[j]] = [ids[j], ids[idx]];
    const r = await run(() => api.post(`/api/courses/${offeringId}/resources/order`, { ids }));
    if (r) state.reload();
  };
  const remove = async r => {
    if (!(await dialog({ title: `Delete “${r.title}”?`, message: 'It is hidden from students. An Admin or teacher can restore it later.', danger: true, confirmLabel: 'Delete' }))) return;
    const x = await run(() => api.del(`/api/resources/${r.id}`), 'Material deleted.');
    if (x) state.reload();
  };
  const moderate = async (r, approve) => {
    const note = approve ? '' : await dialog({ title: 'Reject this contribution?', input: 'Reason (sent to the student)', required: true, multiline: true, danger: true, confirmLabel: 'Reject' });
    if (!approve && !note) return;
    const x = await run(() => api.post(`/api/resources/${r.id}/moderate`, { approve, note }), approve ? 'Contribution approved.' : 'Contribution rejected.');
    if (x) state.reload();
  };

  return (
    <Async state={state}>
      {d => (
        <div className="stack">
          <div className="row-between">
            <p className="muted small" style={{ margin: 0 }}>Files are only available to members of this course and are downloaded through the portal.</p>
            <div className="row">
              {d.canManage && <Button icon={Plus} onClick={() => setEditing('new')}>Add material</Button>}
              {d.canContribute && <Button variant="secondary" icon={Upload} onClick={() => setEditing('contribute')}>Contribute a file</Button>}
            </div>
          </div>
          <Card title="Course materials" pad={false}>
            {d.official.length ? (
              <ul className="list" style={{ padding: '0 1rem' }}>
                {d.official.map((r, i) => (
                  <ResourceItem key={r.id} r={r} focus={focus === r.id} manage={d.canManage}
                    onEdit={() => setEditing(r)} onDelete={() => remove(r)}
                    onUp={() => move(d.official, i, -1)} onDown={() => move(d.official, i, 1)} busy={busy} />
                ))}
              </ul>
            ) : <Empty>No materials yet.</Empty>}
          </Card>
          {(d.contributions.length > 0 || d.canContribute) && (
            <Card title={`Student contributions${d.pendingCount ? ` (${d.pendingCount} waiting for review)` : ''}`} pad={false}>
              {d.contributions.length ? (
                <ul className="list" style={{ padding: '0 1rem' }}>
                  {d.contributions.map(r => (
                    <ResourceItem key={r.id} r={r} focus={focus === r.id} contribution
                      extra={d.canManage && r.moderation_status === 'PENDING' && (
                        <div className="row mt-s"><Button size="sm" variant="success" busy={busy} onClick={() => moderate(r, true)}>Approve</Button><Button size="sm" variant="secondary" disabled={busy} onClick={() => moderate(r, false)}>Reject</Button></div>
                      )} />
                  ))}
                </ul>
              ) : <Empty>No contributions yet. Contributions are visible to classmates after a teacher approves them.</Empty>}
            </Card>
          )}
          {editing && <ResourceForm offeringId={offeringId} resource={typeof editing === 'object' ? editing : null} contribute={editing === 'contribute'}
            onClose={() => setEditing(null)} onSaved={() => { setEditing(null); state.reload(); }} />}
        </div>
      )}
    </Async>
  );
}

function ResourceItem({ r, manage, onEdit, onDelete, onUp, onDown, busy, extra, contribution, focus }) {
  const [open, setOpen] = useState(focus);
  const [history, setHistory] = useState(false);
  return (
    <li id={`res-${r.id}`} style={focus ? { background: '#fffbeb' } : undefined}>
      <div className="row-between">
        <div style={{ minWidth: 0 }}>
          <div className="list-item-title">{r.title} {contribution ? <StatusBadge status={r.moderation_status} /> : <Badge>{labelOf(r.category)}</Badge>}</div>
          {r.description && <div className="small pre-line">{r.description}</div>}
          <div className="small muted">
            {r.original_name ? `${r.original_name} (${fmtBytes(r.size_bytes)}) · ` : ''}{r.uploader_name} · {fmtDateTime(r.created_at)}
            {r.replaced_count ? ` · file replaced ${r.replaced_count}×` : ''}
          </div>
        </div>
        <div className="row">
          {r.file_id && <>
            <a className="btn btn-sm btn-secondary" href={`/api/resources/${r.id}/download?inline=1`} target="_blank" rel="noreferrer"><Eye size={14} /> View</a>
            <a className="btn btn-sm btn-secondary" href={`/api/resources/${r.id}/download`}><Download size={14} /> Download</a>
          </>}
          <Button size="sm" variant="ghost" icon={MessageCircle} onClick={() => setOpen(o => !o)}>{r.reply_count || 0}</Button>
          {manage && <>
            <button className="icon-btn" onClick={onUp} disabled={busy} aria-label="Move up"><ArrowUp size={15} /></button>
            <button className="icon-btn" onClick={onDown} disabled={busy} aria-label="Move down"><ArrowDown size={15} /></button>
            <Button size="sm" variant="secondary" onClick={onEdit}>Edit</Button>
            {r.replaced_count > 0 && <Button size="sm" variant="secondary" onClick={() => setHistory(true)}>History</Button>}
            <Button size="sm" variant="secondary" onClick={onDelete}>Delete</Button>
          </>}
        </div>
      </div>
      {extra}
      {open && <Replies resourceId={r.id} />}
      {history && <FileHistory r={r} onClose={() => setHistory(false)} />}
    </li>
  );
}

function Replies({ resourceId }) {
  const state = useAsync(() => api.get(`/api/resources/${resourceId}/replies`), [resourceId]);
  const [text, setText] = useState('');
  const [run, busy] = useAction();
  const dialog = useDialog();
  const send = async () => {
    if (!text.trim()) return;
    const r = await run(() => api.post(`/api/resources/${resourceId}/replies`, { body: text.trim() }));
    if (r) { setText(''); state.reload(); }
  };
  const remove = async x => {
    if (!(await dialog({ title: 'Remove this reply?', danger: true, confirmLabel: 'Remove' }))) return;
    const r = await run(() => api.del(`/api/resource-replies/${x.id}`));
    if (r) state.reload();
  };
  return (
    <div style={{ margin: '.6rem 0 0 1rem', borderLeft: '3px solid var(--border)', paddingLeft: '.8rem' }}>
      <Async state={state}>
        {rows => (
          <>
            {rows.length === 0 && <div className="small muted">No replies yet.</div>}
            {rows.map(x => (
              <div key={x.id} className="small" style={{ marginBottom: '.5rem' }}>
                <b>{x.author_name}</b> <span className="muted">({labelOf(x.author_role)}) · {timeAgo(x.created_at)}</span>
                {(x.mine || x.can_delete) && !x.removed && <button className="link-btn small" onClick={() => remove(x)}> remove</button>}
                <div className="pre-line">{x.removed ? <i className="muted">Removed</i> : x.body}</div>
              </div>
            ))}
          </>
        )}
      </Async>
      <div className="row mt-s">
        <input value={text} onChange={e => setText(e.target.value)} placeholder="Ask a question or reply…" onKeyDown={e => { if (e.key === 'Enter') send(); }} style={{ flex: 1 }} />
        <Button size="sm" busy={busy} onClick={send}>Reply</Button>
      </div>
    </div>
  );
}

function FileHistory({ r, onClose }) {
  const state = useAsync(() => api.get(`/api/resources/${r.id}/history`), [r.id]);
  return (
    <Modal title={`File history · ${r.title}`} onClose={onClose}>
      <Async state={state}>
        {rows => (
          <Table rows={Array.isArray(rows) ? rows : rows.items || []} empty="No earlier files."
            columns={[
              { key: 'original_name', label: 'File' }, { key: 'replaced_at', label: 'Replaced', render: h => fmtDateTime(h.replaced_at || h.created_at) },
              { key: 'by', label: 'By', render: h => h.replaced_by_name || h.uploader_name || '—' },
              { key: 'dl', label: '', render: h => <a href={`/api/resources/${r.id}/download?version=${h.id}`}>Download</a> },
            ]} />
        )}
      </Async>
    </Modal>
  );
}

function ResourceForm({ offeringId, resource, contribute, onClose, onSaved }) {
  const form = useForm({ title: resource ? resource.title : '', description: resource ? resource.description || '' : '', category: resource ? resource.category : 'LECTURE_NOTE' });
  const [file, setFile] = useState(null);
  const [submit, busy] = useSubmit(form);
  const save = async () => {
    let r;
    if (resource) {
      r = await submit(async () => {
        const x = await api.patch(`/api/resources/${resource.id}`, { ...form.values, version: resource.version });
        if (file) await api.upload(`/api/resources/${resource.id}/file`, { file });
        return x;
      }, 'Material updated.');
    } else {
      r = await submit(() => api.upload(`/api/courses/${offeringId}/resources`, { ...form.values, category: contribute ? undefined : form.values.category, file }),
        contribute ? 'Sent for review. Your teacher will approve it.' : 'Material added; students were notified.');
    }
    if (r) onSaved();
  };
  return (
    <Modal title={resource ? 'Edit material' : contribute ? 'Contribute a file' : 'Add course material'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={busy} onClick={save}>{resource ? 'Save' : contribute ? 'Send for review' : 'Add'}</Button></>}>
      <div className="stack">
        <Field label="Title" error={form.errors.title}><input {...form.bind('title')} autoFocus /></Field>
        {!contribute && (
          <Field label="Category" error={form.errors.category}>
            <select {...form.bind('category')}>{CATEGORIES.map(c => <option key={c} value={c}>{labelOf(c)}</option>)}</select>
          </Field>
        )}
        <Field label="Description" error={form.errors.description}><textarea rows={3} {...form.bind('description')} /></Field>
        <Field label={resource ? 'Replace the file (optional)' : 'File'} hint="PDF, Office documents, images, text or ZIP. The previous file is kept in the history.">
          <input type="file" onChange={e => setFile(e.target.files[0] || null)} />
        </Field>
        {contribute && <Notice tone="info">Your file is shown to classmates only after a teacher approves it.</Notice>}
      </div>
    </Modal>
  );
}
