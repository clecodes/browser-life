import { expect, it } from 'vitest';
import { steeringWorld } from '../src/softroam/steering';

const create = (bite?: number) => steeringWorld(1, 48, .3, true, false, 2000, 'short', 1,
  { interval: 60, drift: 2, reorder: true }, bite);

it('leaves the original tank unchanged when using a four-unit bite', () => {
  const current = create(), explicit = create(4);
  expect(explicit.cfg).toEqual(current.cfg);
  current.advance(720);
  explicit.advance(720);
  expect(current.digest()).toBe(explicit.digest());
});

it('limits each bite while conserving food, stores, pending portions and the reservoir', () => {
  const reference = create();
  for (const bite of [1, 2, 3, 4]) {
    const w = create(bite);
    expect(w.cfg).toEqual({ ...reference.cfg, bite });
    expect(w.digest()).toBe(reference.digest());
    let most = 0;
    for (let k = 0; k < 360; k++) {
      w.stepOnce();
      for (let i = 0; i < w.cap; i++) if (w.alive[i]) most = Math.max(most, w.ateFromGround(i));
      if (k % 60 === 0) w.checkInvariants();
    }
    expect(most).toBe(bite);
    expect(w.census().residual).toBe(0);
  }
  expect(() => create(0)).toThrow(/bite/);
});
