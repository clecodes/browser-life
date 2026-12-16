// Replay selected natural handoffs. No founder or child is planted.
import { Tank } from "../../apps/lab/src/haven/tank.ts";
import { copy, intervene } from "../../apps/lab/src/haven/fork.ts";
import { findLoose, follows, same } from "../../apps/lab/src/wake/measure.ts";
import { audit } from "../../apps/lab/src/wake/audit.ts";

for (let seed = Number(Deno.args[0]); seed <= Number(Deno.args[1]); seed++) {
  const create = () => new Tank({ seed, founders: "loose", effect: "all" });
  const { verified } = findLoose(create().run(7200).w.records, true);
  const baseline = create();
  const pairs = verified
    .flatMap(([a, b, c]) => [
      [a, b],
      [b, c],
    ])
    .sort(([a], [b]) => a.tick - b.tick);
  const seen = new Set<string>(),
    cases = [];
  for (const [a, b] of pairs) {
    if (seen.has(a.id + "-" + b.id)) continue;
    seen.add(a.id + "-" + b.id);
    baseline.run(a.tick);
    const test = copy(baseline);
    const removed = intervene(test, a);
    test.run(a.tick + 210);
    audit(test.w.sea);
    const eligible = test.w.records.filter(
      (e) => e.parent === a.id && follows(a, e, true),
    );
    cases.push({
      links: a.edges.length,
      sites: a.junctions,
      start: a.last,
      a: a.tick,
      b: b.tick,
      removed,
      same: eligible.find((e) => same(e.edges, b.edges))?.tick ?? 0,
      total: eligible.length,
    });
  }
  console.log(
    JSON.stringify({
      seed,
      chains: verified.map((c) => c.map((e) => e.tick)),
      cases,
    }),
  );
}
