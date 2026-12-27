import { expect, it } from 'vitest';
import { Track, original, full } from '../softroam/steering-uturn-score';

function observe(side: number, visible: number, signal = 10, end = 171, at = 12) {
  const t = new Track();
  t.update(0, 12, side < 0 ? 1 : 0, side > 0 ? 1 : 0, 0, 0, end);
  for (let dt = 0; dt <= at; dt++) {
    const h = (12 + side * Math.floor(384 * dt / at)) & 1023;
    const result = t.update(1 + dt, h, dt === visible ? 1 : 0, 0, signal, 0, end);
    if (result) return result;
  }
}
it('credits the last blank-driven movement on either side, including across heading zero', () => {
  for (const side of [-1, 1]) {
    expect(observe(side, 8)).toMatchObject({ start: 1, quarter: 9, finish: 13, side, turn: 384 });
    expect(observe(side, 7)).toBeUndefined();
    expect(observe(side, -1, 0)).toBeUndefined();
    expect(observe(side, -1, 10, 170)).toBeUndefined();
    expect(observe(side, -1, 10, 171, 60)?.finish).toBe(61);
    expect(observe(side, -1, 10, 171, 61)).toBeUndefined();
  }
});
it('measures signed movement and does not sum alternating bends', () => {
  const t = new Track();
  t.update(0, 15, 2, 0, 0, 0, 300);
  for (let step = 1; step <= 65; step++) {
    expect(t.update(step, step % 2 ? 15 : 1007, 0, 0, 15, 0, 300)).toBeUndefined();
  }
});
it('clamps only thrust and preserves the single difference between the recovered genomes', () => {
  const { innovator, previous } = original;
  expect(innovator[1]).toBe(79);
  expect(full(innovator).with(1, 63)).toEqual(full(previous));
  expect(full(innovator).slice(20, 30)).toEqual([64, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
});
