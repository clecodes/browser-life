/** Temporary knockouts during mutation-free competitions. No animal evolves with a mask.
 * Only output weight 32 differs. All sensory reads, feedback writes and thrust terms are left in place. */
import { argv } from 'node:process';
import { PULSE_W } from '../../apps/lab/src/softroam/kernel.ts';
import { steeringWorld } from '../../apps/lab/src/softroam/steering.ts';
import { participants, trials, wins } from './steering-two-meals-contest.ts';
import { out, read, samples, save } from './steering-two-meals.ts';

type Source = ReturnType<typeof participants>[number];
export type Suppress = 'never' | 'always' | 'contact' | 'empty';
export function ablate({ normal, cut }: Source, i: number, when: Suppress, steps = 4000) {
  if (!Number.isInteger(i) || i < 0 || i >= 20 || normal.with(32, 0).join() !== cut.join()) {
    throw Error('wrong contest');
  }
  const seed = 1 + Math.floor(i / 10), offset = i % 10;
  const w = steeringWorld(seed, 48, 0, false, false, 2000, 'short', 1);
  if (w.cfg.pulseMut !== 0) throw Error('require fixed inheritance');
  const founders = Array.from(w.alive.keys()).filter((c) => w.alive[c]).sort((a, b) => w.cid[a] - w.cid[b]);
  const rare = new Set<number>();
  founders.forEach((c, j) => {
    if (j % 10 === offset) rare.add(w.cid[c]);
    w.setPulse(c, rare.has(w.cid[c]) ? normal : cut);
  });
  if (founders.length !== 30 || rare.size !== 3) throw Error('bad founders');
  w.checkInvariants();
  const idx = (c: number) => PULSE_W * c + 32;
  const muted: number[] = [];
  let silenced = 0;
  for (let j = 0; j < steps; j++) {
    muted.length = 0;
    for (let c = 0; c < w.cap; c++) {
      if (!w.alive[c] || !w.pulseW[idx(c)]) continue;
      const [a, b] = samples(w, c);
      const contact = !!w.food[a] || !!w.food[b];
      if (when === 'always' || (contact ? when === 'contact' : when === 'empty')) {
        if (w.sigB[c]) silenced++;
        w.pulseW[idx(c)] = 0;
        muted.push(c);
      }
    }
    w.stepOnce();
    // Repair only the original genotype after a read. A newborn may reuse a dead parent's slot.
    for (const c of muted) if (w.alive[c] && rare.has(w.cid[c])) w.pulseW[idx(c)] = normal[32];
    w.events.births.forEach((c, k) => {
      if (rare.has(w.events.birthParents[k])) {
        rare.add(w.cid[c]);
        w.pulseW[idx(c)] = normal[32];
      }
    });
    if (j % 128 === 0) w.checkInvariants();
  }
  w.checkInvariants();
  let count = 0;
  for (let c = 0; c < w.cap; c++) {
    if (w.alive[c]) {
      const tagged = rare.has(w.cid[c]);
      if ((tagged ? normal : cut).some((v, k) => v !== w.pulseW[c * PULSE_W + k])) throw Error('changed genome');
      if (tagged) count++;
      // The always-off control has the same physical history as the all-cut tank. Compare
      // its digest with the inactive copy of the weight removed after the final step.
      if (when === 'always') w.pulseW[idx(c)] = 0;
    }
  }
  const residual = w.census().residual;
  if (residual !== 0) throw Error('matter');
  return { seed, offset, steps, count, total: w.bodyCount, digest: w.digest(), residual, silenced };
}
function measure(i: number) {
  const original: ReturnType<typeof trials> = read(out + '/race-' + i);
  return participants().map((pair, j) => {
    const { direct, id, flat } = original[j];
    if (pair.id !== id || pair.flat !== flat) throw Error('mismatched originals');
    if (i % 10 === 0) {
      for (const mode of ['always', 'never'] as const) {
        const control = mode === 'always' ? direct.neutral : direct.test;
        const t = ablate(pair, i, mode);
        if (t.digest !== control.digest || t.count !== control.count || t.total !== control.total) {
          throw Error('mask control mismatch');
        }
      }
    }
    return { id, flat, noContact: ablate(pair, i, 'contact'), noEmpty: ablate(pair, i, 'empty') };
  });
}
export function timingSummary() {
  const saved = Array.from({ length: 20 }, (_, i) => ({
    rows: read(out + '/timing-' + i) as ReturnType<typeof measure>,
    original: read(out + '/race-' + i) as ReturnType<typeof trials>,
  }));
  return participants().map(({ id, flat }, k) => {
    function score(key: 'noContact' | 'noEmpty') {
      const tally = [0, 0], shares: number[] = [];
      let below = 0, same = 0, above = 0;
      saved.forEach(({ rows, original }, i) => {
        const arm = rows[k], test = arm[key], earlier = original[k], { neutral, test: unmasked } = earlier.direct;
        if (
          [arm, earlier].some((r) => r.id !== id || r.flat !== flat) || test.seed !== 1 + Math.floor(i / 10) ||
          test.offset !== i % 10 || test.residual !== 0 ||
          test.steps !== 4000 || test.count < 0 || test.total < test.count || neutral.seed !== test.seed ||
          neutral.offset !== test.offset
        ) throw Error('bad timing pair');
        if (wins({ test, neutral })) tally[test.seed - 1]++;
        const share = test.count / (test.total || 1), ref = unmasked.count / (unmasked.total || 1);
        shares.push(share);
        if (share < ref) below++;
        else if (share > ref) above++;
        else same++;
      });
      shares.sort((a, b) => a - b);
      return { tally, median: (shares[9] + shares[10]) / 2, below, same, above };
    }
    return { id, flat, withoutContact: score('noContact'), withoutEmpty: score('noEmpty') };
  });
}
if (import.meta.main) {
  const job = argv[2];
  if (job === 'summary') {
    const s = timingSummary();
    console.log(JSON.stringify(s));
    save(out + '/timing', s);
  } else {
    save(out + '/timing-' + job, measure(+job));
    console.log('placement', job);
  }
}
