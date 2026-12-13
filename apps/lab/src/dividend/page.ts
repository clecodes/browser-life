import "../theme-core.ts";
import { el } from "../imprint/rail.ts";
import { id } from "../imprint/study.ts";
import { END } from "../imprint/memory.ts";
import { rough } from "../undertow/tide.ts";
import { edges, X, Y, heat, sun } from "../wake/water.ts";
import { initial, aquarium, average, type P } from "../wake/lens.ts";
import { orbit } from "../nacre/orbit.ts";
import { world, type Config, type Game, type Route, COST } from "./world.ts";
import { component, lineage, roleKeys, type Role } from "./census.ts";

const canvas = el<HTMLCanvasElement>("tank"),
  paint = aquarium(canvas),
  camera = initial();
const sel = (k: string) => el<HTMLSelectElement>(k),
  seek = el<HTMLInputElement>("seek");
const inks = { donor: "#40ffbb", recipient: "#ffad60" },
  names = { donor: "Payer", recipient: "Recipient" };
const modes = ["give", "burn", "hold", "whole", "mixed"] as const;
type Choice = (typeof modes)[number];
const scenes = new Map<Choice, ReturnType<typeof record>>();
const codes = [
  "#f8db64",
  "#ff89ad",
  "#48f4b3",
  "#ab9aff",
  "#f5a664",
  "#39d9ff",
  "#def68c",
  "#f085fd",
];
function record(config: Config) {
  const g = world(config).run();
  g.tank.check();
  const a = g.tide.acts[0],
    lines = lineage(g);
  const list = Array.from(lines.values());
  const copied = (role: Role, t: number) =>
    list.filter((l) => l.role === role && l.depth && l.intact && l.born <= t)
      .length;
  return { a, lines, list, copied, config };
}
let live: Game,
  scene: ReturnType<typeof record>,
  choice: Choice = "give",
  playing = false,
  last = 0,
  rest = 0,
  seed = 2,
  route: Route = "contact";
