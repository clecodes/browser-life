// Draws a Sluice model as plain SVG and keeps it moving. Where things go comes from scenes.json (tools/flow-scenes.ts), what
// they hold from the library's own `view`. The class names are sluice.css's, so its rules apply; flow.css sets the colours.
import { fmt, SHAPE, type Scene, type SceneNode } from "../vendor/sluice/diagram.mjs";
import type { View } from "../vendor/sluice/sluice.mjs";
import { quantity } from "./worlds.ts";

const NS = "http://www.w3.org/2000/svg";
const POINTS: Record<string, string> = { source: "0,-23 27,21 -27,21", drain: "0,23 27,-21 -27,-21" };
const VALUE_Y: Record<string, number> = { source: 7, drain: -7 };

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, ...kids: (Node | string)[]): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  e.append(...kids);
  return e;
}

export interface Drawing {
  svg: SVGSVGElement;
  /** Shows a state. `rates` are what each arrow moved a step, averaged since the last picture. */
  paint: (view: View, rates: Record<string, number>, top: Record<string, number>) => void;
  /** Moves the dots along the arrows by `dt` seconds. */
  drift: (dt: number) => void;
  select: (id: string | null) => void;
  /** Puts what each circle holds into its spoken name. Not on every picture: a name that changes all the time cannot be read out. */
  speak: () => void;
  /** Takes the dots off the arrows. */
  clear: () => void;
  focus: (id: string) => void;
}

let made = 0;

