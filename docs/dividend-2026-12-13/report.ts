// deno run --no-lock --allow-read=. report.ts panel.jsonl > summary.json
export type Metrics = Record<string, number>;
type Pair = [Metrics, Metrics];
type Layouts = { whole: Pair; mixed: Pair };
type Worlds = Layouts & { give: Metrics; burn: Metrics; hold: Metrics };
export type Row = {
  seed: number;
  contact: Worlds;
  gap: Worlds;
  silent: Layouts;
};

const focal = ["give", "burn", "hold"] as const;
const layouts = ["whole", "mixed"] as const;
const relations = ["same", "different", "unknown"];
const assigned = ["act", "together", "weak", ...relations];
const descendants = ["donor", "recipient"].flatMap((k) =>
  ["", "All", "Direct", "Deep", "Late", "Flash"].map((s) => k + s)
);
const sides = 24;
const repetitions = 10_000;
const rounded = (x: number) => Number.isFinite(x) ? +x.toFixed(9) : null;
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

function validate(rows: Row[]) {
  if (!rows.length) throw Error("No paired seeds");
  const first = rows[0];
  const keys = (m: Metrics) => Object.keys(m).sort().join(",");
  const fKeys = keys(first.contact.give), cKeys = keys(first.contact.whole[0]);
  for (const [index, r] of rows.entries()) {
    const check = (ok: boolean, label: string) => {
      if (!ok) throw Error(label + " at seed " + r.seed);
    };
    check(
      Number.isSafeInteger(r.seed) && r.seed > 0 &&
        r.seed === first.seed + index,
      "Expected consecutive seeds",
    );
    const metrics = (m: Metrics, schema: string, required: string[]) => {
      check(
        keys(m) === schema && required.every((k) => Object.hasOwn(m, k)) &&
          Object.values(m).every((v) => Number.isSafeInteger(v) && v >= 0),
        "Invalid world metrics",
      );
    };
    for (const box of [r.contact, r.gap]) {
      for (const arm of focal) {
        const m = box[arm];
        metrics(m, fKeys, [...assigned, ...descendants, "both", "rims"]);
        check(
          assigned.every((k) => m[k] === box.give[k] && m[k] <= m.act) &&
            m.act <= 1 &&
            m.same + m.different + m.unknown === m.act,
          "Mismatched focal act",
        );
        check(
          m.donorFlash <= m.act && m.recipientFlash <= m.act &&
            m.both === m.donorFlash * m.recipientFlash,
          "Inconsistent discharge",
        );
        for (const k of ["donor", "recipient"]) {
          check(
            m[k + "Direct"] + m[k + "Deep"] === m[k] &&
              m[k + "Late"] <= m[k] && m[k] <= m[k + "All"],
            "Invalid descendant counts",
          );
        }
        if (!m.act) {
          check(
            descendants.every((k) => m[k] === 0) &&
              Object.keys(m).every((k) => m[k] === box.give[k]),
            "Outcome without an act",
          );
        }
      }
    }
    for (const box of [r.contact, r.gap, r.silent]) {
      for (const k of layouts) {
        const pair = box[k];
        check(
          Array.isArray(pair) && pair.length === 2,
          "Incomplete complementary pair",
        );
        for (const m of pair) {
          metrics(m, cKeys, [
            "on",
            "off",
            "onAll",
            "offAll",
            "late",
            "nowOn",
            "acts",
            "rims",
            "flips",
            "weak",
            "births",
            ...relations,
          ]);
          check(
            m.same + m.different + m.unknown === m.acts &&
              m.on <= m.onAll && m.off <= m.offAll && m.weak <= m.acts &&
              m.late <= m.births && m.flips <= m.births &&
              m.onAll + m.offAll <= m.late &&
              m.on <= m.nowOn && m.nowOn <= m.late - m.off,
            "Invalid competition counts",
          );
        }
      }
    }
    // No ancestry or bit assignment can affect the physically silent runs.
    const base = r.silent.whole[0];
    for (const k of layouts) {
      const [a, b] = r.silent[k];
      check(
        a.on === b.off && a.off === b.on && a.onAll === b.offAll &&
          a.offAll === b.onAll &&
          [a, b].every((m) =>
            !m.acts && m.rims === base.rims && m.late === base.late &&
            m.births === base.births && m.flips === base.flips &&
            m.on + m.off === base.on + base.off &&
            m.onAll + m.offAll === base.onAll + base.offAll
          ),
        "Silent assignment affected the physical or hereditary ledger",
      );
    }
  }
}

