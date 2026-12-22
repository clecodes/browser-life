/**
 * The public /softroam3d/ page: Soft Roam in a WebGPU water column, linked from the story's chapter 9.
 *
 * Drives the WebGPU renderer (`createRoam3dRenderer`) strictly through `Roam3dProvider`,
 * `Roam3dRenderSource`, and the single-flight `Roam3dSession` coordinator:
 * - Default (or `?sim=gpu`): `GpuRoam3dProvider` running `@bl/softroam3d-gpu` on the same
 *   `GPUDevice` as the renderer — zero per-frame CPU upload, zero per-frame readback. Falls back
 *   automatically to `WorkerRoam3dProvider` with a visible note if `Roam3dGpu.create` throws or
 *   the WebGPU device is lost.
 * - `?sim=cpu` (or selecting "CPU (worker)"): `WorkerRoam3dProvider` running `@bl/softroam3d-ref`
 *   in a Web Worker and uploading packed buffers.
 * - `?demo=1`: deterministic stand-in (`DemoRoam3dProvider`) for renderer-only checks.
 * - `?size=none|engulf|shelter|both|hunt` (or the "What size is worth" select; default `both`): the optional rules that make
 *   joined cells worth more (big bodies engulf small ones, covered cells wear out slower). Applied on top of the world's
 *   config in this page only; changing it re-founds the world from the current seed on whichever simulation is running.
 * - `?food=everywhere|grounds|drift|drift100` (or the "Where food falls" select; default `grounds`): whether snow lands anywhere,
 *   only on 8 feeding grounds that jump every 8,000 steps, or on 8 grounds that slide a column every 256 steps
 *   (contract 4.9). The hunter study uses drift100, sliding every 100 steps and jumping every 8,000.
 * - Dev server only: `?jaws=0..192` (with `size=hunt`) makes a mouth a weight the body has to push (`mouthDrag`, contract
 *   4.10), and `?paint=off` draws every cell the same grey. Both have a control under "Bodies chase food".
 * - `?seed=N`: replay from an unsigned 32-bit seed.
 * - `?world=tank|cube128|cube256|cube512` (or the World select): which preset of `ROAM3D_WORLDS` runs. A world
 *   change boots a fresh device, since each world asks for its own limits (`limits.ts`). The two big cubes run on
 *   the GPU only: no CPU option, no automatic CPU fallback, and a short "Check against CPU" cap.
 */

import '../chrome.css';
import './style.css';
import '../theme-core.ts';

import {
  isRoam3dWorldId,
  roam3dDims,
  roam3dWorldPreset,
  type Roam3dDims,
  type Roam3dWorldId,
  type Roam3dWorldPreset,
} from '@bl/softroam3d-ref';
import { roam3dGpuNeeds } from '@bl/softroam3d-gpu';
import { Roam3dCamera, roam3dZoomScale, type Roam3dPresetId } from './camera.ts';
import { createDemoProvider } from './demo.ts';
import { createGpuProvider, GpuRoam3dProvider } from './gpu-provider.ts';
import {
  Roam3dSession,
  VerifyCancelledError,
  type GpuDigestProvider,
  type Roam3dUiState,
  type SimBackend,
} from './lifecycle.ts';
import { roam3dWorldRequest } from './limits.ts';
import type { Roam3dProvider, Roam3dStats } from './provider.ts';
import { createRoam3dRenderer, roam3dRendererNeeds } from './render.ts';
import {
  parseRoam3dFood,
  parseRoam3dJaws,
  parseRoam3dSizeRule,
  ROAM3D_JAWS,
  ROAM3D_PAGE_DEFAULT_FOOD,
  ROAM3D_PAGE_DEFAULT_SIZE,
  roam3dSizeEngulfs,
  roam3dSizeHunts,
  type MainToWorker,
  type Roam3dFood,
  type Roam3dSizeRule,
  type WorkerToMain,
} from './worker-protocol.ts';
import { createWorkerProvider } from './worker-provider.ts';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const setText = (id: string, text: string) => {
  const node = el(id);
  if (node.textContent !== text) node.textContent = text;
};
const fmtInt = (n: number) => Math.round(n).toLocaleString('en-US');

// The Day/Night switch is the site header's (theme-core.ts); this page does not load theme.ts, so it counts no page views.

// ---- DOM references ----
const canvas = el<HTMLCanvasElement>('view-3d');
const playBtn = el<HTMLButtonElement>('play');
const stepBtn = el<HTMLButtonElement>('step');
const resetBtn = el<HTMLButtonElement>('reset');
const paceSelect = el<HTMLSelectElement>('pace');
const simSelect = el<HTMLSelectElement>('sim-backend');
const worldSelect = el<HTMLSelectElement>('world');
const kindsSelect = el<HTMLSelectElement>('kinds');
const sizeSelect = el<HTMLSelectElement>('size');
const huntOption = sizeSelect.querySelector<HTMLOptionElement>('option[value="hunt"]');
const foodSelect = el<HTMLSelectElement>('food');
const cpuOption = simSelect.querySelector<HTMLOptionElement>('option[value="cpu"]');
const gpuOption = simSelect.querySelector<HTMLOptionElement>('option[value="gpu"]');
const simFallbackNote = el<HTMLParagraphElement>('sim-fallback');
const verifyBtn = el<HTMLButtonElement>('verify-cpu');
const verifyCancelBtn = el<HTMLButtonElement>('verify-cancel');
const verifyStatus = el<HTMLParagraphElement>('verify-status');
const gpuRetryBtn = el<HTMLButtonElement>('gpu-retry');
const seedInput = el<HTMLInputElement>('seed');
const peelInput = el<HTMLInputElement>('peel');
const sliceInput = el<HTMLInputElement>('slice');
const hazeInput = el<HTMLInputElement>('haze');
const glowInput = el<HTMLInputElement>('glow');
const skinInput = el<HTMLInputElement>('skin');
const glassInput = el<HTMLInputElement>('glass');
const lookInput = el<HTMLSelectElement>('look');
const residualCard = el<HTMLDivElement>('r-residual-card');
const residualAlarm = el<HTMLParagraphElement>('residual-alarm');
const presetBtns = [...document.querySelectorAll<HTMLButtonElement>('.tank-presets button[data-preset]')];

