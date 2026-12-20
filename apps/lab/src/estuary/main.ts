import { pool, type Node, type Event } from "./pool";
import { paint } from "./paint";
import { studies } from "./studies";
import { dusk } from "./meadow";
import { compare, isView, type View } from "./comparison";
import { DAY } from "../tidepool/water";

const $ = (id: string) => document.getElementById(id)!;
const glass = $("glass") as HTMLCanvasElement;
const view = paint(glass);
const seedField = $("seed") as HTMLInputElement;
const modeField = $("mode") as HTMLSelectElement;
const modes = ["live", "off", "clone", "redraw"] as const;
const rates = [1, 4, 16, 64, 0.5];
const params = new URLSearchParams(location.search);
function integer(key: string, max: number, fallback = 0) {
  const raw = params.get(key);
  const n = Number(raw);
  return raw && Number.isInteger(n) && n >= 0 && n <= max ? n : fallback;
}

let study =
  studies.find((s) => s.round === Number(params.get("round"))) ??
  studies.at(-1)!;
let seed = integer("seed", 0xffffffff, 1);
let mode = modes.find((m) => m === params.get("mode")) ?? "live";
let twin =
  params.get("sun") === "continuous" && study.round === 50 && mode === "live";
let cut = params.get("joint") === "sealed";
let miss =
  params.get("morsel") === "miss" &&
  study.round === 60 &&
  seed === 6001 &&
  mode === "live";
// Observer only. The simulation does not read these individual histories.
const records = new WeakMap<
  Node,
  {
    meals: number;
    grazing: number;
    gained: number;
    lost: number;
    buds: number;
    last: number;
  }
>();
function record(cell: Node) {
  let entry = records.get(cell);
  if (!entry) {
    entry = { meals: 0, grazing: 0, gained: 0, lost: 0, buds: 0, last: 0 };
    records.set(cell, entry);
  }
  return entry;
}
const observe: Event = (action, a, t, b) => {
  if (action === "meal") record(a).meals++;
  if (action === "graze") record(a).grazing++;
  if (action === "strip" && b) {
    record(a).gained++;
    record(b).lost++;
  }
  if (action === "birth" && b) {
    record(a).buds++;
    record(a).last = b.id;
  }
};
let comparison: ReturnType<typeof compare> | undefined;
function aquarium() {
  const tank = pool(
    study.round,
    seed,
    mode,
    study.round >= 55 ? observe : undefined,
    false,
    false,
    twin,
  );
  if (miss) tank.omitTransfer(17450, 456, 410);
  return tank;
}
function setWorld(view?: View) {
  comparison = view ? compare(seed, view, observe) : undefined;
  return comparison ? comparison.active.tank : aquarium();
}
const initialView =
  study.round === 61 && mode === "live" ? params.get("crop") : null;
let g = setWorld(isView(initialView) ? initialView : undefined);
let selected: number | undefined;
let zoom = false;
let overlay = params.get("overlay") === "1";
let quiet = params.get("quiet") === "1";
let paused = params.get("paused") === "1";
let rate = 1,
  last = 0,
  fraction = 0;
let replayTo = 0;
let subject: number | undefined;

const panels = { gallery: "atlas", guide: "notes", experiment: "lab" };
type Panel = keyof typeof panels;
let open: Panel | undefined;
function panel(name?: Panel) {
  open = name;
  if (name) follow();
  for (const [key, id] of Object.entries(panels)) {
    $(key).setAttribute("aria-expanded", String(name === key));
    $(id).hidden = name !== key;
  }
  if (name === "experiment") {
    seedField.value = String(seed);
    modeField.replaceChildren(
      ...modes.map((m, i) => new Option(study.arms[i], m)),
    );
    modeField.value = mode;
  }
  if (name) $(panels[name]).scrollTop = 0;
  draw();
}
for (const key of Object.keys(panels) as Panel[])
  $(key).onclick = () => panel(open === key ? undefined : key);

