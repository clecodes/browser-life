/** Extract exact, local views from the replay. World positions are unwrapped around the last food tile. */
import { argv } from 'node:process';
import { SOFT_U, softRoamCos, softRoamSin, type SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { type Cue, history, horizon, out, read, replay, samples, save, tileOf } from './steering-two-meals.ts';
import { copy, type Encounter, find, type Mode, swim } from './steering-two-meals-encounters.ts';

export function lens(w: SoftRoamWorld, e: Cue, c: number) {
  const x = e.tile % w.size, y = Math.floor(e.tile / w.size), span = w.size * SOFT_U;
  const relative = (a: number, t: number) => (((a - t * SOFT_U + span / 2) & (span - 1)) - span / 2) / SOFT_U - .5;
  const cells: number[][] = [], food: number[][] = [];
  for (let k = 0; k < w.cap; k++) {
    if (w.alive[k]) {
      const u = relative(w.x[k], x), v = relative(w.y[k], y);
      if (Math.abs(u) < 10 && Math.abs(v) < 9) cells.push([w.cid[k], u, v]);
    }
  }
  for (let j = -9; j <= 9; j++) {
    for (let i = -10; i <= 10; i++) {
      const f = w.food[((y + j + w.size) % w.size) * w.size + ((x + i + w.size) % w.size)];
      if (f) food.push([i, j, f]);
    }
  }
  const alive = w.alive[c] && w.cid[c] === e.id;
  const feelers = alive
    ? samples(w, c).map((k, i) => {
      const h = w.heading[c] + (i ? 128 : -128);
      return [
        relative(w.x[c] + Math.trunc(softRoamCos(h) / 8), x),
        relative(w.y[c] + Math.trunc(softRoamSin(h) / 8), y),
        w.food[k],
      ];
    })
    : [];
  const death = w.events.deaths.find((d) => d.cid === e.id);
  const at = death ? (death.y >>> 10) * w.size + (death.x >>> 10) : alive ? tileOf(w, c) : -1;
  const ate = w.step <= e.step ? 0 : death ? death.ate : alive ? w.ateFromGround(c) : 0;
  const children = w.events.births.filter((_, i) => w.events.birthParents[i] === e.id).map((k) => w.cid[k]);
  return {
    step: w.step,
    cells,
    food,
    feelers,
    children,
    ate,
    bite: at === e.tile ? ate : 0,
    signal: alive ? [w.sigA[c], w.sigB[c]] : [],
    turn: alive ? w.pulseFlex[c] : 0,
    store: alive ? w.store[c] : 0,
  };
}
type Frame = ReturnType<typeof lens>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
function extract(selected: Encounter[]) {
  const h = history(), { n, r } = h;
  const start = (e: Encounter) => Math.max(r.births[e.id].step, e.start - 8);
  const pre = selected.map(() => [] as Frame[]), clips = new Map<string, unknown>();
  const gardens = selected.map(() => ({} as Record<string, Frame[]>));
  const due = new Map<number, number>();
  replay(h, (w) => {
    if (due.has(w.step) && due.get(w.step) !== w.digest()) throw Error('history diverged');
    selected.forEach((e, i) => {
      if (w.step < start(e) || w.step > e.step) return;
      const c = find(w, e.id);
      if (w.step < e.step) {
        pre[i].push(lens(w, e, c));
        if (w.step === e.start && (w.sigA[c] || w.sigB[c])) throw Error('nonempty start');
        // Put the actual recovered networks in the very same cell, with both signals at zero.
        if (e.id === 14879 && w.step === e.start) {
          for (const donor of [17, 11121, 12293, 14879, 14985, 15058]) {
            const v = copy(w), frames = pre[i].slice();
            v.setPulse(c, n[donor]);
            while (v.step < e.step + horizon) {
              v.stepOnce();
              v.checkInvariants();
              frames.push(lens(v, e, c));
            }
            if (v.census().residual !== 0 || donor === e.id && v.digest() !== e.kept.digest) {
              throw Error('invalid transplant');
            }
            gardens[i][donor] = frames;
          }
        }
        return;
      }
      const original = w.digest();
      const path = (mode: Mode) => {
        const frames: Frame[] = [];
        const outcome = swim(copy(w), c, e, mode, (s) => frames.push(lens(s, e, c)));
        if (mode !== 'restore' && mode !== 'spare' && !same(outcome, e[mode])) throw Error('wrong outcome');
        if (
          frames.reduce((a, f) => a + f.bite, 0) !== outcome.focal ||
          frames.slice(1).flatMap((f) => f.children).length !== outcome.births
        ) throw Error('bad frame');
        return { frames, outcome };
      };
      const tracks = {
        kept: path('kept'),
        output: path('output'),
        reset: path('reset'),
        brief: path('brief'),
        spare: path('spare'),
        restore: path('restore'),
      };
      if (!same(tracks.kept, tracks.restore) || w.digest() !== original || pre[i].length !== e.step - start(e)) {
        throw Error('restoration failed');
      }
      due.set(w.step + horizon, tracks.kept.outcome.digest);
      let parent = e.id;
      const ancestry = [];
      while (parent) {
        ancestry.unshift(parent);
        parent = r.births[parent].parent;
      }
      if (!ancestry.includes(12293)) throw Error('wrong pedigree');
      const { id, step, route, signal, origin, tile, side } = e;
      if (gardens[i][id] && !same(gardens[i][id], [...pre[i], ...tracks.kept.frames])) {
        throw Error('self transplant mismatch');
      }
      const clip = {
        id,
        step,
        route,
        signal,
        origin,
        tile,
        side,
        first: e.first,
        start: e.start,
        ancestry,
        weights: n[id],
        pre: pre[i],
        tracks,
        garden: gardens[i],
      };
      clips.set(out + '/clip-' + id + '-' + step, clip);
    });
  });
  if (clips.size !== selected.length) throw Error('incomplete replay');
  // Publish only after checking every recorded birth, death and the source endpoint.
  for (const [file, clip] of clips) save(file, clip);
}
if (import.meta.main) {
  const cases: Encounter[] = read(out + '/encounters');
  const keys = argv.slice(2);
  if (!keys.length) throw Error('provide id-step keys');
  extract(keys.map((key) => {
    const e = cases.find((t) => t.id + '-' + t.step === key);
    if (!e) throw Error('unknown ' + key);
    return e;
  }));
}
