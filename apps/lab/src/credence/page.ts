import "../theme-core.ts";
import { orbit } from "../nacre/orbit.ts";
import { current, heat, sun } from "../wake/water.ts";
import { initial } from "../wake/lens.ts";

import { END, SWITCH } from "../imprint/memory.ts";
import { type Pick, legends, lens, type Layer } from "../imprint/lens.ts";
import { type Tape } from "../imprint/replay.ts";
import { el, activity, timeline } from "../imprint/rail.ts";
import { type TrustStudy, trustStudy } from "./trust.ts";
import { Dive, paired, stories, type Story } from "./replay.ts";
import { inspect, scores, chart, seaStrip } from "./readout.ts";
import { score, type Regime } from "./population.ts";
import banks from "../../../../docs/credence-2026-12-13/banks.json";
const input = (id: string) => el<HTMLInputElement>(id);
const list = (id: string) => el<HTMLSelectElement>(id);
const button = (id: string) => el<HTMLButtonElement>(id);
const canvas = el<HTMLCanvasElement>("tank"),
  camera = initial(),
  glass = lens(canvas);
const stops = list("stops"),
  seek = input("seek"),
  view = list("view");

let pair: Dive[] = [],
  dive: Dive,
  side = 0,
  run: TrustStudy,
  tape: Tape,
  pin: Pick | undefined;
let pendingSeek = 0;
let playing = false,
  last = 0,
  budget = 0,
  stopAt = END,
  speed = 4;
function fit() {
  const full = view.value === "full";
  Object.assign(camera, { yaw: 0.92, pitch: 0.6, zoom: full ? 0.94 : 2.36 });
}
function draw() {
  if (!run) return;

  const name = list("layer").value;
  const layer =
    name === "rule" || name === "reliance" ? "memory" : (name as Layer);
  const caps = ["#b6bfcc", "#53d8ff", "#51efac", "#ffc04c"];
  const m = run.tide;
  let legend = legends[layer],
    colourBy: ((edge: number) => string) | undefined;
  if (name === "rule") {
    legend = caps.map((h, j) => [h, "Cap " + j]);
    colourBy = (k) => caps[m.gene[k] & 3];
  } else if (name === "reliance") {
    legend = [
      ["#fe93cf", "Different sign"],
      ["#f9ca51", "Different strength"],
      ["#a2bacc", "Same as blank start"],
    ];
    colourBy = (k) =>
      Math.sign(m.weight[k]) !== Math.sign(m.local[k])
        ? legend[0][0]
        : m.weight[k] !== m.local[k]
          ? legend[1][0]
          : legend[2][0];
  }
  glass.draw(
    run,
    tape,
    camera,
    view.value === "follow",
    layer,
    input("trails").checked,
    pin,
    colourBy,
  );
  el("key").innerHTML = [...legend, ["#ffed91", "Signal"]]
    .map(
      ([color, label]) =>
        '<span><i style="background:' + color + '"></i>' + label + "</span>",
    )
    .join("");
}
function render() {
  const t = run.now;
  const time = t + run.tank.w.sea.phase;
  el("light").textContent =
    "Light " + Math.round((sun(time) * 100) / 1024) + "%";
  el("heat").textContent =
    "Heat " + Math.round((heat(time) * 100) / 1024) + "%";
  el("flow").querySelector("b")!.style.transform =
    "rotate(" + -current(time) * 60 + "deg)";
  seek.value = String(t);

  el("clock").textContent =
    "Tick " + t.toLocaleString("en-US") + " · " + seaStrip(dive, t);
  stops.value = String(tape.stops.findLast((p) => p.tick <= t)!.tick);
  button("next").disabled = t === END;
  button("prev").disabled = !t;
  button("step").disabled = t === END;
  button("replay").disabled = !tape.story;
  inspect(dive, run, pin, go);
  scores(pair, side, t);
  activity(tape, t);
  timeline(tape, t);
  draw();
}
function pause() {
  clearTimeout(pendingSeek);
  playing = false;
  button("play").textContent = "Play";
}
function go(t: number) {
  pause();
  if (!run || run.now > t) run = trustStudy({ ...dive.cfg, detail: true });
  run.run(t);
  render();
}
function play(until = END, rate = Number(list("speed").value)) {
  if (run.now === END) go(0);
  clearTimeout(pendingSeek);
  stopAt = until;
  last = performance.now();
  budget = 0;
  speed = rate;
  playing = true;
  button("play").textContent = "Pause";
}
function toggle() {
  if (playing) pause();
  else play();
}
function loop(now: number) {
  if (playing) {
    budget += (Math.min(180, Math.max(0, now - last)) * speed) / 1000;
    last = now;
    if (budget >= 1) {
      const steps = Math.floor(budget);
      // Keep even single-tick votes and port actions visible for a frame.
      const limit = Math.min(stopAt, run.now + steps);
      const next = tape.stops.find((s) => s.tick > run.now && s.tick < limit);
      const until = next?.tick ?? limit;
      budget -= until - run.now;
      run.run(until);
      if (run.now === stopAt) pause();
      render();
    }
  }
  requestAnimationFrame(loop);
}
function show(i: number, t: number, restart = false) {
  if (!restart && i === side) return;
  side = i;
  dive = pair[side];
  tape = dive.tape;
  run = trustStudy({ ...dive.cfg, detail: true });
  for (const [j, id] of ["mainSide", "otherSide"].entries())
    button(id).setAttribute("aria-pressed", String(side === j));
  if (restart) {
    pin = undefined;
    view.value = tape.story ? "follow" : "full";
    fit();
  }
  stops.replaceChildren(
    ...tape.stops.map(
      (p) => new Option(p.tick + " · " + p.title, String(p.tick)),
    ),
  );
  go(t);
}

