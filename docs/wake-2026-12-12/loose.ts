import { advance } from "../../apps/lab/src/wake/watch.ts";
import {
  make,
  same,
  findLoose,
  follows,
  to,
  intervene,
  type Setup,
} from "../../apps/lab/src/wake/measure.ts";
import { edges } from "../../apps/lab/src/wake/water.ts";
for (let seed = 201; seed <= 232; seed++) {
  const setup: Setup = { source: "sea", seed, policy: "flow", phase: 0 };
  const base = to(make(setup), 2400);
  const { verified } = findLoose(base.records, true);
  for (const [a, b, c] of verified) {
    const prior = to(make(setup), b.tick - 1);
    const checks = [];
    for (const mode of ["untouched", "muted", "dispersed"] as const) {
      const w = structuredClone(prior);
      const release = intervene(w, b, mode);
      if (!release.some((r) => r.complete && same(r.edges, b.edges)))
        throw Error("Middle assembly changed");
      to(w, c.tick - 1);
      const present = c.edges.every(
        (e) =>
          w.sea.voltage[e] &&
          edges[e].near.every((j) => !w.sea.voltage[j] || c.edges.includes(j)),
      );
      const fired = advance(w).some(
        (r) => r.complete && same(r.edges, c.edges),
      );
      to(w, Math.min(2400, b.tick + 210));
      const nearby = w.records.some((r) => follows(b, r, true));
      if (mode === "untouched" && !(present && fired && nearby))
        throw Error("Missing baseline");
      checks.push({ mode, present, fired, nearby });
    }
    console.log(JSON.stringify({ seed, ids: [a.id, b.id, c.id], checks }));
  }
}