const MAX_DPR = 2;
const MAX_SIDE = 2048;

const query = new URLSearchParams(location.search);
const steerInput = el<HTMLSelectElement>('steer');
let steerWish = query.get('steer') === '1';
/** Whether bodies chase as one piece (`steer: true`); read at every start, so changing it starts the world again. */
const steerOn = (): boolean => steerWish;
// Jaws are heavy (NOTE-3D-JAWS.md): dev server only, so the published page is unchanged.
let jaws = import.meta.env.DEV ? parseRoam3dJaws(query.get('jaws')) : 0;
let paintOff = import.meta.env.DEV && query.get('paint') === 'off';
const seedQuery = query.get('seed');
if (seedQuery && /^\d+$/.test(seedQuery) && Number(seedQuery) <= 0xffffffff) {
  seedInput.value = String(Number(seedQuery));
}
// The stand-in world only tests the renderer: dev server only, never in the published build.
const useDemo = import.meta.env.DEV && query.get('demo') === '1';
const simQuery = query.get('sim')?.toLowerCase() ?? null;
const initialBackend: SimBackend = simQuery === 'cpu' ? 'cpu' : 'gpu';

// ---- World preset & cell kinds ----
const worldQuery = query.get('world');
// The stand-in demo has its own geometry, so it always reads as the tank.
let worldId: Roam3dWorldId = !useDemo && worldQuery && isRoam3dWorldId(worldQuery) ? worldQuery : 'tank';
let preset: Roam3dWorldPreset = roam3dWorldPreset(worldId);
const kindsQuery = query.get('kinds');
let kindsEnabled = !useDemo && kindsQuery !== '0' && kindsQuery !== 'false';
// What size is worth: an unknown value falls back to the default. Engulfing runs with kinds off (every cell of a big body
// is a mouth), so the kinds the providers get are the choice only while it is not engulfing; the stored choice is kept.
let sizeRule: Roam3dSizeRule = useDemo ? 'none' : parseRoam3dSizeRule(query.get('size')) ?? ROAM3D_PAGE_DEFAULT_SIZE;
if (!preset.allowCpu && roam3dSizeHunts(sizeRule)) sizeRule = ROAM3D_PAGE_DEFAULT_SIZE;
// Where food falls: an unknown value falls back to the default.
let foodRule: Roam3dFood = useDemo ? 'everywhere' : parseRoam3dFood(query.get('food')) ?? ROAM3D_PAGE_DEFAULT_FOOD;
const effectiveKinds = (): boolean => roam3dSizeHunts(sizeRule) || (kindsEnabled && !roam3dSizeEngulfs(sizeRule));
/**
 * "Check against CPU" re-runs the world on the CPU reference in a worker, so the cap follows its speed there: the
 * tank as before, Cube 128 a few hundred steps, the big cubes (about a quarter of a second a step) a few seconds' worth.
 */
const VERIFY_CAP: Record<Roam3dWorldId, number> = { tank: 2000, cube128: 300, cube256: 20, cube512: 20 };

const worldDims = (p: Roam3dWorldPreset): Roam3dDims => roam3dDims(p.config());
/** The backend to boot for the current world: big cubes always on the GPU. */
// The hunt stack is reference-kernel only, so it always runs in the CPU worker (and is offered only where that is allowed).
const backendFor = (requested: SimBackend): SimBackend => (!preset.allowCpu ? 'gpu' : roam3dSizeHunts(sizeRule) ? 'cpu' : requested);

/** The GPU twin's needs; null if the twin cannot size this world (the world then cannot run on the GPU). */
function gpuNeedsFor(d: Roam3dDims): Record<string, number> | null {
  try {
    return { ...roam3dGpuNeeds(d) };
  } catch {
    return null;
  }
}

// ---- Camera, render loop & rolling rate state ----
const camera = new Roam3dCamera('oblique', worldDims(preset));
let currentDims: Roam3dDims = worldDims(preset);
/** Bumped whenever the render buffers may have changed, so a camera-only redraw skips the renderer's prep pass. */
let dataVersion = 0;
let activePreset: Roam3dPresetId | null = 'oblique';
let needsRedraw = true;
let rafId: number | null = null;
let unloaded = false;

let latestStep = 0;
let rateWindowStart = performance.now();
let rateWindowStep = 0;
let rateFrames = 0;
let measuredStepsPerSec = 0;
let measuredFps = 0;
let animTime = 0;
let lastAnimMs = performance.now();

function currentSeed(): number {
  const raw = Math.floor(Number(seedInput.value));
  if (!Number.isFinite(raw) || raw < 0) return 0;
  return Math.min(0xffffffff, raw) >>> 0;
}

function currentPace(): number {
  const raw = Number(paceSelect.value);
  return Number.isFinite(raw) && raw > 0 ? raw : 0;
}

