import "../../theme-core.ts";
import { orbit } from "../../nacre/orbit.ts";
import { aquarium, average, initial, type P } from "../../wake/lens.ts";
import { edges, heat, points, shift, sun } from "../../wake/water.ts";
import {
  arms,
  END,
  times,
  type Rhythm,
  type Transfer,
} from "../rhythm-types.ts";
import { rhythm } from "./12.ts";
import study from "../../../../../docs/programme/rounds/12/summary.json";
import { PORTS, histogram } from "../timing.ts";

const exampleSeed = 8;
const examples = new Map([
  [exampleSeed, 338],
  [2, 8416],
  [7, 8978],
]);
const half = END / 2;
const get = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const btn = (id: string) => get<HTMLButtonElement>(id);
const seed = get<HTMLInputElement>("seed"),
  arm = get<HTMLSelectElement>("arm"),
  story = get<HTMLSelectElement>("story");
const seek = get<HTMLInputElement>("seek"),
  tank = get<HTMLCanvasElement>("tank");
const paint = aquarium(tank),
  camera = initial();
const num = (n: number) => n.toLocaleString("en-US");
const ink = ["#ffc465", "#d5a5ff", "#60fac2", "#ff90a0"];
const roles = ["Source", "Copy", "Next copy", "Fourth"];
const timing = ["Hold", "Repair", "Let go"];
const labels: Record<string, string> = {
  evolve: "Evolve",
  random: "Random donor",
  shuffle: "Shuffle",
  frozen: "Frozen",
  clone: "No mutation",
  relay: "Relay",
};
const bits = (value: number) => [0, 1, 2].map((i) => (value >> i) & 1);
const code = (value: number) => bits(value).join("");
const schedule = (value: number) =>
  bits(value)
    .map((b, i) => timing[i] + " " + times[i][b])
    .join(" · ");
const order = [0, 4, 2, 6, 1, 5, 3, 7];
for (const i of order) labels["fixed" + i] = "Fixed " + code(i);
for (const key of arms) arm.add(new Option(labels[key], key));

// Saved observations stay separate from the user's single replay.
const opponent = get<HTMLSelectElement>("opponent");
for (const candidate of arms.slice(1))
  opponent.add(new Option(labels[candidate], candidate));
function compareStudy() {
  const other = opponent.value as keyof typeof study.arms;
  const row = (name: keyof typeof study.arms) => {
    const m = study.arms[name];
    return (
      "<tr><th>" +
      labels[name] +
      "</th><td>" +
      num(Math.round(study.n * m.repairs)) +
      "</td><td>" +
      num(Math.round(study.n * m.serial)) +
      "</td><td>" +
      (m.chance * 100).toFixed(2) +
      "%</td><td>" +
      m.efficiency.toFixed(2) +
      "</td></tr>"
    );
  };
  get("study-rows").innerHTML = row("evolve") + row(other);
  const pair =
    study.effects[("evolve-" + other) as keyof typeof study.effects].serial;
  get("contrast").textContent =
    "Evolve minus " +
    labels[other] +
    " averaged " +
    pair.mean.toFixed(2) +
    " late repeats per world. The unadjusted 95% paired interval runs from " +
    pair.low.toFixed(2) +
    " to " +
    pair.high.toFixed(2) +
    ".";
}
opponent.onchange = compareStudy;
opponent.value = "fixed6";
compareStudy();

let run: Rhythm,
  currentSeed = exampleSeed;
let busy = false,
  playing = false,
  last = 0,
  budget = 0,
  stop = END;
let focus: number | "auto" | "wide" = "auto";
let startMix: number[] = [];

const referenceDose = new Float64Array(END + 1);
let preview: Rhythm;
let referenceArm = "evolve";
const referenceName = () =>
  referenceArm === "evolve" ? "evolving" : labels[referenceArm];
type Scene = { ids: number[][]; births: number[][]; events: Transfer[] };
let scenes: Scene[] = [];
const scene = () => scenes[story.selectedIndex];
const clock = () => run.w.sea.t;
const active = () => arm.value !== "relay";
const suppress = get<HTMLInputElement>("suppress");
const isMutation = () =>
  currentSeed === 7 &&
  scene()?.events.at(-1)?.released === 8978 &&
  scene()?.ids.at(-1)?.[0] === 367;
