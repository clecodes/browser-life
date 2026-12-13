import "../../theme-core.ts";
import { orbit } from "../../nacre/orbit.ts";
import { aquarium, average, initial, type P } from "../../wake/lens.ts";
import {
  edges,
  heat,
  points,
  shift,
  sun,
  wrap,
  X,
  Y,
} from "../../wake/water.ts";
import { END, times } from "../rhythm-types.ts";
import {
  policies,
  type Policy,
  type Proposal,
  type FledgeTransfer,
  type Fledge,
} from "../fledge-types.ts";
import { fledge } from "./13.ts";

// Only navigation uses dates from the completed local examples. All drawings,
// proposal cards and running totals come from the current simulation.
const example = { seed: 1, release: 727, at: 706 };
const failure = { seed: 1, born: 14, port: 229 };
const half = END / 2;
const labels: Record<Policy, string> = {
  local: "Local",
  immediate: "Immediate",
  timer: "Timer",
  mature: "Whole group",
  silent: "Silent trial",
};
const descriptions: Record<Policy, string> = {
  local:
    "Keep the trial code once neither end touches either of its two original guides. If the new bond breaks first, the old code stays.",
  immediate:
    "The port takes the new code as soon as a bond forms. It keeps that code even if the bond breaks.",
  timer:
    "An independent draw uses the bond’s age and the phase of the water cycle. It ignores whether the guides have let go.",
  mature:
    "Wait until no path through the entire connected group leads to either original guide. This can catch an indirect connection.",
  silent:
    "Wait for the same two openings as Local. The old code also sets the initial hold and release times during the trial.",
};
const get = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const btn = (id: string) => get<HTMLButtonElement>(id);
const select = (id: string) => get<HTMLSelectElement>(id);
const seed = get<HTMLInputElement>("seed"),
  seek = get<HTMLInputElement>("seek"),
  arm = select("arm"),
  story = select("story");
const tank = get<HTMLCanvasElement>("tank"),
  paint = aquarium(tank),
  camera = initial();
const num = (n: number) => n.toLocaleString("en-US");
const code = (v: number) => [0, 1, 2].map((i) => (v >> i) & 1).join("");
const ink = ["#ffcc80", "#69f5d4"];
const policy = () => arm.value as Policy;
for (const p of policies) arm.add(new Option(labels[p], p));

type Part = {
  source: number[];
  receiver: number[];
  offers: Proposal[];
  transfer?: FledgeTransfer;
};
type Scene = { parts: Part[]; label: string };
type Stage = { tick: number; button: HTMLButtonElement };
let currentSeed = example.seed,
  run: Fledge,
  reference: Fledge;
let scenes: Scene[] = [],
  steps: Stage[] = [];
let busy = false,
  playing = false,
  last = 0,
  budget = 0,
  stop = END;
let view: "follow" | "source" | "wide" = "follow";
const scene = () => scenes[story.selectedIndex];
const clock = () => run.w.sea.t;
const earliest = (part: Part) => Math.min(...part.offers.map((p) => p.born));
const latest = (part: Part) => Math.max(...part.offers.map((p) => p.born));
const timeKey = (e: FledgeTransfer) =>
  [...e.ids.slice(-3), ...e.births].join("/");
