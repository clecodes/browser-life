// Gate 2 of the plan: matter and energy exact on every tick of a 20-day run
// in every arm, and an unsalted fork and a replay that reproduce the hash.
//   deno run --no-lock --allow-read docs/emergence/rounds/04/checks/gates.ts [seed]
// Prints one line an arm and throws on the first failure.
import { ARMS, world } from "../../../../../apps/lab/src/emergence/r04/model.ts";
import { DAY } from "../../../../../apps/lab/src/tidepool/water.ts";

const seed = +(Deno.args[0] ?? 3);
const TICKS = 20 * DAY,
  HALF = TICKS / 2;
for (const arm of ARMS) {
  const tank = world(seed, { arm });
  const total = tank.matter();
  let copy = tank.fork();
  for (let i = 0; i < TICKS; i++) {
    if (i === HALF) copy = tank.fork();
    tank.step();
    tank.check(); // throws where either ledger is off
    if (tank.matter() !== total) throw Error(arm + ": matter changed at tick " + tank.t);
  }
  for (let i = HALF; i < TICKS; i++) copy.step();
  if (copy.hash() !== tank.hash()) throw Error(arm + ": the unsalted fork at day 10 did not reproduce the hash");
  const again = world(seed, { arm });
  for (let i = 0; i < TICKS; i++) again.step();
  if (again.hash() !== tank.hash()) throw Error(arm + ": the replay did not reproduce the hash");
  console.log(JSON.stringify({ arm, seed, ticks: TICKS, bodies: tank.bodies.length, matter: total, hash: tank.hash(), ledgers: "exact on every tick", fork: "equal", replay: "equal" }));
}
