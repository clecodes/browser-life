import { DAY } from "../tidepool/water.ts";
import {
  bioscape,
  createEraDuelRunner,
  PRESET_META,
  type ApertureMode,
  type BioscapeCohortSnapshot,
  type BioscapePreset,
  type ClimatePulse,
  type EraDuelResult,
  type MutationRegime,
} from "./model.ts";
import {
  bioscapeRenderer,
  renderFoodWeb,
  renderSparklines,
  renderSpecimenPortrait,
  type BioscapeLens,
} from "./scene.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const stage = $<HTMLCanvasElement>("stage");
const studioEl = document.querySelector(".studio") as HTMLElement;
const presetSel = $<HTMLSelectElement>("preset");
const toastEl = $<HTMLOutputElement>("toast");
const specCard = $<HTMLElement>("specimen-card");
const specPortrait = $<HTMLCanvasElement>("spec-portrait");
const labDrawer = $<HTMLElement>("lab-drawer");
const sparkCanvas = $<HTMLCanvasElement>("sparklines");
const webCanvas = $<HTMLCanvasElement>("foodweb");
const duelModal = $<HTMLDialogElement>("duel-modal");

type ToolMode = "inspect" | "upwell" | "eddy";

const params = new URLSearchParams(location.search);
let seed = Number(params.get("seed") ?? 4041) || 4041;
let preset: BioscapePreset = (params.get("preset") as BioscapePreset) || "redox_reef";
if (!(preset in PRESET_META)) preset = "redox_reef";
const initialSkip = Number(params.get("skip") ?? 0) || 0;
presetSel.value = preset;

let world = bioscape(seed, { preset });
let eraASnapshot: BioscapeCohortSnapshot = world.snapshotCohort("Day 0.0 Founders");

if (initialSkip > 0) {
  for (let i = 0; i < initialSkip; i++) world.step();
}

const renderer = bioscapeRenderer(stage);
let paused = false;
let speed = 1; // ticks per animation frame
let cameraBasin = -1; // -1 = all 3 basins
let tool: ToolMode = "inspect";
let lens: BioscapeLens = "natural";
let selectedBodyId: number | null = null;
let warpRemaining = 0;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let lastFrameTime = performance.now();
let uiTick = 0;

function showToast(msg: string, ms = 2600) {
  clearTimeout(toastTimer);
  toastEl.textContent = msg;
  toastEl.hidden = false;
  if (ms > 0) {
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, ms);
  }
}

function syncRuleControls() {
  const syncSeg = (containerId: string, activeVal: string) => {
    document.querySelectorAll(`#${containerId} button`).forEach((btn) => {
      btn.classList.toggle("active", (btn as HTMLElement).dataset.val === activeVal);
    });
  };
  syncSeg("ctrl-aperture", world.apertureMode);
  syncSeg("ctrl-climate", world.climatePulse);
  syncSeg("ctrl-mutation", world.mutationRegime);
  $("preset-blurb").textContent = `${PRESET_META[preset].blurb} (Seed #${seed})`;
}

function rebuildWorld(newSeed: number, newPreset: BioscapePreset) {
  seed = newSeed;
  preset = newPreset;
  presetSel.value = preset;
  world = bioscape(seed, { preset });
  eraASnapshot = world.snapshotCohort("Day 0.0 Founders");
  selectedBodyId = null;
  specCard.hidden = true;
  warpRemaining = 0;
  syncRuleControls();
  updateDuelLabels();
  showToast(`${PRESET_META[preset].label} · Seed #${seed}`);
}

function setTool(next: ToolMode) {
  tool = next;
  document.querySelectorAll(".dock-btn.tool").forEach((b) => {
    b.classList.toggle("active", (b as HTMLElement).dataset.tool === next);
  });
  stage.style.cursor = next === "inspect" ? "pointer" : "crosshair";
  if (next === "upwell") showToast("Click or drag in water to lift conserved nutrients & feed from the reef bed.");
  else if (next === "eddy") showToast("Click anywhere to spawn a swirling hydrodynamic eddy.");
}

