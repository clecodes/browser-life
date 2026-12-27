/** A matched local camera. Pictures never drive the simulation. Captures every step, including the split. */
import { strict as assert } from 'node:assert';
import { type SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { copy, find } from './steering-two-meals-encounters.ts';
import { snapshot } from './steering-refills-replay.ts';

export type Action = (w: SoftRoamWorld, dt: number) => void;
export function camera(
  start: SoftRoamWorld,
  frame: { x: number; y: number; follow?: boolean; wide?: boolean },
  id: number,
  steps: number,
  edit?: Action,
) {
  const w = copy(start), kin = new Map([[id, 1]]), frames = [], births = [], deaths = [];
  const slot = find(w, id);
  let { x, y } = frame;
  const delta = (d: number) => d - Math.round(d / 64) * 64;
  for (let dt = 0; dt <= steps; dt++) {
    if (dt) {
      w.stepOnce();
      for (const { cid } of w.events.deaths) if (kin.has(cid)) deaths.push({ step: w.step, id: cid });
      for (const [k, c] of w.events.births.entries()) {
        const parent = w.events.birthParents[k], generation = kin.get(parent);
        if (generation === undefined) continue;
        const child = w.cid[c];
        kin.set(child, generation + 1);
        births.push({ step: w.step, parent, child, generation: generation + 1 });
      }
    }
    edit?.(w, dt);
    if (dt % 32 === 0 || dt === steps) w.checkInvariants();
    if (frame.follow && w.cid[slot] === id && w.alive[slot]) {
      // A gently trailing camera on the torus. The origin stays continuous through wraps.
      x += delta(w.x[slot] / 1024 - .5 - x) * .12;
      y += delta(w.y[slot] / 1024 - .5 - y) * .12;
    }
    const a = Math.round(x), b = Math.round(y);
    const shot = frame.wide ? snapshot(w, a & 63, b & 63, kin, 11, 9) : snapshot(w, a & 63, b & 63, kin);
    if (frame.follow) {
      for (const p of [...shot.cells, ...shot.food]) {
        const i = p.length === 4 ? 1 : 0;
        p[i] += a - x;
        p[i + 1] += b - y;
      }
    }
    frames.push({ ...shot, x, y });
  }
  assert.equal(w.census().residual, 0);
  return { frames, births, deaths, digest: w.digest() };
}

// A common fixed view for a short excerpt.
// Frame coordinates are toroidal with continuous camera origins.
export function stationary(a: Footage, b: Footage, id: number, length: number) {
  const pair = [a, b].map((s) => ({
    ...s,
    frames: s.frames.slice(0, length),
    births: s.births.filter((v) => v.step < s.frames[0].step + length),
  }));
  const frames = pair.flatMap((s) => s.frames);
  const points = frames.flatMap((f) => f.cells.filter((c) => c[0] === id).map((c) => [c[1] + f.x, c[2] + f.y]));
  const extent = (i: number) => {
    const v = points.map((p) => p[i]);
    return [Math.min(...v), Math.max(...v)];
  };
  const [left, right] = extent(0), [top, bottom] = extent(1);
  const x = (left + right) / 2, y = (top + bottom) / 2;
  const scale = Math.min(58, Math.floor(620 / (right - left + 2)), Math.floor(488 / (bottom - top + 2)));
  for (const f of frames) {
    for (const c of f.cells) {
      c[1] += f.x - x;
      c[2] += f.y - y;
    }
    for (const p of f.food) {
      p[0] += f.x - x;
      p[1] += f.y - y;
    }
    f.x = x;
    f.y = y;
  }
  return { left: pair[0], right: pair[1], scale };
}
export type Footage = ReturnType<typeof camera>;
export function matched(
  start: SoftRoamWorld,
  frame: { x: number; y: number; follow?: boolean },
  id: number,
  steps: number,
  edit: Action,
) {
  const left = camera(start, frame, id, steps);
  const right = camera(start, frame, id, steps, edit);
  return { id, seed: start.cfg.seed, start: start.step, left, right };
}
