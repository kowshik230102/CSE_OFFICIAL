'use strict';
/**
 * Secure file storage. Files live outside the web root and are only served through
 * authorised endpoints. Every upload is validated by extension, magic bytes and size,
 * hashed (SHA-256) for integrity and duplicate detection, and optionally malware-scanned
 * with ClamAV when CLAMSCAN_PATH is configured.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const multer = require('multer');
const config = require('../config');
const time = require('./time');
const { get, insert } = require('./db');
const { badRequest, notFound } = require('./errors');

const MIME = {
  pdf: 'application/pdf', doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv', txt: 'text/plain', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', zip: 'application/zip',
};

/** Check the file's leading bytes match its claimed extension. */
function sniffOk(ext, buf) {
  const hex = buf.subarray(0, 8).toString('hex');
  const ascii = buf.subarray(0, 8).toString('latin1');
  switch (ext) {
    case 'pdf': return ascii.startsWith('%PDF');
    case 'docx': case 'xlsx': case 'pptx': case 'zip': return hex.startsWith('504b0304') || hex.startsWith('504b0506');
    case 'doc': case 'xls': case 'ppt': return hex.startsWith('d0cf11e0a1b11ae1');
    case 'png': return hex.startsWith('89504e47');
    case 'jpg': case 'jpeg': return hex.startsWith('ffd8ff');
    case 'gif': return ascii.startsWith('GIF8');
    case 'webp': return ascii.startsWith('RIFF') && buf.subarray(8, 12).toString('latin1') === 'WEBP';
    case 'csv': case 'txt': {
      const sample = buf.subarray(0, 4096);
      return !sample.includes(0);
    }
    default: return false;
  }
}

function uploader({ maxMB = 25, field = 'file' } = {}) {
  return multer({ storage: multer.memoryStorage(), limits: { fileSize: maxMB * 1024 * 1024, files: 1 } }).single(field);
}

function scan(filePath) {
  return new Promise(resolve => {
    if (!config.CLAMSCAN_PATH) return resolve('NOT_SCANNED');
    execFile(config.CLAMSCAN_PATH, ['--no-summary', filePath], { timeout: 120000 }, (err) => {
      if (!err) return resolve('CLEAN');
      if (err.code === 1) return resolve('INFECTED');
      resolve('SCAN_ERROR');
    });
  });
}

/**
 * Validate and persist an uploaded file (multer memory file).
 * @returns file row
 */
async function save(file, { purpose, allowed, userId }) {
  if (!file || !file.buffer || !file.buffer.length) throw badRequest('Please choose a file to upload.');
  const original = path.basename(String(file.originalname || 'file')).replace(/[^\w.\- ()ঀ-৿]/g, '_').slice(0, 180) || 'file';
  const ext = (original.split('.').pop() || '').toLowerCase();
  if (!allowed.includes(ext)) throw badRequest(`Unsupported file type ".${ext}". Allowed: ${allowed.join(', ')}.`);
  if (!sniffOk(ext, file.buffer)) throw badRequest(`The file content does not match a valid .${ext} file.`);
  const sha = crypto.createHash('sha256').update(file.buffer).digest('hex');
  const id = crypto.randomUUID();
  const d = time.now();
  const rel = path.join(String(d.getUTCFullYear()), String(d.getUTCMonth() + 1).padStart(2, '0'), `${id}.${ext}`);
  const abs = path.join(config.UPLOAD_DIR, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, file.buffer, { flag: 'wx' });
  const scanStatus = await scan(abs);
  if (scanStatus === 'INFECTED') {
    fs.rmSync(abs, { force: true });
    throw badRequest('The file was rejected by the malware scanner.');
  }
  const row = {
    id, storage_key: rel.split(path.sep).join('/'), original_name: original, mime_type: MIME[ext] || 'application/octet-stream',
    ext, size_bytes: file.buffer.length, sha256: sha, purpose, scan_status: scanStatus, uploaded_by: userId || null, created_at: time.iso(),
  };
  insert('files', row);
  return row;
}

/** Persist a generated buffer (e.g. syllabus extract PDF). */
function saveGenerated(buffer, { name, ext, purpose, userId }) {
  const id = crypto.randomUUID();
  const rel = path.join('generated', `${id}.${ext}`);
  const abs = path.join(config.UPLOAD_DIR, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, buffer);
  const row = {
    id, storage_key: rel.split(path.sep).join('/'), original_name: name, mime_type: MIME[ext] || 'application/octet-stream', ext,
    size_bytes: buffer.length, sha256: crypto.createHash('sha256').update(buffer).digest('hex'), purpose, scan_status: 'GENERATED',
    uploaded_by: userId || null, created_at: time.iso(),
  };
  insert('files', row);
  return row;
}

function absolutePath(fileRow) {
  const abs = path.resolve(config.UPLOAD_DIR, fileRow.storage_key);
  if (!abs.startsWith(path.resolve(config.UPLOAD_DIR))) throw notFound('File');
  return abs;
}
function readBuffer(fileId) {
  const f = get('SELECT * FROM files WHERE id = ?', fileId);
  if (!f) throw notFound('File');
  return fs.readFileSync(absolutePath(f));
}

/** Stream a stored file to the response (authorisation must be checked by the caller). */
function send(res, fileRow, { inline = false } = {}) {
  const abs = absolutePath(fileRow);
  if (!fs.existsSync(abs)) throw notFound('File');
  const safeName = fileRow.original_name.replace(/"/g, '');
  res.setHeader('Content-Type', fileRow.mime_type);
  res.setHeader('Content-Length', fileRow.size_bytes);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=0, no-store');
  const inlineOk = inline && ['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'txt'].includes(fileRow.ext);
  res.setHeader('Content-Disposition', `${inlineOk ? 'inline' : 'attachment'}; filename="${encodeURIComponent(safeName)}"; filename*=UTF-8''${encodeURIComponent(safeName)}`);
  if (inlineOk && fileRow.ext !== 'pdf') res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'");
  fs.createReadStream(abs).pipe(res);
}

function storageStats() {
  let count = 0; let bytes = 0;
  const walk = dir => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p); else { count++; bytes += fs.statSync(p).size; }
    }
  };
  walk(config.UPLOAD_DIR);
  let free = null;
  try { const s = fs.statfsSync(config.DATA_DIR); free = s.bavail * s.bsize; } catch { /* not supported */ }
  return { files: count, bytes, freeBytes: free };
}

module.exports = { MIME, sniffOk, uploader, save, saveGenerated, absolutePath, readBuffer, send, storageStats };
