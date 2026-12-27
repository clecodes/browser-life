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
import { amounts, type ChainPast, type ChainRow, type ChainsFrame, chainWords, formColour, type FormsCard, formName, partsOf, recipeWords } from './forms-view.ts';
import { BODIES_WORLD, BROOK_WORLD, CHOKE_WORLD, COPY_WORLD, DENSE_WORLD, FORMS2_WORLD, FORMS_WORLD, INNER_WORLD, GUT_WORLD, MIXED_WORLD, SKIN_WORLD, STIR_WORLD, SWIFT_WORLD, TIDE_WORLD } from './inner.ts';
import { CHANGE_IDS, checkDials, defFor, dialDefaults, dialFor, dialMoved, dialOptions, fixDial, linkSwitches, SOFT_DIALS, startDials, startNote, startPick, SWITCH_IDS, type DialValues, type SoftSwitches } from './dials.ts';
import { softTimeWords as timeWords, type SoftPaint, type SoftRoamFrame, type SoftRoamFromWorker, type SoftRoamStart, type SoftRoamToWorker } from './view.ts';
import { splitWords, type InnerCard, type InnerFrame, type InnerPick } from './inner-view.ts';
import { TankCamera, type TankPreset, type TankSnapshot } from './tank-math.ts';
import { SoftRoamTankRenderer } from './tank-gl.ts';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const set = (id: string, text: string) => { el(id).textContent = text; };
const fmt = (x: number) => Math.round(x).toLocaleString('en-US');
const value = (id: string) => el<HTMLSelectElement | HTMLInputElement>(id).value;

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
const DISHES: Readonly<Record<string, URL>> = { grown: new URL('./dishes/compound.bin', import.meta.url), bodies: new URL('./dishes/bodies.bin', import.meta.url), mixed: new URL('./dishes/mixed.bin', import.meta.url), copy: new URL('./dishes/copy.bin', import.meta.url), brook: new URL('./dishes/brook.bin', import.meta.url), choke: new URL('./dishes/choke.bin', import.meta.url) };
/** The chains counted while those of them that are worlds of forms grew. */
const PASTS: Readonly<Record<string, URL>> = { brook: new URL('./dishes/brook.json', import.meta.url), choke: new URL('./dishes/choke.json', import.meta.url) };
/** What a dangerous dish sets beside the calm one (inner.ts), by the first word of the "Begin with" choice; null for the calm ones. No dial has these. */
function danger(): Partial<SoftRoamConfig> | null {
  const kind = value('from').split('-')[0];
  const world = kind === 'tide' ? TIDE_WORLD : kind === 'choke' ? CHOKE_WORLD : kind === 'brook' ? BROOK_WORLD : kind === 'skin' ? SKIN_WORLD : kind === 'swift' ? SWIFT_WORLD : kind === 'dense' ? DENSE_WORLD : kind === 'gut' ? GUT_WORLD : kind === 'flow' ? STIR_WORLD : kind === 'forms' ? FORMS_WORLD : kind === 'forms2' ? FORMS2_WORLD : kind === 'copy' ? COPY_WORLD : kind === 'mixed' ? MIXED_WORLD : kind === 'bodies' ? BODIES_WORLD : null;
  return world && Object.fromEntries(Object.entries(world).filter(([k, v]) => (INNER_WORLD as Record<string, unknown>)[k] !== v));
}
/** The dials a dish holds to its own value. */
const HELD = ['planMut', 'day'] as const;
function held(id: string): number | undefined {
  if (value('start') !== 'inner' || !HELD.some((k) => k === id)) return undefined;
  return danger()?.[id as (typeof HELD)[number]];
}
interface Grown { kept: Uint8Array; past?: ChainPast }
const dishes = new Map<string, Promise<Grown>>();
function grownDish(name: string): Promise<Grown> {
  const had = dishes.get(name);
  if (had) return had;
  // Without its past a dish still runs, and the curves begin where it was kept; the next time it is asked for again.
  const past = name in PASTS ? fetch(PASTS[name], { signal: AbortSignal.timeout(10_000) }).then((r) => (r.ok ? (r.json() as Promise<ChainPast>) : undefined)).then((p) => (p && Array.isArray(p.cells) && p.chains && Object.values(p.chains).every((v) => Array.isArray(v) && v.length === p.cells.length) ? p : undefined)).catch(() => undefined) : undefined;
  const got = fetch(DISHES[name]).then(async (r) => {
    if (!r.ok || !r.body) throw new Error('the grown dish could not be loaded: choose to begin with the first cells, or try again');
    return { kept: new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), past: await past };
  });
  dishes.set(name, got);
  got.then((g) => { if (past && !g.past) dishes.delete(name); }, () => dishes.delete(name));
  return got;
}
/** What the world on screen is (its frames say so): one of cells inside cells, by jobs or by forms of matter, or neither. */
type Sort = 'plain' | 'jobs' | 'forms';
let innerNow = false;
let sortNow: Sort = 'plain';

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
    const d = dialFor(plain, sw.start, danger() !== null, danger()?.forms !== undefined);
    const row = el(`dial-${d.id}`);
    const [range, num] = row.querySelectorAll('input');
    const fixed = held(d.id);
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
  if (rules) opts.overrides = { ...rules, ...opts.overrides, ...Object.fromEntries(HELD.filter((k) => rules[k] !== undefined).map((k) => [k, rules[k]])) };
  // Nothing of the world before stays on show while the new one is made.
  el('cell-body').hidden = true;
  el('chains-list').replaceChildren();
  el('chains-list').dataset.names = '';
  chainsShown = '';
  set('chains-says', '');
  set('chains-ways', '');
  const ask = { type: 'reset', gen: mine, opts, scale: inner ? INNER_SCALE : SCALE, paint: paintChoice() } as const;
  // The controls of the world asked for, before its first frame: a dish that is slow to load, or fails, can still be left for the first cells.
  showSort(!inner ? 'plain' : rules?.forms !== undefined ? 'forms' : 'jobs');
  if (!inner || !(dish in DISHES)) { post(ask); return; }
  grownDish(dish).then((grown) => { if (mine === gen) post({ ...ask, ...grown }); }, (e: unknown) => {
    if (mine !== gen) return;
    fail(e instanceof Error ? e.message : String(e));
  });
}

