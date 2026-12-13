import "../theme-core.ts";
import { orbit } from "../nacre/orbit.ts";
import { initial, aquarium, average, type P } from "../wake/lens.ts";
import { edges, points, wrap, sun, heat, X, Y } from "../wake/water.ts";
import { type Spec } from "./measure.ts";
import { clusters, type Cluster } from "./clusters.ts";

const get = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const btn = (key: string) => get<HTMLButtonElement>(key);
const candidate = (g: Cluster) =>
  g.cycles >= 2 && g.oldest >= 96 && g.youngest < 48;
const colour = (age: number) =>
  age < 48 ? "#47f7b2" : age < 96 ? "#85c7ff" : "#ff9575";
const num = (n: number) => n.toLocaleString("en-US");
function surface(name: string) {
  const canvas = get<HTMLCanvasElement>(name),
    w = canvas.clientWidth,
    h = canvas.clientHeight,
    d = Math.min(2, devicePixelRatio);
  canvas.width = Math.round(w * d);
  canvas.height = Math.round(h * d);
  const c = canvas.getContext("2d")!;
  c.scale(d, d);
  return { c, w, h };
}
function stats(name: string, values: Record<string, number>) {
  get(name).innerHTML = Object.entries(values)
    .map(([k, v]) => "<span><b>" + num(v) + "</b>" + k + "</span>")
    .join("");
}

