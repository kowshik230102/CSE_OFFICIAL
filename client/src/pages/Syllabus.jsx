import { useState } from 'react';
import { Upload } from 'lucide-react';
import { useCan } from '../auth.jsx';
import { api, COURSE_TYPES, fmtDateTime, fmtNum } from '../lib.js';
import { Async, Badge, Button, Card, Empty, Field, Modal, Notice, Page, StatusBadge, Table, Tabs, useAction, useAsync, useDialog } from '../ui.jsx';

const TERMS = ['Y1S1', 'Y1S2', 'Y2S1', 'Y2S2', 'Y3S1', 'Y3S2', 'Y4S1', 'Y4S2'];
const termName = t => `${t[1]}${['', 'st', 'nd', 'rd', 'th'][t[1]]} Year ${t[3]}${['', 'st', 'nd'][t[3]]} Semester`;

export function Syllabus() {
  const can = useCan();
  const state = useAsync(() => api.get('/api/syllabus'), []);
  const [versionId, setVersionId] = useState(null);
  const [term, setTerm] = useState('Y1S1');
  const [upload, setUpload] = useState(false);
  const [run, busy] = useAction();
  const dialog = useDialog();
  const vid = versionId || (state.data && state.data.published && state.data.published.id);
  const version = useAsync(() => (vid ? api.get(`/api/syllabus/versions/${vid}`) : Promise.resolve(null)), [vid]);
  const termData = useAsync(() => (vid ? api.get(`/api/syllabus/versions/${vid}/terms/${term}`) : Promise.resolve(null)), [vid, term]);

  const publish = async v => {
    if (!(await dialog({ title: `Publish syllabus version ${v.version_no}?`, message: 'It becomes the master syllabus. Upcoming semesters take their courses from it; running and completed semesters keep theirs.' }))) return;
    const r = await run(() => api.post(`/api/syllabus/versions/${v.id}/publish`, { applyToUpcoming: true }), 'Syllabus published.');
    if (r) { setVersionId(null); state.reload(); }
  };
  const discard = async v => {
    if (!(await dialog({ title: `Discard draft version ${v.version_no}?`, danger: true, confirmLabel: 'Discard' }))) return;
    const r = await run(() => api.post(`/api/syllabus/versions/${v.id}/discard`, {}), 'Draft discarded.');
    if (r) { setVersionId(null); state.reload(); }
  };

  return (
    <Page title="Master syllabus" subtitle="Courses, credits and contact hours come from the official syllabus PDF."
      actions={can('syllabus.manage') && <Button icon={Upload} onClick={() => setUpload(true)}>Upload new version</Button>}>
      <Async state={state}>
        {s => (
          <>
            {!s.published && <Notice tone="warning">No syllabus has been published yet.</Notice>}
            <Card title="Versions" pad={false}>
              <Table rows={s.versions} onRowClick={v => setVersionId(v.id)} rowClass={v => (v.id === vid ? 'row-warn' : '')}
                columns={[
                  { key: 'version_no', label: 'Version', render: v => `v${v.version_no}` },
                  { key: 'title', label: 'Title', render: v => <>{v.title}{v.session_label ? <span className="muted"> (session {v.session_label})</span> : null}</> },
                  { key: 'status', label: 'Status', render: v => <StatusBadge status={v.status} /> },
                  { key: 'published_at', label: 'Published', render: v => fmtDateTime(v.published_at) },
                  { key: 'actions', label: '', render: v => (
                    <div className="row" onClick={e => e.stopPropagation()}>
                      <a className="btn btn-sm btn-secondary" href={`/api/syllabus/versions/${v.id}/file?inline=1`} target="_blank" rel="noreferrer">PDF</a>
                      {can('syllabus.manage') && v.status === 'DRAFT' && <><Button size="sm" busy={busy} onClick={() => publish(v)}>Publish</Button><Button size="sm" variant="secondary" disabled={busy} onClick={() => discard(v)}>Discard</Button></>}
                    </div>) },
                ]} />
            </Card>
            {version.data && version.data.report && version.data.report.issues && version.data.report.issues.some(i => i.level !== 'info') && (
              <Notice tone="warning" title="Parsing checks">{version.data.report.issues.filter(i => i.level !== 'info').map(i => `${i.where ? `${i.where}: ` : ''}${i.message}`).join('\n')}</Notice>
            )}
            {vid && (
              <Card title="Courses by semester" className="mt">
                <Tabs value={term} onChange={setTerm} tabs={TERMS.map(t => ({ key: t, label: `${t[1]}-${t[3]}` }))} />
                <Async state={termData}>
                  {t => !t ? <Empty>No data.</Empty> : (
                    <>
                      <div className="row-between mb">
                        <div><b>{termName(term)}</b>{t.loadLine && <div className="small muted">{t.loadLine}</div>}</div>
                        <a className="btn btn-sm btn-secondary" href={`/api/syllabus/versions/${vid}/terms/${term}/file?inline=1`} target="_blank" rel="noreferrer">Semester pages (PDF)</a>
                      </div>
                      <Table rows={t.courses} columns={[
                        { key: 'course_code', label: 'Code', nowrap: true, render: c => <b>{c.course_code}</b> },
                        { key: 'title', label: 'Course title', render: c => <>{c.title}{c.option_group ? <> <Badge tone="amber">Optional ({c.option_group})</Badge></> : null}</> },
                        { key: 'course_type', label: 'Type', render: c => COURSE_TYPES[c.course_type] || c.course_type },
                        { key: 'contact_hours_text', label: 'Contact hours' },
                        { key: 'credit', label: 'Credit', className: 'right', render: c => fmtNum(c.credit) },
                        { key: 'prerequisite', label: 'Prerequisite', render: c => c.prerequisite || '—' },
                      ]} />
                      {t.stated && t.sums && (t.stated.credit !== t.sums.credit) && (
                        <Notice tone="warning">Stated total credit {t.stated.credit} differs from the sum of the listed courses ({t.sums.credit}). Check the official PDF.</Notice>
                      )}
                      {t.stated && <p className="small muted mt">Total credit: {fmtNum(t.sums ? t.sums.credit : t.stated.credit)} (stated in the syllabus: {fmtNum(t.stated.credit)})</p>}
                    </>
                  )}
                </Async>
              </Card>
            )}
          </>
        )}
      </Async>
      {upload && <SyllabusUpload onClose={() => setUpload(false)} onDone={id => { setUpload(false); state.reload(); setVersionId(id); }} />}
    </Page>
  );
}

function SyllabusUpload({ onClose, onDone }) {
  const [file, setFile] = useState(null);
  const [note, setNote] = useState('');
  const [run, busy] = useAction();
  const send = async () => {
    const v = await run(() => api.upload('/api/syllabus/versions', { file, note }), 'Syllabus uploaded as a draft. Check it, then publish.');
    if (v) onDone(v.id);
  };
  return (
    <Modal title="Upload a new syllabus version" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={busy} disabled={!file} onClick={send}>Upload</Button></>}>
      <div className="stack">
        <Field label="Official syllabus (PDF)"><input type="file" accept=".pdf" onChange={e => setFile(e.target.files[0] || null)} /></Field>
        <Field label="Note"><input value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Approved by the academic council on …" /></Field>
        <p className="small muted">The new version is saved as a draft and does not change any semester until it is published. Previous versions stay available.</p>
      </div>
    </Modal>
  );
}
