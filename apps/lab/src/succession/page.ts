import "../theme-core.ts";
import { orbit } from "../nacre/orbit.ts";
import { aquarium, initial } from "../wake/lens.ts";
import { N } from "../wake/water.ts";
import { END, SWITCH, LATE, type Settings, type Arm } from "./weather.ts";
import { Replay, examples, stormTimes } from "./replay.ts";
import { late, releaseCounts } from "./study.ts";
import { chart } from "./chart.ts";

const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const input = (id: string) => el<HTMLInputElement>(id);
const choice = (id: string) => el<HTMLSelectElement>(id);
const show = (id: string, x: string) => (el(id).textContent = x);
const num = (x: number) => x.toLocaleString("en-US");
const cv = el<HTMLCanvasElement>("tank"),
  camera = initial(),
  paint = aquarium(cv);
const seek = input("seek");
const texts: Partial<Record<Arm, [string, string]>> = {
  blocked: [
    "Blocked",
    "After mixing, no new paid connections can form. Ordinary assembly still works.",
  ],
  transient: [
    "One use",
    "After tick 480 a new link can acquire a mutation. Its descendants start from the inactive state again.",
  ],
  revert: [
    "Reset",
    "At tick 1,024, wipe the active genes from bonds and signals. Mutation then resumes.",
  ],
  freeze: [
    "Frozen",
    "After tick 480, links copy the gene they receive without further mutations.",
  ],
  shuffle: [
    "Shuffled",
    "After tick 1,024 shuffle genes among bound links once. The number active stays the same.",
  ],
  fixed: [
    "Always",
    "After tick 480 every link can pay to connect when it has enough charge.",
  ],
  redraw: [
    "Random",
    "After tick 480 every new signalling contact gets a fresh fair choice of active or inactive.",
  ],
  inert: [
    "Pay only",
    "Each offer costs charge but produces no bond. An empty port can pay repeatedly.",
  ],
};
let runs: Replay[],
  side = 0,
  playing = false,
  progress = 0,
  last = 0;
const active = () => runs[side];
const now = () => active().current.now;
const partner = () => texts[runs[1].cfg.arm!]!;

function scores() {
  const list = el("scores");
  list.replaceChildren();
  const add = (title: string, vs: (number | string)[], bold = false) => {
    const row = document.createElement("div");
    for (const [i, value] of [title, ...vs].entries()) {
      const item = document.createElement(
        i === 0 ? "span" : bold ? "strong" : "b",
      );
      item.textContent = typeof value === "number" ? num(value) : value;
      item.classList.toggle("current", i === side + 1);
      row.append(item);
    }
    list.append(row);
  };
  const ts = runs.map((r) => r.current);
  add("At this tick", ["Inherit", partner()[0]]);
  add(
    "Links lost to shear",
    ts.map((t) => t.water.breaks),
  );
  add(
    "Repairs",
    ts.map((t) => t.history.repairs.length),
  );
  add(
    "Rediscoveries",
    ts.map((t) => t.history.rediscoveries.length),
  );
  add(
    "Repeat recoveries",
    ts.map((t) => t.history.repeats.length),
  );
  add(
    "Extensions",
    ts.map((t) => t.history.extensions.length),
  );
  add(
    "Transferred extensions",
    ts.map((t) => t.history.extensions.filter((b) => b.next).length),
  );
  add(
    "Deepest transfer",
    ts.map((t) => Math.max(0, ...t.rims.map((m) => m.stage))),
  );
  add(
    "Late ring copies",
    ts.map((t) => releaseCounts(t.rims.filter(late)).rims),
    true,
  );
  for (const [i, id] of ["mainSide", "otherSide"].entries())
    el(id).setAttribute("aria-pressed", String(side === i));
  show(
    "rule",
    now() <= 1500
      ? "Counts start when partners fire together. Late copies count after tick 1,500 and at least four transfers."
      : "Each late copy is a traced six-link ring. Several can travel in one discharge.",
  );
}

function timeline() {
  const bar = el<HTMLCanvasElement>("events"),
    c = bar.getContext("2d")!;
  const w = bar.clientWidth,
    d = Math.min(devicePixelRatio, 2);
  bar.width = w * d;
  bar.height = 20 * d;
  c.scale(d, d);
  const pos = (t: number) => 8 + ((w - 16) * t) / END;
  c.fillStyle = "#8e83764d";
  c.fillRect(8, 9, w - 16, 2);
  for (const t of stormTimes(active().cfg)) {
    c.fillStyle = "#ee8841";
    c.fillRect(pos(t) - 1, 2, 2, 16);
  }
  for (const [t] of active().stops) {
    c.fillStyle = t <= now() ? "#167d71" : "#68b5a9";
    c.beginPath();
    c.arc(pos(t), 10, 4, 0, 2 * Math.PI);
    c.fill();
  }
  c.fillStyle = getComputedStyle(el("caption")).color;
  c.fillRect(pos(now()) - 1, 0, 2, 20);
  const last = active().stops.findLastIndex((m) => m[0] <= now());
  choice("stops").selectedIndex = last;
  const [t, _, hint] = active().stops[last];
  const next = active().stops[last + 1];
  // Stop labels mark observations, not additional forces in the simulation.
  show(
    "caption",
    now() === t || !next ? hint : "Tick " + num(t) + " · " + hint,
  );
  el<HTMLButtonElement>("next").disabled = now() === END;
  el<HTMLButtonElement>("prev").disabled = now() === 0;
}
function marks() {
  choice("stops").replaceChildren(
    ...active().stops.map(
      ([t, title]) => new Option(num(t) + "  ·  " + title, String(t)),
    ),
  );
}
function draw() {
  if (!runs) return;
  const r = active(),
    { tank, water } = r.current;
  const view = choice("view").value;
  const bits = view === "bits",
    follow = view !== "full" && r.scenes.length > 0;
  const u = follow ? Math.max(0, Math.min(1, (now() - 72) / 35)) : 0;
  const overlay = r.overlay(bits);
  const zoom = camera.zoom * (1 + u * (cv.clientWidth < 560 ? 1.7 : 1.5));
  paint(
    { w: tank.w, now: now(), scene: [], expected: undefined },
    { ...camera, zoom },
    false,
    true,
    {
      ...overlay,
      links: [],
      focus: follow ? r.focus() : undefined,
      followWeight: u,
      field: input("film").checked
        ? Uint16Array.from({ length: N }, (_, i) => water.cover(i))
        : undefined,
      ceiling: water.q,
    },
  );
  el("keyRings").innerHTML = bits
    ? '<i></i>On  <i class="orange"></i>Off'
    : '<i></i><i class="orange"></i>Rings';
  show("clock", "Tick " + num(now()) + " / 2,400");
  const pulses = stormTimes(r.cfg);
  const distance = pulses.find((t) => t >= now()) ?? Infinity;
  show(
    "storm",
    pulses.some((t) => now() >= t && now() < t + 4)
      ? "Shear pulse"
      : distance - now() < 50
        ? "Shear in " + (distance - now())
        : now() < 73
          ? "Drift"
          : now() <= SWITCH
            ? "Copying"
            : now() <= LATE && r.cfg.arm !== "blocked"
              ? r.cfg.arm === "inert"
                ? "Pay only"
                : "Joining open"
              : "",
  );
  seek.value = String(now());
  el<HTMLButtonElement>("step").disabled = now() === END;
  timeline();
  scores();
}

