import "../theme-core.ts";
import { arc, cut, members, plant, residual, type Tank } from "./matter.ts";
import { tick } from "./kernel.ts";
import { DAY, TIDE, clip, sky, type Mode } from "./water.ts";
import { census, film, milestones, replay, type Clip } from "./observe.ts";
import { framing, home } from "./ocean.ts";
import { renderer } from "./render.ts";

const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const btn = (id: string) => el<HTMLButtonElement>(id);
const input = (id: string) => el<HTMLInputElement>(id);
const select = (id: string) => el<HTMLSelectElement>(id);
const fmt = (v: number) => v.toLocaleString("en-US");
function show(id: string, n: string | number) {
  const v = typeof n === "string" ? n : fmt(n);
  if (el(id).textContent !== v) el(id).textContent = v;
}
const sea = el<HTMLCanvasElement>("sea"),
  draw = renderer(sea);
const camera = home(),
  history = film(),
  mode = select("mode"),
  seek = input("seek");
const notes = el<HTMLDialogElement>("guide");
const descriptions: Record<Mode, string> = {
  ocean:
    "Grains cast shade and slow the current. The sun warms the water as it turns.",
  steady:
    "Fixed light and circulation. Grains still shade the water and slow the flow.",
  clear:
    "The sun turns and tides run. Light and water pass straight through groups.",
  shifted: "Shade and resistance move to another part of the same depth layer.",
  quiet:
    "Springs still carry pulses. A pulse cannot mend the spring or move food across it.",
};
const legends: Record<string, string> = {
  water:
    "White snow feeds grains. Mint links form arcs. Orange springs join them. Yellow flashes travel along both.",
  heat: "Blue water is cooler. Warm pockets shift towards orange. Each patch samples a water cell.",
  flow: "Arrows project the local current. Long arrows show fast water moving across your view.",
  bonds:
    "Free grains and snow are hidden. Mint links join grains along a rim. Orange springs connect arcs.",
};
let budget = 0;
let world = plant(),
  running = true,
  remaining = 0,
  selected = 0,
  following = false;
