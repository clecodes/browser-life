import "../theme-core.ts";
import { orbit } from "../nacre/orbit.ts";
import { Replay } from "./replay.ts";
import { aquarium, hues, initial } from "./lens.ts";
import { type Setup, type Mode } from "./measure.ts";
import { audit } from "./audit.ts";
import { sun } from "./water.ts";
import { STOCK, THRESHOLD } from "./physics.ts";

const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const input = (id: string) => el<HTMLInputElement>(id);
const select = (id: string) => el<HTMLSelectElement>(id);
const click = (id: string, f: () => void) => {
  el(id).onclick = f;
};
const fmt = (n: number) => n.toLocaleString("en-US");
function show(id: string, v: string | number) {
  const e = el(id),
    text = typeof v === "string" ? v : fmt(v);
  if (e.textContent !== text) e.textContent = text;
}
const cam = initial(),
  tank = el<HTMLCanvasElement>("tank"),
  paint = aquarium(tank);
const seek = input("seek"),
  source = select("source"),
  policy = select("policy"),
  seed = input("seed");
const choices = Array.from(
  document.querySelectorAll<HTMLButtonElement>("#choices button"),
);
const names = ["First", "Second", "Third"];
const notes: Record<Mode, string> = {
  untouched:
    "Watch the second assembly discharge. Its own pattern can travel into fresh material.",
  edited:
    "One bridge moves just before release. Watch for a change from 2 + 2 to 2 + 3 in the next stack.",
  muted:
    "Only this assembly’s outgoing signal is suppressed. Its bonds still dissolve. Other branches can continue.",
  dispersed:
    "The same packets leave the second assembly in scrambled directions.",
};
let run: Replay,
  playing = false,
  track = true,
  budget = 0,
  loaded = false;