function follow(id?: number, magnify = zoom) {
  selected = id;
  zoom = magnify && id !== undefined;
  $("field-lens").setAttribute("aria-pressed", String(zoom));
  $("focus").hidden = id === undefined;
}
function draw() {
  const cell =
    selected === undefined ? undefined : g.nodes.find((n) => n.id === selected);
  if (!cell && selected !== undefined) follow();
  view.draw(
    g,
    selected,
    zoom,
    overlay,
    !quiet && comparison && g.t >= comparison.from
      ? comparison.active
      : undefined,
  );
  if (quiet) return;
  const day = 1 + Math.floor(g.t / 960);
  $("day").textContent =
    `Day ${day} · ${study.arms[modes.indexOf(mode)]}${g.outage() ? " · Charging blocked" : ""}`;
  if (comparison) {
    const { first, second, active, moved, from, end } = comparison;
    const elapsed = Math.max(0, g.t - from);
    $("day").textContent =
      g.t < from
        ? "Preparing comparison · Seed " + seed
        : moved
          ? "Day " + Math.min(day, 24) + " · Seed " + seed
          : "Matched dusk · Seed " + seed + " · Charging off";
    $("trial-status").textContent = moved
      ? "Buds that reproduced · " +
        active.counts[0] +
        " left · " +
        active.counts[1] +
        " right"
      : "Births in grove zones · " +
        (g.t >= end ? "One day complete" : elapsed + " / 960 ticks");
    $("keep-count").textContent = moved ? "" : String(first.births.length);
    $("loose-count").textContent = moved ? "" : String(second.births.length);
    $("retain").setAttribute("aria-pressed", String(active === first));
    $("release").setAttribute("aria-pressed", String(active === second));
  }
  if (cell) {
    const history = record(cell);
    $("history").hidden = g.round < 55;
    $("history").textContent =
      "Meals " +
      history.meals +
      (g.bed ? " · Grazed " + history.grazing : "") +
      " · Buds " +
      history.buds +
      (g.round >= 59
        ? " · Took " + history.gained + " · Lost " + history.lost
        : "");
    $("child").hidden =
      g.round < 55 || !g.nodes.some((p) => p.id === history.last);
    $("child").textContent = "Follow bud " + history.last;
    $("who").textContent = `Cell ${cell.id}`;
    $("lineage").textContent = cell.parent
      ? `Parent ${cell.parent} · Founder ${cell.root}`
      : "Founder";
    $("traits").textContent =
      `Age ${g.t - cell.born} ticks · Kind ${cell.kind} · Bonds ${cell.links.length}${g.round >= 49 ? " · Pore " + cell.gate : ""}${g.round >= 56 ? " · Stroke " + cell.drive : ""}`;
    $("reserves").textContent =
      `Fuel ${cell.fuel} · Stock ${cell.stock} · Pulse ${cell.pulse}`;
  }
  if (open === "experiment") {
    $("alive").textContent = String(g.nodes.length);
    $("births").textContent = String(g.births);
    $("deaths").textContent = String(g.deaths);
    $("harvest").hidden = !g.bed;
    if (g.bed) {
      const crop = [...g.bed.bound.keys()];
      $("harvest").textContent =
        crop.length +
        " blades · " +
        crop.filter((p) => p.energy).length +
        " ripe · " +
        g.bed.grazed +
        " grazed since the start";
    }
    $("ledger").textContent =
      `Tick ${g.t} · Seed ${seed} · ${g.matter()} units of matter`;
  }
}

function pause(on: boolean) {
  paused = on || (!!comparison && g.t >= comparison.end);
  last = 0;
  $("symbol").setAttribute(
    "d",
    paused ? "M6 3L21 12L6 21Z" : "M6 4h4v16H6ZM14 4h4v16h-4Z",
  );
  const label =
    comparison && g.t >= comparison.end
      ? "Replay comparison"
      : paused
        ? "Play"
        : "Pause";
  $("play").setAttribute("aria-label", label);
  $("play").title = label + " (Space)";
}
function setQuiet(on: boolean) {
  quiet = on;
  document.body.classList.toggle("quiet", on);
  if (!zoom) follow();
  panel();
  glass.focus();
}
function setOverlay(on: boolean) {
  overlay = on;
  $("overlay").setAttribute("aria-pressed", String(on));
  draw();
}