function setLens(next: BioscapeLens) {
  lens = next;
  document.querySelectorAll(".dock-btn.lens").forEach((b) => {
    b.classList.toggle("active", (b as HTMLElement).dataset.lens === next);
  });
  const names: Record<BioscapeLens, string> = {
    natural: "Natural Reef view (emergent body trees & calcifying limestone canyons)",
    redox: "Dissolved O₂ / Redox X-Ray (Cyan = Oxic shallows, Violet = Anoxic caves & catalysts)",
    chem: "Stoichiometric C0..C3 Chemistry X-Ray (Emerald=C0, Cyan=C1, Amber=C2, Violet=C3)",
    venom: "8-Bit Venom Lock & Key X-Ray (ring hue = toxinKey, arc = detoxLoad)",
    plumes: "Bilateral Chemotaxis Whiskers & Food Plumes X-Ray",
    lineages: "Founder Lineage Hues & Stolon Colony Halos",
  };
  showToast(names[next], 2400);
}

function setCameraBasin(b: number) {
  cameraBasin = b;
  document.querySelectorAll(".camera-pills .pill").forEach((el) => {
    el.classList.toggle("active", Number((el as HTMLElement).dataset.basin) === b);
  });
}

function togglePause(force?: boolean) {
  paused = force !== undefined ? force : !paused;
  $("btn-play").textContent = paused ? "▶ Play" : "⏸ Pause";
}

function updateSpecimenCard(tSec: number) {
  if (selectedBodyId === null) {
    specCard.hidden = true;
    return;
  }
  const d = world.getDetailedBody(selectedBodyId);
  if (!d) {
    selectedBodyId = null;
    specCard.hidden = true;
    showToast("Followed organism died and returned its matter to the reef.", 2200);
    return;
  }
  specCard.hidden = false;
  $("spec-guild-tag").textContent = d.guildName;
  $("spec-title").textContent = `Specimen #${d.id}`;
  const bName = world.basins[d.basin]?.profile.name ?? "Reef";
  const colLabel = d.compSize >= 2 ? `Colony of ${d.compSize}` : "Solitary";
  $("spec-sub").textContent = `${bName} · Gen ${d.generation} · ${colLabel}${d.migrated ? " · Migrant" : ""}`;

  $("spec-mass").textContent = `${d.mass} / ${d.divMass}`;
  $("spec-mass-bar").style.width = `${Math.min(100, (d.mass / Math.max(1, d.divMass)) * 100).toFixed(1)}%`;
  $("spec-energy").textContent = `${Math.round(d.energy)} / ${Math.round(d.maxEnergy)}`;
  $("spec-energy-bar").style.width = `${Math.min(100, (d.energy / Math.max(1, d.maxEnergy)) * 100).toFixed(1)}%`;
  $("spec-gut").textContent = `${d.gutLen} / ${d.gutCap}`;
  $("spec-gut-bar").style.width = `${Math.min(100, (d.gutLen / Math.max(1, d.gutCap)) * 100).toFixed(1)}%`;
  $("spec-mini-stats").textContent = `Meals ${d.meals} · Offspring ${d.offspring} · Trophic ${d.tp.toFixed(2)}`;

  // 7-role developmental body-tree bar
  const gm = d.geom;
  $("spec-mods").textContent = `${gm.activeModules}/${gm.totalModules} modules`;
  $("spec-calc").textContent = `${Math.round(gm.calcifyShare * 100)}% reef rock`;
  const segs: Array<[number, string, string]> = [
    [gm.photoShare, "#38d989", `Photo ${Math.round(gm.photoShare * 100)}%`],
    [gm.jawShare, "#f26457", `Jaw ${Math.round(gm.jawShare * 100)}%`],
    [gm.finShare, "#f0ad4e", `Fin ${Math.round(gm.finShare * 100)}%`],
    [gm.armorShare, "#9cc5cf", `Armor ${Math.round(gm.armorShare * 100)}%`],
    [gm.catalystShare, "#b975ff", `Anoxic Catalyst ${Math.round(gm.catalystShare * 100)}%`],
    [gm.gutShare, "#6cc5e8", `Gut ${Math.round(gm.gutShare * 100)}%`],
    [gm.venomShare, "#f056c8", `Venom Spine ${Math.round(gm.venomShare * 100)}%`],
  ];
  $("spec-organ-bar").innerHTML = segs
    .filter(([v]) => v > 0.001)
    .map(
      ([val, col, title]) =>
        `<div class="organ-seg" style="width:${(val * 100).toFixed(1)}%;background:${col}" title="${title}"></div>`,
    )
    .join("");

  // 8-bit Toxin / Detox interactive bit strips
  $("spec-tox-load").textContent = `${d.activeTox}/${d.toxinLoad}`;
  $("spec-det-load").textContent = `${d.activeDet}/${d.detoxLoad}`;
  const renderBits = (containerId: string, val: number, cls: string, kind: "tox" | "det") => {
    const el = $(containerId);
    if (el.dataset.lastVal === `${d.id}:${d.basin}:${val}`) return;
    el.dataset.lastVal = `${d.id}:${d.basin}:${val}`;
    el.innerHTML = "";
    for (let bit = 7; bit >= 0; bit--) {
      const on = ((val >>> bit) & 1) === 1;
      const b = document.createElement("button");
      b.className = `bit-led${on ? " " + cls : ""}`;
      b.textContent = on ? "1" : "0";
      b.title = `Click to flip bit ${bit}`;
      b.onclick = () => {
        if (kind === "tox") world.spliceOrganism(d.basin, d.id, { flipToxinBit: bit });
        else world.spliceOrganism(d.basin, d.id, { flipDetoxBit: bit });
        el.dataset.lastVal = "";
        updateSpecimenCard(tSec);
      };
      el.appendChild(b);
    }
  };
  renderBits("spec-tox-bits", d.toxinKey, "on-tox", "tox");
  renderBits("spec-det-bits", d.detoxKey, "on-det", "det");

  $("spec-enzyme").textContent = `${d.enzymeLabel} · O₂ ${Math.round(d.localO2)}`;
  $("spec-stick").textContent = `${d.stickProb}/15 (max ${d.maxChain})`;

  renderSpecimenPortrait(specPortrait, d, tSec);
}