let saved: { state: Tank; points: Sample[] } | null = null;
let movie: {
  clip: Clip;
  state: Tank;
  play: boolean;
  cam: typeof camera;
  resume: boolean;
} | null = null;
const state = () => movie?.state ?? world;
const current = () => state().grains.find((p) => p.id === selected);
function release() {
  selected = 0;
  following = false;
  Object.assign(camera, home());
}
function focus(id: number, lock: boolean) {
  selected = id;
  following = lock;
  const p = current();
  if (lock && p) Object.assign(camera, framing(arc(p), p));
}
function stop() {
  budget = 0;
  running = false;
  remaining = 0;
}
function advance() {
  history.advance(world);
  if (world.tick % 8 === 0) {
    samples.push(sample(world));
    if (samples.length > DAY / 8) samples.shift();
  }
}
function sample(s: Tank) {
  const { sun, tide } = sky(s.tick, s.mode);
  return {
    sun,
    tide,
    heat: Math.round(
      s.field.heat.reduce((a, b) => a + b, 0) / s.field.heat.length,
    ),
  };
}
type Sample = ReturnType<typeof sample>;
let samples = [sample(world)];
function graph(s: Tank) {
  const c = el<HTMLCanvasElement>("plot").getContext("2d")!;
  const w = c.canvas.width,
    h = c.canvas.height;
  c.clearRect(0, 0, w, h);
  c.strokeStyle = "#85857766";
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(0, h / 2);
  c.lineTo(w, h / 2);
  c.stroke();
  function curve(ink: string, f: (p: Sample) => number) {
    c.strokeStyle = ink;
    c.lineWidth = 4;
    c.beginPath();
    samples.forEach((p, i) =>
      c.lineTo(
        w - ((samples.length - 1 - i) * w) / (DAY / 8),
        h - 4 - f(p) * (h - 8),
      ),
    );
    c.stroke();
  }
  curve("#4b95ec", (p) => p.tide / 2048 + 0.5);
  curve("#e7a611", (p) => p.sun / 1120);
  curve("#c4674a", (p) => p.heat / 800);
  const { sun, tide, heat } = sample(s);
  show("temp", heat);
  show("flow", Math.round((Math.abs(tide) * 100) / 1024) + "%");
  show("brightness", Math.round((sun * 100) / 1120) + "%");
  show(
    "current",
    s.mode === "steady"
      ? "No tide"
      : Math.abs(tide) < 140
        ? "Slack water"
        : tide > 0
          ? "Flood tide"
          : "Ebb tide",
  );
  el("sun").style.background = sun ? "#ffdb66" : "#c0dbfa";
}
function hud() {
  const s = state(),
    m = census(s),
    g = current(),
    t = s.tick;
  const live = !movie,
    busy = remaining > 0;
  const minutes = (Math.floor(((t % DAY) * 1440) / DAY) + 300) % 1440;
  const phase = sky(t, s.mode);
  show(
    "time",
    "Day " +
      (1 + Math.floor(t / DAY)) +
      " · " +
      String(Math.floor(minutes / 60)).padStart(2, "0") +
      ":" +
      String(minutes % 60).padStart(2, "0"),
  );
  show(
    "phase",
    s.mode === "steady"
      ? "Steady"
      : !phase.sun
        ? "Night"
        : phase.sun < 350
          ? phase.angle < 75
            ? "Dawn"
            : "Dusk"
          : "Daylight",
  );
  show(
    "play",
    movie
      ? movie.play
        ? "Pause"
        : "Play"
      : busy
        ? "Stop"
        : running
          ? "Pause"
          : "Play",
  );
  btn("play").classList.toggle("running", movie ? movie.play : running || busy);
  show("tick", "Tick " + fmt(t));
  show("legend", legends[select("view").value]);
  show("explain", descriptions[s.mode]);
  show("count", s.grains.length + " grains");
  show("largest", m.largest.length + " grains");
  show("loops", m.loops.size);
  show("groups", m.groups);
  show("old", m.old + " of " + m.pairs);
  const c = s.counts;
  show("docks", c.docks);
  show("splits", c.splits);
  show("made", c.builds);
  show("lost", c.losses);
  show("carry", c.carried);
  show("residual", "Residual " + residual(s));
  show(
    "total",
    fmt(s.total) +
      " units of matter · " +
      fmt(s.snow.length) +
      " flakes afloat · " +
      c.mutations +
      " colour changes",
  );
  const event = history.latest?.event;
  show(
    "join",
    event ? event.left + " + " + event.right + " grains" : "Waiting for a join",
  );
  show("when", event ? "Tick " + fmt(event.at) : "");
  btn("watch").disabled = !event || !live || busy;
  for (const id of ["keep", "restart", "tide"])
    btn(id).disabled = !live || busy;
  btn("restore").disabled = !saved || !live || busy;
  btn("find").disabled = !live || m.largest.length === 0;
  btn("ring").disabled = !live || !m.loops.size;
  btn("cut").disabled = !live || busy || !(g?.joint || g?.next || g?.prev);
  btn("follow").disabled = !live || !g;
  btn("follow").setAttribute("aria-pressed", String(following && live && !!g));
  mode.disabled = busy || !live;
  select("rate").disabled = !live;
  el("film").hidden = live;
  el("chapters").hidden = live;
  btn("watch").hidden = !live;
  el("caption").classList.toggle("replay", !live);
  el("release").hidden = !live || !selected;
  el("plot").hidden = !live;
  if (movie) {
    const e = movie.clip.event;
    const p = s.grains.find((g) => g.id === e.a);
    const intact = p?.joint?.at === e.at && p.joint.b.id === e.b;
    const group = p ? members(p) : null;
    const rings = [...m.loops].filter((q) => group?.has(q)).length;
    for (const mark of el("marks").children)
      mark.setAttribute(
        "aria-current",
        mark.getAttribute("data-at") === String(t) ? "step" : "false",
      );
    const stage =
      t < e.at ? "Approach" : intact ? "Bridge intact" : "First bridge lost";
    show(
      "caption",
      stage +
        " · " +
        (t < e.at
          ? e.left + " + " + e.right + " grains"
          : group
            ? group.size +
              " grains · " +
              rings +
              (rings === 1 ? " ring" : " rings")
            : "Grain dissolved") +
        " · Tick " +
        fmt(t),
    );
    seek.value = String(t);
    show("probe", "Join replay");
    show(
      "info",
      "Two colours mark the original members. Drag the timeline to inspect the moment they meet.",
    );
  } else {
    show(
      "caption",
      busy
        ? "Advancing " + remaining + " ticks"
        : following && g
          ? "Following grain " + g.id
          : "",
    );
    show(
      "probe",
      !selected
        ? "Follow a grain"
        : g
          ? "Grain " + g.id + " · " + members(g).size + " in group"
          : "Grain " + selected + " dissolved",
    );
    show(
      "info",
      g
        ? (g.parent ? "From grain " + g.parent : "Original grain") +
            " · " +
            g.food +
            "/5 flakes · " +
            g.energy +
            " charge · " +
            (g.joint ? "bridge strength " + g.joint.strength : "no bridge")
        : selected
          ? "Its material returned to the water. Choose another grain."
          : "Drag to orbit, scroll to zoom. Choose a grain to see what it holds together.",
    );
  }
  graph(s);
}

