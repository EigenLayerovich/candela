/* Baizak Charts — small candle chart as a PNG, drawn in plain Node (no canvas, no dependencies), for
 * alert messages in Telegram: the last candles, the price axis, and the alert's level.
 *
 *   render({ bars, title, level, levelLabel }) → Buffer (PNG)
 */
'use strict';
const zlib = require('zlib');

// ---------------------------------------------------------------- a 5×7 pixel font (drawn twice as big)
const G = {
  0: '01110 10001 10011 10101 11001 10001 01110', 1: '00100 01100 00100 00100 00100 00100 01110', 2: '01110 10001 00001 00010 00100 01000 11111',
  3: '11110 00001 00001 01110 00001 00001 11110', 4: '00010 00110 01010 10010 11111 00010 00010', 5: '11111 10000 11110 00001 00001 10001 01110',
  6: '00110 01000 10000 11110 10001 10001 01110', 7: '11111 00001 00010 00100 01000 01000 01000', 8: '01110 10001 10001 01110 10001 10001 01110',
  9: '01110 10001 10001 01111 00001 00010 01100', A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110',
  C: '01110 10001 10000 10000 10000 10001 01110', D: '11100 10010 10001 10001 10001 10010 11100', E: '11111 10000 10000 11110 10000 10000 11111',
  F: '11111 10000 10000 11110 10000 10000 10000', G: '01110 10001 10000 10111 10001 10001 01111', H: '10001 10001 10001 11111 10001 10001 10001',
  I: '01110 00100 00100 00100 00100 00100 01110', J: '00111 00010 00010 00010 00010 10010 01100', K: '10001 10010 10100 11000 10100 10010 10001',
  L: '10000 10000 10000 10000 10000 10000 11111', M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 10001 11001 10101 10011 10001 10001',
  O: '01110 10001 10001 10001 10001 10001 01110', P: '11110 10001 10001 11110 10000 10000 10000', Q: '01110 10001 10001 10001 10101 10010 01101',
  R: '11110 10001 10001 11110 10100 10010 10001', S: '01111 10000 10000 01110 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100',
  U: '10001 10001 10001 10001 10001 10001 01110', V: '10001 10001 10001 10001 10001 01010 00100', W: '10001 10001 10001 10101 10101 10101 01010',
  X: '10001 10001 01010 00100 01010 10001 10001', Y: '10001 10001 10001 01010 00100 00100 00100', Z: '11111 00001 00010 00100 01000 10000 11111',
  '.': '00000 00000 00000 00000 00000 01100 01100', ',': '00000 00000 00000 00000 01100 00100 01000', ':': '00000 01100 01100 00000 01100 01100 00000',
  '-': '00000 00000 00000 11111 00000 00000 00000', '+': '00000 00100 00100 11111 00100 00100 00000', '/': '00001 00010 00010 00100 01000 01000 10000',
  '%': '11001 11010 00010 00100 01000 01011 10011', '(': '00010 00100 01000 01000 01000 00100 00010', ')': '01000 00100 00010 00010 00010 00100 01000',
  '·': '00000 00000 00000 00100 00000 00000 00000', '=': '00000 00000 11111 00000 11111 00000 00000', ' ': '00000 00000 00000 00000 00000 00000 00000',
};
const FONT = Object.fromEntries(Object.entries(G).map(([k, v]) => [k, v.split(' ')]));

