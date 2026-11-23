import { describe, expect, it } from 'vitest';
import { INVENT_DEFAULTS, InventSession } from '../src/dropgenes/invent-view.ts';
import { DG_INVENT_DIFFW_MAX_Q16, DG_INVENT_MAX_Q10, DG_INVENT_NT, DropGenesKernel, defaultDropGenesConfig, type DropGenesConfig } from '../src/dropgenes/kernel.ts';

/**
 * INVENT: variants of the one gene that carry their own effect (dgInventTables in the kernel). Three things are pinned here and
 * no more: with no copy error the world is today's one-gene world step for step; with copy errors on, matter is
 * conserved exactly and a seed gives one history; and the keys refuse what they cannot be combined with.
 */
const FUEL_ONLY = { diffT: 0.1, diffF: 0.6, diffA: 0.44, capPerTile: 64, gated: true, mutPar: 1e-5 } as const;
const SLOTS = 15;
const S = 2 + SLOTS;

function found(w: DropGenesKernel, size: number, grow: boolean): void {
  const gridN = Math.floor(size / 16);
  for (let gy = 0; gy < gridN; gy++) {
    for (let gx = 0; gx < gridN; gx++) w.seedDroplet(Math.floor(((gx + 0.5) / gridN) * size), Math.floor(((gy + 0.5) / gridN) * size), 3);
  }
  if (grow) w.seedGrow(2, [0], 0.125);
  else w.seedTemplates(2, 0.125, 0);
}

function invent(size: number, seed: number, ov: Partial<DropGenesConfig>): DropGenesKernel {
  const w = new DropGenesKernel(defaultDropGenesConfig({ width: size, height: size, genes: 1, seed, ...FUEL_ONLY, inventSlots: SLOTS, ...ov }));
  found(w, size, true);
  return w;
}

