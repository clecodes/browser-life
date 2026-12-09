/**
 * DOM & WebGPU/CPU engine controller for Stage 2 (Reef solid phase R + 3 guilds) and Stage 3
 * (Uncapped modular cassette genomes + phage transduction + inducible SWITCH) on /oligomer/.
 * Reuses the page's shared canvas, charts, legend, transport and inspector cleanly without
 * touching Phase A or Phase B2 state or tests.
 */

import {
  CASSETTE_NAMES,
  type CassetteKernelRef,
  observeCassetteTotalMatter,
  observeCassettes,
} from './cassette-kernel.ts';
import { CassetteGpuSim } from './cassette-gpu.ts';
import {
  CPU_BUDGET_MS,
  ENGINE_PACES,
  ENGINE_SIZES,
  ENGINE_TEXT,
  type EngineKind,
  type EngineMode,
  acquireDevice,
  onDeviceError,
  onDeviceLost,
} from './droplet-engine.ts';
import { DropletGpuSim } from './droplets-gpu.ts';
import { type DropletKernelRef, type ReefConfig, observeReef, observeTotalMatter } from './droplets-kernel.ts';
import { dropletBufferSize, dropletMax, dropletRampScale } from './droplet-render.ts';
import { DROPLET_CENSUS_EVERY, clipSteps, parseSeed } from './droplet-run.ts';
import {
  CASSETTE_PALETTE,
  type EcologyChannel,
  type EcologySource,
  GUILD_COLOURS,
  GUILD_NAMES,
  REEF_COLOUR,
  Stage2SnapshotHolder,
  Stage3SnapshotHolder,
  ecologyHeading,
  ecologyInspectRows,
  ecologySourceOfStage2Ref,
  ecologySourceOfStage3Ref,
  ecologyTileSpeech,
  genomeLengthColour,
  renderEcologyChem,
  renderEcologyEcosystem,
  renderEcologyLens,
  renderEcologyPhage,
} from './ecology-render.ts';
import {
  ECOLOGY_WORLD_OPTIONS,
  type EcologyWorldId,
  buildEcologyWorld,
  ecologyIdOfValue,
  ecologyOptionById,
  isEcologyOptionValue,
} from './ecology-worlds.ts';
import { WALL_COLOUR_NAMES, WALL_NAMES, WALL_PALETTE, rampInto, stepTile, tileAt, zoomFor } from './render.ts';
import { RingBuffer } from './viewer-observer.ts';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = el<HTMLCanvasElement>('world'), overlay = el<HTMLCanvasElement>('overlay');
const ctx = canvas.getContext('2d')!, octx = overlay.getContext('2d')!;
const playBtn = el<HTMLButtonElement>('play'), stepBtn = el<HTMLButtonElement>('step');
const startSel = el<HTMLSelectElement>('start'), seedInput = el<HTMLInputElement>('seed');
const esizeSel = el<HTMLSelectElement>('esize'), eviewSel = el<HTMLSelectElement>('eview'), echemSel = el<HTMLSelectElement>('echem');
const epaceSel = el<HTMLSelectElement>('epace'), engineSel = el<HTMLSelectElement>('engine-mode');
const live = el<HTMLElement>('live');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const say = (t: string) => { live.textContent = t; };
const rgb = (c: ArrayLike<number>) => `rgb(${c[0]},${c[1]},${c[2]})`;
const fmt = (n: number) => n.toLocaleString('en-US');

export const isEcologyWorld = (v: string): boolean => isEcologyOptionValue(v);

// Populate the dedicated optgroup for Stage 2 & Stage 3 worlds
for (const o of ECOLOGY_WORLD_OPTIONS) {
  const opt = document.createElement('option');
  opt.value = o.value;
  opt.textContent = o.label;
  el('start-ecology').append(opt);
}

// ---- unified WebGPU / CPU engine for Stage 2 & Stage 3 -----------------------------------------

interface EcologyEngine {
  readonly stage: 2 | 3;
  readonly kind: EngineKind;
  readonly width: number;
  readonly height: number;
  readonly initTotalMatter: bigint;
  readonly source: EcologySource;
  readonly step: number;
  readonly device: GPUDevice | null;
  advance(n: number, budgetMs?: number): Promise<number>;
  destroy(): Promise<void>;
}

class CpuEcologyEngine implements EcologyEngine {
  readonly stage: 2 | 3;
  readonly kind = 'cpu' as const;
  readonly width: number;
  readonly height: number;
  readonly initTotalMatter: bigint;
  readonly source: EcologySource;
  readonly device = null;
  private readonly ref: DropletKernelRef | CassetteKernelRef;

  constructor(
    stage: 2 | 3,
    ref: DropletKernelRef | CassetteKernelRef,
    source: EcologySource,
  ) {
    this.stage = stage;
    this.ref = ref;
    this.width = ref.cfg.width;
    this.height = ref.cfg.height;
    this.initTotalMatter = ref.initTotalMatter;
    this.source = source;
  }
  get step(): number { return this.ref.stepCount; }
  advance(n: number, budgetMs = Infinity): Promise<number> {
    const t0 = performance.now();
    let k = 0;
    while (k < n) {
      this.ref.step();
      k++;
      if (performance.now() - t0 >= budgetMs) break;
    }
    return Promise.resolve(k);
  }
  destroy(): Promise<void> { return Promise.resolve(); }
}

