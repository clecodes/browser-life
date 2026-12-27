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
  'seal', 'sight', 'shellBiteQ16', 'planFields', 'thrustOn', 'steerOn', 'wearShelter', 'grounds', 'groundsHold', 'groundsDrift',
] as const satisfies readonly (keyof Roam3dParams)[];

/**
 * Rules the reference kernel has and this twin does not yet (super3d scratch line). They are not in the params struct;
 * the twin refuses a config that turns one on instead of stepping without it, since a silent skip would break the
 * bit-for-bit promise.
 */
export const R3_CPU_ONLY_PARAMS = ['hunters', 'preyHi', 'hunterThrust', 'hunterLeak', 'corpseOutQ16', 'mouthDrag'] as const satisfies readonly (keyof Roam3dParams)[];
export function refuseCpuOnly(p: Readonly<Roam3dParams>): void {
  for (const k of R3_CPU_ONLY_PARAMS) if (p[k] !== 0) throw new Error(`softroam3d-gpu: ${k} is a reference-kernel-only rule for now; run this config on the CPU reference`);
}

/** Words before the sine table in the params uniform (the table is 16-byte aligned). */
export const PARAM_WORDS = (PARAM_KEYS.length + 3) & ~3;
/** The params uniform: the params as i32 bit patterns, then the quarter sine table as 65 vec4<i32>. */
export const PARAMS_BYTES = (PARAM_WORDS + 65 * 4) * 4;

/** Pack the params (and the sine table) the way the WGSL struct reads them. Throws when a key is missing or extra. */
export function packParams(p: Readonly<Roam3dParams>): Int32Array<ArrayBuffer> {
  refuseCpuOnly(p);
  const keys = Object.keys(p).filter((k) => !(R3_CPU_ONLY_PARAMS as readonly string[]).includes(k));
  if (keys.length !== PARAM_KEYS.length || keys.some((k, i) => k !== PARAM_KEYS[i])) {
    throw new Error(`softroam3d-gpu: Roam3dParams keys changed (${keys.join(',')}); update PARAM_KEYS`);
  }
  const out = new Int32Array(PARAMS_BYTES / 4);
  PARAM_KEYS.forEach((k, i) => { out[i] = p[k] | 0; });
  for (let i = 0; i < 257; i++) out[PARAM_WORDS + i] = SIN_QUARTER[i];
  return out;
}

/** Scalars at the head of the scratch buffer. */
export const SC = {
  step: 0,
  nextCid: 1,
  reservoir: 2,
  winners: 3,
  requests: 4,
  placed: 5,
  firstNew: 6,
  freeCount: 7,
  occN: 8,
  prevOccN: 9,
  dirtyN: 10,
  svChanged: 11,
  reqPartners: 12,
  liveN: 13,
  viableN: 14,
} as const;
const SCALAR_WORDS = 64;

/**
 * Indirect dispatch argument slots in IND_A / IND_B. Each slot occupies 4 u32 words (16 bytes: x, y, z, pad).
 * Producer passes bind IND_A or IND_B at @group(1) @binding(0); consumer passes dispatch indirectly from the buffer
 * without binding it as storage, preventing any WebGPU storage+indirect hazard.
 */
export const IND = {
  HASH_CLEAR: 0,
  LIVE: 1,
  DIE_FAST: 2,
  SV_HOOK: 3,
  SV_FIN: 4,
  DIV_RIVAL: 5,
  DIV_FREE: 6,
  DIV_FREE_SCAT: 7,
  DIV_SORT_FAST: 8,
  DIV_RADIX_WG: 9,
  DIV_RADIX_SCAN: 10,
  DIV_PLACED: 11,
  BRACE_REQ: 12,
  BRACE_GRANT: 13,
  BRACE_WRITED: 14,
} as const;
export const IND_SLOTS = 16;
export const IND_WORDS_PER_SLOT = 4;
export const IND_BYTES = IND_SLOTS * IND_WORDS_PER_SLOT * 4;

