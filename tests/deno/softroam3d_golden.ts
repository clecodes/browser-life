// Soft Roam 3D: the WebGPU twin (packages/softroam3d-gpu) against the CPU reference (packages/softroam3d-ref), bit for bit.
//
//   deno run -A --no-lock tests/deno/softroam3d_golden.ts [name-substring ...] [--per-stage] [--helpers-only]
//
// Each case founds (or builds) a world on the CPU, uploads it to the GPU, then steps both together and compares the full
// state digest after EVERY step (and after every stage with --per-stage). On the first mismatch it reruns that step from
// the CPU's pre-step state stage by stage, prints the first stage and the first differing field and slot (or voxel) with
// both values, and exits 1. The pinned digests of packages/softroam3d-ref/test/pins.test.ts are asserted too.
//
// Labels are checked apart from the labelling both twins share (R3_CC_ROUNDS bounded rounds): the CPU's ccUnconverged
// must stay 0, and after every step the GPU's roots must pass roam3dLabelFault (an independent union-find: every live
// mother link and brace joins equal roots, and every root is the slot of the lowest cid of its body). Cases built as
// one connected body are also checked to have exactly one canonical root right after the first label stage on both
// twins, before any death can split them.
//
// Name filters pick cases by substring; a filter that matches no case is an error (exit 2), and no run that compared
// no step prints PASS. Needs a real GPU (native WebGPU).
import {
  CELL_FIELDS, coarseIndex, defaultRoam3dConfig, fieldIndex, foundRoam3d, foundRoam3dWorld, nearSq, packRenderCells,
  planEntry, r3WearThreshold, R3_CH, R3_CID_MAX, R3_D, R3_GENE_MAX, R3_PITCH_MAX, R3_PLANS, R3_RENDER_STRIDE, R3_SCENT_MAX, R3_SENSE,
  R3_TURN_MAX, R3_U, roam3dConfigForWorld, roam3dDigest, roam3dDims, roam3dLabelFault, roam3dPlan, roam3dRootCount,
  roamHash, Roam3dWorld, wrapDelta, type Roam3dCells, type Roam3dConfig, type Roam3dDims, type Roam3dFounder, type Roam3dSnapshot,
} from '@bl/softroam3d-ref';
import { helperSelfTest, requestRoam3dDevice, Roam3dGpu, type Roam3dGpuState, type Roam3dStage } from '@bl/softroam3d-gpu';

const args = Deno.args.filter((a) => !a.startsWith('--'));
const PER_STAGE = Deno.args.includes('--per-stage');
const HELPERS_ONLY = Deno.args.includes('--helpers-only');

// The device is requested after the cases are filtered (see "run" below), sized to the selected cases only, so an
// adapter that cannot hold cube512 can still run the smaller cases.
let device!: GPUDevice;

// ------------------------------------------------------------------------------------------------ comparison

function stateOf(w: Roam3dWorld): Roam3dGpuState {
  return { step: w.step >>> 0, nextCid: w.nextCid, reservoir: w.reservoir, cells: w.cells, fields: w.fields };
}

function digestOf(s: Roam3dGpuState): string {
  return roam3dDigest({ step: s.step, nextCid: s.nextCid, reservoir: s.reservoir, extra: [] }, CELL_FIELDS, s.cells, s.fields);
}

/** The first difference between two states, or null. */
function firstDiff(cpu: Roam3dGpuState, gpu: Roam3dGpuState, cap: number): string | null {
  for (const k of ['step', 'nextCid', 'reservoir'] as const) if (cpu[k] !== gpu[k]) return `${k}: cpu ${cpu[k]} gpu ${gpu[k]}`;
  for (const f of CELL_FIELDS) {
    const a = cpu.cells[f], b = gpu.cells[f];
    for (let s = 0; s < cap; s++) {
      if (a[s] !== b[s]) {
        return `cell field ${f} slot ${s}: cpu ${a[s]} gpu ${b[s]} (cpu cid ${cpu.cells.cid[s]} alive ${cpu.cells.alive[s]}, gpu cid ${gpu.cells.cid[s]})`;
      }
    }
  }
  for (const f of ['floorFood', 'waterFood', 'scent'] as const) {
    const a = cpu.fields[f], b = gpu.fields[f];
    for (let v = 0; v < a.length; v++) if (a[v] !== b[v]) return `${f}[${v}]: cpu ${a[v]} gpu ${b[v]}`;
  }
  return null;
}

