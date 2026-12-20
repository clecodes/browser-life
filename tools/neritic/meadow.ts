// node tools/neritic/meadow.ts 6101 [walls|plants|all]
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { pool, type Arm, type Node } from "../../apps/lab/src/estuary/pool.ts";
import {
  dusk,
  inGrove,
  type MeadowOptions,
} from "../../apps/lab/src/estuary/meadow.ts";
import { DAY, H, W } from "../../apps/lab/src/tidepool/water.ts";

const seed = Number(process.argv[2]),
  panel = process.argv[3] ?? "all";
assert(Number.isSafeInteger(seed) && seed > 0 && seed <= 0xffffffff);
assert(["all", "plants", "walls"].includes(panel));
const zone = (p: { x: number; y: number }) => {
  if (p.x < 512 || p.x >= W - 512 || p.y < 512 || p.y >= H - 512) return 2;
  if (inGrove(p)) return 0;
  return 1;
};
const digest = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");
function run(label: string, arm: Arm, options: MeadowOptions = {}) {
  const pulse = options.darkAfter !== undefined;
  const end = pulse ? dusk + DAY : 24 * DAY,
    after = pulse ? dusk : 16 * DAY;
  const zones = [0, 1, 2].map(() => ({
    exposure: 0,
    atRisk: 0,
    meals: 0,
    grazed: 0,
    impacts: 0,
    strips: 0,
    births: 0,
    deaths: 0,
    entrants: 0,
    productive: 0,
  }));
  const cohort = new Map<number, number[]>(),
    grades: number[][] = [],
    census: number[][] = [];
  const lastBite = new Map<number, number[]>();
  const examples: number[][] = [];
  let tracerEdge = 0,
    observations = 0,
    mass = 0,
    held = 0,
    ripe = 0,
    dailyMeals = 0,
    dailyGrazes = 0,
    before = "",
    supply = 0;
  const g = pool(
    61,
    seed,
    arm,
    (action, a, t, b, amount) => {
      if (action === "meal") dailyMeals++;
      if (action === "graze") {
        dailyGrazes++;
        const last = g.bed!.bites.at(-1)!;
        lastBite.set(a.id, [t, a.id, amount!, last.x, last.y, a.stock, a.fuel]);
      }
      if (
        action === "birth" &&
        b &&
        !pulse &&
        t > 4 * DAY &&
        examples.length < 8
      ) {
        const bite = lastBite.get(a.id);
        if (
          bite &&
          t - bite[0] <= 20 &&
          bite[0] % DAY < 270 &&
          bite[0] % DAY > 32 &&
          zone({ x: bite[3], y: bite[4] }) === 0 &&
          a.born < bite[0] - 20
        ) {
          examples.push([...bite, t, b.id]);
          lastBite.delete(a.id);
        }
      }
      if (t <= after) return;
      const region = zone(action === "birth" ? b! : a);
      const z = zones[region];
      if (action === "impact") z.impacts++;
      if (action === "strip") z.strips++;
      if (action === "meal") z.meals++;
      if (action === "graze") z.grazed++;
      if (action === "death") z.deaths++;
      if (action === "birth" && b) {
        z.births++;
        const parent = cohort.get(a.id);
        if (parent && !parent[6] && t <= parent[0] + 2 * DAY) {
          parent[6] = t;
          zones[parent[3]].productive++;
        }
        if (!pulse && t <= 22 * DAY) {
          const row = [t, b.id, a.id, region, b.root, b.gen, 0];
          cohort.set(b.id, row);
          grades.push(row);
          z.entrants++;
        }
      }
    },
    false,
    false,
    false,
    false,
    Infinity,
    options,
  );
  const dye = g.nodes.map(({ x, y }) => ({ x, y, vx: 0, vy: 0, wx: 0, wy: 0 }));
  const state = () =>
    digest([
      g.t,
      g.nodes.map(({ links, ...a }: Node) => [a, links.map((n) => n.id)]),
      g.dust,
      g.bed?.stands,
      g.field,
      g.spent,
      g.light,
      g.births,
      g.deaths,
    ]);
  for (let t = 1; t <= end; t++) {
    if (t > after)
      for (const a of g.nodes) {
        const z = zones[zone(a)];
        z.exposure++;
        if (!pulse && t <= 22 * DAY) z.atRisk++;
      }
    g.step();
    g.check();
    for (const point of dye) g.carry(point);
    if (t === dusk) {
      before = state();
      supply = g.light;
    }
    if (t > after && t % 40 === 0) {
      observations++;
      for (const p of dye) if (zone(p) === 2) tracerEdge++;
      for (const a of g.nodes) mass += a.stock + 3;
      if (g.bed) {
        held += g.bed.bound.size;
        for (const p of g.bed.bound.keys()) if (p.energy) ripe++;
      }
    }
    if (t % DAY === 0) {
      census.push([
        t / DAY,
        g.nodes.length,
        new Set(g.nodes.map((a) => a.root)).size,
        g.births,
        g.deaths,
        g.bed?.bound.size ?? 0,
        dailyMeals,
        dailyGrazes,
        g.light,
        g.spent,
      ]);
      dailyMeals = dailyGrazes = 0;
    }
  }
  if (pulse) assert.equal(g.light, supply);
  assert.equal(g.initial, 546);
  assert.equal(g.nodes.length, 72 + g.births - g.deaths);
  return {
    label,
    arm,
    seed,
    end,
    before,
    supply,
    digest: state(),
    balance: [g.initial, g.matter(), g.charge, g.light, g.spent, g.energy()],
    mass: mass / observations,
    held: held / observations,
    ripe: ripe / observations,
    edge: tracerEdge / (observations * dye.length),
    bound: g.bed?.recruited ?? 0,
    removed: g.bed?.grazed ?? 0,
    released: g.bed?.released ?? 0,
    zones,
    grades,
    examples,
    census,
  };
}
const rows: ReturnType<typeof run>[] = [];
if (panel !== "plants") rows.push(run("glass", "redraw"), run("buffer", "off"));
if (panel !== "walls") {
  const live = run("groves", "live"),
    keep = run("keep", "live", { darkAfter: dusk }),
    release = run("release", "live", { darkAfter: dusk, releaseAfter: dusk });
  assert.equal(live.before, keep.before);
  assert.equal(live.before, release.before);
  rows.push(
    live,
    run("glassGroves", "clone"),
    run("even", "live", { even: true }),
    run("silent", "live", { silent: true }),
    run("silentFree", "off", { silent: true }),
    keep,
    release,
  );
}
console.log(JSON.stringify(rows));
