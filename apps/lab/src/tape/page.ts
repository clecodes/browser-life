/** The local /tape/ page: a four by four sheet of Parts tanks forked from one state, stepped on the main thread. */

import { PartsWorld, type PartsConfig, type PartsSnapshot } from '../parts/kernel.ts';
import { clearImage, paintTank, sheetLayout, tankTiles } from './draw.ts';
import { readSheet, readTank } from './measure.ts';
import { TANKS, fork, foundWorld, hostConfig, stepTank, unpack, type PackedSnapshot } from './tape.ts';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const set = (id: string, text: string) => { el(id).textContent = text; };
const input = (id: string) => el<HTMLInputElement>(id);
const count = (n: number) => n.toLocaleString('en-US');

const canvas = el<HTMLCanvasElement>('view');
const ctx = canvas.getContext('2d')!;

interface SavedRun {
  sheet: 'A' | 'B';
  seed: number;
  settings: { leadIn: number; parts: PartsConfig };
  fork: { step: number; snapshot: PackedSnapshot };
  snapshots: { step: number; tanks: PackedSnapshot[] }[];
}

let cfg: PartsConfig;
/** Before the fork there is one world; after it, sixteen. */
let lead: PartsWorld | null = null;
let tanks: PartsWorld[] = [];
let forkState: PartsSnapshot | null = null;
let forkStep = 0;
let saved: SavedRun | null = null;
let playing = true;
let image: ImageData;
let layout = sheetLayout(64, 1, 4);
let lastStep = 0;
let lastTime = performance.now();

const cut = () => input('cut').checked;
const current = () => lead ?? tanks[0]!;

function size(): void {
  layout = sheetLayout(cfg.size, 1, 4);
  canvas.width = layout.width; canvas.height = layout.height;
  image = ctx.createImageData(layout.width, layout.height);
  clearImage(image.data, 4);
}

function restart(): void {
  set('error', '');
  try {
    saved = null;
    el<HTMLSelectElement>('saved').disabled = true;
    const seed = Math.max(1, Math.floor(Number(input('seed').value) || 1));
    forkStep = Math.max(0, Math.floor(Number(input('forkStep').value) || 0));
    cfg = hostConfig(seed);
    lead = foundWorld(cfg);
    tanks = [];
    forkState = null;
    size();
    if (forkStep === 0) doFork();
    lastStep = 0;
    draw(); show();
  } catch (error) {
    set('error', error instanceof Error ? error.message : String(error));
  }
}

/** Sixteen tanks from the fork state, each with its own copy-error salt. */
function doFork(): void {
  if (lead) { forkState = lead.snapshot(); lead = null; }
  tanks = Array.from({ length: TANKS }, (_, i) => fork(cfg, forkState!, i + 1));
}

function advance(): void {
  if (lead) {
    lead.stepOnce();
    if (lead.step >= forkStep) doFork();
  } else for (const w of tanks) stepTank(w, cut());
}

function draw(): void {
  if (lead) {
    const tiles = tankTiles(lead);
    for (let i = 0; i < TANKS; i++) paintTank(image.data, layout.width, 4, layout, i, tiles);
  } else tanks.forEach((w, i) => paintTank(image.data, layout.width, 4, layout, i, tankTiles(w)));
  ctx.putImageData(image, 0, 0);
}

function show(): void {
  const worlds = lead ? [lead] : tanks;
  const reads = worlds.map(readTank);
  const sheet = readSheet(lead ? Array.from({ length: TANKS }, () => reads[0]!) : reads);
  const step = current().step;
  set('step', count(step));
  set('since', lead ? `forks at ${count(forkStep)}` : count(step - forkStep));
  set('bodies', `${Math.min(...reads.map((r) => r.bodies))} to ${Math.max(...reads.map((r) => r.bodies))}`);
  set('distinct', String(sheet.distinctTop));
  set('kinds', Object.entries(sheet.kinds).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${k}`).join(', '));
  set('residual', String(worlds.reduce((sum, w) => sum + Math.abs(w.census().residual), 0)));
  const now = performance.now();
  set('rate', count(Math.round(((step - lastStep) * 1000) / Math.max(1, now - lastTime))));
  lastStep = step; lastTime = now;
}

/** Runs on from one of a saved run's states: the fork state, or the sixteen tanks at a later step. */
function useSaved(index: number): void {
  if (!saved) return;
  cfg = saved.settings.parts;
  input('seed').value = String(saved.seed);
  input('forkStep').value = String(saved.fork.step);
  input('cut').checked = saved.sheet === 'B';
  forkStep = saved.fork.step;
  forkState = unpack(saved.fork.snapshot);
  lead = null;
  tanks = index === 0 ? Array.from({ length: TANKS }, (_, i) => fork(cfg, forkState!, i + 1))
    : saved.snapshots[index - 1]!.tanks.map((p, i) => fork(cfg, unpack(p), i + 1));
  size();
  lastStep = current().step;
  draw(); show();
}

let frames = 0;
function tick(): void {
  if (playing && (lead || tanks.length)) {
    try {
      const n = Number(el<HTMLSelectElement>('speed').value);
      if (n > 0) for (let i = 0; i < n; i++) advance();
      else { const t0 = performance.now(); do advance(); while (performance.now() - t0 < 12); }
      draw();
      if (++frames % 30 === 0) show();
    } catch (error) {
      playing = false;
      set('error', error instanceof Error ? error.message : String(error));
    }
  }
  requestAnimationFrame(tick);
}

el('play').addEventListener('click', () => { playing = !playing; set('play', playing ? 'Pause' : 'Play'); if (!playing) show(); });
el('restart').addEventListener('click', restart);
for (const id of ['seed', 'forkStep']) el(id).addEventListener('change', restart);
// The control forks again from the same state, so the two sheets can be compared from one fork.
el('cut').addEventListener('change', () => { if (forkState) { doFork(); lastStep = forkStep; draw(); show(); } });
el('saved').addEventListener('change', () => useSaved(el<HTMLSelectElement>('saved').selectedIndex));
el('file').addEventListener('change', async () => {
  set('error', '');
  try {
    const file = input('file').files?.[0];
    if (!file) return;
    const run = JSON.parse(await file.text()) as SavedRun;
    if (!run.fork?.snapshot || !run.settings?.parts) throw new Error('not a run file written by experiments/tape/look.ts');
    saved = run;
    const select = el<HTMLSelectElement>('saved');
    select.replaceChildren(...[`the fork, step ${count(run.fork.step)}`, ...run.snapshots.map((s) => `${count(s.step)} steps after the fork`)].map((text) => {
      const o = document.createElement('option'); o.textContent = text; return o;
    }));
    select.disabled = false;
    useSaved(0);
  } catch (error) {
    set('error', error instanceof Error ? error.message : String(error));
  }
});

restart();
requestAnimationFrame(tick);
