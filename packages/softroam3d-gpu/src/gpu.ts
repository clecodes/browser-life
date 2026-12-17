/**
 * Soft Roam 3D on WebGPU: the compute twin of `Roam3dWorld` (packages/softroam3d-ref/src/kernel.ts), bit for bit.
 *
 * State lives in a small set of storage buffers: every cell field in one field-major i32 buffer (`C[field * cap + slot]`,
 * in CELL_FIELDS order), floor food (`FL`, `floorCount` u32), water food (`WA`, `fieldCount` u32), split scent ping-pong
 * buffers (`SN0` and `SN1`, each `fieldCount` u32, with `SN0` holding the active field between steps), a stage-aliased
 * i32 scratch buffer (`S`), a dedicated spatial-hash buffer (`H`, bound read-only on all consumer passes for L1 RO
 * caching), the render cell buffer (`RD`, bound at `@group(1) @binding(0)` only on `pack`), and two tiny
 * indirect-argument buffers (`IND_A`, `IND_B`, bound at `@group(1) @binding(0)` on indirect producers). Founding stays
 * on the host: `upload` loads a founded CPU state, and `readback` returns arrays in exact CPU layout.
 */

import {
  CELL_FIELDS, checkRoam3dState, R3_RENDER_STRIDE, roam3dDigest, roam3dDims, roam3dParams, roam3dParamsKey,
  type Roam3dCells, type Roam3dConfig, type Roam3dDims, type Roam3dFields, type Roam3dParams, type Roam3dRenderSource,
  type Roam3dWorld,
} from '@bl/softroam3d-ref';
import { buildPasses, passShape, passSource, SV_ROUNDS_DIE, SV_ROUNDS_LABEL, type PassDef } from './passes.ts';
import {
  hashLayout, IND, IND_BYTES, IND_WORDS_PER_SLOT, packParams, PARAMS_BYTES, SC, scratchLayout,
  type HashLayout, type ScratchLayout,
  refuseCpuOnly,
} from './wgsl.ts';

/** A state read back from the device, in the CPU twin's layout. */
export interface Roam3dGpuState {
  step: number;
  nextCid: number;
  reservoir: number;
  cells: Roam3dCells;
  fields: Roam3dFields;
}

/** Fast GPU census result (computed by device reduction, reading back 32 bytes). */
export interface Roam3dGpuCensus {
  step: number;
  cells: number;
  bodies: number;
  largestBody: number;
  offFloor: number;
  offFloorShare: number;
  residual: number;
}

/** Minimum WebGPU device limits and total VRAM bytes required by `Roam3dGpu` for a geometry. */
export interface Roam3dGpuNeeds {
  maxStorageBufferBindingSize: number;
  maxBufferSize: number;
  maxStorageBuffersPerShaderStage: number;
  maxComputeWorkgroupsPerDimension: number;
  maxComputeWorkgroupStorageSize: number;
  maxComputeInvocationsPerWorkgroup: number;
  totalBytes: number;
}

/** Per-stage or per-pass GPU timestamp profiling breakdown. */
export interface Roam3dGpuProfileEntry {
  name: string;
  totalMs: number;
  msPerStep: number;
  count: number;
  share: number;
}

export interface Roam3dGpuProfile {
  steps: number;
  granularity: 'stage' | 'pass';
  totalMs: number;
  msPerStep: number;
  entries: Roam3dGpuProfileEntry[];
}

/** The stages of one step, in the CPU twin's order (`stepOnce`). Each maps onto the CPU method of the same name. */
export type Roam3dStage =
  | 'labelBodies' | 'bodyStats' | 'commands' | `mechanicsSubstep${number}` | 'buildHash' | 'eatWater' | 'eatFloor'
  | 'upkeep' | 'touch' | 'flow' | 'die' | 'divide' | 'snow' | 'fieldsStep' | 'tick';

const U_SLOT = 256;
const U_SLOTS = 64;
const align16 = (n: number): number => Math.max(16, (n + 15) & ~15);

interface BufferSizes {
  P: number;
  U: number;
  C: number;
  S: number;
  H: number;
  FL: number;
  WA: number;
  SN0: number;
  SN1: number;
  RD: number;
  IND_A: number;
  IND_B: number;
}

function bufferSizes(d: Roam3dDims, lay: ScratchLayout, hLay: HashLayout): BufferSizes {
  return {
    P: align16(PARAMS_BYTES),
    U: align16(U_SLOT * U_SLOTS),
    C: align16(CELL_FIELDS.length * d.cap * 4),
    S: align16(lay.words * 4),
    H: align16(hLay.words * 4),
    FL: align16(d.floorCount * 4),
    WA: align16(d.fieldCount * 4),
    SN0: align16(d.fieldCount * 4),
    SN1: align16(d.fieldCount * 4),
    RD: align16(d.cap * R3_RENDER_STRIDE * 4),
    IND_A: align16(IND_BYTES),
    IND_B: align16(IND_BYTES),
  };
}

/** Default WebGPU spec limits (used to decide when `requestRoam3dDevice` needs elevated `requiredLimits`). */
const WEBGPU_DEFAULT_LIMITS = {
  maxStorageBufferBindingSize: 128 * 1024 * 1024,
  maxBufferSize: 256 * 1024 * 1024,
  maxStorageBuffersPerShaderStage: 8,
  maxComputeWorkgroupsPerDimension: 65535,
  maxComputeWorkgroupStorageSize: 16384,
  maxComputeInvocationsPerWorkgroup: 256,
} as const;