function part(e: FledgeTransfer): Part {
  return {
    source: e.ids.slice(-6, -3),
    receiver: e.ids.slice(-3),
    offers: e.offers,
    transfer: e,
  };
}
function timeline() {
  const chains: Scene[] = [],
    singles: Scene[] = [],
    lost: Scene[] = [];
  const previous = new Map<string, FledgeTransfer>();
  for (const e of reference.history) {
    const first = previous.get(
      [...e.ids.slice(-6, -3), ...e.parentBirths].join("/"),
    );
    if (
      e.depth >= 2 &&
      first &&
      first.released === e.previous &&
      e.births.every((b) => b > first.released)
    ) {
      chains.push({
        parts: [part(first), part(e)],
        label:
          "Repeat · " +
          e.sequences.slice(-3).join(" → ") +
          " · " +
          num(e.released),
      });
    } else
      singles.push({
        parts: [part(e)],
        label:
          "Release · " +
          e.sequences.slice(-2).join(" → ") +
          " · " +
          num(e.released),
      });
    previous.set(timeKey(e), e);
  }
  // A bounded sample in the menu keeps the individual failures navigable.
  for (const e of reference.events) {
    if (!e.discarded) continue;
    const chosen = e.u === failure.port && e.born === failure.born;
    if (
      !chosen &&
      (lost.length >= 20 || e.old === e.next || e.discarded - e.born < 6)
    )
      continue;
    lost.push({
      parts: [{ source: [e.x, e.y], receiver: [e.u, e.v], offers: [e] }],
      label: "Lost · " + e.u + "–" + e.v + " · " + num(e.discarded),
    });
  }
  return [...chains, ...lost, ...singles];
}
function loadStories(kind: "repeat" | "loss" | "keep", prior?: Scene) {
  scenes = timeline();
  story.replaceChildren();
  for (const [i, s] of scenes.entries())
    story.add(new Option(s.label, String(i)));
  story.disabled = !scenes.length;
  if (!scenes.length) story.add(new Option("No events", ""));
  const pick = scenes.findIndex((s) => {
    const p = s.parts.at(-1)!;
    if (kind === "keep" && prior)
      return (
        p.offers[0] === prior.parts.at(-1)?.offers[0] &&
        s.parts.length === prior.parts.length
      );
    if (kind === "loss")
      return (
        p.offers[0].u === failure.port && p.offers[0].born === failure.born
      );
    return (
      currentSeed === example.seed &&
      s.parts.length === 2 &&
      p.transfer?.released === example.release
    );
  });
  const fallback =
    kind === "loss" ? scenes.findIndex((s) => !s.parts[0].transfer) : -1;
  if (pick >= 0 || fallback >= 0)
    story.selectedIndex = pick >= 0 ? pick : fallback;
  btn("all").hidden = reference.w.sea.t === END;
  btn("all").textContent = "Through " + num(reference.w.sea.t) + " · Load all";
  chapters();
}
function chapters() {
  const panel = get("chapters"),
    s = scene();
  steps = [];
  panel.replaceChildren();
  btn("replay").disabled = !s;
  btn("discard").classList.toggle("chosen", !!s && !s.parts[0].transfer);
  btn("example").classList.toggle("chosen", s?.parts.length === 2);
  if (!s) return;
  for (const [k, p] of s.parts.entries()) {
    const row = document.createElement("div"),
      bar = document.createElement("div");
    row.className = "scene";
    bar.className = "steps";
    const label = document.createElement("strong");
    label.textContent = p.transfer ? "Handoff " + (k + 1) : "One bond";
    row.append(label, bar);
    panel.append(row);
    const dates = new Map<number, string[]>();
    const add = (tick: number, title: string) => {
      if (!tick) return;
      dates.set(tick, [...(dates.get(tick) ?? []), title]);
    };
    p.offers.forEach((v, i) => {
      const name = p.offers.length === 1 ? "" : i ? "B " : "A ";
      add(v.born, name + "proposed");
      add(v.committed, name + "kept");
      add(v.discarded, "Lost");
    });
    if (p.transfer) add(p.transfer.released, "Free");
    else {
      const old = p.offers[0],
        next = replacement(reference, old);
      if (old.discarded > old.born + 1) add(old.discarded - 1, "Before loss");
      if (next) {
        add(next.born, "Rejoined");
        if (next.committed) add(next.committed, "New link kept");
        if (next.discarded) add(next.discarded, "New link lost");
      }
    }
    for (const [tick, labels] of [...dates].sort((a, b) => a[0] - b[0])) {
      const button = document.createElement("button");
      button.innerHTML = labels.join(" · ") + "<span>" + num(tick) + "</span>";
      button.onclick = () => {
        frame("follow");
        void go(tick);
      };
      bar.append(button);
      steps.push({ tick, button });
    }
  }
}

