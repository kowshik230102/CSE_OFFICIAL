import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Send } from 'lucide-react';
import { useAuth, useCan } from '../auth.jsx';
import { api, fmtDateTime, labelOf, onEvent, timeAgo } from '../lib.js';
import { Async, Badge, Button, Empty, Loading, Modal, Notice, Page, useAction, useAsync, useDialog, useToast } from '../ui.jsx';

const roomTitle = r => (r.kind === 'COURSE' ? `${r.course_code} · ${r.course_title}` : r.kind === 'SEMESTER' ? `${r.semester_name}` : `Session ${r.session_name}`);
const roomSub = r => (r.kind === 'SESSION' ? 'Whole session' : `${r.session_name}${r.kind === 'COURSE' ? ` · ${r.semester_name || ''}` : ''}`);

export function Chat() {
  const { id } = useParams();
  const rooms = useAsync(() => api.get('/api/rooms'), []);
  useEffect(() => onEvent('chat-message', d => { if (!d || d.roomId !== id) rooms.reload(); }), [id, rooms.reload]);
  const current = (rooms.data || []).find(r => r.id === id);
  return (
    <Page title="Discussion rooms" subtitle="Session, semester and course rooms. Messages are kept permanently; removed messages show as removed.">
      <div className={`chat ${id ? 'in-room' : ''}`}>
        <section className="card chat-rooms">
          <Async state={rooms}>
            {list => (list.length ? (
              <div style={{ padding: '.4rem' }}>
                {list.map(r => (
                  <Link key={r.id} to={`/rooms/${r.id}`} className={`chat-room ${r.id === id ? 'active' : ''}`}>
                    <div className="row-between"><b className="small">{roomTitle(r)}</b>{r.unread > 0 && <span className="tab-count">{r.unread}</span>}</div>
                    <div className="small muted">{roomSub(r)}{r.semester_status && r.semester_status !== 'RUNNING' ? ` · ${labelOf(r.semester_status)}` : ''}</div>
                    {r.last && <div className="small muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.last.author_name ? `${r.last.author_name}: ` : ''}{r.last.body}</div>}
                  </Link>
                ))}
              </div>
            ) : <Empty>You have no discussion rooms yet. Rooms appear when you belong to a session or are assigned a course.</Empty>)}
          </Async>
        </section>
        <section className="card chat-main">
          {id ? <Room key={id} id={id} meta={current} onRead={rooms.reload} /> : <Empty>Choose a room.</Empty>}
        </section>
      </div>
    </Page>
  );
}

function Room({ id, meta, onRead }) {
  const { user } = useAuth();
  const can = useCan();
  const toast = useToast();
  const dialog = useDialog();
  const [run] = useAction();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [text, setText] = useState('');
  const [asNotice, setAsNotice] = useState(false);
  const [sending, setSending] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [thread, setThread] = useState(null);
  const box = useRef(null);
  const stick = useRef(true);
  const readTimer = useRef(null);
  const moderator = can('chat.moderate');

  const markRead = useCallback(() => {
    clearTimeout(readTimer.current);
    readTimer.current = setTimeout(() => {
      api.post(`/api/rooms/${id}/read`, {}).then(() => { if (onRead) onRead(); window.dispatchEvent(new Event('counts:refresh')); }).catch(() => {});
    }, 400);
  }, [id, onRead]);

  useEffect(() => {
    let alive = true;
    api.get(`/api/rooms/${id}/messages`).then(d => { if (alive) { setData(d); stick.current = true; markRead(); } }).catch(e => alive && setError(e));
    return () => { alive = false; clearTimeout(readTimer.current); };
  }, [id, markRead]);

  useEffect(() => onEvent('chat-message', d => {
    if (!d || d.roomId !== id) return;
    const m = d.message;
    setData(s => {
      if (!s) return s;
      if (m.parent_id) return { ...s, messages: s.messages.map(x => (x.id === m.parent_id ? { ...x, reply_count: (x.reply_count || 0) + (m.author_id === user.id ? 0 : 1) } : x)) };
      if (s.messages.some(x => x.id === m.id)) return s;
      return { ...s, messages: [...s.messages, m] };
    });
    markRead();
  }), [id, user.id, markRead]);
  useEffect(() => onEvent('chat-update', d => {
    if (!d || d.roomId !== id) return;
    setData(s => (s ? { ...s, messages: s.messages.map(x => (x.id === d.message.id ? { ...x, ...d.message, reply_count: x.reply_count } : x)) } : s));
  }), [id]);

  useLayoutEffect(() => { if (box.current && stick.current) box.current.scrollTop = box.current.scrollHeight; }, [data]);
  const onScroll = () => { const el = box.current; if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; };

  const older = async () => {
    if (!data || !data.messages.length) return;
    setLoadingOlder(true);
    try {
      const el = box.current; const prevH = el ? el.scrollHeight : 0;
      const d = await api.get(`/api/rooms/${id}/messages?before=${encodeURIComponent(data.messages[0].created_at)}`);
      stick.current = false;
      setData(s => ({ ...s, hasMore: d.hasMore, messages: [...d.messages.filter(m => !s.messages.some(x => x.id === m.id)), ...s.messages] }));
      requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - prevH; });
    } catch (e) { toast.error(e.message); } finally { setLoadingOlder(false); }
  };

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setSending(true);
    try {
      const m = await api.post(`/api/rooms/${id}/messages`, { body, kind: asNotice ? 'NOTICE' : 'MESSAGE' });
      stick.current = true;
      setData(s => (s.messages.some(x => x.id === m.id) ? s : { ...s, messages: [...s.messages, m] }));
      setText(''); setAsNotice(false);
    } catch (e) { toast.error(e.message); } finally { setSending(false); }
  };
  const edit = async m => {
    const body = await dialog({ title: 'Edit message', input: 'Message', multiline: true, required: true, defaultValue: m.body, confirmLabel: 'Save' });
    if (!body || body === m.body) return;
    const r = await run(() => api.patch(`/api/messages/${m.id}`, { body }));
    if (r) setData(s => ({ ...s, messages: s.messages.map(x => (x.id === m.id ? { ...x, ...r } : x)) }));
  };
  const remove = async m => {
    if (!(await dialog({ title: 'Remove this message?', message: m.author_id === user.id ? 'It will show as "removed" to everyone.' : 'It will show as "removed by a moderator". The action is recorded in the audit history.', danger: true, confirmLabel: 'Remove' }))) return;
    const r = await run(() => api.del(`/api/messages/${m.id}`), 'Message removed.');
    if (r) setData(s => ({ ...s, messages: s.messages.map(x => (x.id === m.id ? { ...x, removed: true, body: null } : x)) }));
  };

  if (error) return <div className="card-body"><Notice tone="error">{error.message}</Notice></div>;
  if (!data) return <Loading />;
  const r = data.room;
  return (
    <>
      <div className="card-head">
        <div>
          <Link to="/rooms" className="back-link chat-back"><ArrowLeft size={14} /> Rooms</Link>
          <h2>{roomTitle({ ...r, ...(meta || {}) })}</h2>
          <div className="small muted">{roomSub({ ...r, ...(meta || {}) })}</div>
        </div>
      </div>
      <div className="chat-messages" ref={box} onScroll={onScroll}>
        {data.hasMore && <div className="center"><Button size="sm" variant="secondary" busy={loadingOlder} onClick={older}>Load older messages</Button></div>}
        {!data.messages.length && <Empty>No messages yet. Start the discussion.</Empty>}
        {data.messages.map(m => (
          <Message key={m.id} m={m} mine={m.author_id === user.id} canRemove={!m.removed && (m.author_id === user.id || moderator) && m.kind !== 'SYSTEM'}
            onReply={() => setThread(m)} onEdit={() => edit(m)} onRemove={() => remove(m)} />
        ))}
      </div>
      <div className="chat-input">
        <div style={{ flex: 1 }}>
          <textarea value={text} onChange={e => setText(e.target.value)} placeholder="Write a message… (Enter to send, Shift+Enter for a new line)" maxLength={4000}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} aria-label="Message" />
          {['TEACHER', 'ADMIN'].includes(user.role) && <label className="check small"><input type="checkbox" checked={asNotice} onChange={e => setAsNotice(e.target.checked)} /> Post as a notice (members are notified; you see how many have read it)</label>}
        </div>
        <Button icon={Send} busy={sending} disabled={!text.trim()} onClick={send} aria-label="Send">Send</Button>
      </div>
      {thread && <Thread parent={thread} onClose={() => setThread(null)} onPosted={() => setData(s => ({ ...s, messages: s.messages.map(x => (x.id === thread.id ? { ...x, reply_count: (x.reply_count || 0) + 1 } : x)) }))} />}
    </>
  );
}