function updateTelemetryAndLab() {
  const m = world.metrics();
  $("st-day").textContent = `Day ${m.day.toFixed(1)}`;
  $("st-pop").textContent = String(m.totalPop);
  $("st-gen").textContent = String(m.maxGeneration);
  $("st-reef").textContent = String(m.reefTotal);
  $("st-forms").textContent = String(m.morphFamilies);

  const auditBtn = $("audit-badge");
  auditBtn.textContent = m.matterResidual === 0 ? `Δ0 ✓` : `Δ${m.matterResidual} !`;
  auditBtn.title = `Total conserved integer matter: ${m.totalMatter.toLocaleString()} (residual ${m.matterResidual})`;

  if (!labDrawer.hidden) {
    renderSparklines(sparkCanvas, world.history);
    renderFoodWeb(webCanvas, m.foodWebNodes, m.foodWebEdges);
    $("lab-modularity").textContent = `Q = ${m.modularityQ.toFixed(3)} (null ${m.modularityQNull.toFixed(3)})`;

    const cTot = Math.max(1, m.chemTotals[0] + m.chemTotals[1] + m.chemTotals[2] + m.chemTotals[3]);
    const cCols = ["#38e894", "#48ceff", "#ffc456", "#c678ff"];
    const cNames = ["C0", "C1", "C2", "C3"];
    $("chem-bar").innerHTML = m.chemTotals
      .map((v, idx) => `<div style="width:${((v / cTot) * 100).toFixed(1)}%;background:${cCols[idx]}"></div>`)
      .join("");
    $("chem-legend").innerHTML = m.chemTotals
      .map((v, idx) => `<span><i class="dot" style="background:${cCols[idx]}"></i>${cNames[idx]} ${v}</span>`)
      .join("");

    $("lab-counters").innerHTML = [
      ["Reef Rock / Calcified", `${m.reefTotal} (+${m.totalCalcified})`],
      ["Anoxic Guild / Mean O₂", `${Math.round(m.anoxicShare * 100)}% / ${Math.round(m.meanO2)}`],
      ["Modules / Families", `${m.meanModules.toFixed(1)} / ${m.morphFamilies}`],
      ["Engulfs / Nips", `${m.totalEngulfs} / ${m.totalNips}`],
      ["Venom Rejects", String(m.totalRejects)],
      ["Catalysis / Migrants", `${m.totalReactions.toLocaleString()} / ${m.totalMigrations}`],
    ]
      .map(([k, v]) => `<div class="stat-cell"><span>${k}</span><strong>${v}</strong></div>`)
      .join("");
  }
}

