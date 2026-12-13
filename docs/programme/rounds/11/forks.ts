// deno run --no-lock forks.ts [first last] > isolated.jsonl
// Optional site argument for the development replay.
import {
  outcomes,
  relay,
  spec,
} from "../../../../apps/lab/src/programme/rounds/11.ts";
const start = Number(Deno.args[0] ?? spec.first),
  end = Number(Deno.args[1] ?? (spec.first + spec.n - 1)),
  only = Number(Deno.args[2] ?? -1);
for (let seed = start; seed <= end; seed++) {
  const scores: Record<string, ReturnType<typeof outcomes>> = {};
  let stamp: number | undefined, site: number | undefined;
  for (const arm of spec.arms.slice(0, 7)) {
    const g = relay(seed, arm, only);
    for (let i = 0; i < g.end; i++) g.step();
    g.check();
    const j = only === -1
      ? g.targets[0]
      : g.targets.find((o) => o.site === only);
    const hash = g.extras!().forkHash;
    stamp ??= hash;
    site ??= j?.site ?? -1;
    if (hash !== stamp || site !== (j?.site ?? -1) || (only !== -1 && !j)) {
      throw Error("Mismatched target");
    }
    scores[arm] = outcomes(j ? [j] : []);
  }
  console.log(JSON.stringify({ seed, site, forkHash: stamp, scores }));
}
