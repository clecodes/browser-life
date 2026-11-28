/**
 * The /softroam3d/ WebGPU lab page.
 *
 * Driven purely through `Roam3dProvider` (currently `createDemoProvider()` from `demo.ts` as a stand-in) and
 * `createRoam3dRenderer` reading ONLY the three GPU storage buffers (`cells`, `floorFood`, `waterFood`).
 */

import './style.css';

import { Roam3dCamera, type Roam3dPresetId } from './camera.ts';
import { createDemoProvider } from './demo.ts';
import type { Roam3dProvider, Roam3dStats } from './provider.ts';
import { createRoam3dRenderer, type Roam3dRenderer } from './render.ts';
import { createRoam3dBufferSource, type Roam3dGpuSource } from './source.ts';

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
const seedInput = el<HTMLInputElement>('seed');
const peelInput = el<HTMLInputElement>('peel');
const sliceInput = el<HTMLInputElement>('slice');
const hazeInput = el<HTMLInputElement>('haze');
const glassInput = el<HTMLInputElement>('glass');
const presetBtns = [...document.querySelectorAll<HTMLButtonElement>('.tank-presets button[data-preset]')];

const MAX_DPR = 2;
const MAX_SIDE = 2048;

// ---- Provider & camera state ----
const provider: Roam3dProvider = createDemoProvider();
const camera = new Roam3dCamera('oblique', provider.dims);
let activePreset: Roam3dPresetId | null = 'oblique';

let device: GPUDevice | null = null;
let gpuSource: Roam3dGpuSource | null = null;
let renderer: Roam3dRenderer | null = null;
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
let ready = false;
let needsUpload = true;
let needsRedraw = true;
let stepCarry = 0;

// Rolling rate trackers (500ms window)
let lastRafAt = 0;
let rateWindowStart = performance.now();
let rateSteps = 0;
let rateFrames = 0;
let measuredStepsPerSec = 0;
let measuredFps = 0;

function currentSeed(): number {
  const raw = Math.floor(Number(seedInput.value));
  if (!Number.isFinite(raw) || raw < 0) return 0;
  return Math.min(0xffffffff, raw) >>> 0;
}

function showCapabilityBanner(reason: string): void {
  setText('gpu-banner-reason', reason);
  el('gpu-banner').hidden = false;
  el('stage').hidden = true;
  playing = false;
  ready = false;
}

function showError(msg: string): void {
  setText('error', msg);
}

