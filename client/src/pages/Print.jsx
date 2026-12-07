import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { api, fmtDate, fmtNum, fmtPct, fmtTime, fmtWeekday, labelOf, qs } from '../lib.js';
import { Async, Button, Field, useAsync } from '../ui.jsx';
import { RoutineGrid, TeacherLegend } from '../shared.jsx';

/**
 * Print views: A4 portrait/landscape, adjustable title, font size and cell spacing.
 * The browser's print dialog produces the paper copy or a PDF.
 */
function PrintFrame({ title, subtitle, orientation: initialOrientation = 'portrait', font: initialFont = 10, signatures, controls, children }) {
  const { publicSettings } = useAuth();
  const inst = (publicSettings && publicSettings.institution) || {};
  const [heading, setHeading] = useState(title);
  const [orientation, setOrientation] = useState(initialOrientation);
  const [font, setFont] = useState(initialFont);
  const [pad, setPad] = useState(3);
  const [showSign, setShowSign] = useState(true);
  useEffect(() => { setHeading(title); }, [title]);
  useEffect(() => { document.title = heading || 'Print'; }, [heading]);
  return (
    <>
      <style>{`@page { size: A4 ${orientation}; margin: 10mm; }`}</style>
      <div className="print-toolbar">
        <Field label="Title"><input value={heading} onChange={e => setHeading(e.target.value)} style={{ minWidth: 260 }} /></Field>
        <Field label="Paper"><select value={orientation} onChange={e => setOrientation(e.target.value)}><option value="portrait">A4 portrait</option><option value="landscape">A4 landscape</option></select></Field>
        <Field label="Font size (pt)"><input type="number" min={6} max={14} step={0.5} value={font} onChange={e => setFont(Number(e.target.value) || 10)} style={{ width: 80 }} /></Field>
        <Field label="Cell spacing"><select value={pad} onChange={e => setPad(Number(e.target.value))}><option value={1}>Compact</option><option value={3}>Normal</option><option value={6}>Roomy</option></select></Field>
        {controls}
        {signatures && signatures.length > 0 && <label className="check" style={{ alignSelf: 'flex-end' }}><input type="checkbox" checked={showSign} onChange={e => setShowSign(e.target.checked)} /> Signatures</label>}
        <Button icon={Printer} onClick={() => window.print()} style={{ alignSelf: 'flex-end' }}>Print / save as PDF</Button>
      </div>
      <div className={`print-sheet ${orientation}`} style={{ fontSize: `${font}pt`, '--cell-pad': `${pad}px` }}>
        <div className="ph">
          {inst.universityName && <h1>{inst.universityName}</h1>}
          {inst.departmentName && <h2>{inst.departmentName}</h2>}
          {heading && <h2>{heading}</h2>}
          {subtitle && <p>{subtitle}</p>}
        </div>
        {children}
        {showSign && signatures && signatures.length > 0 && <div className="signatures">{signatures.map(s => <div key={s}>{s}</div>)}</div>}
      </div>
    </>
  );
}

// ------------------------------------------------------------------ students
export function PrintStudents() {
  const [sp] = useSearchParams();
  const p = Object.fromEntries(sp.entries());
  const columns = (p.columns || 'roll_no,registration_no,name,contact_no,district').split(',').filter(Boolean);
  const fields = useAsync(() => api.get('/api/students/fields'), []);
  const state = useAsync(() => api.get(`/api/students${qs({ q: p.q, session_id: p.session_id, year: p.year, term: p.term, district: p.district, status: p.status, page: 1, pageSize: 5000 })}`), [sp.toString()]);
  const labels = { ...((fields.data && fields.data.labels) || {}), session_name: 'Session', current_semester: 'Current Semester' };
  const session = state.data && state.data.rows.length && p.session_id ? `Session ${state.data.rows[0].session_name}` : '';
  // Column widths in % of the table width; columns left blank share the remaining space.
  const [widths, setWidths] = useState({});
  const fixed = columns.some(c => widths[c]);
  const widthControls = (
    <details className="print-widths">
      <summary>Column widths</summary>
      <div className="print-widths-grid">
        {columns.map(c => (
          <label key={c}><span>{labels[c] || labelOf(c)}</span>
            <span><input type="number" min={3} max={80} step={1} placeholder="auto" value={widths[c] || ''} onChange={e => setWidths(w => ({ ...w, [c]: Math.min(80, Math.max(0, Number(e.target.value) || 0)) }))} /> %</span>
          </label>
        ))}
        <Button size="sm" variant="ghost" onClick={() => setWidths({})}>Automatic widths</Button>
      </div>
    </details>
  );
  return (
    <Async state={state}>
      {d => (
        <PrintFrame title={p.title || 'Student Information'} subtitle={[session, `${d.rows.length} student(s)`].filter(Boolean).join(' · ')} orientation={p.orientation === 'portrait' ? 'portrait' : 'landscape'} font={Number(p.fontSize) || 9} controls={widthControls}>
          <table className="pt" style={fixed ? { tableLayout: 'fixed' } : undefined}>
            <colgroup><col style={{ width: '2.2em' }} />{columns.map(c => <col key={c} style={widths[c] ? { width: `${widths[c]}%` } : undefined} />)}</colgroup>
            <thead><tr><th style={{ width: '2.2em' }}>SL</th>{columns.map(c => <th key={c}>{labels[c] || labelOf(c)}</th>)}</tr></thead>
            <tbody>{d.rows.map((s, i) => <tr key={s.id}><td>{i + 1}</td>{columns.map(c => <td key={c}>{s[c] ?? ''}</td>)}</tr>)}</tbody>
          </table>
        </PrintFrame>
      )}
    </Async>
  );
}