let pin: number | undefined;
let hits: { e: number; key: number; p: P; q: P }[] = [];
function resetCamera() {
  Object.assign(camera, { yaw: 1.02, pitch: 0.65, zoom: 1.02 });
}
function render() {
  if (!live) return;
  const { tide: m, tank, now: t } = live,
    sea = tank.w.sea;
  const { a, lines, list } = scene;
  const code = (e: number) => id(e, m.born[e]);
  const layer = sel("layer").value;
  const on = [...sea.bonded];
  const member = on.find((e) => code(e) === pin);
  const relevant = on.filter((e) => lines.has(code(e)));
  const selected =
    member ??
    relevant.find((e) => lines.get(code(e))!.role === "donor") ??
    relevant[0];
  const near = a && t >= a.tick - 1 && t <= a.tick + 4;
  const centre =
    member !== undefined
      ? [member]
      : near
        ? [a.donor.edge, a.recipient.edge]
        : selected !== undefined
          ? [selected]
          : [];
  const group = new Set<number>();
  for (const e of member !== undefined ? [member] : relevant)
    if (!group.has(e))
      for (const k of component(e, (j) => !!sea.voltage[j])) group.add(k);
  const focus =
    centre.length && sel("view").value === "pair"
      ? average(centre.flatMap((e) => [edges[e].a, edges[e].b]))
      : undefined;
  const ink = (e: number) => {
    const l = lines.get(code(e));
    if (layer === "charge")
      return (
        "hsl(" + Math.round(219 - (174 * sea.voltage[e]) / 860) + " 94% 68%)"
      );
    if (layer === "help") return m.help[e] ? "#fbdf5c" : "#b8c5ec";
    if (layer === "family")
      return codes[Math.floor((m.root[e] - 1) / 6)] ?? "#8196aa";
    return l
      ? l.intact
        ? inks[l.role]
        : "#d68ff7"
      : group.has(e)
        ? "#82cffe"
        : "#bcd3e4";
  };
  hits = [];
  paint(
    { w: tank.w, now: t, scene: [], expected: undefined },
    camera,
    !!focus,
    true,
    {
      focus,
      links: [],
      missing: [],
      ceiling: 45,
      roughFloor: Uint8Array.from(
        { length: X * Y },
        (_, j) => +rough(m.cfg, t, j),
      ),
      braced: m.until,
      instrument: {
        ink,
        opacity: (e) => (group.size && !group.has(e) && focus ? 0.55 : 1),
        draw(c, screen) {
          c.save();
          c.globalAlpha = 1;
          const mid = (e: number) => {
            const p = screen[edges[e].a],
              q = screen[edges[e].b];
            return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
          };
          const ring = (e: number, color: string, dash = false) => {
            const p = mid(e);
            c.beginPath();
            c.arc(p.x, p.y, 11, 0, 2 * Math.PI);
            c.setLineDash(dash ? [4, 3] : []);
            c.strokeStyle = "#001a2a";
            c.lineWidth = 5;
            c.stroke();
            c.strokeStyle = color;
            c.lineWidth = 2.6;
            c.stroke();
            c.setLineDash([]);
          };
          for (const e of on) {
            const p = screen[edges[e].a],
              q = screen[edges[e].b];
            if (Math.hypot(p.x - q.x, p.y - q.y) > p.k * 2) continue;
            hits.push({ e, p, q, key: code(e) });
            const l = lines.get(code(e));
            if (l) ring(e, l.intact ? inks[l.role] : "#d68ff7");
          }
          if (member !== undefined) ring(member, "white");
          if (near) {
            const p = mid(a.donor.edge),
              q = mid(a.recipient.edge);
            if (
              t === a.tick &&
              choice !== "hold" &&
              choice !== "burn" &&
              Math.hypot(p.x - q.x, p.y - q.y) < canvas.clientWidth * 0.55
            ) {
              c.beginPath();
              c.moveTo(p.x, p.y);
              c.lineTo(q.x, q.y);
              c.lineWidth = 3;
              c.strokeStyle = "#fff3a2";
              c.stroke();
            }
            for (const r of roleKeys) {
              const e = a[r].edge,
                pos = mid(e),
                u = pos.x,
                v = pos.y,
                dx = r === "donor" ? -1 : 1;
              if (t >= a.tick) ring(e, inks[r], true);
              const text =
                names[r] +
                (t === a.tick
                  ? choice === "hold"
                    ? ""
                    : r === "donor"
                      ? " −128"
                      : choice === "burn"
                        ? ""
                        : " +128"
                  : "");
              c.font = "bold 13px system-ui";
              const w = c.measureText(text).width + 20,
                x = Math.min(
                  canvas.clientWidth - w - 6,
                  Math.max(6, u - w / 2 + dx * 76),
                ),
                y = Math.max(
                  48,
                  Math.min(canvas.clientHeight - 70, v + dx * 65 - 14),
                );
              c.beginPath();
              c.moveTo(u, v);
              c.lineTo(x + w / 2, y + 14);
              c.lineWidth = 1;
              c.strokeStyle = inks[r];
              c.stroke();
              c.beginPath();
              c.roundRect(x, y, w, 28, 7);
              c.fillStyle = "#031628ed";
              c.fill();
              c.stroke();
              c.fillStyle = inks[r];
              c.fillText(text, x + 10, y + 18);
            }
          }
          c.restore();
        },
      },
    },
  );
  seek.value = String(t);
  el("clock").textContent =
    `Tick ${t}  ·  Light ${Math.round(sun(t + sea.phase) / 10.24)}%  ·  Heat ${Math.round(heat(t + sea.phase) / 10.24)}%`;
  const key =
    layer === "lines"
      ? [
          ["#82cffe", "Connected"],
          ["#d68ff7", "Mutated"],
        ]
      : layer === "help"
        ? [
            ["#fbdf5c", "Can give"],
            ["#b8c5ec", "Off"],
          ]
        : layer === "charge"
          ? [
              ["#50bcff", "Low"],
              ["#fcca52", "High"],
            ]
          : [["#f8db64", "Hue by founder ring"]];
  el("key").innerHTML = [
    ...[
      ["#40ffbb", "Payer"],
      ["#ffad60", "Recipient"],
    ],
    ...key,
  ]
    .map(([v, k]) => `<span><i style="background:${v}"></i> ${k}</span>`)
    .join("");
  const status = el("caption");
  const h = live.config.mode;
  const cost = h === "hold" ? 0 : COST,
    credit = h === "burn" ? 0 : cost;
  el("time").textContent = a ? "Tick " + a.tick : "No act";
  el("bill").innerHTML = a
    ? roleKeys
        .map((r) => {
          const p = a[r],
            n = p.charge + (r === "donor" ? -cost : credit);
          return `<div>${names[r]} · ${p.edge}<strong>${p.charge} → ${n}</strong>${p.root ? "Ring " + Math.ceil(p.root / 6) : "Unassigned"} · ${p.help ? "on" : "off"}</div>`;
        })
        .join("")
    : "";
  el("hint").textContent =
    h === "open"
      ? "Repeated giving. The first exchange is shown above."
      : h === "give"
        ? "The donor pays 128. The recipient can now trigger a wave."
        : h === "burn"
          ? "The donor pays 128. All of it dissipates."
          : "Neither link changes charge through this offer.";
  status.textContent = !a
    ? "There was no qualifying offer."
    : t < a.tick
      ? "The offer above is a preview. Before wear, the receiver needs 860 charge to trigger a wave."
      : t === a.tick
        ? roleKeys
            .map(
              (r) =>
                names[r] +
                (m.lastChange!.flashes.some((f) => f.e === a[r].edge)
                  ? " fired"
                  : " did not fire"),
            )
            .join(" · ") + ". Dashed rings mark the original sites."
        : `${scene.copied("donor", t)} payer copies and ${scene.copied("recipient", t)} recipient copies so far. ${relevant.length} contacts on either line are live, including mutated branches.`;
  if (h === "open")
    status.textContent += ` ${m.acts.length} paid transfers so far.`;
  el("reset").hidden = pin === undefined;
  el("label").textContent =
    member !== undefined ? "Link " + member : "Trace both lines";
  const l = member === undefined ? undefined : lines.get(code(member));
  el("probe").textContent =
    member === undefined
      ? pin === undefined
        ? "Click a link to inspect it. The upper timeline shows new contacts on the payer’s line. The lower one follows the recipient."
        : "This contact is absent at this tick. Its address may have been reused."
      : `Born ${m.born[member]} · ${sea.voltage[member]} charge · ${group.size} connected links · ${m.help[member] ? "can give" : "giving off"}. ${l ? names[l.role] + " line, depth " + l.depth + (l.intact ? ", unchanged." : ", rule changed.") : "Outside the highlighted lines."}`;
  const cv = el<HTMLCanvasElement>("timeline"),
    ctx = cv.getContext("2d")!,
    w = (cv.width = cv.clientWidth * 2);
  cv.height = 100;
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = "#879eab37";
    ctx.fillRect(0, 6 + 46 * i, w, 38);
    for (const l of list.filter((l) => l.depth && l.role === roleKeys[i])) {
      ctx.fillStyle = l.intact ? (i ? "#db783a" : "#008f71") : "#b057c9";
      ctx.fillRect((l.born * w) / END, 6 + 46 * i, 5, 38);
    }
  }
  ctx.fillStyle = getComputedStyle(document.body).color;
  ctx.fillRect(Math.min(w - 4, (t * w) / END), 0, 4, 100);
}
function go(t: number) {
  playing = false;
  el("play").textContent = "Play";
  if (!live || live.config !== scene.config || live.now > t)
    live = world(scene.config);
  live.run(t);
  render();
}
function show(k: Choice, start = false) {
  const mode = k === "whole" || k === "mixed" ? "open" : k;
  if (!scenes.has(k))
    scenes.set(
      k,
      record({ seed, route, mode, layout: k === "mixed" ? "mixed" : "whole" }),
    );
  choice = k;
  scene = scenes.get(k)!;
  pin = undefined;
  const a = scene.a;
  for (const name of modes)
    el(name).setAttribute("aria-pressed", String(name === k));
  el("endings").innerHTML =
    "<div><span>Test</span><b>Payer</b><b>Recipient</b></div>" +
    modes
      .slice(0, 3)
      .map((k) => {
        const d = scenes.get(k)!;
        return `<div class="${choice === k ? "current" : ""}"><span>${el(k).textContent}</span><b>${d.copied("donor", END)}</b><b>${d.copied("recipient", END)}</b></div>`;
      })
      .join("");
  const jump = el("jumps");
  jump.replaceChildren();
  function add(name: string, t: number) {
    const b = document.createElement("button");
    b.textContent = name;
    b.onclick = () => go(t);
    jump.append(b);
  }
  add("Start", 0);
  if (a) {
    add("Before", a.tick - 1);
    add("Offer", a.tick);
    add("Landing", a.tick + 4);
  }
  for (const n of [1, 2]) {
    const q = scene.list.find((l) => l.depth === n);
    if (q) add(n === 1 ? "Child" : "Grandchild", q.born);
  }
  add("End", END);
  go(start && a ? a.tick - 1 : start ? 480 : live.now);
}
function load() {
  seed = el<HTMLInputElement>("seed").valueAsNumber;
  route = sel("route").value as Route;
  scenes.clear();
  for (const mode of ["give", "burn", "hold"] as const)
    scenes.set(mode, record({ seed, route, mode }));
  resetCamera();
  show("give", true);
}
el("setup").onsubmit = (e) => {
  e.preventDefault();
  load();
};
for (const k of modes) el(k).onclick = () => show(k);
for (const k of ["layer", "view"]) sel(k).onchange = render;
seek.oninput = () => go(+seek.value);
el("timeline").onclick = (e) =>
  go(Math.round((e.offsetX * END) / el("timeline").clientWidth));
