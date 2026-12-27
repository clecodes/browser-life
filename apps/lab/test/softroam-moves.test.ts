import { describe, expect, it } from 'vitest';
import { foundSoftRoam } from '../src/softroam/view.ts';
import { keepWorld, wakeWorld } from '../src/softroam/keep.ts';
import { BODIES_WORLD } from '../src/softroam/inner.ts';
import { defaultSoftRoamConfig, MOVES_IN, MOVES_ROWS, MOVES_SENSES, MOVES_W, movesActive, planEntry, SOFT_U, softRoamCos, softRoamSin, type SoftRoamConfig, SoftRoamWorld } from '../src/softroam/kernel.ts';

/**
 * Soft Roam moves (2026-12-26, docs/moves-2026-12-26/PROMPT.md): what a cell does is inherited as a network from what it senses to turn and go, and the three
 * movement genes are out of play. First that the still network changes nothing, then small hand-built worlds, then heredity and keeping.
 */

const U = SOFT_U;
const S = (name: (typeof MOVES_SENSES)[number]): number => MOVES_SENSES.indexOf(name);
const R = (name: (typeof MOVES_ROWS)[number]): number => MOVES_ROWS.indexOf(name);
const net = (set: Array<[row: (typeof MOVES_ROWS)[number], sense: (typeof MOVES_SENSES)[number], weight: number]>): number[] => {
  const w = new Array<number>(MOVES_W).fill(0);
  for (const [r, i, v] of set) w[R(r) * MOVES_IN + S(i)] = v;
  return w;
};

/** The dangerous dish from identical founders with the chase gene at 0. */
function dish(seed: number, over: Partial<SoftRoamConfig>): SoftRoamWorld {
  const w = foundSoftRoam({ seed, start: 'inner', overrides: { ...BODIES_WORLD, ...over } });
  for (let c = 0; c < w.cap; c++) if (w.alive[c]) w.genes[c * 5] = 0;
  return w;
}

/** A small world where nothing happens unless a test says so: no food, no upkeep, no hashed turns, no swallowing, no division. */
const quiet = (over: Partial<SoftRoamConfig> = {}): SoftRoamConfig => ({
  ...defaultSoftRoamConfig(),
  size: 16, matter: 700_000, maxCells: 64, startPatches: 0, patchEvery: 1_000_000, mut: 0, planMut: 0, leakSide: 0, leakCell: 0, moveCost: 0,
  life: undefined, compost: undefined, turnMax: 0, minStore: 1, flow: 1 / 1024,
  jobs: true, jobMut: 0, traitMut: 0, gulpRate: 0, jobSwim: 16, birthStore: 30, moves: 1, movesMut: 0,
  ...over,
});
const rest = (w: SoftRoamWorld): number => w.addPlan(Array.from({ length: 16 }, (_, m) => planEntry(8, 0, m)));
function put(w: SoftRoamWorld, x: number, y: number, store: number, weights?: number[], heading = 0): number {
  const c = w.found(x, y, [0, 64, -512, 0, 0], 1, store, rest(w));
  expect(c).toBeGreaterThanOrEqual(0);
  w.heading[c] = heading;
  if (weights) w.setMoves(c, weights);
  return c;
}

