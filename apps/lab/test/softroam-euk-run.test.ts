import { describe, expect, it } from 'vitest';
import { FOUNDER_JOBS, FOUNDER_TRAITS, jobYield, JOB_POINTS, roamHash, SOFT_U, type SoftRoamConfig, SoftRoamWorld, T_DIGEST, T_GULP } from '../src/softroam/kernel.ts';
import { foundSoftRoam, softRoamConfig } from '../src/softroam/view.ts';
import { ROAM_PLANS, ROAM_TYPES } from '../src/roam/view.ts';

/**
 * Cells inside cells: whole runs from identical founders. A small, crowded, fast version of the `inner` start (every number copied with an
 * error, every gulp tried at full rate), so that everything the rules can do happens within a few hundred steps. Seeds 1 to 4 only.
 */
/** Every number of the start written out, so that these tests keep their conditions while the climb changes INNER_WORLD. */
const FAST: Partial<SoftRoamConfig> = {
  size: 32, matter: 22_000, day: 400, patchFood: 500, patchEvery: 22, startPatches: 15, foodSpread: 0.5, compost: true, life: 400, birthStore: 30, minStore: 3, bite: 16,
  leakSide: 0, leakCell: 0.4, moveCost: 0.02, mut: 0.05, planMut: 0, jobMix: 8, jobMut: 1, jobStep: 1, traitMut: 1, jobLight: 8, jobLightTile: 64, jobLightK: 4400, jobRecover: 0.8, jobRecoverRate: undefined,
  jobSwim: 4, digestMax: 2, gulpRate: 1, gulpCost: 0.05, leakMax: 1, shareMax: 1, seep: true, room: 24, carry: 0.02, maxCells: 1024,
};
const dish = (seed: number, over: Partial<SoftRoamConfig> = {}): SoftRoamWorld => foundSoftRoam({ seed, start: 'inner', overrides: { ...FAST, ...over } });

const live = (w: SoftRoamWorld): number[] => {
  const out: number[] = [];
  for (let c = 0; c < w.cap; c++) if (w.alive[c]) out.push(c);
  return out;
};

interface Seen { hostDivisions: number; handedOn: number; freedByDeath: number; freedFromLiving: number; hostsSwallowed: number; mostHeld: number; mostCells: number }

/** Run `steps` steps, checking matter and every link after each, and count what the kernel has no counter for. */
function watch(w: SoftRoamWorld, steps: number): Seen {
  const seen: Seen = { hostDivisions: 0, handedOn: 0, freedByDeath: 0, freedFromLiving: 0, hostsSwallowed: 0, mostHeld: 0, mostCells: 0 };
  for (let s = 0; s < steps; s++) {
    const hostBefore = new Map<number, number>();
    const passesBefore = new Map<number, number>();
    for (const c of live(w)) {
      if (w.hostOf[c] < 0) continue;
      hostBefore.set(w.cid[c], w.cid[w.hostOf[c]]);
      passesBefore.set(w.cid[c], w.passes[c]);
    }
    const hosts = new Set(hostBefore.values());
    const firstNew = w.nextCid;
    w.stepOnce();
    w.checkInvariants();
    const residual = w.census().residual;
    if (residual !== 0) throw new Error(`residual ${residual} at step ${s}`);
    const now = live(w);
    if (now.length > seen.mostCells) seen.mostCells = now.length;
    const slotOf = new Map(now.map((c) => [w.cid[c], c]));
    for (const c of now) {
      const id = w.cid[c];
      if (w.guestN[c] > seen.mostHeld) seen.mostHeld = w.guestN[c];
      // Born to a cell that held guests as the step began, and born outside.
      if (id >= firstNew && w.kin.host[id] === 0 && hosts.has(w.kin.mother[id])) seen.hostDivisions++;
      if (w.hostOf[c] >= 0) {
        if (w.passes[c] > (passesBefore.get(id) ?? Infinity)) seen.handedOn++;
        if (hosts.has(id)) seen.hostsSwallowed++;
        if (w.guestN[c] !== 0) throw new Error(`guest ${c} holds guests`);
        continue;
      }
      const h = hostBefore.get(id);
      if (h === undefined) continue;
      const hs = slotOf.get(h);
      if (hs === undefined) seen.freedByDeath++;
      else if (w.hostOf[hs] < 0) {
        // A host swallowed by a cell that died later in the same step is free again too, where that cell died.
        if (w.events.deaths.some((d) => d.x === w.x[hs] && d.y === w.y[hs])) seen.hostsSwallowed++;
        else seen.freedFromLiving++;
      }
    }
  }
  return seen;
}

