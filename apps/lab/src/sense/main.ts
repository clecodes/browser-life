import { DAY, H, cell } from "../tidepool/water";
import { evalController, sense, type SenseBody, type SenseMode } from "./model";
import { senseAquarium, type Resident } from "./scene";
import { drawMorphOrganism } from "../morph/anatomy";
import type { MorphBody } from "../morph/model";

const $ = (id: string) => document.getElementById(id)!;
const glass = $("glass") as HTMLCanvasElement;
const view = senseAquarium(glass);

const params = new URLSearchParams(globalThis.location.search);
let currentSeed = Math.max(1, Number(params.get("seed")) || 301);
let currentMode: SenseMode = (params.get("mode") as SenseMode) || "evolve";
const initSkip = Math.max(0, Number(params.get("skip")) || 0);

let g = sense(currentSeed, { mode: currentMode });
if (initSkip > 0) {
  for (let i = 0; i < initSkip; i++) g.step();
  g.check();
}

let following: Resident | undefined;
let feeding = false;
let paused = false;
let rate = 1;
let frame = 0;
let last = 0;
let acc = 0;
let timeout: ReturnType<typeof globalThis.setTimeout> | undefined;

function describe(m: Resident) {
  $("focus").classList.toggle("bottom-dweller", m.y < H * 0.3);
  if ("genome" in m) {
    const gn = m.genome;
    const pL = evalController(gn.weights, [0.8, 0, 0, 0, 0, 0], 0, 0, 0, 0, g.mode).yawCmd;
    const pR = evalController(gn.weights, [-0.8, 0, 0, 0, 0, 0], 0, 0, 0, 0, g.mode).yawCmd;
    const pUp = evalController(gn.weights, [0, 0, 0, 0, 0.8, 0], 0, 0, 0, 0, g.mode).pitchCmd;
    const pDn = evalController(gn.weights, [0, 0, 0, 0, -0.8, 0], 0, 0, 0, 0, g.mode).pitchCmd;
    const chemoGain = ((pL - pR) * 0.5).toFixed(2);
    const lightGain = ((pUp - pDn) * 0.5).toFixed(2);
    const role =
      Math.abs(pL - pR) > 0.35
        ? "Chemotactic tracker"
        : Math.abs(pUp - pDn) > 0.35
          ? "Phototactic navigator"
          : "Local cruiser";
    $("layer").textContent = `Gen ${m.generation} · TP ${m.tp.toFixed(2)} · Meals ${m.meals}`;
    $("who").textContent = role;
    $("behavior").textContent = `Whiskers ${gn.whiskerLen} (${gn.whiskerLen * 128}u) · Eye ${gn.eyeSize} · Wake ${gn.wakeSense} · Mem (${m.h1},${m.h2})`;
    $("flow").textContent = `ChemoGain ${chemoGain} · LightGain ${lightGain} · Mass ${m.mass} · E=${Math.round(m.energy)}`;
  } else {
    $("layer").textContent = `Producer · Site ${m.id}`;
    $("who").textContent = "Ribbon garden";
    $("behavior").textContent = "Emits local chemical plume & competes for photons/nutrients.";
    $("flow").textContent = `${g.field.light[cell(m)] === 0 ? "Dark" : "In light"} · ${m.mass} / ${m.capacity} stored`;
  }
}

function openGuide(on: boolean) {
  $("notes").hidden = !on;
  $("guide").setAttribute("aria-expanded", String(on));
  if (on) {
    follow(undefined);
    feed(false);
    refreshGuide();
  }
}
function follow(m?: Resident) {
  following = m;
  $("focus").hidden = !m;
  if (m) {
    openGuide(false);
    feed(false);
    describe(m);
  }
}
function message(s: string, ms = 0) {
  clearTimeout(timeout);
  $("cue").textContent = s;
  $("cue").hidden = !s;
  if (ms) timeout = globalThis.setTimeout(() => message(""), ms);
}
function feed(on: boolean) {
  if (!on && !feeding) return;
  feeding = on;
  $("feed").setAttribute("aria-pressed", String(on));
  if (on) {
    openGuide(false);
    follow(undefined);
  }
  glass.style.cursor = on ? "crosshair" : "pointer";
  message(on ? "Tap the water to release a scented detritus plume." : "");
}
function pause(on: boolean) {
  paused = on;
  $("play").innerHTML =
    '<svg viewBox="0 0 24 24" style="fill:currentColor;stroke:none">' +
    (on ? '<path d="M6 3L21 12L6 21Z"/>' : '<path d="M6 4h4v16H6ZM14 4h4v16h-4Z"/>') +
    "</svg>";
}