/** Dedicated spatial-hash storage buffer `H` layout (bound `read` on all consumer passes for L1 RO caching). */
export interface HashLayout {
  off: Record<string, number>;
  len: Record<string, number>;
  words: number;
}

export function hashLayout(d: Roam3dDims): HashLayout {
  const off: Record<string, number> = {};
  const len: Record<string, number> = {};
  let at = 0;
  const put = (n: string, words: number): void => {
    off[n] = at;
    len[n] = words;
    at += words;
  };
  const occWords = Math.ceil(d.coarseCount / 32);
  const supWords = Math.ceil(d.superCount / 32);
  const htSize = 4 * d.cap;
  put('occBits', occWords);
  put('superOccBits', supWords);
  // Interleaved open-addressed hash table: 4 contiguous i32 words per slot (key, cnt, beg, fill) in one 16-byte cache line.
  put('ht', 4 * htSize);
  put('occSlots', d.cap);
  put('cellHtSlot', d.cap);
  put('bCells', d.cap);
  put('bPos', 4 * d.cap);
  return { off, len, words: at };
}

/** Scratch buffer layout with persistent arrays and disjoint stage-aliased scratch groups. */
export interface ScratchLayout {
  /** Word offset of each named array. */
  off: Record<string, number>;
  /** Words reserved for each named array. */
  len: Record<string, number>;
  /** Names of arrays in the persistent (never-aliased) region. */
  persistent: readonly string[];
  /** Stage groups of mutually-live arrays (each group starts at `unionBase`; arrays inside one group never overlap). */
  groups: Record<string, readonly string[]>;
  /** Word offset where stage-aliased groups begin. */
  unionBase: number;
  /** Total words in the scratch buffer. */
  words: number;
}