class GpuEcologyEngine implements EcologyEngine {
  readonly stage: 2 | 3;
  readonly kind = 'gpu' as const;
  readonly width: number;
  readonly height: number;
  readonly initTotalMatter: bigint;
  readonly device: GPUDevice;
  private readonly sim: DropletGpuSim | CassetteGpuSim;
  private readonly holder: Stage2SnapshotHolder | Stage3SnapshotHolder;
  private inflight: Promise<unknown> | null = null;
  private dead = false;
  private destroying: Promise<void> | null = null;

  private constructor(
    stage: 2 | 3,
    device: GPUDevice,
    sim: DropletGpuSim | CassetteGpuSim,
    holder: Stage2SnapshotHolder | Stage3SnapshotHolder,
    initTotalMatter: bigint,
  ) {
    this.stage = stage;
    this.device = device;
    this.sim = sim;
    this.holder = holder;
    this.width = holder.width;
    this.height = holder.height;
    this.initTotalMatter = initTotalMatter;
  }

  static async createStage2(
    device: GPUDevice,
    ref: DropletKernelRef,
    guildMeta: Pick<ReefConfig, 'kCalcify' | 'kBore'>,
  ): Promise<GpuEcologyEngine> {
    const sim = new DropletGpuSim(device, ref.cfg);
    try {
      sim.uploadFromRef(ref);
      const snap = await sim.readback();
      return new GpuEcologyEngine(
        2,
        device,
        sim,
        new Stage2SnapshotHolder(ref.cfg.width, ref.cfg.height, snap, guildMeta),
        ref.initTotalMatter,
      );
    } catch (e) {
      try { sim.destroy(); } catch { /* ignore */ }
      throw e;
    }
  }

  static async createStage3(device: GPUDevice, ref: CassetteKernelRef): Promise<GpuEcologyEngine> {
    const sim = new CassetteGpuSim(device, ref.cfg);
    try {
      sim.uploadFromRef(ref);
      const snap = await sim.readback();
      return new GpuEcologyEngine(
        3,
        device,
        sim,
        new Stage3SnapshotHolder(ref.cfg.width, ref.cfg.height, snap),
        ref.initTotalMatter,
      );
    } catch (e) {
      try { sim.destroy(); } catch { /* ignore */ }
      throw e;
    }
  }

  get source(): EcologySource { return this.holder; }
  get step(): number { return this.holder.current.step; }

  advance(n: number): Promise<number> {
    if (this.inflight) throw new Error('advance while a readback is in flight');
    if (this.dead) return Promise.reject(new Error('engine destroyed'));
    const p = (async () => {
      this.sim.step(n);
      const snap = await this.sim.readback();
      if (this.dead) return 0;
      (this.holder as { current: unknown }).current = snap;
      return n;
    })();
    this.inflight = p;
    const clear = () => { if (this.inflight === p) this.inflight = null; };
    p.then(clear, clear);
    return p;
  }

  destroy(): Promise<void> {
    if (this.destroying) return this.destroying;
    this.dead = true;
    this.destroying = (async () => {
      if (this.inflight) { try { await this.inflight; } catch { /* ignore */ } }
      try { this.sim.destroy(); } catch { /* ignore */ }
    })();
    return this.destroying;
  }
}

// ---- telemetry & session -----------------------------------------------------------------------

interface EcologyCensus {
  readonly step: number;
  readonly stage: 2 | 3;
  readonly livingW: number;
  readonly reefMassFrac: number;
  // Stage 2 fields
  readonly guildShares: readonly number[]; // [B, D, Bo]
  readonly guildD1: number;
  readonly shelteredFrac: number;
  // Stage 3 fields
  readonly meanLength: number;
  readonly maxLength: number;
  readonly activeGenotypes: number;
  readonly genotypeD1: number;
  readonly cargoFrac: number;
  readonly cassetteShares: readonly number[]; // normalized shares of 8 cassettes
  readonly cassetteCopies: readonly number[];
  readonly cumulativeNovel: number;
}

