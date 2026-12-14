import {
  BASIN_NAMES,
  CELL_WORLD_SCALE,
  CORAL_SOLID_THRESHOLD,
  GENESIS_PRESETS,
  GH,
  GW,
  MAX_BONDS,
  MAX_CELLS,
  ROLE_CALC,
  ROLE_COLORS,
  ROLE_MUSCLE,
  ROLE_NAMES,
  ROLE_PHAGO,
  ROLE_SENSOR,
  SENSOR_TARGET_NAMES,
  WORLD_H,
  WORLD_W,
  captureEraArchive,
  createGenesisCpuEngine,
  inspectClusterAtCell,
  runEraDuel,
  type ClusterSummary,
  type EraGenomeArchive,
  type GenesisEpochKind,
  type GenesisHistoryPoint,
  type GenesisLens,
  type GenesisMetrics,
  type GenesisPreset,
} from "./model.ts";
import { createGenesisGpuEngine, type GenesisGpuEngine, type GenesisGpuTool } from "./gpu.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

let stage = $<HTMLCanvasElement>("stage");
const studioEl = document.querySelector(".studio") as HTMLElement;
const presetSel = $<HTMLSelectElement>("preset");
const backendBadge = $("backend-badge");
const toastEl = $<HTMLOutputElement>("toast");
const basinBar = $("basin-bar");
const clusterCard = $<HTMLElement>("cluster-card");
const labDrawer = $<HTMLElement>("lab-drawer");
const sparkCanvas = $<HTMLCanvasElement>("sparklines");
const bauplanCanvas = $<HTMLCanvasElement>("cl-bauplan");

type ToolMode = "inspect" | "upwell" | "eddy" | "anoxic" | "scalpel" | "pan";

const TOOL_KIND_MAP: Record<ToolMode, number> = {
  inspect: 0,
  pan: 0,
  upwell: 1,
  eddy: 2,
  anoxic: 3,
  scalpel: 5,
};

const EPOCH_LABELS: Record<GenesisEpochKind, string> = {
  none: "Calm",
  vent_eruption: "🌋 Vent Surge",
  solar_bleach: "☀️ Solar Bleach",
  reef_quake: "🌊 Reef Quake",
};

interface NaturalistFirst {
  key: string;
  label: string;
  tick: number | null;
  check: (m: GenesisMetrics) => boolean;
}

function createFirstsTracker(): NaturalistFirst[] {
  return [
    { key: "loop", label: "Closed Ring / Truss Body", tick: null, check: (m) => m.closedLoops >= 1 },
    { key: "anchor", label: "Rooted Coral Holdfast", tick: null, check: (m) => m.anchoredCells >= 1 },
    { key: "holo", label: "Multi-Genome Holobiont", tick: null, check: (m) => m.holobiontBonds >= 1 },
    { key: "reflex", label: "Neural Reflex Cascade", tick: null, check: (m) => m.activeReflexes >= 6 },
    { key: "invade", label: "Cross-Basin Invasion", tick: null, check: (m) => m.basinInvasions >= 5 },
    { key: "tissue", label: "Multi-Tissue Organism", tick: null, check: (m) => m.withinClusterH >= 0.75 },
    { key: "giant", label: "Macro Reef Colony (≥25)", tick: null, check: (m) => m.maxClusterSize >= 25 },
  ];
}

const params = new URLSearchParams(location.search);
let seed = Number(params.get("seed") ?? 7701) || 7701;
let preset: GenesisPreset = (params.get("preset") as GenesisPreset) || "archipelago_reef";
if (!(preset in GENESIS_PRESETS)) preset = "archipelago_reef";
const initialSkip = Number(params.get("skip") ?? 0) || 0;
const forceCpu = params.get("cpu") === "1";
presetSel.value = preset;

let gpuEngine: GenesisGpuEngine | null = null;
let cpuEngine: ReturnType<typeof createGenesisCpuEngine> | null = null;
let ctx2d: CanvasRenderingContext2D | null = null;

let paused = false;
let speed = 2;
let burstRemaining = 0;
let tool: ToolMode = "inspect";
let lens: GenesisLens = "natural";
let camX = WORLD_W * 0.5;
let camY = WORLD_H * 0.5;
let camZoom = 1.0;
let selectedCell = -1;
let selectedLineage = 0;
let lastClusterX = WORLD_W * 0.5;
let lastClusterY = WORLD_H * 0.5;
let followSelected = false;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let frameCount = 0;

let lightSetting = 1;
let mutationSetting = 1;
let initGen = 0;

let earlyArchive: EraGenomeArchive | null = null;
let firsts: NaturalistFirst[] = createFirstsTracker();

const activeTool: GenesisGpuTool = { kind: 0, active: false, x: 0, y: 0, radius: 115 };
let hoverInCanvas = false;

function showToast(msg: string, ms = 2400) {
  clearTimeout(toastTimer);
  toastEl.textContent = msg;
  toastEl.hidden = false;
  if (ms > 0) toastTimer = setTimeout(() => { toastEl.hidden = true; }, ms);
}

function viewHalfExtents(): { hx: number; hy: number } {
  const rect = stage.getBoundingClientRect();
  const aspect = Math.max(0.25, rect.width / Math.max(1, rect.height));
  const worldAspect = WORLD_W / WORLD_H;
  if (aspect >= worldAspect) {
    const hy = (WORLD_H * 0.5) / camZoom;
    return { hx: hy * aspect, hy };
  }
  const hx = (WORLD_W * 0.5) / camZoom;
  return { hx, hy: hx / aspect };
}

