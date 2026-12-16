import { DAY, H, cell } from "../tidepool/water";
import { strata, type Body, type StrataMode } from "./model";
import { strataAquarium, type Resident } from "./scene";
import { drawOrganism } from "./anatomy";

const $ = (id: string) => document.getElementById(id)!;
const glass = $("glass") as HTMLCanvasElement;
const view = strataAquarium(glass);

const params = new URLSearchParams(globalThis.location.search);
const initSeed = Math.max(1, Number(params.get("seed")) || 1);
const initMode = (params.get("mode") as StrataMode) || "evolve";
const initSkip = Math.max(0, Number(params.get("skip")) || 0);

let currentMode: StrataMode = initMode;
let currentSeed = initSeed;
let g = strata(currentSeed, { mode: currentMode });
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

let handful: { ids: Set<number>; start: number; meals: number } | undefined;

function foodWatch() {
  if (!handful) return;
  const { ids, start } = handful;
  for (const b of g.bodies) {
    if (b.lastMeal === g.t && b.lastFood && ids.has(b.lastFood.id)) {
      handful.meals++;
    }
  }
  const eaten = handful.meals;
  const end = eaten === ids.size || g.t - start >= 140;
  if (g.t - start >= 9 || end) {
    message(`${eaten} of ${ids.size} particles eaten`, end ? 1800 : 0);
  }
  if (end) handful = undefined;
}

function dominantTissue(b: Body) {
  const { filter, jaw, gut, float } = b.genome;
  const entries: Array<[string, number]> = [
    ["Filter-heavy", filter],
    ["Jaw-heavy", jaw],
    ["Gut-heavy", gut],
    ["Buoyant", float],
  ];
  entries.sort((a, b2) => b2[1] - a[1]);
  if (entries[0][1] <= 5) return "Generalist tissue mix";
  return `${entries[0][0]} (${entries[0][1]}/16)`;
}

function describe(m: Resident) {
  $("focus").classList.toggle("bottom-dweller", m.y < H * 0.3);
  if ("genome" in m) {
    const g2 = m.genome;
    $("layer").textContent = `Gen ${m.generation} · ID ${m.id} · Lineage #${m.founderId}`;
    $("who").textContent = dominantTissue(m);
    $("behavior").textContent =
      `Tissue F:${g2.filter} · J:${g2.jaw} · G:${g2.gut} · Fl:${g2.float} | Div mass ${g2.divMass}`;
    const total = m.eatenBloom + m.eatenLeaf + m.eatenDetritus;
    const diet =
      total > 0
        ? `Bloom ${Math.round((100 * m.eatenBloom) / total)}% · Leaf ${Math.round((100 * m.eatenLeaf) / total)}% · Detritus ${Math.round((100 * m.eatenDetritus) / total)}%`
        : "No meals yet";
    $("flow").textContent =
      `Mass ${m.mass} (+${m.gut.length} gut) · Energy ${Math.round(m.energy)} · ${diet}`;
  } else {
    $("layer").textContent = `Producer · Site ${m.id}`;
    $("who").textContent = "Ribbon garden";
    $("behavior").textContent =
      "Draws sediment in sunlight, shades currents, and sheds buoyant bloom motes.";
    $("flow").textContent =
      `${g.field.light[cell(m)] === 0 ? "Dark" : "In light"} · ${m.mass} / ${m.capacity} stored`;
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
  handful = undefined;
  feeding = on;
  $("feed").setAttribute("aria-pressed", String(on));
  if (on) {
    openGuide(false);
    follow(undefined);
  }
  glass.style.cursor = on ? "crosshair" : "pointer";
  message(on ? "Tap the water to lift food from the sand." : "");
}

function pause(on: boolean) {
  paused = on;
  $("play").innerHTML =
    '<svg viewBox="0 0 24 24" style="fill:currentColor;stroke:none">' +
    (on
      ? '<path d="M6 3L21 12L6 21Z"/>'
      : '<path d="M6 4h4v16H6ZM14 4h4v16h-4Z"/>') +
    "</svg>";
  $("play").setAttribute("aria-label", on ? "Play" : "Pause");
  $("play").title = (on ? "Play" : "Pause") + " (Space)";
}

function refreshGuide() {
  const container = $("residents");
  container.innerHTML = "";
  if (g.bodies.length === 0) {
    container.textContent = "No living consumers remain.";
    return;
  }
  // Pick up to 4 representative living individuals across the physical axes (not species!)
  const picks: Array<{ label: string; sub: string; body: Body }> = [];
  const byFilter = [...g.bodies].sort((a, b) => b.genome.filter - a.genome.filter)[0];
  const byJaw = [...g.bodies].sort((a, b) => b.genome.jaw - a.genome.jaw)[0];
  const byGut = [...g.bodies].sort((a, b) => b.genome.gut - a.genome.gut)[0];
  const byFloat = [...g.bodies].sort((a, b) => b.genome.float - a.genome.float)[0];

  const seen = new Set<number>();
  for (const [label, body] of [
    ["Highest filter tissue", byFilter],
    ["Highest jaw tissue", byJaw],
    ["Highest gut tissue", byGut],
    ["Most buoyant tissue", byFloat],
  ] as const) {
    if (!body || seen.has(body.id)) continue;
    seen.add(body.id);
    const { filter, jaw, gut, float } = body.genome;
    picks.push({
      label,
      sub: `Gen ${body.generation} · F:${filter} J:${jaw} G:${gut} Fl:${float} · y=${Math.round((100 * body.y) / H)}%`,
      body,
    });
  }

  for (const item of picks) {
    const b = document.createElement("button");
    const can = document.createElement("canvas");
    can.width = 160;
    can.height = 112;
    const ctx = can.getContext("2d")!;
    ctx.translate(76, 56);
    ctx.scale(0.7, 0.7);
    drawOrganism(ctx, item.body, 0, 0);
    b.innerHTML = `<span><b>${item.label}</b><small>${item.sub}</small></span>`;
    b.prepend(can);
    b.onclick = () => follow(item.body);
    container.append(b);
  }
}

function resetWorld(mode: StrataMode, seed: number) {
  currentMode = mode;
  currentSeed = seed;
  g = strata(currentSeed, { mode: currentMode });
  handful = undefined;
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
      let ran = 0;
      while (acc >= 1 && ran < stepsCap) {
        g.step();
        foodWatch();
        acc--;
        ran++;
        if (g.t % 240 === 0) g.check();
      }
      if (acc > stepsCap) acc = 0;
    } catch (error) {
      pause(true);
      acc = 0;
      message("Tank paused due to invariant error.");
      console.error(error);
    }
  }

  // Stop following if organism died
  if (following && "genome" in following && !g.bodies.includes(following)) {
    message(`Individual #${following.id} died and returned to detritus.`, 2200);
    follow(undefined);
  }

  if (!document.hidden) {
    view.render(g, following, Math.min(1, acc), dt);
    if (frame++ % 8 === 0) {
      const { tide, sun, angle } = g.sky();
      $("day").textContent =
        `Day ${1 + Math.floor(g.t / DAY)} · ` +
        (sun < 10
          ? "Night"
          : angle < 50
            ? "Morning"
            : angle < 133
              ? "Daylight"
              : "Dusk") +
        ` · ${tide > 0 ? "Flood tide" : "Ebb tide"} · ${g.bodies.length} living · Gen ${g.maxGeneration}`;
      if (following) describe(following);
      if (!$("notes").hidden) {
        $("budget").textContent =
          `${g.matter().toLocaleString("en-US")} conserved units (sediment ${g.sediment}, ${g.births} births, ${g.deaths} deaths, ${g.growth} plant growth). Mode: ${g.mode}.`;
      }
    }
  }
  requestAnimationFrame(tick);
}