describe('cells inside cells: matter and links at every step', () => {
  for (const seed of [1, 2, 3, 4]) {
    it(`seed ${seed}: residual 0 and every invariant, with everything the rules can do happening`, () => {
      const w = dish(seed);
      const seen = watch(w, 1000);
      expect(w.placedInside).toBe(0);
      const counters = { swallowed: w.swallowed, digested: w.digested, leaked: w.leaked, shared: w.shared, lightIncome: w.lightIncome, recovered: w.recovered, fedIncome: w.fedIncome, innerBirths: w.innerBirths, innerDeaths: w.innerDeaths, freed: w.freed };
      for (const [name, n] of Object.entries(counters)) expect(n, name).toBeGreaterThan(0);
      for (const name of ['hostDivisions', 'handedOn', 'freedByDeath', 'hostsSwallowed'] as const) expect(seen[name], name).toBeGreaterThan(0);
      expect(seen.freedFromLiving).toBe(0);
    });
  }

  const arms: [string, Partial<SoftRoamConfig>][] = [
    ['seep off', { seep: undefined }],
    ['armDigest', { armDigest: true }],
    ['armSwap', { armSwap: true }],
    ['armSwap, seep off', { armSwap: true, seep: undefined }],
    ['armNoTrade', { armNoTrade: true }],
    ['jobMix 0', { jobMix: 0 }],
    ['room 1', { room: 1 }],
    ['carry, and a limit on each recoverer', { carry: 0.05, jobRecoverMax: 0.5 }],
    ['recovery by amount, and split mutations of up to 16 points', { jobRecoverRate: 1.2, jobStep: 16 }],
    ['compost off, slots run out', { compost: false, maxCells: 230 }],
  ];
  for (const [label, over] of arms) {
    it(`${label}: residual 0 and every invariant over 600 steps`, () => {
      const w = dish(1, over);
      const seen = watch(w, 600);
      for (const [name, n] of Object.entries({ swallowed: w.swallowed, light: w.lightIncome, recovered: w.recovered, innerDeaths: w.innerDeaths, hostDivisions: seen.hostDivisions, freedByDeath: seen.freedByDeath })) expect(n, name).toBeGreaterThan(0);
      if (over.armNoTrade) expect([w.digested, w.leaked, w.shared]).toEqual([0, 0, 0]);
      else for (const [name, n] of Object.entries({ digested: w.digested, leaked: w.leaked, shared: w.shared })) expect(n, name).toBeGreaterThan(0);
      if (over.room === 1) {
        // One place, and the guest in it cannot divide.
        expect(seen.mostHeld).toBe(1);
        expect(w.innerBirths).toBe(0);
      } else {
        expect(seen.mostHeld).toBeGreaterThan(1);
        expect(w.innerBirths).toBeGreaterThan(0);
      }
      if (over.maxCells !== undefined) expect(seen.mostCells).toBe(w.cap);
      // Only the swap arm takes a guest out of a living, free host.
      if (over.armSwap) expect(seen.freedFromLiving).toBeGreaterThan(0);
      else expect(seen.freedFromLiving).toBe(0);
      const digests = new Set(live(w).map((c) => w.trait[c * 4 + T_DIGEST]));
      const gulps = new Set(live(w).map((c) => w.trait[c * 4 + T_GULP]));
      expect(gulps.size).toBeGreaterThan(1);
      if (over.armDigest) expect([...digests]).toEqual([15]);
      else expect(digests.size).toBeGreaterThan(1);
    });
  }
});

