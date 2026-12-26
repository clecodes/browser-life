// The section "Where does it all go?" on /how-it-works/: one Sluice diagram at a time, running, with the words from
// worlds.ts. It runs only while the drawing or its chart is on screen. #soup, #softroam and so on open a world, which is how the world bar and the lab's shelf link here.
import "./flow.css";
import { init, load, step, view, type Program, type State } from "../vendor/sluice/sluice.mjs";
import type { Scene } from "../vendor/sluice/diagram.mjs";
import scenes from "./scenes.json";
import { FLOW_WORLDS, values, type FlowWorld } from "./worlds.ts";
import { draw, type Drawing } from "./view.ts";

const TEXTS = import.meta.glob<string>("./models/*.sluice", { query: "?raw", import: "default", eager: true });
const SCENES = scenes as unknown as Record<string, { wide: Scene; narrow: Scene }>;
const REPO = "https://github.com/treetopdevs/browser-life/blob/main/";
/** Columns the history keeps; when it is full every other one goes and each stands for twice the steps. */
const COLUMNS = 240;

interface Param { id: string; value: number; min?: number; max?: number; label?: string }
interface Run { program: Program; state: State; top: Record<string, number>; plots: string[]; history: number[][]; every: number; seed: number }

const root = document.getElementById("worlds-drawn-root");
if (root) mount(root);

function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}

