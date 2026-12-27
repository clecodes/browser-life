// Check the sealed archive, pedigrees, exposure counts and paired decisions without running the simulator.
import { strict as assert } from 'node:assert';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const dir = 'runs/softroam/refills-confirm/', base = 'experiments/softroam/steering-refills-confirm';
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const lock = read(dir + 'freeze.json'), seal = sha(dir + 'freeze.json');
for (const [file, hash] of Object.entries(lock.files)) assert.equal(sha(file), hash, file);
function data(key) {
  const name = dir + key + '.json';
  assert.deepEqual(read(name + '.stamp'), [seal, sha(name)]);
  return read(name);
}
const { freeze, gaps, totals, rows } = data('results');
assert.equal(seal, freeze);
assert.deepEqual(gaps, [60, 0, -60]);
assert.deepEqual(lock.entries, read(base + '-draw.json'));
assert.deepEqual(lock.entries, rows.map((r) => [r.seed, r.offset]));
assert.equal(rows.length, 16);
assert.equal(new Set(rows.map((r) => r.seed)).size, 16);
const records = [];
for (const [i, r] of rows.entries()) {
  const { seed, offset, cohort, passed } = r;
  const arms = [];
  for (const [j, gap] of gaps.entries()) {
    const t = data(i + '-' + gap), s = r.arms[j], last = t.samples.at(-1).live;
    assert.equal(seed, t.seed);
    assert.equal(gap, t.gap);
    assert.equal(t.digest, s.digest);
    assert.equal(t.residual, 0);
    assert.equal(t.initial, r.arms[0].initial);
    assert.equal(t.sites.length * 1000, t.delivered + t.prepaid);
    assert.equal(last.length, s.total);
    assert.equal(t.births.length - 1 - t.deaths.length, last.length);
    if (gap) assert.equal(t.portions.reduce((a, b) => a + b.units, 0), t.delivered);
    const parents = t.births.map((b) => b.parent);
    const survivors = new Map();
    for (const id of last) {
      for (let p = id; p; p = parents[p]) {
        assert(parents[p] < p);
        survivors.set(p, 1 + (survivors.get(p) || 0));
      }
    }
    // Work backwards from final divisions. Check each triple of openings against the two
    // closed/open time boundaries using the number of preceding refill opportunities.
    const onPatch = new Map(t.local.map((e) => [e.child, e]));
    const lines = [];
    for (const end of t.local) {
      const y = onPatch.get(end.id), x = y && onPatch.get(y.id);
      if (!x || end.site !== y.site || end.site !== x.site) continue;
      const start = t.sites[x.site].step;
      const phase = (step) => Math.min(4, Math.floor((step - start - 1) / 60));
      if (
        start + 320 > 96000 || end.step > start + 320 ||
        !(phase(x.step) < phase(y.step) && phase(y.step) < phase(end.step))
      ) continue;
      assert([x, y, end].every((e) => e.amount > 0 && e.id === parents[e.child] && t.births[e.child].step === e.step));
      lines.push([end.site, x.id, y.id, end.id, end.child, survivors.get(end.child) || 0]);
    }
    assert.deepEqual(lines, s.chains.lines.map((l) => [l.site, ...l.ids, l.living]));
    assert.equal(new Set(lines.map((l) => l[0])).size, s.chains.sites);
    assert.equal(s.chains.opens, t.sites.filter((v) => v.radius === 1 && v.step <= 95680).length);
    assert.equal(passed.retained[j], s.both.retained > 0);
    assert(s.both.retained <= s.both.end && s.both.end <= s.memory.end && s.memory.end <= s.total);
    if (!gap || gap < 0) assert.equal(t.patchRefill?.scatter, gap < 0 ? true : undefined);
    arms.push({
      gap,
      digest: t.digest,
      births: s.births,
      total: s.total,
      funded: s.funded,
      prepaid: s.prepaid,
      delivered: s.delivered,
      openings: s.chains.opens,
      four: s.chains.sites,
      first: s.chains.lines[0] ?? null,
      dualChains: lines.length ? s.chains.lines.filter((l) => l.both).length : 0,
      livingChains: s.chains.lines.filter((l) => l.both && l.living).length,
      retained: s.both.retained,
      memory: s.memory.retained,
      origin: s.both.origin,
      transfers: s.both.depth,
    });
    if (gap !== 60) continue;
    const d = data(i + '-daughters'), first = new Map(), birthSteps = new Map();
    for (const e of t.local.slice().reverse()) {
      const start = t.sites[e.site].step;
      if (start <= 95440 && e.step <= start + 240) first.set(e.site, e.child);
    }
    for (const b of t.births) {
      if (!birthSteps.has(b.parent)) birthSteps.set(b.parent, []);
      birthSteps.get(b.parent).push(b.step);
    }
    for (const c of d.cases) {
      assert.equal(first.get(c.site), c.child);
      first.delete(c.site);
      assert.equal(c.original, (birthSteps.get(c.child) || []).filter((s) => s > c.step && s <= c.step + 320).length);
    }
    assert.equal(first.size, 0);
    for (
      const [key, subset] of [['all', d.cases], ['memory', d.cases.filter((c) => c.ability)], [
        'neither',
        d.cases.filter((c) => !c.ability),
      ]]
    ) {
      const result = cohort[key];
      assert.equal(subset.length, result.total);
      for (const [a, b, side] of [['original', 'away', 'left'], ['away', 'original', 'right']]) {
        assert.equal(subset.filter((c) => c[a] > 0).length, result[side]);
        assert.equal(subset.filter((c) => c[a] > 0 && !c[b]).length, result[side + 'Only']);
      }
    }
    assert.equal(passed.daughter, last.length > 0 && cohort.all.leftOnly > cohort.all.rightOnly);
    assert.equal(passed.four, last.length > 0 && lines.length > 0);
  }
  const races = data(i + '-races');
  assert.deepEqual(races, r.trials);
  for (const [k, race] of races.entries()) {
    const margins = race.arms.map(({ test: a, neutral: b }, j) => {
      for (const v of [a, b]) {
        assert.equal(v.residual, 0);
        assert.equal(v.seed, seed);
        assert.equal(v.offset, offset);
        assert.equal(v.steps, 4000);
      }
      assert.equal(passed.selection[k].wins[j], a.count / a.total > .1 && a.count / a.total > b.count / b.total);
      return a.count / a.total - b.count / b.total;
    });
    // The scorer uses exact cross-products. Avoid relying on floating point equality for ties.
    if (Math.abs(margins[0] - Math.max(...margins.slice(1))) > 1e-12) {
      assert.equal(passed.selection[k].better, margins[0] > Math.max(...margins.slice(1)));
    }
  }
  records.push({ seed, offset, cohort, arms, passed });
}
for (const key of ['daughter', 'four', 'fourBoth', 'fourBothLiving', 'spread']) {
  assert.equal(
    totals[key],
    records.filter((r) => r.passed[key]).length,
  );
}
for (const [k, a] of totals.selection.entries()) {
  assert.equal(a.better, records.filter((r) => r.passed.selection[k].better).length);
  assert.deepEqual(a.wins, gaps.map((_, j) => records.filter((r) => r.passed.selection[k].wins[j]).length));
}
// As in the development contest, both the competition tank and its matched control
// must have living swimmers. A complete takeover of a living tank can still win.
const selection = totals.selection.map(({ name, full, wins, better }, i) => ({
  name,
  full,
  portable: wins.map((n) => n >= 12),
  specific: wins[0] >= 12 && better >= 12,
  takeovers: gaps.map((_, j) =>
    rows.filter((r) => {
      const a = r.trials[i].arms[j].test;
      return a.total > 0 && a.count === a.total;
    }).length
  ),
}));
const compact = { freeze, gaps, totals, selection, records };
if (process.argv[2] === 'export') writeFileSync(base + '-results.json', JSON.stringify(compact, null, 2) + '\n');
else assert.deepEqual(compact, read(base + '-results.json'));
console.log('Verified the sealed inputs, 48 histories, 16 paired daughter cohorts and 384 contest histories.');