function sampleEcologyCensus(src: EcologySource, step: number, seenGenotypes: Set<number>): EcologyCensus {
  if (src.stage === 2) {
    const obs = observeReef(src.A, src.F, src.W, src.P, src.R, src.width, src.height, src.guildMeta!);
    return {
      step,
      stage: 2,
      livingW: obs.totalLivingW,
      reefMassFrac: obs.reefMassFraction,
      guildShares: [obs.builderShare, obs.dwellerShare, obs.borerShare],
      guildD1: obs.guildHillD1,
      shelteredFrac: obs.shelteredBiomassFraction,
      meanLength: 0,
      maxLength: 0,
      activeGenotypes: 0,
      genotypeD1: 0,
      cargoFrac: 0,
      cassetteShares: [],
      cassetteCopies: [],
      cumulativeNovel: 0,
    };
  }
  const obs = observeCassettes(src.A, src.F, src.W, src.P, src.R, src.G!, src.PT!);
  for (const g of obs.activeGenotypes) seenGenotypes.add(g);
  const copySum = obs.meanCassetteCopies.reduce((a, b) => a + b, 0);
  const cassetteShares = obs.meanCassetteCopies.map((v) => (copySum > 0 ? v / copySum : 0));
  return {
    step,
    stage: 3,
    livingW: obs.totalLivingW,
    reefMassFrac: obs.reefMassFraction,
    guildShares: [],
    guildD1: 0,
    shelteredFrac: 0,
    meanLength: obs.meanGenomeLength,
    maxLength: obs.maxGenomeLength,
    activeGenotypes: obs.activeGenotypeCount,
    genotypeD1: obs.genotypeHillD1,
    cargoFrac: obs.transductionCargoFraction,
    cassetteShares,
    cassetteCopies: obs.meanCassetteCopies,
    cumulativeNovel: seenGenotypes.size,
  };
}

function ecologyResidual(src: EcologySource, init: bigint): bigint {
  return src.stage === 2
    ? observeTotalMatter(src.A, src.F, src.W, src.P, src.R) - init
    : observeCassetteTotalMatter(src.A, src.F, src.W, src.P, src.R) - init;
}

interface EcoRunOpts {
  readonly id: EcologyWorldId;
  readonly size: number;
  readonly seed: number;
  readonly engineMode: EngineMode;
  readonly restarted?: boolean;
}

class EcologySession {
  readonly engine: EcologyEngine;
  readonly opts: EcoRunOpts;
  readonly text: string;
  readonly ring = new RingBuffer<EcologyCensus>(200);
  readonly seenGenotypes = new Set<number>();
  latest: EcologyCensus;
  res: bigint;
  resStep: number;
  constructor(engine: EcologyEngine, opts: EcoRunOpts, text: string) {
    this.engine = engine;
    this.opts = opts;
    this.text = text;
    this.latest = sampleEcologyCensus(engine.source, engine.step, this.seenGenotypes);
    this.res = ecologyResidual(engine.source, engine.initTotalMatter);
    this.resStep = engine.step;
  }
  get step(): number { return this.engine.step; }
  get size(): number { return this.engine.width; }
  get kind(): EngineKind { return this.engine.kind; }
  get stage(): 2 | 3 { return this.engine.stage; }
}

// ---- controller --------------------------------------------------------------------------------

let active = false;
let gen = 0;
let session: EcologySession | null = null;
let paused = true;
let busy = false;
let currentOptsState: EcoRunOpts | null = null;
let chain: Promise<void> = Promise.resolve();
let selected: number | null = null;
let kindShown: EngineKind | null = null;
let announced: object | null = null;
let img = new ImageData(1, 1), zoom = 1, sub = 4;
const off = document.createElement('canvas'), offCtx = off.getContext('2d')!;
let pScale = 8;
const chemScale: Record<EcologyChannel, number> = { food: 64, waste: 64, reef: 128 };
let drawnStep = -1, drawnView = '', chartsStep = -1;
let pendingNote = '';

function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const r = chain.then(fn, fn);
  chain = r.then(() => undefined, () => undefined);
  return r;
}

async function buildEngine(opts: EcoRunOpts): Promise<{ engine: EcologyEngine; text: string }> {
  const useGpu = opts.engineMode === 'auto' && !opts.restarted && (await acquireDevice()) !== null;
  const want: EngineKind = useGpu ? 'gpu' : 'cpu';
  const ok = (k: EngineKind, n: number) => ENGINE_SIZES[k].sizes.includes(n);
  let size = ok(want, opts.size) ? opts.size : ENGINE_SIZES[want].default;

  const makeCpu = (sz: number, text: string) => {
    const built = buildEcologyWorld(opts.id, sz, opts.seed);
    if (built.stage === 2) {
      return { engine: new CpuEcologyEngine(2, built.ref, ecologySourceOfStage2Ref(built.ref, built.guildMeta)), text };
    }
    return { engine: new CpuEcologyEngine(3, built.ref, ecologySourceOfStage3Ref(built.ref)), text };
  };

  if (opts.restarted) return makeCpu(size, ENGINE_TEXT.restarted);
  if (opts.engineMode === 'cpu') return makeCpu(size, ENGINE_TEXT.chosen);
  const device = await acquireDevice();
  if (!device) return makeCpu(ok('cpu', size) ? size : ENGINE_SIZES.cpu.default, ENGINE_TEXT.noGpu);

  const built = buildEcologyWorld(opts.id, size, opts.seed);
  let engine: GpuEcologyEngine | null = null;
  let failure = '';
  device.pushErrorScope('validation');
  try {
    engine = built.stage === 2
      ? await GpuEcologyEngine.createStage2(device, built.ref, built.guildMeta)
      : await GpuEcologyEngine.createStage3(device, built.ref);
  } catch (e) {
    failure = e instanceof Error ? e.message : String(e);
  }
  const scopeErr = await device.popErrorScope();
  if (scopeErr && !failure) failure = scopeErr.message;
  if (failure) {
    if (engine) await engine.destroy();
    const cpuSize = ok('cpu', size) ? size : ENGINE_SIZES.cpu.default;
    return makeCpu(cpuSize, ENGINE_TEXT.failedStart(failure));
  }
  return { engine: engine!, text: ENGINE_TEXT.gpu };
}

