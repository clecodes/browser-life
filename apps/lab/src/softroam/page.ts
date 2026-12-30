/**
 * The public /softroam/ page: a canvas, a few choices, readouts and every dial. The world steps in a worker. Like the other
 * standalone experiment pages it does not load theme.ts (which starts the site's page-view counter); it wears the site's
 * chrome (site-chrome.ts fills the markers) and takes the Day/Night switch from theme-core.ts.
 */

import '../chrome.css';
import './style.css';
import '../theme-core.ts';

import { JOBS, type SoftRoamConfig } from './kernel.ts';
import { SoftRoamPacer } from './pacer.ts';
import { BODIES_WORLD, COPY_WORLD, INNER_WORLD, MIXED_WORLD } from './inner.ts';
import { CHANGE_IDS, checkDials, defFor, dialDefaults, dialFor, dialMoved, dialOptions, fixDial, linkSwitches, SOFT_DIALS, startDials, startNote, startPick, SWITCH_IDS, type DialValues, type SoftSwitches } from './dials.ts';
import { softTimeWords as timeWords, type SoftPaint, type SoftRoamFrame, type SoftRoamFromWorker, type SoftRoamStart, type SoftRoamToWorker } from './view.ts';
import { splitWords, type InnerCard, type InnerFrame, type InnerPick } from './inner-view.ts';
import { TankCamera, type TankPreset, type TankSnapshot } from './tank-math.ts';
import { SoftRoamTankRenderer } from './tank-gl.ts';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const set = (id: string, text: string) => { el(id).textContent = text; };
const fmt = (x: number) => Math.round(x).toLocaleString('en-US');
const value = (id: string) => el<HTMLSelectElement | HTMLInputElement>(id).value;

// Starts still being tried are hidden in the markup and offered on the dev server only: the public page has neither the choice nor the link to it.
for (const o of document.querySelectorAll<HTMLOptionElement>('#start option[data-dev]')) {
  if (import.meta.env.DEV) { o.hidden = false; o.disabled = false; } else o.remove();
}

/** Under each choice, what the chosen option does (its `data-says`). */
const SAYS_IDS = ['start', 'from', 'kinds', 'toughness', 'paint'];
function showSays(): void {
  for (const id of SAYS_IDS) {
    const select = el<HTMLSelectElement>(id);
    const says = select.selectedOptions[0]?.dataset.says ?? '';
    set(`${id}-says`, id === 'paint' ? `${says} Changing the look does not change the world.` : says);
  }
}

/** Play is the one primary action; it lights green and reads Pause while the world grows. */
function showPlay(): void {
  const play = el('play');
  play.textContent = pacer.playing ? 'Pause' : 'Play';
  play.classList.toggle('growing', pacer.playing && !pacer.failed);
}

const canvas = el<HTMLCanvasElement>('view');
const ctx = canvas.getContext('2d')!;
const canvas3d = el<HTMLCanvasElement>('view-3d');
const tankControls = el<HTMLDivElement>('tank-controls');
const tankProjBtn = el<HTMLButtonElement>('tank-proj');
const tankPresetBtns = [...tankControls.querySelectorAll<HTMLButtonElement>('button[data-preset]')];
const tankCamera = new TankCamera('tilted');
let tankRenderer: SoftRoamTankRenderer | null = null;
let tankFailed = false;
let lastTank: TankSnapshot | null = null;
/** Whether the last frame was a tank one: the canvas on show follows the frames, not the choice, so neither is ever shown empty. */
let tankShown = false;
let activePreset: TankPreset | null = 'tilted';
const SIZE = 128;
const SCALE = 6; // 128 tiles x 6 = 768 px
const INNER_SCALE = 16; // the inner start's dish is 64 tiles: 1024 px
/** Dishes grown earlier with grow.ts, eukaryote-bodies-score.ts and eukaryote-level6-score.ts in experiments/softroam (keep.ts), by the value of the "Begin with" choice; the others begin with the first cells. */
const DISHES: Readonly<Record<string, URL>> = { grown: new URL('./dishes/compound.bin', import.meta.url), bodies: new URL('./dishes/bodies.bin', import.meta.url), mixed: new URL('./dishes/mixed.bin', import.meta.url), copy: new URL('./dishes/copy.bin', import.meta.url) };
/** What a dangerous dish sets beside the calm one (inner.ts), by the first word of the "Begin with" choice; null for the calm ones. No dial has these. */
function danger(): Partial<SoftRoamConfig> | null {
  const kind = value('from').split('-')[0];
  const world = kind === 'copy' ? COPY_WORLD : kind === 'mixed' ? MIXED_WORLD : kind === 'bodies' ? BODIES_WORLD : null;
  return world && Object.fromEntries(Object.entries(world).filter(([k, v]) => (INNER_WORLD as Record<string, unknown>)[k] !== v));
}
const dishes = new Map<string, Promise<Uint8Array>>();
function grownDish(name: string): Promise<Uint8Array> {
  const had = dishes.get(name);
  if (had) return had;
  const got = fetch(DISHES[name]).then(async (r) => {
    if (!r.ok || !r.body) throw new Error('the grown dish could not be loaded: choose to begin with the first cells, or try again');
    return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  });
  dishes.set(name, got);
  got.catch(() => dishes.delete(name));
  return got;
}
/** Whether the world on screen is one of cells inside cells (its frames say so). */
let innerNow = false;

