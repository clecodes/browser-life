/**
 * The local /longshot/ page. It runs the host twice in the browser: once plainly, to learn which line survives, then
 * again from the same seed with the camera on that line. Then it plays the shot back, and shuffles its stills for the
 * visitor to put in order.
 */
import {
  FILM_FPS, FirstPass, Replay, chainFaults, defaultLongshotConfig, framesPerLink, lineReadout, pickSurvivor, planFrames, sideLines,
  walkBack, type Frame, type FramePlan, type LineReadout, type Link, type LongshotConfig,
} from './kernel.ts';
import { FILM_H, FILM_W, drawFrame, drawPair, drawTank, filmScale } from './draw.ts';
import { hash4 } from '../parts/kernel.ts';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const set = (id: string, text: string) => { el(id).textContent = text; };
const canvas = el<HTMLCanvasElement>('view');
const g = canvas.getContext('2d')!;
canvas.width = FILM_W;
canvas.height = FILM_H;

type Phase = 'first' | 'second' | 'play' | 'end';
let cfg: LongshotConfig;
let one: FirstPass;
let two: Replay | null = null;
let chain: Link[] = [];
let plan: FramePlan[] = [];
let frames: Frame[] = [];
let readout: LineReadout | null = null;
let scale = 1;
let at = 0;
let phase: Phase = 'first';
let playing = true;
let lastFrame = 0;
let stills: HTMLCanvasElement[] = [];
let order: number[] = [];
let held = -1;

function restart(): void {
  set('error', '');
  set('line', '');
  el('game').hidden = true;
  el('again').hidden = true;
  el('stills').replaceChildren();
  set('score', '');
  try {
    const seed = Math.max(1, Math.floor(Number(el<HTMLInputElement>('seed').value) || 1));
    const steps = Math.max(1000, Math.min(200000, Math.floor(Number(el<HTMLInputElement>('steps').value) || 45000)));
    cfg = { ...defaultLongshotConfig(seed), steps, control: el<HTMLInputElement>('control').checked };
    one = new FirstPass(cfg);
    two = null; chain = []; plan = []; frames = []; readout = null; at = 0; stills = []; order = []; held = -1;
    phase = 'first';
    set('phase', 'First pass: the whole world, to learn which line is still alive at the end');
  } catch (error) {
    fail(error);
  }
}

function fail(error: unknown): void {
  playing = false;
  set('play', 'Play');
  set('error', error instanceof Error ? error.message : String(error));
}

/** The first pass is over: pick the line, check it, and start the second pass. */
function beginSecond(): void {
  one.close();
  const end = one.world.step;
  const survivor = pickSurvivor(one.world);
  if (!survivor) { phase = 'end'; set('phase', 'The world is empty at the end. There is no line to follow.'); return; }
  chain = walkBack(one.ledger, survivor.id, end);
  const faults = chainFaults(chain, one.ledger, end);
  if (faults.length) throw new Error(`The chain is broken: ${faults.join('; ')}`);
  plan = planFrames(chain, framesPerLink(chain.length, cfg));
  two = new Replay(cfg, chain, one.prints);
  phase = 'second';
  set('phase', 'Second pass: the same seed again, keeping only what is around one line');
}

/** The second pass is over: check it against the first, make the stills, and start the film. */
function beginFilm(): void {
  two!.close(one.world.step);
  readout = lineReadout(two!.looks, sideLines(one.ledger, chain, one.world.step));
  scale = filmScale(two!.wide, two!.tall);
  const sheet = document.createElement('canvas');
  sheet.width = FILM_W; sheet.height = FILM_H;
  const per = plan.length / chain.length;
  stills = readout.stillLinks.map((link) => {
    drawFrame(sheet.getContext('2d')!, frames[link * per + per - 1]!, 0, 0, FILM_W, FILM_H, scale);
    const c = document.createElement('canvas');
    c.width = 320; c.height = 180;
    c.getContext('2d')!.drawImage(sheet, 0, 0, 320, 180);
    return c;
  });
  at = 0;
  phase = 'play';
  set('phase', 'The shot: one line, founder to last body, every body for the same time');
}

