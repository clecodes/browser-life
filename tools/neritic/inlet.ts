// node tools/neritic/inlet.ts ROUND SEED DAYS [ARM]
import { retention } from "./retention.ts";
import {
  tank,
  turn,
  instruction,
  type Body,
  type Hooks,
  type Mode,
} from "../../apps/lab/src/neritic/model.ts";
import { DAY, H } from "../../apps/lab/src/tidepool/water.ts";
import { createHash } from "node:crypto";
const [round, seed, days] = process.argv.slice(2, 5).map(Number);
const arms = ["live", "off", "clone", "redraw"];
if (round === 30) arms.splice(3, 1, "wash", "shuffle");
if (round === 29) arms.push(...arms.map((k) => k + "2"));
if (round === 21) arms.push("rotate", "master");
if (round === 28) arms.splice(2, 2, "gross", "permute");
if (round === 27) arms.splice(2, 2, "half", "masked");
if (round === 26) arms.splice(2, 2, "drift", "unhook", "level", "flip");
if (round === 25) arms.splice(2, 2, "sealed", "reverse", "random");
if (round === 24) arms.splice(3, 1, "foreign", "wash", "neutral");
if (round === 23) arms.push("fixed", "straight");
if (round === 22) arms.push("molt");
const ratio = (x: number, n: number) => (n ? +(x / n).toFixed(6) : null);
const code = (m: Body, n = m.lobes.length) =>
  Array.from({ length: n }, (_, j) => instruction(m, j) + 2).join("");
