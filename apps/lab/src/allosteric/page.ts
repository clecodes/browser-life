import {
  AllostericWorld,
  WORLD_H,
  WORLD_W,
  type AllostericConfig,
} from "./kernel.ts";
import { measureWorld } from "./measure.ts";
import { PRESETS, presetById, type PresetId } from "./presets.ts";
import {
  DEFAULT_VIEW,
  drawWorld,
  type ColorMode,
  type FieldOverlay,
  type ViewOptions,
} from "./view.ts";

function $<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}

const presetEl = $<HTMLSelectElement>("preset");
const seedEl = $<HTMLInputElement>("seed");
const speedEl = $<HTMLSelectElement>("speed");
const overlayEl = $<HTMLSelectElement>("overlay");
const colorEl = $<HTMLSelectElement>("color-mode");
const playBtn = $<HTMLButtonElement>("play");
const stepBtn = $<HTMLButtonElement>("step-once");
const restartBtn = $<HTMLButtonElement>("restart");

const toggleAllostery = $<HTMLInputElement>("toggle-allostery");
const toggleBaffle = $<HTMLInputElement>("toggle-baffle");
const toggleErosion = $<HTMLInputElement>("toggle-erosion");
const toggleAnchoring = $<HTMLInputElement>("toggle-anchoring");
const toggleHeredity = $<HTMLInputElement>("toggle-heredity");
const toggleMutation = $<HTMLInputElement>("toggle-mutation");
const toggleTidal = $<HTMLInputElement>("toggle-tidal");
const toggleVectors = $<HTMLInputElement>("toggle-vectors");
const togglePorts = $<HTMLInputElement>("toggle-ports");

const canvas = $<HTMLCanvasElement>("tank");
const ctx = canvas.getContext("2d");
if (!ctx) throw new Error("2D canvas unavailable");

const fieldCanvas = document.createElement("canvas");
fieldCanvas.width = WORLD_W;
fieldCanvas.height = WORLD_H;
const fieldCtx = fieldCanvas.getContext("2d");
if (!fieldCtx) throw new Error("Offscreen 2D canvas unavailable");
const fieldImg = fieldCtx.createImageData(WORLD_W, WORLD_H);

const descEl = $<HTMLParagraphElement>("description");
const directionEl = $<HTMLSpanElement>("direction");
const matterEl = $<HTMLSpanElement>("matter");

const statStep = $<HTMLElement>("stat-step");
const statPop = $<HTMLElement>("stat-pop");
const statL1 = $<HTMLElement>("stat-l1");
const statRings = $<HTMLElement>("stat-rings");
const statL2 = $<HTMLElement>("stat-l2");
const statL3 = $<HTMLElement>("stat-l3");
const statL4 = $<HTMLElement>("stat-l4");
const statLargest = $<HTMLElement>("stat-largest");
const statHairball = $<HTMLElement>("stat-hairball");
const statBonds = $<HTMLElement>("stat-bonds");
const statAnchors = $<HTMLElement>("stat-anchors");
const statWake = $<HTMLElement>("stat-wake");
const statShed = $<HTMLElement>("stat-shed");

const statTurnover = $<HTMLElement>("stat-turnover");
const statGen = $<HTMLElement>("stat-gen");
const statArcDeg = $<HTMLElement>("stat-arcdeg");
const statCapDeg = $<HTMLElement>("stat-capdeg");
const statMix = $<HTMLElement>("stat-mix");
const statClades = $<HTMLElement>("stat-clades");

for (const p of PRESETS) {
  const opt = document.createElement("option");
  opt.value = p.id;
  opt.textContent = p.name;
  presetEl.appendChild(opt);
}

const params = new URLSearchParams(window.location.search);
const initialPreset = presetById(params.get("preset") ?? "tidal");
presetEl.value = initialPreset.id;
if (params.has("seed")) seedEl.value = params.get("seed") ?? "1";
if (params.has("color")) colorEl.value = params.get("color") ?? "tiers";

let viewOpts: ViewOptions = {
  ...DEFAULT_VIEW,
  colorMode: (colorEl.value as ColorMode) || "tiers",
};
let world: AllostericWorld;
let running = true;
let stepsPerFrame = Number(speedEl.value) || 4;

function resizeCanvas(): void {
  const scale = 6;
  canvas.width = WORLD_W * scale;
  canvas.height = WORLD_H * scale;
}

function syncTogglesFromConfig(cfg: AllostericConfig): void {
  toggleAllostery.checked = cfg.allostery;
  toggleBaffle.checked = cfg.baffleFlow;
  toggleErosion.checked = cfg.shearErosion;
  toggleAnchoring.checked = cfg.anchoring;
  toggleHeredity.checked = cfg.heredity;
  toggleMutation.checked = cfg.mutation;
  toggleTidal.checked = cfg.tidal;
}

function buildWorldFromPreset(id: PresetId): void {
  const preset = presetById(id);
  const parsed = Number(seedEl.value);
  const seed = Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : 1;
  world = new AllostericWorld({ ...preset.config, seed });
  descEl.textContent = preset.summary;
  syncTogglesFromConfig(world.cfg);
  renderAndStats();
}