/** Exact WebGPU limits and total buffer bytes required to run `Roam3dGpu` at `dims`. */
export function roam3dGpuNeeds(dims: Roam3dDims): Roam3dGpuNeeds {
  const lay = scratchLayout(dims);
  const hLay = hashLayout(dims);
  const sz = bufferSizes(dims, lay, hLay);
  const storageSizes = [sz.C, sz.S, sz.H, sz.FL, sz.WA, sz.SN0, sz.SN1, sz.RD, sz.IND_A, sz.IND_B];
  const allSizes = [sz.P, sz.U, ...storageSizes];
  const defs = buildPasses();
  let maxGroups = 1;
  let maxWgStorage = 0;
  let maxInvoc = 1;
  for (const p of defs) {
    const sh = passShape(p.size, dims);
    for (const g of sh.groups) if (g > maxGroups) maxGroups = g;
    const inv = sh.workgroupSize[0] * sh.workgroupSize[1] * sh.workgroupSize[2];
    if (inv > maxInvoc) maxInvoc = inv;
    if ((p.wgStorageBytes ?? 0) > maxWgStorage) maxWgStorage = p.wgStorageBytes!;
  }
  return {
    maxStorageBufferBindingSize: Math.max(...storageSizes),
    maxBufferSize: Math.max(...allSizes),
    maxStorageBuffersPerShaderStage: 8,
    maxComputeWorkgroupsPerDimension: maxGroups,
    maxComputeWorkgroupStorageSize: maxWgStorage,
    maxComputeInvocationsPerWorkgroup: maxInvoc,
    totalBytes: allSizes.reduce((a, b) => a + b, 0),
  };
}

const LIMIT_KEYS = [
  'maxStorageBufferBindingSize',
  'maxBufferSize',
  'maxStorageBuffersPerShaderStage',
  'maxComputeWorkgroupsPerDimension',
  'maxComputeWorkgroupStorageSize',
  'maxComputeInvocationsPerWorkgroup',
] as const;

/**
 * Request a high-performance WebGPU adapter and device sized for `dims` (when given). Elevates `requiredLimits` clamped
 * to `adapter.limits` only when `dims` exceeds WebGPU defaults, optionally enables `timestamp-query` when requested and
 * supported, and falls back to bare `requestDevice()` when defaults suffice and no feature is needed.
 */
export async function requestRoam3dDevice(
  gpu: GPU,
  dims?: Roam3dDims,
  opts?: { timestampQuery?: boolean },
): Promise<{ adapter: GPUAdapter; device: GPUDevice }> {
  const adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) throw new Error('requestRoam3dDevice: no WebGPU adapter available');
  const requiredLimits: Record<string, number> = {};
  if (dims) {
    const needs = roam3dGpuNeeds(dims);
    const lim = adapter.limits as unknown as Record<string, number>;
    for (const k of LIMIT_KEYS) {
      const avail = lim[k];
      if (typeof avail === 'number' && avail < needs[k]) {
        throw new Error(
          `requestRoam3dDevice: adapter ${k} (${avail}) cannot satisfy ${dims.size}x${dims.size}x${dims.height} cap ${dims.cap} fieldTiles ${dims.fieldTiles} (needs ${needs[k]})`,
        );
      }
      if (needs[k] > WEBGPU_DEFAULT_LIMITS[k]) {
        requiredLimits[k] = typeof avail === 'number' ? Math.min(needs[k], avail) : needs[k];
      }
    }
  }
  const wantTs = opts?.timestampQuery === true && Boolean(adapter.features?.has('timestamp-query'));
  const hasLimits = Object.keys(requiredLimits).length > 0;
  let device: GPUDevice;
  if (!hasLimits && !wantTs) {
    device = await adapter.requestDevice();
  } else {
    const desc: GPUDeviceDescriptor = {};
    if (wantTs) desc.requiredFeatures = ['timestamp-query'];
    if (hasLimits) desc.requiredLimits = requiredLimits;
    device = await adapter.requestDevice(desc);
  }
  return { adapter, device };
}

/** The stage list of one step for these params. */
export function roam3dStages(p: Readonly<Roam3dParams>): Roam3dStage[] {
  const out: Roam3dStage[] = ['labelBodies', 'bodyStats', 'commands'];
  for (let s = 0; s < p.substeps; s++) out.push(`mechanicsSubstep${s}`);
  out.push('buildHash', 'eatWater', 'eatFloor', 'upkeep');
  if (p.drain > 0) out.push('touch');
  out.push('flow', 'die', 'divide', 'snow', 'fieldsStep', 'tick');
  return out;
}

/** One dispatch of a stage: pass name, uniform slot key, and optional indirect read/write buffer tags. */
export interface StageOp {
  pass: string;
  slot: string;
  indRead?: 'A' | 'B';
  indSlot?: number;
  indWrite?: 'A' | 'B';
}

/**
 * The dispatches of every stage, and the per-dispatch uniforms they use, for these params: a pure function (the vitest
 * checks every pass it names exists, that indirect reads never collide with indirect writes, and that uniforms fit).
 */
