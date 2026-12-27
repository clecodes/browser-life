/** Recount the functional line and the two selected sites without rerunning evolution. */
import { writeFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { jobs, key, read, score, type Tank, traits } from './steering-refills.ts';
import { tally } from './steering-refills-contest.ts';
const panel = read('summary');
for (const [i, j] of jobs.entries()) {
  const t: Tank = read(key(j)), { pairs, ...r } = score(t);
  assert.deepEqual(r, panel[i]);
  assert.equal(t.residual, 0);
  assert.equal(t.sites.length * 1000, t.delivered + t.prepaid);
  for (const { a, b } of pairs) {
    assert.equal(a.child, b.id);
    assert.equal(t.births[b.child].parent, a.child);
    assert.equal(t.births[a.child].parent, a.id);
    assert.equal(a.site, b.site);
  }
}
const t: Tank = read('s1-local60'), { masks, nets } = traits(t);
const family = read('family');
assert.equal(t.digest, family.digest);
const selected = family.selected;
for (const v of selected) {
  const frames = read('frames-' + v.site);
  for (const [mode, m] of Object.entries(frames) as [string, any][]) {
    assert.deepEqual(v.results[mode], m.result);
    assert.equal(m.frames.length, 321);
    assert.equal(m.result.pulses.length, 5);
  }
  for (const b of v.results.kept.births) {
    assert.equal(t.births[b.child].parent, b.parent);
    assert.equal(t.births[b.child].step, b.step);
  }
}
for (const n of family.networks) assert.deepEqual(n.net, nets[n.id]);
const line = new Set([7979]), retained = new Set([7979]);
for (let id = 7980; id < nets.length; id++) {
  const p = t.births[id].parent;
  if (line.has(p)) line.add(id);
  if (retained.has(p) && masks[id] === 2) retained.add(id);
}
const final = t.samples.at(-1)!.live;
assert.deepEqual(family.kept.final, [
  96000,
  final.filter((i) => line.has(i)).length,
  final.length,
  final.filter((i) => retained.has(i)).length,
]);
assert.equal(family.kept.births, line.size - 1);
assert.equal(family.removed.residual, 0);
const races = ['s1-local60_7979', 'previous'].map((name) => {
  const v = tally(name, 60);
  assert.deepEqual(v, read('race-' + name));
  return { ...v, arms: v.arms.map(({ gap, scores }) => ({ gap, scores })) };
});
const daughters = read('daughters');
for (const seed of [1, 2]) {
  const t: Tank = read('s' + seed + '-local60');
  const rows = [0, 1].flatMap((i) => read('daughters-' + seed + '-' + i).cases);
  const sites = new Map<number, number>();
  for (const e of t.local) {
    const start = t.sites[e.site].step;
    if (start + 560 <= t.steps && e.step <= start + 240 && !sites.has(e.site)) sites.set(e.site, e.child);
  }
  const births = new Uint32Array(t.births.length);
  for (const b of t.births) if (b.parent && b.step <= t.births[b.parent].step + 320) births[b.parent]++;
  for (const e of rows) {
    assert.equal(e.original, births[e.child]);
    assert.equal(sites.get(e.site), e.child);
    sites.delete(e.site);
  }
  assert.equal(sites.size, 0);
  const entries = daughters[seed - 1];
  for (
    const [what, filter] of Object.entries({
      all: () => true,
      neither: (r: any) => !r.ability,
      memory: (r: any) => r.ability,
      family: (r: any) => r.edits,
      linkLocal: (r: any) => r.edits,
      linkAway: (r: any) => r.edits,
    })
  ) {
    const set = rows.filter(filter);
    const a = set.map((e) => what === 'linkAway' ? e.away : e.original);
    const b = set.map((e) => what === 'linkAway' ? e.edits.both : what === 'linkLocal' ? e.edits.cut : e.away);
    assert.deepEqual(entries[what], {
      total: set.length,
      left: a.filter(Boolean).length,
      right: b.filter(Boolean).length,
      leftOnly: a.filter((n, i) => n && !b[i]).length,
      rightOnly: b.filter((n, i) => n && !a[i]).length,
      leftBirths: a.reduce((a, b) => a + b, 0),
      rightBirths: b.reduce((a, b) => a + b, 0),
    });
  }
}
const file = 'experiments/softroam/steering-refills-results.json';
writeFileSync(file, JSON.stringify({ panel, family, daughters, races }) + '\n');
console.log('Verified 14 tanks, selected pedigrees, matched daughters and competitions.');