export function scratchLayout(d: Roam3dDims): ScratchLayout {
  const off: Record<string, number> = {};
  const len: Record<string, number> = {};
  const persistent: string[] = [];
  let at = SCALAR_WORDS;
  const putP = (n: string, words: number): void => {
    off[n] = at;
    len[n] = words;
    persistent.push(n);
    at += words;
  };

  // Persistent / cross-stage region (never aliased).
  // censusOut sits right at word 64 (256-byte aligned) for 32-byte GPU census readbacks.
  putP('censusOut', 16);
  // Kept -1 outside divide (initScratch sets -1, braceGrant restores -1 per partner).
  putP('partnerHead', d.cap);
  // Kept 0 outside flow (initScratch sets 0, flowApply restores 0).
  putP('nOut', d.cap);
  putP('dStore', d.cap);
  // Exposed sides each cell paid upkeep for: written by upkeep, read by dieFlag (only with wearShelter).
  putP('expo', d.cap);
  // Live across bodyStats -> commands -> mechanics -> eat/upkeep/touch.
  putP('bSize', d.cap);
  putP('bTurnSum', d.cap);
  putP('bHome', d.cap);
  // Interleaved per-cell thrust (tX, tY, tZ, pad) and per-body thrust (bTx, bTy, bTz, bPush) in 16-byte quadwords.
  putP('t', 4 * d.cap);
  putP('bT', 4 * d.cap);
  // Workgroup prefix scan blocks (<= 256 workgroups for cap <= 131,072).
  putP('wgSums', 256);
  putP('wgOffs', 256);

  const unionBase = at;
  let maxEnd = unionBase;
  const groups: Record<string, readonly string[]> = {};

  const makeGroup = (gName: string, items: readonly (readonly [string, number])[], startAt = unionBase): number => {
    let cur = startAt;
    const names: string[] = [];
    for (const [n, words] of items) {
      off[n] = cur;
      len[n] = words;
      names.push(n);
      cur += words;
    }
    groups[gName] = names;
    if (cur > maxEnd) maxEnd = cur;
    return cur;
  };

  // Stage-aliased groups: no array in one group is live across stage boundaries.
  makeGroup('labelDie', [
    ['lab', d.cap], ['minCid', d.cap], ['rootOf', d.cap],
    ['dying', d.cap], ['backMode', d.cap], ['prevRoot', d.cap],
    ['dirtyBody', d.cap], ['dirtyList', d.cap],
  ]);

  makeGroup('bodyCmd', [
    ['bLiftSum', d.cap],
    ['bYaw', d.cap], ['bPitch', d.cap], ['bTurnYaw', d.cap], ['bTurnPitch', d.cap],
    ['aimD2', d.cap], ['aimH', d.cap], ['aimTc', d.cap], ['aimSc', d.cap],
    ['aimT', d.cap], ['aimS', d.cap], ['mBest', d.cap], ['mD2', d.cap], ['mH', d.cap],
    // steer: per body, the summed chase of its slope chasers and their count, quadwords (bCx, bCy, bCz, bCn).
    ['bC', 4 * d.cap],
  ]);

  makeGroup('mech', [
    // Interleaved 16-byte quadwords: f=(fX,fY,fZ,deep), bN=(bNx,bNy,bNz,bNc), bS=(bSx,bSy,bSz,bSc).
    ['f', 4 * d.cap], ['bN', 4 * d.cap], ['bS', 4 * d.cap],
    ['bNu', 4 * d.cap], ['bSu', 4 * d.cap],
  ]);

  makeGroup('eat', [
    ['ask', d.cap], ['got', d.cap],
    ['voxAsk', d.fieldCount], ['voxGot', d.fieldCount],
    ['tileAsk', d.floorCount], ['tileGot', d.floorCount],
  ]);

  makeGroup('touch', [
    ['sel', 4 * d.cap], ['takers', d.cap], ['snap', d.cap],
  ]);

  // Divide has two disjoint sub-phases sharing placedM/placedD:
  //   divideBirth: divInit..divBirth (candidate discovery, free-slot scan, winner sort, birth)
  //   divideBrace: braceReq..braceWriteD (partner linked lists, grants, daughter writes)
  const divSharedEnd = makeGroup('divideShared', [
    ['placedM', d.cap], ['placedD', d.cap],
  ]);
  makeGroup('divideBirth', [
    ['firstDc', d.cap], ['firstD', d.cap],
    ['viable', d.cap], ['viableList', d.cap], ['spotX', d.cap], ['spotY', d.cap], ['spotZ', d.cap], ['prio', d.cap], ['dirD', d.cap],
    ['winList', d.cap], ['winKeysA', d.cap], ['winValsA', d.cap], ['winKeysB', d.cap], ['winValsB', d.cap],
    ['freeList', d.cap], ['radixHist', 256 * 256],
  ], divSharedEnd);
  makeGroup('divideBrace', [
    ['dReqBase', d.cap], ['dReqCnt', d.cap], ['reqPartners', d.cap],
    ['reqD', 4 * d.cap], ['reqP', 4 * d.cap], ['reqH', 4 * d.cap],
    ['reqRest', 4 * d.cap], ['reqNext', 4 * d.cap], ['reqGrant', 4 * d.cap],
  ], divSharedEnd);
  // Expose combined logical groups so tests can verify shared + sub-phase non-overlap cleanly.
  groups.divideBirth = [...groups.divideShared, ...groups.divideBirth];
  groups.divideBrace = [...groups.divideShared, ...groups.divideBrace];
  delete groups.divideShared;

  makeGroup('census', [
    ['censusBodySize', d.cap],
  ]);

  return { off, len, persistent, groups, unionBase, words: maxEnd };
}

export interface PreludeOpts {
  /** Scratch S as atomic<i32> (for passes that add, min, max, or, exchange or CAS into it). */
  atomicS?: boolean;
  /** Spatial hash H access: 'read' (default, read-only L1-cached i32), 'write' (read_write i32), or 'atomic' (read_write atomic<i32>). */
  hashAccess?: 'read' | 'write' | 'atomic';
  atomicWater?: boolean;
  atomicFloor?: boolean;
  /** Declare `@group(1) @binding(0) var<storage, read_write> IND: array<u32>;` for indirect-arg producers. */
  indirectWrite?: boolean;
  /** Declare `@group(1) @binding(0) var<storage, read_write> RD: array<i32>;` for the render pack pass. */
  renderWrite?: boolean;
}