const cutTest = () =>
  study.round === 49 && seed === 4903 && mode === "live" && cut;
function advance(ticks: number) {
  for (let i = 0; i < ticks; i++) {
    if (g.t === 5927 && cutTest()) g.seal(178, 159);
    if (comparison) {
      if (g.t >= comparison.end) break;
      comparison.first.tank.step();
      comparison.second.tank.step();
      if (g.t === comparison.end) pause(true);
    } else g.step();
  }
}
function finishSeek() {
  replayTo = 0;
  if (comparison && g.t >= comparison.end) pause(true);
  $("seeking").hidden = true;
  last = 0;
  follow(subject, true);
  subject = undefined;
  draw();
}
function frame(now: number) {
  const dt = last ? Math.min(0.12, (now - last) / 1000) : 0;
  last = now;
  if (replayTo) {
    const until = performance.now() + 28;
    do {
      advance(Math.min(32, replayTo - g.t));
    } while (g.t < replayTo && performance.now() < until);
    if (g.t >= replayTo) finishSeek();
    else {
      $("position").textContent =
        `Replaying · ${Math.floor((100 * g.t) / replayTo)}%`;
      draw();
    }
  } else if (!paused) {
    fraction += dt * 12 * rate;
    const ticks = Math.floor(fraction);
    if (ticks > 0) {
      fraction -= ticks;
      advance(ticks);
      draw();
    }
  }
  requestAnimationFrame(frame);
}