describe('soft roam moves: the still network', () => {
  it('moves the dish exactly as the dish without the key whose founders have chase 0 and whose genes are not miscopied', () => {
    const plain = dish(1, { mut: 0 });
    const one = dish(1, { mut: 0, moves: 1, movesMut: 0 });
    const two = dish(1, { mut: 0, moves: 2, movesMut: 0 });
    for (let s = 0; s < 12; s++) {
      plain.advance(100); one.advance(100); two.advance(100);
      expect(one.digest(false)).toBe(plain.digest(false));
      expect(two.digest(false)).toBe(plain.digest(false));
      expect(one.census()).toEqual(plain.census());
    }
    expect(plain.census().cells).toBeGreaterThan(30);
    expect(plain.census().residual).toBe(0);
  });

  it('holds the three movement genes while the gene copy errors are on, where the dish without the key lets them drift', () => {
    const w = dish(2, { moves: 1 });
    const plain = dish(2, {});
    w.advance(1500); plain.advance(1500);
    const moved = (x: SoftRoamWorld): number => { let n = 0; for (let c = 0; c < x.cap; c++) if (x.alive[c] && (x.genes[c * 5] !== 0 || x.genes[c * 5 + 1] !== 64 || x.genes[c * 5 + 2] !== -256)) n++; return n; };
    expect(moved(w)).toBe(0);
    expect(moved(plain)).toBeGreaterThan(0);
    expect(w.census().residual).toBe(0);
  });

  it('numb: networks change by copy errors and the dish still moves as if they were still', () => {
    const still = dish(3, { mut: 0, moves: 1, movesMut: 0 });
    const numb = dish(3, { mut: 0, moves: 1, movesMut: 1, armNumb: true });
    for (let s = 0; s < 8; s++) {
      still.advance(100); numb.advance(100);
      expect(numb.digest(false)).toBe(still.digest(false));
    }
    let changed = 0;
    for (let c = 0; c < numb.cap; c++) if (numb.alive[c] && numb.movesW.subarray(c * MOVES_W, (c + 1) * MOVES_W).some((v) => v !== 0)) changed++;
    expect(changed).toBeGreaterThan(20);
    expect(numb.digest()).not.toBe(still.digest());
  });

  it('with copy errors obeyed the dish parts from the still one, and matter stays exact', () => {
    const still = dish(3, { mut: 0, moves: 1, movesMut: 0 });
    const live = dish(3, { mut: 0, moves: 1, movesMut: 1 });
    still.advance(800); live.advance(800);
    expect(live.digest(false)).not.toBe(still.digest(false));
    expect(live.census().residual).toBe(0);
    live.checkInvariants();
  });
});

describe('soft roam moves: one cell', () => {
  it('turn: the heading moves by 16 * turn / 127 a step, the remainder kept, at most 16', () => {
    const w = new SoftRoamWorld(quiet());
    const a = put(w, 4 * U, 4 * U, 40, net([['turn', 'one', 16]])); // turn = trunc(16 * 127 / 64) = 31, so 496 / 127 a step: 39 in ten steps
    const b = put(w, 12 * U, 12 * U, 40, net([['turn', 'one', -127]])); // turn = -127 (held), so -16 a step
    const c = put(w, 4 * U, 12 * U, 40);
    const weak = put(w, 12 * U, 4 * U, 40, net([['turn', 'one', 1]])); // turn = trunc(127 / 64) = 1: 16 / 127 a step, one of 1024 in eight steps
    w.advance(10);
    expect(w.movesTurn[a]).toBe(31);
    expect(w.heading[a]).toBe(39);
    expect(w.movesTurn[weak]).toBe(1);
    expect(w.heading[weak]).toBe(1);
    expect(w.movesRest[weak]).toBe(160 - 127);
    expect(w.heading[b]).toBe((1024 - 160) & 1023);
    expect(w.heading[c]).toBe(0);
  });

  it('go: 0 thrusts as the drive gene says, 127 in full, -127 not at all, and the price follows the thrust', () => {
    const far = (go: number, moveCost = 0): { dx: number; paid: number } => {
      const w = new SoftRoamWorld(quiet({ moveCost }));
      const c = put(w, 2 * U, 8 * U, 60, go === 0 ? undefined : net([['go', 'one', go]]));
      const x0 = w.x[c];
      w.advance(20);
      return { dx: w.dlt(x0, w.x[c]), paid: 60 - w.store[c] };
    };
    const base = far(0), full = far(127), none = far(-127), half = far(32);
    expect(none.dx).toBe(0);
    expect(base.dx).toBeGreaterThan(0);
    expect(full.dx).toBeGreaterThan(6 * base.dx);
    expect(half.dx).toBeGreaterThan(base.dx);
    expect(half.dx).toBeLessThan(full.dx);
    // What a step of thrust costs is what it cost before: moveCost times the thrust over 1024 (here 1 a step in full, so 20, and about an eighth of it at the drive gene's 128).
    const fullPaid = far(127, 1).paid, basePaid = far(0, 1).paid;
    expect(fullPaid).toBeGreaterThanOrEqual(17); // the swim job of a founder yields a little under the whole thrust
    expect(fullPaid).toBeLessThanOrEqual(20);
    expect(basePaid).toBeGreaterThanOrEqual(1);
    expect(basePaid).toBeLessThanOrEqual(5);
    expect(far(-127, 1).paid).toBeLessThanOrEqual(0); // nothing paid for moving (the light job may have earned a little)
  });

  it('go: the still network thrusts exactly as the world without the key at chase 0', () => {
    const w = new SoftRoamWorld(quiet());
    const v = new SoftRoamWorld(quiet({ moves: undefined, movesMut: undefined }));
    const a = put(w, 2 * U, 8 * U, 60, undefined, 100);
    const b = put(v, 2 * U, 8 * U, 60, undefined, 100);
    w.advance(50); v.advance(50);
    expect([w.x[a], w.y[a]]).toEqual([v.x[b], v.y[b]]);
  });
});

