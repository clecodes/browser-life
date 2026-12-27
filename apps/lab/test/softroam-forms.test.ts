/** Matter in forms and inherited steps between them (climb 5): the rules of `forms` in kernel.ts and the law in forms.ts. */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { FORM_TABLES, KEEP_PARTS, legalSteps, OUT_Q16, RATE } from '../src/softroam/forms';
import { CHOKE_WORLD, COPY_WORLD, DENSE_WORLD, FORMS2_WORLD, FORMS_WORLD, GUT_WORLD, SKIN_WORLD, STIR_WORLD, TIDE_WORLD } from '../src/softroam/inner';
import { ChainWatch } from '../src/softroam/forms-view';
import { keepWorld, wakeWorld } from '../src/softroam/keep';
import { packRecipe, RECIPE_LEN, type SoftRoamConfig, SoftRoamWorld } from '../src/softroam/kernel';
import { foundSoftRoam, softRoamConfig } from '../src/softroam/view';

const found = (seed: number, ov: Partial<SoftRoamConfig> = {}, base: Partial<SoftRoamConfig> = FORMS_WORLD): SoftRoamWorld => foundSoftRoam({ seed, start: 'inner', overrides: { ...base, ...ov } });
const run = (w: SoftRoamWorld, steps: number): SoftRoamWorld => { w.advance(steps); return w; };
const recipeOf = (w: SoftRoamWorld, c: number): number[] => [...w.recipe.subarray(c * RECIPE_LEN, (c + 1) * RECIPE_LEN)];

describe('the law of forms', () => {
  it('no step but light raises the sum of grade times matter', () => {
    for (const t of Object.values(FORM_TABLES)) for (const [a, b] of legalSteps(t)) {
      const keep = (a - b) / KEEP_PARTS;
      if (a < t.top) expect(keep * t.flesh + (1 - keep) * b).toBeLessThanOrEqual(a);
    }
    expect(legalSteps(FORM_TABLES.two)).toEqual([[2, 1], [1, 0]]);
    expect(legalSteps(FORM_TABLES.six)).toHaveLength(11);
    expect(RATE[1]).toBeGreaterThan(2 * RATE[2]);
    expect(OUT_Q16).toBeLessThanOrEqual(65536);
  });
  it('founders carry the table\'s recipe twice, and every founder is alike', () => {
    for (const base of [FORMS_WORLD, FORMS2_WORLD]) {
      const w = found(1, {}, base);
      const r = [...packRecipe(w.table!.founder)];
      for (let c = 0; c < w.cap; c++) if (w.alive[c]) { expect(recipeOf(w, c)).toEqual(r); expect([...w.book.subarray(c * 2 * RECIPE_LEN, (c + 1) * 2 * RECIPE_LEN)]).toEqual([...r, ...r]); }
      expect(w.food.every((f) => f === 0)).toBe(true);
    }
  });
});

