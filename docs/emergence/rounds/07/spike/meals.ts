// Round 7, before any rule is written: what is there to swallow, and how big
// are the meals, in the two base worlds as they stand (round 6's code)?
//   deno run --no-lock --allow-read docs/emergence/rounds/07/spike/meals.ts inert 1 300
// Development seeds only.
import { feeding, width, world, type Arm, type Body, type Probe } from "../../../../../apps/lab/src/emergence/r06/model.ts";
import { DAY } from "../../../../../apps/lab/src/tidepool/water.ts";

const [arm, seedArg, daysArg] = Deno.args;
const seed = Number(seedArg), days = Number(daysArg);
const band = (m: Body) => { const f = feeding(m); return f < 16 ? 0 : f <= 32 ? 1 : 2; };
// Meals of the last hundred days: [band][kind] count and units; sizes of bodies swallowed.
const meals = [0, 1, 2].map(() => ({ bloom: [0, 0], scrap: [0, 0], flesh: [0, 0] } as Record<string, number[]>));
const prey: number[] = [], eaterOil: number[] = [];
let on = false;
const probe: Probe = {
  bite(b, kind, _at, amount) {
    if (!on) return;
    const m = meals[band(b)][kind];
    m[0]++; m[1] += amount;
    if (kind === "flesh") { prey.push(amount); eaterOil.push(b.oil); }
  },
};
const tank = world(seed, { arm: arm as Arm, probe });
for (let day = 1; day <= days; day++) {
  if (day === days - 99) on = true;
  for (let i = 0; i < DAY; i++) tank.step();
}
const B = tank.bodies as Body[];
const q = (v: number[], p: number) => (v.length ? [...v].sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor(v.length * p))] : 0);
const five = (v: number[]) => [0.1, 0.25, 0.5, 0.75, 0.9].map((p) => q(v, p));
const out = {
  arm, seed, days,
  bodies: [0, 1, 2].map((k) => B.filter((m) => band(m) === k).length),
  oil: [0, 1, 2].map((k) => five(B.filter((m) => band(m) === k).map((m) => m.oil))),
  adult: [0, 1, 2].map((k) => five(B.filter((m) => band(m) === k).map((m) => m.adult))),
  gape: [0, 1, 2].map((k) => five(B.filter((m) => band(m) === k).map((m) => feeding(m)))),
  meals,
  prey: five(prey), preyWidth: five(prey.map((o) => width(o))), eaterOil: five(eaterOil),
  motes: (() => { const c: Record<string, number> = {}; for (const p of tank.motes) c[p.kind] = (c[p.kind] ?? 0) + 1; return c; })(),
};
console.log(JSON.stringify(out));