function load(make: () => Dive[], round = 0) {
  pause();
  try {
    pair = make();
    const focus = pair[0],
      path = focus.path;
    el("error").hidden = true;
    el("compare").hidden = pair.length === 1;
    el("outcomes").textContent = round ? "Passage " + round : "Two histories";
    el("seedLabel").textContent = "Seed " + focus.cfg.seed;
    list("example").value = focus.example ?? "custom";
    el("tip").textContent = round
      ? "Only the starting rules came from the archive. This replay matches the recorded totals."
      : "Undo mutation restores the parent’s rule at this one birth. Both tanks run independently.";
    for (const [j, node] of [...el("passages").children].entries())
      node.setAttribute("aria-pressed", String(round === j + 1));
    show(0, path?.bid?.tick ?? path?.initial.tick ?? SWITCH + 1, true);
  } catch (e) {
    el("error").hidden = false;
    el("error").textContent = String(e);
    throw e;
  }
}
function passage(round: number) {
  if (!el<HTMLFormElement>("form").reportValidity()) return;
  const regime = list("water").value as Regime,
    id = input("population").valueAsNumber;
  load(() => {
    const record = banks.find((b) => b.id === id)![regime][round - 1];
    const codes = Array.from(record.rules, (x) => parseInt(x, 16));
    const sample = new Dive({
      seed: id * 10 + round,
      regime,
      genes: codes.slice(0, 8),
      shadows: codes.slice(8),
    });
    const result = score(sample.run);
    for (const k of ["rims", "paid", "correct", "predictions"] as const)
      if (result[k] !== record[k]) throw Error("Replay mismatch in " + k);
    return [sample];
  }, round);
}
for (let j = 1; j <= 8; j++) {
  const b = document.createElement("button");
  b.textContent = String(j);
  b.type = "button";
  b.title = "Passage " + j;
  b.onclick = () => passage(j);
  el("passages").append(b);
}
el("form").onsubmit = (e) => {
  e.preventDefault();
  passage(1);
};
list("example").onchange = () =>
  load(() => paired(list("example").value as Story));
list("metric").onchange = chart;
button("mainSide").onclick = () => show(0, run.now);
button("otherSide").onclick = () => show(1, run.now);
button("play").onclick = toggle;
list("speed").onchange = () => {
  speed = Number(list("speed").value);
};
button("step").onclick = () => go(run.now + 1);
button("end").onclick = () => go(END);
button("prev").onclick = () =>
  go(tape.stops.findLast((p) => p.tick < run.now)?.tick ?? 0);
button("next").onclick = () =>
  go(tape.stops.find((p) => p.tick > run.now)?.tick ?? END);
stops.onchange = () => go(+stops.value);
seek.oninput = () => {
  pause();
  // Scrubbing backwards recreates the water. Coalesce pointer drags.
  if (seek.matches(":active"))
    pendingSeek = window.setTimeout(() => go(+seek.value), 65);
  else go(+seek.value);
};
seek.onchange = () => go(+seek.value);
el("events").onclick = (e) =>
  go(Math.round((e.offsetX / el("events").clientWidth) * END));
button("return").onclick = () => {
  pin = undefined;
  view.value = tape.story ? "follow" : "full";
  fit();
  render();
};
button("replay").onclick = () => {
  const w = tape.story!;
  pin = undefined;
  view.value = "follow";
  fit();
  list("speed").value = "4";
  go(w.b.launch - 3);
  play(w.initial.tick);
};
for (const id of ["layer", "trails"]) el(id).onchange = draw;
view.onchange = () => {
  fit();
  draw();
};
button("fit").onclick = () => {
  fit();
  draw();
};
for (const [id, factor] of [
  ["minus", 0.8],
  ["plus", 1.25],
] as const)
  button(id).onclick = () => {
    camera.zoom = Math.min(3.8, Math.max(0.5, camera.zoom * factor));
    draw();
  };
button("help").onclick = () => {
  pause();
  el<HTMLDialogElement>("notes").showModal();
};
button("close").onclick = () => el<HTMLDialogElement>("notes").close();
orbit(canvas, camera, draw, toggle);
let down: PointerEvent | undefined;
canvas.addEventListener("pointerdown", (e) => (down = e));
canvas.addEventListener("pointerup", (e) => {
  if (
    !down ||
    Math.hypot(down.clientX - e.clientX, down.clientY - e.clientY) > 5
  )
    return;
  const rect = canvas.getBoundingClientRect();
  const pick = glass.pick(e.clientX - rect.left, e.clientY - rect.top);
  if (!pick) return;
  pause();
  pin = pick;
  render();
});
new ResizeObserver(() => {
  if (run) {
    draw();
    timeline(tape, run.now);
  }
}).observe(canvas);

const requested = new URLSearchParams(location.search).get("case");
const opening =
  requested && Object.hasOwn(stories, requested)
    ? (requested as Story)
    : "conflict";
load(() => paired(opening));
chart();
requestAnimationFrame(loop);