function resetRun(opts: EcoRunOpts, notice?: string): Promise<void> {
  const mine = ++gen;
  const old = session;
  paused = true;
  session = null;
  currentOptsState = opts;
  sync();
  return exclusive(async () => {
    if (old) await old.engine.destroy();
    if (mine !== gen) return;
    let built: { engine: EcologyEngine; text: string };
    try {
      built = await buildEngine(opts);
    } catch (e) {
      if (mine === gen) {
        pendingNote = `The world could not be built: ${e instanceof Error ? e.message : String(e)}`;
        say(pendingNote);
      }
      return;
    }
    if (mine !== gen) { await built.engine.destroy(); return; }
    session = new EcologySession(built.engine, { ...opts, size: built.engine.width }, built.text);
    currentOptsState = session.opts;
    if (notice) { pendingNote = notice; say(notice); }
    sync();
  });
}

function fallback(why: string, device?: GPUDevice): void {
  const cur = currentOptsState;
  if (!cur) return;
  if (device && (!session || session.engine.device !== device)) return;
  if (!device && session?.engine.kind === 'cpu') return;
  void resetRun(
    { ...cur, size: 0, engineMode: 'cpu', restarted: true },
    `The graphics card stopped (${why.slice(0, 120)}). Restarted this world from step 0 on the processor.`,
  );
}

onDeviceLost((device, why) => { if (active) fallback(why, device); });
onDeviceError((device, why) => { if (active) fallback(why, device); });

async function advanceInner(n: number, budgetMs: number | undefined, exact: boolean): Promise<boolean> {
  const s = session, mine = gen;
  if (!s) return false;
  let taken = 0;
  try {
    taken = await s.engine.advance(clipSteps(n, s.engine.step), budgetMs);
  } catch (e) {
    if (mine === gen && s === session && s.engine.kind === 'gpu') fallback(e instanceof Error ? e.message : String(e));
    return false;
  }
  if (mine !== gen || s !== session || taken === 0) return false;
  const step = s.engine.step;
  if (step % DROPLET_CENSUS_EVERY === 0) {
    const row = sampleEcologyCensus(s.engine.source, step, s.seenGenotypes);
    s.ring.push(row);
    s.latest = row;
    s.res = ecologyResidual(s.engine.source, s.engine.initTotalMatter);
    s.resStep = step;
  } else if (exact) {
    s.res = ecologyResidual(s.engine.source, s.engine.initTotalMatter);
    s.resStep = step;
  }
  sync();
  return true;
}

// ---- drawing & UI sync -------------------------------------------------------------------------

function viewNoteFor(stage: 2 | 3, view: string): string {
  if (view === 'lens') {
    return stage === 2
      ? 'Droplets coloured by ecological guild — cyan Builders (calcify reef), gold Crevice-Dwellers (no tax), pink Reef-Borers (mine reef back to fuel) — over warm mineral reef R.'
      : 'Droplets coloured by modular genome length L (indigo L=1 -> teal L=3 -> emerald L=5 -> gold L>=8) over warm mineral reef R.';
  }
  if (view === 'phage') {
    return stage === 3
      ? 'Dimmed droplets and subtle reef with bright dots for specialist phage. Brightened dots carry packaged host cassette cargo (PT > 0) for horizontal transduction.'
      : 'Dimmed droplets and subtle reef with bright dots showing specialist phage density coloured by target pattern.';
  }
  if (view === 'chem') {
    return 'Per-square field heatmap (food F, loose leftovers A, or solid mineral reef R) with droplet cores marked by a coloured dot.';
  }
  return 'Living droplets in their 6 surface-pattern colours over warm mineral limestone reef R (squares holding both show a mineral rim around the droplet core).';
}

function drawSelection(): void {
  octx.clearRect(0, 0, overlay.width, overlay.height);
  if (selected === null || !session) return;
  const t = sub * zoom, w = session.engine.width, x = (selected % w) * t, y = Math.floor(selected / w) * t;
  octx.lineWidth = 2; octx.strokeStyle = '#000'; octx.strokeRect(x + 0.5, y + 0.5, t - 1, t - 1);
  octx.lineWidth = 1; octx.strokeStyle = '#fff'; octx.strokeRect(x + 1.5, y + 1.5, t - 3, t - 3);
}

