'use strict';
/** Generates the PNG app icons (client/public/icons/icon-192.png, icon-512.png) without extra packages. */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function png(size) {
  const px = Buffer.alloc(size * size * 4);
  const set = (x, y, [r, g, b]) => { const i = (y * size + x) * 4; px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255; };
  const rect = (x0, y0, x1, y1, c) => {
    for (let y = Math.round(y0 * size); y < Math.round(y1 * size); y++) for (let x = Math.round(x0 * size); x < Math.round(x1 * size); x++) set(x, y, c);
  };
  rect(0, 0, 1, 1, [29, 78, 216]);                 // background (full bleed: safe for maskable icons)
  rect(0.2, 0.3, 0.485, 0.72, [255, 255, 255]);    // left page
  rect(0.515, 0.3, 0.8, 0.72, [219, 234, 254]);    // right page
  for (const y of [0.4, 0.48, 0.56]) { rect(0.25, y, 0.44, y + 0.025, [29, 78, 216]); rect(0.56, y, 0.75, y + 0.025, [29, 78, 216]); }
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const dir = path.join(__dirname, '..', 'client', 'public', 'icons');
fs.mkdirSync(dir, { recursive: true });
for (const s of [192, 512]) fs.writeFileSync(path.join(dir, `icon-${s}.png`), png(s));
console.log('Icons written to', dir);
