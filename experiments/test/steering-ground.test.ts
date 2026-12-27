import { expect, it } from 'vitest';
import { steeringFounder } from '../../apps/lab/src/softroam/steering';
import { cycle, swim } from '../softroam/steering-gait';
import { branch, contests } from '../softroam/steering-ground-results.json';

it('replays the recorded changes from the feedback founder and separates a hidden cycle from a swimming rhythm', () => {
  const net = steeringFounder(true);
  for (const m of branch) {
    if (m.index >= 0) {
      expect(net[m.index]).toBe(m.old);
      net[m.index] = m.value;
    }
    expect([35, 60, 105].map(store => cycle(net, store))).toEqual(m.cycles);
    if (m.id === 3745) expect(cycle(net)).toMatchObject({ period: 71, left: 0, right: 0 });
    if (m.id === 3755) expect(cycle(net, 35)?.reversing).toBe(true);
    if (m.id === 6373) expect(net).toEqual(contests[0].resident);
    if (m.id === 6443) expect(net).toEqual(contests[0].rare);
  }
  expect(cycle(net)).toMatchObject({ period: 27, reversing: true });
  net[11] = 16;
  expect(cycle(net)?.reversing).toBe(false);
});

it('loses and recovers the 26-step rhythm with the one observed substitution', () => {
  const { rare, resident } = contests.find(c => c.label === 'parent')!;
  const copy = rare.slice();
  expect(cycle(copy)).toEqual({ first: 20, period: 26, left: 124, right: 79, reversing: true });
  expect(cycle(copy, 105)?.reversing).toBe(false);
  copy[11] = 16;
  expect(copy).toEqual(resident);
  expect(cycle(copy)).toMatchObject({ left: 0, reversing: false });
  expect(swim(copy).digest).not.toBe(swim(rare).digest);
  copy[11] = 32;
  expect(swim(copy)).toEqual(swim(rare));
});

it('matches the isolated throttle control and distinguishes it from the deletion', () => {
  const { rare, resident } = contests.find(c => c.label === 'brake')!;
  const fixed = contests.find(c => c.label === 'constant')!.resident;
  const trials = [rare, resident, fixed].map(net => swim(net, 36, 48).frames.slice(1));
  const shares = trials.map(frames => frames.map(f => 256 - Math.floor(256 * (127 - f.go) / 254)));
  expect(trials.map(frames => frames.at(-1)!.food)).toEqual([0, 16, 8]);
  expect(Math.round(shares[0].reduce((x, y) => x + y, 0) / 36)).toBe(230);
  expect(new Set(shares[2])).toEqual(new Set([230]));
});

it('measures the steady turn after both integer truncations', () => {
  for (const [label, magnitude] of [['bias', 1], ['matched', 2]] as const) {
    const { resident } = contests.find(c => c.label === label)!;
    const { frames } = swim(resident);
    for (let i = 1; i < frames.length; i++) {
      expect(frames[i].h).toBe((frames[i - 1].h - magnitude) & 1023);
    }
  }
});