function updateDuelLabels() {
  $("duel-a-label").textContent = eraASnapshot.label;
  $("duel-a-meta").textContent = `${eraASnapshot.samples.length} bodies · mean mass ${eraASnapshot.meanMass.toFixed(1)} · gen ${eraASnapshot.meanGen.toFixed(1)}`;
  const m = world.metrics();
  $("duel-b-label").textContent = `Day ${m.day.toFixed(1)} Reef`;
  $("duel-b-meta").textContent = `${m.totalPop} alive · mean mass ${m.meanMass.toFixed(1)} · max gen ${m.maxGeneration}`;
}

function renderDuelResult(res: EraDuelResult) {
  $("duel-results").hidden = false;
  const pctA = res.shareA * 100;
  const pctB = 100 - pctA;
  $("tug-a").style.width = `${pctA.toFixed(1)}%`;
  $("tug-b").style.width = `${pctB.toFixed(1)}%`;
  const winner =
    pctB > 53
      ? `🏆 ${res.labelB} dominates (${pctB.toFixed(1)}% vs ${pctA.toFixed(1)}%) — Evolutionary gain confirmed!`
      : pctA > 53
        ? `🏆 ${res.labelA} wins (${pctA.toFixed(1)}% vs ${pctB.toFixed(1)}%)`
        : `⚖️ Even match (${pctA.toFixed(1)}% vs ${pctB.toFixed(1)}%)`;
  $("duel-verdict").textContent = winner;
  $("duel-sym").textContent = `Paired slot-swap symmetry: Half 1 = ${(res.shareSwap1 * 100).toFixed(1)}% · Half 2 = ${(res.shareSwap2 * 100).toFixed(1)}% · Final biomass ${res.massA} vs ${res.massB}`;

  // Draw biomass share trajectory chart
  const cChart = $<HTMLCanvasElement>("duel-chart").getContext("2d")!;
  const cw = 280,
    ch = 130;
  cChart.clearRect(0, 0, cw, ch);
  cChart.fillStyle = "#041826";
  cChart.fillRect(0, 0, cw, ch);
  // 50% line
  cChart.strokeStyle = "rgba(255,255,255,0.22)";
  cChart.setLineDash([4, 4]);
  cChart.beginPath();
  cChart.moveTo(0, ch * 0.5);
  cChart.lineTo(cw, ch * 0.5);
  cChart.stroke();
  cChart.setLineDash([]);
  if (res.timeline.length > 1) {
    // Cohort B share curve (coral)
    cChart.strokeStyle = "#ff8266";
    cChart.lineWidth = 2.4;
    cChart.beginPath();
    res.timeline.forEach((pt, i) => {
      const x = 10 + (i / (res.timeline.length - 1)) * (cw - 20);
      const y = ch - 12 - (1 - pt.shareA) * (ch - 24);
      if (i === 0) cChart.moveTo(x, y);
      else cChart.lineTo(x, y);
    });
    cChart.stroke();
    // Cohort A share curve (cyan)
    cChart.strokeStyle = "#56f0d2";
    cChart.lineWidth = 2.2;
    cChart.beginPath();
    res.timeline.forEach((pt, i) => {
      const x = 10 + (i / (res.timeline.length - 1)) * (cw - 20);
      const y = ch - 12 - pt.shareA * (ch - 24);
      if (i === 0) cChart.moveTo(x, y);
      else cChart.lineTo(x, y);
    });
    cChart.stroke();
  }

  // Draw final duel arena scatter
  const cArena = $<HTMLCanvasElement>("duel-arena").getContext("2d")!;
  cArena.clearRect(0, 0, cw, ch);
  const grad = cArena.createLinearGradient(0, 0, 0, ch);
  grad.addColorStop(0, "#0b3f5e");
  grad.addColorStop(1, "#041626");
  cArena.fillStyle = grad;
  cArena.fillRect(0, 0, cw, ch);
  for (const b of res.finalFrame) {
    const x = 10 + b.x * (cw - 20);
    const y = ch - 10 - b.y * (ch - 20);
    const r = Math.max(2.6, b.r * 0.045);
    cArena.fillStyle = b.cohort === 1 ? "#5cf2c7" : "#ff7b63";
    cArena.beginPath();
    cArena.arc(x, y, r, 0, Math.PI * 2);
    cArena.fill();
  }
}

