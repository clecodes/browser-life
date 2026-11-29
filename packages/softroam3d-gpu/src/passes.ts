/**
 * Soft Roam 3D on WebGPU: every compute pass of the step, as WGSL, each a port of the matching part of
 * packages/softroam3d-ref/src/kernel.ts (named beside it). One module per pass, all on the same bind-group layout
 * (wgsl.ts `BINDINGS`), so each module types the scratch, water and floor buffers as atomic only where it needs to.
 *
 * Rules every pass keeps, so that thread scheduling cannot change a bit:
 * - A thread writes only its own slot (voxel, tile), or adds / mins / maxes / ors into an atomic: wrapping integer sums
 *   and min/max over a full total order are the same in any order.
 * - Nothing a pass writes is read by another thread of the same dispatch: a "snapshot" in the CPU twin is a separate
 *   dispatch (or array) here.
 * - Where the CPU keeps a few of the cells it meets (touch, braces, sight), the choice is a total order on
 *   (hash, cid), so the order cells are met in does not matter.
 */

import { R3_PITCH_MAX, R3_RENDER_STRIDE, R3_SHORT, type Roam3dDims } from '@bl/softroam3d-ref';
import { around, prelude, type PreludeOpts, type ScratchLayout } from './wgsl.ts';

/** How many threads a pass runs on. */
/** `reqs`: one thread per brace request slot (4 per cell: a kept daughter asks at most four partners). */
export type PassSize = 'cells' | 'reqs' | 'vox' | 'tiles' | 'super' | 'one' | 'scan';

export interface PassDef {
  name: string;
  size: PassSize;
  opts: PreludeOpts;
  /** The body of the entry point; `i` is the thread index (slot, voxel, tile). */
  body: string;
}

const A: PreludeOpts = { atomicS: true };

const def = (name: string, size: PassSize, opts: PreludeOpts, body: string): PassDef => ({ name, size, opts, body });

/**
 * The one place a pass's size becomes numbers: the threads it runs on (its bound `i < threads` in the shader), its
 * workgroup size and the workgroups dispatched. `passSource` and `Roam3dGpu` both read it. A 'scan' is one workgroup of
 * 256 threads that walks its count itself; 'one' is a single thread.
 */
export function passShape(size: PassSize, d: Roam3dDims): { threads: number; workgroupSize: number; groups: number } {
  const threads = size === 'cells' ? d.cap : size === 'reqs' ? R3_REQS_PER_CELL * d.cap : size === 'vox' ? d.coarseCount
    : size === 'tiles' ? d.floorCount : size === 'super' ? d.superCount : size === 'scan' ? 256 : 1;
  const workgroupSize = size === 'one' ? 1 : size === 'scan' ? 256 : 64;
  return { threads, workgroupSize, groups: Math.ceil(threads / workgroupSize) };
}

/** Brace requests a kept daughter makes at most (the request arrays hold this many per cell). */
export const R3_REQS_PER_CELL = 4;

/** The full module of a pass. */
export function passSource(p: PassDef, d: Roam3dDims, lay: ScratchLayout): string {
  const pre = `${prelude(d, lay, p.opts)}\n${EXTRA}`;
  if (p.size === 'scan') return `${pre}\n${p.body}`;
  const sh = passShape(p.size, d);
  return `${pre}
@compute @workgroup_size(${sh.workgroupSize})
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= ${sh.threads}u) { return; }
${p.body}
}`;
}

