/**
 * Reading a saved carpet and turning it into pictures. Plain JavaScript, so that Deno and Node can both use it.
 *
 * A carpet file is the whole drawing, one bit a square: `width / 8` bytes a row, the first row drawn (the oldest) first.
 * Bit `x & 7` of byte `x >> 3` is square x.
 */
import { deflateSync } from 'node:zlib';

export const PAPER = 238;
export const INK = 28;

export class Carpet {
  /** @param {Uint8Array} bytes @param {number} width */
  constructor(bytes, width) {
    this.bytes = bytes;
    this.width = width;
    this.stride = width >> 3;
    this.rows = Math.floor(bytes.length / this.stride);
  }

  inked(x, y) {
    if (y < 0 || y >= this.rows) return false;
    return ((this.bytes[y * this.stride + (x >> 3)] >> (x & 7)) & 1) === 1;
  }

  /**
   * A grey picture of rows [from, to), newest at the top, each square `zoom` pixels across.
   * Rows that do not exist are blank paper. Returns { width, height, gray }.
   */
  picture(from, to, zoom = 1) {
    const w = this.width * zoom, h = (to - from) * zoom;
    const gray = new Uint8Array(w * h).fill(PAPER);
    for (let y = from; y < to; y++) {
      if (y < 0 || y >= this.rows) continue;
      const top = (to - 1 - y) * zoom;
      for (let x = 0; x < this.width; x++) {
        if (!this.inked(x, y)) continue;
        for (let dy = 0; dy < zoom; dy++) gray.fill(INK, (top + dy) * w + x * zoom, (top + dy) * w + (x + 1) * zoom);
      }
    }
    return { width: w, height: h, gray };
  }
}

/** Lay pictures of the same height side by side with a strip of blank paper between them. */
export function beside(pictures, gap = 12) {
  const height = pictures[0].height;
  const width = pictures.reduce((s, p) => s + p.width, 0) + gap * (pictures.length - 1);
  const gray = new Uint8Array(width * height).fill(255);
  let at = 0;
  for (const p of pictures) {
    if (p.height !== height) throw new Error('pictures of different heights');
    for (let y = 0; y < height; y++) gray.set(p.gray.subarray(y * p.width, (y + 1) * p.width), y * width + at);
    at += p.width + gap;
  }
  return { width, height, gray };
}

let table;
function crc(buf, c = 0xffffffff) {
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let k = n;
      for (let i = 0; i < 8; i++) k = k & 1 ? 0xedb88320 ^ (k >>> 1) : k >>> 1;
      table[n] = k >>> 0;
    }
  }
  for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return c;
}

/** An 8-bit grey PNG. */
export function png({ width, height, gray }) {
  const raw = new Uint8Array((width + 1) * height);
  for (let y = 0; y < height; y++) raw.set(gray.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);
  const chunk = (type, data) => {
    const out = new Uint8Array(12 + data.length);
    const view = new DataView(out.buffer);
    view.setUint32(0, data.length);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8);
    view.setUint32(8 + data.length, (crc(out.subarray(4, 8 + data.length)) ^ 0xffffffff) >>> 0);
    return out;
  };
  const head = new Uint8Array(13);
  const hv = new DataView(head.buffer);
  hv.setUint32(0, width); hv.setUint32(4, height);
  head[8] = 8; head[9] = 0; // eight bits, grey
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', new Uint8Array(deflateSync(raw, { level: 9 }))), chunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
