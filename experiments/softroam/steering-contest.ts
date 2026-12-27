/**
 * Replay the two family trees in the 30% trials. No mutation. All ten disjoint sets of three founder places
 * get a turn as the rare type. Placements share the same environment and are NOT independent world seeds.
 * deno run -A --no-lock experiments/softroam/steering-contest.ts runs/softroam/turn
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { PULSE_W, softPulseStill, type PatchRefill } from '../../apps/lab/src/softroam/kernel.ts';
import { steeringFounder, steeringWorld, type FoodPattern } from '../../apps/lab/src/softroam/steering.ts';
import type { RecordRun } from './steering.ts';

export function recover(run: RecordRun, cid: number): number[] {
  const net = steeringFounder(run.trace);
  const path = [];
  for (let i = cid; i; i = run.births[i].parent) {
    if (!run.births[i] || run.births[i].parent >= i) throw Error('missing or cyclic parent');
    path.push(run.births[i]);
  }
  for (const { index, value } of path.reverse()) if (index >= 0) net[index] = value;
  return net;
}

export function contest(seed: number, rare: number[], resident: number[], offset: number, steps: number, turn = 48, allowExtinction = false, ground = false, wear = 2000,
  pattern: FoodPattern = 'original', lapse = 0, patchRefill?: PatchRefill, bite?: number) {
  // All thirty networks are replaced below, before the first step.
  const w = steeringWorld(seed, turn, 0, false, ground, wear, pattern, lapse, patchRefill, bite);
  const founders = Array.from(w.alive.keys()).filter(i => w.alive[i]).sort((a, b) => w.cid[a] - w.cid[b]);
  if (founders.length !== 30 || !Number.isInteger(offset) || offset < 0 || offset >= 10) throw Error('invalid allocation');
  const tagged = new Set<number>();
  founders.forEach((c, i) => {
    if (i % 10 === offset) tagged.add(w.cid[c]);
    w.setPulse(c, tagged.has(w.cid[c]) ? rare : resident);
  });
  w.checkInvariants();
  for (let i = 0; i < steps; i++) {
    w.stepOnce();
    w.events.births.forEach((c, j) => {
      if (tagged.has(w.events.birthParents[j])) tagged.add(w.cid[c]);
    });
    if (w.step % 128 === 0) w.checkInvariants();
  }
  w.checkInvariants();
  let count = 0;
  for (let c = 0; c < w.cap; c++) if (w.alive[c]) {
    const carrier = tagged.has(w.cid[c]);
    const expected = carrier ? rare : resident;
    if (expected.some((x, j) => w.pulseW[c * PULSE_W + j] !== x)) throw Error('descent disagrees with weights');
    if (carrier) count++;
  }
  if (!w.bodyCount && !allowExtinction) throw Error('extinction');
  return { seed, offset, steps, count, total: w.bodyCount, digest: w.digest(), residual: w.census().residual };
}

if (import.meta.main) {
  const [dir, only] = argv.slice(2);
  const load = (seed: number): RecordRun => JSON.parse(readFileSync(`${dir}/s${seed}-turn48-m0.3.json`, 'utf8'));
  const a = load(1), b = load(2);
  if (a.digest !== 3149618999 || b.digest !== 2912212495) throw Error('expected the two recorded histories');
  const founder = softPulseStill();
  const left = recover(b, 918), right = recover(a, 593), both = recover(b, 1509);
  const first = recover(a, 469), last = recover(a, 2240);
  const parent = (run: RecordRun, id: number) => recover(run, run.births[id].parent);
  // Reverse the signs of the two samples by exchanging the inputs. Keep every other weight.
  const mirror = both.slice();
  [mirror[33], mirror[34]] = [mirror[34], mirror[33]];
  const pairs = { both_v_founder: [both, founder], both_v_parent: [both, parent(b, 1509)], last_v_parent: [last, parent(a, 2240)],
    both_v_mirror: [both, mirror], left_v_founder: [left, founder], first_v_founder: [first, founder],
    right_v_parent: [right, parent(a, 593)], neutral: [founder, founder], turn_off: [both, founder] };
  if (only && !Object.hasOwn(pairs, only)) throw Error('unknown contest');
  for (const [label, [rare, resident]] of Object.entries(pairs)) {
    if (only && only !== label) continue;
    const results = [];
    for (const seed of [1, 2]) for (let offset = 0; offset < 10; offset++) {
      results.push(contest(seed, rare, resident, offset, 4000, label === 'turn_off' ? 0 : 48));
    }
    console.log(label, results.map(x => Math.round(100 * x.count / x.total)).join(' '));
    writeFileSync(`${dir}/contest-${label}.json`, JSON.stringify({ label, rare, resident, results }));
  }
}
