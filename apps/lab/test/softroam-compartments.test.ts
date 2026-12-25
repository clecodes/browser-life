import { describe, expect, it } from 'vitest';
import { FOUNDER_RIM, SPECK_RULES, SPRING_RULES, TIDE_RULES, yieldQ, type CompartmentRules } from '../src/softroam/compartments.ts';
import { Solutes } from '../src/softroam/solutes.ts';
import { findRetainedPair } from '../src/softroam/lens.ts';
import { speckOptions } from '../src/softroam/eukaryote.ts';
import { SoftRoamWorld } from '../src/softroam/kernel.ts';
import { foundSoftRoam, ROAM_PLANS, softRoamConfig, SoftRoamSession } from '../src/softroam/view.ts';

function pair(seed: number, amount: number, exchange: CompartmentRules['exchange'] = 'fixed') {
  const cfg = softRoamConfig(speckOptions(seed, 'control', { ...SPECK_RULES, light: 0, exchange }));
  const w = new SoftRoamWorld({ ...cfg, maxCells: 32, size: 16, startPatches: 0, life: undefined,
    patchEvery: 100000, leakCell: 0, leakSide: 0 });
  const pid = w.addPlan(ROAM_PLANS.speck);
  const found = (x: number, store: number) => w.found(x, 4096, [0, 0, 0, 0, 0], 1, store, pid);
  const h = found(4096, 100), g = found(5120, amount);
  const p = w.compartments!;
  p.digest[h] = 0;
  p.gulp[h] = 15;
  return { w, h, g, p, found };
}

