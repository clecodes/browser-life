/**
 * Soft Roam 3D on WebGPU: the WGSL prelude every pass shares (docs/softroam-2026-11-25/CONTRACT-3D.md).
 *
 * Nothing here is retyped from the CPU twin: the sine table, the hash channels, the cell field order and the params
 * struct are generated from the exports of @bl/softroam3d-ref, and the geometry is baked in as constants. The integer
 * helpers are line-for-line ports of `int.ts` and `kernel.ts`, written for WGSL's rules:
 * - i32 and u32 `*`, `+`, `-` wrap like `Math.imul(a, b) | 0` and `>>> 0`; `>>` on i32 is arithmetic, on u32 logical.
 * - Division guards are explicit (`idiv`, `udiv`, `umod`), because WGSL's own results for x / 0 and INT_MIN / -1 differ
 *   from the contract's (0 and INT_MIN).
 * - Magnitudes are u32 (`iabs`), because WGSL `abs(INT_MIN)` is INT_MIN.
 * - No float type appears in any simulation pass.
 */

import {
  CELL_FIELDS, R3_CC_ROUNDS, R3_CH, R3_D, R3_FAR, R3_LIFT_DEAD, R3_MAX_DELTA, R3_ONE, R3_PITCH_MAX, R3_RADIUS, R3_SHORT,
  R3_SCENT_FOOD_CAP, R3_SCENT_MAX, R3_SCENT_SCALE, R3_SENSE, R3_SHALLOW2, R3_TOUCH_CAP, R3_TOUCH_R, R3_TURN_MAX, SIN_QUARTER,
  type Roam3dDims, type Roam3dParams,
} from '@bl/softroam3d-ref';

/** The order of the params struct: the key order of `roam3dParams` (and so of `roam3dParamsKey`). */
export const PARAM_KEYS = [
  'seed', 'matter', 'patchFood', 'patchRadius', 'patchEvery', 'snowLo', 'sinkQ10', 'recycleQ16', 'bite', 'birthStore',
  'minStore', 'cap4', 'leakSideQ16', 'leakCellQ16', 'shellSideQ16', 'moveCostQ16', 'swimCostQ16', 'turnMaxQ16', 'mutQ16',
  'mutStep', 'planMutQ16', 'flowQ10', 'wearQ32', 'scentIters', 'scentDecayShift', 'scentGain', 'substeps', 'keep',
  'kBond', 'kBrace', 'kRep', 'kWall', 'vMax', 'thrustMax', 'liftK', 'liftMax', 'pitchMax', 'ccRounds', 'kinds', 'drain',
  'seal', 'sight', 'shellBiteQ16', 'planFields', 'thrustOn', 'steerOn',
] as const satisfies readonly (keyof Roam3dParams)[];

/** Words before the sine table in the params uniform (the table is 16-byte aligned). */
export const PARAM_WORDS = (PARAM_KEYS.length + 3) & ~3;
/** The params uniform: the params as i32 bit patterns, then the quarter sine table as 65 vec4<i32>. */
export const PARAMS_BYTES = (PARAM_WORDS + 65 * 4) * 4;

/** Pack the params (and the sine table) the way the WGSL struct reads them. Throws when a key is missing or extra. */
export function packParams(p: Readonly<Roam3dParams>): Int32Array<ArrayBuffer> {
  const keys = Object.keys(p);
  if (keys.length !== PARAM_KEYS.length || keys.some((k, i) => k !== PARAM_KEYS[i])) {
    throw new Error(`softroam3d-gpu: Roam3dParams keys changed (${keys.join(',')}); update PARAM_KEYS`);
  }
  const out = new Int32Array(PARAMS_BYTES / 4);
  PARAM_KEYS.forEach((k, i) => { out[i] = p[k] | 0; });
  for (let i = 0; i < 257; i++) out[PARAM_WORDS + i] = SIN_QUARTER[i];
  return out;
}

