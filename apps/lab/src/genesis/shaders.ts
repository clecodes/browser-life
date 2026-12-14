/**
 * WGSL Compute & Render Shaders for GENESIS v3 — Speciation, Reflexes & Closed Bodies.
 *
 * Coalesced into 6 storage buffers (<= 8 universal WebGPU per-stage limit!)
 * Exact atomic integer matter conservation on GPU via lock-free CAS (`try_debit_matter`):
 *   sum(nutrient + organics + coral) + aliveCells === TOTAL_MATTER every tick!
 *
 * Zero-race v3 GPU mechanisms:
 *   - 3-Basin Eroding Coral Archipelago forcing (Sunlit Lagoon | Shear Canyon | Abyssal Vent Trench)
 *   - Asymmetric Red Queen lock-and-key predation (`preyToxin ^ predDetox`) with toxic recoil
 *   - Coral Holdfast anchoring (rooted sessile flora/anemones)
 *   - Race-free 1-to-1 mutual-proposal handshake (`OFF_PROPOSE`) for closed kin loops/trusses & cross-clade holobionts
 *   - Lock-free `atomicMax` electrical action potentials (`OFF_EXC_NEXT`) driving reflexive muscle bursts
 *   - Strictly isolated 32-bit neutral shadow genome (`g3`) never read by any physics pass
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
const BASIN_WALL_1_X: u32 = 54u;
const BASIN_WALL_2_X: u32 = 106u;
const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;

const ROLE_PHOTO: u32 = 0u;
const ROLE_MUSCLE: u32 = 1u;
const ROLE_PHAGO: u32 = 2u;
const ROLE_ANOXIC: u32 = 3u;
const ROLE_CALC: u32 = 4u;
const ROLE_SENSOR: u32 = 5u;

// Offsets inside cellAtomics: array<atomic<i32>> (total = 178192 i32s)
const OFF_CLAIM: u32 = 0u;                // 16384
const OFF_EACC: u32 = 16384u;             // 16384
const OFF_NEXT: u32 = 32768u;             // 16384
const OFF_NEWBC: u32 = 49152u;            // 16384
const OFF_TEAR: u32 = 65536u;             // 16384
const OFF_PROPOSE: u32 = 81920u;          // 16384 (1-to-1 mutual cross-link / holobiont target)
const OFF_PROPOSE_ANG: u32 = 98304u;      // 16384 (relAng * 1000)
const OFF_PROPOSE_LEN: u32 = 114688u;     // 16384 (dist * 100)
const OFF_EXC_NEXT: u32 = 131072u;        // 16384 (atomicMax membrane potential 0..1000)
const OFF_COUNTERS: u32 = 147456u;        // 16 (0=births, 1=deaths, 2=bites, 3=calcs, 4=crossLinks, 5=holobionts)
const OFF_WAKE_X: u32 = 147472u;          // GSIZE = 15360
const OFF_WAKE_Y: u32 = 162832u;          // GSIZE = 15360

// Offsets inside gridMatter: array<atomic<u32>> (total = GSIZE * 11)
const OFF_CUR_MATTER: u32 = 0u;           // GSIZE * 4 = 61440
const OFF_NEXT_MATTER: u32 = 61440u;      // GSIZE * 4 = 61440
const OFF_CELL_HEAD: u32 = 122880u;       // GSIZE     = 15360
const OFF_O2_ADD: u32 = 138240u;          // GSIZE     = 15360
const OFF_MORPH_ADD: u32 = 153600u;       // GSIZE     = 15360
const EMPTY_HEAD: u32 = 0xffffffffu;

struct SimParams {
  tick: u32,
  seed: u32,
  surfaceLight: f32,
  ventStrength: f32,
  currentStrength: f32,
  mutationScale: f32,
  toolKind: u32,        // 0=none, 1=upwell, 2=eddy, 3=anoxic, 4=oxygen, 5=scalpel
  toolActive: u32,
  toolX: f32,
  toolY: f32,
  toolRadius: f32,
  epochKind: u32,       // 0=none, 1=vent_eruption, 2=solar_bleach, 3=reef_quake
  archipelagoMode: u32, // 1=3-basin biome forcing
  pad0: u32,
  pad1: u32,
  pad2: u32,
};

struct CellData {
  posVel: vec4<f32>,    // x, y, vx, vy
  state: vec4<f32>,     // energy, angle, phase, age
  info: vec4<u32>,      // [alive|(role<<1)|(kin<<8)|(gen<<16), lineageId, bondCount, flags]
  // flags: bit0=torn, bit1=anchored, bits2..3=originBasin, bits4..11=excByte
  genome: vec4<u32>,    // g0, g1, g2, g3 (g3 = strictly isolated neutral shadow genome!)
  forceAcc: vec4<f32>,  // fx, fy, torque, phaseDelta
};

struct BondSlot {
  partner: i32,
  restLen: f32,
  restAng: f32,
  phaseOff: f32,
};

// ONLY 6 STORAGE BUFFERS (<= 8 universal WebGPU spec limit!)
@group(0) @binding(0) var<uniform> params: SimParams;
@group(0) @binding(1) var<storage, read_write> cells: array<CellData>;
@group(0) @binding(2) var<storage, read_write> bonds: array<BondSlot>;
@group(0) @binding(3) var<storage, read_write> cellAtomics: array<atomic<i32>>;
@group(0) @binding(4) var<storage, read_write> gridMatter: array<atomic<u32>>;
@group(0) @binding(5) var<storage, read_write> gridEnv: array<vec4<f32>>;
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

fn popcount4(v: u32) -> u32 { return countOneBits(v & 15u); }
fn popcount8(v: u32) -> u32 { return countOneBits(v & 255u); }

fn basin_of(gx: u32) -> u32 {
  if (gx < BASIN_WALL_1_X) { return 0u; }
  if (gx < BASIN_WALL_2_X) { return 1u; }
  return 2u;
}

fn try_debit_matter(idx: u32) -> bool {
  loop {
    let cur = atomicLoad(&gridMatter[idx]);
    if (cur == 0u) { return false; }
    let res = atomicCompareExchangeWeak(&gridMatter[idx], cur, cur - 1u);
    if (res.exchanged) { return true; }
  }
}

// g0 decoders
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

// g1 decoders
fn g_base_role(g1: u32) -> u32 { return (g1 & 7u) % 6u; }
fn g_interior_role(g1: u32) -> u32 { return ((g1 >> 3u) & 7u) % 6u; }
fn g_anoxic_role(g1: u32) -> u32 { return ((g1 >> 6u) & 7u) % 6u; }
fn g_tip_role(g1: u32) -> u32 { return ((g1 >> 9u) & 7u) % 6u; }
fn g_div_energy(g1: u32) -> f32 { return 115.0 + (f32((g1 >> 12u) & 15u) / 15.0) * 95.0; }
fn g_morph_sec(g1: u32) -> f32 { return f32((g1 >> 16u) & 15u) / 15.0; }
fn g_core_role(g1: u32) -> u32 { return ((g1 >> 20u) & 7u) % 6u; }
fn g_morph_thr(g1: u32) -> f32 { return 0.15 + (f32((g1 >> 23u) & 15u) / 15.0) * 0.80; }
fn g_contact_inh(g1: u32) -> u32 { return (g1 >> 27u) & 15u; }
fn g_prop_burst(g1: u32) -> bool { return ((g1 >> 31u) & 1u) == 1u; }

// g2 decoders (all 32 bits used!)
fn g_rest_len(g2: u32) -> f32 { return 11.5 + (f32(g2 & 15u) / 15.0) * 11.0; }
fn g_bend_stiff(g2: u32) -> f32 { return 0.12 + (f32((g2 >> 4u) & 15u) / 15.0) * 0.40; }
fn g_buoy_bias(g2: u32) -> f32 { return ((f32((g2 >> 8u) & 15u) / 15.0) * 2.0 - 1.0) * 0.06; }
fn g_sensor_tgt(g2: u32) -> u32 { return ((g2 >> 12u) & 7u) % 6u; }
fn g_bond_str(g2: u32) -> f32 { return 34.0 + (f32((g2 >> 15u) & 15u) / 15.0) * 30.0; }
fn g_anoxic_tol(g2: u32) -> f32 { return 0.20 + (f32((g2 >> 19u) & 15u) / 15.0) * 0.35; }
fn g_detox(g2: u32) -> u32 { return (g2 >> 23u) & 15u; }
fn g_holdfast(g2: u32) -> bool { return ((g2 >> 27u) & 1u) == 1u; }
fn g_crosslink(g2: u32) -> bool { return ((g2 >> 28u) & 1u) == 1u; }
fn g_holobiont(g2: u32) -> bool { return ((g2 >> 29u) & 1u) == 1u; }
fn g_reflex_gain(g2: u32) -> f32 { return f32((g2 >> 30u) & 3u) / 3.0; }

fn sensor_val(idx: u32, tgt: u32) -> f32 {
  let e = gridEnv[idx];
  if (tgt == 0u) { return e.x * 4.5; }
  if (tgt == 1u) { return f32(atomicLoad(&gridMatter[OFF_CUR_MATTER + idx * 4u + 1u])) * 1.4; }
  if (tgt == 2u) { return f32(atomicLoad(&gridMatter[OFF_CUR_MATTER + idx * 4u + 0u])) * 1.4; }
  if (tgt == 3u) { return e.z * 5.0; }
  if (tgt == 4u) { return (1.0 - e.y) * 4.5 + f32(atomicLoad(&gridMatter[OFF_CUR_MATTER + idx * 4u + 1u])) * 0.6; }
  return e.y * 2.0 + f32(atomicLoad(&gridMatter[OFF_CUR_MATTER + idx * 4u + 1u])) * 1.2 + e.z * 2.5;
}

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
  atomicStore(&cellAtomics[OFF_PROPOSE + i], -1);
  atomicStore(&cellAtomics[OFF_EXC_NEXT + i], 0);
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

// ==================== PASS 3: 3-BASIN RAY-MARCH LIGHT, SEASONS, EPOCHS & WAKES ====================
@compute @workgroup_size(64)
fn pass_light_columns(@builtin(global_invocation_id) gid: vec3<u32>) {
  let gx = gid.x;
  if (gx >= GW) { return; }
  let tk = f32(params.tick);
  let season = sin((tk / 3600.0) * TAU);
  let dayPhase = sin((tk / 960.0) * TAU);
  var epLight: f32 = 1.0;
  var epVent: f32 = 1.0;
  var epCurr: f32 = 1.0;
  if (params.epochKind == 1u) { epLight = 0.72; epVent = 2.4; }
  else if (params.epochKind == 2u) { epLight = 1.55; }
  else if (params.epochKind == 3u) { epCurr = 3.2; }

  let basin = basin_of(gx);
  var bLight: f32 = 1.0;
  var bCurr: f32 = 1.0;
  var bVent: f32 = 1.0;
  if (params.archipelagoMode != 0u) {
    if (basin == 0u) { bLight = 1.22; bCurr = 0.45; bVent = 0.35; }
    else if (basin == 1u) { bLight = 0.95; bCurr = 2.30; bVent = 0.90; }
    else { bLight = 0.36; bCurr = 0.85; bVent = 2.20; }
  }

  let sunSurf = max(0.14, (0.68 + 0.32 * dayPhase) * (1.0 + 0.14 * season) * params.surfaceLight * epLight);
  let effVent = params.ventStrength * (1.0 - 0.18 * season) * epVent * bVent;
  let effCurr = params.currentStrength * epCurr * bCurr;
  let shaft = 0.78 + 0.36 * sin(f32(gx) * 0.14 + tk * 0.008) * cos(f32(gx) * 0.07 - tk * 0.005);
  var ray = sunSurf * bLight * shaft;

  for (var gy: u32 = 0u; gy < GH; gy = gy + 1u) {
    let idx = gy * GW + gx;
    let coral = atomicLoad(&gridMatter[OFF_CUR_MATTER + idx * 4u + 2u]);
    let cellCount = atomicLoad(&gridMatter[OFF_CUR_MATTER + idx * 4u + 3u]);
    var env = gridEnv[idx];
    env.x = ray;
    gridEnv[idx] = env;

    let atten = select(max(0.55, 0.986 - f32(cellCount) * 0.055), 0.08, coral >= CORAL_SOLID);
    ray *= atten;

    let prevFlow = gridFlow[idx];
    let wxIn = f32(atomicExchange(&cellAtomics[OFF_WAKE_X + idx], 0)) * 0.001;
    let wyIn = f32(atomicExchange(&cellAtomics[OFF_WAKE_Y + idx], 0)) * 0.001;

    var fx = sin(f32(gy) * 0.09 + tk * 0.006) * 0.24 * effCurr + prevFlow.x * 0.28 + wxIn;
    var fy = cos(f32(gx) * 0.08 + tk * 0.004) * 0.12 * effCurr + prevFlow.y * 0.28 + wyIn;
    if (gy > GH - 24u && (abs(i32(gx) - 34) < 5 || abs(i32(gx) - 84) < 6 || abs(i32(gx) - 130) < 5)) {
      fy -= 0.48 * effVent;
    }
    if (params.epochKind == 3u) {
      let wx = (f32(gx) + 0.5) * CELL_SCALE;
      let wy = (f32(gy) + 0.5) * CELL_SCALE;
      fx += sin(wy * 0.012 + tk * 0.09) * 1.45;
      fy += cos(wx * 0.010 - tk * 0.07) * 0.85;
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
    gridFlow[idx] = clamp(vec2<f32>(fx, fy), vec2<f32>(-3.5), vec2<f32>(3.5));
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

  let tk = f32(params.tick);
  let season = sin((tk / 3600.0) * TAU);
  let basin = basin_of(gx);
  var bVent: f32 = 1.0;
  if (params.archipelagoMode != 0u) {
    if (basin == 0u) { bVent = 0.35; }
    else if (basin == 1u) { bVent = 0.90; }
    else { bVent = 2.20; }
  }
  let effVent = params.ventStrength * (1.0 - 0.18 * season) * select(1.0, 2.4, params.epochKind == 1u) * bVent;

  let curEnv = gridEnv[idx];
  let o2Emit = f32(atomicExchange(&gridMatter[OFF_O2_ADD + idx], 0u)) * 0.001;
  let morphEmit = f32(atomicExchange(&gridMatter[OFF_MORPH_ADD + idx], 0u)) * 0.001;
  var o2 = curEnv.y * 0.68 + (gridEnv[l].y + gridEnv[r].y + gridEnv[u].y + gridEnv[d].y) * 0.08 + o2Emit;
  if (gy < 4u) {
    let surfO2 = select(select(0.94, 0.99, params.epochKind == 2u), 0.62, params.archipelagoMode != 0u && basin == 2u);
    o2 = o2 * 0.80 + surfO2 * 0.20;
  } else if (gy < GH / 2u) {
    let midO2 = select(0.72, 0.45, params.archipelagoMode != 0u && basin == 2u);
    o2 = o2 * 0.992 + midO2 * 0.008;
  }
  if (gy >= GH - 18u && (abs(i32(gx) - 34) < 8 || abs(i32(gx) - 84) < 9 || abs(i32(gx) - 130) < 8)) {
    o2 *= max(0.28, 0.84 - 0.16 * effVent);
  } else if (gy >= GH - 6u || (params.archipelagoMode != 0u && basin == 2u && gy >= GH - 30u)) {
    o2 *= 0.955;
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

  // Slow exposed coral erosion back to dissolved nutrient (erodes archipelago barrier gates over time!)
  let coral = atomicLoad(&gridMatter[OFF_CUR_MATTER + idx * 4u + 2u]);
  if (coral > 0u && gy < GH - 3u) {
    let exposed =
      (gy > 0u && atomicLoad(&gridMatter[OFF_CUR_MATTER + u * 4u + 2u]) < CORAL_SOLID) ||
      (gx > 0u && atomicLoad(&gridMatter[OFF_CUR_MATTER + l * 4u + 2u]) < CORAL_SOLID) ||
      (gx + 1u < GW && atomicLoad(&gridMatter[OFF_CUR_MATTER + r * 4u + 2u]) < CORAL_SOLID);
    let erodeMask = select(2047u, 511u, params.epochKind == 3u);
    if (exposed && (hash3(params.seed, params.tick, idx) & erodeMask) == 0u) {
      if (try_debit_matter(OFF_CUR_MATTER + idx * 4u + 2u)) {
        atomicAdd(&gridMatter[OFF_NEXT_MATTER + idx * 4u + 0u], 1u);
      }
    }
  }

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

// ==================== PASS 6: FORCES, REFLEXES, RED QUEEN BITES & 1-TO-1 CROSS-LINK PROPOSALS ====================
@compute @workgroup_size(128)
fn pass_cell_forces(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= MAX_CELLS) { return; }
  let infoI = cells[i].info;
  let m0 = infoI.x;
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
  let g0 = cells[i].genome.x;
  let g2 = cells[i].genome.z;
  let kin = g_kin(g0);
  let mAmp = g_muscle_amp(g0);
  let mFreq = g_muscle_freq(g0);
  let bendStiff = g_bend_stiff(g2);
  let bondStrI = g_bond_str(g2);
  let detoxI = g_detox(g2);
  let xLinkI = g_crosslink(g2);
  let holoI = g_holobiont(g2);
  let rGain = g_reflex_gain(g2);
  let tornI = (infoI.w & 1u) != 0u;
  let curExc = f32((infoI.w >> 4u) & 255u) / 255.0;

  let gx = u32(clamp(floor(x / CELL_SCALE), 0.0, f32(GW - 1u)));
  let gy = u32(clamp(floor(y / CELL_SCALE), 0.0, f32(GH - 1u)));
  let gIdx = gy * GW + gx;

  // Electrical action potential muscle boost (paid from ATP!)
  var reflexBoost: f32 = 0.0;
  if (role == ROLE_MUSCLE && curExc > 0.15 && rGain > 0.0 && energy > 14.0) {
    reflexBoost = curExc * rGain;
    if (reflexBoost > 0.05) {
      atomicSub(&cellAtomics[OFF_EACC + i], i32(reflexBoost * 18.0));
    }
  }

  var fx: f32 = 0.0;
  var fy: f32 = 0.0;
  var torque: f32 = 0.0;
  var sumSin: f32 = 0.0;
  var sumCos: f32 = 0.0;
  var wakeAccX: f32 = 0.0;
  var wakeAccY: f32 = 0.0;
  var maxNeighborExc: f32 = curExc * 0.76;

  let oldBc = infoI.z;
  var newBc: u32 = 0u;
  // Cache compacted partner IDs locally so neighborhood scan checks isBonded without races!
  var livePartners = array<i32, 6>(-1, -1, -1, -1, -1, -1);

  for (var k: u32 = 0u; k < oldBc; k = k + 1u) {
    let slot = i * MAX_BONDS + k;
    let b = bonds[slot];
    let j = b.partner;
    if (j < 0 || u32(j) >= MAX_CELLS) { continue; }
    let uj = u32(j);
    let infoJ = cells[uj].info;
    if ((infoJ.x & 1u) == 0u) { continue; }
    let jp = cells[uj].posVel.xy;
    let d = jp - vec2<f32>(x, y);
    let dist = length(d);

    let bondStr = min(bondStrI, g_bond_str(cells[uj].genome.z));
    var cut = dist > bondStr;
    if (!cut && (tornI || (infoJ.w & 1u) != 0u)) {
      let lo = min(i, uj);
      let hi = max(i, uj);
      if ((hash3(params.seed, params.tick, lo * 73u + hi) & 1u) == 0u) {
        cut = true;
      }
    }
    if (!cut && params.toolActive != 0u && params.toolKind == 5u) {
      let mid = (vec2<f32>(x, y) + jp) * 0.5 - vec2<f32>(params.toolX, params.toolY);
      if (dot(mid, mid) < params.toolRadius * params.toolRadius) { cut = true; }
    }
    if (cut) { continue; }

    if (newBc != k) {
      bonds[i * MAX_BONDS + newBc] = b;
    }
    livePartners[newBc] = j;
    newBc += 1u;

    // Conduct electrical action potential across bond!
    let jExc = f32((infoJ.w >> 4u) & 255u) / 255.0;
    maxNeighborExc = max(maxNeighborExc, jExc * 0.84);

    let jRole = (infoJ.x >> 1u) & 7u;
    let baseM = select(mAmp * 0.22, mAmp, role == ROLE_MUSCLE || jRole == ROLE_MUSCLE);
    let activeM = min(1.45, baseM * (1.0 + 0.48 * reflexBoost));
    let osc = sin(phase + b.phaseOff * 0.5);
    let targetLen = b.restLen * (1.0 + 0.28 * activeM * osc);

    if (dist > 0.01) {
      let pull = (dist - targetLen) * 0.16;
      let n = d / dist;
      fx += n.x * pull;
      fy += n.y * pull;

      let curAng = atan2(d.y, d.x);
      let diff = wrap_angle((ang + b.restAng + 0.44 * activeM * osc) - curAng);
      let bendF = clamp(diff * bendStiff, -1.6, 1.6);
      fx += n.y * bendF;
      fy -= n.x * bendF;
      torque -= diff * 0.07;

      if (role == ROLE_MUSCLE) {
        wakeAccX -= n.y * bendF * 0.08;
        wakeAccY += n.x * bendF * 0.08;
      }
    }

    let jPhase = cells[uj].state.z;
    let targetP = jPhase - b.phaseOff;
    sumSin += sin(targetP - phase);
    sumCos += cos(targetP - phase);

    let jE = cells[uj].state.x;
    if (energy > jE + 10.0) {
      let send = min(1.8, (energy - jE) * 0.08);
      atomicSub(&cellAtomics[OFF_EACC + i], i32(send * 100.0));
      atomicAdd(&cellAtomics[OFF_EACC + uj], i32(send * 96.0));
    }
  }
  for (var k: u32 = newBc; k < MAX_BONDS; k = k + 1u) {
    bonds[i * MAX_BONDS + k].partner = -1;
  }
  atomicStore(&cellAtomics[OFF_NEWBC + i], i32(newBc));

  if (abs(wakeAccX) > 0.002 || abs(wakeAccY) > 0.002) {
    atomicAdd(&cellAtomics[OFF_WAKE_X + gIdx], i32(clamp(wakeAccX, -1.0, 1.0) * 1000.0));
    atomicAdd(&cellAtomics[OFF_WAKE_Y + gIdx], i32(clamp(wakeAccY, -1.0, 1.0) * 1000.0));
  }

  let effFreq = mFreq * (1.0 + 0.65 * reflexBoost);
  let pDelta = select(effFreq, effFreq + 0.18 * atan2(sumSin, sumCos + 0.001), newBc > 0u);

  if (role == ROLE_SENSOR) {
    let tgt = g_sensor_tgt(g2);
    let gxL = select(0u, gx - 1u, gx > 0u);
    let gxR = min(GW - 1u, gx + 1u);
    let gyU = select(0u, gy - 1u, gy > 0u);
    let gyD = min(GH - 1u, gy + 1u);
    let gradX = sensor_val(gy * GW + gxR, tgt) - sensor_val(gy * GW + gxL, tgt);
    let gradY = sensor_val(gyD * GW + gx, tgt) - sensor_val(gyU * GW + gx, tgt);
    let gMag2 = gradX * gradX + gradY * gradY;
    if (gMag2 > 0.00001) {
      let wantA = atan2(gradY, gradX);
      let dA = wrap_angle(wantA - ang);
      torque += clamp(dA * 0.16, -0.20, 0.20);
      if (gMag2 > 0.35 && energy > 14.0) {
        maxNeighborExc = max(maxNeighborExc, 0.92);
      }
    }
    if (energy > 12.0) {
      fx += cos(ang) * 0.15;
      fy += sin(ang) * 0.15;
      atomicSub(&cellAtomics[OFF_EACC + i], 8);
    }
  }

  // Short-range steric repulsion + Asymmetric Red Queen bites + 1-to-1 Cross-Link/Holobiont Proposal
  let restLenI = g_rest_len(g2);
  var bestProp: i32 = -1;
  var bestPropD2: f32 = (restLenI * 1.25) * (restLenI * 1.25);
  var bestPropAng: f32 = 0.0;
  var bestPropLen: f32 = restLenI;
  var bestPropHolo: bool = false;
  let canPropose = (xLinkI || holoI) && newBc < g_max_bonds(g0) && newBc < MAX_BONDS && energy > 30.0;
  let linI = infoI.y;

  let x0 = select(0u, gx - 1u, gx > 0u);
  let x1 = min(GW - 1u, gx + 1u);
  let y0 = select(0u, gy - 1u, gy > 0u);
  let y1 = min(GH - 1u, gy + 1u);
  for (var ny: u32 = y0; ny <= y1; ny = ny + 1u) {
    for (var nx: u32 = x0; nx <= x1; nx = nx + 1u) {
      let headU = atomicLoad(&gridMatter[OFF_CELL_HEAD + ny * GW + nx]);
      var j = select(i32(headU), -1, headU == EMPTY_HEAD);
      var guard: u32 = 0u;
      while (j != -1 && guard < 64u) {
        guard += 1u;
        let uj = u32(j);
        if (uj != i) {
          let d = cells[uj].posVel.xy - vec2<f32>(x, y);
          let d2 = dot(d, d);
          let jInfo = cells[uj].info;
          let jG0 = cells[uj].genome.x;
          let jKin = g_kin(jG0);
          let kinDiff = popcount8(kin ^ jKin);

          var bondedToJ = false;
          for (var bk: u32 = 0u; bk < newBc; bk = bk + 1u) {
            if (livePartners[bk] == j) { bondedToJ = true; break; }
          }

          if (d2 < 196.0 && d2 > 0.01) {
            let dist = sqrt(d2);
            let push = (14.0 - dist) * 0.16;
            fx -= (d.x / dist) * push;
            fy -= (d.y / dist) * push;

            if (role == ROLE_SENSOR && kinDiff >= 3u) {
              maxNeighborExc = 1.0;
            }

            if (role == ROLE_PHAGO && dist < 12.5 && kinDiff >= 3u && !bondedToJ) {
              let jRole = (jInfo.x >> 1u) & 7u;
              let preyToxin = jKin & 15u;
              let mismatch = popcount4(preyToxin ^ detoxI);
              let armorMult = select(1.0, 0.24, jRole == ROLE_CALC);
              var keyMult: f32 = 0.25;
              var assim: f32 = 0.25;
              if (mismatch == 0u) { keyMult = 1.45; assim = 0.85; }
              else if (mismatch == 1u) { keyMult = 1.00; assim = 0.75; }
              else if (mismatch == 2u) { keyMult = 0.55; assim = 0.50; }
              let dmg = 26.0 * armorMult * keyMult;
              atomicSub(&cellAtomics[OFF_EACC + uj], i32(dmg * 100.0));
              atomicAdd(&cellAtomics[OFF_EACC + i], i32(dmg * assim * 100.0));
              if (mismatch >= 3u) {
                atomicSub(&cellAtomics[OFF_EACC + i], 800);
              }
              atomicAdd(&cellAtomics[OFF_COUNTERS + 2u], 1);
              if (jRole != ROLE_CALC && mismatch <= 1u) {
                atomicStore(&cellAtomics[OFF_TEAR + uj], 1);
              }
              atomicMax(&cellAtomics[OFF_EXC_NEXT + uj], 1000);
            }
          }

          if (canPropose && d2 > 64.0 && d2 < bestPropD2 && !bondedToJ) {
            let jG2 = cells[uj].genome.z;
            let jBc = jInfo.z;
            let jMaxB = g_max_bonds(jG0);
            if (jBc < jMaxB && jBc < MAX_BONDS && cells[uj].state.x > 30.0) {
              let jRole = (jInfo.x >> 1u) & 7u;
              let kinCloseOk = xLinkI && g_crosslink(jG2) && kinDiff <= 1u && newBc >= 1u && jBc >= 1u;
              let holoOk = holoI && g_holobiont(jG2) && jInfo.y != linI && kinDiff >= 3u &&
                           jRole != role && role != ROLE_PHAGO && jRole != ROLE_PHAGO &&
                           popcount4((kin & 15u) ^ g_detox(jG2)) <= 1u;
              if (kinCloseOk || holoOk) {
                bestProp = j;
                bestPropD2 = d2;
                bestPropLen = sqrt(d2);
                bestPropAng = wrap_angle(atan2(d.y, d.x) - ang);
                bestPropHolo = (jInfo.y != linI);
              }
            }
          }
        }
        j = atomicLoad(&cellAtomics[OFF_NEXT + uj]);
      }
    }
  }

  if (bestProp >= 0) {
    atomicStore(&cellAtomics[OFF_PROPOSE + i], bestProp);
    atomicStore(&cellAtomics[OFF_PROPOSE_ANG + i], i32(bestPropAng * 1000.0));
    let lenPacked = i32(clamp(bestPropLen * 100.0, 800.0, 2800.0)) | select(0, 16777216, bestPropHolo);
    atomicStore(&cellAtomics[OFF_PROPOSE_LEN + i], lenPacked);
  }
  atomicMax(&cellAtomics[OFF_EXC_NEXT + i], i32(clamp(maxNeighborExc, 0.0, 1.0) * 1000.0));

  // Anisotropic fluid drag (Resistive Force Theory)
  let rel = vec2<f32>(vx, vy) - gridFlow[gIdx];
  let ca = cos(ang);
  let sa = sin(ang);
  let vPar = rel.x * ca + rel.y * sa;
  let vPerp = -rel.x * sa + rel.y * ca;
  let cPar = select(0.14, 0.085, role == ROLE_MUSCLE);
  let cPerp = select(0.24, 0.44, role == ROLE_MUSCLE);
  fx -= ca * vPar * cPar - sa * vPerp * cPerp;
  fy -= sa * vPar * cPar + ca * vPerp * cPerp;

  var buoy: f32 = 0.008;
  if (role == ROLE_CALC) { buoy = 0.09; }
  else if (role == ROLE_ANOXIC) { buoy = 0.05; }
  else if (role == ROLE_PHOTO) { buoy = -0.015; }
  if (gy < 12u) { buoy += 0.065 * (1.0 - f32(gy) / 12.0); }
  fy += buoy + g_buoy_bias(g2);

  cells[i].forceAcc = vec4<f32>(fx, fy, torque, pDelta);
}

// ==================== PASS 7: INTEGRATE, HOLDFASTS, MUTUAL BONDS, GRN, METABOLISM & DIVISION ====================
@compute @workgroup_size(128)
fn pass_cell_lifecycle(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= MAX_CELLS) { return; }
  if (atomicLoad(&cellAtomics[OFF_CLAIM + i]) != 1) { return; }
  var m0 = cells[i].info.x;
  if ((m0 & 1u) == 0u) { return; }

  let gen4 = cells[i].genome;
  let g0 = gen4.x;
  let g1 = gen4.y;
  let g2 = gen4.z;
  let g3 = gen4.w; // neutral shadow word — NEVER used in physics!

  let pv = cells[i].posVel;
  let fa = cells[i].forceAcc;
  let st = cells[i].state;

  // Coral Holdfast Anchoring check
  let curGx = u32(clamp(floor(pv.x / CELL_SCALE), 0.0, f32(GW - 1u)));
  let curGy = u32(clamp(floor(pv.y / CELL_SCALE), 0.0, f32(GH - 1u)));
  var touchesCoral = curGy >= GH - 2u;
  if (!touchesCoral && curGy + 1u < GH) {
    touchesCoral = atomicLoad(&gridMatter[OFF_CUR_MATTER + ((curGy + 1u) * GW + curGx) * 4u + 2u]) >= CORAL_SOLID;
  }
  if (!touchesCoral && curGy > 0u) {
    touchesCoral = atomicLoad(&gridMatter[OFF_CUR_MATTER + ((curGy - 1u) * GW + curGx) * 4u + 2u]) >= CORAL_SOLID;
  }
  if (!touchesCoral && curGx > 0u) {
    touchesCoral = atomicLoad(&gridMatter[OFF_CUR_MATTER + (curGy * GW + curGx - 1u) * 4u + 2u]) >= CORAL_SOLID;
  }
  if (!touchesCoral && curGx + 1u < GW) {
    touchesCoral = atomicLoad(&gridMatter[OFF_CUR_MATTER + (curGy * GW + curGx + 1u) * 4u + 2u]) >= CORAL_SOLID;
  }
  let isAnchored = g_holdfast(g2) && touchesCoral && st.x > 15.0;

  var v = (pv.zw + fa.xy) * 0.94;
  if (isAnchored) { v = v * 0.16; }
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

  let ang = wrap_angle(st.y + fa.z);
  var ph = st.z + fa.w;
  ph = ph - TAU * floor(ph / TAU);
  let age = st.w + 1.0;

  let gx = u32(clamp(floor(p.x / CELL_SCALE), 0.0, f32(GW - 1u)));
  let gy = u32(clamp(floor(p.y / CELL_SCALE), 0.0, f32(GH - 1u)));
  let gIdx = gy * GW + gx;
  let env = gridEnv[gIdx];
  var bc = u32(atomicLoad(&cellAtomics[OFF_NEWBC + i]));
  let wasTorn = atomicExchange(&cellAtomics[OFF_TEAR + i], 0) != 0;
  let origBasin = (cells[i].info.w >> 2u) & 3u;
  let excMilli = clamp(atomicLoad(&cellAtomics[OFF_EXC_NEXT + i]), 0, 1000);
  let excByte = u32((excMilli * 255) / 1000);

  // Race-free 1-to-1 mutual secondary cross-link / holobiont commit (writes ONLY own bonds[i], zero cross-cell reads!)
  let propJ = atomicLoad(&cellAtomics[OFF_PROPOSE + i]);
  if (propJ >= 0 && bc < g_max_bonds(g0) && bc < MAX_BONDS) {
    let uj = u32(propJ);
    if (atomicLoad(&cellAtomics[OFF_PROPOSE + uj]) == i32(i)) {
      let relI = f32(atomicLoad(&cellAtomics[OFF_PROPOSE_ANG + i])) * 0.001;
      let rawLen = atomicLoad(&cellAtomics[OFF_PROPOSE_LEN + i]);
      let isHolo = (rawLen & 16777216) != 0;
      let distIJ = clamp(f32(rawLen & 16777215) * 0.01, 8.0, 28.0);
      // Shared symmetric phase offset (+0.35 / -0.35) independent of allele differences!
      let pLag = 0.35 * select(-1.0, 1.0, i < uj);
      bonds[i * MAX_BONDS + bc] = BondSlot(propJ, distIJ, relI, pLag);
      bc += 1u;
      if (i < uj) {
        if (isHolo) {
          atomicAdd(&cellAtomics[OFF_COUNTERS + 5u], 1);
        } else {
          atomicAdd(&cellAtomics[OFF_COUNTERS + 4u], 1);
        }
      }
    }
  }

  cells[i].info.z = bc;
  cells[i].info.w = select(0u, 1u, wasTorn) | select(0u, 2u, isAnchored) | (origBasin << 2u) | (excByte << 4u);

  var role = (m0 >> 1u) & 7u;
  if (((params.tick + i) & 15u) == 0u) {
    if (env.y < g_anoxic_tol(g2)) { role = g_anoxic_role(g1); }
    else if (bc >= 2u && env.z >= g_morph_thr(g1)) { role = g_core_role(g1); }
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
    let bleach = select(1.0, 0.55, params.epochKind == 2u && gy < 18u);
    let uvInhib = select(1.0, 0.62, gy < 10u);
    let localNut = f32(atomicLoad(&gridMatter[OFF_CUR_MATTER + gIdx * 4u + 0u]));
    let nutFactor = min(1.0, 0.26 + 0.37 * localNut);
    energy += env.x * 3.6 * nutFactor * bleach * uvInhib;
    atomicAdd(&gridMatter[OFF_O2_ADD + gIdx], u32(env.x * 28.0 * nutFactor));
  } else if (role == ROLE_ANOXIC) {
    let anoxicEff = max(0.0, 1.0 - env.y * 1.45);
    // Conserved hydrothermal vent mineral chemosynthesis in low-O2 abyssal plumes (zero matter created!)
    if (anoxicEff > 0.08 && gy >= GH - 30u) {
      let localNut = f32(atomicLoad(&gridMatter[OFF_CUR_MATTER + gIdx * 4u + 0u]));
      let ventFactor = min(1.0, 0.32 + 0.34 * localNut);
      energy += 2.75 * anoxicEff * ventFactor;
    }
    if (anoxicEff > 0.08 && (hash3(params.seed, params.tick, i) & 3u) == 0u) {
      if (try_debit_matter(OFF_CUR_MATTER + gIdx * 4u + 1u)) {
        atomicAdd(&gridMatter[OFF_CUR_MATTER + gIdx * 4u + 0u], 1u);
        energy += 11.5 * anoxicEff;
      }
    }
    if (env.y > 0.62) { energy -= (env.y - 0.62) * 2.6; }
  } else if (role == ROLE_PHAGO) {
    if ((hash3(params.seed, params.tick, i + 91u) & 7u) == 0u) {
      if (try_debit_matter(OFF_CUR_MATTER + gIdx * 4u + 1u)) {
        atomicAdd(&gridMatter[OFF_CUR_MATTER + gIdx * 4u + 0u], 1u);
        energy += 11.5;
      }
    }
  }

  let wear = select(0.0, (age - 900.0) * 0.0022, age > 900.0);
  let mAmp = g_muscle_amp(g0);
  let baseMaint = select(0.48, 0.35, bc >= 1u);
  let maint = baseMaint + select(0.0, mAmp * 0.14, role == ROLE_MUSCLE) +
              select(0.0, 0.11, role == ROLE_PHAGO) + select(0.0, 0.04, isAnchored) + wear;
  energy = min(255.0, energy - maint);

  if (energy <= 0.0) {
    cells[i].info = vec4<u32>(0u);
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
    let childAng = wrap_angle(ang + cleaveRad);
    let restL = g_rest_len(g2);
    let spawnDist = clamp(restL * 0.92, 11.0, 18.0);
    let cp = vec2<f32>(
      clamp(p.x + cos(childAng) * spawnDist, 18.0, WORLD_W - 18.0),
      clamp(p.y + sin(childAng) * spawnDist, 18.0, WORLD_H - 22.0),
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
    var cg2 = g2;
    var cg3 = g3;
    if (params.mutationScale > 0.0) {
      let tries = select(1u, 3u, params.mutationScale >= 2.0);
      for (var mp: u32 = 0u; mp < tries; mp = mp + 1u) {
        let mh = select(hash_u32(rDiv ^ (mp * 0x9e3779b9u)), rDiv, mp == 0u);
        let mh2 = hash_u32(mh ^ 0x6c8e9cf5u);
        let mhS = hash_u32(mh ^ 0xa5a55a5au);
        if ((mh & 3u) == 0u) { cg0 ^= (1u << ((mh >> 2u) & 31u)); }
        if (((mh >> 8u) & 3u) == 0u) { cg1 ^= (1u << ((mh >> 10u) & 31u)); }
        if ((mh2 & 3u) == 0u) { cg2 ^= (1u << ((mh2 >> 2u) & 31u)); }
        if ((mhS & 3u) == 0u) { cg3 ^= (1u << ((mhS >> 2u) & 31u)); }
      }
    }
    let nextGen = min(65535u, ((m0 >> 16u) & 65535u) + 1u);
    let cKin = g_kin(cg0);
    let pLag = g_phase_lag(g0);

    let cInh = g_contact_inh(g1);
    let morphCap = select(2.0, 0.14 + f32(15u - cInh) * 0.055, cInh > 0u);
    let rollAdh = f32((rDiv >> 16u) & 255u) / 255.0;
    let willBond = (env.z < morphCap) && (bc < g_max_bonds(g0)) && (bc < MAX_BONDS) && (rollAdh < g_adhesion(g0));
    let launch = select(0.0, 1.15, !willBond && g_prop_burst(g1));
    let cRole = select(g_base_role(cg1), g_tip_role(cg1), willBond);

    cells[child].posVel = vec4<f32>(cp.x, cp.y, v.x + cos(childAng) * launch, v.y + sin(childAng) * launch);
    let cPh = ph + pLag;
    cells[child].state = vec4<f32>(halfE, childAng, cPh - TAU * floor(cPh / TAU), 0.0);
    cells[child].genome = vec4<u32>(cg0, cg1, cg2, cg3);
    cells[child].forceAcc = vec4<f32>(0.0);
    for (var k: u32 = 0u; k < MAX_BONDS; k = k + 1u) { bonds[child * MAX_BONDS + k].partner = -1; }

    var childBc: u32 = 0u;
    if (willBond) {
      bonds[i * MAX_BONDS + bc] = BondSlot(i32(child), restL, cleaveRad, pLag);
      cells[i].info.z = bc + 1u;

      bonds[child * MAX_BONDS] = BondSlot(i32(i), restL, PI, -pLag);
      childBc = 1u;
    }

    cells[child].info = vec4<u32>(
      1u | ((cRole & 7u) << 1u) | ((cKin & 255u) << 8u) | (nextGen << 16u),
      cells[i].info.y,
      childBc,
      (origBasin << 2u),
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
  lens: u32,            // 0=natural, 1=oxygen, 2=nutrients, 3=muscles/reflexes, 4=lineages
  camX: f32,
  camY: f32,
  camZoom: f32,
  aspect: f32,
  selectedLineage: u32,
  selectedCell: i32,
  toolKind: u32,
  toolActive: u32,
  toolX: f32,
  toolY: f32,
  toolRadius: f32,
  epochKind: u32,
  archipelagoMode: u32,
  pad1: u32,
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
  if (role == 0u) { return vec3<f32>(0.21, 0.91, 0.55); }
  if (role == 1u) { return vec3<f32>(0.28, 0.89, 1.00); }
  if (role == 2u) { return vec3<f32>(1.00, 0.42, 0.42); }
  if (role == 3u) { return vec3<f32>(0.78, 0.46, 1.00); }
  if (role == 4u) { return vec3<f32>(0.96, 0.85, 0.55); }
  return vec3<f32>(1.00, 0.95, 0.62);
}

fn lineageColor(lin: u32) -> vec3<f32> {
  let h = fract(f32(lin) * 0.61803398875);
  let k = vec3<f32>(1.0, 2.0 / 3.0, 1.0 / 3.0);
  let p = abs(fract(vec3<f32>(h) + k) * 6.0 - 3.0);
  return mix(vec3<f32>(1.0), clamp(p - 1.0, vec3<f32>(0.0), vec3<f32>(1.0)), 0.72);
}

fn sdHexagon(p_in: vec2<f32>, r: f32) -> f32 {
  let k = vec3<f32>(-0.866025404, 0.5, 0.577350269);
  var p = abs(p_in);
  p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy;
  p -= vec2<f32>(clamp(p.x, -k.z * r, k.z * r), r);
  return length(p) * sign(p.y);
}

// ==================== 1. FULLSCREEN 3-BASIN REEF ENVIRONMENT & CORAL PASS ====================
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

  var topCol = vec3<f32>(0.07, 0.46, 0.55);
  var midCol = vec3<f32>(0.022, 0.15, 0.27);
  var deepCol = vec3<f32>(0.010, 0.040, 0.105);
  if (ru.archipelagoMode != 0u) {
    // Distinct atmospheric palette across the 3 basins: Warm Lagoon | Brisk Canyon | Deep Abyssal Vent Trench!
    let xFrac = wp.x / WORLD_W;
    let isLagoon = smoothstep(0.36, 0.31, xFrac);
    let isTrench = smoothstep(0.64, 0.69, xFrac);
    topCol = mix(topCol, vec3<f32>(0.08, 0.54, 0.56), isLagoon);
    topCol = mix(topCol, vec3<f32>(0.06, 0.14, 0.26), isTrench);
    deepCol = mix(deepCol, vec3<f32>(0.035, 0.018, 0.085), isTrench);
  }
  var col = mix(mix(topCol, midCol, smoothstep(0.0, 0.54, depth)), deepCol, smoothstep(0.45, 1.0, depth));

  let rayShimmer = 0.84 + 0.16 * sin(wp.x * 0.016 + tk + wp.y * 0.003);
  let caustic = pow(max(0.0, sin(wp.x * 0.032 + tk * 1.4) * cos(wp.x * 0.021 - tk * 0.9 + wp.y * 0.008)), 3.0);
  let bleachGlow = select(1.0, 1.45, ru.epochKind == 2u);
  col += vec3<f32>(0.15, 0.40, 0.38) * env.x * rayShimmer * bleachGlow * (1.0 - depth * 0.42);
  col += vec3<f32>(0.14, 0.36, 0.34) * caustic * env.x * smoothstep(0.45, 0.0, depth);

  let ventMult = select(1.0, 1.9, ru.epochKind == 1u);
  let plumeDrift = sin(wp.y * 0.022 + tk * 2.6) * 26.0 * (1.0 - depth);
  let v1 = length(vec2<f32>((wp.x - 34.0 * 16.0 + plumeDrift * 0.6) * 0.0065, (wp.y - WORLD_H) * 0.0040));
  let v2 = length(vec2<f32>((wp.x - 84.0 * 16.0 - plumeDrift * 0.7) * 0.0055, (wp.y - WORLD_H) * 0.0036));
  let v3 = length(vec2<f32>((wp.x - 130.0 * 16.0 + plumeDrift * 0.5) * 0.0060, (wp.y - WORLD_H) * 0.0036));
  let trenchBoost = select(1.0, 1.65, ru.archipelagoMode != 0u);
  let ventGlow = exp(-v1 * v1 * 1.5) * select(1.0, 0.45, ru.archipelagoMode != 0u) +
                 exp(-v2 * v2 * 1.3) + exp(-v3 * v3 * 1.3) * trenchBoost;
  let ventHue = select(vec3<f32>(0.38, 0.12, 0.48), vec3<f32>(0.62, 0.16, 0.42), ru.epochKind == 1u);
  col += ventHue * ventGlow * ventMult * (0.68 + 0.24 * sin(tk * 2.0 + wp.y * 0.018));

  if (ru.epochKind == 3u) {
    let shear = 0.5 + 0.5 * sin(wp.y * 0.04 + tk * 5.0 + sin(wp.x * 0.01) * 3.0);
    col += vec3<f32>(0.05, 0.14, 0.18) * shear * 0.45;
  }

  col += vec3<f32>(0.018, 0.075, 0.055) * min(1.0, mSmooth.x * 0.14);
  col += vec3<f32>(0.055, 0.032, 0.078) * min(1.0, mSmooth.y * 0.14);

  if (ru.lens == 1u) {
    let oxCol = mix(vec3<f32>(0.50, 0.08, 0.58), vec3<f32>(0.08, 0.74, 0.90), env.y);
    col = mix(col, oxCol, 0.56);
  } else if (ru.lens == 2u) {
    let nVis = vec3<f32>(0.10, 0.85, 0.45) * min(1.0, mSmooth.x * 0.28);
    let oVis = vec3<f32>(0.92, 0.48, 0.88) * min(1.0, mSmooth.y * 0.28);
    let mVis = vec3<f32>(0.85, 0.96, 1.00) * env.z * 0.75;
    col = col * 0.45 + nVis + oVis + mVis;
  }

  // Smooth organic calcified coral rock & archipelago barrier arches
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

  // Interactive tool brush ring overlay in world coordinates
  if (ru.toolKind > 0u && ru.toolRadius > 2.0) {
    let dTool = length(wp - vec2<f32>(ru.toolX, ru.toolY));
    let ring = smoothstep(4.5, 1.2, abs(dTool - ru.toolRadius));
    let fill = smoothstep(ru.toolRadius, 0.0, dTool) * select(0.04, 0.14, ru.toolActive != 0u);
    var tCol = vec3<f32>(0.35, 0.92, 0.95);
    if (ru.toolKind == 1u) { tCol = vec3<f32>(0.25, 0.95, 0.62); }
    else if (ru.toolKind == 3u) { tCol = vec3<f32>(0.82, 0.38, 1.0); }
    else if (ru.toolKind == 5u) { tCol = vec3<f32>(1.0, 0.42, 0.42); }
    col += tCol * (ring * select(0.28, 0.72, ru.toolActive != 0u) + fill);
  }

  return vec4<f32>(col, 1.0);
}

// ==================== 2. TAPERED PULSING TENDONS, HOLOBIONT BRIDGES & NERVE FLASHES ====================
struct BondOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
  @location(1) col: vec4<f32>,
  @location(2) fx: vec3<f32>, // [wavePhase, excLevel, isHolobiont]
};

@vertex
fn vs_bond(@builtin(vertex_index) vi: u32, @builtin(instance_index) inst: u32) -> BondOut {
  var o: BondOut;
  let cellI = inst / MAX_BONDS;
  let mI = cells[cellI].info;
  let partner = bonds[inst].partner;
  if ((mI.x & 1u) == 0u || partner < 0 || u32(partner) <= cellI) {
    o.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
    return o;
  }
  let mJ = cells[u32(partner)].info;
  if ((mJ.x & 1u) == 0u) {
    o.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
    return o;
  }

  let pA = cells[cellI].posVel.xy;
  let pB = cells[u32(partner)].posVel.xy;
  let d = pB - pA;
  let dist = length(d);
  if (dist < 0.1 || dist > 72.0) {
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
  let ph = cells[cellI].state.z;
  let pulse = 0.5 + 0.5 * sin(ph);
  let rA = (mI.x >> 1u) & 7u;
  let rB = (mJ.x >> 1u) & 7u;
  let exc = max(f32((mI.w >> 4u) & 255u), f32((mJ.w >> 4u) & 255u)) / 255.0;
  let isHolo = mI.y != mJ.y;
  let isMuscleBond = (rA == 1u || rB == 1u);
  let baseW = select(3.6, 5.2, isMuscleBond || isHolo);
  let width = select(baseW + pulse * 1.5 + exc * 1.8, baseW + 1.5 + pulse * 2.4 + exc * 2.5, ru.lens == 3u);
  let wp = mix(pA, pB, uv.x) + perp * (uv.y * width);

  o.pos = vec4<f32>(worldToNdc(wp), 0.0, 1.0);
  o.uv = uv;
  o.fx = vec3<f32>(ph, exc, select(0.0, 1.0, isHolo));

  var baseCol = mix(roleColor(rA), roleColor(rB), uv.x);
  if (isHolo) { baseCol = vec3<f32>(1.0, 0.58, 0.96); }
  if (ru.lens == 4u) { baseCol = mix(lineageColor(mI.y), lineageColor(mJ.y), uv.x); }
  else if (ru.lens == 3u) {
    baseCol = mix(vec3<f32>(0.18, 0.45, 0.65), vec3<f32>(0.55, 1.0, 0.92), pulse);
    baseCol = mix(baseCol, vec3<f32>(1.0, 0.96, 0.55), exc);
  }
  let isSel = (ru.selectedLineage != 0u && (mI.y == ru.selectedLineage || mJ.y == ru.selectedLineage));
  if (isSel) { baseCol = vec3<f32>(0.88, 1.0, 0.96); }
  o.col = vec4<f32>(baseCol, select(0.64 + pulse * 0.26 + exc * 0.15, 0.98, isSel));
  return o;
}

@fragment
fn fs_bond(in: BondOut) -> @location(0) vec4<f32> {
  let waist = 0.58 + 0.42 * pow(abs(in.uv.x * 2.0 - 1.0), 1.6);
  let yNorm = in.uv.y / waist;
  let core = exp(-yNorm * yNorm * 3.4);
  let travel = 0.78 + 0.34 * sin(in.uv.x * 6.283 - in.fx.x);
  var rgb = in.col.rgb * travel;
  // Bright electric action-potential flash racing down excited nerve-muscle tendons!
  if (in.fx.y > 0.20) {
    rgb += vec3<f32>(1.0, 0.98, 0.72) * (in.fx.y * 0.85) * exp(-yNorm * yNorm * 6.0);
  }
  return vec4<f32>(rgb, clamp(in.col.a * core, 0.0, 1.0));
}

// ==================== 3. ROLE-SPECIFIC BIOMECHANICAL SDF CELLS (WITH ANCHOR & REFLEX GLOW!) ====================
struct CellOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) localBody: vec2<f32>,
  @location(1) col: vec3<f32>,
  @location(2) metaF: vec4<f32>,     // [energyFrac, isSelected, roleF, phase]
  @location(3) extraF: vec2<f32>,    // [anchoredF, excF]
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
  let ang = st.y;
  let ca = cos(ang);
  let sa = sin(ang);
  let radius = (7.4 + eFrac * 2.9) * select(1.0, 1.18, role == 4u || role == 2u);
  let span = radius * 1.65;
  let rotOffset = vec2<f32>(local.x * ca - local.y * sa, local.x * sa + local.y * ca) * span;
  let wp = cells[i].posVel.xy + rotOffset;

  let anchoredF = select(0.0, 1.0, (m.w & 2u) != 0u);
  let excF = f32((m.w >> 4u) & 255u) / 255.0;

  o.pos = vec4<f32>(worldToNdc(wp), 0.0, 1.0);
  o.localBody = local * 1.65;

  var c = roleColor(role);
  if (ru.lens == 4u) { c = lineageColor(m.y); }
  else if (ru.lens == 3u) {
    let pulse = 0.5 + 0.5 * sin(st.z);
    c = mix(c * 0.45, vec3<f32>(0.55, 1.0, 0.95), pulse * select(0.35, 0.92, role == 1u));
    c = mix(c, vec3<f32>(1.0, 0.96, 0.52), excF * 0.85);
  }
  o.col = c;
  let isSel = select(0.0, 1.0, (ru.selectedLineage != 0u && m.y == ru.selectedLineage) || i32(i) == ru.selectedCell);
  o.metaF = vec4<f32>(eFrac, isSel, f32(role), st.z);
  o.extraF = vec2<f32>(anchoredF, excF);
  return o;
}

@fragment
fn fs_cell(in: CellOut) -> @location(0) vec4<f32> {
  let p = in.localBody;
  let rRaw = length(p);
  if (rRaw > 1.62) { discard; }

  let eFrac = in.metaF.x;
  let isSel = in.metaF.y;
  let role = u32(in.metaF.z + 0.5);
  let phase = in.metaF.w;
  let anchored = in.extraF.x;
  let exc = in.extraF.y;

  var sd: f32 = rRaw - 0.95;
  var detailBoost: f32 = 0.0;
  var detailCol = vec3<f32>(1.0, 0.98, 0.92);

  if (role == 1u) {
    let flex = sin(phase);
    let sx = 1.24 + 0.16 * flex;
    let sy = 0.78 - 0.09 * flex;
    let pe = vec2<f32>(p.x / sx, p.y / sy);
    sd = (length(pe) - 0.95) * min(sx, sy);
    let stripes = 0.5 + 0.5 * sin(p.x * 13.0 - phase * 2.0);
    detailBoost = stripes * 0.36 * smoothstep(0.05, -0.35, sd);
    detailCol = vec3<f32>(0.72, 1.0, 1.0);
  } else if (role == 2u) {
    let mainBody = length(p * vec2<f32>(0.90, 1.05)) - 0.96;
    let mouthNotch = length(p - vec2<f32>(0.94, 0.0)) - 0.44;
    sd = max(mainBody, -mouthNotch);
    let fangRim = smoothstep(0.18, 0.0, abs(mouthNotch)) * smoothstep(0.2, -0.1, mainBody);
    detailBoost = fangRim * 0.85;
    detailCol = vec3<f32>(1.0, 0.86, 0.65);
  } else if (role == 4u) {
    sd = sdHexagon(p, 0.92);
    let facet = smoothstep(0.16, 0.0, abs(sd + 0.22));
    detailBoost = facet * 0.55;
    detailCol = vec3<f32>(1.0, 0.96, 0.78);
  } else if (role == 5u) {
    sd = rRaw - 0.92;
    let pupil = smoothstep(0.32, 0.08, length(p - vec2<f32>(0.36, 0.0)));
    detailBoost = pupil * 1.05;
    detailCol = vec3<f32>(1.0, 1.0, 0.96);
  } else if (role == 3u) {
    let wobble = 0.05 * sin(atan2(p.y, p.x) * 4.0 + phase);
    sd = rRaw - (0.94 + wobble);
    let ring = smoothstep(0.14, 0.0, abs(rRaw - 0.48));
    detailBoost = ring * 0.45;
    detailCol = vec3<f32>(0.96, 0.72, 1.0);
  } else {
    sd = rRaw - 0.95;
    let bead = smoothstep(0.34, 0.08, length(p - vec2<f32>(-0.22, -0.18))) +
               smoothstep(0.30, 0.08, length(p - vec2<f32>(0.24, 0.16)));
    detailBoost = bead * 0.35;
    detailCol = vec3<f32>(0.76, 1.0, 0.84);
  }

  let halo = exp(-max(0.0, sd + 0.22) * max(0.0, sd + 0.22) * 3.0) * 0.30 * (0.6 + 0.4 * eFrac);
  let body = smoothstep(0.08, -0.22, sd);
  let rim = smoothstep(0.12, -0.02, sd) * smoothstep(-0.34, -0.04, sd);
  let nucleus = smoothstep(0.42, 0.10, length(p - vec2<f32>(-0.12, -0.12)));

  var rgb = in.col * (0.48 + 0.52 * eFrac) * body;
  rgb += in.col * rim * 0.82;
  rgb += mix(in.col, vec3<f32>(1.0, 0.98, 0.92), 0.72) * nucleus * 0.65 * body;
  rgb += detailCol * detailBoost;
  rgb += in.col * halo;

  // Warm golden coral-holdfast root ring on physically anchored cells!
  if (anchored > 0.5) {
    let rootRing = smoothstep(0.04, 0.18, sd) * smoothstep(0.36, 0.18, sd);
    rgb += vec3<f32>(1.0, 0.80, 0.36) * rootRing * 0.95;
  }

  // Luminous electric action-potential spark on excited nerve/muscle cells!
  if (exc > 0.22) {
    rgb += vec3<f32>(1.0, 0.98, 0.70) * exc * (0.55 * rim + 0.35 * halo);
  }

  if (isSel > 0.5) {
    let selRing = smoothstep(0.06, 0.24, sd) * smoothstep(0.48, 0.24, sd);
    rgb += vec3<f32>(0.85, 1.0, 0.96) * selRing * 1.25;
  }

  let alpha = clamp(
    body * 0.90 + rim * 0.48 + halo +
    select(0.0, 0.45 * smoothstep(0.40, 0.05, sd), anchored > 0.5) +
    select(0.0, 0.82 * smoothstep(0.50, 0.10, sd), isSel > 0.5),
    0.0,
    1.0,
  );
  return vec4<f32>(rgb, alpha);
}
`;
