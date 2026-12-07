import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Printer, Trash2 } from 'lucide-react';
import { api, fmtDateTime, labelOf, qs } from '../lib.js';
import { Async, Badge, Button, Card, Empty, Field, Modal, Notice, Page, Tabs, useAction, useAsync, useDialog, useToast } from '../ui.jsx';
import { RoutineGrid, TeacherLegend } from '../shared.jsx';

const termOf = s => s.short_term || `${s.year_no}-${s.term_no}`;

export function RoutineBuilder() {
  const draft = useAsync(() => api.get('/api/routine/draft'), []);
  return (
    <Async state={draft}>
      {d => (d ? <Builder draft={d} reload={draft.reload} setDraft={draft.setData} /> : <StartDraft onCreated={draft.reload} />)}
    </Async>
  );
}

function StartDraft({ onCreated }) {
  const versions = useAsync(() => api.get('/api/routine/versions'), []);
  const [title, setTitle] = useState('Class Routine');
  const [basedOn, setBasedOn] = useState('');
  const [run, busy] = useAction();
  const create = async () => {
    const r = await run(() => api.post('/api/routine/drafts', { title, basedOnId: basedOn || undefined }), 'Draft created.');
    if (r) onCreated();
  };
  return (
    <Page title="Routine builder" subtitle="Build a new class routine as a draft. Students and teachers see it only after it is published.">
      <Card title="Start a new draft">
        <div className="form-grid">
          <Field label="Title"><input value={title} onChange={e => setTitle(e.target.value)} /></Field>
          <Field label="Start from">
            <select value={basedOn} onChange={e => setBasedOn(e.target.value)}>
              <option value="">An empty routine</option>
              {(versions.data || []).filter(v => v.status !== 'DRAFT').map(v => <option key={v.id} value={v.id}>Copy of version {v.version_no} ({labelOf(v.status)})</option>)}
            </select>
          </Field>
        </div>
        <div className="form-actions"><Button busy={busy} onClick={create}>Create draft</Button></div>
      </Card>
      <Async state={versions}>
        {vs => vs.length > 0 && (
          <Card title="Routine versions" className="mt">
            <ul className="list">{vs.map(v => <li key={v.id}><b>Version {v.version_no}</b> · {v.title} · <Badge tone={v.status === 'PUBLISHED' ? 'green' : 'gray'}>{labelOf(v.status)}</Badge> <span className="small muted">{v.slot_count} slots · {fmtDateTime(v.published_at || v.updated_at)}{v.change_summary ? ` · ${v.change_summary}` : ''}</span></li>)}</ul>
          </Card>
        )}
      </Async>
    </Page>
  );
}

