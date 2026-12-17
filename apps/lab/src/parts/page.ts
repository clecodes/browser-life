/** The local /parts/ page: one world stepped on the main thread, painted to a canvas, with readouts. */

import { KIND_MOTOR, KIND_NOSE, PartsWorld, defaultPartsConfig, hash4, programFrom, type Body } from './kernel.ts';
import { livingOf, readout } from './measure.ts';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const set = (id: string, text: string) => { el(id).textContent = text; };
const value = (id: string) => el<HTMLSelectElement | HTMLInputElement>(id).value;

const canvas = el<HTMLCanvasElement>('view');
const ctx = canvas.getContext('2d')!;
const FOUNDERS = 60;
const LIVING_COLOUR: Record<string, [number, number, number]> = {
  ground: [126, 200, 110], drift: [96, 170, 240], grip: [240, 110, 110], mixed: [214, 190, 90], young: [150, 160, 155],
};
const KEYS: Record<string, [string, string][]> = {
  living: [['#7ec86e', 'lives on ground food'], ['#60aaf0', 'on drift'], ['#f06e6e', 'by grip'], ['#d6be5a', 'mixed'], ['#96a09b', 'too young to say']],
  line: [['#96a09b', 'one colour per founder family']],
  kind: [['#dfe6e2', 'plain cell'], ['#f0be3e', 'motor'], ['#f08a3e', 'nose motor']],
};

let world: PartsWorld;
let image: ImageData;
let playing = true;
let lastStep = 0;
let lastTime = performance.now();

function restart(): void {
  set('error', '');
  try {
    const seed = Math.max(1, Math.floor(Number(value('seed')) || 1));
    const cfg = { ...defaultPartsConfig(seed), driftShare: Number(value('drift')) };
    if (!el<HTMLInputElement>('copyErrors').checked) cfg.mut = 0;
    if (el<HTMLInputElement>('anchor').checked) { cfg.noSweep = true; cfg.still = 12; }
    // Several founder programs, separated by commas, are dealt in turn.
    const programs = value('founder').split(',').map((p) => programFrom(p.trim()));
    world = new PartsWorld(cfg);
    for (let i = 0; i < FOUNDERS; i++) world.found(hash4(seed, i, 1, 90) % cfg.size, hash4(seed, i, 2, 90) % cfg.size, programs[i % programs.length]!);
    canvas.width = canvas.height = cfg.size;
    image = ctx.createImageData(cfg.size, cfg.size);
    lastStep = 0;
    draw();
  } catch (error) {
    set('error', error instanceof Error ? error.message : String(error));
  }
}

function colourOf(b: Body, i: number, paint: string): [number, number, number] {
  const k = b.kinds[i]!;
  if (paint === 'kind') return k === KIND_MOTOR ? [240, 190, 62] : k === KIND_NOSE ? [240, 138, 62] : [223, 230, 226];
  let c: [number, number, number];
  if (paint === 'line') {
    const h = hash4(b.line, 5, 5, 5);
    c = [90 + (h & 127), 90 + ((h >>> 8) & 127), 90 + ((h >>> 16) & 127)];
  } else c = LIVING_COLOUR[livingOf(b) ?? 'young']!;
  // Motors are drawn darker so the outline shows which end pulls.
  return k === KIND_MOTOR || k === KIND_NOSE ? [c[0] >> 1, c[1] >> 1, c[2] >> 1] : c;
}

function draw(): void {
  const paint = value('paint');
  const px = image.data;
  for (let t = 0; t < world.n; t++) {
    const g = Math.min(60, world.ground[t]! * 4), d = Math.min(110, world.drift[t]! * 9);
    px[t * 4] = 13 + (g >> 2); px[t * 4 + 1] = 19 + g + (d >> 2); px[t * 4 + 2] = 17 + d; px[t * 4 + 3] = 255;
  }
  for (const b of world.bodies) for (let i = 0; i < b.cells.length; i++) {
    const c = colourOf(b, i, paint), t = b.cells[i]!;
    px[t * 4] = c[0]; px[t * 4 + 1] = c[1]; px[t * 4 + 2] = c[2];
  }
  ctx.putImageData(image, 0, 0);
  el('key').innerHTML = [...KEYS[paint]!, ['#1f4f2c', 'ground food'], ['#27508a', 'drift food']].map(([c, t]) => `<span><i class="sw" style="background:${c}"></i>${t}</span>`).join('');
}

function show(): void {
  const r = readout(world, 6), c = world.census();
  set('step', r.step.toLocaleString('en-US'));
  set('bodies', `${r.bodies} (${r.adults} grown)`);
  set('size', r.adultCells.toFixed(1));
  set('prog', r.meanProgram.toFixed(1));
  set('lg', String(r.living.ground)); set('ld', String(r.living.drift)); set('lp', String(r.living.grip)); set('lm', String(r.living.mixed));
  set('pocket', String(r.pocketed));
  set('distinct', String(r.distinct));
  set('residual', String(c.residual));
  const now = performance.now();
  set('rate', Math.round(((r.step - lastStep) * 1000) / Math.max(1, now - lastTime)).toLocaleString('en-US'));
  lastStep = r.step; lastTime = now;
  const host = el('shapes');
  host.replaceChildren(...r.shapes.map((s) => {
    const row = document.createElement('div');
    row.className = 'shape';
    const n = document.createElement('b'); n.textContent = `${s.n} ×`;
    const pre = document.createElement('pre'); pre.textContent = s.rows.map((x) => x.replaceAll('.', ' ')).join('\n');
    const code = document.createElement('code'); code.textContent = `${s.program}  ·  ${s.living}`;
    row.append(n, pre, code);
    return row;
  }));
}

let frames = 0;
function tick(): void {
  if (playing && world) {
    try {
      const n = Number(value('speed'));
      for (let i = 0; i < n; i++) world.stepOnce();
      draw();
      if (++frames % 20 === 0) show();
    } catch (error) {
      playing = false;
      set('error', error instanceof Error ? error.message : String(error));
    }
  }
  requestAnimationFrame(tick);
}

el('play').addEventListener('click', () => { playing = !playing; set('play', playing ? 'Pause' : 'Play'); if (!playing) show(); });
el('restart').addEventListener('click', () => { restart(); show(); });
el('pair').addEventListener('click', () => {
  el<HTMLInputElement>('founder').value = '<PPPP,<MPPPP';
  el<HTMLSelectElement>('drift').value = '240';
  el<HTMLInputElement>('anchor').checked = true;
  restart(); show();
});
el('walls').addEventListener('click', () => {
  el<HTMLInputElement>('seed').value = '21';
  el<HTMLInputElement>('founder').value = '<PPPP';
  el<HTMLSelectElement>('drift').value = '240';
  el<HTMLInputElement>('anchor').checked = true;
  el<HTMLInputElement>('copyErrors').checked = true;
  restart(); show();
});
for (const id of ['seed', 'drift', 'founder', 'anchor']) el(id).addEventListener('change', () => { restart(); show(); });
el('paint').addEventListener('change', () => { draw(); });
el('copyErrors').addEventListener('change', () => { world.cfg.mut = el<HTMLInputElement>('copyErrors').checked ? defaultPartsConfig().mut : 0; });

restart();
show();
requestAnimationFrame(tick);
