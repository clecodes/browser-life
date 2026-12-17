// node tools/neritic/gardens-v.mjs 4901
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { pool } from "../../apps/lab/src/estuary/pool.ts";
import { DAY, key } from "../../apps/lab/src/tidepool/water.ts";
const source = Number(process.argv[2]);
const rows = readFileSync(
  new URL("../../docs/neritic/data/49.jsonl", import.meta.url),
  "utf8",
)
  .trim()
  .split("\n")
  .map((l) => JSON.parse(l)[0]);
const donors = rows
  .find((r) => r.seed === source)
  .last.filter((p) => p[13] > 0)
  .sort((a, b) => key(source, 0, a[0]) - key(source, 0, b[0]))
  .slice(0, 12);
assert.equal(donors.length, 12);
function contest(seed, mode, swap) {
  const rare = mode !== "equal",
    reverse = mode === "close",
    records = [],
    inserted = [];
  const tag = new Map();
  const g = pool(
    50,
    seed,
    "live",
    (act, a, t, b) => {
      if (act === "birth" && tag.has(a.id)) tag.set(b.id, tag.get(a.id) + 1);
    },
    false,
    true,
  );
  for (let j = 0; j < 72; j++) {
    const a = g.nodes[j],
      p = donors[Math.floor(j / 6)];
    const tagged = (Math.floor(j / 3) & 1) === swap;
    a.kind = p[1];
    a.gate = (rare ? reverse : tagged) ? p[13] : 0;
    if (!rare && tagged) tag.set(a.id, 0);
  }
  function census() {
    const c = [g.t / DAY, 0, 0, 0, 0, 0, 0, 0];
    for (const a of g.nodes) {
      const m = 3 + a.stock;
      c[1] += m;
      c[2] += a.fuel;
      c[3] += +(a.gate > 0);
      if (tag.has(a.id)) {
        c[4] += m;
        c[5] += a.fuel;
        c[6] += +(tag.get(a.id) >= 2);
      } else if (!rare && a.gen >= 2) c[7]++;
    }
    records.push(c);
  }
  function advance() {
    for (let d = 0; d < 12; d++) {
      for (let i = 0; i < DAY; i++) {
        g.step();
        g.check();
      }
      census();
    }
  }
  if (rare) {
    advance();
    const candidates = [...g.nodes].sort(
      (a, b) => key(seed, source, a.id) - key(seed, source, b.id),
    );
    if (swap) candidates.reverse();
    const target = Math.round(candidates.length * 0.1);
    for (const a of candidates) {
      const stack = [a];
      while (stack.length && tag.size < target) {
        const n = stack.pop();
        if (tag.has(n.id)) continue;
        const p = donors[Math.floor((n.root - 1) / 6)];
        tag.set(n.id, 0);
        inserted.push([n.id, n.gate]);
        n.gate = reverse ? 0 : p[13];
        stack.push(...n.links);
      }
      if (tag.size >= target) break;
    }
  }
  census();
  advance();
  const last = records.slice(-3),
    total = (k) => last.reduce((v, c) => v + c[k], 0);
  const share = (i) => records.at(i)[4] / Math.max(1, records.at(i)[1]);
  return {
    seed,
    mode,
    swap,
    inserted,
    records,
    startShare: share(-13),
    finalShare: share(-1),
    lateShare: total(4) / Math.max(1, total(1)),
    grandchildren: total(6),
    otherGrandchildren: rare ? null : total(7),
    balance: [g.initial, g.matter(), g.charge, g.light, g.spent, g.energy()],
  };
}
const runs = [];
for (const s of [5181, 5182])
  for (const swap of [0, 1])
    for (const m of ["equal", "open", "close"]) runs.push(contest(s, m, swap));
console.log(
  JSON.stringify({
    source,
    donors: donors.map((a) => [a[0], a[1], a[13], a[2]]),
    runs,
  }),
);