function showError(msg: string): void {
  setText('error', msg);
}

function showFallbackNote(msg: string): void {
  simFallbackNote.textContent = msg;
  simFallbackNote.hidden = msg.length === 0;
}

function setVerifyStatus(msg: string, tone: '' | 'pending' | 'ok' | 'diff' | 'warn' = ''): void {
  verifyStatus.textContent = msg;
  verifyStatus.className = tone ? `verify-status ${tone}` : 'verify-status';
  verifyStatus.hidden = msg.length === 0;
}

function updateResidualUi(residual: number): void {
  const bad = residual !== 0;
  setText('r-residual', bad ? `ALARM: ${residual}` : '0');
  residualCard.classList.toggle('alarm', bad);
  residualAlarm.hidden = !bad;
  if (bad) {
    residualAlarm.textContent = `Matter conservation alarm: residual is ${residual} (must be 0).`;
  } else {
    residualAlarm.textContent = '';
  }
}

// Whether the controls were last usable, so a size rollback can refresh the Kinds select without waiting for a lifecycle event.
let controlsUsable = false;
function kindsDisabled(): boolean {
  return useDemo || !controlsUsable || roam3dSizeEngulfs(sizeRule) || roam3dSizeHunts(sizeRule);
}

function applyUiState(ui: Roam3dUiState): void {
  const usable = ui.ready && !ui.busy;
  controlsUsable = usable;
  const canPlayback = usable && !ui.needsRestart;
  playBtn.textContent = ui.playing ? 'Pause' : 'Play';
  playBtn.classList.toggle('growing', ui.playing && canPlayback);
  playBtn.disabled = !canPlayback;
  stepBtn.disabled = !canPlayback || ui.playing;
  const restartHint = ui.needsRestart
    ? ui.providerKind === 'cpu-worker'
      ? 'Simulation worker stopped — click Start again to restart.'
      : 'Simulation stopped — click Start again to restart.'
    : '';
  playBtn.title = restartHint;
  stepBtn.title = restartHint;
  resetBtn.disabled = !usable;
  simSelect.disabled = useDemo || !usable;
  worldSelect.disabled = useDemo || ui.busy || ui.booting;
  kindsSelect.disabled = kindsDisabled();
  sizeSelect.disabled = useDemo || !usable;
  foodSelect.disabled = useDemo || !usable;
  if (!useDemo && !ui.busy && ui.providerKind) {
    simSelect.value = ui.providerKind === 'gpu' ? 'gpu' : 'cpu';
  }
  seedInput.disabled = !usable;
  steerInput.disabled = useDemo || !usable || roam3dSizeHunts(sizeRule);
  const focusWasOnVerify = document.activeElement === verifyBtn;
  verifyBtn.disabled = useDemo || !usable || ui.needsRestart || ui.verifyActive || ui.providerKind !== 'gpu';
  verifyBtn.title = `Re-runs this world on the CPU up to step ${fmtInt(VERIFY_CAP[worldId])} and compares the digests.`;
  verifyCancelBtn.hidden = !ui.verifyActive;
  verifyCancelBtn.disabled = !ui.verifyActive;
  if (ui.verifyActive && focusWasOnVerify) {
    verifyCancelBtn.focus();
  }
  gpuRetryBtn.disabled = ui.booting || ui.busy;
}

function syncPresetUi(): void {
  for (const btn of presetBtns) {
    const on = btn.dataset.preset === activePreset;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', String(on));
  }
}

const SIZE_ENGULF_NOTE = 'A body at least twice the size of another takes matter from it by touch, one unit a step for each pair of touching cells, once both bodies are 150 steps old (a body counts its age from when its cell was released). So joined cells out-eat loners, and bodies tend to grow and stay together. It replaces the shell-and-mouth hunting, so Kinds of cell is off while this is on.';
const SIZE_SHELTER_NOTE = 'A cell with covered sides wears out more slowly: a lone cell wears as before, and a cell covered all round lasts up to 8 times longer. So cells inside a body outlast loners.';
const SIZE_NOTES: Record<Roam3dSizeRule, string> = {
  none: 'Size earns only what it always did: a covered side leaks less, so joined cells pay a little less to stay alive. Cells wear out at the same rate wherever they sit, and no body engulfs another by size. With Kinds of cell on, shells and mouths still hunt: a mouth takes matter from other bodies. This is the world as first built. Changing it starts again.',
  engulf: `${SIZE_ENGULF_NOTE} Changing it starts again.`,
  shelter: `${SIZE_SHELTER_NOTE} Changing it starts again.`,
  both: `${SIZE_ENGULF_NOTE} ${SIZE_SHELTER_NOTE} This is the default. Changing it starts again.`,
  hunt: 'An experiment that stacks the rules tried so far. A body with a mouth is a hunter: it cannot eat loose food and lives only by touching bodies that have no mouth, from half its own size up to sixteen times it, so a small hunter can eat at the edge of a big body. Hunters see prey 6 tiles away, push twice as hard and pay more to stay alive. Every body steers as one piece, covered cells wear out slower, and staying alive costs four times as much, so a cell that stops eating starves. Runs on the CPU only, so it is offered for the aquarium and Cube 128 and not for the big cubes. Changing it starts again.',
};

