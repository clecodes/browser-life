import { describe, expect, it } from 'vitest';
import {
  copyNet,
  createFounderGenome,
  defaultReefConfig,
  deleteUnit,
  duplicateUnit,
  GRN_IN,
  GRN_OUT,
  HID_MAX,
  HID_MIN,
  KIN_SIG_LEN,
  kinSignature,
  knockoutUnit,
  type Net,
  netFromGenome,
  type ReefCell,
  ReefGrowWorld,
  UNIT_LEN,
} from '../src/reefgrow/model.ts';
import { firstDifference, fullState, observeHidden, observeMatter } from '../src/reefgrow/observe.ts';

/** Small deterministic generator for test genomes (not the kernel's PRNG). */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s;
  };
}

function randomNet(nHid: number, seed: number): Net {
  const next = lcg(seed);
  const genome = new Int8Array(nHid * UNIT_LEN);
  for (let i = 0; i < genome.length; i++) genome[i] = (next() % 255) - 127;
  return netFromGenome(genome);
}

const inW = (net: Net, i: number, h: number): number => net.genome[i * net.nHid + h];
const outW = (net: Net, h: number, o: number): number => net.genome[GRN_IN * net.nHid + h * GRN_OUT + o];

const TRAITS = ['pigment', 'armor', 'digest', 'anchor', 'contract', 'bondKeep', 'divAngle', 'morph0Target', 'morph1Target'] as const;

/** Expressed traits of a freshly seeded cell with this network, at a given place (so the kernel's own evaluation runs). */
function traitsAtBirth(net: Net, x: number, y: number): number[] {
  const w = new ReefGrowWorld(defaultReefConfig({ gw: 16, gh: 12, seed: 5 }));
  const c = w.seedCell(x, y, net, 1, 16, 4, 8)!;
  return TRAITS.map((t) => c[t]);
}

describe('duplicate a hidden unit', () => {
  it('copies incoming weights, splits each outgoing weight exactly, and leaves every other weight alone', () => {
    for (let trial = 0; trial < 40; trial++) {
      const H = 1 + (trial % 12);
      const net = randomNet(H, 100 + trial);
      const k = trial % H;
      const dup = duplicateUnit(net, k);
      expect(dup.nHid).toBe(H + 1);
      expect(dup.genome.length).toBe((H + 1) * UNIT_LEN);
      expect(dup.family[H]).toBe(net.family[k]);
      expect(Array.from(dup.family.slice(0, H))).toEqual(Array.from(net.family));
      for (let i = 0; i < GRN_IN; i++) {
        for (let h = 0; h < H; h++) expect(inW(dup, i, h)).toBe(inW(net, i, h));
        expect(inW(dup, i, H)).toBe(inW(net, i, k));
      }
      for (let o = 0; o < GRN_OUT; o++) {
        for (let h = 0; h < H; h++) if (h !== k) expect(outW(dup, h, o)).toBe(outW(net, h, o));
        const w = outW(net, k, o);
        expect(outW(dup, k, o) + outW(dup, H, o)).toBe(w);
        expect(outW(dup, H, o)).toBe(Math.floor(w / 2));
        expect(Math.abs(outW(dup, k, o) - outW(dup, H, o))).toBeLessThanOrEqual(1);
      }
      // The input network is not modified.
      expect(net.nHid).toBe(H);
    }
  });

  it('leaves behaviour at birth unchanged to within 1e-12 on every expressed trait', () => {
    let worst = 0;
    const places: [number, number][] = [[20, 10], [64, 50], [100, 92]];
    for (let trial = 0; trial < 60; trial++) {
      const H = 1 + (trial % 15);
      const net = trial === 0 ? netFromGenome(createFounderGenome()) : randomNet(H, 500 + trial);
      const k = trial % net.nHid;
      const [x, y] = places[trial % places.length];
      const before = traitsAtBirth(net, x, y);
      const after = traitsAtBirth(duplicateUnit(net, k), x, y);
      for (let t = 0; t < before.length; t++) worst = Math.max(worst, Math.abs(before[t] - after[t]));
    }
    // The integer weights sum exactly; what remains is the order of floating-point additions.
    expect(worst).toBeLessThan(1e-12);
  });

  it('leaves the kin signature unchanged, so a cell and its duplicated daughter stay kin', () => {
    for (let trial = 0; trial < 40; trial++) {
      const net = randomNet(1 + (trial % 15), 900 + trial);
      const dup = duplicateUnit(net, trial % net.nHid);
      expect(Array.from(kinSignature(dup))).toEqual(Array.from(kinSignature(net)));
    }
  });

  it('does nothing at the maximum', () => {
    const net = randomNet(HID_MAX, 7);
    expect(duplicateUnit(net, 3)).toBe(net);
  });
});