/** Words of the per-cell scratch arrays (each `cap` long, or `cap * k` when listed with a count). */
const CELL_SCRATCH: readonly (readonly [string, number])[] = [
  ['bucketOf', 1], ['bTmp', 1], ['bCells', 1], ['lab0', 1], ['lab1', 1], ['minCid', 1], ['rootOf', 1],
  ['bSize', 1], ['bTurnSum', 1], ['bLiftSum', 1], ['bHome', 1], ['bYaw', 1], ['bPitch', 1], ['bTurnYaw', 1], ['bTurnPitch', 1],
  ['bTx', 1], ['bTy', 1], ['bTz', 1], ['bPush', 1], ['bCx', 1], ['bCy', 1], ['bCz', 1], ['bCn', 1],
  ['bNx', 1], ['bNy', 1], ['bNz', 1], ['bNc', 1], ['bSx', 1], ['bSy', 1], ['bSz', 1], ['bSc', 1], ['bNu', 4], ['bSu', 4],
  ['aimD2', 1], ['aimH', 1], ['aimTc', 1], ['aimSc', 1], ['aimT', 1], ['aimS', 1], ['mBest', 1], ['mD2', 1], ['mH', 1],
  ['tX', 1], ['tY', 1], ['tZ', 1], ['fX', 1], ['fY', 1], ['fZ', 1], ['deep', 1],
  ['askW', 1], ['gotW', 1], ['askF', 1], ['gotF', 1], ['snap', 1], ['dying', 1], ['backMode', 1], ['prevRoot', 1],
  ['firstDc', 1], ['firstD', 1], ['sel', 4], ['selH', 4], ['takers', 1], ['nOut', 1], ['dStore', 1],
  ['viable', 1], ['spotX', 1], ['spotY', 1], ['spotZ', 1], ['prio', 1], ['dirD', 1],
  ['winList', 1], ['rank', 1], ['freeList', 1], ['placedM', 1], ['placedD', 1],
  ['reqD', 4], ['reqP', 4], ['reqH', 4], ['reqRest', 4], ['reqOrd', 4], ['reqJ', 4], ['dReqBase', 1], ['dReqCnt', 1],
];
const VOX_SCRATCH = ['bCnt', 'bBeg', 'bFill', 'voxAsk', 'voxGot', 'down', 'src'] as const;
const TILE_SCRATCH = ['tileAsk', 'tileGot'] as const;

/** Scalars at the head of the scratch buffer. */
export const SC = {
  step: 0, nextCid: 1, reservoir: 2, winners: 3, requests: 4, placed: 5, firstNew: 6, freeCount: 7,
} as const;
const SCALAR_WORDS = 64;

export interface ScratchLayout {
  /** Word offset of each named array. */
  off: Record<string, number>;
  /** Words reserved for each named array (what the passes index it by: cap or cap * k, coarse voxels, tiles, supers). */
  len: Record<string, number>;
  words: number;
}

export function scratchLayout(d: Roam3dDims): ScratchLayout {
  const off: Record<string, number> = {};
  const len: Record<string, number> = {};
  let at = SCALAR_WORDS;
  const put = (n: string, words: number): void => { off[n] = at; len[n] = words; at += words; };
  for (const [n, k] of CELL_SCRATCH) put(n, d.cap * k);
  for (const n of VOX_SCRATCH) put(n, d.coarseCount);
  for (const n of TILE_SCRATCH) put(n, d.floorCount);
  put('superOcc', d.superCount);
  return { off, len, words: at };
}

export interface PreludeOpts {
  /** Scratch S as atomic<i32> (for passes that add, min or or into it). */
  atomicS?: boolean;
  atomicWater?: boolean;
  atomicFloor?: boolean;
}

/** Bindings (one layout for every pass): 0 params, 1 per-dispatch uniform (dynamic offset), 2 cells, 3 scratch, 4 floor, 5 water, 6 scent (two halves), 7 render. */
export const BINDINGS = ['P', 'U', 'C', 'S', 'FL', 'WA', 'SN', 'RD'] as const;

