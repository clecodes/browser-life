import "../theme-core.ts";
import { orbit } from "../nacre/orbit.ts";
import { aquarium, initial } from "../wake/lens.ts";
import { CAP, SHEAR, type Effect, type Reach } from "./lee.ts";
import { Comparison, stories, count, type Story } from "./replay.ts";
import { GardenRun, type Design, type Garden, type Code } from "./garden.ts";

const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const text = (id: string, value: string) => (el(id).textContent = value);
const input = (id: string) => el<HTMLInputElement>(id);
const select = (id: string) => el<HTMLSelectElement>(id);
const panels = ["tank0", "tank1"].map((id) => el<HTMLCanvasElement>(id));
const views = panels.map(aquarium),
  cam = initial();
const seek = input("seek"),
  example = select("example");
const notes = el<HTMLDialogElement>("notes");
const titles = {
  duel: [
    "One bridge makes the difference",
    "Both stacks use 24 grains. At tick 98 the selected one breaks apart. Stop at 182 and look for a missing vertical bridge. In the original water the new stack fires at 234 and its successor at 336. The rival still fires in both tanks.",
  ],
  strand: [
    "A structure born in open water",
    "No stack was planted. At tick 4,162 a 13-link structure discharges. Both tanks rebuild all 13 links. At 4,261 the tank without shelter loses one. Removing shelter alone breaks the handoff. Try removing only diversion to see it restored.",
  ],
  delay: [
    "A delay of five ticks",
    "Removing both flow effects slows the first handoff. Try either one alone. Both tanks still produce it. Follow the original path to the third site to see where timing matters.",
  ],
  gate: [
    "A protected construction site",
    "This builder is the middle of a three-step sequence. When only site protection is removed, the next structure still gets all seven links. It loses the ability to pass our strict handoff test.",
  ],
  fork: [
    "An early lead can vanish",
    "This seven-link example comes from the second set of loose tanks. With all effects removed, the altered tank completes the shape first. Removing either retention or diversion breaks the attributed handoff.",
  ],
  garden: [
    "Which shape fits the water?",
    "Both tanks receive the same signal. A field prepared by the matching stack is compared with a second treatment. Six junctions supplied each field before release. After that, the field expires without renewal.",
  ],
};
let run: Comparison;
let wide = false,
  playing = false,
  stamp = 0,
  fraction = 0,
  version = 0;