function pause() {
  playing = false;
  budget = 0;
}
function move(t: number) {
  pause();
  run.seek(t);
  draw();
}
function showLinks() {
  const { setup, scene, mode, baseline } = run;
  el("fork").hidden = !baseline;
  for (const b of choices)
    b.hidden = setup.source === "sea" && b.dataset.mode === "edited";
  for (const b of choices)
    b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
  show(
    "change",
    setup.source === "sea" && mode === "untouched"
      ? "Test whether the third assembly needs the signal from the second one."
      : notes[mode],
  );
  el("family").replaceChildren();
  el("jumps").replaceChildren();
  const jump = (label: string, t: number) => {
    const b = document.createElement("button");
    b.textContent = label;
    b.onclick = () => move(t);
    b.dataset.tick = String(t);
    el("jumps").append(b);
  };
  jump("Start", 0);
  scene.forEach((r, i) => {
    const b = document.createElement("button"),
      dot = document.createElement("i"),
      info = document.createElement("span"),
      value = document.createElement("strong"),
      small = document.createElement("small");
    dot.style.setProperty("--dot", "hsl(" + hues[i] + " 77% 51%)");
    info.textContent = names[i] + " assembly";
    small.textContent =
      fmt(r.grains.length) + " grains · fires at " + fmt(r.tick);
    info.append(small);
    value.textContent = r.code
      ? r.code.split("").join(" + ")
      : r.edges.length + " links";
    b.append(dot, info, value);
    b.onclick = () => move(r.tick - 1);
    el("family").append(b);
    jump(names[i], r.tick - 1);
    if (i < 2) jump("Release " + (i + 1), r.tick + 2);
  });
  if (run.expected && mode !== "untouched" && !scene[2])
    jump("Check site", run.expected.tick - 1);
  if (!scene.length) {
    for (const n of [0.25, 0.5, 0.75, 1])
      jump(fmt(run.horizon * n), run.horizon * n);
  }
  const wild = setup.source === "sea";
  const link = el<HTMLAnchorElement>("demo");
  link.href = wild ? "?stack" : "?wild";
  link.textContent = wild ? "Tidepool stack" : "From loose grains";
  show(
    "intro",
    wild
      ? "Start with loose grains. Can a shape form on its own and pass its arrangement on?"
      : "A structure breaks apart. Can the signal it leaves behind build another one?",
  );
  show("scope", fmt(run.horizon) + " ticks");
  show(
    "overview",
    wild
      ? "Search the first 2,400 ticks for a group with at least three links that returns in new material."
      : "Jump to each recorded structure just before it discharges. The numbers show bridge spacing on its two middle rings.",
  );
  const middle = scene[1];
  const total = new Set(scene.flatMap((r) => r.grains)).size;
  show(
    "evidence",
    scene.length === 3
      ? (mode === "edited"
          ? "A manual edit interrupted the chain. The next stack inherited the edit. "
          : "") +
          fmt(total) +
          " distinct grains across three assemblies. " +
          (wild
            ? scene[0].cycles + " independent cycles in each."
            : mode === "edited"
              ? ""
              : run.fork
                ? "Two fresh stacks formed from the first signal."
                : "The first charge expired before the second release.")
      : mode === "edited" && !middle
        ? "The edited stack did not discharge intact at the original tick."
        : scene.length === 2
          ? run.expected && mode !== "untouched"
            ? run.returned
              ? "The original third discharge still occurred at its site."
              : "The original third discharge did not return at its site and tick."
            : "No verified third assembly from this branch in the search window."
          : scene.length === 1
            ? "No verified successor of the starting type in this window."
            : "No qualifying sequence found. The whole tank is still running.",
  );
}
function launch(
  setup: Setup,
  mode: Mode,
  t: number | undefined,
  auto: boolean,
) {
  pause();
  loaded = false;
  run = new Replay(setup, mode);
  track = !!run.scene.length;
  Object.assign(cam, initial());
  if (setup.source === "sea") cam.yaw = 0.32;
  if (!track) cam.zoom = 1;
  showLinks();
  const at =
    t ??
    (run.mode !== "untouched"
      ? run.baseline!.tick - 1
      : Math.max(0, (run.scene[0]?.tick ?? 0) - 24));
  run.seek(at);
  playing = auto;
  loaded = true;
  draw();
}
function draw() {
  if (!loaded) return;
  const { sea: s } = run.w;
  const t = run.now;
  const { bound, loose, cooling } = audit(s);
  const phase = run.scene.findIndex((e) => e.first <= t && t < e.tick);
  const flight = run.scene.findIndex((e) => e.tick <= t && e.tick + 4 > t);
  const muted = run.mode === "muted" && flight === 1;
  let badge = "Open water",
    detail =
      fmt(s.bonded.size) +
      " bonds · " +
      fmt(s.active.size) +
      " charged patches";
  if (phase !== -1) {
    const event = run.scene[phase],
      count = event.edges.filter((k) => s.voltage[k]).length;
    const peak = Math.max(...event.edges.map((k) => s.voltage[k]));
    badge = names[phase] + (t < event.last ? " · Building" : " · Charging");
    detail =
      count +
      " of " +
      event.edges.length +
      " links · peak excitation " +
      Math.floor((100 * peak) / THRESHOLD) +
      "%";
    if (phase === 1 && run.mode === "edited" && t === event.tick - 1)
      detail = "Bridge moved by hand · 2 + 3";
  } else if (flight !== -1) {
    badge = muted ? "Signal muted" : "Discharge";
    detail =
      names[flight] +
      " assembly dissolved · " +
      (muted
        ? "no packets emitted"
        : fmt(s.packets.length) + " packets in the tank");
  }
  show("phase", badge);
  show("caption", detail);
  el("badge").style.setProperty(
    "--dot",
    flight >= 0
      ? "#ffd65f"
      : "hsl(" + hues[phase < 0 ? 3 : phase] + " 82% 65%)",
  );
  show(
    "day",
    Math.round(sun(t + s.phase, s.policy === "steady") / 10.24) + "% light",
  );
  show("bound", bound);
  show("free", loose);
  show("cool", cooling);
  show("ledger", fmt(STOCK) + " grains in total. Cooling grains cannot bind.");
  show("links", s.bonded.size);
  show("flight", s.packets.length);
  show("marks", s.active.size);
  show("time", "Tick " + fmt(t));
  seek.max = String(Math.max(run.horizon, t));
  seek.value = String(t);
  show("play", playing ? "Pause" : "Play");
  el("play").classList.toggle("on", playing);
  el("track").setAttribute("aria-pressed", String(track));
  el("full").setAttribute("aria-pressed", String(!track));
  el<HTMLButtonElement>("track").disabled = !run.scene.length;
  [...el("family").children].forEach((b, i) =>
    b.setAttribute("aria-current", phase === i ? "step" : "false"),
  );
  for (const b of el("jumps").children)
    b.setAttribute(
      "aria-pressed",
      String(b.getAttribute("data-tick") === String(t)),
    );
  const config = run.setup;
  const link = el<HTMLAnchorElement>("frame");
  link.textContent =
    "Seed " +
    config.seed +
    " · " +
    (config.source === "sea"
      ? "Loose grains"
      : config.source === "22"
        ? "Tidepool"
        : "Rival") +
    " · " +
    config.policy;
  if (t <= 12000)
    link.href =
      "?" +
      new URLSearchParams({
        seed: String(config.seed),
        source: config.source,
        policy: config.policy,
        tick: String(t),
        mode: run.mode,
      });
  else {
    link.removeAttribute("href");
    link.textContent += " · Past link limit";
  }
  paint(run, cam, track, input("loose").checked);
}
click("play", () => {
  playing = !playing;
  budget = 0;
  draw();
});
click("step", () => move(run.now + 1));
click("replay", () => {
  move(Math.max(0, (run.scene[0]?.tick ?? 0) - 24));
  playing = true;
  draw();
});
click("fit", () => {
  Object.assign(cam, initial());
  if (run.setup.source === "sea") cam.yaw = 0.32;
  draw();
});
click("plus", () => {
  cam.zoom = Math.min(3.8, cam.zoom * 1.22);
  draw();
});
click("minus", () => {
  cam.zoom = Math.max(0.5, cam.zoom / 1.22);
  draw();
});
click("track", () => {
  track = true;
  cam.zoom = 1;
  draw();
});
click("full", () => {
  track = false;
  cam.zoom = 1;
  draw();
});
click("guide", () => {
  pause();
  draw();
  el<HTMLDialogElement>("notes").showModal();
});
click("close", () => el<HTMLDialogElement>("notes").close());
seek.oninput = () => move(+seek.value);
input("loose").onchange = draw;
orbit(tank, cam, draw, () => el("play").click());
new ResizeObserver(draw).observe(tank);
for (const b of choices)
  b.onclick = () => {
    const t = run.baseline!.tick - 1;
    launch(run.setup, b.dataset.mode as Mode, t, false);
  };
