/**
 * /vascular/ dev sandbox controller: two lockstep workers (Left = Full Evolving 3+1, Right = Live Ablation).
 */

import './style.css';
import type { TissueAblation, TissueSeedPreset } from './kernel.ts';
import type { TissueStats, TissueView } from './observe.ts';
import type { TissueFromWorker, TissueRunSettings, TissueToWorker } from './worker.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const forceCpu = new URLSearchParams(location.search).has('cpu');

interface Pane {
  readonly side: 'left' | 'right';
  readonly worker: Worker;
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly infoEl: HTMLElement;
  readonly resEl: HTMLElement;
  pending: number;
  lastStep: number;
  lastStats: TissueStats | null;
  backend: 'webgpu' | 'cpu';
}

function makePane(side: 'left' | 'right', canvasId: string, infoId: string, resId: string): Pane {
  const canvas = $<HTMLCanvasElement>(canvasId);
  return {
    side,
    worker: new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
    canvas,
    ctx: canvas.getContext('2d')!,
    infoEl: $(infoId),
    resEl: $(resId),
    pending: 0,
    lastStep: 0,
    lastStats: null,
    backend: 'cpu',
  };
}

const left = makePane('left', 'left', 'left-info', 'left-res');
const right = makePane('right', 'right', 'right-info', 'right-res');
const panes: readonly Pane[] = [left, right];

const playBtn = $<HTMLButtonElement>('play');
const oneBtn = $<HTMLButtonElement>('one');
const restartBtn = $<HTMLButtonElement>('restart');
const stepEl = $('step-count');
const rateEl = $('rate');
const engineEl = $('engine');
const errEl = $('error');
const rightTitleEl = $('right-title');

const ablationSel = $<HTMLSelectElement>('ablation');
const sizeSel = $<HTMLSelectElement>('size');
const seedIn = $<HTMLInputElement>('seed');
const periodIn = $<HTMLInputElement>('period');
const driveIn = $<HTMLInputElement>('drive');
const budDriftIn = $<HTMLInputElement>('bud-drift');
const shearThreshIn = $<HTMLInputElement>('shear-thresh');
const erodeIn = $<HTMLInputElement>('erode');
const mortarIn = $<HTMLInputElement>('mortar');
const mutGeneIn = $<HTMLInputElement>('mut-gene');

interface Setup {
  preset: TissueSeedPreset;
  size: number;
  drive: number;
  period: number;
  budDrift: number;
  shearThresh: number;
  erode: number;
  mortar: number;
  mutGene: number;
  ablation: TissueAblation;
  why: string;
}

const SETUPS: Record<string, Setup> = {
  lineages: {
    preset: 'lineages',
    size: 256,
    drive: 220,
    period: 0,
    budDrift: 0.024,
    shearThresh: 95,
    erode: 0.10,
    mortar: 0.009,
    mutGene: 0.0035,
    ablation: 'neutral-genes',
    why: 'Five founding architectural archetypes (fortress reefs, fast-budding dispersers, mosaic sheets) competing and mutating in the same current. Switch View to "L4: Lineage architecture" and compare against Neutral genes (right) to watch selected architectures diverge.',
  },
  'twin-reefs': {
    preset: 'twin-reefs',
    size: 256,
    drive: 220,
    period: 0,
    budDrift: 0.024,
    shearThresh: 95,
    erode: 0.10,
    mortar: 0.009,
    mutGene: 0.0035,
    ablation: 'no-mortar',
    why: 'Three baseline founding rosettes in a 256×256 steady current. Watch organelles nest inside mosaic cells, mortar anchor chambers, and intact lobes bud downstream—while the mortarless right pane melts into wisps.',
  },
  colony: {
    preset: 'colony',
    size: 128,
    drive: 240,
    period: 0,
    budDrift: 0.032,
    shearThresh: 90,
    erode: 0.11,
    mortar: 0.009,
    mutGene: 0.004,
    ablation: 'no-budding',
    why: 'One founding rosette facing a steady current. With cohesive budding on (left), dense unmortared lobes detach from chamber lips and seed new colonies downstream; without budding (right), growth only creeps from the parent edge.',
  },
  band: {
    preset: 'band',
    size: 128,
    drive: 220,
    period: 0,
    budDrift: 0.024,
    shearThresh: 85,
    erode: 0.12,
    mortar: 0.011,
    mutGene: 0.0035,
    ablation: 'no-erosion',
    why: 'A porous living wall across the current. With shear erosion on (left), fast jets keep vessels open and pinch off buds; without erosion (right), mortar seals the front into a denser mat.',
  },
  scattered: {
    preset: 'scattered',
    size: 256,
    drive: 200,
    period: 0,
    budDrift: 0.022,
    shearThresh: 95,
    erode: 0.10,
    mortar: 0.009,
    mutGene: 0.0035,
    ablation: 'single-shell',
    why: 'Loose nested droplets scattered across 256×256 that coalesce from scratch. Compare against a single shell (right) to see why H1/H2 mosaic seams keep cells distinct instead of merging into one green sheet.',
  },
  tidal: {
    preset: 'lineages',
    size: 256,
    drive: 240,
    period: 600,
    budDrift: 0.026,
    shearThresh: 90,
    erode: 0.11,
    mortar: 0.010,
    mutGene: 0.0035,
    ablation: 'no-flow',
    why: 'Current reverses every 600 steps (tidal estuary). Bi-directional budding exchanges propagules between double-walled reefs and lets lineages specialize for alternating shear.',
  },
};

