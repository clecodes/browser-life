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
 */

import './style.css';

import { Roam3dCamera, type Roam3dPresetId } from './camera.ts';
import { createDemoProvider } from './demo.ts';
import { createGpuProvider, GpuRoam3dProvider } from './gpu-provider.ts';
import {
  Roam3dSession,
  VerifyCancelledError,
  type GpuDigestProvider,
  type Roam3dUiState,
  type SimBackend,
} from './lifecycle.ts';
import type { Roam3dProvider, Roam3dStats } from './provider.ts';
import { createRoam3dRenderer } from './render.ts';
import { defaultRoam3dConfig, type Roam3dConfig } from '@bl/softroam3d-ref';
import { withSteer, type MainToWorker, type WorkerToMain } from './worker-protocol.ts';
import { createWorkerProvider } from './worker-provider.ts';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const setText = (id: string, text: string) => {
  const node = el(id);
  if (node.textContent !== text) node.textContent = text;
};
const fmtInt = (n: number) => Math.round(n).toLocaleString('en-US');

// ---- Theme switch (light paper default, Night button toggles dark; shares the lab's key) ----
const THEME_KEY = 'browser-life-theme';
type Theme = 'light' | 'dark';
const storedTheme = (() => {
  try { return localStorage.getItem(THEME_KEY); } catch { return null; }
})();
let theme: Theme = storedTheme === 'dark' ? 'dark' : 'light';
const themeBtn = el<HTMLButtonElement>('theme');

function applyTheme(): void {
  document.documentElement.dataset.theme = theme;
  themeBtn.textContent = theme === 'dark' ? 'Day' : 'Night';
  themeBtn.setAttribute('aria-label', `Switch to ${theme === 'dark' ? 'day' : 'night'} colours`);
}
themeBtn.addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem(THEME_KEY, theme); } catch { /* choice still holds for this visit */ }
  applyTheme();
});
applyTheme();

// ---- DOM references ----
const canvas = el<HTMLCanvasElement>('view-3d');
const playBtn = el<HTMLButtonElement>('play');
const stepBtn = el<HTMLButtonElement>('step');
const resetBtn = el<HTMLButtonElement>('reset');
const paceSelect = el<HTMLSelectElement>('pace');
const simSelect = el<HTMLSelectElement>('sim-backend');
const simFallbackNote = el<HTMLParagraphElement>('sim-fallback');
const verifyBtn = el<HTMLButtonElement>('verify-cpu');
const verifyCancelBtn = el<HTMLButtonElement>('verify-cancel');
const verifyStatus = el<HTMLParagraphElement>('verify-status');
const gpuRetryBtn = el<HTMLButtonElement>('gpu-retry');
const seedInput = el<HTMLInputElement>('seed');
const peelInput = el<HTMLInputElement>('peel');
const sliceInput = el<HTMLInputElement>('slice');
const hazeInput = el<HTMLInputElement>('haze');
const glassInput = el<HTMLInputElement>('glass');
const lookInput = el<HTMLSelectElement>('look');
const residualCard = el<HTMLDivElement>('r-residual-card');
const residualAlarm = el<HTMLParagraphElement>('residual-alarm');
const presetBtns = [...document.querySelectorAll<HTMLButtonElement>('.tank-presets button[data-preset]')];

const MAX_DPR = 2;
const MAX_SIDE = 2048;

const query = new URLSearchParams(location.search);
const steerInput = el<HTMLSelectElement>('steer');
if (query.get('steer') === '1') steerInput.value = 'body';
/** Whether bodies chase as one piece (`steer: true`); read at every start, so changing it starts the world again. */
const steerOn = (): boolean => steerInput.value === 'body';
const configForSeed = (seed: number): Roam3dConfig => withSteer({ ...defaultRoam3dConfig(), seed: seed >>> 0 }, steerOn());
// The stand-in world only tests the renderer: dev server only, never in the published build.
const useDemo = import.meta.env.DEV && query.get('demo') === '1';
const simQuery = query.get('sim')?.toLowerCase() ?? null;
const initialBackend: SimBackend = simQuery === 'cpu' ? 'cpu' : 'gpu';

// ---- Camera, render loop & rolling rate state ----
const camera = new Roam3dCamera('oblique');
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