function show(tick: number, id?: number) {
  $("chapter").textContent =
    `${study.round} · ${study.name}${miss ? " · Transfer blocked" : cutTest() ? " · 178–159 seal at 5928" : twin ? " · Normal sunlight" : ""}`;
  $("watch").hidden = study.round !== 60;
  $("trial").hidden = !comparison;
  $("cancel").textContent = comparison ? "Cancel" : "Watch from here";
  $("first-label").textContent = comparison?.moved ? "Plant left" : "Rooted";
  $("second-label").textContent = comparison?.moved ? "Plant right" : "Adrift";
  $("relocation").hidden = study.round !== 61;
  $("compare").hidden = study.round !== 61 || !!comparison;
  $("blades").hidden = study.round !== 61;
  const edge = study.round === 49;
  $("forks").hidden = study.round < 49 || study.round > 50;
  $("deep").hidden = edge;
  $("fork-note").textContent = edge
    ? "Cell 159 only lived through the next day with its link to 178 open. Follow the two outcomes at 4×."
    : "Compare seed 5001 before and after the loss of new charge on days 25 and 26. Both start on day 24 at 64×.";
  $("reference").textContent = edge ? "Keep open" : "Interrupt charging";
  $("counter").textContent = edge ? "Seal one link" : "Normal sunlight";
  if (study.round === 60) {
    $("forks").hidden = false;
    $("deep").hidden = true;
    $("fork-note").textContent =
      "At tick 17450 cell 456 takes one unit from 410. Watch the pale dots on 456. Its next bud appears 21 ticks later. Blocking just that transfer delays the bud by 909 ticks.";
    $("reference").textContent = "Follow 456";
    $("counter").textContent = "Block one transfer";
  }
  if (study.round === 61) {
    $("forks").hidden = false;
    $("deep").hidden = true;
    $("fork-note").textContent =
      "Compare one day with no new charge. At dusk, 64 grains remain rooted in one tank and come loose in the other. Switch between the two as they run. Both counters track births in the same three areas. Diamonds mark where each bud formed.";
    $("reference").textContent = "Keep rooted";
    $("counter").textContent = "Release at dusk";
  }
  $("question").textContent = study.question;
  $("finding").textContent = study.result;
  $("observation").hidden = !study.caption;
  $("event").textContent = `Seed ${study.seed} · Tick ${study.tick}`;
  $("caption").textContent = study.caption;
  for (const [i, b] of Array.from($("studies").children).entries()) {
    if (studies[i] === study) b.setAttribute("aria-current", "true");
    else b.removeAttribute("aria-current");
  }
  subject = id;
  // Film capture reads the first frame synchronously, including its lens.
  if (!tick || paused || quiet) {
    advance(tick);
    finishSeek();
  } else {
    replayTo = tick;
    $("position").textContent = "Preparing replay";
    $("seeking").hidden = false;
    draw();
  }
}
function start(
  tick = 0,
  id?: number,
  variant: "cut" | "clear" | "miss" | "baseline" | View = "baseline",
  speed = 1,
) {
  follow();
  cut = variant === "cut";
  twin = variant === "clear";
  miss = variant === "miss";
  g = setWorld(isView(variant) ? variant : undefined);
  panel();
  fraction = 0;
  rate = speed;
  $("rate").textContent = rate + "×";
  pause(false);
  show(tick, id);
  glass.focus();
  if (location.protocol !== "file:") {
    const query = new URLSearchParams({
      round: String(study.round),
      seed: String(seed),
      mode,
    });
    if (comparison) query.set("crop", comparison.active.variant);
    if (miss) query.set("morsel", "miss");
    if (twin) query.set("sun", "continuous");
    if (cutTest()) query.set("joint", "sealed");
    if (tick) query.set("tick", String(tick));
    if (id !== undefined) query.set("lens", String(id));
    if (overlay) query.set("overlay", "1");
    history.replaceState(null, "", "?" + query);
  }
}
for (const s of studies) {
  const button = document.createElement("button");
  const num = document.createElement("b");
  num.textContent = String(s.round);
  const label = document.createElement("span");
  const question = document.createElement("small");
  question.textContent = s.question;
  label.append(s.name, question);
  button.append(num, label);
  button.onclick = () => {
    study = s;
    mode = "live";
    start();
  };
  $("studies").append(button);
}
$("setup").onsubmit = (e) => {
  e.preventDefault();
  seed = seedField.valueAsNumber;
  mode = modes[modeField.selectedIndex];
  start();
};
$("cancel").onclick = () => {
  if (comparison) return start();
  subject = undefined;
  finishSeek();
  glass.focus();
};
function togglePlay() {
  if (comparison && g.t >= comparison.end)
    start(comparison.from, undefined, comparison.active.variant, rate);
  else pause(!paused);
}
$("play").onclick = togglePlay;
$("reset").onclick = () => start();
$("replay").onclick = () => {
  seed = study.seed;
  mode = "live";
  start(study.tick, study.follow || undefined);
};
function replayComparison(counter: boolean) {
  mode = "live";
  if (study.round === 61) {
    seed = 6101;
    start(dusk, undefined, counter ? "release" : "retain", 4);
  } else if (study.round === 60) {
    seed = 6001;
    start(17435, 456, counter ? "miss" : "baseline");
  } else if (study.round === 49) {
    seed = 4903;
    start(5913, 159, counter ? "cut" : "baseline", 4);
  } else {
    seed = 5001;
    start(22321, undefined, counter ? "clear" : "baseline", 64);
  }
}
$("compare").onclick = () => {
  mode = "live";
  start(dusk, undefined, "retain", 4);
};
$("move-groves").onclick = () => {
  seed = 6151;
  mode = "live";
  start(24 * DAY, undefined, "left", 64);
};
for (const key of ["retain", "release"] as const)
  $(key).onclick = () => {
    if (!comparison || replayTo) return;
    follow();
    comparison.active = key === "retain" ? comparison.first : comparison.second;
    g = comparison.active.tank;
    if (location.protocol !== "file:") {
      const url = new URL(location.href);
      url.searchParams.set("crop", comparison.active.variant);
      url.searchParams.set("tick", String(g.t));
      history.replaceState(null, "", url);
    }
    draw();
    glass.focus();
  };