let worker: Worker | null = null;
let gen = 0;
const pacer = new SoftRoamPacer(performance.now());
let lastFrameTime = performance.now();

const paintChoice = (): SoftPaint => {
  // Cells inside cells has one picture of its own; the Look is hidden while it runs and kept for the next world. Read from the start asked for,
  // not the world on screen, so the first picture of the next world is already in its own look.
  if (value('start') === 'inner') return 'garden';
  const v = value('paint');
  if (v === 'plain' || v === 'top') return v;
  if (v === 'tank' && !tankFailed) return 'tank';
  return 'garden';
};
const pace = (): number => Number(value('pace'));

const paintSelect = el<HTMLSelectElement>('paint');
const tankOption = paintSelect.querySelector<HTMLOptionElement>('option[value="tank"]');
const tankZoomInBtn = el<HTMLButtonElement>('tank-zoom-in');
const tankZoomOutBtn = el<HTMLButtonElement>('tank-zoom-out');

function syncTankUi(): void {
  const isTank = tankShown;
  canvas.hidden = isTank;
  canvas3d.hidden = !isTank;
  tankControls.hidden = !isTank;
  tankProjBtn.setAttribute('aria-pressed', String(tankCamera.projection === 'ortho'));
  for (const btn of tankPresetBtns) {
    const on = btn.dataset.preset === activePreset;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', String(on));
  }
}

function fallbackTank(reason: string): void {
  tankFailed = true;
  tankShown = false;
  tankRenderer?.dispose();
  tankRenderer = null;
  if (tankOption) tankOption.disabled = true;
  paintSelect.value = 'garden';
  set('error', reason);
  showSays();
  syncTankUi();
  pacer.wantRepaint();
}

function applyStartLook(start: SoftRoamStart): void {
  if (checkDials(switches(), dials) !== null) return;
  if (start === 'deep' && !tankFailed) paintSelect.value = 'tank';
  syncTankUi();
}

function renderTankNow(): void {
  if (!lastTank || !tankShown) return;
  try {
    if (!tankRenderer && !tankFailed) {
      tankRenderer = SoftRoamTankRenderer.create(
        canvas3d,
        () => renderTankNow(),
        () => fallbackTank('WebGL2 context could not be restored; switched back to the 2D garden look.'),
      );
      if (!tankRenderer) {
        fallbackTank('WebGL2 is unavailable in this browser; switched back to the 2D garden look.');
        return;
      }
    }
    tankRenderer?.render(lastTank, tankCamera);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '3D rendering failed';
    fallbackTank(`${msg}; switched back to the 2D garden look.`);
  }
}

function post(m: SoftRoamToWorker, transfer: Transferable[] = []): void {
  worker!.postMessage(m, transfer);
}

/** The world could not be made or stepped: say so, and let Play start again. */
function fail(message: string): void {
  set('error', `${message} (press Play to start again)`);
  pacer.onFailure();
  showPlay();
  el<HTMLButtonElement>('step').disabled = true;
}

// Dials: a slider and an exact number box each, with a line saying what the value means. Values live here; the URL
// hash keeps the ones that differ from the defaults (and the switches), so a link brings the same world back.
const dials: DialValues = dialDefaults('bodies');
/** The start the dials were last set for. */
let startWas: SoftRoamStart = 'bodies';

