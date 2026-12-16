// The /fold/ page: transport, world picker, readout, looks and stills. The world runs in sim.worker.ts; this
// thread only draws (live.ts) and acknowledges each frame after drawing it, so frames never queue (protocol in the
// worker's header).
import '../chrome.css';
import './fold.css';
import '../theme-core.ts';
import { LiveRenderer, attachViewControls, frameViews, tintGradient, type LiveFrame, type Look } from './live.ts';
import type { FoldFrame, FromWorker, ToWorker, WorldInfo } from './sim.worker.ts';
import { FIRST_WORLD, WORLDS, liveDial } from './worlds.ts';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = el<HTMLCanvasElement>('world');
const playBtn = el<HTMLButtonElement>('play'), stepBtn = el<HTMLButtonElement>('step'), speedSel = el<HTMLSelectElement>('speed');
const seedInput = el<HTMLInputElement>('seed'), live = el<HTMLElement>('live'), stillBtn = el<HTMLButtonElement>('still'), stillOut = el<HTMLElement>('still-out');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const renderer = new LiveRenderer(canvas);
const worker = new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module' });
const send = (m: ToWorker, transfer: Transferable[] = []) => worker.postMessage(m, transfer);

let info: WorldInfo | null = null;
/** The frame on screen, and one received but not drawn yet. */
let shown: { frame: FoldFrame; live: LiveFrame } | null = null, pending: FoldFrame | null = null;
let running = !reduced, viewDirty = true, fitOnNext = true, played = !reduced;
let drawnFrames = 0, fpsT0 = performance.now(), fps = 0;

// ---- world picker: every world with its blurb, never a bare dropdown. The five specimens (one founder, two bytes
// apart) are one labelled choice; the other worlds a second. Both are one radio group.

const specimensBox = el<HTMLFieldSetElement>('specimens'), worldsBox = el<HTMLFieldSetElement>('worlds');
for (const s of WORLDS) {
  const label = document.createElement('label'), input = document.createElement('input');
  const title = document.createElement('strong'), blurb = document.createElement('span');
  input.type = 'radio'; input.name = 'world'; input.value = s.id; input.checked = s.id === FIRST_WORLD;
  title.textContent = s.title; blurb.textContent = s.blurb;
  label.append(input, title, blurb);
  (s.group === 'specimen' ? specimensBox : worldsBox).append(label);
}
const chosenWorld = () => (document.querySelector('input[name=world]:checked') as HTMLInputElement).value;

function say(text: string): void { live.textContent = text; }

function restart(): void {
  const seed = Number.parseInt(seedInput.value, 10);
  const s = Number.isFinite(seed) ? seed : 1;
  seedInput.value = String(s);
  shown = null; pending = null; fitOnNext = true; stillOut.hidden = true;
  send({ type: 'start', world: chosenWorld(), seed: s });
}

function setRunning(on: boolean): void {
  running = on; if (on) played = true;
  playBtn.textContent = on ? 'Pause' : 'Play';
  send({ type: on ? 'resume' : 'pause' });
  say(on ? 'Running.' : 'Paused.');
}

// ---- dials

function buildDials(i: WorldInfo): void {
  const box = el<HTMLDivElement>('dials');
  box.replaceChildren();
  for (const [k, v] of Object.entries(i.params)) {
    if (!liveDial(k)) continue;
    const label = document.createElement('label'), input = document.createElement('input');
    input.type = 'number'; input.step = 'any'; input.value = String(v); input.name = k;
    input.addEventListener('change', () => {
      const n = Number(input.value);
      if (!Number.isFinite(n)) return;
      send({ type: 'dials', params: { [k]: n } });
      say(`Dial ${k} set to ${n}.`);
    });
    label.append(k, input);
    box.append(label);
  }
}

// ---- readout

const EVENT_LABELS: Record<string, string> = {
  inserts: 'Wall beads inserted', grainsMade: 'Grains made', grainDeaths: 'Grains decayed', wallDeaths: 'Wall beads decayed',
  wallDeathsRefused: 'Wall deaths refused (a grain in the way)', loopsDissolved: 'Rings dissolved', rejectedMoves: 'Grain moves refused (would cross a wall)',
  birthsRefused: 'Births refused (no free slot)', lightUnits: 'Waste turned to food by light',
  hairs: 'Hairs started', struts: 'Struts started', tips: 'Fiber beads added at tips', fiberDeaths: 'Fiber beads decayed',
  pinches: 'Pinches (one ring became two)', bursts: 'Rings ruptured', burstBeads: 'Wall beads lost to rupture', chainsCut: 'Fiber links cut by a pinch',
};
const plainKey = (k: string) => { const s = k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); };
const fmt = (v: number) => v.toLocaleString('en');
const set = (id: string, v: string) => { el(id).textContent = v; };
const eventCells = new Map<string, HTMLElement>();

