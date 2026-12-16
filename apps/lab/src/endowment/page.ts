import "../theme-core.ts";
import results from "./evidence.json";
import { orbit } from "../nacre/orbit.ts";
import { aquarium, initial } from "../wake/lens.ts";
import { N } from "../wake/water.ts";
import { Replay } from "./replay.ts";
import type { Mode } from "./film.ts";
import type { Trial } from "./tank.ts";

const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const show = (id: string, v: string) => (el(id).textContent = v);
const input = (id: string) => el<HTMLInputElement>(id);
const select = (id: string) => el<HTMLSelectElement>(id);
const tank = el<HTMLCanvasElement>("tank");
const lens = aquarium(tank),
  cam = initial(),
  seek = input("seek");
const fmt = (n: number) => n.toLocaleString("en-US");
let run: Replay,
  playing = false,
  last = 0,
  fraction = 0;
const cases: Record<string, [number, number, number, boolean, boolean]> = {
  stack: [1152, 45, 200, false, false],
  loops: [1104, 45, 200, false, false],
  mutation: [1111, 45, 200, true, false],
  calm: [1105, 45, 0, false, false],
  wild: [1501, 45, 200, true, true],
};
for (const id of ["stack", "loop"])
  for (let n = 0; n < 5; n++) select(id).add(new Option(String(n), String(n)));