export function prelude(d: Roam3dDims, lay: ScratchLayout, o: PreludeOpts = {}): string {
  const lines: string[] = [];
  const P = (s: string) => lines.push(s);
  // ---- geometry
  P(`const CAP: u32 = ${d.cap}u;`);
  P(`const CX: u32 = ${d.cx}u; const CY: u32 = ${d.cy}u; const CZ: u32 = ${d.cz}u; const CYI: i32 = ${d.cy};`);
  P(`const SXN: u32 = ${d.sx}u; const SYN: u32 = ${d.sy}u; const SZN: u32 = ${d.sz}u; const SYI: i32 = ${d.sy};`);
  P(`const NV: u32 = ${d.coarseCount}u; const NT: u32 = ${d.floorCount}u; const NSUP: u32 = ${d.superCount}u; const SIZE: u32 = ${d.size}u;`);
  P(`const SPAN: i32 = ${d.spanXZ}; const HALF: i32 = ${d.spanXZ >> 1}; const MASK: i32 = ${d.spanXZ - 1}; const SPANY: i32 = ${d.spanY};`);
  P(`const LAYER: u32 = ${d.cx * d.cz}u;`);
  // ---- constants of the kernel
  P(`const ONE: i32 = ${R3_ONE}; const DD: i32 = ${R3_D}; const MAXD: u32 = ${R3_MAX_DELTA}u; const FAR: u32 = ${R3_FAR >>> 0}u;`);
  P(`const PITCH_MAX: i32 = ${R3_PITCH_MAX}; const SENSE2: u32 = ${R3_SENSE * R3_SENSE}u; const TOUCH_R2: u32 = ${R3_TOUCH_R * R3_TOUCH_R}u;`);
  P(`const TOUCH_CAP: u32 = ${R3_TOUCH_CAP}u; const SHALLOW2: i32 = ${R3_SHALLOW2}; const RADIUS: i32 = ${R3_RADIUS}; const LIFT_DEAD: i32 = ${R3_LIFT_DEAD};`);
  P(`const SCENT_FOOD_CAP: u32 = ${R3_SCENT_FOOD_CAP}u; const SCENT_SCALE: u32 = ${R3_SCENT_SCALE}u; const SCENT_MAX: u32 = ${R3_SCENT_MAX}u;`);
  P(`const CC_ROUNDS: u32 = ${R3_CC_ROUNDS}u; const TURN_MAX: i32 = ${R3_TURN_MAX};`);
  P(`const I32_MIN: i32 = -2147483647 - 1; const I32_MAX: i32 = 2147483647; const CID_MAX: u32 = 2147483647u;`);
  for (const [k, v] of Object.entries(R3_CH)) P(`const CH_${k}: u32 = ${v}u;`);
  // ---- cell fields (field-major: C[O_<f> + slot])
  CELL_FIELDS.forEach((f, i) => P(`const O_${f}: u32 = ${i * d.cap}u;`));
  P(`const NFIELDS: u32 = ${CELL_FIELDS.length}u;`);
  // ---- scratch layout
  for (const [k, v] of Object.entries(SC)) P(`const SC_${k}: u32 = ${v}u;`);
  for (const [k, v] of Object.entries(lay.off)) P(`const S_${k}: u32 = ${v}u;`);
  // ---- params struct
  P('struct Params {');
  for (const k of PARAM_KEYS) P(`  ${k}: i32,`);
  for (let i = PARAM_KEYS.length; i < PARAM_WORDS; i++) P(`  _pad${i}: i32,`);
  P('  sinq: array<vec4<i32>, 65>,');
  P('}');
  P('struct Pass { a: u32, b: u32, c: u32, d: u32 }');
  P('@group(0) @binding(0) var<uniform> P: Params;');
  P('@group(0) @binding(1) var<uniform> U: Pass;');
  P('@group(0) @binding(2) var<storage, read_write> C: array<i32>;');
  P(`@group(0) @binding(3) var<storage, read_write> S: array<${o.atomicS ? 'atomic<i32>' : 'i32'}>;`);
  P(`@group(0) @binding(4) var<storage, read_write> FL: array<${o.atomicFloor ? 'atomic<u32>' : 'u32'}>;`);
  P(`@group(0) @binding(5) var<storage, read_write> WA: array<${o.atomicWater ? 'atomic<u32>' : 'u32'}>;`);
  P('@group(0) @binding(6) var<storage, read_write> SN: array<u32>;');
  P('@group(0) @binding(7) var<storage, read_write> RD: array<i32>;');
  // ---- scratch, water and floor accessors (the same names in either mode)
  if (o.atomicS) {
    P('fn sl(i: u32) -> i32 { return atomicLoad(&S[i]); }');
    P('fn ss(i: u32, v: i32) { atomicStore(&S[i], v); }');
    P('fn sadd(i: u32, v: i32) -> i32 { return atomicAdd(&S[i], v); }');
    P('fn smin(i: u32, v: i32) { atomicMin(&S[i], v); }');
    P('fn smax(i: u32, v: i32) { atomicMax(&S[i], v); }');
  } else {
    P('fn sl(i: u32) -> i32 { return S[i]; }');
    P('fn ss(i: u32, v: i32) { S[i] = v; }');
  }
  if (o.atomicWater) {
    P('fn wl(i: u32) -> u32 { return atomicLoad(&WA[i]); }');
    P('fn wadd(i: u32, v: u32) { atomicAdd(&WA[i], v); }');
    P('fn wsub(i: u32, v: u32) { atomicSub(&WA[i], v); }');
  } else {
    P('fn wl(i: u32) -> u32 { return WA[i]; }');
    P('fn wst(i: u32, v: u32) { WA[i] = v; }');
  }
  if (o.atomicFloor) {
    P('fn fl(i: u32) -> u32 { return atomicLoad(&FL[i]); }');
    P('fn fsub(i: u32, v: u32) { atomicSub(&FL[i], v); }');
  } else {
    P('fn fl(i: u32) -> u32 { return FL[i]; }');
    P('fn fst(i: u32, v: u32) { FL[i] = v; }');
  }
  return lines.join('\n') + '\n' + HELPERS;
}