function draw(advance: boolean): void {
  const s = session;
  if (!s) return;
  const src = s.engine.source, view = eviewSel.value;
  if (view === 'lens') {
    renderEcologyLens(src, img.data);
    el('scale').textContent = '';
  } else if (view === 'phage') {
    const mx = dropletMax(src.P);
    pScale = advance ? dropletRampScale(mx, pScale, 8) : Math.max(pScale, mx, 8);
    renderEcologyPhage(src, img.data, pScale);
    el('scale').textContent = `phage: dots from ${Math.ceil(pScale / 8)} up to ${Math.round(pScale)} per square`;
  } else if (view === 'chem') {
    const ch = echemSel.value as EcologyChannel;
    const arr = ch === 'food' ? src.F : ch === 'waste' ? src.A : src.R;
    const mx = dropletMax(arr);
    const floor = ch === 'reef' ? 128 : 64;
    chemScale[ch] = advance ? dropletRampScale(mx, chemScale[ch], floor) : Math.max(chemScale[ch], mx, floor);
    renderEcologyChem(src, img.data, ch, chemScale[ch]);
    const lm = el('legend').querySelector('#legend-max');
    if (lm) lm.textContent = String(Math.round(chemScale[ch]));
    el('scale').textContent = `scale: up to ${Math.round(chemScale[ch])} per square (${ch})`;
  } else {
    renderEcologyEcosystem(src, img.data);
    el('scale').textContent = '';
  }
  offCtx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(off, 0, 0, canvas.width, canvas.height);
  drawSelection();
  drawnStep = s.step;
  drawnView = `${s.stage}:${view}:${echemSel.value}`;
}

function buildLegend(): void {
  const stage: 2 | 3 = session ? session.stage : ecologyOptionById(ecologyIdOfValue(startSel.value)).stage;
  const view = eviewSel.value, items: string[] = [];
  const sw = (style: string, text: string) => `<li><i class="sw" style="${style}"></i>${text}</li>`;
  if (view === 'lens') {
    if (stage === 2) {
      GUILD_COLOURS.forEach((c, i) => items.push(sw(`background:${rgb(c)}`, GUILD_NAMES[i])));
    } else {
      const stops = [1, 3, 5, 8].map((L) => { const c: [number, number, number] = [0, 0, 0]; genomeLengthColour(L, c); return rgb(c); });
      items.push(`<li><i class="sw ramp" style="background:linear-gradient(90deg,${stops.join(',')})"></i>Genome length L = 1 (indigo) to 8+ (gold)</li>`);
    }
    items.push(sw(`background:${rgb(REEF_COLOUR)}`, 'Mineral reef solid (R)'));
  } else if (view === 'phage') {
    WALL_PALETTE.forEach((c, i) => items.push(sw(`background:${rgb(c)}`, `phage of ${WALL_NAMES[i]} (${WALL_COLOUR_NAMES[i]})`)));
    if (stage === 3) items.push(sw('background:#ffffff', 'brightened dot: phage carrying transducing cassette cargo (PT > 0)'));
  } else if (view === 'chem') {
    const ch = echemSel.value as EcologyChannel;
    const stops = [0, 0.25, 0.5, 0.75, 1].map((t) => { const d = [0, 0, 0]; rampInto(t, d); return rgb(d); });
    items.push(`<li><i class="sw ramp" style="background:linear-gradient(90deg,${stops.join(',')})"></i>0 to max <span id="legend-max">${Math.round(chemScale[ch])}</span> (${ch}; dot inside core = main droplet pattern)</li>`);
  } else {
    WALL_PALETTE.forEach((c, i) => items.push(sw(`background:${rgb(c)}`, `${WALL_NAMES[i]} ${WALL_COLOUR_NAMES[i]}`)));
    items.push(sw(`background:${rgb(REEF_COLOUR)}`, 'Mineral reef solid (R)'));
  }
  el('legend').innerHTML = items.join('');
}

