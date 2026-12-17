import { DAY, H } from "../tidepool/water";
import { episodes } from "./episodes";
import { variants, description } from "./variants";
import { thumbs } from "./thumbs";
import { worlds } from "./catalogue";
import { woundLabels } from "./fragments";
import { swimmer } from "./anatomy";
import { tank, instruction, turn, type Body, type Mode } from "./model";
import { aquarium, bounds } from "./scene";

const $ = (id: string) => document.getElementById(id)!;
const glass = $("glass") as HTMLCanvasElement;
const view = aquarium(glass);
const seedField = $("seed") as HTMLInputElement;
const modeField = $("mode") as HTMLSelectElement;
const modes: Mode[] = ["live", "clone", "redraw", "off"];
const rates = [1, 4, 16, 64, 0.5];
const params = new URLSearchParams(location.search);
function integer(name: string, min: number, max: number, fallback: number) {
  const raw = params.get(name);
  const n = Number(raw);
  return raw && Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}
let round = integer("round", 1, worlds.length, worlds.length);
let seed = integer("seed", 0, 0xffffffff, 1);
let mode = modes.find((m) => m === params.get("mode")) ?? "live";
let g = tank(round, seed, mode);
let selected: Body | undefined;
let paused = params.get("paused") === "1";
let rate = 1,
  acc = 0,
  last = 0;
const number = (n: number) => String(n).padStart(2, "0");

let hudTick = -1,
  magnified = false;
