// deno test -A --no-lock experiments/softroam/eukaryote-score.test.ts
// No scored trials or score files. Test the counters on known snapshots.
import assert from 'node:assert/strict';
import { armRules, checkedWorld, dependenceProgress, fractions, ledger, phenotype, sideDish, specimen } from './eukaryote-score.ts';
import { HABITATS } from '../../apps/lab/src/softroam/compartments.ts';

const r = HABITATS.inlet;

Deno.test('each intervention starts with the same free population and all stocks balanced', () => {
  for (const arm of ['main', 'digest15', 'swap', 'noInterference', 'room1'] as const) {
    const w = checkedWorld(armRules(r, arm), 1);
    assert.equal(w.compartments!.members.size, 0);
    for (let t = 0; t < 20; t++) {
      w.stepOnce();
      const { cells, residual, cellDeaths } = w.census();
      assert.deepEqual(ledger(w), { cells, residual, cellDeaths });
    }
    w.checkInvariants();
  }
  assert.equal(armRules(r, 'noInterference').interference, 0);
  assert.equal(armRules(r, 'noInterference').freeJobUpkeep, true);
  assert.equal(armRules(r, 'noInterference').machinery, 0);
  assert.equal(armRules(r, 'room1').room, 1);
  assert.equal(armRules(r, 'digest15').fixedDigest, true);
  assert.equal(armRules(r, 'swap').randomPartitionControl, true);
  assert.equal(r.room, 8);
});

Deno.test('count each outer once, require five transmissions and independent lines with unambiguous jobs', () => {
  const w = checkedWorld(r, 2), p = w.compartments!;
  const [h, a, b] = Array.from(w.alive.keys()).filter(c => w.alive[c]);
  p.enter(h, a);
  p.enter(h, b);
  const read = () => phenotype(w, h, [a, b]);
  w.step = 999;
  assert.equal(read().survives, false);
  p.bornInside[a] = 1;
  assert.equal(read().survives, true);
  p.bornInside[a] = 0;
  w.step++;
  assert.equal(read().survives, true);
  p.passed[a] = p.passed[b] = 4;
  assert.equal(read().inherited, false);
  p.passed[a]++;
  p.setRim(a, Array(16).fill(1));
  p.setRim(b, Array(16).fill(2));
  assert.equal(read().inherited, true);
  assert.equal(read().divided, false);
  p.setRim(h, Array(16).fill(0));
  assert.equal(read().divided, true);
  assert.equal(read().two, false);
  p.passed[b]++;
  assert.equal(read().two, true);
  p.setRim(b, [...Array(8).fill(2), ...Array(8).fill(3)]);
  assert.equal(read().two, false);
  p.setRim(b, Array(16).fill(2));
  p.origin[b] = p.origin[a];
  assert.equal(read().two, false);
});

Deno.test('exact percentage and strict descendant thresholds, including empty samples', () => {
  const stats = { outer: 2000, minCells: 200, survives: 101, inherited: 100, divided: 99, two: 50,
    turnovers: 250, residual: 0 };
  assert.deepEqual(fractions(stats), [1, 1.01, 1, 0.99, 0, 0.5]);
  assert.equal(fractions({ ...stats, outer: 0 })[1], 0);
  assert.equal(dependenceProgress(0, 0), 0);
  assert.equal(dependenceProgress(100, 50), 0.99);
  assert.equal(dependenceProgress(100, 49), 1);
  assert.equal(dependenceProgress(100, 75), 0.5);
});

Deno.test('both matched side dishes forbid reassembly and leave the source unchanged', () => {
  const w = checkedWorld(r, 1), p = w.compartments!;
  const [h, g] = Array.from(w.alive.keys()).filter(c => w.alive[c]);
  p.enter(h, g);
  const before = w.digest();
  const sample = specimen(w, h, [g]);
  assert.deepEqual(sample.map(s => s.mode), [w.mode[h], w.mode[g]]);
  for (const intact of [false, true]) {
    const result = sideDish(w, [sample], intact);
    assert.equal(result.newCaptures, 0);
    assert.equal(result.residual, 0);
    assert.equal(before, w.digest());
  }
});