export function roam3dStageOps(
  P: Readonly<Roam3dParams>,
  d: Roam3dDims,
  _lay: ScratchLayout,
): { ops: Map<Roam3dStage, StageOp[]>; slots: Map<string, [number, number, number, number]> } {
  const slots = new Map<string, [number, number, number, number]>();
  const slot = (key: string, a = 0, b = 0, c = 0, dd = 0): string => {
    if (!slots.has(key)) slots.set(key, [a, b, c, dd]);
    return key;
  };
  const ops = new Map<Roam3dStage, StageOp[]>();
  const z = slot('zero');
  const op = (pass: string, s = z, extra: Omit<StageOp, 'pass' | 'slot'> = {}): StageOp => ({ pass, slot: s, ...extra });

  const hash = (mech: boolean): StageOp[] => [
    op('hashClearDirty', z, { indRead: 'A', indSlot: IND.HASH_CLEAR }),
    op('hashInsertCount'),
    op('hashScan1'),
    op('hashScan2', z, { indWrite: 'A' }),
    op(mech ? 'hashScatterMech' : 'hashScatter'),
  ];

  const svLoop = (rounds: number, s: string): StageOp[] => {
    const out: StageOp[] = [];
    for (let r = 0; r < rounds; r++) {
      const rBuf: 'A' | 'B' = (r & 1) === 0 ? 'A' : 'B';
      const wBuf: 'A' | 'B' = (r & 1) === 0 ? 'B' : 'A';
      out.push(op('svHook', s, { indRead: rBuf, indSlot: IND.SV_HOOK }));
      if (r + 1 < rounds) out.push(op('svCheck', s, { indWrite: wBuf }));
    }
    out.push(
      op('labMin', s, { indRead: 'A', indSlot: IND.SV_FIN }),
      op('labRootOf', s, { indRead: 'A', indSlot: IND.SV_FIN }),
      op('labSet', s, { indRead: 'A', indSlot: IND.SV_FIN }),
    );
    return out;
  };

  ops.set('labelBodies', [op('labInit', z, { indWrite: 'A' }), ...svLoop(SV_ROUNDS_LABEL, z)]);
  ops.set('bodyStats', [op('bodyClear'), op('bodySum'), op('bodyHome')]);

  const cmd: StageOp[] = [];
  if (P.sight > 0) {
    cmd.push(...hash(false), op('aimInit'), op('aimFind'), op('aimH'), op('aimTc'), op('aimSc'), op('aimSet'));
  }
  cmd.push(op('cmdBody'));
  if (P.steerOn !== 0 && P.thrustOn !== 0) cmd.push(op('cmdSteer'));
  cmd.push(op('cmdCell'), op('cmdShift'));
  ops.set('commands', cmd);

  for (let sub = 0; sub < P.substeps; sub++) {
    const s = slot(`sub${sub}`, sub);
    ops.set(`mechanicsSubstep${sub}`, [
      ...hash(true),
      op('mechForces', s, { indRead: 'A', indSlot: IND.LIVE }),
      op('mechUnits'),
      op('mechIntegrate'),
    ]);
  }
  ops.set('buildHash', hash(false));
  ops.set('eatWater', [op('eatClear'), op('eatAskW'), op('eatGotW'), op('eatRemW'), op('eatApplyW')]);
  ops.set('eatFloor', [op('eatClearFloor'), op('eatAskF'), op('eatGotF'), op('eatRemF'), op('eatApplyF')]);
  ops.set('upkeep', [op('upkeep', z, { indRead: 'A', indSlot: IND.LIVE })]);
  ops.set('touch', [op('touchSel'), op('touchTakers'), op('touchMove')]);
  ops.set('flow', [op('flowCount'), op('flowMove'), op('flowApply')]);

  const dirty = slot('dirty', 1);
  ops.set('die', [
    op('dieFlag'),
    op('dieBack'),
    op('dieApply'),
    op('dieLabelPrep', z, { indWrite: 'A' }),
    op('dieLabelFast', z, { indRead: 'A', indSlot: IND.DIE_FAST }),
    ...svLoop(SV_ROUNDS_DIE, dirty),
  ]);

  const div: StageOp[] = [
    op('divInit'),
    op('divFirst', z, { indRead: 'A', indSlot: IND.LIVE }),
    op('divFirstSet', z, { indRead: 'A', indSlot: IND.LIVE }),
    op('divCand', z, { indRead: 'A', indSlot: IND.LIVE }),
    op('divRivalPrep', z, { indWrite: 'B' }),
    op('divRival', z, { indRead: 'B', indSlot: IND.DIV_RIVAL }),
    op('divPrep', z, { indWrite: 'A' }),
    op('divFree1', z, { indRead: 'A', indSlot: IND.DIV_FREE }),
    op('divFree2', z, { indWrite: 'B' }),
    op('divFreeScatter', z, { indRead: 'B', indSlot: IND.DIV_FREE_SCAT }),
    op('divSortFast', z, { indRead: 'B', indSlot: IND.DIV_SORT_FAST }),
  ];
  for (const sh of [0, 8, 16, 24]) {
    const rs = slot(`radix${sh}`, sh);
    div.push(
      op('radixHist', rs, { indRead: 'B', indSlot: IND.DIV_RADIX_WG }),
      op('radixScan', rs, { indRead: 'B', indSlot: IND.DIV_RADIX_SCAN }),
      op('radixScatter', rs, { indRead: 'B', indSlot: IND.DIV_RADIX_WG }),
    );
  }
  div.push(
    op('divBirth', z, { indRead: 'B', indSlot: IND.DIV_PLACED }),
    op('braceReq', z, { indRead: 'B', indSlot: IND.BRACE_REQ }),
    op('bracePrep', z, { indWrite: 'A' }),
    op('braceGrant', z, { indRead: 'A', indSlot: IND.BRACE_GRANT }),
    op('braceWriteD', z, { indRead: 'A', indSlot: IND.BRACE_WRITED }),
  );
  ops.set('divide', div);

  ops.set('snow', [op('snow')]);

  const fields: StageOp[] = [op('sinkSettle')];
  if (P.scentIters === 1) {
    fields.push(op('scentPass1', slot('scent0', 0)), op('scentCopy'));
  } else if (P.scentIters >= 2) {
    let pairs = Math.floor(P.scentIters / 2);
    let singles = P.scentIters & 1;
    // Keep total ping-pong passes even so the final field lands directly in SN0 with no scentCopy.
    if (((pairs + singles) & 1) === 1) {
      pairs -= 1;
      singles += 2;
    }
    const sc = [slot('scent0', 0), slot('scent1', 1)];
    let k = 0;
    for (let i = 0; i < pairs; i++) fields.push(op('scentPass2', sc[k++ & 1]));
    for (let i = 0; i < singles; i++) fields.push(op('scentPass1', sc[k++ & 1]));
  }
  ops.set('fieldsStep', fields);

  ops.set('tick', [op('tick')]);
  void d;
  return { ops, slots };
}


/** Compiled dispatch record. */
interface Op {
  pass: string;
  slot: number;
  indRead?: 'A' | 'B';
  indOffset: number;
  g1?: 'A' | 'B' | 'RD';
}

interface CompiledPass {
  def: PassDef;
  pipe: GPUComputePipeline;
  groups: readonly [number, number, number];
  hWrite: boolean;
}

