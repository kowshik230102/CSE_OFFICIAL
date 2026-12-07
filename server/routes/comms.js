'use strict';
/** Communication rooms, notices, the notification center, real-time events and feedback. */
const crypto = require('crypto');
const { Router, ah, requirePerm } = require('./common');
const time = require('../core/time');
const { all, get, run, insert } = require('../core/db');
const audit = require('../core/audit');
const events = require('../core/events');
const { notify, audience } = require('../core/notify');
const { badRequest, notFound, forbidden } = require('../core/errors');
const chat = require('../services/chat');
const notices = require('../services/notices');
const inbox = require('../services/inbox');

const r = Router();

// ---------------------------------------------------------------- real-time events (SSE)
r.get('/events', (req, res) => events.subscribe(req, res));

// ---------------------------------------------------------------- rooms
r.get('/rooms', requirePerm('chat.access'), ah((req, res) => res.json(chat.listRooms(req.user))));
r.get('/rooms/:id/messages', requirePerm('chat.access'), ah((req, res) => res.json(chat.messages(req.params.id, req.user, { before: req.query.before, limit: req.query.limit }))));
r.post('/rooms/:id/messages', requirePerm('chat.access'), ah((req, res) => res.status(201).json(chat.post(req.params.id, req.user, req.body || {}))));
r.post('/rooms/:id/read', requirePerm('chat.access'), ah((req, res) => res.json(chat.markRead(req.params.id, req.user))));
r.get('/messages/:id/thread', requirePerm('chat.access'), ah((req, res) => res.json(chat.thread(req.params.id, req.user))));
r.patch('/messages/:id', requirePerm('chat.access'), ah((req, res) => res.json(chat.edit(req.params.id, req.user, req.body.body))));
r.delete('/messages/:id', requirePerm('chat.access'), ah((req, res) => res.json(chat.remove(req.params.id, req.user))));
r.get('/courses/:id/room', requirePerm('chat.access'), ah((req, res) => res.json(chat.roomForOffering(req.params.id, req.user))));

// ---------------------------------------------------------------- notice board
r.get('/notices', ah((req, res) => res.json(notices.list(req.user, { q: req.query.q, limit: req.query.limit }))));
r.get('/notices/:id', ah((req, res) => res.json(notices.getNotice(req.params.id, req.user))));
r.post('/notices', requirePerm('notices.manage'), ah((req, res) => res.status(201).json(notices.create(req.body || {}, req.user))));
r.patch('/notices/:id', requirePerm('notices.manage'), ah((req, res) => res.json(notices.update(req.params.id, req.body || {}, req.user))));
r.delete('/notices/:id', requirePerm('notices.manage'), ah((req, res) => res.json(notices.remove(req.params.id, req.user))));

// ---------------------------------------------------------------- notification center
r.get('/notifications', ah((req, res) => res.json(inbox.list(req.user, { unread: req.query.unread === '1', category: req.query.category, page: req.query.page, pageSize: req.query.pageSize }))));
r.get('/notifications/counts', ah((req, res) => res.json({ ...inbox.counts(req.user), chatUnread: req.user.role === 'STAFF' ? 0 : chat.unreadTotal(req.user) })));
r.post('/notifications/read', ah((req, res) => res.json(inbox.markRead(req.user, req.body.ids))));
r.post('/notifications/read-all', ah((req, res) => res.json(inbox.markAllRead(req.user, req.body.category))));
r.post('/notifications/clear', ah((req, res) => res.json(inbox.clear(req.user, req.body.ids))));
r.get('/notifications/prefs', ah((req, res) => res.json(inbox.prefs(req.user))));
r.put('/notifications/prefs', ah((req, res) => res.json(inbox.setPrefs(req.user, req.body || {}))));
r.post('/push/subscribe', ah((req, res) => res.json(inbox.subscribePush(req.user, req.body, req.headers['user-agent']))));
r.post('/push/unsubscribe', ah((req, res) => res.json(inbox.unsubscribePush(req.user, req.body.endpoint))));

// ---------------------------------------------------------------- feedback & requests
r.get('/feedback', requirePerm('feedback.submit'), ah((req, res) => {
  const adminView = req.user.role === 'ADMIN';
  res.json(all(`SELECT f.*, u.display_name AS user_name, u.role AS user_role, ru.display_name AS responded_by_name FROM feedback f JOIN users u ON u.id = f.user_id
                LEFT JOIN users ru ON ru.id = f.responded_by ${adminView ? '' : 'WHERE f.user_id = ?'} ORDER BY f.status = 'OPEN' DESC, f.created_at DESC LIMIT 500`, ...(adminView ? [] : [req.user.id])));
}));
r.post('/feedback', requirePerm('feedback.submit'), ah((req, res) => {
  const subject = String(req.body.subject || '').trim(); const body = String(req.body.body || '').trim();
  const category = ['FEEDBACK', 'REQUEST', 'PROBLEM'].includes(req.body.category) ? req.body.category : 'FEEDBACK';
  if (!subject || !body) throw badRequest('Enter a subject and a message.');
  if (subject.length > 200 || body.length > 5000) throw badRequest('The message is too long.');
  const id = crypto.randomUUID();
  insert('feedback', { id, user_id: req.user.id, category, subject, body, status: 'OPEN', created_at: time.iso() });
  notify(audience.admins(), { category: 'SYSTEM', title: `New ${category.toLowerCase()}: ${subject}`, body: `${req.user.display_name} (${req.user.role})`, link: '/admin/feedback', dedupeKey: `fb:${id}` });
  res.status(201).json(get('SELECT * FROM feedback WHERE id = ?', id));
}));
r.post('/feedback/:id/respond', requirePerm('feedback.review'), ah((req, res) => {
  const f = get('SELECT * FROM feedback WHERE id = ?', req.params.id);
  if (!f) throw notFound('Feedback');
  const response = String(req.body.response || '').trim();
  const status = req.body.close ? 'CLOSED' : 'RESPONDED';
  if (!response && status !== 'CLOSED') throw badRequest('Write a response.');
  run('UPDATE feedback SET response = ?, status = ?, responded_by = ?, responded_at = ? WHERE id = ?', response || f.response, status, req.user.id, time.iso(), f.id);
  audit.record({ req, module: 'Feedback', action: 'RESPOND', recordType: 'feedback', recordId: f.id, recordLabel: f.subject, summary: `Responded to feedback (${status.toLowerCase()})` });
  if (response) notify([f.user_id], { category: 'SYSTEM', title: `Response: ${f.subject}`, body: response.slice(0, 300), link: '/feedback', dedupeKey: `fbr:${f.id}:${time.iso()}` });
  res.json(get('SELECT * FROM feedback WHERE id = ?', f.id));
}));

void forbidden;
module.exports = r;
