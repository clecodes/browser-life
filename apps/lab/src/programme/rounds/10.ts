import { mobile, type Frame, type Copy } from "./06.ts";
import { kind } from "./09.ts";
import { schedule } from "./07.ts";
import type { Spec } from "../measure.ts";
export const change = 7680,
  span = 1536;
export function follow() {
  let crossing: Copy | undefined;
  const metrics: Record<string, number> = {};
  const add = (name: string, c: string) => metrics[name + c]++;
  for (const timing of ["pre", "post"])
    for (const metric of ["Parents", "Kids", "Grand", "Ticks", "Wins"])
      for (const c of ["Alt", "Rep"]) metrics[timing + metric + c] = 0;
  let before = 0,
    bridged = 0,
    linked = 0,
    after = 0;
  type Family = {
    key: string;
    at: number;
    id: number[];
    birth: number[];
    name: string;
    c: string;
    wins: number;
  };
  const founders = new Map<string, Family>(),
    lines = new Set<string>(),
    second = new Map<string, { p: Family; t: number }>();
  const active: Family[] = [];
  const label = (ids: number[], t: number) => ids.join() + "@" + t;
  function track(e: Copy) {
    const t = e.released,
      id = e.ids.slice(-3),
      key = label(id, t),
      parent = label(e.ids.slice(-6, -3), e.previous);
    const inherited = e.depth >= 2 && lines.has(parent);
    if (t <= change) {
      before++;
      lines.add(key);
    } else {
      after++;
      if (inherited) {
        linked++;
        lines.add(key);
      }
    }
    const first = e.first!,
      c = kind(e.sequences.at(-1)!) ? "Alt" : "Rep";
    const g = second.get(parent);
    if (g && t <= g.t + span) {
      if (g.p.c !== c) throw Error("Grandchild class");
      add(g.p.name + "Grand", c);
    }
    const p = founders.get(parent);
    if (
      p &&
      first > Math.max(change, p.at) &&
      t <= Math.max(change, p.at) + span
    ) {
      if (p.c !== c || e.depth < 2) throw Error("Lost class");
      if (p.name === "pre") crossing = e;
      add(p.name + "Kids", c);
      if (!p.wins++) add(p.name + "Wins", c);
      second.set(key, { p, t });
    }
    const pre = t > change - span && t <= change;
    const post = t > change && t <= change + 3 * span && first > change;
    if (!pre && !post) return;
    const name = pre ? "pre" : "post";
    if (post && inherited) bridged++;
    const f = { key, at: t, id, birth: [], c, wins: 0, name };
    if (founders.has(key)) throw Error("Duplicate parent");
    founders.set(key, f);
    active.push(f);
    add(name + "Parents", c);
  }
  function inspect(f: Frame) {
    // inspect runs AFTER settlement. The resulting state is the population
    // at risk at the START of the next physical step, including those which
    // break during it. This uses the same exposure convention as Weave.
    const atRiskTick = f.t + 1;
    let n = 0;
    for (const p of active) {
      const [a, b, c] = p.id;
      if (f.t === p.at) p.birth = [f.birth[a], f.birth[b]];
      if (
        f.east[a] !== b ||
        f.east[b] !== c ||
        f.birth[a] !== p.birth[0] ||
        f.birth[b] !== p.birth[1] ||
        atRiskTick > Math.max(change, p.at) + span
      )
        continue;
      if (atRiskTick > change) add(p.name + "Ticks", p.c);
      active[n++] = p;
    }
    active.length = n;
  }
  return {
    track,
    inspect,
    crossing: () => crossing,
    census: () =>
      ["Parents", "Kids", "Grand"].map((k) => [
        metrics["pre" + k + "Alt"],
        metrics["pre" + k + "Rep"],
      ]),
    report: (): Record<string, number> => ({
      ...metrics,
      before,
      after,
      bridged,
      linked,
    }),
    summary: () =>
      "Releases linked to an earlier copy · " +
      linked +
      ". The table follows parents released at ticks 6,145–7,680.",
  };
}
export const arms = [
  "unlikeToLike",
  "unlikeStay",
  "unlikeToFlat",
  "unlikeNoBoost",
  "likeToUnlike",
  "likeStay",
  "likeToFlat",
  "likeNoBoost",
];
export const spec: Spec = {
  name: "Crossing",
  question:
    "When the water changes, which established lines reach the next generation?",
  arms,
  first: 30001,
  n: 72,
  contrasts: [
    [arms[1], arms[0]],
    [arms[1], arms[2]],
    [arms[0], arms[2]],
    [arms[0], arms[3]],
    [arms[4], arms[5]],
    [arms[4], arms[6]],
    [arms[5], arms[6]],
    [arms[4], arms[7]],
  ],
  create(seed, arm) {
    const end = 15360,
      hazard = schedule(seed, "periodic", end),
      rates = new Uint8Array(385),
      cohort = follow();
    const prior = arm.startsWith("unlike") ? "unlike" : "like",
      later = arm.endsWith("Stay")
        ? prior
        : arm.endsWith("Flat")
          ? "flat"
          : prior === "like"
            ? "unlike"
            : "like";
    const sim = mobile(seed, {
      end,
      rung: (_, t) => hazard[t],
      inspect: cohort.inspect,
      onCopy: cohort.track,
      backbone(_u, _v, paired, t) {
        return paired && !(t > change && arm.endsWith("NoBoost")) ? 192 : 1;
      },
      loss(t, east, _, types) {
        const rule = t <= change ? prior : later;
        for (let i = 1; i < east.length; i++)
          if (east[i])
            rates[i] =
              rule === "flat"
                ? 2
                : (types[i] === types[east[i]]) === (rule === "like")
                  ? 1
                  : 8;
        return rates;
      },
    });
    return {
      ...sim,
      crossing: cohort.census,
      copy: () =>
        cohort.crossing()?.released === sim.w.sea.t
          ? cohort.crossing()
          : sim.copy?.(),
      crossed: () => cohort.crossing()?.released,
      caption: () =>
        sim.w.sea.t <= change
          ? "Current rule · " + prior + ". At tick 7,681 · " + later + "."
          : "Current rule · " + later + ". " + cohort.summary(),
      extras: () => ({ ...sim.extras!(), ...cohort.report() }),
    };
  },
};