$("end-trial").onclick = () => start();
$("reference").onclick = () => replayComparison(false);
$("counter").onclick = () => replayComparison(true);
$("deep").onclick = () => {
  mode = "live";
  seed = 1;
  start(91317, 1842);
};
$("rate").onclick = () => {
  rate = rates[(rates.indexOf(rate) + 1) % rates.length];
  $("rate").textContent = rate + "×";
};
$("hide").onclick = () => setQuiet(true);
$("overlay").onclick = () => setOverlay(!overlay);
$("leave").onclick = () => {
  follow();
  draw();
  glass.focus();
};
function next() {
  if (!g.nodes.length) return;
  if (open) panel();
  const i = g.nodes.findIndex((n) => n.id === selected);
  follow(g.nodes[(i + 1) % g.nodes.length].id);
  draw();
}
function toggleLens() {
  if (selected === undefined) next();
  follow(zoom && quiet ? undefined : selected, !zoom);
  draw();
  glass.focus();
}
$("watch").onclick = () => {
  mode = "live";
  seed = 1;
  start(95 * 960 + 90);
};
$("child").onclick = () => {
  const p = g.nodes.find((a) => a.id === selected);
  if (p && g.nodes.some((a) => a.id === record(p).last)) follow(record(p).last);
  draw();
};
$("next").onclick = next;
$("field-lens").onclick = toggleLens;
function fullscreen() {
  if (!document.fullscreenEnabled) return;
  const change = document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen();
  change.catch(() => {
    $("full").hidden = true;
  });
}
$("full").hidden = !document.fullscreenEnabled;
$("full").onclick = fullscreen;
document.addEventListener("keydown", (e) => {
  if (replayTo) {
    if (e.key === "Escape") $("cancel").click();
    return;
  }
  if (e.key === "Escape") {
    follow();
    setQuiet(false);
    return;
  }
  if (
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.repeat ||
    e.target instanceof HTMLInputElement ||
    e.target instanceof HTMLSelectElement
  )
    return;
  if (e.code === "Space" && !(e.target instanceof HTMLButtonElement)) {
    e.preventDefault();
    togglePlay();
  }
  const key = e.key.toLowerCase();
  if (key === "h") setQuiet(!quiet);
  if (key === "f") fullscreen();
  if (key === "l") toggleLens();
  if (key === "o") setOverlay(!overlay);
  if (key === "n" && !quiet) next();
});
glass.onclick = (e) => {
  if (quiet) setQuiet(false);
  else if (open) panel();
  else {
    follow(view.pick(e.clientX, e.clientY));
    draw();
  }
};
window.addEventListener("resize", draw);
Object.assign(window, {
  advanceTime(ms: number) {
    if (!Number.isFinite(ms) || ms < 0) throw Error("Invalid elapsed time");
    if (replayTo) {
      advance(replayTo - g.t);
      finishSeek();
    }
    advance(Math.round((ms * 12) / 1000));
    last = 0;
    draw();
  },
  render_game_to_text: () =>
    JSON.stringify({
      round: study.round,
      world: study.name,
      seed,
      mode,
      tick: g.t,
      replayTo,
      paused,
      rate,
      quiet,
      overlay,
      panel: open ?? null,
      count: g.nodes.length,
      births: g.births,
      deaths: g.deaths,
      material: g.matter(),
      selected: selected ?? null,
      omitted: miss,
      ...(study.round === 61
        ? {
            blades: g.bed?.bound.size ?? 0,
            grazes: g.bed?.grazed ?? 0,
            trial: comparison
              ? {
                  side: comparison.active.variant,
                  ...(comparison.moved
                    ? { successful: comparison.active.counts }
                    : {
                        rooted: comparison.first.births.length,
                        adrift: comparison.second.births.length,
                      }),
                }
              : null,
          }
        : {}),
      lens: zoom ? selected : null,
    }),
});
pause(paused);
document.body.classList.toggle("quiet", quiet);
$("overlay").setAttribute("aria-pressed", String(overlay));
show(
  comparison
    ? Math.max(
        comparison.from,
        Math.min(
          comparison.end,
          integer(
            "tick",
            1000000,
            comparison.moved ? comparison.end : comparison.from,
          ),
        ),
      )
    : integer(
        "tick",
        1000000,
        study.round === 61 && !paused && !params.has("round") ? 4050 : 0,
      ),
  integer("lens", Number.MAX_SAFE_INTEGER) || undefined,
);
requestAnimationFrame(frame);