function follow(m?: Body, close = magnified) {
  hudTick = -1;
  selected = m;
  magnified = !!m && close;
  $("field-lens").setAttribute("aria-pressed", String(magnified));
  $("focus").classList.toggle("magnified", magnified);
  $("focus").hidden = !m;
}
const lens = ($("specimen") as HTMLCanvasElement).getContext("2d")!;
function youngest(m: Body) {
  for (let i = g.movers.length - 1; i >= 0; i--)
    if (g.movers[i].parent === m.id) return g.movers[i];
}
$("kin").onclick = () => {
  if (selected) follow(youngest(selected));
};
function describe(m: Body) {
  const child = youngest(m);
  $("kin").hidden = !child;
  if (child) $("kin").textContent = "Follow offspring " + child.id + " →";
  const { width, height, cx, cy } = bounds(m);
  const size = Math.min(475 / width, 194 / height);
  lens.clearRect(0, 0, 520, 210);
  lens.save();
  lens.translate(260 - size * cx, 105 - size * cy);
  lens.scale(size, size);
  swimmer(
    lens,
    m,
    1,
    (m.phase * Math.PI) / 180,
    0,
    0,
    round > 20 || (round === 20 && mode !== "off"),
  );
  lens.restore();
  $("focus").classList.toggle("low", m.y < H * 0.4);
  $("who").textContent = "Swimmer " + m.id;
  $("lineage").textContent =
    "Family " +
    m.family +
    " · Generation " +
    m.gen +
    (m.parent ? " · Parent " + m.parent : " · Founder") +
    " · Offspring " +
    m.children;
  $("traits").textContent =
    "Mass " +
    m.mass +
    " · Energy " +
    m.energy +
    (m.lift === undefined
      ? " · Buoyancy " + m.b
      : " · Reserve response " + m.b + " · Lift " + m.lift) +
    (m.serials ? " · Plates " + m.serials.join(" ") : "") +
    " · Stroke " +
    m.drive +
    (m.pitch === undefined ? "" : " · Pitch " + m.pitch + "°") +
    (m.keel === undefined
      ? ""
      : " · Cargo gain " +
        m.keel +
        (round >= 39 ? " (fixed)" : " · Inherited " + m.gain)) +
    (round >= 10 && !m.vaned
      ? " · Light gain " + m.gain + " · Tilt " + m.tilt + "°"
      : "") +
    (round >= 9 && m.mate ? " · Linked to " + m.mate : "") +
    (round >= 8
      ? " · Retained matter " +
        g.lace.reduce((a, x) => a + x.length, 0) +
        " in tank"
      : "") +
    (round >= 7 ? " · Grazed " + m.taken + " · Lost " + m.lost : "") +
    (round >= 5 ? " · Assembly " + m.weave : "") +
    (m.resin ? " · Hardened " + m.resin.filter((x) => x & 2).length : "") +
    (m.fatigue
      ? " · Peak stress " +
        Math.round(Math.max(0, ...m.fatigue.filter(Number.isFinite)) / 130) +
        "%"
      : "") +
    (m.word
      ? " · Inherited turns " +
        m.word.map((n) => turn(n) * 32 + "°").join(", ") +
        (m.repeat ? " on repeat" : "")
      : "") +
    " · Adhesion " +
    m.a +
    (round >= 3 && !m.graded ? " · Pigment " + m.pigment : "") +
    (m.graded
      ? " · Leaf tissue " +
        m.sails +
        " · Paddle tissue " +
        (4 * m.lobes.length - m.sails)
      : round >= 4
        ? " · Sails " + m.sails + " · Vanes " + (m.lobes.length - m.sails)
        : "");
  if (round >= 20) {
    const soft = m.lobes.flatMap((_, i) =>
      instruction(m, i) > 2 ? [i + 1] : [],
    );
    $("anatomy").hidden = false;
    $("anatomy").textContent = !m.lobes.length
      ? m.fabric
        ? "Loose tissue. No plates assembled."
        : "Bare core. No plates attached."
      : round === 20 && mode === "off"
        ? "All plates can stiffen in this control."
        : soft.length
          ? "Violet, flexible " +
            (soft.length === 1 ? "plate " : "plates ") +
            soft.join(", ") +
            ". Count from the front."
          : "No flexible material flags.";
  } else $("anatomy").hidden = true;
  if (m.fabric?.length)
    $("anatomy").textContent +=
      " Built turns " +
      m.fabric.map((n) => turn(n) * 32 + "°").join(", ") +
      ".";
  if (m.rays?.length)
    $("anatomy").textContent +=
      " Green units " +
      m.lobes.join(" · ") +
      ". Light stored this tick " +
      m.rays.join(" · ") +
      ".";
  if (m.tag !== undefined)
    $("lineage").textContent += " · Tagged descent +" + m.tag;
  if (m.wound) $("lineage").textContent += " · Wound generation " + m.wound;
  if (g.transplant) {
    const x = g.transplant.slots[m.family - 1];
    $("lineage").textContent +=
      " · Source " +
      g.transplant.source +
      " / " +
      x.donor +
      (x.intact ? " · Intact" : " · Reset");
  }
  const link = g.network.links.find((p) => p.a === m || p.b === m);
  if (link)
    $("traits").textContent +=
      " · Together " +
      (g.t - link.start) +
      " ticks · Net energy " +
      (link.a === m ? 1 : -1) * (link.back - link.out);
  $("meal").textContent = m.lastFood
    ? "Last ate " +
      m.lastFood.source +
      " · " +
      m.meals +
      (m.meals === 1 ? " meal" : " meals")
    : "No meals yet";
}
const lightModes = {
  live: "Light on each plate",
  off: "Light at the front",
  clone: "No random edits",
  redraw: "Stop edits after day 12",
};
const contests = {
  live: "Three among twos",
  off: "Sham among twos",
  clone: "Two among threes",
  redraw: "Sham among threes",
};
const gardenModes = {
  live: "Donor pairs",
  off: "Exchanged donor pairs",
  clone: "Founder pairs",
  redraw: "Exchanged founder pairs",
};
const originalModes = Array.from(modeField.options, (o) => o.text);
function protocol() {
  Array.from(modeField.options).forEach(
    (o, i) =>
      (o.text = variants[round]
        ? variants[round][o.value]
        : round === 30
          ? lightModes[o.value as Mode]
          : round === 29
            ? contests[o.value as Mode]
            : round === 21
              ? woundLabels[o.value as Mode]
              : round === 19
                ? gardenModes[o.value as Mode]
                : originalModes[i]),
  );
  if (variants[round]) {
    $("protocol").textContent = description(
      round,
      modeField.value,
      seedField.valueAsNumber,
    );
    return;
  }
  if (round === 30) {
    $("protocol").textContent =
      lightModes[modeField.value as Mode] +
      ". " +
      (modeField.value === "off"
        ? worlds[29].control
        : "Each leaf intercepts light where it sits. Gold highlights show the energy stored this tick.");
    return;
  }
  if (round === 29) {
    $("protocol").textContent =
      contests[modeField.value as Mode] +
      ". Hold all edits. At the end of day 16, change one resident's tissue allocation or mark it without changing tissue. Track only descendants released from then on.";
    return;
  }
  if (round === 21) {
    $("protocol").textContent =
      woundLabels[modeField.value as Mode] +
      " reading at the first qualifying internal cut. Freeze edits in the focal family. Linear stops at the last instruction. Reversed reflects the reversed suffix.";
    return;
  }
  if (round === 19) {
    const m = modeField.value as Mode;
    $("protocol").textContent =
      gardenModes[m] +
      ". " +
      (m === "clone" || m === "redraw"
        ? "Transplant positive responses onto the original body. "
        : "Use the sampled body for both sides. ") +
      (m === "redraw" || m === "off"
        ? "Even founder IDs carry the response. "
        : "Odd founder IDs carry the response. ") +
      "No new edits.";
    return;
  }
  $("protocol").textContent = {
    live: "Descendants inherit traits with a chance of mutation.",
    clone:
      round >= 15
        ? "Freeze random edits. A broken section can still inherit a shorter sequence."
        : "Turn mutation off while keeping the same environment.",
    redraw: "Apply the mutation rule to the founder traits at each birth.",
    off: worlds[round - 1].control,
  }[modeField.value as Mode];
}
modeField.onchange = protocol;
seedField.oninput = () => {
  if (variants[round]) protocol();
};
const panels = { gallery: "atlas", guide: "notes", experiment: "lab" };
type Panel = keyof typeof panels;
let open: Panel | undefined;
function panel(name?: Panel) {
  hudTick = -1;
  open = name;
  if (name) follow();
  for (const [key, id] of Object.entries(panels)) {
    $(key).setAttribute("aria-expanded", String(name === key));
    $(id).hidden = name !== key;
  }
  if (name === "experiment") {
    seedField.value = String(seed);
    modeField.value = mode;
    protocol();
  }
}
for (const key of Object.keys(panels) as Panel[])
  $(key).onclick = () => panel(open === key ? undefined : key);

