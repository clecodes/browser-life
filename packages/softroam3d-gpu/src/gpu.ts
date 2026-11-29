/**
 * Soft Roam 3D on WebGPU: the compute twin of `Roam3dWorld` (packages/softroam3d-ref/src/kernel.ts), bit for bit.
 *
 * State lives in a few storage buffers: every cell field in one field-major i32 buffer (`C[field * cap + slot]`, the
 * order of CELL_FIELDS), the floor and water food as u32 buffers, the scent as two u32 halves (half 0 holds the field
 * between steps), and one i32 scratch buffer holding the scalars (step, nextCid, reservoir), the spatial hash, the labels,
 * the per-body sums and the per-cell scratch of every stage. Founding stays on the host: `upload` loads a founded CPU
 * state, and `readback` returns arrays in exactly the CPU layout, so `roam3dDigest` over them equals `world.digest()`.
 *
 * A step is ~200 dispatches in one compute pass; `step(n)` records many steps per submit and never reads back.
 */

import {
  CELL_FIELDS, checkRoam3dState, R3_CC_ROUNDS, R3_RENDER_STRIDE, roam3dDigest, roam3dDims, roam3dParams, roam3dParamsKey,
  type Roam3dCells, type Roam3dConfig, type Roam3dDims, type Roam3dFields, type Roam3dParams, type Roam3dRenderSource,
  type Roam3dWorld,
} from '@bl/softroam3d-ref';
import { buildPasses, passShape, passSource, type PassDef } from './passes.ts';
import { packParams, PARAMS_BYTES, SC, scratchLayout, type ScratchLayout } from './wgsl.ts';

/** A state read back from the device, in the CPU twin's layout. */
export interface Roam3dGpuState {
  step: number;
  nextCid: number;
  reservoir: number;
  cells: Roam3dCells;
  fields: Roam3dFields;
}

export interface Roam3dGpuCensus {
  step: number;
  cells: number;
  bodies: number;
  offFloor: number;
  offFloorShare: number;
  residual: number;
}

/** The stages of one step, in the CPU twin's order (`stepOnce`). Each maps onto the CPU method of the same name. */
export type Roam3dStage =
  | 'labelBodies' | 'bodyStats' | 'commands' | `mechanicsSubstep${number}` | 'buildHash' | 'eatWater' | 'eatFloor'
  | 'upkeep' | 'touch' | 'flow' | 'die' | 'divide' | 'snow' | 'fieldsStep' | 'tick';

/** The stage list of one step for these params. */
export function roam3dStages(p: Readonly<Roam3dParams>): Roam3dStage[] {
  const out: Roam3dStage[] = ['labelBodies', 'bodyStats', 'commands'];
  for (let s = 0; s < p.substeps; s++) out.push(`mechanicsSubstep${s}`);
  out.push('buildHash', 'eatWater', 'eatFloor', 'upkeep');
  if (p.drain > 0) out.push('touch');
  out.push('flow', 'die', 'divide', 'snow', 'fieldsStep', 'tick');
  return out;
}

/** One dispatch of a stage: a pass and the key of its per-dispatch uniform (`a, b, c, d`). */
export type StageOp = [pass: string, slot: string];

/**
 * The dispatches of every stage, and the per-dispatch uniforms they use, for these params: a pure function (the vitest
 * checks every pass it names exists). Uniforms: label rounds read U.a and write U.b; substeps read U.a = the substep;
 * scent passes read half U.a and write half U.b.
 */