const control = () => arm.value !== referenceArm || suppress.checked;
const ruleName = () => (suppress.checked ? "L unchanged" : labels[arm.value]);
let milestones: { tick: number; name: string }[] = [];

// Only link a repeat to the previous release that contained the very same
// moving bonds. A later repair can have the same grain IDs but new births.
function stories(log: Transfer[]) {
  const chains: Scene[] = [],
    singles: Scene[] = [];
  for (const event of log) {
    const ids = event.ids.slice(-6);
    const source = ids.slice(0, 3),
      child = ids.slice(-3);
    if (event.depth >= 2) {
      const first = log.find(
        (x) =>
          x.released === event.previous &&
          x.ids.slice(-3).every((v, i) => v === source[i]) &&
          x.births.every((b, i) => b === event.parentBirths[i]),
      );
      if (first && event.births.every((b) => b > first.released)) {
        const earlier = chains.find((s) => s.events.at(-1) === first);
        // Keep the four most recent generations in view.
        const events = [...(earlier?.events ?? [first]), event].slice(-3);
        chains.push({
          ids: [
            events[0].ids.slice(-6, -3),
            ...events.map((e) => e.ids.slice(-3)),
          ],
          births: [events[0].parentBirths, ...events.map((e) => e.births)],
          events,
        });
        continue;
      }
    }
    singles.push({
      ids: [source, child],
      births: [event.parentBirths, event.births],
      events: [event],
    });
  }
  return [...chains, ...singles];
}
function chapters() {
  milestones = [];
  const s = scene(),
    pane = get("stages");
  get("traces").replaceChildren();
  pane.replaceChildren();
  btn("replay").disabled = !s;
  get("reference").textContent =
    referenceArm === "evolve"
      ? "Evolving history"
      : labels[referenceArm] + " history";
  get("fourth").hidden = s?.ids.length !== 4;
  const selected = referenceArm === "fixed6" ? 548 : examples.get(currentSeed);
  for (const [id, value] of Object.entries({
    example: 8,
    repair: 2,
    mutation: 7,
    deep: 32023,
  })) {
    btn(id).classList.toggle(
      "chosen",
      currentSeed === value &&
        selected !== undefined &&
        selected === s?.events.at(-1)?.released,
    );
  }
  if (!s) {
    get("guide").textContent =
      "No verified releases in this run. Try the worked example.";
    return;
  }
  s.events.forEach((event, i) => {
    const name = ["Copy", "Next", "Fourth"][i];
    milestones.push(
      { tick: Math.min(...event.births), name: name + " starts" },
      { tick: event.formed, name: name + " built" },
      { tick: event.released, name: name + " free" },
    );
  });
  if (isMutation()) {
    milestones.push({ tick: 8952, name: "Rung test" });
    milestones.sort((a, b) => a.tick - b.tick);
  }
  for (const { tick, name } of milestones) {
    const b = document.createElement("button");
    b.innerHTML = name + "<span>" + num(tick) + "</span>";
    b.onclick = () => {
      setView("auto");
      void go(tick);
    };
    pane.append(b);
  }
  const [first, repeat] = s.events;
  const gap = repeat ? Math.min(...repeat.births) - first.released : 0;
  get("traces").innerHTML = s.events
    .map((e, index) => {
      const tags = [
        e.pinned.some(Boolean) ? "Paid hold" : "",
        e.repaired.every(Boolean)
          ? "Two paid repairs"
          : e.repaired.some(Boolean)
            ? "Paid repair"
            : "",
        e.parentCodes.some((n, i) => n !== e.childCodes[i])
          ? "Timing mutation"
          : "",
      ].filter(Boolean);
      return `<div><strong>G${index + 1} → G${index + 2}</strong> <span>${e.parentCodes.map(code).join(" / ")} → ${e.childCodes.map(code).join(" / ")}</span>${tags.length ? " · " + tags.join(" · ") : ""}</div>`;
    })
    .join("");
  const description =
    s.events.length === 3
      ? "Twelve distinct grains made three successive transfers. "
      : repeat
        ? "The first copy began building again " +
          num(gap) +
          " ticks after separating. Nine distinct grains completed the two transfers. "
        : "This example follows one verified release. ";
  get("guide").textContent =
    description +
    "The dates and codes below belong to the " +
    referenceName() +
    " run." +
    (referenceArm === "fixed6"
      ? " All ports followed the same supplied schedule. No timing rules were copied."
      : "");
}
function strandLinks(ids: number[]) {
  return ids.slice(0, 2).map((id, k) => run.contacts.east[id] === ids[k + 1]);
}
function selectedIndex() {
  const s = scene();
  if (!s || focus === "wide") return -1;
  if (focus !== "auto") return focus;
  return s.events.filter((event) => event.formed <= clock()).length;
}
function setView(which: typeof focus) {
  focus = which;
  Object.assign(camera, {
    yaw: 0.23,
    pitch: 0.14,
    zoom: focus === "wide" ? 0.92 : focus === "auto" ? 1.42 : 1.75,
  });
  btn("follow").setAttribute("aria-pressed", String(which === "auto"));
  btn("wide").setAttribute("aria-pressed", String(which === "wide"));
}
function draw() {
  if (!run) return;
  const s = scene(),
    w = run.w,
    pos = run.contacts.pos;
  const groups = s?.ids ?? [],
    at = selectedIndex();
  const center = groups[at]?.[1],
    target = center ? { ...points[pos[center]] } : undefined;
  // Centre the paired layers while they are attached, then follow the copy.
  if (target && focus === "auto" && at > 0) {
    const u = groups[at - 1][1];
    if (run.contacts.pair[u] === center)
      target.h = (target.h + points[pos[u]].h) / 2;
  }
  if (
    target &&
    focus === "auto" &&
    at === 2 &&
    groups.every((ids) => strandLinks(ids).every(Boolean))
  ) {
    const ends = [pos[groups[0][1]], pos[groups[2][1]]],
      mid = average(ends);
    if (
      Math.hypot(
        points[ends[0]].x - mid.x,
        points[ends[0]].y - mid.y,
        points[ends[0]].h - mid.h,
      ) < 2.6
    )
      Object.assign(target, mid);
  }
  const tracked = new Set(groups.flatMap((ids) => ids.map((i) => pos[i])));
  paint(
    { w, now: clock(), scene: [], expected: undefined },
    camera,
    !!target,
    false,
    {
      focus: target,
      links: [],
      missing: [],
      ceiling: 45,
      instrument: {
        ink: (e) => (edges[e].axis === 3 ? "#c1ade2" : "#99bcca"),
        opacity: (e) =>
          tracked.has(edges[e].a) && tracked.has(edges[e].b)
            ? 0.85
            : target
              ? 0.17
              : 0.68,
        draw(c, screen, project) {
          c.save();
          const segment = (
            a: P,
            b: P,
            colour: string,
            width: number,
            alpha: number,
          ) => {
            if (
              Math.abs(a.z - b.z) > 2 ||
              Math.hypot(a.x - b.x, a.y - b.y) > 2 * a.k
            )
              return;
            c.globalAlpha = alpha;
            c.strokeStyle = colour;
            c.lineWidth = width;
            c.beginPath();
            c.moveTo(a.x, a.y);
            c.lineTo(b.x, b.y);
            c.stroke();
          };
          const dot = (a: P, r: number, colour: string, alpha = 1) => {
            c.globalAlpha = alpha;
            c.fillStyle = colour;
            c.beginPath();
            c.arc(a.x, a.y, r, 0, Math.PI * 2);
            c.fill();
          };
          const rail = (i: number) =>
            project({ ...points[i], h: points[i].h - 0.39 });
          for (const [i, a] of run.rails)
            segment(
              rail(i),
              rail(shift(i, 0)),
              a.hard ? "#dec997" : "#95cbda",
              1.6,
              target ? 0.13 : 0.36,
            );
          w.sea.free.forEach((id, i) => {
            if (id)
              dot(
                screen[i],
                Math.max(1.2, screen[i].k * 0.04),
                "#b8e9fc",
                target ? 0.27 : 0.55,
              );
          });
          for (const ids of groups)
            for (const id of ids) {
              const v = run.contacts.pair[id];
              if (v && tracked.has(pos[v]) && id < v) {
                c.setLineDash([4, 5]);
                segment(screen[pos[id]], screen[pos[v]], "#f1ffff", 2, 0.92);
                c.setLineDash([]);
              }
            }
          const sorted = groups
            .map((ids, k) => ({ ids, k }))
            .sort((a, b) => Number(a.k === at) - Number(b.k === at));
          for (const { ids, k } of sorted) {
            const sites = ids.map((id) => pos[id]);
            const joints = strandLinks(ids);
            const colour = ink[k];
            joints.forEach((connected, j) => {
              if (!connected) return;
              const a = screen[sites[j]],
                b = screen[sites[j + 1]];
              segment(a, b, colour, a.k * 0.17, 0.25);
              segment(a, b, colour, Math.max(2, a.k * 0.06), 1);
            });
            sites.forEach((i, j) => {
              const id = ids[j],
                p = screen[i],
                r = Math.min(25, Math.max(4.5, p.k * 0.18));
              dot(p, r + 2, "#061929");
              dot(p, r, colour);
              if (r >= 12) {
                c.font = "bold " + Math.round(r * 0.76) + "px monospace";
                c.textAlign = "center";
                c.textBaseline = "middle";
                c.fillStyle = "#071d2c";
                c.fillText(String(id), p.x, p.y);
              }
              if (active() && run.charge[id] > 0) {
                c.strokeStyle = "#f3fffe";
                c.lineWidth = 2.5;
                c.beginPath();
                c.arc(
                  p.x,
                  p.y,
                  r + 4,
                  -Math.PI / 2,
                  Math.PI * (run.charge[id] / 96 - 0.5),
                );
                c.stroke();
              }
            });
            if (target) {
              const p = screen[sites[1]];
              const text = "G" + (k + 1);
              const x = p.x + Math.min(25, p.k * 0.18) + 22,
                y = p.y - 24;
              c.fillStyle = "#051e31";
              c.fillRect(x - 16, y - 11, 32, 22);
              c.fillStyle = colour;
              c.font = "bold 13px monospace";
              c.textAlign = "center";
              c.textBaseline = "middle";
              c.fillText(text, x, y);
            }
          }
          c.restore();
        },
      },
    },
  );
}

