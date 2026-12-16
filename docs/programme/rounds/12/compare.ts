// Exploratory decompositions only. Reproduce from panel.jsonl + lines.jsonl.
import { deepStrictEqual, ok, strictEqual } from "node:assert/strict";
import { bootstrap, type Row } from "../../stats.ts";
import { spec } from "../../../../apps/lab/src/programme/rounds/12.ts";
import { END } from "../../../../apps/lab/src/programme/rhythm-types.ts";

function read<T>(name: string): T[] {
  return Deno.readTextFileSync(new URL(name + ".jsonl", import.meta.url)).trim()
    .split("\n").map((l) => JSON.parse(l));
}
const panel = read<Row>("panel");
type Line = {
  ids: number[];
  depth: number;
  previous: number;
  released: number;
  codes: number[][];
  retained: boolean;
};
const audits = read<{ seed: number; evolve: Line[]; random: Line[] }>("lines");
strictEqual(panel.length, spec.n);
strictEqual(audits.length, spec.n);
const kinds = ["evolve", "random"] as const;
for (const [i, { seed, arms }] of panel.entries()) {
  strictEqual(seed, spec.first + i);
  strictEqual(audits[i].seed, seed);
  for (const arm of kinds) {
    const lines = audits[i][arm];
    strictEqual(lines.length, arms[arm].serial);
    for (const x of lines) {
      ok(x.depth >= 2 && x.previous < x.released && x.released > END / 2);
      strictEqual(new Set(x.ids).size, x.ids.length);
      strictEqual(x.ids.length, 3 * (x.depth + 1));
      deepStrictEqual(x.codes.map((p) => p.length), [2, 2, 2]);
      strictEqual(
        x.retained,
        x.codes.every((c) => c.join() === x.codes[0].join()),
      );
    }
  }
}
const cells = (...a: (string | number)[]) => "| " + a.join(" | ") + " |";
console.log(
  "# Timing and transmission · supplemental analysis\n\n## Did the same two timing rules make both transfers?\n\nThe primary count tracks the complementary A/B pattern. This follow-up checks the two three-bit schedules as well, including any change at either transfer. All late repeat events from both arms were replayed. The observer independently traversed the current contact graph at release, checked distinct grain IDs, bond births, actual port values and the previous release. Equal codes can also arise by chance. These are counts over the last three generations of each qualifying release, with overlapping histories possible.\n\n| Policy | Late repeats | Unchanged pair across all three | Worlds with unchanged pair | Depth ≥3 |\n|---|---:|---:|---:|---:|",
);
for (const arm of kinds) {
  const lines = audits.flatMap((r) => r[arm]);
  console.log(
    cells(
      arm,
      lines.length,
      lines.filter((x) => x.retained).length,
      audits.filter((r) => r[arm].some((x) => x.retained)).length,
      lines.filter((x) => x.depth >= 3).length,
    ),
  );
}
console.log(
  "\n## Which part of the overwrite shifts frequency?\n\nMeans over worlds. Start, midpoint and end give the long-setting share. Donor and retention split the pre-mutation change. At each write, donor is the incoming bit minus the current population mean. Retention is the population mean minus the erased bit. Sum over writes, divide by 384 ports. Repeated overwrites can give magnitudes above one. These contributions can oppose each other.\n\n| Policy | Timer | Start | Midpoint | End | Donor | Retention | Mutation |\n|---|---|---:|---:|---:|---:|---:|---:|",
);
const bits = ["H", "R", "L"];
for (const arm of [...kinds, "shuffle", "clone"]) {
  for (const b of bits) {
    const series = panel.map((r) => r.arms[arm]);
    for (const s of series) {
      ok(
        Math.abs(
          .5 + s["donor" + b] + s["retention" + b] + s["mutation" + b] -
            s["long" + b],
        ) < 1e-10,
      );
    }
    console.log(
      cells(
        arm,
        b,
        "0.500",
        ...["mid", "long", "donor", "retention", "mutation"].map((k) =>
          (series.reduce((a, v) => a + v[k + b], 0) / series.length).toFixed(3)
        ),
      ),
    );
  }
}
console.log(
  "\n## If every port had the same schedule\n\nAverage the four matched long-minus-short contrasts per world for each timer. Hold the other two settings fixed within each contrast. The results estimate what changing that timer does in uniform tanks. They cannot identify a best response inside a mixed tank. The 95% bootstrap intervals are exploratory and unadjusted.\n\n| Timer | Measure | Long − short | Low | High |\n|---|---|---:|---:|---:|",
);
const ci = bootstrap(panel.length);
for (const [i, b] of bits.entries()) {
  for (const metric of ["serial", "exact", "efficiency", "chance"]) {
    const values = panel.map(({ arms }) => {
      let d = 0;
      for (let j = 0; j < 8; j++) {
        if (!(j & (1 << i))) {
          d += arms["fixed" + (j | (1 << i))][metric] -
            arms["fixed" + j][metric];
        }
      }
      return d / 4;
    });
    const { mean, low, high } = ci(values);
    console.log(cells(
      b,
      metric,
      ...[mean, low, high].map((n) => n.toFixed(5)),
    ));
  }
}