describe('cells inside cells: one seed, one history', () => {
  it('the same seed gives the same digest at every step, and another seed a different one', () => {
    const a = dish(1);
    const b = dish(1);
    const c = dish(2);
    for (let s = 0; s < 300; s++) {
      a.stepOnce();
      b.stepOnce();
      if (s % 10 === 0) expect(b.digest()).toBe(a.digest());
    }
    c.advance(300);
    expect(b.digest()).toBe(a.digest());
    expect(c.digest()).not.toBe(a.digest());
    expect(a.innerBirths).toBeGreaterThan(0);
  });

  it('the digest covers the split, the numbers, the host, the entry step, the birth inside and the passes, and not the family record', () => {
    const w = dish(1);
    w.advance(300);
    const g = live(w).find((c) => w.hostOf[c] >= 0)!;
    const other = live(w).find((c) => w.hostOf[c] < 0 && c !== w.hostOf[g])!;
    const d = w.digest();
    const change = (arr: { [i: number]: number }, i: number, v: number): number => {
      const was = arr[i];
      expect(v).not.toBe(was);
      arr[i] = v;
      const out = w.digest();
      arr[i] = was;
      expect(w.digest()).toBe(d);
      return out;
    };
    for (let k = 0; k < 4; k++) {
      expect(change(w.job, g * 4 + k, w.job[g * 4 + k] ^ 1), `job ${k}`).not.toBe(d);
      expect(change(w.trait, g * 4 + k, w.trait[g * 4 + k] ^ 1), `number ${k}`).not.toBe(d);
    }
    expect(change(w.hostOf, g, other)).not.toBe(d);
    expect(change(w.hostOf, g, -1)).not.toBe(d);
    expect(change(w.inSince, g, w.inSince[g] + 1)).not.toBe(d);
    expect(change(w.inBorn, g, 1 - w.inBorn[g])).not.toBe(d);
    expect(change(w.passes, g, w.passes[g] + 1)).not.toBe(d);
    expect(change(w.kin.mother, w.cid[g], 999_999)).toBe(d);
  });

  it('does not depend on the slots cells sit in, nor on the order tiles, buckets and live cells are scanned', () => {
    for (const over of [{}, { armSwap: true, seep: undefined }] as Partial<SoftRoamConfig>[]) {
      const cfg = softRoamConfig({ seed: 3, start: 'inner', overrides: { ...FAST, ...over } });
      const make = (prep: (w: SoftRoamWorld) => void): SoftRoamWorld => {
        const w = new SoftRoamWorld(cfg);
        prep(w);
        const plan = w.addPlan(ROAM_PLANS.speck);
        let placed = 0;
        for (let k = 0; placed < 40 && k < 1000; k++) if (w.found(roamHash(3, 0, k, 41) % w.span, roamHash(3, 0, k, 42) % w.span, ROAM_TYPES.speck.genes, 1, undefined, plan) >= 0) placed++;
        expect(placed).toBe(40);
        return w;
      };
      const perm = Array.from({ length: cfg.maxCells }, (_, i) => i).sort((p, q) => roamHash(4, 0, p, 1) - roamHash(4, 0, q, 1));
      const w0 = make(() => {});
      const others = [make((w) => w._testSlotOrder(perm)), make((w) => { w._reverseScan = true; }), make((w) => { w._testSlotOrder(perm.slice().reverse()); w._reverseScan = true; })];
      for (let s = 0; s < 350; s++) {
        w0.stepOnce();
        const d = w0.digest();
        for (const w of others) {
          w.stepOnce();
          expect(w.digest()).toBe(d);
        }
      }
      for (const n of [w0.swallowed, w0.innerBirths, w0.innerDeaths, w0.freed, w0.leaked, w0.shared]) expect(n).toBeGreaterThan(0);
      const guests = live(w0).filter((c) => w0.hostOf[c] >= 0).map((c) => w0.cid[c]);
      expect(guests.length).toBeGreaterThan(5);
      expect(live(others[0]).filter((c) => others[0].cid[c] !== w0.cid[c]).length).toBeGreaterThan(5);
    }
  });
});

