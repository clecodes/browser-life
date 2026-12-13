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

// Count independent cycles with every edge continuously present over the
// window. Removing younger bonds can split the original connected component.
function survivingCycles(list: number[], age: (edge: number) => number) {
  const parent = new Map<number, number>();
  const root = (v: number) => {
    while (parent.has(v)) {
      const p = parent.get(v)!;
      if (parent.has(p)) parent.set(v, parent.get(p)!);
      v = p;
    }
    return v;
  };
  let count = 0;
  for (const edge of list) {
    if (age(edge) < 192) continue;
    const p = root(edges[edge].a),
      q = root(edges[edge].b);
    if (p === q) count++;
    else parent.set(p, q);
  }
  return count;
}

const material = ["#67f3e2", "#ffb65d"];

// Straight lateral strands occupy +x edges. Count each run starting at
// its left endpoint. A full periodic ring has no endpoint.
function longest(g: Cluster) {
  const next = new Map<number, number>(),
    prev = new Set<number>();
  for (const e of g.edges) {
    const { a, b, axis } = edges[e];
    if (axis === 0) {
      next.set(a, b);
      prev.add(b);
    }
  }
  let size = 1;
  for (const first of g.sites) {
    if (prev.has(first)) continue;
    let n = 1,
      i = first;
    while (next.has(i)) {
      const j = next.get(i)!;
      next.delete(i);
      i = j;
      n++;
    }
    size = Math.max(size, n);
  }
  return next.size ? X : size;
}

// Lay strands out in their shared physical coordinates. Cut the periodic
// axis in the largest gap, marking through-bonds at both ends of a full row.
function diagram(
  g: Cluster,
  grain: Int32Array,
  kind: Uint8Array,
  available: number,
  selected?: number,
) {
  const start = g.sites.map((i) => points[i].q);
  const span = (q: number) => Math.max(...start.map((a) => (a - q + X) % X));
  const left = start.reduce((a, b) => (span(a) <= span(b) ? a : b));
  const top = Math.max(...g.sites.map((i) => points[i].h)),
    bottom = Math.min(...g.sites.map((i) => points[i].h)),
    stride = Math.max(15, Math.min(26, (available - 43) / (span(left) + 1))),
    width = 43 + (span(left) + 1) * stride,
    height = 28 + (top - bottom) * 32;
  const x = (i: number) => 35 + stride * (0.5 + ((points[i].q - left + X) % X)),
    y = (i: number) => 14 + 32 * (top - points[i].h);
  let svg = `<svg role="img" aria-label="Grain types and bonds by layer" viewBox="0 0 ${width} ${height}" style="width:${width}px">`;
  for (let h = top; h >= bottom; h--)
    svg += `<text x="14" y="${18 + 32 * (top - h)}" fill="#cfecf7">L${h}</text>`;
  for (const e of g.edges) {
    const { a, b, axis } = edges[e],
      path =
        x(a) > x(b)
          ? `M${x(a)} ${y(a)}h${stride / 2} M${x(b)} ${y(b)}h-${stride / 2}`
          : `M${x(a)} ${y(a)}L${x(b)} ${y(b)}`;
    const dash = axis === 3 ? 'stroke-dasharray="3 2"' : "";
    svg += `<path d="${path}" stroke="${e === selected ? "#fff" : "#aec2d9"}" stroke-width="${e === selected ? 5 : 2}" ${dash}/>`;
  }
  for (const i of g.sites) {
    const id = grain[i],
      t = kind[id];
    svg += `<g transform="translate(${x(i)},${y(i)})">
      <title>Grain ${id}</title><circle r="${Math.min(9.5, stride / 2 - 1.4)}" fill="${material[t]}"/>
      <text y="4" fill="#062031">${t ? "B" : "A"}</text></g>`;
  }
  return svg + "</svg>";
}