function buildRows() {
  const pane = get("lineage");
  pane.replaceChildren();
  scene()?.ids.forEach((_, k) => {
    const b = document.createElement("button");
    b.style.setProperty("--ink", ink[k]);
    b.onclick = () => {
      setView(k);
      draw();
      details();
    };
    pane.append(b);
  });
}
function details() {
  const s = scene(),
    t = clock();
  if (!s) {
    get("rungs").replaceChildren();
    get("selected").textContent = "No tracked grains in this history.";
    return;
  }
  const rows = s.ids.slice(1).map((ids, k) => {
    const links = ids
      .map((g, j) =>
        run.contacts.pair[g] === s.ids[k][j] ? s.ids[k][j] + "–" + g : "",
      )
      .filter(Boolean);
    return `<div><strong>G${k + 1} ↕ G${k + 2}</strong> ${links.length ? links.join(" · ") : "No matching rungs"}</div>`;
  });
  get("rungs").innerHTML = rows.join("");
  compareRung(t);
  if (isMutation() && arm.value === "evolve" && t >= 8928) {
    const timer = times[2][bits(run.codes[367])[2]];
    const pair = run.contacts.pair[367];
    const note = document.createElement("div");
    note.textContent =
      "367 · L " +
      timer +
      " ticks · " +
      (pair ? "paired with " + pair : "unpaired");
    get("rungs").append(note);
  }
  const verified = s.events.filter((event) =>
    run.history.some(
      (r) =>
        r.released === event.released &&
        r.births.every((b, i) => b === event.births[i]) &&
        r.ids.join() === event.ids.join(),
    ),
  ).length;
  get("selected").textContent = control()
    ? "Same IDs as the " +
      referenceName() +
      " example. " +
      verified +
      " of " +
      s.events.length +
      " releases match at the same tick so far."
    : "Selected example · " +
      verified +
      " of " +
      s.events.length +
      " releases verified so far.";
  s.ids.forEach((ids, k) => {
    const row = get("lineage").children[k] as HTMLButtonElement;
    row.setAttribute("aria-pressed", String(selectedIndex() === k));
    const joined = strandLinks(ids);
    const original = joined.map(
      (has, i) => has && run.contacts.birth[ids[i]] === s.births[k][i],
    );
    const word = ids.map((v) => (run.types[v] ? "B" : "A")).join("");
    const badges = ids
      .map(
        (id, i) =>
          (i === 0
            ? ""
            : joined[i - 1]
              ? "<i></i>"
              : '<i class="missing"></i>') +
          "<b>" +
          id +
          "</b>",
      )
      .join("");
    const timers = ids
      .slice(0, 2)
      .map((id) => code(run.codes[id]))
      .join(" / ");
    const power = ids
      .slice(0, 2)
      .map((id) => run.charge[id])
      .join(" / ");
    const actions: string[] = [];
    for (const id of ids.slice(0, 2)) {
      if (run.until[id] > t)
        actions.push(id + " held through " + num(run.until[id]));
      if (run.retry[id] > t)
        actions.push(
          id + " retries " + run.partner[id] + " at " + num(run.retry[id]),
        );
    }
    const status = control()
      ? joined.filter(Boolean).length + " of 2 bonds here"
      : original.every(Boolean)
        ? "Intact"
        : s.births[k].some((b) => b > t)
          ? "Before completion"
          : joined.every(Boolean)
            ? "Rejoined"
            : "Broken";
    row.innerHTML =
      '<div class="bar"><strong>G' +
      (k + 1) +
      " · " +
      roles[k] +
      " · " +
      word +
      "</strong><small>" +
      status +
      "</small></div>" +
      '<div class="grains">' +
      badges +
      "</div><small>" +
      (active() ? "HRL " + timers + " · " : "") +
      "Charge " +
      power +
      "</small>" +
      (actions.length ? "<small>" + actions.join(" · ") + "</small>" : "");
  });
}
function patternButtons() {
  for (const k of order) {
    const b = document.createElement("button");
    b.title = "Fix " + schedule(k);
    b.innerHTML = code(k) + "<i><b></b></i><small></small>";
    b.onclick = () => switchArm("fixed" + k);
    get("patterns").append(b);
  }
}
function mix() {
  const now = histogram(run.codes);
  const fraction = (freq: number[], i: number) =>
    (100 * freq.reduce((v, n, k) => v + n * bits(k)[i], 0)) / PORTS;
  const marks = active()
    ? timing
        .map((label, k) => {
          const p = fraction(now, k),
            base = fraction(startMix, k);
          return `<div class="timer" title="Started at ${base.toFixed(1)}%"><span>${"HRL"[k]} · ${label} ${times[k].join("/")}</span><div class="track" style="--base:${base}%"><i style="width:${p}%"></i></div><b>${p.toFixed(1)}%</b></div>`;
        })
        .join("")
    : "<p>Relay uses its original rule. The three timing registers are inactive.</p>";
  get("timers").innerHTML = marks;
  get("legend").hidden = !active();
  order.forEach((k, i) => {
    const b = get("patterns").children[i] as HTMLButtonElement;
    const pct = active() ? (100 * now[k]) / PORTS : 0;
    b.setAttribute("aria-pressed", String(arm.value === "fixed" + k));
    b.setAttribute(
      "aria-label",
      b.title + (active() ? " · " + now[k] + " ports" : ""),
    );
    b.querySelector("small")!.textContent = active() ? String(now[k]) : "—";
    b.querySelector("i")!.style.setProperty(
      "--base",
      active()
        ? "min(calc(100% - 1px)," + (100 * startMix[k]) / PORTS + "%)"
        : "-1px",
    );
    b.querySelector("b")!.style.height = pct + "%";
  });
  for (const id of ["evolve", "frozen", "random"])
    btn(id).setAttribute(
      "aria-pressed",
      String(arm.value === id && !suppress.checked),
    );
}
// Retain only observations made in the active world. A backward seek or
// policy change reconstructs this history together with the physics.
const samples: number[][] = [];
function sample() {
  const values = [0, 0, 0];
  for (let u = 1; u <= PORTS; u++)
    for (let k = 0; k < 3; k++) values[k] += (run.codes[u] >> k) & 1;
  return values.map((n) => n / PORTS);
}
function advance() {
  run.step();
  if (clock() % 48 === 0) samples.push(sample());
}
function trends() {
  get("trends").hidden = !active();
  if (!active()) return;
  const t = clock(),
    current = sample();
  get("extent").textContent = ruleName() + " · 0 – " + num(t);
  get("curves").innerHTML = timing
    .map((name, k) => {
      const points = samples.map(
        (s, i) =>
          ((48 * i * 1000) / (t || 1)).toFixed(2) +
          "," +
          (100 - 100 * s[k]).toFixed(2),
      );
      if (t % 48) points.push("1000," + (100 - 100 * current[k]).toFixed(2));
      const label = name + " " + times[k][1] + " ticks";
      return `<div><span>${label}</span><svg data-end="${t}" aria-label="${label} · share over time" role="img" viewBox="0 0 1000 100" preserveAspectRatio="none">
   <path d="M0 50H1000" stroke="#aad6de" opacity=".45" stroke-dasharray="7 6" vector-effect="non-scaling-stroke"/>
   <polyline points="${points.join(" ")}" fill="none" stroke="${ink[k]}" stroke-linejoin="round" stroke-width="2" vector-effect="non-scaling-stroke"/>
  </svg><b>${(current[k] * 100).toFixed(1)}%</b></div>`;
    })
    .join("");
}
get("curves").onclick = (e) => {
  const plot = (e.target as Element).closest("svg");
  if (!plot || busy) return;
  const box = plot.getBoundingClientRect();
  void go(
    Math.max(
      0,
      Math.min(
        clock(),
        Math.round(
          (Number(plot.dataset.end) * (e.clientX - box.left)) / box.width,
        ),
      ),
    ),
  );
};
function results() {
  trends();
  const a = run.extras(),
    t = clock();
  const ledger: Record<string, number> = {
    "Absorbed solar units": a.dose,
    "Stored charge": a.stored,
    "Energy residual": a.residual,
    "All exact releases": a.early_exact + a.exact,
    "All repeat releases": a.early_serial + a.serial,
  };
  if (active())
    Object.assign(ledger, {
      "Port writes": a.writes,
      "Timing mutations": a.mutations,
      "Paid hold phases": a.heldTicks,
      "Repairs funded": a.repairPaid,
      "Repairs that restored a bond": a.repairs,
      "Paid detachments": a.cuts,
      "Energy spent on timing": a.timingCost,
    });
  get("actions").innerHTML = Object.entries(ledger)
    .map(
      ([name, n]) => '<div class="bar">' + name + "<b>" + num(n) + "</b></div>",
    )
    .join("");
  get("window").textContent =
    t <= half
      ? "The late window has not begun. Choose End to see the full run."
      : "Ticks " + num(half + 1) + "–" + num(t) + " · Seed " + currentSeed;
  function row(label: string, exact: number, repeat: number, dose: number) {
    return (
      "<tr><th>" +
      label +
      "</th><td>" +
      num(exact) +
      "</td><td>" +
      num(repeat) +
      "</td><td>" +
      num(dose) +
      "</td><td>" +
      (dose ? ((1e6 * repeat) / dose).toFixed(2) : "—") +
      "</td></tr>"
    );
  }
  const log = preview.history.filter(
    (e) => e.released > half && e.released <= t,
  );
  get("late").innerHTML =
    (control()
      ? row(
          labels[referenceArm],
          log.length,
          log.filter((e) => e.depth >= 2).length,
          referenceDose[t],
        )
      : "") + row(ruleName(), a.exact, a.serial, a.lateDose);
}
function render() {
  const t = clock();
  get("clock").textContent = "Tick " + num(t);
  get("sun").textContent =
    "Light " +
    Math.round((100 * sun(t)) / 1024) +
    "% · Heat " +
    Math.round((100 * heat(t)) / 1024) +
    "%";
  get("current").textContent = ruleName();
  seek.value = String(t);
  btn("step").disabled = t >= END;
  const at = milestones.findLastIndex((c) => c.tick <= t);
  for (const [i, b] of Array.from(get("stages").children).entries())
    b.setAttribute("aria-current", String(i === at));
  draw();
  details();
  mix();
  results();
}
function pause() {
  playing = false;
  stop = END;
  btn("play").textContent = "Play";
}
function play(until = END) {
  playing = true;
  stop = until;
  last = performance.now();
  budget = 0;
  btn("play").textContent = "Pause";
}
async function toggle() {
  if (busy) return;
  if (playing) return pause();
  if (clock() === END) await go(0);
  play();
}
function loop(now: number) {
  if (playing) {
    budget +=
      (Math.max(0, Math.min(120, now - last)) *
        Number(get<HTMLSelectElement>("speed").value)) /
      1000;
    last = now;
    const n = Math.floor(budget);
    if (n) {
      budget -= n;
      for (let i = 0; i < n && clock() < stop; i++) {
        advance();
        if (control() && preview.w.sea.t < clock()) stepReference();
      }
      if (clock() === END) run.check();
      render();
      if (clock() >= stop) pause();
    }
  }
  requestAnimationFrame(loop);
}