function switches(): SoftSwitches {
  return {
    seed: Math.min(0xffffffff, Math.max(0, Math.floor(Number(value('seed')) || 0))),
    size: SIZE,
    start: value('start') as SoftRoamStart,
    kinds: value('kinds') === '1',
    toughness: value('toughness') === '1',
  };
}

function buildDials(): void {
  const box = el('dials');
  let group = '';
  for (const d of SOFT_DIALS) {
    if (d.group !== group) {
      group = d.group;
      const h = document.createElement('h3');
      h.textContent = group;
      box.append(h);
    }
    const row = document.createElement('div');
    row.className = 'dial';
    row.id = `dial-${d.id}`;
    row.innerHTML = `<span>${d.label}</span><input type="range" min="${d.min}" max="${d.max}" step="${d.step}" aria-label="${d.label}" /><input type="number" min="${d.min}" max="${d.max}" step="any" aria-label="${d.label}, exact" /><small></small>`;
    const [range, num] = row.querySelectorAll('input');
    const fix = (v: number): number => fixDial(dialFor(d, value('start') as SoftRoamStart), v);
    // An exact value off the slider's grid (a day of 16 on a slider in tens) is shown as it is (step "any"); touching the
    // slider puts it back on its grid.
    // Only a key that moves the slider, or a primary press on it, restores the grid (Tab or a right click would snap it silently).
    // Restoring may snap the value to the grid with no input event: then the dial takes the snapped value, so the box, the
    // slider and the world always agree.
    const MOVE_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'];
    const onGrid = (): void => {
      if (range.step === String(d.step)) return;
      range.step = String(d.step);
      const v = fix(Number(range.value));
      // The box is written too: it may still hold focus, and showDials leaves a focused box alone.
      if (v !== dials[d.id]) { dials[d.id] = v; num.value = String(v); changed(); }
    };
    range.addEventListener('pointerdown', (e) => { if (e.button === 0) onGrid(); });
    range.addEventListener('keydown', (e) => { if (MOVE_KEYS.includes(e.key)) onGrid(); });
    range.addEventListener('input', () => { dials[d.id] = fix(Number(range.value)); showDials(); });
    range.addEventListener('change', () => { dials[d.id] = fix(Number(range.value)); changed(); });
    num.addEventListener('change', () => {
      // A number the dial could not take as typed is moved to the nearest one it can, and the visitor is told.
      const moved = dialMoved(dialFor(d, value('start') as SoftRoamStart), num.value, dials[d.id]);
      if (num.value.trim() !== '') dials[d.id] = fix(Number(num.value));
      num.value = String(dials[d.id]);
      changed();
      if (moved !== null) set('dials-note', moved);
    });
    box.append(row);
  }
}

function showDials(): void {
  const sw = switches();
  for (const plain of SOFT_DIALS) {
    const d = dialFor(plain, sw.start, danger() !== null);
    const row = el(`dial-${d.id}`);
    const [range, num] = row.querySelectorAll('input');
    const fixed = d.id === 'planMut' && sw.start === 'inner' ? danger()?.planMut : undefined;
    const v = fixed ?? dials[d.id];
    range.disabled = num.disabled = fixed !== undefined;
    range.max = num.max = String(d.max);
    const k = (v - d.min) / d.step;
    range.step = Math.abs(k - Math.round(k)) < 1e-9 ? String(d.step) : 'any';
    range.value = String(v);
    if (document.activeElement !== num) num.value = String(v);
    const idle = d.idle?.(dials, sw) ?? null;
    row.classList.toggle('off', idle !== null);
    row.classList.toggle('changed', fixed === undefined && v !== defFor(d, sw.start));
    row.querySelector('small')!.textContent = idle ? `${d.say(v, dials)} (off: ${idle})` : d.say(v, dials);
  }
}

/** Write the settings into the address, but only when the kernel accepts them: the address always names the world that is running. */
function saveHash(): void {
  if (checkDials(switches(), dials) !== null) return;
  const q = new URLSearchParams();
  for (const id of SWITCH_IDS) q.set(id, value(id));
  // Dials that differ from what the chosen start sets: the start itself is in the link, so a dial left as the start made it is not.
  const start = value('start') as SoftRoamStart;
  for (const d of SOFT_DIALS) if (dials[d.id] !== defFor(d, start)) q.set(d.id, String(dials[d.id]));
  if (start === 'inner' && value('from') !== switchDefault('from')) q.set('from', value('from'));
  history.replaceState(null, '', `#${q}`);
}

