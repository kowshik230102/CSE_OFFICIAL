'use strict';
/**
 * Table exports used by reports, audit history, student lists and routines:
 * Excel (.xlsx, with institution header, frozen/repeated header row and print setup),
 * PDF (A4, portrait or landscape, wrapped cells, header row repeated on every page, page numbers)
 * and CSV (UTF-8 with BOM so Excel opens it correctly).
 *
 * PDF uses the standard Helvetica font, which covers Latin text. For Bangla text set PDF_FONT_PATH
 * to a Unicode TTF font (e.g. a Noto Sans Bengali file), or use the browser's Print -> Save as PDF.
 */
const fs = require('fs');
const time = require('../core/time');
const settings = require('../core/settings');

function institution() {
  const i = settings.get('institution');
  return { university: i.universityName, department: i.departmentName };
}

const cell = v => (v === null || v === undefined ? '' : typeof v === 'number' ? v : String(v));
const stamp = () => { const l = time.local(); return `${l.date} ${l.time} (Asia/Dhaka)`; };

async function xlsx({ title, subtitle, columns, rows, sheetName = 'Report', orientation = 'landscape' }) {
  const ExcelJS = require('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.creator = 'CSE PUST Academic Portal';
  wb.created = new Date();
  const ws = wb.addWorksheet(String(sheetName).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Report', {
    pageSetup: { paperSize: 9, orientation, fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } },
    headerFooter: { oddFooter: '&LGenerated &D &T&RPage &P of &N' },
  });
  const inst = institution();
  const width = Math.max(columns.length, 1);
  const header = [inst.university, inst.department, title, subtitle, `Generated: ${stamp()}`].filter(Boolean);
  header.forEach((text, i) => {
    const r = ws.addRow([text]);
    ws.mergeCells(r.number, 1, r.number, width);
    r.getCell(1).font = { bold: i < 3, size: i === 0 ? 14 : i === 2 ? 13 : 11 };
    r.getCell(1).alignment = { horizontal: 'center' };
  });
  ws.addRow([]);
  const headRow = ws.addRow(columns.map(c => c.label));
  headRow.font = { bold: true };
  headRow.eachCell(c => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8EEF7' } };
    c.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
    c.alignment = { vertical: 'middle', wrapText: true };
  });
  for (const row of rows) {
    const r = ws.addRow(columns.map(c => cell(typeof c.value === 'function' ? c.value(row) : row[c.key])));
    r.eachCell(c => { c.border = { top: { style: 'hair' }, bottom: { style: 'hair' }, left: { style: 'hair' }, right: { style: 'hair' } }; c.alignment = { vertical: 'top', wrapText: true }; });
  }
  columns.forEach((c, i) => { ws.getColumn(i + 1).width = c.xlsxWidth || Math.min(Math.max(String(c.label).length + 2, (c.width || 1) * 12), 60); });
  ws.views = [{ state: 'frozen', ySplit: headRow.number }];
  ws.pageSetup.printTitlesRow = `${headRow.number}:${headRow.number}`;
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function csv({ columns, rows }) {
  const esc = v => { const s = String(cell(v)); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [columns.map(c => esc(c.label)).join(',')];
  for (const row of rows) lines.push(columns.map(c => esc(typeof c.value === 'function' ? c.value(row) : row[c.key])).join(','));
  return Buffer.from('﻿' + lines.join('\r\n'), 'utf8');
}

function pdf({ title, subtitle, columns, rows, orientation = 'landscape', fontSize = 8.5, notes = [] }) {
  const PDFDocument = require('pdfkit');
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: orientation, margins: { top: 36, bottom: 42, left: 32, right: 32 }, bufferPages: true, info: { Title: title, Creator: 'CSE PUST Academic Portal' } });
    const chunks = [];
    doc.on('data', c => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    const fontPath = process.env.PDF_FONT_PATH;
    let font = 'Helvetica'; let bold = 'Helvetica-Bold';
    if (fontPath && fs.existsSync(fontPath)) { doc.registerFont('U', fontPath); font = 'U'; bold = 'U'; }
    const inst = institution();
    const left = doc.page.margins.left;
    const usable = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const bottom = () => doc.page.height - doc.page.margins.bottom;
    doc.font(bold).fontSize(13).text(inst.university, { align: 'center' });
    doc.font(font).fontSize(10.5).text(inst.department, { align: 'center' });
    doc.moveDown(0.3).font(bold).fontSize(12).text(title, { align: 'center' });
    if (subtitle) doc.font(font).fontSize(9.5).text(subtitle, { align: 'center' });
    doc.font(font).fontSize(8).fillColor('#555').text(`Generated: ${stamp()}`, { align: 'center' }).fillColor('black');
    for (const n of notes) doc.fontSize(8).text(n, { align: 'left' });
    doc.moveDown(0.6);
    const weights = columns.map(c => c.width || 1);
    const total = weights.reduce((a, b) => a + b, 0);
    const widths = weights.map(w => (w / total) * usable);
    const pad = 3;
    const drawHeader = () => {
      doc.font(bold).fontSize(fontSize);
      const h = Math.max(...columns.map((c, i) => doc.heightOfString(String(c.label), { width: widths[i] - pad * 2 }))) + pad * 2;
      let x = left; const y = doc.y;
      doc.rect(left, y, usable, h).fill('#e8eef7').fillColor('black');
      columns.forEach((c, i) => { doc.text(String(c.label), x + pad, y + pad, { width: widths[i] - pad * 2 }); x += widths[i]; });
      doc.rect(left, y, usable, h).lineWidth(0.6).stroke('#666');
      doc.y = y + h;
      doc.font(font).fontSize(fontSize);
    };
    drawHeader();
    rows.forEach((row, ri) => {
      const values = columns.map(c => String(cell(typeof c.value === 'function' ? c.value(row) : row[c.key])));
      const h = Math.max(...values.map((v, i) => doc.heightOfString(v || ' ', { width: widths[i] - pad * 2 }))) + pad * 2;
      if (doc.y + h > bottom()) { doc.addPage(); doc.y = doc.page.margins.top; drawHeader(); }
      const y = doc.y; let x = left;
      if (ri % 2 === 1) doc.rect(left, y, usable, h).fill('#f6f8fb').fillColor('black');
      values.forEach((v, i) => { doc.text(v, x + pad, y + pad, { width: widths[i] - pad * 2 }); x += widths[i]; });
      doc.moveTo(left, y + h).lineTo(left + usable, y + h).lineWidth(0.3).stroke('#bbb');
      doc.y = y + h;
    });
    if (!rows.length) doc.moveDown().fontSize(10).text('No records match the selected filters.', { align: 'center' });
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const savedBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      doc.font(font).fontSize(7.5).fillColor('#555').text(`${title} — page ${i + 1} of ${range.count}`, left, doc.page.height - 28, { width: usable, align: 'right' });
      doc.page.margins.bottom = savedBottom;
    }
    doc.end();
  });
}

/** Build and send an export. format: xlsx | pdf | csv */
async function send(res, format, spec, baseName) {
  const safe = String(baseName || 'report').replace(/[^\w.-]+/g, '_').slice(0, 80);
  let buf; let type; let ext;
  if (format === 'xlsx') { buf = await xlsx(spec); type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'; ext = 'xlsx'; }
  else if (format === 'pdf') { buf = await pdf(spec); type = 'application/pdf'; ext = 'pdf'; }
  else if (format === 'csv') { buf = csv(spec); type = 'text/csv; charset=utf-8'; ext = 'csv'; }
  else { const e = new Error('Unsupported export format.'); e.status = 400; throw e; }
  res.setHeader('Content-Type', type);
  res.setHeader('Content-Disposition', `attachment; filename="${safe}.${ext}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.end(buf);
}

module.exports = { xlsx, csv, pdf, send, institution };
