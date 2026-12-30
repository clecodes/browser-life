import { expect, it } from 'vitest';
import { defaultSoftRoamConfig, SoftRoamWorld, SOFT_U as U } from '../src/softroam/kernel.ts';
import { keepWorld, wakeWorld } from '../src/softroam/keep.ts';
import { splitWorld, SplitWatch } from '../src/softroam/split.ts';
import { ROAM_PLANS } from '../src/roam/view.ts';

// Four stationary cells. Links weigh 8, 2, 8, so their limits are 85, 21, 85.
// The middle link crosses the torus seam. No movement, food or division can mask the result.
function line(extensions: number[], equal = false) {
  const w = new SoftRoamWorld({ ...defaultSoftRoamConfig(), size: 16, maxCells: 16, startPatches: 0,
    bondStretch: 64, equalBonds: equal ? true : undefined, life: undefined, kBond: 0, kBrace: 0,
    moveCost: 0, leakSide: 0, leakCell: 0, thrustMax: 0 });
  const p = w.addPlan(ROAM_PLANS.line.map((e, i) => e | ((i === 1 ? 1 : 7) << 12)));
  const slots: number[] = [];
  let x = w.span - 2 * U;
  for (let i = 0; i <= extensions.length; i++) {
    const c = w.found(x, 4 * U, [0, 0, 0, 0, 0], 1, 100, p);
    if (i) { w.mother[c] = slots[i - 1]; w.made[c] = i - 1; }
    w.mode[c] = 15;
    w.gx[c] = i;
    slots.push(c);
    x += U + (extensions[i] ?? 0);
  }
  return { w, slots };
}

it('breaks only past the allocated limit, leaves stores intact, rewinds both ends and drops crossing braces', () => {
  const { w, slots: [a, b, c, d] } = line([85, 22, 85]);
  w.braceTo[a * 4] = d;
  w.braceTo[d * 4] = a;
  w.stepOnce();
  expect(w.events.breaks).toEqual([{ mother: b, daughter: c, weight: 2, extension: 22, limit: 21, left: 2, right: 2 }]);
  expect(w.bodySizes()).toEqual([2, 2]);
  expect([w.mode[b], w.mode[c], w.mother[c], w.braceTo[a * 4], w.braceTo[d * 4]]).toEqual([1, 0, -1, -1, -1]);
  expect([a,b,c,d].map(s => w.store[s])).toEqual([100,100,100,100]);
  expect([w.cellDeaths, w.releases, w.splits]).toEqual([0,0,0]);
  w.checkInvariants();
  const boundary = line([85, 21, 85]).w;
  boundary.stepOnce();
  expect(boundary.events.breaks).toEqual([]);
  const control = line([64, 22, 64], true).w;
  control.stepOnce();
  expect(control.events.breaks).toEqual([]);
});

it('settles simultaneous breaks from one snapshot and gives a detached root priority', () => {
  const { w, slots } = line([86, 22, 86]);
  w.stepOnce();
  expect(w.events.breaks.map(b => b.limit).sort()).toEqual([21, 85, 85]);
  expect(slots.map(c => w.mode[c])).toEqual([0,0,0,0]);
  expect(w.bodySizes()).toEqual([1,1,1,1]);
  w.stepOnce();
  expect(w.events.breaks).toEqual([]);
  w.checkInvariants();
});

it('shows the entire original body even when another fragment breaks off in the same step', () => {
  const { w, slots } = line([0, 100, 0, 100], true);
  const watch = new SplitWatch(w);
  watch.tick(true, false);
  const f = watch.film!;
  expect(f.shots[0].cells.map(c => c.id)).toEqual(slots.map(c => w.cid[c]));
  expect(f.sides.get(w.cid[slots[4]])).toBe(0);
  expect(f.shots[1].cells).toHaveLength(5);
  expect(f.shots[1].cells.find(c => c.id === w.cid[slots[4]])?.parent).toBe(0);
});

it('never labels a subsequent break of a fragment as a repeat by the entire side', () => {
  const { w, slots } = line([0, 100, 0, 0, 0, 0], true);
  const watch = new SplitWatch(w);
  watch.tick(true, false);
  expect(w.bodySizes()).toEqual([2, 5]);
  w.x[slots[6]] += 100;
  watch.tick(true, false);
  expect(w.bodySizes()).toEqual([2, 4, 1]);
  for (const slot of slots.slice(4)) w.x[slot] += 100;
  watch.tick(true, false);
  expect(w.events.breaks).toMatchObject([{ left: 2, right: 2 }]);
  expect(watch.film!.later).toEqual([]);
});