export function draw(scene: Scene, label: string, onSelect: (id: string) => void): Drawing {
  const uid = `flow${++made}`;
  const svg = el("svg", { class: "sluice-diagram", viewBox: `0 0 ${scene.width} ${scene.height}`, role: "group", "aria-label": label });
  svg.append(el("defs", {}, el("marker", { id: `${uid}-a`, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" }, el("path", { class: "sluice-arrow-flow", d: "M0 0L10 5L0 10z" }))));
  for (const g of scene.groups) svg.append(el("rect", { class: "sluice-group", x: g.x, y: g.y, width: g.width, height: g.height, rx: 10 }), el("text", { class: "sluice-group-label", x: g.x + 9, y: g.y + 15 }, g.label));

  const parts = new Map<string, SVGElement>();
  const act = (e: SVGElement, id: string, name: string) => {
    parts.set(id, e);
    e.dataset.id = id;
    e.setAttribute("role", "button");
    e.setAttribute("tabindex", "0");
    e.setAttribute("aria-label", name);
    e.setAttribute("aria-pressed", "false");
    e.addEventListener("click", () => onSelect(id));
    e.addEventListener("keydown", (k) => { if (k.key === "Enter" || k.key === " ") { k.preventDefault(); onSelect(id); } });
  };

  const names = new Map(scene.nodes.map((n) => [n.id, n.label]));
  const lines = new Map<string, { path: SVGPathElement; dots: SVGCircleElement[]; at: number; speed: number; length: number }>();
  const dots = el("g", { "aria-hidden": "true" });
  for (const l of scene.lines) {
    if (l.kind !== "flow" || l.id === undefined) continue;
    const path = el("path", { class: "sluice-flow", d: l.d, "marker-end": `url(#${uid}-a)` });
    svg.append(path);
    const own = [0, 1, 2].map(() => el("circle", { class: "flow-dot", r: 3.4, visibility: "hidden" }));
    dots.append(...own);
    lines.set(l.id, { path, dots: own, at: 0, speed: 0, length: 0 });
  }
  svg.append(dots);
  for (const f of scene.flows) {
    const g = el("g", { class: "flow-label" },
      el("rect", { class: "sluice-label-back", x: f.x - f.labelWidth / 2, y: f.y - 11, width: f.labelWidth, height: 22, rx: 3 }),
      el("text", { class: "sluice-label", x: f.x, y: f.y + 4 }, f.label));
    const [from, to] = f.id.replace(/#\d+$/, "").split(">");
    act(g, f.id, `Arrow: ${f.label}, from ${names.get(from!)} to ${names.get(to!)}`);
    svg.append(g);
  }

  const holds = new Map<string, { fill: SVGRectElement | null; text: SVGTextElement; node: SceneNode }>();
  scene.nodes.forEach((n, k) => {
    const g = el("g", { class: `sluice-node is-${n.type}`, transform: `translate(${n.x},${n.y})` });
    let fill: SVGRectElement | null = null;
    if (n.type === "pool") {
      fill = el("rect", { class: "sluice-fill", x: -24, y: 24, width: 48, height: 0, "clip-path": `url(#${uid}-c${k})` });
      g.append(el("clipPath", { id: `${uid}-c${k}` }, el("circle", { r: 23.2 })), el("circle", { class: "sluice-shape", r: 24 }), fill, el("circle", { class: "sluice-outline", r: 24 }));
    } else g.append(el("polygon", { class: "sluice-shape", points: POINTS[n.type]! }));
    const text = el("text", { class: "sluice-value", y: VALUE_Y[n.type] ?? 0 });
    g.append(text, el("text", { class: "sluice-name", y: SHAPE[n.type]!.h / 2 + 15 }, n.label));
    act(g, n.id, n.label);
    svg.append(g);
    holds.set(n.id, { fill, text, node: n });
  });

  return {
    svg,
    paint(view, rates, top) {
      for (const [id, h] of holds) {
        // A source or a drain only has a running total, which would read as an amount held: it shows none.
        if (!h.fill) continue;
        const v = quantity(view.nodes[id]!.value);
        h.text.textContent = v > 0 && v < 0.005 ? "0" : fmt(v);
        const share = Math.max(0, Math.min(1, v / (top[id] || 1)));
        h.fill.setAttribute("y", String(24 - 48 * share));
        h.fill.setAttribute("height", String(48 * share));
      }
      for (const [id, l] of lines) {
        const from = id.split(">")[0]!, to = id.replace(/#\d+$/, "").split(">")[1]!;
        // How busy an arrow is, against the bigger of the circles it joins: a dot's speed is a hint, not a scale.
        // Only circles: a source's or a drain's running total grows for ever.
        const held = (n: string) => (holds.get(n)?.fill ? top[n] ?? 0 : 0);
        const size = Math.max(held(from), held(to), 1e-9);
        const busy = (rates[id] ?? 0) / size;
        l.speed = busy > 1e-7 ? Math.min(90, Math.max(16, 90 + 14 * Math.log10(busy))) : 0;
        l.path.classList.toggle("is-moving", l.speed > 0);
      }
    },
    drift(dt) {
      for (const l of lines.values()) {
        if (l.speed === 0) { for (const d of l.dots) d.setAttribute("visibility", "hidden"); continue; }
        l.length ||= l.path.getTotalLength();
        l.at = (l.at + (l.speed * dt) / l.length) % 1;
        l.dots.forEach((d, k) => {
          const p = l.path.getPointAtLength(((l.at + k / l.dots.length) % 1) * l.length);
          d.setAttribute("cx", p.x.toFixed(1));
          d.setAttribute("cy", p.y.toFixed(1));
          d.setAttribute("visibility", "visible");
        });
      }
    },
    speak() { for (const [id, h] of holds) if (h.fill) parts.get(id)!.setAttribute("aria-label", `${h.node.label}: ${h.text.textContent}`); },
    clear() { for (const l of lines.values()) for (const d of l.dots) d.setAttribute("visibility", "hidden"); },
    focus(id) { parts.get(id)?.focus({ preventScroll: true }); },
    select(id) {
      for (const [k, e] of parts) { e.classList.toggle("is-selected", k === id); e.setAttribute("aria-pressed", String(k === id)); }
      for (const [k, l] of lines) l.path.classList.toggle("is-selected", k === id);
    },
  };
}
