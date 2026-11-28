// Soft Roam 3D: the WebGPU twin (packages/softroam3d-gpu) against the CPU reference (packages/softroam3d-ref), bit for bit.
//
//   deno run -A --no-lock tests/deno/softroam3d_golden.ts [name-substring ...] [--per-stage] [--helpers-only]
//
// Each case founds (or builds) a world on the CPU, uploads it to the GPU, then steps both together and compares the full
// state digest after EVERY step (and after every stage with --per-stage). On the first mismatch it reruns that step from
// the CPU's pre-step state stage by stage, prints the first stage and the first differing field and slot (or voxel) with
// both values, and exits 1. The pinned digests of packages/softroam3d-ref/test/pins.test.ts are asserted too.
// Needs a real GPU (native WebGPU).
import {
  CELL_FIELDS, defaultRoam3dConfig, foundRoam3d, packRenderCells, R3_PLANS, R3_RENDER_STRIDE, Roam3dWorld, roam3dDigest,
  type Roam3dConfig, type Roam3dFounder, type Roam3dSnapshot,
} from '@bl/softroam3d-ref';
import { helperSelfTest, Roam3dGpu, type Roam3dGpuState, type Roam3dStage } from '@bl/softroam3d-gpu';

const args = Deno.args.filter((a) => !a.startsWith('--'));
const PER_STAGE = Deno.args.includes('--per-stage');
const HELPERS_ONLY = Deno.args.includes('--helpers-only');

const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
if (!adapter) throw new Error('softroam3d_golden: no WebGPU adapter');
const device = await adapter.requestDevice();
device.addEventListener('uncapturederror', (e) => {
  console.error('WebGPU uncaptured error:', (e as GPUUncapturedErrorEvent).error.message);
  Deno.exit(1);
});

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
  1: { 0: '5444f19552f1a7dc', 100: '976898914fbb3d51', 400: '5cb79c91e728d61d' },
  2: { 0: '3110ce277104ae51', 100: 'c590987a0cc5c000', 400: '36c5b17d6136559b' },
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

/** Two ready one-cell bodies facing each other two tiles apart: their birth spots coincide, so one must yield. */
const rivalCfg = small(5, { startPatches: 0, life: undefined });
function rivalWorld(): Roam3dWorld {
  const w = new Roam3dWorld(rivalCfg);
  const [a, b] = w.found([
    { ...still, turn: -512, x: 10000, y: 8000, z: 10000, plan: R3_PLANS.speck, family: 1, store: 220 },
    { ...still, turn: -512, x: 12048, y: 8000, z: 10000, plan: R3_PLANS.speck, family: 2, store: 220 },
  ]);
  const c = w.cells;
  c.yaw[a] = 0; c.yaw[b] = 512; c.orient[a] = 0; c.orient[b] = 0;
  return w;
}
const rivalWatch = () => ({
  before() {},
  done(w: Roam3dWorld) { return w.census().divisions >= 1 && w.liveSlots().length >= 3 ? null : 'no contest was settled'; },
});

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

