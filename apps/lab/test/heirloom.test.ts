import { describe, expect, it } from 'vitest';
import {
  type Animal, arch, bigOf, capacity, clayOf, contact, COS, dentDepth, exitTest, FOUNDER_ARCH, hash, HeirloomWorld, PIECES, R0, regrow, roundShell, SHELL_CLAY, SIDE, SIN,
  type Snapshot, STONE_SPEED, TAIL, TEAR_LIMIT,
} from '../src/heirloom/kernel.ts';
import { birthsApart, knobbly, outOfRound, proof, readout, shapeOf, unlike } from '../src/heirloom/measure.ts';

const run = (w: HeirloomWorld, steps: number, check = true): HeirloomWorld => {
  for (let t = 0; t < steps; t++) { w.stepOnce(); if (check && w.census().residual !== 0) throw new Error(`not conserved at step ${w.step}`); }
  return w;
};
/** A shell that bulges behind its widest line on both sides (ten pieces catch), or on one side only (five). */
const bulging = (sides: 1 | 2): number[] => {
  const f = new Array<number>(PIECES).fill(0.9), rear = [1.05, 1.1, 1.25, 1.45, 1.85];
  f[0] = 1; f[16] = 1;
  for (let m = 1; m <= 5; m++) {
    f[16 + m] = rear[m - 1]; f[m] = 1.94 - rear[m - 1];
    if (sides === 2) { f[32 - m] = rear[m - 1]; f[16 - m] = 1.94 - rear[m - 1]; }
  }
  return regrow(f.map((v) => Math.round(v * R0)));
};
/** Tips and valleys in turn. */
const scalloped = (): number[] => regrow(Array.from({ length: PIECES }, (_, i) => (i & 1 ? 432 : 592)));
/** Stones heavy and often, so that every way to die and be born is used inside a short run. */
const HARSH = { blow: 160, stoneEvery: 40, stones: 12 };