describe('dropgenes invent', () => {
  it('with no copy error it is the one-gene world with its parasite, after every step', () => {
    for (const seed of [1, 2]) {
      const size = 32;
      const old = new DropGenesKernel(defaultDropGenesConfig({ width: size, height: size, genes: 1, seed, ...FUEL_ONLY, mutPar: 1e-3 }));
      found(old, size, false);
      const inv = invent(size, seed, { inventMut: 0, mutPar: 1e-3 });
      let parasites = 0;
      for (let step = 1; step <= 1500; step++) {
        old.step();
        inv.step();
        for (let i = 0; i < old.nTiles; i++) {
          if (old.A[i] !== inv.A[i] || old.F[i] !== inv.F[i] || old.W[i] !== inv.W[i] || old.T[2 * i] !== inv.T[S * i] || old.T[2 * i + 1] !== inv.T[S * i + 1]) {
            throw new Error(`seed ${seed} step ${step} tile ${i} differs`);
          }
          for (let s = 2; s < S; s++) if (inv.T[S * i + s] !== 0) throw new Error(`seed ${seed} step ${step} tile ${i}: slot ${s} is not empty`);
          parasites += old.T[2 * i + 1];
        }
      }
      expect(parasites).toBeGreaterThan(0); // the comparison saw parasites, not only the core
      expect(inv.inventMade).toBe(0);
    }
  });

  it('with copy errors on, matter is conserved at every step, kinds arise, and a seed gives one history', () => {
    const a = invent(32, 3, { inventMut: 0.01, inventStep: 0.25 });
    const b = invent(32, 3, { inventMut: 0.01, inventStep: 0.25 });
    let sawEffect = false;
    for (let step = 1; step <= 1200; step++) {
      a.step();
      b.step();
      expect(a.totalMatter()).toBe(a.initTotalMatter);
      if (step % 100 === 0) expect(a.digest()).toBe(b.digest());
      const f = a.inventField();
      for (let i = 0; i < a.nTiles && !sawEffect; i++) if (f.keep[i] !== 0 || f.build[i] !== 0 || f.fuelRate[i] !== a.p.diffFQ16 || f.diffW[i] !== a.p.diffWQ16) sawEffect = true;
    }
    expect(a.inventMade).toBeGreaterThan(10);
    expect(sawEffect).toBe(true);
    const kinds = a.inventKinds();
    expect(kinds.length).toBeGreaterThan(0);
    expect(kinds).toEqual(b.inventKinds());
    const ids = new Set(kinds.map((k) => k.id));
    expect(ids.size).toBe(kinds.length); // serial numbers are never shared by two live kinds
    for (const k of kinds) {
      expect(k.species).toBeGreaterThanOrEqual(2);
      for (const e of k.eff) expect(Math.abs(e)).toBeLessThanOrEqual(DG_INVENT_MAX_Q10);
      expect(k.eff.some((e) => e !== 0) || k.parent !== 0).toBe(true);
    }
    // The table is state: the same fields with a different table is a different digest.
    const before = a.digest();
    a.inventEff[kinds[0].species * DG_INVENT_NT] += 1;
    expect(a.digest()).not.toBe(before);
  });

  it('the neutral twin has the same kinds arising but changes no rate', () => {
    const w = invent(32, 4, { inventMut: 0.01, inventNeutral: true });
    for (let step = 1; step <= 600; step++) {
      w.step();
      const f = w.inventField();
      for (let i = 0; i < w.nTiles; i++) {
        if (f.keep[i] !== 0 || f.build[i] !== 0 || f.fuelRate[i] !== w.p.diffFQ16 || f.diffW[i] !== w.p.diffWQ16) throw new Error(`step ${step} tile ${i}: a rate changed in the neutral twin`);
      }
    }
    expect(w.inventMade).toBeGreaterThan(0);
  });

  it('the page session steps, paints both pictures and reads the variants', () => {
    const session = new InventSession({ ...INVENT_DEFAULTS, size: 32, seed: 2, mut: 0.01 });
    expect(session.advance(400)).toBe(400);
    const f = session.frame();
    expect(f.form.length).toBe(32 * 32 * 4);
    expect(f.paint.length).toBe(32 * 32 * 4);
    expect(f.residual).toBe('0');
    expect(f.readouts.step).toBe(400);
    expect(f.readouts.compartments).toBeGreaterThan(0);
    expect(f.readouts.made).toBeGreaterThan(0);
    let lit = 0;
    for (let i = 0; i < f.form.length; i += 4) if (f.form[i] > 100) lit++;
    expect(lit).toBeGreaterThan(0); // some wall is drawn
    const leads = f.readouts.kinds.reduce((n, k) => n + k.leads, 0) + f.readouts.founderLeads;
    expect(leads).toBe(f.readouts.compartments); // every compartment is led by exactly one variant
    // Between two censuses the readouts stay those of the last census, whatever the slots have done since.
    session.advance(25);
    const g = session.frame();
    expect(g.readouts.step).toBe(400);
    expect(g.readouts.kinds.reduce((n, k) => n + k.leads, 0) + g.readouts.founderLeads).toBe(g.readouts.compartments);
  });

  it('spread never takes wall diffusion above the largest rate the kernel allows, and the wall bound holds', () => {
    const w = invent(32, 5, { inventMut: 0, diffW: 0.25 });
    w.inventPlant([0, 0, 0, 512, 0], 4);
    let changed = false;
    for (let step = 1; step <= 300; step++) {
      w.step(); // throws if any tile's wall passes DG_WALL_MAX
      const f = w.inventField();
      for (let i = 0; i < w.nTiles; i++) if (f.diffW[i] > DG_INVENT_DIFFW_MAX_Q16) throw new Error(`step ${step} tile ${i}: wall diffusion ${f.diffW[i]}`);
      expect(w.totalMatter()).toBe(w.initTotalMatter);
    }
    const v = invent(32, 5, { inventMut: 0 });
    v.inventPlant([0, 0, 0, 512, 0], 4);
    v.step();
    const f = v.inventField();
    for (let i = 0; i < v.nTiles && !changed; i++) if (f.diffW[i] > v.p.diffWQ16) changed = true;
    expect(changed).toBe(true); // at the default diffW the planted variant does raise it
  });

  it('a plant that cannot be seeded leaves the table untouched', () => {
    const w = invent(32, 6, { inventMut: 0, inventSlots: 1 });
    expect(() => w.inventPlant([0, 0, 0, 0, 0], -1)).toThrow(/non-negative/);
    expect(w.inventPlant([64, 0, 0, 0, 0], 1)).toBe(2);
    expect(() => w.inventPlant([64, 0, 0, 0, 0], 1)).toThrow(/no empty slot/);
  });

  it('a recast hands founding copies to a variant on its columns only, moves no matter, and starts the two halves apart', () => {
    const w = invent(32, 7, { inventMut: 0 });
    const before = w.totalMatter();
    const copies = (x0: number, x1: number, s: number) => {
      let n = 0;
      for (let i = 0; i < w.nTiles; i++) if (i % 32 >= x0 && i % 32 < x1) n += w.T[i * S + s];
      return n;
    };
    const left = copies(0, 16, 0);
    const right = copies(16, 32, 0);
    expect(left).toBeGreaterThan(0);
    expect(() => w.inventRecast([0, 0, 0, -512, 0], 16, 16)).toThrow(/columns/);
    expect(() => w.inventRecast([0, 0, 0, -600, 0], 0, 16)).toThrow(/Invalid effect number/);
    expect(w.inventKinds().length).toBe(0); // a refused recast leaves the table alone
    expect(w.inventRecast([0, 0, 0, -512, 0], 0, 16)).toBe(2);
    expect(copies(0, 16, 2)).toBe(left);
    expect(copies(0, 16, 0)).toBe(0);
    expect(copies(16, 32, 0)).toBe(right);
    expect(w.totalMatter()).toBe(before);

    const session = new InventSession({ ...INVENT_DEFAULTS, seed: 7, size: 32, mut: 0, start: 'halves' });
    const k = session.world.inventKinds();
    expect(k.map((x) => x.eff[3])).toEqual([-512, 512]);
    expect(k.map((x) => x.id)).toEqual([1, 2]);
    let founding = 0;
    for (let i = 0; i < session.world.nTiles; i++) founding += session.world.T[i * S];
    expect(founding).toBe(0);
    // Tight copies (slot 2) only in the left half, loose copies (slot 3) only in the right.
    const side = [0, 0, 0, 0];
    for (let i = 0; i < session.world.nTiles; i++) {
      const right = i % 32 >= 16 ? 1 : 0;
      side[right] += session.world.T[i * S + 2];
      side[2 + right] += session.world.T[i * S + 3];
    }
    expect(side[0]).toBeGreaterThan(0);
    expect(side[1]).toBe(0);
    expect(side[2]).toBe(0);
    expect(side[3]).toBeGreaterThan(0);
    expect(() => new InventSession({ ...INVENT_DEFAULTS, seed: 7, size: 32, mut: 0, start: 'half' as never })).toThrow(/Unknown start/);
    session.advance(300);
    const f = session.frame();
    expect(f.residual).toBe('0');
    expect(f.readouts.founderLeads).toBe(0);
    expect(f.readouts.inventedShare).toBeGreaterThan(0.5);
    const again = new InventSession({ ...INVENT_DEFAULTS, seed: 7, size: 32, mut: 0, start: 'halves' });
    again.advance(300);
    expect(again.world.digest()).toBe(session.world.digest());
  });

  it('with inventMove set and no moving variant the world is the still one, step for step', () => {
    const still = invent(32, 8, { inventMut: 0 });
    const moving = invent(32, 8, { inventMut: 0, inventMove: 1 / 64 });
    still.inventRecast([0, 0, 0, -256, 0], 0, 32);
    moving.inventRecast([0, 0, 0, -256, 0], 0, 32);
    for (let n = 0; n < 400; n++) {
      still.step();
      moving.step();
      if (n % 50 === 49) {
        expect(Array.from(moving.W)).toEqual(Array.from(still.W));
        expect(Array.from(moving.T)).toEqual(Array.from(still.T));
        expect(Array.from(moving.F)).toEqual(Array.from(still.F));
      }
    }
  });

  it('bodies that move: matter is conserved at every step, the wall bound holds, a seed gives one history, and the neutral twin stays put', () => {
    const make = (eff: number[], neutral = false) => {
      const w = invent(32, 9, { inventMut: 1e-3, inventMove: 1 / 16, inventNeutral: neutral });
      w.inventRecast(eff, 0, 32);
      return w;
    };
    const fast = [0, 0, 0, 0, 0, 512, -512, 512]; // heading and chase together: the drift clamp is reached
    const a = make(fast);
    const b = make(fast);
    const sit = make([0, 0, 0, 0, 0]);
    const start = a.totalMatter();
    let top = 0;
    for (let n = 0; n < 600; n++) {
      a.step();
      b.step();
      sit.step();
      expect(a.totalMatter()).toBe(start);
      for (let i = 0; i < a.nTiles; i++) if (a.W[i] > top) top = a.W[i];
    }
    expect(top).toBeLessThanOrEqual(64 * 1024);
    expect(b.digest()).toBe(a.digest());
    expect(Array.from(a.T)).not.toEqual(Array.from(sit.T));
    const { vx, vy } = a.inventField();
    let moving = 0;
    for (let i = 0; i < a.nTiles; i++) {
      expect(Math.abs(vx[i])).toBeLessThanOrEqual(2 * 4096);
      expect(Math.abs(vy[i])).toBeLessThanOrEqual(2 * 4096);
      if (vx[i] !== 0 || vy[i] !== 0) moving++;
    }
    expect(moving).toBeGreaterThan(0);
    // A copy error may now move any of the eight numbers: some variant differs from the planted one in the last three.
    expect(a.inventKinds().some((k) => k.eff[5] !== 512 || k.eff[6] !== -512 || k.eff[7] !== 512)).toBe(true);

    // The neutral twin of a mover is the still world with the same variant planted: nothing drifts.
    const twin = invent(32, 9, { inventMut: 0, inventMove: 1 / 16, inventNeutral: true });
    const plain = invent(32, 9, { inventMut: 0, inventNeutral: true });
    twin.inventRecast([0, 0, 0, 0, 0, 512, 0, 512], 0, 32);
    plain.inventRecast([0, 0, 0, 0, 0], 0, 32);
    for (let n = 0; n < 300; n++) {
      twin.step();
      plain.step();
    }
    expect(Array.from(twin.W)).toEqual(Array.from(plain.W));
    expect(Array.from(twin.T)).toEqual(Array.from(plain.T));
    const f = twin.inventField();
    expect(f.vx.every((v) => v === 0) && f.vy.every((v) => v === 0)).toBe(true);
  });

  it('an eastward heading carries a lone body east', () => {
    const lone = (eff: number[]) => {
      const w = new DropGenesKernel(defaultDropGenesConfig({ width: 32, height: 32, seed: 3, genes: 1, ...FUEL_ONLY, mutPar: 0, inventSlots: SLOTS, inventMut: 0, inventMove: 1 / 32 }));
      w.seedDroplet(8, 16, 3);
      w.seedGrow(2, [0], 0.125);
      w.inventRecast(eff, 0, 32);
      return w;
    };
    // Mean column of the gene copies, as an angle so the wrap does not matter; the body starts at column 8.
    const column = (w: DropGenesKernel) => {
      let sx = 0;
      let cx = 0;
      for (let i = 0; i < w.nTiles; i++) {
        let c = 0;
        for (let s = 2; s < S; s++) c += w.T[i * S + s];
        const a = ((i % 32) / 32) * 2 * Math.PI;
        sx += c * Math.sin(a);
        cx += c * Math.cos(a);
      }
      return ((Math.atan2(sx, cx) / (2 * Math.PI)) * 32 + 32) % 32;
    };
    const east = lone([0, 0, 0, 0, 0, 512, 0, 0]);
    const sit = lone([0, 0, 0, 0, 0]);
    for (let n = 0; n < 160; n++) {
      east.step();
      sit.step();
    }
    expect(Math.abs(column(sit) - 8)).toBeLessThan(1);
    expect(column(east) - column(sit)).toBeGreaterThan(2); // about 5 tiles at 1/32 tile per step
  });

  it('refuses keys it cannot be combined with', () => {
    const base = { width: 32, height: 32, genes: 1, ...FUEL_ONLY };
    expect(() => new DropGenesKernel(defaultDropGenesConfig({ ...base, inventMut: 0.1 }))).toThrow(/need inventSlots/);
    expect(() => new DropGenesKernel(defaultDropGenesConfig({ ...base, inventSlots: 16 }))).toThrow(/Invalid inventSlots/);
    expect(() => new DropGenesKernel(defaultDropGenesConfig({ ...base, genes: 2, inventSlots: 4 }))).toThrow(/genes = 1/);
    expect(() => new DropGenesKernel(defaultDropGenesConfig({ ...base, inventSlots: 4, growKinds: ['keeper'] }))).toThrow(/cannot both be set/);
    expect(() => new DropGenesKernel(defaultDropGenesConfig({ ...base, mutPar: 0, inventSlots: 4, ladderLevels: 3 }))).toThrow(/cannot both be set/);
    expect(() => new DropGenesKernel(defaultDropGenesConfig({ ...base, inventSlots: 4, inventStep: 0.6 }))).toThrow(/Invalid inventStep/);
    expect(() => new DropGenesKernel(defaultDropGenesConfig({ ...base, inventMove: 0.01 }))).toThrow(/need inventSlots/);
    expect(() => new DropGenesKernel(defaultDropGenesConfig({ ...base, inventSlots: 4, inventMove: 0.1 }))).toThrow(/Invalid inventMove/);
    expect(() => new DropGenesKernel(defaultDropGenesConfig({ ...base, inventSlots: 4, inventMove: 0 }))).toThrow(/Invalid inventMove/);
    const stillWorld = invent(32, 1, { inventMut: 0 });
    expect(() => stillWorld.inventRecast([0, 0, 0, 0, 0, 512, 0, 0], 0, 32)).toThrow(/needs 5 effect numbers/);
  });
});