describe('delete a hidden unit', () => {
  it('removes exactly that unit and keeps the others, in order, with their families', () => {
    for (let trial = 0; trial < 40; trial++) {
      const H = 2 + (trial % 14);
      const net = randomNet(H, 300 + trial);
      const k = trial % H;
      const del = deleteUnit(net, k);
      expect(del.nHid).toBe(H - 1);
      expect(del.genome.length).toBe((H - 1) * UNIT_LEN);
      for (let h = 0; h < H; h++) {
        if (h === k) continue;
        const h2 = h < k ? h : h - 1;
        expect(del.family[h2]).toBe(net.family[h]);
        for (let i = 0; i < GRN_IN; i++) expect(inW(del, i, h2)).toBe(inW(net, i, h));
        for (let o = 0; o < GRN_OUT; o++) expect(outW(del, h2, o)).toBe(outW(net, h, o));
      }
    }
  });

  it('undoes a duplication of a unit whose outgoing weights are zero', () => {
    const net = randomNet(6, 11);
    const silent = knockoutUnit(net, 2);
    const back = deleteUnit(duplicateUnit(silent, 2), 6);
    expect(Array.from(back.genome)).toEqual(Array.from(silent.genome));
  });

  it('does nothing at the minimum', () => {
    const net = randomNet(HID_MIN, 9);
    expect(deleteUnit(net, 0)).toBe(net);
  });
});

describe('kin signature and knockout', () => {
  it('for a six-unit genome is the frozen sample genome[0], genome[4], ..., genome[100]', () => {
    const net = randomNet(6, 42);
    const sig = kinSignature(net);
    expect(sig.length).toBe(KIN_SIG_LEN);
    for (let j = 0; j < KIN_SIG_LEN; j++) expect(sig[j]).toBe(net.genome[4 * j]);
  });

  it('knockout zeroes the unit\'s nine outgoing weights and nothing else', () => {
    const net = randomNet(8, 77);
    const ko = knockoutUnit(net, 5);
    for (let i = 0; i < GRN_IN; i++) for (let h = 0; h < 8; h++) expect(inW(ko, i, h)).toBe(inW(net, i, h));
    for (let h = 0; h < 8; h++) {
      for (let o = 0; o < GRN_OUT; o++) expect(outW(ko, h, o)).toBe(h === 5 ? 0 : outW(net, h, o));
    }
  });

  it('knocking out the only unit puts every sigmoid trait at 0.5', () => {
    const traits = traitsAtBirth(knockoutUnit(randomNet(1, 3), 0), 40, 40);
    expect(traits.slice(0, 6)).toEqual([0.5, 0.5, 0.5, 0.5, 0.5, 0.5]);
  });
});

