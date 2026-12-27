/** Descriptive matched replays. Eligibility uses only information available at the instant of the fork. */
import type { SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';

const horizon = 36;
const tileOf = (w: SoftRoamWorld, c: number) => (w.y[c] >>> 10) * w.size + (w.x[c] >>> 10);

function swim(world: SoftRoamWorld, c: number, tile: number, clear: boolean, before: number) {
  const w: SoftRoamWorld = Object.setPrototypeOf(structuredClone(world), Object.getPrototypeOf(world));
  if (w.digest() !== before) throw Error('fork mismatch');
  if (clear) w.sigA[c] = w.sigB[c] = 0;
  const id = w.cid[c], frames = [];
  let bites = 0, births = 0;
  let terminal: { x: number; y: number; food: number } | undefined;
  for (let i = 0; i <= horizon; i++) {
    if (i) w.stepOnce();
    w.checkInvariants();
    if (!w.alive[c] || w.cid[c] !== id) {
      if (frames.length === i) {
        const death = w.events.deaths.find(d => d.cid === id);
        if (!death) throw Error('missing observed death');
        terminal = { x: death.x, y: death.y, food: w.food[tile] };
        if ((death.y >>> 10) * w.size + (death.x >>> 10) === tile) bites += death.ate;
      }
      continue;
    }
    if (i && tileOf(w, c) === tile) bites += w.ateFromGround(c);
    if (i && w.events.birthParents.includes(id)) births++;
    const has = (angle: number) => w.food[w.foodSampleTile(c, w.heading[c] + angle)] > 0;
    frames.push({ x: w.x[c], y: w.y[c], h: w.heading[c], food: w.food[tile],
      sensing: has(-128) || has(128), bites, births });
  }
  return { frames, bites, births, after: w.digest(), terminal };
}

export function encounter(w: SoftRoamWorld, c: number, signedTile: number) {
  const tile = Math.abs(signedTile) - 1;
  const before = w.digest();
  const kept = swim(w, c, tile, false, before);
  const cleared = swim(w, c, tile, true, before);
  if (w.digest() !== before || (!(w.sigA[c] || w.sigB[c]) && kept.after !== cleared.after)) throw Error('bad fork');
  return { step: w.step, id: w.cid[c], tile, left: signedTile < 0, a: w.sigA[c], b: w.sigB[c], before, kept, cleared };
}
export type Encounter = ReturnType<typeof encounter>;

export function observeEncounters() {
  // +/− (tile + 1) records a right/left sighting. Key by serial so reuse of a dead cell's slot cannot count.
  let previous = new Map<number, number>();
  const seen = new Set<number>(), pending = new Map<number, number>();
  const cases: Encounter[] = [];
  const observe = (w: SoftRoamWorld) => {
    const digest = pending.get(w.step);
    if (digest !== undefined) {
      if (w.digest() !== digest) throw Error('control diverged from uninterrupted world');
      pending.delete(w.step);
    }
    if (w.step < 23999 || w.step >= 25000 || cases.length >= 32) return;
    const next = new Map<number, number>(), eligible = [];
    for (let c = 0; c < w.cap; c++) if (w.alive[c] && !seen.has(w.cid[c])) {
      const id = w.cid[c], h = w.heading[c];
      const l = w.foodSampleTile(c, h - 128), r = w.foodSampleTile(c, h + 128);
      if (!!w.food[l] !== !!w.food[r]) next.set(id, w.food[l] ? -(l + 1) : r + 1);
      const last = previous.get(id);
      if (!w.food[l] && !w.food[r] && last && w.food[Math.abs(last) - 1]) eligible.push(c);
    }
    for (const c of eligible.sort((a, b) => w.cid[a] - w.cid[b])) {
      const e = encounter(w, c, previous.get(w.cid[c])!);
      const due = w.step + horizon;
      if (pending.has(due) && pending.get(due) !== e.kept.after) throw Error('inconsistent forks');
      pending.set(due, e.kept.after);
      cases.push(e);
      seen.add(e.id);
      if (cases.length === 32) break;
    }
    previous = next;
  };
  return { observe, finish() {
    if (pending.size) throw Error('unfinished fork');
    return cases;
  } };
}