function settings(): Setup {
  return {
    seed: +seed.value,
    source: source.value as Setup["source"],
    policy: policy.value as Setup["policy"],
    phase: 0,
  };
}
el("settings").onsubmit = (e) => {
  e.preventDefault();
  launch(settings(), "untouched", 0, true);
};
window.addEventListener("error", (e) => {
  pause();
  el("error").hidden = false;
  show("error", "Playback stopped. " + e.message);
});
const query = new URLSearchParams(location.search);
const wild = query.has("wild");
source.value = query.get("source") ?? (wild ? "sea" : "22");
if (!source.value) source.value = "22";
policy.value = query.get("policy") ?? "flow";
if (!policy.value) policy.value = "flow";
seed.value = query.get("seed") ?? (wild ? "201" : "1");
if (!seed.validity.valid) seed.value = "1";
const mode = (choices.find((b) => b.dataset.mode === query.get("mode"))?.dataset
  .mode ?? "untouched") as Mode;
const t = Number(query.get("tick"));
const at =
  query.has("tick") && Number.isInteger(t) && t >= 0 && t <= 12000
    ? t
    : undefined;
launch(
  settings(),
  mode,
  at,
  at === undefined &&
    mode === "untouched" &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches,
);
let prior = performance.now();
function animate(now: number) {
  const dt = Math.min(100, now - prior);
  prior = now;
  if (playing) {
    const slow =
      input("slow").checked &&
      run.scene.some((e) => run.now >= e.tick - 1 && run.now < e.tick + 6);
    budget += dt * (slow ? 2 : Number(select("speed").value)) * 0.001;
    if (budget >= 1) {
      const ticks = Math.floor(budget);
      budget -= ticks;
      const boundary = input("slow").checked
        ? run.scene.find((e) => e.tick - 1 > run.now)?.tick
        : undefined;
      run.seek(Math.min(run.now + ticks, (boundary ?? Infinity) - 1));
      draw();
    }
  }
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
