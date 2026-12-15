// Round 10, a development-seed look at "kind or state" (the wildcard seat).
// Not a panel.
//   deno run --no-lock --allow-read docs/emergence/rounds/10/clone.ts <seed> [days]
// Runs Veer's world from founders with a mouth of 9 to the day given, takes
// the median inherited number, field by field, of its grown sippers and of
// its grown hunters, and then starts two new tanks on the same seed, each
// from 160 founders of one of those two genomes with mutation off. A tank
// of one genome that shows both ways of living would make "hunter" a stage
// of life and not something inherited.
import { FOUNDER, world, type Body, type Genome } from "../../../../apps/lab/src/emergence/r10/model.ts";
import { way } from "../../../../apps/lab/src/emergence/r10/ways.ts";
import { DAY } from "../../../../apps/lab/src/tidepool/water.ts";

const [seed, days] = [Number(Deno.args[0]), Number(Deno.args[1] ?? 600)];
const KEYS = Object.keys(FOUNDER) as (keyof Genome)[];
const median = (B: Body[]): Genome => {
  const g = { ...FOUNDER };
  for (const k of KEYS) {
    const v = B.map((m) => m[k] as number).sort((a, b) => a - b);
    (g[k] as number) = v[v.length >> 1];
  }
  return g;
};
const run = (founder: Genome, mutate: boolean) => {
  const tank = world(seed, { arm: "inert", bud: false, sink: 0, mutate, founders: [{ genome: founder, count: 160 }] });
  const rows: { day: number; n: number; hunters: number; sippers: number; mixed: number }[] = [];
  for (let day = 1; day <= days; day++) {
    for (let i = 0; i < DAY; i++) tank.step();
    if (day % 50 && day > 10) continue;
    const B = tank.bodies as Body[];
    rows.push({ day, n: B.length, hunters: B.filter((m) => way(m) === 1).length, sippers: B.filter((m) => way(m) === 3).length, mixed: B.filter((m) => way(m) === 4).length });
  }
  return { tank, rows };
};
const source = run({ ...FOUNDER, mouth: 9 }, true);
const B = source.tank.bodies as Body[];
const sipper = median(B.filter((m) => way(m) === 3)),
  hunter = median(B.filter((m) => way(m) === 1));
console.log(JSON.stringify({ seed, days, sipper, hunter, source: source.rows.at(-1), cloneS: run(sipper, false).rows, cloneH: run(hunter, false).rows }));
