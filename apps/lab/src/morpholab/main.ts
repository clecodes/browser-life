import {
  CELL_ROLES,
  MORPHO_PRESETS,
  morpholab,
  type MorphoPreset,
} from "./model.ts";
import {
  CLASS_COLORS,
  morphoRenderer,
  renderGenomeGraph,
  renderMorphospace,
  ROLE_COLORS,
  type MorphoLens,
} from "./scene.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const stage = $<HTMLCanvasElement>("stage");
const studioEl = document.querySelector(".studio") as HTMLElement;
const presetSel = $<HTMLSelectElement>("preset");
const toastEl = $<HTMLOutputElement>("toast");
const bodyCard = $<HTMLElement>("body-card");
const genomeCanvas = $<HTMLCanvasElement>("genome-canvas");
const labDrawer = $<HTMLElement>("lab-drawer");
const morphoCanvas = $<HTMLCanvasElement>("morphospace");

type ToolMode = "grab" | "feed" | "sever" | "sculpt";

const params = new URLSearchParams(location.search);
let seed = Number(params.get("seed") ?? 7001) || 7001;
let preset: MorphoPreset = (params.get("preset") as MorphoPreset) || "cambrian";
if (!(preset in MORPHO_PRESETS)) preset = "cambrian";
const initialSkip = Number(params.get("skip") ?? 0) || 0;
presetSel.value = preset;

let world = morpholab(seed, { preset });
if (initialSkip > 0) {
  for (let i = 0; i < initialSkip; i++) world.step();
}

const renderer = morphoRenderer(stage);
let paused = false;
let speed = 1;
let tool: ToolMode = "grab";
let lens: MorphoLens = "reef";
let selectedOrgId: number | null = null;
let grabbed: { orgId: number; nodeId: number; targetX: number; targetY: number } | null = null;
let warpRemaining = 0;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let uiTick = 0;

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

function rebuildWorld(newSeed: number, newPreset: MorphoPreset) {
  seed = newSeed;
  preset = newPreset;
  presetSel.value = preset;
  world = morpholab(seed, { preset });
  selectedOrgId = null;
  grabbed = null;
  bodyCard.hidden = true;
  warpRemaining = 0;
  syncPresetInfo();
  showToast(`${MORPHO_PRESETS[preset].label} · Seed #${seed}`);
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
    redox: "Redox X-Ray: Emerald=C0 nutrients, Amber=anoxic vent fuel, Cyan=O2",
    morphs: "Body-Plan Class X-Ray: Radial, Bilateral, Serpentine, Branching & Sessile",
  };
  showToast(names[next], 2200);
}

function togglePause(force?: boolean) {
  paused = force !== undefined ? force : !paused;
  $("btn-play").textContent = paused ? "▶ Play" : "⏸ Pause";
}

function setZen(on: boolean) {
  studioEl.classList.toggle("zen", on);
  $("zen-exit").hidden = !on;
  if (on) showToast("Zen mode — tap Exit Zen or press H to restore controls", 1600);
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
  $("bc-mini").textContent = `Gut ${org.gut} · Meals ${org.meals} · Offspring ${org.offspring} · Freq ${org.genome.baseFreq.toFixed(2)}`;
  renderGenomeGraph(genomeCanvas, org);
}

function updateTelemetryAndLab() {
  const m = world.metrics();
  $("st-day").textContent = `Day ${m.day.toFixed(1)}`;
  $("st-pop").textContent = String(m.pop);
  $("st-nodes").textContent = String(m.totalNodes);
  $("st-gen").textContent = String(m.maxGeneration);
  $("st-div").textContent = `${m.morphEntropy.toFixed(2)}b`;
  const ab = $("audit-badge");
  ab.textContent = m.matterResidual === 0 ? "Δ0 ✓" : `Δ${m.matterResidual} !`;
  ab.title = `Exact integer matter conserved: ${m.totalMatter.toLocaleString()} (residual ${m.matterResidual})`;

  if (!labDrawer.hidden) {
    $("lab-ent").textContent = `H = ${m.morphEntropy.toFixed(2)} bits`;
    renderMorphospace(morphoCanvas, world.organisms, selectedOrgId);

    const totRoles = Math.max(1, m.totalNodes);
    $("role-bar").innerHTML = CELL_ROLES.map(
      (r) =>
        `<div style="width:${((m.roleCounts[r] / totRoles) * 100).toFixed(1)}%;background:${ROLE_COLORS[r].core}" title="${ROLE_COLORS[r].label}: ${m.roleCounts[r]}"></div>`,
    ).join("");
    $("role-legend").innerHTML = CELL_ROLES.map(
      (r) => `<span><i class="dot" style="background:${ROLE_COLORS[r].core}"></i>${r.slice(0, 4)} ${m.roleCounts[r]}</span>`,
    ).join("");

    $("lab-stats").innerHTML = [
      ["Mean Nodes", m.meanNodes.toFixed(1)],
      ["Mean RFT Speed", m.meanSpeed.toFixed(2)],
      ["Bites / Splits", `${m.totalBites} / ${m.totalSplits}`],
      ["Calcified Rock", `${m.calcifiedRockTotal} units`],
      ["Births / Deaths", `${m.births} / ${m.deaths}`],
      ["Total Matter", m.totalMatter.toLocaleString()],
    ]
      .map(([k, v]) => `<div class="stat-cell"><span>${k}</span><strong>${v}</strong></div>`)
      .join("");
  }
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
  warpRemaining += 1500;
  togglePause(false);
  showToast(`Warping +1,500 ticks...`, 1800);
});

document.querySelectorAll(".dock-btn.tool").forEach((el) => {
  el.addEventListener("click", () => setTool((el as HTMLElement).dataset.tool as ToolMode));
});
document.querySelectorAll(".dock-btn.lens").forEach((el) => {
  el.addEventListener("click", () => setLens((el as HTMLElement).dataset.lens as MorphoLens));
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
    if (hit && hit.linkIndex >= 0) {
      world.severLink(hit.orgId, hit.linkIndex);
      showToast(`✂️ Severed spring bond on Creature #${hit.orgId}!`, 1800);
      updateBodyCard();
    } else {
      showToast("Click directly on a glowing spring bond between two nodes to slice it.", 1800);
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
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  const k = e.key.toLowerCase();
  if (e.code === "Space") { e.preventDefault(); togglePause(); }
  else if (k === "1") setLens("reef");
  else if (k === "2") setLens("forces");
  else if (k === "3") setLens("redox");
  else if (k === "4") setLens("morphs");
  else if (k === "g") setTool("grab");
  else if (k === "f") setTool("feed");
  else if (k === "x") setTool("sever");
  else if (k === "s") setTool("sculpt");
  else if (k === "l") $("btn-lab").click();
  else if (k === "h") setZen(!studioEl.classList.contains("zen"));
  else if (e.key === "Escape") {
    if (selectedOrgId !== null) { selectedOrgId = null; bodyCard.hidden = true; }
    else if (studioEl.classList.contains("zen")) setZen(false);
  }
});

syncPresetInfo();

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
