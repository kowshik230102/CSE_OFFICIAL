import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { api, disablePush, enablePush, labelOf, onEvent, pushEnabled, pushSupported, qs, ROLE_LABELS, timeAgo } from '../lib.js';
import { Async, Badge, Button, Card, Empty, Field, KV, Notice, Page, Pagination, Tabs, useAction, useAsync, useToast } from '../ui.jsx';
import { ChangePassword } from './Auth.jsx';

const refreshCounts = () => window.dispatchEvent(new Event('counts:refresh'));

export function Notifications() {
  const [tab, setTab] = useState('all');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(new Set());
  const prefs = useAsync(() => api.get('/api/notifications/prefs'), []);
  const state = useAsync(() => api.get(`/api/notifications${qs({ unread: tab === 'unread' ? '1' : '', category, page, pageSize: 30 })}`), [tab, category, page]);
  const [run, busy] = useAction();
  useEffect(() => onEvent('notification', () => state.reload()), [state.reload]);
  useEffect(() => { setSelected(new Set()); }, [tab, category, page]);

  const after = r => { if (r) { setSelected(new Set()); state.reload(); refreshCounts(); } };
  const markRead = async ids => after(await run(() => api.post('/api/notifications/read', { ids })));
  const clear = async ids => after(await run(() => api.post('/api/notifications/clear', { ids }), `${ids.length} notification(s) cleared from your list.`));
  const readAll = async () => after(await run(() => api.post('/api/notifications/read-all', { category: category || undefined }), 'All marked as read.'));
  const toggle = id => setSelected(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const open = n => { if (!n.read_at) api.post('/api/notifications/read', { ids: [n.id] }).then(refreshCounts).catch(() => {}); };

  return (
    <Page title="Notifications" actions={<Button variant="secondary" busy={busy} onClick={readAll}>Mark all as read</Button>}>
      <Tabs value={tab} onChange={t => { setTab(t); setPage(1); }} tabs={[{ key: 'all', label: 'All' }, { key: 'unread', label: 'Unread', count: state.data ? state.data.counts.unread : 0 }]} />
      <div className="filters">
        <Field label="Category">
          <select value={category} onChange={e => { setCategory(e.target.value); setPage(1); }}>
            <option value="">All categories</option>
            {(prefs.data ? prefs.data.categories : []).map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
        </Field>
        {selected.size > 0 && (
          <div className="row" style={{ alignSelf: 'flex-end' }}>
            <Button size="sm" variant="secondary" onClick={() => markRead([...selected])}>Mark {selected.size} read</Button>
            <Button size="sm" variant="secondary" onClick={() => clear([...selected])}>Clear {selected.size}</Button>
          </div>
        )}
      </div>
      <Card pad={false}>
        <Async state={state}>
          {d => (d.items.length ? (
            <>
              <ul className="list" style={{ padding: '0 1rem' }}>
                {d.items.map(n => (
                  <li key={n.id} className={n.read_at ? '' : 'unread'}>
                    <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
                      <input type="checkbox" checked={selected.has(n.id)} onChange={() => toggle(n.id)} aria-label="Select notification" style={{ marginTop: 4 }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        {n.link ? <Link to={n.link} onClick={() => open(n)} style={{ color: 'inherit', display: 'block' }}><Body n={n} /></Link> : <div onClick={() => open(n)}><Body n={n} /></div>}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="card-body"><Pagination page={d.page} pageSize={d.pageSize} total={d.total} onChange={setPage} /></div>
            </>
          ) : <Empty>{tab === 'unread' ? 'No unread notifications.' : 'No notifications.'}</Empty>)}
        </Async>
      </Card>
      <p className="small muted mt">Clearing removes a notification from this list only. The notice, class, exam or other record it refers to is not changed.</p>
    </Page>
  );
}

function Body({ n }) {
  return (
    <>
      <div className="row-between"><span className="list-item-title">{n.title}</span><span className="small muted">{timeAgo(n.created_at)}</span></div>
      {n.body && <div className="small muted pre-line">{n.body}</div>}
      <div className="row mt-s"><Badge tone={n.priority === 'CRITICAL' ? 'red' : 'gray'}>{labelOf(n.category)}</Badge></div>
    </>
  );
}

export function Profile() {
  const { user } = useAuth();
  return (
    <Page title="Profile & alerts">
      <div className="grid-2">
        <Card title="Account">
          <KV items={[['Name', user.display_name], ['Username', user.username], ['Role', ROLE_LABELS[user.role] || user.role], ['E-mail', user.email], ['Phone', user.phone]]} />
          <p className="small muted mt">Names of teachers and students come from the official records; ask the department office to correct them.</p>
        </Card>
        <Card title="Change password"><ChangePassword /></Card>
      </div>
      <Preferences />
    </Page>
  );
}

function Preferences() {
  const toast = useToast();
  const state = useAsync(() => api.get('/api/notifications/prefs'), []);
  const [draft, setDraft] = useState(null);
  const [push, setPush] = useState({ checked: false, on: false, sw: false });
  const [run, busy] = useAction();
  useEffect(() => { if (state.data) setDraft({ categories: state.data.categories.map(c => ({ ...c })), quietHours: { start: state.data.quietHours.start || '', end: state.data.quietHours.end || '' } }); }, [state.data]);
  useEffect(() => {
    let alive = true;
    (async () => {
      const sw = !!(navigator.serviceWorker && await navigator.serviceWorker.getRegistration());
      const on = sw ? await pushEnabled() : false;
      if (alive) setPush({ checked: true, on, sw });
    })().catch(() => alive && setPush({ checked: true, on: false, sw: false }));
    return () => { alive = false; };
  }, []);
  const setCat = (key, field, value) => setDraft(d => ({ ...d, categories: d.categories.map(c => (c.key === key ? { ...c, [field]: value } : c)) }));
  const save = async () => {
    const r = await run(() => api.put('/api/notifications/prefs', { categories: draft.categories, quietHours: draft.quietHours.start || draft.quietHours.end ? draft.quietHours : null }), 'Preferences saved.');
    if (r) state.setData(r);
  };
  const togglePush = async () => {
    try {
      if (push.on) { await disablePush(); setPush(p => ({ ...p, on: false })); toast.success('Push notifications turned off on this device.'); }
      else { await enablePush(state.data.pushPublicKey); setPush(p => ({ ...p, on: true })); toast.success('Push notifications turned on for this device.'); }
      state.reload();
    } catch (e) { toast.error(e.message); }
  };
  return (
    <Card title="Notification preferences" className="mt">
      <Async state={state}>
        {p => (!draft ? null : (
          <>
            {p.note && <Notice tone="info">{p.note}</Notice>}
            <div className="table-wrap">
              <table className="data dense">
                <thead><tr><th>Category</th><th>In the app</th><th>Push</th><th>E-mail</th></tr></thead>
                <tbody>
                  {draft.categories.map(c => (
                    <tr key={c.key}>
                      <td>{c.label}</td>
                      <td><input type="checkbox" checked={c.inApp !== false} onChange={e => setCat(c.key, 'inApp', e.target.checked)} aria-label={`${c.label} in the app`} /></td>
                      <td><input type="checkbox" checked={c.push !== false} onChange={e => setCat(c.key, 'push', e.target.checked)} aria-label={`${c.label} push`} /></td>
                      <td><input type="checkbox" checked={!!c.email} disabled={!p.emailAvailable} onChange={e => setCat(c.key, 'email', e.target.checked)} aria-label={`${c.label} e-mail`} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!p.emailAvailable && <p className="small muted mt-s">E-mail delivery is not configured on this server.</p>}
            <div className="form-grid mt">
              <Field label="Quiet hours start" hint="Ordinary push alerts wait until quiet hours end; critical alerts still arrive."><input type="time" value={draft.quietHours.start} onChange={e => setDraft(d => ({ ...d, quietHours: { ...d.quietHours, start: e.target.value } }))} /></Field>
              <Field label="Quiet hours end"><input type="time" value={draft.quietHours.end} onChange={e => setDraft(d => ({ ...d, quietHours: { ...d.quietHours, end: e.target.value } }))} /></Field>
            </div>
            <div className="form-actions"><Button busy={busy} onClick={save}>Save preferences</Button></div>
            <div className="section-title">Push notifications on this device</div>
            {!pushSupported() ? <p className="muted">This browser does not support push notifications.</p>
              : !push.checked ? null
                : !push.sw ? <p className="muted">Push needs the app's service worker, which is not active in this browser window. Open the portal from the production server in Chrome, Edge or Firefox (or install it as an app) to turn push on. Development mode (npm run dev) has no service worker.</p>
                  : !p.pushPublicKey ? <p className="muted">Push is not configured on the server.</p>
                    : <div className="row"><Badge tone={push.on ? 'green' : 'gray'}>{push.on ? 'On' : 'Off'}</Badge><Button size="sm" variant="secondary" onClick={togglePush}>{push.on ? 'Turn off' : 'Turn on'}</Button><span className="small muted">{p.pushSubscriptions} device(s) registered for your account.</span></div>}
          </>
        ))}
      </Async>
    </Card>
  );
}
