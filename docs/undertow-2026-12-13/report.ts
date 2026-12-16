// deno run --no-lock --allow-read=. report.ts main.jsonl
// All contrasts and resamples keep a world's arms and descendants together.
import type { Counts } from "../../apps/lab/src/undertow/tide.ts";

const fields = ["rims", "strict", "events", "joint", "founders"] as const;
type Field = (typeof fields)[number];
const outcomes = [...fields, "spent"] as const;
const counters = [
  "ports",
  "ready",
  "occupied",
  "upkeep",
  "exposed",
  "protectedHits",
  "shear",
  "joined",
  "braced",
  "dissolved",
  "redirected",
  "failed",
  "spent",
  "withdrawn",
] as const satisfies readonly (keyof Counts)[];
type Run = Record<Field, number> & { depth: number[][]; loads: Counts[] };
type Row = {
  seed: number;
  arms: Record<string, Run>;
  target?: { donor: { choice: number } } | null;
};

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const round = (x: number) => Number.isFinite(x) ? +x.toFixed(6) : null;

function outcome(run: Run, k: typeof outcomes[number]) {
  return k === "spent" ? run.loads[0].spent + run.loads[1].spent : run[k];
}

// Both numerators and denominators use the physical load at the source port.
// Bidding rates include the draw after charge eligibility. Upkeep rates use
// all maintenance nominations with an available donor, including holds.
function loadTotals(group: Run[], load: number) {
  const t = Object.fromEntries(
    counters.map((k) => [k, sum(group.map((g) => g.loads[load][k]))]),
  ) as Counts;
  return {
    ...t,
    joinPerReady: round(t.joined / t.ready),
    bracePerUpkeep: round(t.braced / t.upkeep),
    redirectPerUpkeep: round(t.redirected / t.upkeep),
    dissolvePerUpkeep: round(t.dissolved / t.upkeep),
    failedPerUpkeep: round(t.failed / t.upkeep),
  };
}

function validate(rows: Row[]) {
  if (!rows.length) throw Error("Empty archive");
  const names = Object.keys(rows[0].arms).sort();
  if (!names.length) throw Error("Missing arms");
  const count = (x: number) => Number.isSafeInteger(x) && x >= 0;
  for (const [i, { seed, arms }] of rows.entries()) {
    if (!count(seed) || seed !== rows[0].seed + i) {
      throw Error("Expected consecutive seeds");
    }
    if (Object.keys(arms).sort().join() !== names.join()) {
      throw Error("Arm mismatch at " + seed);
    }
    for (const [name, m] of Object.entries(arms)) {
      if (
        fields.some((k) => !count(m[k])) ||
        m.loads.length !== 2 || m.loads.some((t) =>
          counters.some((k) =>
            !count(t[k])
          ) ||
          t.joined > t.ready || t.ready > t.ports ||
          t.upkeep > t.occupied || t.exposed > t.occupied ||
          t.shear + t.protectedHits > t.exposed ||
          t.braced + t.dissolved + t.redirected + t.failed > t.upkeep ||
          t.spent !== 32 * (t.joined + t.redirected) + 16 * t.braced
        ) ||
        m.strict > m.rims || m.joint > m.events ||
        m.events + m.joint > m.rims ||
        m.founders > Math.min(8, m.rims) || m.depth.length !== 10 ||
        m.depth.some((d) => {
          const [rings, any, offer, upkeep] = d;
          return d.length !== 4 || !d.every(count) || any > rings * 6 ||
            any > offer + upkeep || Math.max(offer, upkeep) > any;
        })
      ) throw Error("Invalid counts for " + name + " at " + seed);
    }
  }
  return names;
}

function resamples(n: number) {
  let state = 1909;
  return Array.from(
    { length: 10000 },
    () =>
      Uint32Array.from({ length: n }, () => {
        state ^= state << 13;
        state ^= state >>> 17;
        state ^= state << 5;
        return Math.floor((state >>> 0) * n / 4294967296);
      }),
  );
}

function summary(mean: number, distribution: number[]) {
  // Undefined depth ratios in any draw invalidate the interval.
  const ok = Number.isFinite(mean) && distribution.every(Number.isFinite);
  if (ok) distribution.sort((a, b) => a - b);
  return {
    mean: round(mean),
    low: ok ? round(distribution[249]) : null,
    high: ok ? round(distribution[9749]) : null,
  };
}