describe('soft roam moves: senses', () => {
  it('reads what holds more and what holds less by where it is, ahead and to the side of the heading', () => {
    const w = new SoftRoamWorld(quiet({ jobSwim: 0 }));
    const small = put(w, 8 * U, 8 * U, 10, undefined, 0); // heading east
    const big = put(w, 8 * U, 10 * U, 60, undefined, 256); // two tiles south of it, heading south
    w.advance(1);
    const of = (c: number, s: (typeof MOVES_SENSES)[number]): number => w.movesSense[c * MOVES_IN + S(s)];
    // One cell holding 50 more, one tile inside the reach of three: 50 / 60 * 1 / 3 of 127 = 35, straight to the side that a positive turn turns toward.
    expect(of(small, 'moreSide')).toBe(35);
    expect(of(small, 'moreAhead')).toBe(0);
    expect(of(small, 'lessSide')).toBe(0);
    expect(of(small, 'lessAhead')).toBe(0);
    // The big one sees it straight behind, as holding less.
    expect(of(big, 'lessAhead')).toBe(-35);
    expect(of(big, 'lessSide')).toBe(0);
    expect(of(big, 'moreAhead')).toBe(0);
    expect(of(small, 'pressed')).toBe(0);
    expect(of(small, 'one')).toBe(127);
    expect(of(small, 'inside')).toBe(0);
    // Fullness as the pulse reads it: (store - minStore) * 254 / (2 birthStore - minStore) - 127.
    expect(of(small, 'full')).toBe(Math.floor(((10 - 1) * 254) / (60 - 1)) - 127);
    expect(of(big, 'full')).toBe(127);
  });

  it('a positive weight from a side slope turns the heading toward that side', () => {
    const w = new SoftRoamWorld(quiet({ jobSwim: 0 }));
    const a = put(w, 8 * U, 8 * U, 10, net([['turn', 'moreSide', 127]]), 0);
    put(w, 8 * U, 10 * U, 60, undefined, 0);
    w.advance(20);
    // South is a quarter turn on from east (256 of 1024): the heading has gone toward it and stopped short of passing it.
    expect(w.heading[a]).toBeGreaterThan(100);
    expect(w.heading[a]).toBeLessThanOrEqual(256 + 16);
  });

  it('pressed counts cells of other bodies within touch, and the food scent is read ahead when the food is ahead', () => {
    const w = new SoftRoamWorld(quiet({ jobSwim: 0 }));
    const a = put(w, 8 * U, 8 * U, 30, undefined, 0);
    put(w, 9 * U + 100, 8 * U, 30, undefined, 0);
    w.advance(1);
    expect(w.movesSense[a * MOVES_IN + S('pressed')]).toBe(42);
    const v = new SoftRoamWorld(quiet({ jobSwim: 0 }));
    const c = put(v, 4 * U + 512, 8 * U + 512, 30, undefined, 0);
    v.food[8 * 16 + 9] = 400;
    v.reservoir -= 400;
    v.advance(30);
    expect(v.movesSense[c * MOVES_IN + S('foodAhead')]).toBeGreaterThan(20);
    expect(Math.abs(v.movesSense[c * MOVES_IN + S('foodSide')])).toBeLessThan(8);
    expect(v.census().residual).toBe(0);
  });

  it('deaf reads nothing from outside the body', () => {
    const w = new SoftRoamWorld(quiet({ jobSwim: 0, armDeaf: true }));
    const a = put(w, 8 * U, 8 * U, 10, undefined, 0);
    put(w, 8 * U, 10 * U, 60, undefined, 0);
    w.food[8 * 16 + 12] = 400;
    w.reservoir -= 400;
    w.advance(10);
    for (let i = S('foodAhead'); i <= S('pressed'); i++) expect(w.movesSense[a * MOVES_IN + i]).toBe(0);
    expect(w.movesSense[a * MOVES_IN + S('full')]).not.toBe(0);
  });

  it('the order cells are scanned in changes nothing', () => {
    const run = (reverse: boolean): number => {
      const w = dish(4, { moves: 1, movesMut: 1 });
      (w as unknown as { _reverseScan: boolean })._reverseScan = reverse;
      w.advance(600);
      return w.digest();
    };
    expect(run(true)).toBe(run(false));
  });
});

