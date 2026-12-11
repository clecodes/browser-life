/**
 * Soft Roam 3D on WebGPU: every compute pass of the step, as WGSL, each a port of the matching part of
 * packages/softroam3d-ref/src/kernel.ts (named beside it). One module per pass, all sharing @group(0) (wgsl.ts
 * `BINDINGS`); passes that emit indirect dispatch arguments also declare @group(1) @binding(0) (`IND`), keeping total
 * storage buffers per shader stage <= 8 and preventing any storage+indirect conflict on the same buffer.
 *
 * Rules every pass keeps, so that thread scheduling cannot change a bit:
 * - A thread writes only its own slot (voxel, tile), or adds / mins / maxes / ors / exchanges into an atomic: wrapping
 *   integer sums and min/max over a full total order are the same in any order.
 * - Nothing a pass writes is read by another thread of the same dispatch: a "snapshot" in the CPU twin is a separate
 *   dispatch (or array) here.
 * - Where the CPU keeps a few of the cells it meets (touch, braces, sight), the choice is a total order on
 *   (hash, cid), so the order cells are met in does not matter.
 */

import { R3_PITCH_MAX, R3_RENDER_STRIDE, R3_SHORT, type Roam3dDims } from '@bl/softroam3d-ref';
import { around, hashLayout, prelude, type HashLayout, type PreludeOpts, type ScratchLayout } from './wgsl.ts';

/** Max workgroups per dimension under default WebGPU limits; linear grids past this wrap into 2D. */
export const MAX_WORKGROUPS_PER_DIM = 65535;

/** Brace requests a kept daughter makes at most (the request arrays hold this many per cell). */
export const R3_REQS_PER_CELL = 4;

/** Shiloach-Vishkin 8-hop rounds for standalone labelBodies and die M > 1024 fallback. */
export const SV_ROUNDS_LABEL = 20;
export const SV_ROUNDS_DIE = 14;

/** How a pass is dispatched and shaped. */
export type PassSize =
  | 'cells'
  | 'cellsWg64'
  | 'field'
  | 'fieldWg64'
  | 'tiles'
  | 'tilesWg64'
  | 'colsWg64'
  | 'init'
  | 'capBlocks'
  | 'wg256'
  | 'ind64'
  | 'ind64Wg'
  | 'ind256'
  | 'scent2'
  | 'scent1'
  | 'one';

export interface PassDef {
  name: string;
  size: PassSize;
  opts: PreludeOpts;
  /** Body of main (for auto-wrapped sizes) or full entry point (for custom workgroup/2D/3D sizes). */
  body: string;
  /** Peak workgroup shared memory bytes used by this pass (0 if none). */
  wgStorageBytes?: number;
}

export interface PassShape {
  threads: number;
  workgroupSize: readonly [number, number, number];
  groups: readonly [number, number, number];
  /** True when the pass body provides its own `@compute` entry point. */
  customEntry: boolean;
}

const A: PreludeOpts = { atomicS: true };
const I: PreludeOpts = { indirectWrite: true };

const def = (name: string, size: PassSize, opts: PreludeOpts, body: string, wgStorageBytes = 0): PassDef =>
  ({ name, size, opts, body, wgStorageBytes });

/** Factor a 1D workgroup count into (gx, gy, 1) so no dimension exceeds `maxPerDim`. */
export function factorGroups(totalGroups: number, maxPerDim = MAX_WORKGROUPS_PER_DIM): readonly [number, number, number] {
  if (totalGroups <= maxPerDim) return [totalGroups, 1, 1];
  const gx = maxPerDim;
  const gy = Math.ceil(totalGroups / gx);
  return [gx, gy, 1];
}

/**
 * The one place a pass's size becomes numbers: its logical thread bound, workgroup dimensions, and dispatch dimensions.
 * `passSource`, `Roam3dGpu`, and `roam3dGpuNeeds` all read it.
 */
export function passShape(size: PassSize, d: Roam3dDims): PassShape {
  switch (size) {
    case 'cells':
      return { threads: d.cap, workgroupSize: [64, 1, 1], groups: factorGroups(Math.ceil(d.cap / 64)), customEntry: false };
    case 'cellsWg64':
      return { threads: d.cap, workgroupSize: [64, 1, 1], groups: factorGroups(Math.ceil(d.cap / 64)), customEntry: true };
    case 'field':
      return { threads: d.fieldCount, workgroupSize: [64, 1, 1], groups: factorGroups(Math.ceil(d.fieldCount / 64)), customEntry: false };
    case 'fieldWg64':
      return { threads: d.fieldCount, workgroupSize: [64, 1, 1], groups: factorGroups(Math.ceil(d.fieldCount / 64)), customEntry: true };
    case 'tiles':
      return { threads: d.floorCount, workgroupSize: [64, 1, 1], groups: factorGroups(Math.ceil(d.floorCount / 64)), customEntry: false };
    case 'tilesWg64':
      return { threads: d.floorCount, workgroupSize: [64, 1, 1], groups: factorGroups(Math.ceil(d.floorCount / 64)), customEntry: true };
    case 'colsWg64': {
      const cols = d.fx * d.fz;
      return { threads: cols, workgroupSize: [64, 1, 1], groups: factorGroups(Math.ceil(cols / 64)), customEntry: true };
    }
    case 'init': {
      const n = Math.max(4 * d.cap, Math.ceil(d.coarseCount / 32));
      return { threads: n, workgroupSize: [64, 1, 1], groups: factorGroups(Math.ceil(n / 64)), customEntry: false };
    }
    case 'capBlocks': {
      const g = Math.ceil(d.cap / 512);
      return { threads: g * 256, workgroupSize: [256, 1, 1], groups: [g, 1, 1], customEntry: true };
    }
    case 'wg256':
      return { threads: 256, workgroupSize: [256, 1, 1], groups: [1, 1, 1], customEntry: true };
    case 'ind64':
      return { threads: d.cap, workgroupSize: [64, 1, 1], groups: [Math.ceil(d.cap / 64), 1, 1], customEntry: false };
    case 'ind64Wg':
      return { threads: d.cap, workgroupSize: [64, 1, 1], groups: factorGroups(d.cap), customEntry: true };
    case 'ind256': {
      const g = Math.ceil(d.cap / 512);
      return { threads: g * 256, workgroupSize: [256, 1, 1], groups: [g, 1, 1], customEntry: true };
    }
    case 'scent2': {
      const chunk = Math.min(d.fy, 16);
      const gx = Math.ceil(d.fx / 12);
      const gy = Math.ceil(d.fz / 12);
      const gz = Math.max(1, d.fy / chunk);
      return {
        threads: gx * gy * gz * 256,
        workgroupSize: [16, 16, 1],
        groups: [gx, gy, gz],
        customEntry: true,
      };
    }
    case 'scent1':
      return {
        threads: d.fieldCount,
        workgroupSize: [8, 8, 4],
        groups: [d.fx / 8, d.fz / 8, d.fy / 4],
        customEntry: true,
      };
    case 'one':
      return { threads: 1, workgroupSize: [1, 1, 1], groups: [1, 1, 1], customEntry: false };
  }
}

/** Linear thread index expression for a possibly-2D linear dispatch. */
function linearIdxExpr(sh: PassShape): string {
  if (sh.groups[1] === 1) return 'gid.x';
  return `gid.y * ${sh.groups[0] * sh.workgroupSize[0]}u + gid.x`;
}

/** The full WGSL module of a pass. */
export function passSource(p: PassDef, d: Roam3dDims, lay: ScratchLayout, hLay: HashLayout = hashLayout(d)): string {
  const sh = passShape(p.size, d);
  const pre = `${prelude(d, lay, p.opts, hLay)}\n${EXTRA}`;
  if (sh.customEntry) {
    const idxExpr = linearIdxExpr(sh);
    return `${pre}\n${p.body.replaceAll('__LIN_IDX__', idxExpr).replaceAll('__THREADS__', `${sh.threads}u`)}`;
  }
  const idx = linearIdxExpr(sh);
  // Indirect passes guard against their own dynamic scalar count; direct passes guard against sh.threads.
  const guard = p.size === 'ind64' ? '' : `\n  if (i >= ${sh.threads}u) { return; }`;
  return `${pre}
@compute @workgroup_size(${sh.workgroupSize[0]})
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = ${idx};${guard}
${p.body}
}`;
}

// ------------------------------------------------------------------------------------------------ shared WGSL pieces

/** Live-cell guard for a cell pass. */
const LIVE = 'let s = i;\n  if (!alive(s)) { return; }';

/** canAct(x, y) of the kernel (HUNT). */
const CAN_ACT = /* wgsl */ `
fn canAct(x: u32, y: u32) -> bool {
  let rx = rootOf(x);
  let ry = rootOf(y);
  if (rx == ry) { return false; }
  if (sealed(x) || sealed(y)) { return false; }
  if (sl(S_bSize + rx) < 2 * sl(S_bSize + ry)) { return false; }
  if (P.kinds != 0) {
    if (C[O_kind + x] != 2) { return false; }
    if (C[O_kind + y] == 1) { return false; }
  }
  return true;
}
fn actsOn(x: u32, y: u32) -> bool { return canAct(x, y) && (P.kinds == 0 || C[O_kind + y] != 1); }
`;

/** applySpring of the kernel: the force on a (b gets its negative). ca, cb: the cids of a and b. */
const SPRING = /* wgsl */ `
fn applyF(ca: i32, cb: i32, dx: i32, dy: i32, dz: i32, dd: i32, rest: i32, k: i32, sub: u32) -> vec3<i32> {
  var nx: i32; var ny: i32; var nz: i32;
  if (dd == 0) {
    let h = pairHash(seed_(), step_(), bitcast<u32>(ca), bitcast<u32>(cb), CH_PAIR + sub);
    let yaw = i32(h & 1023u);
    let pitch = i32(umod(h >> 10u, ${2 * R3_PITCH_MAX + 1}u)) - ${R3_PITCH_MAX};
    let cp = cos10(pitch);
    let flip = select(-1, 1, ca < cb);
    let rf = -rest * flip;
    nx = idiv(rf * ((cos10(yaw) * cp) >> 14u), ONE);
    ny = idiv(rf * sin10(pitch), ONE);
    nz = idiv(rf * ((sin10(yaw) * cp) >> 14u), ONE);
  } else if (dd < ${R3_SHORT}) {
    let l64 = isq(bitcast<u32>(dx * dx + dy * dy + dz * dz) << 12u);
    nx = idiv((dd - rest) * (dx << 6u), l64);
    ny = idiv((dd - rest) * (dy << 6u), l64);
    nz = idiv((dd - rest) * (dz << 6u), l64);
  } else {
    nx = idiv((dd - rest) * dx, dd);
    ny = idiv((dd - rest) * dy, dd);
    nz = idiv((dd - rest) * dz, dd);
  }
  return vec3<i32>(idiv(nx * k, 256), idiv(ny * k, 256), idiv(nz * k, 256));
}
/** spring(a, b) of the kernel with a's (xp, yp, zp, cp) already in registers: delta capped at 4096, then applyF. */
fn springFP(xp: i32, yp: i32, zp: i32, cp: i32, b: u32, rest: i32, k: i32, sub: u32) -> vec3<i32> {
  var dx = wrapD(C[O_x + b], xp);
  var dy = C[O_y + b] - yp;
  var dz = wrapD(C[O_z + b], zp);
  var big = max(iabs(dx), max(iabs(dy), iabs(dz)));
  if (big >= 0x80000u) {
    dx = idiv(dx, 2);
    dy = idiv(dy, 2);
    dz = idiv(dz, 2);
    big = big >> 1u;
  }
  if (big > 4096u) {
    dx = idiv(dx * 4096, i32(big));
    dy = idiv(dy * 4096, i32(big));
    dz = idiv(dz * 4096, i32(big));
  }
  let dd = isq(nearSq(dx, dy, dz));
  return applyF(cp, cid(b), dx, dy, dz, dd, rest, k, sub);
}
`;

/** contact normal of the kernel (Q14), for a pair a -> b of cids ca < cb at delta d, squared distance d2, length dd. */
const CONTACT = /* wgsl */ `
fn contactN(ca: i32, cb: i32, dx: i32, dy: i32, dz: i32, d2: i32, dd: i32, sub: u32) -> vec3<i32> {
  if (dd == 0) {
    let h = pairHash(seed_(), step_(), bitcast<u32>(ca), bitcast<u32>(cb), CH_PAIR + sub);
    let yaw = i32(h & 1023u);
    let pitch = i32(umod(h >> 10u, ${2 * R3_PITCH_MAX + 1}u)) - ${R3_PITCH_MAX};
    return heading(yaw, pitch);
  }
  var sc = 8;
  if (d2 < 16384) { sc = 64; }
  let d8 = isq(u32(d2 * (sc * sc)));
  return vec3<i32>(idiv((dx * sc) * ONE, d8), idiv((dy * sc) * ONE, d8), idiv((dz * sc) * ONE, d8));
}
`;

/** scentAt, slope1 and on-the-fly scent source of the kernel (SN0 holds the field between steps). */
const SCENT_READ = /* wgsl */ `
fn sn(iy: u32, iz: u32, ix: u32) -> i32 { return i32(SN0[(iy * FZ + iz) * FX + ix]); }
fn scentAt(px: i32, py: i32, pz: i32) -> i32 {
  let qx = px - FHALF;
  let qy = py - FHALF;
  let qz = pz - FHALF;
  let ix0 = u32((qx >> FSHIFT) & i32(FX - 1u));
  let ix1 = (ix0 + 1u) & (FX - 1u);
  let iz0 = u32((qz >> FSHIFT) & i32(FZ - 1u));
  let iz1 = (iz0 + 1u) & (FZ - 1u);
  let iyr = qy >> FSHIFT;
  let iy0 = u32(clampI(iyr, 0, FYI - 1));
  let iy1 = u32(clampI(iyr + 1, 0, FYI - 1));
  let fx = (qx & FLOW) >> FLOG;
  let fy = (qy & FLOW) >> FLOG;
  let fz = (qz & FLOW) >> FLOG;
  return trilerp10(
    sn(iy0, iz0, ix0), sn(iy0, iz0, ix1), sn(iy1, iz0, ix0), sn(iy1, iz0, ix1),
    sn(iy0, iz1, ix0), sn(iy0, iz1, ix1), sn(iy1, iz1, ix0), sn(iy1, iz1, ix1),
    fx, fy, fz);
}
fn slope1(e: i32, w: i32) -> i32 {
  let sx = e + w + 1;
  let ex = (e - w) * P.scentGain;
  if (ex >= sx) { return 1024; }
  if (ex <= -sx) { return -1024; }
  return idiv(ex * 1024, sx);
}
fn scentSrcAt(v: u32, vx: u32, vy: u32, vz: u32) -> u32 {
  var f = wl(v);
  if (vy == 0u) {
    let tz0 = vz << FLOG;
    let tx0 = vx << FLOG;
    for (var j = 0u; j < FTILES; j++) {
      let row = (tz0 + j) * SIZE + tx0;
      for (var k = 0u; k < FTILES; k++) { f += fl(row + k); }
    }
  }
  return min(f, SCENT_FOOD_CAP) * SCENT_SCALE;
}
`;

/** biteOf of the kernel. */
const BITE = /* wgsl */ `
fn biteOf(s: u32) -> i32 {
  let k = C[O_kind + s];
  if (P.kinds == 0 || k == 0) { return P.bite; }
  if (sl(S_bSize + rootOf(s)) > 1) { return 0; }
  if (k == 1 && P.shellBiteQ16 < 65536) {
    let part = bitcast<u32>(P.bite * P.shellBiteQ16);
    return i32(part >> 16u) + select(0, 1, (hcid(cid(s), CH_BITE) & 0xffffu) < (part & 0xffffu));
  }
  return P.bite;
}
`;

/** unitTo of the kernel: Q14 unit from a to b by unitQ14 (short deltas at 64 times the scale); w = 0 at zero length. */
const UNIT_TO = /* wgsl */ `
fn unitTo(a: u32, b: u32) -> vec4<i32> {
  let dx = wrapD(C[O_x + b], C[O_x + a]);
  let dy = C[O_y + b] - C[O_y + a];
  let dz = wrapD(C[O_z + b], C[O_z + a]);
  return unitQ14(dx, dy, dz);
}
`;

const DXY = /* wgsl */ `
fn latDX(d: i32) -> i32 { if (d == 0) { return 1; } if (d == 2) { return -1; } return 0; }
fn latDY(d: i32) -> i32 { if (d == 1) { return 1; } if (d == 3) { return -1; } return 0; }
`;