describe('a dish of forms', () => {
  it.each([['six', FORMS_WORLD, {}], ['two', FORMS2_WORLD, {}], ['six', FORMS_WORLD, { armNoTrade: true }], ['six', FORMS_WORLD, { armNoFlow: true }], ['six', FORMS_WORLD, { armReach: true }], ['six', FORMS_WORLD, { armRecipe: true }], ['six', FORMS_WORLD, { armSwap: true }], ['six', FORMS_WORLD, { armTear: true }], ['six', FORMS_WORLD, { mouth: true }], ['six', FORMS_WORLD, { half: 32 }], ['six', FORMS_WORLD, { stir: 16 }], ['stir', STIR_WORLD, {}], ['stir', STIR_WORLD, { armNoTrade: true }], ['gut', GUT_WORLD, {}], ['gut', GUT_WORLD, { armNoTrade: true }], ['dense', DENSE_WORLD, {}], ['choke', CHOKE_WORLD, {}], ['tide', TIDE_WORLD, { tide: 400, ebb: 0 }], ['choke', CHOKE_WORLD, { armNoTrade: true }], ['choke with a mouth only', FORMS_WORLD, { mouth: true, choke: 8 }], ['choke and dense', CHOKE_WORLD, { dense: true }], ['skin', SKIN_WORLD, {}], ['skin', SKIN_WORLD, { armNoTrade: true }], ['skin', SKIN_WORLD, { armNoFlow: true }], ['gut in still water', FORMS_WORLD, { gut: true, half: 8 }]] as [string, Partial<SoftRoamConfig>, Partial<SoftRoamConfig>][])('counts matter exactly and keeps its books: %s, %#', (_, base, ov) => {
    const w = found(2, { ...ov, jobMut: 1, stepMut: 0.5 }, base);
    for (let k = 0; k < 12; k++) { w.advance(100); w.checkInvariants(); expect(w.census().residual).toBe(0); }
    expect(w.worked).toBeGreaterThan(0);
    expect(w.patches).toBe(0);
  });
  it.each([['FORMS_WORLD', FORMS_WORLD], ['GUT_WORLD', GUT_WORLD], ['SKIN_WORLD', SKIN_WORLD], ['CHOKE_WORLD', CHOKE_WORLD]] as [string, Partial<SoftRoamConfig>][])('does not depend on the slots cells sit in (%s)', (_, base) => {
    const go = (shuffle: boolean): number[] => {
      const cfg = softRoamConfig({ seed: 3, start: 'inner', overrides: { ...base, jobMut: 1, stepMut: 0.5 } });
      const w = new SoftRoamWorld(cfg);
      if (shuffle) w._testSlotOrder(Array.from({ length: 4000 }, (_, i) => (i * 1777) % 4001));
      const p = w.addPlan(new Array(16).fill(4 | (0 << 8)));
      for (let i = 0; i < 40; i++) w.found((i % 8) * 8000, Math.floor(i / 8) * 9000, [0, 0, 100, 0, 0], 0, 59, p);
      return [300, 300, 300].map((n) => { w.advance(n); w.checkInvariants(); return w.digest(); });
    };
    expect(go(true)).toEqual(go(false));
  });
  it('does not depend on the places the steps have in a recipe', () => {
    const go = (r: [number, number, number][], g: [number, number, number][]): number[] => {
      const w = new SoftRoamWorld(softRoamConfig({ seed: 1, start: 'inner', overrides: { ...FORMS_WORLD, armErrors: true, gulpRate: 0, digestMax: 0, life: 1_000_000, day: undefined } }));
      const plan = w.addPlan(new Array(16).fill(8));
      const h = w.found(5000, 5000, [0, 0, 0, 0, 0], 0, 119, plan);
      const c = w.foundInside(h, [0, 0, 0, 0, 0], 0, 100, plan, [4, 4, 4, 4], [0, 0, 0, 0]);
      w.setRecipe(h, r);
      w.setRecipe(c, g);
      const seen: number[] = [];
      for (let i = 0; i < 600; i++) { w.reservoir += w.store[h] - 119 + w.store[c] - 118; w.store[h] = 119; w.store[c] = 118; w.stepOnce(); seen.push(w.store[h], w.store[c], ...w.within.subarray(h * w.formN, (h + 1) * w.formN)); }
      return seen;
    };
    expect(go([[6, 5, 8], [6, 4, 8]], [[5, 3, 6], [4, 2, 5], [3, 2, 5]])).toEqual(go([[6, 4, 8], [6, 5, 8]], [[3, 2, 5], [5, 3, 6], [4, 2, 5]]));
  });
  it('takes up what lies about it, in whole lots over all of it, and says whose it was', () => {
    const w = new SoftRoamWorld(softRoamConfig({ seed: 1, start: 'inner', overrides: { ...FORMS_WORLD, mouth: true, foodSpread: 0, armErrors: true, jobSwim: 0 } }));
    const c = w.found(32 * 1024, 32 * 1024, [0, 0, 0, 0, 0], 0, 60, w.addPlan(new Array(16).fill(8)));
    w.setRecipe(c, [[4, 2, 16]]);
    w.watching = true;
    // One unit on each of nine tiles: no tile holds a lot of two.
    for (let y = 31; y <= 33; y++) for (let x = 31; x <= 33; x++) { const i = (y * w.size + x) * w.formN + 3; w.lying[i] = 1; w.lyingBy[i] = 1000 + i; w.food[y * w.size + x] = 1; w.reservoir -= 1; }
    w.stepOnce();
    const m = [...w.meals];
    expect(m.length).toBe(7 * 4);
    expect(new Set([0, 7, 14, 21].map((i) => m[i + 1])).size).toBe(4);
    expect([0, 7, 14, 21].reduce((n, i) => n + m[i + 4], 0)).toBe(4);
    expect([0, 7, 14, 21].reduce((n, i) => n + m[i + 5], 0)).toBe(2);
    expect(w.census().residual).toBe(0);
  });
  it('keeps what it has taken up until there is a whole lot of it, and no longer', () => {
    const w = new SoftRoamWorld(softRoamConfig({ seed: 1, start: 'inner', overrides: { ...FORMS_WORLD, gut: true, mouth: true, half: 2, foodSpread: 0, armErrors: true, jobSwim: 0 } }));
    const c = w.found(32 * 1024, 32 * 1024, [0, 0, 0, 0, 0], 0, 60, w.addPlan(new Array(16).fill(8)));
    w.setRecipe(c, [[4, 3, 16]]);
    w.watching = true;
    const tile = 32 * w.size + 32, seen = new Set<number>();
    let took = 0, out = 0;
    for (let i = 0; i < 400; i++) {
      // Never more than one unit in reach.
      if (w.lying[tile * w.formN + 3] === 0) { w.lying[tile * w.formN + 3] = 1; w.lyingBy[tile * w.formN + 3] = 77; w.food[tile]++; w.reservoir--; }
      w.stepOnce();
      if (!w.alive[c]) break;
      for (let k = 0; k < w.meals.length; k += 7) if (w.meals[k] === w.cid[c]) { took += w.meals[k + 4]; out += w.meals[k + 5]; if (w.meals[k + 4] > 0) expect(w.meals[k + 1]).toBe(77); }
      seen.add(w.gut[(c * w.formN + 3) * 2]);
      expect(4 * out).toBe(3 * took);
    }
    expect(took).toBeGreaterThan(20);
    expect([...seen].sort()).toEqual([0, 1, 2, 3]);
    w.checkInvariants();
  });
  it('works faster on the same amount in an inside than on the ground, under dense only', () => {
    const go = (dense: boolean, inside: boolean): number => {
      const { dense: _, ...rest } = DENSE_WORLD;
      const w = new SoftRoamWorld(softRoamConfig({ seed: 1, start: 'inner', overrides: { ...rest, ...(dense ? { dense: true } : {}), stir: undefined, foodSpread: 0, armErrors: true, jobSwim: 0 } }));
      const c = w.found(32 * 1024, 32 * 1024, [0, 0, 0, 0, 0], 0, 60, w.addPlan(new Array(16).fill(8)));
      w.setRecipe(c, [[4, 2, 16]]);
      const tile = 32 * w.size + 32;
      let n = 0;
      for (let i = 0; i < 300; i++) {
        const was = w.worked;
        for (let q = 0; q < w.lying.length; q++) { w.reservoir += w.lying[q]; w.lying[q] = 0; }
        w.food.fill(0);
        if (inside) w.within[c * w.formN + 3] = 4; else { w.food[tile] = 4; w.lying[tile * w.formN + 3] = 4; }
        w.store[c] = 60;
        w.stepOnce();
        n += w.worked - was;
      }
      return n;
    };
    expect(go(false, true) / go(false, false)).toBeCloseTo(1, 0);
    expect(go(true, true)).toBeGreaterThan(3 * go(true, false));
    expect(go(true, false)).toBe(go(false, false));
  });
  it('the current sinks to its ebb and comes back, and with an ebb as strong as the flood nothing changes', () => {
    const w = found(1, { tide: 80, ebb: 2 }, STIR_WORLD);
    const seen: number[] = [];
    for (let i = 0; i <= 160; i++) { (w as unknown as { step: number }).step = i; seen.push(w.current()); }
    expect([seen[0], seen[40], seen[80], seen[120], seen[160]]).toEqual([4, 2, 4, 2, 4]);
    expect(Math.min(...seen)).toBe(2);
    expect(Math.max(...seen)).toBe(4);
    for (let i = 1; i <= 40; i++) expect(seen[i]).toBeLessThanOrEqual(seen[i - 1]);
    expect(run(found(1, { tide: 80, ebb: 4 }, STIR_WORLD), 200).digest()).toBe(run(found(1, {}, STIR_WORLD), 200).digest());
  });
  it('slows a step by what lies of the form it makes, light too, and never a step to spent matter', () => {
    const go = (steps: [number, number, number][], choke: boolean, heap: number, form: number, inside = false): number => {
      const { choke: k, ...rest } = CHOKE_WORLD;
      const w = new SoftRoamWorld(softRoamConfig({ seed: 1, start: 'inner', overrides: { ...rest, ...(choke ? { choke: k } : {}), stir: undefined, foodSpread: 0, armErrors: true, jobSwim: 0 } }));
      const c = w.found(32 * 1024, 32 * 1024, [0, 0, 0, 0, 0], 0, 60, w.addPlan(new Array(16).fill(8)));
      w.setRecipe(c, steps);
      const tile = 32 * w.size + 32;
      let n = 0;
      for (let i = 0; i < 1000; i++) {
        const was = w.worked;
        for (let q = 0; q < w.lying.length; q++) { w.reservoir += w.lying[q]; w.lying[q] = 0; }
        for (let q = 0; q < w.within.length; q++) { w.reservoir += w.within[q]; w.within[q] = 0; }
        w.food.fill(0);
        const lay = (f: number, u: number): void => { if (f > 0 && u > 0) { w.lying[(tile + 1) * w.formN + f - 1] += u; w.food[tile + 1] += u; w.reservoir -= u; } };
        if (steps[0][0] < 6) lay(steps[0][0], 32);
        if (inside) { w.within[c * w.formN + form - 1] = heap; w.reservoir -= heap; } else lay(form, heap);
        w.reservoir += w.store[c] - 60; w.store[c] = 60;
        w.stepOnce();
        n += w.worked - was;
      }
      expect(w.census().residual).toBe(0);
      return n;
    };
    expect(go([[4, 3, 16]], true, 128, 3) / go([[4, 3, 16]], true, 0, 3)).toBeCloseTo(0.5, 1);
    expect(go([[4, 3, 16]], true, 128, 3, true) / go([[4, 3, 16]], true, 0, 3)).toBeCloseTo(0.5, 1);
    expect(go([[6, 4, 16]], true, 128, 4) / go([[6, 4, 16]], true, 0, 4)).toBeCloseTo(0.5, 1);
    expect(go([[4, 3, 16]], true, 128, 2) / go([[4, 3, 16]], true, 0, 2)).toBeCloseTo(1, 1);
    expect(go([[2, 0, 16]], true, 32, 1)).toBe(go([[2, 0, 16]], false, 32, 1));
    expect(go([[4, 3, 16]], true, 0, 3)).toBe(go([[4, 3, 16]], false, 32, 3));
  });
  it('a guest is slowed by what lies in its host, and by its own leavings only when nothing crosses', () => {
    const go = (armNoTrade: boolean, heap: 'host' | 'guest' | null): number => {
      const w = new SoftRoamWorld(softRoamConfig({ seed: 1, start: 'inner', overrides: { ...CHOKE_WORLD, choke: 8, stir: undefined, gulpRate: 0, digestMax: 0, life: 1_000_000, foodSpread: 0, armErrors: true, jobSwim: 0, ...(armNoTrade ? { armNoTrade: true } : {}) } }));
      const plan = w.addPlan(new Array(16).fill(8));
      const h = w.found(32 * 1024, 32 * 1024, [0, 0, 0, 0, 0], 0, 60, plan), g = w.foundInside(h, [0, 0, 0, 0, 0], 0, 60, plan, [4, 4, 4, 4], [0, 0, 0, 0]);
      w.setRecipe(h, [[1, 0, 16]]); w.setRecipe(g, [[6, 4, 16]]);
      w.trait.fill(0);
      let n = 0;
      for (let i = 0; i < 1000; i++) {
        const was = w.lightIncome;
        for (const q of [h, g]) { for (let f = 0; f < w.formN; f++) { w.reservoir += w.within[q * w.formN + f]; w.within[q * w.formN + f] = 0; } w.reservoir += w.store[q] - 50; w.store[q] = 50; }
        if (heap !== null) { w.within[(heap === 'host' ? h : g) * w.formN + 3] = 24; w.reservoir -= 24; }
        w.stepOnce();
        n += w.lightIncome - was;
      }
      expect(w.hostOf[g]).toBe(h);
      expect(w.census().residual).toBe(0);
      return n;
    };
    expect(go(false, 'host') / go(false, null)).toBeCloseTo(0.25, 1);
    expect(go(true, 'host') / go(true, null)).toBeCloseTo(1, 1);
    expect(go(true, 'guest') / go(true, null)).toBeCloseTo(0.25, 1);
  });
  it('leaves less to the ground the tighter the skin, and takes nothing from the bonds for it', () => {
    const go = (share: number, joined: boolean): { ground: number; mate: number; faded: number; stay: number } => {
      const w = new SoftRoamWorld(softRoamConfig({ seed: 1, start: 'inner', overrides: { ...FORMS_WORLD, skin: true, foodSpread: 0, armErrors: true, jobSwim: 0 } }));
      const plan = w.addPlan(new Array(16).fill(8));
      const c = w.found(32 * 1024, 32 * 1024, [0, 0, 0, 0, 0], 0, 60, plan), d = w.found(32 * 1024 + 800, 32 * 1024, [0, 0, 0, 0, 0], 0, 60, plan);
      if (joined) { w.mother[d] = c; w.body[d] = w.body[c]; }
      for (const q of [c, d]) { w.setRecipe(q, [[1, 0, 16]]); w.skin[q] = share; }
      const k = w.formN, f = 3;
      let ground = 0, mate = 0, stay = 0;
      const was = w.faded;
      for (let i = 0; i < 300; i++) {
        w.reservoir += w.within[c * k + f] + w.within[d * k + f] - 16; w.within[c * k + f] = 16; w.within[d * k + f] = 0;
        for (let q = 0; q < w.lying.length; q++) { w.reservoir += w.lying[q]; w.lying[q] = 0; }
        w.food.fill(0);
        for (const q of [c, d]) { w.reservoir += w.store[q] - 60; w.store[q] = 60; }
        w.stepOnce();
        expect(w.census().residual).toBe(0);
        for (let q = f; q < w.lying.length; q += k) ground += w.lying[q];
        mate += w.within[d * k + f]; stay += w.within[c * k + f];
      }
      return { ground, mate, faded: w.faded - was, stay };
    };
    const open = go(0, true), tight = go(12, true), alone = go(12, false), bare = go(0, false);
    expect(tight.ground / open.ground).toBeGreaterThan(0.2);
    expect(tight.ground / open.ground).toBeLessThan(0.3);
    expect(tight.mate / open.mate).toBeCloseTo(1, 1);
    expect(alone.ground / bare.ground).toBeGreaterThan(0.2);
    expect(alone.ground / bare.ground).toBeLessThan(0.3);
    expect(alone.stay).toBeGreaterThan(1.5 * bare.stay);
  });
  it('credits every unit that waited in a gut to the cell that made it', () => {
    const w = new SoftRoamWorld(softRoamConfig({ seed: 1, start: 'inner', overrides: { ...FORMS_WORLD, gut: true, foodSpread: 0, armErrors: true, jobSwim: 0 } }));
    const c = w.found(32 * 1024, 32 * 1024, [0, 0, 0, 0, 0], 0, 60, w.addPlan(new Array(16).fill(8)));
    w.setRecipe(c, [[4, 3, 16]]);
    w.watching = true;
    const j = (32 * w.size + 32) * w.formN + 3, got = new Map<number, number>();
    for (let i = 0; i < 8; i++) for (const [maker, units] of [[71, 3], [72, 1]]) {
      w.lying[j] = units; w.lyingBy[j] = maker; w.food[32 * w.size + 32] += units; w.reservoir -= units;
      for (let t = 0; t < 4 && w.lying[j] > 0; t++) { w.stepOnce(); for (let k = 0; k < w.meals.length; k += 7) got.set(w.meals[k + 1], (got.get(w.meals[k + 1]) ?? 0) + w.meals[k + 4]); }
    }
    // What faded on the ground was taken up by nobody.
    expect(got.get(71)! / got.get(72)!).toBeGreaterThan(2);
    expect(got.get(72)!).toBeGreaterThan(4);
  });
  it('is carried by the current whole: nothing made, lost or changed in form', () => {
    const w = found(2, { stir: 4, foodSpread: 0 });
    w.advance(300);
    const g = w as unknown as { lying: Uint32Array; lyingNext: Uint32Array; stirGround(n: number): void };
    g.lyingNext.set(g.lying);
    const by = (a: Uint32Array): string => { const rows: string[] = []; for (let i = 0; i < a.length; i += w.formN) rows.push(a.subarray(i, i + w.formN).join()); return rows.sort().join(' '); };
    const was = by(g.lying);
    const before = g.lying.slice();
    g.stirGround(4);
    expect(by(g.lying)).toBe(was);
    expect(g.lying).not.toEqual(before);
  });
  it('is not touched by watching', () => {
    const a = found(1), b = found(1);
    b.watching = true;
    run(a, 800); run(b, 800);
    expect(b.meals.length).toBeGreaterThan(0);
    expect(b.digest()).toBe(a.digest());
  });
  it('raises no grade in any single meal', () => {
    // One cell on light with cells inside it that live on what is left, down to spent matter.
    const w = new SoftRoamWorld(softRoamConfig({ seed: 1, start: 'inner', overrides: { ...FORMS_WORLD, armErrors: true, gulpRate: 0, digestMax: 0, life: 1_000_000, day: undefined } }));
    w.watching = true;
    const plan = w.addPlan(new Array(16).fill(8));
    const h = w.found(5000, 5000, [0, 0, 0, 0, 0], 0, 59, plan);
    w.setRecipe(h, [[6, 4, 16]]);
    for (const r of [[[4, 2, 16]], [[2, 1, 8], [2, 0, 8]], [[1, 0, 16]]] as [number, number, number][][]) w.setRecipe(w.foundInside(h, [0, 0, 0, 0, 0], 0, 50, plan, [4, 4, 4, 4], [0, 0, 0, 0]), r);
    let low = 0;
    for (let i = 0; i < 1500; i++) {
      w.stepOnce();
      for (let k = 0; k < w.meals.length; k += 7) {
        const [, , from, to, units, rest] = w.meals.slice(k, k + 7);
        expect((units - rest) * w.table!.flesh + rest * to).toBeLessThanOrEqual(units * from);
        if (from <= 2) low++;
      }
    }
    expect(low).toBeGreaterThan(50);
  });
  it('the curves of a kept dish begin where the dish did, go on from there, and a past that is not its own is left out', () => {
    const w = run(found(1, {}, GUT_WORLD), 1000) as SoftRoamWorld;
    const past = { digest: w.digest(), cells: [200], chains: { '6>4 gr 4>3 gr 3>1': [50] } };
    const woken = wakeWorld(keepWorld(w)).world;
    const on = new ChainWatch(woken, past);
    expect(on.frame(woken)).toMatchObject({ from: 0, to: 1000, live: false, wait: 9000 });
    const straight = new ChainWatch(w); // the same dish, never kept
    for (let i = 0; i < 1000; i++) { woken.stepOnce(); on.observe(woken); w.stepOnce(); straight.observe(w); }
    expect(on.frame(woken)).toMatchObject({ from: 0, to: 2000, live: true, wait: 8000 });
    expect(on.frame(woken).ways.length).toBeGreaterThan(1);
    expect(on.frame(woken).ways).toEqual(straight.frame(w).ways);
    const again = { ...past, digest: w.digest(), cells: [200, 200], chains: { x: [1, 1] } };
    expect(new ChainWatch(w, again).frame(w)).toMatchObject({ from: 0, to: 2000 });
    for (const other of [{ ...again, digest: again.digest + 1 }, { ...again, cells: [200] }]) expect(new ChainWatch(w, other).frame(w)).toMatchObject({ from: 2000, to: 2000, ever: 0 });
  });
  it('the grown dishes on the page come with the past of their own run', () => {
    // First held and fallen under, as rung4-reading.ts and a watch from step 0 say it (runs/softroam/eukaryote/climb5/brook.jsonl seed 2, choke.jsonl seed 3).
    const dish = (name: string, change = {}, on = 0): ReturnType<ChainWatch['frame']> => {
      const at = (end: string): Buffer => readFileSync(new URL(`../src/softroam/dishes/${name}.${end}`, import.meta.url));
      const { world, digest } = wakeWorld(new Uint8Array(gunzipSync(at('bin'))), change);
      const watch = new ChainWatch(world, JSON.parse(at('json').toString()), digest);
      for (let i = 0; i < on; i++) { world.stepOnce(); watch.observe(world); }
      return watch.frame(world);
    };
    const brook = dish('brook'), choke = dish('choke');
    expect(brook.rows.map((r) => [r.name, r.first, r.under])).toEqual([['6>4 gr 4>3 gr 3>1', 13_000, 85_000], ['6>4 gr 4>3 gr 3>2', 15_000, 232_000], ['6>4 gr 4>3 to 3>2', 169_000, null]]);
    expect(brook.rows[2].share).toBeCloseTo(0.145, 3);
    expect(Math.max(...brook.rows[2].curve)).toBeGreaterThan(0.14);
    // Also when a setting changed on waking changes the world at once, and with a first live spell behind it.
    expect(dish('brook', { scentIters: 0 }).ever).toBe(3);
    const later = dish('brook', {}, 1000);
    expect(later).toMatchObject({ from: 0, to: 361_000, live: true, ever: 3 });
    expect(later.rows[2].curve.at(-1)).toBeGreaterThan(0.1); // two spells to a point, and the 361st, the live one, alone
    expect(choke.rows.map((r) => [r.name, r.first, r.under])).toEqual([['6>4 gr 4>3 gr 3>1', 44_000, 46_000], ['6>4 gr 4>3 gr 3>2', 52_000, 161_000]]);
  });
  it('wakes as it was kept and goes on the same', () => {
    for (const base of [FORMS_WORLD, GUT_WORLD]) {
      const w = run(found(4, {}, base), 900);
      const { world } = wakeWorld(keepWorld(w));
      expect(run(world, 300).digest()).toBe(run(w, 300).digest());
    }
    expect(() => wakeWorld(keepWorld(run(found(4), 50)), { forms: 'two' })).toThrow(/table of forms/);
  });
  it('makes no copy error of any kind in armErrors, and none in the recipe in armRecipe', () => {
    const same = run(found(1, { armErrors: true }), 1500);
    const first = recipeOf(same, same.alive.indexOf(1));
    const plan = same.pid[same.alive.indexOf(1)];
    for (let c = 0; c < same.cap; c++) if (same.alive[c]) { expect(recipeOf(same, c)).toEqual(first); expect([...same.trait.subarray(c * 4, c * 4 + 4)]).toEqual([1, 15, 0, 0]); expect(same.pid[c]).toBe(plan); }
    const rec = run(found(1, { armRecipe: true }), 1500);
    let traits = 0;
    for (let c = 0; c < rec.cap; c++) if (rec.alive[c]) { expect(recipeOf(rec, c)).toEqual(first); if (rec.trait[c * 4] !== 1) traits++; }
    expect(traits).toBeGreaterThan(0);
    const free = run(found(1), 1500);
    let changed = 0;
    for (let c = 0; c < free.cap; c++) if (free.alive[c] && recipeOf(free, c).some((v, k) => v !== first[k])) changed++;
    expect(changed).toBeGreaterThan(0);
  });
  it('lets out what a step leaves where the cell is, and credits the maker', () => {
    // One light catcher on the ground in a dish without copy errors, and nobody else.
    const w = new SoftRoamWorld(softRoamConfig({ seed: 1, start: 'inner', overrides: { ...FORMS_WORLD, armErrors: true, gulpRate: 0 } }));
    w.watching = true;
    const c = w.found(5000, 5000, [0, 0, 0, 0, 0], 0, 59, w.addPlan(new Array(16).fill(8)));
    let made = 0;
    for (let i = 0; i < 300; i++) {
      w.stepOnce();
      for (let k = 0; k < w.meals.length; k += 7) { expect(w.meals[k]).toBe(w.cid[c]); expect(w.meals.slice(k + 1, k + 4)).toEqual([0, 6, 4]); made += w.meals[k + 5]; }
    }
    let there = w.within[c * w.formN + 3];
    for (let i = 3; i < w.lying.length; i += w.formN) { there += w.lying[i]; if (w.lying[i] > 0) expect(w.lyingBy[i]).toBe(w.cid[c]); }
    expect(made).toBeGreaterThan(50);
    expect(there).toBe(made - w.faded);
  });
  it('lets a guest live on what its host lets out', () => {
    const w = new SoftRoamWorld(softRoamConfig({ seed: 1, start: 'inner', overrides: { ...FORMS_WORLD, armErrors: true, gulpRate: 0, digestMax: 0, life: 1_000_000, day: undefined } }));
    w.watching = true;
    const plan = w.addPlan(new Array(16).fill(8));
    const h = w.found(5000, 5000, [0, 0, 0, 0, 0], 0, 59, plan);
    const g = w.foundInside(h, [0, 0, 0, 0, 0], 0, 50, plan, [4, 4, 4, 4], [0, 0, 0, 0]);
    w.setRecipe(h, [[6, 5, 16]]);
    w.setRecipe(g, [[5, 3, 16]]);
    let crossed = 0;
    for (let i = 0; i < 300; i++) { w.stepOnce(); for (let k = 0; k < w.meals.length; k += 7) if (w.meals[k] === w.cid[g]) { expect(w.meals[k + 1]).toBe(w.cid[h]); crossed += w.meals[k + 4]; } }
    expect(crossed).toBeGreaterThan(100);
  });
});

