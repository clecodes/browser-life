import { strict as assert } from 'node:assert';
import { type Local, rule, score, type Tank, traits } from './steering-refills.ts';
import { contest } from './steering-contest.ts';
import { wins } from './steering-two-meals-contest.ts';
import { compareDaughters, type daughters } from './steering-refills-daughters.ts';
import source from './steering-refills-results.json' with { type: 'json' };

export const gaps = [60, 0, -60];
export function families(t: Tank, masks: number[]) {
  const live = new Uint32Array(t.births.length);
  for (const i of t.samples.at(-1)!.live) live[i]++;
  for (let i = live.length - 1; i > 0; i--) live[t.births[i].parent] += live[i];
  const opens = t.sites.filter((s) => s.radius === 1 && s.step + 320 <= t.steps).length;
  const onSite = new Map<number, Local>();
  const lines = [];
  for (const c of t.local) {
    const b = onSite.get(c.id), a = b && onSite.get(b.id);
    onSite.set(c.child, c);
    const start = t.sites[c.site].step;
    if (!a || !b || a.site !== c.site || b.site !== c.site || c.step > start + 320 || start + 320 > t.steps) continue;
    const separated = (x: Local, y: Local) =>
      [60, 120, 180, 240].some((d) => x.step <= start + d && start + d < y.step);
    if (!separated(a, b) || !separated(b, c)) continue;
    const ids = [a.id, b.id, c.id, c.child];
    lines.push({
      site: c.site,
      start,
      ids,
      steps: [a.step, b.step, c.step],
      both: ids.every((i) => masks[i] === 2),
      living: live[c.child],
    });
  }
  lines.sort((a, b) => a.steps[2] - b.steps[2] || a.ids[3] - b.ids[3]);
  return { opens, sites: new Set(lines.map((l) => l.site)).size, lines };
}
export function arm(t: Tank) {
  const { pairs, ...counts } = score(t);
  assert.equal(t.residual, 0);
  assert.equal(t.steps, 96000);
  assert.equal(t.delivered + t.prepaid, t.sites.length * 1000);
  assert.deepEqual(t.patchRefill, rule(t.gap));
  assert.equal(t.turn, 48);
  assert.equal(t.pattern, 'short');
  assert.equal(t.lapse, 1);
  assert.equal(t.mutation, .3);
  assert.equal(t.trace, true);
  const { masks } = traits(t);
  assert(masks.slice(0, 31).every((m) => !m));
  return { ...counts, chains: families(t, masks) };
}
export function paired(t: Tank, d: ReturnType<typeof daughters>) {
  const { masks } = traits(t), eligible = new Map<number, Local>();
  for (const e of t.local) {
    const start = t.sites[e.site].step;
    if (e.step <= start + 240 && start + 560 <= t.steps && !eligible.has(e.site)) eligible.set(e.site, e);
  }
  const steps = t.births.map(() => [] as number[]);
  for (const b of t.births) steps[b.parent].push(b.step);
  assert.equal(d.seed, t.seed);
  assert.equal(d.digest, t.digest);
  assert.equal(d.eligible, eligible.size);
  for (const { original, away, ability, edits, ...e } of d.cases) {
    assert.deepEqual(e, eligible.get(e.site));
    eligible.delete(e.site);
    assert.equal(edits, undefined);
    assert.equal(ability, masks[e.child]);
    assert(Number.isInteger(away) && away >= 0);
    assert.equal(original, steps[e.child].filter((s) => s > e.step && s <= e.step + 320).length);
  }
  assert.equal(eligible.size, 0);
  const { all, neither, memory } = compareDaughters(t.seed, d.cases);
  return { all, neither, memory };
}
const clamp = (n: number[]) => n.slice().fill(0, 20, 30).with(20, 64);
export function races(seed: number, offset: number) {
  return source.races.flatMap(({ name, normal, parent, index }) =>
    [false, true].map((full) => {
      const a = full ? clamp(normal) : normal, b = full ? clamp(parent) : parent;
      assert.notEqual(a[index], b[index]);
      assert.deepEqual(a.with(index, b[index]), b);
      const arms = gaps.map((gap) => {
        const play = (n: number[]) => contest(seed, n, b, offset, 4000, 48, true, false, 2000, 'short', 1, rule(gap));
        return { gap, test: play(a), neutral: play(b) };
      });
      return { name, full, arms };
    })
  );
}
type Race = ReturnType<typeof races>[number];
function contestScore(r: Race) {
  const excess = r.arms.map(({ test: t, neutral: n }) => [t.count * n.total - n.count * t.total, t.total * n.total]);
  const [a, b] = excess[0];
  return { wins: r.arms.map(wins), better: b > 0 && excess.slice(1).every(([x, y]) => y > 0 && a * y > b * x) };
}
export function row(
  seed: number,
  offset: number,
  arms: ReturnType<typeof arm>[],
  cohort: ReturnType<typeof paired>,
  trials: Race[],
) {
  assert.deepEqual(arms.map((r) => r.gap), gaps);
  assert(arms.every((t) => t.seed === seed && t.initial === arms[0].initial));
  assert.deepEqual(trials.map((t) => [t.name, t.full]), source.races.flatMap((r) => [[r.name, false], [r.name, true]]));
  for (const t of trials) {
    assert.deepEqual(t.arms.map((a) => a.gap), gaps);
    for (const a of t.arms) {
      for (const c of [a.test, a.neutral]) {
        assert.equal(c.seed, seed);
        assert.equal(c.offset, offset);
        assert.equal(c.residual, 0);
        assert.equal(c.steps, 4000);
      }
    }
  }
  const local = arms[0];
  const viable = local.total > 0;
  const spread = viable &&
    arms.slice(1).every((b) => b.total > 0 && local.both.retained * b.total > b.both.retained * local.total);
  return {
    seed,
    offset,
    arms,
    cohort,
    trials,
    passed: {
      daughter: viable && cohort.all.left > cohort.all.right,
      four: viable && local.chains.sites > 0,
      fourBoth: viable && local.chains.lines.some((l) => l.both),
      fourBothLiving: local.chains.lines.some((l) => l.both && l.living > 0),
      retained: arms.map((a) => a.both.retained > 0),
      spread,
      selection: trials.map(contestScore),
    },
  };
}
export function totals(rows: ReturnType<typeof row>[]) {
  const votes = rows.map((r) => r.passed);
  return {
    daughter: votes.filter((p) => p.daughter).length,
    four: votes.filter((p) => p.four).length,
    fourBoth: votes.filter((p) => p.fourBoth).length,
    fourBothLiving: votes.filter((p) => p.fourBothLiving).length,
    retained: gaps.map((_, i) => votes.filter((p) => p.retained[i]).length),
    spread: votes.filter((p) => p.spread).length,
    selection: rows[0].trials.map(({ name, full }, j) => ({
      name,
      full,
      wins: gaps.map((_, i) => votes.filter((p) => p.selection[j].wins[i]).length),
      better: votes.filter((p) => p.selection[j].better).length,
    })),
  };
}
