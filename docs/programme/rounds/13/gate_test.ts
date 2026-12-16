import { deepStrictEqual, strictEqual } from "node:assert/strict";
import { thresholds } from "./calibrate.ts";
import {
  bin,
  phase,
  scale,
} from "../../../../apps/lab/src/programme/maturation.ts";
import { spec } from "../../../../apps/lab/src/programme/rounds/13.ts";
import { observe } from "../../../../apps/lab/src/programme/measure.ts";

Deno.test("timer uses phase counts at 100, pools at 99, never crosses age bins", () => {
  deepStrictEqual([1, 96, 97, 144, 145, 192, 193, 900].map(bin), [
    0,
    95,
    96,
    96,
    97,
    97,
    98,
    98,
  ]);
  deepStrictEqual([1, 24, 25, 192, 193].map(phase), [0, 0, 1, 7, 0]);
  const risk = new Uint32Array(24), hits = risk.slice();
  risk.set([99, 100, 101]);
  hits.set([0, 50, 25]);
  risk[8] = 1;
  hits[8] = 1;
  const rates = thresholds(risk, hits);
  strictEqual(rates[0], scale / 4);
  strictEqual(rates[1], scale / 2);
  strictEqual(rates[2], Math.round(25 * scale / 101));
  strictEqual(rates[7], scale / 4);
  strictEqual(rates[8], scale);
  strictEqual(rates[16], 0);
});

Deno.test("full immediate run reproduces the frozen Rhythm arm through tick 38400", () => {
  const saved = Deno.readTextFileSync(
    new URL("../12/panel.jsonl", import.meta.url),
  );
  const { seed, arms } = JSON.parse(saved.split("\n", 1)[0]);
  const snapshot = observe(spec, seed, "immediate");
  for (const [name, v] of Object.entries(arms.evolve)) {
    if (["midH", "midR", "midL"].includes(name)) continue; // Rhythm-only midpoint census.
    strictEqual(snapshot[name], v, name);
  }
});
