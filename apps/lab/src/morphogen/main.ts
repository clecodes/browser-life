/**
 * GENESIS IV · MORPHOGEN — Interactive Studio Controller.
 *
 * Orchestrates the WebGPU 7-buffer D2Q9 LBM + 6×6 GRN engine (with full Canvas 2D fallback),
 * live Bauplan & 6×6 GRN Matrix Heatmap inspector, 6 X-Ray lenses (including real Curl Vorticity
 * & Turing Morphogens), 7 fluid/biology tools, Naturalist Firsts, and Paired Conserved E1 Era Duels.
 */

import {
  applyGrnSpliceToGenome,
  createMorphogenGpuEngine,
  type MorphogenCamera,
  type MorphogenGpuEngine,
  type MorphogenSpliceKind,
} from "./gpu";
import {
  BASIN_NAMES,
  CELL_WORLD_SCALE,
  type ClusterSummary,
  CORAL_SOLID_THRESHOLD,
  createMorphogenCpuEngine,
  type DecodedMorphogenGenome,
  type EraGenomeArchive,
  GENOME_WORDS,
  GH,
  GW,
  inspectClusterAtCell,
  MAX_BONDS,
  MAX_CELLS,
  MORPHOGEN_PRESETS,
  type MorphogenEpochKind,
  type MorphogenHistoryPoint,
  type MorphogenLens,
  type MorphogenMetrics,
  type MorphogenPreset,
  type MorphogenStateBuffers,
  PHYS_COLORS,
  PHYS_NAMES,
  physiologyToHex,
  runEraDuel,
  SENSOR_TARGET_NAMES,
  WORLD_H,
  WORLD_W,
} from "./model";

type ToolMode = "inspect" | "jet" | "vortex" | "upwell" | "anoxic" | "scalpel" | "pan";

const FIRSTS_DEF = [
  { id: "multi", label: "Multicellular Cluster (≥6 cells)", check: (m: MorphogenMetrics) => m.maxClusterSize >= 6 },
  { id: "organ", label: "Multi-Organ GRN (OrganΔ ≥ 0.14)", check: (m: MorphogenMetrics) => m.organDiversity >= 0.14 },
  { id: "vort", label: "LBM Vortex Shedding (|ω| ≥ 0.03)", check: (m: MorphogenMetrics) => m.peakVorticity >= 0.03 },
  { id: "loop", label: "Closed Gastrula / Ring Loop", check: (m: MorphogenMetrics) => m.closedLoops >= 1 },
  { id: "cpg", label: "Signed CPG Neural Wave", check: (m: MorphogenMetrics) => m.activeCpgCells >= 4 },
  { id: "hold", label: "Coral Reef Holdfast Anchor", check: (m: MorphogenMetrics) => m.anchoredCells >= 4 },
  { id: "holo", label: "Cross-Clade Holobiont Bridge", check: (m: MorphogenMetrics) => m.holobiontBonds >= 1 },
  { id: "dup", label: "Ohno GRN Gene Duplication", check: (m: MorphogenMetrics) => m.geneDups >= 1 },
] as const;

function el<T extends HTMLElement>(id: string): T {
  const n = document.getElementById(id);
  if (!n) throw new Error(`Missing element #${id}`);
  return n as T;
}

/** Render live 6×6 Evolvable GRN Regulatory Weight Matrix + Bias + Epigenetic Memory (R) heatmap! */
function drawGrnHeatmap(canvas: HTMLCanvasElement, g: DecodedMorphogenGenome) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#040b18";
  ctx.fillRect(0, 0, W, H);

  const leftPad = 40;
  const topPad = 18;
  const cols = 8; // 6 inputs + Bias + Recurrent R
  const rows = 6; // 6 continuous physiology outputs
  const cellW = Math.floor((W - leftPad - 6) / cols);
  const cellH = Math.floor((H - topPad - 6) / rows);

  const colLabels = ["Lgt", "O₂", "Tur", "Hox", "Flu", "ATP", "Bias", "Mem"];
  const rowLabels = ["Pho", "Chm", "Mus", "Shl", "Lyt", "Neu"];

  ctx.font = "600 9px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let c = 0; c < cols; c++) {
    ctx.fillStyle = c >= 6 ? "#c8b4ff" : "#8fb4cc";
    ctx.fillText(colLabels[c], leftPad + c * cellW + cellW * 0.5, 9);
  }

  for (let r = 0; r < rows; r++) {
    ctx.textAlign = "right";
    ctx.fillStyle = PHYS_COLORS[r];
    ctx.fillText(rowLabels[r], leftPad - 5, topPad + r * cellH + cellH * 0.5);

    for (let c = 0; c < cols; c++) {
      let norm = 0;
      if (c < 6) norm = g.grnW[r * 6 + c] / 2.45;
      else if (c === 6) norm = g.grnB[r] / 3.15;
      else norm = g.grnR[r] / 1.75;
      norm = Math.max(-1, Math.min(1, norm));

      const x = leftPad + c * cellW + 1;
      const y = topPad + r * cellH + 1;
      const mag = Math.abs(norm);
      if (norm >= 0) {
        ctx.fillStyle = `rgba(46, 232, 214, ${(0.08 + mag * 0.85).toFixed(3)})`;
      } else {
        ctx.fillStyle = `rgba(244, 78, 164, ${(0.08 + mag * 0.85).toFixed(3)})`;
      }
      ctx.fillRect(x, y, cellW - 2, cellH - 2);

      if (mag > 0.35) {
        ctx.fillStyle = mag > 0.65 ? "#04111d" : "#e8f8ff";
        ctx.textAlign = "center";
        ctx.font = "700 8px Inter, system-ui, sans-serif";
        ctx.fillText(norm >= 0 ? `+${Math.round(mag * 9)}` : `−${Math.round(mag * 9)}`, x + (cellW - 2) * 0.5, y + (cellH - 2) * 0.5 + 0.5);
      }
    }
  }
}

