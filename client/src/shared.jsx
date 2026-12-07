import { Fragment, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fmtDate, fmtDay, fmtTime, labelOf, timeAgo } from './lib.js';
import { Badge, Button, useAction, useDialog } from './ui.jsx';

const termLabel = s => s.short_term || (s.year_no ? `${s.year_no}-${s.term_no}` : s.term_code);

/**
 * Official-style weekly routine grid: one block of rows per day, one row per semester, one column per period.
 * Slots spanning several periods use colSpan; overlapping slots are shown together in one cell.
 */
export function RoutineGrid({ config, semesters, slots, slotClass, renderSlot, onSlotClick, onCellClick, onDropCell, compact }) {
  const [over, setOver] = useState(null);
  if (!config) return null;
  const periods = config.periods || [];
  const days = config.days || [];
  const byRow = new Map();
  for (const s of slots || []) {
    const k = `${s.semester_id}|${s.day}`;
    if (!byRow.has(k)) byRow.set(k, []);
    byRow.get(k).push(s);
  }
  const rows = semesters.length ? semesters : [{ semester_id: '-', short_term: '' }];

  const cellsFor = (sem, day) => {
    const list = byRow.get(`${sem.semester_id}|${day}`) || [];
    const out = []; let cur = null;
    periods.forEach((p, idx) => {
      if (p.isBreak) { cur = null; out.push({ brk: true, idx }); return; }
      const starting = list.filter(s => s.period_id === p.id);
      if (cur && idx <= cur.end) {
        cur.slots.push(...starting);
        for (const s of starting) cur.end = Math.max(cur.end, idx + (s.span || 1) - 1);
        return;
      }
      if (starting.length) {
        let end = idx;
        for (const s of starting) end = Math.max(end, idx + (s.span || 1) - 1);
        for (let j = idx + 1; j <= end; j++) if (periods[j] && periods[j].isBreak) { end = j - 1; break; }
        cur = { idx, end, slots: [...starting], period: p };
        out.push(cur);
      } else { cur = null; out.push({ empty: true, idx, period: p }); }
    });
    return out;
  };

  return (
    <div className="rt-wrap">
      <table className="rt">
        <thead>
          <tr>
            <th style={{ width: 30 }}>Day</th>
            <th style={{ width: 66 }}>Year-Term</th>
            {periods.map(p => <th key={p.id}>{p.isBreak ? 'Break' : p.label}<span className="t">{fmtTime(p.start)}–{fmtTime(p.end)}</span></th>)}
          </tr>
        </thead>
        <tbody>
          {days.map(day => rows.map((sem, si) => (
            <tr key={`${day}-${sem.semester_id}`}>
              {si === 0 && <td className="day" rowSpan={rows.length}>{day}</td>}
              <td className="term" title={sem.name ? `${sem.session_name || ''} ${sem.name}` : ''}>{termLabel(sem)}</td>
              {cellsFor(sem, day).map(c => {
                if (c.brk) return si === 0 ? <td key={`b${c.idx}`} className="brk" rowSpan={rows.length}>{compact ? '' : 'B'}</td> : null;
                if (c.empty) {
                  const key = `${sem.semester_id}|${day}|${c.period.id}`;
                  const droppable = !!(onCellClick || onDropCell);
                  return (
                    <td key={`e${c.idx}`} className={`${droppable ? 'drop' : ''} ${over === key ? 'over' : ''}`}
                      onClick={onCellClick ? () => onCellClick(sem, day, c.period) : undefined}
                      onDragOver={onDropCell ? e => { e.preventDefault(); setOver(key); } : undefined}
                      onDragLeave={onDropCell ? () => setOver(o => (o === key ? null : o)) : undefined}
                      onDrop={onDropCell ? e => { e.preventDefault(); setOver(null); onDropCell(e, sem, day, c.period); } : undefined} />
                  );
                }
                const cls = c.slots.map(s => (slotClass ? slotClass(s) : '')).join(' ');
                return (
                  <td key={`s${c.idx}`} colSpan={c.end - c.idx + 1} className={`slot ${c.slots.some(s => s.course_type === 'LAB') ? 'lab' : ''} ${cls}`}>
                    {c.slots.map(s => (
                      <div key={s.id} onClick={onSlotClick ? () => onSlotClick(s) : undefined} style={onSlotClick ? { cursor: 'pointer' } : undefined}
                        draggable={!!onDropCell} onDragStart={onDropCell ? e => { e.dataTransfer.setData('text/slot', s.id); e.dataTransfer.effectAllowed = 'move'; } : undefined}>
                        {renderSlot ? renderSlot(s) : (
                          <>
                            <span className="code">{s.course_code}</span>
                            <span className="meta">{[s.room, s.teacher_code || (s.teacher_name ? s.teacher_name.split(' ').map(w => w[0]).join('') : null)].filter(Boolean).join(' · ')}</span>
                          </>
                        )}
                      </div>
                    ))}
                  </td>
                );
              })}
            </tr>
          )))}
        </tbody>
      </table>
    </div>
  );
}

/** Legend of teacher codes used in a routine. */
export function TeacherLegend({ slots }) {
  const map = new Map();
  for (const s of slots || []) {
    const name = s.teacher_name || s.ext_teacher_name;
    if (name) map.set(name, s.teacher_code || name.split(' ').map(w => w[0]).join(''));
  }
  if (!map.size) return null;
  return (
    <div className="small muted mt-s">
      {[...map.entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([n, c]) => <span key={n} style={{ marginRight: '1rem' }}><b>{c}</b> = {n}</span>)}
    </div>
  );
}