// ------------------------------------------------------------------ class routine
export function PrintRoutine() {
  const [sp] = useSearchParams();
  const versionId = sp.get('version');
  const only = (sp.get('semesters') || '').split(',').filter(Boolean);
  const teacher = sp.get('teacher') || '';
  const state = useAsync(() => (versionId ? api.get(`/api/routine/versions/${versionId}`) : api.get('/api/routine').then(r => r.active)), [versionId]);
  return (
    <Async state={state}>
      {v => {
        if (!v) return <div className="print-sheet portrait"><p>No class routine has been published yet.</p></div>;
        const sems = v.semesters.filter(s => s.is_public !== 0 && (!only.length || only.includes(s.semester_id)));
        const ids = sems.map(s => s.semester_id);
        const slots = v.slots.filter(s => ids.includes(s.semester_id));
        const draft = v.status === 'DRAFT';
        return (
          <PrintFrame title={`${v.title || 'Class Routine'}${draft ? ' (DRAFT — not published)' : ''}`} orientation="landscape" font={8}
            subtitle={[v.academic_year && `Academic year ${v.academic_year}`, v.effective_from && `Effective from ${fmtDate(v.effective_from)}`, `Version ${v.version_no}`].filter(Boolean).join(' · ')}
            signatures={(v.config && v.config.signatures) || []}>
            <RoutineGrid config={v.config} semesters={sems} slots={slots} compact slotClass={s => (teacher && s.teacher_id === teacher ? 'mine' : '')} />
            <TeacherLegend slots={slots} />
          </PrintFrame>
        );
      }}
    </Async>
  );
}

// ------------------------------------------------------------------ exam routine
export function PrintExams() {
  const { publicSettings } = useAuth();
  const [sp] = useSearchParams();
  const p = Object.fromEntries(sp.entries());
  const state = useAsync(() => api.get(`/api/exams${qs({ semester_id: p.semester_id, exam_type: p.exam_type, include_drafts: p.drafts })}`), [sp.toString()]);
  const groups = useMemo(() => {
    const m = new Map();
    for (const e of state.data || []) { const k = `${e.session_name} · ${e.semester_name}`; if (!m.has(k)) m.set(k, []); m.get(k).push(e); }
    return [...m.entries()];
  }, [state.data]);
  const type = p.exam_type === 'LAB' ? 'Lab ' : p.exam_type === 'THEORY' ? 'Theory ' : '';
  return (
    <Async state={state}>
      {() => (
        <PrintFrame title={`${type}Examination Routine`} signatures={(publicSettings && publicSettings.routine && publicSettings.routine.signatures) || []}>
          {!groups.length && <p>No exam entries.</p>}
          {groups.map(([title, rows]) => (
            <div key={title} style={{ marginBottom: '6mm' }}>
              <h3 style={{ fontSize: '1.05em', margin: '0 0 2mm' }}>{title}</h3>
              <table className="pt">
                <thead><tr><th>Date</th><th>Day</th><th>Time</th><th>Course code</th><th>Course title</th><th>Type</th><th>Room</th></tr></thead>
                <tbody>
                  {rows.map(e => (
                    <tr key={e.id}>
                      <td className="nowrap">{fmtDate(e.exam_date)}</td><td>{fmtWeekday(e.exam_date)}</td><td className="nowrap">{fmtTime(e.start_time)}–{fmtTime(e.end_time)}</td>
                      <td className="nowrap">{e.course_code}</td><td>{e.course_title}</td><td>{labelOf(e.exam_type)}</td><td>{e.room}{e.status !== 'PUBLISHED' ? ' (draft)' : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </PrintFrame>
      )}
    </Async>
  );
}

// ------------------------------------------------------------------ attendance register
export function PrintAttendance() {
  const { offeringId } = useParams();
  const state = useAsync(() => api.get(`/api/attendance/${offeringId}/grid`), [offeringId]);
  const [names, setNames] = useState(true);
  return (
    <Async state={state}>
      {g => (
        <PrintFrame title="Attendance Register" orientation="landscape" font={8}
          subtitle={`${g.offering.course_code} · ${g.offering.title} · ${g.offering.session_name} · ${g.offering.semester_name} · ${g.dates.length} class day(s)`}
          controls={<label className="check" style={{ alignSelf: 'flex-end' }}><input type="checkbox" checked={names} onChange={e => setNames(e.target.checked)} /> Names</label>}>
          <table className="pt att-grid">
            <thead>
              <tr><th>Roll</th>{names && <th>Name</th>}{g.dates.map(d => <th key={d} style={{ textAlign: 'center' }}>{d.slice(8, 10)}/{d.slice(5, 7)}</th>)}<th>Present</th><th>%</th><th>Marks</th></tr>
            </thead>
            <tbody>
              {g.rows.map(r => (
                <tr key={r.id || r.roll_no}>
                  <td className="nowrap">{r.roll_no}</td>{names && <td className="nowrap">{r.name}</td>}
                  {g.dates.map(d => <td key={d} className={r.cells[d] || ''} style={{ textAlign: 'center' }}>{r.cells[d] || ''}</td>)}
                  <td>{r.present}/{r.total}</td><td>{fmtPct(r.percent)}</td><td>{fmtNum(r.marks)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p style={{ marginTop: '3mm', fontSize: '.85em' }}>P = present, A = absent, blank = not recorded. Marks follow the configured attendance rule{g.rule && g.rule.requiresConfirmation ? ' (rule awaiting official confirmation)' : ''}.</p>
        </PrintFrame>
      )}
    </Async>
  );
}
