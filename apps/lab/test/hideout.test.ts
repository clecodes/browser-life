import { describe, expect, it } from 'vitest';
import { BODY, CLEAR, copyError, defaultHideoutConfig, ENTRIES, founderRule, hash, HideoutWorld, makeGround, paintSkin, PATCH, PLAIN, weave } from '../src/hideout/kernel.ts';

const run = (w: HideoutWorld, steps: number) => { for (let t = 0; t < steps; t++) w.stepOnce(); return w; };

describe('hideout accounting', () => {
  it('flesh in animals plus soil never changes, at every step for 2,000 steps on three seeds', () => {
    for (const seed of [1, 2, 3]) {
      const w = new HideoutWorld({ seed });
      const total = w.census().total;
      expect(total).toBe(120 * 64);
      for (let t = 0; t < 2000; t++) {
        w.stepOnce();
        const c = w.census();
        expect(c.residual).toBe(0);
        expect(c.fleshInAnimals + c.soil).toBe(total);
        expect(c.animals).toBeLessThanOrEqual(120);
        expect(c.catches + c.misses).toBe(c.step);
      }
      expect(w.births).toBeGreaterThan(100); // or the world was not turning over and this shows little
    }
  });

  it('the same holds in the control, with the coarse glance, on rough ground, and with a hard copy rule that fails often', () => {
    for (const settings of [{ control: true }, { coarse: true }, { ground: 'rough' as const, minSkin: 226 }, { errorPer256: 256, minSkin: 440, tries: 1 }]) {
      const w = new HideoutWorld({ seed: 4, ...settings });
      for (let t = 0; t < 600; t++) { w.stepOnce(); expect(w.census().residual).toBe(0); }
      expect(w.census().animals).toBeGreaterThan(0);
    }
  });

  it('the picture and the owner map always match the animals', () => {
    const w = run(new HideoutWorld({ seed: 2 }), 700);
    const W = w.cfg.width, pic = w.ground.slice(), owner = new Int16Array(pic.length).fill(-1);
    w.slots.forEach((a, i) => {
      if (!a) return;
      for (let k = 0; k < a.skin.length; k++) {
        if (a.skin[k] === CLEAR) continue;
        const at = (a.y + Math.floor(k / PATCH)) * W + a.x + (k % PATCH);
        expect(owner[at]).toBe(-1); // no two animals share a pixel
        pic[at] = a.skin[k]; owner[at] = i;
      }
    });
    expect(Array.from(w.pic)).toEqual(Array.from(pic));
    expect(Array.from(w.owner)).toEqual(Array.from(owner));
  });
});

describe('hideout determinism', () => {
  it('the same seed gives the same history and a different seed a different one', () => {
    const a = run(new HideoutWorld({ seed: 7 }), 500).digest();
    expect(run(new HideoutWorld({ seed: 7 }), 500).digest()).toBe(a);
    expect(run(new HideoutWorld({ seed: 8 }), 500).digest()).not.toBe(a);
  });

  it('snapshot, restore and run equals run, through text and back', () => {
    for (const settings of [{}, { coarse: true }, { control: true }]) {
      const a = run(new HideoutWorld({ seed: 5, ...settings }), 400);
      const b = HideoutWorld.restore(JSON.parse(JSON.stringify(a.snapshot())));
      expect(b.digest()).toBe(a.digest());
      expect(run(b, 400).digest()).toBe(run(a, 400).digest());
      expect(b.census()).toEqual(a.census());
    }
  });

  it('the control setting exists, and the default run is unchanged by its presence', () => {
    expect(defaultHideoutConfig().control).toBe(false);
    expect(defaultHideoutConfig().coarse).toBe(false);
    const plain = run(new HideoutWorld({ seed: 3 }), 400);
    expect(run(new HideoutWorld({ seed: 3, control: false, coarse: false }), 400).digest()).toBe(plain.digest());
    expect(run(new HideoutWorld({ seed: 3, control: true }), 400).digest()).not.toBe(plain.digest());
  });

  it('in the control the eye looks and learns the same way: at the first catch only who died may differ', () => {
    const a = new HideoutWorld({ seed: 6 }), b = new HideoutWorld({ seed: 6, control: true });
    // On the default settings the first catch comes on the first step (on seeds 1 to 24, tried at the review before
    // the commit), so there is no earlier step on which the two whole states could be compared.
    a.stepOnce(); b.stepOnce();
    expect(a.catches).toBe(1);
    // Both eyes struck the same place and learned the same scrap; only who died may differ.
    expect(b.catches).toBe(a.catches);
    expect(Array.from(b.eye.prey)).toEqual(Array.from(a.eye.prey));
    expect(b.census().animals).toBe(a.census().animals);
  });

  it('a test by a fresh eye, and a swap of the ground and back, change nothing', () => {
    const w = run(new HideoutWorld({ seed: 9 }), 300);
    const before = w.digest();
    const t = w.freshEyeTest(20);
    expect(t.hits).toBeGreaterThan(0);
    expect(w.digest()).toBe(before);
    w.setLayout(1);
    expect(w.digest()).not.toBe(before);
    expect(w.census().residual).toBe(0);
    w.setLayout(PLAIN);
    expect(new Set(w.ground).size).toBe(1);
    w.setLayout(0);
    expect(w.digest()).toBe(before);
  });
});