describe('worlds without forms', () => {
  it('a jobs world goes on as it did before forms (COPY_WORLD, seed 1, 500 steps)', () => {
    expect(run(found(1, {}, COPY_WORLD), 500).digest()).toBe(1390079409);
  });
  it('refuses the keys of forms without it', () => {
    for (const [k, v] of Object.entries({ stepMut: 0.1, mouth: true, half: 32, stir: 4, gut: true, dense: true, skin: true, choke: 32, tide: 100, ebb: 1, armRecipe: true, armReach: true })) expect(() => found(1, { [k]: v }, COPY_WORLD)).toThrow(/needs forms/);
    expect(() => found(1, { choke: 8 })).toThrow(/needs mouth/);
    expect(() => found(1, { tide: 100 }, STIR_WORLD)).toThrow(/go together/);
    expect(() => found(1, { tide: 100, ebb: 1 })).toThrow(/needs stir/);
    expect(() => found(1, { tide: 101, ebb: 1 }, STIR_WORLD)).toThrow(/Invalid tide/);
    expect(() => found(1, { tide: 100, ebb: 5 }, STIR_WORLD)).toThrow(/ebb/);
    expect(() => found(1, { bodyWaste: true })).toThrow(/not with forms/);
    expect(() => packRecipe([[257, 256, 16]])).toThrow(/recipe/);
    expect(() => found(1, { carry: 0.02 })).toThrow(/charges nothing for holding/);
  });
});
