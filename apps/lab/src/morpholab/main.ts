import "../chrome.css";
import "../theme-core.ts";
import {
  ARCHIPELAGO_BIOMES,
  CELL_ROLES,
  EXERGONIC_RX,
  SYMMETRIES,
  MORPHO_PRESETS,
  MW,
  MH,
  cloneGenome,
  createMorphoDuelRunner,
  defaultBrain,
  defaultMetab,
  defaultSymbio,
  morphoArchipelago,
  morpholab,
  type BiomeConfig,
  type BrainGenome,
  type CellRole,
  type MetabGenome,
  type MorphoCohortSnapshot,
  type MorphoDuelResult,
  type MorphoGenome,
  type MorphoPreset,
  type MorphoWorld,
  type SymbioGenome,
  type SymmetryKind,
} from "./model.ts";
import {
  CLASS_COLORS,
  morphoRenderer,
  renderCladeThumb,
  renderGenomeGraph,
  renderMorphospace,
  renderStreamgraph,
  ROLE_COLORS,
  type MorphoLens,
  type ScatterHit,
} from "./scene.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const stage = $<HTMLCanvasElement>("stage");
const studioEl = document.querySelector(".studio") as HTMLElement;
const presetSel = $<HTMLSelectElement>("preset");
const toastEl = $<HTMLOutputElement>("toast");
const bodyCard = $<HTMLElement>("body-card");
const genomeCanvas = $<HTMLCanvasElement>("genome-canvas");
const labDrawer = $<HTMLElement>("lab-drawer");
const streamCanvas = $<HTMLCanvasElement>("streamgraph");
const morphoCanvas = $<HTMLCanvasElement>("morphospace");
const duelModal = $<HTMLElement>("duel-modal");
const duelTrajCanvas = $<HTMLCanvasElement>("duel-traj");
const duelArenaCanvas = $<HTMLCanvasElement>("duel-arena");
const vaultFileInput = $<HTMLInputElement>("vault-file");

type ToolMode = "grab" | "feed" | "sever" | "sculpt";
type LabTab = "radiation" | "species" | "vault";

interface VaultEntry {
  id: string;
  name: string;
  morphClass: string;
  mass: number;
  gen: number;
  savedAt: string;
  genome: MorphoGenome;
}

const VAULT_STORAGE_KEY = "morpholab_vault_v1";

const params = new URLSearchParams(location.search);
const rawSeed = Number(params.get("seed"));
let seed = Number.isFinite(rawSeed) && rawSeed !== 0 ? Math.max(1, Math.min(9999999, Math.round(Math.abs(rawSeed)))) : 7001;
let preset: MorphoPreset = (params.get("preset") as MorphoPreset) || "archipelago";
if (!(preset in MORPHO_PRESETS)) preset = "archipelago";
const rawBasin = Number(params.get("basin"));
const initBasin = Number.isFinite(rawBasin) ? Math.max(0, Math.min(2, Math.floor(rawBasin))) : 0;
const rawSkip = Number(params.get("skip"));
const totalRequestedSkip = Number.isFinite(rawSkip) && rawSkip > 0 ? Math.min(12000, Math.floor(rawSkip)) : 0;
const syncSkip = Math.min(2000, totalRequestedSkip);
presetSel.value = preset;

function createWorldInstance(s: number, p: MorphoPreset): MorphoWorld {
  return p === "archipelago" ? morphoArchipelago(s) : morpholab(s, { preset: p });
}

function isArchipelagoWorld(w: MorphoWorld): w is ReturnType<typeof morphoArchipelago> {
  return "isArchipelago" in w && w.isArchipelago === true;
}

let world: MorphoWorld = createWorldInstance(seed, preset);
if (isArchipelagoWorld(world) && initBasin > 0) world.setActiveBasin(initBasin);
let eraASnapshot: MorphoCohortSnapshot = world.snapshotCohort("Day 0.0 Founders");
if (syncSkip > 0) {
  for (let i = 0; i < syncSkip; i++) world.step();
}

const renderer = morphoRenderer(stage);
let paused = false;
let speed = 1;
let tool: ToolMode = "grab";
let lens: MorphoLens = "reef";
let activeTab: LabTab = "radiation";
let selectedOrgId: number | null = null;
let grabbed: { orgId: number; nodeId: number; targetX: number; targetY: number } | null = null;
let scatterHits: ScatterHit[] = [];
let warpRemaining = totalRequestedSkip - syncSkip;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let uiTick = 0;
let speciesRenderTick = -1;

// Active Morpho-Duel async runner state
let duelRunner: ReturnType<typeof createMorphoDuelRunner> | null = null;
let duelRafId: number | null = null;
let lastDuelArenaLabel = "Neutral Common Garden";
let lastDuelSnapshots: { a: MorphoCohortSnapshot; b: MorphoCohortSnapshot } | null = null;

