/**
 * The /softroam3d/ WebGPU lab page.
 *
 * Drives the WebGPU renderer (`createRoam3dRenderer`) strictly through `Roam3dProvider` and
 * `Roam3dRenderSource`:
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
import type { Roam3dProvider, Roam3dStats } from './provider.ts';
import { createRoam3dRenderer, type Roam3dRenderer } from './render.ts';
import type { MainToWorker, WorkerToMain } from './worker-protocol.ts';
import { createWorkerProvider } from './worker-provider.ts';

type SimBackend = 'gpu' | 'cpu';

const MAX_VERIFY_STEPS = 2000;
const MAX_DEVICE_RECOVERIES = 3;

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
const verifyStatus = el<HTMLParagraphElement>('verify-status');
const gpuRetryBtn = el<HTMLButtonElement>('gpu-retry');
const seedInput = el<HTMLInputElement>('seed');
const peelInput = el<HTMLInputElement>('peel');
const sliceInput = el<HTMLInputElement>('slice');
const hazeInput = el<HTMLInputElement>('haze');
const glassInput = el<HTMLInputElement>('glass');
const residualCard = el<HTMLDivElement>('r-residual-card');
const residualAlarm = el<HTMLParagraphElement>('residual-alarm');
const presetBtns = [...document.querySelectorAll<HTMLButtonElement>('.tank-presets button[data-preset]')];

const MAX_DPR = 2;
const MAX_SIDE = 2048;

const query = new URLSearchParams(location.search);
const useDemo = query.get('demo') === '1';
const simQuery = query.get('sim')?.toLowerCase() ?? null;
const initialBackend: SimBackend = simQuery === 'cpu' ? 'cpu' : 'gpu';

// ---- Provider, device & camera state ----
let provider: Roam3dProvider | null = null;
const camera = new Roam3dCamera('oblique');
let activePreset: Roam3dPresetId | null = 'oblique';

let device: GPUDevice | null = null;
let canvasCtx: GPUCanvasContext | null = null;
let canvasFormat: GPUTextureFormat = 'bgra8unorm';
let renderer: Roam3dRenderer | null = null;
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
let ready = false;
let busy = false;
let needsRedraw = true;
let rafStarted = false;
let opSeq = 0;
let deviceRecoveries = 0;

// CPU digest verification state
let verifyRunId = 0;
let verifyActive = false;
let verifyWorker: Worker | null = null;

// Rolling rate trackers (500ms window)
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

function showCapabilityBanner(reason: string, allowRetry = false): void {
  setText('gpu-banner-reason', reason);
  el('gpu-banner').hidden = false;
  gpuRetryBtn.hidden = !allowRetry;
  el('stage').hidden = true;
  playing = false;
  ready = false;
  syncPlayUi();
}

function hideCapabilityBanner(): void {
  el('gpu-banner').hidden = true;
  gpuRetryBtn.hidden = true;
  el('stage').hidden = false;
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

function cancelVerify(clearMessage = false): void {
  verifyRunId++;
  verifyActive = false;
  if (verifyWorker) {
    verifyWorker.terminate();
    verifyWorker = null;
  }
  if (clearMessage) setVerifyStatus('');
  syncPlayUi();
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

function syncPlayUi(): void {
  const usable = ready && !busy;
  playBtn.textContent = playing ? 'Pause' : 'Play';
  playBtn.classList.toggle('growing', playing && usable);
  playBtn.disabled = !usable;
  stepBtn.disabled = !usable || playing;
  resetBtn.disabled = !usable;
  simSelect.disabled = useDemo || !usable;
  seedInput.disabled = !usable;
  verifyBtn.disabled = useDemo || !usable || verifyActive || provider?.kind !== 'gpu';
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

function syncProviderUi(): void {
  if (!provider) return;
  setText('r-sim', provider.label);
  if (provider.kind === 'demo') {
    setText('page-badge', 'Unlinked prototype · stand-in demo');
  } else {
    setText('page-badge', 'Unlinked prototype · WebGPU');
  }
  if (!useDemo) {
    simSelect.value = provider.kind === 'gpu' ? 'gpu' : 'cpu';
  }
  syncPlayUi();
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
    renderer?.resize(w, h);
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

function createProviderFor(backend: SimBackend): Roam3dProvider {
  if (backend === 'gpu') {
    return createGpuProvider({
      initialSeed: currentSeed(),
      onSourceChange: (src) => {
        camera.setDims(src.dims);
        renderer?.setSource(src);
        needsRedraw = true;
      },
    });
  }
  return createWorkerProvider();
}

function wireProviderErrors(target: Roam3dProvider): void {
  target.onError?.((msg) => {
    if (target !== provider) return;
    showError(`Simulation error: ${msg}`);
    playing = false;
    syncPlayUi();
  });
}

/**
 * Attach `next` to the active `GPUDevice` and bind (or rebind) the renderer to its
 * `Roam3dRenderSource`. Leaves the previous provider untouched if `attach()` throws.
 */