/** Ports of int.ts and the kernel's small pure helpers. */
const HELPERS = /* wgsl */ `
fn step_() -> u32 { return bitcast<u32>(sl(SC_step)); }
fn seed_() -> u32 { return bitcast<u32>(P.seed); }

fn idiv(a: i32, b: i32) -> i32 {
  if (b == 0) { return 0; }
  if (a == I32_MIN && b == -1) { return I32_MIN; }
  return a / b;
}
fn udiv(a: u32, b: u32) -> u32 { if (b == 0u) { return 0u; } return a / b; }
fn umod(a: u32, b: u32) -> u32 { if (b == 0u) { return 0u; } return a % b; }
/** |a| as a u32 (INT_MIN gives 2^31). */
fn iabs(a: i32) -> u32 { if (a < 0) { return 0u - bitcast<u32>(a); } return bitcast<u32>(a); }
fn clampI(v: i32, lo: i32, hi: i32) -> i32 { if (v < lo) { return lo; } if (v > hi) { return hi; } return v; }

fn roamHash(seed: u32, step: u32, key: u32, ch: u32) -> u32 {
  var h = seed ^ (step * 0x9e3779b1u) ^ (key * 0x85ebca6bu) ^ (ch * 0xc2b2ae35u);
  h ^= h >> 16u;
  h = h * 0x7feb352du;
  h ^= h >> 15u;
  h = h * 0x846ca68bu;
  h ^= h >> 16u;
  return h;
}
fn pairHash(seed: u32, step: u32, a: u32, b: u32, ch: u32) -> u32 {
  let lo = min(a, b);
  let hi = max(a, b);
  return roamHash(roamHash(seed, step, lo, ch), step, hi, ch);
}
/** Draw keyed on a cell's serial (cid >= 1, so i32 and u32 agree). */
fn hcid(cid: i32, ch: u32) -> u32 { return roamHash(seed_(), step_(), bitcast<u32>(cid), ch); }

fn isqrt32(n: u32) -> u32 {
  var rem = n;
  var root = 0u;
  var bit = 0x40000000u;
  for (var i = 0u; i < 16u; i++) {
    let trial = root + bit;
    if (rem >= trial) {
      rem = rem - trial;
      root = (root >> 1u) + bit;
    } else {
      root = root >> 1u;
    }
    bit = bit >> 2u;
  }
  return root;
}
fn isq(n: u32) -> i32 { return i32(isqrt32(n)); }

fn wrapD(a: i32, b: i32) -> i32 { return ((a - b + HALF) & MASK) - HALF; }
fn wrapP(p: i32) -> i32 { return p & MASK; }

fn nearSq(dx: i32, dy: i32, dz: i32) -> u32 {
  let ax = iabs(dx);
  let ay = iabs(dy);
  let az = iabs(dz);
  if (ax > MAXD || ay > MAXD || az > MAXD) { return FAR; }
  return ax * ax + ay * ay + az * az;
}

fn sinq(i: i32) -> i32 { return P.sinq[u32(i) >> 2u][u32(i) & 3u]; }
fn sin10(a: i32) -> i32 {
  let k = a & 1023;
  let q = k >> 8u;
  let r = k & 255;
  if (q == 0) { return sinq(r); }
  if (q == 1) { return sinq(256 - r); }
  if (q == 2) { return 0 - sinq(r); }
  return 0 - sinq(256 - r);
}
fn cos10(a: i32) -> i32 { return sin10((a & 1023) + 256); }
/** The Q14 heading vector of (yaw, pitch). */
fn heading(yaw: i32, pitch: i32) -> vec3<i32> {
  let cp = cos10(pitch);
  return vec3<i32>((cos10(yaw) * cp) >> 14u, sin10(pitch), (sin10(yaw) * cp) >> 14u);
}

fn lerp10(a: i32, b: i32, f: i32) -> i32 { return a + (((b - a) * f) >> 10u); }
fn trilerp10(c000: i32, c001: i32, c010: i32, c011: i32, c100: i32, c101: i32, c110: i32, c111: i32, fx: i32, fy: i32, fz: i32) -> i32 {
  let c00 = lerp10(c000, c001, fx);
  let c01 = lerp10(c010, c011, fx);
  let c10 = lerp10(c100, c101, fx);
  let c11 = lerp10(c110, c111, fx);
  let c0 = lerp10(c00, c01, fy);
  let c1 = lerp10(c10, c11, fy);
  return lerp10(c0, c1, fz);
}

fn angle10(x0: i32, y0: i32) -> i32 {
  var x = x0;
  var y = y0;
  if (x == 0 && y == 0) { return 0; }
  for (var i = 0; i < 40; i++) {
    if (x > 16383 || x < -16383 || y > 16383 || y < -16383) { x = idiv(x, 2); y = idiv(y, 2); } else { break; }
  }
  if (x == 0 && y == 0) { return 0; }
  var q = 0;
  for (var i = 0; i < 4; i++) {
    if (x > 0 && y >= 0) { break; }
    let t = y; y = -x; x = t; q++;
  }
  var lo = 0;
  var hi = 256;
  for (var i = 0; i < 12; i++) {
    if (lo >= hi) { break; }
    let mid = (lo + hi) >> 1u;
    if (sin10(mid) * x >= sin10(256 - mid) * y) { hi = mid; } else { lo = mid + 1; }
  }
  var k = lo;
  if (lo > 0) {
    let bx = sin10(256 - lo) + sin10(257 - lo);
    let by = sin10(lo) + sin10(lo - 1);
    if ((bx * y - by * x) < 0) { k = lo - 1; }
  }
  return (q * 256 + k) & 1023;
}
fn pitchOf(h: i32, v: i32) -> i32 {
  var a = angle10(h, v);
  if (a >= 512) { a -= 1024; }
  return clampI(a, -PITCH_MAX, PITCH_MAX);
}
/** The right shift after which every component is at most 16382 in magnitude. */
fn shiftFor(x: i32, y: i32, z: i32) -> u32 {
  let m = max(iabs(x), max(iabs(y), iabs(z)));
  var sh = 0u;
  for (var i = 0u; i < 32u; i++) { if ((m >> sh) > 16382u) { sh++; } else { break; } }
  return sh;
}
/** unitQ14 of the kernel: the Q14 unit of any delta, w = 0 at zero; under length 128 taken at 64 times the scale. */
fn unitQ14(dx: i32, dy: i32, dz: i32) -> vec4<i32> {
  let sh = shiftFor(dx, dy, dz);
  let sx = dx >> sh;
  let sy = dy >> sh;
  let sz = dz >> sh;
  let n = nearSq(sx, sy, sz);
  let l = i32(isqrt32(n));
  if (l == 0) { return vec4<i32>(0, 0, 0, 0); }
  if (l < ${R3_SHORT}) {
    let l64 = i32(isqrt32(n << 12u));
    return vec4<i32>(idiv((sx << 6u) * ONE, l64), idiv((sy << 6u) * ONE, l64), idiv((sz << 6u) * ONE, l64), 1);
  }
  return vec4<i32>(idiv(sx * ONE, l), idiv(sy * ONE, l), idiv(sz * ONE, l), 1);
}

// ---- geometry of the grids
fn bucketX(x: i32) -> i32 { return (x >> 11u) & i32(CX - 1u); }
fn bucketZ(z: i32) -> i32 { return (z >> 11u) & i32(CZ - 1u); }
fn bucketY(y: i32) -> i32 { return clampI(y >> 11u, 0, CYI - 1); }
fn coarseIdx(x: i32, y: i32, z: i32) -> u32 { return (u32(bucketY(y)) * CZ + u32(bucketZ(z))) * CX + u32(bucketX(x)); }
fn floorIdx(x: i32, z: i32) -> u32 { return u32((z >> 10u) & i32(SIZE - 1u)) * SIZE + u32((x >> 10u) & i32(SIZE - 1u)); }
fn superIdx(x: i32, y: i32, z: i32) -> u32 {
  let vy = clampI(y >> 12u, 0, SYI - 1);
  return (u32(vy) * SZN + u32((z >> 12u) & i32(SZN - 1u))) * SXN + u32((x >> 12u) & i32(SXN - 1u));
}

// ---- cells
fn alive(s: u32) -> bool { return C[O_alive + s] != 0; }
fn cid(s: u32) -> i32 { return C[O_cid + s]; }
/** A live cell's root slot, masked into [0, CAP) (a no-op on any state checkRoam3dState accepts). */
fn rootOf(s: u32) -> u32 { return u32(C[O_root + s]) & (CAP - 1u); }
fn sealedRoot(r: u32) -> bool {
  return P.drain > 0 && (step_() - bitcast<u32>(C[O_since + r])) < bitcast<u32>(P.seal);
}
fn sealed(s: u32) -> bool { return sealedRoot(rootOf(s)); }
/**
 * A link (brace partner, mother): -1 for none, else the slot masked into [0, CAP). Masking is a no-op on any state
 * checkRoam3dState accepts; it keeps every index a link feeds in range on any input. (No CPU counterpart: the CPU is
 * protected by the check alone, and a bad slot there reads undefined, not another field.)
 */
fn link(v: i32) -> i32 { if (v < 0) { return -1; } return v & i32(CAP - 1u); }
fn brace(k: u32, s: u32) -> i32 { return link(C[O_brace0 + k * CAP + s]); }
fn motherOf(s: u32) -> i32 { return link(C[O_mother + s]); }
fn braceRest(k: u32, s: u32) -> i32 { return C[O_braceRest0 + k * CAP + s]; }
fn hasBrace(a: u32, b: i32) -> bool {
  return brace(0u, a) == b || brace(1u, a) == b || brace(2u, a) == b || brace(3u, a) == b;
}
/** Entry m of cell s's plan; m is masked to 4 bits, as on the CPU, so no input indexes past the eight plan words. */
fn planAt(s: u32, m0: i32) -> i32 {
  let m = m0 & 15;
  let w = C[O_plan0 + u32(m >> 1u) * CAP + s];
  if ((m & 1) == 0) { return w & 0xffff; }
  return (w >> 16u) & 0xffff;
}
`;

