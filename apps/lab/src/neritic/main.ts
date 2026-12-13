import { DAY, H } from "../tidepool/water";
import { episodes } from "./episodes";
import { thumbs } from "./thumbs";
import { worlds } from "./catalogue";
import { tank, type Body, type Mode } from "./model";
import { aquarium } from "./scene";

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

let hudTick = -1;
function follow(m?: Body) {
  hudTick = -1;
  selected = m;
  $("focus").hidden = !m;
}
function describe(m: Body) {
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
    " · Stroke " +
    m.drive +
    (round >= 10 ? " · Light gain " + m.gain + " · Tilt " + m.tilt + "°" : "") +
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
      ? " · Joint turns " +
        m.word.join(" ") +
        (m.repeat ? " · repeats after " + m.word.length : "")
      : "") +
    " · Adhesion " +
    m.a +
    (round >= 3 ? " · Pigment " + m.pigment : "") +
    (round >= 4
      ? " · Sails " + m.sails + " · Vanes " + (m.lobes.length - m.sails)
      : "");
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
      (o.text = round === 19 ? gardenModes[o.value as Mode] : originalModes[i]),
  );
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
  follow();
  document.body.classList.toggle("quiet", on);
  glass.focus();
}
function render(dt: number) {
  if (selected && !g.movers.includes(selected)) follow();
  view.render(g, selected, acc, dt);
  if (hudTick === g.t || document.body.classList.contains("quiet")) return;
  hudTick = g.t;
  const sun = g.sky().sun;
  $("day").textContent =
    "Day " +
    (Math.floor(g.t / DAY) + 1) +
    (sun < 10 ? " · Night" : sun < 275 ? " · Twilight" : " · Daylight") +
    (round === 19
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
      mode +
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
function frame(now: number) {
  const dt = last ? Math.min(0.12, (now - last) / 1000) : 0;
  last = now;
  if (!paused) advance(dt * 12 * rate);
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
function start(tick = 0) {
  panel();
  follow();
  g = tank(round, seed, mode);
  acc = 0;
  rate = 1;
  $("rate").textContent = "1×";
  pause(false);
  view.reset();
  advance(tick);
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
  start(Math.max(0, event.tick - 15));
  if (event.follow) follow(g.movers.find((m) => m.id === event.follow));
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
  if (e.key === "Escape") {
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
      axes: "x right, y up from sand, z toward glass",
      swimmers: g.movers
        .slice(0, 8)
        .map(({ id, x, y, z, mass }) => ({ id, x, y, z, mass })),
    }),
});
pause(paused);
if (params.get("quiet") === "1") quiet(true);
advance(integer("tick", 0, 1000000, 0));
show();
requestAnimationFrame(frame);