async function installProvider(next: Roam3dProvider, myOp: number): Promise<boolean> {
  if (!device || !canvasCtx) return false;
  const source = await next.attach(device);
  if (myOp !== opSeq || !device) {
    next.destroy();
    return false;
  }
  camera.setDims(source.dims);
  if (!renderer) {
    const nextRenderer = createRoam3dRenderer(device, canvasCtx, canvasFormat, source);
    const shaderErrors = await nextRenderer.checkShaders();
    if (myOp !== opSeq || !device) {
      nextRenderer.destroy();
      next.destroy();
      return false;
    }
    if (shaderErrors.length > 0) {
      nextRenderer.destroy();
      next.destroy();
      showError(`WGSL shader error: ${shaderErrors.join('; ')}`);
      return false;
    }
    renderer = nextRenderer;
  } else {
    renderer.setSource(source);
  }
  const prev = provider;
  provider = next;
  if (prev && prev !== next) prev.destroy();
  wireProviderErrors(next);
  syncProviderUi();
  return true;
}

async function restartWorld(myOp = ++opSeq): Promise<void> {
  if (!provider || !device) return;
  cancelVerify(true);
  showError('');
  busy = true;
  syncPlayUi();
  try {
    updateResidualUi(0);
    latestStep = 0;
    resetRateCounters();
    setText('r-step', '0');
    provider.setPace(currentPace());
    provider.setPlaying(playing);
    await provider.start(currentSeed());
    if (myOp !== opSeq) return;
    needsRedraw = true;
    renderOnce();
  } catch (err) {
    if (myOp !== opSeq) return;
    const msg = err instanceof Error ? err.message : String(err);
    if (provider.kind === 'gpu') {
      // Seed change may re-create Roam3dGpu; if that fails, fall back cleanly to CPU.
      showFallbackNote(`GPU simulation could not restart (${msg}). Fell back to CPU (worker).`);
      busy = false;
      await activateBackend('cpu', true);
      return;
    }
    showError(`Restart failed: ${msg}`);
  } finally {
    if (myOp === opSeq) {
      busy = false;
      syncPlayUi();
    }
  }
}

/**
 * Activate `'gpu'` or `'cpu'` (or demo when `?demo=1`), falling back automatically to the CPU
 * worker with a visible note when `Roam3dGpu.create` throws.
 */
async function activateBackend(requested: SimBackend, preserveFallbackNote = false): Promise<boolean> {
  if (!device || !canvasCtx) return false;
  const myOp = ++opSeq;
  cancelVerify(true);
  showError('');
  if (!preserveFallbackNote) showFallbackNote('');
  busy = true;
  syncPlayUi();

  try {
    if (useDemo) {
      const ok = await installProvider(createDemoProvider(), myOp);
      if (!ok || myOp !== opSeq) return false;
    } else if (requested === 'gpu') {
      const gpuProv = createProviderFor('gpu');
      try {
        const ok = await installProvider(gpuProv, myOp);
        if (!ok || myOp !== opSeq) return false;
      } catch (err) {
        gpuProv.destroy();
        if (myOp !== opSeq || !device) return false;
        const reason = err instanceof Error ? err.message : String(err);
        showFallbackNote(`GPU simulation unavailable (${reason}). Fell back to CPU (worker).`);
        const ok = await installProvider(createProviderFor('cpu'), myOp);
        if (!ok || myOp !== opSeq) return false;
      }
    } else {
      const ok = await installProvider(createProviderFor('cpu'), myOp);
      if (!ok || myOp !== opSeq) return false;
    }

    ready = true;
    syncCanvasSize();
    await restartWorld(myOp);
    return myOp === opSeq;
  } finally {
    if (myOp === opSeq) {
      busy = false;
      syncPlayUi();
    }
  }
}

function renderOnce(): void {
  if (!ready || !renderer) return;
  syncCanvasSize();
  renderer.render(camera, {
    peel: Number(peelInput.value) / 100,
    slice: Number(sliceInput.value) / 100,
    haze: Number(hazeInput.value) / 100,
    glass: glassInput.checked,
  });
  needsRedraw = false;
}

