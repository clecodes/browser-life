import "../../theme-core.ts";
import { orbit } from "../../nacre/orbit.ts";
import { aquarium, initial, type P } from "../../wake/lens.ts";
import {
  points,
  edges,
  shift,
  link,
  sun,
  heat,
  wrap,
  X,
  Y,
} from "../../wake/water.ts";
import {
  arms,
  type Relay,
  type Span,
  type Worksite,
  type Deposit,
} from "../relay-types.ts";
import { relay, DEADLINE, missPayment } from "./11.ts";
import { FORK as fork, spaces as addresses } from "../surface.ts";

const exampleSeed = 1,
  exampleSite = 1109,
  copySeed = 31044,
  copySite = 1059;
const end = 9600;
const get = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const btn = (id: string) => get<HTMLButtonElement>(id);
const select = (id: string) => get<HTMLSelectElement>(id);
const num = (n: number) => n.toLocaleString("en-US");
const tank = get<HTMLCanvasElement>("tank"),
  paint = aquarium(tank),
  camera = initial();
const seed = get<HTMLInputElement>("seed"),
  arm = select("arm"),
  site = select("site"),
  scope = select("scope"),
  seek = get<HTMLInputElement>("seek");
const choices = [
  "Intact",
  "Move left",
  "Move right",
  "Move both",
  "Mute left",
  "Mute right",
  "Mute both",
  "No hold",
  "Invert cue",
];
const labels = ["Left", "Right"];
const inks = ["#ffc465", "#d5a5ff"],
  mint = "#60fac2";
const globalArm = () => arm.value === "noHold" || arm.value === "invert";
const grainInk = (id: number) =>
  id ? (run.types[id] ? "#ffb65d" : "#67f3e2") : "#577281";
const clock = () => run.w.sea.t;
let run: Relay,
  reference: Worksite[] = [],
  target: Worksite | undefined;
let currentSeed = exampleSeed,
  busy = false,
  playing = false,
  until = end,
  last = 0,
  budget = 0;
let view: "home" | "follow" | "wide" = "home";
let chapters: { label: string; tick: number }[] = [];
const mobile = (i: number) => run.w.sea.grain[i] || run.w.sea.free[i];
const record = () => run.targets.find((t) => t.site === target?.site);
const best = (t?: Worksite) =>
  t?.spans.find((p) => p.copied) ??
  t?.spans.find((p) => p.departed && p.assisted) ??
  t?.spans.find((p) => p.departed) ??
  t?.spans[0];
// A pair that reforms after breaking is a different bond. Test both grain
// identities and the birth tick, even after a strand moves to a new address.
function originalBonds(ids: number[], births?: number[]) {
  return [0, 1].map((k) => {
    const i = run.w.sea.grain.indexOf(ids[k]);
    if (i < 0 || births?.[k] === undefined) return false;
    const j = shift(i, 0);
    return (
      mobile(j) === ids[k + 1] &&
      run.w.bonds.get(link(i, j))?.born === births[k]
    );
  });
}
function liveChild(span?: Span) {
  if (!span?.child || !span.copied || span.copied > clock()) return;
  if (originalBonds(span.child, span.childBirths).every(Boolean))
    return span.child;
}
function currentSpan() {
  const list = record()?.spans;
  return (
    list?.find((s) => s.copied === clock() || s.departed === clock()) ??
    list?.findLast((s) => liveChild(s)) ??
    list?.findLast((s) => s.departed && !s.ended) ??
    list?.find((s) => !s.ended) ??
    list?.findLast((s) => s.departed) ??
    list?.at(-1)
  );
}
// Sample each physical step, including steps skipped at high playback speeds.
// A gap or a different birth starts a new trail, even for the same grains.
const miss = select("miss");
const interrupt = () =>
  currentSeed === copySeed &&
  target?.site === copySite &&
  arm.value === "intact"
    ? Number(miss.value)
    : 0;