/** The render buffer the GPU keeps, against packRenderCells of the CPU cells. */
async function renderDiff(gpu: Roam3dGpu, cpu: Roam3dWorld): Promise<string | null> {
  const src = gpu.renderSource();
  const n = cpu.dims.cap * R3_RENDER_STRIDE;
  const rb = device.createBuffer({ size: n * 4, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  const enc = device.createCommandEncoder();
  enc.copyBufferToBuffer(src.cells, 0, rb, 0, n * 4);
  device.queue.submit([enc.finish()]);
  await rb.mapAsync(GPUMapMode.READ);
  const got = new Int32Array(rb.getMappedRange().slice(0));
  rb.unmap();
  rb.destroy();
  const want = new Int32Array(n);
  packRenderCells(cpu.cells, cpu.dims.cap, want);
  for (let i = 0; i < n; i++) if (got[i] !== want[i]) return `render word ${i % R3_RENDER_STRIDE} of slot ${Math.floor(i / R3_RENDER_STRIDE)}: cpu ${want[i]} gpu ${got[i]}`;
  if (src.floorFood.size < cpu.fields.floorFood.byteLength || src.waterFood.size < cpu.fields.waterFood.byteLength) return 'render field buffers too small';
  return null;
}

/** Run one CPU stage, the way stepOnce does. */
function cpuStage(w: Roam3dWorld, st: Roam3dStage): void {
  if (st.startsWith('mechanicsSubstep')) { w.mechanicsSubstep(Number(st.slice('mechanicsSubstep'.length))); return; }
  switch (st) {
    case 'labelBodies': w.labelBodies(); return;
    case 'bodyStats': w.bodyStats(); return;
    case 'commands': w.commands(); return;
    case 'buildHash': w.buildHash(); return;
    case 'eatWater': w.eatWater(); return;
    case 'eatFloor': w.eatFloor(); return;
    case 'upkeep': w.upkeep(); return;
    case 'touch': w.touch(); return;
    case 'flow': w.flow(); return;
    case 'die': w.die(); return;
    case 'divide': w.divide(); return;
    case 'snow': w.snow(); return;
    case 'fieldsStep': w.fieldsStep(); return;
    case 'tick': w.step = (w.step + 1) >>> 0; return;
  }
  throw new Error(`no CPU stage ${st}`);
}

function restored(cfg: Roam3dConfig, snap: Roam3dSnapshot): Roam3dWorld {
  const w = new Roam3dWorld(cfg);
  w.restore(snap);
  return w;
}

/** The stage list must be stepOnce: checked on the CPU alone, once per case. */
function checkStageList(cfg: Roam3dConfig, snap: Roam3dSnapshot, stages: readonly Roam3dStage[], steps: number): void {
  const a = restored(cfg, snap), b = restored(cfg, snap);
  for (let t = 0; t < steps; t++) {
    a.stepOnce();
    for (const st of stages) cpuStage(b, st);
    if (a.digest() !== b.digest()) throw new Error(`the golden's stage list is not stepOnce (step ${t})`);
  }
}

/** Localize a mismatch: from the CPU's pre-step snapshot, stage by stage. Returns the report. */
async function localize(cfg: Roam3dConfig, gpu: Roam3dGpu, pre: Roam3dSnapshot): Promise<string> {
  const w = restored(cfg, pre);
  gpu.upload(w);
  const d0 = firstDiff(stateOf(w), await gpu.readback(), w.dims.cap);
  if (d0) return `the upload itself differs: ${d0}`;
  for (const st of gpu.stages) {
    cpuStage(w, st);
    gpu.runStage(st);
    const diff = firstDiff(stateOf(w), await gpu.readback(), w.dims.cap);
    if (diff) return `first diverging stage ${st}: ${diff}`;
  }
  return 'the step replayed stage by stage matched (the mismatch depends on state carried between steps)';
}

// ------------------------------------------------------------------------------------------------ cases

const small = (seed: number, extra: Partial<Roam3dConfig> = {}): Roam3dConfig =>
  ({ ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, startPatches: 6, seed, ...extra });
const still = { chase: 0, drive: 0, turn: 0, lift: 0 };
const HUNT: Partial<Roam3dConfig> = { kinds: true, drain: 4, sight: 5, shellBite: 0.5 };
const CTRL: Partial<Roam3dConfig> = { thrust: false, scentIters: 3, sink: 1, recycle: 0, patchRadius: 4, patchEvery: 5 };

/** Pins from packages/softroam3d-ref/test/pins.test.ts (CPU digests the GPU must also reach). */
const PINS_SMALL: Record<number, Record<number, string>> = {
  1: { 0: 'ca45015cfeb9808d', 100: 'de0d9e1c078da10b', 400: 'abcac8746640caa6' },
  2: { 0: '9062f66aebdc9922', 100: '5f1ada0bda1f6199', 400: '839baadc569994cc' },
};

interface Case {
  name: string;
  cfg: Roam3dConfig;
  make: () => Roam3dWorld;
  steps: number;
  pins?: Record<number, string>;
  /** Also run the whole case again as one batched `step(n)` and compare the end. */
  batched?: boolean;
  /** Called on the CPU world before each step and after the last; returns an error if the case missed its path. */
  watch?: () => { before(w: Roam3dWorld): void; done(w: Roam3dWorld): string | null };
  /** Built as one connected body: both twins must give it exactly one canonical root at the first label stage. */
  connected?: boolean;
  /** A CPU-only check of the watch itself, run before the case: returns an error if the watch accepts what it must refuse. */
  watchSelfCheck?: () => string | null;
}

function wrapWorld(): Roam3dWorld {
  const w = new Roam3dWorld(small(1, { startPatches: 0, size: 128, height: 32, cap: 256 }));
  const span = w.dims.spanXZ;
  const [m, d] = w.found([
    { ...still, x: 0, y: 8192, z: 0, plan: R3_PLANS.speck, family: 1 },
    { ...still, x: span / 2, y: 8192, z: 0, plan: R3_PLANS.speck, family: 1 },
    { ...still, x: span - 300, y: 4000, z: span - 300, plan: R3_PLANS.speck, family: 2 },
    { ...still, x: 300, y: 4000, z: 300, plan: R3_PLANS.speck, family: 3 },
    // A pair straddling the x seam at the same height, 400 apart.
    { ...still, x: span - 200, y: 12000, z: 30000, plan: R3_PLANS.speck, family: 4 },
    { ...still, x: 200, y: 12000, z: 30000, plan: R3_PLANS.speck, family: 5 },
  ]);
  w.cells.mother[d] = m;
  w.cells.y[d] = 8192 + 20 * 1024;
  w.cells.gx[d] = 1;
  return w;
}

function pileWorld(): Roam3dWorld {
  const w = new Roam3dWorld(small(2, { startPatches: 0 }));
  const fs: Roam3dFounder[] = [];
  for (let i = 0; i < 64; i++) fs.push({ x: (i % 8) * 1024, y: 2048 + (i >> 3) * 1024, z: 4096, chase: 0, drive: 100, turn: 0, lift: 0, plan: R3_PLANS.speck, family: 1 });
  const slots = w.found(fs);
  for (let i = 0; i < 64; i++) {
    const s = slots[i];
    const j = i % 32;
    w.cells.x[s] = 20480 + (j % 4) * 300;
    w.cells.y[s] = 6144 + ((j >> 2) % 4) * 300;
    w.cells.z[s] = 20480 + (j >> 4) * 300;
  }
  return w;
}

/** n one-cell founders joined into one chain by mother links, in a hashed slot order. */
function chainWorld(n: number, cap: number): Roam3dWorld {
  const w = new Roam3dWorld({ ...defaultRoam3dConfig(), cap, startPatches: 0, matter: 1_000_000 });
  const fs: Roam3dFounder[] = [];
  for (let i = 0; i < n; i++) fs.push({ ...still, x: (i % 128) * 1024, y: 4096, z: Math.floor(i / 128) * 2048, plan: R3_PLANS.line, family: 1, store: 60 });
  // Slot i is a permutation (multiplying by an odd number mod cap).
  const slots = w.found(fs, fs.map((_, i) => (i * 2654435761) % cap >>> 0));
  if (!slots.every((s) => s >= 0)) throw new Error('chain founding failed');
  for (let i = 1; i < n; i++) w.cells.mother[slots[i]] = slots[i - 1];
  return w;
}

/** A starving cell in a low slot and a ready release next to free water: the newborn takes the dead cell's slot. */
function reuseWorld(): Roam3dWorld {
  const w = new Roam3dWorld(small(4, { startPatches: 0, life: undefined }));
  const fs: Roam3dFounder[] = [];
  for (let i = 0; i < 12; i++) fs.push({ ...still, x: 3000 + i * 2500, y: 6000, z: 5000, plan: R3_PLANS.speck, family: 1 });
  const slots = w.found(fs);
  const c = w.cells;
  const starve = slots[3];
  w.reservoir += c.store[starve] - 1;
  c.store[starve] = 1;
  for (const k of [5, 7]) { const s = slots[k]; w.reservoir -= 200 - c.store[s]; c.store[s] = 200; }
  return w;
}

const reuseWatch = () => {
  let hit = false;
  let before: number[] = [];
  return {
    before(w: Roam3dWorld) {
      if (before.length) {
        for (let s = 0; s < w.dims.cap; s++) if (before[s] > 0 && w.cells.alive[s] && w.cells.cid[s] !== before[s]) hit = true;
      }
      before = Array.from(w.cells.cid);
    },
    done(w: Roam3dWorld) { this.before(w); return hit ? null : 'no slot was freed by a death and reused by a birth'; },
  };
};

const huntWatch = () => {
  let aimed = false;
  return {
    before(w: Roam3dWorld) { if (w.census().aiming > 0) aimed = true; },
    done(w: Roam3dWorld) {
      const c = w.census();
      if (c.drained <= 0) return 'touch never moved matter';
      if (!aimed) return 'no body ever aimed';
      if (c.shells <= 0) return 'no shells';
      return null;
    },
  };
};

/**
 * steer with mixed chase genes: the world grows 300 steps under steer, then every cell's chase gene is set by its slot
 * (0, +200 or -200), so bodies hold cells left out of the body's sum and count (chase 0) beside positive and negative
 * chasers. The watch asks that such a body was there; the HUNT steer case asks that some body aimed (skipping steer).
 */
const steerMixCfg = small(6, { steer: true });
function steerMixWorld(): Roam3dWorld {
  const w = foundRoam3d(steerMixCfg);
  w.advance(300);
  for (let s = 0; s < w.dims.cap; s++) if (w.cells.alive[s]) w.cells.gChase[s] = [0, 200, -200][s % 3];
  return w;
}
const steerMixWatch = () => {
  let mixed = false;
  return {
    before(w: Roam3dWorld) {
      if (mixed) return;
      const c = w.cells;
      const seen = new Map<number, number>();
      for (let s = 0; s < w.dims.cap; s++) {
        if (!c.alive[s]) continue;
        const bit = c.gChase[s] === 0 ? 1 : c.gChase[s] > 0 ? 2 : 4;
        seen.set(c.root[s], (seen.get(c.root[s]) ?? 0) | bit);
      }
      for (const m of seen.values()) if (m === 7) mixed = true;
    },
    done() { return mixed ? null : 'no body held zero, positive and negative chase cells at once'; },
  };
};
const aimWatch = () => {
  let aimed = false;
  return {
    before(w: Roam3dWorld) { if (w.census().aiming > 0) aimed = true; },
    done() { return aimed ? null : 'no body ever aimed'; },
  };
};

/**
 * Two ready one-cell bodies facing each other two tiles apart: their birth spots coincide, so one must yield. `only`
 * founds just one of the two (0 = the one at x 10000, 1 = the one at x 10000 + gap), for the watch's counterfactuals;
 * the case itself founds both. `gap` and the second parent's yaw default to the case's (2048, 512); the watch's
 * self-check uses other values.
 */
interface RivalGeom { gap: number; yaw1: number }
const RIVAL: RivalGeom = { gap: 2048, yaw1: 512 };
const rivalCfg = small(5, { startPatches: 0, life: undefined });
function rivalWorld(only?: 0 | 1, g: RivalGeom = RIVAL): Roam3dWorld {
  const w = new Roam3dWorld(rivalCfg);
  const fs: Roam3dFounder[] = [
    { ...still, turn: -512, x: 10000, y: 8000, z: 10000, plan: R3_PLANS.speck, family: 1, store: 220 },
    { ...still, turn: -512, x: 10000 + g.gap, y: 8000, z: 10000, plan: R3_PLANS.speck, family: 2, store: 220 },
  ];
  const yaws = [0, g.yaw1];
  const keep = only === undefined ? [0, 1] : [only];
  const slots = w.found(keep.map((k) => fs[k]));
  const c = w.cells;
  keep.forEach((k, i) => { c.yaw[slots[i]] = yaws[k]; c.orient[slots[i]] = 0; });
  return w;
}
/** The newborns of one step: the live cells with a cid at or past `firstNew`, as [x, y, z]. */
function newborns(w: Roam3dWorld, firstNew: number): [number, number, number][] {
  const c = w.cells;
  const out: [number, number, number][] = [];
  for (let s = 0; s < w.dims.cap; s++) if (c.alive[s] && c.cid[s] >= firstNew) out.push([c.x[s], c.y[s], c.z[s]]);
  return out;
}
/**
 * The contest is real only if each parent, alone, gives birth in step 1 (both are viable), the two lone daughters land
 * within R3_SENSE of each other (the spots overlap), with both parents present step 1 gives exactly one birth, and that
 * birth lost nothing but the contest: in the paired world neither lone spot lies within R3_SENSE of a cell there before
 * divide (else divide blocks it before any contest, for a reason other than the rival), and the one daughter born sits
 * exactly on one of the lone spots. Divide is the last stage that moves or places cells, so a daughter lies on its spot
 * after the step, and the cells alive then with older cids are where divide saw them.
 */
const rivalWatch = (g: RivalGeom = RIVAL) => {
  let firstNew = -1;
  let born1: [number, number, number][] | null = null;
  let old1: [number, number, number][] = [];
  const capture = (w: Roam3dWorld) => {
    const c = w.cells;
    born1 = newborns(w, firstNew);
    old1 = [];
    for (let s = 0; s < w.dims.cap; s++) if (c.alive[s] && c.cid[s] < firstNew) old1.push([c.x[s], c.y[s], c.z[s]]);
  };
  return {
    before(w: Roam3dWorld) {
      if (firstNew < 0) { firstNew = w.nextCid; return; }
      if (born1 === null) capture(w);
    },
    done(w: Roam3dWorld) {
      if (born1 === null) capture(w);
      const births1 = born1!.length;
      const lone: [number, number, number][] = [];
      for (const k of [0, 1] as const) {
        const a = rivalWorld(k, g);
        const f = a.nextCid;
        a.stepOnce();
        const born = newborns(a, f);
        if (born.length !== 1) return `parent ${k} alone gave ${born.length} births in step 1, not 1 (not viable on its own)`;
        lone.push(born[0]);
      }
      const span = w.dims.spanXZ;
      const [p, q] = lone;
      const d2 = nearSq(wrapDelta(p[0], q[0], span), p[1] - q[1], wrapDelta(p[2], q[2], span));
      if (d2 >= R3_SENSE * R3_SENSE) return `the lone daughters are ${Math.sqrt(d2).toFixed(0)} apart, not within R3_SENSE ${R3_SENSE}: the spots do not overlap`;
      if (births1 !== 1) return `with both parents step 1 gave ${births1} births, not exactly 1: no contest was settled`;
      if (old1.length !== 2) return `the paired world held ${old1.length} cells at divide, not the two parents`;
      for (const k of [0, 1] as const) {
        for (const o of old1) {
          const e2 = nearSq(wrapDelta(o[0], lone[k][0], span), o[1] - lone[k][1], wrapDelta(o[2], lone[k][2], span));
          if (e2 < R3_SENSE * R3_SENSE) return `parent ${k}'s spot is ${Math.sqrt(e2).toFixed(0)} from a cell of the paired world, within R3_SENSE ${R3_SENSE}: it is blocked, not beaten by the rival`;
        }
      }
      if (!lone.some((p) => p.join() === born1![0].join())) return `the paired world's daughter (${born1![0]}) is on neither lone spot`;
      return null;
    },
  };
};
/**
 * The watch refuses a pairing that is no contest: at gap 1600 with the second parent's yaw 576 (a review of PR #191,
 * 2026-11-28) the first parent's spot lies within R3_SENSE of the second parent, so it is blocked and one daughter is
 * born; the watch's earlier checks (each lone parent viable, lone daughters within R3_SENSE, one paired birth) all pass.
 * CPU only.
 */
function rivalWatchSelfCheck(): string | null {
  const g: RivalGeom = { gap: 1600, yaw1: 576 };
  const w = rivalWorld(undefined, g);
  const watch = rivalWatch(g);
  for (let t = 0; t < 4; t++) { watch.before(w); w.stepOnce(); }
  const why = watch.done(w);
  if (why === null) return 'the watch accepted a pairing whose first spot is blocked by the other parent';
  if (!/it is blocked, not beaten by the rival/.test(why)) return `the watch refused it for another reason (${why}), so its earlier checks did not all pass`;
  return null;
}

/** A cell driving +x squeezed between two cells of other bodies at +-z just ahead: the normals cancel, the body is boxed in. */
const boxCfg = small(6, { startPatches: 0, life: undefined });
function boxWorld(): Roam3dWorld {
  const w = new Roam3dWorld(boxCfg);
  const [a] = w.found([
    { chase: 0, drive: 512, turn: -512, lift: 0, x: 10000, y: 8000, z: 10000, plan: R3_PLANS.line, family: 1 },
    { ...still, turn: -512, x: 10100, y: 8000, z: 10900, plan: R3_PLANS.line, family: 2 },
    { ...still, turn: -512, x: 10100, y: 8000, z: 9100, plan: R3_PLANS.line, family: 3 },
  ]);
  w.cells.yaw[a] = 0;
  w.cells.pitch[a] = 0;
  return w;
}

/** A mother of 800 with nine daughters of 16 at flow 1/8: her outgoing flows bind on her budget. */
const starCfg = small(1, { flow: 1 / 8, startPatches: 0, life: undefined });
function starWorld(): Roam3dWorld {
  const w = new Roam3dWorld(starCfg);
  const cx = 16384, cy = 8192, cz = 16384;
  const fs: Roam3dFounder[] = [{ ...still, x: cx, y: cy, z: cz, plan: R3_PLANS.speck, family: 1 }];
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    fs.push({ ...still, x: cx + Math.round(1024 * Math.cos(a)), y: cy, z: cz + Math.round(1024 * Math.sin(a)), plan: R3_PLANS.speck, family: 1 });
  }
  fs.push({ ...still, x: cx, y: cy + 1024, z: cz, plan: R3_PLANS.speck, family: 1 });
  const [m, ...ds] = w.found(fs);
  const set = (s: number, v: number) => { w.reservoir += w.cells.store[s] - v; w.cells.store[s] = v; };
  set(m, 800);
  for (const d of ds) { set(d, 16); w.cells.mother[d] = m; }
  return w;
}

/**
 * More brace requests in one step than there are slots. Sixteen rows of 32 cells (lattice rows gy = 0, 2, .., 30, one
 * tile apart along x, two along z), each row a mother chain along +x, the rows joined at gx = 0 by braces of rest 2048
 * (lattice offset (0, 2)), so the whole world is one body. Every cell holds 300 and keeps a daughter to its right (act
 * 1), which lands in the empty row gy + 1: 512 kept daughters at once, into the 512 free slots of cap 1024. An inner
 * daughter has five partners at brace offsets (the cell above at (0, 1) and four diagonals), so asks four; the requests
 * number about 1,900. A partner grants up to its four free places. The watch counts the braces the newborns hold
 * (every one a granted request) and needs more than cap: request indices are handed out by an atomic add in any order,
 * but with more than cap of them granted, at least one granted request has an index past cap - 1.
 */
const braceCfg: Roam3dConfig = { ...defaultRoam3dConfig(), size: 64, height: 16, cap: 1024, seed: 9, startPatches: 0, life: undefined, matter: 300_000 };
const BRACE_ROWS = 16, BRACE_COLS = 32;
function braceWorld(): Roam3dWorld {
  const w = new Roam3dWorld(braceCfg);
  const plan = roam3dPlan({ 0: [1, 1, 1] });
  const fs: Roam3dFounder[] = [];
  for (let row = 0; row < BRACE_ROWS; row++) {
    for (let gx = 0; gx < BRACE_COLS; gx++) fs.push({ chase: 0, drive: 0, turn: -512, lift: 0, x: 4096 + gx * 1024, y: w.dims.spanY >> 1, z: 4096 + 2 * row * 1024, plan, family: 1, store: 300 });
  }
  const slots = w.found(fs);
  if (!slots.every((s) => s >= 0)) throw new Error('brace founding failed');
  const c = w.cells;
  const at = (row: number, gx: number): number => slots[row * BRACE_COLS + gx];
  for (let row = 0; row < BRACE_ROWS; row++) {
    for (let gx = 0; gx < BRACE_COLS; gx++) {
      const s = at(row, gx);
      c.yaw[s] = 0; c.pitch[s] = 0; c.orient[s] = 0;
      c.gx[s] = gx; c.gy[s] = 2 * row;
      if (gx > 0) c.mother[s] = at(row, gx - 1);
    }
    if (row + 1 < BRACE_ROWS) {
      const a = at(row, 0), b = at(row + 1, 0);
      c.brace0[a] = b; c.braceRest0[a] = 2048;
      c.brace1[b] = a; c.braceRest1[b] = 2048;
    }
  }
  w.labelBodies();
  return w;
}
const braceWatch = () => {
  let firstNew = 0;
  let granted = 0;
  let births = 0;
  let checked = false;
  return {
    before(w: Roam3dWorld) {
      if (firstNew === 0) { firstNew = w.nextCid; return; }
      // Only the state right after step 1 is counted, even when it holds no grant: later grants must not pass the watch.
      if (checked) return;
      checked = true;
      // After step 1: braces held by the newborns of step 1.
      const c = w.cells;
      for (let s = 0; s < w.dims.cap; s++) {
        if (!c.alive[s] || c.cid[s] < firstNew) continue;
        births++;
        for (const k of [0, 1, 2, 3]) if (c[`brace${k}`][s] >= 0) granted++;
      }
    },
    done(w: Roam3dWorld) {
      if (!checked) return 'the state after step 1 was never counted';
      console.log(`  brace requests granted in step 1: ${granted} (${births} kept daughters, cap ${w.dims.cap})`);
      return granted > w.dims.cap ? null : `only ${granted} brace requests granted in step 1 (${births} births), not more than cap ${w.dims.cap}`;
    },
  };
};

/**
 * Every slot taken by a cell ready to let a daughter go: winners exist but no slot is free, so nothing is born and the
 * GPU skips divRank (its ranks are read only for rank < placed = 0). 256 one-cell speck founders, 2 tiles apart on a
 * 16 x 16 grid, store 300. The watch needs the world full and no division at every step, and shows the winners are real:
 * the same state with one cell taken out (its store to the reservoir) divides in its next step.
 */
const fullCfg = small(8, { cap: 256, startPatches: 0, life: undefined, matter: 100_000 });
function fullWorld(): Roam3dWorld {
  const w = new Roam3dWorld(fullCfg);
  const fs: Roam3dFounder[] = [];
  for (let i = 0; i < 256; i++) fs.push({ ...still, turn: -512, x: 1024 + (i % 16) * 2048, y: w.dims.spanY >> 1, z: 1024 + (i >> 4) * 2048, plan: R3_PLANS.speck, family: 1, store: 300 });
  if (!w.found(fs).every((s) => s >= 0)) throw new Error('full-world founding failed');
  return w;
}
const fullWatch = () => {
  let why: string | null = null;
  return {
    before(w: Roam3dWorld) {
      if (!why && w.liveSlots().length !== w.dims.cap) why = `the world is not full at step ${w.step}`;
      if (!why && w.divisions !== 0) why = `${w.divisions} divisions in a full world`;
    },
    done(w: Roam3dWorld) {
      this.before(w);
      if (why) return why;
      const snap = w.snapshot();
      const s = w.liveSlots()[0];
      snap.reservoir += snap.cells.store[s];
      for (const f of CELL_FIELDS) snap.cells[f][s] = 0;
      const probe = restored(fullCfg, snap);
      probe.stepOnce();
      return probe.divisions >= 1 ? null : 'no cell was ready: with a slot freed nothing divides either';
    },
  };
};

const wrapCfg = small(1, { kinds: true, drain: 4, seal: 3 });
/** A HUNT world restored at step 0xfffffffe with every body released at 0xfffffffd: sealed before the wrap, free after it. */
function wrapStepWorld(): Roam3dWorld {
  const w = foundRoam3d(wrapCfg);
  w.advance(30);
  const snap = w.snapshot();
  snap.step = 0xfffffffe;
  const r = restored(wrapCfg, snap);
  for (const s of r.liveSlots()) r.cells.since[s] = 0xfffffffd | 0;
  return r;
}
const sealedBodies = (w: Roam3dWorld): number => {
  let n = 0;
  for (const s of w.liveSlots()) if (w.cells.root[s] === s && ((w.step - w.cells.since[s]) >>> 0) < w.params.seal) n++;
  return n;
};
const wrapWatch = () => {
  const seen: string[] = [];
  return {
    before(w: Roam3dWorld) { seen.push(`${w.step}:${sealedBodies(w) > 0 ? 'sealed' : 'free'}`); },
    done() {
      const want = ['4294967294:sealed', '4294967295:sealed', '0:free'];
      return want.every((x) => seen.includes(x)) ? null : `the seal did not run across the wrap (${seen.slice(0, 4).join(' ')})`;
    },
  };
};

// ---- lattice seam (third review, finding lattice-wrap): lattice places are any i32, and sums and differences wrap.

const I32_MAX = 0x7fffffff, I32_MIN = -0x80000000;
const seamCfg = small(3, { startPatches: 0, life: undefined });
const keepFront = roam3dPlan({ 0: [0, 2, 1] });
const setStore = (w: Roam3dWorld, s: number, v: number): void => { w.reservoir += w.cells.store[s] - v; w.cells.store[s] = v; };

/** The review's case: a keep act at gx = i32 max whose place gx + 1 = i32 min is held by its daughter. */
function seamHeldWorld(): Roam3dWorld {
  const w = new Roam3dWorld(seamCfg);
  const [a, b] = w.found([
    { ...still, turn: -512, x: 10000, y: 8000, z: 10000, plan: keepFront, family: 1 },
    { ...still, turn: -512, x: 11024, y: 8000, z: 10000, plan: keepFront, family: 1 },
  ]);
  const c = w.cells;
  c.mother[b] = a;
  c.gx[a] = I32_MAX; c.gx[b] = I32_MIN;
  // The mother faces +gx (orient 0, so act 0 targets gx + 1); the daughter rests (mode 1), so the only possible division
  // is the mother's.
  c.orient[a] = 0;
  c.mode[b] = 1;
  setStore(w, a, 2 * w.params.birthStore + 40);
  return w;
}
const seamHeldWatch = () => ({
  before() {},
  done(w: Roam3dWorld) {
    const a = w.liveSlots().find((s) => w.cells.gx[s] === I32_MAX);
    return w.divisions === 0 && a !== undefined && w.cells.mode[a] === 1 ? null : `the held place was not seen (divisions ${w.divisions})`;
  },
});

/** Two two-cell bodies across the seam, in x and in y, with a whole unit of side upkeep: exposure decides the stores. */
const seamExposedCfg = small(3, { startPatches: 0, life: undefined, leakSide: 1 });
function seamExposedWorld(): Roam3dWorld {
  const w = new Roam3dWorld(seamExposedCfg);
  const rest = roam3dPlan({});
  const [a, b, e, f] = w.found([
    { ...still, turn: -512, x: 10000, y: 8000, z: 10000, plan: rest, family: 1 },
    { ...still, turn: -512, x: 11024, y: 8000, z: 10000, plan: rest, family: 1 },
    { ...still, turn: -512, x: 20000, y: 8000, z: 20000, plan: rest, family: 2 },
    { ...still, turn: -512, x: 20000, y: 8000, z: 21024, plan: rest, family: 2 },
  ]);
  const c = w.cells;
  c.mother[b] = a; c.gx[a] = I32_MAX; c.gx[b] = I32_MIN;
  c.mother[f] = e; c.gy[e] = I32_MIN; c.gy[f] = I32_MAX;
  return w;
}
const seamExposedWatch = () => {
  let paid = -1;
  return {
    before(w: Roam3dWorld) {
      if (paid >= 0) return;
      // Three bare sides each (not four): the first step's upkeep is exactly 3 a cell plus the hashed cell share.
      const probe = restored(seamExposedCfg, w.snapshot());
      const inner = probe as unknown as { exposed(s: number): number };
      probe.labelBodies(); probe.bodyStats(); probe.buildHash();
      paid = probe.liveSlots().every((s) => inner.exposed(s) === 3) ? 1 : 0;
    },
    done() { return paid === 1 ? null : 'a lattice neighbour across the seam was not seen'; },
  };
};

/** A kept daughter born across the seam, offered the diagonal brace (rest 1448) to her mother's mother. */
function seamBraceWorld(): Roam3dWorld {
  const w = new Roam3dWorld(seamCfg);
  const [p, m] = w.found([
    { ...still, turn: -512, x: 10000, y: 8000, z: 11024, plan: roam3dPlan({}), family: 1 },
    { ...still, turn: -512, x: 10000, y: 8000, z: 10000, plan: keepFront, family: 1 },
  ]);
  const c = w.cells;
  c.mother[m] = p;
  c.gx[p] = I32_MAX; c.gy[p] = 1;
  c.gx[m] = I32_MAX; c.gy[m] = 0;
  c.orient[m] = 0;
  setStore(w, m, 2 * w.params.birthStore + 40);
  return w;
}
const seamBraceWatch = () => ({
  before() {},
  done(w: Roam3dWorld) {
    const c = w.cells;
    const d = w.liveSlots().find((s) => c.gx[s] === I32_MIN);
    if (d === undefined) return 'no daughter was born across the seam';
    for (const k of [0, 1, 2, 3] as const) if (c[`brace${k}`][d] >= 0 && c[`braceRest${k}`][d] === 1448) return null;
    return 'the diagonal brace across the seam was not made';
  },
});

/**
 * Short vectors (rule version 2): two mother-daughter pairs ready to divide with no bond force (kBond 0), no thrust and
 * lift genes 0. Pair 1 is (1, 0, 1) apart and keeps a daughter ahead, so the frame is the short tier of unitQ14; pair 2
 * is (1, 1000, 1) apart and keeps one to the right, so the horizontal perpendicular of its frame (about (16, 16383, 16))
 * takes the short branch. Two lone cells (1, 0, 1) apart repel through applySpring's short branch. Founding keeps cells
 * R3_SENSE apart, so each second cell is founded 2,000 units off and moved into place. kRep is 128, not 256: at 256 the
 * push is (-727, 0, -727) and at rule version 1 it was (-1023, 0, -1023), both past vMax 1024 and clamped to the same
 * diagonal velocity, so a twin with the old short branch matched (checked 2026-11-28 by reverting the branch in the CPU
 * applySpring: the case still passed; at 128 it fails at step 1, mechanicsSubstep0). The watch checks the push stays
 * under vMax on both formulas and differs between them.
 */
const shortCfg = small(9, { startPatches: 0, life: undefined, kBond: 0, thrust: false, kRep: 128 });
let shortSlots: number[] = [];
function shortWorld(): Roam3dWorld {
  const w = new Roam3dWorld(shortCfg);
  const rest = roam3dPlan({});
  const y = w.dims.spanY >> 1;
  const at: [number, number, number][] = [[5000, y, 5000], [5001, y, 5001], [15000, y - 500, 5000], [15001, y + 500, 5001], [25000, y, 25000], [25001, y, 25001]];
  const plans = [rest, keepFront, rest, roam3dPlan({ 0: [1, 2, 1] }), rest, rest];
  const slots = w.found(at.map(([x, yy, z], i) => ({ ...still, turn: -512, x: x + (i & 1) * 2000, y: yy, z, plan: plans[i], family: 1 })));
  if (!slots.every((s) => s >= 0)) throw new Error('short-vector founding failed');
  shortSlots = slots;
  const c = w.cells;
  slots.forEach((s, i) => { [c.x[s], c.y[s], c.z[s]] = at[i]; });
  for (const [m, d] of [[slots[0], slots[1]], [slots[2], slots[3]]]) {
    c.mother[d] = m;
    c.gx[d] = 1;
    c.orient[d] = 0;
    setStore(w, d, 2 * w.params.birthStore + 40);
  }
  w.labelBodies();
  return w;
}
const shortWatch = () => {
  let calls = 0;
  let firstNew = -1;
  let verdict: string | null = 'the state after step 1 was never checked';
  const sq = (w: Roam3dWorld, a: number, b: number): [number, number, number] =>
    [wrapDelta(w.cells.x[b], w.cells.x[a], w.dims.spanXZ), w.cells.y[b] - w.cells.y[a], wrapDelta(w.cells.z[b], w.cells.z[a], w.dims.spanXZ)];
  const [m1, d1, m2, d2, a3, b3] = [0, 1, 2, 3, 4, 5].map((i) => () => shortSlots[i]);
  /** Before step 1: the repelling pair is unlinked and floor(|d|) = 1 < 128, so its first substep takes the short branch. */
  const start = (w: Roam3dWorld): string | null => {
    const dd = Math.floor(Math.sqrt(nearSq(...sq(w, a3(), b3()))));
    if (!(dd > 0 && dd < 128) || w.cells.mother[a3()] >= 0 || w.cells.mother[b3()] >= 0) return `the repelling pair starts ${dd} apart or linked`;
    // The first substep's push, by the short branch and by rule version 1's (dd - rest) d / dd, both at kRep: each must
    // stay under the vMax clamp (the pair starts still), and they must differ, or the clamp hides the short branch.
    const v = w.cells;
    if ([a3(), b3()].some((s) => v.vx[s] !== 0 || v.vy[s] !== 0 || v.vz[s] !== 0)) return 'the repelling pair does not start still';
    const dl = sq(w, a3(), b3());
    const l64 = Math.floor(Math.sqrt(4096 * nearSq(...dl)));
    const { kRep, vMax } = w.params;
    const push = (n: (x: number) => number) => dl.map((x) => Math.trunc(Math.trunc(n(x)) * kRep / 256));
    const pushes = [push((x) => (dd - R3_D) * 64 * x / l64), push((x) => (dd - R3_D) * x / dd)];
    for (const p of pushes) if (nearSq(p[0], p[1], p[2]) > vMax * vMax) return `the repulsion push (${p}) passes vMax ${vMax}: the clamp would hide the short branch`;
    if (pushes[0].join() === pushes[1].join()) return `the short and rule version 1 pushes are equal (${pushes[0]})`;
    if (sq(w, m1(), d1()).join() !== '1,0,1') return 'pair 1 does not start (1, 0, 1) apart';
    return null;
  };
  /** After step 1 (divide runs after mechanics, so these are the deltas it saw): both daughters one diameter out. */
  const after = (w: Roam3dWorld): string | null => {
    const c = w.cells;
    if (sq(w, m1(), d1()).join() !== '1,0,1') return `pair 1 divided at ${sq(w, m1(), d1())}, not (1, 0, 1)`;
    const [hx, , hz] = sq(w, m2(), d2());
    if (Math.abs(hx) > 4 || Math.abs(hz) > 4) return `pair 2 is not nearly vertical (${sq(w, m2(), d2())})`;
    const lim = 1024 * (1 + 1 / 128);
    for (const [d, name] of [[d1(), 'pair 1'], [d2(), 'pair 2']] as const) {
      const k = w.liveSlots().find((s) => c.cid[s] >= firstNew && c.mother[s] === d);
      if (k === undefined) return `${name} bore no kept daughter in step 1`;
      const [x, y, z] = sq(w, d, k);
      const r = Math.hypot(x, y, z);
      if (r < 1016 || r > lim) return `${name}'s daughter landed ${r.toFixed(1)} from her mother, not one diameter`;
      if (d === d2() && y !== 0) return `pair 2's turned daughter is not level (${x}, ${y}, ${z})`;
    }
    return null;
  };
  return {
    before(w: Roam3dWorld) {
      calls++;
      if (calls === 1) {
        firstNew = w.nextCid;
        const e = start(w);
        if (e) verdict = e;
      } else if (calls === 2 && verdict === 'the state after step 1 was never checked') verdict = after(w);
    },
    done(w: Roam3dWorld) {
      if (calls === 1 && verdict === 'the state after step 1 was never checked') verdict = after(w);
      return verdict;
    },
  };
};

/**
 * A fuzz state: a founded world stepped a while, then every live cell's fields pushed to extreme values the state check
 * accepts (draws keyed on the seed): lattice places shifted per body across both i32 ends, cids moved to the top of
 * their range in the same order with `headroom` serials left (so nextCid reaches 2^31 in the run and a cell gets
 * R3_CID_MAX), since at both i32 ends and either side of the seal, the step near a wrap, positions on the x and z wrap and
 * at the floor and the surface, velocities at vMax, remainders at +-15, headings and turns at their limits, genes at
 * +-512, random modes, orients and plan entries, a store at 0, a store holding most of the reservoir, scent up to its cap.
 */
function fuzzWorld(cfg: Roam3dConfig, warm: number, step: number, headroom: number): Roam3dWorld {
  const w = foundRoam3d(cfg);
  w.advance(warm);
  const snap = w.snapshot();
  const c = snap.cells;
  const d = w.dims;
  const seed = w.params.seed;
  let k = 0;
  const rnd = (n: number): number => roamHash(seed, 0xf022, k++, 77) % n;
  const pick = <T,>(xs: readonly T[]): T => xs[rnd(xs.length)];
  const live = w.liveSlots();
  // Lattice: a shift per body.
  const shift = new Map<number, [number, number]>();
  for (const s of live) {
    const r = c.root[s];
    if (!shift.has(r)) shift.set(r, [pick([I32_MAX - 1, I32_MIN + 1, I32_MAX, I32_MIN, rnd(1 << 30)]), pick([I32_MAX, I32_MIN + 2, 0, -rnd(1 << 30)])]);
    const [sx, sy] = shift.get(r)!;
    c.gx[s] = (c.gx[s] + sx) | 0;
    c.gy[s] = (c.gy[s] + sy) | 0;
  }
  // Serials at the top, order kept.
  snap.nextCid = R3_CID_MAX + 1 - headroom;
  live.forEach((s, i) => { c.cid[s] = snap.nextCid - live.length + i; });
  snap.step = step;
  const vm = w.params.vMax;
  live.forEach((s, i) => {
    const sealedish = [I32_MIN, I32_MAX, (step - 1) | 0, (step - w.params.seal) | 0, (step - w.params.seal + 1) | 0, rnd(1 << 30)];
    c.since[s] = pick(sealedish);
    switch (i % 6) {
      case 0: c.x[s] = d.spanXZ - 1; c.z[s] = 0; break;
      case 1: c.x[s] = 0; c.z[s] = d.spanXZ - 1; break;
      case 2: c.y[s] = 0; break;
      case 3: c.y[s] = d.spanY; break;
    }
    const v = pick([[vm, 0, 0], [0, -vm, 0], [0, 0, vm], [0, vm, 0], [-vm, 0, 0], [c.vx[s], c.vy[s], c.vz[s]]]);
    c.vx[s] = v[0]; c.vy[s] = v[1]; c.vz[s] = v[2];
    c.remX[s] = pick([-15, 15, 0]); c.remY[s] = pick([-15, 15, 0]); c.remZ[s] = pick([-15, 15, 0]);
    c.yaw[s] = pick([0, 1023, c.yaw[s]]);
    c.pitch[s] = pick([-R3_PITCH_MAX, R3_PITCH_MAX, c.pitch[s]]);
    c.turnYaw[s] = pick([-R3_TURN_MAX, R3_TURN_MAX, c.turnYaw[s]]);
    c.turnPitch[s] = pick([-R3_TURN_MAX, R3_TURN_MAX, c.turnPitch[s]]);
    for (const g of ['gChase', 'gDrive', 'gTurn', 'gLift'] as const) c[g][s] = pick([-R3_GENE_MAX, R3_GENE_MAX, c[g][s]]);
    c.mode[s] = rnd(16); c.made[s] = rnd(16); c.orient[s] = rnd(4);
    if (w.params.kinds) c.kind[s] = rnd(3);
    if (i % 3 === 0) {
      const PL = [c.plan0, c.plan1, c.plan2, c.plan3, c.plan4, c.plan5, c.plan6, c.plan7];
      const m = rnd(16);
      const e = planEntry(rnd(9), rnd(16), rnd(16), w.params.kinds ? rnd(3) : 0);
      const word = PL[m >> 1][s];
      PL[m >> 1][s] = ((m & 1) === 0 ? (word & 0xffff0000) | e : (word & 0xffff) | (e << 16)) | 0;
    }
  });
  // Stores at their bounds, matter kept exact: one at 0, one holding most of the reservoir.
  const s0 = live[1], s1 = live[2];
  snap.reservoir += c.store[s0]; c.store[s0] = 0;
  const big = snap.reservoir - 10;
  c.store[s1] += big; snap.reservoir -= big;
  for (let v = 0; v < snap.fields.scent.length; v++) if (rnd(4) === 0) snap.fields.scent[v] = pick([R3_SCENT_MAX, rnd(R3_SCENT_MAX + 1)]);
  return restored(cfg, snap);
}
/** The fuzz's paths: nextCid reaches 2^31 and a cell holds R3_CID_MAX; with `hunt`, the step wraps, a body is sealed at one step and free at another, and touch moves matter. */
const fuzzWatch = (hunt: boolean) => {
  let topCid = false, wrapped = false, prev = -1, sealedSeen = false, freeSeen = false;
  return {
    before(w: Roam3dWorld) {
      for (const s of w.liveSlots()) if (w.cells.cid[s] === R3_CID_MAX) topCid = true;
      if (prev >= 0 && w.step < prev) wrapped = true;
      prev = w.step;
      if (hunt) {
        const n = sealedBodies(w);
        let roots = 0;
        for (const s of w.liveSlots()) if (w.cells.root[s] === s) roots++;
        if (n > 0) sealedSeen = true;
        if (n < roots) freeSeen = true;
      }
    },
    done(w: Roam3dWorld) {
      this.before(w);
      if (w.nextCid !== R3_CID_MAX + 1) return `nextCid ${w.nextCid} never reached 2^31`;
      if (!topCid) return 'no cell ever had cid R3_CID_MAX';
      if (hunt && !wrapped) return 'the step did not wrap';
      if (hunt && !(sealedSeen && freeSeen)) return `the seal was not exercised (sealed seen ${sealedSeen}, free seen ${freeSeen})`;
      if (hunt && !(w.census().drained > 0)) return 'touch never moved matter';
      return null;
    },
  };
};
const fuzzCfgA = small(11, { patchEvery: 3 });
const fuzzCfgB = small(12, { ...HUNT, seal: 40, patchEvery: 4 });
const fuzzCfgC = small(13, { drain: 4, seal: 40, life: 600, wearShelter: 1, patchEvery: 4 });

// ---- engulf (drain and seal without kinds) and sheltered wear (wearShelter): contract sections 4.7 and 4.8
const ENGULF: Partial<Roam3dConfig> = { drain: 1, seal: 0 };
const engulfCfg = small(3, { ...ENGULF, startPatches: 0, life: undefined });
/** A two-cell body with a lone cell 1100 ahead of it and another 1100 behind it, and a bystander far away: kinds off, every cell of the body is a mouth. */
function engulfWorld(): Roam3dWorld {
  const w = new Roam3dWorld(engulfCfg);
  const f = { ...still, turn: -512, y: 6000, plan: R3_PLANS.speck };
  const [m, tail] = w.found([
    { ...f, x: 10000, z: 10000, family: 1 },
    { ...f, x: 8976, z: 10000, family: 1 },
    { ...f, x: 11100, z: 10000, family: 2 },
    { ...f, x: 7876, z: 10000, family: 3 },
    { ...f, x: 20000, z: 20000, family: 4 },
  ]);
  w.cells.mother[tail] = m;
  return w;
}
const engulfWatch = () => ({
  before() {},
  done(w: Roam3dWorld) {
    const c = w.census();
    if (w.params.kinds !== 0) return 'kinds is on';
    if (w.params.drain <= 0) return 'drain is off';
    if (c.drained < 2) return `touch moved only ${c.drained} unit(s) of matter, kinds off`;
    if (c.shells !== 0) return 'a shell appeared with kinds off';
    return null;
  },
});

const shelterCfg = small(5, { startPatches: 0, life: 6, wearShelter: 2, thrust: false, leakSide: 0, leakCell: 0 });
const SHELTER_N = 4;
/** A 4 x 4 lattice block (one body, store 200 each) and three lone cells far apart. */
function shelterWorld(): Roam3dWorld {
  const w = new Roam3dWorld(shelterCfg);
  const rest = roam3dPlan({});
  const fs: Roam3dFounder[] = [];
  for (let j = 0; j < SHELTER_N; j++) for (let i = 0; i < SHELTER_N; i++) {
    fs.push({ ...still, turn: -512, x: 8000 + 1024 * i, y: 6000, z: 8000 + 1024 * j, plan: rest, family: 1 });
  }
  for (const [x, y, z] of [[16000, 4000, 24000], [24000, 8000, 16000], [26000, 5000, 26000]]) {
    fs.push({ ...still, turn: -512, x, y, z, plan: rest, family: 2 });
  }
  const slots = w.found(fs);
  const c = w.cells;
  for (let j = 0; j < SHELTER_N; j++) for (let i = 0; i < SHELTER_N; i++) {
    const s = slots[j * SHELTER_N + i];
    c.gx[s] = i; c.gy[s] = j;
    if (i > 0) c.mother[s] = slots[j * SHELTER_N + i - 1];
    else if (j > 0) c.mother[s] = slots[(j - 1) * SHELTER_N];
    setStore(w, s, 200);
  }
  return w;
}
/** Bare sides of a live cell by lattice: 4 for a body of one cell, else 4 minus its same-body lattice neighbours. */
function latticeExposed(w: Roam3dWorld, s: number): number {
  const c = w.cells;
  let size = 0;
  for (const o of w.liveSlots()) if (c.root[o] === c.root[s]) size++;
  if (size === 1) return 4;
  let held = 0;
  for (const o of w.liveSlots()) {
    if (c.root[o] !== c.root[s]) continue;
    const dx = (c.gx[o] - c.gx[s]) | 0, dy = (c.gy[o] - c.gy[s]) | 0;
    if (Math.abs(dx) + Math.abs(dy) === 1) held++;
  }
  return 4 - held;
}
const shelterWatch = () => {
  let spared = 0, shelterDeaths = 0, predicted = 0;
  return {
    before(w: Roam3dWorld) {
      const q = w.params.wearQ32;
      const p = restored(shelterCfg, w.snapshot());
      p.labelBodies();
      for (const s of p.liveSlots()) {
        const e = latticeExposed(p, s);
        const h = roamHash(w.params.seed, w.step, w.cells.cid[s], R3_CH.WEAR);
        const thr = r3WearThreshold(q, w.params.wearShelter, e);
        if (h < thr) predicted++;
        if (e < 4 && h >= thr && h < q) spared++;
        if (e < 4 && h < thr) shelterDeaths++;
      }
    },
    done(w: Roam3dWorld) {
      if (spared === 0) return 'shelter never spared a cell the plain rule would have worn';
      if (shelterDeaths === 0) return 'no covered cell wore out under shelter';
      if (w.census().worn === 0) return 'no cell wore out';
      if (w.census().worn !== predicted) return `the lattice model predicted ${predicted} wear deaths, the CPU had ${w.census().worn}`;
      return null;
    },
  };
};
function shelterWatchSelfCheck(): string | null {
  const w = shelterWorld();
  w.labelBodies();
  const c = w.cells;
  const at = (i: number, j: number) => w.liveSlots().find((s) => c.gx[s] === i && c.gy[s] === j && c.x[s] < 12000 && c.z[s] < 12000)!;
  const probe = w as unknown as { bodyStats(): void; buildHash(): void; exposed(s: number): number };
  probe.bodyStats(); probe.buildHash();
  for (const [i, j, want] of [[1, 1, 0], [0, 0, 2], [1, 0, 1]] as const) {
    const s = at(i, j);
    if (latticeExposed(w, s) !== want) return `lattice model: cell (${i}, ${j}) has ${latticeExposed(w, s)} bare sides, not ${want}`;
    if (probe.exposed(s) !== want) return `the CPU says cell (${i}, ${j}) has ${probe.exposed(s)} bare sides, not ${want}`;
  }
  const lone = w.liveSlots().find((s) => c.x[s] >= 16000)!;
  if (latticeExposed(w, lone) !== 4) return 'a lone cell must have 4 bare sides';
  return null;
}

// ---- cube worlds, fieldTiles (4 & 8), tall bond, crowded multi-bucket voxel, and GPU fallback paths (W > 1024, M > 1024)

const midFt = (seed: number, T: 4 | 8, extra: Partial<Roam3dConfig> = {}): Roam3dConfig =>
  ({ ...defaultRoam3dConfig(), size: 64, height: 32, cap: 4096, matter: 160000, patchFood: 800, startPatches: 24, seed, fieldTiles: T, ...extra });

/** Crowded fieldTiles 4 voxel: 8 askers across 7 distinct buckets sharing 13 food (remainder 5 across buckets) + full cell + outsider. */
const crowdedFt4Cfg = midFt(3, 4, { startPatches: 0, life: undefined, cap: 256 });
function crowdedFt4World(): Roam3dWorld {
  const w = new Roam3dWorld(crowdedFt4Cfg);
  const d = w.dims;
  const c = w.cells;
  const side = 4 * R3_U;
  const corner = [3 * side, 1 * side, 2 * side];
  const fs: Roam3dFounder[] = [];
  for (let i = 0; i < 10; i++) fs.push({ ...still, turn: -512, x: 3000 + i * 3000, y: 20000, z: 50000, plan: R3_PLANS.speck, family: 1 });
  const slots = w.found(fs);
  if (!slots.every((s) => s >= 0)) throw new Error('crowdedFt4 founding failed');
  const askers = slots.slice(0, 8);
  const [full, outsider] = [slots[8], slots[9]];
  askers.forEach((s, i) => {
    const j = i === 7 ? 0 : i;
    const off = i === 7 ? 1600 : 500;
    c.x[s] = corner[0] + (j & 1) * (side / 2) + off;
    c.y[s] = corner[1] + ((j >> 1) & 1) * (side / 2) + off;
    c.z[s] = corner[2] + ((j >> 2) & 1) * (side / 2) + off;
  });
  [c.x[full], c.y[full], c.z[full]] = [corner[0] + side - 50, corner[1] + side - 50, corner[2] + side - 50];
  [c.x[outsider], c.y[outsider], c.z[outsider]] = [corner[0] + side + 50, corner[1] + 100, corner[2] + 100];
  setStore(w, full, w.params.cap4);
  const V = fieldIndex(d, c.x[askers[0]], c.y[askers[0]], c.z[askers[0]]);
  const VO = fieldIndex(d, c.x[outsider], c.y[outsider], c.z[outsider]);
  w.reservoir -= 13 + 50;
  w.fields.waterFood[V] = 13;
  w.fields.waterFood[VO] = 50;
  if (new Set(askers.map((s) => coarseIndex(d, c.x[s], c.y[s], c.z[s]))).size !== 7) throw new Error('crowdedFt4: expected 7 buckets');
  return w;
}
const crowdedFt4Watch = () => {
  let preEatErr: string | null = 'crowded fieldTiles 4 pre-eatWater state was never checked';
  let ate = false;
  return {
    before(w: Roam3dWorld) {
      const targetV = fieldIndex(w.dims, 3 * 4 * R3_U + 100, 1 * 4 * R3_U + 100, 2 * 4 * R3_U + 100);
      if (w.step === 0) {
        const probe = restored(w.cfg, w.snapshot());
        probe.labelBodies();
        probe.bodyStats();
        probe.commands();
        for (let sub = 0; sub < probe.params.substeps; sub++) probe.mechanicsSubstep(sub);
        probe.buildHash();
        const askers = probe.liveSlots().filter((s) =>
          fieldIndex(probe.dims, probe.cells.x[s], probe.cells.y[s], probe.cells.z[s]) === targetV &&
          probe.cells.store[s] < probe.params.cap4,
        );
        const buckets = new Set(askers.map((s) => coarseIndex(probe.dims, probe.cells.x[s], probe.cells.y[s], probe.cells.z[s])));
        preEatErr = askers.length !== 8
          ? `crowdedFt4 before eatWater: expected 8 eligible askers in voxel, got ${askers.length}`
          : buckets.size !== 7
            ? `crowdedFt4 before eatWater: expected 7 distinct buckets, got ${buckets.size}`
            : null;
      }
      if (w.step === 1 && w.fields.waterFood[targetV] === 0) ate = true;
    },
    done(w: Roam3dWorld) {
      this.before(w);
      if (preEatErr) return preEatErr;
      return ate ? null : 'crowded fieldTiles 4 voxel was not drained on step 1';
    },
  };
};

/** 512-tile tall vertical bond from floor (y = 0) to surface (y = 524288): tests the big >= 0x80000u spring guard. */
const tallBondCfg: Roam3dConfig = {
  ...defaultRoam3dConfig(), size: 16, height: 512, cap: 256, matter: 40000, patchFood: 800, startPatches: 0, life: undefined, seed: 1, kWall: 0, lift: 0,
};
function tallBondWorld(): Roam3dWorld {
  const w = new Roam3dWorld(tallBondCfg);
  const top = w.dims.spanY;
  const [lo, hi] = w.found([
    { ...still, turn: -512, x: 8000, y: 0, z: 8000, plan: R3_PLANS.speck, family: 1 },
    { ...still, turn: -512, x: 8000, y: top, z: 8000, plan: R3_PLANS.speck, family: 1 },
  ]);
  w.cells.mother[lo] = hi;
  w.cells.gx[lo] = 1;
  return w;
}
const tallBondWatch = () => {
  let startGap = 0;
  return {
    before(w: Roam3dWorld) {
      if (startGap === 0) {
        const ys = w.liveSlots().map((s) => w.cells.y[s]);
        startGap = Math.abs(ys[1] - ys[0]);
      }
    },
    done(w: Roam3dWorld) {
      const ys = w.liveSlots().map((s) => w.cells.y[s]);
      const gap = Math.abs(ys[1] - ys[0]);
      return startGap === 524288 && gap < startGap - 4000 ? null : `tall bond did not close (start ${startGap}, end ${gap})`;
    },
  };
};

/** W > 1024 simultaneous division winners with 31-bit multi-byte cids in scrambled slots: exercises all 4 radix sort passes. */
const radixDivCfg: Roam3dConfig = {
  ...defaultRoam3dConfig(), size: 128, height: 32, cap: 4096, matter: 2_000_000, patchFood: 3000, startPatches: 0, life: undefined, seed: 7,
};
function radixDivWorld(): Roam3dWorld {
  const w = new Roam3dWorld(radixDivCfg);
  const n = 1536; // 48 x 32 grid, 2+ tiles apart -> 1536 non-rival winners (> 1024 -> radix sort!)
  const fs: Roam3dFounder[] = [];
  for (let i = 0; i < n; i++) {
    const gx = i % 48;
    const gz = Math.floor(i / 48);
    fs.push({ ...still, turn: -512, x: 1024 + gx * 2560, y: 8192 + (i & 3) * 4096, z: 1024 + gz * 3584, plan: R3_PLANS.speck, family: 1, store: 300 });
  }
  // Hashed slot permutation so winList arrives out of cid order.
  const slots = w.found(fs, fs.map((_, i) => ((i * 2654435761) >>> 0) % 4096));
  if (!slots.every((s) => s >= 0)) throw new Error('radixDiv founding failed');
  // Spread cids across all 4 bytes (1 .. ~1.54B) in order, preserving uniqueness and valid nextCid.
  const snap = w.snapshot();
  const live = w.liveSlots();
  live.forEach((s, i) => { snap.cells.cid[s] = 1 + i * 1_000_003; });
  snap.nextCid = 1 + live.length * 1_000_003;
  return restored(radixDivCfg, snap);
}
const radixDivWatch = () => {
  let step1Divs = -1;
  return {
    before(w: Roam3dWorld) { if (w.step === 1 && step1Divs < 0) step1Divs = w.divisions; },
    done(w: Roam3dWorld) { this.before(w); return step1Divs > 1024 ? null : `only ${step1Divs} divisions in step 1, did not trigger W > 1024 radix sort`; },
  };
};

/** M > 1024 dirty surviving cells in die: a 2048-cell chain losing 4 interior cells splits into fragments (> 1024 -> SV fallback + dieMode). */
const dieFallbackCfg: Roam3dConfig = {
  ...defaultRoam3dConfig(), size: 128, height: 32, cap: 4096, matter: 2_000_000, patchFood: 3000, startPatches: 0, life: undefined, seed: 13,
};
function dieFallbackWorld(): Roam3dWorld {
  const w = new Roam3dWorld(dieFallbackCfg);
  const n = 2048;
  const fs: Roam3dFounder[] = [];
  for (let i = 0; i < n; i++) {
    fs.push({ ...still, turn: -512, x: (i % 64) * 2048 + 512, y: 4096 + (Math.floor(i / 64) & 3) * 4096, z: Math.floor(i / 256) * 4096 + 512, plan: R3_PLANS.line, family: 1, store: 80 });
  }
  const slots = w.found(fs, fs.map((_, i) => ((i * 2654435761) >>> 0) % 4096));
  if (!slots.every((s) => s >= 0)) throw new Error('dieFallback founding failed');
  const c = w.cells;
  for (let i = 1; i < n; i++) {
    c.mother[slots[i]] = slots[i - 1];
    c.gx[slots[i]] = i;
    c.mode[slots[i]] = 3; // Non-zero mode so new roots resetting to mode = 0 are tested!
  }
  // Starve 4 cells (including the original root at index 0) so 2044 dirty survivors split into 4 fragments!
  for (const idx of [0, 512, 1024, 1536]) setStore(w, slots[idx], 1);
  w.labelBodies();
  return w;
}
const dieFallbackWatch = () => {
  let splitBodies = 0;
  let deaths1 = 0;
  return {
    before(w: Roam3dWorld) {
      if (w.step === 1 && splitBodies === 0) {
        const cen = w.census();
        splitBodies = cen.bodies;
        deaths1 = cen.deaths;
      }
    },
    done(w: Roam3dWorld) {
      this.before(w);
      return deaths1 >= 4 && splitBodies >= 4 ? null : `expected >= 4 deaths and >= 4 split bodies on step 1, got deaths=${deaths1} bodies=${splitBodies}`;
    },
  };
};

/** 131,072-cell chain in hashed slots splitting into two 65,535-cell chains in die: stresses 8-hop SV_ROUNDS_DIE = 8 at max cap. */
const maxChainCfg: Roam3dConfig = {
  ...defaultRoam3dConfig(), size: 256, height: 32, cap: 131072, fieldTiles: 4, matter: 30_000_000, patchFood: 3000, startPatches: 0, life: undefined, seed: 17,
};
function maxChainWorld(): Roam3dWorld {
  const w = new Roam3dWorld(maxChainCfg);
  const n = 131072;
  const fs: Roam3dFounder[] = [];
  for (let i = 0; i < n; i++) {
    fs.push({
      ...still, turn: -512,
      x: (i & 127) * 2048 + 512,
      y: 2048 + (i >> 14) * 3072,
      z: ((i >> 7) & 127) * 2048 + 512,
      plan: R3_PLANS.line, family: 1, store: 60,
    });
  }
  const slots = w.found(fs, fs.map((_, i) => ((i * 2654435761) >>> 0) % n));
  if (!slots.every((s) => s >= 0)) throw new Error('maxChain founding failed');
  const c = w.cells;
  for (let i = 1; i < n; i++) {
    c.mother[slots[i]] = slots[i - 1];
    c.gx[slots[i]] = i;
    c.mode[slots[i]] = 2;
  }
  // Starve index 0 and 65536 so step 1 kills 2 cells and splits 131,070 dirty survivors into two 65,535-cell chains.
  for (const idx of [0, 65536]) setStore(w, slots[idx], 1);
  w.labelBodies();
  return w;
}
const maxChainWatch = () => {
  let bodies = 0;
  let deaths = 0;
  return {
    before(w: Roam3dWorld) {
      if (w.step === 1 && bodies === 0) {
        const cen = w.census();
        bodies = cen.bodies;
        deaths = cen.deaths;
      }
    },
    done(w: Roam3dWorld) {
      this.before(w);
      return deaths === 2 && bodies === 2 ? null : `expected 2 deaths and 2 split bodies at cap 131072, got deaths=${deaths} bodies=${bodies}`;
    },
  };
};

const CASES: Case[] = [
  { name: 'small aquarium 32x32x16, seed 1', cfg: small(1), make: () => foundRoam3d(small(1)), steps: 400, pins: PINS_SMALL[1], batched: true },
  { name: 'small aquarium 32x32x16, seed 2', cfg: small(2), make: () => foundRoam3d(small(2)), steps: 400, pins: PINS_SMALL[2] },
  { name: 'default aquarium 128x128x32, seed 1', cfg: defaultRoam3dConfig(), make: () => foundRoam3d(defaultRoam3dConfig()), steps: 220, pins: { 50: 'c23b215dcf54acbf' } },
  { name: 'HUNT (kinds, drain, sight, half-bite shells), seed 1', cfg: small(1, HUNT), make: () => foundRoam3d(small(1, HUNT)), steps: 600, pins: { 600: '219f18d1c2f96ffe' }, watch: huntWatch },
  { name: 'steer: a body chases by its mean scent slope, seed 1', cfg: small(1, { steer: true }), make: () => foundRoam3d(small(1, { steer: true })), steps: 400, pins: { 400: '8bbc61a03d086347' } },
  { name: 'steer with HUNT aims, seed 2', cfg: small(2, { ...HUNT, steer: true }), make: () => foundRoam3d(small(2, { ...HUNT, steer: true })), steps: 400, watch: aimWatch },
  { name: 'steer with mixed chase genes (zero, positive and negative in one body), seed 6', cfg: steerMixCfg, make: steerMixWorld, steps: 400, watch: steerMixWatch },
  { name: 'steer on with thrust off (no steer pass)', cfg: small(3, { ...CTRL, steer: true }), make: () => foundRoam3d(small(3, { ...CTRL, steer: true })), steps: 60 },
  { name: 'engulf (drain without kinds): a body takes from lone cells by touch', cfg: engulfCfg, make: engulfWorld, steps: 12, watch: engulfWatch },
  { name: 'engulf free run, seed 1 (kinds off, drain 1, seal 150)', cfg: small(1, { drain: 1, seal: 150 }), make: () => foundRoam3d(small(1, { drain: 1, seal: 150 })), steps: 600, pins: { 600: 'dfc2e978bc5a476d' }, watch: () => ({ before() {}, done: (w: Roam3dWorld) => (w.census().drained > 0 ? (w.census().shells === 0 ? null : 'shells appeared') : 'touch never moved matter') }) },
  { name: 'wearShelter: covered cells in a 4 x 4 block against lone cells', cfg: shelterCfg, make: shelterWorld, steps: 40, watch: shelterWatch, watchSelfCheck: shelterWatchSelfCheck },
  { name: 'shelter + engulf together (both rules), seed 1', cfg: small(1, { drain: 1, seal: 150, life: 200, wearShelter: 3 }), make: () => foundRoam3d(small(1, { drain: 1, seal: 150, life: 200, wearShelter: 3 })), steps: 800, pins: { 800: '957bd48c1532b6dd' }, watch: () => ({ before() {}, done: (w: Roam3dWorld) => (w.census().worn > 0 && w.census().drained > 0 ? null : `worn ${w.census().worn}, drained ${w.census().drained}`) }) },
  { name: 'feeding grounds: 2 columns moving every 50 steps, a patch every 2 steps', cfg: small(4, { grounds: 2, groundsHold: 50, patchEvery: 2 }), make: () => foundRoam3d(small(4, { grounds: 2, groundsHold: 50, patchEvery: 2 })), steps: 300 },
  { name: 'feeding grounds with both size rules, 16 columns held 1 step', cfg: small(6, { grounds: 16, groundsHold: 1, drain: 1, seal: 150, life: 200, wearShelter: 3 }), make: () => foundRoam3d(small(6, { grounds: 16, groundsHold: 1, drain: 1, seal: 150, life: 200, wearShelter: 3 })), steps: 200 },
  { name: 'drifting grounds: 4 grounds sliding a column every 3 steps (round the world), a patch every step', cfg: small(4, { grounds: 4, groundsHold: 1000000, groundsDrift: 3, patchEvery: 1 }), make: () => foundRoam3d(small(4, { grounds: 4, groundsHold: 1000000, groundsDrift: 3, patchEvery: 1 })), steps: 300 },
  { name: 'drifting grounds on top of holds, with both size rules, 16 grounds', cfg: small(6, { grounds: 16, groundsHold: 40, groundsDrift: 1, drain: 1, seal: 150, life: 200, wearShelter: 3 }), make: () => foundRoam3d(small(6, { grounds: 16, groundsHold: 40, groundsDrift: 1, drain: 1, seal: 150, life: 200, wearShelter: 3 })), steps: 200 },
  { name: 'control keys: thrust off, odd scent passes, sink 1, no recycling, patch radius 4', cfg: small(3, CTRL), make: () => foundRoam3d(small(3, CTRL)), steps: 150 },
  { name: 'pair across the wrap + bond stretched past 16 tiles', cfg: small(1, { startPatches: 0, size: 128, height: 32, cap: 256 }), make: wrapWorld, steps: 200 },
  { name: '64-cell single-bucket pileup (coincident pairs)', cfg: small(2, { startPatches: 0 }), make: pileWorld, steps: 60 },
  { name: 'long chain (1024 cells, hashed slots)', cfg: { ...defaultRoam3dConfig(), cap: 1024, startPatches: 0, matter: 1_000_000 }, make: () => chainWorld(1024, 1024), steps: 12, connected: true },
  { name: 'long chain (8192 cells = cap, hashed slots)', cfg: { ...defaultRoam3dConfig(), cap: 8192, startPatches: 0, matter: 1_000_000 }, make: () => chainWorld(8192, 8192), steps: 3, connected: true },
  { name: 'brace requests past cap (512 kept daughters at once, cap 1024)', cfg: braceCfg, make: braceWorld, steps: 3, watch: braceWatch, connected: true },
  { name: 'full world: winners and no free slot (divRank skipped)', cfg: fullCfg, make: fullWorld, steps: 6, watch: fullWatch },
  { name: 'death then slot reuse in one step', cfg: small(4, { startPatches: 0, life: undefined }), make: reuseWorld, steps: 6, watch: reuseWatch },
  { name: 'division rivals: two spots within 717', cfg: rivalCfg, make: () => rivalWorld(), steps: 4, watch: () => rivalWatch(), watchSelfCheck: rivalWatchSelfCheck },
  { name: 'boxed-in body (cancelling contact normals)', cfg: boxCfg, make: boxWorld, steps: 30 },
  { name: 'flow budget: a mother giving along nine links', cfg: starCfg, make: starWorld, steps: 6 },
  { name: 'step counter 0xfffffffe across the wrap (HUNT seal)', cfg: wrapCfg, make: wrapStepWorld, steps: 8, watch: wrapWatch },
  { name: 'lattice seam: keep at gx = i32 max, its place gx + 1 = i32 min held', cfg: seamCfg, make: seamHeldWorld, steps: 10, watch: seamHeldWatch },
  { name: 'lattice seam: lattice neighbours across both ends cover sides', cfg: seamExposedCfg, make: seamExposedWorld, steps: 20, watch: seamExposedWatch },
  { name: 'lattice seam: a daughter born across it gets the diagonal brace', cfg: seamCfg, make: seamBraceWorld, steps: 10, watch: seamBraceWatch },
  { name: 'short vectors: births from a mother (1, 0, 1) away and from a nearly vertical frame, repulsion 1 unit apart', cfg: shortCfg, make: shortWorld, steps: 10, watch: shortWatch },
  { name: 'fuzz: extreme accepted values, cids to 2^31, step across i32 max', cfg: fuzzCfgA, make: () => fuzzWorld(fuzzCfgA, 150, 0x7ffffff0, 12), steps: 200, watch: () => fuzzWatch(false) },
  { name: 'fuzz: extreme accepted values, HUNT seal, step across the u32 wrap', cfg: fuzzCfgB, make: () => fuzzWorld(fuzzCfgB, 150, 0xffffff9c, 60), steps: 200, watch: () => fuzzWatch(true) },
  { name: 'wearShelter 1 fuzz: engulf seal across the u32 wrap, life 600', cfg: fuzzCfgC, make: () => fuzzWorld(fuzzCfgC, 150, 0xffffff9c, 5), steps: 200, watch: () => { const f = fuzzWatch(true); return { before: (w: Roam3dWorld) => f.before(w), done: (w: Roam3dWorld) => f.done(w) ?? (w.census().worn > 0 ? null : 'no wear death under wearShelter') }; } },
  // ---- Stage 3B cube, fieldTiles, tall bond, and GPU fallback path cases
  { name: 'steer with both size rules and feeding grounds (every optional key on), seed 3', cfg: small(3, { steer: true, drain: 1, seal: 150, life: 200, wearShelter: 3, grounds: 2, groundsHold: 50 }), make: () => foundRoam3d(small(3, { steer: true, drain: 1, seal: 150, life: 200, wearShelter: 3, grounds: 2, groundsHold: 50 })), steps: 300 },
  { name: 'steer at fieldTiles 4 (64x64x32, seed 2): the body sum reads scent one 4-tile voxel either side', cfg: { ...midFt(2, 4), steer: true }, make: () => foundRoam3d({ ...midFt(2, 4), steer: true }), steps: 300 },
  { name: 'fieldTiles 4 (64x64x32, seed 1)', cfg: midFt(1, 4), make: () => foundRoam3d(midFt(1, 4)), steps: 600, pins: { 600: 'b7294542ecf405c4' }, batched: true },
  { name: 'fieldTiles 8 (64x64x32, seed 1)', cfg: midFt(1, 8), make: () => foundRoam3d(midFt(1, 8)), steps: 600, pins: { 600: '2620110d20ba9752' }, batched: true },
  { name: 'crowded multi-bucket field voxel (fieldTiles 4)', cfg: crowdedFt4Cfg, make: crowdedFt4World, steps: 4, watch: crowdedFt4Watch },
  { name: '512-tall vertical stretched bond (y=0 to y=524288)', cfg: tallBondCfg, make: tallBondWorld, steps: 20, watch: tallBondWatch, connected: true },
  { name: 'cube128 (128^3, cap 32768, fieldTiles 2)', cfg: roam3dConfigForWorld('cube128', 1), make: () => foundRoam3dWorld('cube128', 1), steps: 3, pins: { 3: 'c50b0de5c501131d' }, batched: true },
  { name: 'cube256 (256^3, cap 131072, fieldTiles 4)', cfg: roam3dConfigForWorld('cube256', 1), make: () => foundRoam3dWorld('cube256', 1), steps: 3, pins: { 3: 'f01194ad11fc5a34' }, batched: true },
  { name: 'cube512 (512^3, cap 131072, fieldTiles 8)', cfg: roam3dConfigForWorld('cube512', 1), make: () => foundRoam3dWorld('cube512', 1), steps: 3, pins: { 3: '8048c41b94e336c0' }, batched: true },
  { name: 'fallback divSort radix sort (W > 1024 winners, 31-bit cids)', cfg: radixDivCfg, make: radixDivWorld, steps: 2, watch: radixDivWatch },
  { name: 'fallback dieLabel SV (M > 1024 dirty survivors splitting + dieMode)', cfg: dieFallbackCfg, make: dieFallbackWorld, steps: 3, watch: dieFallbackWatch },
  { name: 'max-cap 131072-cell chain + die SV 8-hop split (131070 dirty survivors)', cfg: maxChainCfg, make: maxChainWorld, steps: 1, watch: maxChainWatch, connected: true },
];

// ------------------------------------------------------------------------------------------------ run

const selected = CASES.filter((tc) => !args.length || args.some((a) => tc.name.includes(a)));
// Element-wise largest dims over the selected cases: each GPU need grows with each dimension.
let needDims: Roam3dDims | undefined;
for (const tc of selected) {
  const d = roam3dDims(tc.cfg);
  if (!needDims) { needDims = { ...d }; continue; }
  const m = needDims as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(d)) {
    if (typeof v === 'number' && typeof m[k] === 'number') m[k] = Math.max(m[k] as number, v);
  }
}
({ device } = await requestRoam3dDevice(navigator.gpu, needDims));
device.addEventListener('uncapturederror', (e) => {
  console.error('WebGPU uncaptured error:', (e as GPUUncapturedErrorEvent).error.message);
  Deno.exit(1);
});