function endFilm(): void {
  const r = readout!;
  drawPair(g, r.founder.outline, r.descendant.outline, FILM_W, FILM_H);
  phase = 'end';
  el('again').hidden = false;
  set('phase', 'The founder (left) beside the last body on its line (right)');
  set('line', `Bodies on the line: ${r.links}. Programs that differ from the mother's: ${r.programChanges}. `
    + `Same look as the mother at the end of the turn: ${r.sameAsMother} of ${r.compared}. `
    + `Daughters of the line that were not followed: ${r.sideLines}, of whom ${r.sideLinesEnded} left nobody alive at the end. `
    + `The second pass matched the first at ${two!.matched} of ${one.prints.size} checkpoints, and the host's matter was exact at every step of both.`);
  if (order.length === 0) {
    // Shuffle the stills by a fixed rule of the seed, so the same run gives the same puzzle.
    order = stills.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = hash4(cfg.seed, i, cfg.steps, 77) % (i + 1); [order[i], order[j]] = [order[j]!, order[i]!]; }
    if (order.length > 1 && order.every((v, i) => v === i)) order.reverse();
    showStills(false);
  }
  el('game').hidden = false;
}

function showStills(reveal: boolean): void {
  el('stills').replaceChildren(...order.map((k, slot) => {
    const b = document.createElement('button');
    b.className = slot === held ? 'still held' : 'still';
    b.append(stills[k]!);
    if (reveal) { const tag = document.createElement('span'); tag.textContent = String(k + 1); b.append(tag); }
    b.addEventListener('click', () => {
      if (held === -1) held = slot;
      else { [order[held], order[slot]] = [order[slot]!, order[held]!]; held = -1; }
      set('score', '');
      showStills(false);
    });
    return b;
  }));
}

el('check').addEventListener('click', () => {
  const n = order.length;
  let agree = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (order[i]! < order[j]!) agree++;
  const pairs = (n * (n - 1)) / 2;
  const best = Math.max(agree, pairs - agree);
  set('score', `${best} of ${pairs} pairs are the right way round${agree < pairs - agree ? ' (read right to left)' : ''}. With eight stills a blind guess gets about 17 of 28. The numbers show the true order.`);
  showStills(true);
});

function tick(now: number): void {
  if (playing) {
    try {
      if (phase === 'first') {
        const stop = performance.now() + 14;
        while (one.world.step < cfg.steps && performance.now() < stop) for (let k = 0; k < 20 && one.world.step < cfg.steps; k++) one.stepOnce();
        drawTank(g, one.world, FILM_W, FILM_H);
        set('step', one.world.step.toLocaleString('en-US'));
        set('where', `${one.world.bodies.length} bodies`);
        if (one.world.step >= cfg.steps) beginSecond();
      } else if (phase === 'second' && two) {
        const stop = performance.now() + 14;
        while (frames.length < plan.length && performance.now() < stop) frames.push(two.capture(plan[frames.length]!));
        drawTank(g, two.world, FILM_W, FILM_H);
        set('step', two.world.step.toLocaleString('en-US'));
        set('where', `${two.world.bodies.length} bodies`);
        if (frames.length >= plan.length) beginFilm();
      } else if (phase === 'play' && now - lastFrame >= 1000 / FILM_FPS) {
        lastFrame = now;
        const f = frames[at]!;
        drawFrame(g, f, 0, 0, FILM_W, FILM_H, scale);
        set('step', f.step.toLocaleString('en-US'));
        set('where', `body ${f.link + 1} of ${chain.length} on the line`);
        if (++at >= frames.length) endFilm();
      }
    } catch (error) {
      fail(error);
    }
  }
  requestAnimationFrame(tick);
}

el('play').addEventListener('click', () => { playing = !playing; set('play', playing ? 'Pause' : 'Play'); });
el('restart').addEventListener('click', restart);
el('again').addEventListener('click', () => { if (frames.length) { at = 0; phase = 'play'; playing = true; set('play', 'Pause'); set('phase', 'The shot: one line, founder to last body, every body for the same time'); } });
for (const id of ['seed', 'steps', 'control']) el(id).addEventListener('change', restart);

restart();
requestAnimationFrame(tick);