export function roam3dStageOps(P: Readonly<Roam3dParams>, d: Roam3dDims, lay: ScratchLayout): { ops: Map<Roam3dStage, StageOp[]>; slots: Map<string, [number, number, number, number]> } {
  const slots = new Map<string, [number, number, number, number]>();
  const slot = (key: string, a = 0, b = 0): string => { if (!slots.has(key)) slots.set(key, [a, b, 0, 0]); return key; };
  const ops = new Map<Roam3dStage, StageOp[]>();
  const z = slot('zero');
  const sight = P.sight > 0;
  const hash = (): StageOp[] => {
    const o: StageOp[] = [['hashClear', z], ['hashCount', z], ['hashScan', z], ['hashScatter', z], ['hashRank', z]];
    if (sight) o.push(['superClear', z], ['superSet', z]);
    return o;
  };
  const labs = [lay.off.lab0, lay.off.lab1];
  const label = (): StageOp[] => {
    const o: StageOp[] = [['labInit', z]];
    for (let r = 0; r < R3_CC_ROUNDS; r++) {
      const s = slot(`lab${r & 1}`, labs[r & 1], labs[(r + 1) & 1]);
      o.push(['labCopy', s], ['labHook', s]);
    }
    const fin = slot('labFinal', labs[R3_CC_ROUNDS & 1]);
    o.push(['labMin', fin], ['labRootOf', fin], ['labSet', fin]);
    return o;
  };
  ops.set('labelBodies', label());
  ops.set('bodyStats', [['bodyClear', z], ['bodySum', z], ['bodyHome', z]]);
  const cmd: StageOp[] = [['aimInit', z]];
  if (sight) cmd.push(...hash(), ['aimFind', z], ['aimH', z], ['aimTc', z], ['aimSc', z], ['aimSet', z]);
  cmd.push(['cmdBody', z]);
  if (P.steerOn !== 0 && P.thrustOn !== 0) cmd.push(['cmdSteer', z]);
  cmd.push(['cmdCell', z], ['cmdShift', z]);
  ops.set('commands', cmd);
  for (let sub = 0; sub < P.substeps; sub++) {
    const s = slot(`sub${sub}`, sub);
    ops.set(`mechanicsSubstep${sub}`, [...hash(), ['mechClear', z], ['mechSprings', s], ['mechPairs', s], ['mechUnits', z], ['mechIntegrate', z]]);
  }
  ops.set('buildHash', hash());
  ops.set('eatWater', [['eatClear', z], ['eatAskW', z], ['eatGotW', z], ['eatRemW', z], ['eatApplyW', z]]);
  ops.set('eatFloor', [['eatAskF', z], ['eatGotF', z], ['eatRemF', z], ['eatApplyF', z]]);
  ops.set('upkeep', [['upkeep', z]]);
  ops.set('touch', [['touchSel', z], ['touchTakers', z], ['touchMove', z]]);
  ops.set('flow', [['flowSnap', z], ['flowCount', z], ['flowMove', z], ['flowApply', z]]);
  ops.set('die', [['dieFlag', z], ['dieBack', z], ['dieSurvive', z], ['dieKill', z], ...label(), ['dieMode', z]]);
  ops.set('divide', [
    ['divInit', z], ['divFirst', z], ['divFirstSet', z], ['divCand', z], ['divRival', z], ['divFree', z], ['divRank', z],
    ['divPlace', z], ['divBirth', z], ['braceReq', z], ['braceGrant', z], ['braceWrite', z], ['divEnd', z],
  ]);
  ops.set('snow', [['snow', z]]);
  const nv = d.coarseCount;
  const fields: StageOp[] = [['sink', z], ['sinkApply', z], ['settle', z], ['scentSrc', z]];
  for (let it = 0; it < P.scentIters; it++) fields.push(['scentPass', slot(`scent${it & 1}`, (it & 1) * nv, ((it + 1) & 1) * nv)]);
  if (P.scentIters & 1) fields.push(['scentCopy', z]);
  ops.set('fieldsStep', fields);
  ops.set('tick', [['tick', z]]);
  ops.set('pack' as Roam3dStage, [['pack', z]]);
  return { ops, slots };
}

const U_SLOT = 256;

/** One dispatch: a pass and its per-dispatch uniform slot. */
type Op = [pass: string, slot: number];

