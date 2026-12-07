import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { api } from '../lib.js';
import { Async, Badge, Button, Card, Field, Notice, Page, useAction, useAsync, useDialog } from '../ui.jsx';

const DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

/** Field types: text, number, bool, select, list (comma separated), lines (one per line), days, table, multi, note (read-only text). */
const SECTIONS = [
  { key: 'institution', title: 'Institution', fields: [
    { k: 'universityName', label: 'University name', type: 'text' }, { k: 'universityAddress', label: 'Address', type: 'text' },
    { k: 'departmentName', label: 'Department name', type: 'text' }, { k: 'departmentShort', label: 'Department short name', type: 'text' },
  ], help: 'Printed on routines, lists and reports.' },
  { key: 'roll', title: 'Roll numbers', fields: [
    { k: 'departmentCode', label: 'Department code (DD)', type: 'text', hint: 'Two digits.' },
    { k: 'yearSource', label: 'Year part (YY)', type: 'select', options: [['FIRST_YEAR', 'First year of the session (2025-2026 → 25)'], ['SECOND_YEAR', 'Second year of the session (2025-2026 → 26)']] },
    { k: 'serialDigits', label: 'Serial digits (RR)', type: 'number' },
    { k: 'requiresConfirmation', label: 'Still needs confirmation by the department', type: 'bool' },
    { k: 'note', label: 'Note', type: 'note' },
  ], help: 'Roll format YYDDRR. Changing it affects only rolls generated afterwards; existing rolls are never renumbered.' },
  { key: 'gradingScale', title: 'Grading scale', fields: [
    { k: 'source', label: 'Source', type: 'text' }, { k: 'requiresConfirmation', label: 'Still needs confirmation', type: 'bool' },
    { k: 'bands', label: 'Grade bands', type: 'table', columns: [{ k: 'minPercent', label: 'From %', type: 'number' }, { k: 'grade', label: 'Grade', type: 'text' }, { k: 'gradePoint', label: 'Grade point', type: 'number' }, { k: 'interpretation', label: 'Meaning', type: 'text' }], blank: { minPercent: 0, grade: '', gradePoint: 0, interpretation: '' } },
  ], help: 'Used only for the indicative grade shown to teachers next to continuous-assessment marks.' },
  { key: 'attendanceRule', title: 'Attendance marks', fields: [
    { k: 'source', label: 'Source', type: 'text' }, { k: 'maxMarks', label: 'Maximum marks', type: 'number' },
    { k: 'percentRounding', label: 'Percentage rounding', type: 'select', options: [['NONE', 'No rounding'], ['ROUND', 'Round to the nearest whole %'], ['FLOOR', 'Round down']] },
    { k: 'requiresConfirmation', label: 'Still needs confirmation', type: 'bool' }, { k: 'note', label: 'Note', type: 'lines-text' },
    { k: 'bands', label: 'Marks by attendance %', type: 'table', columns: [{ k: 'minPercent', label: 'From %', type: 'number' }, { k: 'marks', label: 'Marks', type: 'number' }], blank: { minPercent: 0, marks: 0 } },
  ] },
  { key: 'assessment', title: 'Continuous assessment', fields: [
    { k: 'ctMax', label: 'Marks per class test', type: 'number' }, { k: 'bestOf', label: 'Best class tests counted', type: 'number' },
    { k: 'attendanceMax', label: 'Attendance marks', type: 'number' }, { k: 'totalMax', label: 'Total continuous-assessment marks', type: 'number' },
  ], help: 'Three class tests are recorded per course.' },
  { key: 'attendance', title: 'Attendance warning', fields: [{ k: 'lowAttendanceWarningPercent', label: 'Warn below (%)', type: 'number' }] },
  { key: 'routine', title: 'Class routine', fields: [
    { k: 'source', label: 'Source', type: 'text' }, { k: 'days', label: 'Teaching days', type: 'days' },
    { k: 'daysRequireConfirmation', label: 'Teaching days still need confirmation', type: 'bool' },
    { k: 'periods', label: 'Periods', type: 'table', columns: [{ k: 'id', label: 'Id', type: 'text' }, { k: 'label', label: 'Label', type: 'text' }, { k: 'start', label: 'Start', type: 'time' }, { k: 'end', label: 'End', type: 'time' }, { k: 'isBreak', label: 'Break', type: 'bool' }], blank: { id: '', label: '', start: '', end: '' } },
    { k: 'theoryRooms', label: 'Theory rooms', type: 'list' }, { k: 'labRooms', label: 'Lab rooms', type: 'list' }, { k: 'signatures', label: 'Signature lines on printed routines (one per line)', type: 'lines' },
  ], help: 'Saving regenerates future dated classes from the published routine.' },
  { key: 'reminders', title: 'Class reminders', fields: [{ k: 'leadMinutes', label: 'First reminder (minutes before class)', type: 'number' }, { k: 'repeatMinutes', label: 'Repeat every (minutes)', type: 'number' }] },
  { key: 'notifications', title: 'E-mail notifications', fields: [{ k: 'emailCategories', label: 'Categories that may also be sent by e-mail', type: 'multi' }], help: 'E-mail needs SMTP settings on the server.' },
  { key: 'backup', title: 'Backups', fields: [
    { k: 'enabled', label: 'Automatic backups', type: 'bool' }, { k: 'intervalHours', label: 'Every (hours)', type: 'number' }, { k: 'retainCount', label: 'Backups kept', type: 'number' },
    { k: 'includeUploads', label: 'Include uploaded files', type: 'bool' }, { k: 'restoreTestIntervalDays', label: 'Restore test every (days)', type: 'number' },
  ] },
  { key: 'teacherSync', title: 'Teacher directory sync', fields: [
    { k: 'enabled', label: 'Check the website automatically', type: 'bool' }, { k: 'intervalHours', label: 'Every (hours)', type: 'number' },
    { k: 'departmentsUrl', label: 'Departments page', type: 'text' }, { k: 'teacherListUrl', label: 'Teacher list page', type: 'text' }, { k: 'profileUrl', label: 'Profile page', type: 'text' },
    { k: 'departmentCode', label: 'Department code on the website', type: 'text' }, { k: 'fetchProfiles', label: 'Read each teacher profile page', type: 'bool' },
  ], help: 'Changes found on the website are only proposals; they wait for your approval in Teacher sync.' },
  { key: 'uploads', title: 'Uploads', fields: [{ k: 'maxSizeMB', label: 'Maximum file size (MB)', type: 'number' }, { k: 'resourceExtensions', label: 'Allowed course resource file types', type: 'list' }] },
];

