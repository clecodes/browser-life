import { expect, it } from 'vitest';
import { SoftRoamWorld, SOFT_U } from '../../apps/lab/src/softroam/kernel';
import { ROAM_PLANS } from '../../apps/lab/src/softroam/view';
import { steeringFounder, steeringWorld } from '../../apps/lab/src/softroam/steering';
import { carried } from '../softroam/steering-memory';
import { encounter, observeEncounters } from '../softroam/steering-encounters';

it('preserves a final bite in the death record', () => {
  const w = new SoftRoamWorld({ ...steeringWorld(1, 48, 0).cfg, size: 16, maxCells: 16,
    turnMax: 0, life: 2, startPatches: 0, patchEvery: 30000 });
  const c = w.found(4 * SOFT_U, 4 * SOFT_U, [0, 0, 0, 0, 0], 0, 60, w.addPlan(ROAM_PLANS.speck));
  const cid = w.cid[c];
  const tile = 4 * w.size + 4;
  w.food[tile] = 56;
  w.reservoir -= 56;
  const scene = encounter(w, c, tile + 1);
  for (let i = 0; i < 12 && w.alive[c]; i++) w.stepOnce();
  expect(w.events.deaths[0]).toMatchObject({ cid, ate: 4 });
  const { x, y } = w.events.deaths[0];
  expect(scene.kept.terminal).toEqual({ x, y, food: w.food[tile] });
  expect(scene.kept.bites).toBe(scene.kept.frames.at(-1)!.bites + 4);
  expect(scene.cleared).toEqual(scene.kept);
  w.checkInvariants();
});

it('requires both sides and a turn that persists after the cue disappears', () => {
  const net = steeringFounder(true);
  expect(carried(net)).toBe(false);
  net[14] = -32;
  net[32] = -16;
  expect(carried(net)).toBe(false);
  net[13] = 16;
  expect(carried(net)).toBe(true);
  net[12] = 0;
  expect(carried(net)).toBe(false);
});

it('branches at loss of one-sided contact without altering the uninterrupted world', () => {
  const w = new SoftRoamWorld({ ...steeringWorld(1, 48, 0).cfg, size: 16, maxCells: 16,
    turnMax: 0, life: undefined, startPatches: 0, patchEvery: 30000 });
  const c = w.found(4 * SOFT_U, 4 * SOFT_U, [0, 64, 0, 0, 0], 0, 60, w.addPlan(ROAM_PLANS.speck));
  const net = steeringFounder(true);
  net[14] = -32;
  net[32] = -16;
  w.setPulse(c, net);
  w.heading[c] = 0;
  const tile = w.foodSampleTile(c, 128);
  w.food[tile] = 34;
  w.reservoir -= 34;
  const watch = observeEncounters();
  w.step = 23999;
  watch.observe(w);
  w.stepOnce();
  w.heading[c] = 512;
  const before = w.digest();
  watch.observe(w);
  expect(w.digest()).toBe(before);
  expect(() => watch.finish()).toThrow('unfinished fork');
  for (let i = 0; i < 36; i++) {
    w.stepOnce();
    watch.observe(w);
  }
  const cases = watch.finish();
  expect(cases).toHaveLength(1);
  const [event] = cases;
  expect(event).toMatchObject({ step: 24000, before, tile, left: false, b: -63 });
  expect(event.kept.after).toBe(w.digest());
  expect(event.kept.frames[0]).toEqual(event.cleared.frames[0]);
  expect(event.kept.frames[1].h).not.toBe(event.cleared.frames[1].h);
  w.checkInvariants();
});