// Expose deterministic test/inspection hook for automated browser observation
(globalThis as unknown as Record<string, unknown>).__strata = {
  get world() {
    return g;
  },
  stepMany(n: number) {
    for (let i = 0; i < n; i++) g.step();
    g.check();
    return { t: g.t, living: g.bodies.length, births: g.births, maxGen: g.maxGeneration };
  },
  setMode(m: StrataMode, seed = currentSeed) {
    resetWorld(m, seed);
  },
  setOverlay(on: boolean) {
    view.setOverlay(on);
  },
};

let down: { x: number; y: number; px: number; dragged: boolean } | undefined;
glass.onpointerdown = (e) => {
  glass.setPointerCapture(e.pointerId);
  down = { x: e.clientX, px: e.clientX, y: e.clientY, dragged: false };
};
glass.onpointermove = (e) => {
  if (!down) return;
  if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7) down.dragged = true;
  if (down.dragged && !following) view.drag(e.clientX - down.px);
  down.px = e.clientX;
};
glass.onpointercancel = () => {
  down = undefined;
};
glass.onpointerup = (e) => {
  const drag = down?.dragged;
  down = undefined;
  if (document.body.classList.contains("quiet")) {
    document.body.classList.remove("quiet");
    return;
  }
  if (drag) return;
  const x = e.clientX;
  const y = e.clientY;
  if (feeding) {
    const q = view.toWater(x, y);
    const n = g.scatter(q.x, Math.max(880, q.y), q.z);
    feed(false);
    if (n) {
      handful = {
        ids: new Set(g.snow.slice(-n).map((p) => p.id)),
        start: g.t,
        meals: 0,
      };
    }
    g.check();
    message(
      n ? `${n} food particles lifted from the sand.` : "The sediment is empty.",
      1750,
    );
    return;
  }
  if (!$("notes").hidden) {
    openGuide(false);
    return;
  }
  follow(view.pick(x, y));
};

$("guide").onclick = () => openGuide(Boolean($("notes").hidden));
$("leave").onclick = () => follow(undefined);
$("feed").onclick = () => feed(!feeding);
$("play").onclick = () => pause(!paused);

const rates = [1, 2, 6, 20];
$("rate").onclick = () => {
  const idx = rates.indexOf(rate);
  rate = rates[(idx + 1) % rates.length];
  $("rate").textContent = `${rate}×`;
};

$("overlay").onclick = () => {
  const next = !view.overlay;
  view.setOverlay(next);
  $("overlay").setAttribute("aria-pressed", String(next));
};

$("mode-select").onchange = () => {
  const m = ($("mode-select") as HTMLSelectElement).value as StrataMode;
  resetWorld(m, currentSeed);
};

$("reset").onclick = () => resetWorld(currentMode, currentSeed);

function quiet() {
  feed(false);
  openGuide(false);
  document.body.classList.toggle("quiet");
}
$("immersive").onclick = quiet;

document.addEventListener("keydown", (e) => {
  if (
    e.code === "Space" &&
    !(e.target instanceof HTMLButtonElement) &&
    !(e.target instanceof HTMLSelectElement) &&
    !(e.target instanceof HTMLElement && e.target.tagName === "SUMMARY")
  ) {
    e.preventDefault();
    pause(!paused);
  }
  if (e.key === "Escape") {
    document.body.classList.remove("quiet");
    openGuide(false);
    follow(undefined);
    feed(false);
  }
  if (e.key.toLowerCase() === "h") quiet();
});

globalThis.addEventListener("resize", view.size);
($("mode-select") as HTMLSelectElement).value = currentMode;
refreshGuide();
pause(false);
requestAnimationFrame(tick);