function Message({ m, mine, canRemove, onReply, onEdit, onRemove, inThread }) {
  if (m.kind === 'SYSTEM') {
    return <div className="msg system"><div className="msg-body">{m.body}</div><div className="msg-head"><span>{fmtDateTime(m.created_at)}</span></div></div>;
  }
  return (
    <div className={`msg ${mine ? 'mine' : ''} ${m.kind === 'NOTICE' ? 'notice-msg' : ''}`}>
      <div className="msg-head">
        <b>{m.author_name}</b>{m.author_role && <span>{labelOf(m.author_role)}</span>}<span title={fmtDateTime(m.created_at)}>{timeAgo(m.created_at)}</span>
        {m.edited_at && !m.removed && <span>(edited)</span>}
        {m.kind === 'NOTICE' && <Badge tone="amber">Notice</Badge>}
      </div>
      <div className="msg-body">{m.removed ? <i className="muted">Message removed</i> : m.body}</div>
      {m.kind === 'NOTICE' && mine && m.member_count !== undefined && <div className="small muted">Read by {m.seen_count} of {m.member_count}</div>}
      {!m.removed && (
        <div className="row small" style={{ gap: '.6rem', marginTop: '.2rem' }}>
          {!inThread && <button className="link-btn" onClick={onReply}>{m.reply_count ? `${m.reply_count} repl${m.reply_count === 1 ? 'y' : 'ies'}` : 'Reply'}</button>}
          {mine && <button className="link-btn" onClick={onEdit}>Edit</button>}
          {canRemove && <button className="link-btn" onClick={onRemove}>Remove</button>}
        </div>
      )}
    </div>
  );
}