export class Roam3dGpu {
  readonly device: GPUDevice;
  readonly cfg: Readonly<Roam3dConfig>;
  readonly params: Readonly<Roam3dParams>;
  readonly paramsKey: string;
  readonly dims: Roam3dDims;
  readonly layout: ScratchLayout;
  readonly hashLayout: HashLayout;
  readonly needs: Readonly<Roam3dGpuNeeds>;
  private readonly passes: Map<string, CompiledPass>;
  private readonly bufs: {
    P: GPUBuffer; U: GPUBuffer; C: GPUBuffer; S: GPUBuffer; H: GPUBuffer;
    FL: GPUBuffer; WA: GPUBuffer; SN0: GPUBuffer; SN1: GPUBuffer; RD: GPUBuffer;
    IND_A: GPUBuffer; IND_B: GPUBuffer;
  };
  private readonly group0R: GPUBindGroup;
  private readonly group0RW: GPUBindGroup;
  private readonly groupIndA: GPUBindGroup;
  private readonly groupIndB: GPUBindGroup;
  private readonly groupRD: GPUBindGroup;
  private readonly slots = new Map<string, number>();
  private readonly stageOps = new Map<Roam3dStage, Op[]>();
  private readonly packOp: Op;
  private readonly initScratchOp: Op;
  private readonly censusOps: Op[];
  readonly stages: Roam3dStage[];
  private loaded = false;
  private packed = false;
  private rootsValid = false;
  private uploadGen = 0;
  private destroyed = false;

  /** Threads a pass runs on (`passShape`). */
  static threads(p: PassDef, d: Roam3dDims): number {
    return passShape(p.size, d).threads;
  }

  /** Workgroup grid `(gx, gy, gz)` `create` dispatches a pass with (`passShape`). */
  static groups(p: PassDef, d: Roam3dDims): readonly [number, number, number] {
    return passShape(p.size, d).groups;
  }

  /** True when the device supports `timestamp-query` and `profileSteps()` can collect GPU timings. */
  get canProfile(): boolean {
    return Boolean(this.device.features?.has('timestamp-query'));
  }

  private constructor(
    device: GPUDevice,
    cfg: Roam3dConfig,
    bgl0R: GPUBindGroupLayout,
    bgl0RW: GPUBindGroupLayout,
    bgl1: GPUBindGroupLayout,
    pipes: Map<string, CompiledPass>,
  ) {
    this.device = device;
    this.cfg = Object.freeze({ ...cfg });
    this.params = Object.freeze(roam3dParams(cfg));
    refuseCpuOnly(this.params);
    this.paramsKey = roam3dParamsKey(this.params);
    const d = (this.dims = roam3dDims(cfg));
    this.layout = scratchLayout(d);
    this.hashLayout = hashLayout(d);
    this.needs = Object.freeze(roam3dGpuNeeds(d));
    this.passes = pipes;
    const sz = bufferSizes(d, this.layout, this.hashLayout);
    const usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST;
    const indUsage = GPUBufferUsage.STORAGE | GPUBufferUsage.INDIRECT | GPUBufferUsage.COPY_DST;
    const made: GPUBuffer[] = [];
    const buf = (label: string, size: number, u = usage): GPUBuffer => {
      const b = device.createBuffer({ label: `roam3d ${label}`, size, usage: u });
      made.push(b);
      return b;
    };
    try {
      this.bufs = {
        P: buf('params', sz.P, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST),
        U: buf('pass', sz.U, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST),
        C: buf('cells', sz.C),
        S: buf('scratch', sz.S),
        H: buf('hash', sz.H),
        FL: buf('floorFood', sz.FL),
        WA: buf('waterFood', sz.WA),
        SN0: buf('scent0', sz.SN0),
        SN1: buf('scent1', sz.SN1),
        RD: buf('render cells', sz.RD),
        IND_A: buf('indirect A', sz.IND_A, indUsage),
        IND_B: buf('indirect B', sz.IND_B, indUsage),
      };
      device.queue.writeBuffer(this.bufs.P, 0, packParams(this.params));
      const b = this.bufs;
      const g0Entries: GPUBindGroupEntry[] = [
        { binding: 0, resource: { buffer: b.P } },
        { binding: 1, resource: { buffer: b.U, size: 16 } },
        { binding: 2, resource: { buffer: b.C } },
        { binding: 3, resource: { buffer: b.S } },
        { binding: 4, resource: { buffer: b.H } },
        { binding: 5, resource: { buffer: b.FL } },
        { binding: 6, resource: { buffer: b.WA } },
        { binding: 7, resource: { buffer: b.SN0 } },
        { binding: 8, resource: { buffer: b.SN1 } },
      ];
      this.group0R = device.createBindGroup({ layout: bgl0R, entries: g0Entries });
      this.group0RW = device.createBindGroup({ layout: bgl0RW, entries: g0Entries });
      this.groupIndA = device.createBindGroup({
        layout: bgl1,
        entries: [{ binding: 0, resource: { buffer: b.IND_A } }],
      });
      this.groupIndB = device.createBindGroup({
        layout: bgl1,
        entries: [{ binding: 0, resource: { buffer: b.IND_B } }],
      });
      this.groupRD = device.createBindGroup({
        layout: bgl1,
        entries: [{ binding: 0, resource: { buffer: b.RD } }],
      });
      this.stages = roam3dStages(this.params);
      this.buildStageOps();
      const zeroSlot = this.slot('zero');
      this.packOp = { pass: 'pack', slot: zeroSlot, indOffset: 0, g1: 'RD' };
      this.initScratchOp = { pass: 'initScratch', slot: zeroSlot, indOffset: 0 };
      this.censusOps = ['censusClear', 'censusCells', 'censusBodies', 'censusFloor', 'censusWater'].map((pass) => ({
        pass,
        slot: zeroSlot,
        indOffset: 0,
      }));
    } catch (e) {
      for (const b of made) b.destroy();
      throw e;
    }
  }