function screenToWorld(sx: number, sy: number): { x: number; y: number } {
  const rect = stage.getBoundingClientRect();
  const nx = ((sx - rect.left) / Math.max(1, rect.width)) * 2 - 1;
  const ny = 1 - ((sy - rect.top) / Math.max(1, rect.height)) * 2;
  const { hx, hy } = viewHalfExtents();
  return { x: camX + nx * hx, y: camY - ny * hy };
}

function clampCamera() {
  camZoom = Math.max(1.0, Math.min(5.5, camZoom));
  const { hx, hy } = viewHalfExtents();
  camX = hx >= WORLD_W * 0.5 ? WORLD_W * 0.5 : Math.max(hx, Math.min(WORLD_W - hx, camX));
  camY = hy >= WORLD_H * 0.5 ? WORLD_H * 0.5 : Math.max(hy, Math.min(WORLD_H - hy, camY));
}

function setFollow(on: boolean) {
  followSelected = on && selectedCell >= 0;
  $("cl-follow").classList.toggle("active", followSelected);
  $("cl-follow").textContent = followSelected ? "🎯 Following" : "🎯 Follow";
  if (followSelected && camZoom < 2.6) {
    camZoom = 3.0;
    clampCamera();
  }
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(window.innerWidth * dpr));
  const h = Math.max(1, Math.round(window.innerHeight * dpr));
  if (gpuEngine) {
    gpuEngine.resize(w, h);
  } else {
    stage.width = w;
    stage.height = h;
  }
}

function resetStageCanvas() {
  const fresh = stage.cloneNode(false) as HTMLCanvasElement;
  stage.replaceWith(fresh);
  stage = fresh;
  bindCanvasEvents(stage);
}

function updateFirsts(m: GenesisMetrics) {
  for (const f of firsts) {
    if (f.tick === null && f.check(m)) {
      f.tick = m.tick;
    }
  }
}

async function initBackend(newSeed: number, newPreset: GenesisPreset, skipTicks = 0) {
  const myGen = ++initGen;
  seed = newSeed;
  preset = newPreset;
  presetSel.value = preset;
  selectedCell = -1;
  selectedLineage = 0;
  setFollow(false);
  clusterCard.hidden = true;
  burstRemaining = 0;
  activeTool.active = false;
  firsts = createFirstsTracker();
  earlyArchive = null;
  basinBar.hidden = !GENESIS_PRESETS[preset].archipelagoWalls;
  $("duel-result").textContent =
    "Pit your current evolved clades head-to-head against the early-era founders in a conserved shared arena (0× mutation).";

  if (gpuEngine) {
    gpuEngine.destroy();
    gpuEngine = null;
  }
  cpuEngine = null;
  ctx2d = null;

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  stage.width = Math.max(1, Math.round(window.innerWidth * dpr));
  stage.height = Math.max(1, Math.round(window.innerHeight * dpr));

  let nextGpu: GenesisGpuEngine | null = null;
  if (!forceCpu) {
    try {
      nextGpu = await createGenesisGpuEngine(stage, seed, preset);
      if (myGen !== initGen) {
        nextGpu?.destroy();
        return;
      }
      if (nextGpu) {
        nextGpu.setLightOverride(lightSetting);
        nextGpu.setMutationScale(mutationSetting);
        // Capture initial founder archive BEFORE skipping forward so Era Duel compares t=0 founders vs skipTicks!
        earlyArchive = nextGpu.captureArchive();
        if (skipTicks > 0) nextGpu.step(skipTicks);
        const m = await nextGpu.syncSnapshot();
        if (myGen !== initGen) {
          nextGpu.destroy();
          return;
        }
        gpuEngine = nextGpu;
        backendBadge.textContent = "⚡ WebGPU Compute";
        backendBadge.classList.remove("cpu");
        updateHud(m, gpuEngine.history);
      }
    } catch {
      nextGpu?.destroy();
      nextGpu = null;
    }
  }

  if (myGen !== initGen) return;

  if (!gpuEngine) {
    resetStageCanvas();
    stage.width = Math.max(1, Math.round(window.innerWidth * dpr));
    stage.height = Math.max(1, Math.round(window.innerHeight * dpr));
    cpuEngine = createGenesisCpuEngine(seed, preset);
    cpuEngine.setLightOverride(lightSetting);
    cpuEngine.setMutationScale(mutationSetting);
    earlyArchive = captureEraArchive(cpuEngine.buf);
    ctx2d = stage.getContext("2d", { alpha: false });
    backendBadge.textContent = "CPU Fallback";
    backendBadge.classList.add("cpu");
    if (skipTicks > 0) {
      for (let i = 0; i < skipTicks; i++) cpuEngine.step();
    }
    updateHud(cpuEngine.metrics(), cpuEngine.history);
  }

  $("era-badge").textContent = `Era A @ t=${earlyArchive?.tick ?? 0}`;
  $("preset-blurb").textContent = `${GENESIS_PRESETS[preset].blurb} (Seed #${seed})`;
  showToast(`${GENESIS_PRESETS[preset].label} · ${gpuEngine ? "WebGPU Compute active" : "CPU reference active"}`, 2200);
}