function run(arm: string) {
  const label = arm.replace(/2$/, "");
  const retain = round === 30 ? retention(days) : undefined;
  const mode: Mode =
    round === 30 && label === "wash"
      ? "redraw"
      : label === "off" || label === "clone" || label === "redraw"
        ? label
        : "live";
  const census: number[][] = [],
    moments: number[][] = [],
    events: number[][] = [];
  let late = days * DAY * 0.75,
    lateBirths = 0,
    lateMeals = 0,
    upperBirths = 0,
    upperMeals = 0,
    high = 0,
    low = 0,
    samples = 0,
    daily = 0,
    bottom = 0,
    inside = 0;
  let target = "",
    bits = "",
    focal = 0,
    start = 0,
    guess = false,
    built = false,
    cutOnce = false,
    twice = false,
    mechanical = false,
    attempts = 0,
    adult = 0;
  let kept = 0,
    entries = 0,
    again = 0,
    rebuilt = 0;
  const marks = new Map<number, number>();
  const children = new Map<number, boolean>();
  let near = 0,
    tries = 0,
    beyond = 0,
    distal = 0,
    lateTicks = 0;
  const catches: number[][] = [];
  const edges = new Map<
    number,
    { n: number; symbol: number; relay?: number[] }
  >();
  let curved = 0,
    adults = 0,
    starts = 0,
    bent = 0,
    bridges = 0,
    relays = 0;
  const pairs: number[][] = [],
    curls: number[][] = [];
  let lateStock = 0,
    censuses = 0;
  const cargoEvents: number[][] = [];
  let band = 0,
    surface = 0,
    vertical = 0,
    ascents = 0;
  const strokes: number[][] = [];
  const producers = [new Set<number>(), new Set<number>()],
    classes = [
      [0, 0, 0],
      [0, 0, 0],
    ];
  const extreme = new Map<number, number>(),
    pure = [0, 0],
    through = [0, 0],
    flags: number[][] = [];
  let green = 0,
    sites = 0;
  const cohort = new Map<
    number,
    { mass: number; bin: number[]; cut: boolean }
  >();
  // Entrants, mass, endowment, meals, work, delayed recuts, survivors, initial mass of survivors.
  const bins = [Array(8).fill(0), Array(8).fill(0)];
  const rebounds: number[][] = [];
  const history: number[][] = [],
    passages: number[][] = [];
  let subject = 0,
    entry: number[] = [];
  const hooks: Hooks = {
    shuffleSun: arm === "shuffle",
    secondSlot: arm.endsWith("2"),
    gross: arm === "gross",
    permute: arm === "permute",
    debit(m, t, work) {
      const r = cohort.get(m.id);
      if (r && t <= m.born + 4 * DAY) r.bin[4] += work;
    },
    masked: arm === "masked",
    balanced: arm === "half",
    passive: arm === "drift",
    unhook: arm === "unhook",
    horizontal: arm === "level",
    reflectForce: arm === "flip",
    moved(m, dy) {
      if (round < 26) return;
      if (g.t > late) {
        surface += +(m.y >= H - 720);
        vertical += Math.abs(dy);
        ascents += +(m.y >= H / 2 && m.y - m.vy < H / 2 && dy > 0);
      }
      if (
        strokes.length < 5 &&
        g.t > DAY &&
        g.sky().sun > 390 &&
        m.y >= H / 2 &&
        m.y - m.vy < H / 2 &&
        dy > 6 &&
        m.lobes.length * (m.graded ? 4 : 1) > m.sails &&
        m.fabric?.some((x) => turn(x))
      )
        strokes.push([g.t, m.id, m.vy, Math.round(dy), ...m.fabric]);
    },
    sealedCargo: arm === "sealed",
    swapCargo: arm === "reverse",
    randomCargo: arm === "random",
    nullBend: arm === "neutral",
    foreign: arm === "foreign",
    straightSite: arm === "straight",
    exposure(t, n) {
      if (t > late) {
        tries++;
        near += n;
      }
    },
    fixedSite: arm === "fixed",
    intercept(m, t, j, d, r) {
      if (
        d >= r * r &&
        t > DAY &&
        g.sky().sun > 420 &&
        m.y > H * 0.35 &&
        catches.length < 6
      )
        catches.push([t, m.id, j, m.lobes.length, m.y, d, r]);
      if (t > late) {
        beyond += +(d >= r * r);
        distal += +(j > 0);
      }
    },
    molt: arm === "molt",
    strip(m, c, t, plate, organs) {
      retain?.strip(m, c, t, g.sky().sun);
      if (round >= 28) {
        if (t <= (days - 4) * DAY) {
          const bin = bins[+(plate.length >= 4)];
          bin[0]++;
          bin[1] += c.mass;
          bin[2] += c.energy;
          cohort.set(c.id, { mass: c.mass, bin, cut: false });
        }
        const e = cohort.get(m.id);
        if (e && !e.cut && t >= m.born + 2 * DAY && t <= m.born + 4 * DAY) {
          e.cut = true;
          e.bin[5]++;
          if (rebounds.length < 8)
            rebounds.push([
              t,
              m.id,
              c.id,
              m.born,
              e.mass,
              plate.length,
              c.mass,
            ]);
        }
      }
      if (
        c.cargo &&
        c.mass > 4 * plate.length &&
        t > DAY &&
        g.sky().sun > 420 &&
        m.y > H * 0.35 &&
        cargoEvents.length < 4
      )
        cargoEvents.push([t, m.id, c.id, c.mass, ...c.cargo]);
      if (round >= 24) {
        const n = plate.length,
          symbol = plate.at(-1)!,
          end = m.fabric!.length + n;
        const prev = edges.get(m.id);
        const e: { n: number; symbol: number; relay?: number[] } = {
          n,
          symbol,
        };
        if (t <= (days - 8) * DAY) {
          starts++;
          bent += +(turn(symbol) !== 0);
        }
        if (
          prev &&
          t <= m.born + 4 * DAY &&
          end > prev.n &&
          symbol === prev.symbol &&
          turn(symbol)
        ) {
          if (m.born <= (days - 8) * DAY) {
            bridges++;
            e.relay = [m.born, m.id, t, c.id, symbol, prev.n, end, n];
          }
          if (prev.relay) {
            relays++;
            if (pairs.length < 5) pairs.push([...prev.relay, t, c.id, end, n]);
          }
        }
        edges.delete(m.id);
        edges.set(c.id, e);
        if (
          curls.length < 6 &&
          n >= 3 &&
          t > DAY &&
          g.sky().sun > 440 &&
          m.y > H * 0.35 &&
          plate.slice(0, -1).some((v) => turn(v))
        )
          curls.push([t, m.id, c.id, m.y, ...plate]);
      }
      if (
        code(c) === plate.map((x) => x + 2).join("") &&
        c.lobes.join("") === organs.join("")
      )
        kept++;
    },
    assay: arm === "rotate" || arm === "master" ? arm : undefined,
    wound(m, c, t, pattern, organs) {
      target = pattern;
      bits = organs;
      focal = c.id;
      start = t;
      guess =
        code(c, target.length) === target &&
        (c.repeat !== undefined || c.word!.length >= target.length);
      moments.push([t, m.id, c.id, target.length, c.mass / 4]);
    },
    cut(m, n, i, t, c) {
      if (!c) return;
      if (round >= 27) {
        const units = m.graded ? 4 : 1;
        const share = (m.sails + c.sails) / (units * n),
          frac = c.sails / (units * c.lobes.length);
        const side = frac === 0 ? 0 : frac === 1 ? 1 : -1;
        if (t <= (days - 4) * DAY && side >= 0) {
          extreme.set(c.id, side);
          pure[side]++;
        }
        const tag = extreme.get(m.id);
        if (
          tag !== undefined &&
          t >= m.born + 2 * DAY &&
          t <= m.born + 4 * DAY &&
          share === tag
        ) {
          through[tag]++;
          extreme.delete(m.id);
        }
        if (t > (days * DAY) / 2) {
          const j = +(t > late);
          if (!producers[j].has(m.id)) {
            producers[j].add(m.id);
            classes[j][share <= 0.25 ? 0 : share >= 0.75 ? 2 : 1]++;
          }
        }
        if (
          t > DAY &&
          g.sky().sun > 420 &&
          m.y > H * 0.35 &&
          flags.length < 6 &&
          frac !== 0.5
        )
          flags.push([t, m.id, c.id, m.y, ...c.lobes]);
      }
      inside += +(i > 0);
      if (round >= 22) {
        if (t <= (days - 4) * DAY) {
          entries++;
          marks.set(c.id, n - i);
        }
        if (marks.has(m.id) && t <= m.born + 4 * DAY) {
          again++;
          rebuilt += +(n > marks.get(m.id)!);
          if (moments.length < 6 && g.sky().sun > 420 && t > DAY)
            moments.push([t, m.id, c.id, n, i, m.born, marks.get(m.id)!]);
          marks.delete(m.id);
        }
      }
      if (
        round === 21 &&
        t <= start + 8 * DAY &&
        (m.id === focal || children.has(m.id))
      ) {
        const match = code(m, n) === target;
        const same = m.prior === bits;
        if (m.id === focal) {
          attempts++;
          if (match) {
            cutOnce = true;
            children.set(c.id, same);
          }
        } else if (match) {
          twice = true;
          if (same && children.get(m.id)) mechanical = true;
        }
        if (moments.length < 9)
          moments.push([t, m.id, c.id, n, i, +match, +same]);
      }
    },
    birth(m, c) {
      if (c.tag && passages.length < 10)
        passages.push([c.born, m.id, c.id, c.tag, c.mass]);
      high = Math.max(high, c.gen);
      if (c.born > late) {
        lateBirths++;
        upperBirths += +(c.y > H / 2);
      }
      if (c.born > 4 * DAY && events.length < 5 && g.sky().sun > 400)
        events.push([c.born, m.id, c.id, c.gen]);
    },
    meal(m, t) {
      const row = cohort.get(m.id);
      if (row && t <= m.born + 4 * DAY) row.bin[3]++;
      if (t > late) {
        lateMeals++;
        band += +(m.y >= H / 2 && m.y < H - 720);
        upperMeals += +(m.y > H / 2);
      }
    },
  };
  const g = tank(round, seed, mode, hooks);
  retain?.census(g.movers, 0);
  const initial = g.matter(),
    charge = g.energy();
  for (let t = 1; t <= days * DAY; t++) {
    if (t > late) lateTicks += g.movers.length;
    if (
      round === 24 &&
      t === 4 * DAY + 1 &&
      (arm === "neutral" || arm === "wash")
    )
      hooks.freeze = true;
    g.step();
    retain?.census(g.movers, t);
    if (round === 29 && t >= 12 * DAY && t % DAY === 0) {
      const pop = g.movers;
      const r = pop.filter((m) => m.tag !== undefined);
      if (t === 16 * DAY && r.length) {
        const s = r[0];
        subject = s.id;
        entry = [s.id, s.x, s.y, s.z, s.energy, s.mass, s.lobes.length];
      }
      const allocation = label === "live" || label === "redraw" ? 3 : 2;
      for (const m of r)
        if (m.lobes.some((x) => x !== allocation))
          throw Error("Changed allocation");
      const mass = (v: Body[]) => v.reduce((n, m) => n + m.mass, 0);
      history.push([
        t / DAY,
        mass(r.filter((m) => m.lobes.length)),
        mass(pop),
        r.length,
        pop.length,
        Math.max(-1, ...r.map((m) => m.tag!)),
        r.filter((m) => m.tag && m.lobes.length).length,
      ]);
    }
    if (round >= 28)
      for (const m of g.movers)
        if (t === m.born + 4 * DAY) {
          const r = cohort.get(m.id);
          if (r) {
            r.bin[6]++;
            r.bin[7] += r.mass;
          }
        }
    g.check();
    if (round === 21 && focal && t <= start + 8 * DAY && !built) {
      const m = g.movers.find((x) => x.id === focal);
      if (m && m.lobes.length === target.length) {
        adult++;
        if (code(m) === target) built = true;
      }
    }
    if (t % 40) continue;
    if (t > late) {
      censuses++;
      for (const m of g.movers) if (m.parent) lateStock += m.mass;
    }
    for (const m of g.movers) {
      daily++;
      bottom += +(m.y < H / 4);
      if (t > late) {
        if (round >= 24 && m.fabric && m.fabric.length >= 3) {
          adults++;
          curved += +m.fabric.slice(0, -1).some((v) => turn(v));
        }
        green += m.sails;
        sites += (m.graded ? 4 : 1) * m.lobes.length;
        samples++;
        low += +(m.y < H / 4);
      }
    }
    if (t % DAY === 0) {
      census.push([
        t / DAY,
        g.movers.length,
        new Set(g.movers.map((m) => m.family)).size,
        g.births,
        g.deaths,
        high,
        new Set(g.movers.map((m) => m.lobes.join(""))).size,
        ratio(bottom, daily)!,
      ]);
      daily = bottom = 0;
    }
  }
  const digest = createHash("sha256")
    .update(
      JSON.stringify([
        g.movers,
        g.snow,
        g.sites,
        g.soil?.stock,
        g.lace.map((a) => a.map((p) => [p.id, p.t, p.source.id])),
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
    arm,
    days,
    tick: g.t,
    initial,
    final: g.matter(),
    charge,
    fixed: g.fixed,
    spent: g.spent,
    remaining: g.energy(),
    births: g.births,
    deaths: g.deaths,
    count: g.movers.length,
    lateBirths,
    upperBirths,
    lateMeals,
    upperMeals,
    high,
    inside,
    bed: ratio(low, samples),
    samples,
    ...(round === 21
      ? {
          focal,
          start,
          target,
          bits,
          guess,
          built,
          adult,
          attempts,
          cutOnce,
          twice,
          mechanical,
        }
      : {}),
    ...(round >= 22
      ? {
          living: g.movers.reduce((x, m) => x + (m.parent ? m.mass : 0), 0),
          failed: g.stats.failed,
          kept,
          entries,
          again,
          rebuilt,
          rate: ratio(again, entries),
          growRate: ratio(rebuilt, entries),
          cost: g.stats.construction,
        }
      : {}),
    ...(round >= 23
      ? {
          near,
          tries,
          per: ratio(lateMeals, near),
          beyond,
          distal,
          lateTicks,
          pace: ratio(lateMeals * DAY, lateTicks),
          catches,
        }
      : {}),
    ...(round >= 24
      ? {
          curve: ratio(curved, adults),
          adults,
          starts,
          bent,
          bridges,
          relays,
          relayRate: ratio(relays, starts),
          conditional: ratio(relays, bent),
          pairs,
          curls,
        }
      : {}),
    ...(round >= 25
      ? {
          flux: g.stats.flux,
          blocked: g.stats.blocked,
          stock: ratio(lateStock, censuses),
          cargoEvents,
        }
      : {}),
    ...(round >= 26
      ? {
          band,
          bandPace: ratio(band * DAY, lateTicks),
          surface: ratio(surface, lateTicks),
          vertical: ratio(vertical, lateTicks),
          ascents,
          strokes,
          work: g.stats.work,
        }
      : {}),
    ...(round >= 27
      ? { classes, pure, through, green: ratio(green, sites), flags }
      : {}),
    ...(round >= 28
      ? {
          bins,
          rebounds,
          upkeep: g.stats.upkeep,
          swaps: g.stats.swaps,
          held: ratio(bins[0][7] + bins[1][7], bins[0][1] + bins[1][1]),
          delayed: ratio(bins[0][5] + bins[1][5], entries),
        }
      : {}),
    ...(retain
      ? { ...retain.finish(), solar: g.stats.solar, optical: g.optical }
      : {}),
    ...(round === 29 ? { subject, entry, history, passages } : {}),
    moments,
    events,
    census,
    digest,
  };
}
console.log(
  JSON.stringify((process.argv[5] ? [process.argv[5]] : arms).map(run)),
);