const setPlay = (on: boolean) => {
  playing = on;
  stamp = performance.now();
  fraction = 0;
  text("play", on ? "Pause" : run?.now === run?.finish ? "Replay" : "Play");
};
function fit() {
  wide = false;
  Object.assign(cam, initial(), { zoom: 1.28, yaw: 0.22, pitch: 0.33 });
  if (run.setup === "strand")
    Object.assign(cam, {
      zoom: panels[0].clientWidth < 560 ? 0.62 : 0.87,
      yaw: 1.41,
      pitch: 0.58,
    });
  if (run.setup === "delay")
    Object.assign(cam, { zoom: 0.88, yaw: 1.16, pitch: 0.62 });
}
function chart() {
  const cv = el<HTMLCanvasElement>("chart"),
    c = cv.getContext("2d")!;
  const w = cv.clientWidth,
    h = cv.clientHeight,
    d = Math.min(devicePixelRatio, 2);
  if (!w || !h) return;
  cv.width = Math.round(w * d);
  cv.height = Math.round(h * d);
  c.setTransform(d, 0, 0, d, 0, 0);
  const x = (t: number) =>
    8 + ((w - 16) * (t - run.from)) / (run.finish - run.from);
  const y = (n: number) => h - 4 - ((h - 9) * n) / run.target.length;
  c.fillStyle = "#92876b15";
  c.fillRect(x(run.release), 1, w - x(run.release) - 8, h - 2);
  for (const [i, list] of run.trajectory.entries()) {
    c.beginPath();
    c.strokeStyle = i ? "#d46935" : "#188579";
    c.lineWidth = i ? 2.2 : 3;
    if (i) c.setLineDash([4, 3]);
    list.forEach((v, j) => c.lineTo(x(j + run.from), y(v) + (i ? 1.4 : -1.4)));
    c.stroke();
  }
  c.setLineDash([]);
  c.fillStyle = getComputedStyle(el("tick")).color;
  c.fillRect(x(run.now) - 1, 0, 2, h);
}
function render() {
  if (!run || el("stage").hidden) return;
  const t = run.now,
    links = run.links;
  const phase = ["Builder", "First site", "Next site"][run.stage];
  run.pair.forEach((r, i) => {
    const s = r.w.sea;
    const missing = links.filter(
      (k) => !s.voltage[k] && run.pair[1 - i].w.sea.voltage[k],
    );
    views[i](
      { w: r.w, scene: [], now: t, expected: undefined },
      cam,
      !wide,
      true,
      {
        links,
        missing,
        ceiling: CAP,
        focus: wide ? undefined : run.focus(),
        field: input("field").checked ? run.field(i) : undefined,
      },
    );
    text("score" + i, count(r, links) + " / " + links.length + " links");
    const { hit, third } = run.outcomes[i];
    const status =
      third && t >= third
        ? "Second handoff at " + third
        : hit && t >= hit
          ? "First handoff at " + hit
          : t >= Math.min(run.finish, run.release + 210)
            ? "No exact handoff at first site"
            : phase +
              " · " +
              (t < run.release ? "before release" : "in progress");
    let info = "";
    if (r instanceof GardenRun)
      info = " · " + Math.round(r.cover / 1.92) + "% initial cover";
    else if (t >= run.release)
      info =
        " · " +
        run.removed.toLocaleString("en-US") +
        " units " +
        (i
          ? run.mask === 15
            ? "removed"
            : "withheld for selected effects"
          : "kept at release");
    text("read" + i, status + info);
  });
  seek.value = String(t);
  text("tick", "Tick " + t);
  text(
    "caption",
    t < run.release
      ? "Watch the violet rings accumulate downstream of the builder."
      : t === run.release
        ? "The builder has discharged. Both tanks received its electrical signal."
        : run.stage === 2
          ? "The cameras follow the next site in the original sequence."
          : t > run.release + 210
            ? "The first handoff window has closed."
            : "Mint marks matching links. A coral dash marks a link present only in the other tank.",
  );
  if (typeof run.setup === "object")
    text(
      "caption",
      "Both tanks start with the same signal. Violet rings show each tank’s prepared field.",
    );
  el("wide").setAttribute("aria-pressed", String(wide));
  el<HTMLButtonElement>("step").disabled = t === run.finish;
  chart();
}
function jump(t: number) {
  run.seek(t);
  setPlay(false);
  render();
}
function toggle() {
  if (playing) setPlay(false);
  else {
    if (run.now === run.finish) jump(run.from);
    setPlay(true);
  }
}
function frame(now: number) {
  if (playing && run && !document.hidden) {
    fraction +=
      (Math.min(160, Math.max(0, now - stamp)) *
        Number(select("speed").value)) /
      1000;
    const n = Math.floor(fraction);
    fraction -= n;
    if (n) {
      const stop = run.now < run.at ? run.at : run.finish;
      run.seek(Math.min(stop, run.now + n));
      if (run.now === stop) setPlay(false);
      render();
    }
  }
  stamp = now;
  requestAnimationFrame(frame);
}
function config(): Design {
  const reach = select("reach").value;
  return {
    seed: input("seed").valueAsNumber,
    code: select("code").value as Code,
    garden: select("control").value as Garden,
    effect: select("effect").value as Effect,
    reach: reach === "broad" ? "broad" : (Number(reach) as Reach),
    shear: input("shear").checked ? SHEAR : 0,
  };
}
async function load() {
  const id = ++version;
  setPlay(false);
  const k = example.value as Story | "garden";
  el("setup").hidden = k !== "garden";
  select("remove").hidden = k === "garden" || k === "duel";
  el("stage").hidden = true;
  el("busy").hidden = false;
  text("busy", "Replaying both tanks…");
  await new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );
  if (id !== version) return;
  try {
    const setup = k === "garden" ? config() : k;
    const mask = select("remove").hidden ? 15 : Number(select("remove").value);
    run = new Comparison(setup, mask);
    text("left", k === "garden" ? "Matching field" : "Original water");
    text(
      "right",
      k === "garden"
        ? select("control").selectedOptions[0].text
        : mask === 15
          ? "Field removed"
          : select("remove").selectedOptions[0].text.replace(
              "Remove ",
              "Without ",
            ),
    );
    const seed = typeof setup === "string" ? stories[setup].seed : setup.seed;
    text(
      "stamp",
      "Seed " +
        seed +
        " · " +
        (k === "garden"
          ? "prepared water"
          : k === "duel"
            ? "two founders"
            : "loose start") +
        " · " +
        run.from +
        "–" +
        run.finish,
    );
    text("finding", titles[k][0]);
    text("detail", titles[k][1]);
    if (mask !== 15) {
      const [a, b] = run.outcomes;
      const dt = b.hit ? b.hit - a.hit! : 0;
      const name = select("remove").selectedOptions[0].text.replace(
        "Remove ",
        "",
      );
      text(
        "finding",
        !b.hit
          ? "The handoff fails"
          : dt === 0
            ? "Same first handoff"
            : Math.abs(dt) + " ticks " + (dt > 0 ? "later" : "earlier"),
      );
      const report = (x: typeof a) =>
        !x.hit
          ? "no verified handoff at the first site"
          : "a handoff at tick " +
            x.hit +
            (x.third
              ? " and another at " + x.third
              : run.third
                ? " with no second match by " + run.finish
                : "");
      text(
        "detail",
        "The original has " +
          report(a) +
          ". Removing only " +
          name +
          " gives " +
          report(b) +
          ". All other effects still use the builder’s deposits.",
      );
    }
    seek.min = String(run.from);
    seek.max = String(run.finish);
    const jumps = el("jump");
    jumps.replaceChildren();
    const add = (label: string, t: number) => {
      const b = document.createElement("button");
      b.textContent = label;
      b.title = "Tick " + t;
      b.onclick = () => jump(t);
      jumps.append(b);
    };
    add("Start", run.from);
    add("Release", run.release);
    add("Compare", run.at);
    if (run.outcomes[0].hit) add("First handoff", run.outcomes[0].hit);
    if (run.outcomes[1].hit && run.outcomes[1].hit !== run.outcomes[0].hit)
      add("Other handoff", run.outcomes[1].hit);
    add("End", run.finish);
    el("stage").hidden = false;
    el("busy").hidden = true;
    fit();
    jump(run.at);
  } catch (e) {
    console.error(e);
    text("busy", "Could not replay this pair. " + String(e));
  }
}
for (const cv of panels) orbit(cv, cam, render, toggle);
el("play").onclick = toggle;
el("step").onclick = () => jump(Math.min(run.now + 1, run.finish));
el("reset").onclick = () => {
  fit();
  render();
};
el("wide").onclick = () => {
  wide = !wide;
  render();
};
el("open").onclick = () => {
  setPlay(false);
  notes.showModal();
};
el("close").onclick = () => notes.close();
input("field").onchange = render;
seek.oninput = () => jump(seek.valueAsNumber);
el("setup").oninput = () => {
  setPlay(false);
  el("stage").hidden = true;
  text("busy", "Run the pair to apply these settings.");
  el("busy").hidden = false;
  version++;
};
el("setup").onsubmit = (e) => {
  e.preventDefault();
  void load();
};
example.onchange = () => {
  select("remove").value = "15";
  void load();
};
select("remove").onchange = () => void load();
window.addEventListener("resize", render);
const choice = new URLSearchParams(location.search).get("case");
if (choice && (Object.hasOwn(stories, choice) || choice === "garden"))
  example.value = choice;
void load();
requestAnimationFrame(frame);