// ==================== SPECIMEN VAULT (localStorage + JSON validation) ====================
function sanitizeGenome(raw: unknown): MorphoGenome | null {
  if (!raw || typeof raw !== "object") return null;
  const g = raw as Record<string, unknown>;
  if (!Array.isArray(g.nodes) || g.nodes.length === 0 || g.nodes.length > 10) return null;
  if (!Array.isArray(g.edges) || g.edges.length > 24) return null;

  const validRoles = new Set<string>(CELL_ROLES);
  const validSyms = new Set<string>(SYMMETRIES);
  const clampNum = (v: unknown, lo: number, hi: number, fallback: number) => {
    const n = typeof v === "number" && Number.isFinite(v) ? v : fallback;
    return Math.max(lo, Math.min(hi, n));
  };

  const nodes = g.nodes.map((nd) => {
    const rec = (nd && typeof nd === "object" ? nd : {}) as Record<string, unknown>;
    const role = typeof rec.role === "string" && validRoles.has(rec.role) ? (rec.role as CellRole) : "photo";
    return {
      role,
      size: clampNum(rec.size, 0.65, 1.65, 1.0),
      phase: clampNum(rec.phase, -6.3, 6.3, 0),
      amp: clampNum(rec.amp, 0, 0.42, 0.2),
      buoy: clampNum(rec.buoy, -1, 1, 0),
      chemKey: Math.round(clampNum(rec.chemKey, 0, 15, 0)) & 15,
    };
  });

  const edges = g.edges
    .map((ed) => {
      const rec = (ed && typeof ed === "object" ? ed : {}) as Record<string, unknown>;
      const from = Math.floor(clampNum(rec.from, 0, nodes.length - 1, 0));
      const to = Math.floor(clampNum(rec.to, 0, nodes.length - 1, 0));
      const symmetry =
        typeof rec.symmetry === "string" && validSyms.has(rec.symmetry)
          ? (rec.symmetry as SymmetryKind)
          : "single";
      return {
        from,
        to,
        angle: clampNum(rec.angle, -Math.PI, Math.PI, 0),
        dist: clampNum(rec.dist, 1.15, 2.35, 1.4),
        symmetry,
        repeat: Math.round(clampNum(rec.repeat, 1, 4, 1)),
        angleStep: clampNum(rec.angleStep, -0.55, 0.55, 0),
        taper: clampNum(rec.taper, 0.72, 1.05, 0.9),
        stiffness: clampNum(rec.stiffness, 0.22, 0.85, 0.48),
        active: Boolean(rec.active),
      };
    })
    .filter((e) => e.from >= 0 && e.from < nodes.length && e.to >= 0 && e.to < nodes.length);

  let brain: BrainGenome = defaultBrain(0, true);
  if (g.brain && typeof g.brain === "object") {
    const rb = g.brain as Record<string, unknown>;
    const arr6 = (v: unknown, lo: number, hi: number): [number, number, number, number, number, number] => {
      const src = Array.isArray(v) ? v : [];
      return [0, 1, 2, 3, 4, 5].map((i) => clampNum(src[i], lo, hi, 0)) as [number, number, number, number, number, number];
    };
    brain = {
      wTurn: arr6(rb.wTurn, -2.5, 2.5),
      wThrottle: arr6(rb.wThrottle, -2.2, 2.2),
      throttleBias: clampNum(rb.throttleBias, -1.2, 1.2, 0.35),
      hDecay: clampNum(rb.hDecay, -0.85, 0.85, 0.35),
      wHPrey: clampNum(rb.wHPrey, -2.0, 2.0, 0),
      wHJaw: clampNum(rb.wHJaw, -2.0, 2.0, 0),
      sigAmp: Math.round(clampNum(rb.sigAmp, 0, 3, 0)),
      sigHue: Math.round(clampNum(rb.sigHue, 0, 7, 0)) & 7,
      sigTrigger: clampNum(rb.sigTrigger, -1.5, 1.5, 0),
    };
  }

  let metab: MetabGenome = defaultMetab(0, true);
  if (g.metab && typeof g.metab === "object") {
    const rm = g.metab as Record<string, unknown>;
    metab = {
      rxIdx: Math.round(clampNum(rm.rxIdx, 0, EXERGONIC_RX.length - 1, 3)),
      rxRate: Math.round(clampNum(rm.rxRate, 0, 3, 0)),
    };
  }

  let symbio: SymbioGenome = defaultSymbio(0, true);
  if (g.symbio && typeof g.symbio === "object") {
    const rs = g.symbio as Record<string, unknown>;
    const dm = Math.round(clampNum(rs.dockMode, 0, 2, 1));
    symbio = {
      dockAff: Math.round(clampNum(rs.dockAff, 0, 3, 0)),
      dockMode: (dm === 0 ? 0 : dm === 2 ? 2 : 1) as 0 | 1 | 2,
      shareE: Math.round(clampNum(rs.shareE, 0, 3, 0)),
      shareM: Math.round(clampNum(rs.shareM, 0, 3, 0)),
    };
  }

  return {
    nodes,
    edges,
    baseFreq: clampNum(g.baseFreq, 0.08, 0.34, 0.16),
    divNodes: Math.round(clampNum(g.divNodes, 3, 15, 6)),
    sensorGain: clampNum(g.sensorGain, -2.0, 2.0, 0.6),
    lightGain: clampNum(g.lightGain, -1.5, 1.5, 0.4),
    chemKey: Math.round(clampNum(g.chemKey, 0, 15, 0)) & 15,
    brain,
    metab,
    symbio,
  };
}

function safeStr(v: unknown, fallback: string, maxLen = 40): string {
  if (typeof v === "string") return v.slice(0, maxLen) || fallback;
  if (typeof v === "number" && Number.isFinite(v)) return String(v).slice(0, maxLen);
  return fallback;
}

function loadVault(): VaultEntry[] {
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const clean: VaultEntry[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const g = sanitizeGenome(rec.genome);
      if (!g) continue;
      const massNum = typeof rec.mass === "number" && Number.isFinite(rec.mass) ? rec.mass : 6;
      const genNum = typeof rec.gen === "number" && Number.isFinite(rec.gen) ? rec.gen : 0;
      clean.push({
        id: safeStr(rec.id, `${Date.now()}_${clean.length}`, 64),
        name: safeStr(rec.name, "Saved Specimen", 40),
        morphClass: safeStr(rec.morphClass, "branching", 20),
        mass: Math.max(2, Math.min(20, Math.round(massNum))),
        gen: Math.max(0, Math.round(genNum)),
        savedAt: safeStr(rec.savedAt, "", 24),
        genome: g,
      });
    }
    return clean.slice(0, 24);
  } catch {
    return [];
  }
}

let vault: VaultEntry[] = loadVault();

function persistVault(): boolean {
  try {
    localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(vault));
    return true;
  } catch {
    return false;
  }
}

function saveCreatureToVault(orgId: number, customName?: string) {
  const org = world.organisms.find((o) => o.id === orgId);
  if (!org) return;
  const totalMass = Math.max(2, org.nodes.reduce((a, nd) => a + nd.mass, 0));
  const entry: VaultEntry = {
    id: `v_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    name: customName ?? `${org.morphClass[0].toUpperCase()}${org.morphClass.slice(1)} #${org.id}`,
    morphClass: org.morphClass,
    mass: Math.min(20, totalMass),
    gen: org.generation,
    savedAt: `Day ${world.metrics().day.toFixed(1)}`,
    genome: cloneGenome(org.genome),
  };
  vault.unshift(entry);
  if (vault.length > 24) vault.pop();
  const persisted = persistVault();
  renderVaultList();
  showToast(
    persisted
      ? `💾 Saved "${entry.name}" (Gen ${entry.gen}, ${entry.mass}m) to Specimen Vault!`
      : `⚠️ Saved "${entry.name}" for this session only (browser storage unavailable).`,
  );
}

function renderVaultList() {
  const listEl = $("vault-list");
  $("vault-count").textContent = `${vault.length} saved`;
  if (vault.length === 0) {
    listEl.innerHTML = `<div class="vault-empty">No blueprints yet. Inspect any creature or open the Species tab and click <strong>💾 Save</strong>!</div>`;
    return;
  }
  listEl.innerHTML = "";
  for (const entry of vault) {
    const row = document.createElement("div");
    row.className = "vault-item";

    const info = document.createElement("div");
    info.className = "vault-item-info";
    const nm = document.createElement("div");
    nm.className = "vault-item-name";
    nm.textContent = entry.name;
    const meta = document.createElement("div");
    meta.className = "vault-item-meta";
    meta.textContent = `${entry.morphClass} · Gen ${entry.gen} · ${entry.mass}m · ${entry.genome.nodes.length}g`;
    info.append(nm, meta);

    const btns = document.createElement("div");
    btns.className = "vault-item-btns";
    const dropBtn = document.createElement("button");
    dropBtn.className = "mini-btn accent";
    dropBtn.textContent = "Drop";
    dropBtn.title = "Build this blueprint from sediment and C0 already in this basin";
    dropBtn.addEventListener("click", () => {
      const jitterX = ((Date.now() % 11) - 5) * 32;
      const cid = world.spawnBlueprint(entry.genome, MW * 0.5 + jitterX, MH * 0.38, entry.mass);
      if (cid !== null) {
        selectedOrgId = cid;
        updateBodyCard();
        showToast(`Deployed "${entry.name}" → Creature #${cid} (conserved Δ0 ✓)!`);
      } else {
        showToast("Insufficient conserved sediment/C0 or population cap reached.", 2200);
      }
    });

    const delBtn = document.createElement("button");
    delBtn.className = "mini-btn danger";
    delBtn.textContent = "×";
    delBtn.title = "Remove from Vault";
    delBtn.addEventListener("click", () => {
      vault = vault.filter((v) => v.id !== entry.id);
      persistVault();
      renderVaultList();
    });

    btns.append(dropBtn, delBtn);
    row.append(info, btns);
    listEl.appendChild(row);
  }
}

