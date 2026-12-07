'use strict';
const { Router, ah } = require('./common');
const config = require('../config');
const { rateLimit } = require('../core/auth');
const { unauthorized } = require('../core/errors');
const users = require('../services/users');

const r = Router();
// Only failed sign-ins count (successful ones do not), per network address and per account name.
const loginLimiter = rateLimit({ windowMs: 15 * 60e3, max: config.LOGIN_IP_FAILURE_LIMIT, failuresOnly: true, message: 'Too many failed sign-in attempts from this network. Wait 15 minutes and try again.' });
const loginUserLimiter = rateLimit({ windowMs: 15 * 60e3, max: 10, failuresOnly: true, key: req => `u:${String((req.body && req.body.username) || '').toLowerCase()}`, message: 'Too many failed sign-in attempts for this account. Wait 15 minutes and try again.' });
const resetLimiter = rateLimit({ windowMs: 60 * 60e3, max: 10, message: 'Too many reset requests. Try again later.' });

r.post('/login', loginLimiter, loginUserLimiter, ah(async (req, res) => res.json(await users.login(req.body || {}, req, res))));
r.post('/logout', ah((req, res) => res.json(users.logout(req, res))));
r.get('/me', ah((req, res) => {
  if (!req.user) throw unauthorized();
  res.json({ user: users.me(req.user), csrf: req.authSession.csrf });
}));
r.post('/change-password', ah((req, res) => {
  if (!req.user) throw unauthorized();
  res.json({ user: users.changePassword(req.user, req.body || {}, req) });
}));
r.post('/forgot', resetLimiter, ah(async (req, res) => res.json(await users.requestReset(req.body || {}))));
r.post('/reset', resetLimiter, ah((req, res) => res.json(users.resetWithToken(req.body || {}))));

module.exports = r;
