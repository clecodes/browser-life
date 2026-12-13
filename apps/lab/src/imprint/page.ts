import "../theme-core.ts";
import { orbit } from "../nacre/orbit.ts";
import { current, heat, sun } from "../wake/water.ts";
import { initial } from "../wake/lens.ts";
import {
  END,
  FORK,
  type Convention,
  type Mode,
  type Settings,
} from "./memory.ts";
import { type Pick, legends, lens, type Layer } from "./lens.ts";
import { type Example, examples, preset, Tape } from "./replay.ts";
import { Study } from "./study.ts";
import { el, activity, inspect, scores, timeline } from "./readout.ts";

const input = (id: string) => el<HTMLInputElement>(id);
const list = (id: string) => el<HTMLSelectElement>(id);
const button = (id: string) => el<HTMLButtonElement>(id);
const canvas = el<HTMLCanvasElement>("tank"),
  camera = initial(),
  glass = lens(canvas);
const stops = list("stops"),
  seek = input("seek"),
  view = list("view");
let pair: Tape[] = [],
  side = 0,
  run: Study,
  tape: Tape,
  pin: Pick | undefined;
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
  const layer = list("layer").value as Layer;
  glass.draw(
    run,
    tape,
    camera,
    view.value === "follow",
    layer,
    input("trails").checked,
    pin,
  );
  el("key").innerHTML = [...legends[layer], ["#ffed91", "Signal"]]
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
    "Tick " +
    t.toLocaleString("en-US") +
    (tape.cfg.fork && t > FORK
      ? tape.cfg.convention === "reverse"
        ? " · Reversed"
        : " · Random"
      : "");
  stops.value = String(tape.stops.findLast((p) => p.tick <= t)!.tick);
  button("next").disabled = t === END;
  button("prev").disabled = !t;
  button("step").disabled = t === END;
  button("replay").disabled = !tape.story;
  inspect(tape, run, pin, go);
  scores(pair, side, t);
  activity(tape, t);
  timeline(tape, t);
  draw();
}
function pause() {
  playing = false;
  button("play").textContent = "Play";
}
function go(t: number) {
  pause();
  if (!run || run.now > t) run = new Study({ ...tape.cfg, detail: true });
  run.run(t);
  render();
}
function play(until = END, rate = Number(list("speed").value)) {
  if (run.now === END) go(0);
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
      budget -= steps;
      run.run(Math.min(stopAt, run.now + steps));
      if (run.now === stopAt) pause();
      render();
    }
  }
  requestAnimationFrame(loop);
}
function show(i: number, t: number, restart = false) {
  if (!restart && i === side) return;
  side = i;
  tape = pair[side];
  run = new Study({ ...tape.cfg, detail: true });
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
const names = {
  copy: "Inherit",
  erase: "Clear",
  blank: "No learning",
  negate: "Invert",
  evolve: "Evolving",
  neutral: "Neutral",
};
function load(cfg: Settings, control: Mode, example?: Example) {
  pause();
  el("error").hidden = true;
  try {
    const first = new Tape(cfg, example);
    const single = example === "early" || example === "build";
    const b = first.story?.b;
    const second =
      single && b
        ? new Tape(
            { ...cfg, reset: { edge: b.edge, tick: b.tick } },
            undefined,
            first.story,
          )
        : new Tape({ ...cfg, mode: control });
    pair = [first, second];
    button("mainSide").textContent = names[cfg.mode ?? "copy"];
    button("otherSide").textContent = single ? "Reset one" : names[control];
    el("seedLabel").textContent = "Seed " + cfg.seed;
    input("seed").value = String(cfg.seed);
    list("control").value = control;
    input("free").checked = !!cfg.free;
    list("water").value = cfg.convention ?? "stable";
    limit();
    el("tip").textContent =
      "¹ Open-port votes changed by memory. " +
      (single
        ? "Reset one clears only link " +
          b!.edge +
          " at birth. Toggle the two worlds at the same tick."
        : (cfg.fork
            ? "First forecasts count signal births after tick 1,200. "
            : "First forecasts count signal births after tick 480. ") +
          "Each column runs its own world.");
    const w = pair[0].story;
    show(
      0,
      single || example === "bridge"
        ? w!.bid!.tick
        : (w?.initial.tick ?? (cfg.fork ? 1201 : 600)),
      true,
    );
  } catch (e) {
    el("error").hidden = false;
    el("error").textContent = String(e);
    throw e;
  }
}
function limit() {
  const change = list("water").value !== "stable";
  const controls = list("control");
  // After the fork all mutations stop. The receiver starts off, so it
  // cannot evolve in the forked design.
  for (const op of controls.options)
    if (op.value === "neutral") op.disabled = change;
  if (change && controls.value === "neutral") controls.value = "erase";
}
list("water").onchange = limit;
el("form").onsubmit = (e) => {
  e.preventDefault();
  const convention = list("water").value as Convention,
    control = list("control").value as Mode;
  list("example").value = "custom";
  load(
    {
      seed: input("seed").valueAsNumber,
      mode: control === "neutral" ? "evolve" : "copy",
      convention,
      fork: convention !== "stable",
      relearn: true,
      free: input("free").checked,
    },
    control,
  );
};
list("example").onchange = () => {
  const name = list("example").value as Example;
  load(preset(name), "erase", name);
};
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
seek.oninput = () => go(+seek.value);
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
  requested && Object.hasOwn(examples, requested)
    ? (requested as Example)
    : "lesson";
list("example").value = opening;
load(preset(opening), "erase", opening);
requestAnimationFrame(loop);