function pause(value: boolean) {
  paused = value;
  $("symbol").setAttribute(
    "d",
    value ? "M6 3L21 12L6 21Z" : "M6 4h4v16H6ZM14 4h4v16h-4Z",
  );
  $("play").setAttribute("aria-label", value ? "Play" : "Pause");
  $("play").title = (value ? "Play" : "Pause") + " (Space)";
  last = 0;
}
function quiet(on: boolean) {
  panel();
  if (!magnified) follow();
  document.body.classList.toggle("quiet", on);
  glass.focus();
}
function render(dt: number) {
  if (selected && !g.movers.includes(selected)) follow();
  const hidden = document.body.classList.contains("quiet");
  view.render(g, selected, acc, dt, { magnified, hidden });
  if (hudTick === g.t || hidden) return;
  hudTick = g.t;
  const sun = g.sky().sun;
  $("day").textContent =
    "Day " +
    (Math.floor(g.t / DAY) + 1) +
    (sun < 10 ? " · Night" : sun < 275 ? " · Twilight" : " · Daylight") +
    (variants[round]
      ? " · " + variants[round][mode]
      : round === 30
        ? " · " + lightModes[mode]
        : round === 29
          ? " · " + contests[mode]
          : round === 21
            ? " · " + woundLabels[mode]
            : round === 19
              ? " · " + gardenModes[mode]
              : mode === "live"
                ? ""
                : " · " + mode);
  if (selected) describe(selected);
  if (open === "experiment") {
    $("alive").textContent = String(g.movers.length);
    $("births").textContent = String(g.births);
    $("deaths").textContent = String(g.deaths);
    $("ledger").textContent =
      "Tick " +
      g.t +
      " · Seed " +
      seed +
      " · " +
      (variants[round]
        ? variants[round][mode]
        : round === 30
          ? lightModes[mode]
          : round === 29
            ? contests[mode]
            : round === 21
              ? woundLabels[mode]
              : round === 19
                ? gardenModes[mode]
                : mode) +
      " · " +
      g.matter() +
      " units of matter, including " +
      g.sediment +
      " in the sand.";
  }
}
function advance(ticks: number) {
  acc += ticks;
  const n = Math.floor(acc + 1e-9);
  acc = Math.max(0, acc - n);
  for (let i = 0; i < n; i++) g.step();
}
let replayTo = 0,
  replayFollow: number | undefined,
  replayLens = false;