// ==================== UI HELPERS ====================
function showToast(msg: string, ms = 2400) {
  clearTimeout(toastTimer);
  toastEl.textContent = msg;
  toastEl.hidden = false;
  if (ms > 0) toastTimer = setTimeout(() => { toastEl.hidden = true; }, ms);
}

function syncPresetInfo() {
  $("preset-blurb").textContent = `${MORPHO_PRESETS[preset].blurb} (Seed #${seed})`;
  const m = world.metrics();
  document.querySelectorAll("#ctrl-mut button").forEach((x) => {
    x.classList.toggle("active", Number((x as HTMLElement).dataset.val) === m.mutationMult);
  });
  document.querySelectorAll("#ctrl-sun button").forEach((x) => {
    x.classList.toggle("active", Number((x as HTMLElement).dataset.val) === m.sunMult);
  });
}

function cancelActiveDuel() {
  if (duelRafId !== null) {
    cancelAnimationFrame(duelRafId);
    duelRafId = null;
  }
  duelRunner = null;
  ($("btn-duel-run") as HTMLButtonElement).disabled = false;
  ($("btn-duel-snap-a") as HTMLButtonElement).disabled = false;
  document.querySelectorAll("#duel-cross-bar button").forEach((b) => { (b as HTMLButtonElement).disabled = false; });
  $("duel-progress-wrap").hidden = true;
}

function syncDuelCohortLabels(override?: { a: MorphoCohortSnapshot; b: MorphoCohortSnapshot }) {
  const showA = override?.a ?? eraASnapshot;
  $("duel-a-label").textContent = showA.label;
  $("duel-a-meta").textContent = `${showA.samples.length} bodies · Gen ${showA.maxGen} · ${showA.meanNodes.toFixed(1)} nodes`;
  if (override) {
    $("duel-b-label").textContent = override.b.label;
    $("duel-b-meta").textContent = `${override.b.samples.length} bodies · Gen ${override.b.maxGen} · ${override.b.meanNodes.toFixed(1)} nodes`;
  } else {
    const m = world.metrics();
    $("duel-b-label").textContent = isArchipelagoWorld(world)
      ? `${m.biomeLabel} · Day ${m.day.toFixed(1)}`
      : `Current Reef · Day ${m.day.toFixed(1)}`;
    $("duel-b-meta").textContent = `${m.pop} live bodies · Gen ${m.maxGeneration} · ${m.meanNodes.toFixed(1)} nodes`;
  }
  $("duel-cross-bar").hidden = !isArchipelagoWorld(world);
}

function syncBasinStrip() {
  const strip = $("basin-strip");
  if (!isArchipelagoWorld(world)) {
    strip.hidden = true;
    return;
  }
  strip.hidden = false;
  const active = world.activeBasinIndex;
  const sums = world.basinSummaries();
  for (const s of sums) {
    const metaEl = $(`bp-meta-${s.index}`);
    if (metaEl) metaEl.textContent = `${s.pop} · G${s.maxGen} · H${s.morphEntropy.toFixed(1)}`;
  }
  document.querySelectorAll(".basin-pill").forEach((el) => {
    el.classList.toggle("active", Number((el as HTMLElement).dataset.basin) === active);
  });
  $("basin-mig").textContent = `⇄ ${world.totalMigrations} crossed`;
}

function switchBasin(idx: number) {
  if (!isArchipelagoWorld(world) || !duelModal.hidden) return;
  world.setActiveBasin(idx);
  selectedOrgId = null;
  grabbed = null;
  bodyCard.hidden = true;
  speciesRenderTick = -1;
  syncBasinStrip();
  syncDuelCohortLabels();
  updateTelemetryAndLab(true);
  showToast(`Viewing Basin ${world.activeBasinIndex + 1}: ${world.biome.label}`, 1600);
}

function rebuildWorld(newSeed: number, newPreset: MorphoPreset) {
  cancelActiveDuel();
  seed = newSeed;
  preset = newPreset;
  presetSel.value = preset;
  world = createWorldInstance(seed, preset);
  eraASnapshot = world.snapshotCohort("Day 0.0 Founders");
  selectedOrgId = null;
  grabbed = null;
  bodyCard.hidden = true;
  warpRemaining = 0;
  speciesRenderTick = -1;
  lastDuelSnapshots = null;
  $("duel-results").hidden = true;
  syncPresetInfo();
  syncBasinStrip();
  syncDuelCohortLabels();
  updateTelemetryAndLab(true);
  showToast(`${MORPHO_PRESETS[preset].label} · Seed #${seed}`);
}

function setLabTab(tab: LabTab) {
  activeTab = tab;
  document.querySelectorAll(".tab-btn").forEach((b) => {
    const isAct = (b as HTMLElement).dataset.tab === tab;
    b.classList.toggle("active", isAct);
    b.setAttribute("aria-selected", String(isAct));
  });
  $("tab-radiation").hidden = tab !== "radiation";
  $("tab-species").hidden = tab !== "species";
  $("tab-vault").hidden = tab !== "vault";
  if (tab === "species") renderSpeciesHall(true);
  if (tab === "vault") renderVaultList();
  if (tab === "radiation") updateTelemetryAndLab(true);
}

function setTool(next: ToolMode) {
  tool = next;
  grabbed = null;
  document.querySelectorAll(".dock-btn.tool").forEach((b) => {
    b.classList.toggle("active", (b as HTMLElement).dataset.tool === next);
  });
  stage.classList.toggle("cross", next !== "grab");
  const hints: Record<ToolMode, string> = {
    grab: "Click any creature to inspect its developmental genome — or drag a node like a live puppet!",
    feed: "Click or drag in water to lift conserved sediment into a glowing nutrient cloud.",
    sever: "Click any glowing spring bond to physically slice a creature in half!",
    sculpt: "Click/drag to raise rocky reef ridges (hold Shift to carve canyons).",
  };
  showToast(hints[next], 2400);
}

function setLens(next: MorphoLens) {
  lens = next;
  document.querySelectorAll(".dock-btn.lens").forEach((b) => {
    b.classList.toggle("active", (b as HTMLElement).dataset.lens === next);
  });
  const names: Record<MorphoLens, string> = {
    reef: "Deep Bioluminescent Reef view",
    forces: "Forces X-Ray: live RFT hydrodynamic vectors & red/cyan muscle strain",
    redox: "4-Species Redox X-Ray: Emerald=C0 CO₂, Amber=C1 H₂S, Magenta=C2 DOM, Cyan=C3 Acetate",
    morphs: "Body-Plan Class X-Ray: Radial, Bilateral, Serpentine, Branching & Sessile",
  };
  showToast(names[next], 2200);
}

function togglePause(force?: boolean) {
  paused = force !== undefined ? force : !paused;
  $("btn-play").textContent = paused ? "▶ Play" : "⏸ Pause";
}