function config(): Trial {
  return {
    seed: input("seed").valueAsNumber,
    q: +select("q").value,
    hazard: +select("hazard").value,
    mode: ["rinse", "drain"].includes(select("mode").value)
      ? "paid"
      : (select("mode").value as Mode),
    stack: +select("stack").value,
    loop: +select("loop").value,
    swap: true,
    mutate: input("mutation").checked,
    layout: input("loose").checked ? "loose" : "race",
  };
}
function evidence() {
  const shared = select("definition").value === "shared";
  const equal = select("series").value === "equal";
  const series = equal ? results.equal : results.selected;
  const data = shared ? series.coveredC : series.c;
  const grains = series.seeds * 2 * 24;
  show("sample", series.seeds + " seeds · both placements");
  const bars = el("bars");
  bars.replaceChildren();
  const max = Math.max(...data.flat());
  for (const [j, counts] of data.entries()) {
    const column = document.createElement("div");
    const title = document.createElement("h3");
    title.textContent = [
      equal ? "Calm · spending allowed" : "Calm · no spending",
      "High wear · 45 units",
      "High wear · 72 units",
    ][j];
    column.append(title);
    for (const [i, n] of counts.entries()) {
      const m = document.createElement("div");
      m.className = "meter";
      m.title = n + " handoffs from " + fmt(grains) + " initial grains";
      m.innerHTML =
        (i ? "Loops" : "Stack") +
        '<div><i style="width:' +
        (n / max) * 100 +
        '%"></i></div><b>' +
        ((100 * n) / grains).toFixed(2) +
        "</b>";
      column.append(m);
    }
    bars.append(column);
  }
  show(
    "summary",
    (equal
      ? "Both sides started at the same rate, cycling through 0–4 with mutation enabled. "
      : "The two starting rates were selected separately in training. Mutation was off. ") +
      "Each side used " +
      fmt(grains) +
      " grains across " +
      2 * series.seeds +
      " races. " +
      (shared
        ? "Allowing overlapping signals makes the lead at 45 units uncertain. The stack still leads at 72."
        : "Loops lead in calm water. Paid shelter reverses that result under high wear."),
  );
}
function scoreboard() {
  const r = run.current,
    f = r.film;
  const scores = el("scores");
  const row = (name: string, a: number, b: number, large = false) => {
    const tag = large ? "strong" : "b";
    return (
      "<div><span>" +
      name +
      "</span><" +
      tag +
      ">" +
      fmt(a) +
      "</" +
      tag +
      "><" +
      tag +
      ">" +
      fmt(b) +
      "</" +
      tag +
      "></div>"
    );
  };
  if (run.loose) {
    scores.innerHTML =
      "<div><span>Whole tank</span><em>Now</em><em>Total</em></div>" +
      row("Film charge", f.depth.reduce((n, x) => n + x, 0) / 2, f.paid) +
      row("Links", r.w.bonds.size, f.built) +
      row(
        "Signals",
        r.w.sea.packets.length,
        r.w.records.filter((e) => e.complete).length,
      ) +
      row(
        "Rate changes",
        [...r.w.sea.bonded].filter((k) => f.isMutant(k)).length,
        f.changes,
      );
    show(
      "rule",
      "Film shows charge still in the water. Link totals include lost contacts. Signal totals count full discharges. The last row counts new mutations still bound and all mutations since the start.",
    );
    return;
  }
  const a = run.stats(0),
    b = run.stats(1);
  scores.innerHTML =
    '<div><span>Planted lines</span><em><i></i>Stack</em><em><i class="orange"></i>Loops</em></div>' +
    row("Initial releases", a.a, b.a) +
    row("First handoffs", a.b, b.b) +
    row("Second handoffs", a.c, b.c, true) +
    row("Charge harvested", a.income, b.income) +
    row("Charge spent", a.paid, b.paid) +
    row("Copied mutations", a.repeated, b.repeated);
  show(
    "rule",
    "Each side starts with 24 grains. Charge totals follow the original links until they disappear.",
  );
}
function track() {
  const cv = el<HTMLCanvasElement>("events"),
    c = cv.getContext("2d")!;
  const w = cv.clientWidth,
    h = cv.clientHeight,
    d = Math.min(devicePixelRatio, 2);
  cv.width = Math.round(w * d);
  cv.height = Math.round(h * d);
  c.setTransform(d, 0, 0, d, 0, 0);
  const x = (t: number) => 8 + ((w - 16) * t) / run.finish;
  c.fillStyle = "#968d7e35";
  for (const y of run.loose ? [14] : [7, 21]) c.fillRect(8, y - 1, w - 16, 2);
  for (const m of run.markers) {
    const y = run.loose ? 14 : m.side ? 21 : 7;
    c.fillStyle = m.side ? "#dc693d" : "#128575";
    c.globalAlpha = m.tick > run.now ? 0.52 : 1;
    c.beginPath();
    c.arc(x(m.tick), y, 3.5 + m.stage, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
  c.fillStyle = getComputedStyle(el("caption")).color;
  c.fillRect(x(run.now) - 1, 0, 2, h);
}
function render() {
  if (!run) return;
  const r = run.current,
    s = r.w.sea;
  const view = select("view").value;
  const scene =
    view === "auto"
      ? run.paths.reduce((a, b) => (a.length >= b.length ? a : b))
      : (run.paths[Number(view)] ?? []);
  const u =
    view === "auto" && scene.length
      ? Math.min(1, Math.max(0, (run.now - scene[0].tick + 30) / 25))
      : 0;
  const followWeight = u * u * (3 - 2 * u);
  const field = input("film").checked
    ? Uint16Array.from({ length: N }, (_, i) => r.film.cover(i))
    : undefined;
  lens(
    { w: r.w, now: s.t, scene, expected: undefined },
    { ...cam, zoom: cam.zoom * (1 + 0.37 * followWeight) },
    view !== "full",
    true,
    {
      followWeight: view === "auto" ? followWeight : undefined,
      links: [],
      missing: [],
      colours: run.layer(),
      field,
      ceiling: r.film.q,
    },
  );
  show("clock", "Tick " + fmt(s.t) + " / " + fmt(run.finish));
  seek.value = String(s.t);
  el<HTMLButtonElement>("step").disabled = s.t >= run.finish;
  let note = "";
  const next = run.markers
    .filter((m) => m.tick > s.t)
    .sort((a, b) => a.tick - b.tick)[0];
  if (run.loose)
    note = run.scene.length
      ? "A " +
        run.scene[0].edges.length +
        "-link structure arose without planting. The three marks follow its exact handoffs."
      : "No verified three-step sequence in this window. All links grew from loose grains.";
  else if (next)
    note =
      (next.side ? "Loops" : "Stack") +
      " · " +
      [
        "an original structure fires",
        "a fresh copy fires",
        "a second copy fires",
      ][next.stage] +
      " at tick " +
      next.tick +
      ". The two tracks mark releases from the planted lines.";
  else
    note =
      "No further verified releases from the planted lines in this window. The rest of the tank keeps changing.";
  show("caption", note);
  track();
  scoreboard();
}
function play(on: boolean) {
  playing = on;
  fraction = 0;
  last = performance.now();
  show(
    "play",
    playing ? "Pause" : run?.now === run?.finish ? "Replay" : "Play",
  );
}
function jump(t: number) {
  run.seek(t);
  play(false);
  render();
}
function toggle() {
  if (run.now === run.finish) jump(0);
  play(!playing);
}
function fit() {
  const w = tank.clientWidth,
    h = tank.clientHeight;
  const pair =
    Math.min(w / 10, h / 7.35) / Math.min(w / (w < 560 ? 6 : 10), h / 7.6);
  Object.assign(cam, initial(), {
    yaw: 0.13,
    pitch: 0.35,
    zoom: ["auto", "pair"].includes(select("view").value)
      ? pair
      : select("view").value === "full"
        ? 1
        : 1.25,
  });
}
function start(example = false) {
  play(false);
  try {
    const cfg = config();
    const choice = select("mode").value;
    run = new Replay(
      cfg,
      choice === "rinse" || choice === "drain" ? choice : undefined,
    );
    el("error").hidden = true;
    show("seedStamp", "Seed " + cfg.seed);
    show("scoreTitle", run.loose ? "Open water" : "Live score");
    show(
      "tip",
      choice === "rinse"
        ? "Clear the whole tank’s film once when the stack fires. Keep future payments."
        : choice === "drain"
          ? "After the stack fires, discard all new film. Every link still pays."
          : "Each link can spend charge every tick. Higher rates protect the water but delay firing.",
    );
    seek.max = String(run.finish);
    const jumps = el("jumps"),
      view = select("view");
    view.options[2].text = run.loose ? "Follow sequence" : "Follow stack";
    view.options[3].hidden = run.loose;
    view.options[0].hidden = run.loose;
    for (const i of [0, 1])
      view.options[2 + i].disabled = !run.paths[i]?.length;
    view.options[4].hidden = run.loose;
    view.value = run.loose ? "full" : "auto";
    jumps.replaceChildren();
    for (const [i, path] of run.paths.entries()) {
      if (!path.length) continue;
      const b = document.createElement("button");
      b.textContent = run.loose
        ? "See sequence"
        : i
          ? "See loops"
          : "See stack";
      b.onclick = () => {
        view.value = String(i);
        fit();
        jump(Math.max(0, path[0].tick - 10));
      };
      jumps.append(b);
    }
    const next = document.createElement("button");
    next.textContent = "Next release";
    if (run.markers.length) {
      next.onclick = () => {
        const m = run.markers
          .filter((m) => m.tick > run.now)
          .sort((x, y) => x.tick - y.tick)[0];
        jump(m?.tick ?? run.finish);
      };
      jumps.append(next);
    }
    el("key").hidden = run.loose;
    fit();
    jump(
      run.loose && run.scene.length ? run.scene[0].tick - 1 : example ? 96 : 0,
    );
  } catch (e) {
    console.error(e);
    el("error").hidden = false;
    show("error", "Unable to run this tank. " + String(e));
  }
}
function rates() {
  for (const option of select("mode").options) {
    if (option.value === "rinse" || option.value === "drain") {
      option.disabled = input("loose").checked;
      if (option.disabled && option.selected) select("mode").value = "paid";
    }
  }
  select("stack").disabled = select("loop").disabled = input("loose").checked;
}
function example() {
  const [seed, q, wear, mutate, loose] = cases[select("example").value];
  input("seed").value = String(seed);
  select("q").value = String(q);
  select("hazard").value = String(wear);
  input("mutation").checked = mutate;
  input("loose").checked = loose;
  select("mode").value = wear ? "paid" : "off";
  select("stack").value = q === 45 ? "2" : "3";
  select("loop").value = "3";
  rates();
  start(true);
}
function frame(now: number) {
  if (playing && !document.hidden) {
    fraction +=
      (Math.min(180, Math.max(0, now - last)) * Number(select("speed").value)) /
      1000;
    const n = Math.floor(fraction);
    fraction -= n;
    if (n) {
      run.seek(Math.min(run.finish, run.now + n));
      if (run.now === run.finish) play(false);
      render();
    }
  }
  last = now;
  requestAnimationFrame(frame);
}
orbit(tank, cam, render, toggle);
el("plus").onclick = () => {
  cam.zoom = Math.min(3.8, cam.zoom * 1.22);
  render();
};
el("minus").onclick = () => {
  cam.zoom = Math.max(0.35, cam.zoom / 1.22);
  render();
};
el("fit").onclick = select("view").onchange = () => {
  fit();
  render();
};
el("start").onclick = () => jump(0);
el("end").onclick = () => jump(run.finish);
el("step").onclick = () => jump(Math.min(run.finish, run.now + 1));
el("play").onclick = toggle;
seek.oninput = () => jump(seek.valueAsNumber);
input("film").onchange = render;
el("settings").oninput = () => {
  rates();
  play(false);
  select("example").value = "custom";
  show("tip", "Pending changes. Run to restart with these settings.");
};
el("settings").onsubmit = (e) => {
  e.preventDefault();
  start();
};
select("example").onchange = example;
select("series").onchange = select("definition").onchange = evidence;
el("help").onclick = () => {
  play(false);
  el<HTMLDialogElement>("notes").showModal();
};
el("close").onclick = () => el<HTMLDialogElement>("notes").close();
window.addEventListener("resize", () => {
  fit();
  render();
});
const id = new URLSearchParams(location.search).get("case");
if (id && Object.hasOwn(cases, id)) select("example").value = id;
example();
evidence();
requestAnimationFrame(frame);