const paths = new Map<number, number[]>();
function step(sim: Relay) {
  if (sim === run && clock() + 1 === interrupt()) {
    missPayment(
      sim,
      interrupt() === 6653 ? target!.right.site : target!.left.site,
    );
  } else sim.step();
  if (sim !== run || clock() <= fork) return;
  for (const span of record()?.spans ?? []) {
    const child = liveChild(span);
    if (span.ended && !child) {
      paths.delete(span.built);
      continue;
    }
    // Start a fresh trail at release. Joining parent and child trajectories
    // would suggest a jump through the water that never took place.
    const path = span.copied === clock() ? [] : (paths.get(span.built) ?? []);
    const middle = sim.w.sea.grain.indexOf((child ?? span.ids)[1]);
    if (middle < 0) path.length = 0;
    else path.push(middle);
    if (path.length > 25) path.shift();
    paths.set(span.built, path);
  }
}
function locate(d: Deposit) {
  for (const [i, r] of run.rails) if (r.source.id === d.id) return { i, r };
}
function chooseCamera(key: typeof view) {
  view = key;
  Object.assign(camera, {
    yaw: 0.27,
    pitch: 0.41,
    zoom: key === "wide" ? 0.92 : 1.85,
  });
  for (const k of ["home", "follow", "wide"])
    btn(k).setAttribute("aria-pressed", String(k === key));
}
function draw() {
  if (!run) return;
  const w = run.w,
    live = currentSpan(),
    sites = target ? addresses(target.site) : [];
  const pos = Array<number>(run.types.length).fill(-1);
  for (let i = 0; i < points.length; i++) if (mobile(i)) pos[mobile(i)] = i;
  const child = liveChild(live);
  const product = (child ?? (live && !live.ended ? live.ids : [])).map(
    (id) => pos[id],
  );
  btn("follow").textContent = child ? "Follow copy" : "Follow span";
  get("highlight").textContent = child ? "Copy" : "Span";
  const focus =
    view === "wide"
      ? undefined
      : points[(view === "follow" ? product[1] : undefined) ?? sites[1]];
  const selected = target ? [target.left, target.right] : [];
  const homes = selected.map((d) => locate(d)?.i);
  const parent =
    child && live && !live.ended ? live.ids.map((id) => pos[id]) : [];
  const important = new Set([...sites, ...parent, ...product]);
  paint(
    { w, now: clock(), scene: [], expected: undefined },
    camera,
    !!focus,
    false,
    {
      focus,
      links: [],
      missing: [],
      ceiling: 45,
      instrument: {
        opacity: (e) =>
          important.has(edges[e].a) || important.has(edges[e].b)
            ? 0.75
            : focus
              ? 0.18
              : 0.65,
        ink: (e) => (edges[e].axis === 3 ? "#ceafd6" : "#9ce5ee"),
        draw(c, screen, project) {
          c.save();
          function line(
            a: P,
            b: P,
            ink: string,
            width: number,
            alpha = 1,
            dashed = false,
          ) {
            if (
              Math.abs(a.z - b.z) > 2 ||
              Math.hypot(a.x - b.x, a.y - b.y) > 2 * a.k
            )
              return;
            c.globalAlpha = alpha;
            c.beginPath();
            c.moveTo(a.x, a.y);
            c.lineTo(b.x, b.y);
            c.strokeStyle = ink;
            c.lineWidth = width;
            c.setLineDash(dashed ? [4, 5] : []);
            c.stroke();
            c.setLineDash([]);
          }
          function dot(p: P, r: number, ink: string, alpha = 1) {
            c.globalAlpha = alpha;
            c.beginPath();
            c.arc(p.x, p.y, r, 0, 2 * Math.PI);
            c.fillStyle = ink;
            c.fill();
          }
          function text(p: P, label: string, size: number, ink: string) {
            c.globalAlpha = 1;
            c.textAlign = "center";
            c.textBaseline = "middle";
            c.font = "bold " + size + "px monospace";
            c.fillStyle = ink;
            c.fillText(label, p.x, p.y);
          }
          const anchor = (i: number) =>
            project({ ...points[i], h: points[i].h - 0.4 });
          for (const [i, r] of run.rails) {
            if (homes.includes(i) || i === sites[0] || i === sites[1]) continue;
            const a = anchor(i);
            line(
              a,
              anchor(shift(i, 0)),
              r.hard ? "#f4dfac" : "#8cd4e4",
              Math.max(1.2, a.k * 0.049),
              focus ? 0.14 : 0.39,
            );
          }
          run.w.sea.free.forEach((id, i) => {
            if (id)
              dot(
                screen[i],
                Math.max(1.1, screen[i].k * 0.045),
                grainInk(id),
                focus ? 0.26 : 0.6,
              );
          });
          selected.forEach((d, k) => {
            const i = homes[k],
              ink = inks[k];
            const a = anchor(d.site),
              b = anchor(shift(d.site, 0));
            // A replacement at the original address must never masquerade as a payer.
            if (i !== d.site)
              line(a, b, "#d8eaff", 2, 0.75, !run.rails.has(d.site));
            if (i === undefined) return;
            const p = anchor(i),
              q = anchor(shift(i, 0)),
              r = run.rails.get(i)!;
            if (
              Math.abs(p.z - q.z) > 2 ||
              Math.hypot(p.x - q.x, p.y - q.y) > 2 * p.k
            )
              return;
            line(p, q, ink, Math.max(7, p.k * 0.18), 0.23);
            line(p, q, ink, Math.max(3, p.k * 0.065), 1, r.muted);
            for (const point of [p, q]) {
              dot(point, Math.max(3, p.k * 0.085), ink);
              dot(point, Math.max(1.5, p.k * 0.047), "#092237");
            }
            const m = { ...p, x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 + 17 };
            dot(m, 10, ink);
            text(m, k ? "R" : "L", 12, "#051725");
          });
          function show(ids: number[], colour: string, label?: string) {
            ids.forEach((i, k) => {
              const p = screen[i],
                next = ids[k + 1];
              if (next !== undefined && w.bonds.has(link(i, next))) {
                line(p, screen[next], colour, Math.max(6, p.k * 0.16), 0.28);
                line(p, screen[next], colour, Math.max(2, p.k * 0.07));
              }
            });
            for (const i of ids) {
              const p = screen[i],
                id = mobile(i),
                size = Math.max(5, Math.min(27, p.k * 0.18));
              dot(p, size + 2, colour, id ? 1 : 0.4);
              dot(p, size, "#082839");
              if (id) {
                dot(p, size - 2, grainInk(id));
                if (size >= 14)
                  text(p, String(id), Math.floor(size * 0.73), "#092635");
              }
            }
            if (label && ids.length && focus) {
              const p = screen[ids[1]];
              const tag = {
                ...p,
                y:
                  p.y +
                  (label === "COPY" ? 1 : -1) * (Math.min(27, p.k * 0.18) + 18),
              };
              c.fillStyle = "#072437";
              c.fillRect(tag.x - 35, tag.y - 11, 70, 22);
              text(tag, label, 12, colour);
            }
          }
          if (sites.length && !sites.every((i, k) => i === product[k]))
            show(sites, "#d8eaff");
          if (parent.length) show(parent, "#e2eeff", "PARENT");
          if (product.length && live) {
            const path = paths.get(live.built) ?? [];
            for (let j = 1; j < path.length; j++) {
              const a = screen[path[j - 1]],
                b = screen[path[j]];
              const opacity = j / (path.length + 2);
              if (path[j - 1] !== path[j]) {
                line(a, b, mint, 3, opacity);
                dot(a, 4, mint, opacity);
              }
            }
            show(
              product,
              mint,
              child ? "COPY" : live.departed === clock() ? "AWAY" : "SPAN",
            );
          }
          // Keep a bearing to the original location even outside the camera.
          if (view === "follow" && product.length && sites[1] !== product[1]) {
            const home = points[sites[1]],
              center = points[product[1]];
            const distance = Math.hypot(
              wrap(home.x - center.x, X),
              (wrap(home.y - center.y, Y) * Math.sqrt(3)) / 2,
              home.h - center.h,
            );
            const a = screen[sites[1]],
              b = screen[product[1]];
            const angle = Math.atan2(a.y - b.y, a.x - b.x);
            const arrow = "→↘↓↙←↖↑↗"[
              (Math.round((angle * 4) / Math.PI) + 8) % 8
            ];
            const caption =
              arrow + " SITE " + sites[0] + " · " + distance.toFixed(1);
            const top = 56;
            c.fillStyle = "#072437";
            c.globalAlpha = 0.92;
            c.fillRect(12, top - 11, 150, 24);
            text({ ...a, x: 87, y: top + 1 }, caption, 13, "#d8eaff");
          }
          c.restore();
        },
      },
    },
  );
}

