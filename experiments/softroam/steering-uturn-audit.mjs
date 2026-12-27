/** Recompute the decisions from the sealed files without importing the simulator. */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { strict as assert } from 'node:assert';
const dir = 'runs/softroam/uturn/', base = 'experiments/softroam/steering-uturn';
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const hash = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const lock = read(dir + 'freeze.json'), seal = hash(dir + 'freeze.json');
for (const [file, h] of Object.entries(lock.files)) assert.equal(hash(file), h, file);
function data(key) {
  const path = dir + key + '.json';
  assert.deepEqual(read(path + '.stamp'), [seal, hash(path)]);
  return read(path);
}
const panel = data('results');
assert.equal(panel.freeze, seal);
assert.equal(panel.rows.length, 16);
assert.deepEqual(lock.entries, read(base + '-draw.json'));
assert.equal(new Set(lock.entries.map((e) => e[0])).size, 16);
const prior = read('experiments/softroam/steering-travel-results.json').checks.find((c) => c.root === 14729);
const rule = { interval: 60, drift: 2, reorder: true };
function checkContest(r, i, n, old) {
  assert.deepEqual([r.seed, r.offset], lock.entries[i % 16]);
  assert.deepEqual([r.a, r.b, r.rule], [n, old, rule]);
  for (const { test, neutral, won } of [r.natural, r.fixed]) {
    for (const c of [test, neutral]) {
      assert.deepEqual([c.seed, c.offset, c.steps, c.residual], [r.seed, r.offset, 4000, 0]);
      assert(c.count >= 0 && c.count <= c.total);
    }
    const share = test.count / test.total;
    assert.equal(won, share > 0.1 && share > neutral.count / neutral.total);
  }
  assert.equal(r.won, r.natural.won && r.fixed.won);
}
for (const [i, s] of panel.rows.entries()) {
  const r = data(i + '-tests'), t = data(i + '-tank');
  assert.deepEqual([s.seed, s.offset], lock.entries[i]);
  assert.equal(s.seed, t.seed);
  assert.deepEqual(t.patchRefill, rule);
  assert.deepEqual([t.d, t.steps, t.residual, t.initial, t.digest], [-2, 96000, 0, s.info.initial, s.info.digest]);
  assert.equal(t.funded * 1000, t.prepaid + t.delivered);
  assert.equal(t.births.length - t.deaths.length - 1, s.info.total);
  assert.deepEqual(s.info, r.info);
  const n = Array(40).fill(0);
  n[1] = n[12] = 63;
  n[20] = 64;
  const nets = [n], alive = Array(t.births.length).fill(0);
  for (const [j, m] of t.births.entries()) {
    if (j) {
      assert(m.parent < j);
      const old = nets[m.parent];
      nets[j] = m.index < 0 ? old : old.with(m.index, m.value);
    }
  }
  for (const j of t.samples.at(-1).live) alive[j]++;
  for (let j = alive.length - 1; j > 0; j--) alive[t.births[j].parent] += alive[j];
  assert.equal(alive[0], r.info.total);
  assert.equal(s.turns, r.hits.length);
  assert.equal(new Set(r.hits.map((q) => q.id)).size, r.hits.length);
  assert.deepEqual(r.hits, [...r.hits].sort((a, b) => a.finish - b.finish || a.id - b.id));
  for (const h of r.hits) {
    assert(
      h.start + 170 <= t.steps && h.finish <= h.start + 60 && h.turn >= 384 && h.start < h.quarter &&
        h.quarter <= h.finish,
    );
    assert(h.root < h.id && r.gains.includes(h.root));
    for (let j = h.id; j !== h.root; j = t.births[j].parent) assert(j > h.root && t.births[j].index === -1);
  }
  assert.deepEqual(r.tests.map((x) => x.h), r.hits.filter((h, j) => j < 12 || h.paired));
  const outcomes = r.tests.map((v, k) => {
    const { h, intact, undo, clear, fixed, fixedUndo } = v;
    assert.deepEqual(v.repair, intact);
    assert.deepEqual(t.births[h.root], v.m);
    assert.deepEqual(nets[h.id], v.n);
    assert.deepEqual(nets[v.m.parent], v.old);
    assert.equal(intact.path[h.finish - h.start - 1][3], h.turn);
    for (const a of [intact, undo, clear, fixed, fixedUndo]) {
      assert.equal(a.max, Math.max(0, ...a.path.map((p) => p[3])));
      assert.equal(a.path.length, Math.min(60, (a.dead || 171) - 1));
    }
    assert(intact.blankMax >= 256);
    if (h.paired) {
      assert(intact.births.includes(h.child));
      const a = t.meals.find((m) => m.child === h.id), b = t.meals.find((m) => m.child === h.child);
      assert(a.fresh && b.fresh && b.arrived && b.id === h.id && b.step >= h.finish && a.step < h.start);
      assert.equal(t.drops[a.drop].born, t.drops[b.drop].born);
      assert.equal(t.drops[a.drop].part + 1, t.drops[b.drop].part);
    }
    for (const a of [intact, undo, clear, fixed, fixedUndo]) {
      assert.equal(a.blankMax, Math.max(0, ...a.path.slice(0, a.sight || 60).map((p) => p[3])));
    }
    const lostBlank = clear.path.length === 60 && clear.blankMax < 256;
    assert.equal(lostBlank, v.lostBlank);
    const genetic = undo.path.length === 60 && undo.max < 384;
    const causal = genetic && clear.path.length === 60 && clear.max < 384;
    const born = [intact, undo, clear, fixed, fixedUndo].map((a) => a.births.length);
    const benefit = genetic && fixed.max >= 384 && fixed.blankMax >= 256 && fixedUndo.path.length === 60 &&
      fixedUndo.max < 384 && born[0] > 0 && !born[1] && born[3] > 0 && !born[4];
    const survivors = intact.births.reduce((count, j) => count + alive[j], 0);
    assert.deepEqual([genetic, causal, benefit, survivors], [v.genetic, v.causal, v.benefit, v.survivors]);
    assert.deepEqual(born, s.tests[k].births);
    return { genetic, paired: h.paired, lostBlank, causal, benefit, survivors, n: v.n, old: v.old };
  });
  checkContest(r.known, i, prior.innovator, prior.previous);
  const first = outcomes.find((q) => q.genetic);
  if (first) checkContest(r.novel, i + 1, first.n, first.old);
  else assert.equal(r.novel, null);
  assert.deepEqual([s.known, s.novel], [r.known, r.novel]);
  const live = s.info.total > 0;
  assert.deepEqual(s.passed, {
    gain: live && r.gains.length > 0,
    exact: live && r.exact.length > 0,
    turn: live && s.turns > 0,
    paired: live && r.hits.some((q) => q.paired),
    genetic: live && outcomes.some((q) => q.genetic),
    causal: live && outcomes.some((q) => q.causal),
    blank: live && outcomes.some((q) => q.genetic && q.lostBlank),
    pairedBenefit: live && outcomes.some((q) => q.benefit && q.paired),
    division: live && outcomes.some((q) => q.benefit),
    living: live && outcomes.some((q) => q.benefit && q.survivors > 0),
    retained: s.info.memory.retained > 0,
    both: s.info.both.retained > 0,
    known: s.known.won,
    novel: live && !!s.novel?.won,
  });
}
for (const [key, count] of Object.entries(panel.totals)) {
  assert.equal(panel.rows.filter((s) => s.passed[key]).length, count);
}
if (process.argv[2] === 'export') {
  writeFileSync(base + '-results.json', JSON.stringify(panel, null, 2) + '\n');
  writeFileSync(base + '-freeze.json', JSON.stringify(lock, null, 2) + '\n');
}
assert.deepEqual(panel, read(base + '-results.json'));
assert.deepEqual(lock, read(base + '-freeze.json'));
console.log('Reconciled all 16 histories, paired interventions and contests.', panel.totals);