function refreshGuide() {
  const container = $("residents");
  container.innerHTML = "";
  if (g.bodies.length === 0) {
    container.textContent = "No living organisms remain.";
    return;
  }
  const chemoScore = (b: SenseBody) =>
    Math.abs(
      evalController(b.genome.weights, [0.8, 0, 0, 0, 0, 0], 0, 0, 0, 0, g.mode).yawCmd -
        evalController(b.genome.weights, [-0.8, 0, 0, 0, 0, 0], 0, 0, 0, 0, g.mode).yawCmd,
    );
  const byChemo = [...g.bodies].sort((a, b) => chemoScore(b) - chemoScore(a))[0];
  const byWhisker = [...g.bodies].sort((a, b) => b.genome.whiskerLen - a.genome.whiskerLen)[0];
  const byEye = [...g.bodies].sort((a, b) => b.genome.eyeSize - a.genome.eyeSize)[0];
  const byMeals = [...g.bodies].sort((a, b) => b.meals - a.meals)[0];

  const seen = new Set<number>();
  for (const [label, body] of [
    ["Strongest chemotaxis response", byChemo],
    ["Longest chemical whiskers", byWhisker],
    ["Largest eyespot", byEye],
    ["Top local forager", byMeals],
  ] as const) {
    if (!body || seen.has(body.id)) continue;
    seen.add(body.id);
    const gn = body.genome;
    const btn = document.createElement("button");
    const can = document.createElement("canvas");
    can.width = 160;
    can.height = 112;
    const ctx = can.getContext("2d")!;
    ctx.translate(80, 56);
    ctx.scale(0.85, 0.85);
    const mb: MorphBody = { ...body, physGeom: body.geom };
    drawMorphOrganism(ctx, mb, 0, 0);
    btn.innerHTML = `<span><b>${label}</b><small>W:${gn.whiskerLen} E:${gn.eyeSize} K:${gn.wakeSense} meals:${body.meals}</small></span>`;
    btn.prepend(can);
    btn.onclick = () => follow(body);
    container.append(btn);
  }
}

function resetWorld(mode: SenseMode, seed: number) {
  currentMode = mode;
  currentSeed = seed;
  g = sense(currentSeed, { mode: currentMode });
  follow(undefined);
  feed(false);
  view.reset();
  acc = 0;
  ($("mode-select") as HTMLSelectElement).value = currentMode;
  refreshGuide();
  message(`Started ${currentMode} mode (seed ${currentSeed})`, 1600);
}