// eight small bars: the mean of each byte over the wall, shown only where copies shift bytes
const BYTE_NAMES = ['Wall growth', 'Grain making', 'Share of second grain', 'Hairs', 'Struts', 'Stiffness', 'Unused', 'Unused'];
const bytesBox = el<HTMLElement>('bytes'), byteBars = el<HTMLElement>('byte-bars');
const byteCells = BYTE_NAMES.map((name) => {
  const div = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
  const bar = document.createElement('span'), fill = document.createElement('span'), num = document.createElement('span');
  dt.textContent = name; bar.className = 'bar'; fill.className = 'fill'; num.className = 'num';
  bar.append(fill); dd.append(bar, num); div.append(dt, dd); byteBars.append(div);
  return { fill, num, dd };
});
function bytesReadout(f: FoldFrame): void {
  const on = !!info?.mutates && f.wallBytes !== null;
  bytesBox.hidden = !on;
  if (!on) return;
  f.wallBytes!.forEach((v, g) => {
    const c = byteCells[g];
    c.fill.style.width = `${(100 * v) / 255}%`; c.num.textContent = v.toFixed(1);
    c.dd.setAttribute('aria-label', `${v.toFixed(1)} of 255`);
  });
}

function readout(f: FoldFrame): void {
  set('r-step', fmt(f.step));
  set('r-sps', f.running ? fmt(Math.round(f.stepsPerSecond)) : '0 (paused)');
  set('r-fps', fps.toFixed(0));
  set('r-rings', fmt(f.rings));
  set('r-matter', fmt(f.matter));
  const res = f.matter - f.matter0, resEl = el('r-res');
  resEl.textContent = res === 0 ? '0, exact' : `${res > 0 ? '+' : ''}${fmt(res)}, not exact`;
  resEl.className = res === 0 ? 'ok' : 'bad';
  set('r-w', fmt(f.counts.W)); set('r-p', fmt(f.counts.P)); set('r-a', fmt(f.counts.A)); set('r-b', fmt(f.counts.B));
  set('r-food', fmt(f.counts.food)); set('r-waste', fmt(f.counts.waste));
  bytesReadout(f);
  const box = el('events');
  for (const [k, v] of Object.entries(f.events)) {
    let dd = eventCells.get(k);
    if (!dd) {
      const div = document.createElement('div'), dt = document.createElement('dt');
      dd = document.createElement('dd');
      dt.textContent = EVENT_LABELS[k] ?? plainKey(k);
      div.append(dt, dd); box.append(div); eventCells.set(k, dd);
    }
    dd.textContent = fmt(v);
  }
}

// ---- drawing: one draw per animation frame at most, and the ack goes out after it

function frame(): void {
  if (renderer.resize()) viewDirty = true;
  let fresh: FoldFrame | null = null;
  if (pending && info && pending.run === info.run) {
    const old = shown?.frame.buffer;
    fresh = pending; pending = null;
    shown = { frame: fresh, live: { n: fresh.n, v: frameViews(fresh.buffer, fresh.n), lit: fresh.lit } };
    // one founder: frame it with room to grow; several: the whole dish
    if (fitOnNext) { renderer.view = fresh.rings > 1 ? renderer.dishView() : renderer.bodiesView(shown.live, 0.35); fitOnNext = false; }
    renderer.draw(shown.live);
    tintLegend();
    viewDirty = false;
    // the frame is on screen: the worker may send the next, and may reuse the previous frame's buffer
    send({ type: 'ack', run: fresh.run, buffer: old }, old ? [old] : []);
    drawnFrames++;
    readout(fresh);
  } else if (viewDirty) { renderer.draw(shown?.live ?? null); tintLegend(); viewDirty = false; }
  const now = performance.now();
  if (now - fpsT0 >= 1000) { fps = (drawnFrames * 1000) / (now - fpsT0); drawnFrames = 0; fpsT0 = now; set('r-fps', fps.toFixed(0)); }
  requestAnimationFrame(frame);
}

worker.onmessage = (e: MessageEvent<FromWorker>) => {
  const m = e.data;
  if (m.type === 'world') {
    info = m;
    renderer.dish = { W: m.W, H: m.H, cell: m.cell, gw: m.gw, gh: m.gh, l0: m.l0 };
    eventCells.clear(); el('events').replaceChildren();
    buildDials(m);
    say(`${WORLDS.find((s) => s.id === m.id)?.title ?? m.id}, seed ${m.seed}. ${running ? 'Running.' : played ? 'Paused.' : 'Paused (reduced motion is on). Press Play to run.'}`);
  } else if (m.type === 'frame') {
    if (!info || m.run !== info.run) return; // from a run that has been replaced; the worker does not wait for it
    pending = m;
  } else if (m.type === 'still') {
    showStill(m.rgba, m.width, m.height, m.step);
  } else if (m.type === 'error') {
    say(m.message);
    stillBtn.disabled = false;
  }
};
worker.onerror = (e) => { say(`The simulation thread failed: ${e.message}`); };

