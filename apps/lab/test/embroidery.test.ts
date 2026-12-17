import { expect, it } from "vitest";
import { Bath, HAIR, PULP, THREAD, UNIT, WALL } from "../src/filaments/engine.ts";
import { inoculate, recipes, step, STOCK, type Settings } from "../src/embroidery/model.ts";

function run(config: Settings, ticks: number) {
  const bath = inoculate(37);
  for (let t = 0; t < ticks; t++) step(bath, config);
  return bath;
}

function check(bath: Bath) {
  let n = 0,
    wall = 0;
  const { kind, prev, next, anchor, root } = bath;
  for (let i = 1; i <= bath.high; i++) {
    if (!kind[i]) continue;
    n++;
    if (prev[i] && (next[prev[i]] !== i || kind[prev[i]] !== kind[i])) throw Error("Bad predecessor");
    if (next[i] && (prev[next[i]] !== i || kind[next[i]] !== kind[i])) throw Error("Bad successor");
    if (kind[i] === WALL) wall++;
    if (kind[i] === HAIR && kind[anchor[root[i]]] !== WALL) throw Error("Detached hair");
    if (kind[i] === PULP && (next[i] || prev[i])) throw Error("Linked grain");
  }
  expect(n + bath.reserve).toBe(STOCK);
  let bead = 1;
  for (let j = 0; j < wall; j++) {
    bead = next[bead];
    if (j < wall - 1 && bead === 1) throw Error("Disconnected wall");
  }
  expect(bead).toBe(1);
}

function folding(bath: Bath) {
  let perimeter = 0,
    twiceArea = 0;
  for (let i = 1; i <= bath.high; i++) {
    if (bath.kind[i] !== WALL) continue;
    const j = bath.next[i];
    perimeter += bath.distance(i, j);
    twiceArea += bath.x[i] * bath.y[j] - bath.x[j] * bath.y[i];
  }
  return perimeter ** 2 / (2 * Math.PI * twiceArea);
}

it("conserves material on insertion, failed growth, fraying and reuse", () => {
  const m = new Bath(3, 3);
  const a = m.add(THREAD, 0, 0, 0);
  const b = m.add(THREAD, 0, 2 * UNIT, 0);
  m.link(a, b);
  const c = m.split(a);
  expect(m.x[c]).toBe(UNIT);
  expect(m.split(c)).toBe(0);
  expect(m.reserve).toBe(0);
  expect(() => m.release(c)).toThrow();
  m.cut(a);
  m.release(c);
  expect(m.reserve).toBe(1);
  expect(m.add(PULP, 1, 0, 0)).toBe(c);
  expect([m.prev[b], m.next[a], m.next[c], m.prev[c], m.count]).toEqual([0, 0, 0, 0, 3]);
});

it("sorts like pigments together and pushes unlike ones apart", () => {
  for (const same of [false, true]) {
    const m = new Bath(1, 2);
    m.add(PULP, 0, 0, 0);
    m.add(PULP, same ? 0 : 1, 1300, 0);
    m.advance(recipes.embroidery);
    const control = new Bath(1, 2);
    control.add(PULP, 0, 0, 0);
    control.add(PULP, same ? 0 : 1, 1300, 0);
    control.advance({ ...recipes.embroidery, affinity: 0 });
    expect(m.distance(1, 2) < control.distance(1, 2)).toBe(same);
  }
});

it("replays the same seed, including growth, with no preformed fibers", () => {
  const a = inoculate(37);
  expect(a.kind.includes(THREAD)).toBe(false);
  for (let i = 0; i < 700; i++) step(a, recipes.embroidery);
  const b = run(recipes.embroidery, 700);
  for (const field of ["kind", "pigment", "x", "y", "vx", "vy", "next", "prev", "anchor", "born", "root"] as const) {
    expect(a[field].every((v, i) => v === b[field][i])).toBe(true);
  }
  expect(a.kind.includes(THREAD)).toBe(true);
  expect(a.kind.includes(HAIR)).toBe(true);
  expect(run({ ...recipes.embroidery, stitch: 0 }, 700).kind.includes(THREAD)).toBe(false);
});

it("folds with excess wall growth on the same initial grains", () => {
  const full = run(recipes.differential, 1400);
  const control = run({ ...recipes.differential, wall: 0 }, 1400);
  check(full);
  check(control);
  expect(full.kind.includes(THREAD)).toBe(false);
  expect(folding(control)).toBeLessThan(1.2);
  expect(folding(full)).toBeGreaterThan(3);
});

it("keeps links and the ledger intact through turnover", () => {
  const m = inoculate(1);
  for (let t = 1; t <= 1800; t++) {
    step(m, recipes.embroidery);
    if (t % 100 === 0) check(m);
  }
});