function drawCharts(): void {
  const hist = el<HTMLCanvasElement>('history'), h2 = el<HTMLCanvasElement>('history2'), h3 = el<HTMLCanvasElement>('history3');
  const s = session, rows = s ? s.ring.toArray() : [], n = rows.length;
  const stage: 2 | 3 = s ? s.stage : ecologyOptionById(ecologyIdOfValue(startSel.value)).stage;
  const c = hist.getContext('2d')!;
  c.fillStyle = '#101b21'; c.fillRect(0, 0, hist.width, hist.height);

  rows.forEach((r, j) => {
    let y = hist.height;
    if (stage === 2) {
      for (let g = 0; g < 3; g++) {
        const h = (r.guildShares[g] ?? 0) * hist.height;
        c.fillStyle = rgb(GUILD_COLOURS[g]);
        c.fillRect(j * 3, y - h, 3, h);
        y -= h;
      }
    } else {
      for (let k = 0; k < CASSETTE_NAMES.length; k++) {
        const h = (r.cassetteShares[k] ?? 0) * hist.height;
        c.fillStyle = rgb(CASSETTE_PALETTE[k]);
        c.fillRect(j * 3, y - h, 3, h);
        y -= h;
      }
    }
  });

  const line = (cv: HTMLCanvasElement, f: (r: (typeof rows)[number]) => number, lo: number, hi: number, colour: string) => {
    const g = cv.getContext('2d')!;
    g.fillStyle = '#101b21'; g.fillRect(0, 0, cv.width, cv.height);
    g.strokeStyle = colour; g.lineWidth = 1.5; g.beginPath();
    rows.forEach((r, j) => {
      const y = cv.height - 4 - ((f(r) - lo) / Math.max(1e-9, hi - lo)) * (cv.height - 8);
      if (j) g.lineTo(j * 3 + 1.5, y); else g.moveTo(j * 3 + 1.5, y);
    });
    g.stroke();
  };

  const maxW = Math.max(10000, ...rows.map((r) => r.livingW));
  line(h2, (r) => r.livingW, 0, maxW, '#cfd8dc');
  el('h2-note').textContent = `Living wall W: 0 to ${fmt(maxW)}`;

  if (stage === 2) {
    const maxR = Math.max(2, ...rows.map((r) => r.reefMassFrac * 100));
    line(h3, (r) => r.reefMassFrac * 100, 0, maxR, rgb(REEF_COLOUR));
    el('h3-note').textContent = `Reef mass share: 0 to ${maxR.toFixed(1)}%`;
  } else {
    const maxL = Math.max(4, ...rows.map((r) => r.meanLength));
    line(h3, (r) => r.meanLength, 1, maxL, '#4ade80');
    el('h3-note').textContent = `Mean genome length L: 1 to ${maxL.toFixed(1)}`;
  }

  const last = rows[n - 1], shares = el('shares');
  if (!last) {
    shares.innerHTML = '';
    hist.setAttribute('aria-label', stage === 2 ? 'Guild shares over time. No census yet.' : 'Cassette composition over time. No census yet.');
    el('history-note').textContent = stage === 2
      ? 'Stacked share of living wall by guild (Builders / Dwellers / Borers), one column per 100 steps.'
      : 'Stacked share of genome copies across the 8 modular cassettes, one column per 100 steps.';
    return;
  }

  if (stage === 2) {
    const shortNames = ['Builders', 'Dwellers', 'Borers'];
    shares.innerHTML = shortNames
      .map((nm, i) => `<li><i class="sw" style="background:${rgb(GUILD_COLOURS[i])}"></i>${nm} ${((last.guildShares[i] ?? 0) * 100).toFixed(0)}%</li>`)
      .join('');
    hist.setAttribute('aria-label', `Guild shares over the last ${fmt(n * 100)} steps`);
    el('history-note').textContent = `Stacked guild shares over the last ${fmt(n * 100)} steps (one column per 100 steps).`;
  } else {
    shares.innerHTML = CASSETTE_NAMES
      .map((nm, i) => `<li><i class="sw" style="background:${rgb(CASSETTE_PALETTE[i])}"></i>${nm} ${(last.cassetteCopies[i] ?? 0).toFixed(2)}</li>`)
      .join('');
    hist.setAttribute('aria-label', `Cassette genome composition over the last ${fmt(n * 100)} steps; mean length ${last.meanLength.toFixed(2)}`);
    el('history-note').textContent = `Mean cassette copies per biomass over the last ${fmt(n * 100)} steps (one column per 100 steps).`;
  }
}

function renderInspector(): void {
  const box = el('inspector'), s = session;
  if (selected === null || !s) {
    box.innerHTML = '<p class="help">Nothing selected. Click a square of the grid.</p>';
    return;
  }
  const dl = document.createElement('dl');
  for (const [k, v] of ecologyInspectRows(s.engine.source, selected)) {
    const d = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = k; dd.textContent = v; d.append(dt, dd); dl.append(d);
  }
  const h = document.createElement('p');
  h.className = 'tile-h';
  h.textContent = ecologyHeading(s.engine.source, selected);
  box.replaceChildren(h, dl);
}

function fillOptions(kind: EngineKind, size: number): void {
  esizeSel.replaceChildren(...ENGINE_SIZES[kind].sizes.map((n) => {
    const o = document.createElement('option');
    o.value = String(n);
    const tag = n === ENGINE_SIZES[kind].default ? ' (default)' : '';
    o.textContent = `${n} x ${n}${tag}`;
    return o;
  }));
  esizeSel.value = String(size);
  const small = ENGINE_PACES[kind].paces[0], def = reduced ? small : ENGINE_PACES[kind].default;
  epaceSel.replaceChildren(...ENGINE_PACES[kind].paces.map((n) => {
    const o = document.createElement('option');
    o.value = String(n);
    o.textContent = kind === 'gpu'
      ? `${n} steps per frame${n === ENGINE_PACES.gpu.default ? ' (default)' : ''}`
      : `Up to ${n} steps per frame${n === ENGINE_PACES.cpu.default ? ' (default)' : ''}`;
    return o;
  }));
  epaceSel.value = String(def);
  kindShown = kind;
}

function set(id: string, v: string | number): void { el(id).textContent = String(v); }