const clone = v => JSON.parse(JSON.stringify(v ?? null));

export function Settings() {
  const state = useAsync(() => api.get('/api/settings'), []);
  const cats = useAsync(() => api.get('/api/notifications/prefs'), []);
  const [key, setKey] = useState('institution');
  const def = SECTIONS.find(s => s.key === key);
  return (
    <Page title="System settings" subtitle="Department rules and system options. Every change is recorded in the audit trail.">
      <Notice tone="warning">Settings marked “needs confirmation” were taken from the provided documents or earlier routines and must be checked against official department decisions.</Notice>
      <Async state={state}>
        {d => (
          <div className="builder">
            <div className="builder-side">
              <Card pad={false}>
                <nav className="nav" style={{ padding: '.4rem' }}>
                  {SECTIONS.map(s => {
                    const v = d.values[s.key] || {};
                    const confirm = v.requiresConfirmation || v.daysRequireConfirmation;
                    return <button key={s.key} className={`chat-room ${s.key === key ? 'active' : ''}`} style={{ width: '100%', textAlign: 'left', border: 0, background: s.key === key ? undefined : 'transparent', cursor: 'pointer' }} onClick={() => setKey(s.key)}>{s.title}{confirm ? <> <Badge tone="amber">needs confirmation</Badge></> : null}</button>;
                  })}
                </nav>
              </Card>
            </div>
            <Section key={key} def={def} value={d.values[key]} defaults={d.defaults[key]} categories={cats.data ? cats.data.categories : []}
              onSaved={v => state.setData(s => ({ ...s, values: { ...s.values, [key]: v } }))} />
          </div>
        )}
      </Async>
    </Page>
  );
}

