/**
 * Vascularized Coacervate Tissue ("3 + 1") — Bit-Exact Integer WGSL Compute Shaders.
 *
 * Line-for-line mirror of `TissueSim` in `kernel.ts`:
 *   - ZERO floating-point arithmetic.
 *   - ZERO atomics.
 *   - 5 storage buffers + 1 uniform buffer (WebGPU universal limit is 8 storage buffers):
 *       binding(0) uniform Params (112 u32s = 448 bytes, 16-byte aligned)
 *       binding(1) storage stepBuf: [0]=step
 *       binding(2) storage state:   A[0..N-1], F[N..2N-1], W[2N..7N-1], G[7N..8N-1] (u32)
 *       binding(3) storage state2:  ping-pong state (u32)
 *       binding(4) storage scratch: mu[0..5N-1], jE[5N..10N-1], jS[10N..15N-1],
 *                                   jAE[15N..16N-1], jAS[16N..17N-1], jFE[17N..18N-1], jFS[18N..19N-1] (i32)
 *       binding(5) storage flow:    pressure[0..N-1], gE[N..2N-1], gS[2N..3N-1],
 *                                   fluxE[3N..4N-1], fluxS[4N..5N-1], shear[5N..6N-1] (i32)
 */

export const TISSUE_WG = 64;

