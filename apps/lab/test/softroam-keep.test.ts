import { expect, it } from 'vitest';
import { SwallowLog } from '../src/softroam/inner-view.ts';
import { keepWorld, wakeWorld } from '../src/softroam/keep.ts';
import { ROAM_PLANS } from '../src/roam/view.ts';
import { foundSoftRoam } from '../src/softroam/view.ts';

// A busy dish: quick swallowing, so that cells are inside others, divide there and are passed on.
const busy = { life: 800, gulpRate: 0.5, digestMax: 2, jobLight: 4 } as const;

it('a kept world goes on exactly as the first, families and swallowings included', () => {
  const w = foundSoftRoam({ seed: 2, start: 'inner', overrides: busy });
  const log = new SwallowLog();
  for (let i = 0; i < 3000; i++) { w.stepOnce(); log.observe(w); }
  expect(w.guestN.some((n) => n > 1)).toBe(true);
  const { world, log: again } = wakeWorld(keepWorld(w, log));
  expect(world.digest()).toBe(w.digest());
  for (let i = 0; i < 1500; i++) {
    w.stepOnce(); log.observe(w);
    world.stepOnce(); again.observe(world);
    if (i % 100 === 0) expect(world.digest()).toBe(w.digest());
  }
  expect(world.digest()).toBe(w.digest());
  expect(world.census()).toEqual(w.census());
  expect(world.innerBirths).toBe(w.innerBirths);
  world.checkInvariants();
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c]) continue;
    for (let id = w.cid[c]; id > 0; id = w.kin.mother[id]) {
      expect(world.kin.mother[id]).toBe(w.kin.mother[id]);
      expect(world.kin.born[id]).toBe(w.kin.born[id]);
      expect(again.last(id, w.step)).toEqual(log.last(id, w.step));
    }
  }
});

it('wakes under other settings or another seed, with the matter whole, and refuses another size', () => {
  const w = foundSoftRoam({ seed: 1, start: 'inner', overrides: busy });
  for (let i = 0; i < 1500; i++) w.stepOnce();
  const kept = keepWorld(w);
  for (const change of [{ seed: 9 }, { jobMix: 0 }, { planMut: 0.5 }, { patchFood: 501 }, { startPatches: 3 }, { room: 30 }]) {
    const { world } = wakeWorld(kept, change);
    expect(world.food).toEqual(w.food);
    expect(world.store).toEqual(w.store);
    for (let i = 0; i < 300; i++) world.stepOnce();
    world.checkInvariants();
    expect(world.census().residual).toBe(0);
  }
  expect(() => wakeWorld(kept, { size: 128 })).toThrow(/size/);
  // Hosts that hold more than the new room would allow, and a smell nothing refreshes.
  const fullest = Math.max(...w.guestN);
  expect(fullest).toBeGreaterThan(0);
  expect(() => wakeWorld(kept, { room: fullest - 1 })).toThrow();
  expect(w.scent.some((v) => v > 0)).toBe(true);
  const { world: numb } = wakeWorld(kept, { scentIters: 0 });
  numb.stepOnce();
  expect(numb.scent.some((v) => v > 0)).toBe(false);
});

it('keeps joined bodies and their plans', () => {
  const w = foundSoftRoam({ seed: 3, start: 'inner', overrides: { ...busy, planMut: 0.5 } });
  const line = w.addPlan(ROAM_PLANS.line);
  for (let c = 0; c < w.cap; c++) if (w.alive[c]) w.pid[c] = line;
  for (let i = 0; i < 2500; i++) w.stepOnce();
  expect(w.plans.length).toBeGreaterThan(20);
  expect(w.bodySize.some((n) => n > 2)).toBe(true);
  const { world } = wakeWorld(keepWorld(w));
  for (let i = 0; i < 800; i++) { w.stepOnce(); world.stepOnce(); if (i % 100 === 0) expect(world.digest()).toBe(w.digest()); }
  expect(world.digest()).toBe(w.digest());
  world.checkInvariants();
});

it('the tear and no-flow arms keep the matter whole and the bodies in order', () => {
  const taken: number[] = [];
  for (const arm of [{}, { armTear: true }, { armNoFlow: true }] as const) {
    const w = foundSoftRoam({ seed: 3, start: 'inner', overrides: { ...busy, planMut: 0.3, gulpJoined: true, gulpShare: 0.95, ...arm } });
    const line = w.addPlan(ROAM_PLANS.line);
    for (let c = 0; c < w.cap; c++) if (w.alive[c]) w.pid[c] = line;
    for (let i = 0; i < 1500; i++) { w.stepOnce(); if (i % 50 === 0) { w.checkInvariants(); expect(w.census().residual).toBe(0); } }
    taken.push(w.swallowed);
    expect(w.flowed > 0).toBe(!('armNoFlow' in arm));
  }
  // Joined cells are swallowed only where they can be torn off.
  expect(taken[1]).toBeGreaterThan(2 * taken[0]);
});
