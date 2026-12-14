import {
  CELL_WORLD_SCALE,
  CORAL_SOLID_THRESHOLD,
  GENESIS_PRESETS,
  GH,
  GW,
  MAX_BONDS,
  MAX_CELLS,
  ROLE_COLORS,
  ROLE_NAMES,
  WORLD_H,
  WORLD_W,
  createGenesisCpuEngine,
  inspectClusterAtCell,
  type ClusterSummary,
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
const clusterCard = $<HTMLElement>("cluster-card");
const labDrawer = $<HTMLElement>("lab-drawer");
const sparkCanvas = $<HTMLCanvasElement>("sparklines");

type ToolMode = "inspect" | "upwell" | "eddy" | "anoxic" | "scalpel" | "pan";

const params = new URLSearchParams(location.search);
let seed = Number(params.get("seed") ?? 7701) || 7701;
let preset: GenesisPreset = (params.get("preset") as GenesisPreset) || "cambrian_reef";
if (!(preset in GENESIS_PRESETS)) preset = "cambrian_reef";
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
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let frameCount = 0;

const activeTool: GenesisGpuTool = { kind: 0, active: false, x: 0, y: 0, radius: 115 };

function showToast(msg: string, ms = 2400) {
  clearTimeout(toastTimer);
  toastEl.textContent = msg;
  toastEl.hidden = false;
  if (ms > 0) toastTimer = setTimeout(() => { toastEl.hidden = true; }, ms);
}

let lightSetting = 1;
let mutationSetting = 1;
let initGen = 0;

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

async function initBackend(newSeed: number, newPreset: GenesisPreset, skipTicks = 0) {
  const myGen = ++initGen;
  seed = newSeed;
  preset = newPreset;
  presetSel.value = preset;
  selectedCell = -1;
  selectedLineage = 0;
  clusterCard.hidden = true;
  burstRemaining = 0;
  activeTool.active = false;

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
    ctx2d = stage.getContext("2d", { alpha: false });
    backendBadge.textContent = "CPU Fallback";
    backendBadge.classList.add("cpu");
    if (skipTicks > 0) {
      for (let i = 0; i < skipTicks; i++) cpuEngine.step();
    }
    updateHud(cpuEngine.metrics(), cpuEngine.history);
  }

  $("preset-blurb").textContent = `${GENESIS_PRESETS[preset].blurb} (Seed #${seed})`;
  showToast(`${GENESIS_PRESETS[preset].label} · ${gpuEngine ? "WebGPU Compute active" : "CPU reference active"}`, 2200);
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

  // Grid terrain & X-Ray overlays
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

  // Muscle bonds
  ctx.lineWidth = Math.max(1.2, 2.2 * camZoom);
  for (let i = 0; i < MAX_CELLS; i++) {
    const m0 = buf.meta[i * 4];
    if ((m0 & 1) === 0) continue;
    const bc = buf.meta[i * 4 + 2];
    const ax = (buf.posVel[i * 4 + 0] - xMin) * sx;
    const ay = (buf.posVel[i * 4 + 1] - yMin) * sy;
    for (let k = 0; k < bc; k++) {
      const j = buf.bondPartner[i * MAX_BONDS + k];
      if (j <= i || (buf.meta[j * 4] & 1) === 0) continue;
      const bx = (buf.posVel[j * 4 + 0] - xMin) * sx;
      const by = (buf.posVel[j * 4 + 1] - yMin) * sy;
      ctx.strokeStyle = buf.meta[i * 4 + 1] === selectedLineage && selectedLineage !== 0 ? "#dcfff6" : "rgba(140,238,240,0.52)";
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
  }

  // Living cells
  for (let i = 0; i < MAX_CELLS; i++) {
    const m0 = buf.meta[i * 4];
    if ((m0 & 1) === 0) continue;
    const px = (buf.posVel[i * 4 + 0] - xMin) * sx;
    const py = (buf.posVel[i * 4 + 1] - yMin) * sy;
    if (px < -20 || px > cw + 20 || py < -20 || py > ch + 20) continue;
    const role = (m0 >>> 1) & 7;
    const lin = buf.meta[i * 4 + 1];
    const r = Math.max(2.6, 5.4 * sx * 1.15);
    ctx.fillStyle = lens === "lineages" ? `hsl(${(lin * 137.5) % 360}, 78%, 62%)` : ROLE_COLORS[role % 6];
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
    if ((selectedLineage !== 0 && lin === selectedLineage) || i === selectedCell) {
      ctx.strokeStyle = "#e6fff8";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py, r * 1.45, 0, Math.PI * 2);
      ctx.stroke();
    }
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

  draw(hist.map((p) => p.maxClusterSize), mid + 16, h - 5, "#ff7b7b", 12);
  draw(hist.map((p) => p.multiFrac * 40), mid + 16, h - 5, "#36e88a", 40);
  ctx.fillText("MAX CLUSTER SIZE (RED) · MULTICELL % (GREEN)", 8, mid + 12);
}

function updateClusterCard(cl: ClusterSummary | null) {
  if (!cl) {
    clusterCard.hidden = true;
    selectedCell = -1;
    selectedLineage = 0;
    return;
  }
  clusterCard.hidden = false;
  selectedLineage = cl.lineageId;
  $("cl-tag").textContent = cl.archetypeName;
  $("cl-title").textContent = `Lineage #${cl.lineageId} · Cell #${cl.rootCell}`;
  $("cl-sub").textContent = `${cl.size} cells · ${cl.bondCount} spring-muscle bonds · Gen ${cl.maxGen} · E=${Math.round(cl.meanEnergy)}`;

  const tot = Math.max(1, cl.size);
  $("cl-role-bar").innerHTML = cl.roleCounts
    .map((c, idx) => (c > 0 ? `<div style="width:${((c / tot) * 100).toFixed(1)}%;background:${ROLE_COLORS[idx]}"></div>` : ""))
    .join("");
  $("cl-role-legend").innerHTML = cl.roleCounts
    .map((c, idx) => (c > 0 ? `<span><i class="dot" style="background:${ROLE_COLORS[idx]}"></i>${ROLE_NAMES[idx]} ${c}</span>` : ""))
    .join("");

  const g = cl.genome;
  $("cl-genome-grid").innerHTML = [
    ["Cleavage Geometry", `${g.cleaveAngleDeg}° (${g.symmetryMirror ? "Mirror" : "Spiral"})`],
    ["Adhesion / Max Bonds", `${Math.round(g.adhesionProb * 100)}% · max ${g.maxBonds}`],
    ["Muscle Amp / Lag", `${Math.round(g.muscleAmp * 100)}% · ${g.phaseLag.toFixed(2)} rad`],
    ["Kin Key (8-bit)", `0x${g.kinKey.toString(16).toUpperCase().padStart(2, "0")}`],
    ["GRN Tip / Interior", `${ROLE_NAMES[g.tipRole]} / ${ROLE_NAMES[g.interiorRole]}`],
    ["GRN Anoxic / Base", `${ROLE_NAMES[g.anoxicRole]} / ${ROLE_NAMES[g.baseRole]}`],
  ]
    .map(([k, v]) => `<div class="g-cell"><span>${k}</span><strong>${v}</strong></div>`)
    .join("");
}

function updateHud(m: GenesisMetrics, hist: GenesisHistoryPoint[]) {
  $("st-cells").textContent = m.aliveCells.toLocaleString();
  $("st-clusters").textContent = m.clusterCount.toLocaleString();
  $("st-max").textContent = String(m.maxClusterSize);
  $("st-coral").textContent = m.coralTotal.toLocaleString();
  $("st-gen").textContent = String(m.maxGeneration);

  const auditBtn = $("audit-badge");
  auditBtn.textContent = m.matterResidual === 0 ? "Δ0 ✓" : `Δ${m.matterResidual} !`;
  auditBtn.classList.toggle("error", m.matterResidual !== 0);
  auditBtn.title = `Conserved integer matter = ${m.totalMatter.toLocaleString()} (Cells ${m.aliveCells} + Nutrient ${m.nutrientTotal} + Organics ${m.organicsTotal} + Coral ${m.coralTotal})`;

  if (selectedCell >= 0) {
    const cl = gpuEngine ? gpuEngine.inspectCluster(selectedCell) : cpuEngine ? inspectClusterAtCell(cpuEngine.buf, selectedCell) : null;
    updateClusterCard(cl);
  }

  if (!labDrawer.hidden) {
    renderSparklines(sparkCanvas, hist);
    $("lab-entropy").textContent = `H = ${m.roleEntropy.toFixed(2)} bits`;
    const tot = Math.max(1, m.aliveCells);
    $("lab-roles").innerHTML = ROLE_NAMES.map((name, idx) => {
      const cnt = m.roleCounts[idx];
      const pct = (cnt / tot) * 100;
      return `<div class="rb-row"><span>${name}</span><div class="rb-track"><div class="rb-fill" style="width:${pct.toFixed(1)}%;background:${ROLE_COLORS[idx]}"></div></div><span class="rb-num">${cnt}</span></div>`;
    }).join("");

    $("lab-counters").innerHTML = [
      ["Multicellular (≥3)", `${Math.round(m.multiFrac * 100)}%`],
      ["Active Muscle Bonds", m.totalBonds.toLocaleString()],
      ["Mean O₂ Saturation", `${Math.round(m.meanO2 * 100)}%`],
      ["Nutrient / Organics", `${m.nutrientTotal} / ${m.organicsTotal}`],
      ["Phagocyte Bites", m.bites.toLocaleString()],
      ["Coral Calcifications", m.calcifications.toLocaleString()],
    ]
      .map(([k, v]) => `<div class="stat-cell"><span>${k}</span><strong>${v}</strong></div>`)
      .join("");
  }
}

function setTool(next: ToolMode) {
  tool = next;
  document.querySelectorAll(".dock-btn.tool").forEach((b) => {
    b.classList.toggle("active", (b as HTMLElement).dataset.tool === next);
  });
  stage.style.cursor = next === "pan" ? "grab" : next === "inspect" ? "pointer" : "crosshair";
  const hints: Record<ToolMode, string> = {
    inspect: "Click any glowing cell to inspect & splice its emergent multicellular body.",
    upwell: "Drag in water to lift conserved nutrients & erode coral into a plume.",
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

document.querySelectorAll(".splice-btn[data-splice]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (selectedCell < 0) return;
    const mode = (btn as HTMLElement).dataset.splice as "muscle" | "radial" | "armor" | "hunter" | "anoxic";
    const ok = gpuEngine ? gpuEngine.mutateCluster(selectedCell, mode) : cpuEngine ? cpuEngine.mutateCluster(selectedCell, mode) : false;
    if (ok) {
      showToast(`Spliced cluster developmental genome → +${mode.toUpperCase()}!`, 2000);
      const cl = gpuEngine ? gpuEngine.inspectCluster(selectedCell) : cpuEngine ? inspectClusterAtCell(cpuEngine.buf, selectedCell) : null;
      updateClusterCard(cl);
    }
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
  const kindMap: Record<Exclude<ToolMode, "inspect" | "pan">, number> = {
    upwell: 1,
    eddy: 2,
    anoxic: 3,
    scalpel: 5,
  };
  if (tool === "pan") return;
  activeTool.kind = kindMap[tool];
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
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
    if (e.button === 1 || e.button === 2 || e.shiftKey || tool === "pan") {
      el.style.cursor = "grabbing";
      return;
    }
    applyPointerTool(e.clientX, e.clientY, true);
  });

  el.addEventListener("pointermove", (e) => {
    if (!pointerDown) return;
    if (e.buttons === 4 || e.buttons === 2 || e.shiftKey || tool === "pan") {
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

  el.addEventListener("pointercancel", clearPointerState);

  el.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const before = screenToWorld(e.clientX, e.clientY);
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      camZoom = Math.max(1.0, Math.min(5.5, camZoom * factor));
      const after = screenToWorld(e.clientX, e.clientY);
      camX += before.x - after.x;
      camY += before.y - after.y;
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
  else if (k === "l") $("btn-lab").click();
  else if (k === "h") setZen(!studioEl.classList.contains("zen"));
  else if (e.key === "Escape") {
    if (selectedCell >= 0) updateClusterCard(null);
    else if (studioEl.classList.contains("zen")) setZen(false);
  }
});

// ==================== MAIN 60FPS LOOP ====================
function loop() {
  if (!paused) {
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
    gpuEngine.render({
      lens,
      camX,
      camY,
      camZoom,
      selectedLineage,
      selectedCell,
    });
  } else {
    renderCpuFallback();
  }

  frameCount++;
  const activeGpu = gpuEngine;
  if (activeGpu && frameCount % 24 === 0) {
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
