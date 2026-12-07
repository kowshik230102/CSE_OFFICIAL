'use strict';
/**
 * Starts the server on the demo data created by "npm run seed:demo".
 * The .env file is NOT read, so the demo never uses the real database, e-mail or push settings.
 */
const path = require('path');
const fs = require('fs');

const dir = path.resolve(__dirname, '..', process.env.DEMO_DATA_DIR || 'storage-demo');
if (!fs.existsSync(path.join(dir, '.demo-data'))) {
  console.error('No demo data found. Run "npm run seed:demo" first.');
  process.exit(1);
}
process.env.SKIP_ENV_FILE = '1';
process.env.DATA_DIR = dir;
process.env.DISABLE_TEACHER_SYNC_NETWORK = 'true';
process.env.PORT = process.env.PORT || '5000';
require('../server/index').main().catch(e => { console.error('[fatal]', e); process.exit(1); });
