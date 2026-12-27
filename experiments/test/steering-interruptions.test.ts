import { expect, it } from 'vitest';
import { carried } from '../softroam/steering-memory';
import { mute, silent } from '../softroam/steering-interruptions';
import { observe } from '../softroam/steering-interruptions-swim';
import { positions } from '../softroam/steering-interruptions-geometry';
import { forks, geometry, scores, summary } from '../softroam/steering-interruptions-results.json';

const pair = (label: string) => scores.scores.find((row) => row.label === label)!;
const { rare: daughter, resident: parent } = pair('twin');
it('separates the early movement from the delay after loss of the cue', () => {
  expect(daughter.with(33, -16)).toEqual(parent);
  for (const silenced of [0, 1] as const) {
    const [a, b] = [parent, daughter].map((n) => observe(mute(n, silenced), -1));
    expect(a.frames.slice(0, 4).map((f) => f.left)).toEqual([34, 0, 0, 0]);
    expect(b.frames.slice(0, 4).map((f) => f.left)).toEqual([34, 34, 34, 34]);
    expect([a.turn, b.turn]).toEqual([-22, -276]);
    expect(observe(mute(daughter, silenced), -1, 1).turn).toBe(a.turn);
    expect(observe(mute(daughter, silenced), -1, 4, true).turn).toBe(0);
  }
  expect(observe(parent.with(33, 0), -1)).toEqual(observe(daughter, -1));
  expect(carried(silent(daughter))).toBe(false);
});
it('needs the earlier connection when only B works', () => {
  expect(carried(mute(daughter, 0))).toBe(true);
  expect(carried(mute(daughter.with(32, 0), 0))).toBe(false);
  expect(carried(mute(daughter.with(32, 0), 1))).toBe(true);
  expect(scores.twin.slice(-10)[0]).toBe(15082);
});
it('recovers the same sub-tile effect without picking offsets', () => {
  expect(positions(parent, daughter)).toEqual(geometry);
});
it('pairs all settings and preserves the exact historical endpoint on restoration', () => {
  expect(summary).toHaveLength(16);
  const producers = summary.filter((r) => r.independent.births > 0);
  expect(producers).toHaveLength(4);
  expect(producers.filter((r) => r.lapse === 0)).toHaveLength(2);
  expect(producers.filter((r) => r.independent.end > 0)).toHaveLength(1);
  const tank = summary.find((r) => r.seed === 2 && r.rate === .3 && r.lapse === 1)!;
  expect(forks[0].paths[0].digest).toBe(tank.digest);
  expect(forks[0].paths[0].counts.at(-1)!.unbroken).toBe(26);
  expect(forks[0].paths[1].counts.at(-1)!.family).toBe(0);
});
it('changes only the earlier B output in both unmodified-thrust controls', () => {
  for (const label of ['second', 'secondLate']) {
    const native = pair(label + 'Native');
    expect(native.rare[32]).toBe(-16);
    expect(native.rare.with(32, 0)).toEqual(native.resident);
    for (const role of ['rare', 'resident'] as const) {
      expect(native[role].slice().fill(0, 20, 30).with(20, 64)).toEqual(pair(label)[role]);
    }
  }
  expect(pair('secondLateNative').rare).toEqual(daughter);
  for (const role of ['rare', 'resident'] as const) {
    const prior = pair('twinFull')[role];
    expect(pair('twinLate')[role].with(9, prior[9])).toEqual(prior);
  }
});