// ---- still: paint.ts micro at twice the view's size, painted in the worker

let stillUrl: string | null = null;
function showStill(rgba: Uint8ClampedArray, w: number, h: number, step: number): void {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(rgba), w, h), 0, 0);
  c.toBlob((blob) => {
    stillBtn.disabled = false;
    if (!blob) { say('The still could not be encoded.'); return; }
    if (stillUrl) URL.revokeObjectURL(stillUrl);
    stillUrl = URL.createObjectURL(blob);
    const name = `fold-${info?.id ?? 'world'}-seed${info?.seed ?? 0}-step${step}.png`;
    stillOut.replaceChildren();
    const a = document.createElement('a');
    a.href = stillUrl; a.download = name; a.textContent = `Download the still (${w} by ${h}, step ${fmt(step)}, PNG)`;
    stillOut.append(a); stillOut.hidden = false;
    say(`Still painted at step ${fmt(step)}.`);
  }, 'image/png');
}

stillBtn.addEventListener('click', () => {
  const r = canvas.getBoundingClientRect(), side = Math.min(2048, Math.round(2 * r.width)), hh = Math.min(2048, Math.round(2 * r.height));
  stillBtn.disabled = true;
  say('Painting a still…');
  send({ type: 'still', width: side, height: hh, view: { ...renderer.view }, mode: 'micro' });
});

// ---- tint: walls coloured by one byte in the microscope look, with a legend of the range on screen

const tintBox = el<HTMLFieldSetElement>('tint'), legend = el<HTMLElement>('tint-legend');
(legend.querySelector('.ramp') as HTMLElement).style.background = tintGradient();
let legendKey = '';
function tintLegend(): void {
  const r = renderer.look === 'microscope' ? renderer.tintRange : null;
  const key = r ? `${r[0]}-${r[1]}-${renderer.tint}` : '';
  if (key === legendKey) return;
  legendKey = key; legend.hidden = !r;
  if (!r) return;
  set('tint-lo', String(Math.round(r[0]))); set('tint-hi', String(Math.round(r[1])));
  set('tint-what', `${BYTE_NAMES[renderer.tint!].toLowerCase()} byte, range in the dish`);
}
for (const r of document.querySelectorAll<HTMLInputElement>('input[name=tint]')) {
  r.addEventListener('change', () => {
    renderer.tint = r.value === '' ? null : Number(r.value); viewDirty = true;
    say(r.value === '' ? 'Walls plain.' : `Walls tinted by ${BYTE_NAMES[Number(r.value)].toLowerCase()}.`);
  });
}

// ---- controls

playBtn.addEventListener('click', () => setRunning(!running));
stepBtn.addEventListener('click', () => { if (running) setRunning(false); send({ type: 'step' }); say('Paused · one step.'); });
speedSel.addEventListener('change', () => send({ type: 'speed', stepsPerFrame: Number(speedSel.value) }));
worldsBox.addEventListener('change', restart);
specimensBox.addEventListener('change', restart);
el<HTMLFormElement>('seed-form').addEventListener('submit', (e) => { e.preventDefault(); restart(); });
for (const r of document.querySelectorAll<HTMLInputElement>('input[name=look]')) {
  r.addEventListener('change', () => { renderer.look = r.value as Look; tintBox.disabled = renderer.look !== 'microscope'; viewDirty = true; });
}
el('fit').addEventListener('click', () => { if (shown) { renderer.view = renderer.bodiesView(shown.live); viewDirty = true; } });
el('dish').addEventListener('click', () => { renderer.view = renderer.dishView(); viewDirty = true; });
attachViewControls(renderer, () => { viewDirty = true; });
document.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' && e.key !== ' ') return;
  const t = e.target as HTMLElement | null;
  // typing, choosing and pressing buttons keep their own meaning for space
  if (t && (t.closest('input, select, textarea, button, summary, a, [contenteditable]'))) return;
  e.preventDefault();
  setRunning(!running);
});
new ResizeObserver(() => { viewDirty = true; }).observe(canvas);

send({ type: 'speed', stepsPerFrame: Number(speedSel.value) });
restart();
if (running) send({ type: 'resume' });
else { playBtn.textContent = 'Play'; }
if (reduced) say('Paused (reduced motion is on). Press Play to run.');
requestAnimationFrame(frame);