describe('soft roam moves: heredity and keeping', () => {
  it('a daughter has her mother\'s network but for at most one weight of those the stage uses, moved by 16', () => {
    const w = dish(1, { moves: 1, movesMut: 1 });
    const active = new Set(movesActive(1));
    expect(active.size).toBe(26);
    expect(movesActive(2).length).toBe(95);
    expect(movesActive(3).length).toBe(MOVES_W);
    expect(() => dish(1, { moves: 3 })).toThrow(/not built/);
    let births = 0, struck = 0;
    for (let s = 0; s < 500; s++) {
      const before = new Map<number, Int8Array>();
      for (let c = 0; c < w.cap; c++) if (w.alive[c]) before.set(w.cid[c], w.movesW.slice(c * MOVES_W, (c + 1) * MOVES_W));
      w.stepOnce();
      for (let c = 0; c < w.cap; c++) {
        if (!w.alive[c] || before.has(w.cid[c])) continue;
        const mum = before.get(w.kin.mother[w.cid[c]]);
        expect(mum).toBeDefined();
        const diff: number[] = [];
        for (let i = 0; i < MOVES_W; i++) if (w.movesW[c * MOVES_W + i] !== mum![i]) diff.push(i);
        expect(diff.length).toBeLessThanOrEqual(1);
        for (const i of diff) { expect(active.has(i)).toBe(true); expect(Math.abs(w.movesW[c * MOVES_W + i] - mum![i])).toBeLessThanOrEqual(16); struck++; }
        births++;
      }
      // A mother's own network never changes.
      for (let c = 0; c < w.cap; c++) { const was = before.get(w.cid[c]); if (w.alive[c] && was) for (let i = 0; i < MOVES_W; i++) if (w.movesW[c * MOVES_W + i] !== was[i]) throw new Error('a living cell\'s network changed'); }
    }
    expect(births).toBeGreaterThan(100);
    expect(struck).toBeGreaterThan(births / 2);
  });

  it('a kept dish goes on exactly as the first would have, networks and field included', () => {
    const w = dish(2, { moves: 2, movesMut: 1 });
    w.advance(400);
    const { world } = wakeWorld(keepWorld(w));
    expect(world.digest()).toBe(w.digest());
    w.advance(200); world.advance(200);
    expect(world.digest()).toBe(w.digest());
    expect(world.census().residual).toBe(0);
  });

  it('a dish grown without the key wakes with the still network and goes on as before when nothing is miscopied', () => {
    const plain = dish(3, { mut: 0 });
    plain.advance(300);
    const { world } = wakeWorld(keepWorld(plain), { moves: 1, movesMut: 0 });
    expect(world.movesW.every((v) => v === 0)).toBe(true);
    plain.advance(200); world.advance(200);
    expect(world.digest(false)).toBe(plain.digest(false));
  });

  it('a dish with moves keeps them on waking, and without scent passes its fields are cleared', () => {
    const w = dish(2, { moves: 1, movesMut: 1 });
    w.advance(200);
    const kept = keepWorld(w);
    expect(() => wakeWorld(kept, { moves: undefined, movesMut: undefined })).toThrow(/keeps them/);
    expect(() => wakeWorld(kept, { moves: 2 })).toThrow(/keeps its stage/);
    const { world } = wakeWorld(kept, { scentIters: 0 });
    world.advance(50);
    expect(world.census().residual).toBe(0);
    for (let c = 0; c < world.cap; c++) if (world.alive[c] && world.hostOf[c] < 0) for (const i of [S('foodAhead'), S('foodSide'), S('heldAhead'), S('heldSide')]) expect(world.movesSense[c * MOVES_IN + i]).toBe(0);
  });

  it('refuses what does not fit', () => {
    const base = { ...defaultSoftRoamConfig(), size: 16, matter: 20_000 };
    expect(() => new SoftRoamWorld({ ...base, moves: 1 })).toThrow(/moves needs jobs/);
    expect(() => new SoftRoamWorld({ ...base, jobs: true, movesMut: 0.1 })).toThrow(/movesMut needs moves/);
    expect(() => new SoftRoamWorld({ ...base, jobs: true, armNumb: true })).toThrow(/armNumb needs moves/);
    expect(() => new SoftRoamWorld({ ...base, jobs: true, moves: 1, movesFlex: 0.2 })).toThrow(/movesFlex needs moves 2 or 3/);
    expect(() => new SoftRoamWorld({ ...base, jobs: true, moves: 2, movesFlex: 0.2 })).toThrow(/movesFlex is rejected/);
    expect(() => new SoftRoamWorld({ ...base, jobs: true, moves: 2, movesFlex: 0 })).not.toThrow();
    expect(() => new SoftRoamWorld({ ...base, jobs: true, moves: 4 as 3 })).toThrow(/moves/);
    const w = new SoftRoamWorld(quiet());
    const c = put(w, 4 * U, 4 * U, 40);
    expect(() => w.setMoves(c, [1, 2, 3])).toThrow(/weights/);
    expect(() => w.setMoves(c, new Array<number>(MOVES_W).fill(200))).toThrow();
    expect(softRoamCos(0)).toBeGreaterThan(0);
    expect(softRoamSin(256)).toBeGreaterThan(0);
  });
});