function Builder({ draft, reload, setDraft }) {
  const toast = useToast();
  const dialog = useDialog();
  const [run, busy] = useAction();
  const cfg = draft.config;
  const validation = useAsync(() => api.get(`/api/routine/versions/${draft.id}/validate`), [draft.id, draft.lock_version]);
  const allSems = useAsync(() => api.get('/api/semesters'), []);
  const teachers = useAsync(() => api.get('/api/teachers'), []);
  const [selected, setSelected] = useState(null); // offering selected for click-to-place
  const [editing, setEditing] = useState(null);
  const [tab, setTab] = useState('grid');
  const [showSems, setShowSems] = useState(false);

  const errorIds = useMemo(() => new Set(((validation.data && validation.data.errors) || []).flatMap(e => e.slotIds || [])), [validation.data]);
  const progress = (validation.data && validation.data.progress) || [];

  const mutate = async (fn, msg) => {
    try {
      const r = await fn();
      if (r && r.issues && r.issues.length) toast.error(r.issues.map(i => i.message).join(' '));
      else if (msg) toast.success(msg);
      await reload();
      return r;
    } catch (e) {
      toast.error(e.status === 409 && e.code === 'STALE_VERSION' ? 'Someone else changed this draft. The latest version was loaded.' : e.message);
      await reload();
      return undefined;
    }
  };
  const lock = { lock_version: draft.lock_version };
  const spanFor = o => (o.course_type === 'LAB' ? Math.max(1, Math.min(3, Math.round(o.required || o.required_weekly_hours || 3))) : 1);

  const place = (offering, sem, day, period) => {
    if (offering.semester_id !== sem.semester_id) { toast.error(`${offering.course_code} belongs to ${offering.short_term}. Place it in that row.`); return; }
    mutate(() => api.post(`/api/routine/versions/${draft.id}/slots`, { offering_id: offering.offering_id, day, period_id: period.id, span: spanFor(offering), ...lock }), `${offering.course_code} placed.`);
  };
  const onDropCell = (e, sem, day, period) => {
    const slotId = e.dataTransfer.getData('text/slot');
    const offId = e.dataTransfer.getData('text/offering');
    if (slotId) {
      const s = draft.slots.find(x => x.id === slotId);
      if (!s) return;
      if (s.semester_id !== sem.semester_id) { toast.error('A class can only move within its own semester row.'); return; }
      mutate(() => api.patch(`/api/routine/slots/${slotId}`, { day, period_id: period.id, ...lock }), 'Moved.');
    } else if (offId) {
      const o = progress.find(p => p.offering_id === offId);
      if (o) place(o, sem, day, period);
    }
  };
  const onCellClick = (sem, day, period) => {
    if (!selected) { toast.info('Select a course on the left (or drag it) first.'); return; }
    place(selected, sem, day, period);
  };
  const setSemesters = async ids => mutate(() => api.put(`/api/routine/versions/${draft.id}/semesters`, { semesterIds: ids }), 'Semesters updated.');
  const publish = async () => {
    const v = await api.get(`/api/routine/versions/${draft.id}/validate`).catch(e => { toast.error(e.message); return null; });
    if (!v) return;
    if (v.errors.length) { toast.error(`Fix ${v.errors.length} conflict(s) before publishing.`); setTab('checks'); return; }
    const eff = await dialog({ title: 'Publish this routine?', message: `${v.warnings.length ? `${v.warnings.length} warning(s) will be acknowledged:\n• ${v.warnings.slice(0, 8).map(w => w.message).join('\n• ')}${v.warnings.length > 8 ? '\n…' : ''}\n\n` : ''}Students and teachers are notified, and dated classes are generated from the effective date.`, input: 'Effective from (YYYY-MM-DD)', defaultValue: draft.effective_from || new Date().toISOString().slice(0, 10), required: true, confirmLabel: 'Publish' });
    if (!eff) return;
    const r = await run(() => api.post(`/api/routine/versions/${draft.id}/publish`, { acknowledgeWarnings: true, effective_from: eff }), 'Routine published.');
    if (r) reload();
  };
  const discard = async () => {
    if (!(await dialog({ title: 'Discard this draft?', message: 'The draft stops being editable and stays in the version list as Discarded (you can start a new draft from a copy of it). The published routine is not affected.', danger: true, confirmLabel: 'Discard draft' }))) return;
    const r = await run(() => api.post(`/api/routine/versions/${draft.id}/discard`, {}), 'Draft discarded.');
    if (r) reload();
  };
  const assignAll = async (o, teacherId) => mutate(() => api.post(`/api/routine/versions/${draft.id}/assign`, { offering_id: o.offering_id, teacher_id: teacherId || null }), 'Teacher set for all classes of the course.');

  const semRows = draft.semesters.filter(s => s.is_public !== 0);
  const bySem = semRows.map(s => ({ sem: s, items: progress.filter(p => p.semester_id === s.semester_id) }));
  const v = validation.data;

  return (
    <Page title={`Routine builder · ${draft.title}`} subtitle={`Draft version ${draft.version_no} · last change ${fmtDateTime(draft.updated_at)}${draft.updated_by_name ? ` by ${draft.updated_by_name}` : ''}`}
      actions={<>
        <Button variant="secondary" onClick={() => setShowSems(true)}>Semesters ({semRows.length})</Button>
        <Link className="btn btn-secondary" to={`/print/routine${qs({ version: draft.id })}`} target="_blank"><Printer size={16} /> Preview</Link>
        <Button variant="secondary" disabled={busy} onClick={discard}>Discard</Button>
        <Button busy={busy} onClick={publish}>Publish</Button>
      </>}>
      {!semRows.length && <Notice tone="info">Add the semesters this routine covers (button “Semesters”).</Notice>}
      {v && (
        <div className="row mb">
          <Badge tone={v.errors.length ? 'red' : 'green'}>{v.errors.length} conflict(s)</Badge>
          <Badge tone={v.warnings.length ? 'amber' : 'green'}>{v.warnings.length} warning(s)</Badge>
          <span className="small muted">Drag a course into a free cell (or select it and click a cell). Drag a placed class to move it; click it to edit.</span>
        </div>
      )}
      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'grid', label: 'Routine grid' }, { key: 'checks', label: 'Conflicts & warnings', count: v ? v.errors.length : 0 }]} />
      {tab === 'grid' ? (
        <div className="builder">
          <div className="builder-side">
            <Card title="Courses">
              {bySem.length ? bySem.map(({ sem, items }) => (
                <div key={sem.semester_id} className="mb">
                  <div className="section-title" style={{ marginTop: 0 }}>{termOf(sem)} · {sem.session_name}</div>
                  {items.length ? items.map(o => (
                    <div key={o.offering_id} className={`rt-chip ${selected && selected.offering_id === o.offering_id ? 'sel' : ''} ${o.remaining <= 0 ? 'done' : ''}`}
                      draggable onDragStart={e => { e.dataTransfer.setData('text/offering', o.offering_id); e.dataTransfer.effectAllowed = 'copy'; }}
                      onClick={() => setSelected(s => (s && s.offering_id === o.offering_id ? null : o))} title="Drag into the grid, or click to select">
                      <div className="row-between"><b>{o.course_code}</b><span className="small">{o.scheduled}/{o.required} h</span></div>
                      <div className="small muted">{o.title}</div>
                      <TeacherPicker teachers={teachers.data || []} slots={draft.slots.filter(s => s.offering_id === o.offering_id)} onPick={t => assignAll(o, t)} />
                    </div>
                  )) : <div className="small muted">No active courses.</div>}
                </div>
              )) : <Empty>No semesters in this draft.</Empty>}
            </Card>
          </div>
          <Card pad={false}>
            <div className="card-body">
              <RoutineGrid config={cfg} semesters={semRows} slots={draft.slots} onDropCell={onDropCell} onCellClick={onCellClick}
                onSlotClick={s => setEditing(s)} slotClass={s => (errorIds.has(s.id) ? 'err' : '')} />
              <TeacherLegend slots={draft.slots} />
            </div>
          </Card>
        </div>
      ) : (
        <Card>
          {v ? (
            <>
              <div className="section-title" style={{ marginTop: 0 }}>Conflicts (must be fixed)</div>
              {v.errors.length ? <ul className="list">{v.errors.map((e, i) => <li key={i} className="row"><Badge tone="red">{labelOf(e.type)}</Badge> {e.message}</li>)}</ul> : <p className="muted">No conflicts.</p>}
              <div className="section-title">Warnings</div>
              {v.warnings.length ? <ul className="list">{v.warnings.map((e, i) => <li key={i} className="row"><Badge tone="amber">{labelOf(e.type)}</Badge> {e.message}</li>)}</ul> : <p className="muted">No warnings.</p>}
            </>
          ) : null}
        </Card>
      )}
      {editing && <SlotModal slot={editing} cfg={cfg} teachers={teachers.data || []} lock={lock} onClose={() => setEditing(null)}
        onSaved={async () => { setEditing(null); await reload(); }} mutate={mutate} />}
      {showSems && <SemesterChooser all={allSems.data || []} current={draft.semesters.map(s => s.semester_id)} onClose={() => setShowSems(false)}
        onSave={async ids => { setShowSems(false); await setSemesters(ids); }} />}
      {setDraft && null}
    </Page>
  );
}

