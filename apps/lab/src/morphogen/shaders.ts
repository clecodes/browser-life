/**
 * GENESIS IV · MORPHOGEN — 7-Buffer WebGPU Compute & Volumetric Continuous-SDF Render Shaders.
 *
 * Universal WebGPU storage-buffer compliance:
 *   - Compute bind group: 7 storage buffers (<= 8 universal default limit!) + 1 uniform buffer
 *   - Render bind group:  5 read-only storage buffers + 1 uniform buffer
 *
 * 9 race-free compute passes per tick:
 *   1. pass_clear_grid     (GSIZE)     — Clear spatial hash, IB accumulators, nextMatter + optional GPU Upwell tool
 *   2. pass_hash_cells     (MAX_CELLS) — Hash alive cells, deposit Immersed-Boundary membrane solidity & velocity, sync claim
 *   3. pass_lbm_step       (GSIZE)     — Full D2Q9 BGK Navier-Stokes pull-stream, coral no-slip bounce-back, Guo forcing, Noble-Torczynski IB
 *   4. pass_lbm_vorticity  (GSIZE)     — Exact curl(u) = duy/dx - dux/dy into lbmMacro.w
 *   5. pass_light_columns  (GW)        — Ray-marched 3-basin sunlight attenuation through coral & biomass
 *   6. pass_grid_transport (GSIZE)     — O2 diffusion, 2-morphogen Turing (D_B > D_A), coral erosion, LBM-advected membrane-sealed Δ0 transport
 *   7. pass_grid_commit    (GSIZE)     — Commit nextMatter, coral erosion, and env ping-pong
 *   8. pass_cell_forces    (MAX_CELLS) — Springs, Kuramoto+CPG muscles, 2-way LBM muscle/drag forcing, Hox+signed synapses, Red Queen bites, 1-to-1 proposals
 *   9. pass_cell_lifecycle (MAX_CELLS) — Holdfasts, kinematics, mutual bond commit, 6×6 softmax GRN, Turing secretion, honest metabolism, division+Ohno dup, calcification
 */

import {
  BASIN_WALL_1_X,
  BASIN_WALL_2_X,
  CELL_WORLD_SCALE,
  CORAL_SOLID_THRESHOLD,
  GH,
  GSIZE,
  GW,
  LBM_OMEGA,
  LBM_TAU,
  LBM_TO_WORLD_VEL,
  MAX_BONDS,
  MAX_CELLS,
  WORLD_H,
  WORLD_TO_LBM_VEL,
  WORLD_W,
} from "./model";

// Packed cellAtomics offsets (all in i32 elements)
export const OFF_CLAIM = 0;
export const OFF_EACC = MAX_CELLS; // 16384
export const OFF_CELL_NEXT = MAX_CELLS * 2; // 32768
export const OFF_NEWBC = MAX_CELLS * 3; // 49152
export const OFF_TEAR = MAX_CELLS * 4; // 65536
export const OFF_PROPOSE = MAX_CELLS * 5; // 81920
export const OFF_PROPOSE_ANG = MAX_CELLS * 6; // 98304
export const OFF_PROPOSE_LEN = MAX_CELLS * 7; // 114688
export const OFF_PAIN = MAX_CELLS * 8; // 131072
export const OFF_EXC_NEXT = MAX_CELLS * 9; // 147456
export const OFF_POL_NEXT = MAX_CELLS * 10; // 163840
export const OFF_PREY_BUDGET = MAX_CELLS * 11; // 180224 (atomic remaining prey ATP x1000!)
export const OFF_COUNTERS = MAX_CELLS * 12; // 196608 (16 counters)
export const OFF_IB_SOLID = OFF_COUNTERS + 16; // 196624 (GSIZE)
export const OFF_IB_FX = OFF_IB_SOLID + GSIZE;
export const OFF_IB_FY = OFF_IB_FX + GSIZE;
export const OFF_IB_VX = OFF_IB_FY + GSIZE;
export const OFF_IB_VY = OFF_IB_VX + GSIZE;
export const CELL_ATOMICS_LEN = OFF_IB_VY + GSIZE;

// Packed gridMatter offsets (all in u32 elements)
export const GM_CUR = 0; // GSIZE * 4
export const GM_NEXT = GSIZE * 4; // GSIZE * 4
export const GM_HEAD = GSIZE * 8; // GSIZE
export const GM_O2_ADD = GSIZE * 9; // GSIZE
export const GM_MA_ADD = GSIZE * 10; // GSIZE
export const GM_MB_ADD = GSIZE * 11; // GSIZE
export const GRID_MATTER_LEN = GSIZE * 12; // 184320

export const CELL_STRIDE_WORDS = 36; // 9 x vec4 = 144 bytes per cell!
export const CELL_STRIDE_BYTES = CELL_STRIDE_WORDS * 4;