/**
 * Bindings of @group(0) (shared by every pass; H is read-only on consumers and read_write on hash builders):
 * 0 params, 1 per-dispatch uniform (dynamic offset), 2 cells, 3 scratch, 4 hash, 5 floor, 6 water, 7 scent0, 8 scent1.
 * Total storage buffers in @group(0) = 7; indirect producers bind IND and `pack` binds RD at @group(1) @binding(0) (total 8).
 */
export const BINDINGS = ['P', 'U', 'C', 'S', 'H', 'FL', 'WA', 'SN0', 'SN1'] as const;

export function prelude(d: Roam3dDims, lay: ScratchLayout, o: PreludeOpts = {}, hLay: HashLayout = hashLayout(d)): string {
  if (o.indirectWrite && o.renderWrite) {
    throw new Error('softroam3d-gpu: a pass cannot set both indirectWrite and renderWrite');
  }
  const lines: string[] = [];
  const P = (s: string) => lines.push(s);
  const cxLog = Math.log2(d.cx);
  const czLog = Math.log2(d.cz);
  const fxLog = Math.log2(d.fx);
  const occWords = Math.ceil(d.coarseCount / 32);
  const supWords = Math.ceil(d.superCount / 32);
  const htSize = 4 * d.cap;
  const gCap = Math.ceil(d.cap / 512);
  const fHalf = 1 << (d.fieldShift - 1);
  const fLow = (1 << d.fieldShift) - 1;
  const fReach = 1 << d.fieldShift;
  const fBuckK = d.fieldLog - 1;
  const fBuckN = d.fieldTiles >> 1;
  const scentChunk = Math.min(d.fy, 16);
  const hMode = o.hashAccess ?? 'read';

  // ---- geometry
  P(`const CAP: u32 = ${d.cap}u; const G_CAP: u32 = ${gCap}u;`);
  P(`const CX: u32 = ${d.cx}u; const CY: u32 = ${d.cy}u; const CZ: u32 = ${d.cz}u; const CYI: i32 = ${d.cy};`);
  P(`const CX_LOG: u32 = ${cxLog}u; const CZ_LOG: u32 = ${czLog}u;`);
  P(`const FX: u32 = ${d.fx}u; const FY: u32 = ${d.fy}u; const FZ: u32 = ${d.fz}u; const FYI: i32 = ${d.fy}; const FX_LOG: u32 = ${fxLog}u;`);
  P(`const NF: u32 = ${d.fieldCount}u; const FLAYER: u32 = ${d.fx * d.fz}u;`);
  P(`const FTILES: u32 = ${d.fieldTiles}u; const FT2: u32 = ${d.fieldTiles * d.fieldTiles}u; const FLOG: u32 = ${d.fieldLog}u; const FSHIFT: u32 = ${d.fieldShift}u;`);
  P(`const FHALF: i32 = ${fHalf}; const FLOW: i32 = ${fLow}; const FREACH: i32 = ${fReach};`);
  P(`const FBUCK_K: u32 = ${fBuckK}u; const FBUCK_N: u32 = ${fBuckN}u; const SCENT_CHUNK: u32 = ${scentChunk}u;`);
  P(`const SXN: u32 = ${d.sx}u; const SYN: u32 = ${d.sy}u; const SZN: u32 = ${d.sz}u; const SYI: i32 = ${d.sy};`);
  P(`const NV: u32 = ${d.coarseCount}u; const NT: u32 = ${d.floorCount}u; const NSUP: u32 = ${d.superCount}u; const SIZE: u32 = ${d.size}u;`);
  P(`const OCC_WORDS: u32 = ${occWords}u; const SUP_WORDS: u32 = ${supWords}u;`);
  P(`const HT_SIZE: u32 = ${htSize}u; const HT_MASK: u32 = ${htSize - 1}u;`);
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
  // ---- scratch, hash & indirect layouts
  for (const [k, v] of Object.entries(SC)) P(`const SC_${k}: u32 = ${v}u;`);
  for (const [k, v] of Object.entries(IND)) P(`const IND_${k}: u32 = ${v * IND_WORDS_PER_SLOT}u;`);
  for (const [k, v] of Object.entries(lay.off)) P(`const S_${k}: u32 = ${v}u;`);
  for (const [k, v] of Object.entries(hLay.off)) P(`const H_${k}: u32 = ${v}u;`);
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
  if (hMode === 'read') {
    P('@group(0) @binding(4) var<storage, read> H: array<i32>;');
  } else if (hMode === 'write') {
    P('@group(0) @binding(4) var<storage, read_write> H: array<i32>;');
  } else {
    P('@group(0) @binding(4) var<storage, read_write> H: array<atomic<i32>>;');
  }
  P(`@group(0) @binding(5) var<storage, read_write> FL: array<${o.atomicFloor ? 'atomic<u32>' : 'u32'}>;`);
  P(`@group(0) @binding(6) var<storage, read_write> WA: array<${o.atomicWater ? 'atomic<u32>' : 'u32'}>;`);
  P('@group(0) @binding(7) var<storage, read_write> SN0: array<u32>;');
  P('@group(0) @binding(8) var<storage, read_write> SN1: array<u32>;');
  if (o.indirectWrite) {
    P('@group(1) @binding(0) var<storage, read_write> IND: array<u32>;');
    P('fn setInd(slot: u32, gx: u32) { IND[slot] = gx; IND[slot + 1u] = 1u; IND[slot + 2u] = 1u; }');
    P('fn setInd2D(slot: u32, n: u32) {');
    P('  if (n == 0u) { IND[slot] = 0u; IND[slot + 1u] = 1u; IND[slot + 2u] = 1u; }');
    P('  else if (n <= 65535u) { IND[slot] = n; IND[slot + 1u] = 1u; IND[slot + 2u] = 1u; }');
    P('  else { IND[slot] = 65535u; IND[slot + 1u] = (n + 65534u) / 65535u; IND[slot + 2u] = 1u; }');
    P('}');
  } else if (o.renderWrite) {
    P('@group(1) @binding(0) var<storage, read_write> RD: array<i32>;');
  }
  // ---- scratch, hash, water and floor accessors (the same names in either mode)
  if (o.atomicS) {
    P('fn sl(i: u32) -> i32 { return atomicLoad(&S[i]); }');
    P('fn ss(i: u32, v: i32) { atomicStore(&S[i], v); }');
    P('fn sadd(i: u32, v: i32) -> i32 { return atomicAdd(&S[i], v); }');
    P('fn smin(i: u32, v: i32) { atomicMin(&S[i], v); }');
    P('fn smax(i: u32, v: i32) { atomicMax(&S[i], v); }');
    P('fn sor(i: u32, v: i32) { atomicOr(&S[i], v); }');
    P('fn sxchg(i: u32, v: i32) -> i32 { return atomicExchange(&S[i], v); }');
  } else {
    P('fn sl(i: u32) -> i32 { return S[i]; }');
    P('fn ss(i: u32, v: i32) { S[i] = v; }');
  }
  if (hMode === 'atomic') {
    P('fn hl(i: u32) -> i32 { return atomicLoad(&H[i]); }');
    P('fn hs(i: u32, v: i32) { atomicStore(&H[i], v); }');
    P('fn hadd(i: u32, v: i32) -> i32 { return atomicAdd(&H[i], v); }');
    P('fn hor(i: u32, v: i32) { atomicOr(&H[i], v); }');
  } else {
    P('fn hl(i: u32) -> i32 { return H[i]; }');
    if (hMode === 'write') P('fn hs(i: u32, v: i32) { H[i] = v; }');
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
  // ---- geometry-specialized word-level occBits row bitmask helper (1 <= width <= 5, CX >= 8)
  if (d.cx >= 32) {
    P('fn occRowMask(row: u32, xLo: u32, width: u32) -> u32 {');
    P('  let w0 = (row + xLo) >> 5u;');
    P('  let s0 = xLo & 31u;');
    P('  let occ0 = bitcast<u32>(hl(H_occBits + w0));');
    P('  var m = occ0 >> s0;');
    P('  if (s0 + width > 32u) {');
    P('    let w1 = (row + ((xLo + width - 1u) & (CX - 1u))) >> 5u;');
    P('    var occ1 = occ0;');
    P('    if (w1 != w0) { occ1 = bitcast<u32>(hl(H_occBits + w1)); }');
    P('    m |= occ1 << (32u - s0);');
    P('  }');
    P('  return m & ((1u << width) - 1u);');
    P('}');
  } else {
    P('fn occRowMask(row: u32, xLo: u32, width: u32) -> u32 {');
    P(`  let rowW = (bitcast<u32>(hl(H_occBits + (row >> 5u))) >> (row & 31u)) & ${(1 << d.cx) - 1}u;`);
    P('  var m = rowW >> xLo;');
    P('  if (xLo + width > CX) { m |= rowW << (CX - xLo); }');
    P('  return m & ((1u << width) - 1u);');
    P('}');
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
/** Sheltered wear threshold: base + floor((q - base) e / 4) without u32 overflow (twin of r3WearThreshold). */
fn wearThreshold(q: u32, sh: u32, e: u32) -> u32 { let base = q >> sh; let span = q - base; return base + (span >> 2u) * e + (((span & 3u) * e) >> 2u); }

fn isqrt32(n: u32) -> u32 {
  var rem = n;
  var root = 0u;
  var bit = 0x40000000u;
  for (var i = 0u; i < 16u; i++) {
    let trial = root + bit;
    let ge = rem >= trial;
    rem = select(rem, rem - trial, ge);
    root = (root >> 1u) + select(0u, bit, ge);
    bit = bit >> 2u;
  }
  return root;
}
fn isq(n: u32) -> i32 { return i32(isqrt32(n)); }
/** Exact floor(sqrt(n)) for n < 2^20 (e.g. colliding pair d2 < DD * DD = 1048576). */
fn isq20(n: u32) -> i32 {
  var rem = n;
  var root = 0u;
  var bit = 0x40000u;
  for (var i = 0u; i < 10u; i++) {
    let trial = root + bit;
    let ge = rem >= trial;
    rem = select(rem, rem - trial, ge);
    root = (root >> 1u) + select(0u, bit, ge);
    bit = bit >> 2u;
  }
  return i32(root);
}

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
fn fieldIdx(x: i32, y: i32, z: i32) -> u32 {
  let vy = clampI(y >> FSHIFT, 0, FYI - 1);
  return (u32(vy) * FZ + u32((z >> FSHIFT) & i32(FZ - 1u))) * FX + u32((x >> FSHIFT) & i32(FX - 1u));
}
fn floorIdx(x: i32, z: i32) -> u32 { return u32((z >> 10u) & i32(SIZE - 1u)) * SIZE + u32((x >> 10u) & i32(SIZE - 1u)); }
fn superIdx(x: i32, y: i32, z: i32) -> u32 {
  let vy = clampI(y >> 12u, 0, SYI - 1);
  return (u32(vy) * SZN + u32((z >> 12u) & i32(SZN - 1u))) * SXN + u32((x >> 12u) & i32(SXN - 1u));
}

// ---- sparse spatial hash (1-bit occupancy filter + 4*CAP open-addressed hash table in read-only H on consumers)
fn occTest(b: u32) -> bool {
  return (bitcast<u32>(hl(H_occBits + (b >> 5u))) & (1u << (b & 31u))) != 0u;
}
fn superOccTest(sv: u32) -> bool {
  return (bitcast<u32>(hl(H_superOccBits + (sv >> 5u))) & (1u << (sv & 31u))) != 0u;
}
fn htHash(b: u32) -> u32 {
  var h = b * 0x9e3779b1u;
  h ^= h >> 16u;
  return h & HT_MASK;
}
fn htProbe(b: u32) -> i32 {
  var h = htHash(b);
  let kb = i32(b);
  for (var probe = 0u; probe < HT_SIZE; probe++) {
    let k = hl(H_ht + 4u * h);
    if (k == kb) { return i32(h); }
    if (k < 0) { return -1; }
    h = (h + 1u) & HT_MASK;
  }
  return -1;
}
fn htFind(b: u32) -> i32 {
  if (!occTest(b)) { return -1; }
  return htProbe(b);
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
 * WGSL loops over every live cell `o` in the (2r+1)^3 coarse buckets around the bucket of (x, y, z), layers outside the
 * column skipped. Uses word-level `occRowMask` bitmasking + `countTrailingZeros` to skip empty X-rows in 1 load before
 * probing the sparse hash table. `body` runs with `o: u32` (and `ox, oy, oz: i32` when `usePos` is true) in scope;
 * `continue` skips to the next cell. `t` prefixes the loop's names. If `earlyBreak` is provided, breaks out of all
 * enclosing bucket loops once that condition becomes true.
 */
export function around(
  r: number,
  x: string,
  y: string,
  z: string,
  body: string,
  t = 'a',
  earlyBreak?: string,
  opts: { checkAlive?: boolean; usePos?: boolean } = {},
): string {
  const brk = earlyBreak ? `if (${earlyBreak}) { break; }` : '';
  const width = 2 * r + 1;
  const checkAlive = opts.checkAlive ?? true;
  const usePos = opts.usePos ?? false;
  const loadCell = usePos
    ? `let ${t}p = H_bPos + 4u * (${t}i0 + ${t}i);
          let ox = hl(${t}p); let oy = hl(${t}p + 1u); let oz = hl(${t}p + 2u);
          let o = u32(hl(${t}p + 3u));`
    : `let o = u32(hl(H_bCells + ${t}i0 + ${t}i));`;
  const aliveGuard = checkAlive ? `if (C[O_alive + o] == 0) { continue; }` : '';
  return `{
  let ${t}bx = bucketX(${x}); let ${t}by = bucketY(${y}); let ${t}bz = bucketZ(${z});
  let ${t}xLo = bitcast<u32>(${t}bx - ${r}) & (CX - 1u);
  for (var ${t}oy = -${r}; ${t}oy <= ${r}; ${t}oy++) {
    let ${t}yy = ${t}by + ${t}oy;
    if (${t}yy < 0 || ${t}yy >= CYI) { continue; }
    for (var ${t}oz = -${r}; ${t}oz <= ${r}; ${t}oz++) {
      let ${t}row = (u32(${t}yy) * CZ + (bitcast<u32>(${t}bz + ${t}oz) & (CZ - 1u))) * CX;
      var ${t}mask = occRowMask(${t}row, ${t}xLo, ${width}u);
      while (${t}mask != 0u) {
        let ${t}bit = countTrailingZeros(${t}mask);
        ${t}mask &= ${t}mask - 1u;
        let ${t}h = htProbe(${t}row + ((${t}xLo + ${t}bit) & (CX - 1u)));
        if (${t}h < 0) { continue; }
        let ${t}hb = H_ht + 4u * u32(${t}h);
        let ${t}n = u32(hl(${t}hb + 1u));
        let ${t}i0 = u32(hl(${t}hb + 2u));
        for (var ${t}i = 0u; ${t}i < ${t}n; ${t}i++) {
          ${loadCell}
          ${aliveGuard}
          ${body}
          ${brk}
        }
        ${brk}
      }
      ${brk}
    }
    ${brk}
  }}`;
}