describe('soft roam moves: two inner numbers (movesMind)', () => {
  it('is refused without moves 1, and with the still network changes nothing', () => {
    expect(() => new SoftRoamWorld(quiet({ moves: 2, movesMind: true }))).toThrow(/needs moves 1/);
    expect(() => new SoftRoamWorld({ ...quiet(), moves: undefined, movesMut: undefined, movesMind: true })).toThrow(/needs moves/);
    const plain = dish(2, { mut: 0, moves: 1, movesMut: 0 });
    const mind = dish(2, { mut: 0, moves: 1, movesMut: 0, movesMind: true });
    for (let s = 0; s < 6; s++) { plain.advance(100); mind.advance(100); expect(mind.digest(false)).toBe(plain.digest(false)); }
  });

  it('turn reads an inner number the same step it is worked out, and without the key that link does nothing', () => {
    const direct = net([['turn', 'full', 64]]);
    const through = net([['a', 'full', 64], ['turn', 'a', 64], ['b', 'full', -64], ['go', 'b', 32]]);
    const one = new SoftRoamWorld(quiet());
    const a = put(one, 8 * U, 8 * U, 50, direct);
    const two = new SoftRoamWorld(quiet({ movesMind: true }));
    const b = put(two, 8 * U, 8 * U, 50, through);
    const off = new SoftRoamWorld(quiet());
    const c = put(off, 8 * U, 8 * U, 50, through);
    one.stepOnce(); two.stepOnce(); off.stepOnce();
    const full = one.movesSense[a * MOVES_IN + S('full')];
    expect(full).not.toBe(0);
    expect(one.movesTurn[a]).toBe(full);
    expect(two.movesSense[b * MOVES_IN + S('a')]).toBe(full);
    expect(two.movesSense[b * MOVES_IN + S('b')]).toBe(-full);
    expect(two.movesTurn[b]).toBe(full);
    expect(two.movesGo[b]).toBe(Math.trunc((32 * -full) / 64));
    expect(two.movesA[b]).toBe(0);
    expect(off.movesTurn[c]).toBe(0);
    expect(off.movesSense[c * MOVES_IN + S('a')]).toBe(0);
    expect(two.census().residual).toBe(0);
  });

  it('copy errors strike the four rows it uses and no other weight, and a kept dish wakes the same', () => {
    const active = new Set(movesActive(1, true));
    expect(active.size).toBe(56);
    for (const i of movesActive(1)) expect(active.has(i)).toBe(true);
    const w = dish(3, { moves: 1, movesMut: 1, movesMind: true });
    w.advance(1500);
    let struck = 0, inner = 0;
    for (let c = 0; c < w.cap; c++) if (w.alive[c]) for (let i = 0; i < MOVES_W; i++) if (w.movesW[c * MOVES_W + i] !== 0) { expect(active.has(i)).toBe(true); struck++; if (i >= 2 * MOVES_IN) inner++; }
    expect(struck).toBeGreaterThan(20);
    expect(inner).toBeGreaterThan(5);
    const { world: again } = wakeWorld(keepWorld(w));
    w.advance(200); again.advance(200);
    expect(again.digest()).toBe(w.digest());
    expect(w.census().residual).toBe(0);
  });
});

