import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Upload } from 'lucide-react';
import { api, caView, download, fmtNum, fmtPct, onEvent } from '../lib.js';
import { Async, Badge, Button, Card, Field, Modal, Notice, Page, Table, useAction, useAsync } from '../ui.jsx';

export function AssessmentTable() {
  const { offeringId } = useParams();
  const head = useAsync(() => api.get(`/api/courses/${offeringId}`), [offeringId]);
  return (
    <Page title={head.data ? `Assessment · ${head.data.course_code}` : 'Regular assessment'}
      subtitle={head.data ? `${head.data.title} · ${head.data.session_name} · ${head.data.semester_name}` : ''}
      back={{ to: `/courses/${offeringId}`, label: 'Course' }}>
      <AssessmentView offeringId={offeringId} />
    </Page>
  );
}

const cts = n => Array.from({ length: n }, (_, i) => `ct${i + 1}`);

/** Class-test marks table. Student names are intentionally not shown (roll and registration only). */
export function AssessmentView({ offeringId }) {
  const state = useAsync(() => api.get(`/api/assessment/${offeringId}`), [offeringId]);
  const [edits, setEdits] = useState({});
  const [importing, setImporting] = useState(false);
  const [run, busy] = useAction();
  useEffect(() => onEvent('assessment', e => { if (!e.offeringId || e.offeringId === offeringId) { if (!Object.keys(edits).length) state.reload(); } }), [offeringId, state.reload, edits]);

  const d = state.data;
  const keys = d ? cts(d.rules.ctCount || 3) : [];
  const dirty = Object.keys(edits).length;
  const setCell = (row, k, v) => setEdits(e => {
    const cur = { ...(e[row.student_id] || {}) };
    cur[k] = v;
    const same = keys.every(x => (cur[x] === undefined ? true : String(cur[x]) === String(row[x] ?? '')));
    const n = { ...e };
    if (same) delete n[row.student_id]; else n[row.student_id] = cur;
    return n;
  });
  const save = async () => {
    const rows = Object.entries(edits).map(([sid, ch]) => {
      const row = d.rows.find(r => r.student_id === sid);
      const out = { student_id: sid, version: row.version };
      for (const [k, v] of Object.entries(ch)) out[k] = v === '' ? null : Number(v);
      return out;
    });
    const r = await run(() => api.post(`/api/assessment/${offeringId}/bulk`, { rows }), x => `${x.saved} row(s) saved${x.conflicts && x.conflicts.length ? `; ${x.conflicts.length} changed by someone else — reloaded` : ''}.`);
    if (r) { setEdits({}); state.setData(r.table); }
  };
  const invalid = useMemo(() => {
    if (!d) return false;
    return Object.values(edits).some(ch => Object.values(ch).some(v => v !== '' && (Number.isNaN(Number(v)) || Number(v) < 0 || Number(v) > d.rules.ctMax)));
  }, [edits, d]);

  return (
    <Async state={state}>
      {() => (
        <div className="stack">
          <Notice tone="info">
            CT marks out of {d.rules.ctMax} each; the best {d.rules.bestOf} of {d.rules.ctCount} count. Attendance marks (out of {d.rules.attendanceMax}) come from the attendance register.
            {' '}Continuous assessment total is out of {d.rules.totalMax}. Grades shown are only an indication from the configured scale ({d.rules.gradingSource}).
            {d.rules.attendanceRequiresConfirmation && <><br /><b>The attendance-marks rule is marked as needing confirmation by the department.</b></>}
          </Notice>
          <Card title="Class-test marks" pad={false} actions={<>
            {d.canEdit && <Button size="sm" variant="secondary" icon={Upload} onClick={() => setImporting(true)}>Import from file</Button>}
            <Button size="sm" variant="secondary" onClick={() => download(`/api/assessment/${offeringId}/export?format=xlsx`)}>Excel</Button>
            <Button size="sm" variant="secondary" onClick={() => download(`/api/assessment/${offeringId}/export?format=pdf&orientation=landscape`)}>PDF</Button>
            {d.canEdit && <Button size="sm" busy={busy} disabled={!dirty || invalid} onClick={save}>Save {dirty ? `(${dirty})` : ''}</Button>}
          </>}>
            <div className="table-wrap">
              <table className="data dense">
                <thead>
                  <tr><th>Roll</th><th>Registration</th>{keys.map(k => <th key={k} className="right">{k.toUpperCase()}</th>)}<th className="right">Best {d.rules.bestOf}</th><th className="right">Attendance</th><th className="right">Att. marks</th><th className="right">Total</th><th>Grade</th><th className="right">Position</th></tr>
                </thead>
                <tbody>
                  {d.rows.map(r => {
                    const e = edits[r.student_id] || {};
                    return (
                      <tr key={r.student_id} className={e && Object.keys(e).length ? 'row-warn' : r.is_me ? 'row-warn' : ''}>
                        <td className="mono">{r.roll_no}{r.enrollment_type && r.enrollment_type !== 'REGULAR' ? <> <Badge tone="amber">{r.enrollment_type.toLowerCase()}</Badge></> : null}</td>
                        <td className="mono small">{r.registration_no}</td>
                        {keys.map(k => (
                          <td key={k} className="right" style={{ width: 80 }}>
                            {d.canEdit ? (
                              <input type="number" min="0" max={d.rules.ctMax} step="0.5" inputMode="decimal" aria-label={`${k.toUpperCase()} of roll ${r.roll_no}`}
                                value={e[k] !== undefined ? e[k] : r[k] ?? ''} onChange={x => setCell(r, k, x.target.value)}
                                style={{ width: 70, textAlign: 'right', borderColor: e[k] !== undefined && e[k] !== '' && (Number(e[k]) > d.rules.ctMax || Number(e[k]) < 0) ? 'var(--red)' : undefined }} />
                            ) : (r[k] ?? '—')}
                          </td>
                        ))}
                        <td className="right">{fmtNum(r.best_two)}</td>
                        <td className="right">{fmtPct(r.attendance_percent)}</td>
                        <td className="right">{r.attendance_marks ?? '—'}</td>
                        <td className="right"><b>{fmtNum(r.total_ca)}</b></td>
                        <td>{r.grade || '—'}</td>
                        <td className="right">{r.position ?? '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {!d.rows.length && <div className="empty">No students enrolled.</div>}
          </Card>
          {importing && <ImportMarks offeringId={offeringId} onClose={() => setImporting(false)} onDone={t => { setImporting(false); setEdits({}); state.setData(t); }} />}
        </div>
      )}
    </Async>
  );
}

function ImportMarks({ offeringId, onClose, onDone }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [run, busy] = useAction();
  const load = async () => {
    const p = await run(() => api.upload(`/api/assessment/${offeringId}/import`, { file }));
    if (p) setPreview(p);
  };
  const confirm = async () => {
    const rows = preview.rows.filter(r => r.status !== 'ERROR');
    const r = await run(() => api.post(`/api/assessment/${offeringId}/import/confirm`, { rows, columns: preview.columns }), x => `${x.applied} student(s) updated${x.skipped.length ? `, ${x.skipped.length} row(s) skipped` : ''}.`);
    if (r) onDone(r.table);
  };
  return (
    <Modal title="Import class-test marks" wide onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button>{preview
        ? <Button busy={busy} disabled={!preview.summary.ok} onClick={confirm}>Import {preview.summary.ok} row(s)</Button>
        : <Button busy={busy} disabled={!file} onClick={load}>Check file</Button>}</>}>
      {!preview ? (
        <div className="stack">
          <Field label="Excel or CSV file" hint="Columns: Roll (required), Registration (optional, checked if present), CT1, CT2, CT3. Empty, “AB” or “-” means no mark.">
            <input type="file" accept=".xlsx,.csv" onChange={e => setFile(e.target.files[0] || null)} />
          </Field>
          <Notice tone="info">Rows are matched by roll number only among students enrolled in this course. Unknown rolls and mismatched registration numbers are shown as errors and are never imported.</Notice>
        </div>
      ) : (
        <div className="stack">
          <div className="row"><Badge tone="green">{preview.summary.ok} ready</Badge><Badge tone="amber">{preview.summary.changes} change existing marks</Badge><Badge tone="red">{preview.summary.errors} errors</Badge><Badge>{preview.summary.missing} enrolled rolls missing from the file</Badge></div>
          {preview.ignoredColumns && preview.ignoredColumns.length > 0 && <p className="small muted">Ignored columns: {preview.ignoredColumns.join(', ')}</p>}
          <Table dense rows={preview.rows} rowKey="line" rowClass={r => (r.status === 'ERROR' ? 'row-error' : r.status === 'CHANGE' ? 'row-warn' : '')}
            columns={[
              { key: 'line', label: 'Line' }, { key: 'roll_no', label: 'Roll', className: 'mono' },
              ...preview.columns.map(k => ({ key: k, label: k.toUpperCase(), className: 'right', render: r => r[k] ?? '—' })),
              { key: 'issues', label: 'Check', render: r => r.issues.join(' ') || 'OK' },
            ]} />
          {preview.missingRolls.length > 0 && <p className="small muted">Not in the file (unchanged): {preview.missingRolls.join(', ')}</p>}
        </div>
      )}
    </Modal>
  );
}

export function MyAssessment() {
  const state = useAsync(() => api.get('/api/me/assessment'), []);
  return (
    <Page title="My assessment" subtitle="Class-test and attendance marks of your theory courses.">
      <Card pad={false}>
        <Async state={state}>
          {rows => (
            <Table rows={rows} rowKey="offering_id" empty="No assessment records yet."
              columns={[
                { key: 'course_code', label: 'Course', render: r => <><b>{r.course_code}</b> {r.title}</> },
                { key: 'semester_name', label: 'Semester' },
                { key: 'ct1', label: 'CT1', className: 'right', render: r => r.ct1 ?? '—' },
                { key: 'ct2', label: 'CT2', className: 'right', render: r => r.ct2 ?? '—' },
                { key: 'ct3', label: 'CT3', className: 'right', render: r => r.ct3 ?? '—' },
                { key: 'best_two', label: 'Best CTs', className: 'right', render: r => caView(r).best },
                { key: 'attendance_marks', label: 'Attendance', className: 'right', render: r => `${caView(r).att} (${fmtPct(r.attendance_percent)})` },
                { key: 'total_ca', label: 'Total', className: 'right', render: r => <b>{caView(r).total}</b> },
                { key: 'position', label: 'Position', className: 'right', render: r => (caView(r).recorded ? r.position ?? '—' : '—') },
              ]} />
          )}
        </Async>
      </Card>
      <p className="small muted mt">Marks are entered by your course teachers. If something looks wrong, contact the teacher of that course.</p>
    </Page>
  );
}
