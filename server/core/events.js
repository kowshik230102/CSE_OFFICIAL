'use strict';
/**
 * Server-Sent Events hub for real-time synchronisation (notifications, chat, attendance,
 * assessment and class status). Events are only delivered to users the caller authorises.
 */
const clients = new Map(); // userId -> Set(res)

function subscribe(req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write(`event: ready\ndata: {}\n\n`);
  const uid = req.user.id;
  if (!clients.has(uid)) clients.set(uid, new Set());
  clients.get(uid).add(res);
  const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch { /* closed */ } }, 25000);
  req.on('close', () => {
    clearInterval(ping);
    const set = clients.get(uid);
    if (set) { set.delete(res); if (!set.size) clients.delete(uid); }
  });
}

function sendToUsers(userIds, event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data || {})}\n\n`;
  for (const uid of new Set(userIds)) {
    const set = clients.get(uid);
    if (!set) continue;
    for (const res of set) { try { res.write(payload); } catch { /* ignore */ } }
  }
}

const connectedCount = () => [...clients.values()].reduce((n, s) => n + s.size, 0);

module.exports = { subscribe, sendToUsers, connectedCount };
