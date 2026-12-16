// node tools/neritic/long.ts 1001. Seed 1 is the separate eight-hour trial.
import { createHash } from "node:crypto";
import {
  tank,
  genes,
  type Genes,
  type Mode,
} from "../../apps/lab/src/neritic/model.ts";
import { key, DAY } from "../../apps/lab/src/tidepool/water.ts";
const seed = Number(process.argv[2]);
const days = seed === 1 ? 364 : 112;
const period = (days / 4) * DAY;
const code = (g: Genes) => JSON.stringify(genes(g));
type Arm = Mode | "instant" | "scramble";
const condition = (arm: Arm) => ({
  instantLight: arm === "instant",
  scramble: arm === "scramble",
});
function garden(pool: Genes[], arm: Arm) {
  const placements = [];
  for (const swap of [0, 1]) {
    const founders = Array.from({ length: 36 }, (_, i) =>
      i % 2 === swap ? pool[i >> 1] : undefined,
    );
    const g = tank(10, seed + 1000, arm === "off" ? "off" : "live", {
      ...condition(arm),
      freeze: true,
      founders,
    });
    for (let i = 0; i < 14 * DAY; i++) {
      g.step();
      g.check();
    }
    let test = 0,
      ancestral = 0;
    for (const m of g.movers) {
      if ((m.family - 1) % 2 === swap) test += m.mass;
      else ancestral += m.mass;
    }
    placements.push({
      test,
      ancestral,
      share: test / Math.max(1, test + ancestral),
    });
  }
  return { placements, mean: (placements[0].share + placements[1].share) / 2 };
}
function run(arm: Arm) {
  const quarter = Array.from({ length: 4 }, () => ({
    births: 0,
    fresh: 0,
    eligible: 0,
    productive: 0,
    repeat: 0,
    forms: 0,
    minFamilies: 36,
    graze: 0,
    food: 0,
    bothGains: 0,
  }));
  const seen = new Set<string>(),
    candidates = new Map<number, number>();
  const census: number[][] = [];
  let high = 0;
  const which = (t: number) => Math.floor((t - 1) / period);
  const g = tank(
    10,
    seed,
    arm === "instant" || arm === "scramble" ? "live" : arm,
    {
      ...condition(arm),
      meal(m, t) {
        const q = quarter[which(t)];
        q.food++;
        if (m.lastFood?.source === "scale") q.graze++;
      },
      death(m) {
        candidates.delete(m.id);
      },
      birth(p, m) {
        const old = candidates.get(p.id);
        if (old !== undefined) {
          if (m.born - p.born <= 4 * DAY) quarter[old].productive++;
          candidates.delete(p.id);
        }
        high = Math.max(high, m.gen);
        const j = which(m.born),
          q = quarter[j];
        q.births++;
        const k = code(m);
        if (seen.has(k)) {
          q.repeat++;
          return;
        }
        seen.add(k);
        q.fresh++;
        if (m.born <= (j + 1) * period - 4 * DAY) {
          q.eligible++;
          candidates.set(m.id, j);
        }
      },
    },
  );
  const initial = g.matter();
  seen.add(code(g.movers[0]));
  for (let i = 1; i <= days * DAY; i++) {
    g.step();
    g.check();
    if (i % DAY) continue;
    const q = quarter[which(i)];
    const families = new Set(g.movers.map((m) => m.family)).size;
    const forms = new Set(g.movers.map((m) => m.lobes.join(""))).size;
    const pos = g.movers.filter((m) => m.gain > 0).length,
      neg = g.movers.filter((m) => m.gain < 0).length;
    if (pos && neg) q.bothGains++;
    q.forms += forms;
    q.minFamilies = Math.min(q.minFamilies, families);
    census.push([
      i / DAY,
      g.movers.length,
      families,
      g.births,
      g.deaths,
      high,
      seen.size,
      forms,
      pos,
      neg,
    ]);
  }
  const sampled = g.movers.length
    ? Array.from({ length: 18 }, (_, j) =>
        genes(g.movers[key(seed, 177, j) % g.movers.length]),
      )
    : [];
  const gardens: Partial<Record<Arm, ReturnType<typeof garden>>> = {};
  if (seed !== 1 && (arm === "live" || arm === "instant")) {
    for (const rule of (arm === "live"
      ? ["live", "off", "instant", "scramble"]
      : ["instant"]) as Arm[])
      gardens[rule] = garden(sampled, rule);
  }
  const digest = createHash("sha256")
    .update(
      JSON.stringify([
        g.movers,
        g.sites,
        g.lace.map((a) => a.map((d) => [d.id, d.t, d.source.id])),
        g.snow,
        g.sediment,
        g.field,
        g.fixed,
        g.spent,
      ]),
    )
    .digest("hex");
  return {
    seed,
    days,
    arm,
    initial,
    final: g.matter(),
    remaining: g.energy(),
    spent: g.spent,
    fixed: g.fixed,
    births: g.births,
    deaths: g.deaths,
    high,
    quarter,
    census,
    gardens,
    sampled,
    digest,
    ...g.stats,
  };
}
for (const arm of (seed === 1
  ? ["live"]
  : ["live", "off", "instant", "clone", "redraw", "scramble"]) as Arm[]) {
  console.log(JSON.stringify(run(arm)));
}
