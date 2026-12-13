// node tools/neritic/panel.ts ROUND SEED [DAYS] > result.json
import { createHash } from "node:crypto";
import {
  tank,
  genes,
  type Genes,
  type Mode,
} from "../../apps/lab/src/neritic/model.ts";
import { key, DAY } from "../../apps/lab/src/tidepool/water.ts";
const [round, seed, days = 24] = process.argv.slice(2).map(Number);
const tape: Genes[][] = Array.from({ length: days }, () => []);
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
const mean = (v: number[]) => sum(v) / (v.length || 1);
const fmt = (v: number) => +v.toFixed(6);
function run(mode: Mode, replay = false, extra = "") {
  const family = Array.from({ length: 36 }, () => ({
    births: 0,
    last: [0, 0],
    leaf: [0, 0],
  }));
  const history = [];
  const census = [];
  let split = 0,
    varied = 0,
    morph = 0;
  let edits = 0,
    depth = 0,
    meals = 0,
    leaf = 0,
    highest = 0,
    depart = 0,
    bud = 0;
  const entrants = new Map<number, number>(),
    rebuilt = new Set<number>(),
    fertile = new Set<number>();
  const late = [0, 0];
  let grazes = 0,
    cross = 0,
    expected = 0;
  const flows = Array.from({ length: 33 }, () => new Map<number, number[]>());
  const window = (t: number) => Math.floor(((t - 1) * 4) / (days * DAY)) - 2;
  let ticks = 0;
  const visitors = new Set<number>(),
    exposed = new Set<number>(),
    young = new Set<number>();
  let occupancy = 0;
  let earlyIntake = 0,
    earlyTransfers = 0;
  const fork = { sealStart: -1, sealID: -1, sealed: extra === "sealed" };
  let pair: number[] = [],
    joint = 0;
  const g = tank(round, seed, mode, {
    get sealStart() {
      return fork.sealStart;
    },
    get sealID() {
      return fork.sealID;
    },
    sealed: fork.sealed,
    transparent: extra === "transparent",
    visit(m, t, legacy) {
      if (legacy) visitors.add(m.id);
      if (t - m.born <= 96) {
        if (entrants.has(m.id)) exposed.add(m.id);
        if (window(t) >= 0) occupancy++;
      }
    },
    sham: extra === "sham",
    graze(m, q, t, all) {
      const w = window(t);
      if (w < 0) return;
      grazes++;
      cross += +(m.family !== q.family);
      const sizes = new Map<number, number>();
      let n = 0,
        same = 0;
      for (const b of all)
        if (b.mass || b === q) {
          const k = sizes.get(b.family) ?? 0;
          same += 2 * k;
          n++;
          sizes.set(b.family, k + 1);
        }
      expected += 1 - same / (n * (n - 1));
      flows.forEach((f, i) => {
        const a = f.get(m.id) ?? [0, 0],
          b = f.get(q.id) ?? [0, 0];
        const s = i === 0 || key(seed + i, t, grazes) % 2 ? 1 : -1;
        a[w] += s;
        b[w] -= s;
        f.set(m.id, a);
        f.set(q.id, b);
      });
    },
    passive: extra === "passive",
    instant: extra === "instant",
    disabled: extra === "disabled" || extra === "frozenBare",
    rigid: extra === "rigid",
    relocate: extra === "relocate",
    freeze: extra === "fixedOff" || extra === "frozenBare",
    tape: replay ? tape.flat() : undefined,
    birth(p, m) {
      family[m.family - 1].births++;
      if (m.born > 6 * DAY && m.born <= 18 * DAY) entrants.set(m.id, p.id);
      if (
        entrants.has(p.id) &&
        m.born - p.born <= 6 * DAY &&
        p.children === 1
      ) {
        fertile.add(p.id);
        if (p.lobes.length >= 2) rebuilt.add(p.id);
      }
      if (!replay && mode === "live")
        tape[Math.floor((m.born - 1) / DAY)].push(genes(m));
      if (JSON.stringify(genes(p)) !== JSON.stringify(genes(m))) {
        edits++;
        if (!bud && m.gen >= 2) bud = m.born;
      }
      if (window(m.born) >= 0) late[window(m.born)]++;
      highest = Math.max(highest, m.gen);
    },
    meal(m, t) {
      if (window(t) < 0) {
        earlyIntake++;
        if (m.lastFood?.source === "scale") earlyTransfers++;
      }
      const j = window(t);
      if (j < 0) return;
      const f = family[m.family - 1];
      f.last[j]++;
      if (m.lastFood!.source === "leaf") {
        f.leaf[j]++;
        leaf++;
      }
      depth += m.y;
      meals++;
    },
  });
  const total = g.matter();
  for (let t = 1; t <= days * DAY; t++) {
    if (window(t) >= 0) {
      ticks += g.movers.length;
      if (round >= 8)
        for (const m of g.movers)
          if (m.parent && t - m.born <= 96) young.add(m.id);
    }
    g.step();
    g.check();
    if (round === 9 && t === 12 * DAY) {
      const p = g.network.links[0];
      if (p) {
        pair = [
          p.a.id,
          p.b.id,
          p.start,
          p.a.energy,
          p.b.energy,
          p.a.mass,
          p.b.mass,
        ];
        if (extra === "focal") {
          fork.sealStart = p.start;
          fork.sealID = p.a.id;
        }
      }
    }
    if (round === 9 && t === 13 * DAY && pair.length)
      joint = +pair
        .slice(0, 2)
        .every((id) => g.movers.some((m) => m.id === id));
    if (t % DAY === 0) {
      if (
        t > (days - 4) * DAY &&
        g.movers.filter((m) => m.pigment <= 4).length >= 3 &&
        g.movers.filter((m) => m.pigment >= 12).length >= 3
      )
        split++;
      if (t > (days - 4) * DAY) {
        const full = g.movers.filter((m) => m.lobes.length >= 3);
        if (
          new Set(full.map((m) => Math.sign(2 * m.sails - m.lobes.length)))
            .size >= 2
        )
          varied++;
        for (let k = 3; k <= 6; k++) {
          const a = full
            .filter((m) => m.lobes.length === k)
            .map((m) => m.sails);
          const mu = mean(a);
          morph += sum(a.map((x) => (x - mu) ** 2)) / (4 * (full.length || 1));
        }
      }
      const pops = new Set(g.movers.map((m) => m.family));
      census.push([
        t / DAY,
        g.movers.length,
        pops.size,
        g.births,
        g.deaths,
        fmt(mean(g.movers.map((m) => m.b))),
        fmt(mean(g.movers.map((m) => m.a))),
      ]);
      if (t > (days * DAY) / 2)
        for (const m of g.movers) {
          depart += Math.abs(m.b) + Math.abs(m.a - 8);
          history.push(m.id);
        }
    }
  }
  const f = family.filter((x) => Math.min(...x.last) >= 8);
  const diets = (j: number) => f.map((x) => x.leaf[j] / x.last[j]);
  const a = diets(0),
    b = diets(1);
  const cov = fmt(mean(a.map((x, i) => (x - mean(a)) * (b[i] - mean(b)))));
  const balance = [...flows[0].values()];
  const stability = flows.map(
    (f) => [...f.values()].filter(([x, y]) => x * y > 0).length,
  );
  const digest = createHash("sha256")
    .update(
      JSON.stringify([
        g.movers,
        g.network.links,
        g.lace.map((a) => a.map((d) => [d.id, d.t, d.source.id])),
        g.sites,
        g.snow,
        g.sediment,
        g.field,
        g.fixed,
        g.spent,
      ]),
    )
    .digest("hex");
  return {
    round,
    seed,
    days,
    mode: extra || (replay ? "tape" : mode),
    total,
    ...g.stats,
    ...g.network.record,
    pair,
    joint,
    earlyIntake,
    earlyTransfers,
    earlyShare: fmt(earlyTransfers / (earlyIntake || 1)),
    lateShare: fmt(grazes / (meals || 1)),
    grazes,
    cross,
    crossShare: fmt(cross / (meals || 1)),
    expectedShare: fmt(expected / (meals || 1)),
    winners: balance.filter(([a, b]) => a + b >= 4).length,
    losers: balance.filter(([a, b]) => a + b <= -4).length,
    receivers: balance.filter(([a, b]) => a > 0 && b > 0).length,
    donors: balance.filter(([a, b]) => a < 0 && b < 0).length,
    stable: stability[0],
    nullStable: fmt(mean(stability.slice(1))),
    varied,
    morph: fmt(morph),
    split,
    lateBirths: sum(late),
    legacy: visitors.size,
    exposed: exposed.size,
    exposedRate: fmt(
      [...exposed].filter((id) => fertile.has(id)).length / (exposed.size || 1),
    ),
    occupancy: fmt(occupancy / (young.size || 1)),
    entrants: entrants.size,
    fertility: fmt(fertile.size / (entrants.size || 1)),
    fertile: fertile.size,
    rebuilt: rebuilt.size,
    rate: fmt(rebuilt.size / (entrants.size || 1)),
    chains: [...rebuilt].filter((id) => rebuilt.has(entrants.get(id)!)).length,
    travel: fmt(g.stats.travel / (g.stats.exposure || 1)),
    ticks,
    perDay: fmt((meals * DAY) / (ticks || 1)),
    fixed: g.fixed,
    spent: g.spent,
    remaining: g.energy(),
    edits,
    bud,
    highest,
    births: g.births,
    deaths: g.deaths,
    late,
    depart: fmt(depart / (history.length || 1)),
    meals,
    leaf,
    height: fmt(depth / (meals || 1)),
    eligible: a.length,
    cov,
    desc: family.map((x) => x.births),
    diets: f,
    census,
    digest,
  };
}
const rows = [run("live"), run("off"), run("clone"), run("redraw")];
if (round === 9) {
  rows.push(run("live", false, "sealed"), run("live", false, "focal"));
  if (JSON.stringify(rows[0].pair) !== JSON.stringify(rows.at(-1)?.pair))
    throw Error("Unmatched fork");
}
if (round === 8) rows.push(run("live", false, "transparent"));
if (round === 7) rows.push(run("live", false, "sham"));
if (round === 6)
  for (const arm of ["disabled", "frozenBare", "passive", "instant", "rigid"])
    rows.push(run("live", false, arm));
if (round === 5)
  for (const arm of ["instant", "disabled", "relocate"])
    rows.push(run("live", false, arm));
if (round === 2)
  rows.push(run("off", false, "passive"), run("off", false, "fixedOff"));
if (round === 1) {
  for (const lot of tape)
    for (let i = lot.length - 1; i > 0; i--) {
      const j = key(seed, 673, i) % (i + 1);
      [lot[i], lot[j]] = [lot[j], lot[i]];
    }
  rows.push(run("live", true));
}
console.log(JSON.stringify(rows));
