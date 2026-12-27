/**
 * Jar Works probes: the /jars/ page (dev only, not in the site build). `?jars=two` (the default) is two jars and one
 * pipe, `?jars=outlet` one jar fed by an outlet the player moves, `?jars=three` three jars, two pipes and an outlet.
 * Side views on plain 2D canvases, so it runs on a phone with no WebGPU. The worker (`jars.worker.ts`) owns the jars.
 */

import type { Frame, JarFrame, ToWorker } from './jars.worker.ts';
import { ARRIVAL_FAMILY, JAR_LAYOUTS, jarHasOutlet, REFUGE_EDGE, type JarLayoutId, type JarSpec } from './setup.ts';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const HEIGHT_TILES = 32;
const WIDTH_TILES = 128;
const BAND_TILES = 8;

const asked = new URLSearchParams(location.search).get('jars');
const layoutId: JarLayoutId = asked === 'outlet' || asked === 'three' || asked === 'refuge' ? asked : 'two';
const layout = JAR_LAYOUTS[layoutId];
$('title').textContent = layout.title;
$('lede').textContent = layout.lede;
document.title = `${layout.title} · Jar Works probes`;
for (const a of document.querySelectorAll<HTMLAnchorElement>('nav a')) if (a.dataset.layout === layoutId) a.setAttribute('aria-current', 'page');
const pipesOn = layout.pipes !== false;
// `label { display: block }` beats the hidden attribute, so hide it by style.
if (layout.jars.length < 2 || !pipesOn) $('rate-label').style.display = 'none';
if (!pipesOn) for (const k of document.querySelectorAll<HTMLElement>('[data-pipe-key]')) k.style.display = 'none';

const worker = new Worker(new URL('./jars.worker.ts', import.meta.url), { type: 'module' });
const send = (m: ToWorker): void => worker.postMessage(m);

interface View {
  spec: JarSpec;
  canvas: HTMLCanvasElement;
  stats: HTMLElement;
  pipeLine: HTMLElement | null;
  /** Whether a pipe leaves this jar, and the floor of the band it takes from. */
  hasTap: boolean;
  bandLo: number;
  hasOutlet: boolean;
  outlet: { x: number; y: number };
  /** Lawfield probe: where this jar's refuge ends, in tiles, or -1 for none. */
  edge: number;
}

let latest: Frame | null = null;
/** Rings that fade: where a body left a jar, where an arrival landed. */
const rings: { jar: number; x: number; y: number; age: number }[] = [];

// Residents in cool colours by family; one pipe crossed in orange, two in pink.
const RESIDENT = ['#6aa9ff', '#7bd389', '#c59bff', '#5fd0c5', '#9fb4c8'];
const crossed = (fam: number): number => Math.min(2, Math.floor((fam - 1) / ARRIVAL_FAMILY));
const colour = (fam: number): string => [RESIDENT[(fam - 1) % RESIDENT.length], '#ffb347', '#ff6fb1'][crossed(fam)];

