// The runner's count of first holds, checked against a count made another
// way: here each body is looked up once the tank has stopped (did it ever
// hold a body, and was its class ever set), where the runner counts on the
// day of whichever of the two came second.
//   deno run -A --no-lock docs/emergence/rounds/05/checks/first.ts <arm> <seed> <hold> <mouth> <days>
import { DAY } from "../../../../../apps/lab/src/tidepool/water.ts";
import { FOUNDER, world, type Arm } from "../../../../../apps/lab/src/emergence/r05/model.ts";
import { classify } from "../run.ts";

const [arm, seed, hold, mouth, days] = Deno.args;
const cls = new Map<number, number>();
const held = new Set<number>();
const tank = world(+seed, {
  arm: arm as Arm,
  mutate: false,
  founders: [
    { genome: { ...FOUNDER, hold: +hold, mouth: +mouth }, count: 80 },
    { genome: FOUNDER, count: 80 },
  ],
  probe: {
    hold: (b, on) => void ("oil" in on && held.add(b.id)),
    birth: (parent) => void (cls.has(parent.id) || cls.set(parent.id, classify(parent.kept))),
    death: (b) => void (cls.has(b.id) || cls.set(b.id, classify(b.kept))),
  },
});
while (tank.t < +days * DAY && tank.bodies.length) tank.step();
const mine = [0, 0, 0, 0];
for (const id of held) if (cls.has(id)) mine[cls.get(id)!]++;

const run = new URL("../run.ts", import.meta.url).pathname;
const p = await new Deno.Command("deno", { args: ["run", "--no-lock", "--allow-read", run, "planted", arm, seed, hold, mouth, days], stdout: "piped" }).output();
const row = JSON.parse(new TextDecoder().decode(p.stdout));
const theirs = [0, 0, 0, 0];
for (const f of row.daily.first) for (let c = 0; c < 4; c++) theirs[c] += f[c * 3];
const ok = mine.join() === theirs.join() && row.hash === tank.hash();
console.log(JSON.stringify({ arm, seed: +seed, days: +days, firstHoldsByClass: { counted: mine, runner: theirs }, sameTank: row.hash === tank.hash(), ok }));
if (!ok) Deno.exit(1);
