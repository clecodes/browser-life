/**
 * WGSL Compute & Render Shaders for GENESIS — WebGPU Cellular Multicellularity.
 *
 * Coalesced into 6 storage buffers (<= 8 universal WebGPU per-stage limit!)
 * Exact atomic integer matter conservation on GPU via lock-free CAS (`try_debit_matter`):
 *   sum(nutrient + organics + coral) + aliveCells === TOTAL_MATTER every tick!
 */

export const GENESIS_COMPUTE_WGSL = /* wgsl */ `
const GW: u32 = 160u;
const GH: u32 = 96u;
const GSIZE: u32 = 15360u;
const MAX_CELLS: u32 = 16384u;
const MAX_BONDS: u32 = 6u;
const CELL_SCALE: f32 = 16.0;
const WORLD_W: f32 = 2560.0;
const WORLD_H: f32 = 1536.0;
const CORAL_SOLID: u32 = 4u;
const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;

const ROLE_PHOTO: u32 = 0u;
const ROLE_MUSCLE: u32 = 1u;
const ROLE_PHAGO: u32 = 2u;
const ROLE_ANOXIC: u32 = 3u;
const ROLE_CALC: u32 = 4u;
const ROLE_SENSOR: u32 = 5u;

// Offsets inside cellAtomics: array<atomic<i32>>
const OFF_CLAIM: u32 = 0u;                // 16384
const OFF_EACC: u32 = 16384u;             // 16384
const OFF_NEXT: u32 = 32768u;             // 16384
const OFF_NEWBC: u32 = 49152u;            // 16384 (staged bondCount avoids info vec4 write race!)
const OFF_COUNTERS: u32 = 65536u;         // 16 (0=births, 1=deaths, 2=bites, 3=calcs)

// Offsets inside gridMatter: array<atomic<u32>>
const OFF_CUR_MATTER: u32 = 0u;           // GSIZE * 4 = 61440
const OFF_NEXT_MATTER: u32 = 61440u;      // GSIZE * 4 = 61440
const OFF_CELL_HEAD: u32 = 122880u;       // GSIZE     = 15360 (0xFFFFFFFFu = empty)
const OFF_O2_ADD: u32 = 138240u;          // GSIZE     = 15360 (atomic fixed-point x1000 O2 emission!)
const OFF_MORPH_ADD: u32 = 153600u;       // GSIZE     = 15360 (atomic fixed-point x1000 morphogen!)
const EMPTY_HEAD: u32 = 0xffffffffu;

struct SimParams {
  tick: u32,
  seed: u32,
  surfaceLight: f32,
  ventStrength: f32,
  currentStrength: f32,
  mutationScale: f32,
  toolKind: u32,      // 0=none, 1=upwell, 2=eddy, 3=anoxic, 4=oxygen, 5=scalpel
  toolActive: u32,
  toolX: f32,
  toolY: f32,
  toolRadius: f32,
  pad: u32,
};

struct CellData {
  posVel: vec4<f32>,    // x, y, vx, vy
  state: vec4<f32>,     // energy, angle, phase, age
  info: vec4<u32>,      // [alive|(role<<1)|(kin<<8)|(gen<<16), lineageId, bondCount, flags]
  genome: vec4<u32>,    // g0, g1, g2, g3
  forceAcc: vec4<f32>,  // fx, fy, torque, phaseDelta
};

struct BondSlot {
  partner: i32,
  restLen: f32,
  restAng: f32,
  phaseOff: f32,
};

// ONLY 6 STORAGE BUFFERS (well within the universal 8-buffer WebGPU spec limit!)
@group(0) @binding(0) var<uniform> params: SimParams;
@group(0) @binding(1) var<storage, read_write> cells: array<CellData>;
@group(0) @binding(2) var<storage, read_write> bonds: array<BondSlot>;
@group(0) @binding(3) var<storage, read_write> cellAtomics: array<atomic<i32>>;
@group(0) @binding(4) var<storage, read_write> gridMatter: array<atomic<u32>>;
@group(0) @binding(5) var<storage, read_write> gridEnv: array<vec4<f32>>; // [0..GSIZE-1]=cur, [GSIZE..2*GSIZE-1]=next
@group(0) @binding(6) var<storage, read_write> gridFlow: array<vec2<f32>>;

fn hash_u32(x_in: u32) -> u32 {
  var h = x_in;
  h ^= h >> 16u;
  h *= 0x7feb352du;
  h ^= h >> 15u;
  h *= 0x846ca68bu;
  h ^= h >> 16u;
  return h;
}

fn hash3(a: u32, b: u32, c: u32) -> u32 {
  return hash_u32(a ^ (b * 0x9e3779b1u) ^ (c * 0x85ebca77u));
}

fn wrap_angle(a: f32) -> f32 {
  return a - TAU * floor((a + PI) / TAU);
}

fn popcount8(v: u32) -> u32 {
  return countOneBits(v & 255u);
}

fn try_debit_matter(idx: u32) -> bool {
  loop {
    let cur = atomicLoad(&gridMatter[idx]);
    if (cur == 0u) { return false; }
    let res = atomicCompareExchangeWeak(&gridMatter[idx], cur, cur - 1u);
    if (res.exchanged) { return true; }
  }
}

fn g_cleave_rad(g0: u32) -> f32 { return f32(g0 & 15u) * 12.0 * (PI / 180.0); }
fn g_adhesion(g0: u32) -> f32 { return f32((g0 >> 4u) & 15u) / 15.0; }
fn g_max_bonds(g0: u32) -> u32 {
  if (((g0 >> 4u) & 15u) == 0u) { return 0u; }
  return 1u + (((g0 >> 8u) & 7u) % 6u);
}
fn g_sym_mirror(g0: u32) -> bool { return ((g0 >> 11u) & 1u) == 1u; }
fn g_muscle_amp(g0: u32) -> f32 { return f32((g0 >> 12u) & 15u) / 15.0; }
fn g_muscle_freq(g0: u32) -> f32 { return 0.06 + (f32((g0 >> 16u) & 15u) / 15.0) * 0.22; }
fn g_phase_lag(g0: u32) -> f32 { return ((f32((g0 >> 20u) & 15u) / 15.0) * 2.0 - 1.0) * 1.45; }
fn g_kin(g0: u32) -> u32 { return (g0 >> 24u) & 255u; }

fn g_base_role(g1: u32) -> u32 { return (g1 & 7u) % 6u; }
fn g_interior_role(g1: u32) -> u32 { return ((g1 >> 3u) & 7u) % 6u; }
fn g_anoxic_role(g1: u32) -> u32 { return ((g1 >> 6u) & 7u) % 6u; }
fn g_tip_role(g1: u32) -> u32 { return ((g1 >> 9u) & 7u) % 6u; }
fn g_div_energy(g1: u32) -> f32 { return 115.0 + (f32((g1 >> 12u) & 15u) / 15.0) * 95.0; }
fn g_morph_sec(g1: u32) -> f32 { return f32((g1 >> 16u) & 15u) / 15.0; }

// ==================== PASS 1: CLEAR HASH & NEXT GRID ====================
@compute @workgroup_size(128)
fn pass_clear_grid(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  if (idx >= GSIZE) { return; }
  atomicStore(&gridMatter[OFF_CELL_HEAD + idx], EMPTY_HEAD);
  atomicStore(&gridMatter[OFF_CUR_MATTER + idx * 4u + 3u], 0u);
  atomicStore(&gridMatter[OFF_NEXT_MATTER + idx * 4u + 0u], 0u);
  atomicStore(&gridMatter[OFF_NEXT_MATTER + idx * 4u + 1u], 0u);
}

// ==================== PASS 2: BUILD SPATIAL HASH & SYNC SLOT CLAIMS ====================
@compute @workgroup_size(128)
fn pass_hash_cells(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= MAX_CELLS) { return; }
  atomicStore(&cellAtomics[OFF_EACC + i], 0);
  cells[i].forceAcc = vec4<f32>(0.0);
  let m0 = cells[i].info.x;
  let alive = m0 & 1u;
  atomicStore(&cellAtomics[OFF_CLAIM + i], i32(alive));
  if (alive == 0u) {
    atomicStore(&cellAtomics[OFF_NEXT + i], -1);
    return;
  }
  let p = cells[i].posVel.xy;
  let gx = u32(clamp(floor(p.x / CELL_SCALE), 0.0, f32(GW - 1u)));
  let gy = u32(clamp(floor(p.y / CELL_SCALE), 0.0, f32(GH - 1u)));
  let gIdx = gy * GW + gx;
  let prev = atomicExchange(&gridMatter[OFF_CELL_HEAD + gIdx], i);
  let prevSigned = select(i32(prev), -1, prev == EMPTY_HEAD);
  atomicStore(&cellAtomics[OFF_NEXT + i], prevSigned);
  atomicAdd(&gridMatter[OFF_CUR_MATTER + gIdx * 4u + 3u], 1u);
}

// ==================== PASS 3: RAY-MARCH LIGHT COLUMNS & FLOW ====================
@compute @workgroup_size(64)
fn pass_light_columns(@builtin(global_invocation_id) gid: vec3<u32>) {
  let gx = gid.x;
  if (gx >= GW) { return; }
  let tk = f32(params.tick);
  let dayPhase = sin((tk / 960.0) * TAU);
  let sunSurf = max(0.14, (0.68 + 0.32 * dayPhase) * params.surfaceLight);
  let shaft = 0.78 + 0.36 * sin(f32(gx) * 0.14 + tk * 0.008) * cos(f32(gx) * 0.07 - tk * 0.005);
  var ray = sunSurf * shaft;

  for (var gy: u32 = 0u; gy < GH; gy = gy + 1u) {
    let idx = gy * GW + gx;
    let coral = atomicLoad(&gridMatter[OFF_CUR_MATTER + idx * 4u + 2u]);
    let cellCount = atomicLoad(&gridMatter[OFF_CUR_MATTER + idx * 4u + 3u]);
    var env = gridEnv[idx];
    env.x = ray;
    gridEnv[idx] = env;

    let atten = select(max(0.55, 0.986 - f32(cellCount) * 0.055), 0.08, coral >= CORAL_SOLID);
    ray *= atten;

    var fx = sin(f32(gy) * 0.09 + tk * 0.006) * 0.24 * params.currentStrength;
    var fy = cos(f32(gx) * 0.08 + tk * 0.004) * 0.12 * params.currentStrength;
    if (gy > GH - 24u && (abs(i32(gx) - 34) < 5 || abs(i32(gx) - 84) < 6 || abs(i32(gx) - 130) < 5)) {
      fy -= 0.48 * params.ventStrength;
    }
    if (params.toolActive != 0u && params.toolKind == 2u) {
      let wx = (f32(gx) + 0.5) * CELL_SCALE;
      let wy = (f32(gy) + 0.5) * CELL_SCALE;
      let d = vec2<f32>(wx - params.toolX, wy - params.toolY);
      let d2 = dot(d, d);
      let r2 = params.toolRadius * params.toolRadius;
      if (d2 < r2 && d2 > 4.0) {
        let fall = (1.0 - d2 / r2) * 3.4;
        let inv = inverseSqrt(d2);
        fx += -d.y * inv * fall;
        fy += d.x * inv * fall;
      }
    }
    if (coral >= CORAL_SOLID) {
      fx = 0.0;
      fy = 0.0;
    }
    gridFlow[idx] = vec2<f32>(fx, fy);
  }
}

// ==================== PASS 4: DIFFUSE O2/MORPH & CONSERVED MATTER TRANSPORT ====================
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

  let curEnv = gridEnv[idx];
  let o2Emit = f32(atomicExchange(&gridMatter[OFF_O2_ADD + idx], 0u)) * 0.001;
  let morphEmit = f32(atomicExchange(&gridMatter[OFF_MORPH_ADD + idx], 0u)) * 0.001;
  var o2 = curEnv.y * 0.68 + (gridEnv[l].y + gridEnv[r].y + gridEnv[u].y + gridEnv[d].y) * 0.08 + o2Emit;
  if (gy < 4u) { o2 = o2 * 0.80 + 0.94 * 0.20; }
  else if (gy < GH / 2u) { o2 = o2 * 0.992 + 0.72 * 0.008; }
  if (gy >= GH - 18u && (abs(i32(gx) - 34) < 8 || abs(i32(gx) - 84) < 9 || abs(i32(gx) - 130) < 8)) {
    o2 *= max(0.45, 0.84 - 0.16 * params.ventStrength);
  } else if (gy >= GH - 6u) {
    o2 *= 0.96;
  }

  if (params.toolActive != 0u && (params.toolKind == 3u || params.toolKind == 4u)) {
    let wx = (f32(gx) + 0.5) * CELL_SCALE;
    let wy = (f32(gy) + 0.5) * CELL_SCALE;
    let dd = vec2<f32>(wx - params.toolX, wy - params.toolY);
    if (dot(dd, dd) < params.toolRadius * params.toolRadius) {
      o2 = select(0.98, 0.04, params.toolKind == 3u);
    }
  }

  let mA = min(1.0, (curEnv.z * 0.62 + (gridEnv[l].z + gridEnv[r].z + gridEnv[u].z + gridEnv[d].z) * 0.085) * 0.92 + morphEmit);
  gridEnv[GSIZE + idx] = vec4<f32>(curEnv.x, clamp(o2 * 0.9994, 0.02, 1.0), mA, curEnv.w);

  // Slow exposed coral erosion back to dissolved nutrient (exact integer transfer!)
  let coral = atomicLoad(&gridMatter[OFF_CUR_MATTER + idx * 4u + 2u]);
  if (coral > 0u && gy < GH - 3u) {
    let exposed =
      (gy > 0u && atomicLoad(&gridMatter[OFF_CUR_MATTER + u * 4u + 2u]) < CORAL_SOLID) ||
      (gx > 0u && atomicLoad(&gridMatter[OFF_CUR_MATTER + l * 4u + 2u]) < CORAL_SOLID) ||
      (gx + 1u < GW && atomicLoad(&gridMatter[OFF_CUR_MATTER + r * 4u + 2u]) < CORAL_SOLID);
    if (exposed && (hash3(params.seed, params.tick, idx) & 2047u) == 0u) {
      if (try_debit_matter(OFF_CUR_MATTER + idx * 4u + 2u)) {
        atomicAdd(&gridMatter[OFF_NEXT_MATTER + idx * 4u + 0u], 1u);
      }
    }
  }

  // Interactive conserved upwelling tool
  let flow = gridFlow[idx];
  var extraUp: f32 = 0.0;
  if (params.toolActive != 0u && params.toolKind == 1u) {
    let wx = (f32(gx) + 0.5) * CELL_SCALE;
    let wy = (f32(gy) + 0.5) * CELL_SCALE;
    let dd = vec2<f32>(wx - params.toolX, wy - params.toolY);
    if (dot(dd, dd) < params.toolRadius * params.toolRadius) {
      extraUp = -1.6;
      if (coral > 0u && gy < GH - 3u && try_debit_matter(OFF_CUR_MATTER + idx * 4u + 2u)) {
        atomicAdd(&gridMatter[OFF_NEXT_MATTER + idx * 4u + 0u], 1u);
      }
    }
  }

  // Conserved stochastic integer transport for nutrient (0) & organics (1)
  for (var sp: u32 = 0u; sp < 2u; sp = sp + 1u) {
    let amt = atomicLoad(&gridMatter[OFF_CUR_MATTER + idx * 4u + sp]);
    if (amt == 0u) { continue; }
    let h = hash3(params.seed, params.tick + sp * 37u + 17u, idx);
    let stay = select(select(0u, amt, (h & 3u) != 0u), u32(f32(amt) * 0.72), amt > 2u);
    let moved = amt - stay;
    if (stay > 0u) { atomicAdd(&gridMatter[OFF_NEXT_MATTER + idx * 4u + sp], stay); }
    if (moved > 0u) {
      let dirRoll = f32((h >> 4u) & 255u) / 255.0;
      var tx = gx;
      var ty = gy;
      let sinkBias = select(0.0, 0.14, sp == 1u);
      if (dirRoll < 0.25 + flow.x * 0.35) { tx = min(GW - 1u, gx + 1u); }
      else if (dirRoll < 0.50) { tx = select(0u, gx - 1u, gx > 0u); }
      else if (dirRoll < 0.75 + sinkBias + (flow.y + extraUp) * 0.35) { ty = min(GH - 1u, gy + 1u); }
      else { ty = select(0u, gy - 1u, gy > 0u); }
      let tIdx = ty * GW + tx;
      let dst = select(idx, tIdx, atomicLoad(&gridMatter[OFF_CUR_MATTER + tIdx * 4u + 2u]) < CORAL_SOLID);
      atomicAdd(&gridMatter[OFF_NEXT_MATTER + dst * 4u + sp], moved);
    }
  }
}

// ==================== PASS 5: COMMIT TRANSPORTED GRID ====================
@compute @workgroup_size(128)
fn pass_grid_commit(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  if (idx >= GSIZE) { return; }
  atomicStore(&gridMatter[OFF_CUR_MATTER + idx * 4u + 0u], atomicLoad(&gridMatter[OFF_NEXT_MATTER + idx * 4u + 0u]));
  atomicStore(&gridMatter[OFF_CUR_MATTER + idx * 4u + 1u], atomicLoad(&gridMatter[OFF_NEXT_MATTER + idx * 4u + 1u]));
  gridEnv[idx] = gridEnv[GSIZE + idx];
}

// ==================== PASS 6: FORCES, MUSCLE SPRINGS, KURAMOTO, GAP JUNCTIONS & BITES ====================
@compute @workgroup_size(128)
fn pass_cell_forces(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= MAX_CELLS) { return; }
  let m0 = cells[i].info.x;
  if ((m0 & 1u) == 0u) { return; }

  let pv = cells[i].posVel;
  let x = pv.x;
  let y = pv.y;
  let vx = pv.z;
  let vy = pv.w;
  let st = cells[i].state;
  let energy = st.x;
  let ang = st.y;
  let phase = st.z;
  let role = (m0 >> 1u) & 7u;
  let kin = (m0 >> 8u) & 255u;
  let g0 = cells[i].genome.x;
  let mAmp = g_muscle_amp(g0);
  let mFreq = g_muscle_freq(g0);

  var fx: f32 = 0.0;
  var fy: f32 = 0.0;
  var torque: f32 = 0.0;
  var sumSin: f32 = 0.0;
  var sumCos: f32 = 0.0;

  let oldBc = cells[i].info.z;
  var newBc: u32 = 0u;
  for (var k: u32 = 0u; k < oldBc; k = k + 1u) {
    let slot = i * MAX_BONDS + k;
    let b = bonds[slot];
    let j = b.partner;
    if (j < 0 || u32(j) >= MAX_CELLS || (cells[u32(j)].info.x & 1u) == 0u) { continue; }
    let jp = cells[u32(j)].posVel.xy;
    let d = jp - vec2<f32>(x, y);
    let dist = length(d);

    var cut = dist > 54.0;
    if (!cut && params.toolActive != 0u && params.toolKind == 5u) {
      let mid = (vec2<f32>(x, y) + jp) * 0.5 - vec2<f32>(params.toolX, params.toolY);
      if (dot(mid, mid) < params.toolRadius * params.toolRadius) { cut = true; }
    }
    if (cut) { continue; }

    if (newBc != k) {
      bonds[i * MAX_BONDS + newBc] = b;
    }
    newBc += 1u;

    let jRole = (cells[u32(j)].info.x >> 1u) & 7u;
    let activeM = select(mAmp * 0.25, mAmp, role == ROLE_MUSCLE || jRole == ROLE_MUSCLE);
    let osc = sin(phase + b.phaseOff * 0.5);
    let targetLen = b.restLen * (1.0 + 0.28 * activeM * osc);

    if (dist > 0.01) {
      let pull = (dist - targetLen) * 0.16;
      let n = d / dist;
      fx += n.x * pull;
      fy += n.y * pull;

      let curAng = atan2(d.y, d.x);
      let diff = wrap_angle((ang + b.restAng + 0.42 * activeM * osc) - curAng);
      let bendF = clamp(diff * 0.28, -1.4, 1.4);
      fx += n.y * bendF;
      fy -= n.x * bendF;
      torque -= diff * 0.06;
    }

    let jPhase = cells[u32(j)].state.z;
    let targetP = jPhase - b.phaseOff;
    sumSin += sin(targetP - phase);
    sumCos += cos(targetP - phase);

    let jE = cells[u32(j)].state.x;
    if (energy > jE + 10.0) {
      let send = min(1.8, (energy - jE) * 0.08);
      atomicSub(&cellAtomics[OFF_EACC + i], i32(send * 100.0));
      atomicAdd(&cellAtomics[OFF_EACC + u32(j)], i32(send * 96.0));
    }
  }
  for (var k: u32 = newBc; k < MAX_BONDS; k = k + 1u) {
    bonds[i * MAX_BONDS + k].partner = -1;
  }
  // Stage compacted bondCount in cellAtomics (avoids vec4 info component race with neighbor readers!)
  atomicStore(&cellAtomics[OFF_NEWBC + i], i32(newBc));

  let pDelta = select(mFreq, mFreq + 0.18 * atan2(sumSin, sumCos + 0.001), newBc > 0u);

  let gx = u32(clamp(floor(x / CELL_SCALE), 0.0, f32(GW - 1u)));
  let gy = u32(clamp(floor(y / CELL_SCALE), 0.0, f32(GH - 1u)));
  if (role == ROLE_SENSOR) {
    let gxL = select(0u, gx - 1u, gx > 0u);
    let gxR = min(GW - 1u, gx + 1u);
    let gyU = select(0u, gy - 1u, gy > 0u);
    let gyD = min(GH - 1u, gy + 1u);
    let gradX =
      (gridEnv[gy * GW + gxR].x * 4.0 + f32(atomicLoad(&gridMatter[OFF_CUR_MATTER + (gy * GW + gxR) * 4u + 1u]))) -
      (gridEnv[gy * GW + gxL].x * 4.0 + f32(atomicLoad(&gridMatter[OFF_CUR_MATTER + (gy * GW + gxL) * 4u + 1u])));
    let gradY =
      (gridEnv[gyD * GW + gx].x * 4.0 + f32(atomicLoad(&gridMatter[OFF_CUR_MATTER + (gyD * GW + gx) * 4u + 1u]))) -
      (gridEnv[gyU * GW + gx].x * 4.0 + f32(atomicLoad(&gridMatter[OFF_CUR_MATTER + (gyU * GW + gx) * 4u + 1u])));
    let wantA = atan2(gradY, gradX);
    let dA = wrap_angle(wantA - ang);
    torque += clamp(dA * 0.15, -0.18, 0.18);
    if (energy > 12.0) {
      fx += cos(ang) * 0.14;
      fy += sin(ang) * 0.14;
      atomicSub(&cellAtomics[OFF_EACC + i], 8);
    }
  }

  // Short-range steric repulsion + Phagocyte biting via 3x3 spatial hash
  let x0 = select(0u, gx - 1u, gx > 0u);
  let x1 = min(GW - 1u, gx + 1u);
  let y0 = select(0u, gy - 1u, gy > 0u);
  let y1 = min(GH - 1u, gy + 1u);
  for (var ny: u32 = y0; ny <= y1; ny = ny + 1u) {
    for (var nx: u32 = x0; nx <= x1; nx = nx + 1u) {
      let headU = atomicLoad(&gridMatter[OFF_CELL_HEAD + ny * GW + nx]);
      var j = select(i32(headU), -1, headU == EMPTY_HEAD);
      var guard: u32 = 0u;
      while (j != -1 && guard < 24u) {
        guard += 1u;
        let uj = u32(j);
        if (uj != i) {
          let d = cells[uj].posVel.xy - vec2<f32>(x, y);
          let d2 = dot(d, d);
          if (d2 < 196.0 && d2 > 0.01) {
            let dist = sqrt(d2);
            let push = (14.0 - dist) * 0.16;
            fx -= (d.x / dist) * push;
            fy -= (d.y / dist) * push;
            if (role == ROLE_PHAGO && dist < 12.5) {
              let jM0 = cells[uj].info.x;
              let jKin = (jM0 >> 8u) & 255u;
              let jRole = (jM0 >> 1u) & 7u;
              if (popcount8(kin ^ jKin) >= 3u) {
                let armorMult = select(1.0, 0.24, jRole == ROLE_CALC);
                let dmg = 26.0 * armorMult;
                atomicSub(&cellAtomics[OFF_EACC + uj], i32(dmg * 100.0));
                atomicAdd(&cellAtomics[OFF_EACC + i], i32(dmg * 65.0));
                atomicAdd(&cellAtomics[OFF_COUNTERS + 2u], 1);
              }
            }
          }
        }
        j = atomicLoad(&cellAtomics[OFF_NEXT + uj]);
      }
    }
  }

  // Anisotropic fluid drag (Resistive Force Theory -> emergent swimming!)
  let gIdx = gy * GW + gx;
  let rel = vec2<f32>(vx, vy) - gridFlow[gIdx];
  let ca = cos(ang);
  let sa = sin(ang);
  let vPar = rel.x * ca + rel.y * sa;
  let vPerp = -rel.x * sa + rel.y * ca;
  let cPar = select(0.14, 0.09, role == ROLE_MUSCLE);
  let cPerp = select(0.24, 0.42, role == ROLE_MUSCLE);
  fx -= ca * vPar * cPar - sa * vPerp * cPerp;
  fy -= sa * vPar * cPar + ca * vPerp * cPerp;

  var buoy: f32 = 0.008;
  if (role == ROLE_CALC) { buoy = 0.09; }
  else if (role == ROLE_ANOXIC) { buoy = 0.05; }
  else if (role == ROLE_PHOTO) { buoy = -0.025; }
  fy += buoy;

  cells[i].forceAcc = vec4<f32>(fx, fy, torque, pDelta);
}

// ==================== PASS 7: INTEGRATE, DIFFERENTIATE, METABOLIZE, DIVIDE & DIE ====================
@compute @workgroup_size(128)
fn pass_cell_lifecycle(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= MAX_CELLS) { return; }
  if (atomicLoad(&cellAtomics[OFF_CLAIM + i]) != 1) { return; }
  var m0 = cells[i].info.x;
  if ((m0 & 1u) == 0u) { return; }

  let pv = cells[i].posVel;
  let fa = cells[i].forceAcc;
  var v = (pv.zw + fa.xy) * 0.94;
  let sp = length(v);
  if (sp > 6.5) { v = (v / sp) * 6.5; }
  var p = pv.xy + v;

  if (p.x < 16.0) { p.x = 16.0; v.x = abs(v.x) * 0.5; }
  else if (p.x > WORLD_W - 16.0) { p.x = WORLD_W - 16.0; v.x = -abs(v.x) * 0.5; }
  if (p.y < 16.0) { p.y = 16.0; v.y = abs(v.y) * 0.5; }
  else if (p.y > WORLD_H - 18.0) { p.y = WORLD_H - 18.0; v.y = -abs(v.y) * 0.4; }

  let cgx = u32(clamp(floor(p.x / CELL_SCALE), 0.0, f32(GW - 1u)));
  let cgy = u32(clamp(floor(p.y / CELL_SCALE), 0.0, f32(GH - 1u)));
  if (atomicLoad(&gridMatter[OFF_CUR_MATTER + (cgy * GW + cgx) * 4u + 2u]) >= CORAL_SOLID) {
    p = pv.xy;
    v = v * -0.35;
  }
  cells[i].posVel = vec4<f32>(p.x, p.y, v.x, v.y);

  let st = cells[i].state;
  let ang = wrap_angle(st.y + fa.z);
  var ph = st.z + fa.w;
  ph = ph - TAU * floor(ph / TAU);
  let age = st.w + 1.0;

  let gx = u32(clamp(floor(p.x / CELL_SCALE), 0.0, f32(GW - 1u)));
  let gy = u32(clamp(floor(p.y / CELL_SCALE), 0.0, f32(GH - 1u)));
  let gIdx = gy * GW + gx;
  let env = gridEnv[gIdx];
  let bc = u32(atomicLoad(&cellAtomics[OFF_NEWBC + i]));
  cells[i].info.z = bc;
  let g0 = cells[i].genome.x;
  let g1 = cells[i].genome.y;

  var role = (m0 >> 1u) & 7u;
  if (((params.tick + i) & 15u) == 0u) {
    if (env.y < 0.34) { role = g_anoxic_role(g1); }
    else if (bc >= 2u) { role = g_interior_role(g1); }
    else if (bc == 1u) { role = g_tip_role(g1); }
    else { role = g_base_role(g1); }
    m0 = (m0 & ~(7u << 1u)) | ((role & 7u) << 1u);
    cells[i].info.x = m0;
  }

  let mSec = g_morph_sec(g1);
  if (mSec > 0.25) {
    atomicAdd(&gridMatter[OFF_MORPH_ADD + gIdx], u32(mSec * 35.0));
  }

  var energy = st.x + f32(atomicLoad(&cellAtomics[OFF_EACC + i])) * 0.01;
  if (role == ROLE_PHOTO) {
    energy += env.x * 3.4;
    atomicAdd(&gridMatter[OFF_O2_ADD + gIdx], u32(env.x * 28.0));
  } else if (role == ROLE_ANOXIC) {
    let anoxicEff = max(0.0, 1.0 - env.y * 1.45);
    if (anoxicEff > 0.08 && (hash3(params.seed, params.tick, i) & 7u) == 0u) {
      if (try_debit_matter(OFF_CUR_MATTER + gIdx * 4u + 1u)) {
        atomicAdd(&gridMatter[OFF_CUR_MATTER + gIdx * 4u + 0u], 1u);
        energy += 14.5 * anoxicEff;
      }
    }
    if (env.y > 0.62) { energy -= (env.y - 0.62) * 2.6; }
  } else if (role == ROLE_PHAGO) {
    if (atomicLoad(&gridMatter[OFF_CUR_MATTER + gIdx * 4u + 1u]) > 0u && (hash3(params.seed, params.tick, i + 91u) & 15u) == 0u) {
      energy += 5.5;
    }
  }

  let wear = select(0.0, (age - 900.0) * 0.0022, age > 900.0);
  let mAmp = g_muscle_amp(g0);
  let maint = 0.42 + select(0.0, mAmp * 0.34, role == ROLE_MUSCLE) + select(0.0, 0.22, role == ROLE_PHAGO) + wear;
  energy = min(255.0, energy - maint);

  if (energy <= 0.0) {
    cells[i].info.x = 0u;
    cells[i].info.z = 0u;
    cells[i].state = vec4<f32>(0.0);
    for (var k: u32 = 0u; k < MAX_BONDS; k = k + 1u) { bonds[i * MAX_BONDS + k].partner = -1; }
    if (role == ROLE_CALC && gy >= (GH / 4u)) {
      atomicAdd(&gridMatter[OFF_CUR_MATTER + gIdx * 4u + 2u], 1u);
      atomicAdd(&cellAtomics[OFF_COUNTERS + 3u], 1);
    } else {
      atomicAdd(&gridMatter[OFF_CUR_MATTER + gIdx * 4u + 1u], 1u);
    }
    atomicAdd(&cellAtomics[OFF_COUNTERS + 1u], 1);
    return;
  }

  cells[i].state = vec4<f32>(energy, ang, ph, age);

  let divE = g_div_energy(g1);
  if (energy >= divE) {
    let rDiv = hash3(params.seed, params.tick, i * 131u + 7u);
    let signDir = select(1.0, -1.0, g_sym_mirror(g0) && (bc & 1u) == 1u);
    let cleaveRad = g_cleave_rad(g0) * signDir;
    let childAng = ang + cleaveRad;
    let cp = vec2<f32>(
      clamp(p.x + cos(childAng) * 14.0, 18.0, WORLD_W - 18.0),
      clamp(p.y + sin(childAng) * 14.0, 18.0, WORLD_H - 22.0),
    );
    let dgx = u32(clamp(floor(cp.x / CELL_SCALE), 0.0, f32(GW - 1u)));
    let dgy = u32(clamp(floor(cp.y / CELL_SCALE), 0.0, f32(GH - 1u)));
    if (atomicLoad(&gridMatter[OFF_CUR_MATTER + (dgy * GW + dgx) * 4u + 2u]) >= CORAL_SOLID) { return; }

    var claimedSlot: i32 = -1;
    for (var probe: u32 = 0u; probe < 8u; probe = probe + 1u) {
      let cand = hash3(params.seed, params.tick, i * 17u + probe * 997u) & (MAX_CELLS - 1u);
      let res = atomicCompareExchangeWeak(&cellAtomics[OFF_CLAIM + cand], 0, 2);
      if (res.exchanged) {
        claimedSlot = i32(cand);
        break;
      }
    }
    if (claimedSlot < 0) { return; }

    let preferOrg = (role == ROLE_ANOXIC || role == ROLE_PHAGO);
    var debited = false;
    let firstPool = select(0u, 1u, preferOrg);
    let secondPool = 1u - firstPool;
    if (try_debit_matter(OFF_CUR_MATTER + gIdx * 4u + firstPool)) { debited = true; }
    else if (try_debit_matter(OFF_CUR_MATTER + gIdx * 4u + secondPool)) { debited = true; }
    else if (gx > 0u && try_debit_matter(OFF_CUR_MATTER + (gIdx - 1u) * 4u + firstPool)) { debited = true; }
    else if (gx + 1u < GW && try_debit_matter(OFF_CUR_MATTER + (gIdx + 1u) * 4u + firstPool)) { debited = true; }
    else if (gy + 1u < GH && try_debit_matter(OFF_CUR_MATTER + (gIdx + GW) * 4u + firstPool)) { debited = true; }

    if (!debited) {
      atomicStore(&cellAtomics[OFF_CLAIM + u32(claimedSlot)], 0);
      return;
    }

    let child = u32(claimedSlot);
    let halfE = (energy - 14.0) * 0.5;
    cells[i].state.x = halfE;

    var cg0 = g0;
    var cg1 = g1;
    if (params.mutationScale > 0.0) {
      let tries = select(1u, 3u, params.mutationScale >= 2.0);
      for (var mp: u32 = 0u; mp < tries; mp = mp + 1u) {
        let mh = hash_u32(rDiv ^ (mp * 0x9e3779b9u));
        if ((mh & 3u) == 0u) { cg0 ^= (1u << ((mh >> 2u) & 31u)); }
        if (((mh >> 8u) & 3u) == 0u) { cg1 ^= (1u << ((mh >> 10u) % 20u)); }
      }
    }
    let nextGen = min(65535u, ((m0 >> 16u) & 65535u) + 1u);
    let cRole = g_tip_role(cg1);
    let cKin = g_kin(cg0);
    let pLag = g_phase_lag(g0);

    cells[child].posVel = vec4<f32>(cp.x, cp.y, v.x, v.y);
    cells[child].state = vec4<f32>(halfE, childAng, (ph + pLag) % TAU, 0.0);
    cells[child].genome = vec4<u32>(cg0, cg1, hash_u32(cg0 ^ 0x51a7c3u), hash_u32(cg1 ^ 0x9b42e1u));
    cells[child].forceAcc = vec4<f32>(0.0);
    for (var k: u32 = 0u; k < MAX_BONDS; k = k + 1u) { bonds[child * MAX_BONDS + k].partner = -1; }

    var childBc: u32 = 0u;
    let rollAdh = f32((rDiv >> 16u) & 255u) / 255.0;
    if (bc < g_max_bonds(g0) && bc < MAX_BONDS && rollAdh < g_adhesion(g0)) {
      bonds[i * MAX_BONDS + bc] = BondSlot(i32(child), 15.5, cleaveRad, pLag);
      cells[i].info.z = bc + 1u;

      bonds[child * MAX_BONDS] = BondSlot(i32(i), 15.5, cleaveRad + PI, -pLag);
      childBc = 1u;
    }

    cells[child].info = vec4<u32>(
      1u | ((cRole & 7u) << 1u) | ((cKin & 255u) << 8u) | (nextGen << 16u),
      cells[i].info.y,
      childBc,
      0u,
    );
    atomicAdd(&cellAtomics[OFF_COUNTERS + 0u], 1);
  }
}
`;

