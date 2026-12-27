import { expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { connected, type Event, paired } from '../softroam/steering-meals-confirm-scan';
import { type Checks, inherited, raceScore, totals } from '../softroam/steering-meals-confirm-score';
import { steeringFounder } from '../../apps/lab/src/softroam/steering';
import development from '../softroam/steering-two-meals-results.json';
import draw from '../softroam/steering-meals-confirm-draw.json';
import results from '../softroam/steering-meals-confirm-results.json';
import featured from '../softroam/steering-meals-confirm-featured.json';

const a = development.featured[0].record as unknown as Event;
const b = development.featured[1].record as unknown as Event;
it('uses only the first opportunity per signal in one life with no overlap or earlier guidance', () => {
  expect(paired([a, b]).natural).toEqual([[a, b]]);
  expect(paired([a, { ...b, start: a.step + 36 }]).opportunities).toHaveLength(0);
  expect(paired([a, { ...b, tile: a.tile }]).opportunities).toHaveLength(0);
  expect(paired([a, { ...b, id: b.id + 1 }]).opportunities).toHaveLength(0);
  expect(() => paired([a, b, b])).toThrow(/duplicate/);
  const cue = (delta: number) => ({ ...b, kept: { ...b.kept, seenAgain: b.kept.firstBite + delta } });
  expect(paired([a, cue(-1)]).natural).toHaveLength(0);
  expect(paired([a, cue(0)]).natural).toHaveLength(1);
});
it('requires one and the same daughter to reach both and rejects founder success', () => {
  const branch = (e: Event, pass: boolean[]) =>
    ({ ...e, donors: pass.map((ok) => ({ result: { pass: ok, dependent: ok } })) }) as unknown as Checks[number][
      number
    ];
  const left = branch(a, [false, true, true, false]);
  expect(inherited([left, branch(b, [false, true, false, true])])).toBe(false);
  expect(inherited([left, branch(b, [true, true, true, false])])).toBe(true);
  expect(inherited([branch(a, [true, true, true, false]), branch(b, [true, true, true, false])])).toBe(false);
  expect(inherited([left, { ...branch(b, [false, true, true, false]), brief: { ...left.brief, births: 1 } }])).toBe(
    false,
  );
});
it('binds the frozen draw and protocol to the recorded independent worlds', () => {
  function sha(name: string) {
    return createHash('sha256').update(readFileSync('experiments/softroam/' + name)).digest('hex');
  }
  expect(results.draw).toBe(sha('steering-meals-confirm-draw.json'));
  expect(results.freeze).toBe(sha('steering-meals-confirm-freeze.json'));
  expect(results.protocol).toBe(sha('TWO-MEALS-CONFIRM.md'));
  expect(results.rows.map((r) => [r.seed, r.offset])).toEqual(draw);
  expect(new Set(draw.map((x) => x[0])).size).toBe(16);
  expect(results.source.evolved).toEqual(steeringFounder(true));
  expect(connected(results.source.evolved)).toBe(false);
  expect(connected(results.source.supplied)).toBe(true);
  const [natural, full] = results.source.pairs;
  for (const { normal, cut, brief } of [natural, full]) {
    expect(normal.with(32, 0)).toEqual(cut);
    expect(normal.with(12, 0)).toEqual(brief);
  }
  expect(full.normal).toEqual(natural.normal.slice().fill(0, 20, 30).with(20, 64));
  for (const r of results.rows) {
    expect(raceScore(r.seed, r.offset, r.contests)).toEqual(r.races);
    for (const t of [r.evolved, r.supplied]) {
      expect(t.residual).toBe(0);
      expect(t.natural).toBeLessThanOrEqual(t.opportunities);
      expect(t.fed.length).toBeLessThanOrEqual(t.natural);
      expect(t.fed).toEqual(expect.arrayContaining(t.full));
      expect(t.full).toEqual(expect.arrayContaining(t.inherited));
      expect(t.historyHash).toMatch(/^[a-f0-9]{64}$/);
      expect(t.checksHash).toMatch(/^[a-f0-9]{64}$/);
    }
  }
  expect(() => totals(results.rows.slice(1))).toThrow(/partial/);
  expect(totals(results.rows)).toEqual(results.totals);
});
it('reconstructs the independently evolved family and checks the matched sisters and repairs', () => {
  const { pick, networks, clips, lineage } = featured[0];
  expect(pick).toMatchObject({ seed: 1690558940, id: 15402, kind: 'evolved' });
  expect(results.rows.flatMap((r) => r.evolved.inherited)).toEqual([15402]);
  const nets: Record<string, number[] | undefined> = networks;
  let n = steeringFounder(true), parent = 0;
  for (const b of lineage) {
    expect(b.parent).toBe(parent);
    if (b.index !== -1) n = n.with(b.index, b.value);
    if (nets[b.id]) expect(n).toEqual(nets[b.id]);
    parent = b.id;
  }
  expect(parent).toBe(15402);
  expect(nets[15595]).toEqual(n);
  expect(nets[15900]).toEqual(n.with(10, 16));
  expect(nets[10794]).toEqual(nets[10740]!.with(31, 16));
  expect(clips.map((e) => e.child)).toEqual([15595, 15900]);
  expect(clips.map((e) => e.route)).toEqual([0, 1]);
  for (const e of clips) {
    expect(e.previous).toBe(false);
    expect(e.kept).toEqual(e.outcomes.restore);
    expect(e.kept.firstBirth).toBeGreaterThan(e.kept.firstBite);
    expect(e.budget.initial + e.budget.all - e.budget.target).toBeLessThan(120);
    for (const control of [e.outcomes.output, e.outcomes.reset, e.outcomes.brief]) {
      expect([control.focal, control.births]).toEqual([0, 0]);
    }
    const matches = e.matches as Record<string, { dependent: boolean; firstBite: number }>;
    expect(matches[15595].dependent).toBe(true);
    expect(matches[15900].dependent).toBe(e.route === 0);
    expect(matches[0].firstBite).toBe(0);
  }
});
it('counts worlds, ignores descriptive races and excludes extinct tanks', () => {
  const fixture = (successes: number) =>
    results.rows.map((r, i) => ({
      ...r,
      evolved: { ...r.evolved, total: i < successes ? 1 : 0, inherited: [1, 2], full: [1, 2] },
      races: r.races.map((s) => ({ ...s, delay: true, feedback: true, direct: !s.flat || i < successes })),
    }));
  expect(totals(fixture(11))).toMatchObject({ selected: false, recurs: false });
  expect(totals(fixture(12))).toMatchObject({ selected: true, recurs: true });
});