function tick(now: number): void {
  if (ready && !busy && renderer && provider) {
    const frame = provider.prepareFrame(now);
    if (frame.updated) {
      latestStep = frame.step;
      setText('r-step', fmtInt(frame.step));
      needsRedraw = true;
    }
    if (frame.stats) {
      updateReadouts(frame.stats);
    }

    if (playing || needsRedraw) {
      renderOnce();
      rateFrames++;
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
  requestAnimationFrame(tick);
}

// ---- Check against CPU (development verification aid) ----
function runCpuWorkerDigest(seed: number, steps: number, runId: number): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const w = new Worker(new URL('./kernel.worker.ts', import.meta.url), { type: 'module' });
    verifyWorker = w;
    const cleanup = () => {
      w.onmessage = null;
      w.onerror = null;
      w.onmessageerror = null;
      if (verifyWorker === w) verifyWorker = null;
      w.terminate();
    };
    w.onmessage = (event: MessageEvent<WorkerToMain>) => {
      const msg = event.data;
      if (msg.gen !== runId) return;
      if (msg.type === 'verifyDigestResult') {
        cleanup();
        resolve(msg.digest);
      } else if (msg.type === 'error') {
        cleanup();
        reject(new Error(msg.message));
      }
    };
    w.onerror = (event) => {
      cleanup();
      reject(new Error(event.message || 'CPU verification worker failed'));
    };
    w.onmessageerror = () => {
      cleanup();
      reject(new Error('CPU verification worker sent an unreadable message'));
    };
    const req: MainToWorker = { type: 'verifyDigest', gen: runId, seed: seed >>> 0, steps };
    w.postMessage(req);
  });
}

async function runCheckAgainstCpu(): Promise<void> {
  if (!ready || busy || verifyActive || !(provider instanceof GpuRoam3dProvider)) return;
  const gpuProv = provider;

  // Pause before reading the GPU digest so GPU step count stays fixed during comparison.
  if (playing) {
    playing = false;
    gpuProv.setPlaying(false);
    resetRateCounters();
    syncPlayUi();
  }

  const stepAtPause = gpuProv.currentStep;
  if (stepAtPause > MAX_VERIFY_STEPS) {
    setVerifyStatus(
      `Skipped: step ${fmtInt(stepAtPause)} exceeds the ${fmtInt(MAX_VERIFY_STEPS)}-step browser check cap. Start again to check an earlier step.`,
      'warn',
    );
    return;
  }

  const myRun = ++verifyRunId;
  verifyActive = true;
  syncPlayUi();
  setVerifyStatus(`Checking against CPU at step ${fmtInt(stepAtPause)}…`, 'pending');

  try {
    const gpuRes = await gpuProv.readDigest();
    if (myRun !== verifyRunId || provider !== gpuProv) return;
    if (gpuRes.step > MAX_VERIFY_STEPS) {
      setVerifyStatus(
        `Skipped: step ${fmtInt(gpuRes.step)} exceeds the ${fmtInt(MAX_VERIFY_STEPS)}-step browser check cap.`,
        'warn',
      );
      return;
    }

    const cpuDigest = await runCpuWorkerDigest(gpuRes.seed, gpuRes.step, myRun);
    if (myRun !== verifyRunId || provider !== gpuProv) return;

    if (gpuRes.digest === cpuDigest) {
      setVerifyStatus(
        `equal at step ${fmtInt(gpuRes.step)} (GPU ${gpuRes.digest}, CPU ${cpuDigest})`,
        'ok',
      );
    } else {
      setVerifyStatus(
        `DIFFERENT at step ${fmtInt(gpuRes.step)} (GPU ${gpuRes.digest}, CPU ${cpuDigest})`,
        'diff',
      );
    }
  } catch (err) {
    if (myRun !== verifyRunId) return;
    const msg = err instanceof Error ? err.message : String(err);
    setVerifyStatus(`Check failed: ${msg}`, 'diff');
  } finally {
    if (myRun === verifyRunId) {
      verifyActive = false;
      syncPlayUi();
    }
  }
}

// ---- Playback & settings events ----
playBtn.addEventListener('click', () => {
  if (!ready || busy || !provider) return;
  if (verifyActive) cancelVerify(true);
  playing = !playing;
  provider.setPlaying(playing);
  resetRateCounters();
  syncPlayUi();
  if (playing) needsRedraw = true;
});

stepBtn.addEventListener('click', () => {
  if (!ready || busy || playing || !provider) return;
  if (verifyActive) cancelVerify(true);
  void provider.stepOnce();
});