const t00 = performance.now();
const helpers = await helperSelfTest(device);
console.log(`helpers: ${helpers.checked} WGSL helper results equal int.ts / kernel.ts`);
if (helpers.failures.length) {
  for (const f of helpers.failures.slice(0, 20)) console.error('  ' + f);
  console.error('FAIL softroam3d_golden (helpers)');
  Deno.exit(1);
}
if (HELPERS_ONLY) Deno.exit(0);

/** The lowest-cid live slot of a set of cells. */
function lowestCidSlot(c: Roam3dCells, cap: number): number {
  let best = -1;
  for (let s = 0; s < cap; s++) if (c.alive[s] && (best < 0 || c.cid[s] < c.cid[best])) best = s;
  return best;
}

/** One body after the first label stage, on the CPU and on the GPU: one root, the slot of the lowest cid. */
async function oneRoot(tc: Case, gpu: Roam3dGpu, cpu: Roam3dWorld): Promise<string | null> {
  const cap = cpu.dims.cap;
  const w = restored(tc.cfg, cpu.snapshot());
  w.labelBodies();
  gpu.upload(cpu);
  gpu.runStage('labelBodies');
  const g = await gpu.readback();
  gpu.upload(cpu);
  for (const [who, c] of [['cpu', w.cells], ['gpu', g.cells]] as const) {
    const n = roam3dRootCount(c, cap);
    if (n !== 1) return `${who}: ${n} roots after the first label stage of a connected body`;
    const low = lowestCidSlot(c, cap);
    for (let s = 0; s < cap; s++) if (c.alive[s] && c.root[s] !== low) return `${who}: slot ${s} has root ${c.root[s]}, not ${low}`;
    const f = roam3dLabelFault(c, cap);
    if (f) return `${who}: ${f}`;
  }
  if (w.ccUnconverged !== 0) return 'cpu: the labelling did not converge';
  return null;
}