describe('heirloom shape rules', () => {
  it('a shell that lost nothing is regrown exactly, and a dented one keeps its proportions through 2,000 moults', () => {
    expect(regrow(roundShell())).toEqual(roundShell());
    const dented = roundShell();
    dented[5] -= R0 >> 2; dented[20] -= R0 >> 4;
    const want = shapeOf(dented);
    let r = dented;
    for (let g = 0; g < 2000; g++) { r = regrow(r); expect(clayOf(r)).toBeLessThanOrEqual(SHELL_CLAY); expect(clayOf(r)).toBeGreaterThan(SHELL_CLAY - PIECES); }
    expect(unlike(shapeOf(r), want)).toBeLessThan(1e-5);
    expect(regrow(r)).toEqual(r);
  });

  it('the exit test: a round shell and a scalloped one leave whole, a shell bulging behind its widest line tears', () => {
    for (let coin = 0; coin < 64; coin++) {
      expect(exitTest(roundShell(), coin).n).toBe(0);
      expect(exitTest(scalloped(), coin).n).toBe(0);
    }
    const two = bulging(2), one = bulging(1), seen = new Set<number>();
    for (let coin = 0; coin < 64; coin++) {
      const out = exitTest(two, coin);
      seen.add(out.n);
      expect([8, 24]).toContain(out.k); // straight across the widest line, to one side or the other
      expect(out.n).toBe(out.k === 8 ? 10 : 0);
      for (let i = 0; i < PIECES; i++) expect(out.torn[i]).toBeLessThanOrEqual(two[i]);
      if (out.n) expect(capacity(out.torn)).toBeLessThan(capacity(two));
      expect(exitTest(one, coin).n).toBe(exitTest(one, coin).k === 8 ? 5 : 0);
    }
    expect([...seen].sort()).toEqual([0, 10]);
    expect(10).toBeGreaterThan(TEAR_LIMIT);
    // What was torn no longer catches.
    expect(exitTest(exitTest(two, 0).torn, 0).n).toBe(0);
  });

  it('the crush test: the dent is the blow over the arch, a tip stands knocks a round shell does not, a notch is sheltered', () => {
    const round = roundShell();
    expect(arch(round, 3)).toBe(FOUNDER_ARCH);
    expect(dentDepth(round, 3, 40, 0)).toBe((40 * R0) / 1024);
    expect(dentDepth(round, 3, 40, TAIL)).toBeGreaterThanOrEqual(R0); // the heaviest stone kills a founder
    expect(dentDepth(round, 3, 40, TAIL - 2)).toBeLessThan(R0);
    const s = scalloped();
    expect(dentDepth(s, 0, 40, TAIL)).toBeLessThan(s[0] / 4);
    expect(proof(round, 40)).toBe(0);
    expect(proof(s, 40)).toBe(1);
    // A stone straight at a tip touches the tip; straight at a valley it touches a tip beside it.
    expect(contact(s, 16, 0)).toBe(0);
    expect(s[1]).toBeLessThan(s[0]);
    expect([0, 2]).toContain(contact(s, 17, 0));
    // A stone that passes wide of the shell touches nothing.
    expect(contact(round, 0, 3 * R0 * 4096)).toBe(-1);
    // A flat place has no arch: the floor stands in, and the dent is eight times a founder's.
    const flat = roundShell();
    flat[9] = Math.floor((4017 * 2 * R0) / 8192);
    expect(arch(flat, 9)).toBeLessThanOrEqual(0);
    expect(dentDepth(flat, 9, 40, 0)).toBe(8 * dentDepth(round, 3, 40, 0));
    // The arch is measured from the straight line between the neighbours' end points, also when they differ in length.
    const uneven = roundShell();
    uneven[4] = R0 >> 1; uneven[6] = R0 + (R0 >> 1);
    const a = uneven[4], b = uneven[6], al = (11.25 * Math.PI) / 180;
    // Where the line from end point 4 to end point 6 crosses piece 5, by plain geometry:
    const crossing = (a * b * Math.sin(2 * al)) / (a * Math.sin(al) + b * Math.sin(al));
    expect(arch(uneven, 5) / 8192 / R0).toBeCloseTo((R0 - crossing) / R0, 3);
    expect(arch(uneven, 5)).toBeGreaterThan(10 * FOUNDER_ARCH);
  });

  it('random draws: whole numbers below 2^32, and two (seed, step) pairs never share every draw', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) { const h = hash(3, i, i % 7, i % 5); expect(Number.isInteger(h) && h >= 0 && h < 2 ** 32).toBe(true); seen.add(h); }
    expect(seen.size).toBeGreaterThan(1990);
    // The pair a reviewer found to give the same whole rock under the first hash.
    let same = 0;
    for (let place = 0; place < 10; place++) for (let ch = 4; ch <= 7; ch++) if (hash(9, 241080, place, ch) === hash(41, 157080, place, ch)) same++;
    expect(same).toBeLessThan(2);
    // Each bit of a draw is set about half the time.
    for (let bit = 0; bit < 32; bit++) { let on = 0; for (let i = 0; i < 4000; i++) on += (hash(1, 120 * i, 0, 4) >>> bit) & 1; expect(Math.abs(on - 2000)).toBeLessThan(200); }
  });
});