function syncSurfaceInert() {
  const isZen = studioEl.classList.contains("zen");
  const isModalOpen = !duelModal.hidden;
  const chromeEls = [
    document.querySelector(".skip"),
    document.querySelector(".site-header"),
    document.querySelector(".worldbar"),
    document.querySelector(".trail"),
    document.querySelector(".morpho-about"),
    document.querySelector(".onward"),
    document.querySelector(".site-footer"),
    document.querySelector(".topbar"),
    document.getElementById("basin-strip"),
    document.querySelector(".dock"),
    labDrawer,
    bodyCard,
  ];
  for (const el of chromeEls) {
    if (el instanceof HTMLElement) {
      el.inert = isZen || isModalOpen;
    }
  }
  stage.inert = isModalOpen;
  $("zen-exit").inert = isModalOpen;
}

function setZen(on: boolean) {
  studioEl.classList.toggle("zen", on);
  $("zen-exit").hidden = !on;
  syncSurfaceInert();
  renderer.resize();
  if (on) {
    $("zen-exit").focus();
    showToast("Zen mode — tap Exit Zen or press H to restore controls", 1600);
  } else {
    $("btn-zen").focus();
  }
}

function updateBodyCard() {
  if (selectedOrgId === null) {
    bodyCard.hidden = true;
    return;
  }
  const org = world.organisms.find((o) => o.id === selectedOrgId);
  if (!org) {
    selectedOrgId = null;
    bodyCard.hidden = true;
    return;
  }
  bodyCard.hidden = false;
  const col = CLASS_COLORS[org.morphClass];
  const tagEl = $("bc-class");
  tagEl.textContent = org.morphClass.toUpperCase();
  tagEl.style.color = col;
  tagEl.style.background = `${col}2a`;
  $("bc-title").textContent = `Creature #${org.id}`;
  $("bc-sub").textContent = `Gen ${org.generation} · ${org.nodes.length} nodes · RFT speed ${org.speedEma.toFixed(2)}`;
  $("bc-energy").textContent = `${Math.round(org.energy)} / ${Math.round(org.maxEnergy)}`;
  $("bc-energy-bar").style.width = `${Math.min(100, (org.energy / Math.max(1, org.maxEnergy)) * 100).toFixed(1)}%`;
  const hexKey = org.genome.chemKey.toString(16).toUpperCase().padStart(2, "0");
  $("bc-mini").textContent = `Gut ${org.gut} · Meals ${org.meals} · Off ${org.offspring} · Freq ${org.genome.baseFreq.toFixed(2)} · Key #${hexKey}`;
  const tSgn = org.turnSignal >= 0 ? "+" : "";
  const hSgn = org.hState >= 0 ? "+" : "";
  $("bc-brain").textContent = `CPG Throttle ${org.throttle.toFixed(2)} · Turn ${tSgn}${org.turnSignal.toFixed(2)} · Glow ${Math.round(org.sigEmit * 100)}% · h ${hSgn}${org.hState.toFixed(2)}`;
  const avgMat = org.nodes.reduce((acc, nd) => acc + nd.maturity, 0) / Math.max(1, org.nodes.length);
  const mt = org.genome.metab;
  const rxStr =
    mt && mt.rxRate > 0 ? `${EXERGONIC_RX[mt.rxIdx % EXERGONIC_RX.length].label} Lv${mt.rxRate}` : "Enzyme Off";
  const myTethers = world.tethers.filter((th) => th.aId === org.id || th.bId === org.id);
  const sy = org.genome.symbio;
  const modeLbl = sy ? (sy.dockMode === 1 ? "Hetero" : sy.dockMode === 0 ? "Kin" : "Any") : "Off";
  const dockStr =
    myTethers.length > 0
      ? `Docked ×${myTethers.length} (${myTethers.some((th) => th.hetero) ? "Compound" : "Kin"})`
      : sy && sy.dockAff > 0
        ? `Dock Lv${sy.dockAff} (${modeLbl})`
        : "Solitary";
  $("bc-symbio").textContent = `Growth ${Math.round(avgMat * 100)}% · ${rxStr} · ${dockStr}`;
  renderGenomeGraph(genomeCanvas, org);
}

interface SpeciesCardRef {
  el: HTMLDivElement;
  thumb: HTMLCanvasElement;
  nm: HTMLSpanElement;
  pop: HTMLSpanElement;
  meta: HTMLDivElement;
  repId: number;
  label: string;
}
const speciesCardPool = new Map<string, SpeciesCardRef>();

function renderSpeciesHall(force = false) {
  if (!force && world.t === speciesRenderTick) return;
  speciesRenderTick = world.t;
  const clades = world.getTopClades(4);
  const host = $("species-list");
  if (clades.length === 0) {
    speciesCardPool.clear();
    host.innerHTML = `<div class="vault-empty">No living clades in reef.</div>`;
    return;
  }
  // Remove empty placeholder if present
  const emptyEl = host.querySelector(".vault-empty");
  if (emptyEl) emptyEl.remove();

  const liveKeys = new Set<string>();
  for (const clade of clades) {
    liveKeys.add(clade.key);
    let ref = speciesCardPool.get(clade.key);
    if (!ref) {
      const card = document.createElement("div");
      card.className = "species-item";

      const thumb = document.createElement("canvas");
      thumb.className = "species-thumb";
      thumb.width = 64;
      thumb.height = 64;

      const info = document.createElement("div");
      info.className = "species-info";

      const head = document.createElement("div");
      head.className = "species-head";
      const nm = document.createElement("span");
      nm.className = "species-name";
      const pop = document.createElement("span");
      pop.className = "species-pop";
      head.append(nm, pop);

      const meta = document.createElement("div");
      meta.className = "species-meta";

      const btns = document.createElement("div");
      btns.className = "species-btns";

      const entryRef: SpeciesCardRef = {
        el: card,
        thumb,
        nm,
        pop,
        meta,
        repId: clade.rep.id,
        label: clade.label,
      };

      const insp = document.createElement("button");
      insp.className = "mini-btn accent";
      insp.textContent = "Inspect";
      insp.addEventListener("click", () => {
        selectedOrgId = entryRef.repId;
        updateBodyCard();
        showToast(`Inspecting ${entryRef.label} (#${entryRef.repId})`, 1600);
      });

      const save = document.createElement("button");
      save.className = "mini-btn";
      save.textContent = "💾 Save";
      save.addEventListener("click", () => saveCreatureToVault(entryRef.repId, entryRef.label));

      btns.append(insp, save);
      info.append(head, meta, btns);
      card.append(thumb, info);
      speciesCardPool.set(clade.key, entryRef);
      ref = entryRef;
    }

    ref.repId = clade.rep.id;
    ref.label = clade.label;
    ref.nm.textContent = clade.label;
    ref.nm.style.color = CLASS_COLORS[clade.morphClass];
    ref.pop.textContent = `${clade.count}×`;
    ref.meta.textContent = `Gen ${clade.maxGen} · ${clade.meanNodes.toFixed(1)} nodes · v ${clade.meanSpeed.toFixed(2)}`;
    renderCladeThumb(ref.thumb, clade.rep);
  }

  for (const [k, ref] of speciesCardPool.entries()) {
    if (!liveKeys.has(k)) {
      ref.el.remove();
      speciesCardPool.delete(k);
    }
  }
  // Keep DOM order synced to clade rank without destroying focused buttons unless rank actually changed
  clades.forEach((clade, idx) => {
    const el = speciesCardPool.get(clade.key)!.el;
    if (host.children[idx] !== el) {
      host.insertBefore(el, host.children[idx] ?? null);
    }
  });
}