describe('hideout, what the review found', () => {
  it('a test by a fresh eye between two steps does not change the next step', () => {
    for (const settings of [{}, { glances: 1 }, { groundWeight: 0, preyWeight: 0 }]) {
      const a = run(new HideoutWorld({ seed: 5, ...settings }), 50), b = HideoutWorld.restore(a.snapshot());
      for (let t = 0; t < 30; t++) { b.freshEyeTest(3); a.stepOnce(); b.stepOnce(); expect(b.digest()).toBe(a.digest()); }
    }
  });

  it('settings that could break the count or the draws are refused', () => {
    for (const bad of [{ flesh: 2 ** 52 + 1, animals: 6 }, { groundWeight: -1e308 }, { groundWeight: 1.5 }, { tries: 257 }, { animals: 0 }, { minSkin: 449, errorPer256: 0 }]) {
      expect(() => new HideoutWorld({ seed: 5, ...bad })).toThrow();
    }
  });

  it('no young one is born without a skin, with or without a copy error', () => {
    const w = new HideoutWorld({ seed: 5, errorPer256: 0 });
    for (let i = 0; i < 120; i++) w.plant(i, new Uint8Array(PATCH * PATCH).fill(CLEAR).fill(1, 0, PATCH * 6)); // a thin strip: not a skin
    run(w, 300);
    expect(w.births).toBe(0);
    expect(w.stillborn).toBeGreaterThan(0);
    expect(w.census().residual).toBe(0);
  });

  it('a saved world that cannot be is refused: a copied animal, wrong flesh, a place off the picture, a bad picture', () => {
    const w = run(new HideoutWorld({ seed: 5 }), 100);
    const good = () => JSON.parse(JSON.stringify(w.snapshot()));
    expect(HideoutWorld.restore(good()).digest()).toBe(w.digest());
    const live = w.slots.findIndex((a) => a !== null);
    let s = good(); s.slots[live].flesh = 65; expect(() => HideoutWorld.restore(s)).toThrow();
    s = good(); s.slots[live].x = 600; expect(() => HideoutWorld.restore(s)).toThrow();
    s = good(); s.soil += 64; expect(() => HideoutWorld.restore(s)).toThrow();
    s = good(); s.slots[live].rule = s.slots[live].rule.replace(/^./, '9'); expect(() => HideoutWorld.restore(s)).toThrow();
    s = good(); s.slots.push(s.slots[live]); expect(() => HideoutWorld.restore(s)).toThrow();
    expect(() => w.plant(live, new Uint8Array(PATCH * PATCH).fill(255))).toThrow();
  });
});