const FOOD_NOTES: Record<Roam3dFood, string> = {
  everywhere: 'A patch of food can land anywhere: each one picks a fresh column from the whole world. This is the world as first built. Changing it starts again.',
  grounds: 'New food lands on only 8 feeding grounds. Each ground is a narrow column that stays put for 8,000 steps and then jumps somewhere else, so the old place gets no more food and bodies that stay there eat it down. Patches come as often and are as large as before; only where they land changes, and the food scattered at the start is the same. In Cube 512 this is what let big bodies last: after 100,000 steps on one seed with both size rules on, 56 of every 100 cells sat in bodies of 8 or more, against fewer than 1 with food falling everywhere. This is the default. Changing it starts again.',
  drift: 'New food lands on 8 feeding grounds that slide instead of jumping: each ground moves one food column every 256 steps, always in its own direction, and comes back round the world. Patches come as often and are as large as before. Joined cells also even out their food 8 times faster (an eighth of the difference each step, not a sixty-fourth). This is an experiment: in a thinned Cube 256 on the CPU, over three seeds, bodies swam along with their ground (the largest kept almost exactly its pace), and with the faster sharing 60 of every 100 cells sat in bodies of 8 or more, against 52 with jumping grounds. The full worlds on this page have not been measured with it. Changing it starts again.',
  drift100: 'The hunter experiment uses 8 feeding grounds. Each slides one food column every 100 steps and jumps to a new location every 8,000 steps. Changing this starts again.',
};

/** World select, its note, the CPU option and the banner's way out, for the current world. */
function syncWorldUi(): void {
  worldSelect.value = worldId;
  kindsSelect.value = effectiveKinds() ? '1' : '0';
  sizeSelect.value = sizeRule;
  // The hunt stack always steers bodies as one piece, so the control shows that and is locked.
  steerInput.value = steerWish || roam3dSizeHunts(sizeRule) ? 'body' : 'cell';
  steerInput.disabled = useDemo || !controlsUsable || roam3dSizeHunts(sizeRule);
  kindsSelect.disabled = kindsDisabled();
  setText('size-note', SIZE_NOTES[sizeRule]);
  foodSelect.value = foodRule;
  setText('food-note', FOOD_NOTES[foodRule]);
  setText('kinds-note', roam3dSizeHunts(sizeRule)
    ? 'Always on with the hunting stack: hunters are the bodies that grow a mouth, and shells are their prey\'s armour.'
    : roam3dSizeEngulfs(sizeRule)
    ? 'Off while big bodies engulf small ones: engulfing works between any two bodies, so the hunting cell kinds are not used. Set "What size is worth" to anything else to bring them back.'
    : kindsEnabled
    ? 'Plans grow armoured shells (pale bone carapaces) and hunting mouths (crimson jaws that steer by sight and feed on touch). Changing it starts again.'
    : 'Every cell is plain: the Phase A baseline with no shells, mouths or hunting. Changing it starts again.');
  setText('world-note', preset.allowCpu
    ? preset.description
    : `${preset.description} The CPU simulation is off for this world, and "Check against CPU" stops at step ${fmtInt(VERIFY_CAP[worldId])}.`);
  if (cpuOption) {
    cpuOption.disabled = !preset.allowCpu;
    cpuOption.textContent = preset.allowCpu ? 'CPU (worker)' : 'CPU (worker): too slow for this world';
  }
  if (!preset.allowCpu && simSelect.value === 'cpu') simSelect.value = 'gpu';
  if (huntOption) huntOption.disabled = !preset.allowCpu;
  if (gpuOption) gpuOption.disabled = preset.allowCpu && roam3dSizeHunts(sizeRule);
  // The banner hides the controls, so it carries its own links to the smaller worlds.
  el('gpu-banner-world').hidden = worldId === 'tank';
  el('gpu-banner-cube128').hidden = worldId === 'cube128';
  el('gpu-banner-sep').hidden = worldId === 'cube128';
  const linkTo = (id: Roam3dWorldId) => {
    const q = new URLSearchParams(location.search);
    if (id === 'tank') q.delete('world'); else q.set('world', id);
    const qs = q.toString();
    return `${location.pathname}${qs ? `?${qs}` : ''}`;
  };
  el<HTMLAnchorElement>('gpu-banner-cube128').href = linkTo('cube128');
  el<HTMLAnchorElement>('gpu-banner-tank').href = linkTo('tank');
}

/** Mark the worlds this adapter cannot run (on the GPU, or drawn at all for the CPU-capable ones). */
function markWorldsFor(adapter: GPUAdapter): void {
  for (const opt of worldSelect.options) {
    const id = opt.value;
    if (!isRoam3dWorldId(id)) continue;
    const p = roam3dWorldPreset(id);
    const d = worldDims(p);
    const req = roam3dWorldRequest(p, adapter.limits, gpuNeedsFor(d), roam3dRendererNeeds(d));
    const base = opt.dataset.label ?? opt.textContent ?? p.label;
    opt.dataset.label = base;
    opt.disabled = Boolean(req.refuse) && id !== worldId;
    opt.textContent = req.refuse ? `${base} (too big for this GPU)` : base;
    opt.title = req.refuse ?? '';
  }
}

function setWorld(id: Roam3dWorldId): void {
  worldId = id;
  preset = roam3dWorldPreset(id);
  const url = new URL(location.href);
  // The hunt stack needs the CPU worker: a world without it goes back to the default size rule.
  if (!preset.allowCpu && roam3dSizeHunts(sizeRule)) { sizeRule = ROAM3D_PAGE_DEFAULT_SIZE; url.searchParams.delete('size'); }
  if (id === 'tank') url.searchParams.delete('world'); else url.searchParams.set('world', id);
  history.replaceState(history.state, '', url);
  const d = worldDims(preset);
  currentDims = d;
  camera.setDims(d);
  if (activePreset === 'close' || activePreset === 'inside' || activePreset === 'floor') {
    camera.setPreset(activePreset);
  }
  dataVersion++;
  syncWorldUi();
}