function seek(target: number, id?: number, close = false) {
  replayTo = target;
  replayFollow = id;
  replayLens = close;
  $("seeking").hidden = !target;
  if (target) $("position").textContent = "Preparing replay";
}
$("cancel").onclick = () => {
  seek(0);
  glass.focus();
};
function frame(now: number) {
  const dt = last ? Math.min(0.12, (now - last) / 1000) : 0;
  last = now;
  if (replayTo) {
    const until = performance.now() + 36;
    do {
      advance(Math.min(48, replayTo - g.t));
    } while (g.t < replayTo && performance.now() < until);
    $("position").textContent =
      "Replaying day " +
      (Math.floor(g.t / DAY) + 1) +
      " · " +
      Math.floor((100 * g.t) / replayTo) +
      "%";
    if (g.t >= replayTo) {
      if (replayFollow)
        follow(
          g.movers.find((m) => m.id === replayFollow),
          replayLens,
        );
      seek(0);
      last = 0;
    }
  } else if (!paused) advance(dt * 12 * rate);
  render(dt);
  requestAnimationFrame(frame);
}
function show() {
  const w = worlds[round - 1];
  $("chapter").textContent = number(round) + " · " + w.name;
  $("question").textContent = w.question;
  $("look").textContent = w.guide;
  $("finding").textContent = w.result;
  const event = episodes[round];
  $("observation").hidden = !event;
  if (event) {
    $("event").textContent = "Seed " + event.seed + " · Tick " + event.tick;
    $("caption").textContent = event.caption;
  }
  for (const [i, b] of Array.from($("studies").children).entries()) {
    if (i + 1 === round) b.setAttribute("aria-current", "true");
    else b.removeAttribute("aria-current");
  }
  render(1);
}
function start(tick = 0, id?: number) {
  panel();
  follow();
  g = tank(round, seed, mode);
  acc = 0;
  rate = 1;
  $("rate").textContent = "1×";
  pause(false);
  view.reset();
  seek(tick, id);
  show();
  glass.focus();
  if (location.protocol !== "file:") {
    const query = new URLSearchParams({
      round: String(round),
      seed: String(seed),
      mode,
    });
    if (tick) query.set("tick", String(tick));
    history.replaceState(null, "", "?" + query);
  }
}
for (const [i, w] of worlds.entries()) {
  const button = document.createElement("button");
  const num = document.createElement("b");
  num.textContent = number(i + 1);
  const label = document.createElement("span");
  label.textContent = w.name;
  const q = document.createElement("small");
  q.textContent = w.question;
  label.append(q);
  const thumb = thumbs[i + 1];
  if (thumb) {
    const image = new Image(90, 56);
    image.src = thumb;
    image.alt = "";
    button.append(image);
  }
  label.prepend(num, " ");
  button.append(label);
  button.onclick = () => {
    round = i + 1;
    mode = "live";
    start();
  };
  $("studies").append(button);
}
$("setup").onsubmit = (e) => {
  e.preventDefault();
  seed = seedField.valueAsNumber;
  mode = modeField.value as Mode;
  start();
};
$("play").onclick = () => pause(!paused);
$("reset").onclick = () => start();
$("replay").onclick = () => {
  const event = episodes[round];
  if (!event) return;
  seed = event.seed;
  mode = "live";
  start(Math.max(0, event.tick - 15), event.follow);
};
$("rate").onclick = () => {
  rate = rates[(rates.indexOf(rate) + 1) % rates.length];
  $("rate").textContent = rate + "×";
};
$("hide").onclick = () => quiet(true);
$("leave").onclick = () => follow();
function next() {
  if (!g.movers.length) return;
  const i = selected ? g.movers.indexOf(selected) : -1;
  panel();
  follow(g.movers[(i + 1) % g.movers.length]);
}
$("next").onclick = next;
function toggleLens() {
  if (!selected) next();
  follow(
    magnified && document.body.classList.contains("quiet")
      ? undefined
      : selected,
    !magnified,
  );
  glass.focus();
}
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
    if (e.key === "Escape") seek(0);
    return;
  }
  if (e.key === "Escape") {
    follow();
    quiet(false);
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
    pause(!paused);
  }
  if (e.key.toLowerCase() === "h")
    quiet(!document.body.classList.contains("quiet"));
  if (e.key.toLowerCase() === "f") fullscreen();
  if (e.key.toLowerCase() === "l") toggleLens();
  if (e.key.toLowerCase() === "n" && !document.body.classList.contains("quiet"))
    next();
});
let down: { x: number; y: number; px: number; dragged: boolean } | undefined;
glass.onpointerdown = (e) => {
  glass.setPointerCapture(e.pointerId);
  down = { x: e.clientX, y: e.clientY, px: e.clientX, dragged: false };
};
glass.onpointermove = (e) => {
  if (!down) return;
  if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7)
    down.dragged = true;
  if (down.dragged && !selected) view.drag(e.clientX - down.px);
  down.px = e.clientX;
};
glass.onpointercancel = () => {
  down = undefined;
};
glass.onpointerup = (e) => {
  const tapped = down && !down.dragged;
  down = undefined;
  if (!tapped) return;
  if (document.body.classList.contains("quiet")) quiet(false);
  else if (open) panel();
  else follow(view.pick(e.clientX, e.clientY));
};
window.addEventListener("resize", view.size);
Object.assign(window, {
  advanceTime(ms: number) {
    if (!Number.isFinite(ms) || ms < 0) throw Error("Invalid elapsed time");
    if (replayTo) seek(0);
    advance((ms * 12) / 1000);
    last = 0;
    render(ms / 1000);
  },
  render_game_to_text: () =>
    JSON.stringify({
      round,
      world: worlds[round - 1].name,
      seed,
      mode,
      tick: g.t,
      replayTo,
      paused,
      rate,
      quiet: document.body.classList.contains("quiet"),
      panel: open ?? null,
      count: g.movers.length,
      births: g.births,
      deaths: g.deaths,
      matter: g.matter(),
      sediment: g.sediment,
      selected: selected ?? null,
      lens: magnified ? selected?.id : null,
      axes: "x right, y up from sand, z toward glass",
      swimmers: g.movers
        .slice(0, 8)
        .map(({ id, x, y, z, mass }) => ({ id, x, y, z, mass })),
    }),
});
pause(paused);
if (params.get("quiet") === "1") quiet(true);
const requested = integer("tick", 0, 1000000, 0);
const subject = integer("lens", 1, Number.MAX_SAFE_INTEGER, 0);
if (!requested || paused || params.get("quiet") === "1") {
  advance(requested);
  if (subject)
    follow(
      g.movers.find((m) => m.id === subject),
      true,
    );
} else seek(requested, subject, !!subject);
show();
requestAnimationFrame(frame);