describe('one-cell compartments', () => {
  it('pauses only for distinct inherited lines in the same cell with different leading jobs', () => {
    const a = { host: 70, passed: 6, origin: 4, jobs: [0, 10, 5, 1] };
    const b = { host: 70, passed: 5, origin: 2, jobs: [0, 6, 10, 0] };
    for (const alt of [{ origin: 4 }, { host: 71 }, { passed: 4 }, { jobs: [0, 8, 8, 0] }, { jobs: a.jobs }])
      expect(findRetainedPair([a, { ...b, ...alt }])).toBeUndefined();
    expect(findRetainedPair([a, b])).toEqual([a, b]);
  });

  it('starts with identical free specks and fixed plans, with no pre-existing trade', () => {
    const w = foundSoftRoam(speckOptions(1, 'founders'));
    const p = w.compartments!;
    expect(w.census()).toMatchObject({ cells: 120, singles: 120, residual: 0 });
    expect(w.cfg.planMut).toBe(0);
    for (let c = 0; c < w.cap; c++) if (w.alive[c]) {
      expect([...p.jobs.slice(4 * c, 4 * c + 4)]).toEqual([4, 4, 4, 4]);
      expect([p.hostCid[c], p.gulp[c], p.digest[c], p.leak[c], p.share[c]]).toEqual([0, 1, 15, 0, 0]);
      expect([...w.genes.slice(5 * c, 5 * c + 5)]).toEqual([384, 64, -256, 0, 0]);
    }
    expect(yieldQ(8, 0)).toBe(32768);
    expect(yieldQ(8, 256)).toBe(16384);
    expect(yieldQ(16, 256)).toBe(65536);
  });

  it('swallows by contact, excludes ground feeding and frees on death even if the slot is reused', () => {
    const { w, h, g, p, found } = pair(1, 40);
    for (let i = 0; i < 200 && !p.hostCid[g]; i++) { w.stepOnce(); w.checkInvariants(); }
    expect(p.swallowed).toBe(1);
    expect(p.hostCid[g]).toBe(w.cid[h]);
    w.food[4 * w.size + 4] += 20;
    w.reservoir -= 20;
    w.stepOnce();
    w.checkInvariants();
    expect(w.ateFromGround(g)).toBe(0);
    w.reservoir += w.store[h];
    w.store[h] = 0;
    w.stepOnce();
    w.checkInvariants();
    expect(p.freed).toBe(1);
    expect(p.hostCid[g]).toBe(0);
    expect(w.x[g]).toBe(4096);
    expect(found(8192, 90)).toBe(h);
    expect(p.digest[h]).toBe(15);
    w.checkInvariants();
  });

  it('an inner cell divides independently, then the outer split deals each by its own draw', () => {
    const sides = new Set<number>();
    for (const seed of [1, 2, 3, 4]) {
      const { w, h, g, p } = pair(seed, 140);
      p.enter(h, g);
      w.stepOnce();
      w.checkInvariants();
      const child = w.events.births[0];
      expect(p.innerBirths).toBe(1);
      expect(p.hostCid[child]).toBe(w.cid[h]);
      expect(p.ancestry(w.cid[child])).toEqual([w.cid[child], w.cid[g]]);
      w.store[h] += 40;
      w.reservoir -= 40;
      w.stepOnce();
      w.checkInvariants();
      expect(w.census().largest).toBe(1);
      expect(p.partitions).toBe(2);
      expect([p.passed[g], p.passed[child]]).toEqual([1, 1]);
      sides.add(p.members.size);
      for (const cell of [g, child]) expect([w.cid[h], w.cid[w.events.births[0]]]).toContain(p.hostCid[cell]);
    }
    expect(sides.has(2)).toBe(true);
  });

  it.each([
    ['fixed', 101, 39], ['diffusion', 99, 41], ['production', 100, 40],
  ] as const)('distinguishes %s flux without new inputs, and keeps active digestion', (exchange, host, guest) => {
    const { w, p, h, g } = pair(1, 40, exchange);
    p.enter(h, g);
    p.share[h] = 1;
    p.leak[g] = 2;
    const slots = Int32Array.of(h, g);
    p.settle(slots, 2);
    expect([w.store[h], w.store[g]]).toEqual([host, guest]);
    p.digest[h] = 15;
    p.leak[g] = p.share[h] = 0;
    p.settle(slots, 2);
    expect(w.store[g]).toBe(guest - 15);
    w.checkInvariants();
  });

  it('passes new product once and leaves the remaining reserves in place', () => {
    const { w, p, h, g } = pair(2, 40, 'production');
    p.enter(h, g);
    p.share[h] = 5;
    const slots = Int32Array.of(h, g);
    const intake = new Uint32Array(w.cap);
    intake[h] = 2;
    p.illuminate(slots, 2, intake);
    p.settle(slots, 2);
    p.settle(slots, 2);
    expect(w.store[g]).toBe(42);
    w.checkInvariants();
  });

  it('changes transfer priority across steps without changing the stored order', () => {
    const { w, p, h, g, found } = pair(1, 40, 'diffusion');
    const second = found(8000, 40);
    p.enter(h, g);
    p.enter(h, second);
    p.share[h] = 15;
    const first = new Set<number>();
    w.reservoir += 40;
    for (let t = 0; t < 24; t++) {
      w.step = t;
      w.store[h] = 60;
      w.store[g] = w.store[second] = 40;
      p.settle(Int32Array.of(h, g, second), 3);
      first.add(w.store[g] > w.store[second] ? g : second);
      expect(p.members.get(h)).toEqual([g, second]);
      w.checkInvariants();
    }
    expect(first.size).toBe(2);
  });

  it('does not record simultaneous deaths as releases', () => {
    const { w, p, h, g } = pair(2, 40);
    p.enter(h, g);
    w.reservoir += w.store[h] + w.store[g];
    w.store[h] = w.store[g] = 0;
    w.stepOnce();
    expect(p.freed).toBe(0);
    expect(w.census().cells).toBe(0);
    w.checkInvariants();
  });

  it('only counts a spill from a swallowed carrier after checking survival', () => {
    const { w, p, h, g, found } = pair(2, 40);
    const a = found(9000, 100);
    p.enter(h, g);
    p.enter(a, h);
    w.reservoir += w.store[g];
    w.store[g] = 0;
    w.stepOnce();
    expect(p.freed).toBe(0);
    expect(p.released).toEqual([]);
    w.checkInvariants();
  });

  it('changes the replay digest for a different historical parent or transmission count', () => {
    const { w, p, h, g } = pair(1, 40);
    p.enter(h, g);
    const before = w.digest();
    p.passed[g]++;
    expect(w.digest()).not.toBe(before);
    p.passed[g]--;
    p.parents[w.cid[g]] = w.cid[h];
    expect(w.digest()).not.toBe(before);
  });

  it.each([['slow', 60], ['leaker', 120], ['one', 120], ['two', 180]] as const)('pays for both sides at %s', (prep, inner) => {
    const w = foundSoftRoam(speckOptions(1, prep, SPRING_RULES));
    expect(w.cfg.mut).toBe(0);
    expect(w.census()).toMatchObject({ cells: 120 + inner, residual: 0 });
    const p = w.compartments!;
    expect([...p.hostCid].filter(Boolean)).toHaveLength(inner);
    expect([...p.members.values()].filter(list => list.length === 2)).toHaveLength(prep === 'two' ? 60 : 0);
    w.checkInvariants();
  });

  it('replaces guests with previously free cells in the partition control', () => {
    const w = foundSoftRoam(speckOptions(1, 'control', { ...SPRING_RULES, randomPartitionControl: true }));
    const p = w.compartments!;
    const slots = Array.from(w.alive.keys()).filter(c => w.alive[c]);
    const [h, g] = slots;
    p.digest[h] = 0;
    p.enter(h, g);
    for (let i = 0; i < 50 && !p.partitions; i++) {
      w.stepOnce();
      w.checkInvariants();
    }
    expect(p.partitions).toBeGreaterThan(0);
    expect(p.hostCid[g]).toBe(0);
    expect(p.members.size).toBeGreaterThan(0);
    expect(Math.max(...p.passed)).toBe(0);
  });

  it('holds digestion fixed while leaving other mutation channels live', () => {
    const w = foundSoftRoam(speckOptions(1, 'founders', { ...SPRING_RULES, fixedDigest: true }));
    w.advance(60);
    w.checkInvariants();
    const p = w.compartments!;
    for (let c = 0; c < w.cap; c++) if (w.alive[c]) expect(p.digest[c]).toBe(15);
    expect(Math.max(...p.leak)).toBeGreaterThan(0);
  });

  it('keeps every exposed swap target occupied through successive splits in one step', () => {
    const w = foundSoftRoam(speckOptions(1, 'control', { ...TIDE_RULES, randomPartitionControl: true }));
    const p = w.compartments!;
    const slots = Array.from(w.alive.keys()).filter(c => w.alive[c]);
    const targets: number[] = [];
    // Repeatedly swap on a shrinking free pool. Every previously free position
    // must still be occupied by an exposed cell after the exchange.
    const point = (c: number) => w.x[c] + ',' + w.y[c];
    for (let i = 0; i < 110; i += 3) {
      const [h,g,to] = slots.slice(i, i + 3);
      if (p.hostCid[h] || p.hostCid[g] || p.hostCid[to]) continue;
      p.enter(h, g);
      const exposed = () => new Set(slots.filter(c => !p.hostCid[c]).map(point));
      const before = exposed();
      // Use a paid-for free slot as the new daughter to isolate exchange.
      p.copy(h, to, targets);
      expect(exposed()).toEqual(before);
      w.checkInvariants();
    }
    expect(targets.length).toBeGreaterThan(2);
  });

  it('keeps transfer tags intact through exchange, active removal and odd fission', () => {
    const s = new Solutes(3);
    s.pools.set([31, 0, 0, 0, 17, 11]);
    expect(s.exchange(0, 1, 100, 40, 6, 8, 0)).toBe(-2);
    expect([...s.pools]).toEqual([25, 8, 0, 6, 9, 11, 0, 0, 0]);
    s.spend(1, 1, 0, 0);
    s.split(0, 2, 17, 0);
    const stocks = [...s.pools];
    expect([0, 1, 2].map(k => stocks[k] + stocks[3 + k] + stocks[6 + k])).toEqual([31, 17, 11]);
    expect(stocks.slice(6).reduce((n, x) => n + x)).toBe(17);
  });

  it('caps each passive channel in either direction while digesting the full active amount', () => {
    for (const inward of [false, true]) {
      const opts = speckOptions(1, 'control', { ...SPRING_RULES, exchange: 'channels', poreCapacity: 2 });
      const w = foundSoftRoam(opts);
      const p = w.compartments!, [h, g] = Array.from(w.alive.keys()).filter(c => w.alive[c]);
      const smaller = inward ? g : h;
      w.reservoir += w.store[smaller] - 40;
      w.store[smaller] = 40;
      p.solutes!.init(smaller, 40);
      p.enter(h, g);
      p.digest[h] = inward ? 15 : 0;
      p.share[h] = p.leak[g] = 15;
      p.settle(Int32Array.of(h, g), 2);
      expect(w.store[h]).toBe(inward ? 119 + 15 - 6 : 40 + 6);
      expect(w.store[g]).toBe(inward ? 40 - 15 + 6 : 119 - 6);
      w.checkInvariants();
    }
  });

  it('ties shape to physical reach, turning and construction while retaining a 16-site budget', () => {
    const w = foundSoftRoam(speckOptions(1, 'founders', SPRING_RULES));
    const p = w.compartments!, c = w.alive.indexOf(1);
    for (let i = 0; i < w.cap; i++) if (w.alive[i]) {
      expect([...p.rim.slice(16 * i, 16 * i + 16)]).toEqual(FOUNDER_RIM);
      expect([p.gulp[i], p.digest[i], p.leak[i], p.share[i], p.hostCid[i]]).toEqual([1, 15, 0, 0, 0]);
      expect(p.splitAt(i)).toBe(120);
    }
    const front = p.reach(c, w.heading[c]);
    const turn = p.turn(c);
    const sites = FOUNDER_RIM.slice();
    sites[0] = 2;
    sites[2] = 3;
    p.setRim(c, sites);
    expect(p.reach(c, w.heading[c])).toBeLessThan(front);
    expect(p.turn(c)).toBeGreaterThan(turn);
    p.setRim(c, Array(16).fill(2));
    expect(p.splitAt(c)).toBe(40);
    w.checkInvariants();
  });

  it.each(['mixed', 'founders'] as const)('replays every stock, rim and captured lineage in %s', prep => {
    const opts = speckOptions(2, prep, { ...TIDE_RULES, exchange: 'solute' });
    const a = foundSoftRoam(opts), b = foundSoftRoam(opts);
    for (let t = 0; t < 160; t++) {
      a.stepOnce();
      a.checkInvariants();
      b.stepOnce();
    }
    const p = a.compartments!;
    expect(a.digest()).toBe(b.digest());
    expect(a.census().largest).toBe(1);
    if (prep === 'mixed') {
      expect(p.innerBirths).toBeGreaterThan(0);
      expect(p.partitions).toBeGreaterThan(0);
      for (const list of p.members.values()) for (const g of list)
        expect(p.ancestry(a.cid[g])).toContain(p.origin[g]);
    } else {
      expect([...a.alive].some((v, i) => v && FOUNDER_RIM.some((j, k) => p.rim[16 * i + k] !== j))).toBe(true);
    }
  });

  it('replays the mixed dish exactly with every step balanced and no bonds', () => {
    const opts = speckOptions(2, 'mixed', { ...SPECK_RULES, room: 4 });
    const a = new SoftRoamSession(opts, 4), b = foundSoftRoam(opts);
    const initial = a.frame('garden', 1).marks!;
    expect(initial.filter(m => m.host)).toHaveLength(120);
    for (let i = 0; i < 250; i++) {
      a.world.stepOnce();
      b.stepOnce();
      a.world.checkInvariants();
      expect(a.world.census().largest).toBe(1);
    }
    expect(a.world.compartments!.innerBirths).toBeGreaterThan(0);
    expect(a.world.digest()).toBe(b.digest());
  });
});