function syncSliderOutputs(): void {
  setText('peel-out', `${peelInput.value}%`);
  setText('slice-out', `${sliceInput.value}%`);
  setText('haze-out', `${hazeInput.value}%`);
  setText('glow-out', `${glowInput.value}%`);
  setText('skin-out', `${skinInput.value}%`);
}

function syncProviderUi(provider: Roam3dProvider): void {
  setText('r-sim', provider.label);
  if (!useDemo) {
    simSelect.value = provider.kind === 'gpu' ? 'gpu' : 'cpu';
  }
}

function updateReadouts(stats: Roam3dStats): void {
  const stepShown = Math.max(latestStep, stats.step);
  latestStep = stepShown;
  setText('r-step', fmtInt(stepShown));
  setText('r-cells', fmtInt(stats.liveCells));
  setText('r-bodies', fmtInt(stats.bodies));
  setText('r-largest', fmtInt(stats.largestBody));
  setText('r-off-floor', `${(stats.offFloorShare * 100).toFixed(1)}%`);
  updateResidualUi(stats.residual);
  setText('r-rate', fmtInt(measuredStepsPerSec));
  setText('r-fps', fmtInt(measuredFps));
}

function syncCanvasSize(): boolean {
  const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  const cssW = rect.width > 0 ? rect.width : 720;
  const cssH = rect.height > 0 ? rect.height : 540;
  const w = Math.max(64, Math.min(MAX_SIDE, Math.round(cssW * dpr)));
  const h = Math.max(64, Math.min(MAX_SIDE, Math.round(cssH * dpr)));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
    // During a restart, resizing would allocate inside its error scope; the next render resizes from the texture.
    if (!session.isBusy) session.activeRenderer?.resize(w, h);
    return true;
  }
  return false;
}

function resetRateCounters(): void {
  rateWindowStart = performance.now();
  rateWindowStep = latestStep;
  rateFrames = 0;
  measuredStepsPerSec = 0;
  setText('r-rate', '0');
}

/** True once a frame went by without drawing: the next draw is a resume (the glow look starts its glide from one frame). */
let drawIdle = true;

function renderOnce(): void {
  const renderer = session.activeRenderer;
  if (!session.isReady || !renderer) return;
  syncCanvasSize();
  renderer.render(camera, {
    peel: Number(peelInput.value) / 100,
    slice: Number(sliceInput.value) / 100,
    haze: Number(hazeInput.value) / 100,
    glow: Number(glowInput.value) / 100,
    skin: Number(skinInput.value) / 100,
    glass: glassInput.checked,
    time: animTime,
    dataVersion,
    // A cell is under a pixel across in the big cubes: hold it at one pixel so bodies stay visible from afar.
    minPixelRadius: currentDims.size > 128 ? 1.0 : 0,
    look: lookInput.value === 'glow' ? 'glow' : 'spheres',
    resumed: drawIdle,
    paint: !paintOff,
  });
  drawIdle = false;
  needsRedraw = false;
}

// ---- Check against CPU worker (cancellable via AbortSignal) ----
function runCpuWorkerDigest(seed: number, steps: number, runId: number, signal: AbortSignal, steer = false): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    if (signal.aborted) {
      reject(new VerifyCancelledError());
      return;
    }
    const w = new Worker(new URL('./kernel.worker.ts', import.meta.url), { type: 'module' });
    let settled = false;
    const cleanup = () => {
      signal.removeEventListener('abort', onAbort);
      w.onmessage = null;
      w.onerror = null;
      w.onmessageerror = null;
      w.terminate();
    };
    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new VerifyCancelledError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
    w.onmessage = (event: MessageEvent<WorkerToMain>) => {
      if (settled) return;
      const msg = event.data;
      if (msg.gen !== runId) return;
      if (msg.type === 'verifyDigestResult') {
        settled = true;
        cleanup();
        resolve(msg.digest);
      } else if (msg.type === 'error') {
        settled = true;
        cleanup();
        reject(new Error(msg.message));
      }
    };
    w.onerror = (event) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(event.message || 'CPU verification worker failed'));
    };
    w.onmessageerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('CPU verification worker sent an unreadable message'));
    };
    const req: MainToWorker = {
      type: 'verifyDigest',
      gen: runId,
      seed: seed >>> 0,
      steps,
      world: worldId,
      ...(effectiveKinds() ? { kinds: true } : {}),
      ...(sizeRule !== 'none' ? { size: sizeRule } : {}),
      ...(foodRule !== 'everywhere' ? { food: foodRule } : {}),
      ...(steer ? { steer: true } : {}),
    };
    w.postMessage(req);
  });
}

let glowSettleUntil = 0;

function ensureRafStarted(): void {
  if (unloaded || rafId !== null) return;
  rafId = requestAnimationFrame(tick);
}