function play(start: boolean) {
  playing = start;
  progress = 0;
  last = performance.now();
  show("play", playing ? "Pause" : runs && now() === END ? "Replay" : "Play");
}
function go(t: number) {
  for (const r of runs) r.seek(t);
  draw();
}
function jump(t: number) {
  go(t);
  play(false);
}
function toggle() {
  if (now() === END) jump(0);
  play(!playing);
}
function fit() {
  Object.assign(camera, {
    yaw: active().cfg.seed === 12 ? 4.7 : 3.3,
    pitch: 0.31,
    zoom: 1,
  });
  draw();
}
function run(cfg: Settings, preset = false) {
  try {
    play(false);
    const compare = choice("control").value as Arm;
    runs = [new Replay(cfg), new Replay({ ...cfg, arm: compare })];
    side = 0;
    show("stamp", "Seed " + cfg.seed);
    show("otherSide", partner()[0]);
    show("tip", partner()[1]);
    choice("view").value = "follow";
    marks();
    Object.assign(camera, {
      yaw: active().cfg.seed === 12 ? 4.7 : 3.3,
      pitch: 0.31,
      zoom: 1,
    });
    jump(preset ? active().intro : 0);
    el("error").hidden = true;
  } catch (e) {
    el("error").hidden = false;
    show("error", "Unable to run the comparison. " + String(e));
    console.error(e);
  }
}
function example() {
  const name = choice("example").value as keyof typeof examples;
  const cfg = examples[name];
  input("seed").value = String(cfg.seed);
  input("split").checked = true;
  input("full").checked = false;
  input("shared").checked = false;
  choice("water").value = "229";
  choice("control").value = "blocked";
  run(cfg, true);
}
el("form").oninput = () => {
  play(false);
  choice("example").value = "custom";
  show("tip", "Settings changed. Choose Run to restart both tanks.");
};
el("form").onsubmit = (e) => {
  e.preventDefault();
  const period = Number(choice("water").value);
  run({
    seed: input("seed").valueAsNumber,
    calm: !period,
    period: period || undefined,
    full: input("full").checked,
    shared: input("shared").checked,
    noSplit: !input("split").checked,
  });
};
for (const [i, id] of ["mainSide", "otherSide"].entries())
  el(id).onclick = () => {
    side = i;
    marks();
    fit();
  };
choice("example").onchange = example;
choice("stops").onchange = () => jump(Number(choice("stops").value));
el("prev").onclick = () =>
  jump(active().stops.findLast((m) => m[0] < now())?.[0] ?? 0);
el("next").onclick = () =>
  jump(active().stops.find((m) => m[0] > now())?.[0] ?? END);
el("play").onclick = toggle;
el("end").onclick = () => jump(END);
el("step").onclick = () => jump(Math.min(END, now() + 1));
seek.oninput = () => jump(seek.valueAsNumber);
el("plus").onclick = () => {
  camera.zoom = Math.min(4, camera.zoom * 1.25);
  draw();
};
el("minus").onclick = () => {
  camera.zoom = Math.max(0.5, camera.zoom / 1.25);
  draw();
};
el("fit").onclick = choice("view").onchange = fit;
input("film").onchange = draw;
el("help").onclick = () => {
  play(false);
  el<HTMLDialogElement>("notes").showModal();
};
el("close").onclick = () => el<HTMLDialogElement>("notes").close();
choice("metric").onchange = chart;
function frame(t: number) {
  if (playing && !document.hidden) {
    progress +=
      (Math.max(0, Math.min(150, t - last)) * Number(choice("speed").value)) /
      1000;
    const steps = Math.floor(progress);
    if (steps) {
      progress -= steps;
      go(Math.min(END, now() + steps));
      if (now() === END) play(false);
    }
  }
  last = t;
  requestAnimationFrame(frame);
}
window.addEventListener("resize", draw);
orbit(cv, camera, draw, toggle);
const preset = new URLSearchParams(location.search).get("case");
if (preset && Object.hasOwn(examples, preset)) choice("example").value = preset;
example();
chart();
requestAnimationFrame(frame);