it('tracks two independent third splits from the same gold branch', () => {
  const watch = new SplitWatch(splitWorld(1, false, 'bite'));
  for (let t = 0; t < 425; t++) watch.tick(true, false, { step: 185, daughter: 111, duration: 240 });
  const f = watch.film!;
  expect(f.later.map(e => [e.step, e.generation, e.side, e.initial, e.cut.left, e.cut.right])).toEqual([
    [267, 2, 1, 4, 2, 5], [276, 3, 1, 2, 2, 2], [389, 3, 1, 5, 3, 3],
  ]);
  const [parent, left, right] = f.later;
  expect([...left.ids]).toEqual([65, 82, 308, 310]);
  expect([...right.ids].sort((a, b) => a - b)).toEqual([93, 100, 237, 248, 285, 365]);
  expect([...parent.ids].every(id => left.ids.has(id) !== right.ids.has(id))).toBe(true);
  expect(right.ids.has(370)).toBe(false); // Born after the break at 389.
  watch.world.checkInvariants();
});

it('selects the right link when two bodies divide at step 188 and follows only the growing branch', () => {
  const watch = new SplitWatch(splitWorld(2, false, 'fast'));
  for (let t = 0; t < 698; t++) watch.tick(true, false, { step: 188, daughter: 103, duration: 510 });
  expect(watch.film!.later.map(e => [e.generation, e.step, e.daughter])).toEqual([
    [2, 395, 216], [3, 471, 92], [4, 680, 208],
  ]);
});

it('reserves a distinct checkpoint version for breakable bonds', () => {
  const saved = keepWorld(line([85, 22, 85]).w);
  const length = new DataView(saved.buffer).getUint32(0, true);
  const header = new TextDecoder().decode(saved.subarray(4, 4 + length));
  expect(JSON.parse(header).what).toBe('soft-roam-kept-2');
  saved.set(new TextEncoder().encode(header.replace('soft-roam-kept-2', 'soft-roam-kept-1')), 4);
  expect(() => wakeWorld(saved)).toThrow(/not a kept/);
});

it.each([false, true])('follows both pieces through uninterrupted growth and another split (equal %s)', equal => {
  const watch = new SplitWatch(splitWorld(1, equal, 'bite'));
  for (let t = 0; t < 507; t++) watch.tick(true, false, { step: 267, duration: 240 });
  const f = watch.film!;
  expect(f.later.map(e => [e.step, e.side, e.cut.left, e.cut.right])).toEqual([[276, 1, 2, 2], [389, 2, 3, 3]]);
  expect(f.rebuilt).toEqual({ step: 274, daughter: 308, broke: 276 });
  expect(f.shots.filter(s => s.phase).map(s => [s.step, s.phase,
    ...[1, 2].map(side => s.cells.filter(c => f.sides.get(c.id) === side).length)])).toEqual([
    [267, 'break', 2, 5], [276, 'break', 4, 5], [389, 'break', 5, 6], [389, 'growth', 5, 7],
  ]);
  for (const event of f.later) {
    const before = f.shots.find(s => s.step === event.step - 1)!;
    expect(before.cells.find(c => c.id === event.daughter)?.parent).toBeGreaterThan(0);
    expect(before.cells.filter(c => f.sides.get(c.id) === event.side && !c.parent)).toHaveLength(1);
  }
  watch.world.checkInvariants();
});

it('keeps the new plan bits through mutation and resuming, without mixing them with kinds', () => {
  const w = splitWorld(1, false);
  w.advance(1200);
  w.checkInvariants();
  expect(w.plans.slice(2).some(p => p.some(e => (e >>> 12) !== 7))).toBe(true);
  for (let i = 2; i < w.plans.length; i++) {
    const prev = w.plans[w.planParent[i]];
    expect(w.plans[i].filter((e, m) => e !== prev[m])).toHaveLength(1);
  }
  const saved = keepWorld(w);
  const twin = wakeWorld(saved).world;
  expect(() => wakeWorld(saved, { bondStretch: undefined })).toThrow(/bondStretch/);
  w.advance(100);
  twin.advance(100);
  expect(w.digest()).toBe(twin.digest());
  expect(() => new SoftRoamWorld({ ...w.cfg, kinds: true })).toThrow(/bondStretch/);
  expect(() => new SoftRoamWorld({ ...w.cfg, heal: true })).toThrow(/bondStretch/);
  expect(() => new SoftRoamWorld({ ...w.cfg, bondStretch: 0 })).toThrow(/bondStretch/);
  expect(() => new SoftRoamWorld({ ...defaultSoftRoamConfig(), equalBonds: true })).toThrow(/equalBonds/);
});

it('captures a split with both pieces alive and keeps playback separate from the evolving world', () => {
  const watch = new SplitWatch(splitWorld(1, false));
  for (let t = 0; t < 600; t++) {
    const done = watch.tick(true, false);
    expect(watch.world.census().residual).toBe(0);
    if (done) break;
  }
  const f = watch.film!;
  expect(f.step).toBe(124);
  expect(f.shots.find(s => s.step === f.step)?.cells.find(c => c.id === f.b)?.parent).toBe(0);
  expect(f.shots.some(s => s.step < f.step && s.cells.some(c => c.id === f.b && c.parent === f.a))).toBe(true);
  const end = f.shots.length;
  for (let i = 0; i < 6; i++) watch.tick(false, false);
  expect(f.shots).toHaveLength(end);
  watch.world.checkInvariants();
});