describe('growable world: inheritance, bounds, determinism, conservation', () => {
  const live = { gw: 24, gh: 16, grazing: true, swimming: true };

  it('inherits the hidden-unit count unchanged when structural rates are zero', () => {
    const w = new ReefGrowWorld(defaultReefConfig({ ...live, seed: 6 }));
    const base = duplicateUnit(duplicateUnit(duplicateUnit(netFromGenome(createFounderGenome()), 0), 1), 3);
    expect(base.nHid).toBe(9);
    for (let i = 0; i < 12; i++) w.seedCell((i + 0.5) * 16, w.height - 5, base, i + 1, 16, 4, 8);
    w.stepN(1500);
    expect(w.totalDivisions).toBeGreaterThan(50);
    expect(w.cells.length).toBeGreaterThan(0);
    for (const c of w.cells) {
      expect(c.nHid).toBe(9);
      expect(c.genome.length).toBe(9 * UNIT_LEN);
      expect(Array.from(c.family)).toEqual(Array.from(base.family));
    }
  });

  it('a daughter differs from her mother by at most one unit, and the count stays inside the bounds', () => {
    const w = new ReefGrowWorld(defaultReefConfig({ ...live, seed: 8, dupRate: 0.3, delRate: 0.3, shadow: true }));
    w.seedDefaultFounders(16);
    const sizeOf = new Map<number, number>();
    let checked = 0;
    for (let t = 0; t < 2500; t++) {
      w.step();
      const byId = new Map<number, ReefCell>();
      for (const c of w.cells) byId.set(c.id, c);
      for (const c of w.cells) {
        expect(c.nHid).toBeGreaterThanOrEqual(HID_MIN);
        expect(c.nHid).toBeLessThanOrEqual(HID_MAX);
        expect(c.genome.length).toBe(c.nHid * UNIT_LEN);
        expect(c.family.length).toBe(c.nHid);
        expect(c.shadow!.nHid).toBeGreaterThanOrEqual(HID_MIN);
        expect(c.shadow!.nHid).toBeLessThanOrEqual(HID_MAX);
        expect(c.shadow!.genome.length).toBe(c.shadow!.nHid * UNIT_LEN);
        if (!sizeOf.has(c.id)) {
          sizeOf.set(c.id, c.nHid);
          // A newborn is added in the step its mother divided, and she is still alive at the end of that step.
          if (c.parentId !== 0) {
            const mother = byId.get(c.parentId)!;
            expect(mother).toBeDefined();
            expect(c.gen).toBe(mother.gen + 1);
            expect(Math.abs(c.nHid - mother.nHid)).toBeLessThanOrEqual(1);
            expect(Math.abs(c.shadow!.nHid - mother.shadow!.nHid)).toBeLessThanOrEqual(1);
            checked++;
          }
        } else {
          // A living cell's own network never changes size.
          expect(c.nHid).toBe(sizeOf.get(c.id));
        }
      }
    }
    expect(checked).toBeGreaterThan(200);
    const h = observeHidden(w);
    expect(h.maxHid).toBeGreaterThan(h.minHid);
    expect(observeMatter(w).residual).toBe(0);
  });

  it('pins the count at the bounds under one-sided pressure', () => {
    const up = new ReefGrowWorld(defaultReefConfig({ gw: 24, gh: 16, seed: 3, mutation: false, shadow: true, dupRate: 1, delRate: 0 }));
    up.seedDefaultFounders(12);
    up.stepN(4000);
    expect(up.cells.length).toBeGreaterThan(0);
    expect(Math.max(...up.cells.map((c) => c.shadow!.nHid))).toBe(HID_MAX);
    const down = new ReefGrowWorld(defaultReefConfig({ gw: 24, gh: 16, seed: 3, mutation: false, shadow: true, dupRate: 0, delRate: 1 }));
    down.seedDefaultFounders(12);
    down.stepN(4000);
    expect(Math.min(...down.cells.map((c) => c.shadow!.nHid))).toBe(HID_MIN);
    for (const c of down.cells) expect(c.shadow!.nHid).toBeGreaterThanOrEqual(HID_MIN);
  });

  it('is bit-deterministic with every growth feature on', () => {
    const cfg = defaultReefConfig({ ...live, seed: 12, dupRate: 0.05, delRate: 0.05, eHidden: 0.003, shadow: true });
    const a = new ReefGrowWorld(cfg);
    const b = new ReefGrowWorld(cfg);
    a.seedDefaultFounders(16);
    b.seedDefaultFounders(16);
    for (let t = 0; t < 1200; t++) {
      a.step();
      if (t % 30 === 0) {
        observeHidden(a);
        observeMatter(a);
      }
    }
    b.stepN(1200);
    expect(firstDifference(fullState(a), fullState(b))).toBe(-1);
    expect(a.cells.map((c) => c.nHid)).toEqual(b.cells.map((c) => c.nHid));
    expect(a.cells.map((c) => Array.from(c.shadow!.genome))).toEqual(b.cells.map((c) => Array.from(c.shadow!.genome)));
  });

  it('conserves matter exactly (residual 0) in every arm, with matter never negative', () => {
    const arms = [
      { name: 'live free', o: { dupRate: 0.05, delRate: 0.05 } },
      { name: 'live cost', o: { dupRate: 0.05, delRate: 0.05, eHidden: 0.003 } },
      { name: 'twin free', o: { mutation: false, shadow: true, dupRate: 0.05, delRate: 0.05 } },
      { name: 'twin cost', o: { mutation: false, shadow: true, costOnShadow: true, dupRate: 0.05, delRate: 0.05, eHidden: 0.003 } },
    ];
    for (const arm of arms) {
      const w = new ReefGrowWorld(defaultReefConfig({ ...live, seed: 10, ...arm.o }));
      w.seedDefaultFounders(16);
      expect(observeMatter(w).residual).toBe(0);
      for (let t = 0; t < 1500; t += 100) {
        w.stepN(100);
        expect(observeMatter(w).residual, `${arm.name} at ${w.stepCount}`).toBe(0);
        for (let i = 0; i < w.nut.length; i++) {
          expect(w.nut[i]).toBeGreaterThanOrEqual(0);
          expect(w.det[i]).toBeGreaterThanOrEqual(0);
        }
        for (const c of w.cells) {
          expect(c.mass).toBeGreaterThanOrEqual(0);
          expect(c.nut).toBeGreaterThanOrEqual(0);
          expect(Number.isFinite(c.energy)).toBe(true);
        }
      }
      expect(w.cells.length, `${arm.name} alive`).toBeGreaterThan(0);
    }
  });

  it('charges eHidden per unit above six and refunds below, on the expressed or the shadow network', () => {
    const energyAfterOneStep = (net: Net, eHidden: number, shadow: Net | null): number => {
      const w = new ReefGrowWorld(
        defaultReefConfig({ gw: 16, gh: 12, seed: 2, mutation: false, lightIntensity: 0, initDetSeabed: 0, initNutPerTile: 3, eHidden, shadow: shadow !== null, costOnShadow: shadow !== null }),
      );
      const c = w.seedCell(40, 40, net, 1, 16, 0, 6.0, shadow)!;
      w.step();
      return c.energy;
    };
    const six = netFromGenome(createFounderGenome());
    const nine = duplicateUnit(duplicateUnit(duplicateUnit(six, 2), 4), 5); // silent units: same traits
    const four = deleteUnit(deleteUnit(six, 5), 4);
    const e = 0.003;
    const base = energyAfterOneStep(six, 0, null);
    expect(energyAfterOneStep(six, e, null)).toBe(base);
    expect(energyAfterOneStep(nine, 0, null)).toBeCloseTo(base, 12);
    expect(base - energyAfterOneStep(nine, e, null)).toBeCloseTo(3 * e, 12);
    expect(energyAfterOneStep(four, e, null) - base).toBeCloseTo(2 * e, 12);
    // Costed twin: the expressed network stays six, the charge follows the shadow's size.
    expect(base - energyAfterOneStep(six, e, nine)).toBeCloseTo(3 * e, 12);
  });

  it('rejects rates and costs outside their bounds', () => {
    expect(() => new ReefGrowWorld(defaultReefConfig({ dupRate: -0.1 }))).toThrow();
    expect(() => new ReefGrowWorld(defaultReefConfig({ delRate: 1.5 }))).toThrow();
    expect(() => new ReefGrowWorld(defaultReefConfig({ eHidden: 0.005 }))).toThrow();
    expect(() => new ReefGrowWorld(defaultReefConfig({ eHidden: 0.001, costOnShadow: true }))).toThrow();
    expect(() => netFromGenome(new Int8Array(100))).toThrow();
    expect(() => netFromGenome(new Int8Array((HID_MAX + 1) * UNIT_LEN))).toThrow();
    expect(copyNet(netFromGenome(createFounderGenome())).nHid).toBe(6);
  });
});