export function report(rows: Row[]) {
  const names = validate(rows);
  const n = rows.length;
  const boot = resamples(n);
  const totals = Object.fromEntries(names.map((name) => {
    const group = rows.map((r) => r.arms[name]);
    const counts = Object.fromEntries(
      fields.map((k) => [k, sum(group.map((g) => g[k]))]),
    ) as Record<Field, number>;
    return [name, {
      ...counts,
      loads: [loadTotals(group, 0), loadTotals(group, 1)],
      spent: sum(group.map((g) => outcome(g, "spent"))),
      zero: group.filter((g) => !g.rims).length,
      per100: round(100 * counts.rims / (48 * n)),
    }];
  }));

  // Weights operate within each seed, including for the interaction tests.
  type Contrast = Record<string, number>;
  const contrasts: Record<string, Contrast> = {};
  if (names.includes("inherit")) {
    for (const k of names) {
      if (k !== "inherit") {
        contrasts["inherit-" + k] = { inherit: 1, [k]: -1 };
      }
    }
    if (names.includes("roughRow") && names.includes("smoothRow")) {
      contrasts["inherit-rowMean"] = {
        inherit: 1,
        smoothRow: -0.5,
        roughRow: -0.5,
      };
    }
  } else {
    Object.assign(contrasts, {
      "RS-SS": { RS: 1, SS: -1 },
      "RR-SR": { RR: 1, SR: -1 },
      rowInteraction: { RR: 1, SR: -1, RS: -1, SS: 1 },
      "alwaysS-blockedS": { alwaysS: 1, blockedS: -1 },
      "alwaysR-blockedR": { alwaysR: 1, blockedR: -1 },
      fixedInteraction: { alwaysR: 1, blockedR: -1, alwaysS: -1, blockedS: 1 },
      "normal-invert": { normal: 1, invert: -1 },
    });
  }
  const effects = Object.fromEntries(
    Object.entries(contrasts).map(([name, w]) => {
      const weights = Object.entries(w);
      if (weights.some(([arm]) => !names.includes(arm))) {
        throw Error("Incomplete contrast " + name);
      }
      return [
        name,
        Object.fromEntries(outcomes.map((k) => {
          const delta = rows.map(({ arms }) =>
            weights.reduce(
              (v, [arm, weight]) => v + weight * outcome(arms[arm], k),
              0,
            )
          );
          const estimate = summary(
            sum(delta) / n,
            boot.map((draw) => {
              let total = 0;
              for (const i of draw) total += delta[i];
              return total / n;
            }),
          );
          if (k !== "rims") return [k, estimate];
          const win = delta.filter((x) => x > 0).length;
          const loss = delta.filter((x) => x < 0).length;
          return [k, { ...estimate, win, tie: n - win - loss, loss }];
        })) as Record<typeof outcomes[number], ReturnType<typeof summary>> & {
          rims: ReturnType<typeof summary> & {
            win: number;
            tie: number;
            loss: number;
          };
        },
      ];
    }),
  );

  function selection(first: number) {
    // Pool link counts over whole worlds, then give each depth equal weight.
    function frequencies(draw: Uint32Array, arm: string) {
      const values = [0, 0, 0];
      for (let depth = first; depth < first + 3; depth++) {
        let rings = 0, any = 0, offer = 0, upkeep = 0;
        for (const i of draw) {
          const d = rows[i].arms[arm].depth[depth];
          rings += d[0];
          any += d[1];
          offer += d[2];
          upkeep += d[3];
        }
        values[0] += any / (6 * rings);
        values[1] += offer / (6 * rings);
        values[2] += upkeep / (6 * rings);
      }
      return values.map((x) => x / 3);
    }
    const all = Uint32Array.from(rows.keys());
    const a = frequencies(all, "inherit"), b = frequencies(all, "blocked");
    const samples = boot.map((draw) => {
      const x = frequencies(draw, "inherit"), y = frequencies(draw, "blocked");
      return x.map((v, i) => v - y[i]);
    });
    const trait = (i: number) => ({
      inherit: round(a[i]),
      blocked: round(b[i]),
      ...summary(a[i] - b[i], samples.map((s) => s[i])),
    });
    return { first, any: trait(0), offer: trait(1), upkeep: trait(2) };
  }

  function impact(group: Row[]) {
    if (!group.length) return null;
    const diff = group.map((r) => r.arms.inherit.rims - r.arms.changed.rims);
    return {
      n: group.length,
      ...summary(
        sum(diff) / group.length,
        resamples(group.length).map((draw) => {
          let s = 0;
          for (const i of draw) s += diff[i];
          return s / group.length;
        }),
      ),
    };
  }
  const interruption = names.includes("changed")
    ? {
      eligible: impact(rows.filter((r) => r.target)),
      offered: impact(rows.filter((r) => r.target?.donor.choice === 1)),
      refused: impact(rows.filter((r) => r.target?.donor.choice === 0)),
    }
    : undefined;
  return {
    interruption,
    n,
    start: rows[0].seed,
    last: rows[n - 1].seed,
    totals,
    effects,
    selection: names.includes("inherit") && names.includes("blocked")
      ? [selection(4), selection(7)]
      : [],
  };
}

if (import.meta.main) {
  if (Deno.args.length !== 1) throw Error("Supply one archive path");
  const rows = Deno.readTextFileSync(Deno.args[0]).trim().split("\n").filter(
    Boolean,
  ).map((line) => JSON.parse(line) as Row);
  console.log(JSON.stringify(report(rows)));
}