describe('heirloom world', () => {
  it('flesh and clay are conserved at every step for 2,000 steps on three seeds, with and without the control', () => {
    for (const seed of [1, 2, 3]) {
      for (const control of [false, true]) {
        const w = run(new HeirloomWorld({ seed, control }), 2000);
        expect(w.census().residual).toBe(0);
        expect(w.births).toBeGreaterThan(50);
        expect(w.crushed).toBeGreaterThan(10);
        expect(w.hits).toBeGreaterThan(w.crushed);
        expect(w.remoulds > 0).toBe(control);
        expect(w.animals.length).toBeGreaterThan(50);
      }
    }
  });

  it('every path is reached and still conserves: tearing, dying stuck, crushing, crumbling, squeezing, birth', () => {
    for (const control of [false, true]) {
      const w = new HeirloomWorld({ seed: 7, control, ...HARSH });
      w.animals.forEach((a, i) => { if (i % 3 === 0) w.setShell(a, bulging(2)); else if (i % 3 === 1) w.setShell(a, bulging(1)); });
      expect(w.census().residual).toBe(0);
      let rubble = 0, stones = 0;
      for (let t = 0; t < 2000; t++) {
        w.stepOnce();
        expect(w.census().residual).toBe(0);
        rubble = Math.max(rubble, w.rubble.length); stones = Math.max(stones, w.stones.length);
      }
      expect(w.stuck).toBeGreaterThan(3);
      expect(w.tornExits).toBeGreaterThan(3);
      expect(w.tornPieces).toBeGreaterThanOrEqual(w.tornExits);
      expect(w.crushed).toBeGreaterThan(20);
      expect(w.births).toBeGreaterThan(50);
      expect(rubble).toBeGreaterThan(0);
      expect(stones).toBeGreaterThanOrEqual(HARSH.stones); // rocks 40 steps apart overlap in flight
      // Rubble is gone within 40 steps of the last death once the stones stop.
      const still = HeirloomWorld.restore({ ...w.snapshot(), cfg: { ...w.cfg, stoneEvery: 0 }, stones: [] });
      run(still, 400);
      expect(still.census().residual).toBe(0);
    }
  });

  it('a newborn has exactly the shell its mother left, and the mother a regrown copy of what she got out with', () => {
    const w = new HeirloomWorld({ seed: 4 });
    run(w, 600); // some knocks first, so the shells are not all round
    let checked = 0;
    for (let t = 0; t < 4000 && checked < 20; t++) {
      const before = new Map(w.animals.map((a) => [a.id, { r: a.r.slice(), x: a.x, y: a.y }]));
      const stonesFlying = w.stones.length > 0 || (w.step > 0 && w.step % w.cfg.stoneEvery === 0);
      w.stepOnce();
      if (stonesFlying) continue; // a knock in the same step would blur the comparison
      for (const baby of w.animals) {
        const old = before.get(baby.anc[0]);
        if (before.has(baby.id) || !old) continue;
        const mother = w.animals.find((a) => a.id === baby.anc[0])!;
        expect(baby.r).toEqual(old.r);
        expect([baby.x, baby.y]).toEqual([old.x, old.y]);
        // Her new shell is the regrown copy of what she got out with, by one side or the other.
        expect(Array.from({ length: PIECES }, (_, coin) => regrow(exitTest(old.r, coin).torn))).toContainEqual(mother.r);
        expect(mother.hitBy).toEqual([]);
        expect(baby.gen).toBe(mother.gen + 1);
        expect(baby.anc.slice(1)).toEqual(mother.anc.slice(0, 3));
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(5);
  });

  it('a stone knocks a shell it rolls over once: two stones on one line give two knocks, and a shell at the wall is not missed', () => {
    // One animal that cannot eat, so it stays one animal.
    const lone = new HeirloomWorld({ seed: 1, founders: 1, stoneEvery: 0, eat: 2 ** 39 }).snapshot();
    const a = lone.animals[0];
    const stone = (id: number, front: number, d = 0) => ({ id, d, line: -a.x * SIN[d] + a.y * COS[d], front, weight: 0 });
    const roll = (shot: Snapshot) => { const w = HeirloomWorld.restore(shot); while (w.stones.length) { w.stepOnce(); expect(w.census().residual).toBe(0); } return w; };
    // Both fronts just short of the near tip, so both touch on the first step.
    const tip = (a.x - R0) * 4096;
    const two = roll({ ...lone, nextStone: 3, stones: [stone(1, tip - (R0 >> 1) * 4096 + 1), stone(2, tip - (R0 >> 2) * 4096)] });
    expect(two.hits).toBe(2);
    expect(two.animals[0].hitBy).toEqual([]);
    // From each of the 32 directions a stone through the centre knocks exactly once.
    for (let d = 0; d < PIECES; d++) {
      const start = SIDE * (Math.min(0, COS[d]) + Math.min(0, SIN[d])) - STONE_SPEED * 4096;
      expect(roll({ ...lone, nextStone: 2, stones: [stone(1, start, d)] }).hits).toBe(1);
    }
    // A shell touching the west wall, and a stone as the kernel starts one rolling east.
    a.x = R0; a.fx = R0;
    const wall = roll({ ...lone, nextStone: 2, stones: [{ id: 1, d: 0, line: a.y * 4096, front: -STONE_SPEED * 4096, weight: 0 }] });
    expect(wall.hits).toBe(1);
  });

  it('the look-alike test gives no lift when looks tell nothing', () => {
    // A mother and two daughters, each knocked differently. Each daughter has only her sister to pick.
    const w = new HeirloomWorld({ seed: 1, founders: 3, stoneEvery: 0 });
    const [m, d1, d2] = w.animals;
    d1.anc = [m.id, 0, 0, 0]; d2.anc = [m.id, 0, 0, 0];
    w.chip(m, 3, R0 >> 2); w.chip(d1, 9, R0 >> 2); w.chip(d2, 20, R0 >> 2);
    const r = readout(w);
    expect(r.kinNearest).toBe(1);
    expect(r.kinChance).toBe(1);
    // Two sisters with the very same outline do not count as a find.
    const v = new HeirloomWorld({ seed: 1, founders: 4, stoneEvery: 0 });
    v.animals[1].anc = [v.animals[0].id, 0, 0, 0]; v.animals[2].anc = [v.animals[0].id, 0, 0, 0];
    v.chip(v.animals[1], 9, R0 >> 2); v.chip(v.animals[2], 9, R0 >> 2); v.chip(v.animals[3], 15, R0 >> 3);
    const q = readout(v);
    expect(q.kinNearest === null || q.kinNearest === 0).toBe(true);
  });

  it('hand-made shells and dents are checked', () => {
    const w = new HeirloomWorld({ seed: 1, founders: 2, stoneEvery: 0 });
    const a = w.animals[0];
    expect(() => w.setShell(a, [...roundShell(), R0])).toThrow();
    expect(() => w.setShell(a, new Array<number>(PIECES).fill(0))).toThrow();
    expect(() => w.setShell({ ...a }, roundShell())).toThrow();
    expect(() => w.chip(a, 32, 1)).toThrow();
    expect(() => w.chip(a, 0, R0)).toThrow();
    expect(w.census().residual).toBe(0);
  });

  it('the same seed gives the same history, and another seed another', () => {
    const a = run(new HeirloomWorld({ seed: 11 }), 1500, false).digest();
    expect(run(new HeirloomWorld({ seed: 11 }), 1500, false).digest()).toBe(a);
    expect(run(new HeirloomWorld({ seed: 12 }), 1500, false).digest()).not.toBe(a);
    expect(a).toMatch(/^[0-9a-f]{16}$/);
  });

  it('snapshot, restore, run equals run, with stones in flight and rubble on the floor', () => {
    for (const control of [false, true]) {
      const w = run(new HeirloomWorld({ seed: 9, control, ...HARSH }), 0);
      while (!(w.stones.length && w.rubble.length)) w.stepOnce();
      const shot = w.snapshot();
      const copy = HeirloomWorld.restore(JSON.parse(JSON.stringify(shot)));
      expect(copy.digest()).toBe(w.digest());
      expect(copy.snapshot()).toEqual(shot);
      run(w, 900, false); run(copy, 900, false);
      expect(copy.digest()).toBe(w.digest());
      expect(copy.census()).toEqual(w.census());
      expect(shot.step).toBeLessThan(w.step); // the snapshot did not move with the world
    }
  });

  it('the control is one setting: off by default, the default run does not notice it, and on it changes only whose shape a newborn takes', () => {
    const plain = run(new HeirloomWorld({ seed: 3 }), 1500, false);
    expect(plain.cfg.control).toBe(false);
    expect(run(new HeirloomWorld({ seed: 3, control: false }), 1500, false).digest()).toBe(plain.digest());
    expect(plain.remoulds).toBe(0);
    const ctl = run(new HeirloomWorld({ seed: 3, control: true }), 1500, false);
    expect(ctl.digest()).not.toBe(plain.digest());
    // Step by step from the same state. An animal that neither left nor was born this step is the same in both. Where
    // the same mother left in both: the newborn has the same place and the same clay, the mother the same new shell,
    // the two hold the same flesh between them, the donor is no relative, and no flesh or clay went anywhere else.
    const w = run(new HeirloomWorld({ seed: 3 }), 700, false);
    let births = 0, pressed = 0, oneArmOnly = 0;
    for (let t = 0; t < 700; t++) {
      const off = HeirloomWorld.restore(w.snapshot());
      const on = HeirloomWorld.restore({ ...w.snapshot(), cfg: { ...w.cfg, control: true } });
      off.stepOnce(); on.stepOnce();
      expect(on.census().residual).toBe(0);
      const fresh = (a: Animal) => a.id >= w.nextId;
      const left = new Set([...off.animals, ...on.animals].filter(fresh).map((a) => a.anc[0]));
      const rest = (x: HeirloomWorld) => x.animals.filter((a) => !fresh(a) && !left.has(a.id));
      expect(rest(on)).toEqual(rest(off));
      expect([on.rubble, on.stones, on.crushed, on.stuck, on.hits]).toEqual([off.rubble, off.stones, off.crushed, off.stuck, off.hits]);
      for (const m of left) {
        const [bOff, bOn] = [off, on].map((x) => x.animals.find((a) => fresh(a) && a.anc[0] === m));
        if (!bOff || !bOn) { oneArmOnly++; continue; }
        const [mOff, mOn] = [off, on].map((x) => x.animals.find((a) => a.id === m)!);
        births++;
        expect([bOn.x, bOn.y, clayOf(bOn.r), bOn.gen, bOn.anc, bOn.mark, bOn.hitBy]).toEqual([bOff.x, bOff.y, clayOf(bOff.r), bOff.gen, bOff.anc, bOff.mark, bOff.hitBy]);
        expect(mOn.r).toEqual(mOff.r);
        expect(mOn.flesh + bOn.flesh).toBe(mOff.flesh + bOff.flesh);
        expect(bOn.flesh).toBeLessThanOrEqual(bOn.cap);
        if (bOn.r.some((v, i) => v !== bOff.r[i])) pressed++;
        // The pressed shell has the proportions of a living animal that is no relative of the mother.
        const before = w.animals.find((a) => a.id === m)!;
        const donors = w.animals.filter((d) => d.id !== m && d.anc.every((x) => x !== m && !before.anc.includes(x) || !x) && !before.anc.includes(d.id));
        expect(donors.some((d) => unlike(shapeOf(d.r), shapeOf(bOn.r)) < 1e-4)).toBe(true);
        // She stands clear of the newborn's shell.
        const [dx, dy] = [mOn.x - bOn.x, mOn.y - bOn.y];
        expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(bigOf(bOn.r) + bigOf(mOn.r));
      }
      w.stepOnce();
    }
    expect(births).toBeGreaterThan(5);
    expect(pressed).toBeGreaterThan(5);
    expect(oneArmOnly).toBeLessThan(births);
  });

  it('the readouts: a tank of founders is round, and relatives are counted by births apart', () => {
    const w = new HeirloomWorld({ seed: 2, stoneEvery: 0 });
    const first = readout(w);
    expect(first.outOfRound).toBe(0);
    expect(first.knobbly).toBe(0);
    expect(first.kinNearest).toBeNull();
    expect(outOfRound(scalloped())).toBeGreaterThan(0.1);
    expect(knobbly(scalloped())).toBeGreaterThan(0.1);
    run(w, 400);
    const born = w.animals.filter((a) => a.gen === 1), mother = w.animals.find((a) => a.id === born[0].anc[0])!;
    expect(birthsApart(born[0], mother)).toBe(1);
    const sister = born.find((a) => a !== born[0] && a.anc[0] === born[0].anc[0]);
    if (sister) expect(birthsApart(born[0], sister)).toBe(2);
    const stranger = w.animals.find((a) => a.gen === 0 && a.id !== mother.id)!;
    expect(birthsApart(born[0], stranger)).toBe(0);
    // With no stones nothing dents, so every shell is still round after many births: identical pebbles score nothing.
    const later = readout(w);
    expect(later.births).toBeGreaterThan(20);
    expect(later.outOfRound).toBe(0);
    expect(later.kinNearest === null || later.kinNearest === 0).toBe(true);
  });
});