/** What a switch holds when the page is first opened (the markup's own default). */
function switchDefault(id: string): string {
  const input = el<HTMLSelectElement | HTMLInputElement>(id);
  if (input instanceof HTMLSelectElement) return (input.options[[...input.options].findIndex((o) => o.defaultSelected)] ?? input.options[0]).value;
  return input.defaultValue;
}

function loadHash(): void {
  const defaults = Object.fromEntries(SWITCH_IDS.map((id) => [id, switchDefault(id)]));
  const allowed = (id: string, v: string): boolean => {
    const input = el<HTMLSelectElement | HTMLInputElement>(id);
    return !(input instanceof HTMLSelectElement) || [...input.options].some((o) => o.value === v);
  };
  const got = linkSwitches(location.hash, defaults, allowed);
  for (const id of SWITCH_IDS) el<HTMLSelectElement | HTMLInputElement>(id).value = got[id];
  const start = got.start as SoftRoamStart;
  const q = new URLSearchParams(location.hash.slice(1));
  const from = q.get('from');
  el<HTMLSelectElement>('from').value = from !== null && allowed('from', from) ? from : switchDefault('from');
  startWas = start;
  Object.assign(dials, dialDefaults(start));
  // A link to the start this one replaced (`start=cells`) was tuned for other rules: it keeps its seed and takes this start's own dials.
  if (q.get('start') === 'cells') return;
  for (const d of SOFT_DIALS) {
    const raw = q.get(d.id);
    // An empty or malformed value keeps the chosen start's own setting.
    if (raw !== null && raw.trim() !== '' && Number.isFinite(Number(raw))) dials[d.id] = fixDial(dialFor(d, start), Number(raw));
  }
}

function changed(): void {
  set('dials-note', '');
  showDials();
  saveHash();
  reset();
}