/** Show what belongs to the world on screen: a cells-inside-cells world has its own key, readout and cell card, and no kinds, looks or levels. */
function showSort(sort: Sort): void {
  if (sort === sortNow) return;
  const inner = sort !== 'plain';
  sortNow = sort;
  innerNow = inner;
  for (const e of document.querySelectorAll<HTMLElement>('[data-only]')) e.hidden = e.dataset.only === 'inner' ? !inner : e.dataset.only !== sort;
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
/** What a cell does, in a few words: its split of work, or in a world of forms what it takes up and lets out. */
let topNow = 6;
const does = (c: { split: number[]; way: [number, number] | null }): string => (c.way ? `${formName(c.way[0], topNow)} to ${formName(c.way[1], topNow)}` : splitWords(c.split));

function showLiving(c: FormsCard): void {
  set('cell-took', c.took === null ? 'It has not lived through a whole count of 1,000 steps yet.' : `Took up ${amounts(c.took, c.top)}.`);
  set('cell-out', c.out === null ? '' : `Let out ${amounts(c.out, c.top)}.`);
  const s = c.supplier;
  const sits = s && { in: 'the cell it is in', on: 'a cell inside it', by: 'a cell in the same host', to: 'a cell it is joined to', gr: 'a cell somewhere around, by way of the ground' }[s.seat];
  set('cell-from', s ? `Of the cells that live by letting out ${formName(c.from, c.top)}, cell ${fmt(s.cid)}, ${sits}, gave it most. That one lives on ${formName(s.way[0], c.top)}.${c.chain ? ` It is the last of a chain: ${chainWords(c.chain, c.top)}.` : ''}` : c.took !== null && c.from === c.top ? 'It lived on light.' : '');
  set('cell-steps', `${recipeWords(c.steps, c.swim, c.top)}.${c.other ? ` A second recipe, for daughters its growth plan marks: ${recipeWords(c.other, 0, c.top)}.` : ''}`);
}

let chainsShown = '';
/** The strip under the dish: a line for each chain that ever held a twentieth of the cells, in the order they came. */
function showChains(f: ChainsFrame): void {
  if (topNow !== f.top || el('k-forms-says').textContent === '') {
    topNow = f.top;
    const lie = Array.from({ length: f.top - 1 }, (_, i) => f.top - 1 - i);
    el('k-light').querySelector('span')!.textContent = 'Light.';
    set('k-forms-says', lie.length === 1 ? `${formName(1, f.top)}: what a cell leaves that lived on light, and another can still live on.` : `Forms of matter, from the one with most left in it to the one with least: ${lie.map((k) => formName(k, f.top)).join(', ')}. A dead cell lies as flesh.`);
    el('k-forms').style.background = `linear-gradient(90deg, ${lie.map((k, i) => `${rgb(formColour(k, f.top))} ${(100 * i) / lie.length}% ${(100 * (i + 1)) / lie.length}%`).join(', ')})`;
  }
  const holding = f.rows.filter((r) => r.under === null).length;
  // With two grades nobody can live on what a taker lets out, so there is no third cell and no chain.
  set('chains-says', f.top === 2 ? 'Three cells in a row cannot come about in this dish: there is only one form to live on besides light. The counts below say how many live on it.' : f.wait > 0 ? `Counting: a chain is named once it has held for 10,000 steps, so none can be before ${fmt(f.wait)} steps from now.` : f.ever === 0 ? 'No chain of three cells or more has held a twentieth of all cells yet.' : `${many(holding, 'chain')} of three cells or more ${holding === 1 ? 'holds' : 'hold'} a twentieth of all cells or more now; ${fmt(f.ever)} did at some time. ${f.live ? 'Click one to follow a cell in it.' : 'Who is in them is known once this dish has run for 1,000 steps here.'}`);
  set('chains-ways', f.ways.length === 0 ? '' : `Cells by what they live on: ${f.ways.filter(([k]) => k !== '').slice(0, 8).map(([k, n]) => { const [a, b] = k.split('>').map(Number); return `${fmt(n)} ${formName(a, f.top)} to ${formName(b, f.top)}`; }).join(', ')}.`);
  const key = `${gen} ${f.to} ${f.rows.length}`;
  if (key === chainsShown) return;
  chainsShown = key;
  const list = el('chains-list');
  // The buttons stay while the same chains are shown, so a click or the focus is not lost.
  const names = f.rows.map((r) => r.name).join('|');
  if (list.dataset.names !== names) {
    list.dataset.names = names;
    list.replaceChildren(...f.rows.map((r) => chainLine(r, f.top)));
  }
  f.rows.forEach((r, i) => { drawChain(list.children[i] as HTMLElement, r, f); list.children[i].querySelector('button')!.disabled = !f.live; });
}
function chainLine(r: ChainRow, top: number): HTMLElement {
  const li = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.chain = r.name;
  const words = document.createElement('span');
  const beads = document.createElement('span');
  beads.className = 'beads';
  const { ways } = partsOf(r.name);
  for (const [a, b] of ways) { const dot = document.createElement('i'); dot.style.background = `radial-gradient(circle, ${rgb(formColour(b, top))} 42%, ${rgb(formColour(a, top))} 48%)`; beads.append(dot); }
  words.append(beads, chainWords(r.name, top));
  button.append(words, document.createElement('output'), document.createElement('canvas'));
  li.append(button);
  return li;
}
function drawChain(li: HTMLElement, r: ChainRow, f: ChainsFrame): void {
  li.firstElementChild!.classList.toggle('faded', r.under !== null);
  li.querySelector('output')!.textContent = `${(100 * r.share).toFixed(0)}% · ${r.under === null ? `first held at step ${fmt(r.first)}` : `first held at step ${fmt(r.first)}, stopped at ${fmt(r.under)}`}`;
  const canvas = li.querySelector('canvas')!;
  const W = 720, H = 30;
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d')!;
  const { ways } = partsOf(r.name);
  const [cr, cg, cb] = formColour(ways[ways.length - 1][0], f.top);
  // All lines share one scale, so their heights can be compared.
  const most = Math.max(0.2, ...f.rows.flatMap((x) => x.curve));
  const x = (i: number): number => (r.curve.length < 2 ? 0 : (i * W) / (r.curve.length - 1));
  g.fillStyle = `rgb(${cr} ${cg} ${cb} / .85)`;
  g.beginPath();
  g.moveTo(0, H);
  r.curve.forEach((v, i) => g.lineTo(x(i), H - 1 - (v / most) * (H - 3)));
  g.lineTo(W, H);
  g.fill();
  g.fillStyle = 'rgb(255 255 255 / .35)';
  g.fillRect(0, H - 1 - (0.05 / most) * (H - 3), W, 1);
}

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
  if (c.forms) showLiving(c.forms);
  [...el('cell-split').children].forEach((bar, k) => { (bar as HTMLElement).style.flex = String(c.split[k]); });
  set('cell-split-says', `${splitWords(c.split)} (of 16). Main job: ${c.main < 0 ? 'mixed (two tie for most)' : JOBS[c.main]}.`);
  c.traits.forEach((v, k) => set(`cell-t${k}`, String(v)));
  const h = c.host;
  set('cell-where', (h ? `Inside cell ${fmt(h.cid)} (${does(h)}), ${h.born ? 'born there' : 'swallowed'} at step ${fmt(h.since)}. ${h.passes === 0 ? 'The cell around it has not divided since.' : `Its line has stayed inside through ${many(h.passes, 'division')} of the cell around it.`}` : c.guests.length > 0 ? `Not inside another, holding ${many(c.guests.length, 'cell')}, listed below: click one to follow it.` : 'Not inside another, holding none.') + (c.joined > 1 ? ` It is one of ${fmt(c.joined)} cells joined in a body.` : '') + (c.other && !c.forms ? ` It also carries a second split, ${splitWords(c.other)}, that some of its daughters may work by.` : ''));
  // The buttons are rebuilt only when what they show changes, so a click or the focus is not lost between frames.
  const rows = [...(h ? [{ ...h, label: `the cell around it, ${fmt(h.cid)}` }] : []), ...c.guests.map((g) => ({ ...g, label: `${does(g)}, ${g.born ? 'born in here' : 'swallowed'}` }))];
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
    bar.title = `Cell ${fmt(m.cid)}, born ${m.inside ? 'inside another cell' : 'free'} at step ${fmt(m.born)}: ${c.forms ? recipeWords([[m.split[0], m.split[1], m.split[2]]], 0, c.forms.top) : splitWords(m.split)}`;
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
  showSort(!f.inner ? 'plain' : f.inner.chains ? 'forms' : 'jobs');
  if (f.inner) showCell(f.inner);
  if (f.inner?.chains) showChains(f.inner.chains);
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
  if (!f.inner) set('l-food', 'Food');
  if (f.inner) {
    const i = f.inner.census;
    set('l-food', f.inner.chains ? 'Matter outside cells' : 'Food');
    set('r-food', f.inner.chains ? `${fmt(c.food)} on the ground, ${fmt(c.reservoir)} spent and waiting for light` : `${fmt(c.food)} on the ground, ${fmt(c.reservoir)} in the store that pays for new patches and for light`);
    set('r-inner', `${fmt(i.hosts)} of ${fmt(i.outer)} cells hold others, ${fmt(i.guests)} in all; ${fmt(i.inherited)} hold a line passed down through five or more divisions${f.inner.chains ? '' : `, ${fmt(i.twoKinds)} hold two such lines with different main jobs`}`);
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
el('chains-list').addEventListener('click', (e) => {
  const button = (e.target as HTMLElement).closest('button');
  if (button?.dataset.chain) pick({ at: 'chain', name: button.dataset.chain });
});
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

loadHash();
applyStartLook(value('start') as SoftRoamStart);
showSays();
buildDials();
showDials();
reset();
requestAnimationFrame(loop);