/**
 * WGSL loops over every live cell `o` in the (2r+1)^3 buckets around the bucket of (x, y, z), layers outside the column
 * skipped. `body` runs with `o: u32` in scope; `continue` in it skips to the next cell. `t` prefixes the loop's names.
 */
export function around(r: number, x: string, y: string, z: string, body: string, t = 'a'): string {
  return `{
  let ${t}bx = bucketX(${x}); let ${t}by = bucketY(${y}); let ${t}bz = bucketZ(${z});
  for (var ${t}oy = -${r}; ${t}oy <= ${r}; ${t}oy++) {
    let ${t}yy = ${t}by + ${t}oy;
    if (${t}yy < 0 || ${t}yy >= CYI) { continue; }
    for (var ${t}oz = -${r}; ${t}oz <= ${r}; ${t}oz++) {
      let ${t}row = (u32(${t}yy) * CZ + (bitcast<u32>(${t}bz + ${t}oz) & (CZ - 1u))) * CX;
      for (var ${t}ox = -${r}; ${t}ox <= ${r}; ${t}ox++) {
        let ${t}b = ${t}row + (bitcast<u32>(${t}bx + ${t}ox) & (CX - 1u));
        let ${t}n = u32(sl(S_bCnt + ${t}b));
        let ${t}i0 = u32(sl(S_bBeg + ${t}b));
        for (var ${t}i = 0u; ${t}i < ${t}n; ${t}i++) {
          let o = u32(sl(S_bCells + ${t}i0 + ${t}i));
          if (C[O_alive + o] == 0) { continue; }
          ${body}
        }
      }
    }
  }}`;
}
