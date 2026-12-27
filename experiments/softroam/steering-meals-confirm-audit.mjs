// Recount the archived evidence without calling the simulation or its scoring functions.
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const dir = 'runs/softroam/meals-confirm/';
const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const result = read(dir + 'results.json');
const freeze = read(dir + 'freeze.json');
assert.equal(sha(dir + 'freeze.json'), result.freeze);
assert.deepEqual(read(dir + 'results.json.stamp'), [result.freeze, sha(dir + 'results.json')]);
for (const [path, hash] of Object.entries(freeze.files)) assert.equal(sha(path), hash);
assert.equal(result.protocol, sha('experiments/softroam/TWO-MEALS-CONFIRM.md'));
assert.equal(result.draw, sha('experiments/softroam/steering-meals-confirm-draw.json'));
assert.deepEqual(freeze.panel, result.rows.map((r) => [r.seed, r.offset]));
assert.equal(new Set(result.rows.map((r) => r.seed)).size, 16);
function data(path) {
  const name = dir + path + '.json';
  assert.deepEqual(read(name + '.stamp'), [result.freeze, sha(name)]);
  return read(name);
}
const timely = (v) => v.firstBite > 0 && v.firstBite <= 36 && (!v.seenAgain || v.firstBite <= v.seenAgain);
const controls = (e) => [e.output, e.reset, e.brief];
const fed = (e) => timely(e.kept) && controls(e).every((v) => !v.focal);
const divided = (e) => fed(e) && e.kept.firstBirth > e.kept.firstBite && controls(e).every((v) => !v.births);
function sameRoute(donor) {
  const v = donor.result;
  const pass = v.valid && timely(v);
  assert.equal(v.pass, pass);
  if (v.route) assert.equal(v.route.repair, v.digest);
  const supported = pass && !!v.route?.signal && v.route.masked === 0 && v.route.misses;
  assert.equal(v.dependent, supported);
  return supported;
}
function recount(row, kind) {
  const base = row.seed + '-' + kind, t = data(base), pairs = data(base + '-checks'), saved = row[kind];
  assert.equal(t.seed, row.seed);
  assert.equal(t.kind, kind);
  assert.equal(t.steps, kind === 'evolved' ? 96000 : 12000);
  assert.equal(t.residual, 0);
  assert.equal(t.births.length - 1 - t.deaths.length, t.total);
  assert.equal(t.total, saved.total);
  assert.equal(t.digest, saved.digest);
  assert.equal(sha(dir + base + '.json'), saved.historyHash);
  assert.equal(sha(dir + base + '-checks.json'), saved.checksHash);
  const first = new Map();
  for (const e of t.events) {
    assert.ok(e.start < e.step && e.step + 36 <= t.steps && e.signal);
    const list = first.get(e.id) ?? [];
    assert.ok(!list.some((v) => v.route === e.route));
    list.push(e);
    first.set(e.id, list);
  }
  const eligible = [...first.values()].filter(([a, b]) => b && a.tile !== b.tile && b.start - a.step > 36);
  const natural = eligible.filter((g) => g.every((e) => timely(e.kept))).sort(([a, b], [c, d]) =>
    b.step - d.step || a.id - c.id
  );
  assert.equal(saved.opportunities, eligible.length);
  assert.equal(saved.natural, natural.length);
  assert.equal(pairs.length, natural.length);
  const counts = { fed: [], full: [], inherited: [] };
  let dependentDaughters = 0, changedFounderCues = 0;
  for (const [i, g] of pairs.entries()) {
    assert.equal(g.length, 2);
    for (const [j, e] of g.entries()) {
      for (const [k, v] of Object.entries(natural[i][j])) assert.deepEqual(e[k], v);
      assert.equal(e.repair, e.kept.digest);
    }
    const id = g[0].id;
    if (!g.every(fed)) continue;
    counts.fed.push(id);
    if (!g.every(divided)) continue;
    counts.full.push(id);
    const children = g.map((e) => e.child);
    for (const e of g) {
      assert.equal(t.births[e.child].parent, id);
      assert.equal(t.births[e.child].step, e.step + e.kept.firstBirth);
      assert.deepEqual(e.donors.map((x) => x.id), [0, id, ...children]);
      assert.equal(e.donors[1].result.digest, e.kept.digest);
    }
    if (g.some((e) => !e.donors[0].result.valid)) changedFounderCues++;
    if (g.every((e) => e.donors[0].result.pass) || !g.every((e) => sameRoute(e.donors[1]))) continue;
    const inherited = [2, 3].filter((k) => g.every((e) => sameRoute(e.donors[k])));
    dependentDaughters += inherited.length;
    if (inherited.length) counts.inherited.push(id);
  }
  for (const [key, list] of Object.entries(counts)) assert.deepEqual(saved[key], list);
  return {
    opportunities: eligible.length,
    natural: natural.length,
    fed: counts.fed.length,
    full: counts.full.length,
    inherited: counts.inherited.length,
    dependentDaughters,
    changedFounderCues,
  };
}
const audit = {};
for (const kind of ['evolved', 'supplied']) {
  const rows = result.rows.map((r) => recount(r, kind));
  const totals = {};
  assert.equal(result.totals[kind].extinct, result.rows.filter((r) => !r[kind].total).length);
  for (const k of Object.keys(rows[0])) {
    totals[k] = rows.reduce((n, r) => n + r[k], 0);
    if (k in result.totals[kind]) {
      assert.equal(
        result.totals[kind][k],
        rows.filter((r, i) => r[k] && result.rows[i][kind].total).length,
      );
    }
  }
  audit[kind] = totals;
}
for (const r of result.rows) {
  assert.deepEqual(data(r.seed + '-races'), r.contests);
  for (const [i, arm] of r.contests.entries()) {
    assert.equal(arm.flat, !!i);
    for (const name of ['direct', 'feedback', 'delay']) {
      const { test, neutral } = arm[name];
      for (const t of [test, neutral]) {
        assert.equal(t.seed, r.seed);
        assert.equal(t.offset, r.offset);
        assert.equal(t.residual, 0);
        assert.equal(t.steps, 4000);
      }
      const win = test.total > 0 && neutral.total > 0 &&
        test.count / test.total > Math.max(.1, neutral.count / neutral.total);
      assert.equal(win, r.races[i][name]);
    }
  }
}
for (const [i, arm] of result.totals.races.entries()) {
  for (const name of ['direct', 'feedback', 'delay']) {
    assert.equal(
      arm[name],
      result.rows.filter((r) => r.races[i][name]).length,
    );
  }
}
// Separate sensitivity analysis. Keep the prospective result above unchanged.
if (process.argv.includes('--onset')) {
  let pairs = 0, early = 0, active = 0;
  const worlds = [], excluded = [];
  for (const { seed, evolved } of result.rows) {
    const row = read(dir + 'onset-' + seed + '.json');
    assert.equal(row.seed, seed);
    const events = data(seed + '-evolved').events.filter((e) => evolved.fed.includes(e.id));
    assert.equal(row.evidence.length, events.length);
    const ids = new Set(evolved.fed);
    // The audit records contact starts. The original observations are sorted by contact loss.
    const byRoute = new Map(row.evidence.map((v) => [2 * v.id + v.route, v]));
    assert.equal(byRoute.size, events.length);
    for (const e of events) {
      const v = byRoute.get(2 * e.id + e.route);
      assert.deepEqual([e.id, e.step, e.route], [v.id, v.step, v.route]);
      if (v.earlier) early++;
      if (v.masked !== 0) active++;
      if (v.earlier || v.masked !== 0) ids.delete(e.id);
    }
    pairs += ids.size;
    if (ids.size) worlds.push(seed);
    else if (evolved.fed.length) excluded.push(seed);
    for (const id of evolved.inherited) assert.ok(ids.has(id));
  }
  audit.onset = { pairs, worlds, excluded, early, active };
}
console.log(JSON.stringify(audit, null, 2));
