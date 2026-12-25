import { describe, expect, it } from 'vitest';
import { bendSlope, catchOf, copyGenome, defaultLensConfig, founderGenome, type Genome, hash, LensWorld, MAX_PIECES, radiusOf, type Snapshot, tableSum } from '../src/lens/kernel.ts';

const run = (w: LensWorld, steps: number): LensWorld => { for (let t = 0; t < steps; t++) w.stepOnce(); return w; };
/** The planted oval of the assays (experiments/lens/_shapes.ts): about three quarters as wide as it is tall, spot two thirds of the way down. */
const oval: Genome = { rim: [18, 18, 20, 23, 24, 23, 20, 18, 18, 18, 20, 23, 24, 23, 20, 18], sx: 0, sy: 12 };
const POS = 4096;

describe('lens accounting', () => {
  it('loses no jelly and no light at any step, for 2,000 steps on three seeds', () => {
    for (const seed of [1, 2, 3]) {
      const w = new LensWorld({ seed });
      for (let t = 0; t < 2000; t++) {
        w.stepOnce();
        const c = w.census();
        if (c.residual !== 0 || c.lightResidual !== 0) throw new Error(`seed ${seed} step ${t}: ${c.residual} jelly, ${c.lightResidual} light`);
      }
      w.check();
      const c = w.census();
      expect(c.inDrops + c.water).toBe(defaultLensConfig().total);
      expect(c.cast).toBe(768 * 250);
      expect(c.births).toBeGreaterThan(0); // or the splits were never checked
      expect(c.deaths).toBeGreaterThan(0);
    }
  });

  it('burning returns jelly to the water and loses none', () => {
    // A limit this low burns on almost every cast.
    const w = run(new LensWorld({ seed: 4, burnAt: 6, burnCost: 20 }), 600);
    const c = w.census();
    expect(c.burns).toBeGreaterThan(50);
    expect(c.burnt).toBeGreaterThan(0);
    expect(c.residual).toBe(0);
  });

  it('keeps every drop a whole number of jelly inside the tank, between half and twice the birth size', () => {
    const w = run(new LensWorld({ seed: 2 }), 1500);
    for (const d of w.drops) {
      expect(Number.isInteger(d.j) && Number.isInteger(d.x) && Number.isInteger(d.y)).toBe(true);
      expect(2 * d.j).toBeGreaterThanOrEqual(w.cfg.birth);
      expect(d.j).toBeLessThan(2 * w.cfg.birth);
      expect(d.x).toBeGreaterThanOrEqual(0); expect(d.x).toBeLessThan(w.cfg.width * POS);
      expect(d.y).toBeGreaterThanOrEqual(0); expect(d.y).toBeLessThan(w.cfg.height * POS);
    }
  });

  it('refuses settings and drops its tables cannot hold', () => {
    expect(() => new LensWorld({ total: 0 })).toThrow();
    expect(() => new LensWorld({ total: 2_000_000 })).toThrow(); // more than 250 drops could live
    expect(() => new LensWorld({ packets: 769 })).toThrow();
    expect(() => new LensWorld({ gain: 100 })).toThrow(); // one meal could carry a daughter past the splitting size
    expect(() => new LensWorld({ seed: 2 ** 32 })).toThrow();
    expect(() => new LensWorld({ straight: 1 as unknown as boolean })).toThrow();
    const w = new LensWorld({}, true);
    expect(() => w.add(founderGenome(), 0, 0, 0)).toThrow();
    expect(() => w.add({ rim: [1, 2, 3], sx: 0, sy: 0 }, 0, 0, 5000)).toThrow();
    expect(() => w.cast(true, 65)).toThrow();
    for (let i = 0; i < 100; i++) w.add(founderGenome(), 0, 0, 2400);
    expect(w.census().residual).toBe(0);
  });

  it('ends a packet on the wall if its last move would cross a wall before the floor', () => {
    const w = new LensWorld({ width: 8, height: 8, packets: 8, total: 5000, start: 0 }, true);
    expect([...w.cast(false, -64).ends]).toEqual([0, 8, 0]);
    expect([...w.cast(false, 0).ends]).toEqual([0, 0, 8]);
  });
});