const ABLATION_LABELS: Record<TissueAblation, string> = {
  full: 'Full Evolving (matched twin)',
  'neutral-genes': 'Neutral genes (drift control)',
  'no-budding': 'No budding (anchored only)',
  'no-flow': 'No Darcy flow (diffusion only)',
  'no-mortar': 'No mortar (M off)',
  'no-erosion': 'No shear erosion (clogging)',
  'single-shell': 'Single shell (no H1/H2 mosaic)',
};

let currentSetup = 'lineages';
let activePreset: TissueSeedPreset = 'lineages';
let gen = 0;
let playing = true;
let chunk = 16;
let roundStart = 0;
let frameCount = 0;
let rateSteps = 0;
let rateT0 = performance.now();

const view = (): TissueView =>
  (document.querySelector<HTMLInputElement>('input[name="view"]:checked')?.value as TissueView) ?? 'composite';

function syncLabels(): void {
  $('drive-v').textContent = driveIn.value;
  $('bud-drift-v').textContent = Number(budDriftIn.value).toFixed(3);
  $('shear-thresh-v').textContent = shearThreshIn.value;
  $('erode-v').textContent = Number(erodeIn.value).toFixed(2);
  $('mortar-v').textContent = Number(mortarIn.value).toFixed(3);
  $('mut-gene-v').textContent = Number(mutGeneIn.value).toFixed(4);
  const abl = ablationSel.value as TissueAblation;
  rightTitleEl.textContent = ABLATION_LABELS[abl];
}

