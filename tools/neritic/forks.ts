// Post-panel checks. The primary decision thresholds are unchanged.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { tank, type Tank } from "../../apps/lab/src/neritic/model.ts";
import { DAY } from "../../apps/lab/src/tidepool/water.ts";
import { pattern } from "./retention.ts";

const seed = Number(process.argv[2]);
const source = readFileSync("docs/neritic/data/40.jsonl", "utf8")
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line)[0])
  .find((r) => r.seed === seed);
function digest(g: Tank) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        g.movers,
        g.snow,
        g.sites,
        g.soil?.stock,
        g.lace.map((a) => a.map((p) => [p.id, p.t, p.source.id])),
        g.field,
        g.sediment,
        g.fixed,
        g.spent,
        g.t,
      ]),
    )
    .digest("hex");
}
const reading = process.argv[3];
if (!reading) {
  const g = tank(40, seed);
  let sum = 0,
    count = 0,
    lateStart = 0;
  for (let t = 1; t <= 48 * DAY; t++) {
    if (t > 18 * DAY) for (const m of g.movers) m.keel = 0;
    g.step();
    g.check();
    if (t === 18 * DAY) assert.equal(digest(g), source.beforePulse);
    if (t === 36 * DAY) lateStart = g.births;
    if (t > 36 * DAY && !(t % 40)) {
      for (const m of g.movers) if (m.parent) sum += m.mass;
      count++;
    }
  }
  console.log(
    JSON.stringify({
      seed,
      branch: "levelAfter18",
      before: source.beforePulse,
      stock: sum / count,
      lateBirths: g.births - lateStart,
      pairedStock: source.stock,
      pairedBirths: source.lateBirths,
      digest: digest(g),
    }),
  );
} else {
  assert.equal(seed, 4004);
  assert(["normal", "second", "terminal"].includes(reading));
  const lineage = new Map<number, number[]>();
  const events: {
    id: number;
    t: number;
    parent: number;
    k: string;
    plates: number[];
  }[] = [];
  const built: { id: number; t: number; plate: number; k: string }[] = [];
  let serial = 3;
  const g = tank(40, seed, "live", {
    frozenReading(m) {
      if (reading !== "normal" && lineage.has(m.id))
        return reading === "second" ? 2 : 1;
    },
    built(m, t) {
      const a = lineage.get(m.id);
      if (!a) return;
      const kept = m.lobes.length - 1;
      assert(a.length >= kept);
      a.length = kept;
      a.push(++serial);
      built.push({ id: m.id, t, plate: serial, k: pattern(m).slice(-1) });
    },
    cut(m, length, cut, t, c) {
      if (c?.id === 414) {
        assert.equal(t, 35653);
        assert.equal(pattern(c), "XSX");
        lineage.set(c.id, [1, 2, 3]);
      } else {
        const a = lineage.get(m.id);
        if (!a) return;
        assert(a.length >= length);
        a.length = length;
        const end = a.splice(cut);
        if (!c) return;
        lineage.set(c.id, end);
      }
      const plates = lineage.get(c.id)!.slice();
      assert.equal(plates.length, c.lobes.length);
      events.push({ id: c.id, t, parent: m.id, k: pattern(c), plates });
    },
  });
  let before = "";
  for (let t = 1; t <= 35653 + 8 * DAY; t++) {
    g.step();
    g.check();
    if (t === 35652) before = digest(g);
    if (t === 18 * DAY) assert.equal(digest(g), source.beforePulse);
  }
  if (reading === "normal")
    for (const a of events) {
      const b = source.records.find((b: { id: number }) => b.id === a.id);
      assert.deepEqual([a.t, a.parent, a.k], [b.t, b.parent, b.k]);
    }
  console.log(
    JSON.stringify({
      seed,
      branch: reading,
      before,
      events,
      built,
      digest: digest(g),
    }),
  );
}