function syncPlayUi(): void {
  playBtn.textContent = playing ? 'Pause' : 'Play';
  playBtn.classList.toggle('growing', playing && ready);
  playBtn.disabled = !ready;
  stepBtn.disabled = !ready || playing;
  resetBtn.disabled = !ready;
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

function updateReadouts(stats: Roam3dStats): void {
  setText('r-step', fmtInt(stats.step));
  setText('r-cells', fmtInt(stats.liveCells));
  setText('r-bodies', fmtInt(stats.bodies));
  setText('r-off-floor', `${(stats.offFloorShare * 100).toFixed(1)}%`);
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

function packAndUpload(): Roam3dStats {
  const packed = provider.pack();
  if (gpuSource) {
    gpuSource.uploadCells(packed.cells);
    gpuSource.uploadFloor(packed.floorFood);
    gpuSource.uploadWater(packed.waterFood);
  }
  needsUpload = false;
  needsRedraw = true;
  return packed.stats;
}

function restartWorld(): void {
  provider.start(currentSeed());
  stepCarry = 0;
  rateWindowStart = performance.now();
  rateSteps = 0;
  rateFrames = 0;
  measuredStepsPerSec = 0;
  const stats = packAndUpload();
  updateReadouts(stats);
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
  if (ready && renderer) {
    const dtSec = lastRafAt > 0 ? Math.min(0.1, (now - lastRafAt) / 1000) : 0;
    lastRafAt = now;

    let latestStats: Roam3dStats | null = null;
    if (playing && dtSec > 0) {
      const targetPace = Math.max(1, Number(paceSelect.value) || 30);
      stepCarry = Math.min(stepCarry + dtSec * targetPace, 16);
      const stepsToRun = Math.floor(stepCarry);
      if (stepsToRun > 0) {
        stepCarry -= stepsToRun;
        provider.step(stepsToRun);
        rateSteps += stepsToRun;
        needsUpload = true;
      }
    }

    if (needsUpload) {
      latestStats = packAndUpload();
    }

    if (playing || needsRedraw) {
      renderOnce();
      rateFrames++;
    }

    const elapsed = now - rateWindowStart;
    if (elapsed >= 500) {
      measuredStepsPerSec = (rateSteps * 1000) / elapsed;
      measuredFps = (rateFrames * 1000) / elapsed;
      rateWindowStart = now;
      rateSteps = 0;
      rateFrames = 0;
      setText('r-rate', fmtInt(measuredStepsPerSec));
      setText('r-fps', fmtInt(measuredFps));
    }

    if (latestStats) {
      updateReadouts(latestStats);
    }
  }
  requestAnimationFrame(tick);
}

// ---- Playback & settings events ----
playBtn.addEventListener('click', () => {
  if (!ready) return;
  playing = !playing;
  lastRafAt = 0;
  stepCarry = 0;
  syncPlayUi();
  if (playing) needsRedraw = true;
});

stepBtn.addEventListener('click', () => {
  if (!ready || playing) return;
  provider.step(1);
  const stats = packAndUpload();
  updateReadouts(stats);
  renderOnce();
});

resetBtn.addEventListener('click', () => {
  if (!ready) return;
  restartWorld();
  renderOnce();
});

seedInput.addEventListener('change', () => {
  seedInput.value = String(currentSeed());
  if (!ready) return;
  restartWorld();
  renderOnce();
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
  renderer?.destroy();
  gpuSource?.destroy();
});

// ---- Boot WebGPU ----
async function init(): Promise<void> {
  syncSliderOutputs();
  syncPresetUi();
  syncPlayUi();

  if (typeof navigator === 'undefined' || !navigator.gpu) {
    showCapabilityBanner('Your browser does not expose navigator.gpu (WebGPU is missing or disabled).');
    return;
  }

  let adapter: GPUAdapter | null = null;
  try {
    adapter = await navigator.gpu.requestAdapter();
  } catch (err) {
    showCapabilityBanner(`WebGPU adapter request failed: ${err instanceof Error ? err.message : String(err)}`);
    return;
  }
  if (!adapter) {
    showCapabilityBanner('No compatible WebGPU graphics adapter was found on this device.');
    return;
  }

  try {
    device = await adapter.requestDevice();
  } catch (err) {
    showCapabilityBanner(`WebGPU device creation failed: ${err instanceof Error ? err.message : String(err)}`);
    return;
  }

  device.addEventListener('uncapturederror', (e) => {
    const msg = (e as GPUUncapturedErrorEvent).error.message;
    console.error('WebGPU (softroam3d):', msg);
    showError(`WebGPU error: ${msg}`);
  });
  device.lost.then((info) => {
    if (info.reason !== 'destroyed') {
      showError(`WebGPU device lost: ${info.message || info.reason}`);
      playing = false;
      ready = false;
      syncPlayUi();
    }
  });

  const ctx = canvas.getContext('webgpu');
  if (!ctx) {
    showCapabilityBanner('Could not acquire a WebGPU canvas context.');
    return;
  }

  const format = navigator.gpu.getPreferredCanvasFormat();
  gpuSource = createRoam3dBufferSource(device, provider.dims);
  renderer = createRoam3dRenderer(device, ctx, format, gpuSource);

  const shaderErrors = await renderer.checkShaders();
  if (shaderErrors.length > 0) {
    showError(`WGSL shader error: ${shaderErrors.join('; ')}`);
    return;
  }

  ready = true;
  syncPlayUi();
  syncCanvasSize();
  restartWorld();
  renderOnce();
  requestAnimationFrame(tick);
}

void init();