function sync(): void {
  if (!active) return;
  const s = session;
  playBtn.textContent = paused ? 'Play' : 'Pause';
  playBtn.disabled = stepBtn.disabled = !s;
  if (!s) {
    el('engine').hidden = false;
    set('engine', 'Building the new world…');
    el('engine').dataset.engine = '';
    drawCharts();
    chartsStep = -1; drawnStep = -1;
    set('e-t', 0);
    return;
  }
  if (kindShown !== s.kind) fillOptions(s.kind, s.size);
  else if (esizeSel.value !== String(s.size)) esizeSel.value = String(s.size);
  const engineEl = el('engine');
  engineEl.hidden = false;
  engineEl.dataset.engine = s.kind;
  engineEl.textContent = s.text;

  const buf = dropletBufferSize(s.engine);
  if (announced !== s) {
    announced = s;
    sub = buf.sub;
    off.width = buf.w; off.height = buf.h;
    img = new ImageData(buf.w, buf.h);
    zoom = zoomFor(buf.w);
    canvas.width = overlay.width = buf.w * zoom;
    canvas.height = overlay.height = buf.h * zoom;
    pScale = 8;
    chemScale.food = chemScale.waste = 64;
    chemScale.reef = 128;
    selected = null;
    updateLensLabel(s.stage);
    buildLegend();
    renderInspector();
    say(`${pendingNote ? `${pendingNote} ` : ''}${s.text}. Paused · new Stage ${s.stage} world`);
    pendingNote = '';
  }

  const l = s.latest, ok = s.res === 0n;
  set('e-t', s.step);
  set('e-w', fmt(l.livingW));
  set('e-reef', `${(l.reefMassFrac * 100).toFixed(2)}%`);
  if (s.stage === 2) {
    set('e-m1-label', 'Guilds (B / D / Bo)');
    set('e-m1', `${((l.guildShares[0] ?? 0) * 100).toFixed(0)}% / ${((l.guildShares[1] ?? 0) * 100).toFixed(0)}% / ${((l.guildShares[2] ?? 0) * 100).toFixed(0)}%`);
    set('e-m2-label', 'Guild diversity (1 to 3)');
    set('e-m2', l.guildD1.toFixed(2));
    set('e-m3-label', 'Reef-sheltered wall');
    set('e-m3', `${(l.shelteredFrac * 100).toFixed(1)}%`);
  } else {
    set('e-m1-label', 'Mean genome length L');
    set('e-m1', `${l.meanLength.toFixed(2)} (max ${l.maxLength})`);
    set('e-m2-label', 'Active genotypes (D1)');
    set('e-m2', `${l.activeGenotypes} (D1 ${l.genotypeD1.toFixed(2)})`);
    set('e-m3-label', 'Novel genotypes / Cargo');
    set('e-m3', `${l.cumulativeNovel} / ${(l.cargoFrac * 100).toFixed(0)}%`);
  }
  const badge = el('e-res');
  badge.textContent = ok ? 'res 0' : `res ${s.res}`;
  badge.className = `badge-res ${ok ? 'ok' : 'bad'}`;
  set('e-res-word', ok ? 'balanced' : 'NOT 0');
  set('e-res-step', `checked at step ${s.resStep}`);

  if (chartsStep !== s.latest.step || s.ring.length === 0) {
    drawCharts();
    chartsStep = s.latest.step;
  }
  const viewKey = `${s.stage}:${eviewSel.value}:${echemSel.value}`;
  if (s.step !== drawnStep || viewKey !== drawnView) draw(!paused);
  if (selected !== null) renderInspector();
}

function updateLensLabel(stage: 2 | 3): void {
  const opt = eviewSel.querySelector('option[value="lens"]') as HTMLOptionElement | null;
  if (opt) {
    opt.textContent = stage === 2
      ? 'Guilds + reef: Builders (cyan), Dwellers (gold), Borers (pink) over mineral reef'
      : 'Genome length L + reef: indigo (L=1) through teal/emerald to gold (L>=8) over reef';
  }
  el('view-note').textContent = viewNoteFor(stage, eviewSel.value);
}

function viewChanged(): void {
  const chem = eviewSel.value === 'chem';
  el('echem-label').hidden = !chem;
  const stage: 2 | 3 = session ? session.stage : ecologyOptionById(ecologyIdOfValue(startSel.value)).stage;
  updateLensLabel(stage);
  buildLegend();
  draw(false);
  buildLegend();
}

function select(tile: number | null): void {
  selected = tile;
  renderInspector();
  drawSelection();
  if (tile === null || !session) { say('Selection cleared.'); return; }
  say(ecologyTileSpeech(session.engine.source, tile));
}

const HIDE_OTHER = [
  'intro-a', 'intro-d',
  'size-label', 'dsize-label',
  'view-label', 'dview-label',
  'pace-label', 'dpace-label',
  'chem-label', 'dchem-label',
  'readout-a', 'readout-d',
  'help-a', 'help-d',
  'explain-a', 'explain-d',
];
const SHOW_E = ['intro-e', 'esize-label', 'eview-label', 'epace-label', 'engine-label', 'readout-e', 'help-e', 'explain-e'];

const RESTORE_A = ['intro-a', 'size-label', 'view-label', 'pace-label', 'readout-a', 'help-a', 'explain-a'];
const ORIG_WORLD_LABEL = el('world').getAttribute('aria-label') ?? '';
const ORIG_H2_LABEL = el('history2').getAttribute('aria-label') ?? '';

