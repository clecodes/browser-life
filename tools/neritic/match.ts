// Secondary day-16 competition. No new mass or energy. Only the motor setting changes.
import { pool } from "../../apps/lab/src/estuary/pool.ts";
import { DAY } from "../../apps/lab/src/tidepool/water.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
const seed = Number(process.argv[2]);
const cut = 16 * DAY;
function run(strip: boolean, flip: number) {
  const tags = new Map<number, [number, number]>();
  const produced = [0, 0];
  const g = pool(
    60,
    seed,
    strip ? "live" : "off",
    (action, a, t, b) => {
      const source = tags.get(a.id);
      if (action === "birth" && b && source) {
        assert.equal(a.drive, b.drive);
        tags.set(b.id, [source[0], source[1] + 1]);
        produced[source[0]]++;
      }
    },
    false,
    false,
    false,
    false,
    cut,
  );
  while (g.t < cut) {
    g.step();
    g.check();
  }
  const ordered = g.nodes
    .slice()
    .sort(
      (a, b) =>
        a.kind - b.kind ||
        a.gate - b.gate ||
        a.links.length - b.links.length ||
        a.stock - b.stock ||
        a.fuel - b.fuel ||
        a.id - b.id,
    );
  const start = ordered.map((a) => [
    a.id,
    a.kind,
    a.gate,
    a.drive,
    a.fuel,
    a.stock,
    a.x,
    a.y,
    a.links.map((b) => b.id),
  ]);
  const common = createHash("sha256")
    .update(JSON.stringify([start, g.dust, g.spent, g.field]))
    .digest("hex");
  const n = Math.floor(ordered.length / 2);
  for (let i = 0; i < 2 * n; i++) {
    const a = ordered[i];
    a.drive = (i + flip) % 2;
    tags.set(a.id, [a.drive, 0]);
  }
  const mass = [0, 0],
    total = [0, 0],
    final = [0, 0];
  let samples = 0;
  while (g.t < 32 * DAY) {
    g.step();
    g.check();
    if (g.t <= 28 * DAY || g.t % 40) continue;
    samples++;
    for (const a of g.nodes) {
      const tag = tags.get(a.id);
      if (!tag) continue;
      const [side, depth] = tag;
      total[side] += a.stock + 3;
      if (depth >= 2) mass[side] += a.stock + 3;
      if (g.t === 32 * DAY) final[side]++;
    }
  }
  return {
    seed,
    common,
    n,
    strip,
    flip,
    samples,
    mass,
    total,
    produced,
    final,
    balance: [g.initial, g.matter(), g.charge, g.light, g.spent, g.energy()],
  };
}
const rows = [true, false].flatMap((strip) => [0, 1].map((f) => run(strip, f)));
assert.equal(new Set(rows.map((r) => r.common)).size, 1);
console.log(JSON.stringify(rows));