// Compare the same tick of two independent runs of the seed 7 example.
function rungState(sim: Rhythm) {
  return {
    attached: sim.contacts.pair[367] === 116,
    charge: sim.charge[367],
    delay: times[2][bits(sim.codes[367])[2]],
  };
}
let twin: Rhythm | undefined;
const inset = new Map<number, ReturnType<typeof rungState>[]>();
function compareRung(t: number) {
  const states = inset.get(t);
  get("twin").innerHTML = !states
    ? ""
    : states
        .map((state, i) => {
          const title = i ? "Suppressed" : "Mutation";
          const link = state.attached ? "Joined" : "Apart";
          return `<div class="${suppress.checked === !!i ? "viewing" : ""}">
      <strong>${title} · L ${state.delay}</strong>
      <span>116<i class="${state.attached ? "joined" : ""}"></i>367</span>
      ${link} · ${state.charge} charge</div>`;
        })
        .join("");
}
// Observer data from the preview never feeds back into the live water.
function stepReference() {
  preview.step();
  const t = preview.w.sea.t;
  if (t > half) referenceDose[t] = preview.extras().lateDose;
  if (twin && t <= 8978) {
    twin.step();
    if (t >= 8928) inset.set(t, [rungState(preview), rungState(twin)]);
    if (t === 8978) twin = undefined;
  }
}
async function simulate(sim: Rhythm, to: number) {
  const progress = get<HTMLProgressElement>("progress");
  progress.max = Math.max(1, to);
  get("job").textContent =
    sim === preview
      ? "Finding verified transfers…"
      : "Replaying " + ruleName() + "…";
  while (sim.w.sea.t < to) {
    const start = performance.now();
    do {
      if (sim === preview) stepReference();
      else advance();
    } while (sim.w.sea.t < to && performance.now() - start < 24);
    progress.value = sim.w.sea.t;
    if (sim.w.sea.t < to)
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  if (to === END) sim.check();
}
function loading(on: boolean) {
  busy = on;
  get("busy").hidden = !on;
  document.querySelector("main")!.setAttribute("aria-busy", String(on));
  for (const el of document.querySelectorAll<HTMLElement>(
    "#setup,aside,.controls,#seek,#story,#all,#stages,.overlay,#tank",
  ))
    el.inert = on;
}
async function go(
  to: number,
  reset = false,
  newSeed?: number,
  sourceArm = "evolve",
) {
  if (busy) return;
  pause();
  loading(true);
  try {
    if (newSeed !== undefined) {
      suppress.checked = false;
      currentSeed = newSeed;
      referenceArm = sourceArm;
      inset.clear();
      twin =
        currentSeed === 7
          ? rhythm(7, "evolve", 48, { tick: 8928, port: 367 })
          : undefined;
      preview = rhythm(currentSeed, referenceArm, 48);
      await simulate(
        preview,
        referenceArm === "fixed6"
          ? 5600
          : examples.has(currentSeed)
            ? Math.min(END, Math.max(5600, examples.get(currentSeed)! + 32))
            : END,
      );
      loadStories();
    }
    get("probe").hidden = !isMutation() || arm.value !== "evolve";
    suppress.disabled = !isMutation() || arm.value !== "evolve";
    if (suppress.disabled) suppress.checked = false;
    if (to < 0) {
      to = scene()?.events.at(-1)?.formed ?? half;
      setView(scene() ? "auto" : "wide");
    }
    if (reset || !run || clock() > to) {
      run = rhythm(
        currentSeed,
        arm.value,
        1,
        suppress.checked ? { tick: 8928, port: 367 } : undefined,
      );
      startMix = histogram(run.codes);
      samples.length = 0;
      samples.push(sample());
    }
    seed.value = String(currentSeed);
    if (control() && preview.w.sea.t < to) await simulate(preview, to);
    await simulate(run, to);
    render();
    loading(false);
  } catch (e) {
    loading(false);
    get("job").textContent = "Replay stopped. " + String(e);
    get("busy").hidden = false;
    throw e;
  }
}
function loadStories(selected?: Transfer) {
  scenes = stories(preview.history);
  story.replaceChildren();
  for (const [index, s] of scenes.entries()) {
    const e = s.events.at(-1)!;
    story.add(
      new Option(
        (s.events.length > 1 ? "Repeat" : "Single") +
          " · " +
          e.sequences.slice(-s.ids.length).join(" → ") +
          " · " +
          num(e.released),
        String(index),
      ),
    );
  }
  story.disabled = !scenes.length;
  if (!scenes.length) story.add(new Option("No releases", ""));
  const preferred = scenes.findIndex((s) =>
    selected
      ? s.events.at(-1) === selected
      : referenceArm === "fixed6"
        ? s.events.length === 3
        : s.events.length === 2 &&
          s.events.at(-1)?.released === examples.get(currentSeed),
  );
  if (preferred >= 0) story.selectedIndex = preferred;
  btn("all").hidden = preview.w.sea.t === END;
  btn("all").textContent = "Through " + num(preview.w.sea.t) + " · Load all";
  chapters();
  buildRows();
}
btn("all").onclick = async () => {
  pause();
  loading(true);
  try {
    const selected = scene()?.events.at(-1);
    await simulate(preview, END);
    loadStories(selected);
    render();
  } finally {
    loading(false);
  }
};
suppress.onchange = () => void go(clock(), true);
function switchArm(key: string) {
  suppress.checked = false;
  arm.value = key;
  void go(clock(), true);
}
function example(id = exampleSeed) {
  arm.value = "evolve";
  void go(-1, true, id);
}
get("setup").onsubmit = (e) => {
  e.preventDefault();
  void go(clock(), true, seed.valueAsNumber);
};
arm.onchange = () => switchArm(arm.value);
story.onchange = () => {
  const reset = suppress.checked;
  suppress.checked = false;
  chapters();
  buildRows();
  void go(-1, reset);
};
for (const id of ["evolve", "random", "frozen"])
  btn(id).onclick = () => switchArm(id);
btn("example").onclick = () => example();
btn("repair").onclick = () => example(2);
btn("mutation").onclick = () => example(7);
btn("deep").onclick = () => {
  arm.value = "fixed6";
  void go(-1, true, 32023, "fixed6");
};
btn("play").onclick = toggle;
btn("step").onclick = () => void go(Math.min(END, clock() + 1));
btn("start").onclick = () => void go(0);
btn("end").onclick = () => void go(END);
btn("replay").onclick = async () => {
  if (!milestones.length) return;
  setView("auto");
  await go(Math.max(0, milestones[0].tick - 12));
  play(Math.min(END, milestones.at(-1)!.tick + 18));
};
seek.oninput = () => {
  pause();
  get("clock").textContent = "Seek " + num(seek.valueAsNumber);
};
seek.onchange = () => void go(seek.valueAsNumber);
btn("follow").onclick = () => {
  setView("auto");
  render();
};
btn("wide").onclick = () => {
  setView("wide");
  render();
};
btn("out").onclick = () => {
  camera.zoom = Math.max(0.5, camera.zoom * 0.8);
  draw();
};
btn("in").onclick = () => {
  camera.zoom = Math.min(3.8, camera.zoom * 1.25);
  draw();
};
orbit(tank, camera, draw, toggle);
new ResizeObserver(() => {
  if (!busy) draw();
}).observe(tank);
seek.max = String(END);
get("half").textContent = num(half) + " · Halfway";
get("last").textContent = num(END);
get("late-heading").textContent = "Releases after tick " + num(half);
patternButtons();
example();
requestAnimationFrame(loop);
