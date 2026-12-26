import { expect, it } from 'vitest';
import { keepWorld, wakeWorld } from '../src/softroam/keep.ts';
import { planEntry, type SoftRoamConfig, SoftRoamWorld } from '../src/softroam/kernel.ts';
import { ROAM_PLANS } from '../src/roam/view.ts';
import { foundSoftRoam } from '../src/softroam/view.ts';

const busy = { life: 800, gulpRate: 0.5, digestMax: 2, jobLight: 4, gulpJoined: true } as const;
const dish = (seed: number, over: Partial<SoftRoamConfig>): SoftRoamWorld => foundSoftRoam({ seed, start: 'inner', overrides: { ...busy, ...over } });
const live = (w: SoftRoamWorld): number[] => [...w.alive.keys()].filter((c) => w.alive[c]);

it('founders carry two equal splits and no role bit, and while no plan sets one the world is the one without roles', () => {
  const a = dish(2, {}), b = dish(2, { roles: true });
  for (const c of live(b)) { expect([...b.twoSplits.subarray(c * 8, c * 8 + 8)]).toEqual([4, 4, 4, 4, 4, 4, 4, 4]); expect(b.role[c]).toBe(0); }
  for (const p of b.plans) for (const e of p) expect(e >>> 12).toBe(0);
  for (let i = 0; i < 900; i++) { a.stepOnce(); b.stepOnce(); }
  expect(b.job).toEqual(a.job);
  expect(b.store).toEqual(a.store);
  expect(b.x).toEqual(a.x);
  // The split nothing works by has gone its own way.
  expect(live(b).some((c) => b.twoSplits[c * 8] !== b.twoSplits[c * 8 + 4])).toBe(true);
  b.checkInvariants();
});

it('one plan makes two kinds of cell, body after body, and it is kept and woken exactly', () => {
  const w = dish(3, { roles: true, bodyWaste: true, jobMut: 0, planMut: 0, gulpRate: 0, life: 1_000_000 });
  // Pairs: the founder of a body keeps one daughter in the other role, then lets every later one go in her own.
  const pair = [...ROAM_PLANS.line].map(() => planEntry(8, 0, 0));
  pair[0] = planEntry(0, 2, 1, 1);
  pair[1] = planEntry(5, 0, 1, 0); // to the side: the place in front is the kept daughter's
  const id = w.addPlan(pair);
  for (const c of live(w)) { w.pid[c] = id; w.setCell(c, [0, 16, 0, 0], [0, 15, 0, 0], [0, 0, 16, 0]); }
  for (let i = 0; i < 1200; i++) { w.stepOnce(); if (i % 100 === 0) w.checkInvariants(); }
  const joined = live(w).filter((c) => w.mother[c] >= 0 && w.alive[w.mother[c]]);
  expect(joined.length).toBeGreaterThan(5);
  // Each cell works as the plan's entry that made it says. (An orphan that founds a body anew is still what it was; what she lets go starts over.)
  const born = live(w).filter((c) => w.kin.mother[w.cid[c]] !== 0);
  for (const c of born) { expect(w.role[c]).toBe(w.made[c] === 0 ? 1 : 0); expect([...w.job.subarray(c * 4, c * 4 + 4)]).toEqual(w.role[c] ? [0, 0, 16, 0] : [0, 16, 0, 0]); }
  const second = joined.filter((c) => w.mother[c] >= 0 && w.kin.mother[w.cid[w.mother[c]]] !== 0 && w.made[w.mother[c]] === 1);
  expect(second.length).toBeGreaterThan(3); // bodies that began as a single let-go cell and have made the other kind again
  expect(w.releases).toBeGreaterThan(10);
  const { world } = wakeWorld(keepWorld(w));
  for (let i = 0; i < 300; i++) { w.stepOnce(); world.stepOnce(); }
  expect(world.digest()).toBe(w.digest());
});

it('waste is shared through a body, never across the cut arm, and matter stays whole', () => {
  const run = (over: Partial<SoftRoamConfig>): SoftRoamWorld => {
    const w = dish(3, { planMut: 0.3, ...over });
    const line = w.addPlan(ROAM_PLANS.line);
    for (const c of live(w)) w.pid[c] = line;
    for (let i = 0; i < 1200; i++) { w.stepOnce(); if (i % 50 === 0) w.checkInvariants(); }
    return w;
  };
  const shared = run({ bodyWaste: true }), apart = run({}), cut = run({ bodyWaste: true, armNoFlow: true }), noFlow = run({ armNoFlow: true });
  expect(shared.digest()).not.toBe(apart.digest());
  expect(cut.digest()).toBe(noFlow.digest());
});