function applySetup(key: string): void {
  const s = SETUPS[key];
  if (!s) return;
  currentSetup = key;
  activePreset = s.preset;
  sizeSel.value = String(forceCpu ? 128 : s.size);
  driveIn.value = String(s.drive);
  periodIn.value = String(s.period);
  budDriftIn.value = String(s.budDrift);
  shearThreshIn.value = String(s.shearThresh);
  erodeIn.value = String(s.erode);
  mortarIn.value = String(s.mortar);
  mutGeneIn.value = String(s.mutGene);
  ablationSel.value = s.ablation;
  $('setup-why').textContent = s.why;
  for (const btn of document.querySelectorAll<HTMLButtonElement>('button[data-setup]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.setup === currentSetup));
  }
  syncLabels();
}

function buildSettings(ablation: TissueAblation): TissueRunSettings {
  return {
    size: Number(sizeSel.value),
    seed: Math.max(1, Math.floor(Number(seedIn.value)) || 1),
    preset: activePreset,
    ablation,
    flowDrive: Number(driveIn.value),
    flowPeriod: Math.max(0, Math.floor(Number(periodIn.value)) || 0),
    advectDroplet: Number(budDriftIn.value),
    shearThresh: Number(shearThreshIn.value),
    kErode: Number(erodeIn.value),
    kMortarJunc: Number(mortarIn.value),
    mutGeneRate: Number(mutGeneIn.value),
  };
}

function formatStats(st: TissueStats): string {
  return (
    `L1 cores <strong>${st.coreDroplets}</strong> (${(st.nestedFraction * 100).toFixed(0)}% nested) · ` +
    `L2 reefs <strong>${st.anchoredReefs}</strong>, buds <strong>${st.freePropagules}</strong>, M ${st.mortarPct.toFixed(1)}%<br>` +
    `L3 flow <strong>${st.channelContrast.toFixed(2)}×</strong> (p95 ${st.p95Shear.toFixed(0)}) · ` +
    `L4 genes M:<strong>${st.meanMortarGene.toFixed(0)}</strong> S:<strong>${st.meanShellGene.toFixed(0)}</strong> ` +
    `X:<strong>${st.meanMosaicGene.toFixed(0)}</strong> B:<strong>${st.meanBudGene.toFixed(0)}</strong> (σ ${st.geneSpread.toFixed(1)})`
  );
}

function send(p: Pane, msg: TissueToWorker): void {
  p.pending++;
  p.worker.postMessage(msg);
}

const busy = () => panes.some((p) => p.pending > 0);

function restart(): void {
  gen++;
  frameCount = 0;
  rateSteps = 0;
  rateT0 = performance.now();
  chunk = forceCpu ? 4 : 24;
  errEl.textContent = '';
  syncLabels();
  const abl = ablationSel.value as TissueAblation;
  send(left, { type: 'reset', gen, settings: buildSettings('full'), view: view(), forceCpu });
  send(right, { type: 'reset', gen, settings: buildSettings(abl), view: view(), forceCpu });
}

function stepRound(nSteps: number): void {
  if (busy()) return;
  frameCount++;
  const computeStats = frameCount % 3 === 0 || nSteps <= 10;
  roundStart = performance.now();
  for (const p of panes) {
    send(p, { type: 'step', gen, steps: nSteps, view: view(), computeStats });
  }
}

function onWorkerMessage(p: Pane, msg: TissueFromWorker): void {
  p.pending = Math.max(0, p.pending - 1);
  if (msg.gen !== gen) return;

  if (msg.type === 'error') {
    errEl.textContent = `${p.side}: ${msg.message}`;
    playing = false;
    playBtn.textContent = 'Play';
    return;
  }

  p.backend = msg.backend;
  if (p.canvas.width !== msg.width || p.canvas.height !== msg.height) {
    p.canvas.width = msg.width;
    p.canvas.height = msg.height;
  }
  const img = new ImageData(new Uint8ClampedArray(msg.rgba), msg.width, msg.height);
  p.ctx.putImageData(img, 0, 0);

  p.resEl.textContent = `res = ${msg.residual}`;
  p.resEl.classList.toggle('err', msg.residual !== '0');
  if (msg.stats) {
    p.lastStats = msg.stats;
    p.infoEl.innerHTML = formatStats(msg.stats);
  }

  const stepDelta = Math.max(0, msg.step - p.lastStep);
  p.lastStep = msg.step;

  if (!busy()) {
    stepEl.textContent = String(left.lastStep);
    engineEl.textContent =
      left.backend === 'webgpu'
        ? 'Running bit-exact integer WebGPU compute shaders in two dedicated workers.'
        : 'Running exact integer CPU fallback (pass ?cpu to force, or open in a WebGPU browser for 256×256 at 1,600+ steps/s).';

    if (stepDelta > 0) {
      rateSteps += stepDelta;
      const now = performance.now();
      const elapsed = (now - rateT0) / 1000;
      if (elapsed >= 0.4) {
        rateEl.textContent = String(Math.round(rateSteps / elapsed));
        rateSteps = 0;
        rateT0 = now;
      }
      const roundMs = now - roundStart;
      const maxChunk = left.backend === 'webgpu' ? 160 : 20;
      if (roundMs < 35 && chunk < maxChunk) chunk = Math.min(maxChunk, Math.ceil(chunk * 1.25));
      else if (roundMs > 90 && chunk > 2) chunk = Math.max(2, Math.floor(chunk * 0.75));
    }

    if (playing) {
      requestAnimationFrame(() => stepRound(chunk));
    }
  }
}

for (const p of panes) {
  p.worker.onmessage = (ev: MessageEvent<TissueFromWorker>) => onWorkerMessage(p, ev.data);
  p.worker.onerror = (ev) => {
    p.pending = 0;
    errEl.textContent = `${p.side} worker error: ${ev.message}`;
    playing = false;
    playBtn.textContent = 'Play';
  };
}

for (const btn of document.querySelectorAll<HTMLButtonElement>('button[data-setup]')) {
  btn.addEventListener('click', () => {
    const key = btn.dataset.setup;
    if (key) {
      applySetup(key);
      restart();
    }
  });
}

playBtn.addEventListener('click', () => {
  playing = !playing;
  playBtn.textContent = playing ? 'Pause' : 'Play';
  if (playing) stepRound(chunk);
});

oneBtn.addEventListener('click', () => {
  playing = false;
  playBtn.textContent = 'Play';
  stepRound(10);
});

restartBtn.addEventListener('click', () => restart());

for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="view"]')) {
  radio.addEventListener('change', () => {
    if (!busy()) {
      for (const p of panes) send(p, { type: 'view', gen, view: view() });
    }
  });
}

for (const el of [ablationSel, sizeSel, seedIn, periodIn, driveIn, budDriftIn, shearThreshIn, erodeIn, mortarIn, mutGeneIn]) {
  el.addEventListener('input', () => syncLabels());
  el.addEventListener('change', () => restart());
}

applySetup('lineages');
restart();
