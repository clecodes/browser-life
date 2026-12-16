import "../theme-core.ts";
import { orbit } from "../nacre/orbit.ts";
import { aquarium, initial } from "../wake/lens.ts";
import { N } from "../wake/water.ts";
import { examples, Replay, scores } from "./replay.ts";
import { MIX, type Trial } from "./start.ts";
import data from "./evidence.json";

const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const input = (id: string) => el<HTMLInputElement>(id);
const choice = (id: string) => el<HTMLSelectElement>(id);
const show = (id: string, x: string) => (el(id).textContent = x);
const fmt = (x: number) => x.toLocaleString("en-US");
const tank = el<HTMLCanvasElement>("tank"),
  cam = initial(),
  lens = aquarium(tank);
const view = choice("view"),
  seek = input("seek");
let runs: Replay[],
  side = 0,
  playing = false,
  last = 0,
  progress = 0;
const current = () => runs[side];
const loose = () => current().cfg.perLayer === 0;
let marks: { t: number; label: string; desc: string }[] = [];
function evidence() {
  const chart = el("chart"),
    mode = choice("metric").value;
  chart.replaceChildren();
  function bar(name: string, x: number, max: number, value: string) {
    const line = document.createElement("div");
    line.className = "meter";
    line.innerHTML =
      "<span>" +
      name +
      '</span><div><i style="width:' +
      (100 * x) / max +
      '%"></i></div><b>' +
      value +
      "</b>";
    chart.append(line);
  }
  if (mode === "pair") {
    show("question", "Did both partners make it through two handoffs?");
    show("sample", data.pairs + " matched pairs");
    data.pair.forEach((x, i) =>
      bar(
        ["One real link", "Same cost, no link", "Motion only"][i],
        x,
        data.pairs,
        x + " / " + data.pairs,
      ),
    );
    show(
      "summary",
      "Both partners paid once. Of the 93 pairs that left copies of both rings with a working link, 89 did so in a shared discharge. The tether only constrained movement during drift.",
    );
  } else if (mode === "storm") {
    show("question", "Second handoffs from inactive founders");
    show("sample", "256 seeds · mixing noise");
    data.storm.forEach((x, i) =>
      bar(
        [
          "Joining allowed",
          "Joining blocked",
          "Pay without linking",
          "Redraw check",
        ][i],
        x,
        Math.max(...data.storm),
        fmt(x),
      ),
    );
    show(
      "summary",
      "All original links started inactive. Random flips and paid joining both stopped at tick 72. Redrawing adhesion at birth left the total unchanged. Later assemblies could inherit the structure without using the bit again.",
    );
  } else if (mode === "trait") {
    show("question", "How common was the adhesion bit?");
    show("sample", "384 seeds · mixed starts");
    data.trait.forEach(([x, n], i) =>
      bar(
        [
          "Start",
          "First handoff",
          "Second handoff",
          "Redrawn at second",
          "Blocked at second",
        ][i],
        x,
        n,
        ((100 * x) / n).toFixed(1) + "%",
      ),
    );
    show(
      "summary",
      "Half the starting rings could join. They left more copies even when every new link drew a random bit. Selection among the founders could explain the rise in active bits. Passing the bit on gave no clear extra gain in copies.",
    );
  } else {
    show("question", "Second handoffs per 100 starting grains");
    show("sample", "384 seeds · high wear");
    data.yield.forEach((x, i) =>
      bar(
        [
          "Joining allowed",
          "Joining blocked",
          "Pay without linking",
          "Joining until tick 72",
        ][i],
        x,
        Math.max(...data.yield),
        ((x * 100) / (384 * 48)).toFixed(2),
      ),
    );
    show(
      "summary",
      "Each tank started with 48 grains in eight rings. Three rings firing together count as three ring copies and one discharge. The gain in ring copies was clear. The change in the number of separate discharges was uncertain.",
    );
  }
}
function scoreboard() {
  const looseRows = runs.map((r) => r.current);
  const values = runs.map((r) => scores(r.current));
  const div = el("scores");
  div.replaceChildren();
  const row = (key: string, values: (number | string)[], strong = false) => {
    const line = document.createElement("div"),
      tag = strong ? "strong" : "b";
    line.innerHTML =
      "<span>" +
      key +
      "</span>" +
      values
        .map(
          (v, i) =>
            "<" +
            tag +
            ' class="' +
            (i === side ? "current" : "") +
            '">' +
            (typeof v === "number" ? fmt(v) : v) +
            "</" +
            tag +
            ">",
        )
        .join("");
    div.append(line);
  };
  const other = runs[1].cfg.mode;
  row("At this tick", [
    "Allow",
    other === "pin" ? "Tether" : other === "sham" ? "Debit" : "Block",
  ]);
  if (loose()) {
    row(
      "Bound links",
      looseRows.map((t) => t.w.bonds.size),
    );
    row(
      "Paid contacts",
      looseRows.map((t) => t.connections.length),
    );
    row(
      "Bit flips",
      looseRows.map((t) => t.film.mutations),
    );
    row(
      "Full discharges",
      looseRows.map((t) => t.w.records.filter((e) => e.complete).length),
    );
    show(
      "rule",
      "Unplanted water has no founding rings to score. Discharges include every size of structure.",
    );
  } else {
    row(
      "New partnerships",
      values.map((v) => v.meetings),
    );
    row(
      "Original rims fired",
      values.map((v) => v.a),
    );
    row(
      "First handoffs",
      values.map((v) => v.b),
    );
    row(
      "Second handoffs",
      values.map((v) => v.c),
      true,
    );
    const first = runs[0].current.connections[0];
    if (runs[0].cfg.mode === "once" && first?.separate) {
      row(
        "Partners at second",
        looseRows.map(
          (t) =>
            first.pair.filter((id) =>
              t.motifs.some((m) => m.id === id && m.stage === 2),
            ).length + " / 2",
        ),
      );
    }
    row(
      "Exact assemblies",
      values.map((v) => v.exact),
    );
    row(
      "Joining charge",
      values.map((v) => v.pay),
    );
    if (current().cfg.mutate || current().cfg.stormNoise)
      row(
        "Copied mutations",
        values.map((v) => v.copied),
      );
    show(
      "rule",
      "An exact assembly includes the new connections and has fired twice more using fresh grains.",
    );
  }
  for (const [i, name] of ["active", "blocked"].entries())
    el(name).setAttribute("aria-pressed", String(i === side));
}
function track() {
  const r = current(),
    cv = el<HTMLCanvasElement>("events"),
    c = cv.getContext("2d")!,
    w = cv.clientWidth,
    d = Math.min(2, devicePixelRatio);
  cv.width = Math.round(w * d);
  cv.height = 20 * d;
  c.scale(d, d);
  const x = (t: number) => 8 + ((w - 16) * t) / r.stop;
  c.fillStyle = "#8e83764d";
  c.fillRect(8, 9, w - 16, 2);
  c.fillStyle = "#d69a3770";
  if (!r.cfg.still) c.fillRect(8, 6, x(MIX) - 8, 8);
  for (const event of marks.slice(1)) {
    c.fillStyle = event.t <= r.current.now ? "#168776" : "#68bdaa";
    c.beginPath();
    c.arc(x(event.t), 10, 5, 0, 2 * Math.PI);
    c.fill();
  }
  c.fillStyle = getComputedStyle(el("caption")).color;
  c.fillRect(x(r.current.now) - 1, 0, 2, 20);
}
function navigation() {
  const r = current();
  marks = [
    {
      t: 0,
      label: "Start apart",
      desc: "All eight founding loops are separate. No pair starts in contact.",
    },
  ];
  if (loose())
    marks[0] = {
      t: 0,
      label: "Start",
      desc: "All 2,400 grains start loose. The two tanks share the same currents and light.",
    };
  if (r.meetings.length) {
    const first = r.meetings[0];
    marks.push({
      t: first,
      label: "Connection",
      desc:
        "At tick " +
        first +
        " two separate loops each spent 16 charge on a connection.",
    });
  }
  r.scene.forEach((e, i) => {
    const motifs = r.selected.filter((m) => m.event === e);
    const exact = motifs.some((m) => m.exact && m.joined);
    const what = exact
      ? i === 0
        ? "New assembly"
        : "Exact copy " + i
      : i === 0
        ? "First release"
        : "Handoff " + i;
    marks.push({
      t: e.tick - 1,
      label: what,
      desc:
        what +
        " · " +
        motifs.length +
        " founding " +
        (motifs.length === 1 ? "rim" : "rims") +
        " in a " +
        e.edges.length +
        "-link structure. It fires at tick " +
        fmt(e.tick) +
        ".",
    });
  });
  marks.sort((a, b) => a.t - b.t);
  const jumps = el("jumps");
  jumps.replaceChildren();
  for (const m of marks) {
    const btn = document.createElement("button");
    btn.textContent = m.label;
    btn.title = "Tick " + fmt(m.t);
    btn.onclick = () => jump(m.t);
    jumps.append(btn);
  }
}
function draw() {
  if (!runs) return;
  const r = current(),
    t = r.current,
    h = t.now;
  const u =
    view.value === "follow" && r.scene.length
      ? Math.min(1, Math.max(0, (h - (r.meetings[0] ?? MIX) + 10) / 10))
      : 0;
  const bits = view.value === "bits";
  const colours = bits
    ? new Map([...t.w.sea.bonded].map((k) => [k, t.film.bit[k] ? 0 : 1]))
    : r.layer();
  const field = input("film").checked
    ? Uint16Array.from({ length: N }, (_, i) => t.film.cover(i))
    : undefined;
  const focus = r.focus();
  const zoom = cam.zoom * (1 + u * (tank.clientWidth < 560 ? 1.32 : 1.05));
  lens(
    { w: t.w, now: h, scene: [], expected: undefined },
    { ...cam, zoom },
    false,
    true,
    {
      links: [],
      missing: [],
      focus,
      followWeight: focus ? u : undefined,
      colours,
      field,
      ceiling: t.film.q,
    },
  );
  el("key").innerHTML =
    (bits
      ? '<span><i></i>Active</span><span><i class="orange"></i>Inactive</span>'
      : '<span><i></i><i class="orange"></i>Rings</span>') +
    '<span><i class="stem"></i>Vertical link</span><span><i class="gold"></i>Signal</span>';
  show("clock", "Tick " + fmt(h) + " / " + fmt(r.stop));
  seek.value = String(h);
  el<HTMLButtonElement>("step").disabled = h >= r.stop;
  const next = marks.find((m) => m.t >= h);
  const exact = marks.find((m) => m.t === h);
  let note =
    exact?.desc ??
    (next
      ? "Next · " + next.desc
      : loose()
        ? marks[0].desc
        : "The selected path has ended. The scores include every founder in the tank.");
  if (h === r.stop && !loose())
    note =
      "Final counts for this seed. Select a step above to revisit the path or switch tanks at the same tick.";
  show("caption", note);
  for (const [i, btn] of [...el("jumps").children].entries())
    btn.setAttribute("aria-current", String(marks[i] === exact));
  track();
  scoreboard();
}
function play(on: boolean) {
  playing = on;
  last = performance.now();
  progress = 0;
  show(
    "play",
    on
      ? "Pause"
      : runs && current().current.now === current().stop
        ? "Replay"
        : "Play",
  );
}
function update(t: number) {
  for (const r of runs) r.seek(t);
  draw();
}
function jump(t: number) {
  update(t);
  play(false);
}
function toggle() {
  if (current().current.now === current().stop) jump(0);
  play(!playing);
}
function fit() {
  Object.assign(cam, initial(), { yaw: 0.12, pitch: 0.36, zoom: 1.04 });
  draw();
}
function comparator(cfg: Trial) {
  const single = cfg.mode === "once";
  el("comparison").hidden = !single;
  const mode = single ? (choice("control").value as Trial["mode"]) : "off";
  show(
    "blocked",
    mode === "pin"
      ? "Tether only"
      : mode === "sham"
        ? "Pay only"
        : "Block joining",
  );
  return new Replay({ ...cfg, mode });
}
choice("control").onchange = () => {
  play(false);
  runs[1] = comparator(runs[0].cfg);
  runs[1].seek(runs[0].current.now);
  navigation();
  fit();
};
function run(cfg: Trial, example = false) {
  try {
    play(false);
    side = 0;
    choice("control").value = "pin";
    runs = [new Replay(cfg), comparator(cfg)];
    el("error").hidden = true;
    show("stamp", "Seed " + cfg.seed);
    view.value = loose() ? "full" : "follow";
    seek.max = String(current().stop);
    const mode =
      cfg.mode === "early"
        ? "Joining stops at tick 72."
        : cfg.mode === "once"
          ? "Only the first offer can form a link."
          : "New links are allowed throughout.";
    show(
      "tip",
      mode +
        (cfg.stormNoise
          ? " Random flips stop at tick 72."
          : " Each donor spends 16 charge.") +
        " Both tanks keep shared film.",
    );
    if (cfg.mode === "once") {
      choice("metric").value = "pair";
      evidence();
    }
    navigation();
    Object.assign(cam, initial(), { yaw: 0.12, pitch: 0.36, zoom: 1.04 });
    jump(example && current().scene.length ? current().scene[0].tick - 12 : 0);
  } catch (e) {
    console.error(e);
    el("error").hidden = false;
    show("error", "Unable to run the comparison. " + String(e));
  }
}
function example() {
  const cfg = examples[choice("example").value];
  input("seed").value = String(cfg.seed);
  choice("water").value = cfg.hazard === 0 ? "calm" : "wear";
  choice("start").value = cfg.perLayer === 0 ? "loose" : (cfg.start ?? "all");
  choice("mode").value = cfg.mode ?? "on";
  input("mutate").checked = !!cfg.mutate;
  input("noise").checked = !!cfg.stormNoise;
  input("split").checked = input("drift").checked = true;
  choice("metric").value = cfg.stormNoise
    ? "storm"
    : cfg.start === "mixed"
      ? "trait"
      : "yield";
  evidence();
  run(cfg, true);
}
el("form").oninput = () => {
  play(false);
  choice("example").value = "custom";
  show("tip", "Changes pending. Choose Run to restart both tanks.");
};
el("form").onsubmit = (e) => {
  e.preventDefault();
  const water = choice("water").value,
    start = choice("start").value;
  run({
    seed: input("seed").valueAsNumber,
    mode: choice("mode").value as Trial["mode"],
    perLayer: start === "loose" ? 0 : 2,
    start: start === "loose" ? "all" : (start as Trial["start"]),
    q: water === "hard" ? 72 : 45,
    hazard: water === "calm" ? 0 : 200,
    noSplit: !input("split").checked,
    mutate: input("mutate").checked,
    stormNoise: input("noise").checked,
    still: !input("drift").checked,
  });
};
for (const [i, id] of ["active", "blocked"].entries())
  el(id).onclick = () => {
    side = i;
    navigation();
    fit();
  };