// An identical pair that reforms on a later tick is a new proposal. In other
// policies a matching birth can be missing even when the two grains touch.
function observed(guide: Proposal) {
  return run.events.findLast(
    (p) =>
      p.u === guide.u &&
      p.v === guide.v &&
      p.born === guide.born &&
      p.x === guide.x &&
      p.y === guide.y,
  );
}
function replacement(sim: Fledge, p: Proposal) {
  if (!p.discarded) return;
  return sim.events.find(
    (q) => q.born === p.discarded && q.u === p.u && q.v === p.v,
  );
}
function continuous(p: Proposal) {
  return run.contacts.east[p.u] === p.v && run.contacts.birth[p.u] === p.born;
}
function state() {
  const parts = scene()?.parts;
  if (!parts) return;
  const index = parts.length > 1 && clock() >= earliest(parts[1]) ? 1 : 0;
  const part = parts[index],
    proposals = part.offers.map(observed);
  return { part, index, proposals, actual: released(part.transfer) };
}
function released(expected?: FledgeTransfer) {
  return (
    expected &&
    run.history.find(
      (e) =>
        e.ids.slice(-6).every((id, i) => id === expected.ids.at(i - 6)) &&
        e.births.every((b, i) => b === expected.births[i]) &&
        e.parentBirths.every((b, i) => b === expected.parentBirths[i]),
    )
  );
}
type Snapshot = NonNullable<ReturnType<typeof state>>;
function aligned(a: number, b: number) {
  return run.contacts.east[a] === b;
}
function rungCount(p: Proposal) {
  return [p.u, p.v].filter(
    (i) => run.contacts.pair[i] === p.x || run.contacts.pair[i] === p.y,
  ).length;
}
function frame(mode: typeof view) {
  view = mode;
  Object.assign(camera, {
    yaw: 0.24,
    pitch: 0.19,
    zoom: mode === "wide" ? 0.9 : 1.93,
  });
  for (const id of ["source", "follow", "wide"])
    btn(id).setAttribute("aria-pressed", String(view === id));
}
function draw() {
  if (!run) return;
  const here = state(),
    w = run.w,
    pos = run.contacts.pos;
  const groups = here ? [here.part.source, here.part.receiver] : [];
  const center = groups[view === "source" ? 0 : 1],
    middle = center?.[Math.floor(center.length / 2)];
  const subject = middle ? points[pos[middle]] : undefined;
  let target =
    view === "wide" || !subject
      ? undefined
      : { x: subject.x, y: subject.y, h: subject.h };
  if (target && here) {
    const pair = [groups[0][1], groups[1][1]].map((id) => pos[id]);
    const a = points[pair[0]],
      b = points[pair[1]];
    const dist = Math.hypot(wrap(a.x - b.x, X), wrap(a.y - b.y, Y), a.h - b.h);
    if (dist <= 1.1) {
      target = average(pair);
      if (center.length === 2 && aligned(center[0], center[1])) target.x -= 0.5;
    }
  }
  const tracked = new Set(groups.flatMap((ids) => ids.map((id) => pos[id])));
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
            ? 0.55
            : target
              ? 0.15
              : 0.68,
        draw(c, screen, project) {
          c.save();
          const near = (a: P, b: P) =>
            Math.abs(a.z - b.z) < 2 &&
            Math.hypot(a.x - b.x, a.y - b.y) < 2 * a.k;
          const line = (
            a: P,
            b: P,
            colour: string,
            width: number,
            alpha: number,
          ) => {
            if (!near(a, b)) return;
            c.globalAlpha = alpha;
            c.strokeStyle = colour;
            c.lineWidth = width;
            c.beginPath();
            c.moveTo(a.x, a.y);
            c.lineTo(b.x, b.y);
            c.stroke();
          };
          const dot = (p: P, r: number, colour: string, alpha = 1) => {
            c.globalAlpha = alpha;
            c.fillStyle = colour;
            c.beginPath();
            c.arc(p.x, p.y, r, 0, Math.PI * 2);
            c.fill();
          };
          const label = (
            x: number,
            y: number,
            value: string,
            colour: string,
            size: number,
          ) => {
            c.globalAlpha = 1;
            c.fillStyle = colour;
            c.font = "bold " + size + "px monospace";
            c.textAlign = "center";
            c.textBaseline = "middle";
            c.fillText(value, x, y);
          };
          const rail = (i: number) =>
            project({ ...points[i], h: points[i].h - 0.39 });
          for (const [i, a] of run.rails)
            line(
              rail(i),
              rail(shift(i, 0)),
              a.hard ? "#dec997" : "#95cbda",
              1.7,
              target ? 0.12 : 0.36,
            );
          w.sea.free.forEach((id, i) => {
            if (id)
              dot(
                screen[i],
                Math.max(1.2, screen[i].k * 0.04),
                "#b8e9fc",
                target ? 0.24 : 0.55,
              );
          });
          for (const u of groups[0] ?? []) {
            const v = run.contacts.pair[u];
            if (groups[1].includes(v)) {
              c.setLineDash([4, 5]);
              line(screen[pos[u]], screen[pos[v]], "#edffff", 3, 0.95);
              c.setLineDash([]);
            }
          }
          groups.forEach((ids, k) => {
            const sites = ids.map((i) => screen[pos[i]]);
            for (let j = 0; j < ids.length - 1; j++) {
              const a = sites[j],
                b = sites[j + 1];
              if (!aligned(ids[j], ids[j + 1])) continue;
              line(a, b, ink[k], Math.max(5, a.k * 0.17), 0.22);
              line(a, b, ink[k], Math.max(2, a.k * 0.06), 1);
            }
            for (const [j, p] of sites.entries()) {
              const r = Math.min(24, Math.max(5, p.k * 0.17));
              dot(p, r + 2, "#061929");
              dot(p, r, ink[k]);
              if (r >= 11)
                label(
                  p.x,
                  p.y,
                  String(ids[j]),
                  "#071d2c",
                  Math.round(r * 0.73),
                );
            }
          });
          here?.proposals.forEach((p, i) => {
            if (!p) return;
            const a = screen[pos[p.u]],
              b = screen[pos[p.v]];
            if (p.discarded) {
              const age = clock() - p.discarded;
              if (age < 12) {
                label(a.x, a.y - 30, "× LOST", "#ffaba5", 14);
                // Lift the last bond clear of a same-tick replacement.
                c.setLineDash([5, 4]);
                const rise = 15 + age * 1.8;
                line({ ...a, y: a.y - rise }, { ...b, y: b.y - rise },
                  "#ff9e96", 3, 1 - age / 12);
                c.setLineDash([]);
              }
              const next = replacement(run, p);
              if (!next) return;
              p = next;
            }
            if (!continuous(p) || !near(a, b)) return;
            const point = { ...a, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            const colour = p.committed ? "#69f4bf" : "#ffdc8b";
            const size = Math.min(13, Math.max(4, a.k * 0.115));
            dot(point, size + 2, "#062537");
            dot(point, size, colour);
            if (!p.committed) dot(point, size - 2.5, "#062537");
            if (size >= 9)
              label(
                point.x,
                point.y,
                here.part.transfer ? (i ? "B" : "A") : "",
                p.committed ? "#052832" : colour,
                11,
              );
          });
          c.restore();
        },
      },
    },
  );
}