// ==================== WIRE EVENTS ====================

window.addEventListener("resize", () => renderer.resize());

presetSel.addEventListener("change", () => rebuildWorld(seed, presetSel.value as BioscapePreset));

document.querySelectorAll(".camera-pills .pill").forEach((el) => {
  el.addEventListener("click", () => setCameraBasin(Number((el as HTMLElement).dataset.basin)));
});

$("audit-badge").addEventListener("click", () => {
  world.check();
  showToast(`Conservation verified ✓ Exact integer matter = ${world.totalMatter.toLocaleString()} (Δ0)`, 2800);
});

$("btn-play").addEventListener("click", () => togglePause());

$("btn-speed").addEventListener("click", () => {
  speed = speed === 1 ? 2 : speed === 2 ? 6 : speed === 6 ? 16 : 1;
  $("btn-speed").textContent = `${speed}×`;
});

$("btn-warp").addEventListener("click", () => {
  warpRemaining += 5 * DAY;
  togglePause(false);
  showToast(`Warping +5 days (${warpRemaining.toLocaleString()} ticks)...`, 2000);
});

document.querySelectorAll(".dock-btn.tool").forEach((el) => {
  el.addEventListener("click", () => setTool((el as HTMLElement).dataset.tool as ToolMode));
});

document.querySelectorAll(".dock-btn.lens").forEach((el) => {
  el.addEventListener("click", () => setLens((el as HTMLElement).dataset.lens as BioscapeLens));
});

$("btn-lab").addEventListener("click", () => {
  labDrawer.hidden = !labDrawer.hidden;
  $("btn-lab").classList.toggle("active", !labDrawer.hidden);
  if (!labDrawer.hidden) updateTelemetryAndLab();
});
$("lab-close").addEventListener("click", () => {
  labDrawer.hidden = true;
  $("btn-lab").classList.remove("active");
});

document.querySelectorAll(".dtab").forEach((btn) => {
  btn.addEventListener("click", () => {
    const tab = (btn as HTMLElement).dataset.tab!;
    document.querySelectorAll(".dtab").forEach((b) => b.classList.toggle("active", b === btn));
    document.querySelectorAll(".dtab-panel").forEach((p) => {
      (p as HTMLElement).hidden = (p as HTMLElement).dataset.panel !== tab;
    });
  });
});

// World Rules segmented controls
document.querySelectorAll("#ctrl-aperture button").forEach((b) => {
  b.addEventListener("click", () => {
    const v = (b as HTMLElement).dataset.val as ApertureMode;
    world.setApertureMode(v);
    syncRuleControls();
    showToast(v === "sealed" ? "Migration gates SEALED — basins evolve in isolation." : `Migration gates set to ${v.toUpperCase()}.`);
  });
});
document.querySelectorAll("#ctrl-climate button").forEach((b) => {
  b.addEventListener("click", () => {
    const v = (b as HTMLElement).dataset.val as ClimatePulse;
    world.setClimatePulse(v);
    syncRuleControls();
    showToast(
      v === "volcanic"
        ? "Volcanic dimming pulse active (35% irradiance)!"
        : v === "bloom"
          ? "Solar bloom active (145% irradiance)!"
          : "Solar irradiance returned to normal.",
    );
  });
});
document.querySelectorAll("#ctrl-mutation button").forEach((b) => {
  b.addEventListener("click", () => {
    const v = (b as HTMLElement).dataset.val as MutationRegime;
    world.setMutationRegime(v);
    syncRuleControls();
    showToast(`Mutation regime: ${v.toUpperCase()}`);
  });
});