let total = 0;
let matched = 0;
for (const tc of CASES) {
  if (args.length && !args.some((a) => tc.name.includes(a))) continue;
  matched++;
  const t0 = performance.now();
  const cpu = tc.make();
  if (cpu.paramsKey !== new Roam3dWorld(tc.cfg).paramsKey) throw new Error(`${tc.name}: make() and cfg disagree`);
  const gpu = await Roam3dGpu.create(device, tc.cfg);
  checkStageList(tc.cfg, cpu.snapshot(), gpu.stages, 3);
  const start = cpu.snapshot();
  gpu.upload(cpu);
  if (tc.connected) {
    const why = await oneRoot(tc, gpu, cpu);
    if (why) { console.error(`FAIL ${tc.name}: ${why}`); Deno.exit(1); }
  }
  const selfWhy = tc.watchSelfCheck?.();
  if (selfWhy) { console.error(`FAIL ${tc.name}: watch self-check: ${selfWhy}`); Deno.exit(1); }
  const w = tc.watch?.();
  const fail = async (step: number, what: string, pre: Roam3dSnapshot | null) => {
    console.error(`FAIL ${tc.name}: ${what} at step ${step}`);
    if (pre) console.error('  ' + (await localize(tc.cfg, gpu, pre)));
    Deno.exit(1);
  };
  const g0 = await gpu.readback();
  const d0 = firstDiff(stateOf(cpu), g0, cpu.dims.cap);
  if (d0) await fail(0, `upload: ${d0}`, null);
  const r0 = await renderDiff(gpu, cpu);
  if (r0) await fail(0, `render pack after upload: ${r0}`, null);
  if (tc.pins?.[0] && cpu.digest() !== tc.pins[0]) await fail(0, `CPU digest ${cpu.digest()} is not the pin ${tc.pins[0]}`, null);
  for (let t = 1; t <= tc.steps; t++) {
    w?.before(cpu);
    const pre = cpu.snapshot();
    let g: Roam3dGpuState;
    if (PER_STAGE) {
      for (const st of gpu.stages) {
        cpuStage(cpu, st);
        gpu.runStage(st);
        const diff = firstDiff(stateOf(cpu), await gpu.readback(), cpu.dims.cap);
        if (diff) await fail(t, `stage ${st}: ${diff}`, null);
      }
      g = await gpu.readback();
    } else {
      cpu.stepOnce();
      gpu.step(1);
      g = await gpu.readback();
      const cd = cpu.digest();
      if (digestOf(g) !== cd) await fail(t, `digest cpu ${cd} gpu ${digestOf(g)}: ${firstDiff(stateOf(cpu), g, cpu.dims.cap)}`, pre);
    }
    // Checks apart from the shared labelling: the CPU's own convergence test, and union-find on the GPU's roots.
    if (cpu.ccUnconverged !== 0) await fail(t, `the CPU labelling did not converge (${cpu.ccUnconverged} times)`, null);
    const lf = roam3dLabelFault(g.cells, cpu.dims.cap);
    if (lf) await fail(t, `GPU labels: ${lf}`, null);
    if (tc.pins?.[t] && cpu.digest() !== tc.pins[t]) await fail(t, `CPU digest ${cpu.digest()} is not the pin ${tc.pins[t]}`, null);
    if (cpu.residual() !== 0) await fail(t, `CPU residual ${cpu.residual()}`, null);
  }
  const rd = await renderDiff(gpu, cpu);
  if (rd) await fail(tc.steps, `render pack after step(1): ${rd}`, null);
  const why = w?.done(cpu);
  if (why) await fail(tc.steps, `the case missed its path: ${why}`, null);
  const gc = await gpu.census();
  const cc = cpu.census();
  if (gc.residual !== 0) await fail(tc.steps, `GPU residual ${gc.residual}`, null);
  if (gc.step !== cc.step || gc.cells !== cc.cells || gc.bodies !== cc.bodies || gc.largestBody !== cc.largest || gc.offFloor !== cc.offFloor) {
    await fail(tc.steps, `GPU census ${JSON.stringify(gc)} differs from CPU census {step:${cc.step}, cells:${cc.cells}, bodies:${cc.bodies}, largest:${cc.largest}, offFloor:${cc.offFloor}}`, null);
  }
  let batched = '';
  if (tc.batched) {
    gpu.upload(restored(tc.cfg, start));
    gpu.step(tc.steps, 16);
    const g = await gpu.readback();
    if (digestOf(g) !== cpu.digest()) await fail(tc.steps, `batched step(${tc.steps}) digest ${digestOf(g)} is not the CPU's ${cpu.digest()}`, null);
    batched = `, batched step(${tc.steps}) equal`;
  }
  gpu.destroy();
  total += tc.steps;
  console.log(`ok ${tc.name}: ${tc.steps} steps equal${PER_STAGE ? ' after every stage' : ''} (digest ${cpu.digest()}, ${gc.cells} cells, ${gc.bodies} bodies, max ${gc.largestBody}${batched}) in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}
if (args.length && matched === 0) {
  console.error(`FAIL softroam3d_golden: no case matches ${args.map((a) => JSON.stringify(a)).join(', ')}`);
  Deno.exit(2);
}
if (total === 0) {
  console.error('FAIL softroam3d_golden: no step was compared');
  Deno.exit(2);
}
console.log(`PASS softroam3d_golden: ${matched} cases, ${total} steps compared (digest and labels every step) in ${((performance.now() - t00) / 1000).toFixed(1)} s`);
