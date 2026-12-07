import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, fmtDateTime, labelOf } from '../lib.js';
import { Async, Badge, Button, Card, Field, Notice, Page, StatusBadge, useAction, useAsync, useDialog } from '../ui.jsx';

const COLS = ['roll_no', 'registration_no', 'name', 'father_name', 'mother_name', 'contact_no', 'father_contact_no', 'mother_contact_no', 'present_address', 'permanent_address', 'district'];
const SHORT = { roll_no: 'Roll', registration_no: 'Registration', name: 'Name', father_name: 'Father', mother_name: 'Mother', contact_no: 'Contact', father_contact_no: "Father's contact",
  mother_contact_no: "Mother's contact", present_address: 'Present address', permanent_address: 'Permanent address', district: 'District' };
const STATE_TONE = { NEW: 'green', UPDATE: 'blue', EXISTS: 'gray', ERROR: 'red', EXCLUDED: 'gray' };

export function StudentImport() {
  const navigate = useNavigate();
  const sessions = useAsync(() => api.get('/api/sessions'), []);
  const [sessionId, setSessionId] = useState('');
  const [file, setFile] = useState(null);
  const [run, busy] = useAction();
  const send = async () => {
    const r = await run(() => api.upload('/api/students/import', { session_id: sessionId, file }), 'File read. Check every row before importing.');
    if (r) navigate(`/students/import/${r.id}`);
  };
  return (
    <Page title="Import students" back={{ to: '/students', label: 'Students' }} subtitle="Excel, CSV, PDF, Word or an image of a student list. Nothing is saved until you confirm the preview.">
      <Card>
        <div className="form-grid">
          <Field label="Session"><select value={sessionId} onChange={e => setSessionId(e.target.value)}><option value="">Choose…</option>{(sessions.data || []).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
          <Field label="File" hint="Old .xls files: open in Excel and save as .xlsx first."><input type="file" accept=".xlsx,.csv,.pdf,.docx,.doc,.png,.jpg,.jpeg" onChange={e => setFile(e.target.files[0] || null)} /></Field>
        </div>
        <div className="form-actions"><Button busy={busy} disabled={!sessionId || !file} onClick={send}>Read file</Button></div>
      </Card>
      <Notice tone="info" title="How matching works">
        Rows are matched to existing students only when both the roll and the registration number agree. Conflicting rows are shown as errors and are never imported silently. Rolls left empty are generated in order.
      </Notice>
    </Page>
  );
}

export function ImportReview() {
  const { id } = useParams();
  const navigate = useNavigate();
  const state = useAsync(() => api.get(`/api/students/import/${id}`), [id]);
  const [rows, setRows] = useState(null);
  const [summary, setSummary] = useState(null);
  const [updateExisting, setUpdateExisting] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [run, busy] = useAction();
  const dialog = useDialog();
  useEffect(() => { if (state.data) { setRows(state.data.rows); setSummary(state.data.summary); setDirty(false); } }, [state.data]);

  const payload = () => rows.map(r => ({ line: r.line, include: r.include !== false && r.state !== 'EXCLUDED' ? undefined : false, ...Object.fromEntries(COLS.map(c => [c, r[c] ?? ''])) }));
  const setCell = (i, k, v) => { setRows(rs => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r))); setDirty(true); };
  const setInclude = (i, inc) => { setRows(rs => rs.map((r, j) => (j === i ? { ...r, include: inc, state: inc ? r.state === 'EXCLUDED' ? 'NEW' : r.state : 'EXCLUDED' } : r))); setDirty(true); };
  const recheck = async (upd = updateExisting) => {
    const r = await run(() => api.post(`/api/students/import/${id}/revalidate`, { rows: payload(), updateExisting: upd }));
    if (r) { setRows(r.rows); setSummary(r.summary); setDirty(false); }
  };
  const confirm = async () => {
    if (!(await dialog({ title: 'Import these students?', message: `${summary.new} new student(s)${updateExisting ? `, ${summary.update} update(s)` : ''}. Rows with errors block the import; excluded and existing rows are skipped.` }))) return;
    const r = await run(() => api.post(`/api/students/import/${id}/confirm`, { rows: payload(), updateExisting }), x => `Imported: ${x.created ?? x.imported ?? 0} new, ${x.updated ?? 0} updated.`);
    if (r) navigate(`/students?session_id=${state.data.session_id}`);
  };
  const cancel = async () => {
    if (!(await dialog({ title: 'Cancel this import?', message: 'Nothing has been saved; the preview is discarded.', danger: true, confirmLabel: 'Cancel import' }))) return;
    const r = await run(() => api.post(`/api/students/import/${id}/cancel`, {}), 'Import cancelled.');
    if (r) navigate('/students');
  };

  return (
    <Async state={state}>
      {imp => !rows ? null : (
        <Page title="Review import" subtitle={`${imp.original_name || 'File'} · uploaded ${fmtDateTime(imp.created_at)}`} back={{ to: '/students/import', label: 'Import' }}>
          {imp.status !== 'PREVIEW' && <Notice tone="info">This import is {labelOf(imp.status).toLowerCase()}; it can no longer be changed.</Notice>}
          {imp.ocrWarning && <Notice tone="warning">{imp.ocrWarning}</Notice>}
          {(imp.method === 'OCR' || (imp.summary && imp.summary.method === 'OCR')) && <Notice tone="warning">Text was read by OCR. Check every value carefully.</Notice>}
          {summary && (
            <div className="row mb">
              <Badge tone="green">{summary.new} new</Badge>
              <Badge tone="blue">{summary.update} update</Badge>
              <Badge>{summary.exists} already exist</Badge>
              <Badge tone="red">{summary.errors} with errors</Badge>
              <Badge>{summary.excluded} excluded</Badge>
            </div>
          )}
          {imp.status === 'PREVIEW' && (
            <Card className="mb">
              <div className="row-between">
                <label className="check"><input type="checkbox" checked={updateExisting} onChange={e => { setUpdateExisting(e.target.checked); recheck(e.target.checked); }} /> Update matching existing students with the values in this file</label>
                <div className="row">
                  <Button variant="secondary" onClick={cancel} disabled={busy}>Cancel import</Button>
                  <Button variant="secondary" busy={busy} onClick={() => recheck()}>{dirty ? 'Re-check changes' : 'Re-check'}</Button>
                  <Button busy={busy} disabled={dirty || !summary || summary.errors > 0 || (summary.new + (updateExisting ? summary.update : 0)) === 0} onClick={confirm}>Import</Button>
                </div>
              </div>
              {summary && summary.errors > 0 && <p className="small field-error mt-s">Fix or exclude the rows with errors, then re-check.</p>}
              {dirty && <p className="small muted mt-s">You changed values: re-check before importing.</p>}
            </Card>
          )}
          <Card pad={false}>
            <div className="table-wrap">
              <table className="data dense">
                <thead><tr><th>Line</th><th>Include</th><th>Result</th>{COLS.map(c => <th key={c}>{SHORT[c]}</th>)}</tr></thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={r.line ?? i} className={r.state === 'ERROR' ? 'row-error' : r.state === 'EXCLUDED' || r.state === 'EXISTS' ? 'row-muted' : ''}>
                      <td>{r.line}</td>
                      <td><input type="checkbox" checked={r.state !== 'EXCLUDED'} disabled={imp.status !== 'PREVIEW'} onChange={e => setInclude(i, e.target.checked)} aria-label={`Include line ${r.line}`} /></td>
                      <td style={{ minWidth: 160 }}><StatusBadge status={r.state} label={labelOf(r.state)} />{(r.issues || []).map((x, k) => <div key={k} className="small muted">{x}</div>)}</td>
                      {COLS.map(c => (
                        <td key={c} style={{ minWidth: c.includes('address') ? 200 : c === 'name' ? 170 : 120 }}>
                          <input value={r[c] ?? ''} disabled={imp.status !== 'PREVIEW'} onChange={e => setCell(i, c, e.target.value)}
                            style={r.errors && r.errors[c] ? { borderColor: 'var(--red)' } : undefined} aria-label={`${SHORT[c]} line ${r.line}`} />
                          {r.errors && r.errors[c] && <div className="field-error">{r.errors[c]}</div>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          {imp.ignoredColumns && imp.ignoredColumns.length > 0 && <p className="small muted mt">Columns not used: {imp.ignoredColumns.join(', ')}</p>}
          <p className="small muted">State colours: <Badge tone={STATE_TONE.NEW}>new</Badge> <Badge tone={STATE_TONE.UPDATE}>update</Badge> <Badge tone={STATE_TONE.ERROR}>error</Badge></p>
        </Page>
      )}
    </Async>
  );
}
