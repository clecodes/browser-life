/** Reproduce the two seen histories with and without weight effects.
 * node experiments/softroam/split.ts
 * Follow each side of a below-average break by cid. A kept daughter stays in the
 * group, even if she later detaches. A daughter born free never enters it.
 */
import { splitWorld } from '../../apps/lab/src/softroam/split.ts';

function side() {
  return { ids: new Set<number>(), births: 0, splits: [] as number[] };
}

for (const seed of [1, 2]) for (const equal of [false, true]) {
  const w = splitWorld(seed, equal);
  const events: { step: number; mode: number; weight: number; limit: number; extension: number;
    sizes: number[]; sides: ReturnType<typeof side>[] }[] = [];
  let breaks = 0, pairs = 0;
  while (w.step < 10_000) {
    w.stepOnce();
    if (w.step % 100 === 0) w.checkInvariants();
    for (const cut of w.events.breaks) {
      breaks++;
      const { mother, daughter, weight, limit, extension, left, right } = cut;
      if (left < 2 || right < 2) continue;
      pairs++;
      for (const e of events) for (const group of e.sides) {
        if (e.step < w.step && group.ids.has(w.cid[daughter])) group.splits.push(w.step);
      }
      if (limit >= w.cfg.bondStretch!) continue;
      const sides = [side(), side()];
      for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.bornStep[c] < w.step) {
        if (w.body[c] === w.body[mother]) sides[0].ids.add(w.cid[c]);
        if (w.body[c] === w.body[daughter]) sides[1].ids.add(w.cid[c]);
      }
      events.push({ step: w.step, mode: w.made[daughter], weight, limit, extension, sizes: [left, right], sides });
    }
    for (const c of w.events.births) {
      const m = w.mother[c];
      if (m < 0) continue;
      for (const e of events) for (const group of e.sides) if (group.ids.has(w.cid[m])) {
        group.ids.add(w.cid[c]);
        group.births++;
      }
    }
  }
  console.log(JSON.stringify({ seed, equal, breaks, pairs, events, digest: w.digest() }, (k, v) => k === 'ids' ? undefined : v));
}