export class Roam3dGpu {
  readonly device: GPUDevice;
  readonly cfg: Readonly<Roam3dConfig>;
  readonly params: Readonly<Roam3dParams>;
  readonly paramsKey: string;
  readonly dims: Roam3dDims;
  readonly layout: ScratchLayout;
  private readonly passes = new Map<string, { def: PassDef; pipe: GPUComputePipeline; groups: number }>();
  private readonly bufs: { P: GPUBuffer; U: GPUBuffer; C: GPUBuffer; S: GPUBuffer; FL: GPUBuffer; WA: GPUBuffer; SN: GPUBuffer; RD: GPUBuffer };
  private readonly group: GPUBindGroup;
  private readonly slots = new Map<string, number>();
  private readonly stageOps = new Map<Roam3dStage, Op[]>();
  readonly stages: Roam3dStage[];
  private loaded = false;
  private packed = false;

  /** Threads a pass runs on: its shader's bound (`passShape`, which `create` dispatches from too). */
  static threads(p: PassDef, d: Roam3dDims): number {
    return passShape(p.size, d).threads;
  }

  /** Workgroups `create` dispatches a pass with (`passShape`): the vitest checks groups x workgroup size covers threads. */
  static groups(p: PassDef, d: Roam3dDims): number {
    return passShape(p.size, d).groups;
  }

  private constructor(device: GPUDevice, cfg: Roam3dConfig, bgl: GPUBindGroupLayout, pipes: Map<string, { def: PassDef; pipe: GPUComputePipeline; groups: number }>) {
    this.device = device;
    this.cfg = Object.freeze({ ...cfg });
    this.params = Object.freeze(roam3dParams(cfg));
    this.paramsKey = roam3dParamsKey(this.params);
    const d = (this.dims = roam3dDims(cfg));
    this.layout = scratchLayout(d);
    this.passes = pipes;
    const usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST;
    // Buffers are made one at a time and remembered, so a failure part way destroys every one already made.
    const made: GPUBuffer[] = [];
    const buf = (label: string, size: number, u = usage): GPUBuffer => {
      const b = device.createBuffer({ label: `roam3d ${label}`, size: Math.max(16, (size + 15) & ~15), usage: u });
      made.push(b);
      return b;
    };
    try {
      this.bufs = {
        P: buf('params', PARAMS_BYTES, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST),
        U: buf('pass', U_SLOT * 64, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST),
        C: buf('cells', CELL_FIELDS.length * d.cap * 4),
        S: buf('scratch', this.layout.words * 4),
        FL: buf('floorFood', d.floorCount * 4),
        WA: buf('waterFood', d.coarseCount * 4),
        SN: buf('scent', 2 * d.coarseCount * 4),
        RD: buf('render cells', d.cap * R3_RENDER_STRIDE * 4),
      };
      device.queue.writeBuffer(this.bufs.P, 0, packParams(this.params));
      const b = this.bufs;
      this.group = device.createBindGroup({
        layout: bgl,
        entries: [
          { binding: 0, resource: { buffer: b.P } },
          { binding: 1, resource: { buffer: b.U, size: 16 } },
          { binding: 2, resource: { buffer: b.C } },
          { binding: 3, resource: { buffer: b.S } },
          { binding: 4, resource: { buffer: b.FL } },
          { binding: 5, resource: { buffer: b.WA } },
          { binding: 6, resource: { buffer: b.SN } },
          { binding: 7, resource: { buffer: b.RD } },
        ],
      });
      this.stages = roam3dStages(this.params);
      this.buildStageOps();
    } catch (e) {
      for (const b of made) b.destroy();
      throw e;
    }
  }