const IN_SEL = 'fn inSel(a: u32, b: u32) -> bool { let o = S_sel + 4u * a; let bb = i32(b); return sl(o) == bb || sl(o + 1u) == bb || sl(o + 2u) == bb || sl(o + 3u) == bb; }\n';

/** The helper functions every pass module carries after the prelude. */
const EXTRA = CAN_ACT + SPRING + CONTACT + SCENT_READ + BITE + UNIT_TO + DXY + IN_SEL;

// ------------------------------------------------------------------------------------------------ the passes

export function buildPasses(): PassDef[] {
  const out: PassDef[] = [];
  const add = (p: PassDef): void => { out.push(p); };

  // ---- persistent scratch & hash initialization (run once per upload)
  add(def('initScratch', 'init', { hashAccess: 'write' }, `if (i < HT_SIZE) { let hb = H_ht + 4u * i; hs(hb, -1); hs(hb + 1u, 0); }
  if (i < OCC_WORDS) { hs(H_occBits + i, 0); }
  if (i < SUP_WORDS) { hs(H_superOccBits + i, 0); }
  if (i < CAP) { ss(S_partnerHead + i, -1); ss(S_nOut + i, 0); ss(S_dStore + i, 0); }`));

  // ---- Pillar 2: sparse O(cap) spatial hash in dedicated buffer H (interleaved H_ht, fused hashScan2, coalesced H_bPos)
  add(def('hashClearDirty', 'ind64', { hashAccess: 'atomic' }, `let n = u32(sl(SC_prevOccN));
  if (i >= n) { return; }
  let h = u32(hl(H_occSlots + i));
  let hb = H_ht + 4u * h;
  let b = u32(hl(hb));
  hs(hb, -1);
  hs(hb + 1u, 0);
  hs(H_occBits + (b >> 5u), 0);
  if (P.sight != 0) {
    let bx = b & (CX - 1u);
    let bz = (b >> CX_LOG) & (CZ - 1u);
    let by = b >> (CX_LOG + CZ_LOG);
    let sup = ((by >> 1u) * SZN + (bz >> 1u)) * SXN + (bx >> 1u);
    hs(H_superOccBits + (sup >> 5u), 0);
  }`));

  add(def('hashInsertCount', 'cells', { atomicS: true, hashAccess: 'atomic' }, `${LIVE}
  let b = coarseIdx(C[O_x + s], C[O_y + s], C[O_z + s]);
  let kb = i32(b);
  var h = htHash(b);
  for (var probe = 0u; probe < HT_SIZE; probe++) {
    let hb = H_ht + 4u * h;
    var cur = hl(hb);
    if (cur == kb) { break; }
    if (cur < 0) {
      var claimed = false;
      while (cur < 0) {
        let res = atomicCompareExchangeWeak(&H[hb], -1, kb);
        if (res.exchanged) { claimed = true; break; }
        cur = res.old_value;
      }
      if (claimed) {
        let k = u32(sadd(SC_occN, 1));
        hs(H_occSlots + k, i32(h));
        hor(H_occBits + (b >> 5u), bitcast<i32>(1u << (b & 31u)));
        if (P.sight != 0) {
          let bx = b & (CX - 1u);
          let bz = (b >> CX_LOG) & (CZ - 1u);
          let by = b >> (CX_LOG + CZ_LOG);
          let sup = ((by >> 1u) * SZN + (bz >> 1u)) * SXN + (bx >> 1u);
          hor(H_superOccBits + (sup >> 5u), bitcast<i32>(1u << (sup & 31u)));
        }
        break;
      }
      if (cur == kb) { break; }
    }
    h = (h + 1u) & HT_MASK;
  }
  hs(H_cellHtSlot + s, i32(h));
  hadd(H_ht + 4u * h + 1u, 1);`));

  add(def('hashScan1', 'capBlocks', { hashAccess: 'write' }, /* wgsl */ `
var<workgroup> wsum: array<u32, 256>;
var<workgroup> w_n: u32;
@compute @workgroup_size(256)
fn main(@builtin(local_invocation_index) li: u32, @builtin(workgroup_id) wid: vec3<u32>) {
  let wg = wid.x;
  if (li == 0u) { w_n = u32(sl(SC_occN)); }
  let N = workgroupUniformLoad(&w_n);
  let base = wg * 512u;
  if (base >= N) { return; }
  let i0 = base + 2u * li;
  let i1 = i0 + 1u;
  var hb0 = 0u; var c0 = 0u;
  if (i0 < N) { hb0 = H_ht + 4u * u32(hl(H_occSlots + i0)); c0 = u32(hl(hb0 + 1u)); }
  var hb1 = 0u; var c1 = 0u;
  if (i1 < N) { hb1 = H_ht + 4u * u32(hl(H_occSlots + i1)); c1 = u32(hl(hb1 + 1u)); }
  let tot = c0 + c1;
  wsum[li] = tot;
  workgroupBarrier();
  for (var off = 1u; off < 256u; off = off << 1u) {
    var v = 0u;
    if (li >= off) { v = wsum[li - off]; }
    workgroupBarrier();
    wsum[li] = wsum[li] + v;
    workgroupBarrier();
  }
  let pref = wsum[li] - tot;
  if (i0 < N) { hs(hb0 + 2u, i32(pref)); hs(hb0 + 3u, 0); }
  if (i1 < N) { hs(hb1 + 2u, i32(pref + c0)); hs(hb1 + 3u, 0); }
  if (li == 255u) { ss(S_wgSums + wg, i32(wsum[255])); }
}`, 1028));

  // Fused hashScan2 + hashScanFixup: wg 0 computes liveN and emits IND_HASH_CLEAR/IND_LIVE; wg > 0 applies blockBase directly.
  add(def('hashScan2', 'capBlocks', { hashAccess: 'write', indirectWrite: true }, /* wgsl */ `
var<workgroup> wsum: array<u32, 256>;
var<workgroup> w_n: u32;
@compute @workgroup_size(256)
fn main(@builtin(local_invocation_index) li: u32, @builtin(workgroup_id) wid: vec3<u32>) {
  let wg = wid.x;
  if (li == 0u) { w_n = u32(sl(SC_occN)); }
  let N = workgroupUniformLoad(&w_n);
  let base = wg * 512u;
  if (wg > 0u && base >= N) { return; }
  let G = (N + 511u) >> 9u;
  let lim = select(wg, G, wg == 0u);
  wsum[li] = select(0u, u32(sl(S_wgSums + li)), li < lim);
  workgroupBarrier();
  for (var off = 128u; off > 0u; off = off >> 1u) {
    if (li < off) { wsum[li] += wsum[li + off]; }
    workgroupBarrier();
  }
  let sum = wsum[0];
  if (wg == 0u) {
    if (li == 0u) {
      ss(SC_prevOccN, i32(N));
      ss(SC_liveN, i32(sum));
      setInd(IND_HASH_CLEAR, (N + 63u) / 64u);
      setInd(IND_LIVE, (sum + 63u) / 64u);
    }
  } else {
    let i0 = base + 2u * li;
    let i1 = i0 + 1u;
    if (i0 < N) {
      let p0 = H_ht + 4u * u32(hl(H_occSlots + i0)) + 2u;
      hs(p0, hl(p0) + i32(sum));
    }
    if (i1 < N) {
      let p1 = H_ht + 4u * u32(hl(H_occSlots + i1)) + 2u;
      hs(p1, hl(p1) + i32(sum));
    }
  }
}`, 1028));

  add(def('hashScatter', 'cells', { hashAccess: 'atomic' }, `if (i == 0u) { ss(SC_occN, 0); }
  ${LIVE}
  let hb = H_ht + 4u * u32(hl(H_cellHtSlot + s));
  let at = u32(hl(hb + 2u)) + u32(hadd(hb + 3u, 1));
  hs(H_bCells + at, i32(s));
  let bp = H_bPos + 4u * at;
  hs(bp, C[O_x + s]); hs(bp + 1u, C[O_y + s]); hs(bp + 2u, C[O_z + s]); hs(bp + 3u, i32(s));`));

  add(def('hashScatterMech', 'cells', { hashAccess: 'atomic' }, `if (i == 0u) { ss(SC_occN, 0); }
  ${LIVE}
  let hb = H_ht + 4u * u32(hl(H_cellHtSlot + s));
  let at = u32(hl(hb + 2u)) + u32(hadd(hb + 3u, 1));
  let bp = H_bPos + 4u * at;
  hs(bp, C[O_x + s]); hs(bp + 1u, C[O_y + s]); hs(bp + 2u, C[O_z + s]); hs(bp + 3u, i32(s));
  let fp = S_f + 4u * s;
  ss(fp, 0); ss(fp + 1u, 0); ss(fp + 2u, 0); ss(fp + 3u, 0);
  if (rootOf(s) == s) {
    let np = S_bN + 4u * s;
    ss(np, 0); ss(np + 1u, 0); ss(np + 2u, 0); ss(np + 3u, 0);
    let sp = S_bS + 4u * s;
    ss(sp, 0); ss(sp + 1u, 0); ss(sp + 2u, 0); ss(sp + 3u, 0);
  }`));

  // ---- Pillar 1: labelBodies & die (8-hop in-place Shiloach-Vishkin + single-WG fast path for die M <= 1024)
  add(def('labInit', 'cells', I, `ss(S_lab + i, i32(i)); ss(S_minCid + i, I32_MAX);
  if (i == 0u) {
    ss(SC_svChanged, 0);
    setInd(IND_SV_HOOK, (CAP + 63u) / 64u);
    setInd(IND_SV_FIN, (CAP + 63u) / 64u);
  }`));

  add(def('svHook', 'ind64', A, `var s = i;
  if (U.a == 0u) {
    if (s >= CAP || !alive(s)) { return; }
  } else {
    if (i >= u32(sl(SC_dirtyN))) { return; }
    s = u32(sl(S_dirtyList + i));
  }
  var p = u32(sl(S_lab + s));
  let p0 = p;
  for (var h = 0u; h < 8u; h++) {
    let np = u32(sl(S_lab + p));
    if (np == p) { break; }
    p = np;
  }
  var changed = false;
  if (p < p0) { smin(S_lab + s, i32(p)); changed = true; }
  for (var k = 0u; k < 5u; k++) {
    var v = motherOf(s);
    if (k > 0u) { v = brace(k - 1u, s); }
    if (v < 0) { continue; }
    let vu = u32(v);
    var q = u32(sl(S_lab + vu));
    let q0 = q;
    for (var h = 0u; h < 8u; h++) {
      let nq = u32(sl(S_lab + q));
      if (nq == q) { break; }
      q = nq;
    }
    if (q < q0) { smin(S_lab + vu, i32(q)); changed = true; }
    if (p != q) {
      changed = true;
      let lo = min(p, q);
      let hi = max(p, q);
      smin(S_lab + hi, i32(lo));
      smin(S_lab + s, i32(lo));
      smin(S_lab + vu, i32(lo));
      p = lo;
    }
  }
  if (changed && sl(SC_svChanged) == 0) { ss(SC_svChanged, 1); }`));

  add(def('svCheck', 'one', I, `if (sl(SC_svChanged) != 0) {
    ss(SC_svChanged, 0);
    let n = select(u32(sl(SC_dirtyN)), CAP, U.a == 0u);
    setInd(IND_SV_HOOK, (n + 63u) / 64u);
  } else {
    setInd(IND_SV_HOOK, 0u);
  }`));

  add(def('labMin', 'ind64', A, `var s = i;
  if (U.a == 0u) {
    if (s >= CAP || !alive(s)) { return; }
  } else {
    if (i >= u32(sl(SC_dirtyN))) { return; }
    s = u32(sl(S_dirtyList + i));
  }
  let l = u32(sl(S_lab + s));
  smin(S_minCid + l, cid(s));`));

  add(def('labRootOf', 'ind64', {}, `var s = i;
  if (U.a == 0u) {
    if (s >= CAP || !alive(s)) { return; }
  } else {
    if (i >= u32(sl(SC_dirtyN))) { return; }
    s = u32(sl(S_dirtyList + i));
  }
  let l = u32(sl(S_lab + s));
  if (cid(s) == sl(S_minCid + l)) { ss(S_rootOf + l, i32(s)); }`));

  add(def('labSet', 'ind64', {}, `var s = i;
  if (U.a == 0u) {
    if (s >= CAP || !alive(s)) { return; }
  } else {
    if (i >= u32(sl(SC_dirtyN))) { return; }
    s = u32(sl(S_dirtyList + i));
  }
  let root = u32(sl(S_rootOf + u32(sl(S_lab + s))));
  C[O_root + s] = i32(root);
  if (U.a != 0u && root == s && sl(S_prevRoot + s) != i32(s)) { C[O_mode + s] = 0; }`));

  // ---- bodyStats
  add(def('bodyClear', 'cells', {}, 'ss(S_bSize + i, 0); ss(S_bTurnSum + i, 0); ss(S_bLiftSum + i, 0);'));
  add(def('bodySum', 'cells', A, `${LIVE}
  let r = rootOf(s);
  sadd(S_bSize + r, 1);
  sadd(S_bTurnSum + r, C[O_gTurn + s] + 512);
  sadd(S_bLiftSum + r, C[O_gLift + s] + 512);`));
  add(def('bodyHome', 'cells', {}, `${LIVE}
  if (rootOf(s) != s) { return; }
  ss(S_bHome + s, (i32(udiv(u32(sl(S_bLiftSum + s)), u32(sl(S_bSize + s)))) * SPANY) >> 10u);`));

  // ---- commands
  add(def('aimInit', 'cells', {}, `ss(S_aimT + i, -1); ss(S_aimS + i, -1); ss(S_aimD2 + i, I32_MAX); ss(S_aimH + i, I32_MAX);
  ss(S_aimTc + i, I32_MAX); ss(S_aimSc + i, I32_MAX); ss(S_mBest + i, -1);`));
  add(def('aimFind', 'cells', A, `${LIVE}
  if (C[O_kind + s] != 2 || C[O_gChase + s] == 0 || sealed(s)) { return; }
  let px = C[O_x + s]; let py = C[O_y + s]; let pz = C[O_z + s];
  var best = -1; var bestD2 = 0u; var bestH = 0u;
  let lim = P.sight * 1024;
  let lim2 = u32(lim * lim);
  let rs = (lim + 4095) >> 12u;
  let sx0 = (px >> 12u) & i32(SXN - 1u);
  let sz0 = (pz >> 12u) & i32(SZN - 1u);
  let sy0 = clampI(py >> 12u, 0, SYI - 1);
  let cs = cid(s);
  for (var oy = -rs; oy <= rs; oy++) {
    let yy = sy0 + oy;
    if (yy < 0 || yy >= SYI) { continue; }
    for (var oz = -rs; oz <= rs; oz++) {
      let zz = bitcast<u32>(sz0 + oz) & (SZN - 1u);
      for (var ox = -rs; ox <= rs; ox++) {
        let xx = bitcast<u32>(sx0 + ox) & (SXN - 1u);
        if (!superOccTest((u32(yy) * SZN + zz) * SXN + xx)) { continue; }
        for (var k = 0u; k < 8u; k++) {
          let b = ((2u * u32(yy) + (k >> 2u)) * CZ + 2u * zz + ((k >> 1u) & 1u)) * CX + 2u * xx + (k & 1u);
          let h = htFind(b);
          if (h < 0) { continue; }
          let hb = H_ht + 4u * u32(h);
          let n = u32(hl(hb + 1u));
          let i0 = u32(hl(hb + 2u));
          for (var j = 0u; j < n; j++) {
            let obase = H_bPos + 4u * (i0 + j);
            let o = u32(hl(obase + 3u));
            if (o == s) { continue; }
            let d2 = nearSq(wrapD(hl(obase), px), hl(obase + 1u) - py, wrapD(hl(obase + 2u), pz));
            if (d2 > lim2) { continue; }
            if (!canAct(s, o)) { continue; }
            let ph = pairHash(seed_(), step_(), bitcast<u32>(cs), bitcast<u32>(cid(o)), CH_SIGHT);
            if (best < 0 || d2 < bestD2 || (d2 == bestD2 && (ph < bestH || (ph == bestH && cid(o) < cid(u32(best)))))) {
              best = i32(o); bestD2 = d2; bestH = ph;
            }
          }
        }
      }
    }
  }
  if (best < 0) { return; }
  ss(S_mBest + s, best);
  ss(S_mD2 + s, i32(bestD2));
  ss(S_mH + s, bitcast<i32>(bestH ^ 0x80000000u));
  smin(S_aimD2 + rootOf(s), i32(bestD2));`));
  add(def('aimH', 'cells', A, `${LIVE}
  if (sl(S_mBest + s) < 0) { return; }
  let r = rootOf(s);
  if (sl(S_mD2 + s) == sl(S_aimD2 + r)) { smin(S_aimH + r, sl(S_mH + s)); }`));
  add(def('aimTc', 'cells', A, `${LIVE}
  let b = sl(S_mBest + s);
  if (b < 0) { return; }
  let r = rootOf(s);
  if (sl(S_mD2 + s) == sl(S_aimD2 + r) && sl(S_mH + s) == sl(S_aimH + r)) { smin(S_aimTc + r, cid(u32(b))); }`));
  add(def('aimSc', 'cells', A, `${LIVE}
  let b = sl(S_mBest + s);
  if (b < 0) { return; }
  let r = rootOf(s);
  if (sl(S_mD2 + s) == sl(S_aimD2 + r) && sl(S_mH + s) == sl(S_aimH + r) && cid(u32(b)) == sl(S_aimTc + r)) { smin(S_aimSc + r, cid(s)); }`));
  add(def('aimSet', 'cells', {}, `${LIVE}
  let b = sl(S_mBest + s);
  if (b < 0) { return; }
  let r = rootOf(s);
  if (sl(S_mD2 + s) == sl(S_aimD2 + r) && sl(S_mH + s) == sl(S_aimH + r) && cid(u32(b)) == sl(S_aimTc + r) && cid(s) == sl(S_aimSc + r)) {
    ss(S_aimT + r, b);
    ss(S_aimS + r, i32(s));
  }`));
  add(def('cmdBody', 'cells', {}, `${LIVE}
  let r = s;
  if (rootOf(s) != r) { return; }
  let yaw0 = C[O_yaw + r];
  let pitch0 = C[O_pitch + r];
  var ty = C[O_turnYaw + r];
  var tp = C[O_turnPitch + r];
  let tg = select(-1, sl(S_aimT + r), P.sight > 0);
  if (sealedRoot(r)) { ty = 0; tp = 0; }
  else if (tg >= 0) {
    let a = u32(sl(S_aimS + r));
    let b = u32(tg);
    let dx = wrapD(C[O_x + b], C[O_x + a]);
    let dy = C[O_y + b] - C[O_y + a];
    let dz = wrapD(C[O_z + b], C[O_z + a]);
    if (dx != 0 || dy != 0 || dz != 0) {
      ty = ((angle10(dx, dz) - yaw0 + 512) & 1023) - 512;
      tp = pitchOf(isq(bitcast<u32>(dx * dx) + bitcast<u32>(dz * dz)), dy) - pitch0;
    } else { ty = 0; tp = 0; }
  } else {
    let turnQ16 = (udiv(u32(sl(S_bTurnSum + r)), u32(sl(S_bSize + r))) * u32(P.turnMaxQ16)) >> 10u;
    let c = cid(r);
    if ((hcid(c, CH_TURN) & 0xffffu) < turnQ16) {
      ty = clampI(ty + i32(umod(hcid(c, CH_TURN_YAW), 513u)) - 256, -TURN_MAX, TURN_MAX);
      tp = clampI(tp + i32(umod(hcid(c, CH_TURN_PITCH), 257u)) - 128, -TURN_MAX, TURN_MAX);
    }
  }
  let sy = clampI(ty, -16, 16);
  let yaw = (yaw0 + sy) & 1023;
  ty -= sy;
  let sp = clampI(tp, -16, 16);
  var np = pitch0 + sp;
  tp -= sp;
  if (np > P.pitchMax) { np = P.pitchMax; tp = 0; }
  else if (np < -P.pitchMax) { np = -P.pitchMax; tp = 0; }
  ss(S_bYaw + r, yaw);
  ss(S_bPitch + r, np);
  ss(S_bTurnYaw + r, ty);
  ss(S_bTurnPitch + r, tp);
  let bt = S_bT + 4u * r;
  ss(bt, 0); ss(bt + 1u, 0); ss(bt + 2u, 0); ss(bt + 3u, 0);
  if (P.steerOn != 0) {
    let bc = S_bC + 4u * r;
    ss(bc, 0); ss(bc + 1u, 0); ss(bc + 2u, 0); ss(bc + 3u, 0);
  }`));

  // steer only (the stage list adds it when P.steerOn is 1 and thrust is on): each body sums its slope chasers' chase.
  add(def('cmdSteer', 'cells', A, `${LIVE}
  let r = rootOf(s);
  let chase = C[O_gChase + s];
  let tg = select(-1, sl(S_aimT + r), P.sight > 0);
  if (chase == 0 || tg >= 0 || sealed(s)) { return; }
  let px = C[O_x + s]; let py = C[O_y + s]; let pz = C[O_z + s];
  let gx = slope1(scentAt(px + FREACH, py, pz), scentAt(px - FREACH, py, pz));
  let gy = slope1(scentAt(px, py + FREACH, pz), scentAt(px, py - FREACH, pz));
  let gz = slope1(scentAt(px, py, pz + FREACH), scentAt(px, py, pz - FREACH));
  let bc = S_bC + 4u * r;
  sadd(bc, idiv(chase * gx, 512));
  sadd(bc + 1u, idiv(chase * gy, 512));
  sadd(bc + 2u, idiv(chase * gz, 512));
  sadd(bc + 3u, 1);`));

  add(def('cmdCell', 'cellsWg64', A, /* wgsl */ `
var<workgroup> wpay: array<u32, 64>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(local_invocation_index) li: u32) {
  let s = __LIN_IDX__;
  var myPay = 0u;
  if (s < __THREADS__ && alive(s)) {
    let r = rootOf(s);
    let yaw = sl(S_bYaw + r);
    let pitch = sl(S_bPitch + r);
    C[O_yaw + s] = yaw;
    C[O_pitch + s] = pitch;
    C[O_turnYaw + s] = sl(S_bTurnYaw + r);
    C[O_turnPitch + s] = sl(S_bTurnPitch + r);
    let h = heading(yaw, pitch);
    var u = vec3<i32>(0, 0, 0);
    if (P.thrustOn == 0) {
    } else if (sealed(s)) {
      u = vec3<i32>(idiv(h.x, 16), idiv(h.y, 16), idiv(h.z, 16));
    } else {
      let drive = C[O_gDrive + s];
      let chase = C[O_gChase + s];
      u = vec3<i32>(idiv(drive * h.x, 8192), idiv(drive * h.y, 8192), idiv(drive * h.z, 8192));
      if (chase != 0) {
        let tg = select(-1, sl(S_aimT + r), P.sight > 0);
        if (tg >= 0) {
          let t = u32(tg);
          let dx = wrapD(C[O_x + t], C[O_x + s]);
          let dy = C[O_y + t] - C[O_y + s];
          let dz = wrapD(C[O_z + t], C[O_z + s]);
          let m = i32(iabs(chase));
          let v = unitQ14(dx, dy, dz);
          if (v.w != 0) {
            u += vec3<i32>(idiv(m * v.x, 8192), idiv(m * v.y, 8192), idiv(m * v.z, 8192));
          }
        } else if (P.steerOn != 0) {
          // The body's mean chase (this cell is one of the count, so it is at least 1).
          let bc = S_bC + 4u * r;
          let n = sl(bc + 3u);
          u += vec3<i32>(idiv(sl(bc), n), idiv(sl(bc + 1u), n), idiv(sl(bc + 2u), n));
        } else {
          let px = C[O_x + s]; let py = C[O_y + s]; let pz = C[O_z + s];
          let gx = slope1(scentAt(px + FREACH, py, pz), scentAt(px - FREACH, py, pz));
          let gy = slope1(scentAt(px, py + FREACH, pz), scentAt(px, py - FREACH, pz));
          let gz = slope1(scentAt(px, py, pz + FREACH), scentAt(px, py, pz - FREACH));
          u += vec3<i32>(idiv(chase * gx, 512), idiv(chase * gy, 512), idiv(chase * gz, 512));
        }
      }
      let mag2 = bitcast<u32>(u.x * u.x) + bitcast<u32>(u.y * u.y) + bitcast<u32>(u.z * u.z);
      if (mag2 > 1048576u) {
        let mag = isq(mag2);
        u = vec3<i32>(idiv(u.x * 1024, mag), idiv(u.y * 1024, mag), idiv(u.z * 1024, mag));
      }
    }
    var mag = isqrt32(bitcast<u32>(u.x * u.x) + bitcast<u32>(u.y * u.y) + bitcast<u32>(u.z * u.z));
    if (mag > 1024u) { mag = 1024u; }
    var owe = (bitcast<u32>(P.moveCostQ16) * mag) >> 10u;
    let away = sl(S_bHome + r) - C[O_y + s];
    if ((u.y > 0 && away < -LIFT_DEAD) || (u.y < 0 && away > LIFT_DEAD)) {
      owe += (bitcast<u32>(P.swimCostQ16) * min(iabs(u.y), 1024u)) >> 10u;
    }
    if (owe > 0u) {
      let pay = i32(owe >> 16u) + select(0, 1, (hcid(cid(s), CH_COST) & 0xffffu) < (owe & 0xffffu));
      if (pay > C[O_store + s]) { u = vec3<i32>(0, 0, 0); }
      else if (pay > 0) { C[O_store + s] = C[O_store + s] - pay; myPay = u32(pay); }
    }
    let tp = S_t + 4u * s;
    ss(tp, u.x);
    ss(tp + 1u, u.y);
    ss(tp + 2u, u.z);
    if (u.x != 0 || u.y != 0 || u.z != 0) {
      let bt = S_bT + 4u * r;
      sadd(bt, u.x);
      sadd(bt + 1u, u.y);
      sadd(bt + 2u, u.z);
      smax(bt + 3u, 1);
    }
  }
  wpay[li] = myPay;
  workgroupBarrier();
  for (var off = 32u; off > 0u; off = off >> 1u) {
    if (li < off) { wpay[li] += wpay[li + off]; }
    workgroupBarrier();
  }
  if (li == 0u && wpay[0] != 0u) { sadd(SC_reservoir, i32(wpay[0])); }
}`, 256));

  add(def('cmdShift', 'cells', {}, `${LIVE}
  if (rootOf(s) != s) { return; }
  let bt = S_bT + 4u * s;
  let tx = sl(bt); let ty = sl(bt + 1u); let tz = sl(bt + 2u);
  let sh = shiftFor(tx, ty, tz);
  ss(bt, tx >> sh); ss(bt + 1u, ty >> sh); ss(bt + 2u, tz >> sh);`));

  // ---- mechanicsSubstep (U.a = the substep): IND_LIVE spatial-order mechForces over read-only H + coalesced H_bPos
  add(def('mechForces', 'ind64', A, `let liveN = u32(sl(SC_liveN));
  if (i >= liveN) { return; }
  let pbase = H_bPos + 4u * i;
  let xp = hl(pbase); let yp = hl(pbase + 1u); let zp = hl(pbase + 2u);
  let p = u32(hl(pbase + 3u));
  let cp = cid(p);
  let rp = rootOf(p);
  var acc = vec3<i32>(0, 0, 0);
  // Bond and brace springs (keep m, b0..b3 in registers to fast-skip bonded/braced pairs in the neighbor loop).
  let m = motherOf(p);
  if (m >= 0) {
    let f = springFP(xp, yp, zp, cp, u32(m), DD, P.kBond, U.a);
    if (f.x != 0 || f.y != 0 || f.z != 0) {
      acc += f;
      let fm = S_f + 4u * u32(m);
      sadd(fm, -f.x); sadd(fm + 1u, -f.y); sadd(fm + 2u, -f.z);
    }
  }
  let b0 = brace(0u, p);
  if (b0 >= 0 && cp < cid(u32(b0))) {
    let f = springFP(xp, yp, zp, cp, u32(b0), braceRest(0u, p), P.kBrace, U.a);
    if (f.x != 0 || f.y != 0 || f.z != 0) {
      acc += f;
      let fb = S_f + 4u * u32(b0);
      sadd(fb, -f.x); sadd(fb + 1u, -f.y); sadd(fb + 2u, -f.z);
    }
  }
  let b1 = brace(1u, p);
  if (b1 >= 0 && cp < cid(u32(b1))) {
    let f = springFP(xp, yp, zp, cp, u32(b1), braceRest(1u, p), P.kBrace, U.a);
    if (f.x != 0 || f.y != 0 || f.z != 0) {
      acc += f;
      let fb = S_f + 4u * u32(b1);
      sadd(fb, -f.x); sadd(fb + 1u, -f.y); sadd(fb + 2u, -f.z);
    }
  }
  let b2 = brace(2u, p);
  if (b2 >= 0 && cp < cid(u32(b2))) {
    let f = springFP(xp, yp, zp, cp, u32(b2), braceRest(2u, p), P.kBrace, U.a);
    if (f.x != 0 || f.y != 0 || f.z != 0) {
      acc += f;
      let fb = S_f + 4u * u32(b2);
      sadd(fb, -f.x); sadd(fb + 1u, -f.y); sadd(fb + 2u, -f.z);
    }
  }
  let b3 = brace(3u, p);
  if (b3 >= 0 && cp < cid(u32(b3))) {
    let f = springFP(xp, yp, zp, cp, u32(b3), braceRest(3u, p), P.kBrace, U.a);
    if (f.x != 0 || f.y != 0 || f.z != 0) {
      acc += f;
      let fb = S_f + 4u * u32(b3);
      sadd(fb, -f.x); sadd(fb + 1u, -f.y); sadd(fb + 2u, -f.z);
    }
  }
  // Pair repulsion and inter-body contacts.
  var nAcc = vec3<i32>(0, 0, 0);
  var sAcc = vec3<i32>(0, 0, 0);
  var nCnt = 0;
  var sCnt = 0;
  var isDeep = false;
  var pushLoaded = false;
  var pushP = false;
  var T = vec3<i32>(0, 0, 0);
  // 2x2x2 octant of 2-tile (2048-unit) buckets reachable within DD = 1024 (identical to kernel.ts mechPairs).
  let mbx = bucketX(xp); let mby = bucketY(yp); let mbz = bucketZ(zp);
  let mlx = xp & 2047; let mlz = zp & 2047; let mly = yp - (mby << 11u);
  let oxLo = select(0, -1, mlx < 1024); let oxHi = select(0, 1, mlx > 1024);
  let oyLo = select(0, -1, mly < 1024); let oyHi = select(0, 1, mly > 1024);
  let ozLo = select(0, -1, mlz < 1024); let ozHi = select(0, 1, mlz > 1024);
  let selfH = u32(hl(H_cellHtSlot + p));
  let mxLo = bitcast<u32>(mbx + oxLo) & (CX - 1u);
  let mxW = u32(oxHi - oxLo + 1);
  let mbxu = u32(mbx);
  let pi = i32(p);
  for (var moy = oyLo; moy <= oyHi; moy++) {
    let myy = mby + moy;
    if (myy < 0 || myy >= CYI) { continue; }
    for (var moz = ozLo; moz <= ozHi; moz++) {
      let mrow = (u32(myy) * CZ + (bitcast<u32>(mbz + moz) & (CZ - 1u))) * CX;
      var mmask = occRowMask(mrow, mxLo, mxW);
      while (mmask != 0u) {
        let mbit = countTrailingZeros(mmask);
        mmask &= mmask - 1u;
        let mxx = (mxLo + mbit) & (CX - 1u);
        var mhu = selfH;
        if (moy != 0 || moz != 0 || mxx != mbxu) {
          let mh = htProbe(mrow + mxx);
          if (mh < 0) { continue; }
          mhu = u32(mh);
        }
        let mhb = H_ht + 4u * mhu;
        let mn = u32(hl(mhb + 1u));
        let mi0 = u32(hl(mhb + 2u));
        for (var mi = 0u; mi < mn; mi++) {
          let obase = H_bPos + 4u * (mi0 + mi);
          let dx0 = wrapD(hl(obase), xp);
          let dy0 = hl(obase + 1u) - yp;
          let dz0 = wrapD(hl(obase + 2u), zp);
          if ((abs(dx0) | abs(dy0) | abs(dz0)) >= DD) { continue; }
          let d2 = dx0 * dx0 + dy0 * dy0 + dz0 * dz0;
          if (d2 >= DD * DD) { continue; }
          let oi = hl(obase + 3u);
          if (oi == pi || oi == m || oi == b0 || oi == b1 || oi == b2 || oi == b3) { continue; }
          let o = u32(oi);
          if (C[O_mother + o] == pi) { continue; }
          let co = cid(o);
          let isA = cp < co;
          var dx = dx0; var dy = dy0; var dz = dz0;
          if (!isA) { dx = -dx0; dy = -dy0; dz = -dz0; }
          let ca = select(co, cp, isA); let cb = select(cp, co, isA);
          let dd = isq20(u32(d2));
          let f = applyF(ca, cb, dx, dy, dz, dd, DD, P.kRep, U.a);
          if (isA) { acc += f; } else { acc -= f; }
          if (rootOf(o) != rp) {
            let shallow = d2 >= SHALLOW2;
            if (!shallow) { isDeep = true; }
            if (!pushLoaded) {
              pushLoaded = true;
              let bt = S_bT + 4u * rp;
              pushP = sl(bt + 3u) != 0;
              if (pushP) { T = vec3<i32>(sl(bt), sl(bt + 1u), sl(bt + 2u)); }
            }
            if (pushP) {
              let n = contactN(ca, cb, dx, dy, dz, d2, dd, U.a);
              let q = vec3<i32>(idiv(n.x, 16), idiv(n.y, 16), idiv(n.z, 16));
              let dt = T.x * n.x + T.y * n.y + T.z * n.z;
              if ((isA && dt > 0) || (!isA && dt < 0)) {
                if (isA) { nAcc += q; } else { nAcc -= q; }
                nCnt++;
                if (shallow) { if (isA) { sAcc += q; } else { sAcc -= q; } sCnt++; }
              }
            }
          }
        }
      }
    }
  }
  let fp = S_f + 4u * p;
  if (acc.x != 0 || acc.y != 0 || acc.z != 0) { sadd(fp, acc.x); sadd(fp + 1u, acc.y); sadd(fp + 2u, acc.z); }
  if (isDeep) { ss(fp + 3u, 1); }
  if (nCnt > 0) { let np = S_bN + 4u * rp; sadd(np, nAcc.x); sadd(np + 1u, nAcc.y); sadd(np + 2u, nAcc.z); sadd(np + 3u, nCnt); }
  if (sCnt > 0) { let sp = S_bS + 4u * rp; sadd(sp, sAcc.x); sadd(sp + 1u, sAcc.y); sadd(sp + 2u, sAcc.z); sadd(sp + 3u, sCnt); }`));

  add(def('mechUnits', 'cells', {}, `${LIVE}
  if (rootOf(s) != s) { return; }
  for (var w = 0u; w < 2u; w++) {
    let base = select(S_bN, S_bS, w == 1u) + 4u * s;
    let cnt = sl(base + 3u);
    if (cnt <= 0) { continue; }
    let nx = sl(base); let ny = sl(base + 1u); let nz = sl(base + 2u);
    let o = select(S_bNu, S_bSu, w == 1u) + 4u * s;
    let sh = shiftFor(nx, ny, nz);
    let sx = nx >> sh; let sy = ny >> sh; let sz = nz >> sh;
    let l = isq(nearSq(sx, sy, sz));
    let lim = (bitcast<u32>(min(cnt, 0x200000) * 256) + (1u << sh) - 1u) >> sh;
    if (l == 0 || u32(l) < lim) { ss(o, 0); ss(o + 1u, 0); ss(o + 2u, 0); ss(o + 3u, 1); }
    else { ss(o, idiv(sx * ONE, l)); ss(o + 1u, idiv(sy * ONE, l)); ss(o + 2u, idiv(sz * ONE, l)); ss(o + 3u, 0); }
  }`));

  add(def('mechIntegrate', 'cells', {}, `${LIVE}
  let r = rootOf(s);
  let tp = S_t + 4u * s;
  let tx = sl(tp); let ty = sl(tp + 1u); let tz = sl(tp + 2u);
  var h = vec3<i32>(0, 0, 0);
  let push = sl(S_bT + 4u * r + 3u) != 0;
  if (tx != 0 || ty != 0 || tz != 0) {
    h = vec3<i32>(idiv(tx * P.thrustMax, 1024), idiv(ty * P.thrustMax, 1024), idiv(tz * P.thrustMax, 1024));
    if (push && sl(S_bN + 4u * r + 3u) > 0) {
      let o = S_bNu + 4u * r;
      if (sl(o + 3u) != 0) { h = vec3<i32>(0, 0, 0); }
      else {
        let un = vec3<i32>(sl(o), sl(o + 1u), sl(o + 2u));
        let sdot = idiv(h.x * un.x + h.y * un.y + h.z * un.z, ONE);
        if (sdot > 0) { h -= vec3<i32>(idiv(sdot * un.x, ONE), idiv(sdot * un.y, ONE), idiv(sdot * un.z, ONE)); }
      }
    }
  }
  let ys = C[O_y + s];
  let lf = clampI(((sl(S_bHome + r) - ys) * P.liftK) >> 10u, -P.liftMax, P.liftMax);
  var wall = 0;
  if (ys < RADIUS) { wall = ((RADIUS - ys) * P.kWall) >> 8u; }
  else if (ys > SPANY - RADIUS) { wall = -(((ys - (SPANY - RADIUS)) * P.kWall) >> 8u); }
  let fp = S_f + 4u * s;
  var vx = idiv(C[O_vx + s] * P.keep, 256) + sl(fp) + h.x;
  var vy = idiv(C[O_vy + s] * P.keep, 256) + sl(fp + 1u) + h.y + lf + wall;
  var vz = idiv(C[O_vz + s] * P.keep, 256) + sl(fp + 2u) + h.z;
  for (var k = 0; k < 40; k++) {
    let big = max(iabs(vx), max(iabs(vy), iabs(vz)));
    if (big <= 16384u) { break; }
    vx = idiv(vx, 2); vy = idiv(vy, 2); vz = idiv(vz, 2);
  }
  if (push && sl(S_bS + 4u * r + 3u) > 0 && sl(fp + 3u) == 0 && (vx != 0 || vy != 0 || vz != 0)) {
    let o = S_bSu + 4u * r;
    if (sl(o + 3u) != 0) { vx = 0; vy = 0; vz = 0; }
    else {
      let un = vec3<i32>(sl(o), sl(o + 1u), sl(o + 2u));
      let sdot = idiv(vx * un.x + vy * un.y + vz * un.z, ONE);
      if (sdot > 0) { vx -= idiv(sdot * un.x, ONE); vy -= idiv(sdot * un.y, ONE); vz -= idiv(sdot * un.z, ONE); }
    }
  }
  let s2 = bitcast<u32>(vx * vx) + bitcast<u32>(vy * vy) + bitcast<u32>(vz * vz);
  if (s2 > bitcast<u32>(P.vMax * P.vMax)) {
    var sp = isqrt32(s2);
    if (sp * sp < s2) { sp++; }
    vx = idiv(vx * P.vMax, i32(sp)); vy = idiv(vy * P.vMax, i32(sp)); vz = idiv(vz * P.vMax, i32(sp));
  }
  let ex = C[O_remX + s] + vx;
  let mvx = idiv(ex, 16);
  C[O_remX + s] = ex - mvx * 16;
  let ey = C[O_remY + s] + vy;
  let mvy = idiv(ey, 16);
  C[O_remY + s] = ey - mvy * 16;
  let ez = C[O_remZ + s] + vz;
  let mvz = idiv(ez, 16);
  C[O_remZ + s] = ez - mvz * 16;
  C[O_x + s] = wrapP(C[O_x + s] + mvx);
  C[O_z + s] = wrapP(C[O_z + s] + mvz);
  var ny = ys + mvy;
  if (ny < 0) { ny = 0; if (vy < 0) { vy = 0; } C[O_remY + s] = 0; }
  else if (ny > SPANY) { ny = SPANY; if (vy > 0) { vy = 0; } C[O_remY + s] = 0; }
  C[O_y + s] = ny;
  C[O_vx + s] = vx;
  C[O_vy + s] = vy;
  C[O_vz + s] = vz;`));

  // ---- eat (water on field voxels, then floor on floor tiles)
  add(def('eatClear', 'field', {}, 'ss(S_voxAsk + i, 0); ss(S_voxGot + i, 0);'));
  add(def('eatClearFloor', 'tiles', {}, 'ss(S_tileAsk + i, 0); ss(S_tileGot + i, 0);'));
  for (const w of ['W', 'F'] as const) {
    const water = w === 'W';
    const place = water ? 'fieldIdx(C[O_x + s], C[O_y + s], C[O_z + s])' : 'floorIdx(C[O_x + s], C[O_z + s])';
    const SUMA = water ? 'S_voxAsk' : 'S_tileAsk';
    const SUMG = water ? 'S_voxGot' : 'S_tileGot';
    const food = water ? 'wl(v)' : 'fl(v)';
    const ch = water ? 'CH_EAT_WATER' : 'CH_EAT_FLOOR';
    add(def(`eatAsk${w}`, 'cells', A, `${LIVE}
  var a = 0;
  ${water ? '' : 'if (C[O_y + s] < DD) {'}
    let st = C[O_store + s];
    let room = select(0, P.cap4 - st, P.cap4 > st);
    a = min(room, biteOf(s));
  ${water ? '' : '}'}
  ss(S_ask + s, a);
  if (a > 0) { sadd(${SUMA} + ${place}, a); }`));
    add(def(`eatGot${w}`, 'cells', A, `${LIVE}
  let a = sl(S_ask + s);
  if (a == 0) { ss(S_got + s, 0); return; }
  let v = ${place};
  let f = ${food};
  let A = bitcast<u32>(sl(${SUMA} + v));
  var g = a;
  if (A > f) { g = i32(udiv(u32(a) * f, A)); }
  ss(S_got + s, g);
  sadd(${SUMG} + v, g);`));
    if (water) {
      add(def('eatRemW', 'cells', {}, `${LIVE}
  let a = sl(S_ask + s);
  if (a == 0) { return; }
  let v = fieldIdx(C[O_x + s], C[O_y + s], C[O_z + s]);
  let f = wl(v);
  if (bitcast<u32>(sl(S_voxAsk + v)) <= f) { return; }
  let left = f - bitcast<u32>(sl(S_voxGot + v));
  if (left == 0u) { return; }
  let cs = cid(s);
  let hs = hcid(cs, CH_EAT_WATER);
  let bx0 = (u32(bucketX(C[O_x + s])) >> FBUCK_K) << FBUCK_K;
  let by0 = (u32(bucketY(C[O_y + s])) >> FBUCK_K) << FBUCK_K;
  let bz0 = (u32(bucketZ(C[O_z + s])) >> FBUCK_K) << FBUCK_K;
  let fmask = (1u << FBUCK_N) - 1u;
  var rank = 0u;
  for (var oy = 0u; oy < FBUCK_N; oy++) {
    for (var oz = 0u; oz < FBUCK_N; oz++) {
      let row = ((by0 + oy) * CZ + (bz0 + oz)) * CX + bx0;
      var mask = (bitcast<u32>(hl(H_occBits + (row >> 5u))) >> (row & 31u)) & fmask;
      while (mask != 0u) {
        let ox = countTrailingZeros(mask);
        mask &= mask - 1u;
        let h = htProbe(row + ox);
        if (h < 0) { continue; }
        let hb = H_ht + 4u * u32(h);
        let n = u32(hl(hb + 1u));
        let i0 = u32(hl(hb + 2u));
        for (var k = 0u; k < n; k++) {
          let o = u32(hl(H_bCells + i0 + k));
          if (o == s || sl(S_ask + o) == 0) { continue; }
          let ho = hcid(cid(o), CH_EAT_WATER);
          if (ho < hs || (ho == hs && cid(o) < cs)) { rank++; }
        }
      }
    }
  }
  if (rank < left) { ss(S_got + s, sl(S_got + s) + 1); }`));
    } else {
      add(def('eatRemF', 'cells', {}, `${LIVE}
  let a = sl(S_ask + s);
  if (a == 0) { return; }
  let v = floorIdx(C[O_x + s], C[O_z + s]);
  let f = fl(v);
  if (bitcast<u32>(sl(S_tileAsk + v)) <= f) { return; }
  let left = f - bitcast<u32>(sl(S_tileGot + v));
  if (left == 0u) { return; }
  let cs = cid(s);
  let hs = hcid(cs, ${ch});
  let hb = H_ht + 4u * u32(hl(H_cellHtSlot + s));
  let n = u32(hl(hb + 1u));
  let i0 = u32(hl(hb + 2u));
  var rank = 0u;
  for (var k = 0u; k < n; k++) {
    let obase = H_bPos + 4u * (i0 + k);
    let o = u32(hl(obase + 3u));
    if (o == s || floorIdx(hl(obase), hl(obase + 2u)) != v || sl(S_ask + o) == 0) { continue; }
    let ho = hcid(cid(o), ${ch});
    if (ho < hs || (ho == hs && cid(o) < cs)) { rank++; }
  }
  if (rank < left) { ss(S_got + s, sl(S_got + s) + 1); }`));
    }
    add(def(`eatApply${w}`, 'cells', water ? { atomicWater: true } : { atomicFloor: true }, `${LIVE}
  let g = sl(S_got + s);
  if (g == 0) { return; }
  ${water ? 'wsub' : 'fsub'}(${place}, u32(g));
  C[O_store + s] = C[O_store + s] + g;`));
  }

  // ---- upkeep (IND_LIVE spatial-order + read-only H + early exit when held == 15u + workgroup-reduced reservoir payment)
  add(def('upkeep', 'ind64Wg', A, /* wgsl */ `
var<workgroup> wpay: array<u32, 64>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(local_invocation_index) li: u32) {
  let k = gid.x;
  let liveN = u32(sl(SC_liveN));
  var myPay = 0u;
  if (k < liveN) {
    let pbase = H_bPos + 4u * k;
    let xs = hl(pbase); let ys = hl(pbase + 1u); let zs = hl(pbase + 2u);
    let s = u32(hl(pbase + 3u));
    let r = rootOf(s);
    var exposed = 4;
    if (sl(S_bSize + r) != 1) {
      let gx = C[O_gx + s]; let gy = C[O_gy + s];
      var held = 0u;
      // Check own bucket first via cached H_cellHtSlot: interior cells hit held == 15u without scanning 26 neighbors.
      let shb = H_ht + 4u * u32(hl(H_cellHtSlot + s));
      let sn = u32(hl(shb + 1u));
      let si0 = u32(hl(shb + 2u));
      for (var si = 0u; si < sn; si++) {
        let o = u32(hl(H_bCells + si0 + si));
        if (o == s || rootOf(o) != r) { continue; }
        let dx = C[O_gx + o] - gx; let dy = C[O_gy + o] - gy;
        if (dy == 0 && dx == 1) { held |= 1u; }
        else if (dx == 0 && dy == 1) { held |= 2u; }
        else if (dy == 0 && dx == -1) { held |= 4u; }
        else if (dx == 0 && dy == -1) { held |= 8u; }
        if (held == 15u) { break; }
      }
      if (held != 15u) {
        let ubx = bucketX(xs); let uby = bucketY(ys); let ubz = bucketZ(zs);
        let ubxu = u32(ubx);
        let uxLo = bitcast<u32>(ubx - 1) & (CX - 1u);
        for (var uoy = -1; uoy <= 1; uoy++) {
          let uyy = uby + uoy;
          if (uyy < 0 || uyy >= CYI) { continue; }
          for (var uoz = -1; uoz <= 1; uoz++) {
            let urow = (u32(uyy) * CZ + (bitcast<u32>(ubz + uoz) & (CZ - 1u))) * CX;
            var umask = occRowMask(urow, uxLo, 3u);
            while (umask != 0u) {
              let ubit = countTrailingZeros(umask);
              umask &= umask - 1u;
              let uxx = (uxLo + ubit) & (CX - 1u);
              if (uoy == 0 && uoz == 0 && uxx == ubxu) { continue; }
              let uh = htProbe(urow + uxx);
              if (uh < 0) { continue; }
              let uhb = H_ht + 4u * u32(uh);
              let un = u32(hl(uhb + 1u));
              let ui0 = u32(hl(uhb + 2u));
              for (var ui = 0u; ui < un; ui++) {
                let o = u32(hl(H_bCells + ui0 + ui));
                if (o == s || rootOf(o) != r) { continue; }
                let dx = C[O_gx + o] - gx; let dy = C[O_gy + o] - gy;
                if (dy == 0 && dx == 1) { held |= 1u; }
                else if (dx == 0 && dy == 1) { held |= 2u; }
                else if (dy == 0 && dx == -1) { held |= 4u; }
                else if (dx == 0 && dy == -1) { held |= 8u; }
                if (held == 15u) { break; }
              }
              if (held == 15u) { break; }
            }
            if (held == 15u) { break; }
          }
          if (held == 15u) { break; }
        }
      }
      exposed = 4 - i32(countOneBits(held));
    }
    if (P.wearShelter != 0) { ss(S_expo + s, exposed); }
    var side = P.leakSideQ16;
    if (P.kinds != 0 && C[O_kind + s] == 1) { side = P.shellSideQ16; }
    let cost = bitcast<u32>(exposed * side + P.leakCellQ16);
    var pay = i32(cost >> 16u) + select(0, 1, (hcid(cid(s), CH_UPKEEP) & 0xffffu) < (cost & 0xffffu));
    let st = C[O_store + s];
    if (pay > st) { pay = st; }
    C[O_store + s] = st - pay;
    myPay = u32(pay);
  }
  wpay[li] = myPay;
  workgroupBarrier();
  for (var off = 32u; off > 0u; off = off >> 1u) {
    if (li < off) { wpay[li] += wpay[li + off]; }
    workgroupBarrier();
  }
  if (li == 0u && wpay[0] != 0u) { sadd(SC_reservoir, i32(wpay[0])); }
}`, 256));

  // ---- touch (HUNT; read-only H + coalesced H_bPos)
  add(def('touchSel', 'cells', {}, `${LIVE}
  let a = s;
  var sel = array<i32, 4>(-1, -1, -1, -1);
  var selH = array<u32, 4>(0u, 0u, 0u, 0u);
  if (!sealed(a)) {
    let ra = rootOf(a);
    let xa = C[O_x + a]; let ya = C[O_y + a]; let za = C[O_z + a];
    let ca = cid(a);
    ${around(1, 'xa', 'ya', 'za', `
          if (o == a) { continue; }
          let d2 = nearSq(wrapD(ox, xa), oy - ya, wrapD(oz, za));
          if (d2 > TOUCH_R2) { continue; }
          if (rootOf(o) == ra || sealed(o)) { continue; }
          let co = cid(o);
          let h = pairHash(seed_(), step_(), bitcast<u32>(ca), bitcast<u32>(co), CH_TOUCH);
          var k = 4;
          for (var it = 0; it < 4; it++) {
            if (k == 0) { break; }
            let q = sel[k - 1];
            if (q >= 0 && (selH[k - 1] < h || (selH[k - 1] == h && cid(u32(q)) < co))) { break; }
            k--;
          }
          if (k == 4) { continue; }
          for (var j = 3; j > k; j--) { sel[j] = sel[j - 1]; selH[j] = selH[j - 1]; }
          sel[k] = i32(o);
          selH[k] = h;`, 'a', undefined, { checkAlive: false, usePos: true })}
  }
  for (var k = 0u; k < 4u; k++) { ss(S_sel + 4u * a + k, sel[k]); }`));
  add(def('touchTakers', 'cells', {}, `${LIVE}
  var tk = 0;
  for (var k = 0u; k < 4u; k++) {
    let x = sl(S_sel + 4u * s + k);
    if (x >= 0 && inSel(u32(x), s) && actsOn(u32(x), s)) { tk++; }
  }
  ss(S_takers + s, tk);
  ss(S_snap + s, C[O_store + s]);`));
  add(def('touchMove', 'cells', {}, `${LIVE}
  var gain = 0;
  for (var k = 0u; k < 4u; k++) {
    let y = sl(S_sel + 4u * s + k);
    if (y < 0 || !inSel(u32(y), s) || !actsOn(s, u32(y))) { continue; }
    gain += min(P.drain, i32(udiv(u32(sl(S_snap + u32(y))), u32(sl(S_takers + u32(y))))));
  }
  let tk = sl(S_takers + s);
  var lose = 0;
  if (tk > 0) { lose = min(P.drain, i32(udiv(u32(sl(S_snap + s)), u32(tk)))) * tk; }
  C[O_store + s] = sl(S_snap + s) - lose + gain;`));

  // ---- flow (flowSnap deleted; C[O_store] read directly during count/move; flowApply resets nOut & dStore)
  const FLOW_HEAD = `${LIVE}
  let m = motherOf(s);
  if (m < 0) { return; }
  let mu = u32(m);
  let sa = C[O_store + s];
  let sb = C[O_store + mu];
  if (sa == sb) { return; }
  let diff = select(bitcast<u32>(sb - sa), bitcast<u32>(sa - sb), sa > sb);
  var amount = (diff * u32(P.flowQ10)) >> 10u;
  if (amount == 0u) { return; }
  var donor = mu;
  if (sa > sb) { donor = s; }`;
  add(def('flowCount', 'cells', A, `${FLOW_HEAD}
  sadd(S_nOut + donor, 1);`));
  add(def('flowMove', 'cells', A, `${FLOW_HEAD}
  let budget = udiv(bitcast<u32>(C[O_store + donor]), bitcast<u32>(sl(S_nOut + donor)));
  if (amount > budget) { amount = budget; }
  let am = i32(amount);
  if (sa > sb) { sadd(S_dStore + s, -am); sadd(S_dStore + mu, am); }
  else { sadd(S_dStore + mu, -am); sadd(S_dStore + s, am); }`));
  add(def('flowApply', 'cells', {}, `if (alive(i)) {
    let ds = sl(S_dStore + i);
    if (ds != 0) { C[O_store + i] = C[O_store + i] + ds; }
  }
  ss(S_nOut + i, 0);
  ss(S_dStore + i, 0);`));

  // ---- die (fused dieApply + dirty-body compaction + single-WG dieLabelFast + indirect 8-hop SV fallback)
  add(def('dieFlag', 'cells', {}, `ss(S_backMode + i, I32_MAX);
  ss(S_dirtyBody + i, 0);
  ss(S_dying + i, 0);
  if (i == 0u) { ss(SC_dirtyN, 0); }
  let s = i;
  if (!alive(s)) { return; }
  let wq = bitcast<u32>(P.wearQ32);
  var lim = wq;
  if (P.wearShelter != 0) { lim = wearThreshold(wq, u32(P.wearShelter), u32(sl(S_expo + s))); }
  let wore = wq > 0u && hcid(cid(s), CH_WEAR) < lim;
  let starve = C[O_store + s] < P.minStore;
  if (wore || starve) { ss(S_dying + s, 1); }`));

  add(def('dieBack', 'cells', A, `${LIVE}
  if (sl(S_dying + s) == 0) { return; }
  smax(S_dirtyBody + rootOf(s), 1);
  let m = motherOf(s);
  if (m >= 0 && sl(S_dying + u32(m)) == 0) { smin(S_backMode + u32(m), C[O_made + s] + 1); }`));

  add(def('dieApply', 'cells', { atomicS: true, atomicWater: true }, `${LIVE}
  if (sl(S_dying + s) != 0) {
    wadd(fieldIdx(C[O_x + s], C[O_y + s], C[O_z + s]), bitcast<u32>(C[O_store + s]));
    for (var f = 0u; f < NFIELDS; f++) { C[f * CAP + s] = 0; }
    return;
  }
  let bm = sl(S_backMode + s);
  if (bm != I32_MAX) { C[O_mode + s] = bm - 1; }
  let m = motherOf(s);
  if (m >= 0 && sl(S_dying + u32(m)) != 0) { C[O_mother + s] = -1; }
  for (var k = 0u; k < 4u; k++) {
    let p = brace(k, s);
    if (p >= 0 && sl(S_dying + u32(p)) != 0) { C[O_brace0 + k * CAP + s] = -1; C[O_braceRest0 + k * CAP + s] = 0; }
  }
  let r = rootOf(s);
  if (sl(S_dirtyBody + r) != 0) {
    ss(S_prevRoot + s, C[O_root + s]);
    let idx = u32(sadd(SC_dirtyN, 1));
    ss(S_dirtyList + idx, i32(s));
    ss(S_rootOf + s, i32(idx));
    ss(S_lab + s, i32(s));
    ss(S_minCid + s, I32_MAX);
  }`));

  add(def('dieLabelPrep', 'one', I, `let M = u32(sl(SC_dirtyN));
  ss(SC_svChanged, 0);
  if (M == 0u) {
    setInd(IND_DIE_FAST, 0u);
    setInd(IND_SV_HOOK, 0u);
    setInd(IND_SV_FIN, 0u);
  } else if (M <= 1024u) {
    setInd(IND_DIE_FAST, 1u);
    setInd(IND_SV_HOOK, 0u);
    setInd(IND_SV_FIN, 0u);
  } else {
    let g = (M + 63u) / 64u;
    setInd(IND_DIE_FAST, 0u);
    setInd(IND_SV_HOOK, g);
    setInd(IND_SV_FIN, g);
  }`));

  add(def('dieLabelFast', 'wg256', {}, /* wgsl */ `
var<workgroup> w_par: array<atomic<u32>, 1024>;
var<workgroup> w_minCid: array<atomic<i32>, 1024>;
var<workgroup> w_rootSlot: array<u32, 1024>;
var<workgroup> w_changed_a: atomic<u32>;
var<workgroup> w_done: u32;
@compute @workgroup_size(256)
fn main(@builtin(local_invocation_index) li: u32) {
  let M = u32(sl(SC_dirtyN));
  var mySlot = array<u32, 4>(0u, 0u, 0u, 0u);
  var myCid = array<i32, 4>(0, 0, 0, 0);
  var myNbr = array<array<i32, 5>, 4>();
  for (var j = 0u; j < 4u; j++) {
    let idx = li + j * 256u;
    if (idx < M) {
      let s = u32(sl(S_dirtyList + idx));
      mySlot[j] = s;
      myCid[j] = cid(s);
      for (var e = 0u; e < 5u; e++) {
        var v = motherOf(s);
        if (e > 0u) { v = brace(e - 1u, s); }
        if (v >= 0) { myNbr[j][e] = sl(S_rootOf + u32(v)); } else { myNbr[j][e] = -1; }
      }
      atomicStore(&w_par[idx], idx);
      atomicStore(&w_minCid[idx], I32_MAX);
    }
  }
  workgroupBarrier();
  for (var round = 0u; round < 24u; round++) {
    if (li == 0u) { atomicStore(&w_changed_a, 0u); }
    workgroupBarrier();
    for (var j = 0u; j < 4u; j++) {
      let idx = li + j * 256u;
      if (idx >= M) { continue; }
      var u = atomicLoad(&w_par[idx]);
      var gu = atomicLoad(&w_par[u]);
      if (gu < u) { atomicMin(&w_par[idx], gu); atomicStore(&w_changed_a, 1u); }
      for (var e = 0u; e < 5u; e++) {
        let v = myNbr[j][e];
        if (v < 0) { continue; }
        let vu = u32(v);
        let fv = atomicLoad(&w_par[vu]);
        let gv = atomicLoad(&w_par[fv]);
        if (gv != gu) {
          atomicStore(&w_changed_a, 1u);
          let lo = min(gu, gv);
          let hi = max(gu, gv);
          atomicMin(&w_par[hi], lo);
          if (lo < u) { atomicMin(&w_par[idx], lo); }
          if (lo < fv) { atomicMin(&w_par[vu], lo); }
          gu = lo;
        } else if (gv != fv) {
          atomicStore(&w_changed_a, 1u);
          atomicMin(&w_par[vu], gv);
        }
      }
    }
    workgroupBarrier();
    for (var j = 0u; j < 4u; j++) {
      let idx = li + j * 256u;
      if (idx >= M) { continue; }
      let p = atomicLoad(&w_par[idx]);
      let gp = atomicLoad(&w_par[p]);
      if (gp < p) { atomicMin(&w_par[idx], gp); atomicStore(&w_changed_a, 1u); }
    }
    workgroupBarrier();
    if (li == 0u) { w_done = select(0u, 1u, atomicLoad(&w_changed_a) == 0u); }
    if (workgroupUniformLoad(&w_done) != 0u) { break; }
  }
  for (var j = 0u; j < 4u; j++) {
    let idx = li + j * 256u;
    if (idx >= M) { continue; }
    let lbl = atomicLoad(&w_par[idx]);
    atomicMin(&w_minCid[lbl], myCid[j]);
  }
  workgroupBarrier();
  for (var j = 0u; j < 4u; j++) {
    let idx = li + j * 256u;
    if (idx >= M) { continue; }
    let lbl = atomicLoad(&w_par[idx]);
    if (myCid[j] == atomicLoad(&w_minCid[lbl])) { w_rootSlot[lbl] = mySlot[j]; }
  }
  workgroupBarrier();
  for (var j = 0u; j < 4u; j++) {
    let idx = li + j * 256u;
    if (idx >= M) { continue; }
    let lbl = atomicLoad(&w_par[idx]);
    let root = w_rootSlot[lbl];
    let s = mySlot[j];
    C[O_root + s] = i32(root);
    if (root == s && sl(S_prevRoot + s) != i32(s)) { C[O_mode + s] = 0; }
  }
}`, 12296));

  // ---- divide (IND_LIVE divFirst/divCand + viable-list divRival + 2-pass divFree + hybrid sort + WG-parallel braceReq)
  add(def('divInit', 'cells', {}, `ss(S_firstDc + i, I32_MAX); ss(S_firstD + i, -1); ss(S_viable + i, 0);
  if (i == 0u) { ss(SC_viableN, 0); ss(SC_winners, 0); ss(SC_requests, 0); ss(SC_reqPartners, 0); ss(SC_freeCount, 0); ss(SC_placed, 0); }`));
  add(def('divFirst', 'ind64', A, `let liveN = u32(sl(SC_liveN));
  if (i >= liveN) { return; }
  let s = u32(hl(H_bCells + i));
  if (!alive(s)) { return; }
  let m = motherOf(s);
  if (m >= 0) { smin(S_firstDc + u32(m), cid(s)); }`));
  add(def('divFirstSet', 'ind64', {}, `let liveN = u32(sl(SC_liveN));
  if (i >= liveN) { return; }
  let s = u32(hl(H_bCells + i));
  if (!alive(s)) { return; }
  let m = motherOf(s);
  if (m >= 0 && cid(s) == sl(S_firstDc + u32(m))) { ss(S_firstD + u32(m), i32(s)); }`));
  add(def('divCand', 'ind64', A, `let liveN = u32(sl(SC_liveN));
  if (i >= liveN) { return; }
  let pbase = H_bPos + 4u * i;
  let xs = hl(pbase); let ys = hl(pbase + 1u); let zs = hl(pbase + 2u);
  let s = u32(hl(pbase + 3u));
  if (!alive(s)) { return; }
  if (C[O_store + s] < 2 * P.birthStore) { return; }
  let entry = planAt(s, C[O_mode + s]);
  let act = entry & 15;
  if (act >= 8) { return; }
  let orient = C[O_orient + s];
  let dir = (orient + (act & 3)) & 3;
  let tgx = C[O_gx + s] + latDX(dir);
  let tgy = C[O_gy + s] + latDY(dir);
  let r = rootOf(s);
  var held = false;
  ${around(1, 'xs', 'ys', 'zs', `
          if (o != s && rootOf(o) == r && C[O_gx + o] == tgx && C[O_gy + o] == tgy) { held = true; }`, 'h', 'held', { checkAlive: true })}
  if (held) {
    if (act < 4) { C[O_mode + s] = (entry >> 8u) & 15; }
    return;
  }
  var fr = vec4<i32>(0, 0, 0, 0);
  var dr = orient;
  let m = motherOf(s);
  let fd = sl(S_firstD + s);
  if (m >= 0) { fr = unitTo(u32(m), s); }
  else if (fd >= 0) { fr = unitTo(s, u32(fd)); dr = C[O_orient + u32(fd)]; }
  let yaw = C[O_yaw + s];
  if (fr.w == 0) {
    dr = orient;
    let hv = heading(yaw, C[O_pitch + s]);
    fr = vec4<i32>(hv, 0);
  }
  var u = fr.xyz;
  let turns = (dir - dr) & 3;
  if (turns == 1 || turns == 3) {
    let h2 = bitcast<u32>(u.x * u.x) + bitcast<u32>(u.z * u.z);
    let hlen = isq(h2);
    var rx: i32; var rz: i32;
    if (hlen == 0) { rx = cos10(yaw + 256); rz = sin10(yaw + 256); }
    else if (hlen < ${R3_SHORT}) {
      let hl64 = isq(h2 << 12u);
      rx = idiv(((-u.z) << 6u) * ONE, hl64); rz = idiv((u.x << 6u) * ONE, hl64);
    } else { rx = idiv((-u.z) * ONE, hlen); rz = idiv(u.x * ONE, hlen); }
    if (turns == 1) { u = vec3<i32>(rx, 0, rz); } else { u = vec3<i32>(-rx, 0, -rz); }
  } else if (turns == 2) { u = -u; }
  let sx = wrapP(xs + idiv(u.x, 16));
  let sy = clampI(ys + idiv(u.y, 16), 0, SPANY);
  let sz = wrapP(zs + idiv(u.z, 16));
  var blocked = false;
  ${around(1, 'xs', 'ys', 'zs', `
          if (nearSq(wrapD(ox, sx), oy - sy, wrapD(oz, sz)) < SENSE2 && C[O_alive + o] != 0) { blocked = true; }`, 'k', 'blocked', { checkAlive: false, usePos: true })}
  if (blocked) { return; }
  ss(S_viable + s, 1);
  ss(S_spotX + s, sx); ss(S_spotY + s, sy); ss(S_spotZ + s, sz);
  ss(S_prio + s, bitcast<i32>(hcid(cid(s), CH_ORDER)));
  ss(S_dirD + s, dir);
  let vi = u32(sadd(SC_viableN, 1));
  ss(S_viableList + vi, i32(s));`));

  add(def('divRivalPrep', 'one', I, `let vn = u32(sl(SC_viableN));
  setInd(IND_DIV_RIVAL, (vn + 63u) / 64u);`));

  add(def('divRival', 'ind64Wg', A, /* wgsl */ `
var<workgroup> w_vn: u32;
var<workgroup> w_s: array<u32, 64>;
var<workgroup> w_x: array<i32, 64>;
var<workgroup> w_y: array<i32, 64>;
var<workgroup> w_z: array<i32, 64>;
var<workgroup> w_p: array<u32, 64>;
var<workgroup> w_c: array<i32, 64>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(local_invocation_index) li: u32) {
  if (li == 0u) { w_vn = u32(sl(SC_viableN)); }
  let vn = workgroupUniformLoad(&w_vn);
  let i = gid.x;
  let myActive = i < vn;
  var s = 0u; var ps = 0u; var cs = 0; var sx = 0; var sy = 0; var sz = 0;
  if (myActive) {
    s = u32(sl(S_viableList + i));
    ps = bitcast<u32>(sl(S_prio + s));
    cs = cid(s);
    sx = sl(S_spotX + s); sy = sl(S_spotY + s); sz = sl(S_spotZ + s);
  }
  var lose = false;
  if (vn <= 1024u) {
    for (var base = 0u; base < vn; base += 64u) {
      let tIdx = base + li;
      if (tIdx < vn) {
        let ts = u32(sl(S_viableList + tIdx));
        w_s[li] = ts;
        w_x[li] = sl(S_spotX + ts);
        w_y[li] = sl(S_spotY + ts);
        w_z[li] = sl(S_spotZ + ts);
        w_p[li] = bitcast<u32>(sl(S_prio + ts));
        w_c[li] = cid(ts);
      }
      workgroupBarrier();
      if (myActive && !lose) {
        let lim = min(64u, vn - base);
        for (var j = 0u; j < lim; j++) {
          let o = w_s[j];
          if (o == s) { continue; }
          let po = w_p[j];
          if (!(po < ps || (po == ps && w_c[j] < cs))) { continue; }
          if (nearSq(wrapD(w_x[j], sx), w_y[j] - sy, wrapD(w_z[j], sz)) < SENSE2) { lose = true; break; }
        }
      }
      workgroupBarrier();
    }
  } else if (myActive) {
    ${around(2, 'C[O_x + s]', 'C[O_y + s]', 'C[O_z + s]', `
          if (o == s || sl(S_viable + o) == 0) { continue; }
          let po = bitcast<u32>(sl(S_prio + o));
          if (!(po < ps || (po == ps && cid(o) < cs))) { continue; }
          if (nearSq(wrapD(sl(S_spotX + o), sx), sl(S_spotY + o) - sy, wrapD(sl(S_spotZ + o), sz)) < SENSE2) { lose = true; }`, 'r', 'lose', { checkAlive: true })}
  }
  if (myActive && !lose) {
    let at = sadd(SC_winners, 1);
    ss(S_winList + u32(at), i32(s));
  }
}`, 1540));

  add(def('divPrep', 'one', I, `let W = u32(sl(SC_winners));
  setInd(IND_DIV_FREE, select(0u, G_CAP, W > 0u));`));

  add(def('divFree1', 'capBlocks', {}, /* wgsl */ `
var<workgroup> wsum: array<u32, 256>;
@compute @workgroup_size(256)
fn main(@builtin(local_invocation_index) li: u32, @builtin(workgroup_id) wid: vec3<u32>) {
  let wg = wid.x;
  let base = wg * 512u;
  let i0 = base + 2u * li;
  let i1 = i0 + 1u;
  var c = 0u;
  if (i0 < CAP && C[O_alive + i0] == 0) { c += 1u; }
  if (i1 < CAP && C[O_alive + i1] == 0) { c += 1u; }
  wsum[li] = c;
  workgroupBarrier();
  for (var off = 128u; off > 0u; off = off >> 1u) {
    if (li < off) { wsum[li] += wsum[li + off]; }
    workgroupBarrier();
  }
  if (li == 0u) { ss(S_wgSums + wg, i32(wsum[0])); }
}`, 1024));

  // Fused divFree2 + divPlace + divEnd: computes placed = min(W, F, room), advances SC_nextCid, and sets IND_B args.
  add(def('divFree2', 'wg256', I, /* wgsl */ `
var<workgroup> wsum: array<u32, 256>;
@compute @workgroup_size(256)
fn main(@builtin(local_invocation_index) li: u32) {
  let W = u32(sl(SC_winners));
  let c = select(0u, u32(sl(S_wgSums + li)), W > 0u && li < G_CAP);
  wsum[li] = c;
  workgroupBarrier();
  for (var off = 1u; off < 256u; off = off << 1u) {
    var v = 0u;
    if (li >= off) { v = wsum[li - off]; }
    workgroupBarrier();
    wsum[li] = wsum[li] + v;
    workgroupBarrier();
  }
  if (li < G_CAP) { ss(S_wgOffs + li, i32(wsum[li] - c)); }
  if (li == 255u) {
    let F = wsum[255];
    let nc = bitcast<u32>(sl(SC_nextCid));
    var n = min(W, F);
    let room = CID_MAX + 1u - nc;
    if (n > room) { n = room; }
    ss(SC_freeCount, i32(F));
    ss(SC_placed, i32(n));
    ss(SC_firstNew, bitcast<i32>(nc));
    ss(SC_nextCid, bitcast<i32>(nc + n));
    let any = n > 0u;
    let fast = any && W <= 1024u;
    let radix = any && W > 1024u;
    setInd(IND_DIV_FREE_SCAT, select(0u, G_CAP, any));
    setInd(IND_DIV_SORT_FAST, select(0u, 1u, fast));
    setInd(IND_DIV_RADIX_WG, select(0u, (W + 511u) / 512u, radix));
    setInd(IND_DIV_RADIX_SCAN, select(0u, 1u, radix));
    setInd(IND_DIV_PLACED, select(0u, (n + 63u) / 64u, any));
    setInd2D(IND_BRACE_REQ, select(0u, n, any));
  }
}`, 1024));

  add(def('divFreeScatter', 'capBlocks', {}, /* wgsl */ `
var<workgroup> wsum: array<u32, 256>;
@compute @workgroup_size(256)
fn main(@builtin(local_invocation_index) li: u32, @builtin(workgroup_id) wid: vec3<u32>) {
  let wg = wid.x;
  let base = wg * 512u;
  let i0 = base + 2u * li;
  let i1 = i0 + 1u;
  let f0 = select(0u, 1u, i0 < CAP && C[O_alive + i0] == 0);
  let f1 = select(0u, 1u, i1 < CAP && C[O_alive + i1] == 0);
  let tot = f0 + f1;
  wsum[li] = tot;
  workgroupBarrier();
  for (var off = 1u; off < 256u; off = off << 1u) {
    var v = 0u;
    if (li >= off) { v = wsum[li - off]; }
    workgroupBarrier();
    wsum[li] = wsum[li] + v;
    workgroupBarrier();
  }
  let n = u32(sl(SC_placed));
  let pos = u32(sl(S_wgOffs + wg)) + (wsum[li] - tot);
  if (f0 != 0u && pos < n) { ss(S_freeList + pos, i32(i0)); }
  if (f1 != 0u && pos + f0 < n) { ss(S_freeList + pos + f0, i32(i1)); }
}`, 1024));

  // Single-WG shared-memory bitonic sort for W <= 1024 winners by ascending cid.
  add(def('divSortFast', 'wg256', {}, /* wgsl */ `
var<workgroup> w_key: array<u32, 1024>;
var<workgroup> w_val: array<u32, 1024>;
@compute @workgroup_size(256)
fn main(@builtin(local_invocation_index) li: u32) {
  let W = u32(sl(SC_winners));
  for (var j = 0u; j < 4u; j++) {
    let idx = li + j * 256u;
    if (idx < W) {
      let s = u32(sl(S_winList + idx));
      w_key[idx] = u32(cid(s));
      w_val[idx] = s;
    } else {
      w_key[idx] = 0xffffffffu;
      w_val[idx] = 0u;
    }
  }
  workgroupBarrier();
  for (var k = 2u; k <= 1024u; k = k << 1u) {
    for (var j = k >> 1u; j > 0u; j = j >> 1u) {
      for (var p = 0u; p < 2u; p++) {
        let tid = li + p * 256u;
        let lo = tid & (j - 1u);
        let hi = (tid - lo) << 1u;
        let a = hi + lo;
        let b = a + j;
        let asc = (a & k) == 0u;
        let ka = w_key[a];
        let kb = w_key[b];
        if ((asc && ka > kb) || (!asc && ka < kb)) {
          w_key[a] = kb; w_key[b] = ka;
          let va = w_val[a]; w_val[a] = w_val[b]; w_val[b] = va;
        }
      }
      workgroupBarrier();
    }
  }
  for (var j = 0u; j < 4u; j++) {
    let idx = li + j * 256u;
    if (idx < W) { ss(S_winValsA + idx, i32(w_val[idx])); }
  }
}`, 8192));

  // 4-pass 8-bit LSD radix sort fallback for W > 1024 (U.a = bit shift 0, 8, 16, 24).
  add(def('radixHist', 'ind256', {}, /* wgsl */ `
var<workgroup> hist: array<atomic<u32>, 256>;
@compute @workgroup_size(256)
fn main(@builtin(local_invocation_index) li: u32, @builtin(workgroup_id) wid: vec3<u32>) {
  let wg = wid.x;
  let W = u32(sl(SC_winners));
  let shift = U.a;
  let srcKey = select(S_winKeysB, S_winKeysA, shift == 16u);
  atomicStore(&hist[li], 0u);
  workgroupBarrier();
  let base = wg * 512u;
  for (var p = 0u; p < 2u; p++) {
    let idx = base + li + p * 256u;
    if (idx < W) {
      var k = 0u;
      if (shift == 0u) { k = u32(cid(u32(sl(S_winList + idx)))); }
      else { k = bitcast<u32>(sl(srcKey + idx)); }
      atomicAdd(&hist[(k >> shift) & 255u], 1u);
    }
  }
  workgroupBarrier();
  ss(S_radixHist + li * 256u + wg, i32(atomicLoad(&hist[li])));
}`, 1024));

  add(def('radixScan', 'wg256', {}, /* wgsl */ `
var<workgroup> wsum: array<u32, 256>;
@compute @workgroup_size(256)
fn main(@builtin(local_invocation_index) d: u32) {
  let W = u32(sl(SC_winners));
  let G = (W + 511u) / 512u;
  var tot = 0u;
  for (var g = 0u; g < G; g++) { tot += u32(sl(S_radixHist + d * 256u + g)); }
  wsum[d] = tot;
  workgroupBarrier();
  for (var off = 1u; off < 256u; off = off << 1u) {
    var v = 0u;
    if (d >= off) { v = wsum[d - off]; }
    workgroupBarrier();
    wsum[d] = wsum[d] + v;
    workgroupBarrier();
  }
  var run = wsum[d] - tot;
  for (var g = 0u; g < G; g++) {
    let c = u32(sl(S_radixHist + d * 256u + g));
    ss(S_radixHist + d * 256u + g, i32(run));
    run += c;
  }
}`, 1024));

  add(def('radixScatter', 'ind256', {}, /* wgsl */ `
var<workgroup> w_k0: array<u32, 512>;
var<workgroup> w_v0: array<u32, 512>;
var<workgroup> w_k1: array<u32, 512>;
var<workgroup> w_v1: array<u32, 512>;
var<workgroup> w_scan: array<vec4<u32>, 256>;
var<workgroup> w_base: array<u32, 256>;
var<workgroup> w_first: array<u32, 256>;
@compute @workgroup_size(256)
fn main(@builtin(local_invocation_index) li: u32, @builtin(workgroup_id) wid: vec3<u32>) {
  let wg = wid.x;
  let W = u32(sl(SC_winners));
  let shift = U.a;
  let base = wg * 512u;
  let nLocal = select(0u, min(512u, W - base), base < W);
  let srcKey = select(S_winKeysB, S_winKeysA, shift == 16u);
  let srcVal = select(S_winValsB, S_winValsA, shift == 16u);
  let toB = (shift == 0u || shift == 16u);
  let dstKey = select(S_winKeysA, S_winKeysB, toB);
  let dstVal = select(S_winValsA, S_winValsB, toB);
  for (var p = 0u; p < 2u; p++) {
    let loc = li + p * 256u;
    if (loc < nLocal) {
      let idx = base + loc;
      if (shift == 0u) {
        let s = u32(sl(S_winList + idx));
        w_k0[loc] = u32(cid(s));
        w_v0[loc] = s;
      } else {
        w_k0[loc] = bitcast<u32>(sl(srcKey + idx));
        w_v0[loc] = u32(sl(srcVal + idx));
      }
    }
  }
  workgroupBarrier();
  for (var rp = 0u; rp < 4u; rp++) {
    let sh = shift + rp * 2u;
    let a = 2u * li;
    let b = a + 1u;
    var ka = 0u; var va = 0u; var da = 0u;
    var kb = 0u; var vb = 0u; var db = 0u;
    var cnt = vec4<u32>(0u, 0u, 0u, 0u);
    let from0 = (rp & 1u) == 0u;
    if (a < nLocal) {
      if (from0) { ka = w_k0[a]; va = w_v0[a]; } else { ka = w_k1[a]; va = w_v1[a]; }
      da = (ka >> sh) & 3u;
      if (da == 0u) { cnt.x += 1u; } else if (da == 1u) { cnt.y += 1u; } else if (da == 2u) { cnt.z += 1u; } else { cnt.w += 1u; }
    }
    if (b < nLocal) {
      if (from0) { kb = w_k0[b]; vb = w_v0[b]; } else { kb = w_k1[b]; vb = w_v1[b]; }
      db = (kb >> sh) & 3u;
      if (db == 0u) { cnt.x += 1u; } else if (db == 1u) { cnt.y += 1u; } else if (db == 2u) { cnt.z += 1u; } else { cnt.w += 1u; }
    }
    w_scan[li] = cnt;
    workgroupBarrier();
    for (var off = 1u; off < 256u; off = off << 1u) {
      var v = vec4<u32>(0u, 0u, 0u, 0u);
      if (li >= off) { v = w_scan[li - off]; }
      workgroupBarrier();
      w_scan[li] = w_scan[li] + v;
      workgroupBarrier();
    }
    let tot = w_scan[255];
    var pref = w_scan[li] - cnt;
    let b1 = tot.x;
    let b2 = b1 + tot.y;
    let b3 = b2 + tot.z;
    if (a < nLocal) {
      var pos = 0u;
      if (da == 0u) { pos = pref.x; pref.x += 1u; }
      else if (da == 1u) { pos = b1 + pref.y; pref.y += 1u; }
      else if (da == 2u) { pos = b2 + pref.z; pref.z += 1u; }
      else { pos = b3 + pref.w; pref.w += 1u; }
      if (from0) { w_k1[pos] = ka; w_v1[pos] = va; } else { w_k0[pos] = ka; w_v0[pos] = va; }
    }
    if (b < nLocal) {
      var pos = 0u;
      if (db == 0u) { pos = pref.x; }
      else if (db == 1u) { pos = b1 + pref.y; }
      else if (db == 2u) { pos = b2 + pref.z; }
      else { pos = b3 + pref.w; }
      if (from0) { w_k1[pos] = kb; w_v1[pos] = vb; } else { w_k0[pos] = kb; w_v0[pos] = vb; }
    }
    workgroupBarrier();
  }
  w_base[li] = u32(sl(S_radixHist + li * 256u + wg));
  w_first[li] = 0u;
  workgroupBarrier();
  for (var p = 0u; p < 2u; p++) {
    let loc = li + p * 256u;
    if (loc < nLocal) {
      let d = (w_k0[loc] >> shift) & 255u;
      if (loc == 0u || ((w_k0[loc - 1u] >> shift) & 255u) != d) { w_first[d] = loc; }
    }
  }
  workgroupBarrier();
  for (var p = 0u; p < 2u; p++) {
    let loc = li + p * 256u;
    if (loc < nLocal) {
      let k = w_k0[loc];
      let v = w_v0[loc];
      let d = (k >> shift) & 255u;
      let dst = w_base[d] + (loc - w_first[d]);
      ss(dstKey + dst, bitcast<i32>(k));
      ss(dstVal + dst, i32(v));
    }
  }
}`, 14336));

  add(def('divBirth', 'ind64', {}, `let k = i;
  if (k >= u32(sl(SC_placed))) { return; }
  let s = u32(sl(S_winValsA + k));
  let to = u32(sl(S_freeList + k));
  let ncid = bitcast<i32>(bitcast<u32>(sl(SC_firstNew)) + k);
  ss(S_placedM + k, i32(s));
  ss(S_placedD + k, i32(to));
  let mode = C[O_mode + s];
  let entry = planAt(s, mode);
  let act = entry & 15;
  let keep = act < 4;
  let st = C[O_store + s];
  let half = i32(u32(st) >> 1u);
  C[O_store + s] = st - half;
  let dir = sl(S_dirD + s);
  let spx = sl(S_spotX + s); let spy = sl(S_spotY + s); let spz = sl(S_spotZ + s);
  let cs = cid(s);
  C[O_alive + to] = 1;
  C[O_cid + to] = ncid;
  C[O_x + to] = spx; C[O_y + to] = spy; C[O_z + to] = spz;
  C[O_vx + to] = C[O_vx + s]; C[O_vy + to] = C[O_vy + s]; C[O_vz + to] = C[O_vz + s];
  C[O_store + to] = half;
  if (P.kinds != 0) { C[O_kind + to] = (entry >> 12u) & 3; } else { C[O_kind + to] = 0; }
  C[O_remX + to] = 0; C[O_remY + to] = 0; C[O_remZ + to] = 0;
  C[O_fam + to] = C[O_fam + s];
  C[O_orient + to] = dir;
  C[O_made + to] = mode;
  for (var b = 0u; b < 4u; b++) { C[O_brace0 + b * CAP + to] = -1; C[O_braceRest0 + b * CAP + to] = 0; }
  for (var g = 0u; g < 4u; g++) {
    var v = C[O_gChase + g * CAP + s];
    let rr = hcid(cs, CH_MUT + g);
    if ((rr & 0xffffu) < bitcast<u32>(P.mutQ16)) {
      if (((rr >> 16u) & 1u) != 0u) { v = v + P.mutStep; } else { v = v - P.mutStep; }
      v = clampI(v, -512, 512);
    }
    C[O_gChase + g * CAP + to] = v;
  }
  for (var w = 0u; w < 8u; w++) { C[O_plan0 + w * CAP + to] = C[O_plan0 + w * CAP + s]; }
  var rate = bitcast<u32>(P.planMutQ16);
  if (keep) { rate = rate >> 3u; }
  let rp = hcid(cs, CH_PLAN);
  if ((rp & 0xffffu) < rate) {
    let pm = i32((rp >> 16u) & 15u);
    let field = umod(hcid(cs, CH_PLAN_FIELD), bitcast<u32>(P.planFields));
    let hh = hcid(cs, CH_PLAN_NEW);
    let e = planAt(s, pm);
    let act0 = u32(e & 15); let child0 = u32((e >> 4u) & 15); let next0 = u32((e >> 8u) & 15); let kind0 = u32((e >> 12u) & 3);
    var na = act0; var nc = child0; var nn = next0; var nk = kind0;
    if (field == 0u) { na = umod(act0 + 1u + umod(hh, 8u), 9u); }
    else if (field == 1u) { nc = (child0 + 1u + umod(hh, 15u)) & 15u; }
    else if (field == 2u) { nn = (next0 + 1u + umod(hh, 15u)) & 15u; }
    else { nk = umod(kind0 + 1u + umod(hh, 2u), 3u); }
    let ne = na | (nc << 4u) | (nn << 8u) | (nk << 12u);
    let wi = O_plan0 + u32(pm >> 1u) * CAP + to;
    let wv = bitcast<u32>(C[wi]);
    if ((pm & 1) == 0) { C[wi] = bitcast<i32>((wv & 0xffff0000u) | ne); }
    else { C[wi] = bitcast<i32>((wv & 0xffffu) | (ne << 16u)); }
  }
  if (keep) {
    C[O_mode + to] = (entry >> 4u) & 15;
    C[O_mother + to] = i32(s);
    C[O_gx + to] = C[O_gx + s] + latDX(dir);
    C[O_gy + to] = C[O_gy + s] + latDY(dir);
    C[O_yaw + to] = C[O_yaw + s];
    C[O_pitch + to] = C[O_pitch + s];
    C[O_turnYaw + to] = C[O_turnYaw + s];
    C[O_turnPitch + to] = C[O_turnPitch + s];
    C[O_since + to] = C[O_since + s];
    C[O_root + to] = C[O_root + s];
  } else {
    C[O_mode + to] = 0;
    C[O_mother + to] = -1;
    C[O_gx + to] = 0;
    C[O_gy + to] = 0;
    let ox = wrapD(spx, C[O_x + s]);
    let oy = spy - C[O_y + s];
    let oz = wrapD(spz, C[O_z + s]);
    C[O_yaw + to] = angle10(ox, oz);
    C[O_pitch + to] = pitchOf(isq(bitcast<u32>(ox * ox) + bitcast<u32>(oz * oz)), oy);
    C[O_turnYaw + to] = 0;
    C[O_turnPitch + to] = 0;
    C[O_since + to] = bitcast<i32>(step_() + 1u);
    C[O_root + to] = i32(to);
  }
  C[O_mode + s] = (entry >> 8u) & 15;`));

  // Workgroup-parallel braceReq: 1 workgroup of 64 threads per placed daughter scans 125 offsets and tree-merges top-4.
  add(def('braceReq', 'ind64Wg', A, /* wgsl */ `
var<workgroup> w_bp: array<i32, 256>;
var<workgroup> w_bh: array<u32, 256>;
var<workgroup> w_bc: array<i32, 256>;
var<workgroup> w_br: array<i32, 256>;
var<workgroup> w_skip: u32;
@compute @workgroup_size(64)
fn main(@builtin(local_invocation_index) li: u32, @builtin(workgroup_id) wid: vec3<u32>) {
  let idx = wid.y * 65535u + wid.x;
  if (li == 0u) {
    let n = u32(sl(SC_placed));
    var skip = 1u;
    if (idx < n) {
      let s0 = u32(sl(S_placedM + idx));
      let to0 = u32(sl(S_placedD + idx));
      ss(S_dReqCnt + to0, 0);
      if (C[O_mother + to0] == i32(s0)) { skip = 0u; }
    }
    w_skip = skip;
  }
  if (workgroupUniformLoad(&w_skip) != 0u) { return; }
  let s = u32(sl(S_placedM + idx));
  let to = u32(sl(S_placedD + idx));
  let r = rootOf(to);
  let gx = C[O_gx + to]; let gy = C[O_gy + to];
  let firstNew = bitcast<u32>(sl(SC_firstNew));
  let cd = bitcast<u32>(cid(to));
  let bx = bucketX(C[O_x + s]); let by = bucketY(C[O_y + s]); let bz = bucketZ(C[O_z + s]);
  var bp = array<i32, 4>(-1, -1, -1, -1);
  var bh = array<u32, 4>(0u, 0u, 0u, 0u);
  var bc = array<i32, 4>(0, 0, 0, 0);
  var br = array<i32, 4>(0, 0, 0, 0);
  for (var half = 0u; half < 2u; half++) {
    let bIdx = li + half * 64u;
    if (bIdx >= 125u) { break; }
    let oy = i32(bIdx / 25u) - 2;
    let rem = bIdx % 25u;
    let oz = i32(rem / 5u) - 2;
    let ox = i32(rem % 5u) - 2;
    let yy = by + oy;
    if (yy < 0 || yy >= CYI) { continue; }
    let b = (u32(yy) * CZ + (bitcast<u32>(bz + oz) & (CZ - 1u))) * CX + (bitcast<u32>(bx + ox) & (CX - 1u));
    let h = htFind(b);
    if (h < 0) { continue; }
    let hb = H_ht + 4u * u32(h);
    let bn = u32(hl(hb + 1u));
    let bi0 = u32(hl(hb + 2u));
    for (var bi = 0u; bi < bn; bi++) {
      let o = u32(hl(H_bCells + bi0 + bi));
      if (C[O_alive + o] == 0 || o == s) { continue; }
      let co = cid(o);
      if (bitcast<u32>(co) >= firstNew || rootOf(o) != r) { continue; }
      let dx = C[O_gx + o] - gx; let dy = C[O_gy + o] - gy;
      let adx = iabs(dx); let ady = iabs(dy);
      var rest = 0;
      if (adx + ady == 1u) { rest = 1024; }
      else if (adx == 1u && ady == 1u) { rest = 1448; }
      else if ((adx == 2u && dy == 0) || (dx == 0 && ady == 2u)) { rest = 2048; }
      if (rest == 0) { continue; }
      let ph = pairHash(seed_(), step_(), cd, bitcast<u32>(co), CH_BRACE);
      var k = 4;
      for (var it = 0; it < 4; it++) {
        if (k == 0) { break; }
        if (bp[k - 1] >= 0 && (bh[k - 1] < ph || (bh[k - 1] == ph && bc[k - 1] < co))) { break; }
        k--;
      }
      if (k == 4) { continue; }
      for (var j = 3; j > k; j--) { bp[j] = bp[j - 1]; bh[j] = bh[j - 1]; bc[j] = bc[j - 1]; br[j] = br[j - 1]; }
      bp[k] = i32(o); bh[k] = ph; bc[k] = co; br[k] = rest;
    }
  }
  let myOff = 4u * li;
  for (var j = 0u; j < 4u; j++) {
    w_bp[myOff + j] = bp[j]; w_bh[myOff + j] = bh[j]; w_bc[myOff + j] = bc[j]; w_br[myOff + j] = br[j];
  }
  workgroupBarrier();
  for (var stride = 32u; stride > 0u; stride = stride >> 1u) {
    if (li < stride) {
      let aOff = 4u * li;
      let bOff = 4u * (li + stride);
      var outP = array<i32, 4>(-1, -1, -1, -1);
      var outH = array<u32, 4>(0u, 0u, 0u, 0u);
      var outC = array<i32, 4>(0, 0, 0, 0);
      var outR = array<i32, 4>(0, 0, 0, 0);
      var ia = 0u;
      var ib = 0u;
      for (var m = 0u; m < 4u; m++) {
        let pa = w_bp[aOff + ia];
        let pb = w_bp[bOff + ib];
        if (pa < 0 && pb < 0) { break; }
        var takeA = false;
        if (pb < 0) {
          takeA = true;
        } else if (pa >= 0) {
          let ha = w_bh[aOff + ia];
          let hb = w_bh[bOff + ib];
          takeA = (ha < hb) || (ha == hb && w_bc[aOff + ia] < w_bc[bOff + ib]);
        }
        if (takeA) {
          outP[m] = pa; outH[m] = w_bh[aOff + ia]; outC[m] = w_bc[aOff + ia]; outR[m] = w_br[aOff + ia];
          ia++;
        } else {
          outP[m] = pb; outH[m] = w_bh[bOff + ib]; outC[m] = w_bc[bOff + ib]; outR[m] = w_br[bOff + ib];
          ib++;
        }
      }
      for (var m = 0u; m < 4u; m++) {
        w_bp[aOff + m] = outP[m]; w_bh[aOff + m] = outH[m]; w_bc[aOff + m] = outC[m]; w_br[aOff + m] = outR[m];
      }
    }
    workgroupBarrier();
  }
  if (li == 0u) {
    var cnt = 0;
    for (var j = 0u; j < 4u; j++) { if (w_bp[j] >= 0) { cnt++; } else { break; } }
    if (cnt == 0) { return; }
    let base = u32(sadd(SC_requests, cnt));
    ss(S_dReqBase + to, i32(base));
    ss(S_dReqCnt + to, cnt);
    for (var j = 0u; j < u32(cnt); j++) {
      let q = base + j;
      let p = u32(w_bp[j]);
      ss(S_reqD + q, i32(to));
      ss(S_reqP + q, w_bp[j]);
      ss(S_reqH + q, bitcast<i32>(w_bh[j]));
      ss(S_reqRest + q, w_br[j]);
      ss(S_reqGrant + q, 0);
      let old = sxchg(S_partnerHead + p, i32(q));
      ss(S_reqNext + q, old);
      if (old < 0) {
        let pk = u32(sadd(SC_reqPartners, 1));
        ss(S_reqPartners + pk, i32(p));
      }
    }
  }
}`, 4100));

  add(def('bracePrep', 'one', I, `let np = u32(sl(SC_reqPartners));
  let n = u32(sl(SC_placed));
  setInd(IND_BRACE_GRANT, (np + 63u) / 64u);
  setInd(IND_BRACE_WRITED, select(0u, (n + 63u) / 64u, np > 0u));`));

  add(def('braceGrant', 'ind64', {}, `let np = u32(sl(SC_reqPartners));
  if (i >= np) { return; }
  let p = u32(sl(S_reqPartners + i));
  var q = sl(S_partnerHead + p);
  ss(S_partnerHead + p, -1);
  var freeSlots = array<u32, 4>(0u, 0u, 0u, 0u);
  var freeN = 0u;
  for (var k = 0u; k < 4u; k++) {
    if (brace(k, p) < 0) { freeSlots[freeN] = k; freeN++; }
  }
  if (freeN == 0u) { return; }
  var topQ = array<i32, 4>(-1, -1, -1, -1);
  var topH = array<u32, 4>(0u, 0u, 0u, 0u);
  var topC = array<i32, 4>(0, 0, 0, 0);
  while (q >= 0) {
    let qu = u32(q);
    let h = bitcast<u32>(sl(S_reqH + qu));
    let dc = cid(u32(sl(S_reqD + qu)));
    var k = i32(freeN);
    for (var it = 0; it < 4; it++) {
      if (k == 0) { break; }
      let prev = topQ[k - 1];
      if (prev >= 0 && (topH[k - 1] < h || (topH[k - 1] == h && topC[k - 1] < dc))) { break; }
      k--;
    }
    if (k < i32(freeN)) {
      for (var j = 3; j > k; j--) { topQ[j] = topQ[j - 1]; topH[j] = topH[j - 1]; topC[j] = topC[j - 1]; }
      topQ[k] = q; topH[k] = h; topC[k] = dc;
    }
    q = sl(S_reqNext + qu);
  }
  for (var j = 0u; j < freeN; j++) {
    let gq = topQ[j];
    if (gq < 0) { break; }
    let qu = u32(gq);
    let d = sl(S_reqD + qu);
    let rest = sl(S_reqRest + qu);
    let slot = freeSlots[j];
    C[O_brace0 + slot * CAP + p] = d;
    C[O_braceRest0 + slot * CAP + p] = rest;
    ss(S_reqGrant + qu, 1);
  }`));

  add(def('braceWriteD', 'ind64', {}, `let n = u32(sl(SC_placed));
  if (i >= n) { return; }
  let to = u32(sl(S_placedD + i));
  let cnt = u32(sl(S_dReqCnt + to));
  if (cnt == 0u) { return; }
  let base = u32(sl(S_dReqBase + to));
  var jd = 0u;
  for (var k = 0u; k < cnt; k++) {
    let q = base + k;
    if (sl(S_reqGrant + q) != 0) {
      C[O_brace0 + jd * CAP + to] = sl(S_reqP + q);
      C[O_braceRest0 + jd * CAP + to] = sl(S_reqRest + q);
      jd++;
    }
  }`));

  // ---- snow: the scheduled patch on field voxels (one thread)
  add(def('snow', 'one', {}, `let t = step_();
  if (!(t > 0u && umod(t, u32(P.patchEvery)) == 0u && sl(SC_reservoir) >= P.patchFood)) { return; }
  let rnd = roamHash(seed_(), t, 0u, CH_PATCH);
  let rndY = roamHash(seed_(), t, 0u, CH_PATCH_Y);
  let amount = P.patchFood;
  var vx = i32(umod(rnd, FX));
  var vz = i32(umod(rnd >> 16u, FZ));
  if (P.grounds != 0) {
    let g = umod(rnd, u32(P.grounds));
    let col = roamHash(seed_(), udiv(t, u32(P.groundsHold)), g, CH_GROUND);
    var ox = 0u;
    var oz = 0u;
    if (P.groundsDrift != 0) {
      let dir = roamHash(seed_(), 0u, g, CH_GROUND_DIR) & 3u;
      let n = udiv(t, u32(P.groundsDrift));
      if (dir == 0u) { ox = umod(n, FX); }
      else if (dir == 1u) { ox = FX - umod(n, FX); }
      else if (dir == 2u) { oz = umod(n, FZ); }
      else { oz = FZ - umod(n, FZ); }
    }
    vx = i32(umod(umod(col, FX) + umod(rnd >> 8u, 3u) + FX - 1u + ox, FX));
    vz = i32(umod(umod(col >> 16u, FZ) + umod(rnd >> 12u, 3u) + FZ - 1u + oz, FZ));
  }
  let vy = P.snowLo + i32(umod(rndY, u32(FYI - P.snowLo)));
  let r = P.patchRadius;
  var k = 0;
  for (var oy = -r; oy <= r; oy++) { for (var oz = -r; oz <= r; oz++) { for (var ox = -r; ox <= r; ox++) {
    if (ox * ox + oy * oy + oz * oz > r * r) { continue; }
    let yy = vy + oy;
    if (yy < 0 || yy >= FYI) { continue; }
    k++;
  } } }
  let each = udiv(u32(amount), u32(k));
  for (var oy = -r; oy <= r; oy++) { for (var oz = -r; oz <= r; oz++) { for (var ox = -r; ox <= r; ox++) {
    if (ox * ox + oy * oy + oz * oz > r * r) { continue; }
    let yy = vy + oy;
    if (yy < 0 || yy >= FYI) { continue; }
    let v = (u32(yy) * FZ + (bitcast<u32>(vz + oz) & (FZ - 1u))) * FX + (bitcast<u32>(vx + ox) & (FX - 1u));
    wst(v, wl(v) + each);
  } } }
  let c = (u32(vy) * FZ + u32(vz)) * FX + u32(vx);
  wst(c, wl(c) + u32(amount) - each * u32(k));
  ss(SC_reservoir, sl(SC_reservoir) - amount);`));

  // ---- Pillar 3: fieldsStep (fused per-column sinkSettle + 2.5D temporally-blocked scentPass2 + scentPass1)
  add(def('sinkSettle', 'colsWg64', A, /* wgsl */ `
var<workgroup> wback: array<u32, 64>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(local_invocation_index) li: u32) {
  let col = __LIN_IDX__;
  var myBack = 0u;
  if (col < FLAYER) {
    let vx = col & (FX - 1u);
    let vz = col >> FX_LOG;
    let sq = u32(P.sinkQ10);
    let sd = seed_();
    let st = step_();
    var above = 0u;
    for (var vy = FYI - 1; vy >= 0; vy--) {
      let v = u32(vy) * FLAYER + col;
      let w = wl(v);
      var dn = 0u;
      if (w != 0u) {
        let p = w * sq;
        let fr = p & 1023u;
        dn = p >> 10u;
        if (fr != 0u && (roamHash(sd, st, v, CH_SINK) & 1023u) < fr) { dn++; }
      }
      wst(v, w - dn + above);
      above = dn;
    }
    let dn0 = above;
    let k0 = roamHash(sd, st, col, CH_SETTLE) & (FT2 - 1u);
    let base = dn0 >> (2u * FLOG);
    let rem = dn0 & (FT2 - 1u);
    let rq = u32(P.recycleQ16);
    let tz0 = vz << FLOG;
    let tx0 = vx << FLOG;
    for (var j = 0u; j < FTILES; j++) {
      let row = (tz0 + j) * SIZE + tx0;
      for (var k = 0u; k < FTILES; k++) {
        let ti = row + k;
        let f = fl(ti);
        var b = 0u;
        if (f > 0u && rq > 0u) {
          let lo = (f & 0xffffu) * rq;
          b = (f >> 16u) * rq + (lo >> 16u);
          if ((roamHash(sd, st, ti, CH_RECYCLE) & 0xffffu) < (lo & 0xffffu)) { b++; }
        }
        let idx = (j << FLOG) | k;
        let add = base + select(0u, 1u, ((idx - k0) & (FT2 - 1u)) < rem);
        fst(ti, f - b + add);
        myBack += b;
      }
    }
  }
  wback[li] = myBack;
  workgroupBarrier();
  for (var off = 32u; off > 0u; off = off >> 1u) {
    if (li < off) { wback[li] += wback[li + off]; }
    workgroupBarrier();
  }
  if (li == 0u && wback[0] != 0u) { sadd(SC_reservoir, i32(wback[0])); }
}`, 256));

  // 2.5D (16x16) temporally-blocked 2-iteration scent pass (U.a == 0: SN0 -> SN1; U.a == 1: SN1 -> SN0).
  add(def('scentPass2', 'scent2', {}, /* wgsl */ `
var<workgroup> sh0: array<u32, 256>;
var<workgroup> sh1: array<u32, 256>;
fn clampY(y: i32) -> u32 { return u32(clampI(y, 0, FYI - 1)); }
fn readSn(idx: u32) -> u32 { if (U.a == 0u) { return SN0[idx]; } return SN1[idx]; }
fn writeSn(idx: u32, v: u32) { if (U.a == 0u) { SN1[idx] = v; } else { SN0[idx] = v; } }
@compute @workgroup_size(16, 16, 1)
fn main(
  @builtin(local_invocation_id) lid: vec3<u32>,
  @builtin(local_invocation_index) li: u32,
  @builtin(workgroup_id) wid: vec3<u32>,
) {
  let lx = lid.x;
  let lz = lid.y;
  let ox = wid.x * 12u;
  let oz = wid.y * 12u;
  let vx = (ox + lx + FX - 2u) & (FX - 1u);
  let vz = (oz + lz + FZ - 2u) & (FZ - 1u);
  let col = vz * FX + vx;
  let y0 = wid.z * SCENT_CHUNK;
  let sh = u32(P.scentDecayShift);
  let in14 = (lx >= 1u && lx <= 14u && lz >= 1u && lz <= 14u);
  let out12 = (lx >= 2u && lx <= 13u && lz >= 2u && lz <= 13u && (ox + lx - 2u) < FX && (oz + lz - 2u) < FZ);

  var prev_yc = 0u;
  var in_dn = 0u;
  var in_cur = 0u;
  var in_up = 0u;
  var mid_dn = 0u;
  var mid_cur = 0u;
  var src_cur = 0u;

  for (var s = 0; s <= i32(SCENT_CHUNK) + 1; s++) {
    let yc = clampY(i32(y0) - 1 + s);
    if (s == 0) {
      in_dn = readSn(clampY(i32(yc) - 1) * FLAYER + col);
      in_cur = readSn(yc * FLAYER + col);
      in_up = readSn(clampY(i32(yc) + 1) * FLAYER + col);
      prev_yc = yc;
    } else if (yc > prev_yc) {
      in_dn = in_cur;
      in_cur = in_up;
      in_up = readSn(clampY(i32(yc) + 1) * FLAYER + col);
      prev_yc = yc;
    }
    sh0[li] = in_cur;
    workgroupBarrier();
    var mid_new = 0u;
    var src_new = 0u;
    if (in14) {
      let sum1 = 6u * sh0[li] + sh0[li - 1u] + sh0[li + 1u] + sh0[li - 16u] + sh0[li + 16u] + in_dn + in_up;
      let m1 = sum1 / 12u;
      src_new = scentSrcAt(yc * FLAYER + col, vx, yc, vz);
      mid_new = min(m1 - (m1 >> sh) + src_new, SCENT_MAX);
    }
    if (s == 0) {
      workgroupBarrier();
      mid_cur = mid_new;
      src_cur = src_new;
    } else if (s == 1) {
      workgroupBarrier();
      mid_dn = mid_cur;
      mid_cur = mid_new;
      src_cur = src_new;
    } else {
      sh1[li] = mid_cur;
      workgroupBarrier();
      if (out12) {
        let sum2 = 6u * sh1[li] + sh1[li - 1u] + sh1[li + 1u] + sh1[li - 16u] + sh1[li + 16u] + mid_dn + mid_new;
        let m2 = sum2 / 12u;
        let v2 = min(m2 - (m2 >> sh) + src_cur, SCENT_MAX);
        writeSn((y0 + u32(s - 2)) * FLAYER + col, v2);
      }
      workgroupBarrier();
      mid_dn = mid_cur;
      mid_cur = mid_new;
      src_cur = src_new;
    }
  }
}`, 2048));

  // 3D single-iteration scent pass (U.a == 0: SN0 -> SN1; U.a == 1: SN1 -> SN0).
  add(def('scentPass1', 'scent1', {}, /* wgsl */ `
fn readSn(idx: u32) -> u32 { if (U.a == 0u) { return SN0[idx]; } return SN1[idx]; }
fn writeSn(idx: u32, v: u32) { if (U.a == 0u) { SN1[idx] = v; } else { SN0[idx] = v; } }
@compute @workgroup_size(8, 8, 4)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let vx = gid.x;
  let vz = gid.y;
  let vy = gid.z;
  let row = (vy * FZ + vz) * FX;
  let i = row + vx;
  let xp = row + ((vx + 1u) & (FX - 1u));
  let xm = row + ((vx + FX - 1u) & (FX - 1u));
  let zp = (vy * FZ + ((vz + 1u) & (FZ - 1u))) * FX + vx;
  let zm = (vy * FZ + ((vz + FZ - 1u) & (FZ - 1u))) * FX + vx;
  let yp = select(i, i + FLAYER, vy + 1u < FY);
  let ym = select(i, i - FLAYER, vy > 0u);
  let m = (6u * readSn(i) + readSn(xp) + readSn(xm) + readSn(zp) + readSn(zm) + readSn(yp) + readSn(ym)) / 12u;
  let v = m - (m >> u32(P.scentDecayShift)) + scentSrcAt(i, vx, vy, vz);
  writeSn(i, min(v, SCENT_MAX));
}`));

  add(def('scentCopy', 'field', {}, 'SN0[i] = SN1[i];'));

  add(def('tick', 'one', {}, 'ss(SC_step, bitcast<i32>(step_() + 1u));'));

  // ---- render pack (no readback): R3_RENDER_STRIDE words a slot, writes RD at @group(1) @binding(0).
  if (R3_RENDER_STRIDE !== 8) throw new Error(`softroam3d-gpu: the pack pass writes 8 words a slot, R3_RENDER_STRIDE is ${R3_RENDER_STRIDE}`);
  add(def('pack', 'cells', { renderWrite: true }, `let o = i * ${R3_RENDER_STRIDE}u;
  if (!alive(i)) { for (var k = 0u; k < ${R3_RENDER_STRIDE}u; k++) { RD[o + k] = 0; } return; }
  RD[o] = C[O_x + i]; RD[o + 1u] = C[O_y + i]; RD[o + 2u] = C[O_z + i];
  RD[o + 3u] = 1 | ((C[O_kind + i] & 255) << 8u);
  RD[o + 4u] = C[O_store + i]; RD[o + 5u] = C[O_mother + i]; RD[o + 6u] = C[O_root + i]; RD[o + 7u] = C[O_cid + i];`));

  // ---- fast GPU census reduction (writes 8 words = 32 bytes at S_censusOut)
  add(def('censusClear', 'cells', {}, `ss(S_censusBodySize + i, 0);
  if (i < 8u) { ss(S_censusOut + i, 0); }`));

  const ADD_SUM64 = /* wgsl */ `
fn addSum64(lo: u32, hi: u32) {
  var carry = hi;
  if (lo != 0u) {
    let old = bitcast<u32>(sadd(S_censusOut + 5u, bitcast<i32>(lo)));
    if (old + lo < old) { carry += 1u; }
  }
  if (carry != 0u) { sadd(S_censusOut + 6u, bitcast<i32>(carry)); }
}`;

  add(def('censusCells', 'cellsWg64', A, /* wgsl */ `
${ADD_SUM64}
var<workgroup> wCells: array<u32, 64>;
var<workgroup> wOff: array<u32, 64>;
var<workgroup> wLo: array<u32, 64>;
var<workgroup> wHi: array<u32, 64>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(local_invocation_index) li: u32) {
  let s = __LIN_IDX__;
  var c = 0u; var off = 0u; var st = 0u;
  if (s < __THREADS__ && alive(s)) {
    c = 1u;
    if (C[O_y + s] > 2048) { off = 1u; }
    st = bitcast<u32>(C[O_store + s]);
    sadd(S_censusBodySize + rootOf(s), 1);
  }
  wCells[li] = c; wOff[li] = off; wLo[li] = st; wHi[li] = 0u;
  workgroupBarrier();
  for (var k = 32u; k > 0u; k = k >> 1u) {
    if (li < k) {
      wCells[li] += wCells[li + k];
      wOff[li] += wOff[li + k];
      let a = wLo[li]; let b = wLo[li + k];
      let sum = a + b;
      wLo[li] = sum;
      wHi[li] += wHi[li + k] + select(0u, 1u, sum < a);
    }
    workgroupBarrier();
  }
  if (li == 0u) {
    if (wCells[0] > 0u) { sadd(S_censusOut + 1u, i32(wCells[0])); }
    if (wOff[0] > 0u) { sadd(S_censusOut + 4u, i32(wOff[0])); }
    addSum64(wLo[0], wHi[0]);
    if (gid.x == 0u && gid.y == 0u) {
      ss(S_censusOut + 0u, sl(SC_step));
      addSum64(bitcast<u32>(sl(SC_reservoir)), 0u);
    }
  }
}`, 1024));

  add(def('censusBodies', 'cellsWg64', A, /* wgsl */ `
var<workgroup> wBod: array<u32, 64>;
var<workgroup> wMax: array<u32, 64>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(local_invocation_index) li: u32) {
  let s = __LIN_IDX__;
  var sz = 0u;
  if (s < __THREADS__) { sz = u32(sl(S_censusBodySize + s)); }
  wBod[li] = select(0u, 1u, sz > 0u);
  wMax[li] = sz;
  workgroupBarrier();
  for (var k = 32u; k > 0u; k = k >> 1u) {
    if (li < k) {
      wBod[li] += wBod[li + k];
      wMax[li] = max(wMax[li], wMax[li + k]);
    }
    workgroupBarrier();
  }
  if (li == 0u) {
    if (wBod[0] > 0u) { sadd(S_censusOut + 2u, i32(wBod[0])); }
    if (wMax[0] > 0u) { smax(S_censusOut + 3u, i32(wMax[0])); }
  }
}`, 512));

  const censusFieldBody = (readFn: string, limit: string): string => /* wgsl */ `
${ADD_SUM64}
var<workgroup> wLo: array<u32, 64>;
var<workgroup> wHi: array<u32, 64>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(local_invocation_index) li: u32) {
  let idx = __LIN_IDX__;
  var v = 0u;
  if (idx < ${limit}) { v = ${readFn}(idx); }
  wLo[li] = v; wHi[li] = 0u;
  workgroupBarrier();
  for (var k = 32u; k > 0u; k = k >> 1u) {
    if (li < k) {
      let a = wLo[li]; let b = wLo[li + k];
      let sum = a + b;
      wLo[li] = sum;
      wHi[li] += wHi[li + k] + select(0u, 1u, sum < a);
    }
    workgroupBarrier();
  }
  if (li == 0u) { addSum64(wLo[0], wHi[0]); }
}`;

  add(def('censusFloor', 'tilesWg64', A, censusFieldBody('fl', 'NT'), 512));
  add(def('censusWater', 'fieldWg64', A, censusFieldBody('wl', 'NF'), 512));

  return out;
}