function tick(now: number): void {
  rafId = null;
  if (unloaded) return;
  try {
    const renderer = session.activeRenderer;
    const provider = session.activeProvider;
    if (session.isReady && !session.isBusy && renderer && provider) {
      const frame = provider.prepareFrame(now);
      if (frame.updated) {
        // The glow look eases toward each new step over a few frames, so keep drawing for a moment even when paused.
        glowSettleUntil = now + 600;
        latestStep = frame.step;
        setText('r-step', fmtInt(frame.step));
        dataVersion++;
        needsRedraw = true;
      }
      if (frame.stats) {
        updateReadouts(frame.stats);
      }

      if (session.isPlaying) {
        const dt = Math.min(0.1, Math.max(0, (now - lastAnimMs) * 0.001));
        animTime += dt;
      }
      lastAnimMs = now;

      if (session.isPlaying || needsRedraw || (lookInput.value === 'glow' && now < glowSettleUntil)) {
        renderOnce();
        rateFrames++;
      } else {
        drawIdle = true;
      }

      const elapsed = now - rateWindowStart;
      if (elapsed >= 500) {
        const stepDelta = Math.max(0, latestStep - rateWindowStep);
        measuredStepsPerSec = (stepDelta * 1000) / elapsed;
        measuredFps = (rateFrames * 1000) / elapsed;
        rateWindowStart = now;
        rateWindowStep = latestStep;
        rateFrames = 0;
        setText('r-rate', fmtInt(measuredStepsPerSec));
        setText('r-fps', fmtInt(measuredFps));
      }
    } else {
      // Nothing is drawn while the session is busy or not ready: the first draw after counts as resumed.
      drawIdle = true;
    }
  } finally {
    if (!unloaded) {
      rafId = requestAnimationFrame(tick);
    }
  }
}

// ---- Session coordinator ----
const session = new Roam3dSession({
  useDemo,
  initialPlaying: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  getGpu: () => (typeof navigator !== 'undefined' && navigator.gpu ? navigator.gpu : null),
  getCanvasContext: () => canvas.getContext('webgpu'),
  getSeed: currentSeed,
  getPace: currentPace,
  requiredLimits: (adapter) => {
    const d = worldDims(preset);
    return roam3dWorldRequest(preset, adapter.limits, gpuNeedsFor(d), roam3dRendererNeeds(d));
  },
  onAdapterLimits: markWorldsFor,
  allowCpuFallback: () => preset.allowCpu,
  verifyMaxSteps: () => VERIFY_CAP[worldId],
  createProvider: (backend, onSourceChange) => {
    if (backend === 'gpu') {
      return createGpuProvider({
        world: worldId,
        kinds: effectiveKinds(),
        size: sizeRule,
        food: foodRule,
        initialSeed: currentSeed(),
        onSourceChange,
        getSteer: steerOn,
      });
    }
    return createWorkerProvider({ world: worldId, kinds: effectiveKinds(), size: sizeRule, food: foodRule, getSteer: steerOn, getJaws: () => jaws });
  },
  createDemoProvider: () => createDemoProvider(),
  createRenderer: (dev, ctx, format, source) => {
    const r = createRoam3dRenderer(dev, ctx, format, source);
    // Allocate the scene and bloom targets now, inside the session's startup error scopes, so running out of memory
    // there can still fall back to the CPU worker instead of failing on the first frame. Size the canvas first so the
    // first draw does not reallocate at a different resolution outside those scopes.
    syncCanvasSize();
    try {
      r.resize(canvas.width, canvas.height);
    } catch (err) {
      // The caller never receives `r`, so it cannot destroy it.
      r.destroy();
      throw err;
    }
    return r;
  },
  isGpuDigestProvider: (p): p is GpuDigestProvider => p instanceof GpuRoam3dProvider,
  runCpuDigest: runCpuWorkerDigest,
  onDimsChange: (dims) => {
    currentDims = dims;
    camera.setDims(dims);
  },
  onSourceRebound: () => {
    dataVersion++;
    needsRedraw = true;
  },
  onProviderInstalled: (provider) => {
    dataVersion++;
    syncProviderUi(provider);
  },
  onWorldResetStart: () => {
    // Hold the previous step readout until the new generation's buffers have been uploaded.
  },
  onWorldResetComplete: () => {
    const provider = session.activeProvider;
    if (provider && provider.kind === 'cpu-worker') {
      const frame = provider.prepareFrame(performance.now());
      if (frame.updated) {
        updateResidualUi(0);
        latestStep = frame.step;
        resetRateCounters();
        setText('r-step', fmtInt(frame.step));
        if (frame.stats) updateReadouts(frame.stats);
      }
    } else {
      updateResidualUi(0);
      latestStep = 0;
      resetRateCounters();
      setText('r-step', '0');
    }
    dataVersion++;
    // A restart can keep the same buffers (same seed and rules on the GPU, or any restart on the CPU worker): jump the glow
    // look's drawn positions instead of gliding from the old world, and keep drawing while paused until they settle.
    session.activeRenderer?.snap?.();
    glowSettleUntil = performance.now() + 600;
    needsRedraw = true;
    renderOnce();
  },
  onPlayingChanged: (nextPlaying) => {
    resetRateCounters();
    if (nextPlaying) needsRedraw = true;
  },
  onUiState: applyUiState,
  syncCanvasSize: () => {
    syncCanvasSize();
  },
  ensureRafStarted,
  showCapabilityBanner: (reason, allowRetry) => {
    setText(
      'gpu-banner-title',
      allowRetry || /too small|cannot be drawn|runs only on the GPU|device was lost|shader|validation|memory/i.test(reason)
        ? 'WebGPU could not run this world'
        : 'WebGPU is not available in this browser',
    );
    setText('gpu-banner-reason', reason);
    el('gpu-banner').hidden = false;
    gpuRetryBtn.hidden = !allowRetry;
    el('stage').hidden = true;
  },
  hideCapabilityBanner: () => {
    el('gpu-banner').hidden = true;
    gpuRetryBtn.hidden = true;
    el('stage').hidden = false;
  },
  showError,
  showFallbackNote,
  setVerifyStatus,
});