function Section({ def, value, defaults, categories, onSaved }) {
  const { refresh } = useAuth();
  const [draft, setDraft] = useState(() => clone(value) || {});
  const [run, busy] = useAction();
  const dialog = useDialog();
  const set = (k, v) => setDraft(d => ({ ...d, [k]: v }));
  const save = async () => {
    const r = await run(() => api.put(`/api/settings/${def.key}`, draft), 'Settings saved.');
    if (r) { setDraft(clone(r)); onSaved(r); if (refresh) refresh(); }
  };
  const reset = async () => {
    if (!(await dialog({ title: `Load the default values for “${def.title}”?`, message: 'The form is filled with the defaults. Nothing is saved until you press Save.' }))) return;
    setDraft(clone(defaults));
  };
  const confirm = draft.requiresConfirmation || draft.daysRequireConfirmation;
  return (
    <Card title={def.title} actions={confirm && <Badge tone="amber">needs confirmation</Badge>}>
      {def.help && <p className="muted">{def.help}</p>}
      <div className="stack" style={{ gap: '.9rem' }}>
        {def.fields.map(f => <Input key={f.k} f={f} value={draft[f.k]} onChange={v => set(f.k, v)} categories={categories} />)}
      </div>
      <div className="form-actions">
        <Button variant="secondary" onClick={reset}>Load defaults</Button>
        <Button variant="secondary" onClick={() => setDraft(clone(value))}>Undo changes</Button>
        <Button busy={busy} onClick={save}>Save</Button>
      </div>
    </Card>
  );
}

function Input({ f, value, onChange, categories }) {
  switch (f.type) {
    case 'note': return value ? <Notice tone="info" title={f.label}>{value}</Notice> : null;
    case 'bool': return <label className="check"><input type="checkbox" checked={!!value} onChange={e => onChange(e.target.checked)} /> {f.label}</label>;
    case 'number': return <Field label={f.label} hint={f.hint}><input type="number" value={value ?? ''} onChange={e => onChange(e.target.value === '' ? '' : Number(e.target.value))} style={{ maxWidth: 200 }} /></Field>;
    case 'select': return <Field label={f.label}><select value={value ?? ''} onChange={e => onChange(e.target.value)}>{f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>;
    case 'list': return <Field label={f.label} hint="Separate with commas."><input value={(value || []).join(', ')} onChange={e => onChange(e.target.value.split(',').map(x => x.trim()).filter(Boolean))} /></Field>;
    case 'lines': return <Field label={f.label}><textarea rows={3} value={(value || []).join('\n')} onChange={e => onChange(e.target.value.split('\n').map(x => x.trim()).filter(Boolean))} /></Field>;
    case 'lines-text': return <Field label={f.label}><textarea rows={2} value={value || ''} onChange={e => onChange(e.target.value)} /></Field>;
    case 'days': return (
      <Field label={f.label}>
        <div className="row">{DAYS.map(d => <label key={d} className="check"><input type="checkbox" checked={(value || []).includes(d)} onChange={e => onChange(DAYS.filter(x => (x === d ? e.target.checked : (value || []).includes(x))))} /> {d}</label>)}</div>
      </Field>
    );
    case 'multi': return (
      <Field label={f.label}>
        <div className="row">{categories.map(c => <label key={c.key} className="check"><input type="checkbox" checked={(value || []).includes(c.key)} onChange={e => onChange(e.target.checked ? [...(value || []), c.key] : (value || []).filter(x => x !== c.key))} /> {c.label}</label>)}</div>
      </Field>
    );
    case 'table': {
      const rows = value || [];
      const setRow = (i, k, v) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
      return (
        <div>
          <div className="field-label">{f.label}</div>
          <div className="table-wrap">
            <table className="data dense">
              <thead><tr>{f.columns.map(c => <th key={c.k}>{c.label}</th>)}<th /></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    {f.columns.map(c => (
                      <td key={c.k}>
                        {c.type === 'bool'
                          ? <input type="checkbox" checked={!!r[c.k]} onChange={e => setRow(i, c.k, e.target.checked)} aria-label={c.label} />
                          : <input type={c.type === 'number' ? 'number' : c.type === 'time' ? 'time' : 'text'} value={r[c.k] ?? ''} step="any" aria-label={c.label}
                            onChange={e => setRow(i, c.k, c.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)} />}
                      </td>
                    ))}
                    <td><button className="icon-btn" aria-label="Remove row" onClick={() => onChange(rows.filter((_, j) => j !== i))}><Trash2 size={15} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button size="sm" variant="secondary" icon={Plus} className="mt-s" onClick={() => onChange([...rows, { ...f.blank }])}>Add row</Button>
        </div>
      );
    }
    default: return <Field label={f.label} hint={f.hint}><input value={value ?? ''} onChange={e => onChange(e.target.value)} /></Field>;
  }
}