function Thread({ parent, onClose, onPosted }) {
  const { user } = useAuth();
  const toast = useToast();
  const state = useAsync(() => api.get(`/api/messages/${parent.id}/thread`), [parent.id]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => onEvent('chat-message', d => {
    if (d && d.message && d.message.parent_id === parent.id) state.setData(s => (s && !s.replies.some(x => x.id === d.message.id) ? { ...s, replies: [...s.replies, d.message] } : s));
  }), [parent.id, state.setData]);
  const send = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      const m = await api.post(`/api/rooms/${parent.room_id}/messages`, { body: text.trim(), parent_id: parent.id });
      state.setData(s => (s.replies.some(x => x.id === m.id) ? s : { ...s, replies: [...s.replies, m] }));
      setText(''); onPosted();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal title="Replies" onClose={onClose} wide
      footer={<div className="row" style={{ width: '100%' }}><textarea style={{ flex: 1 }} rows={2} value={text} onChange={e => setText(e.target.value)} placeholder="Write a reply…" aria-label="Reply" maxLength={4000} /><Button icon={Send} busy={busy} disabled={!text.trim()} onClick={send}>Reply</Button></div>}>
      <Async state={state}>
        {t => (
          <div className="stack" style={{ gap: '.6rem' }}>
            <Message m={t.message} mine={t.message.author_id === user.id} inThread />
            <div className="section-title">{t.replies.length} repl{t.replies.length === 1 ? 'y' : 'ies'}</div>
            {t.replies.map(m => <Message key={m.id} m={m} mine={m.author_id === user.id} inThread />)}
          </div>
        )}
      </Async>
    </Modal>
  );
}
