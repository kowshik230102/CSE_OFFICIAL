import { useState } from 'react';
import { api, fmtDateTime, labelOf, ROLE_LABELS } from '../lib.js';
import { Async, Badge, Button, Card, Empty, Field, Modal, Page, StatusBadge, Tabs, useAction, useAsync, useForm, useSubmit } from '../ui.jsx';

const CATS = { FEEDBACK: 'Feedback', REQUEST: 'Request', PROBLEM: 'Problem report' };

export function Feedback() {
  const state = useAsync(() => api.get('/api/feedback'), []);
  const form = useForm({ category: 'FEEDBACK', subject: '', body: '' });
  const [submit, busy] = useSubmit(form);
  const send = async () => {
    const r = await submit(() => api.post('/api/feedback', form.values), 'Sent to the department administrator.');
    if (r) { form.setValues({ category: 'FEEDBACK', subject: '', body: '' }); state.reload(); }
  };
  return (
    <Page title="Feedback & requests" subtitle="Send feedback, a request or a problem report to the department administrator.">
      <div className="grid-2">
        <Card title="New message">
          <div className="stack" style={{ gap: '.7rem' }}>
            <Field label="Type"><select {...form.bind('category')}>{Object.entries(CATS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
            <Field label="Subject" error={form.errors.subject}><input {...form.bind('subject')} maxLength={200} /></Field>
            <Field label="Message" error={form.errors.body}><textarea rows={6} {...form.bind('body')} maxLength={5000} /></Field>
            <div><Button busy={busy} disabled={!form.values.subject.trim() || !form.values.body.trim()} onClick={send}>Send</Button></div>
          </div>
        </Card>
        <Card title="Your messages">
          <Async state={state}>
            {rows => (rows.length ? (
              <ul className="list">
                {rows.map(f => (
                  <li key={f.id}>
                    <div className="row-between"><b>{f.subject}</b><StatusBadge status={f.status} /></div>
                    <div className="small muted">{CATS[f.category] || labelOf(f.category)} · {fmtDateTime(f.created_at)}</div>
                    <div className="small pre-line mt-s">{f.body}</div>
                    {f.response && <div className="notice notice-info mt-s"><div><strong>Response{f.responded_by_name ? ` from ${f.responded_by_name}` : ''}</strong><div className="pre-line">{f.response}</div></div></div>}
                  </li>
                ))}
              </ul>
            ) : <Empty>You have not sent anything yet.</Empty>)}
          </Async>
        </Card>
      </div>
    </Page>
  );
}

export function FeedbackInbox() {
  const [tab, setTab] = useState('OPEN');
  const state = useAsync(() => api.get('/api/feedback'), []);
  const [answering, setAnswering] = useState(null);
  const rows = (state.data || []).filter(f => tab === 'ALL' || f.status === tab);
  const count = s => (state.data || []).filter(f => f.status === s).length;
  return (
    <Page title="Feedback inbox" subtitle="Feedback, requests and problem reports from teachers, staff and students.">
      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'OPEN', label: 'Open', count: count('OPEN') }, { key: 'RESPONDED', label: 'Responded' }, { key: 'CLOSED', label: 'Closed' }, { key: 'ALL', label: 'All' }]} />
      <Card pad={false}>
        <Async state={state}>
          {() => (rows.length ? (
            <ul className="list" style={{ padding: '0 1rem' }}>
              {rows.map(f => (
                <li key={f.id}>
                  <div className="row-between"><span><b>{f.subject}</b> <Badge>{CATS[f.category] || labelOf(f.category)}</Badge></span><StatusBadge status={f.status} /></div>
                  <div className="small muted">{f.user_name} ({ROLE_LABELS[f.user_role] || f.user_role}) · {fmtDateTime(f.created_at)}</div>
                  <div className="pre-line mt-s">{f.body}</div>
                  {f.response && <div className="small mt-s"><b>Response</b> ({f.responded_by_name}, {fmtDateTime(f.responded_at)}): <span className="pre-line">{f.response}</span></div>}
                  {f.status !== 'CLOSED' && <div className="mt-s"><Button size="sm" variant="secondary" onClick={() => setAnswering(f)}>Respond or close</Button></div>}
                </li>
              ))}
            </ul>
          ) : <Empty>Nothing here.</Empty>)}
        </Async>
      </Card>
      {answering && <Respond f={answering} onClose={() => setAnswering(null)} onDone={() => { setAnswering(null); state.reload(); }} />}
    </Page>
  );
}

function Respond({ f, onClose, onDone }) {
  const [text, setText] = useState(f.response || '');
  const [run, busy] = useAction();
  const send = async close => {
    const r = await run(() => api.post(`/api/feedback/${f.id}/respond`, { response: text, close }), close ? 'Closed.' : 'Response sent.');
    if (r) onDone();
  };
  return (
    <Modal title={`Respond: ${f.subject}`} onClose={onClose}
      footer={<><Button variant="secondary" disabled={busy} onClick={() => send(true)}>{text.trim() ? 'Send and close' : 'Close without response'}</Button><Button busy={busy} disabled={!text.trim()} onClick={() => send(false)}>Send response</Button></>}>
      <p className="small muted pre-line">{f.body}</p>
      <Field label="Response (the sender is notified)"><textarea rows={5} value={text} onChange={e => setText(e.target.value)} /></Field>
    </Modal>
  );
}