export function view(spec: Spec) {
  const history = spec.name !== "Reach";
  let isolated = false,
    stopAt: number | undefined;
  const mechanism = document.createElement("p");
  mechanism.id = "mechanism";
  get("note").after(mechanism);
  const trail = document.createElement("p");
  trail.id = "trail";
  mechanism.after(trail);
  const ledger = document.createElement("div");
  ledger.id = "lineage-table";
  mechanism.before(ledger);
  const cross = document.createElement("button");
  cross.id = "bridge";
  cross.hidden = true;
  cross.textContent = "Find crossing";
  trail.after(cross);
  const legend = document.querySelector<HTMLElement>(".under .line")!;
  const ages = legend.innerHTML;
  const layerView = document.createElement("div");
  layerView.id = "strands";
  get("summary").after(layerView);
  const mode = document.createElement("button");
  mode.id = "material";
  mode.title = "Switch between grain types and bond ages";
  btn("out").before(mode);
  let showTypes = true;
  function displayMode() {
    mode.hidden = !run.types;
    const types = !!run.types && showTypes;
    mode.textContent = types ? "Show age" : "Show types";
    legend.classList.toggle("materials", types);
    legend.innerHTML = types
      ? "<span>Grains</span><b>A</b><b>B</b><span>Small dots are free</span>"
      : ages;
  }
  mode.onclick = () => {
    showTypes = !showTypes;
    displayMode();
    draw();
  };
  if (history) {
    const tools = document.createElement("div");
    tools.className = "line actions";
    tools.innerHTML =
      '<button id="isolate" aria-pressed="false">Isolate</button><button id="replay">Replay 192 ticks</button>';
    btn("cycle").parentElement!.after(tools);
    const past = document.createElement("div");
    past.id = "survival";
    get("selection").before(past);
    document.querySelector(".stages")!.innerHTML =
      "<span>192+ ticks</span><span>96+ ticks</span><strong>All bonds</strong>";
  }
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
    displayMode();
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
    for (const [i, limit] of (history ? [192, 96, 0] : [96, 48, 0]).entries()) {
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
    const types = showTypes ? run.types : undefined;
    hits = [];
    // Isolating a component hides signals and loose grains only in the
    // projection. Every contact continues running in the same world.
    const shown = isolated
      ? { ...w, sea: { ...sea, active: new Set<number>(), packets: [] } }
      : w;
    paint(
      { w: shown, now: t, scene: [], expected: undefined },
      camera,
      !!focus,
      !isolated && !types,
      {
        focus,
        links: [],
        missing: [],
        ceiling: 45,
        selected: selectedKey,
        instrument: {
          opacity: (e) =>
            types
              ? 0
              : chosen.has(e)
                ? 1
                : isolated
                  ? 0
                  : !selected
                    ? 1
                    : zoom
                      ? 0.2
                      : 0.73,
          ink: (e) => colour(age(e)),
          draw(c, screen) {
            c.save();
            function bead(
              site: number,
              id: number,
              size: number,
              alpha: number,
            ) {
              const { x, y, k } = screen[site];
              const r = Math.max(1.2, k * size);
              c.globalAlpha = alpha;
              c.fillStyle = material[types![id]];
              c.beginPath();
              c.arc(x, y, r, 0, 2 * Math.PI);
              c.fill();
              if (size > 0.1) {
                c.lineWidth = Math.max(1, k * 0.034);
                c.strokeStyle = "#052437";
                c.stroke();
                c.fillStyle = "#ffffffaa";
                c.beginPath();
                c.arc(x - r * 0.27, y - r * 0.31, r * 0.27, 0, Math.PI * 2);
                c.fill();
              }
            }
            if (types && !isolated)
              sea.free.forEach((id, i) => {
                if (id) bead(i, id, 0.055, zoom ? 0.24 : 0.52);
              });
            for (const e of sea.bonded) {
              const { a, b } = edges[e],
                p = screen[a],
                q = screen[b];
              if (
                Math.abs(p.z - q.z) >= 2 ||
                Math.hypot(p.x - q.x, p.y - q.y) >= p.k * 2
              )
                continue;
              if (!isolated || chosen.has(e)) hits.push({ e, p, q });
              if (types) {
                if (isolated && !chosen.has(e)) continue;
                const weak = edges[e].axis === 3;
                c.globalAlpha = chosen.has(e) ? 1 : zoom ? 0.24 : 0.58;
                c.lineWidth = Math.max(1.2, p.k * (weak ? 0.05 : 0.11));
                c.strokeStyle = weak ? "#e6bddf" : "#dcf8ff";
                c.setLineDash(weak ? [p.k * 0.085, p.k * 0.11] : []);
                c.beginPath();
                c.moveTo(p.x, p.y);
                c.lineTo(q.x, q.y);
                c.stroke();
                c.setLineDash([]);
                continue;
              }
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
            if (types) {
              if (!isolated)
                for (const g of groups)
                  if (g !== selected)
                    for (const i of g.sites)
                      bead(i, sea.grain[i], 0.165, zoom ? 0.24 : 0.78);
              for (const i of selected?.sites ?? [])
                bead(i, sea.grain[i], 0.22, 1);
            }
            for (const [edge, ink] of run.marks?.() ?? []) {
              const { a, b } = edges[edge],
                p = screen[a],
                q = screen[b];
              if (isolated && !chosen.has(edge)) continue;
              if (Math.hypot(p.x - q.x, p.y - q.y) > p.k * 2) continue;
              c.globalAlpha = 1;
              c.strokeStyle = ink;
              c.lineWidth = 2;
              c.beginPath();
              c.arc(
                (p.x + q.x) / 2,
                (p.y + q.y) / 2,
                Math.max(4, p.k * 0.17),
                0,
                Math.PI * 2,
              );
              c.stroke();
            }
            c.restore();
          },
        },
      },
    );
    slices(selected);
    const kind = run.types;
    layerView.innerHTML =
      kind && selected
        ? diagram(
            selected,
            sea.grain,
            kind,
            get("summary").clientWidth - 22,
            selectedKey,
          )
        : "";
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
    if (history) {
      const past = get("survival");
      past.hidden = !selected;
      btn("isolate").disabled = !selected && !isolated;
      btn("isolate").setAttribute("aria-pressed", String(isolated));
      btn("isolate").textContent = isolated ? "Show all" : "Isolate";
      btn("replay").disabled = !selected || !selected.oldest;
      if (selected) {
        const old = survivingCycles(selected.edges, age);
        const duration = Math.min(192, selected.oldest);
        btn("replay").textContent = duration
          ? "Replay " + duration + " ticks"
          : "Replay";
        past.innerHTML = selected.cycles
          ? "<strong>" +
            old +
            " of " +
            selected.cycles +
            "</strong> independent cycles use only bonds aged 192+ ticks." +
            '<div class="balance"><i style="width:' +
            (100 * old) / (selected.cycles || 1) +
            '%"></i></div>'
          : "This structure has no closed cycle yet.";
      }
    }
    if (selected) {
      const g = selected;
      stats("summary", {
        ...(kind
          ? { "Longest strand": longest(g) }
          : { Bonds: g.edges.length }),
        Cycles: g.cycles,
        "Oldest (ticks)": g.oldest,
      });
      get("selection").textContent = kind
        ? (pin
            ? "Grains " +
              pin.u +
              " + " +
              pin.v +
              " · bonded at tick " +
              num(pin.born) +
              ". "
            : "") +
          "Lateral bonds are strong. Vertical bonds are weak and dashed in the type view."
        : (selectedKey !== undefined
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
    groups = clusters(w);
    const lengths = new Map<Cluster, number>();
    if (run.types) for (const g of groups) lengths.set(g, longest(g));
    groups.sort(
      (a, b) =>
        (lengths.get(b) ?? 0) - (lengths.get(a) ?? 0) ||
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
    if (history)
      get("note").textContent =
        "Sketches show surviving bonds in this structure. Replay follows its oldest bond and everything attached to it. A surviving cycle can acquire new neighbours without gaining cycles.";
    if (run.types)
      get("note").textContent =
        "The longest lateral strand appears first. Each row shows one layer. Labels L0–L5 run from floor to surface. Pin a bond to follow the same pair as it moves.";
    mechanism.textContent = run.caption?.() ?? "";
    if (run.crossing) {
      const data = run.crossing();
      ledger.innerHTML =
        "<table><caption>Families released before the switch</caption><thead><tr><th>Stage</th><th>Alternating</th><th>Repeat</th></tr></thead><tbody>" +
        data
          .map(
            ([a, b], i) =>
              "<tr><th>" +
              ["Parents", "Children", "Grandchildren"][i] +
              "</th><td>" +
              a +
              "</td><td>" +
              b +
              "</td></tr>",
          )
          .join("") +
        "</tbody></table>";
      cross.hidden = false;
    }
    const visit = btn("handoff");
    if (visit) {
      visit.hidden = !run.copy;
      visit.disabled = t >= run.end;
    }
    const x = run.copy?.();
    if (visit)
      btn("watchCopy").hidden = !(x && t === x.released && x.depth >= 2);
    trail.textContent =
      x && t === x.released && x.depth >= 2
        ? "Handoff " +
          x.depth +
          " · joined at " +
          x.formed +
          ", separated at " +
          t +
          " · grains " +
          x.ids.join(", ")
        : (run.trail?.() ?? "");
    seek.value = String(t);
    btn("step").disabled = btn("next").disabled = t >= run.end;
    draw();
    timeline();
  }
  if (spec.name !== "Reach") {
    const event = document.createElement("button");
    event.textContent = "Next handoff";
    event.id = "handoff";
    event.hidden = true;
    const watch = document.createElement("button");
    watch.id = "watchCopy";
    watch.hidden = true;
    watch.textContent = "Replay separation";
    trail.after(event, watch);
    watch.onclick = () => {
      const x = run.copy?.();
      if (!x || x.released !== run.w.sea.t || x.depth < 2) return;
      const [a, b] = x.ids.slice(-3);
      pin = [...run.w.bonds.values()].find((q) => q.u === a && q.v === b);
      isolated = zoom = true;
      go(x.formed);
      stopAt = x.released;
      get<HTMLSelectElement>("speed").value = "24";
      toggle();
    };
    function findHandoff(bridge: boolean) {
      if (bridge) go(7680);
      pause();
      pin = undefined;
      isolated = false;
      while (run.w.sea.t < (bridge ? 9216 : run.end)) {
        run.step();
        const t = run.w.sea.t;
        if (t % 48 === 0) record();
        const x = run.copy?.();
        if (
          x &&
          x.released === t &&
          x.depth >= 2 &&
          (!bridge || run.crossed?.() === t)
        ) {
          const [a, b] = x.ids.slice(-3);
          pin = [...run.w.bonds.values()].find(
            (bond) => bond.u === a && bond.v === b,
          );
          zoom = true;
          isolated = true;
          break;
        }
      }
      if (run.w.sea.t === run.end) run.check();
      render();
      if (bridge && run.crossed?.() !== run.w.sea.t)
        trail.textContent =
          "None of the tracked parents released a new copy in time.";
    }
    event.onclick = () => findHandoff(false);
    cross.onclick = () => findHandoff(true);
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
    stopAt = undefined;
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
        const until = stopAt ?? run.end;
        advance(Math.min(until, run.w.sea.t + n));
        if (run.w.sea.t === until) pause();
      }
    }
    requestAnimationFrame(loop);
  }
  function pick(e?: number) {
    pause();
    if (e === undefined) isolated = false;
    pin = e === undefined ? undefined : run.w.bonds.get(e);
    draw();
  }
  if (history) {
    btn("isolate").onclick = () => {
      isolated = !isolated;
      if (isolated && !pin && selected)
        pick(selected.edges.slice().sort((a, b) => age(b) - age(a))[0]);
      else draw();
    };
    btn("replay").onclick = () => {
      if (!selected || !selected.oldest) return;
      const until = run.w.sea.t,
        oldest = selected.edges.slice().sort((a, b) => age(b) - age(a))[0];
      pin = run.w.bonds.get(oldest);
      zoom = true;
      go(until - Math.min(192, selected.oldest));
      stopAt = until;
      toggle();
    };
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
    isolated = false;
    reset();
    go(t);
  };
  get("setup").onsubmit = (e) => {
    e.preventDefault();
    currentSeed = seed.valueAsNumber;
    pin = undefined;
    isolated = false;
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
  const fit = () =>
    Object.assign(
      camera,
      run.types
        ? { yaw: 0.28, pitch: 0.42, zoom: 0.95 }
        : { yaw: 1.03, pitch: 0.68, zoom: 1 },
    );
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
  reset();
  fit();
  if (spec.moment) {
    const [label, t] = spec.moment,
      b = document.createElement("button");
    b.textContent = label;
    b.className = "green";
    b.onclick = () => go(t);
    btn("end").after(b);
  }
  go(spec.moment?.[1] ?? 480);
  new ResizeObserver(() => {
    draw();
    timeline();
  }).observe(tank);
  requestAnimationFrame(loop);
}