function mount(host: HTMLElement) {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const wide = matchMedia("(min-width: 860px)");
  let world: FlowWorld = FLOW_WORLDS[0]!;
  let run: Run;
  let drawing: Drawing;
  let picked: string | null = null;
  let playing = !still.matches;
  let onScreen = false;
  const inView = new Set<Element>();
  let settings: Record<string, number> = {};
  let rates: Record<string, number> = {};
  let owed = 0, last = 0, frame = 0, spoken = 0, charted = "";

  // ---- the furniture ----
  const tabs = h("div", { className: "worlds-jump flow-tabs" });
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", "World to draw");
  for (const w of FLOW_WORLDS) {
    const b = h("button", { type: "button", textContent: w.name });
    b.dataset.world = w.id;
    b.addEventListener("click", () => { history.replaceState(null, "", `#${w.id}`); open(w); });
    tabs.append(b);
  }
  const title = h("h3");
  const gist = h("p", { className: "flow-gist" });
  const stage = h("div", { className: "flow-stage" });
  const play = h("button", { type: "button", className: "button" });
  const again = h("button", { type: "button", className: "button quiet", textContent: "Start again" });
  const clock = h("span", { className: "flow-clock" });
  const words = h("p", { className: "flow-words" });
  words.setAttribute("aria-live", "polite");
  const chart = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  chart.setAttribute("viewBox", `0 0 ${COLUMNS} 60`);
  chart.setAttribute("preserveAspectRatio", "none");
  chart.setAttribute("role", "img");
  const key = h("ul", { className: "flow-key" });
  const chartTitle = h("figcaption");
  const read = h("p");
  const sliders = h("div", { className: "flow-sliders" });
  const tries = h("div", { className: "flow-tries" });
  const missing = h("ul");
  const links = h("p", { className: "flow-links" });
  const board = h("div", { className: "flow-board" }, stage, h("div", { className: "flow-bar" }, play, again, clock), words);
  host.replaceChildren(
    tabs,
    h("div", { className: "flow-head" }, title, gist),
    board,
    h("div", { className: "flow-grid" },
      h("div", {}, h("h4", { textContent: "How to read it" }), read, h("figure", { className: "flow-history" }, chartTitle, chart, key)),
      h("div", {}, h("h4", { textContent: "Turn something" }), sliders, tries),
      h("div", {}, h("h4", { textContent: "What the drawing leaves out" }), missing, links)));

  const params = (): Param[] => ((run.program as unknown as { model: { params?: Param[] } }).model.params ?? []);

  // ---- one run ----
  function start(seed: number) {
    const program = load(TEXTS[`./models/${world.id}.sluice`]!).program!;
    const state = init(program, { seed, params: settings });
    const plots = Object.keys(world.tones).filter((id) => (program as unknown as { model: { plots: string[] } }).model.plots.includes(id));
    run = { program, state, top: {}, plots, history: [], every: 1, seed };
    const now = values(view(program, state));
    // Circles that share one body of matter fill against the most any of them has held, so they can be compared.
    grow(now);
    record(now);
    owed = 0;
    rates = {};
    drawing.clear();
    paint({});
    speak();
  }
  function grow(now: Record<string, number>) {
    // The chart's circles are one body of matter; coloured ones beside it (droplets' genes and parasites) are another.
    const beside = Object.keys(world.tones).filter((id) => !run.plots.includes(id));
    for (const [id, v] of Object.entries(now)) run.top[id] = Math.max(run.top[id] ?? 0, v);
    for (const set of [run.plots, beside]) {
      const most = Math.max(0, ...set.map((id) => run.top[id]!));
      for (const id of set) run.top[id] = most;
    }
  }
  function record(now: Record<string, number>) {
    // The last state always counts, or the chart would stop short of how it ended.
    if (run.state.step % run.every !== 0 && !run.state.ended) return;
    run.history.push(run.plots.map((id) => now[id]!));
    if (run.history.length > COLUMNS) { run.history = run.history.filter((_, k) => k % 2 === 0); run.every *= 2; }
  }
  function advance(steps: number) {
    const moved: Record<string, number> = {};
    const flows = (run.program as unknown as { flows: { i: number; id: string }[] }).flows;
    let done = 0;
    for (; done < steps && !run.state.ended; done++) {
      step(run.program, run.state);
      const m = (run.state as unknown as { moved: number[] }).moved;
      for (const f of flows) moved[f.id] = (moved[f.id] ?? 0) + (m[f.i] ?? 0);
      if (run.state.step % run.every === 0 || run.state.ended) record(values(view(run.program, run.state)));
    }
    if (done) for (const id of Object.keys(moved)) moved[id]! /= done;
    grow(values(view(run.program, run.state)));
    paint(moved);
    if (run.state.ended) { drawing.clear(); speak(); }
  }
  /** The same news for a screen reader, about once a second and never out of turn. */
  function speak() {
    spoken = performance.now();
    drawing.speak();
    const shares = (r: number[]) => r.map((v) => `${Math.round((100 * v) / (r.reduce((a, b) => a + b, 0) || 1))}%`);
    const first = shares(run.history[0]!), now = shares(run.history.at(-1)!), labels = new Map(scene().nodes.map((n) => [n.id, n.label]));
    chart.setAttribute("aria-label", `At step ${run.state.step}: ${run.plots.map((id, k) => `${labels.get(id)} ${now[k]}, from ${first[k]}`).join(", ")}`);
  }

  function paint(moved: Record<string, number>) {
    // Averaged over about half a second, so an arrow that opens every dozen steps does not flicker.
    for (const id of new Set([...Object.keys(rates), ...Object.keys(moved)])) rates[id] = 0.9 * (rates[id] ?? moved[id] ?? 0) + 0.1 * (moved[id] ?? 0);
    drawing.paint(view(run.program, run.state), run.state.ended ? {} : rates, run.top);
    clock.textContent = `Step ${run.state.step.toLocaleString("en-GB")}${run.state.ended ? `: ${run.state.ended}` : ""}`;
    paintHistory();
    play.textContent = playing && !run.state.ended ? "Pause" : "Play";
  }
  function paintHistory() {
    const rows = run.history, n = rows.length, stamp = `${world.id} ${run.seed} ${run.every} ${n}`;
    if (n > 1 && stamp === charted) return;
    charted = stamp;
    const at = (k: number) => (n < 2 ? 0 : (k / (n - 1)) * COLUMNS);
    const sums = rows.map((r) => r.reduce((a, b) => a + b, 0) || 1);
    const low = rows.map(() => 0);
    const paths = run.plots.map((id, j) => {
      const up: string[] = [], down: string[] = [];
      rows.forEach((r, k) => {
        const x = at(k).toFixed(1), from = low[k]!, to = from + r[j]! / sums[k]!;
        down.unshift(`${x} ${(60 - 60 * from).toFixed(2)}`);
        up.push(`${x} ${(60 - 60 * to).toFixed(2)}`);
        low[k] = to;
      });
      return `<path class="tone-${world.tones[id]}" d="M${up.concat(down).join("L")}Z"/>`;
    });
    chart.innerHTML = n < 2 ? "" : paths.join("");
  }

  // ---- the loop: only while it is on screen and playing ----
  function tick(now: number) {
    frame = 0;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!playing || !onScreen || run.state.ended) return;
    owed += dt * world.pace;
    const steps = Math.floor(owed);
    if (steps) { owed -= steps; advance(steps); }
    if (!still.matches) drawing.drift(dt);
    if (now - spoken > 1000) speak();
    wake();
  }
  function wake() {
    if (frame || !playing || !onScreen || run.state.ended) return;
    if (!last || performance.now() - last > 200) last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  // ---- words ----
  function tell() {
    if (!picked) { words.textContent = "Press a circle, a triangle or an arrow’s label to read what it is."; return; }
    const node = scene().nodes.find((n) => n.id === picked), flow = scene().flows.find((f) => f.id === picked);
    words.replaceChildren(h("b", { textContent: `${node?.label ?? capital(flow!.label)}. ` }), world.notes[picked]!);
  }
  const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);
  const scene = () => SCENES[world.id]![wide.matches ? "wide" : "narrow"];

  function redraw() {
    drawing = draw(scene(), `${world.name}, as a diagram`, (id) => { picked = picked === id ? null : id; drawing.select(picked); tell(); });
    drawing.svg.style.setProperty("--flow-width", `${scene().width}px`);
    for (const [id, tone] of Object.entries(world.tones)) drawing.svg.querySelector(`[data-id="${id}"]`)?.classList.add(`tone-${tone}`);
    stage.replaceChildren(drawing.svg);
    drawing.select(picked);
  }

  /** Puts the sliders where the settings are. */
  let place = () => {};
  function controls() {
    const usual = new Map(params().map((p) => [p.id, p]));
    const places: (() => void)[] = [];
    place = () => { for (const p of places) p(); };
    sliders.replaceChildren(...world.sliders.map((id) => {
      const p = usual.get(id)!;
      const guess = / \(guess\)$/.test(p.label ?? "");
      const name = (p.label ?? id).replace(/ \(guess\)$/, ""), source = guess ? "our guess" : "from the code";
      // Not an <output>: a label names the first control inside it, and that would be the number instead of the slider.
      const out = h("span", { className: "flow-value" });
      const input = h("input", { type: "range", min: String(p.min), max: String(p.max), step: "any" });
      input.setAttribute("aria-label", `${name} (${source})`);
      const write = () => { out.textContent = show(settings[id] ?? p.value); input.setAttribute("aria-valuetext", out.textContent); };
      places.push(() => { input.value = String(settings[id] ?? p.value); write(); });
      input.addEventListener("input", () => {
        settings[id] = whole(p) ? Math.round(input.valueAsNumber) : input.valueAsNumber;
        write();
        // A setting changes the run in progress, as turning a tap would.
        (run.state as unknown as { par: Record<string, number> }).par[id] = settings[id]!;
        tell();
        for (const b of tries.querySelectorAll("button")) b.setAttribute("aria-pressed", "false");
      });
      return h("label", {}, h("span", {}, name, h("small", { textContent: source })), out, input);
    }));
    tries.replaceChildren(...world.tries.map((t) => {
      const b = h("button", { type: "button", className: "button quiet", textContent: t.label });
      b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", () => {
        settings = { ...t.params };
        place();
        for (const other of tries.querySelectorAll("button")) other.setAttribute("aria-pressed", String(other === b));
        picked = null;
        drawing.select(null);
        words.textContent = t.say;
        // What was asked for happens in the drawing: a visitor who has scrolled past it is taken back.
        if (!inView.has(stage)) board.scrollIntoView({ block: "start" });
        playing = true;
        start(run.seed + 1);
        wake();
      });
      return b;
    }));
    place();
  }
  const whole = (p: Param) => Number.isInteger(p.value) && (p.max ?? 0) > 20;
  const show = (v: number) => (v === 0 ? "0" : Math.abs(v) >= 100 ? Math.round(v).toLocaleString("en-GB") : String(Number(v.toPrecision(2))));

  function open(w: FlowWorld) {
    world = w;
    picked = null;
    settings = {};
    for (const b of tabs.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.world === w.id));
    title.textContent = w.name;
    gist.textContent = w.gist;
    read.textContent = w.read;
    missing.replaceChildren(...w.missing.map((m) => {
      const [, head, rest] = /^(.*?[.])\s(.*)$/s.exec(m)!;
      return h("li", {}, h("b", { textContent: head }), ` ${rest}`);
    }));
    links.replaceChildren(
      h("a", { className: "button primary", href: w.path, textContent: "Open the real one →" }),
      h("a", { className: "text-link", href: `${REPO}${w.code}`, textContent: "The real rules ↗" }),
      h("a", { className: "text-link", href: `${REPO}apps/lab/src/flow/models/${w.id}.sluice`, textContent: "This drawing’s model ↗" }));
    redraw();
    start(1);
    controls();
    chartTitle.textContent = w.id === "soup" ? "How the soup is shared out, from the start until now" : "Where the matter is, from the start until now";
    const labels = new Map(scene().nodes.map((n) => [n.id, n.label]));
    key.replaceChildren(...run.plots.map((id) => h("li", { className: `tone-${w.tones[id]}` }, labels.get(id)!)));
    tell();
    wake();
  }

  play.addEventListener("click", () => {
    if (run.state.ended) { start(run.seed + 1); playing = true; } else playing = !playing;
    paint({});
    speak();
    wake();
  });
  again.addEventListener("click", () => { start(run.seed + 1); wake(); });
  wide.addEventListener("change", () => {
    const at = stage.contains(document.activeElement) ? document.activeElement!.closest<SVGElement>("[data-id]")?.dataset.id : null;
    redraw();
    paint({});
    speak();
    if (at) drawing.focus(at);
  });
  still.addEventListener("change", () => { if (still.matches) { playing = false; drawing.clear(); paint({}); speak(); } });
  const named = () => FLOW_WORLDS.find((w) => w.id === location.hash.slice(1));
  addEventListener("hashchange", () => { const w = named(); if (w) { open(w); host.closest("section")!.scrollIntoView(); } else if (!location.hash) open(FLOW_WORLDS[0]!); });
  const watching = new IntersectionObserver((seen) => {
    for (const e of seen) if (e.isIntersecting) inView.add(e.target); else inView.delete(e.target);
    onScreen = inView.size > 0;
    wake();
  });
  watching.observe(stage);
  watching.observe(chart);
  open(named() ?? FLOW_WORLDS[0]!);
  if (named()) host.closest("section")!.scrollIntoView();
}