function updateTelemetryAndLab(forceHeavy = false) {
  const m = world.metrics();
  $("st-day").textContent = `Day ${m.day.toFixed(1)}`;
  $("st-pop").textContent = String(m.pop);
  $("st-nodes").textContent = String(m.totalNodes);
  $("st-gen").textContent = String(m.maxGeneration);
  $("st-div").textContent = `${m.morphEntropy.toFixed(2)}b`;
  $("st-comp").textContent = `${m.heteroTetherCount}/${m.tetherCount}`;
  const ab = $("audit-badge");
  ab.textContent = m.matterResidual === 0 ? "Δ0 ✓" : `Δ${m.matterResidual} !`;
  ab.title = `Exact integer matter conserved: ${m.totalMatter.toLocaleString()} (residual ${m.matterResidual})`;

  syncBasinStrip();

  if (!duelModal.hidden && !duelRunner && !lastDuelSnapshots) {
    syncDuelCohortLabels();
  }

  if (!labDrawer.hidden) {
    if (activeTab === "radiation") {
      $("lab-ent").textContent = `H = ${m.morphEntropy.toFixed(2)} bits`;
      renderStreamgraph(streamCanvas, world.history);
      scatterHits = renderMorphospace(morphoCanvas, world.organisms, selectedOrgId);

      const totRoles = Math.max(1, m.totalNodes);
      $("role-bar").innerHTML = CELL_ROLES.map(
        (r) =>
          `<div style="width:${((m.roleCounts[r] / totRoles) * 100).toFixed(1)}%;background:${ROLE_COLORS[r].core}" title="${ROLE_COLORS[r].label}: ${m.roleCounts[r]}"></div>`,
      ).join("");
      $("role-legend").innerHTML = CELL_ROLES.map(
        (r) => `<span><i class="dot" style="background:${ROLE_COLORS[r].core}"></i>${r.slice(0, 4)} ${m.roleCounts[r]}</span>`,
      ).join("");

      const chemSpecs = [
        { lbl: "C0 CO₂", col: "#34e890", val: m.chemTotals[0] },
        { lbl: "C1 H₂S", col: "#f59e0b", val: m.chemTotals[1] },
        { lbl: "C2 DOM", col: "#e879f9", val: m.chemTotals[2] },
        { lbl: "C3 Ace", col: "#38bdf8", val: m.chemTotals[3] },
      ];
      const chemSum = Math.max(1, chemSpecs.reduce((s, c) => s + c.val, 0));
      $("lab-symbio-badge").textContent = `${m.heteroTetherCount} compound · ${m.kinTetherCount} kin`;
      $("chem-bar").innerHTML = chemSpecs
        .map(
          (c) =>
            `<div style="width:${((c.val / chemSum) * 100).toFixed(1)}%;background:${c.col}" title="${c.lbl}: ${c.val} units"></div>`,
        )
        .join("");
      $("chem-legend").innerHTML = chemSpecs
        .map((c) => `<span><i class="dot" style="background:${c.col}"></i>${c.lbl} ${c.val}</span>`)
        .join("");
      $("symbio-grid").innerHTML = [
        ["Compound / Total", `${m.heteroTetherCount} / ${m.tetherCount}`],
        ["Cross-Feeds / Rx", `${m.totalCrossFeeds} / ${m.totalEnzymeRx}`],
        ["Symbio ATP / Matter", `${Math.round(m.totalSymbioE)} / ${m.totalSymbioM}`],
        ["Mean Maturity", `${Math.round(m.meanMaturity * 100)}%`],
      ]
        .map(([k, v]) => `<div class="stat-cell"><span>${k}</span><strong>${v}</strong></div>`)
        .join("");

      const dSgn = m.adaptiveShift >= 0 ? "+" : "";
      const dispSgn = m.adaptiveDisparity >= 0 ? "+" : "";
      $("lab-shadow-badge").textContent = `ΔShift ${dSgn}${m.adaptiveShift.toFixed(3)}`;
      $("shadow-grid").innerHTML = [
        ["Live vs Shadow Shift", `${m.liveShift.toFixed(2)} / ${m.shadowShift.toFixed(2)}`],
        ["Disparity Excess", `${dispSgn}${m.adaptiveDisparity.toFixed(3)}`],
        ["Mean CPG Throttle", m.meanThrottle.toFixed(2)],
        ["Active Signalers", `${m.signalingCount} / ${m.pop}`],
      ]
        .map(([k, v]) => `<div class="stat-cell"><span>${k}</span><strong>${v}</strong></div>`)
        .join("");

      $("lab-stats").innerHTML = [
        ["Mean Nodes", m.meanNodes.toFixed(1)],
        ["Mean RFT Speed", m.meanSpeed.toFixed(2)],
        ["Bites / Splits", `${m.totalBites} / ${m.totalSplits}`],
        ["Chem Stings", String(m.totalStings)],
        ["Calcified Rock", `${m.calcifiedRockTotal} units`],
        ["Births / Deaths", `${m.births} / ${m.deaths}`],
      ]
        .map(([k, v]) => `<div class="stat-cell"><span>${k}</span><strong>${v}</strong></div>`)
        .join("");
    } else if (activeTab === "species" && (forceHeavy || uiTick % 15 === 0)) {
      renderSpeciesHall();
    }
  }
}