function tick(now: number) {
  const dt = last ? Math.min(0.12, (now - last) / 1000) : 0;
  last = now;
  if (!paused) {
    try {
      acc += dt * 12 * rate;
      const stepsCap = rate >= 16 ? 24 : 8;
      for (let i = 0; acc >= 1 && i < stepsCap; i++, acc--) g.step();
      if (acc >= 1) acc = 0;
    } catch (e) {
      pause(true);
      message(String(e));
    }
  }
  if (following && "genome" in following && !g.bodies.includes(following)) {
    follow(undefined);
    message("That organism died; its matter returned to the tank.", 2400);
  }
  view.render(g, following, paused ? 0 : acc, dt);
  if (frame++ % 18 === 0) {
    const s = g.sky();
    const day = Math.floor(g.t / DAY) + 1;
    const avgW = g.bodies.length
      ? (g.bodies.reduce((a, b) => a + b.genome.whiskerLen, 0) / g.bodies.length).toFixed(1)
      : "0";
    $("day").textContent =
      `Day ${day} · ${s.season} · ${g.bodies.length} living · avg whiskers ${avgW} · ${g.mode}`;
    if (following) describe(following);
    if (!$("notes").hidden) {
      const flora = g.sites.reduce((a, b) => a + b.mass, 0);
      const living = g.bodies.reduce((a, b) => a + b.mass + b.gut.length, 0);
      $("budget").textContent =
        `${g.matter()} matter exact · ${g.nutrientTotal()} N · ${g.sedimentTotal()} sed · ${flora} flora · ${living} bodies · ${g.totalMeals} contact meals · gen ${g.maxGeneration}`;
    }
  }
  globalThis.requestAnimationFrame(tick);
}

let pointerDown: { id: number; x: number; y: number; dragged: boolean } | undefined;
glass.addEventListener("pointerdown", (e) => {
  if (e.button) return;
  glass.setPointerCapture(e.pointerId);
  pointerDown = { id: e.pointerId, x: e.clientX, y: e.clientY, dragged: false };
});
glass.addEventListener("pointermove", (e) => {
  if (!pointerDown || e.pointerId !== pointerDown.id) return;
  const dx = e.clientX - pointerDown.x;
  if (pointerDown.dragged || Math.abs(dx) > 6) {
    pointerDown.dragged = true;
    pointerDown.x = e.clientX;
    if (!following) view.drag(dx);
  }
});
glass.addEventListener("pointerup", (e) => {
  if (!pointerDown || e.pointerId !== pointerDown.id) return;
  const { dragged } = pointerDown;
  pointerDown = undefined;
  if (dragged) return;
  const r = glass.getBoundingClientRect();
  const x = e.clientX - r.left;
  const y = e.clientY - r.top;
  if (feeding) {
    const pt = view.toWater(x, y);
    const n = g.scatter(pt.x, pt.y, pt.z);
    if (n) feed(false);
    message(
      n ? `Released ${n} scented detritus units from the bed.` : "No bed sediment left to lift.",
      2000,
    );
    return;
  }
  follow(view.pick(x, y));
});

$("play").onclick = () => pause(!paused);
$("rate").onclick = () => {
  const speeds = [1, 4, 16, 48];
  rate = speeds[(speeds.indexOf(rate) + 1) % speeds.length];
  $("rate").textContent = `${rate}×`;
  if (paused) pause(false);
};
$("feed").onclick = () => feed(!feeding);
$("overlay").onclick = () => {
  const on = !view.overlay;
  view.setOverlay(on);
  $("overlay").setAttribute("aria-pressed", String(on));
};
$("guide").onclick = () => openGuide(Boolean($("notes").hidden));
$("leave").onclick = () => follow(undefined);
$("reset").onclick = () => resetWorld(currentMode, currentSeed);
$("immersive").onclick = () => {
  const on = document.body.classList.toggle("immersive");
  if (on) {
    openGuide(false);
    follow(undefined);
    feed(false);
  }
};
($("mode-select") as HTMLSelectElement).onchange = (e) => {
  resetWorld((e.target as HTMLSelectElement).value as SenseMode, currentSeed);
};

globalThis.addEventListener("keydown", (ev) => {
  const e = ev as KeyboardEvent;
  if (e.target instanceof HTMLSelectElement) return;
  if (e.key === " ") {
    e.preventDefault();
    pause(!paused);
  } else if (e.key === "Escape") {
    document.body.classList.remove("immersive");
    openGuide(false);
    follow(undefined);
    feed(false);
  } else if (e.key === "h" || e.key === "H") {
    document.body.classList.toggle("immersive");
  }
});

($("mode-select") as HTMLSelectElement).value = currentMode;
globalThis.addEventListener("resize", view.size);
pause(false);
refreshGuide();
globalThis.requestAnimationFrame(tick);