function reset() {
  lastImage = "";
  history.reset();
  release();
  stop();
  mode.value = world.mode;
  input("seed").value = String(world.seed);
}
btn("play").onclick = () => {
  budget = 0;
  if (movie) {
    if (movie.state.tick >= +seek.max)
      movie.state = structuredClone(movie.clip.start);
    movie.play = !movie.play;
  } else if (remaining) stop();
  else running = !running;
};
btn("step").onclick = () => {
  if (movie) {
    movie.play = false;
    if (movie.state.tick < +seek.max) tick(movie.state);
  } else {
    stop();
    advance();
  }
};
btn("tide").onclick = () => {
  stop();
  remaining = TIDE;
};
btn("restart").onclick = () => {
  if (!input("seed").reportValidity() || !input("seed").value) return;
  world = plant(+input("seed").value, mode.value as Mode);
  samples = [sample(world)];
  reset();
  running = true;
};
mode.onchange = () => {
  world.mode = mode.value as Mode;
  history.reset();
};
btn("keep").onclick = () => {
  saved = structuredClone({ state: world, points: samples });
  show(
    "saved",
    "Kept seed " +
      world.seed +
      " at tick " +
      fmt(world.tick) +
      " in this tab. Restore pauses there.",
  );
};
btn("restore").onclick = () => {
  if (saved) {
    const copy = structuredClone(saved);
    world = copy.state;
    samples = copy.points;
    reset();
  }
};
btn("watch").onclick = () => {
  const clip = history.latest;
  if (!clip) return;
  budget = 0;
  movie = {
    clip,
    state: structuredClone(clip.start),
    play: true,
    cam: { ...camera },
    resume: running,
  };
  seek.min = String(clip.start.tick);
  seek.max = String(Math.min(world.tick, clip.event.at + TIDE));
  el("marks").replaceChildren(
    ...milestones(clip, +seek.max).map(({ at, rings }) => {
      const button = document.createElement("button");
      button.dataset.at = String(at);
      button.textContent = rings + (rings === 1 ? " ring" : " rings");
      button.title = "Tick " + fmt(at);
      button.onclick = () => {
        seek.value = String(at);
        seek.dispatchEvent(new Event("input"));
        if (!movie) return;
        if (at === clip.event.at) {
          aimAtJoin(clip);
          return;
        }
        const anchor = movie.state.grains.find((g) => g.id === clip.event.a)!;
        const group = [...members(anchor)];
        const mean = (k: "x" | "y" | "z") =>
          group.reduce((sum, g) => sum + g[k], 0) / group.length;
        const view = framing(group, {
          x: mean("x"),
          y: mean("y"),
          z: mean("z"),
        });
        Object.assign(camera, view, { zoom: 3.5 });
      };
      return button;
    }),
  );
  aimAtJoin(clip);
};
function aimAtJoin(clip: Clip) {
  const a = replay(clip, clip.event.at).grains.find(
    (g) => g.id === clip.event.a,
  )!;
  const b = a.joint!.b;
  Object.assign(camera, framing([...arc(a), ...arc(b)], clip.center, [a, b]));
}
btn("again").onclick = () => {
  budget = 0;
  if (movie) {
    movie.state = structuredClone(movie.clip.start);
    aimAtJoin(movie.clip);
    movie.play = true;
  }
};
seek.oninput = () => {
  if (movie) {
    movie.play = false;
    movie.state = replay(movie.clip, +seek.value);
  }
};
function exitFilm() {
  budget = 0;
  if (movie) {
    Object.assign(camera, movie.cam);
    running = movie.resume;
    movie = null;
  }
}
btn("back").onclick = exitFilm;
btn("find").onclick = () => {
  const list = census(world).largest;
  const target = list.find((g) => g.joint) || list[0];
  if (target) focus(target.id, true);
};
btn("ring").onclick = () => {
  const set = census(world).loops;
  const p = [...set].find((g) => g.joint) ?? [...set][0];
  if (p) focus(p.id, true);
};
btn("release").onclick = release;
btn("follow").onclick = () => {
  following = !following;
  camera.zoom = following ? 2.75 : 1;
};
btn("cut").onclick = () => {
  const p = current();
  if (p && !movie) {
    stop();
    history.reset();
    cut(world, p);
    lastImage = "";
  }
};
btn("notes").onclick = () => notes.showModal();
btn("close").onclick = () => notes.close();
btn("big").onclick = () => {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void el("tank").requestFullscreen();
};
btn("big").hidden = !document.fullscreenEnabled;
function zoom(factor: number) {
  camera.zoom = clip(camera.zoom * factor, 0.65, 7);
}
btn("in").onclick = () => zoom(1.3);
btn("out").onclick = () => zoom(1 / 1.3);
btn("home").onclick = () => {
  if (movie) Object.assign(camera, home());
  else release();
};
let drag: {
  x: number;
  y: number;
  id: number;
  angle: number;
  pitch: number;
  moved: boolean;
} | null = null;
sea.onpointerdown = (e) => {
  if (drag) return;
  sea.setPointerCapture(e.pointerId);
  drag = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    angle: camera.yaw,
    pitch: camera.pitch,
    moved: false,
  };
};
sea.onpointermove = (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) > 4) drag.moved = true;
  if (drag.moved) {
    camera.yaw = drag.angle - dx * 0.008;
    camera.pitch = clip(drag.pitch + dy * 0.008, -1.5, 1.5);
  }
};
sea.onpointerup = (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  if (!movie && !drag.moved) {
    const pos = sea.getBoundingClientRect();
    const id = draw.pick(e.clientX - pos.left, e.clientY - pos.top);
    if (id) focus(id, following);
    else release();
  }
  drag = null;
};
sea.onlostpointercapture = () => {
  drag = null;
};
sea.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    zoom(Math.exp(-e.deltaY * 0.002));
  },
  { passive: false },
);
sea.onkeydown = (e) => {
  if (e.key === " ") btn("play").click();
  else if (e.key === "Escape") movie ? exitFilm() : release();
  else if (e.key === "ArrowLeft" || e.key === "ArrowRight")
    camera.yaw += e.key === "ArrowLeft" ? -0.1 : 0.1;
  else if (e.key === "ArrowUp" || e.key === "ArrowDown")
    camera.pitch = clip(
      camera.pitch + (e.key === "ArrowUp" ? 0.1 : -0.1),
      -1.5,
      1.5,
    );
  else return;
  e.preventDefault();
};