function applyUiState(ui: Roam3dUiState): void {
  const usable = ui.ready && !ui.busy;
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
  if (!useDemo && !ui.busy && ui.providerKind) {
    simSelect.value = ui.providerKind === 'gpu' ? 'gpu' : 'cpu';
  }
  seedInput.disabled = !usable;
  steerInput.disabled = useDemo || !usable;
  const focusWasOnVerify = document.activeElement === verifyBtn;
  verifyBtn.disabled = useDemo || !usable || ui.needsRestart || ui.verifyActive || ui.providerKind !== 'gpu';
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

function syncSliderOutputs(): void {
  setText('peel-out', `${peelInput.value}%`);
  setText('slice-out', `${sliceInput.value}%`);
  setText('haze-out', `${hazeInput.value}%`);
}

function syncProviderUi(provider: Roam3dProvider): void {
  setText('r-sim', provider.label);
  if (provider.kind === 'demo') {
    setText('page-badge', 'Designed world · stand-in demo');
  } else {
    setText('page-badge', 'Designed world · prototype · WebGPU');
  }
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
    session.activeRenderer?.resize(w, h);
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
    glass: glassInput.checked,
    look: lookInput.value === 'spheres' ? 'spheres' : 'glow',
    resumed: drawIdle,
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
    const req: MainToWorker = { type: 'verifyDigest', gen: runId, seed: seed >>> 0, steps, ...(steer ? { steer: true } : {}) };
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
        needsRedraw = true;
      }
      if (frame.stats) {
        updateReadouts(frame.stats);
      }

      if (session.isPlaying || needsRedraw || (lookInput.value !== 'spheres' && now < glowSettleUntil)) {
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
  createProvider: (backend, onSourceChange) => {
    if (backend === 'gpu') {
      return createGpuProvider({
        initialSeed: currentSeed(),
        onSourceChange,
        configForSeed,
      });
    }
    return createWorkerProvider({ getSteer: steerOn });
  },
  createDemoProvider: () => createDemoProvider(),
  createRenderer: (dev, ctx, format, source) => createRoam3dRenderer(dev, ctx, format, source),
  isGpuDigestProvider: (p): p is GpuDigestProvider => p instanceof GpuRoam3dProvider,
  runCpuDigest: runCpuWorkerDigest,
  onDimsChange: (dims) => camera.setDims(dims),
  onSourceRebound: () => {
    needsRedraw = true;
  },
  onProviderInstalled: syncProviderUi,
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
  const chosen: SimBackend = simSelect.value === 'cpu' ? 'cpu' : 'gpu';
  void session.switchBackend(chosen);
});

verifyBtn.addEventListener('click', () => {
  void session.checkAgainstCpu();
});

verifyCancelBtn.addEventListener('click', () => {
  session.cancelVerify(false, 'Check cancelled.');
});

steerInput.addEventListener('change', () => {
  if (useDemo) return;
  const u = new URL(location.href);
  if (steerOn()) u.searchParams.set('steer', '1'); else u.searchParams.delete('steer');
  history.replaceState(null, '', u);
  void session.restart();
});

seedInput.addEventListener('change', () => {
  seedInput.value = String(currentSeed());
  void session.restart();
});

gpuRetryBtn.addEventListener('click', () => {
  void session.boot(useDemo ? 'cpu' : initialBackend, { resetRecoveries: true });
});

lookInput.addEventListener('change', () => {
  needsRedraw = true;
});

for (const input of [peelInput, sliceInput, hazeInput, glassInput]) {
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
  const deltaPx = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * (canvas.clientHeight || 400) : e.deltaY;
  camera.zoom(Math.exp(deltaPx * 0.0012));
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
  if (e.key === 'ArrowLeft') { camera.orbit(0.12, 0); activePreset = null; }
  else if (e.key === 'ArrowRight') { camera.orbit(-0.12, 0); activePreset = null; }
  else if (e.key === 'ArrowUp') { camera.orbit(0, 0.08); activePreset = null; }
  else if (e.key === 'ArrowDown') { camera.orbit(0, -0.08); activePreset = null; }
  else if (e.key === '+' || e.key === '=') camera.zoom(0.9);
  else if (e.key === '-' || e.key === '_') camera.zoom(1.1);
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

el('cam-zoom-in').addEventListener('click', () => { camera.zoom(0.85); needsRedraw = true; });
el('cam-zoom-out').addEventListener('click', () => { camera.zoom(1.18); needsRedraw = true; });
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
  if (!useDemo) simSelect.value = initialBackend;
  await session.boot(initialBackend);
}

void init();