// ---- Playback & settings events ----
playBtn.addEventListener('click', () => {
  session.togglePlaying();
});

stepBtn.addEventListener('click', () => {
  session.stepOnce();
});

resetBtn.addEventListener('click', () => {
  void session.restart();
});

paceSelect.addEventListener('change', () => {
  session.setPace(currentPace());
  resetRateCounters();
});

simSelect.addEventListener('change', () => {
  if (useDemo) return;
  const chosen: SimBackend = backendFor(simSelect.value === 'cpu' ? 'cpu' : 'gpu');
  simSelect.value = chosen;
  void session.switchBackend(chosen);
});

worldSelect.addEventListener('change', () => {
  const next = worldSelect.value;
  if (useDemo || !isRoam3dWorldId(next) || next === worldId) {
    worldSelect.value = worldId;
    return;
  }
  setWorld(next);
  // A world brings its own device limits, so it boots a fresh device; the big cubes go to the GPU even from the CPU.
  const target = backendFor(session.activeProvider?.kind === 'cpu-worker' ? 'cpu' : 'gpu');
  void session.boot(target, { resetRecoveries: true });
});

let kindsSwitchSeq = 0;
kindsSelect.addEventListener('change', () => {
  const next = kindsSelect.value === '1';
  if (useDemo || next === kindsEnabled) {
    kindsSelect.value = kindsEnabled ? '1' : '0';
    return;
  }
  const prev = kindsEnabled;
  const seq = ++kindsSwitchSeq;
  const applyKindsState = (value: boolean) => {
    kindsEnabled = value;
    const url = new URL(location.href);
    if (kindsEnabled) url.searchParams.delete('kinds'); else url.searchParams.set('kinds', '0');
    history.replaceState(history.state, '', url);
    syncWorldUi();
  };
  applyKindsState(next);
  const target = backendFor(session.activeProvider?.kind === 'cpu-worker' ? 'cpu' : 'gpu');
  void session.switchBackend(target).then((ok) => {
    if (!ok && seq === kindsSwitchSeq) {
      applyKindsState(prev);
    }
  });
});

let sizeSwitchSeq = 0;
sizeSelect.addEventListener('change', () => {
  const next = parseRoam3dSizeRule(sizeSelect.value);
  if (useDemo || next === null || next === sizeRule) {
    sizeSelect.value = sizeRule;
    return;
  }
  const prev = sizeRule;
  const seq = ++sizeSwitchSeq;
  const applySize = (value: Roam3dSizeRule) => {
    sizeRule = value;
    const url = new URL(location.href);
    // The default is the bare URL; any other choice (including "none") stays in the link.
    if (sizeRule === ROAM3D_PAGE_DEFAULT_SIZE) url.searchParams.delete('size'); else url.searchParams.set('size', sizeRule);
    history.replaceState(history.state, '', url);
    syncWorldUi();
  };
  applySize(next);
  const target = backendFor(session.activeProvider?.kind === 'cpu-worker' ? 'cpu' : 'gpu');
  void session.switchBackend(target).then((ok) => {
    if (!ok && seq === sizeSwitchSeq) applySize(prev);
  });
});

let foodSwitchSeq = 0;
foodSelect.addEventListener('change', () => {
  const next = parseRoam3dFood(foodSelect.value);
  if (useDemo || next === null || next === foodRule) {
    foodSelect.value = foodRule;
    return;
  }
  const prev = foodRule;
  const seq = ++foodSwitchSeq;
  const applyFood = (value: Roam3dFood) => {
    foodRule = value;
    const url = new URL(location.href);
    if (foodRule === ROAM3D_PAGE_DEFAULT_FOOD) url.searchParams.delete('food'); else url.searchParams.set('food', foodRule);
    history.replaceState(history.state, '', url);
    syncWorldUi();
  };
  applyFood(next);
  const target = backendFor(session.activeProvider?.kind === 'cpu-worker' ? 'cpu' : 'gpu');
  void session.switchBackend(target).then((ok) => {
    if (!ok && seq === foodSwitchSeq) applyFood(prev);
  });
});

verifyBtn.addEventListener('click', () => {
  void session.checkAgainstCpu();
});

verifyCancelBtn.addEventListener('click', () => {
  session.cancelVerify(false, 'Check cancelled.');
});

steerInput.addEventListener('change', () => {
  if (useDemo) return;
  steerWish = steerInput.value === 'body';
  const u = new URL(location.href);
  if (steerOn()) u.searchParams.set('steer', '1'); else u.searchParams.delete('steer');
  history.replaceState(null, '', u);
  void session.restart();
});

/** The two dev controls: how heavy a mouth is (starts the world again), and paint off (changes only the picture). */
function addJawsControls(): void {
  const row = document.createElement('div');
  row.className = 'seed-row';
  row.innerHTML = '<label for="jaws">Drag on a mouth (dev)</label><select id="jaws"></select>';
  const select = row.querySelector('select')!;
  for (const v of new Set([...ROAM3D_JAWS, jaws])) select.add(new Option(v === 0 ? 'None' : `${v} of 192`, String(v), false, v === jaws));
  const paint = document.createElement('label');
  paint.className = 'check-row';
  paint.innerHTML = '<input id="paint-off" type="checkbox" /><span>Paint off: every cell the same grey (dev)</span>';
  const box = paint.querySelector('input')!;
  box.checked = paintOff;
  const help = document.createElement('p');
  help.className = 'help';
  help.textContent = 'The drag works only with "What size is worth" set to the hunting stack. A mouth with bare sides then slows down in the water and the cells it is joined to have to push it. Changing it starts again; paint only changes the picture.';
  el('steer-says').after(row, paint, help);
  const setUrl = (k: string, v: string | null) => {
    const u = new URL(location.href);
    if (v === null) u.searchParams.delete(k); else u.searchParams.set(k, v);
    history.replaceState(history.state, '', u);
  };
  select.addEventListener('change', () => {
    jaws = Number(select.value);
    setUrl('jaws', jaws > 0 ? String(jaws) : null);
    void session.restart();
  });
  box.addEventListener('change', () => {
    paintOff = box.checked;
    setUrl('paint', paintOff ? 'off' : null);
    needsRedraw = true;
  });
}
if (import.meta.env.DEV && !useDemo) addJawsControls();

