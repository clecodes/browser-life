import { expect, it } from 'vitest';
import { SoftRoamWorld } from '../src/softroam/kernel';
import { steeringWorld } from '../src/softroam/steering';

const cfg = { ...steeringWorld(1, 48, 0).cfg, startPatches: 1 };

it('preserves initial conditions and the exact budget across a complete patch cycle', () => {
  const cycle = { first: 1, second: 8, duration: 80 };
  const w = new SoftRoamWorld({ ...cfg, patchCycle: cycle });
  cycle.first = 0;
  expect(Object.isFrozen(w.cfg.patchCycle)).toBe(true);
  expect(w.digest()).toBe(new SoftRoamWorld(cfg).digest());
  expect(w.food.filter(Boolean)).toHaveLength(29);
  w.advance(40);
  for (const radius of [1, 1, 8, 8, 1]) {
    const previous = w.food.slice();
    const reserve = w.reservoir;
    w.stepOnce();
    expect(w.events.patches).toHaveLength(1);
    const { x, y } = w.events.patches[0];
    const delta = new Uint32Array(w.food.length);
    for (let j = -radius; j <= radius; j++) {
      for (let i = -radius; i <= radius; i++) {
        if (i * i + j * j <= radius * radius) {
          delta[((y + j + 64) % 64) * 64 + (x + i + 64) % 64] = radius === 1 ? 200 : 5;
        }
      }
    }
    if (radius === 8) delta[y * 64 + x] += 15;
    expect(w.food.map((n, i) => n - previous[i])).toEqual(delta);
    expect(w.reservoir).toBe(reserve - 1000);
    w.checkInvariants();
    w.advance(39);
  }
});

it('keeps the phase clock running when the reservoir skips a drop', () => {
  const w = new SoftRoamWorld({ ...cfg, matter: 1000, patchCycle: { first: 1, second: 8, duration: 40 } });
  w.advance(41);
  expect(w.events.patches).toHaveLength(0);
  w.reservoir += w.food.reduce((a, b) => a + b, 0);
  w.food.fill(0);
  w.advance(40);
  expect(w.food.filter(Boolean)).toHaveLength(197);
  w.checkInvariants();
});

it('validates both radii and the phase duration', () => {
  for (const [first, second, duration] of [[-1, 1, 40], [1, 32, 40], [1, 1, 0], [1, 8, 0.5]]) {
    expect(() => new SoftRoamWorld({ ...cfg, patchCycle: { first, second, duration } })).toThrow(/patchCycle/);
  }
});
