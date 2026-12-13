// Post hoc mechanism check on the three lost handoffs and the 16-link delay.
// Both fields receive exactly the same new emissions in each fork. Only
// the chosen channels read the field without the original deposits.
import { Tank } from "../../apps/lab/src/haven/tank.ts";
import { copy, intervene } from "../../apps/lab/src/haven/fork.ts";
import { findLoose, follows, same } from "../../apps/lab/src/wake/measure.ts";
import { audit } from "../../apps/lab/src/wake/audit.ts";

for (const [seed, tick] of [
  [902, 3261],
  [903, 4162],
  [904, 6143],
  [922, 1048],
]) {
  const start = new Tank({ seed, founders: "loose", effect: "all" }).run(tick);
  const truth = copy(start).run(tick + 450);
  const [a, b] = findLoose(truth.w.records, true)
    .verified.flatMap(([a, b, c]) => [
      [a, b],
      [b, c],
    ])
    .find(([e]) => e.tick === tick)!;
  const hits = [];
  for (let mask = 0; mask < 16; mask++) {
    const t = copy(start);
    intervene(t, a, false, mask);
    t.run(tick + 210);
    audit(t.w.sea);
    hits.push(
      t.w.records.find(
        (e) =>
          e.parent === a.id && follows(a, e, true) && same(e.edges, b.edges),
      )?.tick ?? 0,
    );
  }
  if (hits[0] !== b.tick) throw Error("Replay disagreement");
  console.log(JSON.stringify({ seed, tick, hits }));
}
