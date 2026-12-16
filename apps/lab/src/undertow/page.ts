import "../theme-core.ts";
import { orbit } from "../nacre/orbit.ts";
import { aquarium, initial } from "../wake/lens.ts";
import { N, points, edges, X, Y } from "../wake/water.ts";
import {
  END,
  SWITCH,
  FORK,
  response,
  rough,
  type Settings,
  type Arm,
} from "./tide.ts";
import { Replay, examples, type Story } from "./replay.ts";
import { late, releaseCounts } from "../succession/study.ts";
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
type Compare = Exclude<Arm, "inherit"> | "single";
const texts: Record<Compare, [string, string, string]> = {
  always: [
    "Always",
    "Always willing",
    "Both links always consent if charged. No paid upkeep.",
  ],
  blocked: [
    "Blocked",
    "No paid actions",
    "Ordinary binding continues. No paid joining or maintenance after mixing.",
  ],
  single: [
    "One flip",
    "Change one reading",
    "The other world changes one donor’s reading once. All subsequent decisions use local conditions.",
  ],
  invert: [
    "Invert",
    "Invert after tick 1,200",
    "Both start in a moving band. After tick 1,200 the selected water applies and mutations stop. Only the other world inverts its readings.",
  ],
  shifted: [
    "Shifted",
    "Shift the sensor",
    "The sensor reads the current a quarter of the tank away. The physical current stays in place.",
  ],
  brace: [
    "Brace",
    "Always willing and brace",
    "Join whenever possible and reinforce whenever eligible.",
  ],
  switch: [
    "Fixed",
    "Fixed rough response",
    "Join and reinforce only under load. Otherwise hold existing links.",
  ],
  smoothRow: [
    "Smooth",
    "Smooth response only",
    "Use the inherited smooth response in both kinds of water.",
  ],
  roughRow: [
    "Rough",
    "Rough response only",
    "Use the inherited rough response in both kinds of water.",
  ],
  freeze: [
    "Freeze",
    "Stop mutation at 480",
    "Keep copying the inherited rule after tick 480 without further mutations.",
  ],
};
for (const [id, [, title]] of Object.entries(texts))
  choice("control").add(new Option(title, id));
let compare: Compare = "always";
let runs: Replay[],
  side = 0,
  playing = false,
  progress = 0,
  last = 0;