const views: View[] = layout.jars.map((spec, i) => {
  const hasTap = pipesOn && i < layout.jars.length - 1;
  const hasEdge = spec.refuge === true;
  const hasOutlet = jarHasOutlet(spec.kind);
  const section = document.createElement('section');
  section.className = 'jar';
  const h2 = document.createElement('h2');
  h2.textContent = spec.name;
  const small = document.createElement('small');
  small.textContent = spec.note;
  h2.append(' ', small);
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 384;
  const hint = document.createElement('p');
  hint.className = 'hint';
  if (hasEdge) {
    hint.textContent = 'Drag the edge: left of it, nothing can be eaten by touch or seen.';
    canvas.setAttribute('aria-label', `Side view of ${spec.name}. Drag left or right to move the edge of its refuge.`);
  } else if (hasTap) {
    hint.textContent = 'Drag the band: the pipe takes bodies living at that depth.';
    canvas.setAttribute('aria-label', `Side view of ${spec.name}. Drag the band up or down to choose the depth its pipe takes bodies from.`);
  } else if (hasOutlet) {
    hint.textContent = 'Drag the outlet: food pours in there and sinks.';
    canvas.setAttribute('aria-label', `Side view of ${spec.name}. Drag to move its food outlet.`);
  } else canvas.setAttribute('aria-label', `Side view of ${spec.name}.`);
  const stats = document.createElement('div');
  stats.className = 'stats';
  section.append(h2, canvas);
  if (hint.textContent) section.append(hint);
  section.append(stats);
  $('jars').append(section);
  let pipeLine: HTMLElement | null = null;
  if (hasTap) {
    const row = document.createElement('div');
    row.className = 'pipe';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('aria-pressed', 'true');
    btn.textContent = 'Pipe open';
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', String(open));
      btn.textContent = open ? 'Pipe open' : 'Pipe closed';
      send({ type: 'pipe', jar: i, open });
    });
    pipeLine = document.createElement('span');
    row.append(btn, pipeLine);
    $('jars').append(row);
  }
  const view: View = { spec, canvas, stats, pipeLine, hasTap, bandLo: 20, hasOutlet, outlet: { x: 64, y: 24 }, edge: hasEdge ? REFUGE_EDGE : -1 };
  let dragging = -1;
  const move = (e: PointerEvent): void => {
    const rect = canvas.getBoundingClientRect();
    const tx = ((e.clientX - rect.left) / rect.width) * WIDTH_TILES;
    const ty = (1 - (e.clientY - rect.top) / rect.height) * HEIGHT_TILES;
    if (view.edge >= 0) {
      view.edge = Math.max(0, Math.min(WIDTH_TILES, Math.round(tx)));
      send({ type: 'refuge', jar: i, edge: view.edge });
    } else if (view.hasTap) {
      view.bandLo = Math.max(0, Math.min(HEIGHT_TILES - BAND_TILES, Math.round(ty - BAND_TILES / 2)));
      send({ type: 'band', jar: i, lo: view.bandLo, hi: view.bandLo + BAND_TILES });
    } else if (view.hasOutlet) {
      view.outlet = { x: Math.max(0, Math.min(WIDTH_TILES - 1, Math.round(tx))), y: Math.max(1, Math.min(HEIGHT_TILES - 1, Math.round(ty))) };
      send({ type: 'outlet', jar: i, ...view.outlet });
    }
  };
  if (hasEdge || hasTap || hasOutlet) {
    // One finger at a time: a second touch neither moves the control nor ends the drag.
    const end = (e: PointerEvent): void => { if (e.pointerId === dragging) dragging = -1; };
    canvas.addEventListener('pointerdown', (e) => {
      if (dragging !== -1) return;
      dragging = e.pointerId;
      canvas.setPointerCapture(e.pointerId);
      move(e);
    });
    canvas.addEventListener('pointermove', (e) => { if (e.pointerId === dragging) move(e); });
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }
  return view;
});