  /**
   * Compile every pass for this config's geometry and make the buffers. Needs nothing beyond the default limits (6
   * storage buffers a stage). Everything from the first layout to the last buffer runs inside one validation error scope,
   * and that scope is popped on every path out: every compilation job is waited for (`allSettled`) before it is, so a
   * rejected job cannot leave it open (finding `error-scope`, 2026-11-28: an abandoned scope swallowed every later
   * validation error on the device, the renderer's included). On any failure whatever was made is destroyed and the
   * first failure, in pass order, is thrown; a validation error the scope caught is thrown as one. The config is copied
   * once, before it is validated, and that copy is what the pipelines are compiled for and the instance is built from: a
   * caller changing its own object while compilation is pending cannot split the two.
   */
  static async create(device: GPUDevice, config: Roam3dConfig): Promise<Roam3dGpu> {
    const cfg: Roam3dConfig = { ...config };
    roam3dParams(cfg);
    const d = roam3dDims(cfg);
    const lay = scratchLayout(d);
    const lim = device.limits;
    const most = Math.max(lay.words * 4, CELL_FIELDS.length * d.cap * 4);
    if (most > lim.maxStorageBufferBindingSize) throw new Error(`Roam3dGpu: a ${most}-byte buffer exceeds maxStorageBufferBindingSize ${lim.maxStorageBufferBindingSize}`);
    if (lim.maxStorageBuffersPerShaderStage < 6) throw new Error('Roam3dGpu: needs 6 storage buffers per shader stage');
    device.pushErrorScope('validation');
    let gpu: Roam3dGpu | null = null;
    let failed = false;
    let failure: unknown = null;
    const fail = (e: unknown): void => { if (!failed) { failed = true; failure = e; } };
    try {
      const storage = (binding: number): GPUBindGroupLayoutEntry => ({ binding, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } });
      const bgl = device.createBindGroupLayout({
        label: 'roam3d layout',
        entries: [
          { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
          { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 16 } },
          storage(2), storage(3), storage(4), storage(5), storage(6), storage(7),
        ],
      });
      const layout = device.createPipelineLayout({ bindGroupLayouts: [bgl] });
      const defs = buildPasses();
      const jobs = await Promise.allSettled(defs.map(async (p) => {
        const code = passSource(p, d, lay);
        const module = device.createShaderModule({ label: `roam3d ${p.name}`, code });
        const info = await module.getCompilationInfo?.();
        const errs = info?.messages.filter((m) => m.type === 'error') ?? [];
        if (errs.length > 0) {
          const lines = code.split('\n');
          const msg = errs.map((m) => `${m.lineNum}:${m.linePos} ${m.message}\n    ${lines[m.lineNum - 1] ?? ''}`).join('\n');
          throw new Error(`Roam3dGpu: pass ${p.name} does not compile:\n${msg}`);
        }
        let pipe: GPUComputePipeline;
        try {
          pipe = await device.createComputePipelineAsync({ label: `roam3d ${p.name}`, layout, compute: { module, entryPoint: 'main' } });
        } catch (e) {
          throw new Error(`Roam3dGpu: pass ${p.name}: ${(e as Error).message}`);
        }
        return { def: p, pipe, groups: Roam3dGpu.groups(p, d) };
      }));
      const pipes = new Map<string, { def: PassDef; pipe: GPUComputePipeline; groups: number }>();
      for (const j of jobs) {
        if (j.status === 'rejected') { fail(j.reason); break; }
        pipes.set(j.value.def.name, j.value);
      }
      if (!failed) gpu = new Roam3dGpu(device, cfg, bgl, pipes);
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
    if (plan.slots.size > 64) throw new Error('Roam3dGpu: out of uniform slots');
    let k = 0;
    for (const [key, v] of plan.slots) {
      this.slots.set(key, k);
      this.device.queue.writeBuffer(this.bufs.U, k * U_SLOT, new Uint32Array(v));
      k++;
    }
    for (const [st, ops] of plan.ops) this.stageOps.set(st, ops.map(([p, key]) => [p, this.slot(key)] as Op));
  }

  /** Dispatches per step, by pass name (for the bench). */
  dispatchCounts(): Map<string, number> {
    const out = new Map<string, number>();
    for (const st of this.stages) for (const [p] of this.stageOps.get(st)!) out.set(p, (out.get(p) ?? 0) + 1);
    return out;
  }

  /** Dispatches of the render pack that ends every submit of `step(n)` (not counted in `dispatchCounts`). */
  packDispatches(): number {
    return this.stageOps.get('pack' as Roam3dStage)!.length;
  }