$("btn-reseed").addEventListener("click", () => rebuildWorld(seed + 1, preset));
$("btn-reset").addEventListener("click", () => rebuildWorld(seed, preset));

// Specimen Inspector actions
$("spec-close").addEventListener("click", () => {
  selectedBodyId = null;
  specCard.hidden = true;
});

document.querySelectorAll(".splice-btn[data-splice]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (selectedBodyId === null) return;
    const d = world.getDetailedBody(selectedBodyId);
    if (!d) return;
    const kind = (btn as HTMLElement).dataset.splice!;
    if (kind === "sym") {
      world.spliceOrganism(d.basin, d.id, { cycleSymmetry: true });
      showToast(`Mutated #${d.id} symmetry family!`);
    } else if (kind === "armor") {
      world.spliceOrganism(d.basin, d.id, { addModuleRole: "armor" });
      showToast(`Spliced #${d.id}: added calcifying limestone armor plates!`);
    } else if (kind === "anoxic") {
      world.spliceOrganism(d.basin, d.id, { addModuleRole: "catalyst", rxRateDelta: +1 });
      showToast(`Spliced #${d.id}: added anoxic chemosynthetic organ bulb!`);
    } else if (kind === "giant") {
      world.spliceOrganism(d.basin, d.id, { divMassDelta: +8, addModuleRole: "jaw" });
      showToast(`Spliced #${d.id}: larger division size & pincer module!`);
    } else if (kind === "venom") {
      world.spliceOrganism(d.basin, d.id, { toxinLoadDelta: +2, detoxLoadDelta: +1, addModuleRole: "venom" });
      showToast(`Spliced #${d.id}: added venom spine & boosted loads!`);
    }
    updateSpecimenCard(world.t / 12);
  });
});

$("spec-clone").addEventListener("click", () => {
  if (selectedBodyId === null) return;
  const d = world.getDetailedBody(selectedBodyId);
  if (!d) return;
  const cid = world.cloneOrganism(d.basin, d.id);
  if (cid !== null) showToast(`Cloned #${d.id} → #${cid} using ${d.mass} conserved local matter units!`);
  else showToast("Insufficient conserved local sediment/C0 or basin at population cap.", 2400);
});

// Era Duel modal
$("btn-duel").addEventListener("click", () => {
  updateDuelLabels();
  duelModal.showModal();
});
let activeDuelCancel = false;
$("duel-close").addEventListener("click", () => {
  activeDuelCancel = true;
  duelModal.close();
});
$("duel-save-a").addEventListener("click", () => {
  const m = world.metrics();
  eraASnapshot = world.snapshotCohort(`Day ${m.day.toFixed(1)} Snapshot`);
  updateDuelLabels();
  showToast(`Saved ${eraASnapshot.label} as Cohort A!`);
});
$("duel-fight").addEventListener("click", () => {
  const btn = $("duel-fight") as HTMLButtonElement;
  btn.disabled = true;
  activeDuelCancel = false;
  const snapB = world.snapshotCohort(`Day ${world.metrics().day.toFixed(1)} Reef`);
  const runner = createEraDuelRunner(seed + 777 + world.t, eraASnapshot, snapB, 2 * DAY);
  const pump = () => {
    if (activeDuelCancel) {
      btn.disabled = false;
      btn.textContent = "⚔️ Run Paired Duel";
      return;
    }
    const step = runner.stepChunk(48);
    if (!step.done) {
      btn.textContent = `Running Duel ${Math.round(step.progress * 100)}%...`;
      requestAnimationFrame(pump);
    } else {
      if (step.result) renderDuelResult(step.result);
      btn.disabled = false;
      btn.textContent = "⚔️ Run Paired Duel";
    }
  };
  requestAnimationFrame(pump);
});

// Zen mode (includes touch-friendly restore button!)
function setZen(on: boolean) {
  studioEl.classList.toggle("zen", on);
  $("zen-exit").hidden = !on;
  if (on) showToast("Zen mode — tap Exit Zen or press H to restore controls", 1800);
}
$("btn-zen").addEventListener("click", () => setZen(!studioEl.classList.contains("zen")));
$("zen-exit").addEventListener("click", () => setZen(false));

