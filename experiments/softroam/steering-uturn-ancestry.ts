/** Rebuild all networks from parent edits and walk backward from each survivor, independently of the forward scorer. */
import { strict as assert } from 'node:assert';
import { panel, report, tank } from './steering-uturn.ts';
import { carried } from './steering-memory.ts';
import { steeringFounder } from '../../apps/lab/src/softroam/steering.ts';
const cache = new Map<string, number>();
function ability(n: number[]) {
  const k = n.filter((_, i) => i % 10 < 5 || i % 10 === 7).join();
  if (!cache.has(k)) {
    const a = carried(n);
    const both = a && carried(n.slice().fill(0, 0, 10)) && carried(n.slice().fill(0, 10, 20));
    cache.set(k, both ? 2 : a ? 1 : 0);
  }
  return cache.get(k)!;
}
for (const [i, [seed]] of panel().entries()) {
  const t = tank(i),
    r = report(i),
    nets = [steeringFounder(true)],
    modes = [0],
    gains: number[] = [],
    exact: number[] = [];
  assert.equal(seed, t.seed);
  for (let id = 1; id < t.births.length; id++) {
    const { index, parent, value } = t.births[id], n = nets[parent];
    assert(parent < id);
    nets.push(index < 0 ? n : n.with(index, value));
    modes.push(ability(nets[id]));
    if (!modes[parent] && modes[id]) {
      gains.push(id);
      if ((index === 1 || index === 12) && value === 79 && n[index] === 63) exact.push(id);
    }
  }
  assert.deepEqual(gains, r.gains);
  assert.deepEqual(exact, r.exact);
  for (const mode of [1, 2]) {
    const ends = t.samples.at(-1)!.live.filter((id) => modes[id] >= mode);
    const target = mode === 1 ? r.info.memory : r.info.both;
    assert.equal(ends.length, target.end);
    let kept = 0;
    for (const last of ends) {
      const windows = new Set<number>();
      for (let id = last; id && modes[id] >= mode; id = t.births[id].parent) {
        const step = t.births[id].step;
        if (step <= 60000) break;
        windows.add(Math.ceil((step - 60000) / 12000));
      }
      if (windows.size === 3) kept++;
    }
    assert.equal(kept, target.retained);
  }
}
console.log('Rechecked all gains and three-window inheritance from final pedigrees.');