function reset(): void {
  // An impossible combination (the kernel refuses it) says why and leaves the world that is running.
  const why = checkDials(switches(), dials);
  if (why !== null) { set('error', why); return; }
  worker?.terminate();
  lastTank = null;
  gen++;
  const mine = gen;
  worker = new Worker(new URL('./softroam.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (event: MessageEvent<SoftRoamFromWorker>) => {
    const m = event.data;
    if (m.gen !== mine) return; // a frame from a world that has been replaced
    if (m.type === 'error') { fail(m.message); return; }
    show(m.frame);
  };
  // A module that fails to load, or a crash outside a request, would otherwise leave the request pending for ever.
  worker.onerror = (event) => { if (mine === gen) fail(event.message || 'The world could not be started'); };
  worker.onmessageerror = () => { if (mine === gen) fail('The worker sent something unreadable'); };
  pacer.reset(performance.now());
  // A failure disabled One step; a new world that is paused can be stepped again at once.
  showPlay();
  el<HTMLButtonElement>('step').disabled = pacer.playing;
  set('r-rate', '0');
  set('error', '');
  const inner = value('start') === 'inner';
  const dish = value('from');
  const opts = dialOptions(switches(), dials);
  const rules = inner ? danger() : null;
  if (rules) opts.overrides = { ...rules, ...opts.overrides };
  const ask = { type: 'reset', gen: mine, opts, scale: inner ? INNER_SCALE : SCALE, paint: paintChoice() } as const;
  // The controls of the world asked for, before its first frame: a dish that is slow to load, or fails, can still be left for the first cells.
  showInner(inner);
  if (!inner || !(dish in DISHES)) { post(ask); return; }
  grownDish(dish).then((kept) => { if (mine === gen) post({ ...ask, kept }); }, (e: unknown) => {
    if (mine !== gen) return;
    fail(e instanceof Error ? e.message : String(e));
  });
}

/** Show what belongs to the world on screen: a cells-inside-cells world has its own key, readout and cell card, and no kinds, looks or levels. */
function showInner(inner: boolean): void {
  if (inner === innerNow) return;
  innerNow = inner;
  for (const e of document.querySelectorAll<HTMLElement>('[data-only="inner"]')) e.hidden = !inner;
  for (const e of document.querySelectorAll<HTMLElement>('[data-not="inner"]')) e.hidden = inner;
  canvas.classList.toggle('pickable', inner);
  canvas.setAttribute('aria-label', inner ? 'The dish, 64 by 64 tiles: single cells, some holding smaller cells. Click a cell to follow it.' : 'The arena, 128 by 128 tiles: soft glowing bodies over blue haze, which is food.');
}

const rgb = (c: readonly number[]): string => `rgb(${c.join(' ')})`;
const many = (k: number, one: string, more = `${one}s`): string => `${fmt(k)} ${k === 1 ? one : more}`;

/** The line of a cell in words, back to its founder. */
function lineWords(c: InnerCard): string {
  const { entry, before, beforeInside, founder } = c.descent;
  const back = before === 0 ? `cell ${fmt(founder)}, one of the first cells` : `${many(before, 'generation')} back to cell ${fmt(founder)}, one of the first cells`;
  const spells = beforeInside > 0 ? ` Of those earlier cells, ${fmt(beforeInside)} ${beforeInside === 1 ? 'was' : 'were'} born inside another cell and later let out.` : '';
  if (!entry) return before === 0 ? `This is ${back}.${spells}` : `From here the line runs ${back}.${spells}`;
  const went = `swallowed${entry.into === null ? '' : ` by cell ${fmt(entry.into)}`}${entry.step === null ? '' : ` at step ${fmt(entry.step)}`}`;
  const start = entry.generations === 0 ? `This cell was swimming free until it was ${went}.` : `Its line has lived inside for ${many(entry.generations, 'generation')}, since its ancestor, cell ${fmt(entry.cid)}, was ${went}. Until then that ancestor swam free.`;
  return before === 0 ? `${start} It was one of the first cells.${spells}` : `${start} From there the line runs ${back}.${spells}`;
}

let guestsShown = '';
function showCell(f: InnerFrame): void {
  const c = f.card;
  el('cell-body').hidden = !c;
  if (!c) {
    set('cell-h', 'Pick a cell');
    set('cell-state', f.none ? 'No cell holds another just now. Let the world run a little longer.' : 'Click a cell in the dish, or just beside it, to follow it and see inside it. Then click a small disc in the close-up to follow that one.');
    return;
  }
  set('cell-h', `Cell ${fmt(c.cid)}`);
  set('cell-state', c.gone !== null ? `This cell died by step ${fmt(c.gone)}. What follows is how it was.` : c.host ? 'Alive, inside another cell.' : c.guests.length > 0 ? `Alive, holding ${many(c.guests.length, 'other cell')}.` : 'Alive, holding none.');
  if (f.close) {
    const close = el<HTMLCanvasElement>('cell-close');
    close.getContext('2d')!.putImageData(new ImageData(f.close.pixels as Uint8ClampedArray<ArrayBuffer>, f.close.side, f.close.side), 0, 0);
  }
  [...el('cell-split').children].forEach((bar, k) => { (bar as HTMLElement).style.flex = String(c.split[k]); });
  set('cell-split-says', `${splitWords(c.split)} (of 16). Main job: ${c.main < 0 ? 'mixed (two tie for most)' : JOBS[c.main]}.`);
  c.traits.forEach((v, k) => set(`cell-t${k}`, String(v)));
  const h = c.host;
  set('cell-where', (h ? `Inside cell ${fmt(h.cid)} (${splitWords(h.split)}), ${h.born ? 'born there' : 'swallowed'} at step ${fmt(h.since)}. ${h.passes === 0 ? 'The cell around it has not divided since.' : `Its line has stayed inside through ${many(h.passes, 'division')} of the cell around it.`}` : c.guests.length > 0 ? `Not inside another, holding ${many(c.guests.length, 'cell')}, listed below: click one to follow it.` : 'Not inside another, holding none.') + (c.joined > 1 ? ` It is one of ${fmt(c.joined)} cells joined in a body.` : '') + (c.other ? ` It also carries a second split, ${splitWords(c.other)}, that some of its daughters may work by.` : ''));
  // The buttons are rebuilt only when what they show changes, so a click or the focus is not lost between frames.
  const rows = [...(h ? [{ ...h, label: `the cell around it, ${fmt(h.cid)}` }] : []), ...c.guests.map((g) => ({ ...g, label: `${splitWords(g.split)}, ${g.born ? 'born in here' : 'swallowed'}` }))];
  const key = JSON.stringify(rows);
  if (key !== guestsShown) {
    guestsShown = key;
    el('cell-guests').replaceChildren(...rows.map((g) => {
      const li = document.createElement('li');
      const button = document.createElement('button');
      const dot = document.createElement('i');
      button.type = 'button';
      button.dataset.cid = String(g.cid);
      dot.style.background = rgb(g.colour);
      button.append(dot, g.label);
      li.append(button);
      return li;
    }));
  }
  el('cell-marks').replaceChildren(...c.descent.marks.map((m) => {
    const bar = document.createElement('i');
    bar.style.backgroundColor = rgb(m.colour);
    bar.classList.toggle('inside', m.inside);
    bar.title = `Cell ${fmt(m.cid)}, born ${m.inside ? 'inside another cell' : 'free'} at step ${fmt(m.born)}: ${splitWords(m.split)}`;
    return bar;
  }));
  set('cell-line-says', lineWords(c));
}

/** Pick a cell; the next picture shows it (also while paused). */
function pick(p: InnerPick): void {
  if (!worker || !innerNow) return;
  post({ type: 'pick', gen, pick: p });
  pacer.wantRepaint();
}

function show(f: SoftRoamFrame): void {
  showInner(f.inner !== undefined);
  if (f.inner) showCell(f.inner);
  if (f.tank) {
    lastTank = f.tank;
    tankShown = !tankFailed;
    syncTankUi();
    renderTankNow();
  } else {
    lastTank = null;
    tankShown = false;
    syncTankUi();
    if (canvas.width !== f.side) { canvas.width = f.side; canvas.height = f.side; }
    ctx.putImageData(new ImageData(f.pixels as Uint8ClampedArray<ArrayBuffer>, f.side, f.side), 0, 0);
    // The canvas has its own copy now: give the pixels back to the worker to paint into again.
    const buffer = f.pixels.buffer as ArrayBuffer;
    post({ type: 'recycle', gen, buffer }, [buffer]);
  }
  pacer.onFrame(f.step, performance.now());
  const c = f.census;
  set('r-step', fmt(c.step));
  set('r-rate', fmt(pacer.rate));
  set('r-bodies', fmt(c.bodies));
  set('r-cells', `${fmt(c.cells)} (${fmt(c.singles)} of them single)`);
  set('r-largest', `${fmt(c.largest)} cells`);
  set('r-food', `${fmt(c.food)} on the ground, ${fmt(c.reservoir)} waiting to drop as a new patch${c.leafPool > 0 ? `, ${fmt(c.leafPool)} kept for leaves` : ''}`);
  if (f.inner) {
    const i = f.inner.census;
    set('r-food', `${fmt(c.food)} on the ground, ${fmt(c.reservoir)} in the store that pays for new patches and for light`);
    set('r-inner', `${fmt(i.hosts)} of ${fmt(i.outer)} cells hold others, ${fmt(i.guests)} in all; ${fmt(i.inherited)} hold a line passed down through five or more divisions, ${fmt(i.twoKinds)} hold two such lines with different main jobs`);
    set('r-mixed', `${many(f.inner.mixed.bodies, 'body', 'bodies')} of four or more cells ${f.inner.mixed.bodies === 1 ? 'has' : 'have'} two main jobs, well apart, each done by a quarter of the cells or more: ${fmt(f.inner.mixed.cells)} of ${fmt(i.outer)} cells`);
  }
  set('r-time', timeWords(f));
  const plain = c.cells - c.shells - c.mouths - c.leaves;
  set('r-kinds', `${fmt(plain)} plain, ${fmt(c.shells)} shell, ${fmt(c.mouths)} mouth, ${fmt(c.leaves)} leaf`);
  set('r-chase', f.sky.day === 0 && c.hunting + c.fleeing === 0 ? 'none' : `${fmt(c.hunting)} ${c.steering > 0 ? 'cells' : 'mouths'} hunting ${fmt(c.targets)} prey cells, ${fmt(c.fleeing)} cells fleeing${c.steering > 0 ? `; ${fmt(c.steering)} bodies turning as one` : ''}`);
  set('r-levels', c.levels.length === 0 ? 'one (a flat world)' : `${c.levels.map((v, k) => `${fmt(v)} ${k === 0 ? 'on the floor' : k === c.levels.length - 1 ? 'at the surface' : c.levels.length === 3 ? 'in mid-water' : `on level ${k + 1}`}`).join(', ')}; ${fmt(c.levelMoves)} level changes so far`);
  set('r-pulse', dials.pulse >= 1 ? `signals moving in ${fmt(c.pulsing)} of ${fmt(c.cells)} cells; thrust at ${fmt(Math.round((c.pulseGo * 100) / 256))}% of what the genes give, on average` : 'off (turn it on under Inner pulse)');
  set('r-light', f.sky.day === 0 ? 'full everywhere' : `${fmt(f.sky.meanLight * 100)}% of full across the arena`);
  set('r-res', c.residual === 0 ? 'balanced (0 missing)' : `NOT balanced: ${c.residual} missing`);
  el('r-res').classList.toggle('bad', c.residual !== 0);
}

function loop(): void {
  const now = performance.now();
  const dt = Math.min(250, now - lastFrameTime);
  lastFrameTime = now;
  if (worker) {
    const a = pacer.tick(dt, pace());
    if (a?.kind === 'advance') post({ type: 'advance', gen, steps: a.steps, alpha: a.alpha, paint: paintChoice() });
    else if (a?.kind === 'paint') post({ type: 'paint', gen, alpha: a.alpha, paint: paintChoice() });
  }
  requestAnimationFrame(loop);
}

el('play').addEventListener('click', () => {
  const again = pacer.toggle();
  showPlay();
  el<HTMLButtonElement>('step').disabled = pacer.playing;
  if (again) reset();
});
el('step').addEventListener('click', () => { pacer.stepOnce(); });
el('reset').addEventListener('click', () => { if (pacer.failed) pacer.toggle(); showPlay(); el<HTMLButtonElement>('step').disabled = pacer.playing; reset(); });
el('paint').addEventListener('change', () => { showSays(); pacer.wantRepaint(); });
for (const id of SAYS_IDS) if (id !== 'paint') el(id).addEventListener('change', showSays);
for (const id of [...CHANGE_IDS, 'from']) el(id).addEventListener('change', changed);
// Picking a start also sets the kinds switch to what that start is: the garden has kinds on, every other start is the plain grown
// line-up (kinds off). The switch can still be turned the other way afterwards.
// It also sets the dials the start defines (the sun, senses and manners, and the big bodies' rules) to that start's values: the garden has them off, the seasons the sun ones, the big bodies all of them.
el('start').addEventListener('change', () => {
  const start = value('start') as SoftRoamStart;
  el<HTMLSelectElement>('kinds').value = startPick(switches(), start).kinds ? '1' : '0';
  const before = { ...dials };
  const was = startWas;
  startWas = start;
  Object.assign(dials, startDials(start, was));
  applyStartLook(start);
  changed();
  showSays();
  set('dials-note', startNote(before, start, was));
});

// ---- Cells inside cells: a click in the dish or the close-up picks a cell to follow.
for (const [target, at] of [[canvas, 'dish'], [el<HTMLCanvasElement>('cell-close'), 'close']] as const) {
  target.addEventListener('click', (e) => pick({ at, x: e.offsetX / target.clientWidth, y: e.offsetY / target.clientHeight }));
}
el('cell-rich').addEventListener('click', () => pick({ at: 'rich' }));
el('cell-guests').addEventListener('click', (e) => {
  const button = (e.target as HTMLElement).closest('button');
  if (button) pick({ at: 'cell', cid: Number(button.dataset.cid) });
});

// ---- 3D tank camera interaction: drag to orbit, click-then-scroll (or ctrl+wheel) to zoom, double-click or presets to snap.
let dragPointerId = -1;
let dragX = 0;
let dragY = 0;
canvas3d.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  canvas3d.focus({ preventScroll: true });
  dragPointerId = e.pointerId;
  dragX = e.clientX;
  dragY = e.clientY;
  canvas3d.setPointerCapture(e.pointerId);
});
canvas3d.addEventListener('pointermove', (e) => {
  if (e.pointerId !== dragPointerId) return;
  const dx = e.clientX - dragX;
  const dy = e.pointerType === 'touch' ? 0 : e.clientY - dragY;
  dragX = e.clientX;
  dragY = e.clientY;
  tankCamera.orbit(-dx * 0.008, dy * 0.008);
  activePreset = null;
  syncTankUi();
  renderTankNow();
});
const endDrag = (e: PointerEvent): void => {
  if (e.pointerId !== dragPointerId) return;
  dragPointerId = -1;
  if (canvas3d.hasPointerCapture(e.pointerId)) canvas3d.releasePointerCapture(e.pointerId);
};
canvas3d.addEventListener('pointerup', endDrag);
canvas3d.addEventListener('pointercancel', endDrag);
canvas3d.addEventListener('wheel', (e) => {
  // Never hijack normal page scroll unless the user explicitly focused the 3D viewport or holds ctrl/meta (pinch-zoom).
  if (!e.ctrlKey && !e.metaKey && document.activeElement !== canvas3d) return;
  e.preventDefault();
  const deltaPx = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * (canvas3d.clientHeight || 400) : e.deltaY;
  tankCamera.zoom(Math.exp(deltaPx * 0.0012));
  renderTankNow();
}, { passive: false });
canvas3d.addEventListener('dblclick', () => {
  tankCamera.setPreset('tilted');
  activePreset = 'tilted';
  syncTankUi();
  renderTankNow();
});
canvas3d.addEventListener('keydown', (e) => {
  let handled = true;
  if (e.key === 'ArrowLeft') { tankCamera.orbit(0.12, 0); activePreset = null; }
  else if (e.key === 'ArrowRight') { tankCamera.orbit(-0.12, 0); activePreset = null; }
  else if (e.key === 'ArrowUp') { tankCamera.orbit(0, 0.08); activePreset = null; }
  else if (e.key === 'ArrowDown') { tankCamera.orbit(0, -0.08); activePreset = null; }
  else if (e.key === '+' || e.key === '=') tankCamera.zoom(0.9);
  else if (e.key === '-' || e.key === '_') tankCamera.zoom(1.1);
  else if (e.key === '0') { tankCamera.setPreset('tilted'); activePreset = 'tilted'; }
  else handled = false;
  if (handled) { e.preventDefault(); syncTankUi(); renderTankNow(); }
});
for (const btn of tankPresetBtns) {
  btn.addEventListener('click', () => {
    const preset = btn.dataset.preset as TankPreset;
    tankCamera.setPreset(preset);
    activePreset = preset;
    syncTankUi();
    renderTankNow();
  });
}
tankProjBtn.addEventListener('click', () => {
  tankCamera.setProjection(tankCamera.projection === 'ortho' ? 'perspective' : 'ortho');
  activePreset = null;
  syncTankUi();
  renderTankNow();
});
tankZoomInBtn.addEventListener('click', () => { tankCamera.zoom(0.85); renderTankNow(); });
tankZoomOutBtn.addEventListener('click', () => { tankCamera.zoom(1.18); renderTankNow(); });
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => { renderTankNow(); }).observe(canvas3d);
}
window.addEventListener('resize', () => { renderTankNow(); });
// A settings link opened in this tab: take its settings (replaceState in saveHash does not fire this).
// A plain fragment (the skip link's #main) is navigation, not settings: only a hash that names a setting is read.
window.addEventListener('hashchange', () => {
  if (!location.hash.includes('=')) return;
  loadHash();
  applyStartLook(value('start') as SoftRoamStart);
  showSays();
  showDials();
  reset();
});
el('dials-reset').addEventListener('click', () => { Object.assign(dials, dialDefaults(value('start') as SoftRoamStart)); changed(); });
el('dials-link').addEventListener('click', () => {
  // Refused settings make no world, and the address may hold them (a link typed or opened by hand): hand out no link to a refusal.
  if (checkDials(switches(), dials) !== null) { set('dials-note', 'these settings are refused, so there is no link to copy: move a dial back first'); return; }
  saveHash();
  navigator.clipboard?.writeText(location.href).then(() => set('dials-note', 'link copied'), () => set('dials-note', 'copy the address bar'));
});
// A visitor who asks for less motion gets a world that waits for Play.
if (matchMedia('(prefers-reduced-motion: reduce)').matches) pacer.toggle();
el<HTMLButtonElement>('step').disabled = pacer.playing;

if (import.meta.env.DEV) {
  const link = document.createElement('a');
  link.href = '/softroam/steering.html';
  link.textContent = 'Watch the steering experiment';
  document.querySelector('.found-more')?.append(' ', link);
  const split = document.createElement('a');
  split.href = '/softroam/split.html';
  split.textContent = 'Watch where bodies break';
  document.querySelector('.intro .caption')?.append(' ', split);
}

loadHash();
applyStartLook(value('start') as SoftRoamStart);
showSays();
buildDials();
showDials();
reset();
requestAnimationFrame(loop);