seedInput.addEventListener('change', () => {
  seedInput.value = String(currentSeed());
  const url = new URL(location.href);
  url.searchParams.set('seed', seedInput.value);
  history.replaceState(history.state, '', url);
  void session.restart();
});

gpuRetryBtn.addEventListener('click', () => {
  void session.boot(useDemo ? 'cpu' : backendFor(initialBackend), { resetRecoveries: true });
});

lookInput.addEventListener('change', () => {
  needsRedraw = true;
});

for (const input of [peelInput, sliceInput, hazeInput, glowInput, skinInput, glassInput]) {
  input.addEventListener('input', () => {
    syncSliderOutputs();
    needsRedraw = true;
  });
}

// ---- Orbit camera controls (pointer drag, wheel zoom, presets, reset, keyboard) ----
let dragPointerId = -1;
let dragX = 0;
let dragY = 0;

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  canvas.focus({ preventScroll: true });
  dragPointerId = e.pointerId;
  dragX = e.clientX;
  dragY = e.clientY;
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== dragPointerId) return;
  const dx = e.clientX - dragX;
  const dy = e.clientY - dragY;
  dragX = e.clientX;
  dragY = e.clientY;
  camera.orbit(-dx * 0.008, dy * 0.008);
  activePreset = null;
  syncPresetUi();
  needsRedraw = true;
});

const endDrag = (e: PointerEvent): void => {
  if (e.pointerId !== dragPointerId) return;
  dragPointerId = -1;
  if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
};
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const rawPx = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * (canvas.clientHeight || 400) : e.deltaY;
  const deltaPx = Math.max(-360, Math.min(360, rawPx));
  camera.zoom(Math.exp(deltaPx * 0.0022 * roam3dZoomScale(currentDims.size)));
  activePreset = null;
  syncPresetUi();
  needsRedraw = true;
}, { passive: false });

canvas.addEventListener('dblclick', () => {
  camera.reset();
  activePreset = 'oblique';
  syncPresetUi();
  needsRedraw = true;
});

canvas.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  let handled = true;
  const keyZoomIn = Math.pow(0.78, roam3dZoomScale(currentDims.size));
  if (e.key === 'ArrowLeft') { camera.orbit(0.12, 0); activePreset = null; }
  else if (e.key === 'ArrowRight') { camera.orbit(-0.12, 0); activePreset = null; }
  else if (e.key === 'ArrowUp') { camera.orbit(0, 0.08); activePreset = null; }
  else if (e.key === 'ArrowDown') { camera.orbit(0, -0.08); activePreset = null; }
  else if (e.key === '+' || e.key === '=') { camera.zoom(keyZoomIn); activePreset = null; }
  else if (e.key === '-' || e.key === '_') { camera.zoom(1 / keyZoomIn); activePreset = null; }
  else if (e.key === '0' || e.key === 'r' || e.key === 'R') { camera.reset(); activePreset = 'oblique'; }
  else handled = false;
  if (handled) {
    e.preventDefault();
    syncPresetUi();
    needsRedraw = true;
  }
});

for (const btn of presetBtns) {
  btn.addEventListener('click', () => {
    const preset = btn.dataset.preset as Roam3dPresetId;
    camera.setPreset(preset);
    activePreset = preset;
    syncPresetUi();
    needsRedraw = true;
  });
}

el('cam-zoom-in').addEventListener('click', () => {
  camera.zoom(Math.pow(0.74, roam3dZoomScale(currentDims.size)));
  activePreset = null;
  syncPresetUi();
  needsRedraw = true;
});
el('cam-zoom-out').addEventListener('click', () => {
  camera.zoom(Math.pow(1 / 0.74, roam3dZoomScale(currentDims.size)));
  activePreset = null;
  syncPresetUi();
  needsRedraw = true;
});
el('cam-reset').addEventListener('click', () => {
  camera.reset();
  activePreset = 'oblique';
  syncPresetUi();
  needsRedraw = true;
});

const resizeObserver = typeof ResizeObserver !== 'undefined'
  ? new ResizeObserver(() => {
    if (session.isReady && syncCanvasSize()) needsRedraw = true;
  })
  : null;
resizeObserver?.observe(canvas);

window.addEventListener('resize', () => {
  if (session.isReady && syncCanvasSize()) needsRedraw = true;
});

window.addEventListener('beforeunload', () => {
  unloaded = true;
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  resizeObserver?.disconnect();
  session.destroy();
});

async function init(): Promise<void> {
  syncSliderOutputs();
  syncPresetUi();
  session.emitUiState();
  syncWorldUi();
  if (!useDemo) simSelect.value = backendFor(initialBackend);
  await session.boot(useDemo ? initialBackend : backendFor(initialBackend));
}

void init();
