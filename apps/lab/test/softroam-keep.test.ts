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

// The blocked-tile tables of the `planBlock` probe go with the plans (one a plan), in a dish kept before the probe existed too.
it('a kept world with many plans wakes with a blocked table for each, and with planBlock keeps the tables and goes on exactly', () => {
  const run = (planBlock?: 'on' | 'carried') => {
    const w = foundSoftRoam({ seed: 3, start: 'inner', overrides: { ...busy, planMut: 0.5, ...(planBlock ? { planBlock } : {}) } });
    for (let i = 0; i < 1500; i++) w.stepOnce();
    expect(w.plans.length).toBeGreaterThan(20);
    return w;
  };
  for (const planBlock of [undefined, 'carried', 'on'] as const) {
    const w = run(planBlock);
    const kept = keepWorld(w);
    const { world } = wakeWorld(kept);
    expect(world.planBlocked.map((t) => [...t])).toEqual(w.planBlocked.map((t) => [...t]));
    if (planBlock) expect(w.planBlocked.some((t) => t.some((b, m) => b !== m))).toBe(true);
    expect(world.digest()).toBe(w.digest());
    for (let i = 0; i < 300; i++) { w.stepOnce(); world.stepOnce(); }
    expect(world.digest()).toBe(w.digest());
    world.checkInvariants();
    // Under other settings: the tables stay while the key does, and are each mode to itself again without it.
    const other = wakeWorld(kept, { seed: 9 }).world;
    other.checkInvariants();
    const bare = wakeWorld(kept, { planBlock: undefined, seed: 9 }).world;
    expect(bare.planBlocked.every((t) => t.every((b, m) => b === m))).toBe(true);
    for (let i = 0; i < 100; i++) bare.stepOnce();
    bare.checkInvariants();
    if (!planBlock) continue;
    // A kept table short of a mode is refused on waking (it would pass the digest and break a later plan copy).
    const n = new DataView(kept.buffer, kept.byteOffset).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(kept.subarray(4, 4 + n))) as { plain: { planBlocked: number[][] } };
    head.plain.planBlocked[1].pop();
    // Shorter by a few characters: pad the text with spaces so that the arrays stay where they were.
    const short = JSON.stringify(head);
    const text = new TextEncoder().encode(short + ' '.repeat(n - new TextEncoder().encode(short).length));
    expect(text.length).toBe(n);
    const bad = kept.slice();
    bad.set(text, 4);
    expect(() => wakeWorld(bad)).toThrow(/blocked tables/);
  }
});

// Refills hold food already paid for and the hull its lists of mates: a dish goes on with them under its own settings, and is not woken into or out of them.
it('a kept world keeps its refills, patch cycle and hull', () => {
  const w = foundSoftRoam({ seed: 1, start: 'inner', overrides: { ...busy, hull: 0.25 } });
  for (let i = 0; i < 300; i++) w.stepOnce();
  const kept = keepWorld(w);
  const { world } = wakeWorld(kept);
  for (let i = 0; i < 200; i++) { w.stepOnce(); world.stepOnce(); }
  expect(world.digest()).toBe(w.digest());
  expect(() => wakeWorld(kept, { hull: undefined })).toThrow(/keeps its hull/);
  expect(() => wakeWorld(kept, { hull: 0.5 })).toThrow(/keeps its hull/);
  const plain = keepWorld(foundSoftRoam({ seed: 1, start: 'inner', overrides: busy }));
  expect(() => wakeWorld(plain, { hull: 0.25 })).toThrow(/keeps its hull/);
  expect(() => wakeWorld(plain, { patchRefill: { interval: 100 } })).toThrow(/keeps its patchRefill/);
});
