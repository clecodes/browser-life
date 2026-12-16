// Is r06 `inert` round 4's `veer`, body for body?
import { DAY } from "../../../../../apps/lab/src/tidepool/water.ts";
import { world as w4 } from "../../../../../apps/lab/src/emergence/r04/model.ts";
import { world as w6 } from "../../../../../apps/lab/src/emergence/r06/model.ts";
const seed = +Deno.args[0], days = +Deno.args[1];
const a = w4(seed, { arm: "veer" }), b = w6(seed, { arm: "inert" });
const sig = (t: any) => t.bodies.map((m: any) => [m.id, m.x, m.y, m.z, m.oil, m.adult, m.pace, m.mouth, m.food, m.small, m.large, m.up, m.roam, m.rest].join(",")).join(";") + "|" + t.motes.map((p: any) => [p.id, p.kind, p.x, p.y, p.z].join(",")).join(";") + "|" + t.sediment + "," + t.growth + "," + t.burns;
for (let d = 1; d <= days; d++) {
  for (let i = 0; i < DAY; i++) { a.step(); b.step(); }
  b.check();
  if (sig(a) !== sig(b)) { console.log("DIFFER at day", d); Deno.exit(1); }
}
console.log("same through day", days, "bodies", a.bodies.length, b.bodies.length, "births", a.births, b.births);