  /**
   * Compile every pass for this config's geometry and allocate all buffers. Checks every required limit from
   * `roam3dGpuNeeds(dims)` against `device.limits` before allocating anything. Everything from layouts to buffers runs
   * inside one validation error scope that is popped on every path out after all pipeline compilations settle.
   */
  static async create(device: GPUDevice, config: Roam3dConfig): Promise<Roam3dGpu> {
    const cfg: Roam3dConfig = { ...config };
    refuseCpuOnly(roam3dParams(cfg));
    const d = roam3dDims(cfg);
    const lay = scratchLayout(d);
    const hLay = hashLayout(d);
    const needs = roam3dGpuNeeds(d);
    const lim = device.limits as unknown as Record<string, number>;
    if (lim.maxStorageBufferBindingSize < needs.maxStorageBufferBindingSize) {
      throw new Error(`Roam3dGpu: a ${needs.maxStorageBufferBindingSize}-byte storage buffer exceeds maxStorageBufferBindingSize ${lim.maxStorageBufferBindingSize}`);
    }
    if (typeof lim.maxBufferSize === 'number' && lim.maxBufferSize < needs.maxBufferSize) {
      throw new Error(`Roam3dGpu: a ${needs.maxBufferSize}-byte buffer exceeds maxBufferSize ${lim.maxBufferSize}`);
    }
    if (lim.maxStorageBuffersPerShaderStage < needs.maxStorageBuffersPerShaderStage) {
      throw new Error(`Roam3dGpu: needs ${needs.maxStorageBuffersPerShaderStage} storage buffers per shader stage, device has ${lim.maxStorageBuffersPerShaderStage}`);
    }
    if (typeof lim.maxComputeWorkgroupsPerDimension === 'number' && lim.maxComputeWorkgroupsPerDimension < needs.maxComputeWorkgroupsPerDimension) {
      throw new Error(`Roam3dGpu: needs ${needs.maxComputeWorkgroupsPerDimension} workgroups per dimension, device has ${lim.maxComputeWorkgroupsPerDimension}`);
    }
    if (typeof lim.maxComputeWorkgroupStorageSize === 'number' && lim.maxComputeWorkgroupStorageSize < needs.maxComputeWorkgroupStorageSize) {
      throw new Error(`Roam3dGpu: needs ${needs.maxComputeWorkgroupStorageSize} bytes workgroup storage, device has ${lim.maxComputeWorkgroupStorageSize}`);
    }
    if (typeof lim.maxComputeInvocationsPerWorkgroup === 'number' && lim.maxComputeInvocationsPerWorkgroup < needs.maxComputeInvocationsPerWorkgroup) {
      throw new Error(`Roam3dGpu: needs ${needs.maxComputeInvocationsPerWorkgroup} invocations per workgroup, device has ${lim.maxComputeInvocationsPerWorkgroup}`);
    }

    device.pushErrorScope('validation');
    let gpu: Roam3dGpu | null = null;
    let failed = false;
    let failure: unknown = null;
    const fail = (e: unknown): void => { if (!failed) { failed = true; failure = e; } };
    try {
      const storage = (binding: number): GPUBindGroupLayoutEntry => ({ binding, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } });
      const readOnly = (binding: number): GPUBindGroupLayoutEntry => ({ binding, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } });
      const bgl0R = device.createBindGroupLayout({
        label: 'roam3d layout 0 (H read)',
        entries: [
          { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
          { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 16 } },
          storage(2), storage(3), readOnly(4), storage(5), storage(6), storage(7), storage(8),
        ],
      });
      const bgl0RW = device.createBindGroupLayout({
        label: 'roam3d layout 0 (H rw)',
        entries: [
          { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
          { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 16 } },
          storage(2), storage(3), storage(4), storage(5), storage(6), storage(7), storage(8),
        ],
      });
      const bgl1 = device.createBindGroupLayout({
        label: 'roam3d layout 1 (IND/RD)',
        entries: [storage(0)],
      });
      const layout0R = device.createPipelineLayout({ bindGroupLayouts: [bgl0R] });
      const layout0RW = device.createPipelineLayout({ bindGroupLayouts: [bgl0RW] });
      const layout1R = device.createPipelineLayout({ bindGroupLayouts: [bgl0R, bgl1] });
      const layout1RW = device.createPipelineLayout({ bindGroupLayouts: [bgl0RW, bgl1] });
      const defs = buildPasses();
      const jobs = await Promise.allSettled(defs.map(async (p) => {
        const code = passSource(p, d, lay, hLay);
        const module = device.createShaderModule({ label: `roam3d ${p.name}`, code });
        const info = await module.getCompilationInfo?.();
        const errs = info?.messages.filter((m) => m.type === 'error') ?? [];
        if (errs.length > 0) {
          const lines = code.split('\n');
          const msg = errs.map((m) => `${m.lineNum}:${m.linePos} ${m.message}\n    ${lines[m.lineNum - 1] ?? ''}`).join('\n');
          throw new Error(`Roam3dGpu: pass ${p.name} does not compile:\n${msg}`);
        }
        const hWrite = p.opts.hashAccess === 'write' || p.opts.hashAccess === 'atomic';
        const hasG1 = Boolean(p.opts.indirectWrite || p.opts.renderWrite);
        const layout = hWrite ? (hasG1 ? layout1RW : layout0RW) : (hasG1 ? layout1R : layout0R);
        let pipe: GPUComputePipeline;
        try {
          pipe = await device.createComputePipelineAsync({ label: `roam3d ${p.name}`, layout, compute: { module, entryPoint: 'main' } });
        } catch (e) {
          throw new Error(`Roam3dGpu: pass ${p.name}: ${(e as Error).message}`);
        }
        return { def: p, pipe, groups: Roam3dGpu.groups(p, d), hWrite };
      }));
      const pipes = new Map<string, CompiledPass>();
      for (const j of jobs) {
        if (j.status === 'rejected') { fail(j.reason); break; }
        pipes.set(j.value.def.name, j.value);
      }
      if (!failed) gpu = new Roam3dGpu(device, cfg, bgl0R, bgl0RW, bgl1, pipes);
    } catch (e) {
      fail(e);
    }
    try {
      const err = await device.popErrorScope();
      if (err) fail(new Error(`Roam3dGpu: ${err.message}`));
    } catch (e) {
      fail(e);
    }
    if (failed) {
      gpu?.destroy();
      throw failure;
    }
    return gpu!;
  }

  // ------------------------------------------------------------------------------------------------ the op lists

  private slot(key: string): number {
    const s = this.slots.get(key);
    if (s === undefined) throw new Error(`Roam3dGpu: no uniform slot ${key}`);
    return s;
  }

  private buildStageOps(): void {
    const plan = roam3dStageOps(this.params, this.dims, this.layout);
    if (plan.slots.size > U_SLOTS) throw new Error('Roam3dGpu: out of uniform slots');
    let k = 0;
    for (const [key, v] of plan.slots) {
      this.slots.set(key, k);
      this.device.queue.writeBuffer(this.bufs.U, k * U_SLOT, new Uint32Array(v));
      k++;
    }
    for (const [st, ops] of plan.ops) {
      this.stageOps.set(st, ops.map((o): Op => {
        if (o.indRead && o.indRead === o.indWrite) {
          throw new Error(`Roam3dGpu: pass ${o.pass} reads and writes the same indirect buffer ${o.indRead}`);
        }
        return {
          pass: o.pass,
          slot: this.slot(o.slot),
          indRead: o.indRead,
          indOffset: (o.indSlot ?? 0) * IND_WORDS_PER_SLOT * 4,
          g1: o.indWrite,
        };
      }));
    }
  }

  /** Steady-state dispatches per step, by pass name (or including initial `labelBodies` when `includeInitialLabel` is true). */
  dispatchCounts(includeInitialLabel = false): Map<string, number> {
    const out = new Map<string, number>();
    for (const st of this.stages) {
      if (!includeInitialLabel && st === 'labelBodies') continue;
      for (const o of this.stageOps.get(st)!) out.set(o.pass, (out.get(o.pass) ?? 0) + 1);
    }
    return out;
  }

  /** Dispatches of the render pack that ends every submit of `step(n)` (not counted in `dispatchCounts`). */
  packDispatches(): number {
    return 1;
  }

  private encode(
    pass: GPUComputePassEncoder,
    ops: readonly Op[],
    state: { slot: number; g0: 'R' | 'RW' | null; g1: 'A' | 'B' | 'RD' | null } = { slot: -1, g0: null, g1: null },
  ): void {
    for (const op of ops) {
      const p = this.passes.get(op.pass);
      if (!p) throw new Error(`Roam3dGpu: no pass ${op.pass}`);
      pass.setPipeline(p.pipe);
      const wantG0: 'R' | 'RW' = p.hWrite ? 'RW' : 'R';
      if (op.slot !== state.slot || wantG0 !== state.g0) {
        if (wantG0 !== state.g0) state.g1 = null;
        pass.setBindGroup(0, wantG0 === 'RW' ? this.group0RW : this.group0R, [op.slot * U_SLOT]);
        state.slot = op.slot;
        state.g0 = wantG0;
      }
      if (op.g1 && state.g1 !== op.g1) {
        const bg1 = op.g1 === 'A' ? this.groupIndA : op.g1 === 'B' ? this.groupIndB : this.groupRD;
        pass.setBindGroup(1, bg1);
        state.g1 = op.g1;
      }
      if (op.indRead) {
        const buf = op.indRead === 'A' ? this.bufs.IND_A : this.bufs.IND_B;
        pass.dispatchWorkgroupsIndirect(buf, op.indOffset);
      } else {
        const [gx, gy, gz] = p.groups;
        if (gy === 1 && gz === 1) pass.dispatchWorkgroups(gx);
        else pass.dispatchWorkgroups(gx, gy, gz);
      }
    }
  }

  // ------------------------------------------------------------------------------------------------ state

  /**
   * Load a world's whole state (as founded and stepped on the CPU). Checked by `checkRoam3dState` before anything is
   * written. Initializes persistent scratch (`htKey`, bitmaps, `partnerHead`, flow accumulators, indirect args) and packs
   * the render buffer on the device.
   */
  upload(world: Roam3dWorld): void {
    if (world.paramsKey !== this.paramsKey) throw new Error('Roam3dGpu.upload: the world was made under other params');
    const d = this.dims;
    if (world.dims.cap !== d.cap || world.dims.size !== d.size || world.dims.height !== d.height || world.dims.fieldTiles !== d.fieldTiles) {
      throw new Error('Roam3dGpu.upload: geometry differs');
    }
    if (!Number.isSafeInteger(world.step) || world.step < 0 || world.step > 0xffffffff) {
      throw new Error(`Roam3dGpu.upload: step ${world.step} is not a u32`);
    }
    checkRoam3dState({
      size: world.dims.size,
      height: world.dims.height,
      cap: world.dims.cap,
      fieldTiles: d.fieldTiles === 2 ? undefined : d.fieldTiles,
      paramsKey: world.paramsKey,
      step: world.step,
      nextCid: world.nextCid,
      reservoir: world.reservoir,
      cells: world.cells,
      fields: world.fields,
    }, d, this.params, this.paramsKey, 'Roam3dGpu.upload');

    const q = this.device.queue;
    const cells = new Int32Array(CELL_FIELDS.length * d.cap);
    CELL_FIELDS.forEach((f, i) => cells.set(world.cells[f], i * d.cap));
    q.writeBuffer(this.bufs.C, 0, cells);
    q.writeBuffer(this.bufs.FL, 0, new Uint32Array(world.fields.floorFood));
    q.writeBuffer(this.bufs.WA, 0, new Uint32Array(world.fields.waterFood));
    q.writeBuffer(this.bufs.SN0, 0, new Uint32Array(world.fields.scent));
    const sc = new Int32Array(64);
    sc[SC.step] = world.step | 0;
    sc[SC.nextCid] = world.nextCid | 0;
    sc[SC.reservoir] = world.reservoir | 0;
    q.writeBuffer(this.bufs.S, 0, sc);
    // Initialize every indirect dispatch slot to (0, 1, 1).
    const indZero = new Uint32Array(IND_BYTES / 4);
    for (let s = 0; s < IND_BYTES / 16; s++) {
      indZero[s * 4] = 0;
      indZero[s * 4 + 1] = 1;
      indZero[s * 4 + 2] = 1;
    }
    q.writeBuffer(this.bufs.IND_A, 0, indZero);
    q.writeBuffer(this.bufs.IND_B, 0, indZero);

    const enc = this.device.createCommandEncoder({ label: 'roam3d upload init+pack' });
    const pass = enc.beginComputePass();
    this.encode(pass, [this.initScratchOp, this.packOp]);
    pass.end();
    q.submit([enc.finish()]);
    this.loaded = true;
    this.packed = true;
    this.rootsValid = false;
    this.uploadGen++;
  }

  /** Record and submit the render pack pass (queue order puts it after any write or step already queued). */
  private pack(): void {
    const enc = this.device.createCommandEncoder({ label: 'roam3d pack' });
    const pass = enc.beginComputePass();
    this.encode(pass, [this.packOp]);
    pass.end();
    this.device.queue.submit([enc.finish()]);
    this.packed = true;
  }

  /**
   * Run `n` whole steps (a safe integer >= 0), recording up to `perSubmit` steps (a safe integer >= 1) per command
   * buffer, each ending with the render pack; never reads back. Skips top-of-step `labelBodies` once roots are valid
   * (`rootsValid` becomes true after the first step's labelling and is preserved by `die` and `divide`).
   */
  step(n = 1, perSubmit = 16): void {
    if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) {
      throw new RangeError(`Roam3dGpu.step: the step count must be a whole number >= 0, not ${String(n)}`);
    }
    if (typeof perSubmit !== 'number' || !Number.isSafeInteger(perSubmit) || perSubmit < 1) {
      throw new RangeError(`Roam3dGpu.step: steps per submit must be a whole number >= 1, not ${String(perSubmit)}`);
    }
    if (!this.loaded) throw new Error('Roam3dGpu.step: nothing uploaded');
    if (n === 0) return;

    const fullOps: Op[] = [];
    const steadyOps: Op[] = [];
    for (const st of this.stages) {
      const ops = this.stageOps.get(st)!;
      fullOps.push(...ops);
      if (st !== 'labelBodies') steadyOps.push(...ops);
    }

    for (let done = 0; done < n;) {
      const k = Math.min(perSubmit, n - done);
      const enc = this.device.createCommandEncoder({ label: 'roam3d steps' });
      const pass = enc.beginComputePass();
      const state = { slot: -1, g0: null as 'R' | 'RW' | null, g1: null as 'A' | 'B' | 'RD' | null };
      // Roots count as valid only once the label work is submitted: a throw before submit must relabel next time.
      let rootsPlanned = this.rootsValid;
      for (let j = 0; j < k; j++) {
        if (!rootsPlanned) {
          this.encode(pass, fullOps, state);
          rootsPlanned = true;
        } else {
          this.encode(pass, steadyOps, state);
        }
      }
      this.encode(pass, [this.packOp], state);
      pass.end();
      this.device.queue.submit([enc.finish()]);
      this.rootsValid = rootsPlanned;
      done += k;
    }
    this.packed = true;
  }

  /** Run one stage (debugging and the per-stage golden). Always runs the stage verbatim. */
  runStage(st: Roam3dStage): void {
    const ops = this.stageOps.get(st);
    if (!ops) throw new Error(`Roam3dGpu: no stage ${st}`);
    const enc = this.device.createCommandEncoder({ label: `roam3d ${st}` });
    const pass = enc.beginComputePass();
    this.encode(pass, ops);
    pass.end();
    this.device.queue.submit([enc.finish()]);
    this.packed = false;
    this.rootsValid = st === 'labelBodies';
  }

  /**
   * Run `n` steps while measuring exact GPU compute time per stage or per pass via `ComputePassDescriptor.timestampWrites`.
   * Requires a device created with `'timestamp-query'` (`canProfile === true`).
   */
  async profileSteps(n = 1, granularity: 'stage' | 'pass' = 'stage'): Promise<Roam3dGpuProfile> {
    if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 1) {
      throw new RangeError(`Roam3dGpu.profileSteps: step count must be a whole number >= 1, not ${String(n)}`);
    }
    if (granularity !== 'stage' && granularity !== 'pass') {
      throw new RangeError(`Roam3dGpu.profileSteps: granularity must be 'stage' or 'pass', not ${String(granularity)}`);
    }
    if (!this.loaded) throw new Error('Roam3dGpu.profileSteps: nothing uploaded');
    if (!this.canProfile) throw new Error('Roam3dGpu.profileSteps: device does not have timestamp-query feature');

    const accMs = new Map<string, number>();
    const accCnt = new Map<string, number>();
    const MAX_QUERIES = 4096;
    const myUploadGen = this.uploadGen;

    // Build per-step spans and chunk into query sets of <= MAX_QUERIES timestamps (2 per span).
    let stepDone = 0;
    while (stepDone < n) {
      if (this.destroyed || this.uploadGen !== myUploadGen) {
        throw new Error('Roam3dGpu.profileSteps: aborted because the world was replaced or destroyed');
      }
      const spans: { label: string; ops: readonly Op[] }[] = [];
      let stepsInBatch = 0;
      // As in step(): roots become valid only once this batch's label work is submitted.
      let rootsPlanned = this.rootsValid;
      while (stepDone + stepsInBatch < n) {
        const nextSpans: { label: string; ops: readonly Op[] }[] = [];
        const includeLabel = !rootsPlanned;
        for (const st of this.stages) {
          if (!includeLabel && st === 'labelBodies') continue;
          const ops = this.stageOps.get(st)!;
          if (granularity === 'stage') {
            nextSpans.push({ label: st, ops });
          } else {
            for (const o of ops) nextSpans.push({ label: o.pass, ops: [o] });
          }
        }
        if (spans.length > 0 && (spans.length + nextSpans.length) * 2 > MAX_QUERIES) break;
        if (nextSpans.length * 2 > MAX_QUERIES) {
          throw new Error(`Roam3dGpu.profileSteps: single step needs ${nextSpans.length * 2} timestamp queries, exceeding ${MAX_QUERIES}`);
        }
        spans.push(...nextSpans);
        rootsPlanned = true;
        stepsInBatch++;
      }

      const qCount = spans.length * 2;
      const querySet = this.device.createQuerySet({ type: 'timestamp', count: qCount });
      const resolveBuf = this.device.createBuffer({
        label: 'roam3d profile resolve',
        size: qCount * 8,
        usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC,
      });
      const readBuf = this.device.createBuffer({
        label: 'roam3d profile read',
        size: qCount * 8,
        usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
      });
      try {
        const enc = this.device.createCommandEncoder({ label: 'roam3d profile' });
        for (let s = 0; s < spans.length; s++) {
          const pass = enc.beginComputePass({
            timestampWrites: {
              querySet,
              beginningOfPassWriteIndex: s * 2,
              endOfPassWriteIndex: s * 2 + 1,
            },
          });
          this.encode(pass, spans[s].ops);
          pass.end();
        }
        const batchPacked = stepDone + stepsInBatch === n;
        if (batchPacked) {
          const packPass = enc.beginComputePass();
          this.encode(packPass, [this.packOp]);
          packPass.end();
        }
        enc.resolveQuerySet(querySet, 0, qCount, resolveBuf, 0);
        enc.copyBufferToBuffer(resolveBuf, 0, readBuf, 0, qCount * 8);
        this.device.queue.submit([enc.finish()]);
        this.rootsValid = rootsPlanned;
        this.packed = batchPacked;
        await readBuf.mapAsync(GPUMapMode.READ);
        const ts = new BigInt64Array(readBuf.getMappedRange());
        for (let s = 0; s < spans.length; s++) {
          const dt = Number(ts[s * 2 + 1] - ts[s * 2]) / 1e6;
          const ms = dt > 0 ? dt : 0;
          const name = spans[s].label;
          accMs.set(name, (accMs.get(name) ?? 0) + ms);
          accCnt.set(name, (accCnt.get(name) ?? 0) + 1);
        }
        readBuf.unmap();
        if (this.destroyed || this.uploadGen !== myUploadGen) {
          throw new Error('Roam3dGpu.profileSteps: aborted because the world was replaced or destroyed');
        }
      } finally {
        readBuf.destroy();
        resolveBuf.destroy();
        querySet.destroy();
      }
      stepDone += stepsInBatch;
    }

    let totalMs = 0;
    for (const ms of accMs.values()) totalMs += ms;
    const entries: Roam3dGpuProfileEntry[] = [...accMs.entries()]
      .map(([name, ms]) => ({
        name,
        totalMs: ms,
        msPerStep: ms / n,
        count: accCnt.get(name) ?? 0,
        share: totalMs > 0 ? ms / totalMs : 0,
      }))
      .sort((a, b) => b.totalMs - a.totalMs);
    return { steps: n, granularity, totalMs, msPerStep: totalMs / n, entries };
  }

  /** The whole state, in the CPU layout. */
  async readback(): Promise<Roam3dGpuState> {
    const d = this.dims;
    const nC = CELL_FIELDS.length * d.cap * 4;
    const parts: [GPUBuffer, number, number][] = [
      [this.bufs.C, 0, nC],
      [this.bufs.FL, 0, d.floorCount * 4],
      [this.bufs.WA, 0, d.fieldCount * 4],
      [this.bufs.SN0, 0, d.fieldCount * 4],
      [this.bufs.S, 0, 64 * 4],
    ];
    const total = parts.reduce((a, [, , n]) => a + ((n + 255) & ~255), 0);
    const stage = this.device.createBuffer({ size: total, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    try {
      const enc = this.device.createCommandEncoder();
      const at: number[] = [];
      let o = 0;
      for (const [b, src, n] of parts) {
        enc.copyBufferToBuffer(b, src, stage, o, n);
        at.push(o);
        o += (n + 255) & ~255;
      }
      this.device.queue.submit([enc.finish()]);
      await stage.mapAsync(GPUMapMode.READ);
      const raw = stage.getMappedRange();
      const ci = new Int32Array(raw, at[0], nC / 4);
      const cells = {} as Record<string, Int32Array>;
      CELL_FIELDS.forEach((f, i) => { cells[f] = ci.slice(i * d.cap, (i + 1) * d.cap); });
      const fields: Roam3dFields = {
        floorFood: new Uint32Array(raw.slice(at[1], at[1] + d.floorCount * 4)),
        waterFood: new Uint32Array(raw.slice(at[2], at[2] + d.fieldCount * 4)),
        scent: new Uint32Array(raw.slice(at[3], at[3] + d.fieldCount * 4)),
      };
      const sc = new Int32Array(raw.slice(at[4], at[4] + 256));
      stage.unmap();
      return {
        step: sc[SC.step] >>> 0,
        nextCid: sc[SC.nextCid] >>> 0,
        reservoir: sc[SC.reservoir] >>> 0,
        cells: cells as Roam3dCells,
        fields,
      };
    } finally {
      stage.destroy();
    }
  }

  /** The state digest (as `Roam3dWorld.digest`), from a readback. */
  async digest(): Promise<string> {
    const s = await this.readback();
    return roam3dDigest({ step: s.step, nextCid: s.nextCid, reservoir: s.reservoir, extra: [] }, CELL_FIELDS, s.cells, s.fields);
  }

  /**
   * The buffers the renderer draws from, kept current by the pack pass that ends `upload` and every `step(n)` (n > 0);
   * after `runStage` it repacks here, on the device.
   */
  renderSource(): Roam3dRenderSource {
    if (!this.packed && this.loaded) this.pack();
    return { dims: this.dims, cells: this.bufs.RD, floorFood: this.bufs.FL, waterFood: this.bufs.WA };
  }

  /**
   * Fast GPU reduction returning step, live cells, bodies, largestBody, offFloor, offFloorShare, and matter residual.
   * Copies back only 32 bytes from `S[S_censusOut]` instead of reading back the full world state.
   */
  async census(): Promise<Roam3dGpuCensus> {
    const byteOffset = this.layout.off.censusOut * 4;
    const stage = this.device.createBuffer({ label: 'roam3d census read', size: 32, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    try {
      const enc = this.device.createCommandEncoder({ label: 'roam3d census' });
      const pass = enc.beginComputePass();
      this.encode(pass, this.censusOps);
      pass.end();
      enc.copyBufferToBuffer(this.bufs.S, byteOffset, stage, 0, 32);
      this.device.queue.submit([enc.finish()]);
      await stage.mapAsync(GPUMapMode.READ);
      const w = new Uint32Array(stage.getMappedRange().slice(0, 32));
      stage.unmap();
      const step = w[0] >>> 0;
      const cells = w[1] >>> 0;
      const bodies = w[2] >>> 0;
      const largestBody = w[3] >>> 0;
      const offFloor = w[4] >>> 0;
      const totalMatter = (w[5] >>> 0) + (w[6] >>> 0) * 0x100000000;
      return {
        step,
        cells,
        bodies,
        largestBody,
        offFloor,
        offFloorShare: cells > 0 ? offFloor / cells : 0,
        residual: this.params.matter - totalMatter,
      };
    } finally {
      stage.destroy();
    }
  }

  destroy(): void {
    this.destroyed = true;
    for (const b of Object.values(this.bufs)) b.destroy();
  }
}
