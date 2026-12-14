// With `bud` off, round 7's file must be round 6's, body for body and
// particle for particle. Development seed, both worlds, 12 days.
//   deno run --no-lock --allow-read docs/emergence/rounds/07/spike/same.ts
import { world as old } from "../../../../../apps/lab/src/emergence/r06/model.ts";
import { world as now } from "../../../../../apps/lab/src/emergence/r07/model.ts";
import { DAY } from "../../../../../apps/lab/src/tidepool/water.ts";
for (const arm of ["bask", "inert"] as const) {
  const a = old(1, { arm }), b = now(1, { arm });
  for (let i = 0; i < 12 * DAY; i++) (a.step(), b.step());
  const strip = (m: Record<string, unknown>) => { const { share: _s, mock: _m, had: _h, even: _e, own: _o, peak: _p, kids: _k, ...rest } = m; return JSON.stringify(rest); };
  const same = a.bodies.length === b.bodies.length && a.bodies.every((m, i) => strip(m as never) === strip(b.bodies[i] as never)) &&
    JSON.stringify(a.motes) === JSON.stringify(b.motes);
  console.log(arm, "bodies", a.bodies.length, b.bodies.length, "births", a.births, b.births, same ? "same" : "DIFFERENT");
}