// An independent readout of all live connections, including paths through
// grains outside the selected pairs. This never changes the release record.
function connected(part: Part) {
  const { east, west, pair } = run.contacts;
  const reached = new Set(part.receiver);
  for (const id of reached) {
    if (part.source.includes(id)) return true;
    for (const v of [east[id], west[id], pair[id]]) if (v) reached.add(v);
  }
  return false;
}
function sketch({ part }: Snapshot) {
  const horizontal = (i: number) =>
    part.source.length === 2 ? 118 + 88 * i : 74 + 88 * i;
  const line = (
    x: number,
    y: number,
    a: number,
    b: number,
    colour: string,
    dashed = false,
  ) =>
    `<path d="M${x} ${y} L${a} ${b}" stroke="${colour}" stroke-width="${dashed ? 2 : 4}" ${dashed ? 'stroke-dasharray="4 4"' : ""}/>`;
  let wires = "",
    dots = "";
  const rungs: string[] = [];
  part.source.forEach((u, i) => {
    const partner = run.contacts.pair[u],
      j = part.receiver.indexOf(partner);
    if (j < 0) return;
    wires += line(horizontal(i), 23, horizontal(j), 83, "#e9fcff", true);
    rungs.push(u + "–" + partner);
  });
  [part.source, part.receiver].forEach((ids, k) => {
    const y = k ? 83 : 23;
    dots += `<text x="24" y="${y + 4}" fill="${ink[k]}">${k ? "New" : "From"}</text>`;
    ids.forEach((id, j) => {
      const x = horizontal(j);
      if (j && aligned(ids[j - 1], id))
        wires += line(horizontal(j - 1), y, x, y, ink[k]);
      dots += `<circle cx="${x}" cy="${y}" r="17" fill="${ink[k]}"/><text x="${x}" y="${y + 4}" fill="#062237">${id}</text>`;
    });
  });
  return {
    svg: `<svg role="img" aria-label="Current bonds between tracked grains" viewBox="0 0 286 106">${wires}${dots}</svg>`,
    rungs,
  };
}
function card(name: string, guide: Proposal, p?: Proposal) {
  const k = p ?? guide;
  const state = !p
    ? ""
    : p.committed
      ? "committed"
      : p.discarded
        ? "discarded"
        : "pending";
  const label = !p
    ? clock() < guide.born
      ? "Not yet"
      : "No match"
    : p.committed
      ? "Kept at " + num(p.committed)
      : p.discarded
        ? "Lost at " + num(p.discarded)
        : "Pending";
  const codes = [
    ["Resident", code(run.codes[k.u])],
    ["Proposed", p ? code(p.next) : "—"],
    ["Port charge", String(run.charge[k.u])],
  ];
  const info = p
    ? "Tick " +
      num(p.born) +
      " · Resident " +
      code(p.old) +
      ", donor " +
      code(p.donor) +
      (p.donor !== p.next ? " (mutated on transfer)" : "") +
      ". " +
      (continuous(p)
        ? rungCount(p) + " of 2 guide contacts remain."
        : "The original bond broke.")
    : clock() < guide.born
      ? "Following these grains before the local reference date."
      : "No matching offer from these guides at the reference tick.";
  return `<div class="offer"><div class="bar"><b>${name} · ${k.u}–${k.v}</b><strong class="${state}">${label}</strong></div>
    <div class="codes">${codes.map(([key, value]) => "<span>" + key + "<b>" + value + "</b></span>").join("")}</div>
    <small>${info}</small></div>`;
}
function details() {
  const live = state(),
    t = clock();
  get("current").textContent = labels[policy()];
  if (!live) {
    get("title").textContent = "Open water";
    get("status").textContent = "No local history to inspect in this seed.";
    get("dock").replaceChildren();
    get("offers").replaceChildren();
    return;
  }
  const { part, proposals, index, actual } = live;
  const { svg, rungs } = sketch(live);
  get("title").textContent = part.transfer
    ? "Handoff " + (index + 1) + " of " + scene().parts.length
    : "One bond";
  const contacts = rungs.length
    ? "Live rungs · " + rungs.join(" · ")
    : "No direct rungs";
  const attached = connected(part);
  get("dock").innerHTML =
    svg +
    "<small>" +
    contacts +
    (attached && !rungs.length ? " · Indirect path remains" : "") +
    "</small>";
  const replacementOffer =
    proposals[0] && !part.transfer ? replacement(run, proposals[0]) : undefined;
  get("offers").innerHTML =
    part.offers
      .map((p, k) =>
        card(part.transfer ? (k ? "B" : "A") : "First", p, proposals[k]),
      )
      .join("") +
    (replacementOffer ? card("New", replacementOffer, replacementOffer) : "");
  const kept = proposals.filter((p) => p?.committed).length;
  const intact = proposals.every((p) => p && continuous(p));
  const matches = proposals.filter(Boolean).length;
  const status = get("status");
  if (replacementOffer)
    status.textContent =
      "The same grains rejoined on tick " +
      num(replacementOffer.born) +
      ". The new bond started a separate trial.";
  else if (!part.transfer)
    status.textContent = proposals[0]?.discarded
      ? "The bond broke. Its proposed rule was discarded."
      : proposals[0]?.committed
        ? "The rule was kept at tick " + num(proposals[0]!.committed) + "."
        : proposals[0]
          ? "A trial is underway. A break will cancel it."
          : "Watching two grains from the local example.";
  else if (actual)
    status.textContent =
      (actual.depth > 1 ? "Repeat verified" : "Full release verified") +
      " at " +
      num(actual.released) +
      ". " +
      kept +
      " of 2 codes committed by now.";
  else if (t >= latest(part) && matches < 2)
    status.textContent =
      "Only " +
      matches +
      " of 2 offers matched the local history. The same grains may now have different bonds.";
  else if (intact)
    status.textContent =
      kept +
      " of 2 codes committed. " +
      (attached
        ? "The strands are still connected."
        : "No verified full release.");
  else if (proposals.some((p) => p && !continuous(p)))
    status.textContent = "A tracked bond broke before a full release.";
  else
    status.textContent = matches
      ? "One new bond has formed. Both are needed for a full release."
      : "Following the grain IDs in the local example.";
  if (index > 0 && matches) {
    const prior = released(scene().parts[index - 1].transfer);
    if (prior) {
      status.textContent =
        part.source.join("–") +
        " separated at tick " +
        num(prior.released) +
        " and became the source. " +
        status.textContent;
    }
  }
}
function ledger() {
  const a = run.extras();
  const cells = {
    Proposed: a.proposals,
    Kept: a.writes,
    Lost: a.discarded,
    Pending: a.open,
  };
  get("counts").innerHTML = Object.entries(cells)
    .map(([name, n]) => "<span><b>" + num(n) + "</b>" + name + "</span>")
    .join("");
  get("balance").innerHTML = [a.writes, a.discarded, a.open]
    .map((n) => '<i style="width:' + (100 * n) / (a.proposals || 1) + '%"></i>')
    .join("");
  get("policy").textContent = labels[policy()] + " · Seed " + currentSeed;
  get("outcomes").textContent =
    "While waiting, ports passed their resident code on " +
    num(a.pendingDonations) +
    " times. " +
    num(a.backDonations) +
    " went back to the original guides.";
  const rows: Record<string, number> = {
    "Verified releases": a.early_exact + a.exact,
    "Repeat releases": a.early_serial + a.serial,
    "Charge stored": a.stored,
    "Charge residual": a.residual,
  };
  if (clock() > half)
    Object.assign(rows, {
      "Late releases with both codes kept": a.committedPairs,
      "Both kept before release": a.earlyPairs,
      "Late repeats from two committed links": a.continued,
      "Eligible late products": a.cohort,
      "Built again within 384 ticks": a.again,
    });
  get("actions").innerHTML = Object.entries(rows)
    .map(
      ([key, n]) => '<div class="bar">' + key + "<b>" + num(n) + "</b></div>",
    )
    .join("");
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
  get("rule").textContent = descriptions[policy()];
  for (const name of ["local", "immediate", "timer"])
    btn(name).setAttribute("aria-pressed", String(name === arm.value));
  seek.value = String(t);
  btn("step").disabled = t === END;
  const current = steps.findLast((s) => s.tick <= t);
  for (const s of steps)
    s.button.setAttribute("aria-current", String(s === current));
  draw();
  details();
  ledger();
}
function pause() {
  stop = END;
  playing = false;
  btn("play").textContent = "Play";
}
function play(until = END) {
  stop = until;
  budget = 0;
  last = performance.now();
  playing = true;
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
      (Math.max(0, Math.min(120, now - last)) * Number(select("speed").value)) /
      1000;
    last = now;
    const n = Math.floor(budget);
    if (n) {
      budget -= n;
      for (let i = 0; i < n && clock() < stop; i++) run.step();
      if (clock() === END) run.check();
      render();
      if (clock() >= stop) pause();
    }
  }
  requestAnimationFrame(loop);
}
async function simulate(sim: Fledge, to: number) {
  const meter = get<HTMLProgressElement>("progress");
  meter.max = Math.max(1, to);
  meter.value = sim.w.sea.t;
  get("job").textContent =
    sim === reference
      ? "Finding local examples…"
      : "Replaying " + labels[policy()] + "…";
  while (sim.w.sea.t < to) {
    const start = performance.now();
    do sim.step();
    while (sim.w.sea.t < to && performance.now() - start < 24);
    meter.value = sim.w.sea.t;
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
    "#setup,aside,.controls,#seek,.chapters,#chapters,.overlay,#tank",
  ))
    el.inert = on;
}
async function go(
  to: number,
  reset = false,
  newSeed?: number,
  kind: "repeat" | "loss" | "keep" = "repeat",
) {
  if (busy) return;
  pause();
  loading(true);
  try {
    if (newSeed !== undefined) {
      currentSeed = newSeed;
      reference = fledge(currentSeed, "local", 48, { trace: true });
      await simulate(
        reference,
        currentSeed === example.seed
          ? Math.max(1000, example.release + 50)
          : END,
      );
      loadStories(kind);
    } else if (kind === "keep") {
      const s = scene();
      await simulate(reference, END);
      loadStories(kind, s);
    }
    if (to < 0) {
      const part = scene()?.parts.at(-1);
      to = part ? (part.transfer ? latest(part) : part.offers[0].discarded) : 0;
      frame(part ? "follow" : "wide");
    }
    if (reset || !run || clock() > to)
      run = fledge(currentSeed, arm.value, 1, { trace: true });
    if (reset) seed.value = String(currentSeed);
    await simulate(run, to);
    render();
    loading(false);
  } catch (e) {
    loading(false);
    get("busy").hidden = false;
    get("job").textContent = "Replay stopped. " + String(e);
    throw e;
  }
}
function changePolicy(key: string) {
  arm.value = key;
  void go(clock(), true);
}
function illustrate(loss = false) {
  arm.value = "local";
  frame("follow");
  if (loss) void go(-1, true, failure.seed, "loss");
  else void go(example.at, true, example.seed);
}
get("setup").onsubmit = (e) => {
  e.preventDefault();
  void go(clock(), true, seed.valueAsNumber);
};
arm.onchange = () => changePolicy(arm.value);
for (const name of ["local", "immediate", "timer"])
  btn(name).onclick = () => changePolicy(name);
story.onchange = () => {
  chapters();
  void go(-1);
};
btn("all").onclick = () => void go(clock(), false, undefined, "keep");
btn("example").onclick = () => illustrate();
btn("discard").onclick = () => illustrate(true);
btn("start").onclick = () => void go(0);
btn("end").onclick = () => void go(END);
btn("step").onclick = () => void go(Math.min(END, clock() + 1));
btn("play").onclick = toggle;
btn("replay").onclick = async () => {
  if (!steps.length) return;
  frame("follow");
  await go(Math.max(0, steps[0].tick - 4));
  play(Math.min(END, steps.at(-1)!.tick + 8));
};
seek.oninput = () => {
  pause();
  get("clock").textContent = "Seek " + num(seek.valueAsNumber);
};
seek.onchange = () => void go(seek.valueAsNumber);
for (const k of ["source", "follow", "wide"] as const)
  btn(k).onclick = () => {
    frame(k);
    draw();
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
get("codes").textContent =
  "Read the three digits as hold, retry and release. A 1 chooses the longer wait from " +
  times.map((row) => row.join("/")).join(", ") +
  " ticks respectively. Resident code and charge belong to the first grain’s port.";
illustrate();
requestAnimationFrame(loop);
