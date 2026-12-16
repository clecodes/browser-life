// Fold world: one Snapshot as one compact byte string (a `.fsnap` file), and back, exactly. Pure; runs in browsers,
// Deno and Node. Only the first `n` slots are written (dead slots included, verbatim), and the two grid fields whole.
//
// Layout, little-endian throughout (version 1):
//
//   offset  size        field
//   0       4           magic "FSNP"
//   4       u16         version (1)
//   6       u16         G, gene bytes per slot (8)
//   8       u32         n, slots written
//   12      u32         gw
//   16      u32         gh
//   20      u32         reserved (0)
//   24      f64 x 5     step, W, H, l0, cell
//   64      f64 x n     x
//           f64 x n     y
//           i32 x n     next, then prev, then side (three blocks)
//           i32 x gw*gh food, then waste
//           i8  x n     mat, then sideDir
//           u8  x n*G   genes
//
// The file length is exactly the sum of these; decode rejects any other length, a bad magic or an unknown version.

import { G, type Snapshot } from './types.ts';

export const FSNAP_MAGIC = 0x504e5346; // "FSNP" read as a little-endian u32
export const FSNAP_VERSION = 1;
const HEADER = 64;

function byteLength(n: number, cells: number, g: number): number {
  return HEADER + n * 16 + n * 12 + cells * 8 + n * 2 + n * g;
}

/** Encodes the first `s.n` slots of `s` and its grid fields. */
export function encodeSnapshot(s: Snapshot): Uint8Array {
  const n = s.n, cells = s.gw * s.gh;
  if (!Number.isInteger(n) || n < 0) throw new Error(`fsnap: bad n ${n}`);
  if (!Number.isInteger(cells) || cells < 0) throw new Error(`fsnap: bad grid ${s.gw}x${s.gh}`);
  for (const [name, a] of [['x', s.x], ['y', s.y], ['mat', s.mat], ['next', s.next], ['prev', s.prev], ['side', s.side], ['sideDir', s.sideDir]] as const) {
    if (a.length < n) throw new Error(`fsnap: ${name} has ${a.length} entries, n is ${n}`);
  }
  if (s.genes.length < n * G) throw new Error(`fsnap: genes has ${s.genes.length} bytes, need ${n * G}`);
  if (s.food.length < cells || s.waste.length < cells) throw new Error(`fsnap: food/waste shorter than ${cells} cells`);
  const out = new Uint8Array(byteLength(n, cells, G));
  const dv = new DataView(out.buffer);
  dv.setUint32(0, FSNAP_MAGIC, true);
  dv.setUint16(4, FSNAP_VERSION, true);
  dv.setUint16(6, G, true);
  dv.setUint32(8, n, true);
  dv.setUint32(12, s.gw, true);
  dv.setUint32(16, s.gh, true);
  dv.setUint32(20, 0, true);
  dv.setFloat64(24, s.step, true);
  dv.setFloat64(32, s.W, true);
  dv.setFloat64(40, s.H, true);
  dv.setFloat64(48, s.l0, true);
  dv.setFloat64(56, s.cell, true);
  let at = HEADER;
  for (const a of [s.x, s.y]) for (let i = 0; i < n; i++, at += 8) dv.setFloat64(at, a[i], true);
  for (const a of [s.next, s.prev, s.side]) for (let i = 0; i < n; i++, at += 4) dv.setInt32(at, a[i], true);
  for (const a of [s.food, s.waste]) for (let i = 0; i < cells; i++, at += 4) dv.setInt32(at, a[i], true);
  for (const a of [s.mat, s.sideDir]) for (let i = 0; i < n; i++, at += 1) dv.setInt8(at, a[i]);
  out.set(s.genes.subarray(0, n * G), at);
  return out;
}

/** Decodes bytes written by `encodeSnapshot`. Every array in the result has exactly `n` entries (`n * G` for genes). */
export function decodeSnapshot(bytes: Uint8Array): Snapshot {
  if (bytes.length < HEADER) throw new Error(`fsnap: ${bytes.length} bytes is shorter than the header`);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== FSNAP_MAGIC) throw new Error('fsnap: bad magic (not a Fold snapshot)');
  const version = dv.getUint16(4, true);
  if (version !== FSNAP_VERSION) throw new Error(`fsnap: unknown version ${version}`);
  const g = dv.getUint16(6, true);
  if (g !== G) throw new Error(`fsnap: ${g} gene bytes per slot, this build has ${G}`);
  const n = dv.getUint32(8, true), gw = dv.getUint32(12, true), gh = dv.getUint32(16, true), cells = gw * gh;
  const want = byteLength(n, cells, g);
  if (bytes.length !== want) throw new Error(`fsnap: ${bytes.length} bytes, header says ${want}`);
  const s: Snapshot = {
    step: dv.getFloat64(24, true), W: dv.getFloat64(32, true), H: dv.getFloat64(40, true),
    l0: dv.getFloat64(48, true), n,
    x: new Float64Array(n), y: new Float64Array(n), mat: new Int8Array(n),
    next: new Int32Array(n), prev: new Int32Array(n), side: new Int32Array(n), sideDir: new Int8Array(n),
    genes: new Uint8Array(n * g),
    cell: dv.getFloat64(56, true), gw, gh,
    food: new Int32Array(cells), waste: new Int32Array(cells),
  };
  let at = HEADER;
  for (const a of [s.x, s.y]) for (let i = 0; i < n; i++, at += 8) a[i] = dv.getFloat64(at, true);
  for (const a of [s.next, s.prev, s.side]) for (let i = 0; i < n; i++, at += 4) a[i] = dv.getInt32(at, true);
  for (const a of [s.food, s.waste]) for (let i = 0; i < cells; i++, at += 4) a[i] = dv.getInt32(at, true);
  for (const a of [s.mat, s.sideDir]) for (let i = 0; i < n; i++, at += 1) a[i] = dv.getInt8(at);
  s.genes.set(bytes.subarray(at, at + n * g));
  return s;
}