function setEcologyVisible(on: boolean): void {
  if (on) {
    for (const id of HIDE_OTHER) el(id).hidden = true;
    for (const id of SHOW_E) el(id).hidden = false;
    el('engine').hidden = false;
    el('echem-label').hidden = eviewSel.value !== 'chem';
    el('world').setAttribute('aria-label', 'Oligomer reef and cassette world. Click or use arrow keys to inspect a square.');
    el('history2').setAttribute('aria-label', 'Living wall biomass over time.');
  } else {
    for (const id of SHOW_E) el(id).hidden = true;
    el('echem-label').hidden = true;
    el('engine-label').hidden = true;
    el('engine').hidden = true;
    for (const id of RESTORE_A) el(id).hidden = false;
    el('chem-label').hidden = el<HTMLSelectElement>('view').value !== 'chem';
    el('world').setAttribute('aria-label', ORIG_WORLD_LABEL);
    el('history2').setAttribute('aria-label', ORIG_H2_LABEL);
  }
}

function currentOpts(size: number, seed: number): EcoRunOpts {
  return { id: ecologyIdOfValue(startSel.value), size, seed, engineMode: engineSel.value as EngineMode };
}

export const ecologyFamily = {
  get active(): boolean { return active; },
  reset(seed: number, replaced: boolean): void {
    if (!active) { active = true; setEcologyVisible(true); }
    announced = null; drawnStep = -1; chartsStep = -1;
    const opt = ecologyOptionById(ecologyIdOfValue(startSel.value));
    el('world-note').textContent = opt.note;
    updateLensLabel(opt.stage);
    el('echem-label').hidden = eviewSel.value !== 'chem';
    buildLegend();
    const keep = Number(esizeSel.value);
    const size = kindShown !== null && ENGINE_SIZES[kindShown].sizes.includes(keep) ? keep : 0;
    pendingNote = replaced ? 'Seed was not a whole number from 0 to 2147483647, so seed 1 is used.' : '';
    say(`${pendingNote} Building the new Stage ${opt.stage} world`.trim());
    void resetRun(currentOpts(size, seed));
  },
  leave(): void {
    if (!active) return;
    active = false; selected = null; announced = null;
    ++gen;
    const old = session;
    paused = true;
    session = null;
    void exclusive(async () => { if (old) await old.engine.destroy(); });
    setEcologyVisible(false);
    playBtn.disabled = stepBtn.disabled = false;
  },
  frame(): void {
    const s = session;
    if (!s || paused || busy) return;
    const kind = s.kind, n = Number(epaceSel.value) || ENGINE_PACES[kind].default;
    busy = true;
    void exclusive(() => advanceInner(n, kind === 'cpu' ? CPU_BUDGET_MS : undefined, false)).finally(() => { busy = false; });
  },
  play(): void {
    if (!session) return;
    if (paused) {
      paused = false;
      say('Running.');
      sync();
    } else {
      paused = true;
      say('Paused.');
      void exclusive(async () => {
        const s = session, mine = gen;
        if (!s || mine !== gen) return;
        s.res = ecologyResidual(s.engine.source, s.engine.initTotalMatter);
        s.resStep = s.engine.step;
        sync();
      });
    }
  },
  step(): void {
    if (!session) return;
    paused = true;
    say('Paused · one step');
    void exclusive(() => advanceInner(1, undefined, true));
    sync();
  },
};

function startReset(size: number): void {
  const { seed, replaced } = parseSeed(seedInput.value);
  seedInput.value = String(seed);
  announced = null; drawnStep = -1; chartsStep = -1;
  pendingNote = replaced ? 'Seed was not a whole number from 0 to 2147483647, so seed 1 is used.' : '';
  say(`${pendingNote} Building the new world`.trim());
  void resetRun(currentOpts(size, seed));
}

esizeSel.addEventListener('change', () => { if (active) startReset(Number(esizeSel.value)); });
engineSel.addEventListener('change', () => { if (active) startReset(0); });
eviewSel.addEventListener('change', () => { if (active) viewChanged(); });
echemSel.addEventListener('change', () => { if (active) { draw(false); buildLegend(); } });

canvas.addEventListener('click', (e) => {
  const s = session;
  if (!active || !s) return;
  const r = canvas.getBoundingClientRect();
  select(tileAt(e.clientX - r.left - canvas.clientLeft, e.clientY - r.top - canvas.clientTop, canvas.clientWidth, canvas.clientHeight, s.engine.width, s.engine.height));
});

canvas.addEventListener('keydown', (e) => {
  const s = session;
  if (!active || !s) return;
  const w = s.engine.width, h = s.engine.height;
  if (e.key.startsWith('Arrow')) {
    e.preventDefault();
    select(selected === null ? Math.floor(h / 2) * w + Math.floor(w / 2) : stepTile(selected, e.key, w, h));
  } else if (e.key === 'Escape') select(null);
  else if (e.key === 'Enter' && selected !== null) select(selected);
});