export const MORPHOGEN_COMPUTE_WGSL = /* wgsl */ `
const GW: u32 = ${GW}u;
const GH: u32 = ${GH}u;
const GSIZE: u32 = ${GSIZE}u;
const WORLD_W: f32 = ${WORLD_W}.0;
const WORLD_H: f32 = ${WORLD_H}.0;
const CELL_SCALE: f32 = ${CELL_WORLD_SCALE}.0;
const MAX_CELLS: u32 = ${MAX_CELLS}u;
const MAX_BONDS: u32 = ${MAX_BONDS}u;
const CORAL_SOLID: u32 = ${CORAL_SOLID_THRESHOLD}u;
const WALL1_X: u32 = ${BASIN_WALL_1_X}u;
const WALL2_X: u32 = ${BASIN_WALL_2_X}u;
const LBM_TAU: f32 = ${LBM_TAU.toFixed(6)};
const LBM_OMEGA: f32 = ${LBM_OMEGA.toFixed(6)};
const LBM_TO_WORLD_VEL: f32 = ${LBM_TO_WORLD_VEL.toFixed(6)};
const WORLD_TO_LBM_VEL: f32 = ${WORLD_TO_LBM_VEL.toFixed(8)};
const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;

const OFF_CLAIM: u32 = ${OFF_CLAIM}u;
const OFF_EACC: u32 = ${OFF_EACC}u;
const OFF_CELL_NEXT: u32 = ${OFF_CELL_NEXT}u;
const OFF_NEWBC: u32 = ${OFF_NEWBC}u;
const OFF_TEAR: u32 = ${OFF_TEAR}u;
const OFF_PROPOSE: u32 = ${OFF_PROPOSE}u;
const OFF_PROPOSE_ANG: u32 = ${OFF_PROPOSE_ANG}u;
const OFF_PROPOSE_LEN: u32 = ${OFF_PROPOSE_LEN}u;
const OFF_PAIN: u32 = ${OFF_PAIN}u;
const OFF_EXC_NEXT: u32 = ${OFF_EXC_NEXT}u;
const OFF_POL_NEXT: u32 = ${OFF_POL_NEXT}u;
const OFF_PREY_BUDGET: u32 = ${OFF_PREY_BUDGET}u;
const OFF_COUNTERS: u32 = ${OFF_COUNTERS}u;
const OFF_IB_SOLID: u32 = ${OFF_IB_SOLID}u;
const OFF_IB_FX: u32 = ${OFF_IB_FX}u;
const OFF_IB_FY: u32 = ${OFF_IB_FY}u;
const OFF_IB_VX: u32 = ${OFF_IB_VX}u;
const OFF_IB_VY: u32 = ${OFF_IB_VY}u;

const GM_CUR: u32 = ${GM_CUR}u;
const GM_NEXT: u32 = ${GM_NEXT}u;
const GM_HEAD: u32 = ${GM_HEAD}u;
const GM_O2_ADD: u32 = ${GM_O2_ADD}u;
const GM_MA_ADD: u32 = ${GM_MA_ADD}u;
const GM_MB_ADD: u32 = ${GM_MB_ADD}u;

const LBM_EX = array<i32, 9>(0, 1, 0, -1, 0, 1, -1, -1, 1);
const LBM_EY = array<i32, 9>(0, 0, 1, 0, -1, 1, 1, -1, -1);
const LBM_OPP = array<u32, 9>(0u, 3u, 4u, 1u, 2u, 7u, 8u, 5u, 6u);
const LBM_W = array<f32, 9>(
  0.44444445, 0.11111111, 0.11111111, 0.11111111, 0.11111111,
  0.02777778, 0.02777778, 0.02777778, 0.02777778
);

struct SimParams {
  tick: u32,
  seed: u32,
  sunSurf: f32,
  effVent: f32,
  effFlow: f32,
  mutationScale: f32,
  flags: u32,     // bit0=archipelagoWalls, bit1=solarBleach, bit2=vortexStorm
  toolKind: u32,  // 0=none, 1=jet, 2=vortex, 3=upwell, 4=anoxic, 5=oxy, 6=scalpel
  toolX: f32,
  toolY: f32,
  toolFx: f32,
  toolFy: f32,
  toolRadius: f32,
  lbmParity: u32, // 0 or 1 ping-pong for lbmF
  pad0: u32,
  pad1: u32,
};

struct CellData {
  posVel: vec4<f32>,   // x, y, vx, vy
  state: vec4<f32>,    // energy, angle, phase, age
  info: vec4<u32>,     // alive|(dom<<1)|(kin<<8)|(gen<<16), lineageId, bondCount, flags
  physA: vec4<f32>,    // photo, chemo, muscle, shell
  physB: vec4<f32>,    // lytic, neural, polarity, excSigned
  forceAcc: vec4<f32>, // fx, fy, torque, phaseDelta
  g0: vec4<u32>,       // genome[0..3]
  g1: vec4<u32>,       // genome[4..7]
  g2: vec4<u32>,       // genome[8..11] (g2.w = strictly isolated neutral shadow!)
};

struct BondSlot {
  partner: i32,
  restLen: f32,
  restAng: f32,
  phaseOff: f32,
};

@group(0) @binding(0) var<uniform> params: SimParams;
@group(0) @binding(1) var<storage, read_write> cells: array<CellData>;
@group(0) @binding(2) var<storage, read_write> bonds: array<BondSlot>;
@group(0) @binding(3) var<storage, read_write> cellAtomics: array<atomic<i32>>;
@group(0) @binding(4) var<storage, read_write> gridMatter: array<atomic<u32>>;
@group(0) @binding(5) var<storage, read_write> gridEnv: array<vec4<f32>>;
@group(0) @binding(6) var<storage, read_write> lbmF: array<f32>;
@group(0) @binding(7) var<storage, read_write> lbmMacro: array<vec4<f32>>;

fn hashU32(xIn: u32) -> u32 {
  var h = xIn;
  h = h ^ (h >> 16u);
  h = h * 0x7feb352du;
  h = h ^ (h >> 15u);
  h = h * 0x846ca68bu;
  h = h ^ (h >> 16u);
  return h;
}

fn hash3(a: u32, b: u32, c: u32) -> u32 {
  return hashU32(a ^ (b * 0x9e3779b1u) ^ (c * 0x85ebca77u));
}

fn wrapAngle(a: f32) -> f32 {
  return a - TAU * floor((a + PI) / TAU);
}

fn basinOfX(gx: u32) -> u32 {
  if (gx < WALL1_X) { return 0u; }
  if (gx < WALL2_X) { return 1u; }
  return 2u;
}

fn decNibSigned(nib: u32) -> f32 {
  let v = i32(nib & 15u) - 8;
  return f32(max(-7, v)) / 7.0;
}

fn getGenomeWordFromVecs(g0: vec4<u32>, g1: vec4<u32>, g2: vec4<u32>, wi: u32) -> u32 {
  switch (wi) {
    case 0u: { return g0.x; }
    case 1u: { return g0.y; }
    case 2u: { return g0.z; }
    case 3u: { return g0.w; }
    case 4u: { return g1.x; }
    case 5u: { return g1.y; }
    case 6u: { return g1.z; }
    case 7u: { return g1.w; }
    case 8u: { return g2.x; }
    case 9u: { return g2.y; }
    case 10u: { return g2.z; }
    default: { return g2.w; }
  }
}

fn getNib(g0: vec4<u32>, g1: vec4<u32>, g2: vec4<u32>, nibIdx: u32) -> u32 {
  let w = getGenomeWordFromVecs(g0, g1, g2, nibIdx >> 3u);
  return (w >> ((nibIdx & 7u) * 4u)) & 15u;
}

fn setNibInArr(arr: ptr<function, array<u32, 12>>, nibIdx: u32, val: u32) {
  let wi = nibIdx >> 3u;
  let sh = (nibIdx & 7u) * 4u;
  let mask = ~(15u << sh);
  (*arr)[wi] = ((*arr)[wi] & mask) | ((val & 15u) << sh);
}

fn getNibInArr(arr: ptr<function, array<u32, 12>>, nibIdx: u32) -> u32 {
  let wi = nibIdx >> 3u;
  let sh = (nibIdx & 7u) * 4u;
  return ((*arr)[wi] >> sh) & 15u;
}

fn atomicTakeMatter(gIdx: u32, pool: u32) -> bool {
  let addr = GM_CUR + gIdx * 4u + pool;
  var cur = atomicLoad(&gridMatter[addr]);
  loop {
    if (cur == 0u) { return false; }
    let res = atomicCompareExchangeWeak(&gridMatter[addr], cur, cur - 1u);
    if (res.exchanged) { return true; }
    cur = res.old_value;
  }
}

fn atomicClaimPreyEnergy(preyIdx: u32, reqMilli: i32) -> i32 {
  if (reqMilli <= 0) { return 0; }
  let addr = OFF_PREY_BUDGET + preyIdx;
  var cur = atomicLoad(&cellAtomics[addr]);
  loop {
    if (cur <= 0) { return 0; }
    let take = min(cur, reqMilli);
    let res = atomicCompareExchangeWeak(&cellAtomics[addr], cur, cur - take);
    if (res.exchanged) { return take; }
    cur = res.old_value;
  }
}

fn isBondedLocal(ci: u32, bc: u32, partnerId: i32) -> bool {
  for (var k = 0u; k < bc; k++) {
    if (bonds[ci * MAX_BONDS + k].partner == partnerId) {
      return true;
    }
  }
  return false;
}

fn sensorVal(gIdx: u32, sKind: u32) -> f32 {
  let env = gridEnv[gIdx];
  if (sKind == 0u) { return env.x * 4.5; }
  if (sKind == 1u) { return f32(atomicLoad(&gridMatter[GM_CUR + gIdx * 4u + 1u])) * 1.4; }
  if (sKind == 2u) { return f32(atomicLoad(&gridMatter[GM_CUR + gIdx * 4u + 0u])) * 1.4; }
  if (sKind == 3u) { return env.z * 5.0; }
  if (sKind == 4u) {
    return (1.0 - env.y) * 4.5 + f32(atomicLoad(&gridMatter[GM_CUR + gIdx * 4u + 1u])) * 0.6;
  }
  return abs(lbmMacro[gIdx].w) * 25.0 +
    f32(atomicLoad(&gridMatter[GM_CUR + gIdx * 4u + 1u])) * 1.3 +
    env.z * 2.0;
}

// =========================================================================
// PASS 1: Clear spatial hash, nextMatter, IB solid/vel + optional Upwell tool
// =========================================================================
@compute @workgroup_size(128)
fn pass_clear_grid(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  if (idx >= GSIZE) { return; }
  atomicStore(&gridMatter[GM_HEAD + idx], 0xFFFFFFFFu);
  atomicStore(&gridMatter[GM_CUR + idx * 4u + 3u], 0u);
  atomicStore(&gridMatter[GM_NEXT + idx * 4u + 0u], 0u);
  atomicStore(&gridMatter[GM_NEXT + idx * 4u + 1u], 0u);
  atomicStore(&gridMatter[GM_NEXT + idx * 4u + 2u], 0u);
  atomicStore(&cellAtomics[OFF_IB_SOLID + idx], 0);
  atomicStore(&cellAtomics[OFF_IB_VX + idx], 0);
  atomicStore(&cellAtomics[OFF_IB_VY + idx], 0);

  // Conserved GPU Upwell tool (runs once on idx == 0 before transport, exact Δ0!)
  if (idx == 0u && params.toolKind == 3u) {
    let gx0 = clamp(i32(floor(params.toolX / CELL_SCALE)), 0, i32(GW) - 1);
    let gy0 = clamp(i32(floor(params.toolY / CELL_SCALE)), 0, i32(GH) - 1);
    let dstIdx = u32(gy0) * GW + u32(gx0);
    if (atomicLoad(&gridMatter[GM_CUR + dstIdx * 4u + 2u]) < CORAL_SOLID) {
      var moved = 0u;
      for (var dy = 0; dy <= 24 && moved < 24u; dy++) {
        let sy = min(i32(GH) - 1, gy0 + dy);
        for (var dx = -3; dx <= 3 && moved < 24u; dx++) {
          let sx = clamp(gx0 + dx, 0, i32(GW) - 1);
          let sIdx = u32(sy) * GW + u32(sx);
          if (sIdx == dstIdx) { continue; }
          if (atomicTakeMatter(sIdx, 1u)) {
            atomicAdd(&gridMatter[GM_CUR + dstIdx * 4u + 0u], 1u);
            moved += 1u;
          } else if (sy < i32(GH) - 3 && atomicTakeMatter(sIdx, 2u)) {
            atomicAdd(&gridMatter[GM_CUR + dstIdx * 4u + 0u], 1u);
            moved += 1u;
          }
        }
      }
    }
  }
}

// =========================================================================
// PASS 2: Hash alive cells, deposit IB solidity & velocity, sync claim bits
// =========================================================================
@compute @workgroup_size(128)
fn pass_hash_cells(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= MAX_CELLS) { return; }

  let c = cells[i];
  let alive = (c.info.x & 1u) != 0u;
  atomicStore(&cellAtomics[OFF_CLAIM + i], select(0, 1, alive));
  atomicStore(&cellAtomics[OFF_EACC + i], 0);
  atomicStore(&cellAtomics[OFF_TEAR + i], 0);
  atomicStore(&cellAtomics[OFF_PAIN + i], 0);
  atomicStore(&cellAtomics[OFF_PROPOSE + i], -1);
  atomicStore(&cellAtomics[OFF_EXC_NEXT + i], 0);
  atomicStore(&cellAtomics[OFF_POL_NEXT + i], 0);
  atomicStore(&cellAtomics[OFF_NEWBC + i], i32(c.info.z));
  atomicStore(&cellAtomics[OFF_CELL_NEXT + i], -1);
  atomicStore(&cellAtomics[OFF_PREY_BUDGET + i], select(0, i32(floor(max(0.0, c.state.x) * 1000.0)), alive));

  if (!alive) { return; }

  let gx = clamp(i32(floor(c.posVel.x / CELL_SCALE)), 0, i32(GW) - 1);
  let gy = clamp(i32(floor(c.posVel.y / CELL_SCALE)), 0, i32(GH) - 1);
  let gIdx = u32(gy) * GW + u32(gx);

  let prevHead = atomicExchange(&gridMatter[GM_HEAD + gIdx], i);
  let prevSigned = select(i32(prevHead), -1, prevHead == 0xFFFFFFFFu);
  atomicStore(&cellAtomics[OFF_CELL_NEXT + i], prevSigned);
  atomicAdd(&gridMatter[GM_CUR + gIdx * 4u + 3u], 1u);

  // Continuous Immersed-Boundary membrane solidity (armored shells seal tighter!)
  let solidAdd = i32(round((0.34 + c.physA.w * 0.38) * 1000.0));
  atomicAdd(&cellAtomics[OFF_IB_SOLID + gIdx], solidAdd);
  atomicAdd(&cellAtomics[OFF_IB_VX + gIdx], i32(round(c.posVel.z * WORLD_TO_LBM_VEL * 10000.0)));
  atomicAdd(&cellAtomics[OFF_IB_VY + gIdx], i32(round(c.posVel.w * WORLD_TO_LBM_VEL * 10000.0)));
}

// =========================================================================
// PASS 3: Full D2Q9 Lattice-Boltzmann Navier-Stokes Fluid Step
// =========================================================================
@compute @workgroup_size(128)
fn pass_lbm_step(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  if (idx >= GSIZE) { return; }

  let gx = idx % GW;
  let gy = idx / GW;
  let srcOff = select(0u, GSIZE * 9u, params.lbmParity != 0u);
  let dstOff = select(GSIZE * 9u, 0u, params.lbmParity != 0u);
  let fBase = idx * 9u;

  // Read & clear cell IB forcing from previous tick
  let ibFxI = atomicExchange(&cellAtomics[OFF_IB_FX + idx], 0);
  let ibFyI = atomicExchange(&cellAtomics[OFF_IB_FY + idx], 0);

  let coral = atomicLoad(&gridMatter[GM_CUR + idx * 4u + 2u]);
  if (coral >= CORAL_SOLID) {
    for (var q = 0u; q < 9u; q++) {
      lbmF[dstOff + fBase + q] = lbmF[srcOff + fBase + q];
    }
    // Stage into upper half [GSIZE + idx] so pass_lbm_vorticity has zero write-read race!
    lbmMacro[GSIZE + idx] = vec4<f32>(0.0, 0.0, 1.0, 0.0);
    return;
  }

  // Pull-streaming with exact no-slip bounce-back on world walls & coral reefs
  var fIn: array<f32, 9>;
  var rho = 0.0;
  var mx = 0.0;
  var my = 0.0;
  for (var q = 0u; q < 9u; q++) {
    let sx = i32(gx) - LBM_EX[q];
    let sy = i32(gy) - LBM_EY[q];
    var fq = 0.0;
    if (sx < 0 || sx >= i32(GW) || sy < 0 || sy >= i32(GH)) {
      fq = lbmF[srcOff + fBase + LBM_OPP[q]];
    } else {
      let sIdx = u32(sy) * GW + u32(sx);
      if (atomicLoad(&gridMatter[GM_CUR + sIdx * 4u + 2u]) >= CORAL_SOLID) {
        fq = lbmF[srcOff + fBase + LBM_OPP[q]];
      } else {
        fq = lbmF[srcOff + sIdx * 9u + q];
      }
    }
    fIn[q] = fq;
    rho += fq;
    mx += fq * f32(LBM_EX[q]);
    my += fq * f32(LBM_EY[q]);
  }
  let rhoSafe = max(0.2, rho);

  let archWalls = (params.flags & 1u) != 0u;
  let vortexStorm = (params.flags & 4u) != 0u;
  let basin = basinOfX(gx);
  var bFlow = 1.0;
  var bVent = 1.0;
  if (archWalls) {
    bFlow = select(select(0.85, 1.8, basin == 1u), 0.55, basin == 0u);
    bVent = select(select(2.2, 0.9, basin == 1u), 0.35, basin == 0u);
  }

  let tf = f32(params.tick);
  var Fx = sin(f32(gy) * 0.085 + tf * 0.005) * 0.0014 * params.effFlow * bFlow + f32(ibFxI) * 0.00001;
  var Fy = cos(f32(gx) * 0.075 + tf * 0.004) * 0.0006 * params.effFlow * bFlow + f32(ibFyI) * 0.00001;

  // Hydrothermal plume buoyancy jets
  let igx = i32(gx);
  if (gy > GH - 26u && (abs(igx - 34) < 4 || abs(igx - 84) < 5 || abs(igx - 130) < 5)) {
    Fy -= 0.0045 * params.effVent * bVent;
  }
  // Archipelago coral-arch gate circulation jets
  if (archWalls) {
    if (abs(igx - i32(WALL1_X)) <= 3 && gy >= 24u && gy <= 36u) {
      Fx += sin(tf * 0.004) * 0.0042 * params.effFlow;
    }
    if (abs(igx - i32(WALL2_X)) <= 3 && gy >= 48u && gy <= 60u) {
      Fx -= cos(tf * 0.0035) * 0.0042 * params.effFlow;
    }
  }
  if (vortexStorm) {
    Fx += sin(f32(gy) * 0.14 + tf * 0.08) * 0.0042;
    Fy += cos(f32(gx) * 0.12 - tf * 0.06) * 0.0034;
  }

  // Interactive fluid jet / vortex / upwell plume forcing
  if (params.toolKind == 1u || params.toolKind == 2u || params.toolKind == 3u) {
    let wx = (f32(gx) + 0.5) * CELL_SCALE;
    let wy = (f32(gy) + 0.5) * CELL_SCALE;
    let dx = wx - params.toolX;
    let dy = wy - params.toolY;
    let d2 = dx * dx + dy * dy;
    let r2 = params.toolRadius * params.toolRadius;
    if (d2 < r2 && d2 > 4.0) {
      let fall = 1.0 - d2 / r2;
      if (params.toolKind == 2u) {
        let invD = inverseSqrt(d2);
        Fx += -dy * invD * params.toolFx * fall;
        Fy += dx * invD * params.toolFx * fall;
      } else {
        Fx += params.toolFx * fall;
        Fy += params.toolFy * fall;
      }
    }
  }

  Fx = clamp(Fx, -0.014, 0.014);
  Fy = clamp(Fy, -0.014, 0.014);

  var ux = (mx + 0.5 * Fx) / rhoSafe;
  var uy = (my + 0.5 * Fy) / rhoSafe;
  let uMag = length(vec2<f32>(ux, uy));
  if (uMag > 0.16) {
    let sc = 0.16 / uMag;
    ux *= sc;
    uy *= sc;
  }
  let u2 = ux * ux + uy * uy;

  // Noble-Torczynski Immersed-Boundary weighting for living cellular membranes
  let solid = min(0.9, f32(atomicLoad(&cellAtomics[OFF_IB_SOLID + idx])) * 0.001);
  let B = select(0.0, (solid * (LBM_TAU - 0.5)) / ((1.0 - solid) + (LBM_TAU - 0.5)), solid > 0.0);
  let cnt = f32(atomicLoad(&gridMatter[GM_CUR + idx * 4u + 3u]));
  let uSolidX = select(0.0, clamp((f32(atomicLoad(&cellAtomics[OFF_IB_VX + idx])) * 0.0001) / cnt, -0.15, 0.15), cnt > 0.0);
  let uSolidY = select(0.0, clamp((f32(atomicLoad(&cellAtomics[OFF_IB_VY + idx])) * 0.0001) / cnt, -0.15, 0.15), cnt > 0.0);
  let uSolid2 = uSolidX * uSolidX + uSolidY * uSolidY;

  var fOut: array<f32, 9>;
  var postSum = 0.0;
  for (var q = 0u; q < 9u; q++) {
    let ex = f32(LBM_EX[q]);
    let ey = f32(LBM_EY[q]);
    let eu = ex * ux + ey * uy;
    let feq = LBM_W[q] * rho * (1.0 + 3.0 * eu + 4.5 * eu * eu - 1.5 * u2);
    let eF = (ex - ux) * Fx + (ey - uy) * Fy;
    let guo = (1.0 - 0.5 * LBM_OMEGA) * LBM_W[q] * (3.0 * eF + 9.0 * eu * (ex * Fx + ey * Fy));
    var fPost = fIn[q] + LBM_OMEGA * (feq - fIn[q]) + guo;
    if (B > 0.0) {
      let euS = ex * uSolidX + ey * uSolidY;
      let feqS = LBM_W[q] * rho * (1.0 + 3.0 * euS + 4.5 * euS * euS - 1.5 * uSolid2);
      let opp = LBM_OPP[q];
      let feqOpp = LBM_W[opp] * rho * (1.0 - 3.0 * eu + 4.5 * eu * eu - 1.5 * u2);
      let omegaS = fIn[opp] - fIn[q] + feqS - feqOpp;
      fPost = (1.0 - B) * fPost + B * (fIn[q] + omegaS);
    }
    let fClamped = max(0.0001, fPost);
    fOut[q] = fClamped;
    postSum += fClamped;
  }
  // Exact fluid mass-preserving normalization: sum(fOut) === rho every tick!
  let norm = select(1.0, rho / postSum, postSum > 0.0);
  for (var q = 0u; q < 9u; q++) {
    lbmF[dstOff + fBase + q] = fOut[q] * norm;
  }

  lbmMacro[GSIZE + idx] = vec4<f32>(ux, uy, rho, 0.0);
}

// =========================================================================
// PASS 4: Compute exact Navier-Stokes vorticity curl(u) = duy/dx - dux/dy (staged, zero race!)
// =========================================================================
@compute @workgroup_size(128)
fn pass_lbm_vorticity(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  if (idx >= GSIZE) { return; }
  let gx = idx % GW;
  let gy = idx / GW;
  let xL = select(0u, gx - 1u, gx > 0u);
  let xR = min(GW - 1u, gx + 1u);
  let yU = select(0u, gy - 1u, gy > 0u);
  let yD = min(GH - 1u, gy + 1u);
  let cur = lbmMacro[GSIZE + idx];
  let duyDx = (lbmMacro[GSIZE + gy * GW + xR].y - lbmMacro[GSIZE + gy * GW + xL].y) * 0.5;
  let duxDy = (lbmMacro[GSIZE + yD * GW + gx].x - lbmMacro[GSIZE + yU * GW + gx].x) * 0.5;
  lbmMacro[idx] = vec4<f32>(cur.x, cur.y, cur.z, duyDx - duxDy);
}

// =========================================================================
// PASS 5: Ray-marched 3-basin sunlight columns
// =========================================================================
@compute @workgroup_size(64)
fn pass_light_columns(@builtin(global_invocation_id) gid: vec3<u32>) {
  let gx = gid.x;
  if (gx >= GW) { return; }
  let archWalls = (params.flags & 1u) != 0u;
  let basin = basinOfX(gx);
  var bLight = 1.0;
  if (archWalls) {
    bLight = select(select(0.36, 0.95, basin == 1u), 1.22, basin == 0u);
  }
  let tf = f32(params.tick);
  let shaft = 0.78 + 0.36 * sin(f32(gx) * 0.14 + tf * 0.008) * cos(f32(gx) * 0.07 - tf * 0.005);
  var ray = params.sunSurf * bLight * shaft;
  for (var gy = 0u; gy < GH; gy++) {
    let idx = gy * GW + gx;
    let coral = atomicLoad(&gridMatter[GM_CUR + idx * 4u + 2u]);
    let cellCount = f32(atomicLoad(&gridMatter[GM_CUR + idx * 4u + 3u]));
    gridEnv[idx].x = ray;
    let atten = select(max(0.55, 0.986 - cellCount * 0.055), 0.08, coral >= CORAL_SOLID);
    ray *= atten;
  }
}

// =========================================================================
// PASS 6: O2, 2-Morphogen Turing (D_B > D_A), Coral Erosion, Sealed LBM Transport
// =========================================================================
@compute @workgroup_size(128)
fn pass_grid_transport(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  if (idx >= GSIZE) { return; }
  let gx = idx % GW;
  let gy = idx / GW;
  let l = select(idx, idx - 1u, gx > 0u);
  let r = select(idx, idx + 1u, gx + 1u < GW);
  let u = select(idx, idx - GW, gy > 0u);
  let d = select(idx, idx + GW, gy + 1u < GH);

  let archWalls = (params.flags & 1u) != 0u;
  let solarBleach = (params.flags & 2u) != 0u;
  let vortexStorm = (params.flags & 4u) != 0u;
  let basin = basinOfX(gx);
  var bVent = 1.0;
  if (archWalls) {
    bVent = select(select(2.2, 0.9, basin == 1u), 0.35, basin == 0u);
  }

  let eC = gridEnv[idx];
  let eL = gridEnv[l];
  let eR = gridEnv[r];
  let eU = gridEnv[u];
  let eD = gridEnv[d];

  let o2Emit = f32(atomicExchange(&gridMatter[GM_O2_ADD + idx], 0u)) * 0.0001;
  let mAEmit = f32(atomicExchange(&gridMatter[GM_MA_ADD + idx], 0u)) * 0.0001;
  let mBEmit = f32(atomicExchange(&gridMatter[GM_MB_ADD + idx], 0u)) * 0.0001;

  var o2 = eC.y * 0.68 + (eL.y + eR.y + eU.y + eD.y) * 0.08 + o2Emit;
  let surfTarget = select(select(0.94, 0.99, solarBleach), 0.62, archWalls && basin == 2u);
  if (gy < 4u) {
    o2 = o2 * 0.8 + surfTarget * 0.2;
  } else if (gy < GH / 2u) {
    let midTgt = select(0.72, 0.45, archWalls && basin == 2u);
    o2 = o2 * 0.992 + midTgt * 0.008;
  }
  let igx = i32(gx);
  if (gy >= GH - 18u && (abs(igx - 34) < 8 || abs(igx - 84) < 9 || abs(igx - 130) < 8)) {
    o2 *= max(0.28, 0.84 - 0.16 * params.effVent * bVent);
  } else if (gy >= GH - 6u || (archWalls && basin == 2u && gy >= GH - 30u)) {
    o2 *= 0.955;
  }

  // Interactive Anoxic (4) / Oxygenate (5) tool
  if (params.toolKind == 4u || params.toolKind == 5u) {
    let wx = (f32(gx) + 0.5) * CELL_SCALE;
    let wy = (f32(gy) + 0.5) * CELL_SCALE;
    let dx = wx - params.toolX;
    let dy = wy - params.toolY;
    if (dx * dx + dy * dy <= params.toolRadius * params.toolRadius) {
      o2 = select(0.98, 0.04, params.toolKind == 4u);
    }
  }
  let nextO2 = clamp(o2 * 0.9994, 0.02, 1.0);

  // 2-Morphogen Turing Reaction-Diffusion: slow activator morphA (D=0.07) vs fast inhibitor morphB (D=0.19)
  let nextMA = min(1.0, (eC.z * 0.72 + (eL.z + eR.z + eU.z + eD.z) * 0.07) * 0.91 + mAEmit);
  let nextMB = min(1.0, (eC.w * 0.24 + (eL.w + eR.w + eU.w + eD.w) * 0.19) * 0.94 + mBEmit);
  gridEnv[GSIZE + idx] = vec4<f32>(eC.x, nextO2, nextMA, nextMB);

  // Slow exposed coral erosion (staged to GM_NEXT[idx*4 + 2] so neighbor reads stay race-free!)
  let coral = atomicLoad(&gridMatter[GM_CUR + idx * 4u + 2u]);
  var eroded = 0u;
  if (coral > 0u && gy < GH - 3u) {
    let exposed =
      (gy > 0u && atomicLoad(&gridMatter[GM_CUR + u * 4u + 2u]) < CORAL_SOLID) ||
      (gx > 0u && atomicLoad(&gridMatter[GM_CUR + l * 4u + 2u]) < CORAL_SOLID) ||
      (gx + 1u < GW && atomicLoad(&gridMatter[GM_CUR + r * 4u + 2u]) < CORAL_SOLID);
    let erodeMask = select(2047u, 511u, vortexStorm);
    if (exposed && (hash3(params.seed, params.tick, idx) & erodeMask) == 0u) {
      eroded = 1u;
      atomicStore(&gridMatter[GM_NEXT + idx * 4u + 2u], 1u);
    }
  }

  // Conserved integer transport driven by REAL LBM velocity & SEALED by cellular membranes
  let lbmM = lbmMacro[idx];
  let ux = lbmM.x * 14.0;
  let uy = lbmM.y * 14.0;
  let solidHere = min(0.9, f32(atomicLoad(&cellAtomics[OFF_IB_SOLID + idx])) * 0.001);

  for (var pool = 0u; pool < 2u; pool++) {
    var amt = atomicLoad(&gridMatter[GM_CUR + idx * 4u + pool]);
    if (pool == 0u) { amt += eroded; }
    if (amt == 0u) { continue; }
    let salt = select(17u, 53u, pool == 1u);
    let h = hash3(params.seed, params.tick + salt, idx);
    var stay = 0u;
    if (amt > 2u) {
      stay = u32(floor(f32(amt) * 0.72));
    } else if ((h & 3u) != 0u) {
      stay = amt;
    }
    let mv = amt - stay;
    if (stay > 0u) {
      atomicAdd(&gridMatter[GM_NEXT + idx * 4u + pool], stay);
    }
    if (mv > 0u) {
      let dirRoll = f32((h >> 4u) & 255u) / 255.0;
      var tx = gx;
      var ty = gy;
      let sinkBias = select(0.0, 0.14, pool == 1u);
      if (dirRoll < 0.25 + ux * 0.35) {
        tx = min(GW - 1u, gx + 1u);
      } else if (dirRoll < 0.5) {
        tx = select(0u, gx - 1u, gx > 0u);
      } else if (dirRoll < 0.75 + sinkBias + uy * 0.35) {
        ty = min(GH - 1u, gy + 1u);
      } else {
        ty = select(0u, gy - 1u, gy > 0u);
      }
      let tIdx = ty * GW + tx;
      let solidThere = min(0.9, f32(atomicLoad(&cellAtomics[OFF_IB_SOLID + tIdx])) * 0.001);
      let wallSolid = max(solidHere, solidThere);
      let blockedByCoral = atomicLoad(&gridMatter[GM_CUR + tIdx * 4u + 2u]) >= CORAL_SOLID;
      let sealRoll = f32((h >> 12u) & 255u) / 255.0;
      let sealedByCell = wallSolid > 0.52 && sealRoll < wallSolid * 0.88;
      let dst = select(tIdx, idx, blockedByCoral || sealedByCell);
      atomicAdd(&gridMatter[GM_NEXT + dst * 4u + pool], mv);
    }
  }
}

// =========================================================================
// PASS 7: Commit nextMatter, coral erosion, and env ping-pong
// =========================================================================
@compute @workgroup_size(128)
fn pass_grid_commit(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  if (idx >= GSIZE) { return; }
  atomicStore(&gridMatter[GM_CUR + idx * 4u + 0u], atomicLoad(&gridMatter[GM_NEXT + idx * 4u + 0u]));
  atomicStore(&gridMatter[GM_CUR + idx * 4u + 1u], atomicLoad(&gridMatter[GM_NEXT + idx * 4u + 1u]));
  let eroded = atomicLoad(&gridMatter[GM_NEXT + idx * 4u + 2u]);
  if (eroded > 0u) {
    atomicSub(&gridMatter[GM_CUR + idx * 4u + 2u], eroded);
  }
  let nxt = gridEnv[GSIZE + idx];
  gridEnv[idx] = vec4<f32>(gridEnv[idx].x, nxt.y, nxt.z, nxt.w);
}

// =========================================================================
// PASS 8: Cell Forces, Signed CPGs, 2-Way LBM Muscle Forcing, Bites, Proposals
// =========================================================================
@compute @workgroup_size(128)
fn pass_cell_forces(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= MAX_CELLS) { return; }

  // Read ONLY immutable fields of own cell (never whole-struct loads of neighbors, zero WGSL memory race!)
  let myInfo = cells[i].info;
  if ((myInfo.x & 1u) == 0u) { return; }
  let myPosVel = cells[i].posVel;
  let myState = cells[i].state;
  let myPhysA = cells[i].physA;
  let myPhysB = cells[i].physB;
  let myG0 = cells[i].g0;
  let myG1 = cells[i].g1;
  let myG2 = cells[i].g2;

  let x = myPosVel.x;
  let y = myPosVel.y;
  let vx = myPosVel.z;
  let vy = myPosVel.w;
  let energy = myState.x;
  let ang = myState.y;
  let phase = myState.z;

  let pPhoto = myPhysA.x;
  let pChemo = myPhysA.y;
  let pMuscle = myPhysA.z;
  let pShell = myPhysA.w;
  let pLytic = myPhysB.x;
  let pNeural = myPhysB.y;
  let curPol = myPhysB.z;
  let curExc = myPhysB.w;

  let g0 = myG0.x;
  let g1 = myG0.y;
  let g2 = myG0.z;
  let adhNib = (g0 >> 4u) & 15u;
  let maxBonds = select(1u + (((g0 >> 8u) & 7u) % 6u), 0u, adhNib == 0u);
  let muscleAmp = f32((g0 >> 12u) & 15u) / 15.0;
  let muscleFreq = 0.05 + (f32((g0 >> 16u) & 15u) / 15.0) * 0.21;
  let kin = (g0 >> 24u) & 255u;

  let synWeight = decNibSigned((g1 >> 17u) & 15u);
  let cpgGain = f32((g1 >> 21u) & 15u) / 15.0;

  let bondRestLen = 11.5 + (f32(g2 & 15u) / 15.0) * 11.0;
  let bendStiffness = 0.14 + (f32((g2 >> 4u) & 15u) / 15.0) * 0.4;
  let buoyancyBias = ((f32((g2 >> 8u) & 15u) / 15.0) * 2.0 - 1.0) * 0.05;
  let sensorKind = ((g2 >> 12u) & 7u) % 6u;
  let bondStrength = 36.0 + (f32((g2 >> 15u) & 15u) / 15.0) * 30.0;
  let detoxKey = (g2 >> 19u) & 15u;
  let crossLinkGene = ((g2 >> 24u) & 1u) != 0u;
  let holobiontGene = ((g2 >> 25u) & 1u) != 0u;
  let polDecay = 0.55 + (f32(getNib(myG0, myG1, myG2, 72u)) / 15.0) * 0.4;

  let gx = clamp(i32(floor(x / CELL_SCALE)), 0, i32(GW) - 1);
  let gy = clamp(i32(floor(y / CELL_SCALE)), 0, i32(GH) - 1);
  let gIdx = u32(gy) * GW + u32(gx);
  let myFlags = myInfo.w;
  let linI = myInfo.y;

  let scalpelHere = params.toolKind == 6u &&
    ((x - params.toolX) * (x - params.toolX) + (y - params.toolY) * (y - params.toolY) <= params.toolRadius * params.toolRadius);

  var fx = 0.0;
  var fy = 0.0;
  var torque = 0.0;
  var eDelta = 0.0;
  var ibPushX = 0.0;
  var ibPushY = 0.0;

  // Signed neural CPG drive into muscle contraction
  let cpgDrive = select(0.0, curExc * cpgGain * (0.4 + pMuscle), pMuscle > 0.08 && energy > 14.0);
  if (abs(cpgDrive) > 0.05) {
    eDelta -= abs(cpgDrive) * 0.14;
  }

  var bc = min(myInfo.z, MAX_BONDS);
  var sumCos = 0.0;
  var sumSin = 0.0;
  var synInput = 0.0;
  var maxNeighborPol = curPol * 0.5;

  var k = 0u;
  loop {
    if (k >= bc) { break; }
    let slot = bonds[i * MAX_BONDS + k];
    let jSigned = slot.partner;
    var cut = false;
    if (jSigned < 0 || u32(jSigned) >= MAX_CELLS) {
      cut = true;
    } else {
      let j = u32(jSigned);
      let jInfo = cells[j].info;
      if ((jInfo.x & 1u) == 0u) {
        cut = true;
      } else {
        let jPosVel = cells[j].posVel;
        let jState = cells[j].state;
        let jPhysA = cells[j].physA;
        let jPhysB = cells[j].physB;
        let jG0Vec = cells[j].g0;
        let dx = jPosVel.x - x;
        let dy = jPosVel.y - y;
        let dist = length(vec2<f32>(dx, dy));
        let jBondStr = 36.0 + (f32((jG0Vec.z >> 15u) & 15u) / 15.0) * 30.0;
        let scalpelJ = params.toolKind == 6u &&
          ((jPosVel.x - params.toolX) * (jPosVel.x - params.toolX) +
            (jPosVel.y - params.toolY) * (jPosVel.y - params.toolY) <= params.toolRadius * params.toolRadius);
        if (dist > min(bondStrength, jBondStr) || scalpelHere || scalpelJ) {
          cut = true;
        } else if (((myFlags | jInfo.w) & 1u) != 0u) {
          let lo = min(i, j);
          let hi = max(i, j);
          if ((hash3(params.seed, params.tick, lo * 73u + hi) & 1u) == 0u) {
            cut = true;
          }
        }

        if (!cut) {
          // Hox polarity & signed synaptic conduction
          maxNeighborPol = max(maxNeighborPol, jPhysB.z * polDecay);
          synInput += jPhysB.w * synWeight * (0.45 + 0.8 * pNeural);

          let jMuscle = jPhysA.z;
          let mWeight = min(1.0, 0.16 + (pMuscle + jMuscle) * 0.95);
          let activeMuscle = muscleAmp * mWeight;
          let osc = sin(phase + slot.phaseOff * 0.5) * (1.0 - 0.35 * cpgGain) +
            tanh(curExc * 1.8) * (0.65 * cpgGain);
          let wantLen = slot.restLen * (1.0 + 0.30 * activeMuscle * osc);

          if (dist > 0.01) {
            let pull = (dist - wantLen) * 0.16;
            let nx = dx / dist;
            let ny = dy / dist;
            fx += nx * pull;
            fy += ny * pull;

            let curAng = atan2(dy, dx);
            let wantAng = ang + slot.restAng + 0.46 * activeMuscle * osc;
            let diff = wrapAngle(wantAng - curAng);
            let bendForce = clamp(diff * bendStiffness, -1.6, 1.6);
            fx += ny * bendForce;
            fy -= nx * bendForce;
            torque -= diff * 0.07;

            // Real 2-way LBM fluid forcing from flexing muscles!
            if (pMuscle > 0.14) {
              ibPushX -= ny * bendForce * pMuscle * 0.0045;
              ibPushY += nx * bendForce * pMuscle * 0.0045;
            }
          }

          let wantP = jState.z - slot.phaseOff;
          sumSin += sin(wantP - phase);
          sumCos += cos(wantP - phase);

          // Conserved gap-junction energy sharing
          let jE = jState.x;
          if (energy > jE + 10.0) {
            let send = min(1.8, (energy - jE) * 0.08);
            eDelta -= send;
            atomicAdd(&cellAtomics[OFF_EACC + j], i32(round(send * 0.96 * 1000.0)));
          }
        }
      }
    }

    if (cut) {
      let last = bc - 1u;
      if (k != last) {
        bonds[i * MAX_BONDS + k] = bonds[i * MAX_BONDS + last];
      }
      bonds[i * MAX_BONDS + last].partner = -1;
      bc = last;
    } else {
      k += 1u;
    }
  }
  atomicStore(&cellAtomics[OFF_NEWBC + i], i32(bc));

  let polVal = select(clamp(maxNeighborPol, 0.1, 1.0), 1.0, bc == 0u);
  atomicStore(&cellAtomics[OFF_POL_NEXT + i], i32(round(polVal * 10000.0)));

  let effFreq = muscleFreq * (1.0 + 0.55 * abs(cpgDrive));
  let phaseDelta = select(effFreq, effFreq + 0.18 * atan2(sumSin, sumCos + 0.001), bc > 0u);

  // Continuous neural sensory taxis & CPG stimulation
  var sensoryStim = 0.0;
  if (pNeural > 0.12) {
    let gxL = max(0, gx - 1);
    let gxR = min(i32(GW) - 1, gx + 1);
    let gyU = max(0, gy - 1);
    let gyD = min(i32(GH) - 1, gy + 1);
    let gradX = sensorVal(u32(gy) * GW + u32(gxR), sensorKind) - sensorVal(u32(gy) * GW + u32(gxL), sensorKind);
    let gradY = sensorVal(u32(gyD) * GW + u32(gx), sensorKind) - sensorVal(u32(gyU) * GW + u32(gx), sensorKind);
    let gMag2 = gradX * gradX + gradY * gradY;
    if (gMag2 > 0.00001) {
      let wantA = atan2(gradY, gradX);
      let dA = wrapAngle(wantA - ang);
      torque += clamp(dA * (0.10 + 0.16 * pNeural), -0.22, 0.22);
      if (gMag2 > 0.25) {
        sensoryStim += min(0.85, sqrt(gMag2) * 0.45 * pNeural);
      }
    }
    if (energy > 12.0) {
      let thrust = 0.18 * pNeural;
      fx += cos(ang) * thrust;
      fy += sin(ang) * thrust;
      eDelta -= 0.09 * pNeural;
    }
  }

  // Steric repulsion, Red Queen Lytic bites & 1-to-1 mutual cross-link / holobiont proposal
  let x0 = max(0, gx - 1);
  let x1 = min(i32(GW) - 1, gx + 1);
  let y0 = max(0, gy - 1);
  let y1 = min(i32(GH) - 1, gy + 1);
  let canPropose = (crossLinkGene || holobiontGene) && bc < maxBonds && bc < MAX_BONDS && energy > 30.0;
  var bestProp = -1;
  var bestPropD2 = bondRestLen * 1.25 * bondRestLen * 1.25;
  var bestPropAng = 0.0;
  var bestPropDist = 0.0;
  var bestPropHolo = 0u;

  for (var ny = y0; ny <= y1; ny++) {
    for (var nx = x0; nx <= x1; nx++) {
      let headU = atomicLoad(&gridMatter[GM_HEAD + u32(ny) * GW + u32(nx)]);
      var jSigned = select(i32(headU), -1, headU == 0xFFFFFFFFu);
      var steps = 0u;
      loop {
        if (jSigned < 0 || steps >= 48u) { break; }
        steps += 1u;
        let j = u32(jSigned);
        if (j != i) {
          let jPosVel = cells[j].posVel;
          let dx = jPosVel.x - x;
          let dy = jPosVel.y - y;
          let d2 = dx * dx + dy * dy;
          let jG0Vec = cells[j].g0;
          let jKin = (jG0Vec.x >> 24u) & 255u;
          let kinDiff = countOneBits((kin ^ jKin) & 255u);

          if (d2 < 196.0 && d2 > 0.01) {
            let dist = sqrt(d2);
            let push = (14.0 - dist) * 0.16;
            fx -= (dx / dist) * push;
            fy -= (dy / dist) * push;

            if (pNeural > 0.16 && kinDiff >= 3u) {
              sensoryStim = 0.95;
            }

            // Continuous Lytic Red Queen Predation (thermodynamically bounded by atomic prey ATP budget!)
            if (pLytic >= 0.24 && dist < 12.5 && kinDiff >= 3u && !isBondedLocal(i, bc, jSigned)) {
              let jShell = cells[j].physA.w;
              let preyToxin = jKin & 15u;
              let mismatch = countOneBits((preyToxin ^ detoxKey) & 15u);
              let armorMult = 1.0 - 0.80 * jShell;
              var keyMult = 0.25;
              var assim = 0.25;
              if (mismatch == 0u) { keyMult = 1.45; assim = 0.85; }
              else if (mismatch == 1u) { keyMult = 1.0; assim = 0.75; }
              else if (mismatch == 2u) { keyMult = 0.55; assim = 0.5; }
              let rawDmg = 34.0 * pLytic * armorMult * keyMult;
              let rawMilli = i32(round(rawDmg * 1000.0));
              let extractedMilli = atomicClaimPreyEnergy(j, rawMilli);
              atomicAdd(&cellAtomics[OFF_EACC + j], -rawMilli);
              eDelta += (f32(extractedMilli) * 0.001) * assim;
              if (mismatch >= 3u) {
                eDelta -= 7.5 * pLytic;
              }
              atomicAdd(&cellAtomics[OFF_COUNTERS + 2u], 1);
              if (jShell < 0.42 && mismatch <= 1u) {
                atomicStore(&cellAtomics[OFF_TEAR + j], 1);
              }
              atomicStore(&cellAtomics[OFF_PAIN + j], 1);
            }
          }

          if (canPropose && d2 > 64.0 && d2 < bestPropD2 && !isBondedLocal(i, bc, jSigned)) {
            let jG0 = jG0Vec.x;
            let jG2 = jG0Vec.z;
            let jInfo = cells[j].info;
            let jBc = jInfo.z;
            let jMaxB = select(1u + (((jG0 >> 8u) & 7u) % 6u), 0u, ((jG0 >> 4u) & 15u) == 0u);
            if (jBc < jMaxB && jBc < MAX_BONDS && cells[j].state.x > 30.0) {
              let jLin = jInfo.y;
              let jPhysA = cells[j].physA;
              let jLytic = cells[j].physB.x;
              let physDiff =
                abs(pPhoto - jPhysA.x) +
                abs(pChemo - jPhysA.y) +
                abs(pMuscle - jPhysA.z) +
                abs(pShell - jPhysA.w);
              let kinCloseOk = crossLinkGene && ((jG2 >> 24u) & 1u) != 0u && kinDiff <= 1u && bc >= 1u && jBc >= 1u;
              let holoOk = holobiontGene &&
                ((jG2 >> 25u) & 1u) != 0u &&
                jLin != linI &&
                kinDiff >= 3u &&
                physDiff > 0.35 &&
                pLytic < 0.3 &&
                jLytic < 0.3 &&
                countOneBits(((kin & 15u) ^ ((jG2 >> 19u) & 15u)) & 15u) <= 1u;
              if (kinCloseOk || holoOk) {
                bestProp = jSigned;
                bestPropD2 = d2;
                bestPropDist = sqrt(d2);
                bestPropAng = wrapAngle(atan2(dy, dx) - ang);
                bestPropHolo = select(0u, 1u, !kinCloseOk && holoOk);
              }
            }
          }
        }
        jSigned = atomicLoad(&cellAtomics[OFF_CELL_NEXT + j]);
      }
    }
  }

  if (bestProp >= 0) {
    atomicStore(&cellAtomics[OFF_PROPOSE + i], bestProp);
    atomicStore(&cellAtomics[OFF_PROPOSE_ANG + i], i32(round(bestPropAng * 10000.0)));
    let lenPacked = (i32(round(bestPropDist * 100.0)) & 0xFFFFFF) | (i32(bestPropHolo) << 24);
    atomicStore(&cellAtomics[OFF_PROPOSE_LEN + i], lenPacked);
  }

  let nextV = tanh(curExc * 0.58 + synInput * 0.62 + sensoryStim);
  atomicStore(&cellAtomics[OFF_EXC_NEXT + i], i32(round(nextV * 10000.0)));

  // Anisotropic fluid drag against REAL D2Q9 LBM velocity (ux, uy) + equal-and-opposite reaction!
  let lbmM = lbmMacro[gIdx];
  let fluidVx = lbmM.x * LBM_TO_WORLD_VEL;
  let fluidVy = lbmM.y * LBM_TO_WORLD_VEL;
  let relX = vx - fluidVx;
  let relY = vy - fluidVy;
  let cxA = cos(ang);
  let syA = sin(ang);
  let vPar = relX * cxA + relY * syA;
  let vPerp = -relX * syA + relY * cxA;
  let cPar = 0.14 - 0.06 * pMuscle;
  let cPerp = 0.22 + 0.26 * pMuscle;
  let dragFx = cxA * vPar * cPar - syA * vPerp * cPerp;
  let dragFy = syA * vPar * cPar + cxA * vPerp * cPerp;
  fx -= dragFx;
  fy -= dragFy;
  ibPushX += dragFx * 0.0022;
  ibPushY += dragFy * 0.0022;

  if (abs(ibPushX) > 0.00002 || abs(ibPushY) > 0.00002) {
    atomicAdd(&cellAtomics[OFF_IB_FX + gIdx], i32(round(ibPushX * 100000.0)));
    atomicAdd(&cellAtomics[OFF_IB_FY + gIdx], i32(round(ibPushY * 100000.0)));
  }

  var buoy = -0.026 * pPhoto - 0.015 * pMuscle + 0.055 * pChemo + 0.095 * pShell + 0.008 * pLytic;
  if (gy < 12) { buoy += 0.065 * (1.0 - f32(gy) / 12.0); }
  fy += buoy + buoyancyBias;

  if (eDelta != 0.0) {
    atomicAdd(&cellAtomics[OFF_EACC + i], i32(round(eDelta * 1000.0)));
  }
  cells[i].forceAcc = vec4<f32>(fx, fy, torque, phaseDelta);
}

// =========================================================================
// PASS 9: Kinematics, Holdfasts, Mutual Bond Commit, 6x6 Softmax GRN, Metabolism, Division, Death
// =========================================================================
@compute @workgroup_size(128)
fn pass_cell_lifecycle(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= MAX_CELLS) { return; }

  // Strict guard: only cells alive at tick start (claim == 1) execute lifecycle; newborns (claim == 2) wait till next tick!
  if (atomicLoad(&cellAtomics[OFF_CLAIM + i]) != 1) { return; }

  var c = cells[i];
  if ((c.info.x & 1u) == 0u) { return; }

  let g0 = c.g0.x;
  let g1 = c.g0.y;
  let g2 = c.g0.z;
  let cleaveSteps = g0 & 15u;
  let adhNib = (g0 >> 4u) & 15u;
  let adhesionProb = f32(adhNib) / 15.0;
  let maxBonds = select(1u + (((g0 >> 8u) & 7u) % 6u), 0u, adhNib == 0u);
  let symmetryMirror = ((g0 >> 11u) & 1u) != 0u;
  let muscleAmp = f32((g0 >> 12u) & 15u) / 15.0;
  let phaseLag = ((f32((g0 >> 20u) & 15u) / 15.0) * 2.0 - 1.0) * 1.45;

  let divEnergy = 115.0 + (f32(g1 & 15u) / 15.0) * 95.0;
  let secA = f32((g1 >> 4u) & 15u) / 15.0;
  let secB = f32((g1 >> 8u) & 15u) / 15.0;
  let contactInhibit = (g1 >> 12u) & 15u;
  let propaguleBurst = ((g1 >> 16u) & 1u) != 0u;

  let bondRestLen = 11.5 + (f32(g2 & 15u) / 15.0) * 11.0;
  let holdfastGene = ((g2 >> 23u) & 1u) != 0u;
  let polDecay = 0.55 + (f32(getNib(c.g0, c.g1, c.g2, 72u)) / 15.0) * 0.4;
  let growthPolBias = decNibSigned(getNib(c.g0, c.g1, c.g2, 73u));

  var bc = u32(max(0, atomicLoad(&cellAtomics[OFF_NEWBC + i])));
  var vx = (c.posVel.z + c.forceAcc.x) * 0.94;
  var vy = (c.posVel.w + c.forceAcc.y) * 0.94;

  let curGx = clamp(i32(floor(c.posVel.x / CELL_SCALE)), 0, i32(GW) - 1);
  let curGy = clamp(i32(floor(c.posVel.y / CELL_SCALE)), 0, i32(GH) - 1);
  var touchesCoral = curGy >= i32(GH) - 2;
  if (!touchesCoral && curGy + 1 < i32(GH)) {
    touchesCoral = atomicLoad(&gridMatter[GM_CUR + (u32(curGy + 1) * GW + u32(curGx)) * 4u + 2u]) >= CORAL_SOLID;
  }
  if (!touchesCoral && curGy > 0) {
    touchesCoral = atomicLoad(&gridMatter[GM_CUR + (u32(curGy - 1) * GW + u32(curGx)) * 4u + 2u]) >= CORAL_SOLID;
  }
  if (!touchesCoral && curGx > 0) {
    touchesCoral = atomicLoad(&gridMatter[GM_CUR + (u32(curGy) * GW + u32(curGx - 1)) * 4u + 2u]) >= CORAL_SOLID;
  }
  if (!touchesCoral && curGx + 1 < i32(GW)) {
    touchesCoral = atomicLoad(&gridMatter[GM_CUR + (u32(curGy) * GW + u32(curGx + 1)) * 4u + 2u]) >= CORAL_SOLID;
  }
  let isAnchored = holdfastGene && touchesCoral && c.state.x > 15.0;
  if (isAnchored) {
    vx *= 0.16;
    vy *= 0.16;
  }

  let sp = length(vec2<f32>(vx, vy));
  if (sp > 6.5) {
    let sc = 6.5 / sp;
    vx *= sc;
    vy *= sc;
  }
  var nx = c.posVel.x + vx;
  var ny = c.posVel.y + vy;
  if (nx < 16.0) { nx = 16.0; vx = abs(vx) * 0.5; }
  else if (nx > WORLD_W - 16.0) { nx = WORLD_W - 16.0; vx = -abs(vx) * 0.5; }
  if (ny < 16.0) { ny = 16.0; vy = abs(vy) * 0.5; }
  else if (ny > WORLD_H - 18.0) { ny = WORLD_H - 18.0; vy = -abs(vy) * 0.4; }

  let cgx = clamp(i32(floor(nx / CELL_SCALE)), 0, i32(GW) - 1);
  let cgy = clamp(i32(floor(ny / CELL_SCALE)), 0, i32(GH) - 1);
  if (atomicLoad(&gridMatter[GM_CUR + (u32(cgy) * GW + u32(cgx)) * 4u + 2u]) >= CORAL_SOLID) {
    nx = c.posVel.x;
    ny = c.posVel.y;
    vx *= -0.35;
    vy *= -0.35;
  }

  let ang = wrapAngle(c.state.y + c.forceAcc.z);
  let nextPh = c.state.z + c.forceAcc.w;
  let phase = nextPh - TAU * floor(nextPh / TAU);
  let age = c.state.w + 1.0;

  let pol = f32(atomicLoad(&cellAtomics[OFF_POL_NEXT + i])) * 0.0001;
  var exc = f32(atomicLoad(&cellAtomics[OFF_EXC_NEXT + i])) * 0.0001;
  if (atomicLoad(&cellAtomics[OFF_PAIN + i]) != 0) {
    exc = 1.0;
  }
  let torn = select(0u, 1u, atomicLoad(&cellAtomics[OFF_TEAR + i]) != 0);
  let origBasin = (c.info.w >> 2u) & 3u;
  let excByte = u32(clamp(i32(round(exc * 127.0 + 128.0)), 0, 255));
  let nextFlags = torn | select(0u, 2u, isAnchored) | (origBasin << 2u) | (excByte << 4u);

  // Race-free 1-to-1 mutual secondary cross-link / holobiont commit (writes ONLY own bond slot!)
  let propJ = atomicLoad(&cellAtomics[OFF_PROPOSE + i]);
  if (propJ >= 0 && u32(propJ) < MAX_CELLS && bc < maxBonds && bc < MAX_BONDS) {
    if (atomicLoad(&cellAtomics[OFF_PROPOSE + u32(propJ)]) == i32(i)) {
      let packed = atomicLoad(&cellAtomics[OFF_PROPOSE_LEN + i]);
      let dist = f32(packed & 0xFFFFFF) * 0.01;
      let isHolo = (packed >> 24) != 0;
      let relAng = f32(atomicLoad(&cellAtomics[OFF_PROPOSE_ANG + i])) * 0.0001;
      let phaseOff = select(0.35, -0.35, i > u32(propJ));
      bonds[i * MAX_BONDS + bc] = BondSlot(propJ, max(8.0, dist), relAng, phaseOff);
      bc += 1u;
      if (i < u32(propJ)) {
        let ctrOff = select(4u, 5u, isHolo);
        atomicAdd(&cellAtomics[OFF_COUNTERS + ctrOff], 1);
      }
    }
  }

  let gx = clamp(i32(floor(nx / CELL_SCALE)), 0, i32(GW) - 1);
  let gy = clamp(i32(floor(ny / CELL_SCALE)), 0, i32(GH) - 1);
  let gIdx = u32(gy) * GW + u32(gx);
  let env = gridEnv[gIdx];
  let light = env.x;
  let o2 = env.y;
  let morphA = env.z;
  let morphB = env.w;

  var pA = c.physA;
  var pB = vec4<f32>(c.physB.x, c.physB.y, pol, exc);
  var infoX = c.info.x;

  // EVOLVABLE 6x6 CONTINUOUS GRN UPDATE (every 8 ticks, reading Light, O2, Turing, Hox, Real LBM Fluid, ATP/Exc)
  if (((params.tick + i) & 7u) == 0u) {
    let lbmM = lbmMacro[gIdx];
    let fluidSig = clamp(
      length(lbmM.xy) * 8.0 + abs(lbmM.w) * 20.0 + (lbmM.z - 1.0) * 12.0 - 0.3,
      -1.0,
      1.0
    );
    var inp: array<f32, 6>;
    inp[0] = light * 2.0 - 1.0;
    inp[1] = o2 * 2.0 - 1.0;
    inp[2] = clamp((morphA - morphB) * 2.5, -1.0, 1.0);
    inp[3] = clamp((f32(bc) - 1.5) * 0.45 + (pol - 0.5) * 0.9, -1.0, 1.0);
    inp[4] = fluidSig;
    inp[5] = clamp((c.state.x - 90.0) / 90.0 + exc * 0.35, -1.0, 1.0);

    var prevP: array<f32, 6>;
    prevP[0] = pA.x; prevP[1] = pA.y; prevP[2] = pA.z; prevP[3] = pA.w; prevP[4] = pB.x; prevP[5] = pB.y;

    var zs: array<f32, 6>;
    var maxZ = -1e9;
    for (var o = 0u; o < 6u; o++) {
      var acc =
        decNibSigned(getNib(c.g0, c.g1, c.g2, 60u + o)) * 3.15 +
        decNibSigned(getNib(c.g0, c.g1, c.g2, 66u + o)) * 1.75 * prevP[o];
      let rowBase = 24u + o * 6u;
      for (var k = 0u; k < 6u; k++) {
        acc += decNibSigned(getNib(c.g0, c.g1, c.g2, rowBase + k)) * 2.45 * inp[k];
      }
      zs[o] = acc;
      maxZ = max(maxZ, acc);
    }
    var sumExp = 0.0;
    for (var o = 0u; o < 6u; o++) {
      zs[o] = exp(max(-12.0, zs[o] - maxZ));
      sumExp += zs[o];
    }
    let invSum = 1.0 / max(1e-6, sumExp);
    let n0 = prevP[0] * 0.68 + zs[0] * invSum * 0.32;
    let n1 = prevP[1] * 0.68 + zs[1] * invSum * 0.32;
    let n2 = prevP[2] * 0.68 + zs[2] * invSum * 0.32;
    let n3 = prevP[3] * 0.68 + zs[3] * invSum * 0.32;
    let n4 = prevP[4] * 0.68 + zs[4] * invSum * 0.32;
    let n5 = prevP[5] * 0.68 + zs[5] * invSum * 0.32;
    pA = vec4<f32>(n0, n1, n2, n3);
    pB = vec4<f32>(n4, n5, pol, exc);

    var dom = 0u;
    var bestV = n0;
    if (n1 > bestV) { bestV = n1; dom = 1u; }
    if (n2 > bestV) { bestV = n2; dom = 2u; }
    if (n3 > bestV) { bestV = n3; dom = 3u; }
    if (n4 > bestV) { bestV = n4; dom = 4u; }
    if (n5 > bestV) { dom = 5u; }
    infoX = (infoX & ~(7u << 1u)) | ((dom & 7u) << 1u);
  }

  let pPhoto = pA.x;
  let pChemo = pA.y;
  let pMuscle = pA.z;
  let pShell = pA.w;
  let pLytic = pB.x;

  // Secrete 2-Morphogen Turing pair
  if (secA > 0.2) {
    let addA = secA * (0.02 + 0.03 * select(0.4, 1.0, bc >= 2u));
    atomicAdd(&gridMatter[GM_MA_ADD + gIdx], u32(round(addA * 10000.0)));
  }
  if (secB > 0.2) {
    atomicAdd(&gridMatter[GM_MB_ADD + gIdx], u32(round(secB * 0.032 * 10000.0)));
  }

  // Continuous thermodynamically honest metabolism
  let eAcc = f32(atomicLoad(&cellAtomics[OFF_EACC + i])) * 0.001;
  var energy = c.state.x + eAcc;
  let solarBleach = (params.flags & 2u) != 0u;
  if (pPhoto > 0.05) {
    let bleach = select(1.0, 0.55, solarBleach && gy < 18);
    let uvInhib = select(1.0, 0.72, gy < 8);
    let nutCnt = f32(atomicLoad(&gridMatter[GM_CUR + gIdx * 4u + 0u]));
    let nutFactor = min(1.0, 0.28 + 0.37 * nutCnt);
    energy += pPhoto * light * 5.4 * nutFactor * bleach * uvInhib;
    atomicAdd(&gridMatter[GM_O2_ADD + gIdx], u32(round(pPhoto * light * 0.036 * nutFactor * 10000.0)));
  }
  if (pChemo > 0.05) {
    let anoxicEff = max(0.0, 1.0 - o2 * 1.45);
    if (anoxicEff > 0.08 && gy >= i32(GH) - 20) {
      let nutCnt = f32(atomicLoad(&gridMatter[GM_CUR + gIdx * 4u + 0u]));
      let ventFactor = min(1.0, 0.30 + 0.34 * nutCnt);
      energy += pChemo * 2.4 * anoxicEff * ventFactor;
    }
    if (anoxicEff > 0.08 && (hash3(params.seed, params.tick, i) & 3u) == 0u) {
      if (atomicTakeMatter(gIdx, 1u)) {
        atomicAdd(&gridMatter[GM_CUR + gIdx * 4u + 0u], 1u);
        energy += pChemo * 10.5 * anoxicEff;
      }
    }
    if (o2 > 0.56) {
      energy -= pChemo * (o2 - 0.56) * 3.6;
    }
  }
  if (pLytic > 0.14 && (hash3(params.seed, params.tick, i + 91u) & 7u) == 0u) {
    if (atomicTakeMatter(gIdx, 1u)) {
      atomicAdd(&gridMatter[GM_CUR + gIdx * 4u + 0u], 1u);
      let solidHere = atomicLoad(&cellAtomics[OFF_IB_SOLID + gIdx]);
      let gutBonus = select(1.0, 1.45, solidHere > 500);
      energy += pLytic * 15.0 * gutBonus;
    }
  }

  let wear = select(0.0, (age - 900.0) * 0.0022, age > 900.0);
  let baseMaint = select(0.48, 0.35, bc >= 1u);
  let maint = baseMaint + pMuscle * muscleAmp * 0.16 + pLytic * 0.12 + select(0.0, 0.04, isAnchored) + wear;
  energy = min(255.0, energy - maint);

  if (energy <= 0.0) {
    cells[i].info.x = 0u;
    cells[i].info.z = 0u;
    cells[i].info.w = 0u;
    cells[i].state.x = 0.0;
    atomicAdd(&cellAtomics[OFF_COUNTERS + 1u], 1);
    if (pShell >= 0.34 && gy >= i32(GH) / 4) {
      atomicAdd(&gridMatter[GM_CUR + gIdx * 4u + 2u], 1u);
      atomicAdd(&cellAtomics[OFF_COUNTERS + 3u], 1);
    } else {
      atomicAdd(&gridMatter[GM_CUR + gIdx * 4u + 1u], 1u);
    }
    return;
  }

  // Conserved Cell Division + GRN Polarity Growth Modulation + Ohno Gene Duplication + Isolated Shadow!
  let divThreshold = clamp(divEnergy - growthPolBias * (pol - 0.5) * 28.0, 95.0, 230.0);
  if (energy >= divThreshold) {
    let preferOrg = (pChemo + pLytic) > pPhoto;
    let p0 = select(0u, 1u, preferOrg);
    let p1 = 1u - p0;
    let offs = array<i32, 5>(0, -1, 1, -i32(GW), i32(GW));
    var gotMatter = false;
    var srcIdx = gIdx;
    var srcPool = p0;
    for (var pi = 0u; pi < 2u && !gotMatter; pi++) {
      let pool = select(p1, p0, pi == 0u);
      for (var oi = 0u; oi < 5u && !gotMatter; oi++) {
        let ni = i32(gIdx) + offs[oi];
        if (ni >= 0 && ni < i32(GSIZE)) {
          if (atomicTakeMatter(u32(ni), pool)) {
            gotMatter = true;
            srcIdx = u32(ni);
            srcPool = pool;
          }
        }
      }
    }

    if (gotMatter) {
      let rDiv = hash3(params.seed, params.tick, i * 131u + 7u);
      let mirSign = select(1.0, -1.0, symmetryMirror && (bc & 1u) == 1u);
      let cleaveRad = (f32(cleaveSteps) * 12.0 * PI / 180.0) * mirSign;
      let childAng = wrapAngle(ang + cleaveRad);
      let spawnDist = clamp(bondRestLen * 0.92, 11.0, 18.0);
      let cx = clamp(nx + cos(childAng) * spawnDist, 18.0, WORLD_W - 18.0);
      let cy = clamp(ny + sin(childAng) * spawnDist, 18.0, WORLD_H - 22.0);
      let dgx = clamp(i32(floor(cx / CELL_SCALE)), 0, i32(GW) - 1);
      let dgy = clamp(i32(floor(cy / CELL_SCALE)), 0, i32(GH) - 1);

      var claimedSlot = -1;
      if (atomicLoad(&gridMatter[GM_CUR + (u32(dgy) * GW + u32(dgx)) * 4u + 2u]) < CORAL_SOLID) {
        let startSlot = rDiv & (MAX_CELLS - 1u);
        for (var probe = 0u; probe < 16u; probe++) {
          let cand = (startSlot + probe * 97u) & (MAX_CELLS - 1u);
          let res = atomicCompareExchangeWeak(&cellAtomics[OFF_CLAIM + cand], 0, 2);
          if (res.exchanged) {
            claimedSlot = i32(cand);
            break;
          }
        }
      }

      if (claimedSlot < 0) {
        // Exact conservation refund!
        atomicAdd(&gridMatter[GM_CUR + srcIdx * 4u + srcPool], 1u);
      } else {
        let child = u32(claimedSlot);
        let halfE = (energy - 14.0) * 0.5;
        energy = halfE;

        var gArr = array<u32, 12>(
          c.g0.x, c.g0.y, c.g0.z, c.g0.w,
          c.g1.x, c.g1.y, c.g1.z, c.g1.w,
          c.g2.x, c.g2.y, c.g2.z, c.g2.w
        );
        if (params.mutationScale > 0.0) {
          let tries = select(1u, 3u, params.mutationScale >= 2.0);
          for (var mp = 0u; mp < tries; mp++) {
            let h = select(hashU32(rDiv ^ (mp * 0x9e3779b9u)), rDiv, mp == 0u);
            if ((h & 3u) == 0u) { gArr[0] = gArr[0] ^ (1u << ((h >> 2u) & 31u)); }
            if (((h >> 8u) & 3u) == 0u) { gArr[1] = gArr[1] ^ (1u << ((h >> 10u) & 31u)); }
            let h2 = hashU32(h ^ 0x6c8e9cf5u);
            if ((h2 & 3u) == 0u) { gArr[2] = gArr[2] ^ (1u << ((h2 >> 2u) % 26u)); }

            let hGrn = hashU32(h ^ 0x3c6ef372u);
            if ((hGrn & 1u) == 0u) {
              let nib = 24u + ((hGrn >> 2u) % 50u);
              let curNib = i32(getNibInArr(&gArr, nib));
              let delta = select(-1, 1, ((hGrn >> 10u) & 1u) == 0u);
              setNibInArr(&gArr, nib, u32(clamp(curNib + delta, 1, 15)));
            }
            if (((hGrn >> 16u) & 15u) == 0u) {
              let srcRow = (hGrn >> 20u) % 6u;
              let dstRow = (hGrn >> 24u) % 6u;
              if (srcRow != dstRow) {
                for (var col = 0u; col < 6u; col++) {
                  let v = getNibInArr(&gArr, 24u + srcRow * 6u + col);
                  setNibInArr(&gArr, 24u + dstRow * 6u + col, v);
                }
                atomicAdd(&cellAtomics[OFF_COUNTERS + 6u], 1);
              }
            }
            // Strictly isolated neutral shadow word g[11]
            let hShadow = hashU32(h ^ 0xa5a55a5au);
            if ((hShadow & 3u) == 0u) { gArr[11] = gArr[11] ^ (1u << ((hShadow >> 2u) & 31u)); }
          }
        }

        let morphCap = select(2.0, 0.14 + f32(15u - contactInhibit) * 0.055, contactInhibit > 0u);
        let inhibited = morphA >= morphCap;
        let rollAdh = f32((rDiv >> 16u) & 255u) / 255.0;
        let willBond = !inhibited && bc < maxBonds && bc < MAX_BONDS && rollAdh < adhesionProb;
        let launch = select(0.0, 1.15, !willBond && propaguleBurst);

        let cKin = (gArr[0] >> 24u) & 255u;
        let nextGen = min(65535u, ((infoX >> 16u) & 0xFFFFu) + 1u);
        let domC = (infoX >> 1u) & 7u;
        let cPhRaw = phase + phaseLag;
        let cPh = cPhRaw - TAU * floor(cPhRaw / TAU);
        let childPol = select(1.0, pol * polDecay, willBond);

        var childCell: CellData;
        childCell.posVel = vec4<f32>(cx, cy, vx + cos(childAng) * launch, vy + sin(childAng) * launch);
        childCell.state = vec4<f32>(halfE, childAng, cPh, 0.0);
        childCell.info = vec4<u32>(
          1u | (domC << 1u) | (cKin << 8u) | (nextGen << 16u),
          c.info.y,
          select(0u, 1u, willBond),
          (origBasin << 2u) | (128u << 4u)
        );
        childCell.physA = pA;
        childCell.physB = vec4<f32>(pB.x, pB.y, childPol, 0.0);
        childCell.forceAcc = vec4<f32>(0.0, 0.0, 0.0, 0.0);
        childCell.g0 = vec4<u32>(gArr[0], gArr[1], gArr[2], gArr[3]);
        childCell.g1 = vec4<u32>(gArr[4], gArr[5], gArr[6], gArr[7]);
        childCell.g2 = vec4<u32>(gArr[8], gArr[9], gArr[10], gArr[11]);

        for (var b = 0u; b < MAX_BONDS; b++) {
          bonds[child * MAX_BONDS + b] = BondSlot(-1, 15.0, 0.0, 0.0);
        }
        if (willBond) {
          bonds[i * MAX_BONDS + bc] = BondSlot(i32(child), bondRestLen, cleaveRad, phaseLag);
          bc += 1u;
          bonds[child * MAX_BONDS + 0u] = BondSlot(i32(i), bondRestLen, PI, -phaseLag);
        }
        cells[child] = childCell;
        atomicAdd(&cellAtomics[OFF_COUNTERS + 0u], 1);
      }
    }
  }

  cells[i].posVel = vec4<f32>(nx, ny, vx, vy);
  cells[i].state = vec4<f32>(energy, ang, phase, age);
  cells[i].info = vec4<u32>(infoX, c.info.y, bc, nextFlags);
  cells[i].physA = pA;
  cells[i].physB = pB;
}
`;

