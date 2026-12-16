import { DAY, H, cell } from "../tidepool/water";
import { shallows, type Mover, type Kind } from "./model";
import { aquarium, type Resident } from "./scene";
import { drawAnimal } from "./anatomy";
const $ = (id: string) => document.getElementById(id)!;
const glass = $("glass") as HTMLCanvasElement;
const view = aquarium(glass);
let g = shallows(1),
  following: Resident | undefined,
  feeding = false,
  paused = false,
  rate = 1;
let frame = 0,
  last = 0,
  acc = 0;
let timeout: ReturnType<typeof globalThis.setTimeout> | undefined;
const entries: Record<Kind | "plant", [string, string, string]> = {
  hunter: [
    "Striped lancer",
    "Scale feeder",
    "Darts into schools to take a scale. The silversides scatter and regroup.",
  ],
  grazer: [
    "Reef grazer",
    "Leaf eater",
    "Nips growing tips and returns waste to the water.",
  ],
  shoal: [
    "Silverside",
    "Schooling fish",
    "Turns with its neighbours and pursues floating food.",
  ],
  shrimp: [
    "Sand shrimp",
    "Scavenger",
    "Scours the bottom for sinking food and waste.",
  ],
  jelly: [
    "Moon jelly",
    "Drifting filter feeder",
    "Pulses in the current, catching suspended food.",
  ],
  plant: [
    "Ribbon garden",
    "Producer",
    "Draws from the sediment in sunlight and sheds food into the current.",
  ],
};
// Only credit a bite to the most recent handful when IDs actually match.
let handful: { ids: Set<number>; start: number; meals: number } | undefined;
function foodWatch() {
  if (!handful) return;
  const { ids, start } = handful;
  for (const m of g.movers)
    if (m.lastMeal === g.t && m.lastFood && ids.has(m.lastFood.id))
      handful.meals++;
  const eaten = handful.meals;
  const end = eaten === ids.size || g.t - start >= 132;
  if (g.t - start >= 9 || end)
    message(eaten + " of " + ids.size + " particles eaten", end ? 1800 : 0);
  if (end) handful = undefined;
}
function describe(m: Resident) {
  $("focus").classList.toggle("bottom-dweller", m.y < H * 0.3);
  const kind = "kind" in m ? m.kind : "plant";
  const [name, role, detail] = entries[kind];
  $("layer").textContent = role + " · " + m.id;
  $("who").textContent = name;
  $("behavior").textContent = detail;
  if ("kind" in m) {
    const since = g.t - m.lastMeal;
    const food = m.lastFood?.source;
    const lastFood =
      food === "scale"
        ? "a scale"
        : food === "leaf"
          ? "leaves"
          : food === "feed"
            ? "lifted food"
            : food === "waste"
              ? "detritus"
              : "plankton";
    const state =
      m.lastMeal >= 0 && since < 15
        ? "Ate " + lastFood
        : m.target !== -1
          ? m.kind === "hunter"
            ? "Chasing a silverside"
            : m.kind === "grazer"
              ? "Approaching a leaf"
              : "Tracking food"
          : m.kind === "shoal"
            ? "Schooling"
            : m.kind === "jelly"
              ? "Drifting"
              : m.kind === "shrimp"
                ? "Searching sand"
                : "Cruising";
    $("flow").textContent =
      state + " · " + m.meals + (m.meals === 1 ? " meal" : " meals");
  } else
    $("flow").textContent =
      (g.field.light[cell(m)] === 0 ? "Dark" : "In light") +
      " · " +
      m.mass +
      " / " +
      m.capacity +
      " stored";
}
function openGuide(on: boolean) {
  $("notes").hidden = !on;
  $("guide").setAttribute("aria-expanded", String(on));
  if (on) {
    follow(undefined);
    feed(false);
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
function choose(kind: Kind | "plant") {
  if (kind === "plant") {
    follow(g.sites[4]);
    return;
  }
  const list = g.movers.filter((m) => m.kind === kind);
  follow(list.find((m) => m.target !== -1) ?? list[0]);
}
function guide() {
  for (const kind of [
    "shoal",
    "grazer",
    "hunter",
    "jelly",
    "shrimp",
    "plant",
  ] as const) {
    const b = document.createElement("button");
    const [name, sub] = entries[kind];
    const can = document.createElement("canvas");
    can.width = 160;
    can.height = 128;
    const c = can.getContext("2d")!;
    c.translate(80, kind === "jelly" ? 42 : 68);
    if (kind === "plant") {
      for (let j = -2; j <= 2; j++) {
        c.fillStyle = j % 2 ? "#92db71" : "#44ba8f";
        c.beginPath();
        c.ellipse(j * 12, 0, 8, 54, j * 0.28, 0, Math.PI * 2);
        c.fill();
      }
    } else {
      const s =
        kind === "shoal"
          ? 0.75
          : kind === "grazer"
            ? 0.73
            : kind === "shrimp"
              ? 0.76
              : 0.83;
      c.scale(s, s);
      drawAnimal(c, g.movers.find((m) => m.kind === kind) as Mover, 0, 0);
    }
    b.innerHTML = "<span><b>" + name + "</b><small>" + sub + "</small></span>";
    b.prepend(can);
    b.onclick = () => choose(kind);
    $("residents").append(b);
  }
}
function tick(now: number) {
  const dt = last ? Math.min(0.12, (now - last) / 1000) : 0;
  last = now;
  if (!paused) {
    try {
      acc += dt * 12 * rate;
      while (acc >= 1) {
        g.step();
        foodWatch();
        acc--;
        if (g.t % 120 === 0) g.check();
      }
    } catch (error) {
      pause(true);
      acc = 0;
      message("Tank paused. Restart to restore the starting community.");
      console.error(error);
    }
  }
  if (!document.hidden) {
    view.render(g, following, acc, dt);
    if (frame++ % 6 === 0) {
      const { tide, sun, angle } = g.sky();
      $("day").textContent =
        "Day " +
        (1 + Math.floor(g.t / DAY)) +
        " · " +
        (sun < 10
          ? "Night"
          : angle < 50
            ? "Morning"
            : angle < 133
              ? "Daylight"
              : "Dusk") +
        " · " +
        (tide > 0 ? "Flood tide" : "Ebb tide");
      if (following) describe(following);
      if (!$("notes").hidden)
        $("budget").textContent =
          g.matter().toLocaleString("en-US") +
          " units of matter in total, including " +
          g.sediment +
          " in the sand. " +
          g.growth +
          " units have returned to plant growth so far.";
    }
  }
  requestAnimationFrame(tick);
}
let down: { x: number; y: number; px: number; dragged: boolean } | undefined;
glass.onpointerdown = (e) => {
  glass.setPointerCapture(e.pointerId);
  down = { x: e.clientX, px: e.clientX, y: e.clientY, dragged: false };
};
glass.onpointermove = (e) => {
  if (!down) return;
  if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7)
    down.dragged = true;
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
  const x = e.clientX,
    y = e.clientY;
  if (feeding) {
    const q = view.toWater(x, y),
      n = g.scatter(q.x, Math.max(880, q.y), q.z);
    feed(false);
    if (n)
      handful = {
        ids: new Set(g.snow.slice(-n).map((p) => p.id)),
        start: g.t,
        meals: 0,
      };
    g.check();
    message(
      n
        ? n + " food particles lifted from the sand."
        : "The sediment is empty.",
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
$("rate").onclick = () => {
  rate = rate === 1 ? 2 : rate === 2 ? 0.5 : 1;
  $("rate").textContent = rate + "×";
};
$("reset").onclick = () => {
  g = shallows(1);
  handful = undefined;
  message("");
  follow(undefined);
  openGuide(false);
  feed(false);
  view.reset();
  acc = 0;
  pause(false);
  rate = 1;
  $("rate").textContent = "1×";
};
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
guide();
pause(false);
requestAnimationFrame(tick);
