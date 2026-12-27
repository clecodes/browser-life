import { expect, it } from 'vitest';
import data from '../softroam/steering-refills-results.json';
import { carried } from '../softroam/steering-memory';
import { mute } from '../softroam/steering-interruptions';
import { steeringFounder } from '../../apps/lab/src/softroam/steering';

it('pairs the same initial tanks and reconciles seasonal food with pending portions', () => {
  for (const seed of [1, 2]) {
    const rows = data.panel.filter((r) => r.seed === seed);
    expect(rows.map((r) => r.gap)).toEqual([0, 20, 60, 160, -20, -60, -160]);
    expect(new Set(rows.map((r) => r.initial)).size).toBe(1);
    expect(rows[0].digest).toBe(seed === 1 ? 184423746 : 1484367357);
    for (const r of rows) {
      expect(r.residual).toBe(0);
      expect(r.delivered + r.prepaid).toBe(1000 * r.funded);
      expect(r.all[0] + r.all[1]).toBe(r.delivered);
      expect(r.funds[0] + r.funds[1]).toBe(r.funded * 1000);
    }
  }
});
it('recovers the single added input and verifies both routes at each intervening birth', () => {
  const line = data.family.evolution;
  let n = steeringFounder(true), prev = 0;
  const start = line.findIndex((b) => b.id === 7979);
  expect(line.length - start - 1).toBe(39);
  for (const [i, b] of line.entries()) {
    expect(b.parent).toBe(prev);
    const before = n;
    if (b.index >= 0) n = n.with(b.index, b.value);
    if (i === start) {
      expect(b.parent).toBe(7815);
      expect(n.with(13, 0)).toEqual(before);
      expect(carried(mute(before, 0))).toBe(false);
    }
    if (i >= start) expect([n, mute(n, 0), mute(n, 1)].every(carried)).toBe(true);
    prev = b.id;
  }
  expect(prev).toBe(16589);
  expect(data.family.kept.final).toEqual([96000, 223, 293, 108]);
  expect(data.family.removed.births).toBe(0);
});
it('counts the same newborn in each short fork and keeps the negative examples', () => {
  const both = data.daughters.map((r) => r.all);
  expect(both.map((b) => [b.total, b.left, b.right])).toEqual([[691, 176, 112], [679, 161, 105]]);
  for (const r of data.daughters) {
    expect(r.all.left - r.all.right).toBe(r.all.leftOnly - r.all.rightOnly);
    expect(r.memory.total + r.neither.total).toBe(r.all.total);
  }
  const first = data.family.selected.find((r) => r.site === 1219)!.results;
  const late = data.family.selected.find((r) => r.site === 1358)!.results;
  expect(first.kept.births.map((b) => b.generation)).toEqual([2, 3, 3, 3, 4]);
  expect(first.away.births).toHaveLength(1);
  expect(first.lost.births).toHaveLength(1);
  expect(late.lost.births).toEqual(late.kept.births);
  expect(data.races[0].arms.map((a) => a.scores[0].counts)).toEqual([[6, 7], [5, 7], [8, 7]]);
});
