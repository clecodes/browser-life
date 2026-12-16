import { rhythm } from "../../../../apps/lab/src/programme/rounds/12.ts";
import { arms } from "../../../../apps/lab/src/programme/rhythm-types.ts";
const seed = Number(Deno.args[0]);
for (const arm of Deno.args.length > 1 ? Deno.args.slice(1) : arms) {
  const g = rhythm(seed, arm, 48);
  for (let i = 0; i < g.end; i++) g.step();
  g.check();
  const release = g.history.filter((x) => x.depth > 1);
  console.log(JSON.stringify({ seed, arm, ...g.extras(), release }));
}