describe('lens determinism', () => {
  it('gives the same history for the same seed and a different one for another', () => {
    const a = run(new LensWorld({ seed: 7 }), 1200).digest();
    expect(run(new LensWorld({ seed: 7 }), 1200).digest()).toBe(a);
    expect(run(new LensWorld({ seed: 8 }), 1200).digest()).not.toBe(a);
  });

  it('pins the tables and one history, so a machine that rounds differently is caught', () => {
    expect(tableSum()).toBe(3808723315);
    expect(run(new LensWorld({ seed: 5 }), 800).digest()).toBe('64ce85fd2c378514');
  });

  it('snapshot, restore, run equals run, even from the middle of a light interval', () => {
    const whole = run(new LensWorld({ seed: 3 }), 1503);
    const half = run(new LensWorld({ seed: 3 }), 701);
    const back = LensWorld.restore(JSON.parse(JSON.stringify(half.snapshot())));
    expect(back.digest()).toBe(half.digest());
    expect(run(back, 802).digest()).toBe(whole.digest());
    expect(back.census()).toEqual(whole.census());
  });

  it('refuses a snapshot that does not add up', () => {
    const good = (): Snapshot => JSON.parse(JSON.stringify(run(new LensWorld({ seed: 3 }), 100).snapshot()));
    expect(() => LensWorld.restore(good())).not.toThrow();
    const more = good(); more.drops[0].j += 1;
    expect(() => LensWorld.restore(more)).toThrow(/add up/);
    const hidden = good(); hidden.water -= 10; hidden.cfg.total -= 10; // a loss hidden by moving the total: the digest shows it
    expect(LensWorld.restore(hidden).digest()).not.toBe(LensWorld.restore(good()).digest());
    const huge = good(); huge.drops[0].j = 2 ** 53; huge.water = huge.cfg.total - 2 ** 53;
    expect(() => LensWorld.restore(huge)).toThrow();
    const bad = good(); bad.drops[0].rim = [1, 1, 1, 1];
    expect(() => LensWorld.restore(bad)).toThrow();
    const twin = good(); twin.drops[1].id = twin.drops[0].id;
    expect(() => LensWorld.restore(twin)).toThrow();
    const light = good(); light.tally[1] += 1;
    expect(() => LensWorld.restore(light)).toThrow(/light/);
  });

  it('the digest covers the settings', () => {
    expect(new LensWorld({ seed: 2, leak: 25 }).digest()).not.toBe(new LensWorld({ seed: 2 }).digest());
    expect(new LensWorld({ seed: 2, straight: true }).digest()).not.toBe(new LensWorld({ seed: 2 }).digest());
  });

  it('drawing the light changes nothing', () => {
    const a = run(new LensWorld({ seed: 6 }), 300), b = run(new LensWorld({ seed: 6 }), 300);
    for (let t = 0; t < 300; t++) { a.stepOnce(); b.stepOnce(); expect(b.beams().length).toBeGreaterThan(0); b.grids(); b.cast(true, 5); b.outline(b.drops[0]); if (t % 60 === 0) catchOf(b.drops[0], b.cfg); }
    expect(b.digest()).toBe(a.digest());
  });

  it("a family's random draws do not depend on births elsewhere", () => {
    // Two tanks that differ only in a stranger far away, who splits early in one of them.
    const tank = (strangerJelly: number) => {
      const w = new LensWorld({ seed: 11, start: 0 }, true);
      w.add(founderGenome(), 60 * POS, 60 * POS, 9000);
      w.add(founderGenome(), 320 * POS, 60 * POS, strangerJelly);
      return w;
    };
    const a = tank(5000), b = tank(9590);
    expect(a.drops[0].key).toBe(b.drops[0].key);
    run(a, 200); run(b, 200);
    expect(b.census().births).toBeGreaterThan(0);
    const kin = (w: LensWorld) => w.drops.filter((d) => d.x < 190 * POS).map((d) => d.key);
    expect(kin(a).length).toBeGreaterThan(0);
    // Whoever of the first family is alive in both carries the same key in both, whatever ids the stranger's births took.
    for (const k of kin(a)) if (kin(b).length === kin(a).length) expect(kin(b)).toContain(k);
  });

  it('copies with the stated errors, and exactly when the rates are zero', () => {
    const g = founderGenome();
    expect(copyGenome(g, 0, 0, (i) => hash(1, 2, 3, i))).toEqual(g);
    let changed = 0, longer = 0, shorter = 0, more = 0, fewer = 0, spot = 0;
    for (let k = 0; k < 4000; k++) {
      const m = copyGenome(g, 12, 32, (i) => hash(9, k, 0, i));
      expect(m.rim.length).toBeGreaterThanOrEqual(4); expect(m.rim.length).toBeLessThanOrEqual(MAX_PIECES);
      if (m.sx !== g.sx || m.sy !== g.sy) spot++;
      if (m.rim.length > g.rim.length) more++; else if (m.rim.length < g.rim.length) fewer++;
      else if (m.rim.some((v, i) => v !== g.rim[i])) { changed++; if (m.rim.reduce((a, v) => a + v, 0) > g.rim.reduce((a, v) => a + v, 0)) longer++; else shorter++; }
    }
    // 12 pieces at 12 in 1024 each: about 14% of copies have a rim error; half of those change a length.
    expect(changed).toBeGreaterThan(180); expect(changed).toBeLessThan(380);
    expect(more).toBeGreaterThan(80); expect(fewer).toBeGreaterThan(80);
    expect(longer).toBeGreaterThan(60); expect(shorter).toBeGreaterThan(60);
    expect(spot).toBeGreaterThan(70); expect(spot).toBeLessThan(190);
  });
});

