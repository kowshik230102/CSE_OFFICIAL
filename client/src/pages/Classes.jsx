import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { addDays, api, fmtDate, fmtDateTime, fmtDay, fmtTime, labelOf, onEvent, qs, todayDhaka } from '../lib.js';
import { Async, Badge, Button, Card, Empty, Field, Modal, Notice, Page, Table, useAction, useAsync, useDialog, useForm, useSubmit } from '../ui.jsx';
import { ClassCard } from '../shared.jsx';
import { CourseClasses } from './Courses.jsx';

const WEEK_DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

/** Week navigation shared by the teacher and student class lists. */
function useWeek() {
  const [from, setFrom] = useState(todayDhaka());
  const to = addDays(from, 6);
  const nav = (
    <div className="row">
      <Button size="sm" variant="secondary" icon={ChevronLeft} onClick={() => setFrom(addDays(from, -7))}>Previous</Button>
      <Button size="sm" variant="secondary" onClick={() => setFrom(todayDhaka())}>Today</Button>
      <Button size="sm" variant="secondary" onClick={() => setFrom(addDays(from, 7))}>Next <ChevronRight size={15} /></Button>
      <span className="small muted">{fmtDate(from)} – {fmtDate(to)}</span>
    </div>
  );
  return { from, to, nav };
}

function ByDate({ list, teacherActions, onChanged, empty }) {
  const groups = useMemo(() => {
    const m = new Map();
    for (const c of list) { if (!m.has(c.class_date)) m.set(c.class_date, []); m.get(c.class_date).push(c); }
    return [...m.entries()];
  }, [list]);
  if (!groups.length) return <Empty>{empty}</Empty>;
  const today = todayDhaka();
  return groups.map(([date, items]) => (
    <Card key={date} title={`${fmtDay(date)}${date === today ? ' · Today' : ''}`} className="mb">
      {items.map(ci => <ClassCard key={ci.id} ci={ci} teacherActions={teacherActions} onChanged={onChanged} />)}
    </Card>
  ));
}

export function TeacherClasses() {
  const { from, to, nav } = useWeek();
  const state = useAsync(() => api.get(`/api/teacher/classes${qs({ from, to })}`), [from, to]);
  const routine = useAsync(() => api.get('/api/teacher/routine'), []);
  useEffect(() => onEvent('class-status', () => state.reload()), [state.reload]);
  return (
    <Page title="My classes" subtitle="Confirm, delay or cancel a class; students are told only what you confirm." actions={<Link className="btn btn-secondary" to="/teacher/bookings">Private bookings</Link>}>
      <div className="mb">{nav}</div>
      <Async state={state}>{list => <ByDate list={list} teacherActions onChanged={state.reload} empty="No classes in this week." />}</Async>
      <Card title="My weekly routine" className="mt">
        <Async state={routine}>{r => <WeeklyTable slots={r.slots} bookings={r.bookings} conflicts={r.conflicts} />}</Async>
      </Card>
    </Page>
  );
}

function WeeklyTable({ slots, bookings = [], conflicts = [] }) {
  const rows = [
    ...slots.map(s => ({ id: s.id, day: s.day, start: s.start_time, end: s.end_time, what: <><b>{s.course_code}</b> {s.course_title}</>, where: s.room, who: `${s.session_name} · ${s.semester_name}`, kind: 'class' })),
    ...bookings.map(b => ({ id: b.id, day: b.day, start: b.start_time, end: b.end_time, what: b.title, where: b.location, who: 'Private (only you see this)', kind: 'booking' })),
  ].sort((a, b) => WEEK_DAYS.indexOf(a.day) - WEEK_DAYS.indexOf(b.day) || String(a.start).localeCompare(String(b.start)));
  return (
    <>
      {conflicts.length > 0 && <Notice tone="warning" title="Overlaps with your department classes">{conflicts.map(c => <div key={`${c.booking_id}-${c.slot_id}`}>{c.message}</div>)}</Notice>}
      <Table dense rows={rows} empty="You have no classes in the published routine." columns={[
        { key: 'day', label: 'Day' },
        { key: 'time', label: 'Time', nowrap: true, render: r => `${fmtTime(r.start)}–${fmtTime(r.end)}` },
        { key: 'what', label: 'Class / booking', render: r => <>{r.what} {r.kind === 'booking' && <Badge tone="amber">Booking</Badge>}</> },
        { key: 'where', label: 'Room' },
        { key: 'who', label: 'Semester', render: r => <span className="small">{r.who}</span> },
      ]} />
    </>
  );
}

export function ClassDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const state = useAsync(() => api.get(`/api/classes/${id}`), [id]);
  const seenSent = useRef(false);
  useEffect(() => {
    const ci = state.data;
    if (ci && user.role === 'TEACHER' && ci.teacher_id === user.teacher_id && !ci.seen_at && !seenSent.current) {
      seenSent.current = true;
      api.post(`/api/classes/${id}/seen`, {}).then(() => state.reload()).catch(() => {});
    }
  }, [state.data, user, id, state.reload]);
  useEffect(() => onEvent('class-status', d => { if (d && d.id === id) state.reload(); }), [id, state.reload]);
  const own = user.role === 'TEACHER' && state.data && state.data.teacher_id === user.teacher_id;
  return (
    <Async state={state}>
      {ci => (
        <Page title={`${ci.course_code} · ${fmtDay(ci.class_date)}`} subtitle={ci.course_title}
          back={user.role === 'TEACHER' ? { to: '/teacher/classes', label: 'My classes' } : user.role === 'STUDENT' ? { to: '/student/classes', label: 'My classes' } : undefined}>
          <ClassCard ci={ci} teacherActions={own} onChanged={state.reload} showDate />
          {own && ci.status === 'SCHEDULED' && <p className="small muted mt">Reminders repeat until you respond, start attendance or the class time ends.</p>}
          {own && <div className="mt"><CourseClasses c={{ id: ci.offering_id, canTeach: true }} /></div>}
          {ci.history && (
            <Card title="Class log" className="mt">
              {ci.history.length ? (
                <ul className="list">{ci.history.map(h => <li key={h.id} className="row-between"><span>{labelOf(h.action)}{h.actor_name ? ` · ${h.actor_name}` : ''}</span><span className="small muted">{fmtDateTime(h.created_at)}</span></li>)}</ul>
              ) : <Empty>No activity yet.</Empty>}
            </Card>
          )}
        </Page>
      )}
    </Async>
  );
}