// ==================== MORPHO-DUEL TOURNAMENT RENDERING ====================
function renderDuelResult(res: MorphoDuelResult) {
  $("duel-results").hidden = false;
  const pctA = res.shareA * 100;
  const pctB = (1 - res.shareA) * 100;
  $("duel-share-a").textContent = `${res.labelA}: ${pctA.toFixed(1)}%`;
  $("duel-share-b").textContent = `${res.labelB}: ${pctB.toFixed(1)}%`;
  $("duel-tug-a").style.width = `${pctA.toFixed(1)}%`;
  $("duel-tug-b").style.width = `${pctB.toFixed(1)}%`;
  $("duel-swaps").textContent = `${lastDuelArenaLabel} · Era A Swap 1: ${(res.shareSwap1 * 100).toFixed(1)}% · Swap 2: ${(res.shareSwap2 * 100).toFixed(1)}% · Mass ${res.massA} vs ${res.massB} · Δ0 verified`;

  const margin = Math.abs(pctB - pctA);
  if (margin < 2.0) {
    $("duel-verdict").textContent = `⚖️ Dead Heat (${pctB.toFixed(1)}% vs ${pctA.toFixed(1)}%) — Symmetric common-garden fitness.`;
  } else if (pctB > pctA) {
    $("duel-verdict").textContent = `🏆 ${res.labelB} outperformed ${res.labelA} (${pctB.toFixed(1)}% vs ${pctA.toFixed(1)}% paired biomass share)!`;
  } else {
    $("duel-verdict").textContent = `🏆 ${res.labelA} held the edge over ${res.labelB} (${pctA.toFixed(1)}% vs ${pctB.toFixed(1)}% paired biomass share).`;
  }

  // Trajectory chart
  const tctx = duelTrajCanvas.getContext("2d");
  if (tctx) {
    const w = duelTrajCanvas.width,
      h = duelTrajCanvas.height;
    tctx.clearRect(0, 0, w, h);
    tctx.fillStyle = "#041826";
    tctx.fillRect(0, 0, w, h);
    tctx.strokeStyle = "rgba(180, 230, 240, 0.25)";
    tctx.setLineDash([4, 4]);
    tctx.beginPath();
    tctx.moveTo(0, h * 0.5);
    tctx.lineTo(w, h * 0.5);
    tctx.stroke();
    tctx.setLineDash([]);

    if (res.timeline.length >= 2) {
      // Era B share (1 - shareA) in neon magenta
      tctx.strokeStyle = "#e879f9";
      tctx.lineWidth = 2.2;
      tctx.beginPath();
      res.timeline.forEach((pt, idx) => {
        const x = (idx / (res.timeline.length - 1)) * w;
        const y = h - 8 - (1 - pt.shareA) * (h - 16);
        if (idx === 0) tctx.moveTo(x, y);
        else tctx.lineTo(x, y);
      });
      tctx.stroke();

      // Era A share in electric cyan
      tctx.strokeStyle = "#38bdf8";
      tctx.lineWidth = 2.2;
      tctx.beginPath();
      res.timeline.forEach((pt, idx) => {
        const x = (idx / (res.timeline.length - 1)) * w;
        const y = h - 8 - pt.shareA * (h - 16);
        if (idx === 0) tctx.moveTo(x, y);
        else tctx.lineTo(x, y);
      });
      tctx.stroke();
    }
    tctx.fillStyle = "rgba(210, 240, 248, 0.72)";
    tctx.font = "600 9px ui-monospace, monospace";
    tctx.fillText("50%", w - 24, h * 0.5 - 4);
  }

  // Final arena snapshot
  const actx = duelArenaCanvas.getContext("2d");
  if (actx) {
    const w = duelArenaCanvas.width,
      h = duelArenaCanvas.height;
    actx.clearRect(0, 0, w, h);
    const bg = actx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#052236");
    bg.addColorStop(1, "#020e1a");
    actx.fillStyle = bg;
    actx.fillRect(0, 0, w, h);
    for (const dot of res.finalFrame) {
      actx.fillStyle = dot.cohort === 1 ? "#38bdf8" : "#e879f9";
      actx.beginPath();
      actx.arc(dot.x * w, dot.y * h, Math.max(2.2, dot.r * 0.55), 0, Math.PI * 2);
      actx.fill();
    }
  }
}

function startMorphoDuel(
  overrideA?: MorphoCohortSnapshot,
  overrideB?: MorphoCohortSnapshot,
  arenaSpec: BiomeConfig | "neutral" | "active" = "active",
) {
  if (duelRunner) return;
  const m = world.metrics();
  const snapA = overrideA ?? eraASnapshot;
  const snapB = overrideB ?? world.snapshotCohort(isArchipelagoWorld(world) ? `${m.biomeLabel} D${m.day.toFixed(1)}` : `Day ${m.day.toFixed(1)} Reef`);
  if (snapA.samples.length === 0 || snapB.samples.length === 0) {
    showToast("Need living organisms in both cohorts to run a Morpho-Duel.", 2200);
    return;
  }
  const biomeUsed =
    arenaSpec === "neutral"
      ? undefined
      : arenaSpec === "active"
        ? (isArchipelagoWorld(world) ? world.biome : undefined)
        : arenaSpec;
  lastDuelArenaLabel = biomeUsed ? `Arena: ${biomeUsed.label}` : "Arena: Neutral Garden";
  lastDuelSnapshots = { a: snapA, b: snapB };
  syncDuelCohortLabels(lastDuelSnapshots);
  const runBtn = $("btn-duel-run") as HTMLButtonElement;
  runBtn.disabled = true;
  ($("btn-duel-snap-a") as HTMLButtonElement).disabled = true;
  document.querySelectorAll("#duel-cross-bar button").forEach((b) => { (b as HTMLButtonElement).disabled = true; });
  $("duel-progress-wrap").hidden = false;
  $("duel-progress-bar").style.width = "0%";
  $("duel-progress-txt").textContent = "0%";

  duelRunner = createMorphoDuelRunner(seed + 101, snapA, snapB, 960, biomeUsed);

  const pump = () => {
    if (!duelRunner) return;
    const stepOut = duelRunner.stepChunk(64);
    const pct = Math.round(stepOut.progress * 100);
    $("duel-progress-bar").style.width = `${pct}%`;
    $("duel-progress-txt").textContent = `${pct}%`;
    if (stepOut.done && stepOut.result) {
      duelRunner = null;
      duelRafId = null;
      runBtn.disabled = false;
      ($("btn-duel-snap-a") as HTMLButtonElement).disabled = false;
      document.querySelectorAll("#duel-cross-bar button").forEach((b) => { (b as HTMLButtonElement).disabled = false; });
      $("duel-progress-wrap").hidden = true;
      renderDuelResult(stepOut.result);
      showToast("⚔️ Morpho-Duel complete · Exact Δ0 conservation verified!");
      return;
    }
    duelRafId = requestAnimationFrame(pump);
  };
  duelRafId = requestAnimationFrame(pump);
}

// ==================== WIRE UI EVENTS ====================
window.addEventListener("resize", () => renderer.resize());
presetSel.addEventListener("change", () => rebuildWorld(seed, presetSel.value as MorphoPreset));

$("audit-badge").addEventListener("click", () => {
  world.check();
  showToast(`Conservation verified ✓ Exact integer matter = ${world.totalMatterConst.toLocaleString()} (Δ0)`);
});
$("btn-play").addEventListener("click", () => togglePause());
$("btn-speed").addEventListener("click", () => {
  speed = speed === 1 ? 2 : speed === 2 ? 5 : 1;
  $("btn-speed").textContent = `${speed}×`;
});
$("btn-warp").addEventListener("click", () => {
  warpRemaining += 3000;
  togglePause(false);
  showToast(`Warping +3,000 ticks...`, 1800);
});

document.querySelectorAll(".basin-pill").forEach((el) => {
  el.addEventListener("click", () => switchBasin(Number((el as HTMLElement).dataset.basin)));
});

document.querySelectorAll(".dock-btn.tool").forEach((el) => {
  el.addEventListener("click", () => setTool((el as HTMLElement).dataset.tool as ToolMode));
});
document.querySelectorAll(".dock-btn.lens").forEach((el) => {
  el.addEventListener("click", () => setLens((el as HTMLElement).dataset.lens as MorphoLens));
});

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => setLabTab((btn as HTMLElement).dataset.tab as LabTab));
});

$("btn-lab").addEventListener("click", () => {
  labDrawer.hidden = !labDrawer.hidden;
  $("btn-lab").classList.toggle("active", !labDrawer.hidden);
  if (!labDrawer.hidden) {
    if (activeTab === "species") renderSpeciesHall(true);
    if (activeTab === "vault") renderVaultList();
    updateTelemetryAndLab(true);
  }
});
$("lab-close").addEventListener("click", () => {
  labDrawer.hidden = true;
  $("btn-lab").classList.remove("active");
});