/** Render live 2D Bauplan Schematic showing continuous blended physiology colors, holobiont bridges & CPG waves. */
function drawBauplanSchematic(canvas: HTMLCanvasElement, cl: ClusterSummary) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#040b18";
  ctx.fillRect(0, 0, W, H);

  if (cl.nodes.length === 0) return;
  let maxR = 24;
  for (const n of cl.nodes) {
    maxR = Math.max(maxR, Math.hypot(n.dx, n.dy) + 12);
  }
  const scale = Math.min((W * 0.44) / maxR, (H * 0.42) / maxR);
  const cx = W * 0.5;
  const cy = H * 0.5;

  const byId = new Map(cl.nodes.map((n) => [n.id, n]));
  ctx.lineWidth = 2.4;
  for (const n of cl.nodes) {
    for (const nbId of n.neighbors) {
      if (nbId <= n.id) continue;
      const m = byId.get(nbId);
      if (!m) continue;
      const isHolo = n.lineageId !== m.lineageId;
      ctx.strokeStyle = isHolo ? "#ff84eb" : "rgba(130, 224, 255, 0.55)";
      ctx.beginPath();
      ctx.moveTo(cx + n.dx * scale, cy + n.dy * scale);
      ctx.lineTo(cx + m.dx * scale, cy + m.dy * scale);
      ctx.stroke();
    }
  }

  for (const n of cl.nodes) {
    const px = cx + n.dx * scale;
    const py = cy + n.dy * scale;
    const rad = Math.max(4.5, Math.min(8.5, 6.5 * Math.sqrt(scale)));
    ctx.fillStyle = physiologyToHex(n.phys);
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();

    if (n.anchored) {
      ctx.strokeStyle = "#f7b952";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py, rad + 2.2, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (Math.abs(n.exc) > 0.25) {
      ctx.strokeStyle = n.exc > 0 ? "#fff176" : "#5d8fff";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, rad + 1.0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawSparklines(canvas: HTMLCanvasElement, hist: MorphogenHistoryPoint[]) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#040b18";
  ctx.fillRect(0, 0, W, H);
  if (hist.length < 2) {
    ctx.fillStyle = "#6e8ea6";
    ctx.font = "11px Inter, system-ui, sans-serif";
    ctx.fillText("Collecting LBM + GRN trajectory…", 12, H * 0.5);
    return;
  }

  const plot = (vals: number[], color: string, maxOverride?: number) => {
    let hi = maxOverride ?? 1e-6;
    for (const v of vals) if (v > hi) hi = v;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < vals.length; i++) {
      const x = 6 + (i / (vals.length - 1)) * (W - 12);
      const y = H - 18 - (vals[i] / hi) * (H - 30);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };

  plot(hist.map((h) => h.aliveCells), "#34eb8b", 3500);
  plot(hist.map((h) => h.multiFrac), "#42e8ff", 1.0);
  plot(hist.map((h) => h.organDiversity), "#c874ff", 0.6);
  plot(hist.map((h) => h.peakVorticity), "#ff628c", 0.14);

  ctx.font = "600 9px Inter, system-ui, sans-serif";
  const leg: Array<[string, string, number]> = [
    ["Cells", "#34eb8b", 10],
    ["Multi%", "#42e8ff", 62],
    ["OrganΔ", "#c874ff", 120],
    ["Peak |ω|", "#ff628c", 184],
  ];
  for (const [label, col, x] of leg) {
    ctx.fillStyle = col;
    ctx.fillText(label, x, H - 5);
  }
}

/** Full Canvas 2D fallback renderer (supports all 6 X-Ray lenses including real LBM Vorticity & Turing!). */
function renderCpuCanvas(
  canvas: HTMLCanvasElement,
  buf: MorphogenStateBuffers,
  cam: MorphogenCamera,
  lens: MorphogenLens,
  selectedLin: number,
  toolOverlay: { x: number; y: number; radius: number } | null,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  const halfH = (WORLD_H * 0.5) / cam.zoom;
  const halfW = halfH * (W / Math.max(1, H));
  const sx = W / (halfW * 2);
  const sy = H / (halfH * 2);
  const toScreenX = (wx: number) => (wx - (cam.x - halfW)) * sx;
  const toScreenY = (wy: number) => (wy - (cam.y - halfH)) * sy;

  ctx.fillStyle = "#040b18";
  ctx.fillRect(0, 0, W, H);

  // Grid field + Coral rendering
  const tileW = CELL_WORLD_SCALE * sx + 0.8;
  const tileH = CELL_WORLD_SCALE * sy + 0.8;
  for (let gy = 0; gy < GH; gy++) {
    const py = toScreenY(gy * CELL_WORLD_SCALE);
    if (py + tileH < 0 || py > H) continue;
    for (let gx = 0; gx < GW; gx++) {
      const px = toScreenX(gx * CELL_WORLD_SCALE);
      if (px + tileW < 0 || px > W) continue;
      const idx = gy * GW + gx;
      const coral = buf.gridMatter[idx * 4 + 2];
      const envO = idx * 4;
      const light = buf.gridEnv[envO + 0];
      const o2 = buf.gridEnv[envO + 1];
      const mA = buf.gridEnv[envO + 2];
      const mB = buf.gridEnv[envO + 3];
      const vort = buf.lbmMacro[envO + 3];

      if (coral >= CORAL_SOLID_THRESHOLD) {
        ctx.fillStyle = "#b59b69";
        ctx.fillRect(px, py, tileW, tileH);
        continue;
      }
      if (lens === "vorticity") {
        const vn = Math.max(-1, Math.min(1, vort * 42));
        if (Math.abs(vn) > 0.04) {
          ctx.fillStyle = vn > 0 ? `rgba(16, 224, 255, ${(vn * 0.78).toFixed(2)})` : `rgba(255, 62, 144, ${(-vn * 0.78).toFixed(2)})`;
          ctx.fillRect(px, py, tileW, tileH);
        }
      } else if (lens === "turing") {
        if (mA > 0.04 || mB > 0.04) {
          ctx.fillStyle = `rgba(${Math.round(mB * 180)}, ${Math.round(mA * 240)}, ${Math.round((mA * 0.5 + mB) * 230)}, 0.65)`;
          ctx.fillRect(px, py, tileW, tileH);
        }
      } else if (lens === "redox") {
        const r = Math.round((1 - o2) * 110);
        const g = Math.round(o2 * 165);
        const b = Math.round(120 + o2 * 90);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(px, py, tileW, tileH);
      } else if (lens === "natural") {
        const a = Math.min(0.28, light * 0.14);
        ctx.fillStyle = `rgba(28, 128, 172, ${a.toFixed(2)})`;
        ctx.fillRect(px, py, tileW, tileH);
      }
    }
  }

  // Bonds
  ctx.lineWidth = Math.max(1.2, 2.2 * sx);
  for (let i = 0; i < MAX_CELLS; i++) {
    if ((buf.meta[i * 4] & 1) === 0) continue;
    const bc = buf.meta[i * 4 + 2];
    const x1 = toScreenX(buf.posVel[i * 4 + 0]);
    const y1 = toScreenY(buf.posVel[i * 4 + 1]);
    for (let k = 0; k < bc; k++) {
      const j = buf.bondPartner[i * MAX_BONDS + k];
      if (j <= i || (buf.meta[j * 4] & 1) === 0) continue;
      const isHolo = buf.meta[i * 4 + 1] !== buf.meta[j * 4 + 1];
      ctx.strokeStyle = isHolo ? "rgba(255, 132, 235, 0.85)" : "rgba(130, 224, 255, 0.55)";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(toScreenX(buf.posVel[j * 4 + 0]), toScreenY(buf.posVel[j * 4 + 1]));
      ctx.stroke();
    }
  }

  // Cells (continuous physiology blended colors!)
  for (let i = 0; i < MAX_CELLS; i++) {
    if ((buf.meta[i * 4] & 1) === 0) continue;
    const px = toScreenX(buf.posVel[i * 4 + 0]);
    const py = toScreenY(buf.posVel[i * 4 + 1]);
    if (px < -14 || px > W + 14 || py < -14 || py > H + 14) continue;
    const r = Math.max(2.2, 7.5 * sx);
    const p: [number, number, number, number, number, number] = [
      buf.physA[i * 4 + 0], buf.physA[i * 4 + 1], buf.physA[i * 4 + 2],
      buf.physA[i * 4 + 3], buf.physB[i * 4 + 0], buf.physB[i * 4 + 1],
    ];
    ctx.fillStyle = physiologyToHex(p);
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
    if (selectedLin && buf.meta[i * 4 + 1] === selectedLin) {
      ctx.strokeStyle = "#fff176";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, r + 2.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  if (toolOverlay && toolOverlay.radius > 2) {
    ctx.strokeStyle = "rgba(66, 232, 255, 0.75)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(toScreenX(toolOverlay.x), toScreenY(toolOverlay.y), toolOverlay.radius * sx, 0, Math.PI * 2);
    ctx.stroke();
  }
}

async function boot() {
  const qs = new URLSearchParams(window.location.search);
  const presetParam = qs.get("preset") as MorphogenPreset | null;
  let curPreset: MorphogenPreset =
    presetParam && presetParam in MORPHOGEN_PRESETS ? presetParam : "archipelago_lbm";
  let curSeed = Number(qs.get("seed")) || 4242;
  const lensParam = qs.get("lens") as MorphogenLens | null;
  let curLens: MorphogenLens =
    lensParam && ["natural", "vorticity", "turing", "redox", "neural", "clades"].includes(lensParam)
      ? lensParam
      : "natural";
  const initialSkip = Math.max(0, Math.min(4000, Number(qs.get("skip")) || 0));
  const autoInspect = qs.get("inspect") === "1";
  const autoLab = qs.get("lab") === "1";
  const initZoom = Number(qs.get("zoom")) || 1.0;

  const canvas = el<HTMLCanvasElement>("stage");
  const backendBadge = el<HTMLSpanElement>("backend-badge");
  const presetSelect = el<HTMLSelectElement>("preset");
  const auditBadge = el<HTMLButtonElement>("audit-badge");
  const toastEl = el<HTMLOutputElement>("toast");
  const basinBar = el<HTMLDivElement>("basin-bar");
  const clusterCard = el<HTMLElement>("cluster-card");
  const labDrawer = el<HTMLElement>("lab-drawer");

  presetSelect.value = curPreset;

  const resize = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(2, Math.floor(window.innerWidth * dpr));
    canvas.height = Math.max(2, Math.floor(window.innerHeight * dpr));
  };
  resize();
  window.addEventListener("resize", resize);

  // Attempt native WebGPU compute+render; cleanly fall back to CPU reference engine if unavailable
  let gpu: MorphogenGpuEngine | null = null;
  let cpu: ReturnType<typeof createMorphogenCpuEngine> | null = null;
  if (qs.get("backend") !== "cpu") {
    try {
      gpu = await createMorphogenGpuEngine(canvas, curSeed, curPreset);
    } catch (err) {
      console.warn("[morphogen] WebGPU init failed, falling back to CPU:", err);
      gpu = null;
    }
  }
  if (gpu) {
    backendBadge.textContent = "⚡ WebGPU LBM+GRN";
    backendBadge.classList.remove("cpu");
  } else {
    cpu = createMorphogenCpuEngine(curSeed, curPreset);
    backendBadge.textContent = "Canvas 2D Fallback";
    backendBadge.classList.add("cpu");
  }

  let running = true;
  let speed = 2;
  let tool: ToolMode = "inspect";
  let cam: MorphogenCamera = { x: WORLD_W * 0.5, y: WORLD_H * 0.5, zoom: initZoom };
  let selectedLin = 0;
  let selectedCell = -1;
  let following = false;
  let splicingBusy = false;
  let pointerWorld: { x: number; y: number } | null = null;
  let toastTimer = 0;
  let earlyArchive: EraGenomeArchive | null = null;
  const firstsHit = new Map<string, number>();

  function showToast(msg: string) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.hidden = true;
    }, 2600);
  }

  function screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = canvas.getBoundingClientRect();
    const nx = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = -(((clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
    const aspect = Math.max(0.2, rect.width / Math.max(1, rect.height));
    const halfH = (WORLD_H * 0.5) / cam.zoom;
    const halfW = halfH * aspect;
    return { x: cam.x + nx * halfW, y: cam.y - ny * halfH };
  }

  function getCurrentState(): MorphogenStateBuffers {
    return gpu ? gpu.getMirrorState() : cpu!.state;
  }

  function getCurrentMetrics(): MorphogenMetrics {
    return gpu ? gpu.getMetrics() : cpu!.metrics();
  }

  function getCurrentHistory(): MorphogenHistoryPoint[] {
    return gpu ? gpu.getHistory() : cpu!.history;
  }

  function captureEraArchive(): EraGenomeArchive {
    if (gpu) return gpu.captureArchive(24);
    const buf = cpu!.state;
    const picked: Uint32Array[] = [];
    const seen = new Set<number>();
    for (let i = 0; i < MAX_CELLS && picked.length < 24; i++) {
      if ((buf.meta[i * 4] & 1) === 0) continue;
      const lin = buf.meta[i * 4 + 1];
      if (seen.has(lin) && picked.length < 14) continue;
      seen.add(lin);
      picked.push(buf.genome.slice(i * GENOME_WORDS, (i + 1) * GENOME_WORDS));
    }
    return { tick: buf.tick, genomes: picked };
  }

  function updateClusterCard(cl: ClusterSummary | null) {
    if (!cl) {
      clusterCard.hidden = true;
      selectedLin = 0;
      selectedCell = -1;
      following = false;
      el<HTMLButtonElement>("cl-follow").classList.remove("active");
      return;
    }
    selectedLin = cl.lineageId;
    selectedCell = cl.rootCell;
    clusterCard.hidden = false;

    el<HTMLSpanElement>("cl-tag").textContent = cl.archetypeName;
    el<HTMLHeadingElement>("cl-title").textContent = `Lineage #${cl.lineageId}`;
    el<HTMLParagraphElement>("cl-sub").textContent =
      `${cl.size} cells · ${cl.bondCount} bonds · Gen ${cl.maxGen} · OrganΔ ${cl.organDiversity.toFixed(2)}`;
    el<HTMLSpanElement>("cl-morph-badge").textContent =
      `elong ${cl.elongation.toFixed(1)}× · loops ${cl.cycleCount} · ${cl.speed.toFixed(1)} u/t`;

    drawBauplanSchematic(el<HTMLCanvasElement>("cl-bauplan"), cl);
    drawGrnHeatmap(el<HTMLCanvasElement>("cl-grn"), cl.genome);

    const roleBar = el<HTMLDivElement>("cl-role-bar");
    const roleLegend = el<HTMLDivElement>("cl-role-legend");
    roleBar.innerHTML = cl.meanPhys
      .map((v, k) => `<div style="width:${(v * 100).toFixed(1)}%;background:${PHYS_COLORS[k]}"></div>`)
      .join("");
    roleLegend.innerHTML = cl.meanPhys
      .map((v, k) =>
        v >= 0.04
          ? `<span class="role-pill"><span class="role-dot" style="background:${PHYS_COLORS[k]}"></span>${PHYS_NAMES[k]} ${Math.round(v * 100)}%</span>`
          : "",
      )
      .join("");

    const g = cl.genome;
    const gGrid = el<HTMLDivElement>("cl-genome-grid");
    gGrid.innerHTML = [
      ["Cleave / MaxB", `${g.cleaveAngleDeg}° · ${g.maxBonds}`],
      ["Adhesion", `${Math.round(g.adhesionProb * 100)}%`],
      ["Turing A / B", `${g.secA.toFixed(2)} / ${g.secB.toFixed(2)}`],
      ["Syn / CPG", `${g.synWeight >= 0 ? "+" : ""}${g.synWeight.toFixed(2)} · ${Math.round(g.cpgGain * 100)}%`],
      ["Sensor", SENSOR_TARGET_NAMES[g.sensorTarget]],
      ["Hox Decay", `${g.polDecay.toFixed(2)} · ${g.growthPolBias >= 0 ? "+" : ""}${g.growthPolBias.toFixed(1)}`],
      ["Genes", `${g.holdfastGene ? "⚓" : "·"} ${g.crossLinkGene ? "⭕" : "·"} ${g.holobiontGene ? "🤝" : "·"}`],
      ["Basin", `${BASIN_NAMES[cl.originBasin].split(" ")[0]} → ${BASIN_NAMES[cl.currentBasin].split(" ")[0]}`],
    ]
      .map(([k, v]) => `<div class="g-kv"><span>${k}</span><strong>${v}</strong></div>`)
      .join("");
  }

  function updateUI(m: MorphogenMetrics) {
    el<HTMLElement>("st-cells").textContent = String(m.aliveCells);
    el<HTMLElement>("st-clusters").textContent = String(m.clusterCount);
    el<HTMLElement>("st-max").textContent = String(m.maxClusterSize);
    el<HTMLElement>("st-organ").textContent = m.organDiversity.toFixed(2);
    el<HTMLElement>("st-vort").textContent = m.peakVorticity.toFixed(3);
    el<HTMLElement>("st-gen").textContent = String(m.maxGeneration);

    if (m.matterResidual === 0) {
      auditBadge.textContent = "Δ0 ✓";
      auditBadge.classList.remove("bad");
    } else {
      auditBadge.textContent = `Δ${m.matterResidual}!`;
      auditBadge.classList.add("bad");
    }

    const showBasins = MORPHOGEN_PRESETS[curPreset].archipelagoWalls;
    basinBar.hidden = !showBasins;
    if (showBasins) {
      el<HTMLElement>("b0-cnt").textContent = String(m.basinCounts[0]);
      el<HTMLElement>("b1-cnt").textContent = String(m.basinCounts[1]);
      el<HTMLElement>("b2-cnt").textContent = String(m.basinCounts[2]);
    }

    // Track Naturalist Firsts
    for (const f of FIRSTS_DEF) {
      if (!firstsHit.has(f.id) && f.check(m)) {
        firstsHit.set(f.id, m.tick);
      }
    }

    // Refresh inspector if open
    if (selectedLin) {
      const center = gpu
        ? gpu.findLineageCenter(selectedLin)
        : (() => {
            const st = cpu!.state;
            let best = -1, bestB = -1, sx = 0, sy = 0, cnt = 0;
            for (let i = 0; i < MAX_CELLS; i++) {
              if ((st.meta[i * 4] & 1) === 0 || st.meta[i * 4 + 1] !== selectedLin) continue;
              sx += st.posVel[i * 4 + 0];
              sy += st.posVel[i * 4 + 1];
              cnt++;
              if (st.meta[i * 4 + 2] > bestB) { bestB = st.meta[i * 4 + 2]; best = i; }
            }
            return cnt > 0 && best >= 0 ? { x: sx / cnt, y: sy / cnt, cellIdx: best } : null;
          })();
      if (center) {
        const cl = inspectClusterAtCell(getCurrentState(), center.cellIdx);
        if (cl) {
          updateClusterCard(cl);
          if (following) {
            cam.x = cam.x * 0.82 + cl.centerX * 0.18;
            cam.y = cam.y * 0.82 + cl.centerY * 0.18;
          }
        }
      }
    }

    if (!labDrawer.hidden) {
      drawSparklines(el<HTMLCanvasElement>("sparklines"), getCurrentHistory());
      el<HTMLElement>("lab-entropy").textContent = `H = ${m.physEntropy.toFixed(2)}`;
      el<HTMLDivElement>("lab-roles").innerHTML = m.meanPhys
        .map(
          (v, k) => `
          <div class="rbar-row">
            <span style="color:${PHYS_COLORS[k]}">${PHYS_NAMES[k]}</span>
            <div class="rbar-track"><div class="rbar-fill" style="width:${(v * 100).toFixed(1)}%;background:${PHYS_COLORS[k]}"></div></div>
            <strong>${Math.round(v * 100)}%</strong>
          </div>`,
        )
        .join("");

      const counters: Array<[string, string]> = [
        ["Tick", String(m.tick)],
        ["Peak |ω|", m.peakVorticity.toFixed(4)],
        ["Mean Fluid |u|", m.meanFluidSpeed.toFixed(4)],
        ["LBM Mass Δ", m.fluidMassResidual.toFixed(4)],
        ["Organ Div", m.organDiversity.toFixed(3)],
        ["Closed Loops", String(m.closedLoops)],
        ["Holobionts", String(m.holobiontBonds)],
        ["Anchored", String(m.anchoredCells)],
        ["Active CPG", String(m.activeCpgCells)],
        ["Ohno Dups", String(m.geneDups)],
        ["Basin Div", m.basinDivergence.toFixed(2)],
        ["Sel Ratio", `${m.selectionRatio.toFixed(2)}×`],
      ];
      el<HTMLDivElement>("lab-counters").innerHTML = counters
        .map(([k, v]) => `<div class="g-kv"><span>${k}</span><strong>${v}</strong></div>`)
        .join("");

      el<HTMLElement>("firsts-count").textContent = `${firstsHit.size}/${FIRSTS_DEF.length}`;
      el<HTMLUListElement>("firsts-list").innerHTML = FIRSTS_DEF.map((f) => {
        const hitTick = firstsHit.get(f.id);
        return `<li class="${hitTick !== undefined ? "hit" : ""}"><span>${hitTick !== undefined ? "✓ " : "○ "}${f.label}</span><strong>${hitTick !== undefined ? `t=${hitTick}` : "—"}</strong></li>`;
      }).join("");

      const ep = gpu ? gpu.getEpoch() : cpu!.getEpoch();
      el<HTMLElement>("epoch-status").textContent =
        ep.remaining > 0 ? `${ep.kind.replace("_", " ")} (${ep.remaining}t)` : "Calm";
    }
  }

  function resetWorld(newSeed: number, newPreset: MorphogenPreset) {
    curSeed = newSeed;
    curPreset = newPreset;
    presetSelect.value = curPreset;
    firstsHit.clear();
    updateClusterCard(null);
    if (gpu) gpu.reset(curSeed, curPreset);
    else cpu = createMorphogenCpuEngine(curSeed, curPreset);
    earlyArchive = captureEraArchive();
    el<HTMLElement>("preset-blurb").textContent = MORPHOGEN_PRESETS[curPreset].blurb;
    el<HTMLElement>("era-badge").textContent = `Era A @ t=${earlyArchive.tick} (${earlyArchive.genomes.length}g)`;
    updateUI(getCurrentMetrics());
  }

  // Initialize blurb & early archive
  el<HTMLElement>("preset-blurb").textContent = MORPHOGEN_PRESETS[curPreset].blurb;
  earlyArchive = captureEraArchive();
  el<HTMLElement>("era-badge").textContent = `Era A @ t=${earlyArchive.tick} (${earlyArchive.genomes.length}g)`;

  // Apply URL lens button active state
  document.querySelectorAll<HTMLButtonElement>("#ctrl-lens button").forEach((b) => {
    b.classList.toggle("active", b.dataset.lens === curLens);
  });
  if (autoLab) labDrawer.hidden = false;

  // Optional fast-forward on load (?skip=1200)
  if (initialSkip > 0) {
    if (gpu) {
      let rem = initialSkip;
      while (rem > 0) {
        const chunk = Math.min(200, rem);
        gpu.stepBatch(chunk);
        rem -= chunk;
      }
      await gpu.syncSnapshot();
    } else if (cpu) {
      for (let k = 0; k < initialSkip; k++) cpu.step();
    }
  }

  // Optional auto-inspect largest multicellular body (?inspect=1)
  if (autoInspect) {
    const st = getCurrentState();
    let bestCell = -1;
    let bestSize = 0;
    const seen = new Uint8Array(MAX_CELLS);
    for (let i = 0; i < MAX_CELLS; i++) {
      if (seen[i] || (st.meta[i * 4] & 1) === 0) continue;
      if (st.meta[i * 4 + 2] === 0) continue;
      const cl = inspectClusterAtCell(st, i);
      if (cl) {
        for (const cIdx of cl.cellIndices) seen[cIdx] = 1;
        if (cl.size > bestSize) {
          bestSize = cl.size;
          bestCell = cl.rootCell;
        }
      }
    }
    if (bestCell >= 0) {
      const cl = inspectClusterAtCell(st, bestCell);
      if (cl) {
        updateClusterCard(cl);
        if (initZoom > 1.05) {
          cam.x = cl.centerX;
          cam.y = cl.centerY;
        }
      }
    }
  }

  updateUI(getCurrentMetrics());

  // Expose lightweight debug handle for automated Playwright verification
  (window as unknown as Record<string, unknown>).__morphogen = {
    getBackend: () => (gpu ? "webgpu" : "cpu"),
    getMetrics: () => getCurrentMetrics(),
    syncSnapshot: async () => (gpu ? gpu.syncSnapshot() : cpu!.metrics()),
    setLens: (l: MorphogenLens) => {
      curLens = l;
      document.querySelectorAll<HTMLButtonElement>("#ctrl-lens button").forEach((b) => {
        b.classList.toggle("active", b.dataset.lens === curLens);
      });
    },
    setCamera: (x: number, y: number, zoom: number) => {
      cam = { x, y, zoom };
    },
    inspectLargest: () => {
      const st = getCurrentState();
      let best: ClusterSummary | null = null;
      const seen = new Uint8Array(MAX_CELLS);
      for (let i = 0; i < MAX_CELLS; i++) {
        if (seen[i] || (st.meta[i * 4] & 1) === 0 || st.meta[i * 4 + 2] === 0) continue;
        const cl = inspectClusterAtCell(st, i);
        if (cl) {
          for (const cIdx of cl.cellIndices) seen[cIdx] = 1;
          if (!best || cl.size > best.size) best = cl;
        }
      }
      if (best) updateClusterCard(best);
      return best ? { size: best.size, archetype: best.archetypeName, organDiversity: best.organDiversity, centerX: best.centerX, centerY: best.centerY } : null;
    },
  };

  // --- UI Event Wiring ---
  presetSelect.addEventListener("change", () => {
    resetWorld(curSeed, presetSelect.value as MorphogenPreset);
    showToast(`Loaded ${MORPHOGEN_PRESETS[curPreset].label}`);
  });

  el<HTMLButtonElement>("btn-play").addEventListener("click", () => {
    running = !running;
    const b = el<HTMLButtonElement>("btn-play");
    b.textContent = running ? "⏸" : "▶";
    b.classList.toggle("active", running);
  });

  el<HTMLButtonElement>("btn-step").addEventListener("click", async () => {
    running = false;
    el<HTMLButtonElement>("btn-play").textContent = "▶";
    el<HTMLButtonElement>("btn-play").classList.remove("active");
    if (gpu) {
      gpu.stepBatch(1);
      updateUI(await gpu.syncSnapshot());
    } else if (cpu) {
      cpu.step();
      updateUI(cpu.metrics());
    }
  });

  document.querySelectorAll<HTMLButtonElement>("#ctrl-speed button").forEach((b) => {
    b.addEventListener("click", () => {
      speed = Number(b.dataset.spd) || 2;
      document.querySelectorAll("#ctrl-speed button").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
    });
  });

  document.querySelectorAll<HTMLButtonElement>("#ctrl-tools button").forEach((b) => {
    b.addEventListener("click", () => {
      tool = (b.dataset.tool as ToolMode) || "inspect";
      document.querySelectorAll("#ctrl-tools button").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      canvas.style.cursor = tool === "pan" ? "grab" : "crosshair";
    });
  });

  document.querySelectorAll<HTMLButtonElement>("#ctrl-lens button").forEach((b) => {
    b.addEventListener("click", () => {
      curLens = (b.dataset.lens as MorphogenLens) || "natural";
      document.querySelectorAll("#ctrl-lens button").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
    });
  });

  el<HTMLButtonElement>("btn-fit").addEventListener("click", () => {
    following = false;
    el<HTMLButtonElement>("cl-follow").classList.remove("active");
    cam = { x: WORLD_W * 0.5, y: WORLD_H * 0.5, zoom: 1.0 };
  });

  el<HTMLButtonElement>("btn-lab").addEventListener("click", () => {
    labDrawer.hidden = !labDrawer.hidden;
    updateUI(getCurrentMetrics());
  });
  el<HTMLButtonElement>("lab-close").addEventListener("click", () => {
    labDrawer.hidden = true;
  });

  el<HTMLButtonElement>("cl-close").addEventListener("click", () => updateClusterCard(null));
  el<HTMLButtonElement>("cl-follow").addEventListener("click", () => {
    following = !following;
    el<HTMLButtonElement>("cl-follow").classList.toggle("active", following);
    if (following && cam.zoom < 2.2) cam.zoom = 2.4;
  });

  auditBadge.addEventListener("click", async () => {
    const m = gpu ? await gpu.syncSnapshot() : cpu!.metrics();
    updateUI(m);
    showToast(
      `Ledger Audit @ t=${m.tick}: N=${m.nutrientTotal} + Org=${m.organicsTotal} + Coral=${m.coralTotal} + Cells=${m.aliveCells} = ${m.totalMatter} (Δ${m.matterResidual})`,
    );
  });

  // Live GRN Splicing
  document.querySelectorAll<HTMLButtonElement>(".splice-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!selectedLin || selectedCell < 0) return;
      const kind = b.dataset.splice as MorphogenSpliceKind;
      const cl = inspectClusterAtCell(getCurrentState(), selectedCell);
      if (!cl) return;
      splicingBusy = true;
      try {
        let patched = 0;
        if (gpu) {
          patched = await gpu.spliceCluster(cl.cellIndices, selectedLin, kind);
        } else if (cpu) {
          const st = cpu.state;
          for (const ci of cl.cellIndices) {
            if ((st.meta[ci * 4] & 1) === 0 || st.meta[ci * 4 + 1] !== selectedLin) continue;
            const spliced = applyGrnSpliceToGenome(st.genome, ci * GENOME_WORDS, kind, st.tick + ci * 13);
            for (let w = 0; w < 11; w++) st.genome[ci * GENOME_WORDS + w] = spliced[w];
            patched++;
          }
        }
        showToast(`Spliced +${kind} GRN into ${patched} cells of Lineage #${selectedLin}`);
        const refreshed = inspectClusterAtCell(getCurrentState(), selectedCell);
        if (refreshed) updateClusterCard(refreshed);
      } finally {
        splicingBusy = false;
      }
    });
  });

  // Forcing & Evolution controls
  document.querySelectorAll<HTMLButtonElement>("#ctrl-light button").forEach((b) => {
    b.addEventListener("click", () => {
      const v = Number(b.dataset.val) || 1;
      if (gpu) gpu.setLightOverride(v);
      else cpu?.setLightOverride(v);
      document.querySelectorAll("#ctrl-light button").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
    });
  });

  document.querySelectorAll<HTMLButtonElement>("#ctrl-mut button").forEach((b) => {
    b.addEventListener("click", () => {
      const v = Number(b.dataset.val);
      if (gpu) gpu.setMutationScale(v);
      else cpu?.setMutationScale(v);
      document.querySelectorAll("#ctrl-mut button").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
    });
  });

  document.querySelectorAll<HTMLButtonElement>(".epoch-btn").forEach((b) => {
    b.addEventListener("click", () => {
      const kind = b.dataset.epoch as MorphogenEpochKind;
      const dur = kind === "vent_eruption" ? 260 : kind === "solar_bleach" ? 220 : 180;
      if (gpu) gpu.triggerEpoch(kind, dur);
      else cpu?.triggerEpoch(kind, dur);
      showToast(`Triggered conserved epoch: ${kind.replace("_", " ")} (${dur}t, Δ0 matter)`);
    });
  });

  el<HTMLButtonElement>("btn-reseed").addEventListener("click", () => {
    resetWorld(Math.floor(Math.random() * 900000) + 1000, curPreset);
    showToast(`Reseeded world #${curSeed}`);
  });
  el<HTMLButtonElement>("btn-reset").addEventListener("click", () => {
    resetWorld(curSeed, curPreset);
    showToast(`Reset ${MORPHOGEN_PRESETS[curPreset].label}`);
  });

  // Paired Conserved E1 Era Duel
  el<HTMLButtonElement>("btn-save-era").addEventListener("click", async () => {
    if (gpu) await gpu.syncSnapshot();
    earlyArchive = captureEraArchive();
    el<HTMLElement>("era-badge").textContent = `Era A @ t=${earlyArchive.tick} (${earlyArchive.genomes.length}g)`;
    showToast(`Archived ${earlyArchive.genomes.length} GRN clades at t=${earlyArchive.tick}`);
  });

  el<HTMLButtonElement>("btn-duel").addEventListener("click", async () => {
    if (gpu) await gpu.syncSnapshot();
    const lateArchive = captureEraArchive();
    if (!earlyArchive || earlyArchive.genomes.length === 0 || lateArchive.genomes.length === 0) {
      el<HTMLElement>("duel-result").textContent = "Need live genomes in both Era A and current era to run duel.";
      return;
    }
    const res = runEraDuel(earlyArchive, lateArchive, curSeed ^ 0x51e1, 140);
    if (res.winner === "invalid") {
      el<HTMLElement>("duel-result").textContent = "Invalid duel (empty archive).";
      return;
    }
    const verdict =
      res.winner === "late"
        ? `🏆 Late Era (t=${res.lateTick}) WINS +${res.advantagePct.toFixed(1)}%`
        : res.winner === "early"
          ? `Early Era (t=${res.earlyTick}) holds ${res.advantagePct.toFixed(1)}%`
          : `Tie (${res.advantagePct.toFixed(1)}%)`;
    el<HTMLElement>("duel-result").textContent =
      `${verdict} · Late ${res.lateCells} cells (${res.lateBonds} bonds) vs Early ${res.earlyCells} cells (${res.earlyBonds} bonds) · Δ${res.matterResidual}`;
    showToast(verdict);
  });

  // --- Pointer & Wheel Controls ---
  let dragging = false;
  let panDrag = false;
  let lastClientX = 0;
  let lastClientY = 0;

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  canvas.addEventListener("pointerdown", async (e) => {
    canvas.setPointerCapture(e.pointerId);
    dragging = true;
    lastClientX = e.clientX;
    lastClientY = e.clientY;
    const wp = screenToWorld(e.clientX, e.clientY);
    pointerWorld = wp;

    if (e.button === 2 || tool === "pan") {
      panDrag = true;
      following = false;
      el<HTMLButtonElement>("cl-follow").classList.remove("active");
      return;
    }
    panDrag = false;

    if (tool === "inspect") {
      if (gpu) await gpu.syncSnapshot();
      const cl = gpu
        ? gpu.inspectAt(wp.x, wp.y)
        : (() => {
            const st = cpu!.state;
            let best = -1, bestD2 = 64 * 64;
            for (let i = 0; i < MAX_CELLS; i++) {
              if ((st.meta[i * 4] & 1) === 0) continue;
              const d2 = (st.posVel[i * 4] - wp.x) ** 2 + (st.posVel[i * 4 + 1] - wp.y) ** 2;
              if (d2 < bestD2) { bestD2 = d2; best = i; }
            }
            return best >= 0 ? inspectClusterAtCell(st, best) : null;
          })();
      updateClusterCard(cl);
    } else if (tool === "vortex") {
      if (gpu) gpu.applyTool("vortex", wp.x, wp.y, 0.020, 0, 220);
      else cpu?.injectFluidJet(wp.x, wp.y, 0.020, 0, true);
    } else if (tool === "upwell") {
      if (gpu) gpu.applyTool("upwell", wp.x, wp.y, 0, -0.016, 180);
      else cpu?.stirUpwell(wp.x, wp.y);
    } else if (tool === "anoxic") {
      if (gpu) gpu.applyTool("anoxic", wp.x, wp.y, 0, 0, 120);
      else cpu?.pulseRedox(wp.x, wp.y, true);
    } else if (tool === "scalpel") {
      if (gpu) gpu.applyTool("scalpel", wp.x, wp.y, 0, 0, 44);
      else cpu?.scalpelSlice(wp.x, wp.y, 44);
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    const wp = screenToWorld(e.clientX, e.clientY);
    pointerWorld = wp;
    if (!dragging) return;
    const dx = e.clientX - lastClientX;
    const dy = e.clientY - lastClientY;
    lastClientX = e.clientX;
    lastClientY = e.clientY;

    if (panDrag) {
      const rect = canvas.getBoundingClientRect();
      const halfH = (WORLD_H * 0.5) / cam.zoom;
      const scale = (halfH * 2) / Math.max(1, rect.height);
      cam.x = Math.max(0, Math.min(WORLD_W, cam.x - dx * scale));
      cam.y = Math.max(0, Math.min(WORLD_H, cam.y - dy * scale));
    } else if (tool === "jet") {
      const fx = Math.max(-0.024, Math.min(0.024, dx * 0.0018));
      const fy = Math.max(-0.024, Math.min(0.024, dy * 0.0018));
      if (gpu) gpu.applyTool("jet", wp.x, wp.y, fx, fy, 200);
      else cpu?.injectFluidJet(wp.x, wp.y, fx, fy, false);
    } else if (tool === "vortex") {
      if (gpu) gpu.applyTool("vortex", wp.x, wp.y, 0.020, 0, 220);
      else cpu?.injectFluidJet(wp.x, wp.y, 0.020, 0, true);
    } else if (tool === "anoxic") {
      if (gpu) gpu.applyTool("anoxic", wp.x, wp.y, 0, 0, 120);
      else cpu?.pulseRedox(wp.x, wp.y, true);
    } else if (tool === "scalpel") {
      if (gpu) gpu.applyTool("scalpel", wp.x, wp.y, 0, 0, 44);
      else cpu?.scalpelSlice(wp.x, wp.y, 44);
    }
  });

  canvas.addEventListener("pointerup", () => {
    dragging = false;
    panDrag = false;
  });
  canvas.addEventListener("pointerleave", () => {
    pointerWorld = null;
  });

  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      cam.zoom = Math.max(0.85, Math.min(8.0, cam.zoom * factor));
    },
    { passive: false },
  );

  window.addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (e.code === "Space") {
      e.preventDefault();
      el<HTMLButtonElement>("btn-play").click();
    } else if (e.key === ".") {
      el<HTMLButtonElement>("btn-step").click();
    } else if (e.key === "r" || e.key === "R") {
      el<HTMLButtonElement>("btn-fit").click();
    } else if (e.key === "l" || e.key === "L") {
      el<HTMLButtonElement>("btn-lab").click();
    } else if (e.key === "f" || e.key === "F") {
      if (!clusterCard.hidden) el<HTMLButtonElement>("cl-follow").click();
    } else if (e.key >= "1" && e.key <= "7") {
      const tools: ToolMode[] = ["inspect", "jet", "vortex", "upwell", "anoxic", "scalpel", "pan"];
      const idx = Number(e.key) - 1;
      document.querySelector<HTMLButtonElement>(`#ctrl-tools button[data-tool="${tools[idx]}"]`)?.click();
    }
  });

  // --- Main Animation Loop ---
  let frameCount = 0;
  function frame() {
    frameCount++;
    if (running && !splicingBusy) {
      if (gpu) {
        gpu.stepBatch(speed);
      } else if (cpu) {
        const cpuSteps = Math.min(2, speed);
        for (let k = 0; k < cpuSteps; k++) cpu.step();
      }
    }

    const toolRadius =
      tool === "jet" ? 200 : tool === "vortex" ? 220 : tool === "upwell" ? 180 : tool === "anoxic" ? 120 : tool === "scalpel" ? 44 : 0;
    const overlay = pointerWorld && toolRadius > 0 ? { x: pointerWorld.x, y: pointerWorld.y, radius: toolRadius } : null;

    if (gpu) {
      gpu.render(cam, curLens, selectedLin, overlay);
      if (frameCount % 22 === 0 && !splicingBusy) {
        void gpu.syncSnapshot().then((m) => updateUI(m));
      }
    } else if (cpu) {
      renderCpuCanvas(canvas, cpu.state, cam, curLens, selectedLin, overlay);
      if (frameCount % 8 === 0) {
        updateUI(cpu.metrics());
      }
    }

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

void boot();