export function StudentClasses() {
  const { from, to, nav } = useWeek();
  const state = useAsync(() => api.get(`/api/student/classes${qs({ from, to })}`), [from, to]);
  useEffect(() => onEvent('class-status', () => state.reload()), [state.reload]);
  return (
    <Page title="My classes" subtitle="A class shows as confirmed only after the teacher confirms it or starts attendance.">
      <div className="mb">{nav}</div>
      <Async state={state}>{list => <ByDate list={list} empty="No classes in this week." />}</Async>
    </Page>
  );
}

export function Bookings() {
  const state = useAsync(() => api.get('/api/teacher/bookings'), []);
  const [editing, setEditing] = useState(null);
  const [run] = useAction();
  const dialog = useDialog();
  const remove = async b => {
    if (!(await dialog({ title: `Delete "${b.title}"?`, danger: true, confirmLabel: 'Delete' }))) return;
    const r = await run(() => api.del(`/api/teacher/bookings/${b.id}`), 'Booking deleted.');
    if (r) state.reload();
  };
  return (
    <Page title="Private bookings" subtitle="Your own weekly commitments (meetings, other duties). Only you can see them; they are checked against your routine classes."
      back={{ to: '/teacher/classes', label: 'My classes' }} actions={<Button icon={Plus} onClick={() => setEditing({})}>Add booking</Button>}>
      <Async state={state}>
        {d => (
          <>
            {d.conflicts.length > 0 && <Notice tone="warning" title="Overlaps with department classes">{d.conflicts.map(c => <div key={`${c.booking_id}-${c.slot_id}`}>{c.message}</div>)}</Notice>}
            <Card pad={false}>
              <Table rows={[...d.bookings].sort((a, b) => WEEK_DAYS.indexOf(a.day) - WEEK_DAYS.indexOf(b.day) || a.start_time.localeCompare(b.start_time))} empty="No private bookings." columns={[
                { key: 'day', label: 'Day' },
                { key: 'time', label: 'Time', nowrap: true, render: b => `${fmtTime(b.start_time)}–${fmtTime(b.end_time)}` },
                { key: 'title', label: 'Title', render: b => <><b>{b.title}</b>{b.note && <div className="small muted">{b.note}</div>}</> },
                { key: 'location', label: 'Place' },
                { key: 'act', label: '', nowrap: true, render: b => <div className="row"><button className="icon-btn" aria-label="Edit" onClick={() => setEditing(b)}><Pencil size={15} /></button><button className="icon-btn" aria-label="Delete" onClick={() => remove(b)}><Trash2 size={15} /></button></div> },
              ]} />
            </Card>
          </>
        )}
      </Async>
      {editing && <BookingForm booking={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); state.reload(); }} />}
    </Page>
  );
}

function BookingForm({ booking, onClose, onSaved }) {
  const form = useForm({ title: booking.title || '', day: booking.day || 'Sunday', start_time: booking.start_time || '14:00', end_time: booking.end_time || '15:00', location: booking.location || '', note: booking.note || '' });
  const [submit, busy] = useSubmit(form);
  const [warn, setWarn] = useState(null);
  const save = async () => {
    const r = await submit(() => (booking.id ? api.put(`/api/teacher/bookings/${booking.id}`, form.values) : api.post('/api/teacher/bookings', form.values)), 'Booking saved.');
    if (!r) return;
    if (r.conflicts && r.conflicts.length && !warn) { setWarn(r.conflicts); return; }
    onSaved();
  };
  return (
    <Modal title={booking.id ? 'Edit booking' : 'New booking'} onClose={warn ? onSaved : onClose}
      footer={warn ? <Button onClick={onSaved}>OK</Button> : <><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={busy} onClick={save}>Save</Button></>}>
      {warn ? <Notice tone="warning" title="Saved, but it overlaps your classes">{warn.map(c => <div key={c.slot_id}>{c.message}</div>)}</Notice> : (
        <div className="form-grid">
          <Field label="Title" error={form.errors.title} className="span-2"><input {...form.bind('title')} /></Field>
          <Field label="Day"><select {...form.bind('day')}>{WEEK_DAYS.map(d => <option key={d}>{d}</option>)}</select></Field>
          <Field label="Place"><input {...form.bind('location')} /></Field>
          <Field label="Start"><input type="time" {...form.bind('start_time')} /></Field>
          <Field label="End"><input type="time" {...form.bind('end_time')} /></Field>
          <Field label="Note" className="span-2"><textarea rows={2} {...form.bind('note')} /></Field>
        </div>
      )}
    </Modal>
  );
}
