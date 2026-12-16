// Gate 3: can a planted line of holders live at all? Mutation off. Half the
// founders carry `hold` and the mouth share named; half are ordinary.
//   deno run -A --no-lock docs/emergence/rounds/05/checks/planted.ts <arm> <seed> <hold> <mouth> [days]
// Prints one line of JSON: the two lines' numbers at days 10, 25 and 50, what
// each has kept by source, and what became of holds.
import { DAY } from "../../../../../apps/lab/src/tidepool/water.ts";
import { FOUNDER, feeding, world, type Arm, type Body } from "../../../../../apps/lab/src/emergence/r05/model.ts";

const [arm, seed, hold, mouth, days = "50"] = Deno.args;
let holds = 0,
  ended = 0,
  ticks = 0,
  nips = 0,
  onLarge = 0,
  drained = 0,
  let_go = 0;
const tank = world(+seed, {
  arm: arm as Arm,
  mutate: false,
  founders: [
    { genome: { ...FOUNDER, hold: +hold, mouth: +mouth }, count: 80 },
    { genome: FOUNDER, count: 80 },
  ],
  probe: {
    hold(_b, on) {
      holds++;
      if ("oil" in on && feeding(on as Body) > 32) onLarge++;
    },
    release(b, why) {
      ended++;
      ticks += tank.t - b.since;
      nips += b.nips;
      if (why === "let go") let_go++;
    },
    death: (_b, cause) => void (drained += +(cause === "drained")),
  },
});
const at: Record<string, unknown> = {};
for (let day = 1; day <= +days; day++) {
  for (let i = 0; i < DAY; i++) tank.step();
  tank.check();
  if (![10, 25, 50, 100, 200].includes(day) && day !== +days) continue;
  const line = (planted: boolean) => {
    const list = tank.bodies.filter((m) => (m.hold > 0) === planted);
    const kept = [0, 0, 0, 0];
    let biters = 0,
      classed = 0;
    for (const m of list) {
      const sum = m.kept[0] + m.kept[1] + m.kept[2] + m.kept[3];
      m.kept.forEach((v, i) => (kept[i] += v));
      if (sum < 8) continue;
      classed++;
      if (m.kept[2] * 2 >= sum) biters++;
    }
    return { n: list.length, holding: list.filter((m) => m.grip).length, kept, classed, biters };
  };
  at[day] = { planted: line(true), plain: line(false), large: tank.bodies.filter((m) => feeding(m) > 32).length };
}
console.log(JSON.stringify({ arm, seed: +seed, hold: +hold, mouth: +mouth, holds, ended, meanTicks: ended ? Math.round(ticks / ended) : 0, nips, let_go, onLarge, drained, at }));