choice("example").onchange = example;
choice("metric").onchange = evidence;
seek.oninput = () => jump(seek.valueAsNumber);
el("play").onclick = toggle;
el("step").onclick = () => jump(current().current.now + 1);
el("end").onclick = () => jump(current().stop);
el("plus").onclick = () => {
  cam.zoom = Math.min(4.2, cam.zoom * 1.25);
  draw();
};
el("minus").onclick = () => {
  cam.zoom = Math.max(0.55, cam.zoom / 1.25);
  draw();
};
el("fit").onclick = view.onchange = fit;
input("film").onchange = draw;
el("help").onclick = () => {
  play(false);
  el<HTMLDialogElement>("notes").showModal();
};
el("close").onclick = () => el<HTMLDialogElement>("notes").close();
function frame(now: number) {
  if (playing && !document.hidden) {
    progress +=
      (Math.max(0, Math.min(150, now - last)) * Number(choice("speed").value)) /
      1000;
    const n = Math.floor(progress);
    progress -= n;
    if (n) {
      update(Math.min(current().stop, current().current.now + n));
      if (current().current.now === current().stop) play(false);
    }
  }
  last = now;
  requestAnimationFrame(frame);
}
window.addEventListener("resize", draw);
orbit(tank, cam, draw, toggle);
const preset = new URLSearchParams(location.search).get("case");
if (preset && Object.hasOwn(examples, preset)) choice("example").value = preset;
example();
evidence();
requestAnimationFrame(frame);