function TeacherPicker({ teachers, slots, onPick }) {
  const current = slots.find(s => s.teacher_id) || slots.find(s => s.external_teacher_id);
  const value = current ? current.teacher_id || '' : '';
  if (!slots.length) return null;
  return (
    <select value={value} onClick={e => e.stopPropagation()} onChange={e => onPick(e.target.value)} style={{ marginTop: 4, padding: '.2rem .35rem', fontSize: '.78rem' }}
      aria-label="Teacher for all classes of this course">
      <option value="">{current && current.external_teacher_id ? `${current.ext_teacher_name} (other dept.)` : 'Teacher: not set'}</option>
      {teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
    </select>
  );
}

function SlotModal({ slot, cfg, teachers, lock, onClose, onSaved, mutate }) {
  const [span, setSpan] = useState(slot.span || 1);
  const [room, setRoom] = useState(slot.room || '');
  const [mode, setMode] = useState(slot.external_teacher_id ? 'ext' : 'dept');
  const [teacherId, setTeacherId] = useState(slot.teacher_id || '');
  const [dept, setDept] = useState(slot.ext_dept_code || '');
  const [extId, setExtId] = useState(slot.external_teacher_id || '');
  const depts = useAsync(() => api.get('/api/external/departments'), []);
  const ext = useAsync(() => (dept ? api.get(`/api/external/departments/${encodeURIComponent(dept)}/teachers`) : Promise.resolve([])), [dept]);
  const rooms = slot.course_type === 'LAB' ? cfg.labRooms : cfg.theoryRooms;
  const save = async () => {
    const body = { span: Number(span), room: room || null, ...lock };
    if (mode === 'dept') { body.teacher_id = teacherId || null; body.external_teacher_id = null; } else { body.external_teacher_id = extId || null; body.teacher_id = null; }
    const r = await mutate(() => api.patch(`/api/routine/slots/${slot.id}`, body), 'Class updated.');
    if (r) onSaved();
  };
  const remove = async () => {
    const r = await mutate(() => api.del(`/api/routine/slots/${slot.id}?lock_version=${lock.lock_version}`), 'Class removed from the routine.');
    if (r !== undefined) onSaved();
  };
  return (
    <Modal title={`${slot.course_code} · ${slot.day} ${slot.start_time || ''}`} onClose={onClose}
      footer={<><Button variant="danger" icon={Trash2} onClick={remove}>Remove</Button><span style={{ flex: 1 }} /><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save}>Save</Button></>}>
      <div className="form-grid">
        <Field label="Length (periods)"><select value={span} onChange={e => setSpan(e.target.value)}>{[1, 2, 3, 4].map(n => <option key={n} value={n}>{n}</option>)}</select></Field>
        <Field label="Room">
          <input list="rooms" value={room} onChange={e => setRoom(e.target.value)} />
          <datalist id="rooms">{rooms.map(r => <option key={r} value={r} />)}</datalist>
        </Field>
      </div>
      <div className="row mt">
        <label className="check"><input type="radio" checked={mode === 'dept'} onChange={() => setMode('dept')} /> CSE teacher</label>
        <label className="check"><input type="radio" checked={mode === 'ext'} onChange={() => setMode('ext')} /> Other department</label>
      </div>
      {mode === 'dept' ? (
        <Field label="Teacher" className="mt-s"><select value={teacherId} onChange={e => setTeacherId(e.target.value)}><option value="">Not set</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
      ) : (
        <div className="form-grid mt-s">
          <Field label="Department"><select value={dept} onChange={e => { setDept(e.target.value); setExtId(''); }}><option value="">Choose…</option>{(depts.data || []).map(d => <option key={d.code} value={d.code}>{d.name}</option>)}</select></Field>
          <Field label="Teacher"><select value={extId} onChange={e => setExtId(e.target.value)} disabled={!dept}><option value="">Choose…</option>{(ext.data || []).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
        </div>
      )}
      <p className="small muted mt">Conflicts (same teacher, room or semester at the same time) are checked when you save.</p>
    </Modal>
  );
}

function SemesterChooser({ all, current, onClose, onSave }) {
  const [ids, setIds] = useState(current);
  const toggle = id => setIds(x => (x.includes(id) ? x.filter(y => y !== id) : [...x, id]));
  const usable = all.filter(s => ['RUNNING', 'UPCOMING'].includes(s.status) || current.includes(s.id));
  return (
    <Modal title="Semesters in this routine" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => onSave(ids)}>Save</Button></>}>
      {usable.length ? (
        <div className="stack" style={{ gap: '.4rem' }}>
          {usable.map(s => (
            <label key={s.id} className="check"><input type="checkbox" checked={ids.includes(s.id)} onChange={() => toggle(s.id)} /> {s.session_name} · {s.name} <Badge tone={s.status === 'RUNNING' ? 'green' : 'blue'}>{labelOf(s.status)}</Badge></label>
          ))}
        </div>
      ) : <Empty>No running or upcoming semesters. Set semester dates first.</Empty>}
      <p className="small muted mt">Removing a semester from the draft deletes its slots in this draft.</p>
    </Modal>
  );
}