// Canvas pointer interaction
let pointerDown = false;
let lastPaintMs = 0;

function interactAt(clientX: number, clientY: number, isDrag: boolean) {
  const rect = stage.getBoundingClientRect();
  const sx = clientX - rect.left;
  const sy = clientY - rect.top;
  if (tool === "inspect") {
    if (isDrag) return;
    const hit = renderer.pick(sx, sy);
    if (hit) {
      selectedBodyId = hit.bodyId;
      updateSpecimenCard(world.t / 12);
    } else {
      selectedBodyId = null;
      specCard.hidden = true;
    }
  } else if (tool === "upwell") {
    const now = performance.now();
    if (isDrag && now - lastPaintMs < 95) return;
    lastPaintMs = now;
    const pt = renderer.screenToWater(sx, sy, world.numBasins, cameraBasin);
    const lifted = world.stirUpwelling(pt.basin, pt.x, pt.y, pt.z);
    if (!isDrag) showToast(lifted > 0 ? `Lifted ${lifted} conserved units into the plume!` : "Bed sediment depleted in this column.", 1800);
  } else if (tool === "eddy") {
    if (isDrag) return;
    const pt = renderer.screenToWater(sx, sy, world.numBasins, cameraBasin);
    world.triggerEddy(pt.basin, pt.x, pt.y, pt.z, 26);
    showToast("Swirling eddy injected!", 1400);
  }
}

stage.addEventListener("pointerdown", (e) => {
  pointerDown = true;
  interactAt(e.clientX, e.clientY, false);
});
stage.addEventListener("pointermove", (e) => {
  if (pointerDown) interactAt(e.clientX, e.clientY, true);
});
window.addEventListener("pointerup", () => {
  pointerDown = false;
});
stage.addEventListener("dblclick", (e) => {
  if (tool !== "inspect") return;
  const rect = stage.getBoundingClientRect();
  const pt = renderer.screenToWater(e.clientX - rect.left, e.clientY - rect.top, world.numBasins, cameraBasin);
  setCameraBasin(cameraBasin === pt.basin ? -1 : pt.basin);
});

// Keyboard shortcuts
window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  const k = e.key.toLowerCase();
  if (e.code === "Space") { e.preventDefault(); togglePause(); }
  else if (k === "1") setLens("natural");
  else if (k === "2") setLens("redox");
  else if (k === "3") setLens("chem");
  else if (k === "4") setLens("venom");
  else if (k === "5") setLens("plumes");
  else if (k === "6") setLens("lineages");
  else if (k === "i") setTool("inspect");
  else if (k === "u") setTool("upwell");
  else if (k === "e") setTool("eddy");
  else if (k === "l") $("btn-lab").click();
  else if (k === "d") $("btn-duel").click();
  else if (k === "h") setZen(!studioEl.classList.contains("zen"));
  else if (e.key === "Escape") {
    if (duelModal.open) { activeDuelCancel = true; duelModal.close(); }
    else if (selectedBodyId !== null) { selectedBodyId = null; specCard.hidden = true; }
    else if (studioEl.classList.contains("zen")) setZen(false);
  }
});

syncRuleControls();
updateDuelLabels();

// Main 60fps animation loop
function loop(now: number) {
  const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
  lastFrameTime = now;

  const frameStart = performance.now();
  if (!paused && warpRemaining > 0) {
    const chunk = Math.min(warpRemaining, 60);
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
      showToast(`Arrived at Day ${world.metrics().day.toFixed(1)} · Conservation Δ0 ✓`, 2400);
    }
  } else if (!paused) {
    for (let i = 0; i < speed; i++) {
      world.step();
      if (i > 0 && performance.now() - frameStart > 14) break;
    }
  }

  renderer.render(world, {
    cameraBasin,
    selectedBodyId,
    lens,
    frac: 0,
    dt,
  });

  uiTick++;
  if (uiTick % 6 === 0) {
    updateTelemetryAndLab();
    if (selectedBodyId !== null) updateSpecimenCard(world.t / 12);
  }

  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