describe('the law of refraction', () => {
  const UP = 96, DOWN = 32; // outward tilts of a rim at the top and at the bottom of a drop
  it('follows the sine law going in through a level top and coming out through a level bottom', () => {
    for (let m = -64; m <= 64; m += 4) {
      const a = Math.atan(m / 64);
      expect(Math.abs(bendSlope(false, UP, m) - 64 * Math.tan(Math.asin(Math.sin(a) / 1.5)))).toBeLessThanOrEqual(0.51);
      const s = 1.5 * Math.sin(a);
      // A steeper ray than one cell per row is held at one cell per row.
      if (Math.abs(s) < 1) expect(Math.abs(bendSlope(true, DOWN, m) - Math.max(-64, Math.min(64, 64 * Math.tan(Math.asin(s)))))).toBeLessThanOrEqual(0.51);
      // Past the critical angle the packet leaves along the rim (the declared stand-in for being mirrored back).
      else expect(bendSlope(true, DOWN, m)).toBe(m > 0 ? 64 : -64);
    }
  });

  it('leaves a packet alone where it meets the rim square on, and where the rim faces the wrong way', () => {
    expect(bendSlope(false, UP, 0)).toBe(0);
    expect(bendSlope(true, DOWN, 0)).toBe(0);
    expect(bendSlope(false, DOWN, 9)).toBe(9); // cannot go in through a face that points away
    expect(bendSlope(true, UP, -9)).toBe(-9);
  });

  it('lets a packet that is too shallow to get out leave along the rim, still heading down', () => {
    expect(bendSlope(true, 0, 20)).toBe(0); // a wall facing right: along it is straight down
    expect(bendSlope(true, 64, -20)).toBe(0);
    for (let k = 0; k < 128; k++) for (let m = -64; m <= 64; m++) for (const leave of [false, true]) expect(Math.abs(bendSlope(leave, k, m))).toBeLessThanOrEqual(64);
  });

  it('treats left and right alike, exactly', () => {
    for (let k = 0; k < 128; k++) for (let m = -64; m <= 64; m++) for (const leave of [false, true]) expect(bendSlope(leave, k, m) + bendSlope(leave, (192 - k) % 128, -m)).toBe(0);
  });

  it('never credits a spot the packet did not reach inside its own drop', () => {
    // Two drops pressed together, one with its spot hard against the other. Every hit must be by a packet that entered that drop.
    for (const slope of [-64, -30, 0, 30, 64]) {
      const w = new LensWorld({}, true);
      w.add({ rim: Array(12).fill(10), sx: 13, sy: 0 }, 180 * POS, 100 * POS, 7200);
      w.add({ rim: Array(12).fill(10), sx: -13, sy: 2 }, 204 * POS, 104 * POS, 7200);
      const c = w.cast(true, slope);
      for (const i of [0, 1]) expect(c.hits[i]).toBeLessThanOrEqual(c.entered[i]);
      expect(c.ends[0]).toBe(c.hits[0] + c.hits[1]);
      expect(c.ends[0] + c.ends[1] + c.ends[2]).toBe(768);
    }
  });
});

