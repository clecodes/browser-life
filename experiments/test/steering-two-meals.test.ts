import { expect, it } from 'vitest';
import { contest } from '../softroam/steering-contest';
import { beforeResensing, division, pairs } from '../softroam/steering-two-meals-results';
import { ablate } from '../softroam/steering-two-meals-timing';
import { wins } from '../softroam/steering-two-meals-contest';
import type { Encounter } from '../softroam/steering-two-meals-encounters';
import { scores } from '../softroam/steering-interruptions-results.json';
import results from '../softroam/steering-two-meals-results.json';

const [first, second, daughter, reversal] = results.featured;
const a = first.record as Encounter, b = second.record as Encounter;
it('requires two separate opportunities for the same swimmer and checks for resensing before movement', () => {
  expect(pairs([a, b]).divisions).toEqual([14879]);
  expect(pairs([a, { ...b, tile: a.tile }]).separated).toBe(0);
  expect(pairs([a, { ...b, start: a.step + 36 }]).separated).toBe(0);
  expect(pairs([a, { ...b, id: b.id + 1 }]).separated).toBe(0);
  expect(pairs([a, { ...b, first: false }]).separated).toBe(0);
  expect(() => pairs([a, a])).toThrow(/duplicate/);
  const bite = b.kept.firstBite;
  expect(beforeResensing({ ...b.kept, seenAgain: bite - 1 })).toBe(false);
  expect(beforeResensing({ ...b.kept, seenAgain: bite })).toBe(true);
  expect(division({ ...b, kept: { ...b.kept, firstBirth: bite - 1 } })).toBe(false);
  expect(division({ ...b, brief: { ...b.brief, births: 1 } })).toBe(false);
  expect(results.pairs.divisions).toEqual([a.id]);
  expect(results.pairs.meals).toHaveLength(25);
  expect(results.pairs.separated).toBe(413);
});
it('isolates the two active outputs, with enough food to divide only after eating from the target tile', () => {
  for (const x of [first, second]) {
    const y = x.record;
    expect(y.kept.seenAgain).toBe(0);
    expect(y.kept.firstBite).toBeLessThan(y.kept.firstBirth);
    const intake = x.byFirstBirth!;
    expect(intake.children).toHaveLength(1);
    expect(x.initial + intake.food - intake.target).toBeLessThan(120);
    expect(x.initial + intake.food).toBeGreaterThanOrEqual(120);
    expect([x.spare.focal, x.spare.births]).toEqual([y.kept.focal, 1]);
    for (const m of [y.output, y.reset, y.brief]) expect([m.focal, m.births]).toEqual([0, 0]);
  }
  expect(first.byFirstBirth!.children).toEqual([daughter.id]);
  expect(reversal.record.kept.births).toBe(0);
  expect(reversal.record.output.births).toBe(1);
});
it('the ancestral substitution loses just the second meal in the two matched approaches', () => {
  const tx = (i: number) =>
    [first, second].map((x) => {
      const records: Record<string, { target: number } | undefined> = x.transplants;
      return records[i]?.target;
    });
  expect(tx(17)).toEqual([0, 0]);
  expect(tx(11121)).toEqual([56, 0]);
  for (const i of [12293, 14879, 14985, 15058]) expect(tx(i)).toEqual([56, 40]);
});
it('agrees with ordinary unmasked and neutral competitions even after division', () => {
  const s = scores.scores.find((x) => x.label === 'secondNative')!;
  const source = { id: 12293, flat: false, normal: s.rare, brief: s.rare.with(12, 0), cut: s.resident, label: s.label };
  const race = (n: number[]) => contest(1, n, s.resident, 0, 500, 48, true, false, 2000, 'short', 1);
  const original = race(s.rare), neutral = race(s.resident);
  expect(original.total).toBeGreaterThan(30);
  expect(ablate(source, 0, 'never', 500)).toMatchObject(original);
  const off = ablate(source, 0, 'always', 500);
  expect(off).toMatchObject(neutral);
  expect(off.silenced).toBeGreaterThan(0);
  const tied = { ...neutral, count: 2, total: 10 };
  expect(wins({ test: tied, neutral: tied })).toBe(false);
  expect(wins({ test: { ...tied, count: 1 }, neutral: { ...neutral, count: 0 } })).toBe(false);
  expect(wins({ test: tied, neutral: { ...neutral, count: 0, total: 0 } })).toBe(false);
});