// Clickable 2D Morphospace Scatter Plot (top-drawn priority + coincident cycling!)
morphoCanvas.addEventListener("click", (e) => {
  const rect = morphoCanvas.getBoundingClientRect();
  const cx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * morphoCanvas.width;
  const cy = ((e.clientY - rect.top) / Math.max(1, rect.height)) * morphoCanvas.height;
  // Walk in reverse draw order so top-most rendered dots win ties, and cycle through stacked dots!
  const nearby: Array<{ orgId: number; d: number }> = [];
  for (let i = scatterHits.length - 1; i >= 0; i--) {
    const h = scatterHits[i];
    const d = Math.hypot(h.x - cx, h.y - cy);
    if (d < 14) nearby.push({ orgId: h.orgId, d });
  }
  if (nearby.length === 0) return;
  nearby.sort((a, b) => a.d - b.d);
  const topD = nearby[0].d;
  const tied = nearby.filter((x) => x.d <= topD + 3.5);
  let chosen = tied[0].orgId;
  if (tied.length > 1 && selectedOrgId !== null) {
    const curIdx = tied.findIndex((x) => x.orgId === selectedOrgId);
    if (curIdx >= 0) chosen = tied[(curIdx + 1) % tied.length].orgId;
  }
  selectedOrgId = chosen;
  updateBodyCard();
  scatterHits = renderMorphospace(morphoCanvas, world.organisms, selectedOrgId);
  showToast(`Selected Creature #${chosen} from Morphospace!`, 1500);
});

// Morpho-Duel Modal Controls
function openDuelModal() {
  lastDuelSnapshots = null;
  syncDuelCohortLabels();
  duelModal.hidden = false;
  $("btn-duel").classList.add("active");
  syncSurfaceInert();
  $("duel-close").focus();
}
function closeDuelModal() {
  cancelActiveDuel();
  lastDuelSnapshots = null;
  duelModal.hidden = true;
  $("btn-duel").classList.remove("active");
  syncSurfaceInert();
  $("btn-duel").focus();
}
$("btn-duel").addEventListener("click", () => {
  if (duelModal.hidden) openDuelModal();
  else closeDuelModal();
});
$("duel-close").addEventListener("click", closeDuelModal);
duelModal.addEventListener("click", (e) => {
  if (e.target === duelModal) closeDuelModal();
});
$("btn-duel-snap-a").addEventListener("click", () => {
  const m = world.metrics();
  eraASnapshot = world.snapshotCohort(`Day ${m.day.toFixed(1)} Snapshot`);
  lastDuelSnapshots = null;
  syncDuelCohortLabels();
  showToast(`Captured ${eraASnapshot.label} (${eraASnapshot.samples.length} bodies) as Era A!`);
});
$("btn-duel-run").addEventListener("click", () => startMorphoDuel(undefined, undefined, "active"));

document.querySelectorAll("#duel-cross-bar button[data-cross]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!isArchipelagoWorld(world) || duelRunner) return;
    const mode = (btn as HTMLElement).dataset.cross;
    if (mode === "pel-trn-pel") {
      startMorphoDuel(world.snapshotBasin(0, "Pelagic Natives"), world.snapshotBasin(2, "Trench Natives"), ARCHIPELAGO_BIOMES[0]);
    } else if (mode === "pel-trn-trn") {
      startMorphoDuel(world.snapshotBasin(0, "Pelagic Natives"), world.snapshotBasin(2, "Trench Natives"), ARCHIPELAGO_BIOMES[2]);
    } else if (mode === "pel-sha-neu") {
      startMorphoDuel(world.snapshotBasin(0, "Pelagic Natives"), world.snapshotBasin(1, "Shallows Natives"), "neutral");
    }
  });
});

$("btn-zen").addEventListener("click", () => setZen(!studioEl.classList.contains("zen")));
$("zen-exit").addEventListener("click", () => setZen(false));

document.querySelectorAll("#ctrl-mut button").forEach((b) => {
  b.addEventListener("click", () => {
    const v = Number((b as HTMLElement).dataset.val);
    world.setMutationMult(v);
    document.querySelectorAll("#ctrl-mut button").forEach((x) => x.classList.toggle("active", x === b));
  });
});
document.querySelectorAll("#ctrl-sun button").forEach((b) => {
  b.addEventListener("click", () => {
    const v = Number((b as HTMLElement).dataset.val);
    world.setSunMult(v);
    document.querySelectorAll("#ctrl-sun button").forEach((x) => x.classList.toggle("active", x === b));
  });
});
$("btn-reseed").addEventListener("click", () => rebuildWorld(seed + 1, preset));
$("btn-reset").addEventListener("click", () => rebuildWorld(seed, preset));

// Specimen Vault Export / Import JSON
$("btn-vault-export").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(vault, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `morpholab-vault-seed${seed}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(`Exported ${vault.length} blueprint(s) to JSON.`);
});
$("btn-vault-import").addEventListener("click", () => vaultFileInput.click());
vaultFileInput.addEventListener("change", async () => {
  const file = vaultFileInput.files?.[0];
  vaultFileInput.value = "";
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const items = Array.isArray(parsed) ? parsed : [parsed];
    const staged: VaultEntry[] = [];
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const g = sanitizeGenome(rec.genome ?? rec);
      if (!g) continue;
      const massNum = typeof rec.mass === "number" && Number.isFinite(rec.mass) ? rec.mass : 6;
      const genNum = typeof rec.gen === "number" && Number.isFinite(rec.gen) ? rec.gen : 0;
      staged.push({
        id: `imp_${Date.now()}_${staged.length}`,
        name: safeStr(rec.name, `Imported Blueprint #${staged.length + 1}`, 40),
        morphClass: safeStr(rec.morphClass, "branching", 20),
        mass: Math.max(2, Math.min(20, Math.round(massNum))),
        gen: Math.max(0, Math.round(genNum)),
        savedAt: "Imported",
        genome: g,
      });
    }
    if (staged.length > 0) {
      vault = [...staged, ...vault].slice(0, 24);
      const persisted = persistVault();
      renderVaultList();
      showToast(
        persisted
          ? `Imported ${staged.length} valid creature blueprint(s)!`
          : `Imported ${staged.length} blueprint(s) for this session only (storage unavailable).`,
      );
    } else {
      showToast("No valid MorphoGenome found in JSON.", 2200);
    }
  } catch {
    showToast("Invalid JSON file.", 2200);
  }
});

// Body-Plan Inspector actions
$("bc-close").addEventListener("click", () => {
  selectedOrgId = null;
  bodyCard.hidden = true;
});

document.querySelectorAll(".splice-btn[data-act]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (selectedOrgId === null) return;
    const act = (btn as HTMLElement).dataset.act!;
    if (act === "radialize") {
      world.mutateBodyPlan(selectedOrgId, { radialize: true });
      showToast("Shifted symmetry class!");
    } else if (act === "muscles") {
      world.mutateBodyPlan(selectedOrgId, { crankMuscles: true });
      showToast("Cranked muscle contraction amplitude & frequency!");
    } else if (act === "jaw" || act === "photo" || act === "armor") {
      world.mutateBodyPlan(selectedOrgId, { addLimb: act });
      showToast(`Grafted new ${act} limbs onto developmental graph!`);
    } else if (act === "symbio") {
      world.mutateBodyPlan(selectedOrgId, { boostSymbio: true });
      showToast("Enabled hetero compound-species docking, E↔M sharing & cross-feeding enzyme!");
    } else if (act === "random") {
      world.mutateBodyPlan(selectedOrgId, { randomMutate: true });
      showToast("Applied structural body-plan mutation!");
    }
    updateBodyCard();
  });
});