export const TISSUE_SHADER_WGSL = /* wgsl */ `
const PHASES: u32 = 5u;
const SCALE: u32 = 1024u;
const BASELINE_GENE: u32 = 0x80808080u;
const PH_C1: u32 = 0u;
const PH_C2: u32 = 1u;
const PH_H1: u32 = 2u;
const PH_H2: u32 = 3u;
const PH_M: u32 = 4u;

struct Params {
  width: u32,
  height: u32,
  seed: u32,
  kPackQ16: u32,
  noiseQ8: u32,
  diffAQ16: u32,
  diffFQ16: u32,
  kLightQ16: u32,
  kCrossCoreQ16: u32,
  kCrossShellQ16: u32,
  kMortarQ16: u32,
  kMortarJuncQ16: u32,
  mCap: u32,
  shearGateK: u32,
  shearThresh: u32,
  kErodeQ16: u32,
  kWeatherQ16: u32,
  mutSwitchU32: u32,
  flowDrive: u32,
  flowPeriod: u32,
  flowUpdateEvery: u32,
  flowRelaxSweeps: u32,
  condOpen: u32,
  condCell: u32,
  condMortar: u32,
  advectSolubleQ16: u32,
  advectDropletQ16: u32,
  budCohesionMin: u32,
  pinK: u32,
  evolveGenes: u32,
  mutGeneU32: u32,
  mutGeneStep: u32,
  singleShell: u32,
  _pad0: u32,
  _pad1: u32,
  _pad2: u32,
  // 5-element arrays packed into array<vec4<u32>, 2> (each 8 u32s)
  bulkBVec: array<vec4<u32>, 2>,
  kappa6Vec: array<vec4<u32>, 2>,
  mobVec: array<vec4<u32>, 2>,
  diffWVec: array<vec4<u32>, 2>,
  kSynVec: array<vec4<u32>, 2>,
  kDegVec: array<vec4<u32>, 2>,
  // 25-element 5x5 chi matrix packed into 7 vec4<u32> (28 u32s)
  chiMat: array<vec4<u32>, 7>,
};

@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read_write> stepBuf: array<u32>;
@group(0) @binding(2) var<storage, read_write> state: array<u32>;
@group(0) @binding(3) var<storage, read_write> state2: array<u32>;
@group(0) @binding(4) var<storage, read_write> scratch: array<i32>;
@group(0) @binding(5) var<storage, read_write> flow: array<i32>;

fn getBulkB(m: u32) -> u32 { return params.bulkBVec[m >> 2u][m & 3u]; }
fn getKappa6(m: u32) -> u32 { return params.kappa6Vec[m >> 2u][m & 3u]; }
fn getMob(m: u32) -> u32 { return params.mobVec[m >> 2u][m & 3u]; }
fn getDiffW(m: u32) -> u32 { return params.diffWVec[m >> 2u][m & 3u]; }
fn getKSyn(m: u32) -> u32 { return params.kSynVec[m >> 2u][m & 3u]; }
fn getKDeg(m: u32) -> u32 { return params.kDegVec[m >> 2u][m & 3u]; }
fn getChi(m: u32, k: u32) -> u32 {
  let idx: u32 = m * PHASES + k;
  return params.chiMat[idx >> 2u][idx & 3u];
}

fn hash32(seed: u32, step: u32, tile: u32, ch: u32) -> u32 {
  var h: u32 = seed ^ (step * 0x9e3779b1u) ^ (tile * 0x85ebca6bu) ^ (ch * 0xc2b2ae35u);
  h = h ^ (h >> 16u);
  h = h * 0x7feb352du;
  h = h ^ (h >> 15u);
  h = h * 0x846ca68bu;
  h = h ^ (h >> 16u);
  return h;
}

fn mulStochQ16(val: u32, rateQ16: u32, rnd: u32) -> u32 {
  let hi: u32 = (val >> 16u) * rateQ16;
  let lo: u32 = (val & 0xffffu) * rateQ16 + (rnd & 0xffffu);
  return hi + (lo >> 16u);
}

fn traitQ8(byteVal: u32, lowQ8: u32, highQ8: u32) -> u32 {
  if (byteVal < 128u) {
    return lowQ8 + ((byteVal * (256u - lowQ8)) >> 7u);
  }
  return 256u + (((byteVal - 128u) * (highQ8 - 256u)) >> 7u);
}

fn invTraitQ8(byteVal: u32, lowQ8: u32, highQ8: u32) -> u32 {
  return traitQ8(255u - byteVal, lowQ8, highQ8);
}

fn currentDrive(step: u32) -> i32 {
  let d: i32 = i32(params.flowDrive);
  if (d == 0) { return 0; }
  if (params.flowPeriod == 0u) { return d; }
  if (((step / params.flowPeriod) & 1u) == 0u) { return d; }
  return -d;
}

fn tileConductance(tile: u32, offW: u32) -> i32 {
  let base: u32 = offW + tile * PHASES;
  let m: u32 = state[base + PH_M];
  let living: u32 = state[base + PH_C1] + state[base + PH_C2] + state[base + PH_H1] + state[base + PH_H2];
  let mFrac: u32 = min(m, SCALE);
  let lFrac: u32 = min(living, SCALE);
  let cOpen: u32 = params.condOpen;
  let cCell: u32 = params.condCell;
  let cMort: u32 = params.condMortar;
  let gAfterCell: u32 = cOpen - (((cOpen - cCell) * lFrac) >> 10u);
  let diffM: u32 = select(0u, gAfterCell - cMort, gAfterCell > cMort);
  let gFinal: u32 = gAfterCell - ((diffM * mFrac) >> 10u);
  return i32(max(cMort, gFinal));
}

// ---------------------------------------------------------------------------
// Darcy flow passes (exact periodic-torus integer red-black SOR)
// ---------------------------------------------------------------------------

@compute @workgroup_size(${TISSUE_WG})
fn flow_cond(@builtin(global_invocation_id) gid: vec3<u32>) {
  let W: u32 = params.width;
  let H: u32 = params.height;
  let N: u32 = W * H;
  let i: u32 = gid.x;
  if (i >= N) { return; }

  let x: u32 = i % W;
  let y: u32 = i / W;
  let xR: u32 = select(0u, x + 1u, x + 1u < W);
  let yD: u32 = select(0u, y + 1u, y + 1u < H);
  let iE: u32 = y * W + xR;
  let iS: u32 = yD * W + x;

  let drive: i32 = currentDrive(stepBuf[0]);
  if (drive == 0) {
    flow[i] = 0;
    flow[N + i] = i32(params.condOpen);
    flow[2u * N + i] = i32(params.condOpen);
    flow[3u * N + i] = 0;
    flow[4u * N + i] = 0;
    flow[5u * N + i] = 0;
    return;
  }

  let offW: u32 = 2u * N;
  let gi: i32 = tileConductance(i, offW);
  let ge: i32 = tileConductance(iE, offW);
  let gs: i32 = tileConductance(iS, offW);
  flow[N + i] = min(gi, ge);
  flow[2u * N + i] = min(gi, gs);
}

fn relaxColor(i: u32, color: u32) {
  let W: u32 = params.width;
  let H: u32 = params.height;
  let N: u32 = W * H;
  if (i >= N) { return; }

  let x: u32 = i % W;
  let y: u32 = i / W;
  if (((x + y) & 1u) != color) { return; }

  let drive: i32 = currentDrive(stepBuf[0]);
  if (drive == 0) { return; }

  let xL: u32 = select(W - 1u, x - 1u, x > 0u);
  let xR: u32 = select(0u, x + 1u, x + 1u < W);
  let yU: u32 = select(H - 1u, y - 1u, y > 0u);
  let yD: u32 = select(0u, y + 1u, y + 1u < H);

  let iL: u32 = y * W + xL;
  let iR: u32 = y * W + xR;
  let iU: u32 = yU * W + x;
  let iD: u32 = yD * W + x;

  let gL: i32 = flow[N + iL];
  let gR: i32 = flow[N + i];
  let gU: i32 = flow[2u * N + iU];
  let gD: i32 = flow[2u * N + i];
  let denom: i32 = gL + gR + gU + gD;

  let rhs: i32 = gL * flow[iL] + gR * flow[iR] + gU * flow[iU] + gD * flow[iD] + (gL - gR) * drive;
  let tgt: i32 = rhs / denom;
  let cur: i32 = flow[i];
  let next: i32 = cur + (((tgt - cur) * 3) >> 1u) - (cur >> 9u);
  flow[i] = clamp(next, -65536, 65536);
}

@compute @workgroup_size(${TISSUE_WG})
fn flow_relax_red(@builtin(global_invocation_id) gid: vec3<u32>) {
  relaxColor(gid.x, 0u);
}

@compute @workgroup_size(${TISSUE_WG})
fn flow_relax_black(@builtin(global_invocation_id) gid: vec3<u32>) {
  relaxColor(gid.x, 1u);
}

@compute @workgroup_size(${TISSUE_WG})
fn flow_flux(@builtin(global_invocation_id) gid: vec3<u32>) {
  let W: u32 = params.width;
  let H: u32 = params.height;
  let N: u32 = W * H;
  let i: u32 = gid.x;
  if (i >= N) { return; }

  let drive: i32 = currentDrive(stepBuf[0]);
  if (drive == 0) {
    flow[3u * N + i] = 0;
    flow[4u * N + i] = 0;
    return;
  }

  let x: u32 = i % W;
  let y: u32 = i / W;
  let xR: u32 = select(0u, x + 1u, x + 1u < W);
  let yD: u32 = select(0u, y + 1u, y + 1u < H);
  let iE: u32 = y * W + xR;
  let iS: u32 = yD * W + x;

  let dpE: i32 = flow[i] - flow[iE] + drive;
  let dpS: i32 = flow[i] - flow[iS];
  flow[3u * N + i] = (flow[N + i] * dpE) >> 8u;
  flow[4u * N + i] = (flow[2u * N + i] * dpS) >> 8u;
}

@compute @workgroup_size(${TISSUE_WG})
fn flow_shear(@builtin(global_invocation_id) gid: vec3<u32>) {
  let W: u32 = params.width;
  let H: u32 = params.height;
  let N: u32 = W * H;
  let i: u32 = gid.x;
  if (i >= N) { return; }

  let x: u32 = i % W;
  let y: u32 = i / W;
  let xL: u32 = select(W - 1u, x - 1u, x > 0u);
  let yU: u32 = select(H - 1u, y - 1u, y > 0u);

  let fxL: i32 = flow[3u * N + y * W + xL];
  let fxR: i32 = flow[3u * N + i];
  let fyU: i32 = flow[4u * N + yU * W + x];
  let fyD: i32 = flow[4u * N + i];

  let avgX: u32 = u32(abs(fxL)) + u32(abs(fxR));
  let avgY: u32 = u32(abs(fyU)) + u32(abs(fyD));
  flow[5u * N + i] = i32((avgX + avgY) >> 1u);
}

// ---------------------------------------------------------------------------
// Main simulation passes (bit-exact mirror of TissueSim.step)
// ---------------------------------------------------------------------------

@compute @workgroup_size(1)
fn pass0_tick() {
  stepBuf[0] = stepBuf[0] + 1u;
}

@compute @workgroup_size(${TISSUE_WG})
fn pass1_chem(@builtin(global_invocation_id) gid: vec3<u32>) {
  let N: u32 = params.width * params.height;
  let i: u32 = gid.x;
  if (i >= N) { return; }

  let offF: u32 = N;
  let offW: u32 = 2u * N;
  let offG: u32 = 7u * N;
  let step: u32 = stepBuf[0];
  let seed: u32 = params.seed;
  let base: u32 = offW + i * PHASES;

  var a: u32 = state[i];
  var f: u32 = state[offF + i];

  let c1_0: u32 = state[base + PH_C1];
  let c2_0: u32 = state[base + PH_C2];
  let h1_0: u32 = state[base + PH_H1];
  let h2_0: u32 = state[base + PH_H2];
  let m_0: u32 = state[base + PH_M];

  let geneWord: u32 = state[offG + i];
  let gMortarByte: u32 = select(128u, geneWord & 0xffu, params.evolveGenes != 0u);
  let gShellByte: u32 = select(128u, (geneWord >> 8u) & 0xffu, params.evolveGenes != 0u);
  let gBudByte: u32 = select(128u, (geneWord >> 24u) & 0xffu, params.evolveGenes != 0u);

  let mortarMultQ8: u32 = traitQ8(gMortarByte, 56u, 620u);
  let shellMultQ8: u32 = traitQ8(gShellByte, 128u, 448u);
  let coreTradeQ8: u32 = invTraitQ8(gShellByte, 208u, 304u);
  let erodeMultQ8: u32 = traitQ8(gBudByte, 128u, 448u);

  let shade: u32 = c1_0 + c2_0 + ((h1_0 + h2_0) >> 2u) + m_0;
  let solvQ10: u32 = select(0u, SCALE - shade, shade < SCALE);

  // 1a. Light activation A -> F
  if (a > 0u && params.kLightQ16 > 0u && solvQ10 > 0u) {
    let lightRateQ16: u32 = (params.kLightQ16 * solvQ10) >> 10u;
    var dAF: u32 = mulStochQ16(a, lightRateQ16, hash32(seed, step, i, 10u));
    if (dAF > a) { dAF = a; }
    a = a - dAF;
    f = f + dAF;
  }

  // 1b. Hydrolysis W[0..3] -> A
  let f0: u32 = f;
  for (var m: u32 = 0u; m < 4u; m = m + 1u) {
    var wm: u32 = state[base + m];
    if (wm == 0u) { continue; }
    var dWA: u32 = mulStochQ16(wm, getKDeg(m), hash32(seed, step, i, 20u + m));
    if (dWA > wm) { dWA = wm; }
    wm = wm - dWA;
    a = a + dWA;
    state[base + m] = wm;
  }

  // 1c. Mortar shear erosion & slow abiotic weathering M -> A
  let sh: u32 = u32(max(0, flow[5u * N + i]));
  if (m_0 > 0u) {
    var mCur: u32 = m_0;
    if (params.kErodeQ16 > 0u && sh > params.shearThresh) {
      let excess: u32 = min(1024u, sh - params.shearThresh);
      let effKErode: u32 = min(65536u, (params.kErodeQ16 * erodeMultQ8) >> 8u);
      let erodeRate: u32 = min(65536u, (effKErode * excess) >> 8u);
      var dEr: u32 = mulStochQ16(mCur, erodeRate, hash32(seed, step, i, 26u));
      if (dEr > mCur) { dEr = mCur; }
      mCur = mCur - dEr;
      a = a + dEr;
    }
    if (mCur > 0u && params.kWeatherQ16 > 0u) {
      var dWe: u32 = mulStochQ16(mCur, params.kWeatherQ16, hash32(seed, step, i, 27u));
      if (dWe > mCur) { dWe = mCur; }
      mCur = mCur - dWe;
      a = a + dWe;
    }
    state[base + PH_M] = mCur;
  }

  // 1d. Symmetric synthesis demands from f0
  var synDem: array<u32, 5>;
  for (var m: u32 = 0u; m < PHASES; m = m + 1u) { synDem[m] = 0u; }
  var demSum: u32 = 0u;

  let c1Cap: u32 = min(1536u, c1_0);
  let c2Cap: u32 = min(1536u, c2_0);
  let cTotCap: u32 = min(1536u, c1_0 + c2_0);
  let h1Cap: u32 = min(1536u, h1_0);
  let h2Cap: u32 = min(1536u, h2_0);
  let hTot0: u32 = h1_0 + h2_0;
  let hTotCap: u32 = min(1536u, hTot0);

  if (f0 > 0u) {
    let f0Clamped: u32 = min(0xffffu, f0);
    let effKSynC1: u32 = (getKSyn(PH_C1) * coreTradeQ8) >> 8u;
    let effKSynC2: u32 = (getKSyn(PH_C2) * coreTradeQ8) >> 8u;
    let effKCrossShell: u32 = (params.kCrossShellQ16 * shellMultQ8) >> 8u;

    if (c1_0 > 0u) {
      let selfQ10: u32 = (c1Cap * c1Cap) >> 10u;
      let crossQ10: u32 = (c1Cap * c2Cap) >> 10u;
      let rateQ16: u32 = min(65536u, ((effKSynC1 * selfQ10) >> 10u) + ((params.kCrossCoreQ16 * crossQ10) >> 10u));
      let demQ8: u32 = (f0Clamped * rateQ16) >> 8u;
      synDem[PH_C1] = demQ8;
      demSum = demSum + demQ8;
    }
    if (c2_0 > 0u) {
      let selfQ10: u32 = (c2Cap * c2Cap) >> 10u;
      let crossQ10: u32 = (c2Cap * c1Cap) >> 10u;
      let rateQ16: u32 = min(65536u, ((effKSynC2 * selfQ10) >> 10u) + ((params.kCrossCoreQ16 * crossQ10) >> 10u));
      let demQ8: u32 = (f0Clamped * rateQ16) >> 8u;
      synDem[PH_C2] = demQ8;
      demSum = demSum + demQ8;
    }
    if (h1_0 > 0u) {
      let selfQ10: u32 = (h1Cap * h1Cap) >> 10u;
      let crossQ10: u32 = (h1Cap * cTotCap) >> 10u;
      let rateQ16: u32 = min(65536u, ((getKSyn(PH_H1) * selfQ10) >> 10u) + ((effKCrossShell * crossQ10) >> 10u));
      let demQ8: u32 = (f0Clamped * rateQ16) >> 8u;
      synDem[PH_H1] = demQ8;
      demSum = demSum + demQ8;
    }
    if (h2_0 > 0u) {
      let selfQ10: u32 = (h2Cap * h2Cap) >> 10u;
      let crossQ10: u32 = (h2Cap * cTotCap) >> 10u;
      let rateQ16: u32 = min(65536u, ((getKSyn(PH_H2) * selfQ10) >> 10u) + ((effKCrossShell * crossQ10) >> 10u));
      let demQ8: u32 = (f0Clamped * rateQ16) >> 8u;
      synDem[PH_H2] = demQ8;
      demSum = demSum + demQ8;
    }

    let mCur: u32 = state[base + PH_M];
    if ((params.kMortarQ16 > 0u || params.kMortarJuncQ16 > 0u) && hTot0 >= 96u && cTotCap < 256u && mCur < params.mCap) {
      let lowShearQ10: u32 = (params.shearGateK * 1024u) / (params.shearGateK + sh);
      let rimQ10: u32 = min(1024u, hTotCap);
      let seamQ10: u32 = min(1024u, (h1Cap * h2Cap) >> 8u);
      let wallSeedQ10: u32 = min(1024u, (hTotCap * min(1024u, mCur)) >> 9u);
      let juncQ10: u32 = max(seamQ10, wallSeedQ10);

      let effKMortar: u32 = min(65536u, (params.kMortarQ16 * mortarMultQ8) >> 8u);
      let effKMortarJunc: u32 = min(65536u, (params.kMortarJuncQ16 * mortarMultQ8) >> 8u);
      let baseRate: u32 = (effKMortar * rimQ10) >> 10u;
      let juncRate: u32 = (effKMortarJunc * juncQ10) >> 10u;
      let rateQ16: u32 = min(65536u, ((baseRate + juncRate) * lowShearQ10) >> 10u);
      let demQ8: u32 = (f0Clamped * rateQ16) >> 8u;
      synDem[PH_M] = demQ8;
      demSum = demSum + demQ8;
    }
  }

  var livingSynth: u32 = 0u;
  if (demSum > 0u && f0 > 0u) {
    let f0Q8: u32 = min(0xffffu, f0) << 8u;
    var fLeft: u32 = f0;
    let m0: u32 = hash32(seed, step, i, 35u) % PHASES;
    for (var off: u32 = 0u; off < PHASES; off = off + 1u) {
      if (fLeft == 0u) { break; }
      let m: u32 = (m0 + off) % PHASES;
      let dem: u32 = synDem[m];
      if (dem == 0u) { continue; }
      var effQ8: u32 = dem;
      if (demSum > f0Q8) {
        let num: u32 = f0Q8 >> 8u;
        let den: u32 = max(1u, demSum >> 8u);
        let scaleQ16: u32 = min(65536u, (num << 16u) / den);
        effQ8 = mulStochQ16(dem, scaleQ16, 0u);
      }
      let rnd: u32 = hash32(seed, step, i, 40u + m) & 0xffu;
      var dFW: u32 = (effQ8 + rnd) >> 8u;
      if (dFW > fLeft) { dFW = fLeft; }
      if (m == PH_M) {
        let mNow: u32 = state[base + PH_M];
        let head: u32 = select(0u, params.mCap - mNow, mNow < params.mCap);
        if (dFW > head) { dFW = head; }
      } else {
        livingSynth = livingSynth + dFW;
      }
      fLeft = fLeft - dFW;
      f = f - dFW;
      state[base + m] = state[base + m] + dFW;
    }
  }

  // 1e. Rare conserved identity switches
  if (params.mutSwitchU32 > 0u && hash32(seed, step, i, 55u) < params.mutSwitchU32) {
    let which: u32 = hash32(seed, step, i, 56u) & 1u;
    if (which == 0u) {
      let c1: u32 = state[base + PH_C1];
      let c2: u32 = state[base + PH_C2];
      if (c1 >= 32u && c1 >= c2) {
        let q: u32 = c1 >> 2u;
        state[base + PH_C1] = c1 - q;
        state[base + PH_C2] = c2 + q;
      } else if (c2 >= 32u) {
        let q: u32 = c2 >> 2u;
        state[base + PH_C2] = c2 - q;
        state[base + PH_C1] = c1 + q;
      }
    } else if (params.singleShell == 0u) {
      let h1: u32 = state[base + PH_H1];
      let h2: u32 = state[base + PH_H2];
      if (h1 >= 32u && h1 >= h2) {
        let q: u32 = h1 >> 2u;
        state[base + PH_H1] = h1 - q;
        state[base + PH_H2] = h2 + q;
      } else if (h2 >= 32u) {
        let q: u32 = h2 >> 2u;
        state[base + PH_H2] = h2 - q;
        state[base + PH_H1] = h1 + q;
      }
    }
  }

  // 1f. Heritable genome mutation during active synthesis
  if (livingSynth > 0u && params.mutGeneU32 > 0u && hash32(seed, step, i, 60u) < params.mutGeneU32) {
    let rm: u32 = hash32(seed, step, i, 61u);
    let traitIdx: u32 = rm & 3u;
    let span: u32 = params.mutGeneStep * 2u + 1u;
    var delta: i32 = i32((rm >> 8u) % span) - i32(params.mutGeneStep);
    if (delta == 0) { delta = 1; }
    let shift: u32 = traitIdx << 3u;
    let curByte: i32 = i32((geneWord >> shift) & 0xffu);
    let nextByte: u32 = u32(clamp(curByte + delta, 8, 248)) & 0xffu;
    let mask: u32 = ~(0xffu << shift);
    state[offG + i] = (geneWord & mask) | (nextByte << shift);
  }

  state[i] = a;
  state[offF + i] = f;
}

@compute @workgroup_size(${TISSUE_WG})
fn pass2_mu(@builtin(global_invocation_id) gid: vec3<u32>) {
  let W: u32 = params.width;
  let H: u32 = params.height;
  let N: u32 = W * H;
  let i: u32 = gid.x;
  if (i >= N) { return; }

  let x: u32 = i % W;
  let y: u32 = i / W;
  let xL: u32 = select(W - 1u, x - 1u, x > 0u);
  let xR: u32 = select(0u, x + 1u, x + 1u < W);
  let yU: u32 = select(H - 1u, y - 1u, y > 0u);
  let yD: u32 = select(0u, y + 1u, y + 1u < H);

  let offW: u32 = 2u * N;
  let offG: u32 = 7u * N;
  let base: u32 = i * PHASES;

  let gMosaicByte: u32 = select(128u, (state[offG + i] >> 16u) & 0xffu, params.evolveGenes != 0u);
  let mosaicMultQ8: u32 = traitQ8(gMosaicByte, 48u, 620u);

  var wTot: u32 = 0u;
  for (var m: u32 = 0u; m < PHASES; m = m + 1u) {
    wTot = wTot + state[offW + base + m];
  }
  let cTotCap: u32 = min(4096u, wTot);

  var f1Q10: i32 = 0;
  var term2: i32 = 0;
  var packTerm: i32 = 0;
  if (cTotCap < 1024u) {
    var bBarQ16: u32 = 0u;
    for (var j: u32 = 0u; j < PHASES; j = j + 1u) {
      bBarQ16 = bBarQ16 + ((state[offW + base + j] * getBulkB(j)) >> 10u);
    }
    let oneMinus: i32 = 1024 - i32(cTotCap);
    let u1: i32 = (i32(cTotCap) * oneMinus) >> 10u;
    f1Q10 = (u1 * oneMinus) >> 10u;
    let f2Q10: i32 = (oneMinus * (1024 - 3 * i32(cTotCap))) >> 10u;
    term2 = (i32(bBarQ16) * f2Q10) >> 17u;
  } else {
    packTerm = (i32(params.kPackQ16) * (i32(cTotCap) - 1024)) >> 16u;
  }

  let yU0: u32 = yU * W;
  let y0: u32 = y * W;
  let yD0: u32 = yD * W;

  for (var m: u32 = 0u; m < PHASES; m = m + 1u) {
    let wmCap: u32 = min(4096u, state[offW + base + m]);
    let card: u32 =
      min(4096u, state[offW + (y0 + xR) * PHASES + m]) +
      min(4096u, state[offW + (y0 + xL) * PHASES + m]) +
      min(4096u, state[offW + (yD0 + x) * PHASES + m]) +
      min(4096u, state[offW + (yU0 + x) * PHASES + m]);
    let diag: u32 =
      min(4096u, state[offW + (yU0 + xL) * PHASES + m]) +
      min(4096u, state[offW + (yU0 + xR) * PHASES + m]) +
      min(4096u, state[offW + (yD0 + xL) * PHASES + m]) +
      min(4096u, state[offW + (yD0 + xR) * PHASES + m]);
    let lap9Raw: i32 = i32(4u * card + diag) - i32(20u * wmCap);
    let lapClamped: i32 = clamp(lap9Raw, -65536, 65536);
    let lapTerm: i32 = (i32(getKappa6(m)) * lapClamped) >> 16u;

    var bulkTerm: i32 = packTerm;
    if (cTotCap < 1024u) {
      let term1: i32 = (i32(getBulkB(m)) * f1Q10) >> 17u;
      bulkTerm = term1 + term2;
    }

    var chiTerm: i32 = 0;
    for (var k: u32 = 0u; k < PHASES; k = k + 1u) {
      if (k == m) { continue; }
      let wkCap: i32 = i32(min(2048u, state[offW + base + k]));
      var chiMK: u32 = getChi(m, k);
      if (m >= PH_H1 && k >= PH_H1 && chiMK > 0u) {
        chiMK = min(262144u, (chiMK * mosaicMultQ8) >> 8u);
      }
      chiTerm = chiTerm + ((i32(chiMK) * wkCap) >> 16u);
    }

    scratch[base + m] = bulkTerm + chiTerm - lapTerm;
  }
}

@compute @workgroup_size(${TISSUE_WG})
fn pass3_flux(@builtin(global_invocation_id) gid: vec3<u32>) {
  let W: u32 = params.width;
  let H: u32 = params.height;
  let N: u32 = W * H;
  let i: u32 = gid.x;
  if (i >= N) { return; }

  let x: u32 = i % W;
  let y: u32 = i / W;
  let xR: u32 = select(0u, x + 1u, x + 1u < W);
  let yD: u32 = select(0u, y + 1u, y + 1u < H);
  let iE: u32 = y * W + xR;
  let iS: u32 = yD * W + x;

  let offF: u32 = N;
  let offW: u32 = 2u * N;
  let offG: u32 = 7u * N;
  let offJE: u32 = 5u * N;
  let offJS: u32 = 10u * N;
  let offJAE: u32 = 15u * N;
  let offJAS: u32 = 16u * N;
  let offJFE: u32 = 17u * N;
  let offJFS: u32 = 18u * N;

  let step: u32 = stepBuf[0];
  let seed: u32 = params.seed;
  let base: u32 = i * PHASES;
  let baseE: u32 = iE * PHASES;
  let baseS: u32 = iS * PHASES;

  let fx: i32 = flow[3u * N + i];
  let fy: i32 = flow[4u * N + i];

  // 3a. Soluble A & F East edge
  {
    let rA: u32 = hash32(seed, step, i, 200u);
    let rF: u32 = hash32(seed, step, i, 202u);
    let advRateQ16: u32 = select(0u, min(16384u, (u32(abs(fx)) * params.advectSolubleQ16) >> 8u), params.advectSolubleQ16 > 0u);

    let aI: u32 = state[i];
    let aE: u32 = state[iE];
    let dA: i32 = i32(aI) - i32(aE);
    let diffA: i32 = i32(params.diffAQ16) * (dA >> 16u) + ((i32(params.diffAQ16) * (dA & 0xffff) + i32(rA & 0xffffu)) >> 16u);
    var advA: i32 = 0;
    if (advRateQ16 > 0u) {
      if (fx > 0) { advA = i32(mulStochQ16(aI, advRateQ16, rA >> 16u)); }
      else { advA = -i32(mulStochQ16(aE, advRateQ16, rA >> 16u)); }
    }
    scratch[offJAE + i] = clamp(diffA + advA, -i32(aE >> 2u), i32(aI >> 2u));

    let fI: u32 = state[offF + i];
    let fE: u32 = state[offF + iE];
    let dF: i32 = i32(fI) - i32(fE);
    let diffF: i32 = i32(params.diffFQ16) * (dF >> 16u) + ((i32(params.diffFQ16) * (dF & 0xffff) + i32(rF & 0xffffu)) >> 16u);
    var advF: i32 = 0;
    if (advRateQ16 > 0u) {
      if (fx > 0) { advF = i32(mulStochQ16(fI, advRateQ16, rF >> 16u)); }
      else { advF = -i32(mulStochQ16(fE, advRateQ16, rF >> 16u)); }
    }
    scratch[offJFE + i] = clamp(diffF + advF, -i32(fE >> 2u), i32(fI >> 2u));
  }

  // 3a. Soluble A & F South edge
  {
    let rA: u32 = hash32(seed, step, i, 201u);
    let rF: u32 = hash32(seed, step, i, 203u);
    let advRateQ16: u32 = select(0u, min(16384u, (u32(abs(fy)) * params.advectSolubleQ16) >> 8u), params.advectSolubleQ16 > 0u);

    let aI: u32 = state[i];
    let aS: u32 = state[iS];
    let dA: i32 = i32(aI) - i32(aS);
    let diffA: i32 = i32(params.diffAQ16) * (dA >> 16u) + ((i32(params.diffAQ16) * (dA & 0xffff) + i32(rA & 0xffffu)) >> 16u);
    var advA: i32 = 0;
    if (advRateQ16 > 0u) {
      if (fy > 0) { advA = i32(mulStochQ16(aI, advRateQ16, rA >> 16u)); }
      else { advA = -i32(mulStochQ16(aS, advRateQ16, rA >> 16u)); }
    }
    scratch[offJAS + i] = clamp(diffA + advA, -i32(aS >> 2u), i32(aI >> 2u));

    let fI: u32 = state[offF + i];
    let fS: u32 = state[offF + iS];
    let dF: i32 = i32(fI) - i32(fS);
    let diffF: i32 = i32(params.diffFQ16) * (dF >> 16u) + ((i32(params.diffFQ16) * (dF & 0xffff) + i32(rF & 0xffffu)) >> 16u);
    var advF: i32 = 0;
    if (advRateQ16 > 0u) {
      if (fy > 0) { advF = i32(mulStochQ16(fI, advRateQ16, rF >> 16u)); }
      else { advF = -i32(mulStochQ16(fS, advRateQ16, rF >> 16u)); }
    }
    scratch[offJFS + i] = clamp(diffF + advF, -i32(fS >> 2u), i32(fI >> 2u));
  }

  // 3b. Phase-separating species W[0..4] + Cohesive M-pinned Propagule Drift
  let livI: u32 = state[offW + base + PH_C1] + state[offW + base + PH_C2] + state[offW + base + PH_H1] + state[offW + base + PH_H2];
  let livE: u32 = state[offW + baseE + PH_C1] + state[offW + baseE + PH_C2] + state[offW + baseE + PH_H1] + state[offW + baseE + PH_H2];
  let livS: u32 = state[offW + baseS + PH_C1] + state[offW + baseS + PH_C2] + state[offW + baseS + PH_H1] + state[offW + baseS + PH_H2];

  let donorLivE: u32 = select(livE, livI, fx >= 0);
  let donorLivS: u32 = select(livS, livI, fy >= 0);
  let donorGeneE: u32 = select(state[offG + iE], state[offG + i], fx >= 0);
  let donorGeneS: u32 = select(state[offG + iS], state[offG + i], fy >= 0);

  let gBudE: u32 = select(128u, (donorGeneE >> 24u) & 0xffu, params.evolveGenes != 0u);
  let gBudS: u32 = select(128u, (donorGeneS >> 24u) & 0xffu, params.evolveGenes != 0u);
  let effPinKE: u32 = select(0u, max(4u, (params.pinK * traitQ8(gBudE, 48u, 720u)) >> 8u), params.pinK > 0u);
  let effPinKS: u32 = select(0u, max(4u, (params.pinK * traitQ8(gBudS, 48u, 720u)) >> 8u), params.pinK > 0u);

  let mEdgeE: u32 = state[offW + base + PH_M] + state[offW + baseE + PH_M];
  let mEdgeS: u32 = state[offW + base + PH_M] + state[offW + baseS + PH_M];
  let pinE_Q10: u32 = select(0u, (effPinKE * 1024u) / (effPinKE + min(16384u, mEdgeE)), effPinKE > 0u);
  let pinS_Q10: u32 = select(0u, (effPinKS * 1024u) / (effPinKS + min(16384u, mEdgeS)), effPinKS > 0u);

  let cohE_Q10: u32 = select(0u, min(1024u, ((donorLivE - params.budCohesionMin) << 10u) / 384u), donorLivE > params.budCohesionMin);
  let cohS_Q10: u32 = select(0u, min(1024u, ((donorLivS - params.budCohesionMin) << 10u) / 384u), donorLivS > params.budCohesionMin);

  let effPinCohE: u32 = (pinE_Q10 * cohE_Q10) >> 10u;
  let effPinCohS: u32 = (pinS_Q10 * cohS_Q10) >> 10u;

  let dropAdvE_Q16: u32 = select(
    0u,
    min(8192u, (((u32(abs(fx)) * params.advectDropletQ16) >> 8u) * effPinCohE) >> 10u),
    params.advectDropletQ16 > 0u && effPinCohE > 0u,
  );
  let dropAdvS_Q16: u32 = select(
    0u,
    min(8192u, (((u32(abs(fy)) * params.advectDropletQ16) >> 8u) * effPinCohS) >> 10u),
    params.advectDropletQ16 > 0u && effPinCohS > 0u,
  );

  for (var m: u32 = 0u; m < PHASES; m = m + 1u) {
    let wi: u32 = state[offW + base + m];
    let mui: i32 = scratch[base + m];
    let mobM: i32 = i32(getMob(m));
    let diffM: i32 = i32(getDiffW(m));
    let noiseScale: i32 = select(i32(params.noiseQ8), i32(params.noiseQ8 >> 3u), m == PH_M);

    // East
    {
      let we: u32 = state[offW + baseE + m];
      let r: u32 = hash32(seed, step, i, 100u + m * 2u);
      let nSigned: i32 = i32(r >> 16u) - 32768;
      let noiseQ16: i32 = select(0, (nSigned * noiseScale) >> 8u, noiseScale > 0);
      let dMu: i32 = clamp(mui - scratch[baseE + m], -65535, 65535);
      let dW: i32 = i32(wi) - i32(we);
      let diffHi: i32 = diffM * (dW >> 16u);
      let diffLo: i32 = diffM * (dW & 0xffff);
      let rawQ16: i32 = mobM * dMu + diffLo + noiseQ16 + i32(r & 0xffffu);
      var j: i32 = diffHi + (rawQ16 >> 16u);
      if (m < PH_M && dropAdvE_Q16 > 0u) {
        let rAdv: u32 = hash32(seed, step, i, 130u + m * 2u);
        if (fx > 0) { j = j + i32(mulStochQ16(wi, dropAdvE_Q16, rAdv)); }
        else { j = j - i32(mulStochQ16(we, dropAdvE_Q16, rAdv)); }
      }
      scratch[offJE + base + m] = clamp(j, -i32(we >> 2u), i32(wi >> 2u));
    }

    // South
    {
      let ws: u32 = state[offW + baseS + m];
      let r: u32 = hash32(seed, step, i, 101u + m * 2u);
      let nSigned: i32 = i32(r >> 16u) - 32768;
      let noiseQ16: i32 = select(0, (nSigned * noiseScale) >> 8u, noiseScale > 0);
      let dMu: i32 = clamp(mui - scratch[baseS + m], -65535, 65535);
      let dW: i32 = i32(wi) - i32(ws);
      let diffHi: i32 = diffM * (dW >> 16u);
      let diffLo: i32 = diffM * (dW & 0xffff);
      let rawQ16: i32 = mobM * dMu + diffLo + noiseQ16 + i32(r & 0xffffu);
      var j: i32 = diffHi + (rawQ16 >> 16u);
      if (m < PH_M && dropAdvS_Q16 > 0u) {
        let rAdv: u32 = hash32(seed, step, i, 131u + m * 2u);
        if (fy > 0) { j = j + i32(mulStochQ16(wi, dropAdvS_Q16, rAdv)); }
        else { j = j - i32(mulStochQ16(ws, dropAdvS_Q16, rAdv)); }
      }
      scratch[offJS + base + m] = clamp(j, -i32(ws >> 2u), i32(wi >> 2u));
    }
  }
}

@compute @workgroup_size(${TISSUE_WG})
fn pass4_apply(@builtin(global_invocation_id) gid: vec3<u32>) {
  let W: u32 = params.width;
  let H: u32 = params.height;
  let N: u32 = W * H;
  let i: u32 = gid.x;
  if (i >= N) { return; }

  let x: u32 = i % W;
  let y: u32 = i / W;
  let xL: u32 = select(W - 1u, x - 1u, x > 0u);
  let xR: u32 = select(0u, x + 1u, x + 1u < W);
  let yU: u32 = select(H - 1u, y - 1u, y > 0u);
  let yD: u32 = select(0u, y + 1u, y + 1u < H);
  let iW: u32 = y * W + xL;
  let iE: u32 = y * W + xR;
  let iN: u32 = yU * W + x;
  let iS: u32 = yD * W + x;

  let offF: u32 = N;
  let offW: u32 = 2u * N;
  let offG: u32 = 7u * N;
  let offJE: u32 = 5u * N;
  let offJS: u32 = 10u * N;
  let offJAE: u32 = 15u * N;
  let offJAS: u32 = 16u * N;
  let offJFE: u32 = 17u * N;
  let offJFS: u32 = 18u * N;

  state2[i] = u32(i32(state[i]) - scratch[offJAE + i] + scratch[offJAE + iW] - scratch[offJAS + i] + scratch[offJAS + iN]);
  state2[offF + i] = u32(i32(state[offF + i]) - scratch[offJFE + i] + scratch[offJFE + iW] - scratch[offJFS + i] + scratch[offJFS + iN]);

  let base: u32 = i * PHASES;
  let baseW: u32 = iW * PHASES;
  let baseN: u32 = iN * PHASES;

  var wSelf: u32 = 0u;
  var wFromW: u32 = 0u;
  var wFromE: u32 = 0u;
  var wFromN: u32 = 0u;
  var wFromS: u32 = 0u;

  for (var m: u32 = 0u; m < PHASES; m = m + 1u) {
    let cur: u32 = state[offW + base + m];
    let jeOut: i32 = scratch[offJE + base + m];
    let jeIn: i32 = scratch[offJE + baseW + m];
    let jsOut: i32 = scratch[offJS + base + m];
    let jsIn: i32 = scratch[offJS + baseN + m];

    let val: i32 = i32(cur) - jeOut + jeIn - jsOut + jsIn;
    state2[offW + base + m] = u32(val);

    if (m < PH_M) {
      let outE: u32 = select(0u, u32(jeOut), jeOut > 0);
      let outW: u32 = select(0u, u32(-jeIn), jeIn < 0);
      let outS: u32 = select(0u, u32(jsOut), jsOut > 0);
      let outN: u32 = select(0u, u32(-jsIn), jsIn < 0);
      let outTot: u32 = outE + outW + outS + outN;
      let retained: u32 = select(0u, cur - outTot, cur > outTot);
      wSelf = wSelf + retained;
      if (jeIn > 0) { wFromW = wFromW + u32(jeIn); }
      if (jeOut < 0) { wFromE = wFromE + u32(-jeOut); }
      if (jsIn > 0) { wFromN = wFromN + u32(jsIn); }
      if (jsOut < 0) { wFromS = wFromS + u32(-jsOut); }
    }
  }

  let wTot: u32 = wSelf + wFromW + wFromE + wFromN + wFromS;
  if (wTot == 0u) {
    state2[offG + i] = BASELINE_GENE;
  } else {
    let pick: u32 = hash32(params.seed, stepBuf[0], i, 300u) % wTot;
    if (pick < wSelf) {
      state2[offG + i] = state[offG + i];
    } else if (pick < wSelf + wFromW) {
      state2[offG + i] = state[offG + iW];
    } else if (pick < wSelf + wFromW + wFromE) {
      state2[offG + i] = state[offG + iE];
    } else if (pick < wSelf + wFromW + wFromE + wFromN) {
      state2[offG + i] = state[offG + iN];
    } else {
      state2[offG + i] = state[offG + iS];
    }
  }
}

@compute @workgroup_size(${TISSUE_WG})
fn pass5_copy(@builtin(global_invocation_id) gid: vec3<u32>) {
  let N: u32 = params.width * params.height;
  let i: u32 = gid.x;
  if (i >= N) { return; }

  state[i] = state2[i];
  state[N + i] = state2[N + i];
  let base: u32 = 2u * N + i * PHASES;
  for (var m: u32 = 0u; m < PHASES; m = m + 1u) {
    state[base + m] = state2[base + m];
  }
  state[7u * N + i] = state2[7u * N + i];
}
`;