  private encode(pass: GPUComputePassEncoder, ops: readonly Op[]): void {
    let last = -1;
    for (const [name, slot] of ops) {
      const p = this.passes.get(name);
      if (!p) throw new Error(`Roam3dGpu: no pass ${name}`);
      pass.setPipeline(p.pipe);
      if (slot !== last) { pass.setBindGroup(0, this.group, [slot * U_SLOT]); last = slot; }
      pass.dispatchWorkgroups(p.groups);
    }
  }

  // ------------------------------------------------------------------------------------------------ state

  /**
   * Load a world's whole state (as founded and stepped on the CPU). The world must have this twin's params, and its state
   * must pass `checkRoam3dState` (the check `restore` runs): it is checked before anything is written, so a refused world
   * leaves the device state as it was. The render buffer is packed from the new state at once, on the device.
   */
  upload(world: Roam3dWorld): void {
    if (world.paramsKey !== this.paramsKey) throw new Error('Roam3dGpu.upload: the world was made under other params');
    const d = this.dims;
    if (world.dims.cap !== d.cap || world.dims.size !== d.size || world.dims.height !== d.height) throw new Error('Roam3dGpu.upload: geometry differs');
    // The kernel keeps a world's step a u32 (stepOnce wraps it, restore reduces it); one past that would be read
    // differently by the twins (the GPU holds it as 32 bits, the CPU's snow() tests it as a number).
    if (!Number.isSafeInteger(world.step) || world.step < 0 || world.step > 0xffffffff) throw new Error(`Roam3dGpu.upload: step ${world.step} is not a u32`);
    checkRoam3dState({
      size: world.dims.size, height: world.dims.height, cap: world.dims.cap, paramsKey: world.paramsKey,
      step: world.step, nextCid: world.nextCid, reservoir: world.reservoir, cells: world.cells, fields: world.fields,
    }, d, this.params, this.paramsKey, 'Roam3dGpu.upload');
    const q = this.device.queue;
    const cells = new Int32Array(CELL_FIELDS.length * d.cap);
    CELL_FIELDS.forEach((f, i) => cells.set(world.cells[f], i * d.cap));
    q.writeBuffer(this.bufs.C, 0, cells);
    q.writeBuffer(this.bufs.FL, 0, new Uint32Array(world.fields.floorFood));
    q.writeBuffer(this.bufs.WA, 0, new Uint32Array(world.fields.waterFood));
    q.writeBuffer(this.bufs.SN, 0, new Uint32Array(world.fields.scent));
    const sc = new Int32Array(64);
    sc[SC.step] = world.step | 0;
    sc[SC.nextCid] = world.nextCid | 0;
    sc[SC.reservoir] = world.reservoir | 0;
    q.writeBuffer(this.bufs.S, 0, sc);
    this.loaded = true;
    this.packed = false;
    this.pack();
  }

  /** Record and submit the render pack pass (queue order puts it after any write or step already queued). */
  private pack(): void {
    const enc = this.device.createCommandEncoder({ label: 'roam3d pack' });
    const pass = enc.beginComputePass();
    this.encode(pass, this.stageOps.get('pack' as Roam3dStage)!);
    pass.end();
    this.device.queue.submit([enc.finish()]);
    this.packed = true;
  }