function renderAndStats(): void {
  if (!ctx) return;
  drawWorld(ctx, world, fieldCanvas, fieldImg, viewOpts);
  const m = measureWorld(world);

  statStep.textContent = m.step.toLocaleString();
  statPop.textContent = `${m.activeParticles} / ${m.maxParticles}`;
  statL1.textContent = `${m.l1Motifs}`;
  statRings.textContent = `${m.l1ClosedRings}`;
  statL2.textContent = `${m.l2Modules} (${m.particlesInL2Plus}p)`;
  statL3.textContent = `${m.l3Reefs} (${m.modulesInL3} modules, biggest ${m.largestReefModules})`;
  statL4.textContent = `${m.l4Colonies} (${m.reefsInL4} reefs, biggest ${m.largestColonyReefs})`;
  statLargest.textContent = `${m.largestAssembly}`;
  statHairball.textContent = `${(m.prematureCrosslinkShare * 100).toFixed(0)}%`;
  statBonds.textContent = `${m.tier1Bonds} / ${m.tier2Bonds} / ${m.tier3Bonds}`;
  statAnchors.textContent = `${m.anchoredCaps}`;
  statWake.textContent = `${(m.wakeFraction * 100).toFixed(1)}% wake · ${(m.jetFraction * 100).toFixed(1)}% jet`;
  statShed.textContent = `${m.shedEvents} (T3:${m.tier3Breaks} T4:${m.tier4Breaks} P:${m.anchorBreaks})`;

  statTurnover.textContent = `+${m.births.toLocaleString()} / -${m.deaths.toLocaleString()}`;
  statGen.textContent = m.meanGeneration.toFixed(1);
  statArcDeg.textContent = `${m.meanArcDeg.toFixed(1)}° ± ${m.stdArcDeg.toFixed(1)}°`;
  statCapDeg.textContent = `${m.meanCapDeg.toFixed(1)}°`;
  statMix.textContent = `${m.meanMixArc.toFixed(0)} / ${m.meanMixJoint.toFixed(0)} / ${m.meanMixCap.toFixed(0)}%`;
  statClades.textContent = `${m.distinctClades}`;

  matterEl.textContent = m.matterResidual === 0 ? "exact (0)" : `ERR ${m.matterResidual}`;
  matterEl.classList.toggle("err", m.matterResidual !== 0);

  if (!world.cfg.baffleFlow) {
    directionEl.textContent = world.flow.direction > 0 ? "Uniform stream →" : "← Uniform stream";
  } else if (world.cfg.tidal) {
    directionEl.textContent = world.flow.direction > 0 ? "Tide → (Darcy baffle)" : "← Tide (Darcy baffle)";
  } else {
    directionEl.textContent = "Darcy stream →";
  }
}

presetEl.addEventListener("change", () => buildWorldFromPreset(presetEl.value as PresetId));
seedEl.addEventListener("change", () => buildWorldFromPreset(presetEl.value as PresetId));
restartBtn.addEventListener("click", () => buildWorldFromPreset(presetEl.value as PresetId));

speedEl.addEventListener("change", () => {
  stepsPerFrame = Math.max(1, Number(speedEl.value) || 4);
});

playBtn.addEventListener("click", () => {
  running = !running;
  playBtn.textContent = running ? "Pause" : "Play";
});

stepBtn.addEventListener("click", () => {
  running = false;
  playBtn.textContent = "Play";
  world.stepMany(20);
  renderAndStats();
});

toggleAllostery.addEventListener("change", () => {
  world.cfg.allostery = toggleAllostery.checked;
});
toggleBaffle.addEventListener("change", () => {
  world.cfg.baffleFlow = toggleBaffle.checked;
});
toggleErosion.addEventListener("change", () => {
  world.cfg.shearErosion = toggleErosion.checked;
});
toggleAnchoring.addEventListener("change", () => {
  world.cfg.anchoring = toggleAnchoring.checked;
});
toggleHeredity.addEventListener("change", () => {
  world.cfg.heredity = toggleHeredity.checked;
});
toggleMutation.addEventListener("change", () => {
  world.cfg.mutation = toggleMutation.checked;
});
toggleTidal.addEventListener("change", () => {
  world.cfg.tidal = toggleTidal.checked;
});

overlayEl.addEventListener("change", () => {
  viewOpts = { ...viewOpts, overlay: overlayEl.value as FieldOverlay };
  renderAndStats();
});
colorEl.addEventListener("change", () => {
  viewOpts = { ...viewOpts, colorMode: colorEl.value as ColorMode };
  renderAndStats();
});
toggleVectors.addEventListener("change", () => {
  viewOpts = { ...viewOpts, showVectors: toggleVectors.checked };
  renderAndStats();
});
togglePorts.addEventListener("change", () => {
  viewOpts = { ...viewOpts, showPorts: togglePorts.checked };
  renderAndStats();
});

canvas.addEventListener("pointerdown", (ev) => {
  const rect = canvas.getBoundingClientRect();
  const wx = ((ev.clientX - rect.left) / rect.width) * WORLD_W;
  const wy = ((ev.clientY - rect.top) / rect.height) * WORLD_H;
  world.disturb(wx, wy);
  renderAndStats();
});

resizeCanvas();
buildWorldFromPreset(initialPreset.id);

let frame = 0;
function loop(): void {
  if (running) {
    world.stepMany(stepsPerFrame);
    frame++;
    if (frame % 2 === 0 || stepsPerFrame <= 4) {
      renderAndStats();
    } else if (ctx) {
      drawWorld(ctx, world, fieldCanvas, fieldImg, viewOpts);
    }
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
