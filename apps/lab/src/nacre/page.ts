import { query, integer, address, MAX_AGE } from "./address.ts";
import { orbit } from "./orbit.ts";
import { comparison } from "./comparison.ts";
import "../theme-core.ts";
import { balance, liquid, solid, step, type Bed } from "./kernel.ts";
import {
  experiment,
  PERIOD,
  WRITE,
  residual,
  stage,
  type Control,
} from "./protocol.ts";
import { inspect } from "./graph.ts";
import { tidepool } from "./source.ts";
import { compare, lift, openWater } from "./water.ts";
import { aquarium, center, resetLens, tint } from "./render.ts";
import { diagram } from "./diagram.ts";
import { Playback } from "./run.ts";

const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const button = (id: string) => el<HTMLButtonElement>(id);
const input = (id: string) => el<HTMLInputElement>(id);
const select = (id: string) => el<HTMLSelectElement>(id);
const fmt = (n: number) => n.toLocaleString("en-US");
function show(id: string, value: string | number) {
  const text = typeof value === "number" ? fmt(value) : value;
  if (el(id).textContent !== text) el(id).textContent = text;
}
const seed = input("seed"),
  source = select("source"),
  mode = select("mode"),
  seek = input("seek");
const glass = input("glass"),
  tank = el<HTMLCanvasElement>("tank"),
  layer = select("layer");
const render = aquarium(tank),
  camera = resetLens();
const labels = ["Source", "First bath", "Second bath", "Third bath"];
const descriptions: Record<Control, string> = {
  move: "Move and turn the whole trace between baths. All original matter stays behind.",
  stay: "Keep the trace at the same coordinates when the water changes.",
  turn: "Turn the band beneath the top ring by one step on the first transfer. Keep the same charge.",
  scramble:
    "Shuffle charge within each height and patch type. The amount stays the same.",
  blank:
    "Remove all charge before fresh matter enters. Bare collisions can still stick.",
  delay:
    "Wait another 140 ticks with the bed empty. Every mark has time to fade.",
};
const recordNames: Record<string, string> = {
  "22": "Tidepool",
  "33": "Rival",
  "23": "Mixed",
};
let play = true,
  speedBudget = 0,
  run: Playback | null = null,
  sea: Bed | null = null,
  reference = "22";

function pause() {
  play = false;
  speedBudget = 0;
}
function move(t: number) {
  pause();
  run?.seek(t);
  redraw();
}
function launch(test: Playback | null, auto: boolean, preserve = false) {
  pause();
  run = test;
  play = auto;
  if (!preserve) {
    Object.assign(camera, resetLens());
    layer.value = "all";
  }
  el("error").hidden = true;
  el("signature").hidden = !!sea;
  el("passages").hidden = !!sea;
  el("wild").hidden = !sea;
  el("transport").hidden = !run;
  button("lift").hidden = !!run;
  button("resume").hidden = !run;
  el("rows").replaceChildren();
  el("stops").replaceChildren();
  if (test) {
    seek.max = String(test.end);
    for (let i = 0; i <= test.start.n; i++) {
      const btn = document.createElement("button");
      btn.onclick = () => move(i * PERIOD);
      const name = document.createElement("span"),
        dot = document.createElement("i");
      dot.style.background = "hsl(" + tint(i) + " 66% 62%)";
      name.append(dot, labels[i]);
      btn.append(name, document.createElement("b"));
      el("rows").append(btn);
      const stop = document.createElement("button");
      stop.textContent = i ? ["", "First", "Second", "Third"][i] : "Source";
      stop.dataset.t = String(i * PERIOD);
      stop.onclick = () => move(i * PERIOD);
      el("stops").append(stop);
      if (i < test.start.n) {
        const empty = document.createElement("button");
        const t = i * PERIOD + WRITE + 6;
        empty.textContent = "Empty " + (i + 1);
        empty.dataset.t = String(t);
        empty.onclick = () => move(t);
        el("stops").append(empty);
      }
    }
  }
  redraw();
}
function options() {
  mode.disabled = source.value === "sea";
  show(
    "description",
    mode.disabled
      ? "Start without a donor. Lift the network out whenever you want to test what it leaves behind."
      : descriptions[mode.value as Control],
  );
}
function plant(auto = true) {
  if (!seed.reportValidity()) return;
  options();
  const key = Number(seed.value);
  if (source.value === "sea") {
    sea = openWater(key);
    launch(null, auto);
  } else {
    sea = null;
    reference = source.value === "22" ? tidepool() : "33";
    launch(
      new Playback(experiment(reference, key, mode.value as Control, 3)),
      auto,
    );
  }
}
function harvest(auto: boolean, t = 0, preserve = false) {
  if (!sea) return;
  const experiment = lift(sea, sea.seed);
  experiment.glass = glass.checked;
  const test = new Playback(experiment);
  test.seek(t);
  launch(test, auto, preserve);
}