$("bc-clone").addEventListener("click", () => {
  if (selectedOrgId === null) return;
  const cid = world.cloneCreature(selectedOrgId);
  if (cid !== null) showToast(`Cloned #${selectedOrgId} → #${cid} using conserved local sediment/C0!`);
  else showToast("Insufficient conserved local sediment/C0 or population ceiling reached.", 2200);
});

$("bc-save").addEventListener("click", () => {
  if (selectedOrgId === null) return;
  saveCreatureToVault(selectedOrgId);
});

// Canvas pointer interaction (Grab/Puppet, Nutrients, Sever, Sculpt!)
let pointerDown = false;
let lastActionMs = 0;

function handlePointer(clientX: number, clientY: number, isDrag: boolean, shiftKey: boolean) {
  const rect = stage.getBoundingClientRect();
  const sx = clientX - rect.left;
  const sy = clientY - rect.top;
  const pt = renderer.screenToWorld(sx, sy);

  if (tool === "grab") {
    if (!isDrag) {
      const hit = renderer.pick(world, sx, sy, false);
      if (hit) {
        selectedOrgId = hit.orgId;
        if (hit.nodeId >= 0) {
          grabbed = { orgId: hit.orgId, nodeId: hit.nodeId, targetX: pt.x, targetY: pt.y };
          stage.classList.add("grabbing");
        }
        updateBodyCard();
      } else {
        selectedOrgId = null;
        bodyCard.hidden = true;
      }
    } else if (grabbed) {
      grabbed.targetX = pt.x;
      grabbed.targetY = pt.y;
    }
  } else if (tool === "feed") {
    const now = performance.now();
    if (isDrag && now - lastActionMs < 80) return;
    lastActionMs = now;
    const lifted = world.liftNutrients(pt.x, pt.y);
    if (!isDrag) showToast(lifted > 0 ? `Lifted ${lifted} conserved units into nutrient cloud!` : "Sediment bank empty here.", 1600);
  } else if (tool === "sever" && !isDrag) {
    const hit = renderer.pick(world, sx, sy, true);
    if (hit && hit.tetherIndex !== undefined && hit.tetherIndex >= 0) {
      world.severTether(hit.tetherIndex);
      showToast("✂️ Severed compound-species symbiotic tether!", 1800);
      updateBodyCard();
    } else if (hit && hit.linkIndex >= 0) {
      world.severLink(hit.orgId, hit.linkIndex);
      showToast(`✂️ Severed spring bond on Creature #${hit.orgId}!`, 1800);
      updateBodyCard();
    } else {
      showToast("Click directly on a spring bond or symbiotic bridge to slice it.", 1800);
    }
  } else if (tool === "sculpt") {
    world.sculptTerrain(pt.x, shiftKey ? -14 : 14);
  }
}

function releasePointer() {
  pointerDown = false;
  grabbed = null;
  stage.classList.remove("grabbing");
}
stage.addEventListener("pointerdown", (e) => {
  pointerDown = true;
  handlePointer(e.clientX, e.clientY, false, e.shiftKey);
});
stage.addEventListener("pointermove", (e) => {
  if (pointerDown) handlePointer(e.clientX, e.clientY, true, e.shiftKey);
});
window.addEventListener("pointerup", releasePointer);
window.addEventListener("pointercancel", releasePointer);

window.addEventListener("keydown", (e) => {
  if (
    e.target instanceof HTMLInputElement ||
    e.target instanceof HTMLSelectElement ||
    e.target instanceof HTMLTextAreaElement
  ) {
    return;
  }
  const k = e.key.toLowerCase();
  if (e.code === "Space") {
    if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement) return;
    // Space belongs to the world only from inside it; elsewhere it scrolls the page.
    if (!studioEl.classList.contains("zen") && !(e.target instanceof Node && studioEl.contains(e.target))) return;
    e.preventDefault();
    togglePause();
  }
  else if (k === "1") setLens("reef");
  else if (k === "2") setLens("forces");
  else if (k === "3") setLens("redox");
  else if (k === "4") setLens("morphs");
  else if (k === "g") setTool("grab");
  else if (k === "f") setTool("feed");
  else if (k === "x") setTool("sever");
  else if (k === "s") setTool("sculpt");
  else if (k === "l") $("btn-lab").click();
  else if (k === "d") $("btn-duel").click();
  else if (k === "[") { if (isArchipelagoWorld(world)) switchBasin((world.activeBasinIndex + 2) % 3); }
  else if (k === "]") { if (isArchipelagoWorld(world)) switchBasin((world.activeBasinIndex + 1) % 3); }
  else if (k === "h") setZen(!studioEl.classList.contains("zen"));
  else if (e.key === "Escape") {
    if (!duelModal.hidden) closeDuelModal();
    else if (selectedOrgId !== null) { selectedOrgId = null; bodyCard.hidden = true; }
    else if (studioEl.classList.contains("zen")) setZen(false);
  }
});

syncPresetInfo();
syncBasinStrip();
syncDuelCohortLabels();
renderVaultList();
// A visitor who asks for less motion gets a world that waits for Play.
if (matchMedia("(prefers-reduced-motion: reduce)").matches) togglePause(true);

// The top bar wraps on narrow screens; the basin strip and the lab drawer sit under however tall it is.
const topbarEl = document.querySelector(".topbar") as HTMLElement;
new ResizeObserver(() => {
  studioEl.style.setProperty("--topbar-h", `${topbarEl.offsetHeight}px`);
}).observe(topbarEl);

function loop() {
  // Smooth live puppet spring pull tracked by immutable nodeId!
  if (grabbed) {
    const org = world.organisms.find((o) => o.id === grabbed!.orgId);
    const nd = org?.nodes.find((n) => n.id === grabbed!.nodeId);
    if (nd) {
      nd.vx += (grabbed.targetX - nd.x) * 0.22;
      nd.vy += (grabbed.targetY - nd.y) * 0.22;
      nd.vx *= 0.72;
      nd.vy *= 0.72;
    } else {
      grabbed = null;
    }
  }

  const frameStart = performance.now();
  if (!paused && warpRemaining > 0) {
    const chunk = Math.min(warpRemaining, 45);
    for (let i = 0; i < chunk; i++) {
      world.step();
      if (performance.now() - frameStart > 22) {
        warpRemaining -= i + 1;
        break;
      }
      if (i === chunk - 1) warpRemaining -= chunk;
    }
    if (warpRemaining <= 0) {
      warpRemaining = 0;
      world.check();
      showToast(`Arrived at Day ${world.metrics().day.toFixed(1)} · Conservation Δ0 ✓`, 2200);
    }
  } else if (!paused) {
    for (let i = 0; i < speed; i++) {
      world.step();
      if (i > 0 && performance.now() - frameStart > 14) break;
    }
  }

  renderer.render(world, {
    lens,
    selectedOrgId,
    grabbedNode: grabbed ? { orgId: grabbed.orgId, nodeId: grabbed.nodeId } : null,
  });

  uiTick++;
  if (uiTick % 5 === 0) {
    updateTelemetryAndLab();
    if (selectedOrgId !== null) updateBodyCard();
  }

  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