const CASES: Case[] = [
  { name: 'small aquarium 32x32x16, seed 1', cfg: small(1), make: () => foundRoam3d(small(1)), steps: 400, pins: PINS_SMALL[1], batched: true },
  { name: 'small aquarium 32x32x16, seed 2', cfg: small(2), make: () => foundRoam3d(small(2)), steps: 400, pins: PINS_SMALL[2] },
  { name: 'default aquarium 128x128x32, seed 1', cfg: defaultRoam3dConfig(), make: () => foundRoam3d(defaultRoam3dConfig()), steps: 220, pins: { 50: '6d4eb42083f1a54c' } },
  { name: 'HUNT (kinds, drain, sight, half-bite shells), seed 1', cfg: small(1, HUNT), make: () => foundRoam3d(small(1, HUNT)), steps: 600, pins: { 600: 'ad20fdd0563e06fe' }, watch: huntWatch },
  { name: 'control keys: thrust off, odd scent passes, sink 1, no recycling, patch radius 4', cfg: small(3, CTRL), make: () => foundRoam3d(small(3, CTRL)), steps: 150 },
  { name: 'pair across the wrap + bond stretched past 16 tiles', cfg: small(1, { startPatches: 0, size: 128, height: 32, cap: 256 }), make: wrapWorld, steps: 200 },
  { name: '64-cell single-bucket pileup (coincident pairs)', cfg: small(2, { startPatches: 0 }), make: pileWorld, steps: 60 },
  { name: 'long chain (1024 cells, hashed slots)', cfg: { ...defaultRoam3dConfig(), cap: 1024, startPatches: 0, matter: 1_000_000 }, make: () => chainWorld(1024, 1024), steps: 12 },
  { name: 'long chain (8192 cells = cap, hashed slots)', cfg: { ...defaultRoam3dConfig(), cap: 8192, startPatches: 0, matter: 1_000_000 }, make: () => chainWorld(8192, 8192), steps: 3 },
  { name: 'death then slot reuse in one step', cfg: small(4, { startPatches: 0, life: undefined }), make: reuseWorld, steps: 6, watch: reuseWatch },
  { name: 'division rivals: two spots within 717', cfg: rivalCfg, make: rivalWorld, steps: 4, watch: rivalWatch },
  { name: 'boxed-in body (cancelling contact normals)', cfg: boxCfg, make: boxWorld, steps: 30 },
  { name: 'flow budget: a mother giving along nine links', cfg: starCfg, make: starWorld, steps: 6 },
  { name: 'step counter 0xfffffffe across the wrap (HUNT seal)', cfg: wrapCfg, make: wrapStepWorld, steps: 8, watch: wrapWatch },
];

// ------------------------------------------------------------------------------------------------ run

const t00 = performance.now();
const helpers = await helperSelfTest(device);
console.log(`helpers: ${helpers.checked} WGSL helper results equal int.ts / kernel.ts`);
if (helpers.failures.length) {
  for (const f of helpers.failures.slice(0, 20)) console.error('  ' + f);
  console.error('FAIL softroam3d_golden (helpers)');
  Deno.exit(1);
}
if (HELPERS_ONLY) Deno.exit(0);

let total = 0;
for (const tc of CASES) {
  if (args.length && !args.some((a) => tc.name.includes(a))) continue;
  const t0 = performance.now();
  const cpu = tc.make();
  if (cpu.paramsKey !== new Roam3dWorld(tc.cfg).paramsKey) throw new Error(`${tc.name}: make() and cfg disagree`);
  const gpu = await Roam3dGpu.create(device, tc.cfg);
  checkStageList(tc.cfg, cpu.snapshot(), gpu.stages, 3);
  const start = cpu.snapshot();
  gpu.upload(cpu);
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
    if (PER_STAGE) {
      for (const st of gpu.stages) {
        cpuStage(cpu, st);
        gpu.runStage(st);
        const diff = firstDiff(stateOf(cpu), await gpu.readback(), cpu.dims.cap);
        if (diff) await fail(t, `stage ${st}: ${diff}`, null);
      }
    } else {
      cpu.stepOnce();
      gpu.step(1);
      const g = await gpu.readback();
      const cd = cpu.digest();
      if (digestOf(g) !== cd) await fail(t, `digest cpu ${cd} gpu ${digestOf(g)}: ${firstDiff(stateOf(cpu), g, cpu.dims.cap)}`, pre);
    }
    if (tc.pins?.[t] && cpu.digest() !== tc.pins[t]) await fail(t, `CPU digest ${cpu.digest()} is not the pin ${tc.pins[t]}`, null);
    if (cpu.residual() !== 0) await fail(t, `CPU residual ${cpu.residual()}`, null);
  }
  const rd = await renderDiff(gpu, cpu);
  if (rd) await fail(tc.steps, `render pack after step(1): ${rd}`, null);
  const why = w?.done(cpu);
  if (why) await fail(tc.steps, `the case missed its path: ${why}`, null);
  const gc = await gpu.census();
  if (gc.residual !== 0) await fail(tc.steps, `GPU residual ${gc.residual}`, null);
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
  console.log(`ok ${tc.name}: ${tc.steps} steps equal${PER_STAGE ? ' after every stage' : ''} (digest ${cpu.digest()}, ${gc.cells} cells, ${gc.bodies} bodies${batched}) in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}
console.log(`PASS softroam3d_golden: ${total} steps compared (digest every step) in ${((performance.now() - t00) / 1000).toFixed(1)} s`);