resetBtn.addEventListener('click', () => {
  if (!ready || busy || !provider) return;
  void restartWorld();
});

paceSelect.addEventListener('change', () => {
  if (!ready || !provider) return;
  provider.setPace(currentPace());
  resetRateCounters();
});

simSelect.addEventListener('change', () => {
  if (useDemo || !ready || busy) return;
  const chosen: SimBackend = simSelect.value === 'cpu' ? 'cpu' : 'gpu';
  void activateBackend(chosen);
});

verifyBtn.addEventListener('click', () => {
  void runCheckAgainstCpu();
});

seedInput.addEventListener('change', () => {
  seedInput.value = String(currentSeed());
  if (!ready || busy) return;
  void restartWorld();
});

gpuRetryBtn.addEventListener('click', () => {
  deviceRecoveries = 0;
  void bootWebGpu(useDemo ? 'cpu' : initialBackend);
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

if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => {
    if (ready && syncCanvasSize()) needsRedraw = true;
  }).observe(canvas);
}
window.addEventListener('resize', () => {
  if (ready && syncCanvasSize()) needsRedraw = true;
});

window.addEventListener('beforeunload', () => {
  cancelVerify(false);
  provider?.destroy();
  renderer?.destroy();
});

// ---- WebGPU lifecycle & device-lost recovery ----
function wireDevice(dev: GPUDevice): void {
  dev.addEventListener('uncapturederror', (e) => {
    if (dev !== device) return;
    const msg = (e as GPUUncapturedErrorEvent).error.message;
    console.error('WebGPU (softroam3d):', msg);
    showError(`WebGPU error: ${msg}`);
  });
  void dev.lost.then((info) => {
    if (dev !== device || info.reason === 'destroyed') return;
    void handleDeviceLost(info.message || info.reason || 'device lost');
  });
}

async function handleDeviceLost(reason: string): Promise<void> {
  opSeq++;
  cancelVerify(true);
  ready = false;
  busy = true;
  syncPlayUi();

  provider?.destroy();
  provider = null;
  renderer?.destroy();
  renderer = null;
  device = null;

  deviceRecoveries++;
  if (deviceRecoveries > MAX_DEVICE_RECOVERIES) {
    busy = false;
    showCapabilityBanner(`WebGPU device was lost repeatedly (${reason}).`, true);
    return;
  }

  const note = useDemo
    ? `WebGPU device was lost (${reason}). Reconnecting renderer…`
    : `WebGPU device was lost (${reason}). Fell back to CPU (worker).`;
  showFallbackNote(note);

  const ok = await bootWebGpu('cpu', true);
  if (!ok) {
    busy = false;
    syncPlayUi();
  }
}

async function bootWebGpu(requested: SimBackend, preserveFallbackNote = false): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.gpu) {
    showCapabilityBanner('Your browser does not expose navigator.gpu (WebGPU is missing or disabled).');
    return false;
  }

  let adapter: GPUAdapter | null = null;
  try {
    adapter = await navigator.gpu.requestAdapter();
  } catch (err) {
    showCapabilityBanner(`WebGPU adapter request failed: ${err instanceof Error ? err.message : String(err)}`, true);
    return false;
  }
  if (!adapter) {
    showCapabilityBanner('No compatible WebGPU graphics adapter was found on this device.', true);
    return false;
  }

  let nextDevice: GPUDevice;
  try {
    nextDevice = await adapter.requestDevice();
  } catch (err) {
    showCapabilityBanner(`WebGPU device creation failed: ${err instanceof Error ? err.message : String(err)}`, true);
    return false;
  }

  const ctx = canvasCtx ?? canvas.getContext('webgpu');
  if (!ctx) {
    nextDevice.destroy();
    showCapabilityBanner('Could not acquire a WebGPU canvas context.', true);
    return false;
  }

  hideCapabilityBanner();
  device = nextDevice;
  canvasCtx = ctx;
  canvasFormat = navigator.gpu.getPreferredCanvasFormat();
  wireDevice(nextDevice);

  const ok = await activateBackend(requested, preserveFallbackNote);
  if (!ok) return false;

  if (!rafStarted) {
    rafStarted = true;
    requestAnimationFrame(tick);
  }
  return true;
}

async function init(): Promise<void> {
  syncSliderOutputs();
  syncPresetUi();
  syncPlayUi();
  if (!useDemo) simSelect.value = initialBackend;
  await bootWebGpu(initialBackend);
}

void init();
