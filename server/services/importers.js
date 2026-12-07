'use strict';
/**
 * File readers used by import previews: spreadsheets/CSV (rows) and documents (text).
 * Nothing here writes to the database; every import goes through preview + confirmation.
 */
const config = require('../config');

/** Read the first worksheet of an .xlsx file, or a .csv file, into an array of string arrays. */
async function readRows(buffer, ext) {
  if (ext === 'csv' || ext === 'txt') {
    const { parse } = require('csv-parse/sync');
    let text = buffer.toString('utf8').replace(/^﻿/, '');
    const delimiter = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    return parse(text, { delimiter, relax_column_count: true, skip_empty_lines: true, trim: true }).map(r => r.map(v => String(v ?? '').trim()));
  }
  if (ext === 'xlsx') {
    const ExcelJS = require('exceljs');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    const ws = wb.worksheets[0];
    if (!ws) return [];
    const rows = [];
    ws.eachRow({ includeEmpty: false }, row => {
      const vals = [];
      for (let c = 1; c <= row.cellCount; c++) vals.push(cellText(row.getCell(c).value));
      rows.push(vals);
    });
    return rows;
  }
  throw new Error(`Unsupported spreadsheet type .${ext}`);
}

function cellText(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if (v.richText) return v.richText.map(t => t.text).join('').trim();
    if (v.text !== undefined) return String(v.text).trim();
    if (v.result !== undefined) return String(v.result).trim();
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    return '';
  }
  return String(v).trim();
}

const norm = h => String(h || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Locate the header row and map known columns.
 * aliases: { field: ['roll', 'rollno', ...] } (normalised)
 */
function mapColumns(rows, aliases, { requiredAny = [] } = {}) {
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const headers = rows[i].map(norm);
    const map = {};
    for (const [field, names] of Object.entries(aliases)) {
      const idx = headers.findIndex(h => names.includes(h));
      if (idx >= 0) map[field] = idx;
    }
    if (requiredAny.every(f => map[f] !== undefined)) {
      const used = new Set(Object.values(map));
      const ignored = rows[i].filter((h, idx) => h && !used.has(idx));
      return { headerRow: i, map, ignored };
    }
  }
  return null;
}

/** Extract plain text from a document (PDF, DOCX, DOC, TXT) or an image (OCR, optional). */
async function extractText(buffer, ext) {
  switch (ext) {
    case 'pdf': {
      const { PDFParse } = require('pdf-parse');
      const parser = new PDFParse({ data: new Uint8Array(buffer) });
      try {
        const r = await parser.getText();
        return { text: r.pages.map(p => p.text).join('\n\n'), pages: r.pages.length, method: 'PDF_TEXT' };
      } finally { await parser.destroy(); }
    }
    case 'docx': {
      const mammoth = require('mammoth');
      const r = await mammoth.extractRawText({ buffer });
      return { text: r.value, method: 'DOCX_TEXT' };
    }
    case 'doc': {
      const WordExtractor = require('word-extractor');
      const doc = await new WordExtractor().extract(buffer);
      return { text: doc.getBody(), method: 'DOC_TEXT' };
    }
    case 'txt': case 'csv':
      return { text: buffer.toString('utf8'), method: 'TEXT' };
    case 'png': case 'jpg': case 'jpeg': case 'webp': case 'gif':
      return { text: await ocr(buffer), method: 'OCR' };
    default:
      throw new Error(`Text cannot be extracted from .${ext} files.`);
  }
}

/** OCR through tesseract.js when installed and enabled. Results must always be reviewed. */
async function ocr(buffer) {
  if (!config.OCR_ENABLED) throw new Error('OCR is disabled on this server (OCR_ENABLED=false).');
  let Tesseract;
  try { Tesseract = require('tesseract.js'); } catch { throw new Error('OCR support (tesseract.js) is not installed on this server.'); }
  const worker = await Tesseract.createWorker('eng');
  try {
    const { data } = await worker.recognize(buffer);
    return data.text || '';
  } finally { await worker.terminate(); }
}

module.exports = { readRows, mapColumns, extractText, norm, cellText };
