// Round 7 spike: does a tank live when the split at division is inherited,
// how many bodies does it hold, and how fast does it step? Development seeds.
//   deno run --no-lock --allow-read docs/emergence/rounds/07/spike/try.ts bask 1 300 bud|even [founders' share] [founders' mouth]
import { FOUNDER, feeding, world, type Arm, type Body, type Probe } from "../../../../../apps/lab/src/emergence/r07/model.ts";
import { DAY } from "../../../../../apps/lab/src/tidepool/water.ts";

const [arm, seedArg, daysArg, budArg, shareArg, mouthArg] = Deno.args;
const seed = Number(seedArg), days = Number(daysArg), bud = budArg === "bud";
const band = (m: { adult: number; mouth: number }) => { const f = feeding(m as Body); return f < 16 ? 0 : f <= 32 ? 1 : 2; };
// Units kept from bodies today, by the eater's band and the size of the body swallowed (1, 2-3, 4-7, 8-15, 16+).
const size = (o: number) => (o < 2 ? 0 : o < 4 ? 1 : o < 8 ? 2 : o < 16 ? 3 : 4);
let newborn = [0, 0, 0, 0, 0];
let prey = [0, 1, 2].map(() => [0, 0, 0, 0, 0]);
let kept = [0, 1, 2].map(() => [0, 0, 0, 0]);
let starved = [0, 0, 0, 0, 0], eaten = [0, 0, 0, 0, 0], births = 0;
const probe: Probe = {
  bite(b, kind, _at, amount) { if (kind === "flesh") { prey[band(b)][size(amount)] += amount; eaten[size(amount)]++; } },
  fed(b, k, units) { kept[band(b)][k] += units; },
  birth(_p, c) { births++; newborn[size(c.oil)]++; },
  death(b, cause) { if (cause !== "eaten") starved[size(b.oil)]++; },
};
const tank = world(seed, { arm: arm as Arm, bud, probe, founders: [{ genome: { ...FOUNDER, share: Number(shareArg ?? 8), mouth: Number(mouthArg ?? FOUNDER.mouth) }, count: 160 }] });
const mid = (v: number[]) => (v.length ? [...v].sort((a, b) => a - b)[v.length >> 1] : 0);
let t0 = performance.now();
for (let day = 1; day <= days; day++) {
  for (let i = 0; i < DAY; i++) tank.step();
  if (day % 20 && day !== days) continue;
  tank.check();
  const B = tank.bodies as Body[];
  const share = new Array(8).fill(0);
  for (const m of B) share[m.share - 1]++;
  const by = [0, 1, 2].map((k) => B.filter((m) => band(m) === k));
  console.log(JSON.stringify({
    day, n: B.length, bands: by.map((v) => v.length), share,
    adult: by.map((v) => mid(v.map((m) => m.adult))), mouth: by.map((v) => mid(v.map((m) => m.mouth))),
    oil: by.map((v) => v.reduce((a, m) => a + m.oil, 0)), small: B.filter((m) => m.oil < 4).length,
    prey, kept, starved, eaten, births, newborn, grown: B.filter((m) => m.kids > 0).length, up: mid(B.map((m) => m.up)),
    tps: Math.round((20 * DAY * 1000) / (performance.now() - t0)),
  }));
  prey = [0, 1, 2].map(() => [0, 0, 0, 0, 0]); kept = [0, 1, 2].map(() => [0, 0, 0, 0]);
  starved = [0, 0, 0, 0, 0]; eaten = [0, 0, 0, 0, 0]; newborn = [0, 0, 0, 0, 0]; births = 0; t0 = performance.now();
}