// Entry 0 contains the observation. Every endpoint and denominator uses
// the same 10,000 draws, each resampling entire matched seed rows.
function resampler(n: number) {
  let state = 1909;
  const draws = Array.from(
    { length: repetitions + 1 },
    (_, j) =>
      Uint32Array.from({ length: n }, (_, i) => {
        if (!j) return i;
        state ^= state << 13;
        state ^= state >>> 17;
        state ^= state << 5;
        return Math.floor((state >>> 0) * n / 4294967296);
      }),
  );
  return (numerator: number[], denominator?: number[]) =>
    Float64Array.from(draws, (draw) => {
      let a = 0, b = 0;
      for (let i = 0; i < n; i++) {
        const slot = draw[i];
        a += numerator[slot];
        if (denominator) b += denominator[slot];
      }
      return a / (denominator ? b : n);
    });
}
const diff = (a: Float64Array, b: Float64Array) => a.map((v, i) => v - b[i]);
function interval(draws: Float64Array) {
  const values = draws.slice(1),
    missingDraws = values.reduce((s, x) => s + +!Number.isFinite(x), 0);
  // Empty worlds remain in every comparison. Never silently condition a
  // pooled proportion on having a positive denominator after resampling.
  const sorted = missingDraws ? null : values.sort();
  return {
    mean: rounded(draws[0]),
    low: sorted ? rounded(sorted[249]) : null,
    high: sorted ? rounded(sorted[9749]) : null,
    missingDraws,
  };
}
function totals(worlds: Metrics[]) {
  const entries = Object.keys(worlds[0]).sort().map((k) =>
    [k, sum(worlds.map((m) => m[k]))] as const
  );
  const n = worlds.length;
  return {
    n,
    totals: Object.fromEntries(entries),
    means: Object.fromEntries(entries.map(([k, v]) => [k, rounded(v / n)])),
    zeroRims: worlds.filter((m) => m.rims === 0).length,
  };
}
function competition(pairs: Pair[]) {
  const worlds = pairs.flat(), out = totals(worlds);
  const t = out.totals;
  return {
    ...out,
    zeroLate: worlds.filter((m) => !m.late).length,
    weakShare: rounded(t.weak / t.acts),
    sameShare: rounded(t.same / t.acts),
    differentShare: rounded(t.different / t.acts),
    unknownShare: rounded(t.unknown / t.acts),
  };
}

export function report(rows: Row[]) {
  validate(rows);
  const n = rows.length, sample = resampler(n);
  // Sums of both assignments cancel position effects before resampling.
  const values = (pairs: Pair[], k: string) =>
    pairs.map(([a, b]) => a[k] + b[k]);
  const share = (pairs: Pair[]) =>
    sample(values(pairs, "nowOn"), values(pairs, "late"));
  const advantage = (pairs: Pair[], suffix = "") =>
    sample(
      pairs.map(([a, b]) =>
        (a["on" + suffix] + b["on" + suffix] - a["off" + suffix] -
          b["off" + suffix]) / (2 * sides)
      ),
    );
  const silent = (k: keyof Layouts) => {
    const pairs = rows.map((r) => r.silent[k]);
    return {
      ...competition(pairs),
      advantage: interval(advantage(pairs)),
      presentShare: interval(share(pairs)),
    };
  };
  function environment(name: "contact" | "gap") {
    const boxes = rows.map((r) => r[name]);
    const arm = (k: typeof focal[number]) => totals(boxes.map((b) => b[k]));
    const compare = (a: typeof focal[number], b: typeof focal[number]) =>
      Object.fromEntries(
        Object.keys(boxes[0][a]).sort().map(
          (k) => [k, interval(sample(boxes.map((x) => x[a][k] - x[b][k])))],
        ),
      );
    function layout(k: keyof Layouts) {
      const active = boxes.map((b) => b[k]),
        control = rows.map((r) => r.silent[k]);
      const advantageDraws = advantage(active);
      const above = diff(advantageDraws, advantage(control));
      const current = share(active);
      // Per initial side for copies, per tank for physical output.
      function relative(metric: string, divisor = 1) {
        return interval(
          sample(
            active.map(([a, b], i) =>
              (a[metric] + b[metric] - control[i][0][metric] -
                control[i][1][metric]) / (2 * divisor)
            ),
          ),
        );
      }
      return {
        above,
        summary: {
          ...competition(active),
          advantage: interval(advantageDraws),
          aboveSilent: interval(above),
          allAboveSilent: interval(
            diff(advantage(active, "All"), advantage(control, "All")),
          ),
          onMinusSilent: relative("on", sides),
          offMinusSilent: relative("off", sides),
          rimsMinusSilent: relative("rims"),
          lateMinusSilent: relative("late"),
          presentShare: interval(current),
          presentMinusSilent: interval(diff(current, share(control))),
        },
      };
    }
    const whole = layout("whole"), mixed = layout("mixed");
    return {
      wholeDraws: whole.above,
      summary: {
        give: arm("give"),
        burn: arm("burn"),
        hold: arm("hold"),
        giveMinusBurn: compare("give", "burn"),
        giveMinusHold: compare("give", "hold"),
        burnMinusHold: compare("burn", "hold"),
        whole: whole.summary,
        mixed: mixed.summary,
        assortment: interval(diff(whole.above, mixed.above)),
      },
    };
  }
  const a = environment("contact"), b = environment("gap");
  const contact = a.summary, gap = b.summary;
  const recipient = contact.giveMinusBurn.recipient,
    donor = contact.giveMinusHold.donor,
    competitionEffect = contact.whole.aboveSilent;
  const complete = n === 384 && rows[0].seed === 21001;
  return {
    n,
    start: rows[0].seed,
    last: rows[n - 1].seed,
    complete,
    contact,
    gap,
    silent: { whole: silent("whole"), mixed: silent("mixed") },
    geometry: interval(diff(a.wholeDraws, b.wholeDraws)),
    primary: {
      recipient,
      donor,
      competition: competitionEffect,
      passed: complete &&
        [recipient, donor, competitionEffect].every((e) =>
          e.low !== null && e.low > 0
        ),
    },
  };
}

if (import.meta.main) {
  if (Deno.args.length !== 1) throw Error("Expected panel.jsonl");
  const rows = Deno.readTextFileSync(Deno.args[0]).trim().split("\n")
    .map((line) => JSON.parse(line) as Row);
  console.log(JSON.stringify(report(rows)));
}