function ledger(d: Deposit, k: number) {
  const item = locate(d),
    rail = item?.r;
  const status = !item
    ? "Expired"
    : item.i !== d.site
      ? "Moved to " + item.i
      : rail?.muted
        ? "Muted"
        : rail?.hard
          ? "Hardened"
          : "In place";
  if (clock() < d.born)
    return `<article><strong>${labels[k]} · Pending</strong><small>Intact deposit at tick ${num(d.born)}</small></article>`;
  return `<article><strong>${labels[k]} · ${status}</strong>
    <span>IDs ${d.grains.slice(0, 2).join(" + ")}</span>
    <small>Paid at ${num(d.born)}<br>${d.grains.length} grains in group</small>
    <span>${rail ? num(rail.energy) + " charge" : "—"}</span></article>`;
}
function row(ids: number[], joined: boolean[]) {
  return (
    '<div class="row">' +
    ids
      .map(
        (id, i) =>
          (i ? `<i class="${joined[i - 1] ? "" : "gap"}"></i>` : "") +
          `<b style="background:${grainInk(id)}">${id || "·"}</b>`,
      )
      .join("") +
    "</div>"
  );
}
function comparison(label: string, t?: Worksite) {
  const departed = t?.spans.reduce(
    (first, s) =>
      s.departed && s.departed <= clock() && (!first || s.departed < first)
        ? s.departed
        : first,
    0,
  );
  const state = departed
    ? "Left at " + num(departed)
    : clock() < fork
      ? "Before test"
      : clock() < DEADLINE
        ? "None yet"
        : "None by 7,680";
  return `<div class="bar"><span>${label}</span><b class="${departed ? "won" : ""}">${state}</b></div>`;
}
function render() {
  const t = clock(),
    phase = t + run.w.sea.phase,
    live = record(),
    span = currentSpan();
  seek.value = String(t);
  get("clock").textContent = "Tick " + num(t);
  get("sun").textContent =
    "Light " +
    Math.round((100 * sun(phase, false)) / 1024) +
    "% · Heat " +
    Math.round((100 * heat(phase, false)) / 1024) +
    "%";
  btn("step").disabled = t === end;
  const stage = chapters.findLastIndex((c) => c.tick <= t);
  for (const [k, b] of Array.from(get("stages").children).entries())
    b.setAttribute("aria-current", String(stage === k));
  const description = globalArm()
    ? "This rule changes the whole tank."
    : !target
      ? "There are no sites to change."
      : scope.value === "one"
        ? "Only this pair is tested."
        : "Every eligible pair is tested together.";
  get("policy").textContent =
    description +
    " " +
    run.rails.size +
    " fixed bonds · " +
    run.w.bonds.size +
    " mobile bonds.";
  const illustration = get("illustration");
  illustration.textContent = "";
  const interrupted = interrupt();
  get("probe").hidden = !(
    arm.value === "intact" &&
    currentSeed === copySeed &&
    target?.site === copySite
  );
  if (currentSeed === copySeed && target?.site === copySite) {
    const message = interrupted
      ? (clock() < interrupted ? "Will interrupt " : "Interrupted ") +
        miss.selectedOptions[0].text +
        " for one tick."
      : arm.value === "intact" && span?.copied
        ? span.assisted
          ? "Both deposits paid for the parent span."
          : "The original span formed without joint payment from the two deposits."
        : "Compare the intact history and the current rule at the same tick.";
    illustration.innerHTML =
      "<strong>Selected copy illustration</strong>" + message;
  }
  if (target) {
    const p = points[target.site],
      local = addresses(target.site);
    get("address").textContent =
      `Layer ${p.h} · Sites ${local.join(" / ")} · ${reference.length} eligible pairs`;
    get("ledger").innerHTML =
      '<div class="pair">' +
      ledger(target.left, 0) +
      ledger(target.right, 1) +
      "</div>";
    get("mobile").innerHTML =
      "<strong>At the site now</strong>" +
      row(
        local.map(mobile),
        local.slice(0, 2).map((i) => run.w.bonds.has(link(i, shift(i, 0)))),
      ) +
      "<small>Grain IDs · Teal A · Amber B · Dots for empty sites</small>" +
      (span
        ? `<hr style="margin:10px 0;border-color:#315267"><strong>${span.ended ? "Former span" : "Mobile span"}</strong>` +
          row(span.ids, originalBonds(span.ids, span.births)) +
          `<small>Built at ${num(span.built)} · ${span.assisted ? "Both deposits paid" : "No joint payment"}</small>`
        : "");
    if (span?.copied && span.child) {
      const copy = document.createElement("div");
      copy.className = "copy";
      copy.innerHTML =
        "<strong>" +
        (liveChild(span) ? "Released copy" : "Former copy") +
        "</strong>" +
        row(span.child, originalBonds(span.child, span.childBirths)) +
        "<small>Separated at " +
        num(span.copied) +
        (liveChild(span) ? " · Both bonds intact" : " · Continuity lost") +
        "</small>";
      get("mobile").append(copy);
    }
    get("live").textContent = span
      ? (span.departed
          ? "Clear for 24 ticks at " + num(span.departed) + ". "
          : "") +
        (span.ended
          ? "A bond broke at " + num(span.ended) + ". "
          : !span.departed
            ? t > DEADLINE
              ? "Departure window closed at 7,680. "
              : (span.left ? t - span.left + 1 : 0) +
                " of 24 consecutive ticks clear of the site. "
            : "") +
        (span.copied
          ? "Released a complement at " +
            num(span.copied) +
            " · " +
            span.child?.join(" / ")
          : "")
      : t < fork
        ? "Both original groups must lose all their continuous bonds by tick 5,760."
        : t >= DEADLINE
          ? "No qualifying span formed here by tick 7,680."
          : "The two groups shared no grains. All their original bonds are gone. Waiting for a fresh span.";
    const departures = live?.spans.filter((s) => s.departed) ?? [];
    if (departures.length > 1)
      get("live").textContent +=
        " " +
        departures.length +
        " spans have left this site. " +
        departures.filter((s) => s.assisted).length +
        " used both deposits.";
    get("comparison").innerHTML =
      comparison("Intact", target) +
      (interrupted
        ? comparison("One tick", live)
        : arm.value === "intact"
          ? ""
          : comparison(choices[arm.selectedIndex], live));
  } else {
    get("address").textContent =
      "No eligible pair at tick 5,760. This tank contributes zero.";
    for (const id of ["ledger", "mobile", "live", "comparison"])
      get(id).textContent = "";
  }
  draw();
}

