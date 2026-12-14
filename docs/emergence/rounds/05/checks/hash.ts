// The tank's hash after some days with nothing drawing it, to set beside the
// same tank drawn in the browser (watch-cling.mjs hash).
//   deno run -A --no-lock docs/emergence/rounds/05/checks/hash.ts <arm> <seed> <days>
import { DAY } from "../../../../../apps/lab/src/tidepool/water.ts";
import { world, type Arm } from "../../../../../apps/lab/src/emergence/r05/model.ts";

const [arm, seed, days] = Deno.args;
const tank = world(+seed, { arm: arm as Arm });
// The page has drawn a few seconds of ticks before it skips, so match its clock.
const until = Number(Deno.args[3]) || +days * DAY;
while (tank.t < until) tank.step();
console.log(JSON.stringify({ t: tank.t, hash: tank.hash() }));