  /**
   * Run `n` whole steps (a safe integer >= 0), recording up to `perSubmit` steps (a safe integer >= 1) per command
   * buffer, each ending with the render pack; never reads back. Throws RangeError on any other count; `step(0)` does
   * nothing at all.
   */
  step(n = 1, perSubmit = 16): void {
    if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) throw new RangeError(`Roam3dGpu.step: the step count must be a whole number >= 0, not ${String(n)}`);
    if (typeof perSubmit !== 'number' || !Number.isSafeInteger(perSubmit) || perSubmit < 1) throw new RangeError(`Roam3dGpu.step: steps per submit must be a whole number >= 1, not ${String(perSubmit)}`);
    if (!this.loaded) throw new Error('Roam3dGpu.step: nothing uploaded');
    if (n === 0) return;
    const ops: Op[] = [];
    for (const st of this.stages) ops.push(...this.stageOps.get(st)!);
    for (let done = 0; done < n;) {
      const k = Math.min(perSubmit, n - done);
      const enc = this.device.createCommandEncoder({ label: 'roam3d steps' });
      const pass = enc.beginComputePass();
      for (let j = 0; j < k; j++) this.encode(pass, ops);
      this.encode(pass, this.stageOps.get('pack' as Roam3dStage)!);
      pass.end();
      this.device.queue.submit([enc.finish()]);
      done += k;
    }
    this.packed = true;
  }

  /** Run one stage (debugging and the per-stage golden). */
  runStage(st: Roam3dStage): void {
    const ops = this.stageOps.get(st);
    if (!ops) throw new Error(`Roam3dGpu: no stage ${st}`);
    const enc = this.device.createCommandEncoder({ label: `roam3d ${st}` });
    const pass = enc.beginComputePass();
    this.encode(pass, ops);
    pass.end();
    this.device.queue.submit([enc.finish()]);
    this.packed = false;
  }

  /** The whole state, in the CPU layout. */
  async readback(): Promise<Roam3dGpuState> {
    const d = this.dims;
    const nC = CELL_FIELDS.length * d.cap * 4;
    const parts: [GPUBuffer, number, number][] = [
      [this.bufs.C, 0, nC],
      [this.bufs.FL, 0, d.floorCount * 4],
      [this.bufs.WA, 0, d.coarseCount * 4],
      [this.bufs.SN, 0, d.coarseCount * 4],
      [this.bufs.S, 0, 64 * 4],
    ];
    const total = parts.reduce((a, [, , n]) => a + ((n + 255) & ~255), 0);
    const stage = this.device.createBuffer({ size: total, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    // The staging buffer is this call's own: it is destroyed on every path out (a rejected map or a failed decode too),
    // and the arrays returned are copies, so nothing returned refers to it.
    try {
      const enc = this.device.createCommandEncoder();
      const at: number[] = [];
      let o = 0;
      for (const [b, src, n] of parts) { enc.copyBufferToBuffer(b, src, stage, o, n); at.push(o); o += (n + 255) & ~255; }
      this.device.queue.submit([enc.finish()]);
      await stage.mapAsync(GPUMapMode.READ);
      const raw = stage.getMappedRange();
      // A view of the mapped cells (no copy of the whole region); each field below is its own copy, made before unmap.
      const ci = new Int32Array(raw, at[0], nC / 4);
      const cells = {} as Record<string, Int32Array>;
      CELL_FIELDS.forEach((f, i) => { cells[f] = ci.slice(i * d.cap, (i + 1) * d.cap); });
      const fields: Roam3dFields = {
        floorFood: new Uint32Array(raw.slice(at[1], at[1] + d.floorCount * 4)),
        waterFood: new Uint32Array(raw.slice(at[2], at[2] + d.coarseCount * 4)),
        scent: new Uint32Array(raw.slice(at[3], at[3] + d.coarseCount * 4)),
      };
      const sc = new Int32Array(raw.slice(at[4], at[4] + 256));
      stage.unmap();
      return { step: sc[SC.step] >>> 0, nextCid: sc[SC.nextCid] >>> 0, reservoir: sc[SC.reservoir] >>> 0, cells: cells as Roam3dCells, fields };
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

  /** Live cells, bodies, the share above two tiles and the matter residual (from a readback). */
  async census(): Promise<Roam3dGpuCensus> {
    const s = await this.readback();
    const c = s.cells;
    let cells = 0, off = 0, sum = s.reservoir;
    const roots = new Set<number>();
    for (let i = 0; i < this.dims.cap; i++) {
      if (!c.alive[i]) continue;
      cells++;
      if (c.y[i] > 2048) off++;
      sum += c.store[i] >>> 0;
      roots.add(c.root[i]);
    }
    for (const v of s.fields.floorFood) sum += v;
    for (const v of s.fields.waterFood) sum += v;
    return { step: s.step, cells, bodies: roots.size, offFloor: off, offFloorShare: cells > 0 ? off / cells : 0, residual: this.params.matter - sum };
  }

  destroy(): void {
    for (const b of Object.values(this.bufs)) b.destroy();
  }
}