/** A single-workgroup exclusive scan (256 threads), deterministic: each thread sums a contiguous chunk. */
function scan(count: string, value: string, write: string, total: string): string {
  return /* wgsl */ `
var<workgroup> wsum: array<u32, 256>;
@compute @workgroup_size(256)
fn main(@builtin(local_invocation_index) li: u32) {
  let N = ${count};
  let per = (N + 255u) / 256u;
  let lo = min(li * per, N);
  let hi = min(lo + per, N);
  var t = 0u;
  for (var k = lo; k < hi; k++) { t += ${value}; }
  wsum[li] = t;
  workgroupBarrier();
  for (var off = 1u; off < 256u; off = off << 1u) {
    var v = 0u;
    if (li >= off) { v = wsum[li - off]; }
    workgroupBarrier();
    wsum[li] = wsum[li] + v;
    workgroupBarrier();
  }
  var run = wsum[li] - t;
  for (var k = lo; k < hi; k++) {
    let c = ${value};
    ${write}
    run += c;
  }
  if (li == 255u) { ${total} }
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
/** spring(a, b) of the kernel: the delta a -> b capped at 4096 per axis, then applyF. */
fn springF(a: u32, b: u32, rest: i32, k: i32, sub: u32) -> vec3<i32> {
  var dx = wrapD(C[O_x + b], C[O_x + a]);
  var dy = C[O_y + b] - C[O_y + a];
  var dz = wrapD(C[O_z + b], C[O_z + a]);
  let big = max(iabs(dx), max(iabs(dy), iabs(dz)));
  if (big > 4096u) {
    dx = idiv(dx * 4096, i32(big));
    dy = idiv(dy * 4096, i32(big));
    dz = idiv(dz * 4096, i32(big));
  }
  let dd = isq(nearSq(dx, dy, dz));
  return applyF(cid(a), cid(b), dx, dy, dz, dd, rest, k, sub);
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

/** scentAt and slope1 of the kernel (scent half 0 holds the field between steps). */
const SCENT_READ = /* wgsl */ `
fn sn(iy: u32, iz: u32, ix: u32) -> i32 { return i32(SN[(iy * CZ + iz) * CX + ix]); }
fn scentAt(px: i32, py: i32, pz: i32) -> i32 {
  let qx = px - 1024;
  let qy = py - 1024;
  let qz = pz - 1024;
  let ix0 = u32((qx >> 11u) & i32(CX - 1u));
  let ix1 = (ix0 + 1u) & (CX - 1u);
  let iz0 = u32((qz >> 11u) & i32(CZ - 1u));
  let iz1 = (iz0 + 1u) & (CZ - 1u);
  let iyr = qy >> 11u;
  let iy0 = u32(clampI(iyr, 0, CYI - 1));
  let iy1 = u32(clampI(iyr + 1, 0, CYI - 1));
  let fx = (qx & 2047) >> 1u;
  let fy = (qy & 2047) >> 1u;
  let fz = (qz & 2047) >> 1u;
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

  // ---- buildHash: counting sort by bucket, then each cell ranks itself among its bucket by cid (deterministic).
  add(def('hashClear', 'vox', {}, 'ss(S_bCnt + i, 0);'));
  add(def('hashCount', 'cells', A, `${LIVE}
  let b = coarseIdx(C[O_x + s], C[O_y + s], C[O_z + s]);
  ss(S_bucketOf + s, i32(b));
  sadd(S_bCnt + b, 1);`));
  add(def('hashScan', 'scan', {}, scan('NV', 'u32(sl(S_bCnt + k))', 'ss(S_bBeg + k, i32(run)); ss(S_bFill + k, i32(run));', '')));
  add(def('hashScatter', 'cells', A, `${LIVE}
  let b = u32(sl(S_bucketOf + s));
  let at = sadd(S_bFill + b, 1);
  ss(S_bTmp + u32(at), i32(s));`));
  add(def('hashRank', 'cells', {}, `${LIVE}
  let b = u32(sl(S_bucketOf + s));
  let base = u32(sl(S_bBeg + b));
  let n = u32(sl(S_bCnt + b));
  let c = cid(s);
  var r = 0u;
  for (var k = 0u; k < n; k++) { if (cid(u32(sl(S_bTmp + base + k))) < c) { r++; } }
  ss(S_bCells + base + r, i32(s));`));
  add(def('superClear', 'super', {}, 'ss(S_superOcc + i, 0);'));
  add(def('superSet', 'cells', A, `${LIVE}
  ss(S_superOcc + superIdx(C[O_x + s], C[O_y + s], C[O_z + s]), 1);`));

  // ---- labelBodies: U.a = labels read (f), U.b = labels written (g).
  add(def('labInit', 'cells', {}, 'ss(S_lab0 + i, i32(i)); ss(S_minCid + i, I32_MAX);'));
  add(def('labCopy', 'cells', {}, 'ss(U.b + i, sl(U.a + i));'));
  add(def('labHook', 'cells', A, `${LIVE}
  let F = U.a;
  let G = U.b;
  let fu = u32(sl(F + s));
  let gu = sl(F + fu);
  smin(G + s, gu);
  for (var k = 0u; k < 5u; k++) {
    var v = motherOf(s);
    if (k > 0u) { v = brace(k - 1u, s); }
    if (v < 0) { continue; }
    let gv = sl(F + u32(sl(F + u32(v))));
    smin(G + u32(gu), gv);
    smin(G + u32(gv), gu);
    smin(G + s, gv);
    smin(G + u32(v), gu);
  }`));
  add(def('labMin', 'cells', A, `${LIVE}
  let l = u32(sl(U.a + s));
  smin(S_minCid + l, cid(s));`));
  add(def('labRootOf', 'cells', {}, `${LIVE}
  let l = u32(sl(U.a + s));
  if (cid(s) == sl(S_minCid + l)) { ss(S_rootOf + l, i32(s)); }`));
  add(def('labSet', 'cells', {}, `${LIVE}
  C[O_root + s] = sl(S_rootOf + u32(sl(U.a + s)));`));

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
        if (sl(S_superOcc + (u32(yy) * SZN + zz) * SXN + xx) == 0) { continue; }
        for (var k = 0u; k < 8u; k++) {
          let b = ((2u * u32(yy) + (k >> 2u)) * CZ + 2u * zz + ((k >> 1u) & 1u)) * CX + 2u * xx + (k & 1u);
          let n = u32(sl(S_bCnt + b));
          let i0 = u32(sl(S_bBeg + b));
          for (var j = 0u; j < n; j++) {
            let o = u32(sl(S_bCells + i0 + j));
            if (o == s) { continue; }
            let d2 = nearSq(wrapD(C[O_x + o], px), C[O_y + o] - py, wrapD(C[O_z + o], pz));
            if (d2 > lim2) { continue; }
            if (!canAct(s, o)) { continue; }
            let h = pairHash(seed_(), step_(), bitcast<u32>(cs), bitcast<u32>(cid(o)), CH_SIGHT);
            if (best < 0 || d2 < bestD2 || (d2 == bestD2 && (h < bestH || (h == bestH && cid(o) < cid(u32(best)))))) {
              best = i32(o); bestD2 = d2; bestH = h;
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
  let tg = sl(S_aimT + r);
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
  ss(S_bTx + r, 0); ss(S_bTy + r, 0); ss(S_bTz + r, 0); ss(S_bPush + r, 0);
  ss(S_bCx + r, 0); ss(S_bCy + r, 0); ss(S_bCz + r, 0); ss(S_bCn + r, 0);`));
  // steer only (the stage list adds it when P.steerOn is 1 and thrust is on): each body sums its slope chasers' chase.
  add(def('cmdSteer', 'cells', A, `${LIVE}
  let r = rootOf(s);
  let chase = C[O_gChase + s];
  if (chase == 0 || sl(S_aimT + r) >= 0 || sealed(s)) { return; }
  let px = C[O_x + s]; let py = C[O_y + s]; let pz = C[O_z + s];
  let gx = slope1(scentAt(px + 2048, py, pz), scentAt(px - 2048, py, pz));
  let gy = slope1(scentAt(px, py + 2048, pz), scentAt(px, py - 2048, pz));
  let gz = slope1(scentAt(px, py, pz + 2048), scentAt(px, py, pz - 2048));
  sadd(S_bCx + r, idiv(chase * gx, 512));
  sadd(S_bCy + r, idiv(chase * gy, 512));
  sadd(S_bCz + r, idiv(chase * gz, 512));
  sadd(S_bCn + r, 1);`));
  add(def('cmdCell', 'cells', A, `${LIVE}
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
      let tg = sl(S_aimT + r);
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
        let n = sl(S_bCn + r);
        u += vec3<i32>(idiv(sl(S_bCx + r), n), idiv(sl(S_bCy + r), n), idiv(sl(S_bCz + r), n));
      } else {
        let px = C[O_x + s]; let py = C[O_y + s]; let pz = C[O_z + s];
        let gx = slope1(scentAt(px + 2048, py, pz), scentAt(px - 2048, py, pz));
        let gy = slope1(scentAt(px, py + 2048, pz), scentAt(px, py - 2048, pz));
        let gz = slope1(scentAt(px, py, pz + 2048), scentAt(px, py, pz - 2048));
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
    else if (pay > 0) { C[O_store + s] = C[O_store + s] - pay; sadd(SC_reservoir, pay); }
  }
  ss(S_tX + s, u.x);
  ss(S_tY + s, u.y);
  ss(S_tZ + s, u.z);
  sadd(S_bTx + r, u.x);
  sadd(S_bTy + r, u.y);
  sadd(S_bTz + r, u.z);
  if (u.x != 0 || u.y != 0 || u.z != 0) { smax(S_bPush + r, 1); }`));
  add(def('cmdShift', 'cells', {}, `${LIVE}
  if (rootOf(s) != s) { return; }
  let tx = sl(S_bTx + s); let ty = sl(S_bTy + s); let tz = sl(S_bTz + s);
  let sh = shiftFor(tx, ty, tz);
  ss(S_bTx + s, tx >> sh); ss(S_bTy + s, ty >> sh); ss(S_bTz + s, tz >> sh);`));

  // ---- mechanicsSubstep (U.a = the substep)
  add(def('mechClear', 'cells', {}, `ss(S_fX + i, 0); ss(S_fY + i, 0); ss(S_fZ + i, 0); ss(S_deep + i, 0);
  ss(S_bNx + i, 0); ss(S_bNy + i, 0); ss(S_bNz + i, 0); ss(S_bNc + i, 0);
  ss(S_bSx + i, 0); ss(S_bSy + i, 0); ss(S_bSz + i, 0); ss(S_bSc + i, 0);`));
  add(def('mechSprings', 'cells', A, `${LIVE}
  let m = motherOf(s);
  if (m >= 0) {
    let f = springF(s, u32(m), DD, P.kBond, U.a);
    sadd(S_fX + s, f.x); sadd(S_fY + s, f.y); sadd(S_fZ + s, f.z);
    sadd(S_fX + u32(m), -f.x); sadd(S_fY + u32(m), -f.y); sadd(S_fZ + u32(m), -f.z);
  }
  for (var k = 0u; k < 4u; k++) {
    let p = brace(k, s);
    if (p >= 0 && cid(s) < cid(u32(p))) {
      let f = springF(s, u32(p), braceRest(k, s), P.kBrace, U.a);
      sadd(S_fX + s, f.x); sadd(S_fY + s, f.y); sadd(S_fZ + s, f.z);
      sadd(S_fX + u32(p), -f.x); sadd(S_fY + u32(p), -f.y); sadd(S_fZ + u32(p), -f.z);
    }
  }`));
  add(def('mechPairs', 'cells', A, `${LIVE}
  let p = s;
  let xp = C[O_x + p]; let yp = C[O_y + p]; let zp = C[O_z + p];
  let cp = cid(p);
  let rp = rootOf(p);
  var acc = vec3<i32>(0, 0, 0);
  var nAcc = vec3<i32>(0, 0, 0);
  var sAcc = vec3<i32>(0, 0, 0);
  var nCnt = 0;
  var sCnt = 0;
  var isDeep = false;
  let pushP = sl(S_bPush + rp) != 0;
  let T = vec3<i32>(sl(S_bTx + rp), sl(S_bTy + rp), sl(S_bTz + rp));
  ${around(1, 'xp', 'yp', 'zp', `
          if (o == p) { continue; }
          let dx0 = wrapD(C[O_x + o], xp);
          if (dx0 >= DD || dx0 <= -DD) { continue; }
          let dy0 = C[O_y + o] - yp;
          if (dy0 >= DD || dy0 <= -DD) { continue; }
          let dz0 = wrapD(C[O_z + o], zp);
          if (dz0 >= DD || dz0 <= -DD) { continue; }
          let d2 = dx0 * dx0 + dy0 * dy0 + dz0 * dz0;
          if (d2 >= DD * DD) { continue; }
          let co = cid(o);
          // The pair as the kernel hands it on: a = the lower cid, delta from a to b.
          let isA = cp < co;
          var a = p; var b = o; var dx = dx0; var dy = dy0; var dz = dz0;
          if (!isA) { a = o; b = p; dx = -dx0; dy = -dy0; dz = -dz0; }
          let ca = cid(a); let cb = cid(b);
          let dd = isq(u32(d2));
          if (C[O_mother + a] != i32(b) && C[O_mother + b] != i32(a) && !hasBrace(a, i32(b))) {
            let f = applyF(ca, cb, dx, dy, dz, dd, DD, P.kRep, U.a);
            if (isA) { acc += f; } else { acc -= f; }
          }
          if (rootOf(o) != rp) {
            let n = contactN(ca, cb, dx, dy, dz, d2, dd, U.a);
            let shallow = d2 >= SHALLOW2;
            if (!shallow) { isDeep = true; }
            let q = vec3<i32>(idiv(n.x, 16), idiv(n.y, 16), idiv(n.z, 16));
            if (pushP) {
              let dt = T.x * n.x + T.y * n.y + T.z * n.z;
              if ((isA && dt > 0) || (!isA && dt < 0)) {
                if (isA) { nAcc += q; } else { nAcc -= q; }
                nCnt++;
                if (shallow) { if (isA) { sAcc += q; } else { sAcc -= q; } sCnt++; }
              }
            }
          }`)}
  if (acc.x != 0 || acc.y != 0 || acc.z != 0) { sadd(S_fX + p, acc.x); sadd(S_fY + p, acc.y); sadd(S_fZ + p, acc.z); }
  if (nCnt > 0) { sadd(S_bNx + rp, nAcc.x); sadd(S_bNy + rp, nAcc.y); sadd(S_bNz + rp, nAcc.z); sadd(S_bNc + rp, nCnt); }
  if (sCnt > 0) { sadd(S_bSx + rp, sAcc.x); sadd(S_bSy + rp, sAcc.y); sadd(S_bSz + rp, sAcc.z); sadd(S_bSc + rp, sCnt); }
  if (isDeep) { ss(S_deep + p, 1); }`));
  add(def('mechUnits', 'cells', {}, `${LIVE}
  if (rootOf(s) != s) { return; }
  for (var w = 0u; w < 2u; w++) {
    var nx = sl(S_bNx + s); var ny = sl(S_bNy + s); var nz = sl(S_bNz + s); var cnt = sl(S_bNc + s); var o = S_bNu + 4u * s;
    if (w == 1u) { nx = sl(S_bSx + s); ny = sl(S_bSy + s); nz = sl(S_bSz + s); cnt = sl(S_bSc + s); o = S_bSu + 4u * s; }
    if (cnt <= 0) { continue; }
    let sh = shiftFor(nx, ny, nz);
    let sx = nx >> sh; let sy = ny >> sh; let sz = nz >> sh;
    let l = isq(nearSq(sx, sy, sz));
    let lim = (bitcast<u32>(min(cnt, 0x200000) * 256) + (1u << sh) - 1u) >> sh;
    if (l == 0 || u32(l) < lim) { ss(o, 0); ss(o + 1u, 0); ss(o + 2u, 0); ss(o + 3u, 1); }
    else { ss(o, idiv(sx * ONE, l)); ss(o + 1u, idiv(sy * ONE, l)); ss(o + 2u, idiv(sz * ONE, l)); ss(o + 3u, 0); }
  }`));
  add(def('mechIntegrate', 'cells', {}, `${LIVE}
  let r = rootOf(s);
  let tx = sl(S_tX + s); let ty = sl(S_tY + s); let tz = sl(S_tZ + s);
  var h = vec3<i32>(0, 0, 0);
  let push = sl(S_bPush + r) != 0;
  if (tx != 0 || ty != 0 || tz != 0) {
    h = vec3<i32>(idiv(tx * P.thrustMax, 1024), idiv(ty * P.thrustMax, 1024), idiv(tz * P.thrustMax, 1024));
    if (push && sl(S_bNc + r) > 0) {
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
  var vx = idiv(C[O_vx + s] * P.keep, 256) + sl(S_fX + s) + h.x;
  var vy = idiv(C[O_vy + s] * P.keep, 256) + sl(S_fY + s) + h.y + lf + wall;
  var vz = idiv(C[O_vz + s] * P.keep, 256) + sl(S_fZ + s) + h.z;
  for (var k = 0; k < 40; k++) {
    let big = max(iabs(vx), max(iabs(vy), iabs(vz)));
    if (big <= 16384u) { break; }
    vx = idiv(vx, 2); vy = idiv(vy, 2); vz = idiv(vz, 2);
  }
  if (push && sl(S_bSc + r) > 0 && sl(S_deep + s) == 0 && (vx != 0 || vy != 0 || vz != 0)) {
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

  // ---- eat (water, then floor)
  add(def('eatClear', 'vox', {}, 'ss(S_voxAsk + i, 0); ss(S_voxGot + i, 0); if (i < NT) { ss(S_tileAsk + i, 0); ss(S_tileGot + i, 0); }'));
  for (const w of ['W', 'F'] as const) {
    const water = w === 'W';
    const place = water ? 'coarseIdx(C[O_x + s], C[O_y + s], C[O_z + s])' : 'floorIdx(C[O_x + s], C[O_z + s])';
    const ASK = water ? 'S_askW' : 'S_askF';
    const GOT = water ? 'S_gotW' : 'S_gotF';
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
  ss(${ASK} + s, a);
  if (a > 0) { sadd(${SUMA} + ${place}, a); }`));
    add(def(`eatGot${w}`, 'cells', A, `${LIVE}
  let a = sl(${ASK} + s);
  if (a == 0) { ss(${GOT} + s, 0); return; }
  let v = ${place};
  let f = ${food};
  let A = u32(sl(${SUMA} + v));
  var g = a;
  if (A > f) { g = i32(udiv(u32(a) * f, A)); }
  ss(${GOT} + s, g);
  sadd(${SUMG} + v, g);`));
    add(def(`eatRem${w}`, 'cells', {}, `${LIVE}
  let a = sl(${ASK} + s);
  if (a == 0) { return; }
  let v = ${place};
  let f = ${food};
  if (u32(sl(${SUMA} + v)) <= f) { return; }
  let left = f - u32(sl(${SUMG} + v));
  if (left == 0u) { return; }
  let cs = cid(s);
  let hs = hcid(cs, ${ch});
  let b = ${water ? 'v' : 'coarseIdx(C[O_x + s], C[O_y + s], C[O_z + s])'};
  let i0 = u32(sl(S_bBeg + b));
  let n = u32(sl(S_bCnt + b));
  var rank = 0u;
  for (var k = 0u; k < n; k++) {
    let o = u32(sl(S_bCells + i0 + k));
    if (o == s || !alive(o) || sl(${ASK} + o) == 0) { continue; }
    ${water ? '' : 'if (floorIdx(C[O_x + o], C[O_z + o]) != v) { continue; }'}
    let ho = hcid(cid(o), ${ch});
    if (ho < hs || (ho == hs && cid(o) < cs)) { rank++; }
  }
  if (rank < left) { ss(${GOT} + s, sl(${GOT} + s) + 1); }`));
    add(def(`eatApply${w}`, 'cells', water ? { atomicWater: true } : { atomicFloor: true }, `${LIVE}
  let g = sl(${GOT} + s);
  if (g == 0) { return; }
  ${water ? 'wsub' : 'fsub'}(${place}, u32(g));
  C[O_store + s] = C[O_store + s] + g;`));
  }

  // ---- upkeep
  add(def('upkeep', 'cells', A, `${LIVE}
  let r = rootOf(s);
  var exposed = 4;
  if (sl(S_bSize + r) != 1) {
    let gx = C[O_gx + s]; let gy = C[O_gy + s];
    var held = 0u;
    ${around(1, 'C[O_x + s]', 'C[O_y + s]', 'C[O_z + s]', `
          if (o == s || rootOf(o) != r) { continue; }
          let dx = C[O_gx + o] - gx; let dy = C[O_gy + o] - gy;
          if (dy == 0 && dx == 1) { held |= 1u; }
          else if (dx == 0 && dy == 1) { held |= 2u; }
          else if (dy == 0 && dx == -1) { held |= 4u; }
          else if (dx == 0 && dy == -1) { held |= 8u; }`)}
    exposed = 4 - i32(countOneBits(held));
  }
  var side = P.leakSideQ16;
  if (P.kinds != 0 && C[O_kind + s] == 1) { side = P.shellSideQ16; }
  let cost = bitcast<u32>(exposed * side + P.leakCellQ16);
  var pay = i32(cost >> 16u) + select(0, 1, (hcid(cid(s), CH_UPKEEP) & 0xffffu) < (cost & 0xffffu));
  let st = C[O_store + s];
  if (pay > st) { pay = st; }
  C[O_store + s] = st - pay;
  if (pay != 0) { sadd(SC_reservoir, pay); }`));

  // ---- touch (HUNT)
  add(def('touchSel', 'cells', {}, `${LIVE}
  let a = s;
  var sel = array<i32, 4>(-1, -1, -1, -1);
  var selH = array<u32, 4>(0u, 0u, 0u, 0u);
  if (!sealed(a)) {
    let ra = rootOf(a);
    let xa = C[O_x + a]; let ya = C[O_y + a]; let za = C[O_z + a];
    let ca = cid(a);
    ${around(1, 'xa', 'ya', 'za', `
          if (o == a || rootOf(o) == ra || sealed(o)) { continue; }
          let d2 = nearSq(wrapD(C[O_x + o], xa), C[O_y + o] - ya, wrapD(C[O_z + o], za));
          if (d2 > TOUCH_R2) { continue; }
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
          selH[k] = h;`)}
  }
  for (var k = 0u; k < 4u; k++) { ss(S_sel + 4u * a + k, sel[k]); ss(S_selH + 4u * a + k, bitcast<i32>(selH[k])); }`));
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

  // ---- flow
  add(def('flowSnap', 'cells', {}, 'ss(S_snap + i, C[O_store + i]); ss(S_nOut + i, 0); ss(S_dStore + i, 0);'));
  const FLOW_HEAD = `${LIVE}
  let m = motherOf(s);
  if (m < 0) { return; }
  let mu = u32(m);
  let sa = sl(S_snap + s);
  let sb = sl(S_snap + mu);
  if (sa == sb) { return; }
  var amount = (u32(abs(sa - sb)) * u32(P.flowQ10)) >> 10u;
  if (amount == 0u) { return; }
  var donor = mu;
  if (sa > sb) { donor = s; }`;
  add(def('flowCount', 'cells', A, `${FLOW_HEAD}
  sadd(S_nOut + donor, 1);`));
  add(def('flowMove', 'cells', A, `${FLOW_HEAD}
  let budget = udiv(u32(sl(S_snap + donor)), u32(sl(S_nOut + donor)));
  if (amount > budget) { amount = budget; }
  let am = i32(amount);
  if (sa > sb) { sadd(S_dStore + s, -am); sadd(S_dStore + mu, am); }
  else { sadd(S_dStore + mu, -am); sadd(S_dStore + s, am); }`));
  add(def('flowApply', 'cells', {}, `${LIVE}
  C[O_store + s] = C[O_store + s] + sl(S_dStore + s);`));

  // ---- die
  add(def('dieFlag', 'cells', {}, `ss(S_backMode + i, I32_MAX);
  ss(S_dying + i, 0);
  let s = i;
  if (!alive(s)) { return; }
  let wq = bitcast<u32>(P.wearQ32);
  let wore = wq > 0u && hcid(cid(s), CH_WEAR) < wq;
  let starve = C[O_store + s] < P.minStore;
  if (wore || starve) { ss(S_dying + s, 1); }`));
  add(def('dieBack', 'cells', A, `${LIVE}
  if (sl(S_dying + s) == 0) { return; }
  let m = motherOf(s);
  if (m >= 0 && sl(S_dying + u32(m)) == 0) { smin(S_backMode + u32(m), C[O_made + s] + 1); }`));
  add(def('dieSurvive', 'cells', {}, `${LIVE}
  if (sl(S_dying + s) != 0) { return; }
  let bm = sl(S_backMode + s);
  if (bm != I32_MAX) { C[O_mode + s] = bm - 1; }
  let m = motherOf(s);
  if (m >= 0 && sl(S_dying + u32(m)) != 0) { C[O_mother + s] = -1; }
  for (var k = 0u; k < 4u; k++) {
    let p = brace(k, s);
    if (p >= 0 && sl(S_dying + u32(p)) != 0) { C[O_brace0 + k * CAP + s] = -1; C[O_braceRest0 + k * CAP + s] = 0; }
  }
  ss(S_prevRoot + s, C[O_root + s]);`));
  add(def('dieKill', 'cells', { atomicWater: true }, `${LIVE}
  if (sl(S_dying + s) == 0) { return; }
  wadd(coarseIdx(C[O_x + s], C[O_y + s], C[O_z + s]), u32(C[O_store + s]));
  for (var f = 0u; f < NFIELDS; f++) { C[f * CAP + s] = 0; }`));
  add(def('dieMode', 'cells', {}, `${LIVE}
  if (rootOf(s) == s && sl(S_prevRoot + s) != i32(s)) { C[O_mode + s] = 0; }`));

  // ---- divide
  add(def('divInit', 'cells', {}, `ss(S_firstDc + i, I32_MAX); ss(S_firstD + i, -1); ss(S_viable + i, 0);
  if (i == 0u) { ss(SC_winners, 0); ss(SC_requests, 0); }`));
  add(def('divFirst', 'cells', A, `${LIVE}
  let m = motherOf(s);
  if (m >= 0) { smin(S_firstDc + u32(m), cid(s)); }`));
  add(def('divFirstSet', 'cells', {}, `${LIVE}
  let m = motherOf(s);
  if (m >= 0 && cid(s) == sl(S_firstDc + u32(m))) { ss(S_firstD + u32(m), i32(s)); }`));
  add(def('divCand', 'cells', {}, `${LIVE}
  if (C[O_store + s] < 2 * P.birthStore) { return; }
  let entry = planAt(s, C[O_mode + s]);
  let act = entry & 15;
  if (act >= 8) { return; }
  let orient = C[O_orient + s];
  let dir = (orient + (act & 3)) & 3;
  let tgx = C[O_gx + s] + latDX(dir);
  let tgy = C[O_gy + s] + latDY(dir);
  let r = rootOf(s);
  let xs = C[O_x + s]; let ys = C[O_y + s]; let zs = C[O_z + s];
  var held = false;
  ${around(1, 'xs', 'ys', 'zs', `
          if (o != s && rootOf(o) == r && C[O_gx + o] == tgx && C[O_gy + o] == tgy) { held = true; }`, 'h')}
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
    let hl = isq(h2);
    var rx: i32; var rz: i32;
    if (hl == 0) { rx = cos10(yaw + 256); rz = sin10(yaw + 256); }
    else if (hl < ${R3_SHORT}) {
      let hl64 = isq(h2 << 12u);
      rx = idiv(((-u.z) << 6u) * ONE, hl64); rz = idiv((u.x << 6u) * ONE, hl64);
    } else { rx = idiv((-u.z) * ONE, hl); rz = idiv(u.x * ONE, hl); }
    if (turns == 1) { u = vec3<i32>(rx, 0, rz); } else { u = vec3<i32>(-rx, 0, -rz); }
  } else if (turns == 2) { u = -u; }
  let sx = wrapP(xs + idiv(u.x, 16));
  let sy = clampI(ys + idiv(u.y, 16), 0, SPANY);
  let sz = wrapP(zs + idiv(u.z, 16));
  var blocked = false;
  ${around(1, 'xs', 'ys', 'zs', `
          if (nearSq(wrapD(C[O_x + o], sx), C[O_y + o] - sy, wrapD(C[O_z + o], sz)) < SENSE2) { blocked = true; }`, 'k')}
  if (blocked) { return; }
  ss(S_viable + s, 1);
  ss(S_spotX + s, sx); ss(S_spotY + s, sy); ss(S_spotZ + s, sz);
  ss(S_prio + s, bitcast<i32>(hcid(cid(s), CH_ORDER)));
  ss(S_dirD + s, dir);`));
  add(def('divRival', 'cells', A, `${LIVE}
  if (sl(S_viable + s) == 0) { return; }
  let ps = bitcast<u32>(sl(S_prio + s));
  let cs = cid(s);
  let sx = sl(S_spotX + s); let sy = sl(S_spotY + s); let sz = sl(S_spotZ + s);
  var lose = false;
  ${around(2, 'C[O_x + s]', 'C[O_y + s]', 'C[O_z + s]', `
          if (o == s || sl(S_viable + o) == 0) { continue; }
          let po = bitcast<u32>(sl(S_prio + o));
          if (!(po < ps || (po == ps && cid(o) < cs))) { continue; }
          if (nearSq(wrapD(sl(S_spotX + o), sx), sl(S_spotY + o) - sy, wrapD(sl(S_spotZ + o), sz)) < SENSE2) { lose = true; }`)}
  if (lose) { return; }
  let at = sadd(SC_winners, 1);
  ss(S_winList + u32(at), i32(s));`));
  add(def('divFree', 'scan', {}, scan('CAP', 'select(0u, 1u, C[O_alive + k] == 0)', 'if (c != 0u) { ss(S_freeList + run, i32(k)); }', 'ss(SC_freeCount, i32(wsum[255]));')));
  // Ranks are read only by divBirth for rank < placed = min(winners, free slots, serials left): with no free slot nothing
  // is born, so the quadratic ranking is skipped (the stale ranks left in scratch are never read).
  add(def('divRank', 'cells', {}, `let W = u32(sl(SC_winners));
  if (i >= W || sl(SC_freeCount) == 0) { return; }
  let s = u32(sl(S_winList + i));
  let c = cid(s);
  var r = 0;
  for (var j = 0u; j < W; j++) { if (cid(u32(sl(S_winList + j))) < c) { r++; } }
  ss(S_rank + s, r);`));
  add(def('divPlace', 'one', {}, `let W = u32(sl(SC_winners));
  let F = u32(sl(SC_freeCount));
  let nc = bitcast<u32>(sl(SC_nextCid));
  var n = min(W, F);
  let room = CID_MAX + 1u - nc;
  if (n > room) { n = room; }
  ss(SC_placed, i32(n));
  ss(SC_firstNew, bitcast<i32>(nc));`));
  add(def('divBirth', 'cells', {}, `let W = u32(sl(SC_winners));
  if (i >= W) { return; }
  let s = u32(sl(S_winList + i));
  let k = u32(sl(S_rank + s));
  if (k >= u32(sl(SC_placed))) { return; }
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
  // Every field of the daughter is written (the slot was zero).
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
  // copyPlan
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
  add(def('braceReq', 'cells', A, `let n = u32(sl(SC_placed));
  if (i >= n) { return; }
  let s = u32(sl(S_placedM + i));
  let to = u32(sl(S_placedD + i));
  ss(S_dReqCnt + to, 0);
  if (C[O_mother + to] != i32(s)) { return; }
  let r = rootOf(to);
  let gx = C[O_gx + to]; let gy = C[O_gy + to];
  let firstNew = bitcast<u32>(sl(SC_firstNew));
  let cd = bitcast<u32>(cid(to));
  var bp = array<i32, 4>(-1, -1, -1, -1);
  var bh = array<u32, 4>(0u, 0u, 0u, 0u);
  var br = array<i32, 4>(0, 0, 0, 0);
  var cnt = 0;
  ${around(2, 'C[O_x + s]', 'C[O_y + s]', 'C[O_z + s]', `
          if (o == s || bitcast<u32>(cid(o)) >= firstNew || rootOf(o) != r) { continue; }
          let ox = C[O_gx + o] - gx; let oy = C[O_gy + o] - gy;
          var rest = 0;
          if (abs(ox) + abs(oy) == 1) { rest = 1024; }
          else if (abs(ox) == 1 && abs(oy) == 1) { rest = 1448; }
          else if ((abs(ox) == 2 && oy == 0) || (ox == 0 && abs(oy) == 2)) { rest = 2048; }
          if (rest == 0) { continue; }
          let h = pairHash(seed_(), step_(), cd, bitcast<u32>(cid(o)), CH_BRACE);
          let co = cid(o);
          var k = 4;
          for (var it = 0; it < 4; it++) {
            if (k == 0) { break; }
            let q = bp[k - 1];
            if (q >= 0 && (bh[k - 1] < h || (bh[k - 1] == h && cid(u32(q)) < co))) { break; }
            k--;
          }
          if (k == 4) { continue; }
          for (var j = 3; j > k; j--) { bp[j] = bp[j - 1]; bh[j] = bh[j - 1]; br[j] = br[j - 1]; }
          bp[k] = i32(o); bh[k] = h; br[k] = rest;
          if (cnt < 4) { cnt++; }`)}
  if (cnt == 0) { return; }
  let base = u32(sadd(SC_requests, cnt));
  ss(S_dReqBase + to, i32(base));
  ss(S_dReqCnt + to, cnt);
  for (var j = 0u; j < u32(cnt); j++) {
    ss(S_reqD + base + j, i32(to));
    ss(S_reqP + base + j, bp[j]);
    ss(S_reqH + base + j, bitcast<i32>(bh[j]));
    ss(S_reqRest + base + j, br[j]);
    ss(S_reqOrd + base + j, i32(j));
  }`));
  add(def('braceGrant', 'reqs', {}, `let R = u32(sl(SC_requests));
  if (i >= R) { return; }
  let p = sl(S_reqP + i);
  let h = bitcast<u32>(sl(S_reqH + i));
  let dc = cid(u32(sl(S_reqD + i)));
  var rank = 0;
  for (var j = 0u; j < R; j++) {
    if (j == i || sl(S_reqP + j) != p) { continue; }
    let hj = bitcast<u32>(sl(S_reqH + j));
    if (hj < h || (hj == h && cid(u32(sl(S_reqD + j))) < dc)) { rank++; }
  }
  var jj = -1;
  var seen = 0;
  for (var k = 0u; k < 4u; k++) {
    if (brace(k, u32(p)) >= 0) { continue; }
    if (seen == rank) { jj = i32(k); break; }
    seen++;
  }
  ss(S_reqJ + i, jj);`));
  add(def('braceWrite', 'reqs', {}, `let R = u32(sl(SC_requests));
  if (i >= R) { return; }
  let jj = sl(S_reqJ + i);
  if (jj < 0) { return; }
  let p = u32(sl(S_reqP + i));
  let d = u32(sl(S_reqD + i));
  let rest = sl(S_reqRest + i);
  C[O_brace0 + u32(jj) * CAP + p] = i32(d);
  C[O_braceRest0 + u32(jj) * CAP + p] = rest;
  let base = u32(sl(S_dReqBase + d));
  let ord = u32(sl(S_reqOrd + i));
  var jd = 0u;
  for (var k = 0u; k < ord; k++) { if (sl(S_reqJ + base + k) >= 0) { jd++; } }
  C[O_brace0 + jd * CAP + d] = i32(p);
  C[O_braceRest0 + jd * CAP + d] = rest;`));
  add(def('divEnd', 'one', {}, 'ss(SC_nextCid, bitcast<i32>(bitcast<u32>(sl(SC_firstNew)) + u32(sl(SC_placed))));'));

  // ---- snow: the scheduled patch (one thread)
  add(def('snow', 'one', {}, `let t = step_();
  if (!(t > 0u && umod(t, u32(P.patchEvery)) == 0u && sl(SC_reservoir) >= P.patchFood)) { return; }
  let rnd = roamHash(seed_(), t, 0u, CH_PATCH);
  let rndY = roamHash(seed_(), t, 0u, CH_PATCH_Y);
  let amount = P.patchFood;
  let vx = i32(umod(rnd, CX));
  let vz = i32(umod(rnd >> 16u, CZ));
  let vy = P.snowLo + i32(umod(rndY, u32(CYI - P.snowLo)));
  let r = P.patchRadius;
  var k = 0;
  for (var oy = -r; oy <= r; oy++) { for (var oz = -r; oz <= r; oz++) { for (var ox = -r; ox <= r; ox++) {
    if (ox * ox + oy * oy + oz * oz > r * r) { continue; }
    let yy = vy + oy;
    if (yy < 0 || yy >= CYI) { continue; }
    k++;
  } } }
  let each = udiv(u32(amount), u32(k));
  for (var oy = -r; oy <= r; oy++) { for (var oz = -r; oz <= r; oz++) { for (var ox = -r; ox <= r; ox++) {
    if (ox * ox + oy * oy + oz * oz > r * r) { continue; }
    let yy = vy + oy;
    if (yy < 0 || yy >= CYI) { continue; }
    let v = (u32(yy) * CZ + (bitcast<u32>(vz + oz) & (CZ - 1u))) * CX + (bitcast<u32>(vx + ox) & (CX - 1u));
    wst(v, wl(v) + each);
  } } }
  let c = (u32(vy) * CZ + u32(vz)) * CX + u32(vx);
  wst(c, wl(c) + u32(amount) - each * u32(k));
  ss(SC_reservoir, sl(SC_reservoir) - amount);`));

  // ---- fieldsStep
  add(def('sink', 'vox', {}, `let w = wl(i);
  if (w == 0u) { ss(S_down + i, 0); return; }
  let p = w * u32(P.sinkQ10);
  let fr = p & 1023u;
  var dn = p >> 10u;
  if (fr != 0u && (roamHash(seed_(), step_(), i, CH_SINK) & 1023u) < fr) { dn++; }
  ss(S_down + i, i32(dn));`));
  add(def('sinkApply', 'vox', {}, `var above = 0u;
  if (i + LAYER < NV) { above = u32(sl(S_down + i + LAYER)); }
  wst(i, wl(i) - u32(sl(S_down + i)) + above);`));
  add(def('settle', 'tiles', A, `let ti = i;
  let tz = ti / SIZE;
  let tx = ti % SIZE;
  let f = fl(ti);
  let rq = u32(P.recycleQ16);
  var b = 0u;
  if (f > 0u && rq > 0u) {
    let lo = (f & 0xffffu) * rq;
    b = (f >> 16u) * rq + (lo >> 16u);
    if ((roamHash(seed_(), step_(), ti, CH_RECYCLE) & 0xffffu) < (lo & 0xffffu)) { b++; }
  }
  let v0 = (tz >> 1u) * CX + (tx >> 1u);
  let dn = u32(sl(S_down + v0));
  let k0 = roamHash(seed_(), step_(), v0, CH_SETTLE) & 3u;
  let idx = ((tz & 1u) << 1u) | (tx & 1u);
  fst(ti, f - b + (dn >> 2u) + select(0u, 1u, ((idx - k0) & 3u) < (dn & 3u)));
  if (b != 0u) { sadd(SC_reservoir, i32(b)); }`));
  add(def('scentSrc', 'vox', {}, `var f = wl(i);
  if (i < LAYER) {
    let vx = i % CX;
    let vz = i / CX;
    let t0 = (2u * vz) * SIZE + 2u * vx;
    f += fl(t0) + fl(t0 + 1u) + fl(t0 + SIZE) + fl(t0 + SIZE + 1u);
  }
  ss(S_src + i, i32(min(f, SCENT_FOOD_CAP) * SCENT_SCALE));`));
  add(def('scentPass', 'vox', {}, `let a = U.a;
  let b = U.b;
  let vx = i % CX;
  let vz = (i / CX) % CZ;
  let vy = i / LAYER;
  let row = i - vx;
  let xp = row + ((vx + 1u) & (CX - 1u));
  let xm = row + ((vx + CX - 1u) & (CX - 1u));
  let zp = (vy * CZ + ((vz + 1u) & (CZ - 1u))) * CX + vx;
  let zm = (vy * CZ + ((vz + CZ - 1u) & (CZ - 1u))) * CX + vx;
  var yp = i; if (vy + 1u < CY) { yp = i + LAYER; }
  var ym = i; if (vy > 0u) { ym = i - LAYER; }
  let m = (6u * SN[a + i] + SN[a + xp] + SN[a + xm] + SN[a + zp] + SN[a + zm] + SN[a + yp] + SN[a + ym]) / 12u;
  let v = m - (m >> u32(P.scentDecayShift)) + u32(sl(S_src + i));
  SN[b + i] = min(v, SCENT_MAX);`));
  add(def('scentCopy', 'vox', {}, 'SN[i] = SN[NV + i];'));

  add(def('tick', 'one', {}, 'ss(SC_step, bitcast<i32>(step_() + 1u));'));

  // ---- render pack (no readback): R3_RENDER_STRIDE words a slot. The body below writes words 0 to 7 by name (the
  // record render-layout.ts describes), so a stride other than 8 must change it too: refused here rather than packed short.
  if (R3_RENDER_STRIDE !== 8) throw new Error(`softroam3d-gpu: the pack pass writes 8 words a slot, R3_RENDER_STRIDE is ${R3_RENDER_STRIDE}`);
  add(def('pack', 'cells', {}, `let o = i * ${R3_RENDER_STRIDE}u;
  if (!alive(i)) { for (var k = 0u; k < ${R3_RENDER_STRIDE}u; k++) { RD[o + k] = 0; } return; }
  RD[o] = C[O_x + i]; RD[o + 1u] = C[O_y + i]; RD[o + 2u] = C[O_z + i];
  RD[o + 3u] = 1 | ((C[O_kind + i] & 255) << 8u);
  RD[o + 4u] = C[O_store + i]; RD[o + 5u] = C[O_mother + i]; RD[o + 6u] = C[O_root + i]; RD[o + 7u] = C[O_cid + i];`));

  return out;
}
