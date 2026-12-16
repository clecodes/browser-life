import { deepStrictEqual } from "node:assert/strict";
import {
  firstDecision,
  measure,
  Study,
} from "../../apps/lab/src/undertow/study.ts";
const [lo, hi] = Deno.args.map(Number);
if (!lo || !hi || hi < lo) throw Error("interrupt.ts firstSeed lastSeed");
function state(u: Study) {
  const t = u.tide;
  return [
    t.s,
    t.until,
    t.rate,
    t.depth,
    t.bit,
    t.variantId,
    t.landed,
    t.actions,
    t.votes,
    u.tank.w.bonds,
  ];
}
for (let seed = lo; seed <= hi; seed++) {
  const u = new Study({ seed }).run(), inherit = measure(u);
  const target = firstDecision(u);
  let changed = inherit;
  if (target) {
    const { tick, port, donor } = target;
    const misread = { tick, port, edge: donor.edge };
    const v = new Study({ seed, misread }).run(tick - 1);
    deepStrictEqual(state(v), state(new Study({ seed }).run(tick - 1)));
    // A newly consenting partner can make another vote pivotal too.
    // Check the original donor even when it is no longer first in the list.
    const bid = v.run(tick).tide.votes.find((b) =>
      b.tick === tick && b.port === port && b.donor.edge === donor.edge
    );
    if (
      !bid || bid.port !== port || bid.tick !== tick ||
      bid.donor.edge !== donor.edge || bid.donor.choice === donor.choice
    ) {
      throw Error("Did not flip the target bid");
    }
    const paid = (a: Study) =>
      a.tide.actions.some((b) =>
        b.kind === "join" && b.tick === tick && b.edge === port
      );
    if (+paid(u) !== donor.choice || +paid(v) !== bid.donor.choice) {
      throw Error("Unexpected payment");
    }
    changed = measure(v.run());
  }
  console.log(
    JSON.stringify({
      seed,
      target: target ?? null,
      arms: { inherit, changed },
    }),
  );
}