function draw(view: View, jar: JarFrame, index: number): void {
  const canvas = view.canvas;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width, H = canvas.height;
  ctx.fillStyle = '#060a0f';
  ctx.fillRect(0, 0, W, H);
  // Food in the water, summed through the jar's depth.
  const cw = W / jar.fx, ch = H / jar.fy;
  for (let y = 0; y < jar.fy; y++) for (let x = 0; x < jar.fx; x++) {
    const v = jar.food[y * jar.fx + x];
    if (v === 0) continue;
    ctx.fillStyle = `rgba(214, 226, 240, ${Math.min(0.55, v / 3000)})`;
    ctx.fillRect(x * cw, H - (y + 1) * ch, cw, ch);
  }
  if (view.edge >= 0) {
    const ex = (view.edge / WIDTH_TILES) * W;
    ctx.fillStyle = 'rgba(123, 211, 137, 0.08)';
    ctx.fillRect(0, 0, ex, H);
    ctx.strokeStyle = 'rgba(123, 211, 137, 0.85)';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(ex, 0);
    ctx.lineTo(ex, H);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (view.hasTap) {
    const top = H - ((view.bandLo + BAND_TILES) / HEIGHT_TILES) * H;
    const h = (BAND_TILES / HEIGHT_TILES) * H;
    ctx.fillStyle = 'rgba(95, 208, 197, 0.13)';
    ctx.fillRect(0, top, W, h);
    ctx.strokeStyle = 'rgba(95, 208, 197, 0.8)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, top, W - 2, h);
  }
  const r = Math.max(2, (W / WIDTH_TILES) * 0.5);
  const cells = jar.cells;
  // Residents first, so arrivals are never hidden under them.
  for (const pass of [0, 1, 2]) for (let i = 0; i < cells.length; i += 4) {
    const fam = cells[i + 3];
    if (crossed(fam) !== pass) continue;
    ctx.globalAlpha = pass > 0 ? 0.95 : 0.35 + 0.45 * (cells[i + 2] / jar.spanXZ);
    ctx.fillStyle = colour(fam);
    ctx.beginPath();
    ctx.arc((cells[i] / jar.spanXZ) * W, H - (cells[i + 1] / jar.spanY) * H, pass > 0 ? r * 1.25 : r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (view.hasOutlet) {
    const ox = ((view.outlet.x + 0.5) / WIDTH_TILES) * W, oy = H - (view.outlet.y / HEIGHT_TILES) * H;
    ctx.strokeStyle = '#d6e2f0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ox, 0);
    ctx.lineTo(ox, oy - 12);
    ctx.stroke();
    ctx.fillStyle = '#d6e2f0';
    ctx.beginPath();
    ctx.moveTo(ox - 14, oy - 12);
    ctx.lineTo(ox + 14, oy - 12);
    ctx.lineTo(ox, oy + 6);
    ctx.closePath();
    ctx.fill();
  }
  for (const ring of rings) {
    if (ring.jar !== index) continue;
    ctx.strokeStyle = `rgba(255, 179, 71, ${1 - ring.age / 45})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc((ring.x / jar.spanXZ) * W, H - (ring.y / jar.spanY) * H, 6 + ring.age, 0, Math.PI * 2);
    ctx.stroke();
  }
}

const n = (v: number): string => v.toLocaleString('en-US');
const stat = (label: string, value: string, cls = ''): HTMLElement => {
  const span = document.createElement('span');
  if (cls) span.className = cls;
  const b = document.createElement('b');
  b.textContent = value;
  span.append(`${label} `, b);
  return span;
};

function showStats(view: View, jar: JarFrame, index: number): void {
  const pct = (v: number): string => (jar.count > 0 ? `${n(v)} cells (${Math.round((100 * v) / jar.count)}%)` : '0 cells');
  const items = [stat('Cells', n(jar.count)), stat('Bodies', n(jar.bodies)), stat('Largest body', n(jar.largest))];
  if (pipesOn && index >= 1) items.push(stat('Crossed one pipe', pct(jar.crossedOne), 'warm'));
  if (pipesOn && index >= 2) items.push(stat('Crossed two', pct(jar.crossedTwo), 'far'));
  if (view.hasOutlet) items.push(stat('Food in the water', n(jar.waterFood)), stat('On the floor', n(jar.floorFood)), stat('In cells', n(jar.held)));
  items.push(jar.residual === 0 ? stat('Matter', `${n(jar.matter)}, none lost`) : stat('Matter', `${n(jar.residual)} MISSING of ${n(jar.matter)}`, 'bad'));
  view.stats.replaceChildren(...items);
  if (view.pipeLine) view.pipeLine.replaceChildren(stat('▼ taken', n(jar.sent)), ' · ', stat('founded below', n(jar.founded)), ` · turned away ${n(jar.refused)}`);
}

function frame(): void {
  if (latest) {
    for (const [i, view] of views.entries()) draw(view, latest.jars[i], i);
    for (const ring of rings) ring.age++;
    for (let i = rings.length - 1; i >= 0; i--) if (rings[i].age > 45) rings.splice(i, 1);
  }
  requestAnimationFrame(frame);
}

worker.onmessage = (event: MessageEvent<Frame>) => {
  const f = event.data;
  if (f.jars.length !== views.length) return;
  latest = f;
  for (let i = 0; i < f.left.length; i += 3) rings.push({ jar: f.left[i], x: f.left[i + 1], y: f.left[i + 2], age: 0 });
  for (let i = 0; i < f.landed.length; i += 3) rings.push({ jar: f.landed[i], x: f.landed[i + 1], y: f.landed[i + 2], age: 0 });
  for (const [i, view] of views.entries()) showStats(view, f.jars[i], i);
  $('status').textContent = `Step ${n(f.step)} · ${f.stepsPerSecond.toFixed(0)} steps a second · seeds ${layout.jars.map((j) => j.seed).join(', ')}`;
};

function start(): void {
  rings.length = 0;
  send({ type: 'start', jars: layout.jars.map((j) => ({ kind: j.kind, seed: j.seed, refuge: j.refuge })), pipes: pipesOn });
}

const pauseBtn = $<HTMLButtonElement>('pause');
pauseBtn.addEventListener('click', () => {
  const paused = pauseBtn.getAttribute('aria-pressed') !== 'true';
  pauseBtn.setAttribute('aria-pressed', String(paused));
  pauseBtn.textContent = paused ? 'Resume' : 'Pause';
  send({ type: 'pause', paused });
});
$<HTMLSelectElement>('rate').addEventListener('change', (e) => send({ type: 'rate', max: Number((e.target as HTMLSelectElement).value) }));
$<HTMLSelectElement>('speed').addEventListener('change', (e) => send({ type: 'speed', stepsPerTick: Number((e.target as HTMLSelectElement).value) }));
$<HTMLButtonElement>('restart').addEventListener('click', start);

for (const [i, view] of views.entries()) {
  if (view.hasTap) send({ type: 'band', jar: i, lo: view.bandLo, hi: view.bandLo + BAND_TILES });
  if (view.hasOutlet) send({ type: 'outlet', jar: i, ...view.outlet });
  if (view.edge >= 0) send({ type: 'refuge', jar: i, edge: view.edge });
}
start();
requestAnimationFrame(frame);