function redraw() {
  const w = run?.state,
    b = w?.bed ?? sea;
  if (!b) return;
  const t = run?.now ?? b.time;
  const writing = w && stage(w) === "print",
    empty = w && stage(w) === "drain";
  const batch = w ? w.round + Number(!writing) : 0;
  const observed = inspect(b.bonds);
  const count = solid(b),
    loose = liquid(b),
    marks = b.trace.reduce((n, v) => n + Number(v > 0), 0);
  const done = run && run.now === run.end;
  const edited = !!run?.edited;
  const target = edited ? "23" : reference;
  const params: Record<string, string | number> = {
    seed: sea?.seed ?? w!.seed,
    tick: t,
  };
  let label = "Seed " + params.seed + " · ";
  if (sea) {
    params.source = "sea";
    params.age = sea.time;
    params.glass = Number(glass.checked);
    label += "Open water · " + fmt(sea.time);
    if (w) {
      params.water = 1;
      label += w.glass ? " · Walls adjusted" : " · Standard walls";
    }
  } else if (w) {
    params.source = reference;
    params.mode = w.mode;
    if (edited) params.edit = 1;
    label +=
      recordNames[reference] +
      " · " +
      mode.querySelector("option[value=" + w.mode + "]")!.textContent +
      (edited ? " · Edited" : "");
  }
  address("active", label, sea && sea.time > MAX_AGE ? null : params, !play);
  const delta = w ? residual(w) : balance(b);
  const pose = w?.at;
  render(
    b,
    camera,
    batch,
    t,
    layer.value as "solid" | "all" | "trace",
    !!sea || modeInView() === "scramble",
    center(pose?.q ?? 0, pose?.r ?? 0),
  );
  show("play", play ? "Pause" : done ? "Replay" : "Play");
  button("play").classList.toggle("active", play);
  button("step").disabled = !!done;
  show("clock", "Tick " + fmt(t));
  show("bound", count);
  show("links", observed.edges);
  show("retired", w?.spent ?? 0);
  show("stock", w?.sealed ?? 0);
  show("charge", marks);
  show("loose", loose);
  show("check", "Residual " + delta);
  show(
    "ledger",
    fmt(w?.total ?? b.units) +
      " units in all. Retired matter is sealed off. Charge carries no matter.",
  );
  el("hue").style.background = empty
    ? "#ffde7d"
    : "hsl(" + tint(batch) + " 80% 67%)";
  if (sea) {
    show(
      "counts",
      "Original tank at tick " +
        fmt(sea.time) +
        " · " +
        fmt(sea.born) +
        " links formed · " +
        fmt(sea.lost) +
        " lost.",
    );
  }
  if (!w || !run) {
    show("phase", "Open water");
    show(
      "status",
      observed.edges +
        " links · " +
        observed.components +
        " groups · " +
        observed.rings +
        " simple rings",
    );
    show(
      "detail",
      "Drag to orbit. Scroll to zoom. Let a network form and test its trace in fresh water.",
    );
    return;
  }
  seek.value = String(t);
  const ph = stage(w);
  const washed = w.local === PERIOD;
  const score = observed.code;
  const prefix = labels[batch];
  const state =
    edited && t === PERIOD
      ? "Edited by hand"
      : ph === "print"
        ? "Writing charge"
        : ph === "drain"
          ? "No matter present"
          : ph === "read"
            ? "Assembling"
            : washed
              ? "Measured"
              : "Trace removed";
  show("phase", empty ? "Empty chamber" : prefix + " · " + state);
  show(
    "status",
    layer.value === "trace"
      ? "Trace only · " + marks + " charged patches"
      : layer.value === "solid"
        ? "Bonds only · " + observed.edges + " links"
        : empty
          ? "0 grains · " + marks + " charged patches remain"
          : writing
            ? count +
              " grains · " +
              observed.edges +
              " links · " +
              marks +
              " patches"
            : washed
              ? count + " grains · " + observed.edges + " links · 0 patches"
              : ph === "stand"
                ? "Standing without the trace · " +
                  (PERIOD - w.local) +
                  " ticks left"
                : count + " grains bound · " + loose + " loose",
  );
  const overlap = sea ? compare(sea.bonds, b.bonds) : null;
  if (overlap)
    show(
      "detail",
      empty
        ? "The old bath is sealed. Only charge is present."
        : overlap[2] +
            " of " +
            overlap[0] +
            " original links at the same addresses · " +
            (overlap[1] - overlap[2]) +
            " extra. Changing the wall setting reruns from the same network.",
    );
  else
    show(
      "detail",
      empty
        ? "No grain or bond has crossed. The gold diamonds are all that survives."
        : writing
          ? "Links charge shared patches. Drag to orbit, or scroll to zoom."
          : ph === "read"
            ? "New grains meet over the trace. The old matter is out of reach."
            : washed
              ? "Measured after 32 ticks without charge. Every bonded fragment counts."
              : "The old trace has been erased. The new structure has to hold together alone.",
    );
  if (!sea) {
    diagram(el<HTMLCanvasElement>("map"), w, batch);
    show(
      "result",
      score
        ? (recordNames[score] ?? score)
        : empty
          ? "Empty"
          : washed
            ? "No match"
            : "Incomplete",
    );
    el("result").classList.toggle("good", score === target);
    show(
      "explanation",
      empty
        ? "These ring positions are empty. Gold charge in the chamber can still influence the next links."
        : "Top views of the middle rings. Count the shortest path between orange bridge sites along each rim.",
    );
    [...el("rows").children].forEach((row, i) => {
      const current = batch === i && !empty;
      const at = run!.recorded(i);
      const r = at && i * PERIOD <= t ? inspect(at.bed.bonds) : null;
      if (i === 1)
        row.firstElementChild!.lastChild!.textContent = edited
          ? "First bath · edited"
          : "First bath";
      row.setAttribute("aria-current", current ? "step" : "false");
      row.lastElementChild!.textContent = r
        ? r.code
          ? r.code.split("").join(" + ")
          : "No match"
        : current
          ? "Growing"
          : "Jump →";
    });
    const eligible = run.canEdit && reference === "22";
    button("edit").disabled = !eligible;
    show("edit", edited ? "Undo bridge move" : "Move one bridge");
    show(
      "editnote",
      edited
        ? "The first bath rebuilt 2 + 2. The edit changes it to 2 + 3. Watch what the next two baths inherit."
        : eligible
          ? "Jump to the first replacement and move its top bridge one step. The original charge is already gone."
          : "The edit needs a complete 2 + 2 first replacement in the expected position. Try Tidepool with seed 1 and a moved trace.",
    );
  }
  for (const btn of el("stops").children) {
    const k = Number(btn.getAttribute("data-t"));
    btn.setAttribute(
      "aria-current",
      (empty && Math.abs(t - k) < WRITE && k % PERIOD !== 0) ||
        (!empty && k === batch * PERIOD)
        ? "step"
        : "false",
    );
  }
}
function modeInView() {
  return run?.state.mode;
}
button("edit").onclick = () => {
  if (!run || !run.canEdit) return;
  pause();
  run.toggle();
  redraw();
};
button("start").onclick = () => plant();
button("lift").onclick = () => harvest(true);
glass.onchange = () => {
  if (run && sea) harvest(false, run.now, true);
  else redraw();
};
button("resume").onclick = () => launch(null, false);
source.onchange = mode.onchange = options;
button("play").onclick = () => {
  if (run && run.now === run.end) run.seek(0);
  play = !play;
  speedBudget = 0;
  redraw();
};
button("rewind").onclick = () => {
  if (run) move(0);
  else if (sea) {
    pause();
    sea = openWater(sea.seed);
    redraw();
  }
};
button("step").onclick = () => {
  if (run) move(run.now + 1);
  else if (sea) {
    pause();
    step(sea, "sea");
    redraw();
  }
};
seek.oninput = () => move(Number(seek.value));
layer.onchange = redraw;
button("guide").onclick = () => el<HTMLDialogElement>("notes").showModal();
button("close").onclick = () => el<HTMLDialogElement>("notes").close();
button("reset").onclick = () => {
  Object.assign(camera, resetLens());
  redraw();
};
function zoom(f: number) {
  camera.zoom = Math.max(0.5, Math.min(3.8, camera.zoom * f));
  redraw();
}
button("in").onclick = () => zoom(1.2);
button("out").onclick = () => zoom(1 / 1.2);
orbit(tank, camera, redraw, () => button("play").click());
new ResizeObserver(redraw).observe(tank);
window.addEventListener("browser-life-theme-change", redraw);
document.fonts.ready.then(redraw);
let last = performance.now();
function frame(now: number) {
  try {
    const speed = Number(select("speed").value);
    speedBudget = play
      ? Math.min(80, speedBudget + (Math.min(100, now - last) * speed) / 1000)
      : 0;
    last = now;
    if (speedBudget >= 1) {
      const n = Math.floor(speedBudget);
      speedBudget -= n;
      if (run) {
        run.seek(run.now + n);
        if (run.now === run.end) pause();
      } else if (sea) for (let i = 0; i < n; i++) step(sea, "sea");
      redraw();
    }
  } catch (error) {
    fail(String(error));
    console.error(error);
  }
  requestAnimationFrame(frame);
}
function fail(message: string) {
  pause();
  el("error").hidden = false;
  show("error", "Playback stopped. " + message);
}
window.addEventListener("error", (e) => fail(e.message));
if (query.has("after")) {
  el("bench").hidden = true;
  el("duo").hidden = false;
  el("afterNotes").hidden = false;
  const flip = el<HTMLAnchorElement>("switch");
  flip.href = "?baths";
  flip.textContent = "Three baths";
  document.querySelector(".intro")!.textContent =
    "After 400 ticks in open water, remove all matter. What comes back in two identical baths with differently placed traces?";
  comparison();
} else {
  const water = query.has("water");
  source.value = water ? "sea" : (query.get("source") ?? "22");
  if (!source.value) source.value = "22";
  mode.value = query.get("mode") ?? "move";
  if (!mode.value) mode.value = "move";
  glass.checked = !!integer("glass", Number(water), 1);
  seed.value = String(integer("seed", water ? 59 : 1, 2147483647, 1));
  if (source.value === "sea") {
    options();
    sea = openWater(+seed.value, integer("age", water ? 400 : 0, MAX_AGE));
    if (water) harvest(false, integer("tick", PERIOD * 2, PERIOD * 2));
    else launch(null, !query.has("tick"));
  } else {
    plant(!query.has("tick"));
    if (query.has("edit")) button("edit").click();
    if (query.has("tick")) move(integer("tick", 0, 3 * PERIOD));
  }
  requestAnimationFrame(frame);
}
