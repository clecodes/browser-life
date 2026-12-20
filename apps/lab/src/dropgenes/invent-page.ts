/** DOM glue for the local probe page /dropgenes/invent.html (dev server only; not a built or deployed page). */

import { INVENT_DEFAULTS, INVENT_PLANTS, variantColour, type InventFrame, type InventFromWorker, type InventOptions, type InventStart, type InventToWorker } from './invent-view.ts';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const formCanvas = el<HTMLCanvasElement>('form');
const paintCanvas = el<HTMLCanvasElement>('paint');
const set = (id: string, text: string) => { const n = el(id); if (n.textContent !== text) n.textContent = text; };
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

let worker: Worker | null = null;
let gen = 0;
let playing = true;
let waiting = false;
let lastStep = 0;
let lastTime = 0;
let rate = 0;

/** A start that plants movers needs moving bodies: whichever control changed, the pair is made to agree. */
function reconcile(): void {
  const moving = INVENT_PLANTS[el<HTMLSelectElement>('start').value as InventStart].some((pl) => pl.eff.length > 5);
  if (moving && Number(el<HTMLSelectElement>('move').value) === 0) el<HTMLSelectElement>('move').value = '0.0078125';
}

function options(): InventOptions {
  reconcile();
  const seed = Math.max(1, Math.min(0x7fffffff, Math.floor(Number(el<HTMLInputElement>('seed').value) || 1)));
  return {
    ...INVENT_DEFAULTS,
    seed,
    size: Number(el<HTMLSelectElement>('size').value),
    mut: Number(el<HTMLSelectElement>('mut').value),
    step: Number(el<HTMLSelectElement>('stepsize').value),
    neutral: el<HTMLInputElement>('neutral').checked,
    start: el<HTMLSelectElement>('start').value as InventStart,
    move: Number(el<HTMLSelectElement>('move').value),
  };
}

function send(m: InventToWorker): void {
  waiting = true;
  worker!.postMessage(m);
}

function reset(): void {
  worker?.terminate();
  worker = new Worker(new URL('./invent.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (event: MessageEvent<InventFromWorker>) => {
    const m = event.data;
    if (m.gen !== gen) return;
    waiting = false;
    if (m.type === 'error') {
      set('error', `The world stopped: ${m.message}`);
      playing = false;
      el('play').textContent = 'Play';
      return;
    }
    draw(m.frame);
  };
  worker.onerror = (e) => set('error', `The worker failed: ${e.message}`);
  gen++;
  lastStep = 0;
  lastTime = performance.now();
  rate = 0;
  set('error', '');
  const o = options();
  for (const c of [formCanvas, paintCanvas]) c.width = c.height = o.size;
  send({ type: 'reset', gen, opts: o });
}

function sign(v: number): string {
  const x = v / 1024;
  const cls = v > 0 ? 'pos' : v < 0 ? 'neg' : 'zero';
  return `<td class="${cls}">${v > 0 ? '+' : ''}${x.toFixed(3)}</td>`;
}

function draw(f: InventFrame): void {
  const size = formCanvas.width;
  for (const [canvas, rgba] of [[formCanvas, f.form], [paintCanvas, f.paint]] as const) {
    const image = new ImageData(size, size);
    image.data.set(rgba);
    canvas.getContext('2d')!.putImageData(image, 0, 0);
  }
  const r = f.readouts;
  const now = performance.now();
  if (now - lastTime > 500) {
    rate = ((r.step - lastStep) * 1000) / (now - lastTime);
    lastStep = r.step;
    lastTime = now;
  }
  set('r-step', fmt(r.step));
  set('r-rate', playing ? fmt(rate) : 'paused');
  set('r-comps', fmt(r.compartments));
  set('r-area', `${r.meanArea.toFixed(1)} (${r.maxArea})`);
  set('r-life', `${fmt(f.fissions)} / ${fmt(f.deaths)}`);
  set('r-par', pct(r.parasiteShare));
  set('r-inv', pct(r.inventedShare));
  set('r-made', `${fmt(r.made)} (${fmt(r.blocked)})`);
  set('r-res', f.residual === '0' ? 'res 0, balanced' : `res ${f.residual}: NOT balanced`);
  set('r-founder', `${r.founderLeads} of ${r.compartments}`);
  const rows = [...r.kinds].filter((k) => k.leads > 0 || k.carriers > 0).sort((a, b) => b.leads - a.leads || b.copies - a.copies);
  el('kinds').innerHTML = rows
    .map((k) => {
      const c = variantColour(k.id);
      return `<tr><td><span class="sw" style="background:rgb(${c[0]},${c[1]},${c[2]})"></span>${k.id} (from ${k.parent})</td><td>${fmt(k.bornStep)}</td>${k.eff.map(sign).join('')}<td>${fmt(k.copies)}</td><td>${k.leads}</td><td>${k.carriers}</td></tr>`;
    })
    .join('');
}

function loop(): void {
  if (playing && !waiting && worker) send({ type: 'tick', gen, steps: Number(el<HTMLSelectElement>('pace').value) });
  requestAnimationFrame(loop);
}

el('play').addEventListener('click', () => {
  playing = !playing;
  el('play').textContent = playing ? 'Pause' : 'Play';
  lastTime = performance.now();
});
el('reset').addEventListener('click', reset);
for (const id of ['seed', 'start', 'move', 'mut', 'stepsize', 'size', 'neutral']) el(id).addEventListener('change', reset);

reset();
requestAnimationFrame(loop);