export const MORPHOGEN_RENDER_WGSL = /* wgsl */ `
const GW: u32 = ${GW}u;
const GH: u32 = ${GH}u;
const WORLD_W: f32 = ${WORLD_W}.0;
const WORLD_H: f32 = ${WORLD_H}.0;
const MAX_CELLS: u32 = ${MAX_CELLS}u;
const MAX_BONDS: u32 = ${MAX_BONDS}u;
const CORAL_SOLID: u32 = ${CORAL_SOLID_THRESHOLD}u;

struct RenderUniforms {
  camX: f32,
  camY: f32,
  zoom: f32,
  aspect: f32,
  time: f32,
  lens: u32,       // 0=Natural, 1=Vorticity, 2=Turing, 3=Redox, 4=Neural, 5=Clades
  selectedLin: u32,
  flags: u32,      // bit0=archipelagoWalls, bit1=showToolRing
  toolX: f32,
  toolY: f32,
  toolRadius: f32,
  pad0: f32,
};

struct CellData {
  posVel: vec4<f32>,
  state: vec4<f32>,
  info: vec4<u32>,
  physA: vec4<f32>,
  physB: vec4<f32>,
  forceAcc: vec4<f32>,
  g0: vec4<u32>,
  g1: vec4<u32>,
  g2: vec4<u32>,
};

struct BondSlot {
  partner: i32,
  restLen: f32,
  restAng: f32,
  phaseOff: f32,
};

@group(0) @binding(0) var<uniform> ru: RenderUniforms;
@group(0) @binding(1) var<storage, read> cells: array<CellData>;
@group(0) @binding(2) var<storage, read> bonds: array<BondSlot>;
@group(0) @binding(3) var<storage, read> gridMatter: array<u32>;
@group(0) @binding(4) var<storage, read> gridEnv: array<vec4<f32>>;
@group(0) @binding(5) var<storage, read> lbmMacro: array<vec4<f32>>;

fn worldToClip(wp: vec2<f32>) -> vec2<f32> {
  let halfH = WORLD_H * 0.5 / ru.zoom;
  let halfW = halfH * ru.aspect;
  let nx = (wp.x - ru.camX) / halfW;
  let ny = -(wp.y - ru.camY) / halfH;
  return vec2<f32>(nx, ny);
}

fn physColor(pA: vec4<f32>, pB: vec4<f32>) -> vec3<f32> {
  let cPhoto = vec3<f32>(0.20, 0.94, 0.56);
  let cChemo = vec3<f32>(0.78, 0.44, 1.00);
  let cMuscle = vec3<f32>(0.24, 0.90, 1.00);
  let cShell = vec3<f32>(0.97, 0.85, 0.54);
  let cLytic = vec3<f32>(1.00, 0.36, 0.40);
  let cNeural = vec3<f32>(1.00, 0.95, 0.58);
  let sum = max(0.001, pA.x + pA.y + pA.z + pA.w + pB.x + pB.y);
  return (cPhoto * pA.x + cChemo * pA.y + cMuscle * pA.z + cShell * pA.w + cLytic * pB.x + cNeural * pB.y) / sum;
}

fn lineageColor(lin: u32) -> vec3<f32> {
  let h = f32((lin * 2654435761u) & 1023u) / 1024.0;
  let k = vec3<f32>(1.0, 2.0 / 3.0, 1.0 / 3.0);
  let p = abs(fract(vec3<f32>(h) + k) * 6.0 - 3.0);
  return 0.28 + 0.72 * clamp(p - 1.0, vec3<f32>(0.0), vec3<f32>(1.0));
}

fn sampleEnv(uv: vec2<f32>) -> vec4<f32> {
  let fx = clamp(uv.x * f32(GW) - 0.5, 0.0, f32(GW - 1u));
  let fy = clamp(uv.y * f32(GH) - 0.5, 0.0, f32(GH - 1u));
  let x0 = u32(floor(fx));
  let y0 = u32(floor(fy));
  let x1 = min(GW - 1u, x0 + 1u);
  let y1 = min(GH - 1u, y0 + 1u);
  let tx = fx - f32(x0);
  let ty = fy - f32(y0);
  let a = mix(gridEnv[y0 * GW + x0], gridEnv[y0 * GW + x1], tx);
  let b = mix(gridEnv[y1 * GW + x0], gridEnv[y1 * GW + x1], tx);
  return mix(a, b, ty);
}

fn sampleMacro(uv: vec2<f32>) -> vec4<f32> {
  let fx = clamp(uv.x * f32(GW) - 0.5, 0.0, f32(GW - 1u));
  let fy = clamp(uv.y * f32(GH) - 0.5, 0.0, f32(GH - 1u));
  let x0 = u32(floor(fx));
  let y0 = u32(floor(fy));
  let x1 = min(GW - 1u, x0 + 1u);
  let y1 = min(GH - 1u, y0 + 1u);
  let tx = fx - f32(x0);
  let ty = fy - f32(y0);
  let a = mix(lbmMacro[y0 * GW + x0], lbmMacro[y0 * GW + x1], tx);
  let b = mix(lbmMacro[y1 * GW + x0], lbmMacro[y1 * GW + x1], tx);
  return mix(a, b, ty);
}

fn sampleMatterSmooth(uv: vec2<f32>) -> vec3<f32> {
  let fx = clamp(uv.x * f32(GW) - 0.5, 0.0, f32(GW - 1u));
  let fy = clamp(uv.y * f32(GH) - 0.5, 0.0, f32(GH - 1u));
  let x0 = u32(floor(fx));
  let y0 = u32(floor(fy));
  let x1 = min(GW - 1u, x0 + 1u);
  let y1 = min(GH - 1u, y0 + 1u);
  let tx = fx - f32(x0);
  let ty = fy - f32(y0);
  let i00 = (y0 * GW + x0) * 4u;
  let i10 = (y0 * GW + x1) * 4u;
  let i01 = (y1 * GW + x0) * 4u;
  let i11 = (y1 * GW + x1) * 4u;
  let m00 = vec3<f32>(f32(gridMatter[i00]), f32(gridMatter[i00 + 1u]), f32(gridMatter[i00 + 2u]));
  let m10 = vec3<f32>(f32(gridMatter[i10]), f32(gridMatter[i10 + 1u]), f32(gridMatter[i10 + 2u]));
  let m01 = vec3<f32>(f32(gridMatter[i01]), f32(gridMatter[i01 + 1u]), f32(gridMatter[i01 + 2u]));
  let m11 = vec3<f32>(f32(gridMatter[i11]), f32(gridMatter[i11 + 1u]), f32(gridMatter[i11 + 2u]));
  return mix(mix(m00, m10, tx), mix(m01, m11, tx), ty);
}

// =========================================================================
// RENDER PASS 1: Volumetric Ocean + Real LBM Vorticity/Streamlines + Turing + Coral
// =========================================================================
struct BgOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) clip: vec2<f32>,
};

@vertex
fn vs_bg(@builtin(vertex_index) vi: u32) -> BgOut {
  var pts = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>(3.0, -1.0),
    vec2<f32>(-1.0, 3.0)
  );
  var out: BgOut;
  out.pos = vec4<f32>(pts[vi], 0.0, 1.0);
  out.clip = pts[vi];
  return out;
}

@fragment
fn fs_bg(vIn: BgOut) -> @location(0) vec4<f32> {
  let halfH = WORLD_H * 0.5 / ru.zoom;
  let halfW = halfH * ru.aspect;
  let wp = vec2<f32>(ru.camX + vIn.clip.x * halfW, ru.camY - vIn.clip.y * halfH);
  if (wp.x < 0.0 || wp.x > WORLD_W || wp.y < 0.0 || wp.y > WORLD_H) {
    return vec4<f32>(0.014, 0.024, 0.042, 1.0);
  }

  let uv = vec2<f32>(wp.x / WORLD_W, wp.y / WORLD_H);
  let env = sampleEnv(uv);
  let lbmM = sampleMacro(uv);
  let mat = sampleMatterSmooth(uv);

  let light = env.x;
  let o2 = env.y;
  let mA = env.z;
  let mB = env.w;
  let speed = length(lbmM.xy);
  let vort = lbmM.w;

  // Deep volumetric pelagic backdrop with drifting god-rays & hydrothermal glow
  var col = mix(vec3<f32>(0.025, 0.085, 0.145), vec3<f32>(0.012, 0.024, 0.052), pow(uv.y, 0.85));
  let rayBeam = 0.5 + 0.5 * sin(wp.x * 0.014 + wp.y * 0.004 + ru.time * 0.55);
  col += vec3<f32>(0.04, 0.17, 0.22) * light * (0.55 + 0.45 * rayBeam) * (1.0 - uv.y * 0.65);

  // Subtle fluid caustic ripples driven by real LBM velocity in Natural lens
  let flowPhase = sin(wp.x * 0.045 - lbmM.x * 160.0 + ru.time * 1.6) * cos(wp.y * 0.045 - lbmM.y * 160.0);
  col += vec3<f32>(0.015, 0.065, 0.095) * min(1.0, speed * 14.0) * (0.5 + 0.5 * flowPhase);

  // Dissolved nutrients (teal mist) & marine snow organics (warm amber haze)
  col += vec3<f32>(0.015, 0.11, 0.12) * min(1.0, mat.x * 0.14);
  col += vec3<f32>(0.18, 0.10, 0.04) * min(1.0, mat.y * 0.18);

  // Hydrothermal vents glow along seafloor
  let ventX1 = abs(wp.x - 34.0 * 16.0);
  let ventX2 = abs(wp.x - 84.0 * 16.0);
  let ventX3 = abs(wp.x - 130.0 * 16.0);
  let vMin = min(ventX1, min(ventX2, ventX3));
  let ventGlow = exp(-vMin * 0.012) * smoothstep(0.68, 1.0, uv.y);
  col += vec3<f32>(0.36, 0.10, 0.48) * ventGlow * (0.7 + 0.3 * sin(ru.time * 3.0 + wp.y * 0.05));

  // X-RAY LENSES
  if (ru.lens == 1u) {
    // VORTICITY & STREAMLINES LENS: vivid cyan CCW vs magenta-coral CW real Kármán vortices!
    col *= 0.42;
    let vNorm = clamp(vort * 42.0, -1.0, 1.0);
    let ccw = max(0.0, vNorm);
    let cw = max(0.0, -vNorm);
    col += vec3<f32>(0.06, 0.88, 1.00) * pow(ccw, 0.72) * 0.95;
    col += vec3<f32>(1.00, 0.24, 0.56) * pow(cw, 0.72) * 0.95;
    // Crisp animated flow streamlines oriented along (ux, uy)
    let dir = lbmM.xy / max(0.0005, speed);
    let along = dot(wp, dir) - ru.time * 95.0;
    let across = dot(wp, vec2<f32>(-dir.y, dir.x));
    let streak = smoothstep(0.84, 0.98, abs(sin(across * 0.22))) * (0.45 + 0.55 * sin(along * 0.09));
    col += vec3<f32>(0.65, 0.95, 1.0) * streak * min(1.0, speed * 18.0) * 0.42;
  } else if (ru.lens == 2u) {
    // TURING MORPHOGEN LENS: emerald activator (morphA) vs violet inhibitor (morphB)!
    col *= 0.36;
    col += vec3<f32>(0.14, 0.96, 0.62) * pow(clamp(mA * 2.2, 0.0, 1.0), 0.75) * 0.92;
    col += vec3<f32>(0.68, 0.22, 1.00) * pow(clamp(mB * 2.2, 0.0, 1.0), 0.75) * 0.82;
    let turingEdge = abs(mA - mB);
    col += vec3<f32>(0.98, 0.96, 0.65) * smoothstep(0.18, 0.42, turingEdge) * 0.35;
  } else if (ru.lens == 3u) {
    // REDOX LENS: cyan O2 vs deep violet anoxic plumes
    col = mix(vec3<f32>(0.34, 0.08, 0.48), vec3<f32>(0.05, 0.62, 0.78), clamp(o2, 0.0, 1.0));
  } else if (ru.lens == 4u) {
    // NEURAL CPG LENS: darkened velvet spotlighting signed electrical waves
    col *= 0.26;
  } else if (ru.lens == 5u) {
    // CLADES LENS
    col *= 0.55;
  }

  // Smooth stratified calcified aragonite coral arches & seabed
  if (mat.z > 0.35) {
    let solidAlpha = smoothstep(0.8, f32(CORAL_SOLID), mat.z);
    let strata = 0.85 + 0.15 * sin(wp.y * 0.18 + sin(wp.x * 0.05) * 2.0);
    let rim = smoothstep(0.35, 2.2, mat.z) * (1.0 - smoothstep(2.4, 4.4, mat.z));
    let coralCol = mix(vec3<f32>(0.18, 0.22, 0.30), vec3<f32>(0.78, 0.68, 0.46), solidAlpha) * strata;
    col = mix(col, coralCol + vec3<f32>(0.24, 0.32, 0.28) * rim * light, clamp(solidAlpha * 0.92 + rim * 0.35, 0.0, 1.0));
  }

  // Interactive tool brush preview ring
  if ((ru.flags & 2u) != 0u && ru.toolRadius > 2.0) {
    let dTool = length(wp - vec2<f32>(ru.toolX, ru.toolY));
    let ring = smoothstep(4.5, 0.0, abs(dTool - ru.toolRadius));
    col = mix(col, vec3<f32>(0.38, 0.94, 1.0), ring * 0.75);
  }

  return vec4<f32>(col, 1.0);
}

// =========================================================================
// RENDER PASS 2: Contractile Tendons, Holobiont Bridges & Signed CPG Flashes
// =========================================================================
struct BondOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
  @location(1) col: vec4<f32>,
};

@vertex
fn vs_bond(@builtin(vertex_index) vi: u32, @builtin(instance_index) inst: u32) -> BondOut {
  var out: BondOut;
  let ci = inst / MAX_BONDS;
  let bi = inst % MAX_BONDS;
  let cA = cells[ci];
  if ((cA.info.x & 1u) == 0u || bi >= cA.info.z) {
    out.pos = vec4<f32>(-2.0, -2.0, 0.0, 1.0);
    out.uv = vec2<f32>(0.0);
    out.col = vec4<f32>(0.0);
    return out;
  }
  let slot = bonds[inst];
  if (slot.partner < 0 || u32(slot.partner) <= ci || u32(slot.partner) >= MAX_CELLS) {
    out.pos = vec4<f32>(-2.0, -2.0, 0.0, 1.0);
    out.uv = vec2<f32>(0.0);
    out.col = vec4<f32>(0.0);
    return out;
  }
  let cB = cells[u32(slot.partner)];
  if ((cB.info.x & 1u) == 0u) {
    out.pos = vec4<f32>(-2.0, -2.0, 0.0, 1.0);
    out.uv = vec2<f32>(0.0);
    out.col = vec4<f32>(0.0);
    return out;
  }

  let pA = cA.posVel.xy;
  let pB = cB.posVel.xy;
  let d = pB - pA;
  let len = length(d);
  if (len < 0.5 || len > 80.0) {
    out.pos = vec4<f32>(-2.0, -2.0, 0.0, 1.0);
    out.uv = vec2<f32>(0.0);
    out.col = vec4<f32>(0.0);
    return out;
  }

  let dir = d / len;
  let perp = vec2<f32>(-dir.y, dir.x);
  let muscleMix = (cA.physA.z + cB.physA.z) * 0.5;
  let halfThick = 2.1 + muscleMix * 2.3;

  var quad = array<vec2<f32>, 6>(
    vec2<f32>(0.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(1.0, 1.0),
    vec2<f32>(0.0, -1.0), vec2<f32>(1.0, 1.0), vec2<f32>(0.0, 1.0)
  );
  let q = quad[vi];
  let wp = pA + dir * (q.x * len) + perp * (q.y * halfThick);
  out.pos = vec4<f32>(worldToClip(wp), 0.0, 1.0);
  out.uv = q;

  let isHolo = cA.info.y != cB.info.y;
  let excMix = (cA.physB.w + cB.physB.w) * 0.5;
  var baseCol = mix(physColor(cA.physA, cA.physB), physColor(cB.physA, cB.physB), q.x);
  if (ru.lens == 5u) {
    baseCol = mix(lineageColor(cA.info.y), lineageColor(cB.info.y), q.x);
  }
  if (isHolo) {
    baseCol = mix(baseCol, vec3<f32>(1.0, 0.52, 0.92), 0.72);
  }
  // Signed CPG excitation glow: electric gold (+exc) vs deep cobalt-indigo (-exc)!
  if (abs(excMix) > 0.14) {
    let sigCol = select(vec3<f32>(0.34, 0.56, 1.0), vec3<f32>(1.0, 0.94, 0.42), excMix > 0.0);
    let boost = select(0.55, 0.95, ru.lens == 4u);
    baseCol = mix(baseCol, sigCol, min(1.0, abs(excMix) * boost));
  }
  let alpha = select(0.74, 0.94, isHolo || ru.lens == 4u);
  out.col = vec4<f32>(baseCol, alpha);
  return out;
}

@fragment
fn fs_bond(vIn: BondOut) -> @location(0) vec4<f32> {
  // Softly tapered organic tendon
  let pinch = 1.0 - 0.34 * sin(vIn.uv.x * 3.14159265);
  let d = abs(vIn.uv.y) / max(0.35, pinch);
  let a = smoothstep(1.0, 0.25, d) * vIn.col.a;
  if (a < 0.02) { discard; }
  return vec4<f32>(vIn.col.rgb * (0.85 + 0.3 * (1.0 - d)), a);
}

// =========================================================================
// RENDER PASS 3: Continuous Morphing Physiology SDF Cells (ZERO role if/switch!)
// =========================================================================
struct CellOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) physA: vec4<f32>,
  @location(2) physB: vec4<f32>,
  @location(3) metaV: vec4<f32>, // energyNorm, phase, selected, anchored
  @location(4) baseRgb: vec3<f32>,
};

fn sdHexagon(pIn: vec2<f32>, r: f32) -> f32 {
  let k = vec3<f32>(-0.8660254, 0.5, 0.57735027);
  var p = abs(pIn);
  p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy;
  p -= vec2<f32>(clamp(p.x, -k.z * r, k.z * r), r);
  return length(p) * sign(p.y);
}

@vertex
fn vs_cell(@builtin(vertex_index) vi: u32, @builtin(instance_index) ci: u32) -> CellOut {
  var out: CellOut;
  let c = cells[ci];
  if ((c.info.x & 1u) == 0u) {
    out.pos = vec4<f32>(-2.0, -2.0, 0.0, 1.0);
    out.local = vec2<f32>(0.0);
    out.physA = vec4<f32>(0.0);
    out.physB = vec4<f32>(0.0);
    out.metaV = vec4<f32>(0.0);
    out.baseRgb = vec3<f32>(0.0);
    return out;
  }

  var quad = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(1.0, 1.0),
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, 1.0), vec2<f32>(-1.0, 1.0)
  );
  let q = quad[vi];
  let eNorm = clamp(c.state.x / 180.0, 0.25, 1.2);
  let radius = 7.4 + eNorm * 2.6 + c.physA.w * 1.4;
  let ang = c.state.y;
  let ca = cos(ang);
  let sa = sin(ang);
  let rot = vec2<f32>(q.x * ca - q.y * sa, q.x * sa + q.y * ca);
  let wp = c.posVel.xy + rot * (radius * 1.35);

  out.pos = vec4<f32>(worldToClip(wp), 0.0, 1.0);
  out.local = q * 1.35;
  out.physA = c.physA;
  out.physB = c.physB;
  let isSel = select(0.0, 1.0, ru.selectedLin != 0u && c.info.y == ru.selectedLin);
  let isAnc = select(0.0, 1.0, (c.info.w & 2u) != 0u);
  out.metaV = vec4<f32>(eNorm, c.state.z, isSel, isAnc);
  out.baseRgb = select(physColor(c.physA, c.physB), lineageColor(c.info.y), ru.lens == 5u);
  return out;
}

@fragment
fn fs_cell(vIn: CellOut) -> @location(0) vec4<f32> {
  let pPhoto = vIn.physA.x;
  let pChemo = vIn.physA.y;
  let pMuscle = vIn.physA.z;
  let pShell = vIn.physA.w;
  let pLytic = vIn.physB.x;
  let pNeural = vIn.physB.y;
  let exc = vIn.physB.w;

  // Continuous morphing SDF silhouette driven smoothly by the 6D physiology simplex!
  let flex = sin(vIn.metaV.y) * pMuscle * 0.22;
  let stretchX = 1.0 + pMuscle * 0.34 + flex;
  let stretchY = 1.0 - pMuscle * 0.16 - flex * 0.5;
  let q = vec2<f32>(vIn.local.x / stretchX, vIn.local.y / stretchY);

  let dCircle = length(q) - 0.86;
  let dHex = sdHexagon(q, 0.78);
  var sd = mix(dCircle, dHex, smoothstep(0.10, 0.55, pShell));

  // Smooth anterior oral cleft proportional to pLytic!
  if (pLytic > 0.14) {
    let cleftDepth = smoothstep(0.14, 0.55, pLytic) * 0.42;
    let mouth = length(q - vec2<f32>(0.86, 0.0)) - cleftDepth;
    sd = max(sd, -mouth);
  }

  // Outer selection halo or holdfast root ring
  let distO = length(vIn.local);
  if (vIn.metaV.z > 0.5) {
    let selRing = smoothstep(0.09, 0.0, abs(distO - 1.18));
    if (selRing > 0.05 && sd > 0.0) {
      return vec4<f32>(1.0, 0.96, 0.55, selRing * 0.92);
    }
  }
  if (vIn.metaV.w > 0.5 && sd > 0.0) {
    let ancRing = smoothstep(0.10, 0.0, abs(distO - 1.05));
    if (ancRing > 0.04) {
      return vec4<f32>(0.98, 0.74, 0.32, ancRing * 0.82);
    }
  }

  let bodyAlpha = smoothstep(0.08, -0.05, sd);
  if (bodyAlpha < 0.02) { discard; }

  // Subsurface spherical depth shading + continuous organ textures
  let coreGlow = clamp(1.0 - length(q) * 0.88, 0.0, 1.0);
  var col = vIn.baseRgb * (0.58 + 0.52 * coreGlow);

  // Chloroplast granules (pPhoto)
  let chloro = smoothstep(0.55, 0.85, sin(q.x * 11.0) * cos(q.y * 11.0));
  col += vec3<f32>(0.18, 0.55, 0.25) * chloro * pPhoto * 0.65;

  // Chemo vent-catalysis violet rings (pChemo)
  let chemoRing = smoothstep(0.12, 0.0, abs(length(q) - 0.48));
  col += vec3<f32>(0.45, 0.18, 0.75) * chemoRing * pChemo * 0.8;

  // Striated muscle sarcomere bands (pMuscle)
  let bands = 0.5 + 0.5 * sin(q.x * 18.0 + vIn.metaV.y * 2.0);
  col += vec3<f32>(0.15, 0.45, 0.55) * bands * pMuscle * 0.55;

  // Armored aragonite rim (pShell)
  let rim = smoothstep(-0.22, -0.02, sd);
  col = mix(col, vec3<f32>(1.0, 0.93, 0.72), rim * smoothstep(0.12, 0.55, pShell) * 0.82);

  // Anterior neural eyespot pupil (pNeural)
  if (pNeural > 0.15) {
    let eyeD = length(q - vec2<f32>(0.38, 0.0));
    let iris = smoothstep(0.26, 0.14, eyeD) * smoothstep(0.15, 0.5, pNeural);
    let pupil = smoothstep(0.11, 0.05, eyeD) * smoothstep(0.15, 0.5, pNeural);
    col = mix(col, vec3<f32>(1.0, 0.98, 0.82), iris * 0.92);
    col = mix(col, vec3<f32>(0.04, 0.08, 0.16), pupil * 0.95);
  }

  // Signed CPG excitation bioluminescence (+exc electric gold, -exc cobalt blue)
  if (abs(exc) > 0.16) {
    let excCol = select(vec3<f32>(0.32, 0.55, 1.0), vec3<f32>(1.0, 0.96, 0.46), exc > 0.0);
    let strength = select(0.45, 0.88, ru.lens == 4u);
    col = mix(col, excCol, min(1.0, abs(exc) * strength));
  }

  // Neural lens gently dims unexcited non-neural cells so CPG waves pop!
  var finalAlpha = bodyAlpha * 0.95;
  if (ru.lens == 4u && pNeural < 0.18 && abs(exc) < 0.2) {
    col *= 0.42;
    finalAlpha *= 0.65;
  }

  return vec4<f32>(col, finalAlpha);
}
`;