export const GENESIS_RENDER_WGSL = /* wgsl */ `
const GW: u32 = 160u;
const GH: u32 = 96u;
const WORLD_W: f32 = 2560.0;
const WORLD_H: f32 = 1536.0;
const MAX_BONDS: u32 = 6u;
const CORAL_SOLID: u32 = 4u;

struct RenderUniforms {
  tick: u32,
  lens: u32,          // 0=natural, 1=oxygen, 2=nutrients, 3=muscles, 4=lineages
  camX: f32,
  camY: f32,
  camZoom: f32,
  aspect: f32,
  selectedLineage: u32,
  selectedCell: i32,
};

struct CellData {
  posVel: vec4<f32>,
  state: vec4<f32>,
  info: vec4<u32>,
  genome: vec4<u32>,
  forceAcc: vec4<f32>,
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
@group(0) @binding(3) var<storage, read> gridMatter: array<vec4<u32>>;
@group(0) @binding(4) var<storage, read> gridEnv: array<vec4<f32>>;

fn viewHalfExtents() -> vec2<f32> {
  let worldAspect = WORLD_W / WORLD_H;
  if (ru.aspect >= worldAspect) {
    let hh = (WORLD_H * 0.5) / ru.camZoom;
    return vec2<f32>(hh * ru.aspect, hh);
  }
  let hw = (WORLD_W * 0.5) / ru.camZoom;
  return vec2<f32>(hw, hw / max(0.25, ru.aspect));
}

fn worldToNdc(wp: vec2<f32>) -> vec2<f32> {
  let h = viewHalfExtents();
  return vec2<f32>((wp.x - ru.camX) / h.x, -(wp.y - ru.camY) / h.y);
}

fn ndcToWorld(ndc: vec2<f32>) -> vec2<f32> {
  let h = viewHalfExtents();
  return vec2<f32>(ru.camX + ndc.x * h.x, ru.camY - ndc.y * h.y);
}

fn roleColor(role: u32) -> vec3<f32> {
  if (role == 0u) { return vec3<f32>(0.21, 0.91, 0.55); } // Photo emerald
  if (role == 1u) { return vec3<f32>(0.28, 0.89, 1.00); } // Muscle cyan
  if (role == 2u) { return vec3<f32>(1.00, 0.42, 0.42); } // Phagocyte coral-red
  if (role == 3u) { return vec3<f32>(0.78, 0.46, 1.00); } // Anoxic violet
  if (role == 4u) { return vec3<f32>(0.96, 0.85, 0.55); } // Calcifier ivory-gold
  return vec3<f32>(1.00, 0.95, 0.62);                     // Sensor amber-white
}

fn lineageColor(lin: u32) -> vec3<f32> {
  let h = fract(f32(lin) * 0.61803398875);
  let k = vec3<f32>(1.0, 2.0 / 3.0, 1.0 / 3.0);
  let p = abs(fract(vec3<f32>(h) + k) * 6.0 - 3.0);
  return mix(vec3<f32>(1.0), clamp(p - 1.0, vec3<f32>(0.0), vec3<f32>(1.0)), 0.72);
}

// ==================== 1. FULLSCREEN REEF ENVIRONMENT & SMOOTH CALCIFIED CORAL PASS ====================
struct BgOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) ndc: vec2<f32>,
};

@vertex
fn vs_bg(@builtin(vertex_index) vi: u32) -> BgOut {
  var pts = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 3.0, -1.0),
    vec2<f32>(-1.0,  3.0),
  );
  var o: BgOut;
  o.pos = vec4<f32>(pts[vi], 0.0, 1.0);
  o.ndc = pts[vi];
  return o;
}

@fragment
fn fs_bg(in: BgOut) -> @location(0) vec4<f32> {
  let wp = ndcToWorld(in.ndc);
  if (wp.x < 0.0 || wp.x >= WORLD_W || wp.y < 0.0 || wp.y >= WORLD_H) {
    return vec4<f32>(0.01, 0.04, 0.08, 1.0);
  }
  let gPos = wp / 16.0 - vec2<f32>(0.5);
  let gx = u32(clamp(floor(gPos.x), 0.0, f32(GW - 1u)));
  let gy = u32(clamp(floor(gPos.y), 0.0, f32(GH - 1u)));
  let gx1 = min(GW - 1u, gx + 1u);
  let gy1 = min(GH - 1u, gy + 1u);
  let f = fract(max(vec2<f32>(0.0), gPos));

  // Smooth bilinear sampling of environment & matter fields
  let env = mix(
    mix(gridEnv[gy * GW + gx], gridEnv[gy * GW + gx1], f.x),
    mix(gridEnv[gy1 * GW + gx], gridEnv[gy1 * GW + gx1], f.x),
    f.y,
  );
  let m00 = vec3<f32>(gridMatter[gy * GW + gx].xyz);
  let m10 = vec3<f32>(gridMatter[gy * GW + gx1].xyz);
  let m01 = vec3<f32>(gridMatter[gy1 * GW + gx].xyz);
  let m11 = vec3<f32>(gridMatter[gy1 * GW + gx1].xyz);
  let mSmooth = mix(mix(m00, m10, f.x), mix(m01, m11, f.x), f.y);

  let depth = clamp(wp.y / WORLD_H, 0.0, 1.0);
  let tk = f32(ru.tick) * 0.015;

  let topCol = vec3<f32>(0.07, 0.46, 0.55);
  let midCol = vec3<f32>(0.022, 0.15, 0.27);
  let deepCol = vec3<f32>(0.010, 0.040, 0.105);
  var col = mix(mix(topCol, midCol, smoothstep(0.0, 0.54, depth)), deepCol, smoothstep(0.45, 1.0, depth));

  // Volumetric god-rays occluded by real coral & cell canopy
  let rayShimmer = 0.84 + 0.16 * sin(wp.x * 0.016 + tk + wp.y * 0.003);
  col += vec3<f32>(0.15, 0.40, 0.38) * env.x * rayShimmer * (1.0 - depth * 0.42);

  // Abyssal hydrothermal anoxic vents
  let v1 = length(vec2<f32>((wp.x - 34.0 * 16.0) * 0.0065, (wp.y - WORLD_H) * 0.0042));
  let v2 = length(vec2<f32>((wp.x - 84.0 * 16.0) * 0.0055, (wp.y - WORLD_H) * 0.0038));
  let v3 = length(vec2<f32>((wp.x - 130.0 * 16.0) * 0.0065, (wp.y - WORLD_H) * 0.0042));
  let ventGlow = exp(-v1 * v1 * 1.5) + exp(-v2 * v2 * 1.3) + exp(-v3 * v3 * 1.5);
  col += vec3<f32>(0.38, 0.12, 0.48) * ventGlow * (0.68 + 0.24 * sin(tk * 2.0 + wp.y * 0.018));

  // Subtle smooth dissolved nutrient/organics haze
  col += vec3<f32>(0.018, 0.075, 0.055) * min(1.0, mSmooth.x * 0.14);
  col += vec3<f32>(0.055, 0.032, 0.078) * min(1.0, mSmooth.y * 0.14);

  if (ru.lens == 1u) {
    let oxCol = mix(vec3<f32>(0.50, 0.08, 0.58), vec3<f32>(0.08, 0.74, 0.90), env.y);
    col = mix(col, oxCol, 0.56);
  } else if (ru.lens == 2u) {
    let nVis = vec3<f32>(0.10, 0.85, 0.45) * min(1.0, mSmooth.x * 0.28);
    let oVis = vec3<f32>(0.92, 0.48, 0.88) * min(1.0, mSmooth.y * 0.28);
    let mVis = vec3<f32>(0.85, 0.96, 1.00) * env.z * 0.65;
    col = col * 0.45 + nVis + oVis + mVis;
  }

  // Smooth organic calcified coral rock terrain with natural eroded strata
  let rockNoise = 0.42 * sin(wp.x * 0.055 + sin(wp.y * 0.04) * 1.6) + 0.28 * cos(wp.y * 0.08 - wp.x * 0.03);
  let coralField = mSmooth.z + rockNoise * smoothstep(1.2, 3.8, mSmooth.z);
  if (coralField >= 2.65) {
    let rockMask = smoothstep(2.65, 3.65, coralField);
    let strata = 0.90 + 0.10 * sin(wp.y * 0.18 + sin(wp.x * 0.045) * 3.0);
    let upIdx = select(0u, gy - 1u, gy > 0u) * GW + gx;
    let isRim = f32(gridMatter[upIdx].z) < f32(CORAL_SOLID);
    let rockBase = mix(vec3<f32>(0.09, 0.14, 0.19), vec3<f32>(0.42, 0.40, 0.29), clamp(env.x * 1.15, 0.0, 1.0));
    let rimHi = select(vec3<f32>(0.0), vec3<f32>(0.34, 0.40, 0.24) * env.x, isRim);
    col = mix(col, (rockBase + rimHi) * strata, rockMask);
  }

  return vec4<f32>(col, 1.0);
}

// ==================== 2. INSTANCED MUSCLE-BOND FILAMENTS PASS ====================
struct BondOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
  @location(1) col: vec4<f32>,
};

@vertex
fn vs_bond(@builtin(vertex_index) vi: u32, @builtin(instance_index) inst: u32) -> BondOut {
  var o: BondOut;
  let cellI = inst / MAX_BONDS;
  let mI = cells[cellI].info;
  let partner = bonds[inst].partner;
  if ((mI.x & 1u) == 0u || partner < 0 || u32(partner) <= cellI || (cells[u32(partner)].info.x & 1u) == 0u) {
    o.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
    return o;
  }

  let pA = cells[cellI].posVel.xy;
  let pB = cells[u32(partner)].posVel.xy;
  let d = pB - pA;
  let dist = length(d);
  if (dist < 0.1 || dist > 60.0) {
    o.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
    return o;
  }

  var q = array<vec2<f32>, 6>(
    vec2<f32>(0.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(1.0,  1.0),
    vec2<f32>(0.0, -1.0), vec2<f32>(1.0,  1.0), vec2<f32>(0.0,  1.0),
  );
  let uv = q[vi];
  let dir = d / dist;
  let perp = vec2<f32>(-dir.y, dir.x);
  let pulse = 0.5 + 0.5 * sin(cells[cellI].state.z);
  let width = select(3.2 + pulse * 1.5, 4.4 + pulse * 2.4, ru.lens == 3u);
  let wp = mix(pA, pB, uv.x) + perp * (uv.y * width);

  o.pos = vec4<f32>(worldToNdc(wp), 0.0, 1.0);
  o.uv = uv;

  let rA = (mI.x >> 1u) & 7u;
  let rB = (cells[u32(partner)].info.x >> 1u) & 7u;
  var baseCol = mix(roleColor(rA), roleColor(rB), uv.x);
  if (ru.lens == 4u) { baseCol = lineageColor(mI.y); }
  else if (ru.lens == 3u) { baseCol = mix(vec3<f32>(0.18, 0.45, 0.65), vec3<f32>(0.55, 1.0, 0.92), pulse); }
  let isSel = (ru.selectedLineage != 0u && mI.y == ru.selectedLineage);
  if (isSel) { baseCol = vec3<f32>(0.88, 1.0, 0.96); }
  o.col = vec4<f32>(baseCol, select(0.58 + pulse * 0.30, 0.96, isSel));
  return o;
}

@fragment
fn fs_bond(in: BondOut) -> @location(0) vec4<f32> {
  let edge = exp(-in.uv.y * in.uv.y * 3.2);
  return vec4<f32>(in.col.rgb, in.col.a * edge);
}

// ==================== 3. INSTANCED SOFT-MEMBRANE LIVING CELLS PASS ====================
struct CellOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) col: vec3<f32>,
  @location(2) energyFrac: f32,
  @location(3) isSelected: f32,
};

@vertex
fn vs_cell(@builtin(vertex_index) vi: u32, @builtin(instance_index) i: u32) -> CellOut {
  var o: CellOut;
  let m = cells[i].info;
  if ((m.x & 1u) == 0u) {
    o.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
    return o;
  }

  var q = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>( 1.0, -1.0), vec2<f32>( 1.0,  1.0),
    vec2<f32>(-1.0, -1.0), vec2<f32>( 1.0,  1.0), vec2<f32>(-1.0,  1.0),
  );
  let local = q[vi];
  let role = (m.x >> 1u) & 7u;
  let st = cells[i].state;
  let eFrac = clamp(st.x / 180.0, 0.15, 1.0);
  let radius = (7.2 + eFrac * 2.8) * select(1.0, 1.15, role == 4u || role == 2u);
  let wp = cells[i].posVel.xy + local * (radius * 1.55);

  o.pos = vec4<f32>(worldToNdc(wp), 0.0, 1.0);
  o.local = local * 1.55;
  var c = roleColor(role);
  if (ru.lens == 4u) { c = lineageColor(m.y); }
  else if (ru.lens == 3u) {
    let pulse = 0.5 + 0.5 * sin(st.z);
    c = mix(c * 0.45, vec3<f32>(0.55, 1.0, 0.95), pulse * select(0.35, 0.9, role == 1u));
  }
  o.col = c;
  o.energyFrac = eFrac;
  o.isSelected = select(0.0, 1.0, (ru.selectedLineage != 0u && m.y == ru.selectedLineage) || i32(i) == ru.selectedCell);
  return o;
}

@fragment
fn fs_cell(in: CellOut) -> @location(0) vec4<f32> {
  let r = length(in.local);
  if (r > 1.52) { discard; }

  let halo = exp(-r * r * 2.2) * 0.30 * (0.6 + 0.4 * in.energyFrac);
  let body = smoothstep(1.02, 0.70, r);
  let rim = smoothstep(0.56, 0.88, r) * smoothstep(1.06, 0.88, r);
  let nucleus = smoothstep(0.46, 0.12, length(in.local - vec2<f32>(-0.14, -0.14)));

  var rgb = in.col * (0.48 + 0.52 * in.energyFrac) * body;
  rgb += in.col * rim * 0.78;
  rgb += mix(in.col, vec3<f32>(1.0, 0.98, 0.92), 0.72) * nucleus * 0.85;
  rgb += in.col * halo;

  if (in.isSelected > 0.5) {
    let selRing = smoothstep(1.02, 1.20, r) * smoothstep(1.42, 1.20, r);
    rgb += vec3<f32>(0.85, 1.0, 0.96) * selRing * 1.15;
  }

  let alpha = clamp(body * 0.88 + rim * 0.45 + halo + select(0.0, 0.78 * smoothstep(1.44, 1.05, r), in.isSelected > 0.5), 0.0, 1.0);
  return vec4<f32>(rgb, alpha);
}
`;
