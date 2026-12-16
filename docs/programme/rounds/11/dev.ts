import { relay } from "../../../../apps/lab/src/programme/rounds/11.ts";
const g = relay(
  Number(Deno.args[0]),
  Deno.args[1] ?? "intact",
  Deno.args[2] === undefined ? undefined : Number(Deno.args[2]),
);
for (let i = 0; i < g.end; i++) g.step();
g.check();
console.log(
  JSON.stringify({
    seed: Number(Deno.args[0]),
    ...g.extras!(),
    sites: g.targets.filter((j) => j.spans.length).map(
      (j) => [j.site, j.left.born, j.right.born, j.spans],
    ),
  }),
);