// Read the final intact record only for navigation and the date-filtered
// comparison. The aquarium and the running ledger always use the current run.
function guide() {
  const span = best(target);
  const stages = get("stages");
  stages.replaceChildren();
  chapters = [];
  if (target) {
    chapters = [
      { label: "Left paid", tick: target.left.born },
      { label: "Right paid", tick: target.right.born },
    ].sort((a, b) => a.tick - b.tick);
  }
  chapters.push({ label: "Test", tick: fork });
  if (span) chapters.push({ label: "Span built", tick: span.built });
  if (span?.departed && span.left && span.left > span.built)
    chapters.push({ label: "First clear", tick: span.left });
  if (span?.departed)
    chapters.push({ label: "24 ticks clear", tick: span.departed });
  if (span?.copied) {
    if (span.ended) chapters.push({ label: "Span broke", tick: span.ended });
    chapters.push({ label: "Copy released", tick: span.copied });
  }
  const departures =
    target?.spans
      .filter((p) => p.departed)
      .sort((a, b) => a.departed! - b.departed!) ?? [];
  for (const [index, p] of departures.entries()) {
    if (p === span) continue;
    chapters.push({
      label: "Span " + (index + 1) + " clear",
      tick: p.departed!,
    });
    if (p.copied) chapters.push({ label: "Copy released", tick: p.copied });
  }
  chapters.sort((a, b) => a.tick - b.tick);
  for (const { label, tick } of chapters) {
    const b = document.createElement("button");
    b.innerHTML = label + "<span>" + num(tick) + "</span>";
    b.onclick = () => {
      chooseCamera(tick > fork ? "follow" : "home");
      void go(tick);
    };
    stages.append(b);
  }
  get("guide").textContent = target
    ? "These dates come from the complete intact run. Change the rule to compare the same location and tick. Moving a deposit carries its charge away. Muting it keeps it here and dissipates the assistance."
    : "No pair passed the screen in this seed. Load the worked example to follow two deposits.";
  for (const k of ["replay", "home", "follow"]) btn(k).disabled = !target;
  for (const [i, b] of Array.from(get("quick").children).entries())
    b.setAttribute("aria-pressed", String(arm.value === arms[i]));
}
function pause() {
  playing = false;
  until = end;
  btn("play").textContent = "Play";
}
function play(stop = end) {
  playing = true;
  last = performance.now();
  budget = 0;
  until = stop;
  btn("play").textContent = "Pause";
}
async function toggle() {
  if (busy) return;
  if (playing) return pause();
  if (clock() === end) await go(0);
  play();
}
function loop(now: number) {
  if (playing) {
    budget +=
      (Math.max(0, Math.min(120, now - last)) * Number(select("speed").value)) /
      1000;
    last = now;
    const steps = Math.floor(budget);
    if (steps) {
      budget -= steps;
      for (let n = 0; n < steps && clock() < until; n++) step(run);
      if (clock() === end) run.check();
      render();
      if (clock() >= until) pause();
    }
  }
  requestAnimationFrame(loop);
}
async function simulate(sim: Relay, to: number, label: string) {
  const meter = get<HTMLProgressElement>("progress");
  meter.max = Math.max(1, to);
  get("job").textContent = label;
  while (sim.w.sea.t < to) {
    const frame = performance.now();
    do step(sim);
    while (sim.w.sea.t < to && performance.now() - frame < 24);
    meter.value = sim.w.sea.t;
    if (sim.w.sea.t < to)
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  if (to === end) sim.check();
}
function loading(active: boolean) {
  busy = active;
  get("busy").hidden = !active;
  document.querySelector("main")!.setAttribute("aria-busy", String(active));
  for (const part of document.querySelectorAll<HTMLElement>(
    "#setup, aside, .controls, #seek, #stages, .overlay, #tank",
  ))
    part.inert = active;
}
async function go(to: number, reset = false, newSeed?: number) {
  if (busy) return;
  pause();
  loading(true);
  try {
    scope.disabled = globalArm();
    if (globalArm()) {
      if (!scope.querySelector('[value="tank"]'))
        scope.add(new Option("Whole tank", "tank"));
      if (scope.value !== "tank") scope.dataset.previous = scope.value;
      scope.value = "tank";
    } else if (scope.value === "tank") {
      scope.value = scope.dataset.previous ?? "one";
      scope.querySelector('[value="tank"]')?.remove();
    }
    if (newSeed !== undefined) {
      miss.value = "0";
      currentSeed = newSeed;
      const control = relay(currentSeed, "intact");
      await simulate(control, end, "Finding sites in intact water…");
      reference = control.targets;
      const location =
        currentSeed === exampleSeed
          ? exampleSite
          : currentSeed === copySeed
            ? copySite
            : undefined;
      target = reference.find((t) => t.site === location) ?? reference[0];
      site.replaceChildren();
      for (const t of reference)
        site.add(new Option("Site " + t.site, String(t.site)));
      if (target) site.value = String(target.site);
      else site.add(new Option("No pairs", ""));
      site.disabled = !target;
    } else target = reference.find((t) => t.site === Number(site.value));
    if (to < 0) {
      const stage = best(target);
      to =
        (currentSeed === copySeed && target?.site === copySite
          ? stage?.copied
          : undefined) ??
        stage?.built ??
        fork;
      chooseCamera(target ? "follow" : "wide");
    }
    if (!target) chooseCamera("wide");
    if (reset || !run || clock() > to) {
      const only = scope.value === "one" ? target?.site : undefined;
      paths.clear();
      run = relay(currentSeed, arm.value, only);
    }
    await simulate(
      run,
      to,
      "Replaying " + choices[arm.selectedIndex].toLowerCase() + " water…",
    );
    if (reset) guide();
    if (reset) seed.value = String(currentSeed);
    render();
    loading(false);
  } catch (e) {
    loading(false);
    get("busy").hidden = false;
    get("job").textContent = "Replay stopped. " + String(e);
    throw e;
  }
}
for (const [i, key] of arms.entries()) {
  arm.add(new Option(choices[i], key));
  if (i >= 4) continue;
  const b = document.createElement("button");
  b.textContent = choices[i];
  b.onclick = () => {
    miss.value = "0";
    arm.value = key;
    void go(clock(), true);
  };
  get("quick").append(b);
}
for (const input of [arm, scope, site])
  input.onchange = () => {
    miss.value = "0";
    void go(clock(), true);
  };
miss.onchange = () => void go(clock(), true);
get("setup").onsubmit = (e) => {
  e.preventDefault();
  void go(clock(), true, seed.valueAsNumber);
};
function example(id = exampleSeed) {
  seed.value = String(id);
  arm.value = "intact";
  scope.value = "one";
  scope.querySelector('[value="tank"]')?.remove();
  void go(-1, true, id);
}
btn("example").onclick = () => example();
btn("copy-example").onclick = () => example(copySeed);
btn("play").onclick = toggle;
btn("step").onclick = () => void go(Math.min(end, clock() + 1));
btn("replay").onclick = async () => {
  if (!target) return;
  const lastRelease = Math.max(
    0,
    ...target.spans.map((s) => s.copied ?? s.departed ?? 0),
  );
  chooseCamera("follow");
  await go(Math.max(0, Math.min(target.left.born, target.right.born) - 8));
  play(Math.min(end, (lastRelease || DEADLINE) + 24));
};
btn("start").onclick = () => void go(0);
btn("end").onclick = () => void go(end);
seek.oninput = () => {
  pause();
  get("clock").textContent = "Seek " + num(seek.valueAsNumber);
};
seek.onchange = () => void go(seek.valueAsNumber);
for (const k of ["home", "follow", "wide"] as const)
  btn(k).onclick = () => {
    chooseCamera(k);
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
example();
requestAnimationFrame(loop);