it('a dish kept without roles wakes with them, two equal splits a cell', () => {
  const w = dish(1, {});
  for (let i = 0; i < 1000; i++) w.stepOnce();
  const { world } = wakeWorld(keepWorld(w), { roles: true });
  for (const c of live(world)) for (let k = 0; k < 8; k++) expect(world.twoSplits[c * 8 + k]).toBe(w.job[c * 4 + (k & 3)]);
  for (let i = 0; i < 300; i++) world.stepOnce();
  world.checkInvariants();
});

it('the digest does not follow the slots', () => {
  const { cfg, genes } = dish(1, { roles: true });
  const pair = (turned: boolean): { w: SoftRoamWorld; slots: number[] } => {
    const w = new SoftRoamWorld(cfg);
    if (turned) (w as unknown as { freeList: Int32Array }).freeList.reverse();
    const plan = w.addPlan(ROAM_PLANS.line);
    const slots = [10_000, 30_000].map((x) => w.found(x, x, [...genes.subarray(0, 5)], 1, undefined, plan));
    slots.forEach((c, i) => w.setCell(c, [i, 16 - i, 0, 0], [0, 0, 0, 0], [0, 0, 16 - i, i]));
    return { w, slots };
  };
  const a = pair(false), b = pair(true);
  expect(Math.sign(a.slots[1] - a.slots[0])).toBe(-Math.sign(b.slots[1] - b.slots[0]));
  expect(b.w.digest()).toBe(a.w.digest());
});

it('cutting host from guest leaves the waste of joined cells shared, and a bad second split changes nothing', () => {
  const run = (over: Partial<SoftRoamConfig>): number => {
    const w = dish(3, { planMut: 0.3, gulpRate: 0, ...over });
    const line = w.addPlan(ROAM_PLANS.line);
    for (const c of live(w)) w.pid[c] = line;
    for (let i = 0; i < 600; i++) w.stepOnce();
    return w.recovered;
  };
  // Nobody is inside anybody here, so the cut has nothing to cut.
  expect(run({ bodyWaste: true, armNoTrade: true })).toBe(run({ bodyWaste: true }));
  const w = dish(1, { roles: true }), c = live(w)[0], before = w.digest();
  expect(() => w.setCell(c, [16, 0, 0, 0], [1, 1, 1, 1], [1, 1, 1, 1])).toThrow();
  expect(w.digest()).toBe(before);
  w.setCell(c, [16, 0, 0, 0], [1, 1, 1, 1], [0, 0, 16, 0]);
  w.setCell(c, w.twoSplits.subarray(c * 8 + 4, c * 8 + 8), [1, 1, 1, 1], w.twoSplits.subarray(c * 8, c * 8 + 4));
  expect([...w.twoSplits.subarray(c * 8, c * 8 + 8)]).toEqual([0, 0, 16, 0, 16, 0, 0, 0]);
});

it('with rolesCopy a split no cell of the plan works by stays a copy, the worked world is unchanged while no plan is marked, and a marked plan lets it drift', () => {
  const a = dish(2, { roles: true }), b = dish(2, { roles: true, rolesCopy: true });
  for (let i = 0; i < 900; i++) { a.stepOnce(); b.stepOnce(); }
  // No plan error here (planMut 0 at this start), so nothing is marked: the same world, and both splits alike in every cell.
  for (const p of b.plans) for (const e of p) expect(e >>> 12).toBe(0);
  expect(b.job).toEqual(a.job);
  expect(b.store).toEqual(a.store);
  for (const c of live(b)) expect([...b.twoSplits.subarray(c * 8 + 4, c * 8 + 8)]).toEqual([...b.twoSplits.subarray(c * 8, c * 8 + 4)]);
  b.checkInvariants();
  // With plan errors on, cells under a marked plan may differ; cells under an unmarked one never do.
  const w = dish(4, { roles: true, rolesCopy: true, planMut: 0.5 });
  for (let i = 0; i < 1500; i++) w.stepOnce();
  const marked = (c: number): boolean => w.planMakesOther(w.pid[c]);
  const unlike = (c: number): boolean => [0, 1, 2, 3].some((k) => w.twoSplits[c * 8 + k] !== w.twoSplits[c * 8 + 4 + k]);
  expect(live(w).some(marked)).toBe(true);
  for (const c of live(w)) if (!marked(c)) expect(unlike(c)).toBe(false);
  expect(live(w).some((c) => marked(c) && unlike(c))).toBe(true);
  w.checkInvariants();
  expect(() => dish(1, { rolesCopy: true })).toThrow('rolesCopy needs roles');
});