describe('hideout skins and ground', () => {
  it('the founder is a plain pale disc, and a rule that paints nothing is not a skin', () => {
    const { skin, area } = paintSkin(founderRule());
    expect(area).toBe(BODY.reduce((n, v) => n + v, 0));
    expect(area).toBeGreaterThan(400);
    for (let k = 0; k < skin.length; k++) expect(skin[k]).toBe(BODY[k] ? 3 : CLEAR);
    expect(paintSkin(new Uint8Array(ENTRIES).fill(CLEAR)).area).toBe(0);
    expect(area).toBeGreaterThanOrEqual(defaultHideoutConfig().minSkin);
  });

  it('a copy error changes at most one entry and keeps every entry in range', () => {
    const rule = founderRule();
    rule[10] = 1;
    for (let k = 0; k < 400; k++) {
      const out = copyError(rule, hash(1, k, 0, 90), hash(1, k, 0, 91), hash(1, k, 0, 92), 64);
      expect(out.length).toBe(ENTRIES);
      expect(out.filter((v, i) => v !== rule[i]).length).toBeLessThanOrEqual(1);
      expect(Math.max(...out)).toBeLessThanOrEqual(CLEAR);
    }
    expect(Array.from(rule.slice(0, 12))).toEqual([3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 1, 3]); // the parent's rule is untouched
  });

  it('rough ground has three kinds side by side, in four greys, and each layout moves them along', () => {
    const cfg = { ...defaultHideoutConfig(), ground: 'rough' as const };
    const home = makeGround(cfg, 0), moved = makeGround(cfg, 1);
    expect(new Set(home)).toEqual(new Set([0, 1, 2, 3]));
    const share = (g: Uint8Array, from: number, to: number, grey: number) => {
      let n = 0, all = 0;
      for (let y = 0; y < cfg.height; y++) for (let x = from; x < to; x++) { all++; if (g[y * cfg.width + x] === grey) n++; }
      return n / all;
    };
    expect(share(home, 0, 170, 3)).toBe(0); // bark has no pale grey
    expect(share(home, 172, 340, 3)).toBeGreaterThan(0.05); // gravel has some
    expect(share(home, 343, 512, 3)).toBe(0); // lichen has none
    expect(share(moved, 0, 170, 3)).toBeGreaterThan(0.05); // gravel now lies where bark was
  });

  it('woven ground repeats exactly, has no plain 5 by 5 scrap, and the count adds up on it', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const cfg = { ...defaultHideoutConfig(), seed, ground: 'woven' as const };
      for (const kind of [0, 1, 2]) {
        const w = weave(seed, kind);
        expect([4, 5]).toContain(w.length);
        expect(new Set(w).size).toBe(3);
      }
      const g = makeGround(cfg, 0);
      for (let y = 0; y < cfg.height - 5; y += 7) for (let x = 0; x < cfg.width - 5; x += 3) {
        const greys = new Set<number>();
        for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) greys.add(g[(y + r) * cfg.width + x + c]);
        expect(greys.size).toBeGreaterThan(1);
      }
      expect(Array.from(makeGround(cfg, 1))).not.toEqual(Array.from(g));
    }
    const w = new HideoutWorld({ seed: 2, ground: 'woven', minSkin: 400 });
    for (let t = 0; t < 800; t++) { w.stepOnce(); expect(w.census().residual).toBe(0); }
    const back = HideoutWorld.restore(JSON.parse(JSON.stringify(w.snapshot())));
    expect(back.digest()).toBe(w.digest());
    expect(run(back, 200).digest()).toBe(run(w, 200).digest());
    expect(() => new HideoutWorld({ ground: 'sand' as never })).toThrow();
    expect(defaultHideoutConfig().ground).toBe('woven');
    // A world saved before the ground could be chosen was on rough ground, and comes back on rough ground.
    const old = run(new HideoutWorld({ seed: 3, ground: 'rough', minSkin: 226 }), 200);
    const saved = JSON.parse(JSON.stringify(old.snapshot()));
    delete saved.cfg.ground;
    expect(HideoutWorld.restore(saved).digest()).toBe(old.digest());
  });

  it('a planted picture is inherited whole and the count still adds up', () => {
    const w = new HideoutWorld({ seed: 5 });
    const patch = new Uint8Array(PATCH * PATCH).fill(1);
    for (let i = 0; i < 6; i++) w.plant(i, patch);
    run(w, 1500);
    const painted = w.slots.filter((a) => a?.painted);
    expect(painted.length).toBeGreaterThan(0);
    for (const a of painted) expect(Array.from(a!.skin)).toEqual(Array.from(patch, (v, k) => (BODY[k] ? v : CLEAR)));
    expect(w.census().residual).toBe(0);
    const back = HideoutWorld.restore(JSON.parse(JSON.stringify(w.snapshot())));
    expect(back.digest()).toBe(w.digest());
  });
});