function render({ bars, title = '', level = null, levelLabel = '', width = 900, height = 480, up = [8, 153, 129], down = [242, 54, 69] }) {
  const W = width, H = height, px = Buffer.alloc(W * H * 4);
  const fill = (x0, y0, w, h, [r, g, b], a = 1) => {
    x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0));
    const x1 = Math.min(W, Math.round(x0 + w)), y1 = Math.min(H, Math.round(y0 + h));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const k = (y * W + x) * 4;
      px[k] = a >= 1 ? r : px[k] * (1 - a) + r * a; px[k + 1] = a >= 1 ? g : px[k + 1] * (1 - a) + g * a; px[k + 2] = a >= 1 ? b : px[k + 2] * (1 - a) + b * a; px[k + 3] = 255;
    }
  };
  const text = (s, x, y, color, scale = 2) => {
    let cx = x;
    for (const ch of String(s).toUpperCase()) {
      const g = FONT[ch] || FONT[' '];
      for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) if (g[r][c] === '1') fill(cx + c * scale, y + r * scale, scale, scale, color);
      cx += 6 * scale;
    }
    return cx - x;
  };
  const textW = (s, scale = 2) => String(s).length * 6 * scale;
  fill(0, 0, W, H, [0, 0, 0]);
  const B = (bars || []).slice(-90);
  const axisW = 110, top = 46, bottom = H - 16, plotW = W - axisW - 8;
  text(title, 14, 14, [222, 222, 222]);
  if (!B.length) return encode(px, W, H);
  let lo = Math.min(...B.map((b) => b.l)), hi = Math.max(...B.map((b) => b.h));
  if (level != null && isFinite(level)) { lo = Math.min(lo, level); hi = Math.max(hi, level); }
  const pad = (hi - lo) * 0.08 || hi * 0.01 || 1;
  lo -= pad; hi += pad;
  const y = (v) => top + ((hi - v) / (hi - lo)) * (bottom - top);
  const dec = Math.max(0, Math.min(8, 4 - Math.floor(Math.log10(Math.abs(B[B.length - 1].c) || 1))));
  const fmt = (v) => { const s = v.toFixed(dec).split('.'); s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ','); return s.join('.'); };
  // grid and price labels
  const step = niceStep((hi - lo) / 6);
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
    const yy = y(v);
    fill(0, yy, plotW, 1, [28, 28, 28]);
    text(fmt(v), plotW + 12, yy - 6, [130, 130, 130], 1.5);
  }
  // candles
  const sp = plotW / (B.length + 2), bw = Math.max(1, Math.floor(sp * 0.68));
  B.forEach((b, i) => {
    const x = (i + 1) * sp, col = b.c >= b.o ? up : down;
    fill(x + bw / 2 - 0.5, y(b.h), 1, Math.max(1, y(b.l) - y(b.h)), col);
    fill(x, y(Math.max(b.o, b.c)), bw, Math.max(1, y(Math.min(b.o, b.c)) - y(Math.max(b.o, b.c))), col);
  });
  // last price
  const last = B[B.length - 1], ly = y(last.c), lc = last.c >= last.o ? up : down;
  for (let x = 0; x < plotW; x += 4) fill(x, ly, 2, 1, lc, 0.7);
  fill(plotW + 4, ly - 11, axisW - 4, 22, lc);
  text(fmt(last.c), plotW + 10, ly - 6, [255, 255, 255], 1.5);
  // the alert's level
  if (level != null && isFinite(level)) {
    const yy = y(level), orange = [245, 166, 35];
    for (let x = 0; x < plotW; x += 10) fill(x, yy - 1, 6, 2, orange);
    fill(plotW + 4, yy - 11, axisW - 4, 22, orange);
    text(fmt(level), plotW + 10, yy - 6, [0, 0, 0], 1.5);
    if (levelLabel) { const w = textW(levelLabel, 1.5) + 12; fill(8, yy - 22, w, 18, [0, 0, 0], 0.7); text(levelLabel, 14, yy - 18, orange, 1.5); }
  }
  return encode(px, W, H);
}
function niceStep(raw) {
  const p = 10 ** Math.floor(Math.log10(raw || 1)), n = raw / p;
  return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * p;
}

// ---------------------------------------------------------------- PNG
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encode(px, W, H) {
  const raw = Buffer.alloc((W * 4 + 1) * H);
  for (let y = 0; y < H; y++) { raw[y * (W * 4 + 1)] = 0; px.copy(raw, y * (W * 4 + 1) + 1, y * W * 4, (y + 1) * W * 4); }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}

module.exports = { render };