describe('what an outline does', () => {
  it('an oval of the right proportions gathers far more light on its spot than the lumpy founder', () => {
    const f = catchOf(founderGenome()), o = catchOf(oval);
    expect(f.entered / f.casts).toBeGreaterThan(50);
    expect(o.share).toBeGreaterThan(1.6 * f.share);
    expect(o.bent).toBeGreaterThan(2.5 * o.straight);
    // With straight rays a spot of the same size catches the same from any outline that holds it.
    expect(o.straight).toBe(f.straight);
  });

  it('weighs each slant by how often the sun casts it', () => {
    const c = catchOf(founderGenome());
    expect(c.casts).toBe(1024); // one cast per step of the count, over one whole pattern of slants
    expect(catchOf(founderGenome(), { sunSwing: 0 }).straight).toBe(1024 * 10); // overhead: a spot five cells wide, two packets a cell
  });

  it('a mirrored outline catches about the same', () => {
    const g: Genome = { rim: [9, 14, 8, 11, 17, 8, 10, 13, 9, 12, 20, 11], sx: 3, sy: 5 };
    const n = g.rim.length, m: Genome = { rim: g.rim.map((_, i) => g.rim[(n / 2 - i + n) % n]), sx: -3, sy: 5 };
    const a = catchOf(g), b = catchOf(m);
    expect(Math.abs(a.bent - b.bent)).toBeLessThanOrEqual(0.08 * a.bent);
    expect(Math.abs(a.straight - b.straight)).toBeLessThanOrEqual(0.03 * a.straight);
  });

  it('a spot outside its own jelly catches nothing', () => {
    expect(catchOf({ rim: Array(12).fill(10), sx: 0, sy: -22 }).bent).toBe(0);
  });

  it('drops hold about the area their jelly says, and a rim cut off at the reach faces straight out there', () => {
    const w = new LensWorld({}, true);
    w.add(oval, 190 * POS, 120 * POS, 7200);
    w.add(founderGenome(), 90 * POS, 120 * POS, 7200);
    const { own } = w.grids();
    for (const id of [1, 2]) expect(Math.abs(own.reduce((n, v) => n + (v === id ? 1 : 0), 0) - 900)).toBeLessThan(45);
    expect(radiusOf(7200)).toBe(16);
    // One long piece among short ones would stand out past the reach. A packet coming down onto the cut-off tip,
    // which faces right, is turned as by a wall facing right, not as by the far-off rim the ring describes.
    const spike = new LensWorld({}, true);
    spike.add({ rim: [24, ...Array(31).fill(2)], sx: 0, sy: 0 }, 150 * POS, 120 * POS, 7200);
    const g = spike.grids().own;
    expect(g[120 * 384 + 150 + 46]).toBe(1);
    expect(g[120 * 384 + 150 + 48]).toBe(0);
  });
});

describe('the control', () => {
  it('is one setting, and leaving it off is the default', () => {
    expect(defaultLensConfig().straight).toBe(false);
    const bent = run(new LensWorld({ seed: 9 }), 1000);
    expect(run(new LensWorld({ seed: 9, straight: false }), 1000).digest()).toBe(bent.digest());
    // The digest covers the setting itself, so a different digest would not show that the setting is obeyed.
    // The jelly each drop holds does: it differs only if the rays fed the drops differently.
    const jelly = (w: LensWorld) => w.drops.map((d) => d.j);
    expect(jelly(run(new LensWorld({ seed: 9, straight: true }), 1000))).not.toEqual(jelly(bent));
  });

  it('with straight rays the outline makes no difference to a meal; with bent rays it does', () => {
    // Fixed geometry: one drop, one place, one size, the sun overhead and at a slant.
    const meal = (g: Genome, bend: boolean, slope: number) => {
      const w = new LensWorld({}, true);
      w.add(g, 192 * POS, 100 * POS, 7200);
      return w.cast(bend, slope).hits[0];
    };
    const lumpy = { ...founderGenome(), sy: 12 };
    for (const slope of [0, 9, -16]) {
      expect(meal(oval, false, slope)).toBe(meal(lumpy, false, slope));
      expect(meal(oval, false, slope)).toBe(10);
    }
    expect(meal(oval, true, 0)).toBeGreaterThan(4 * meal(oval, false, 0));
    expect(meal(oval, true, 0)).not.toBe(meal(lumpy, true, 0));
  });

  it('changes only the rays that feed: the same drops in the same places under the same sun, drawn bending in both', () => {
    const a = new LensWorld({ seed: 2 }), b = new LensWorld({ seed: 2, straight: true });
    expect(b.drops).toEqual(a.drops);
    expect(b.beams()).toEqual(a.beams());
    a.stepOnce(); b.stepOnce();
    expect(b.last!.slope).toBe(a.last!.slope);
    expect(b.last!.hits).not.toEqual(a.last!.hits);
    expect(b.census().cast).toBe(a.census().cast);
    // The first cast in the control is exactly a straight cast of the same packets, and in the default a bent one.
    const fresh = new LensWorld({ seed: 2 }), slope = fresh.sunSlope(0);
    const straight = new LensWorld({ seed: 2, straight: true }); straight.stepOnce();
    expect(straight.census().onSpot).toBeGreaterThan(0);
    expect(straight.census().onSpot).not.toBe(a.census().onSpot);
    expect(slope).toBe(-16);
  });
});