export function view(spec: Spec) {
  document.title = spec.name + " · Cadence Garden";
  get("name").textContent = spec.name;
  get("question").textContent = spec.question;
  const tank = get<HTMLCanvasElement>("tank"),
    camera = initial(),
    paint = aquarium(tank);
  const seek = get<HTMLInputElement>("seek"),
    arm = get<HTMLSelectElement>("arm"),
    seed = get<HTMLInputElement>("seed");
  for (const key of spec.arms)
    arm.add(
      new Option(
        key.replace(/([A-Z])/g, " $1").replace(/^./, (s) => s.toUpperCase()),
        key,
      ),
    );
  let currentSeed = 1,
    run: ReturnType<Spec["create"]>,
    playing = false,
    budget = 0,
    last = 0,
    zoom = false;
  let samples: { links: number; active: number }[] = [],
    hits: { e: number; p: P; q: P }[] = [];
  let groups: Cluster[] = [],
    selected: Cluster | undefined,
    pin: { u: number; v: number; born: number } | undefined;
  const age = (e: number) => run.w.sea.t - run.w.bonds.get(e)!.born;
  const reset = () => {
    run = spec.create(currentSeed, arm.value);
    seek.max = String(run.end);
    get("limit").textContent = num(run.end);
    samples = [];
    record();
  };
  function record() {
    const w = run.w;
    samples[w.sea.t / 48] = {
      links: w.bonds.size,
      active: clusters(w).filter(candidate).length,
    };
  }
  function timeline() {
    const { c, w, h } = surface("timeline");
    const top = Math.max(...samples.map((p) => p.links), 1),
      scale = w / run.end;
    c.fillStyle = "#7c9d991c";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#3f94b3";
    samples.forEach(({ links, active }, i) => {
      const x = i * 48 * scale,
        r = ((h - 11) * links) / top;
      c.fillStyle = "#4194bb";
      c.fillRect(x - 24 * scale, h - r, 48 * scale + 0.3, r);
      if (active) {
        c.fillStyle = "#11ac79";
        c.fillRect(x - 24 * scale, 1, 48 * scale + 0.3, 7);
      }
    });
    c.fillStyle = getComputedStyle(document.body).color;
    c.fillRect(Math.max(0, run.w.sea.t * scale - 2), 0, 2, h);
  }
  // Show only surviving parts of the same present-day component in each slice.
  function slices(group?: Cluster) {
    const { c, w, h } = surface("cutaway");
    c.lineCap = "round";
    if (!group) return;
    const centre = average(group.sites);
    const xy = group.sites.map((i) => {
      const p = points[i],
        dx = wrap(p.x - centre.x, X),
        dy = wrap(p.y - centre.y, Y) * 0.866;
      const { yaw, pitch } = camera;
      return [
        dx * Math.cos(yaw) + dy * Math.sin(yaw),
        (dx * Math.sin(yaw) - dy * Math.cos(yaw)) * Math.sin(pitch) -
          (p.h - centre.h) * Math.cos(pitch),
      ];
    });
    const extent = (j: number) =>
      Math.max(...xy.map((p) => Math.abs(p[j])), 0.6);
    const k = Math.min(
      (w / 3 - 18) / (2 * extent(0)),
      (h - 20) / (2 * extent(1)),
    );
    const position = new Map(group.sites.map((site, i) => [site, xy[i]]));
    for (const [i, limit] of [96, 48, 0].entries()) {
      const cx = ((i + 0.5) * w) / 3;
      let live = 0;
      for (const e of group.edges) {
        if (age(e) < limit) continue;
        const { a, b } = edges[e],
          p = position.get(a)!,
          q = position.get(b)!;
        if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 1.5) continue;
        c.strokeStyle = colour(age(e));
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(cx + p[0] * k, h / 2 + p[1] * k);
        c.lineTo(cx + q[0] * k, h / 2 + q[1] * k);
        c.stroke();
        live++;
      }
      if (!live) {
        c.fillStyle = "#9db8c5";
        c.textAlign = "center";
        c.fillText("—", cx, h / 2);
      }
    }
  }
  function draw() {
    const { w } = run,
      { sea } = w,
      t = sea.t;
    const selectedKey =
      pin &&
      [...w.bonds].find(
        ([, b]) =>
          b.born === pin!.born &&
          ((b.u === pin!.u && b.v === pin!.v) ||
            (b.v === pin!.u && b.u === pin!.v)),
      )?.[0];
    selected = pin
      ? groups.find((g) => g.edges.includes(selectedKey!))
      : groups[0];
    const focus = zoom && selected ? average(selected.sites) : undefined,
      chosen = new Set(selected?.edges);
    hits = [];
    paint(
      { w, now: t, scene: [], expected: undefined },
      camera,
      !!focus,
      true,
      {
        focus,
        links: [],
        missing: [],
        ceiling: 45,
        selected: selectedKey,
        instrument: {
          opacity: (e) => (!selected || chosen.has(e) ? 1 : zoom ? 0.2 : 0.73),
          ink: (e) => colour(age(e)),
          draw(c, screen) {
            c.save();
            for (const e of sea.bonded) {
              const { a, b } = edges[e],
                p = screen[a],
                q = screen[b];
              if (
                Math.abs(p.z - q.z) >= 2 ||
                Math.hypot(p.x - q.x, p.y - q.y) >= p.k * 2
              )
                continue;
              hits.push({ e, p, q });
              if (!chosen.has(e)) continue;
              c.beginPath();
              c.moveTo(p.x, p.y);
              c.lineTo(q.x, q.y);
              c.strokeStyle = colour(age(e));
              c.globalAlpha = 0.25;
              c.lineWidth = p.k * 0.41;
              c.stroke();
              c.globalAlpha = 1;
              c.lineWidth = Math.max(2, p.k * 0.065);
              c.stroke();
            }
            c.restore();
          },
        },
      },
    );
    slices(selected);
    get("focus").textContent = pin
      ? selected
        ? "Pinned bond"
        : "Bond absent"
      : selected
        ? "Featured structure"
        : "No live bonds";
    btn("pin").textContent = pin ? "Unpin" : "Pin";
    btn("pin").disabled = !pin && !selected;
    btn("pin").setAttribute("aria-pressed", String(!!pin));
    btn("follow").setAttribute("aria-pressed", String(zoom));
    btn("follow").textContent = zoom ? "Whole tank" : "Close-up";
    btn("cycle").disabled = !groups.length;
    btn("follow").disabled = !selected && !zoom;
    if (selected) {
      const g = selected;
      stats("summary", {
        Bonds: g.edges.length,
        Cycles: g.cycles,
        "Oldest (ticks)": g.oldest,
      });
      get("selection").textContent =
        (selectedKey !== undefined
          ? "Bond " + selectedKey + " · age " + age(selectedKey) + ". "
          : candidate(g)
            ? "Candidate. "
            : "") +
        g.edges.filter((e) => age(e) < 48).length +
        " recent bonds. " +
        (g.integrated
          ? "An old and a new bond share a cycle."
          : "No cycle contains both old and new bonds.");
    } else {
      get("summary").textContent = "";
      get("selection").textContent = pin
        ? "This bond is absent at this tick. Unpin to follow the featured structure."
        : "No component to show. Play to watch for assembly.";
    }
  }
  function render() {
    const { w } = run,
      t = w.sea.t,
      phase = t + w.sea.phase;
    groups = clusters(w).sort(
      (a, b) =>
        +candidate(b) - +candidate(a) ||
        b.cycles - a.cycles ||
        b.edges.length - a.edges.length ||
        b.oldest - a.oldest,
    );
    get("clock").textContent = "Tick " + num(t);
    get("sun").textContent =
      "Light " +
      Math.round((sun(phase, w.sea.policy === "steady") * 100) / 1024) +
      "% · Heat " +
      Math.round((heat(phase, w.sea.policy === "steady") * 100) / 1024) +
      "%";
    stats("census", {
      Bonds: w.bonds.size,
      Structures: groups.length,
      Candidates: groups.filter(candidate).length,
    });
    get("note").textContent =
      "The sketches build up the current structure from its oldest surviving bonds. Candidates appear first, followed by structures with the most cycles and bonds.";
    seek.value = String(t);
    btn("step").disabled = btn("next").disabled = t >= run.end;
    draw();
    timeline();
  }
  function advance(to: number, find = false) {
    if (to < run.w.sea.t) reset();
    while (run.w.sea.t < to) {
      run.step();
      const t = run.w.sea.t;
      if (t % 48 === 0) {
        record();
        if (find && samples[t / 48].active) break;
      }
    }
    if (run.w.sea.t === run.end) run.check();
    render();
  }
  function pause() {
    playing = false;
    btn("play").textContent = "Play";
  }
  function go(to: number) {
    pause();
    advance(Math.min(run.end, Math.max(0, Math.round(to))));
  }
  function toggle() {
    if (playing) return pause();
    if (run.w.sea.t === run.end) go(0);
    playing = true;
    last = performance.now();
    budget = 0;
    btn("play").textContent = "Pause";
  }
  function loop(now: number) {
    if (playing) {
      budget +=
        (Math.max(0, Math.min(now - last, 140)) *
          Number(get<HTMLSelectElement>("speed").value)) /
        1000;
      last = now;
      if (budget >= 1) {
        const n = Math.floor(budget);
        budget -= n;
        advance(Math.min(run.end, run.w.sea.t + n));
        if (run.w.sea.t === run.end) pause();
      }
    }
    requestAnimationFrame(loop);
  }
  function pick(e?: number) {
    pause();
    pin = e === undefined ? undefined : run.w.bonds.get(e);
    draw();
  }
  btn("pin").onclick = () =>
    pick(
      pin
        ? undefined
        : selected?.edges.slice().sort((a, b) => age(b) - age(a))[0],
    );
  btn("cycle").onclick = () =>
    pick(groups[(groups.indexOf(selected!) + 1) % groups.length].edges[0]);
  btn("follow").onclick = () => {
    zoom = !zoom;
    draw();
  };
  btn("play").onclick = toggle;
  btn("step").onclick = () => go(run.w.sea.t + 1);
  btn("start").onclick = () => go(0);
  btn("mid").onclick = () => go(run.end / 2);
  btn("end").onclick = () => go(run.end);
  btn("next").onclick = () => {
    pause();
    pin = undefined;
    advance(run.end, true);
  };
  arm.onchange = () => {
    const t = run.w.sea.t;
    seed.value = String(currentSeed);
    pin = undefined;
    reset();
    go(t);
  };
  get("setup").onsubmit = (e) => {
    e.preventDefault();
    currentSeed = seed.valueAsNumber;
    pin = undefined;
    reset();
    go(0);
  };
  // Long backward seeks require replay from the start. Wait for release
  // during a pointer drag so the browser can keep moving the slider.
  seek.oninput = () => {
    pause();
    if (!seek.matches(":active")) go(+seek.value);
  };
  seek.onchange = () => go(+seek.value);
  get("timeline").onclick = (e) =>
    go((e.offsetX / get("timeline").clientWidth) * run.end);
  const fit = () => Object.assign(camera, { yaw: 1.03, pitch: 0.68, zoom: 1 });
  btn("fit").onclick = () => {
    fit();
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
  let down: PointerEvent | undefined;
  tank.addEventListener("pointerdown", (e) => (down = e));
  tank.addEventListener("pointerup", (e) => {
    if (
      !down ||
      Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) > 5
    )
      return;
    const rect = tank.getBoundingClientRect(),
      x = e.clientX - rect.left,
      y = e.clientY - rect.top;
    let best = 14,
      edge: number | undefined;
    for (const { e: k, p, q } of hits) {
      const dx = q.x - p.x,
        dy = q.y - p.y,
        u = Math.max(
          0,
          Math.min(
            1,
            ((x - p.x) * dx + (y - p.y) * dy) / (dx * dx + dy * dy || 1),
          ),
        );
      const d = Math.hypot(x - p.x - u * dx, y - p.y - u * dy);
      if (d < best) {
        best = d;
        edge = k;
      }
    }
    if (edge !== undefined) pick(edge);
  });
  fit();
  reset();
  go(480);
  new ResizeObserver(() => {
    draw();
    timeline();
  }).observe(tank);
  requestAnimationFrame(loop);
}