el("step").onclick = () => go(Math.min(END, live.now + 1));
el("reset").onclick = () => {
  pin = undefined;
  render();
};
el("fit").onclick = () => {
  resetCamera();
  render();
};
for (const [k, f] of [
  ["zoomIn", 1.2],
  ["zoomOut", 0.83],
] as const)
  el(k).onclick = () => {
    camera.zoom = Math.max(0.5, Math.min(3.8, camera.zoom * f));
    render();
  };
let start: number[] = [];
canvas.addEventListener("pointerdown", (e) => {
  start = [e.clientX, e.clientY];
});
canvas.addEventListener("pointerup", (e) => {
  if (Math.hypot(start[0] - e.clientX, start[1] - e.clientY) > 5) return;
  let best = 13;
  for (const { p, q, key } of hits) {
    const x = e.offsetX - p.x,
      y = e.offsetY - p.y,
      u = q.x - p.x,
      v = q.y - p.y,
      r = Math.min(1, Math.max(0, (x * u + y * v) / (u * u + v * v || 1))),
      d = Math.hypot(x - u * r, y - v * r);
    if (d < best) {
      pin = key;
      best = d;
    }
  }
  go(live.now);
});
function toggle() {
  if (live.now === END) go(0);
  playing = !playing;
  last = performance.now();
  rest = 0;
  el("play").textContent = playing ? "Pause" : "Play";
}
function frame(now: number) {
  if (playing) {
    rest += (Math.min(180, now - last) * Number(sel("speed").value)) / 1000;
    last = now;
    if (rest >= 1) {
      const until = Math.min(END, live.now + Math.floor(rest)),
        at = scene.a?.tick;
      const next = at && live.now < at && until >= at ? at : until;
      rest -= next - live.now;
      live.run(next);
      if (next === END) go(END);
      else render();
    }
  }
  requestAnimationFrame(frame);
}
el("play").onclick = toggle;
orbit(canvas, camera, render, toggle);
load();
new ResizeObserver(render).observe(canvas);
requestAnimationFrame(frame);
