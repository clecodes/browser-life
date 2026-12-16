// Gate 2: the ledgers are exact on every tick with holds forming, a second
// run gives the same hash, and an unsalted fork taken mid-run ends where its
// parent does. Founders are given a hold of 4 so that holds form from the
// first day; inheritance is left on.
//   deno run -A --no-lock docs/emergence/rounds/05/checks/ledger.ts <arm> <seed> [days]
import { DAY } from "../../../../../apps/lab/src/tidepool/water.ts";
import { FOUNDER, world, type Arm } from "../../../../../apps/lab/src/emergence/r05/model.ts";

const [arm, seed, days = "20"] = Deno.args;
const make = (count: { holds: number; bites: number }) =>
  world(+seed, {
    arm: arm as Arm,
    founders: [{ genome: { ...FOUNDER, hold: 4 }, count: 160 }],
    probe: { hold: () => void count.holds++, bite: (_b, kind) => void (count.bites += +(kind === "bite")) },
  });
const a = { holds: 0, bites: 0 },
  b = { holds: 0, bites: 0 };
const tank = make(a),
  again = make(b);
const half = (+days * DAY) >> 1;
let fork: ReturnType<typeof tank.fork> | undefined;
let open = 0;
for (let i = 0; i < +days * DAY; i++) {
  if (i === half) {
    fork = tank.fork();
    open = tank.bodies.filter((m) => m.grip).length;
  }
  tank.step();
  tank.check(); // throws if matter or energy is off by one unit
  fork?.step();
}
for (let i = 0; i < +days * DAY; i++) again.step();
fork!.check();
const ok = tank.hash() === again.hash() && tank.hash() === fork!.hash();
console.log(JSON.stringify({ arm, seed: +seed, days: +days, ticks: tank.t, holds: a.holds, bites: a.bites, holdsOpenAtFork: open, bodies: tank.bodies.length, hash: tank.hash(), replay: again.hash(), fork: fork!.hash(), ok }));
if (!ok) Deno.exit(1);