function classTone(ci) {
  const code = ci.student_status ? ci.student_status.code : ci.status;
  return { CANCELLED: 'red', SUPERSEDED: 'gray', HELD: 'green', CONFIRMED: 'green', DELAYED: 'amber', ENDED: 'gray', SEEN: 'blue', UNCONFIRMED: 'amber', SCHEDULED: 'blue' }[code] || 'gray';
}

/** One dated class. Teachers get confirm / delay / cancel actions. */
export function ClassCard({ ci, teacherActions, onChanged, showDate }) {
  const [run, busy] = useAction();
  const dialog = useDialog();
  const cancelled = ci.status === 'CANCELLED';
  const ended = new Date(ci.end_at) <= new Date();
  const respond = async (response, extra = {}) => {
    const r = await run(() => api.post(`/api/classes/${ci.id}/respond`, { response, ...extra }), response === 'CANCEL' ? 'Class cancelled; students were notified.' : 'Students were notified.');
    if (r && onChanged) onChanged();
  };
  const delay = async () => {
    const m = await dialog({ title: 'Delay the class', input: 'Minutes late', defaultValue: '15', required: true, confirmLabel: 'Notify students' });
    if (m) respond('DELAYED', { delayMinutes: Number(m) });
  };
  const cancel = async () => {
    const reason = await dialog({ title: `Cancel ${ci.course_code} on ${fmtDate(ci.class_date)}?`, message: 'Only this date is cancelled; the routine and other dates stay as they are. Students are notified immediately.', input: 'Reason (optional, shown to students)', multiline: true, danger: true, confirmLabel: 'Cancel class' });
    if (reason !== null) respond('CANCEL', reason ? { reason } : {});
  };
  const restore = async () => {
    const r = await run(() => api.post(`/api/classes/${ci.id}/restore`, {}), 'Class restored; students were notified.');
    if (r && onChanged) onChanged();
  };
  return (
    <div className={`class-card ${cancelled ? 'cancelled' : ''}`}>
      <div className="class-time">{fmtTime(ci.start_time)}<small>{fmtTime(ci.end_time)}</small>{showDate && <small>{fmtDay(ci.class_date)}</small>}</div>
      <div className="class-main">
        <div className="title">{ci.course_code} · {ci.course_title}</div>
        <div className="small muted">
          {[ci.room && `Room ${ci.room}`, ci.teacher_name || ci.ext_teacher_name, ci.session_name && `${ci.session_name} ${ci.term_code || ''}`].filter(Boolean).join(' · ')}
          {ci.is_extra ? ' · Extra class' : ''}
        </div>
        <div className="mt-s"><Badge tone={classTone(ci)}>{ci.student_status ? ci.student_status.label : labelOf(ci.status)}</Badge></div>
        {teacherActions && (
          <div className="row mt-s">
            {!cancelled && !ended && ci.teacher_response !== 'ON_TIME' && <Button size="sm" variant="success" busy={busy} onClick={() => respond('ON_TIME')}>On time</Button>}
            {!cancelled && !ended && <Button size="sm" variant="secondary" disabled={busy} onClick={delay}>Delay</Button>}
            {!cancelled && !ended && <Button size="sm" variant="secondary" disabled={busy} onClick={cancel}>Cancel</Button>}
            {cancelled && !ended && <Button size="sm" variant="secondary" busy={busy} onClick={restore}>Restore</Button>}
            {!cancelled && <Link className="btn btn-sm btn-primary" to={`/attendance/${ci.offering_id}?date=${ci.class_date}`}>Attendance</Link>}
          </div>
        )}
      </div>
    </div>
  );
}

export function NotificationItem({ n, onOpen }) {
  const body = (
    <>
      <div className="row-between"><span className="list-item-title">{n.title}</span><span className="small muted">{timeAgo(n.created_at)}</span></div>
      {n.body && <div className="small muted pre-line">{n.body}</div>}
      <div className="row mt-s"><Badge tone={n.priority === 'CRITICAL' ? 'red' : 'gray'}>{labelOf(n.category)}</Badge></div>
    </>
  );
  return (
    <li className={n.read_at ? '' : 'unread'}>
      {n.link ? <Link to={n.link} onClick={onOpen} style={{ color: 'inherit', textDecoration: 'none', display: 'block' }}>{body}</Link> : body}
    </li>
  );
}

/** Semester picker grouped by session. */
export function SemesterSelect({ sessions, semesters, value, onChange, allowEmpty, label = 'Semester' }) {
  return (
    <select value={value || ''} onChange={e => onChange(e.target.value)} aria-label={label}>
      {allowEmpty && <option value="">{typeof allowEmpty === 'string' ? allowEmpty : 'All'}</option>}
      {(sessions || []).map(s => (
        <optgroup key={s.id} label={`Session ${s.name}`}>
          {(semesters || []).filter(x => x.session_id === s.id).map(x => <option key={x.id} value={x.id}>{x.name} ({labelOf(x.status)})</option>)}
        </optgroup>
      ))}
    </select>
  );
}

export const Dash = () => <span className="muted">—</span>;
export const Frag = Fragment;