describe('cells inside cells: founders, yields and worlds without the rules', () => {
  it('every founder of the inner start is alike: 4 points a job, gulp 1, digest 15, leak 0, share 0, free, one cell, one family', () => {
    expect(FOUNDER_JOBS).toEqual([4, 4, 4, 4]);
    expect(FOUNDER_TRAITS).toEqual([1, 15, 0, 0]);
    for (const seed of [1, 2, 3, 4]) {
      const w = foundSoftRoam({ seed, start: 'inner' });
      const cells = live(w);
      expect(cells.length).toBeGreaterThan(10);
      for (const c of cells) {
        expect([...w.job.subarray(c * 4, c * 4 + 4)]).toEqual([4, 4, 4, 4]);
        expect([...w.trait.subarray(c * 4, c * 4 + 4)]).toEqual([1, 15, 0, 0]);
        expect([w.hostOf[c], w.guestN[c], w.passes[c], w.inBorn[c]]).toEqual([-1, 0, 0, 0]);
        expect([w.bodySize[w.body[c]], w.store[c], w.pid[c], w.fam[c]]).toEqual([1, w.store[cells[0]], w.pid[cells[0]], w.fam[cells[0]]]);
        expect([...w.genes.subarray(c * 5, c * 5 + 5)]).toEqual([...w.genes.subarray(cells[0] * 5, cells[0] * 5 + 5)]);
      }
      expect(w.placedInside).toBe(0);
    }
  });

  it('jobYield is the brief\'s b (16 (Q - I) + I b) / (16 Q), in 256ths of a point', () => {
    const Q = 16;
    for (let b = 0; b <= JOB_POINTS; b++) {
      expect(jobYield(b, 0) / 256).toBe(b);
      expect(jobYield(b, Q) / 256).toBe((b * b) / 16);
      for (let I = 0; I <= Q; I++) expect(jobYield(b, I) / 256).toBe((b * (16 * (Q - I) + I * b)) / (16 * Q));
    }
    // Half the points: half the yield with no interference, a quarter with all of it. All the points: the full job either way.
    expect([jobYield(8, 0), jobYield(8, Q), jobYield(16, 0), jobYield(16, Q)]).toEqual([2048, 1024, 4096, 4096]);
  });

  it('a world without `jobs` holds no new state, counts nothing, and refuses every key that needs them', () => {
    const w = foundSoftRoam({ seed: 1, size: 64, start: 'grown-specks' });
    w.advance(200);
    expect(w.jobsOn).toBe(false);
    for (const a of [w.job, w.trait, w.hostOf, w.inSince, w.inBorn, w.passes, w.guestN, w.gHead, w.gNext]) expect(a.length).toBe(0);
    expect([w.swallowed, w.freed, w.innerBirths, w.innerDeaths, w.digested, w.leaked, w.shared, w.lightIncome, w.recovered, w.placedInside]).toEqual(new Array(10).fill(0));
    expect([w.kin.mother.length, w.kin.born.length, w.kin.host.length, w.kin.split.length]).toEqual([1, 1, 1, 1]);
    expect(() => w.setCell(live(w)[0], [4, 4, 4, 4], [1, 15, 0, 0])).toThrow('setCell needs jobs');
    expect(() => w.foundInside(live(w)[0], ROAM_TYPES.speck.genes, 1, 100, 1, [4, 4, 4, 4], [1, 15, 0, 0])).toThrow('foundInside needs jobs');
    const cfg = w.cfg;
    const keys: Partial<SoftRoamConfig> = { jobMix: 8, jobLight: 1, jobLightTile: 4, jobLightK: 100, jobRecover: 0.5, jobRecoverMax: 1, jobRecoverRate: 1, jobSwim: 4, jobMut: 0, jobStep: 2, traitMut: 0, gulpRate: 0, gulpCost: 0, gulpShare: 0.5, digestMax: 1, leakMax: 1, shareMax: 1, seep: true, room: 1, carry: 0, armDigest: true, armSwap: true, armNoTrade: true };
    for (const [k, v] of Object.entries(keys)) expect(() => new SoftRoamWorld({ ...cfg, [k]: v }), k).toThrow(`${k} needs jobs`);
  });

  it('with `jobs` present but undefined the old path runs, draw for draw', () => {
    const a = foundSoftRoam({ seed: 2, size: 32, start: 'grown-specks' });
    const b = foundSoftRoam({ seed: 2, size: 32, start: 'grown-specks', overrides: { jobs: undefined, jobMix: undefined, seep: undefined } });
    a.advance(300);
    b.advance(300);
    expect(b.digest()).toBe(a.digest());
    expect(a.span).toBe(32 * SOFT_U);
  });
});