describe('soft roam moves: two senses of where the cell is (movesHere)', () => {
  it('is refused without moves 1, changes nothing under the still network, and copy errors strike its weights', () => {
    expect(() => new SoftRoamWorld(quiet({ moves: 2, movesHere: true }))).toThrow(/needs moves 1/);
    const plain = dish(2, { mut: 0, moves: 1, movesMut: 0 });
    const here = dish(2, { mut: 0, moves: 1, movesMut: 0, movesHere: true });
    for (let s = 0; s < 6; s++) { plain.advance(100); here.advance(100); expect(here.digest(false)).toBe(plain.digest(false)); }
    const active = movesActive(1, false, true);
    expect(active.length).toBe(30);
    for (const r of [0, 1]) for (const i of [3, 4]) expect(active.includes(r * MOVES_IN + i)).toBe(true);
    expect(movesActive(1, true, true).length).toBe(64);
    expect(movesActive(1)).toEqual(movesActive(1, false, false));
  });

  it('reads the food on its own tile and the light there, turns by them through inherited weights only, and deaf reads neither', () => {
    const w = new SoftRoamWorld(quiet({ jobSwim: 0, movesHere: true }));
    const c = put(w, 8 * U + 512, 8 * U + 512, 10, net([['turn', 'motherB', 64]]));
    const d = put(w, 12 * U + 512, 12 * U + 512, 10, net([['turn', 'motherB', 64]]));
    w.food[8 * 16 + 8] = 12;
    w.reservoir -= 12;
    w.stepOnce();
    // 12 of a birth store of 30 is 50 of 127; a tile with no food reads 0. Without day the light is 256 everywhere: 127.
    expect(w.movesSense[c * MOVES_IN + S('motherB')]).toBe(Math.floor((12 * 127) / 30));
    expect(w.movesTurn[c]).toBe(Math.floor((12 * 127) / 30));
    expect(w.movesSense[d * MOVES_IN + S('motherB')]).toBe(0);
    expect(w.movesTurn[d]).toBe(0);
    expect(w.movesSense[c * MOVES_IN + S('motherA')]).toBe(127);
    const off = new SoftRoamWorld(quiet({ jobSwim: 0 }));
    const e = put(off, 8 * U + 512, 8 * U + 512, 10, net([['turn', 'motherB', 64]]));
    off.food[8 * 16 + 8] = 12; off.reservoir -= 12;
    off.stepOnce();
    expect(off.movesSense[e * MOVES_IN + S('motherB')]).toBe(0);
    expect(off.movesTurn[e]).toBe(0);
    const deaf = new SoftRoamWorld(quiet({ jobSwim: 0, movesHere: true, armDeaf: true }));
    const f = put(deaf, 8 * U + 512, 8 * U + 512, 10);
    deaf.food[8 * 16 + 8] = 12; deaf.reservoir -= 12;
    deaf.stepOnce();
    expect(deaf.movesSense[f * MOVES_IN + S('motherA')]).toBe(0);
    expect(deaf.movesSense[f * MOVES_IN + S('motherB')]).toBe(0);
    expect(w.census().residual).toBe(0);
  });
});