mode.value = world.mode;
input("seed").value = String(world.seed);
// A reproducible short entry point. Run the actual seed to the first tide.
if (new URLSearchParams(location.search).has("join")) {
  for (let i = 0; i < TIDE; i++) advance();
  hud();
  if (history.latest) btn("watch").click();
}
let lastImage = "";
let last = performance.now();
function frame(now: number) {
  try {
    const speed = movie ? 12 : +select("rate").value;
    const playing = movie ? movie.play : running;
    budget = playing
      ? Math.min(120, budget + (Math.min(100, now - last) * speed) / 1000)
      : 0;
    last = now;
    const until = performance.now() + 12;
    while ((budget >= 1 || remaining > 0) && performance.now() < until) {
      if (remaining) remaining--;
      else budget--;
      if (movie) {
        if (movie.state.tick < +seek.max) tick(movie.state);
        if (movie.state.tick >= +seek.max) {
          movie.play = false;
          budget = 0;
        }
      } else advance();
    }
    if (following && !movie && !current()) {
      following = false;
      Object.assign(camera, home());
    }
    const signature = [
      state().tick,
      state().seed,
      state().mode,
      camera.yaw,
      camera.pitch,
      camera.zoom,
      selected,
      movie?.clip.event.at,
      following,
      select("view").value,
      sea.clientWidth,
      sea.clientHeight,
      devicePixelRatio,
    ].join("/");
    if (signature !== lastImage) {
      lastImage = signature;
      draw.draw(
        state(),
        camera,
        movie ? 0 : selected,
        following,
        select("view").value,
        movie?.clip,
      );
    }
    hud();
    requestAnimationFrame(frame);
  } catch (error) {
    el("error").hidden = false;
    show("error", "The tank stopped. " + String(error));
    console.error(error);
  }
}
requestAnimationFrame(frame);