/** Draw live 2D Bauplan mini-diagram highlighting closed loops, anchored roots, holobionts & nerve pulses! */
function renderBauplanSchematic(cl: ClusterSummary) {
  const ctx = bauplanCanvas.getContext("2d");
  if (!ctx) return;
  const w = bauplanCanvas.width;
  const h = bauplanCanvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "rgba(3, 14, 26, 0.92)";
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "rgba(120, 215, 225, 0.08)";
  ctx.lineWidth = 1;
  for (let gx = 20; gx < w; gx += 20) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let gy = 20; gy < h; gy += 20) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }

  if (cl.nodes.length === 0) return;
  let maxR = 16;
  for (const n of cl.nodes) {
    const r = Math.hypot(n.dx, n.dy);
    if (r > maxR) maxR = r;
  }
  const scale = Math.min(2.1, Math.min(w * 0.42, h * 0.39) / maxR);
  const ox = w * 0.5;
  const oy = h * 0.5;

  ctx.lineWidth = Math.max(1.5, 2.6 * Math.min(1.2, scale));
  for (let i = 0; i < cl.nodes.length; i++) {
    const a = cl.nodes[i];
    const ax = ox + a.dx * scale;
    const ay = oy + a.dy * scale;
    for (const j of a.neighbors) {
      if (j <= i) continue;
      const b = cl.nodes[j];
      const isHolo = a.lineageId !== b.lineageId;
      const exc = Math.max(a.exc, b.exc);
      ctx.strokeStyle = isHolo
        ? "#ff94f5"
        : exc > 0.25
          ? "#fff699"
          : "rgba(145, 240, 244, 0.62)";
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ox + b.dx * scale, oy + b.dy * scale);
      ctx.stroke();
    }
  }

  const nodeR = Math.max(3.6, Math.min(8.5, 6.2 * Math.sqrt(scale)));
  for (const n of cl.nodes) {
    const px = ox + n.dx * scale;
    const py = oy + n.dy * scale;
    const col = ROLE_COLORS[n.role % 6];
    ctx.save();
    ctx.translate(px, py);
    if (n.anchored) {
      ctx.strokeStyle = "#ffcc55";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, nodeR * 1.45, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.rotate(n.angle);
    ctx.fillStyle = col;
    if (n.role === ROLE_MUSCLE) {
      ctx.beginPath();
      ctx.ellipse(0, 0, nodeR * 1.28, nodeR * 0.76, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (n.role === ROLE_CALC) {
      ctx.beginPath();
      for (let s = 0; s < 6; s++) {
        const a = (s * Math.PI) / 3;
        const vx = Math.cos(a) * nodeR * 1.08;
        const vy = Math.sin(a) * nodeR * 1.08;
        if (s === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fill();
    } else if (n.role === ROLE_PHAGO) {
      ctx.beginPath();
      ctx.arc(0, 0, nodeR * 1.08, 0.45, Math.PI * 2 - 0.45);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, nodeR, 0, Math.PI * 2);
      ctx.fill();
      if (n.role === ROLE_SENSOR) {
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(nodeR * 0.35, 0, nodeR * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

/** Crisp Canvas 2D fallback renderer when WebGPU is unavailable. */
function renderCpuFallback() {
  if (!cpuEngine || !ctx2d) return;
  const ctx = ctx2d;
  const buf = cpuEngine.buf;
  const cw = stage.width,
    ch = stage.height;
  const { hx: halfW, hy: halfH } = viewHalfExtents();
  const xMin = camX - halfW,
    yMin = camY - halfH;
  const sx = cw / (2 * halfW),
    sy = ch / (2 * halfH);

  const grad = ctx.createLinearGradient(0, 0, 0, ch);
  grad.addColorStop(0, "#126d82");
  grad.addColorStop(0.5, "#062a46");
  grad.addColorStop(1, "#030d1e");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, cw, ch);

  const cellW = CELL_WORLD_SCALE * sx;
  const cellH = CELL_WORLD_SCALE * sy;
  for (let gy = 0; gy < GH; gy++) {
    const py = (gy * CELL_WORLD_SCALE - yMin) * sy;
    if (py + cellH < 0 || py > ch) continue;
    for (let gx = 0; gx < GW; gx++) {
      const px = (gx * CELL_WORLD_SCALE - xMin) * sx;
      if (px + cellW < 0 || px > cw) continue;
      const idx = gy * GW + gx;
      const coral = buf.gridMatter[idx * 4 + 2];
      if (coral >= CORAL_SOLID_THRESHOLD) {
        const l = buf.gridEnv[idx * 4 + 0];
        ctx.fillStyle = `rgb(${Math.round(35 + l * 85)},${Math.round(48 + l * 72)},${Math.round(52 + l * 40)})`;
        ctx.fillRect(px, py, cellW + 0.8, cellH + 0.8);
      } else if (lens === "oxygen") {
        const o2 = buf.gridEnv[idx * 4 + 1];
        ctx.fillStyle = o2 < 0.4 ? `rgba(148,40,178,${(0.45 * (1 - o2)).toFixed(2)})` : `rgba(38,192,235,${(0.32 * o2).toFixed(2)})`;
        ctx.fillRect(px, py, cellW + 0.5, cellH + 0.5);
      } else if (lens === "nutrients") {
        const n = buf.gridMatter[idx * 4 + 0];
        const o = buf.gridMatter[idx * 4 + 1];
        if (n > 0 || o > 0) {
          ctx.fillStyle = n >= o ? `rgba(48,220,130,${Math.min(0.45, n * 0.14).toFixed(2)})` : `rgba(218,116,225,${Math.min(0.45, o * 0.14).toFixed(2)})`;
          ctx.fillRect(px, py, cellW + 0.5, cellH + 0.5);
        }
      }
    }
  }

  ctx.lineWidth = Math.max(1.2, 2.2 * camZoom);
  for (let i = 0; i < MAX_CELLS; i++) {
    const m0 = buf.meta[i * 4];
    if ((m0 & 1) === 0) continue;
    const bc = buf.meta[i * 4 + 2];
    const ax = (buf.posVel[i * 4 + 0] - xMin) * sx;
    const ay = (buf.posVel[i * 4 + 1] - yMin) * sy;
    const linI = buf.meta[i * 4 + 1];
    for (let k = 0; k < bc; k++) {
      const j = buf.bondPartner[i * MAX_BONDS + k];
      if (j <= i || (buf.meta[j * 4] & 1) === 0) continue;
      const bx = (buf.posVel[j * 4 + 0] - xMin) * sx;
      const by = (buf.posVel[j * 4 + 1] - yMin) * sy;
      const isHolo = buf.meta[j * 4 + 1] !== linI;
      const exc = Math.max((buf.meta[i * 4 + 3] >>> 4) & 255, (buf.meta[j * 4 + 3] >>> 4) & 255);
      ctx.strokeStyle =
        linI === selectedLineage && selectedLineage !== 0
          ? "#dcfff6"
          : isHolo
            ? "#ff94f5"
            : exc > 60
              ? "#fff699"
              : "rgba(140,238,240,0.56)";
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
  }

  for (let i = 0; i < MAX_CELLS; i++) {
    const m0 = buf.meta[i * 4];
    if ((m0 & 1) === 0) continue;
    const px = (buf.posVel[i * 4 + 0] - xMin) * sx;
    const py = (buf.posVel[i * 4 + 1] - yMin) * sy;
    if (px < -20 || px > cw + 20 || py < -20 || py > ch + 20) continue;
    const role = (m0 >>> 1) & 7;
    const lin = buf.meta[i * 4 + 1];
    const flags = buf.meta[i * 4 + 3];
    const ang = buf.state[i * 4 + 1];
    const r = Math.max(2.8, 5.8 * sx * 1.15);
    ctx.fillStyle = lens === "lineages" ? `hsl(${(lin * 137.5) % 360}, 78%, 62%)` : ROLE_COLORS[role % 6];
    ctx.save();
    ctx.translate(px, py);
    if ((flags & 2) !== 0) {
      ctx.strokeStyle = "#ffcc55";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.38, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.rotate(ang);
    if (role === ROLE_MUSCLE) {
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.25, r * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (role === ROLE_CALC) {
      ctx.beginPath();
      for (let s = 0; s < 6; s++) {
        const a = (s * Math.PI) / 3;
        if (s === 0) ctx.moveTo(Math.cos(a) * r * 1.1, Math.sin(a) * r * 1.1);
        else ctx.lineTo(Math.cos(a) * r * 1.1, Math.sin(a) * r * 1.1);
      }
      ctx.closePath();
      ctx.fill();
    } else if (role === ROLE_PHAGO) {
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.1, 0.45, Math.PI * 2 - 0.45);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      if (role === ROLE_SENSOR) {
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(r * 0.35, 0, r * 0.32, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    if ((selectedLineage !== 0 && lin === selectedLineage) || i === selectedCell) {
      ctx.strokeStyle = "#e6fff8";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py, r * 1.45, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  if (hoverInCanvas && TOOL_KIND_MAP[tool] > 0) {
    const tx = (activeTool.x - xMin) * sx;
    const ty = (activeTool.y - yMin) * sy;
    const tr = activeTool.radius * sx;
    ctx.strokeStyle = activeTool.active ? "rgba(110, 255, 240, 0.85)" : "rgba(110, 235, 240, 0.38)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(tx, ty, tr, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function renderSparklines(canvas: HTMLCanvasElement, hist: GenesisHistoryPoint[]) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width,
    h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "rgba(4, 18, 30, 0.78)";
  ctx.fillRect(0, 0, w, h);
  if (hist.length < 2) return;

  const mid = Math.floor(h * 0.5);
  ctx.strokeStyle = "rgba(130, 215, 225, 0.14)";
  ctx.beginPath();
  ctx.moveTo(6, mid);
  ctx.lineTo(w - 6, mid);
  ctx.stroke();

  const draw = (vals: number[], y0: number, y1: number, col: string, hiOverride?: number) => {
    let hi = hiOverride ?? 1;
    for (const v of vals) if (v > hi) hi = v;
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    vals.forEach((v, idx) => {
      const x = 8 + (idx / Math.max(1, vals.length - 1)) * (w - 16);
      const y = y1 - (v / hi) * (y1 - y0);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  };

  draw(hist.map((p) => p.aliveCells), 16, mid - 5, "#4de4ff", 2000);
  draw(hist.map((p) => p.coralMass * 0.25), 16, mid - 5, "#f4d88c", 2000);
  ctx.fillStyle = "rgba(215, 246, 246, 0.75)";
  ctx.font = "600 9px ui-monospace, monospace";
  ctx.fillText("LIVING CELLS (CYAN) · CORAL ROCK (GOLD)", 8, 11);

  draw(hist.map((p) => p.morphoDiversity), mid + 16, h - 5, "#c678ff", 16);
  draw(hist.map((p) => p.closedLoops), mid + 16, h - 5, "#ff7b7b", 12);
  draw(hist.map((p) => p.multiFrac * 40), mid + 16, h - 5, "#36e88a", 40);
  ctx.fillText("MORPHOSPACE (VIOLET) · LOOPS (RED) · MULTI %", 8, mid + 12);
}

function updateClusterCard(cl: ClusterSummary | null) {
  if (!cl) {
    clusterCard.hidden = true;
    selectedCell = -1;
    selectedLineage = 0;
    setFollow(false);
    return;
  }
  clusterCard.hidden = false;
  selectedLineage = cl.lineageId;
  lastClusterX = cl.centerX;
  lastClusterY = cl.centerY;
  $("cl-tag").textContent = cl.archetypeName;
  const invaderTag = cl.originBasin !== cl.currentBasin ? ` · Invader (${BASIN_NAMES[cl.originBasin]} → ${BASIN_NAMES[cl.currentBasin]})` : "";
  $("cl-title").textContent = `Lineage #${cl.lineageId} · Cell #${cl.rootCell}`;
  $("cl-sub").textContent = `${cl.size} cells · ${cl.bondCount} bonds · ${cl.cycleCount} loops · Gen ${cl.maxGen}${invaderTag}`;
  $("cl-morph-badge").textContent = `${cl.elongation.toFixed(1)}× · ${cl.speed.toFixed(2)} u/t · H=${cl.withinEntropy.toFixed(2)}`;
  renderBauplanSchematic(cl);

  const tot = Math.max(1, cl.size);
  $("cl-role-bar").innerHTML = cl.roleCounts
    .map((c, idx) => (c > 0 ? `<div style="width:${((c / tot) * 100).toFixed(1)}%;background:${ROLE_COLORS[idx]}"></div>` : ""))
    .join("");
  $("cl-role-legend").innerHTML = cl.roleCounts
    .map((c, idx) => (c > 0 ? `<span><i class="dot" style="background:${ROLE_COLORS[idx]}"></i>${ROLE_NAMES[idx]} ${c}</span>` : ""))
    .join("");

  const g = cl.genome;
  const traits = [
    g.holdfastGene ? "Anchor" : "",
    g.crossLinkGene ? "Ring" : "",
    g.holobiontGene ? "Holo" : "",
    g.reflexGain > 0 ? `Reflex×${g.reflexGain}` : "",
  ].filter(Boolean).join(" · ") || "Baseline";

  $("cl-genome-grid").innerHTML = [
    ["Cleavage / Mirror", `${g.cleaveAngleDeg}° (${g.symmetryMirror ? "Mirror" : "Spiral"})`],
    ["Rest Len / Stiffness", `${g.bondRestLen.toFixed(1)}u · k=${g.bendStiffness.toFixed(2)}`],
    ["Red Queen Toxin/Detox", `0x${(g.kinKey & 15).toString(16).toUpperCase()} / 0x${g.detoxKey.toString(16).toUpperCase()}`],
    ["Sensor Taxis", SENSOR_TARGET_NAMES[g.sensorTarget % 6]],
    ["GRN Core / Tip", `${ROLE_NAMES[g.coreRole]} / ${ROLE_NAMES[g.tipRole]}`],
    ["v3 Traits", traits],
  ]
    .map(([k, v]) => `<div class="g-cell"><span>${k}</span><strong>${v}</strong></div>`)
    .join("");
}

function updateHud(m: GenesisMetrics, hist: GenesisHistoryPoint[]) {
  updateFirsts(m);

  $("st-cells").textContent = m.aliveCells.toLocaleString();
  $("st-clusters").textContent = m.clusterCount.toLocaleString();
  $("st-max").textContent = String(m.maxClusterSize);
  $("st-coral").textContent = m.coralTotal.toLocaleString();
  $("st-gen").textContent = String(m.maxGeneration);

  if (!basinBar.hidden) {
    $("b0-cnt").textContent = String(m.basinCounts[0]);
    $("b1-cnt").textContent = String(m.basinCounts[1]);
    $("b2-cnt").textContent = String(m.basinCounts[2]);
  }

  const auditBtn = $("audit-badge");
  auditBtn.textContent = m.matterResidual === 0 ? "Δ0 ✓" : `Δ${m.matterResidual} !`;
  auditBtn.classList.toggle("error", m.matterResidual !== 0);
  auditBtn.title = `Conserved integer matter = ${m.totalMatter.toLocaleString()} (Cells ${m.aliveCells} + Nutrient ${m.nutrientTotal} + Organics ${m.organicsTotal} + Coral ${m.coralTotal})`;

  if (selectedCell >= 0) {
    let cl = gpuEngine ? gpuEngine.inspectCluster(selectedCell) : cpuEngine ? inspectClusterAtCell(cpuEngine.buf, selectedCell) : null;
    if ((!cl || (selectedLineage !== 0 && cl.lineageId !== selectedLineage)) && selectedLineage !== 0) {
      let replacement = -1;
      if (gpuEngine) {
        replacement = gpuEngine.findLineageCellNear(selectedLineage, lastClusterX, lastClusterY);
      } else if (cpuEngine) {
        const b = cpuEngine.buf;
        let bestScore = Infinity;
        for (let i = 0; i < MAX_CELLS; i++) {
          if ((b.meta[i * 4] & 1) === 0 || b.meta[i * 4 + 1] !== selectedLineage) continue;
          const dx = b.posVel[i * 4 + 0] - lastClusterX;
          const dy = b.posVel[i * 4 + 1] - lastClusterY;
          const score = dx * dx + dy * dy - b.meta[i * 4 + 2] * 1200;
          if (score < bestScore) {
            bestScore = score;
            replacement = i;
          }
        }
      }
      if (replacement >= 0) {
        selectedCell = replacement;
        cl = gpuEngine ? gpuEngine.inspectCluster(replacement) : cpuEngine ? inspectClusterAtCell(cpuEngine.buf, replacement) : null;
      } else {
        cl = null;
      }
    }
    updateClusterCard(cl);
    if (followSelected && cl) {
      camX = camX * 0.72 + cl.centerX * 0.28;
      camY = camY * 0.72 + cl.centerY * 0.28;
      clampCamera();
    }
  }

  const ep = gpuEngine ? gpuEngine.epochKind : cpuEngine ? cpuEngine.epochKind : "none";
  const epRem = gpuEngine ? gpuEngine.epochRemaining : cpuEngine ? cpuEngine.epochRemaining : 0;
  $("epoch-status").textContent = ep === "none" ? "Calm" : `${EPOCH_LABELS[ep]} (${epRem}t)`;
  document.querySelectorAll(".epoch-btn").forEach((b) => {
    b.classList.toggle("active", (b as HTMLElement).dataset.epoch === ep);
  });

  if (!labDrawer.hidden) {
    renderSparklines(sparkCanvas, hist);
    $("lab-entropy").textContent = `H = ${m.roleEntropy.toFixed(2)} bits`;
    const tot = Math.max(1, m.aliveCells);
    $("lab-roles").innerHTML = ROLE_NAMES.map((name, idx) => {
      const cnt = m.roleCounts[idx];
      const pct = (cnt / tot) * 100;
      return `<div class="rb-row"><span>${name}</span><div class="rb-track"><div class="rb-fill" style="width:${pct.toFixed(1)}%;background:${ROLE_COLORS[idx]}"></div></div><span class="rb-num">${cnt}</span></div>`;
    }).join("");

    const divSign = m.basinDivergence >= 0 ? "+" : "";
    $("lab-counters").innerHTML = [
      ["Morphospace / Loops", `${m.morphoDiversity} plans · ${m.closedLoops} rings`],
      ["Rooted / Holobionts", `${m.anchoredCells} roots · ${m.holobiontBonds} chimeras`],
      ["Invasions / Speciation", `${m.basinInvasions} inv · ${divSign}${(m.basinDivergence * 100).toFixed(1)}%`],
      ["Reflexes / Div Labor", `${m.activeReflexes} spikes · H=${m.withinClusterH.toFixed(2)}`],
      ["Selection / Shadow", `${m.selectionRatio.toFixed(2)}× (${Math.round(m.funcDiversity * 100)}/${Math.round(m.shadowDiversity * 100)}%)`],
      ["Multicell / Bites", `${Math.round(m.multiFrac * 100)}% · ${m.bites.toLocaleString()} bites`],
    ]
      .map(([k, v]) => `<div class="stat-cell"><span>${k}</span><strong>${v}</strong></div>`)
      .join("");

    const achieved = firsts.filter((f) => f.tick !== null).length;
    $("firsts-count").textContent = `${achieved}/${firsts.length}`;
    $("firsts-list").innerHTML = firsts
      .map(
        (f) =>
          `<li class="${f.tick === null ? "pending" : ""}"><span>${f.tick !== null ? "✓ " : "○ "}${f.label}</span><span class="tk">${f.tick !== null ? `t=${f.tick}` : "—"}</span></li>`,
      )
      .join("");
  }
}

function setTool(next: ToolMode) {
  tool = next;
  activeTool.kind = TOOL_KIND_MAP[next];
  activeTool.radius = next === "scalpel" ? 42 : 120;
  document.querySelectorAll(".dock-btn.tool").forEach((b) => {
    b.classList.toggle("active", (b as HTMLElement).dataset.tool === next);
  });
  stage.style.cursor = next === "pan" ? "grab" : next === "inspect" ? "pointer" : "crosshair";
  const hints: Record<ToolMode, string> = {
    inspect: "Click any cell to inspect its live Bauplan, Follow camera, & splice its 128-bit genome.",
    upwell: "Drag in water to lift conserved nutrients & erode coral barriers into a plume.",
    eddy: "Drag to paint swirling hydrodynamic reef currents.",
    anoxic: "Drag to pulse a dark low-O₂ vent zone (boosts violet anoxic catalysts!).",
    scalpel: "Drag across any multicellular body to slice its adhesion bonds in half!",
    pan: "Drag to pan the camera · Scroll wheel to zoom 1×–5.5×.",
  };
  showToast(hints[next], 2200);
}

function setLens(next: GenesisLens) {
  lens = next;
  document.querySelectorAll(".dock-btn.lens").forEach((b) => {
    b.classList.toggle("active", (b as HTMLElement).dataset.lens === next);
  });
}

function setZen(on: boolean) {
  studioEl.classList.toggle("zen", on);
  $("zen-exit").hidden = !on;
}

// ==================== WIRE EVENTS ====================
window.addEventListener("resize", resize);
presetSel.addEventListener("change", () => void initBackend(seed, presetSel.value as GenesisPreset));

$("btn-play").addEventListener("click", () => {
  paused = !paused;
  $("btn-play").textContent = paused ? "▶ Play" : "⏸ Pause";
});
$("btn-speed").addEventListener("click", () => {
  speed = speed === 1 ? 2 : speed === 2 ? 4 : speed === 4 ? 8 : 1;
  $("btn-speed").textContent = `${speed}×`;
});
$("btn-burst").addEventListener("click", () => {
  burstRemaining += 400;
  paused = false;
  $("btn-play").textContent = "⏸ Pause";
  showToast("Running +400 tick evolutionary burst…", 1800);
});

$("audit-badge").addEventListener("click", async () => {
  const m = gpuEngine ? await gpuEngine.syncSnapshot() : cpuEngine!.metrics();
  updateHud(m, gpuEngine ? gpuEngine.history : cpuEngine!.history);
  showToast(`Atomic Matter Ledger: ${m.totalMatter.toLocaleString()} units (residual Δ${m.matterResidual})`, 2600);
});

document.querySelectorAll(".dock-btn.tool").forEach((b) => {
  b.addEventListener("click", () => setTool((b as HTMLElement).dataset.tool as ToolMode));
});
document.querySelectorAll(".dock-btn.lens").forEach((b) => {
  b.addEventListener("click", () => setLens((b as HTMLElement).dataset.lens as GenesisLens));
});

$("btn-lab").addEventListener("click", () => {
  labDrawer.hidden = !labDrawer.hidden;
  $("btn-lab").classList.toggle("active", !labDrawer.hidden);
  if (!labDrawer.hidden) {
    const m = gpuEngine ? gpuEngine.getLatestMetrics() : cpuEngine!.metrics();
    updateHud(m, gpuEngine ? gpuEngine.history : cpuEngine!.history);
  }
});
$("lab-close").addEventListener("click", () => {
  labDrawer.hidden = true;
  $("btn-lab").classList.remove("active");
});

$("cl-close").addEventListener("click", () => updateClusterCard(null));
$("cl-follow").addEventListener("click", () => setFollow(!followSelected));

$("btn-save-era").addEventListener("click", async () => {
  if (gpuEngine) await gpuEngine.syncSnapshot();
  earlyArchive = gpuEngine ? gpuEngine.captureArchive() : cpuEngine ? captureEraArchive(cpuEngine.buf) : null;
  $("era-badge").textContent = `Era A @ t=${earlyArchive?.tick ?? 0}`;
  showToast(`Saved Era A archive (${earlyArchive?.genomes.length ?? 0} genomes at t=${earlyArchive?.tick ?? 0})`, 2000);
});

$("btn-duel").addEventListener("click", async () => {
  if (!earlyArchive) return;
  const duelBtn = $("btn-duel") as HTMLButtonElement;
  duelBtn.disabled = true;
  duelBtn.textContent = "⚔️ Dueling…";
  try {
    if (gpuEngine) await gpuEngine.syncSnapshot();
    const lateArchive = gpuEngine ? gpuEngine.captureArchive() : cpuEngine ? captureEraArchive(cpuEngine.buf) : null;
    if (!lateArchive) return;
    const res = runEraDuel(earlyArchive, lateArchive, seed + lateArchive.tick, 200);
    if (res.winner === "invalid") {
      $("duel-result").textContent = "Cannot run Era Duel — one archive has 0 live cells.";
      showToast("Era Duel skipped: empty archive", 2200);
      return;
    }
    const sign = res.advantagePct >= 0 ? "+" : "";
    const label =
      res.winner === "late"
        ? `Late Era (t=${res.lateTick}) WINS ${sign}${res.advantagePct}%`
        : res.winner === "early"
          ? `Early Era (t=${res.earlyTick}) leads (${sign}${res.advantagePct}%)`
          : "Dead heat (0%)";
    $("duel-result").textContent =
      `${label} · Late ${res.lateCells} cells (${res.lateBonds} bonds) vs Early ${res.earlyCells} cells (${res.earlyBonds} bonds) · Δ${res.matterResidual} ✓`;
    showToast(`Era Duel: ${label}`, 2800);
  } finally {
    duelBtn.disabled = false;
    duelBtn.textContent = "⚔️ Run Era Duel";
  }
});

let splicingBusy = false;
document.querySelectorAll(".splice-btn[data-splice]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    if (selectedCell < 0 || splicingBusy) return;
    const mode = (btn as HTMLElement).dataset.splice as "muscle" | "radial" | "armor" | "hunter" | "anoxic";
    splicingBusy = true;
    try {
      const ok = gpuEngine
        ? await gpuEngine.mutateCluster(selectedCell, mode, selectedLineage)
        : cpuEngine
          ? cpuEngine.mutateCluster(selectedCell, mode)
          : false;
      if (ok) {
        showToast(`Spliced cluster 128-bit genome → +${mode.toUpperCase()}!`, 2000);
        const cl = gpuEngine ? gpuEngine.inspectCluster(selectedCell) : cpuEngine ? inspectClusterAtCell(cpuEngine.buf, selectedCell) : null;
        updateClusterCard(cl);
      } else {
        showToast("Cluster moved or died before splice — pick again.", 1800);
      }
    } finally {
      splicingBusy = false;
    }
  });
});

document.querySelectorAll(".epoch-btn[data-epoch]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const kind = (btn as HTMLElement).dataset.epoch as GenesisEpochKind;
    gpuEngine?.triggerEpoch(kind);
    cpuEngine?.triggerEpoch(kind);
    showToast(`Triggered conserved epoch: ${EPOCH_LABELS[kind]} (Δ0 matter)!`, 2400);
    const m = gpuEngine ? gpuEngine.getLatestMetrics() : cpuEngine!.metrics();
    updateHud(m, gpuEngine ? gpuEngine.history : cpuEngine!.history);
  });
});

document.querySelectorAll("#ctrl-light button").forEach((btn) => {
  btn.addEventListener("click", () => {
    lightSetting = Number((btn as HTMLElement).dataset.val);
    gpuEngine?.setLightOverride(lightSetting);
    cpuEngine?.setLightOverride(lightSetting);
    document.querySelectorAll("#ctrl-light button").forEach((b) => b.classList.toggle("active", b === btn));
  });
});
document.querySelectorAll("#ctrl-mut button").forEach((btn) => {
  btn.addEventListener("click", () => {
    mutationSetting = Number((btn as HTMLElement).dataset.val);
    gpuEngine?.setMutationScale(mutationSetting);
    cpuEngine?.setMutationScale(mutationSetting);
    document.querySelectorAll("#ctrl-mut button").forEach((b) => b.classList.toggle("active", b === btn));
  });
});

$("btn-zoom-reset").addEventListener("click", () => {
  setFollow(false);
  camX = WORLD_W * 0.5;
  camY = WORLD_H * 0.5;
  camZoom = 1.0;
});
$("btn-reseed").addEventListener("click", () => void initBackend(seed + 1, preset));
$("btn-zen").addEventListener("click", () => setZen(!studioEl.classList.contains("zen")));
$("zen-exit").addEventListener("click", () => setZen(false));

// Canvas pointer + wheel zoom/pan + interactive tools
let pointerDown = false;
let lastPtrX = 0,
  lastPtrY = 0;

function applyPointerTool(clientX: number, clientY: number, isClick: boolean) {
  const wp = screenToWorld(clientX, clientY);
  if (tool === "inspect") {
    if (!isClick) return;
    const hit = gpuEngine ? gpuEngine.pickCellAt(wp.x, wp.y, 32 / camZoom) : cpuEngine ? cpuEngine.pickCellAt(wp.x, wp.y, 32 / camZoom) : -1;
    if (hit >= 0) {
      selectedCell = hit;
      const cl = gpuEngine ? gpuEngine.inspectCluster(hit) : cpuEngine ? inspectClusterAtCell(cpuEngine.buf, hit) : null;
      updateClusterCard(cl);
    } else {
      updateClusterCard(null);
    }
    return;
  }
  if (tool === "pan") return;
  activeTool.kind = TOOL_KIND_MAP[tool];
  activeTool.active = true;
  activeTool.x = wp.x;
  activeTool.y = wp.y;
  activeTool.radius = tool === "scalpel" ? 42 : 120;

  if (cpuEngine) {
    if (tool === "upwell") cpuEngine.stirUpwell(wp.x, wp.y);
    else if (tool === "eddy") cpuEngine.addEddy(wp.x, wp.y, 2.8);
    else if (tool === "anoxic") cpuEngine.pulseRedox(wp.x, wp.y, true);
    else if (tool === "scalpel") cpuEngine.scalpelSlice(wp.x, wp.y, 38);
  }
}

function clearPointerState() {
  pointerDown = false;
  activeTool.active = false;
  stage.style.cursor = tool === "pan" ? "grab" : tool === "inspect" ? "pointer" : "crosshair";
}

function bindCanvasEvents(el: HTMLCanvasElement) {
  el.addEventListener("pointerdown", (e) => {
    pointerDown = true;
    hoverInCanvas = true;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
    if (e.button === 1 || e.button === 2 || e.shiftKey || tool === "pan") {
      setFollow(false);
      activeTool.active = false;
      el.style.cursor = "grabbing";
      return;
    }
    applyPointerTool(e.clientX, e.clientY, true);
  });

  el.addEventListener("pointermove", (e) => {
    hoverInCanvas = true;
    const wpHover = screenToWorld(e.clientX, e.clientY);
    activeTool.x = wpHover.x;
    activeTool.y = wpHover.y;
    if (!pointerDown) return;
    if (e.buttons === 4 || e.buttons === 2 || e.shiftKey || tool === "pan") {
      setFollow(false);
      activeTool.active = false;
      const rect = el.getBoundingClientRect();
      const { hx, hy } = viewHalfExtents();
      const dx = ((e.clientX - lastPtrX) / Math.max(1, rect.width)) * (2 * hx);
      const dy = ((e.clientY - lastPtrY) / Math.max(1, rect.height)) * (2 * hy);
      camX -= dx;
      camY -= dy;
      clampCamera();
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;
      return;
    }
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
    applyPointerTool(e.clientX, e.clientY, false);
  });

  el.addEventListener("pointerleave", () => {
    hoverInCanvas = false;
  });

  el.addEventListener("pointercancel", clearPointerState);

  el.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const before = screenToWorld(e.clientX, e.clientY);
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      camZoom = Math.max(1.0, Math.min(5.5, camZoom * factor));
      if (!followSelected) {
        const after = screenToWorld(e.clientX, e.clientY);
        camX += before.x - after.x;
        camY += before.y - after.y;
      }
      clampCamera();
    },
    { passive: false },
  );
}
bindCanvasEvents(stage);

window.addEventListener("pointerup", clearPointerState);
window.addEventListener("pointercancel", clearPointerState);
window.addEventListener("blur", clearPointerState);

window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  const k = e.key.toLowerCase();
  if (e.code === "Space") { e.preventDefault(); $("btn-play").click(); }
  else if (k === "1") setLens("natural");
  else if (k === "2") setLens("oxygen");
  else if (k === "3") setLens("nutrients");
  else if (k === "4") setLens("muscles");
  else if (k === "5") setLens("lineages");
  else if (k === "i") setTool("inspect");
  else if (k === "u") setTool("upwell");
  else if (k === "e") setTool("eddy");
  else if (k === "a") setTool("anoxic");
  else if (k === "x") setTool("scalpel");
  else if (k === "f" && selectedCell >= 0) setFollow(!followSelected);
  else if (k === "l") $("btn-lab").click();
  else if (k === "h") setZen(!studioEl.classList.contains("zen"));
  else if (e.key === "Escape") {
    if (selectedCell >= 0) updateClusterCard(null);
    else if (studioEl.classList.contains("zen")) setZen(false);
  }
});

// ==================== MAIN 60FPS LOOP ====================
function loop() {
  if (!paused && !splicingBusy) {
    let ticksToRun = speed;
    if (burstRemaining > 0) {
      const chunk = gpuEngine ? Math.min(burstRemaining, 24) : Math.min(burstRemaining, 4);
      ticksToRun = chunk;
      burstRemaining -= chunk;
      if (burstRemaining === 0) showToast("Burst complete!", 1400);
    }
    if (gpuEngine) {
      gpuEngine.step(ticksToRun, activeTool);
    } else if (cpuEngine) {
      for (let i = 0; i < ticksToRun; i++) cpuEngine.step();
    }
  }

  if (gpuEngine) {
    const renderTool = hoverInCanvas && TOOL_KIND_MAP[tool] > 0 ? activeTool : undefined;
    gpuEngine.render({
      lens,
      camX,
      camY,
      camZoom,
      selectedLineage,
      selectedCell,
      tool: renderTool,
    });
  } else {
    renderCpuFallback();
  }

  frameCount++;
  const activeGpu = gpuEngine;
  if (activeGpu && frameCount % 20 === 0) {
    const snapGen = initGen;
    void activeGpu.syncSnapshot().then((m) => {
      if (snapGen === initGen && gpuEngine === activeGpu) updateHud(m, activeGpu.history);
    });
  } else if (cpuEngine && frameCount % 10 === 0) {
    updateHud(cpuEngine.metrics(), cpuEngine.history);
  }

  requestAnimationFrame(loop);
}

void initBackend(seed, preset, initialSkip).then(() => {
  requestAnimationFrame(loop);
});
