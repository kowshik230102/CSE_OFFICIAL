'use strict';
/** Express application (HTTP layer only; background jobs are started in index.js). */
const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const config = require('./config');
const auth = require('./core/auth');
const time = require('./core/time');
const { errorHandler, notFound } = require('./core/errors');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (config.TRUST_PROXY) app.set('trust proxy', /^\d+$/.test(String(config.TRUST_PROXY)) ? Number(config.TRUST_PROXY) : config.TRUST_PROXY === 'true' ? 1 : config.TRUST_PROXY);

  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://pust.ac.bd'], connectSrc: ["'self'"], fontSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"], frameSrc: ["'self'", 'blob:'], frameAncestors: ["'self'"], workerSrc: ["'self'"], manifestSrc: ["'self'"],
        upgradeInsecureRequests: config.isProd ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
    hsts: config.isProd ? { maxAge: 15552000, includeSubDomains: false } : false,
    referrerPolicy: { policy: 'same-origin' },
  }));
  if (config.FORCE_HTTPS) {
    app.use((req, res, next) => (req.secure ? next() : res.redirect(301, `https://${req.headers.host}${req.originalUrl}`)));
  }

  app.use(express.json({ limit: '3mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));

  app.get('/api/health', (req, res) => res.json({ ok: true, time: time.iso() }));

  app.use('/api', auth.authenticate, auth.csrfProtect);
  // Per-user (or per-IP before sign-in) request limit. Campus networks share IPs, so signed-in users are counted individually.
  app.use('/api', auth.rateLimit({ windowMs: 60e3, max: config.isTest ? 100000 : 600, key: req => (req.user ? `user:${req.user.id}` : `ip:${req.ip}`) }));
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api', auth.requireAuth,
    require('./routes/academic'), require('./routes/students'), require('./routes/routines'),
    require('./routes/teaching'), require('./routes/comms'), require('./routes/admin'));
  app.use('/api', (req, res, next) => next(notFound('API endpoint')));

  // Built single-page client (npm run build). Uploaded files are never served statically.
  if (fs.existsSync(config.CLIENT_DIST)) {
    app.use(express.static(config.CLIENT_DIST, {
      index: false, maxAge: '7d',
      setHeaders: (res, p) => { if (/(index\.html|sw\.js|manifest\.webmanifest)$/.test(p)) res.setHeader('Cache-Control', 'no-cache'); },
    }));
    app.get(/^(?!\/api\/).*/, (req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(config.CLIENT_DIST, 'index.html'));
    });
  } else {
    app.get('/', (req, res) => res.type('text').send('API is running. Build the client with "npm run build" (or use "npm run dev").'));
  }

  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
