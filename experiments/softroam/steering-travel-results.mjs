/** Reconcile archived development histories, selected scenes and controls. No simulation. */
import { strict as assert } from 'node:assert';
import { readFileSync, writeFileSync } from 'node:fs';
const read = (name) => JSON.parse(readFileSync('runs/softroam/travel/' + name + '.json', 'utf8'));
const panel = read('panel');
assert.equal(panel.length, 14);
const unique = new Set();
for (const row of panel) {
  const { d, seed } = row, name = 's' + seed + '-' + (d < 0 ? 'mixed' : 'line') + Math.abs(d);
  assert([1, 2].includes(seed) && Math.abs(d) <= 3 && Number.isInteger(d));
  unique.add(name);
  const t = read(name), { sequences, ...data } = read(name + '-score');
  assert.deepEqual(data, row);
  assert.equal(t.digest, row.digest);
  assert.equal(row.residual, 0);
  assert.equal(t.funded * 1000, t.delivered + t.prepaid);
  const clean = sequences.filter((s) => s.a.fresh && s.b.fresh);
  assert.equal(clean.length, row.verified);
  assert.equal(clean.filter((s) => s.ability).length, row.active);
  assert.equal(clean.filter((s) => s.ability && s.living).length, row.survive);
  assert.equal(clean.filter((s) => s.ability === 2).length, row.dual);
  for (const { a, b } of clean) {
    assert.equal(a.child, b.id);
    for (const e of [a, b]) {
      assert.equal(t.births[e.child].parent, e.id);
      assert.equal(t.births[e.child].step, e.step);
      const p = t.drops[e.drop];
      assert(e.step > p.step && e.step <= p.step + 60);
    }
    assert.equal(t.drops[a.drop].born, t.drops[b.drop].born);
    assert.equal(t.drops[a.drop].part + 1, t.drops[b.drop].part);
    assert(b.arrived);
  }
}
assert.equal(unique.size, 14);
const family = read('family'), reverted = read('reverted'), checks = [14729, 11632].map((id) => read('check-' + id));
const close = read('close'), { readings, resets } = read('readings');
assert.equal(reverted.residual, 0);
for (const c of [family, ...checks]) {
  for (const clip of c.clips) {
    const shots = read('clip-' + (clip.start ?? clip.at));
    assert.deepEqual(shots.intact, shots.repair);
    for (const [mode, arm] of Object.entries(shots)) {
      assert.equal(arm.digest, (clip.outcome ?? clip.outcomes)[mode].digest);
    }
  }
}
for (const c of checks) {
  assert.equal(c.residual, 0);
  assert.equal(c.loss.residual, 0);
  assert.deepEqual(c.innovator.with(c.mutation.index, c.previous[c.mutation.index]), c.previous);
}
assert.deepEqual(close.intact, close.repair);
assert.equal(readings.find((r) => r.food.some(Boolean)).dt, 44);
assert(readings.slice(45, 72).every((r) => !r.food.some(Boolean) && r.a));
assert.equal(resets.filter((t) => t.dt >= 49 && t.dt <= 71 && !t.births).length, 23);
const contests = ['1-1-3616', '1--2-14729', '2--3-11632'].map((tag) => {
  const { origin, records, outcomes } = read('contest-' + tag);
  for (const { spacing, scores } of outcomes) {
    for (const { environment, natural, fixed } of scores) {
      const block = records.filter((r) => r.spacing === spacing && r.environment === environment);
      assert.equal(block.length, 10);
      assert.equal(new Set(block.map((x) => x.offset)).size, 10);
      for (const [key, n] of [['natural', natural], ['fixed', fixed]]) {
        let wins = 0;
        for (const r of block) {
          assert.equal(r.origin, origin);
          const { test: a, neutral: b } = r[key];
          assert.equal(a.residual, 0);
          assert.equal(b.residual, 0);
          if (a.count / a.total > Math.max(.1, b.count / b.total)) wins++;
        }
        assert.equal(wins, n);
      }
    }
  }
  return { origin, outcomes };
});
const clips = Object.fromEntries(
  Object.entries(close).map(([key, v]) => [key, { births: v.births, digest: v.digest }]),
);
const result = { panel, checks, family, reverted, clips, resets, contests };
const file = 'experiments/softroam/steering-travel-results.json';
if (process.argv[2] === 'export') writeFileSync(file, JSON.stringify(result, null, 2) + '\n');
else assert.deepEqual(result, JSON.parse(readFileSync(file, 'utf8')));
console.log('Reconciled 14 tanks, interventions, repairs and all 100 paired placements.');