const active = () => runs[side];
const now = () => active().current.now;
const partner = () => texts[compare];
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
  add("Through now", ["Inherit", partner()[0]]);
  for (const [k, label] of [
    ["joined", "New bridges"],
    ["dissolved", "Released"],
    ["braced", "Reinforced"],
    ["protectedHits", "Hits absorbed"],
    ["redirected", "Moved"],
    ["failed", "Moves failed"],
    ["spent", "Charge spent"],
  ] as const)
    add(
      label,
      ts.map((t) => t.tide.counts[k]),
    );
  add(
    "Joint handoffs",
    ts.map((t) => t.history.joins.filter((j) => j.next).length),
  );
  add(
    "Late ring copies",
    ts.map((t) => releaseCounts(t.rims.filter(late)).rims),
    true,
  );
  for (const [i, id] of ["mainSide", "otherSide"].entries())
    el(id).setAttribute("aria-pressed", String(side === i));
}
function inspect(r: Replay) {
  const { vote, cue, upkeep } = r.stop;
  const tick = r.stop.decisionTick ?? r.stop.tick;
  const table = el<HTMLTableElement>("policy");
  table.hidden = !vote;
  show("observed", vote ? "Tick " + num(tick) : "No bid");
  if (!vote) {
    show(
      "origin",
      "Choose a decision on the timeline to compare this link’s two responses.",
    );
    return;
  }
  const arm = r.cfg.fork && tick <= FORK ? "inherit" : (r.cfg.arm ?? "inherit");
  const fixed = arm === "always" || arm === "brace" || arm === "switch";
  for (const [i, tr] of Array.from(table.tBodies[0].rows).entries()) {
    const value = response(vote.code, !!i, arm);
    tr.cells[1].textContent = value & 1 ? "Offer" : "Refuse";
    tr.cells[2].textContent = ["Hold", "Dissolve", "Brace", "Redirect"][
      value >> 1
    ];
    tr.classList.toggle("chosen", i === Number(cue));
    for (const k of [1, 2])
      tr.cells[k].classList.toggle(
        "live",
        i === Number(cue) && k === (upkeep ? 2 : 1),
      );
  }
  const origin = fixed
    ? "Fixed response"
    : vote.inherited
      ? "Copied variant"
      : vote.label
        ? "New mutation"
        : "Initial response";
  const site = edges[r.stop.gap ?? r.stop.port!].a;
  const reading = rough(r.cfg, tick, site) ? "rough" : "smooth";
  show(
    "origin",
    origin +
      " · Link " +
      num(vote.edge) +
      " · " +
      reading +
      " water. The highlighted row shows the signal used.",
  );
}
function waterline(r: Replay) {
  const visible = r.now > SWITCH;
  el("flow").hidden = !visible;
  if (!visible) return;
  const canvas = el<HTMLCanvasElement>("band"),
    c = canvas.getContext("2d")!;
  canvas.width = 216;
  canvas.height = 22;
  for (let i = 0; i < X; i++) {
    c.fillStyle = rough(r.cfg, r.now, i) ? "#ffb35a" : "#41a6bf";
    c.fillRect(i * 12, 0, 12, 22);
  }
  const port = r.stop.port;
  if (port === undefined) {
    show("weather", "Current");
    return;
  }
  const site = edges[port].a;
  show("weather", rough(r.cfg, r.now, site) ? "Rough" : "Smooth");
  c.fillStyle = "#16384c";
  c.fillRect(points[site].x * 12, 0, 8, 22);
  c.fillStyle = "white";
  c.fillRect(points[site].x * 12 + 2, 0, 4, 22);
}
function timeline() {
  const r = active(),
    bar = el<HTMLCanvasElement>("events"),
    c = bar.getContext("2d")!;
  const w = bar.clientWidth,
    d = Math.min(devicePixelRatio, 2);
  bar.width = w * d;
  bar.height = 20 * d;
  c.scale(d, d);
  const pos = (t: number) => 8 + ((w - 16) * t) / END;
  c.fillStyle = "#98877566";
  c.fillRect(8, 9, w - 16, 2);
  for (const m of r.stops) {
    c.fillStyle = m.tick <= now() ? "#17847a" : "#81b5ac";
    c.beginPath();
    c.arc(pos(m.tick), 10, 4, 0, 2 * Math.PI);
    c.fill();
  }
  c.fillStyle = getComputedStyle(el("caption")).color;
  c.fillRect(pos(r.now) - 1, 0, 2, 20);
  choice("stops").selectedIndex = r.index;
  show(
    "caption",
    (r.now === r.stop.tick ? "" : "Tick " + num(r.stop.tick) + " · ") +
      r.stop.text,
  );
  el<HTMLButtonElement>("next").disabled = now() === END;
  el<HTMLButtonElement>("prev").disabled = now() === 0;
}
function marks() {
  choice("stops").replaceChildren(
    ...active().stops.map(
      (m) => new Option(num(m.tick) + "  ·  " + m.name, String(m.tick)),
    ),
  );
}
function draw() {
  if (!runs) return;
  const r = active(),
    { tank, tide } = r.current;
  const overlay = r.overlay();
  const follow = !!overlay.focus && choice("view").value === "follow";
  const floor = Uint8Array.from(
    { length: X * Y },
    (_, i) => +rough(r.cfg, r.now, i),
  );
  paint(
    { w: tank.w, now: now(), scene: [], expected: undefined },
    { ...camera, zoom: camera.zoom * (follow ? 3.25 : 1) },
    false,
    true,
    {
      ...overlay,
      links: [],
      focus: follow ? overlay.focus : undefined,
      field: input("film").checked
        ? Uint16Array.from({ length: N }, (_, i) => tide.cover(i))
        : undefined,
      braced: tide.until,
      ceiling: tide.q,
      roughFloor: floor,
    },
  );
  seek.value = String(r.now);
  show("clock", "Tick " + num(r.now) + " / 2,400");
  waterline(r);
  timeline();
  inspect(r);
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
  const seed = active().cfg.seed;
  Object.assign(camera, {
    yaw: seed === 29 ? 0.94 : seed === 89 ? 3.6 : seed === 9015 ? 0.8 : 3.32,
    pitch: 0.29,
    zoom: 1,
  });
  draw();
}
function run(id?: Story) {
  try {
    play(false);
    compare = choice("control").value as Compare;
    const seed = input("seed").valueAsNumber;
    const cfg: Settings = {
      seed,
      water: choice("water").value as Settings["water"],
      fork: compare === "invert",
    };
    const single = compare === "single";
    const left = new Replay(cfg, single ? "single" : id);
    const b = left.first;
    const right =
      compare === "single"
        ? new Replay(
            {
              ...cfg,
              misread: b && { tick: b.tick, port: b.port, edge: b.donor.edge },
            },
            "single",
          )
        : new Replay({ ...cfg, arm: compare });
    runs = [left, right];
    side = 0;
    show("stamp", "Seed " + seed);
    show("otherSide", partner()[0]);
    show(
      "tip",
      single && !b
        ? "No qualifying decision by tick 1,500. Both histories remain identical."
        : compare === "shifted" &&
            (cfg.water === "smooth" || cfg.water === "rough")
          ? "Every site has the same load here. A shifted sensor reads the same signal."
          : partner()[2],
    );
    choice("view").value = "follow";
    marks();
    jump(id ? examples[id][1] : single && b ? b.tick : 0);
    fit();
    el("error").hidden = true;
  } catch (e) {
    el("error").hidden = false;
    show("error", "Unable to replay this world. " + String(e));
    console.error(e);
  }
}
function example() {
  const name = choice("example").value as Story;
  input("seed").value = String(examples[name][0]);
  choice("water").value = "band";
  choice("control").value =
    name === "single" ? "single" : name === "loss" ? "blocked" : "always";
  run(name);
}
el("form").oninput = () => {
  play(false);
  choice("example").value = "custom";
  show("tip", "Choose Run to apply these settings to both worlds.");
};
el("form").onsubmit = (e) => {
  e.preventDefault();
  run();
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
  jump(active().stops.findLast((m) => m.tick < now())?.tick ?? 0);
el("next").onclick = () =>
  jump(active().stops.find((m) => m.tick > now())?.tick ?? END);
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
