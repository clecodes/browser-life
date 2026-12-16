// Round 10, observation on development seeds only. Nothing here is a panel.
//   deno run --no-lock --allow-read docs/emergence/rounds/10/observe.ts <founder mouth> <seed> [days] [days between censuses] [still]
// Runs Veer's world (plants, no light, a lift of 16 for all) from 160
// founders with the mouth given; with `still` as the fifth word mutation is
// off from the first tick. Prints the first day on which a body swallowed a
// body that was not its own young, the first day with a body whose own
// genome can swallow its own kind, the first day with ten grown hunters, and
// a census: bodies, grown bodies by way of living, bodies with each mouth,
// median adult size, the mouths and adult sizes of hunters and of sippers,
// and where the oil kept since the last census came from.
import { FOUNDER, world, type Body, type Genome, type Probe } from "../../../../apps/lab/src/emergence/r10/model.ts";
import { eatsKin } from "../../../../apps/lab/src/emergence/r10/ways.ts";
import { DAY } from "../../../../apps/lab/src/tidepool/water.ts";

const [mouth, seed, days, every] = [Number(Deno.args[0]), Number(Deno.args[1]), Number(Deno.args[2] ?? 600), Number(Deno.args[3] ?? 50)];
const still = Deno.args[4] === "still";
const kept = (m: Body) => m.life[0] + m.life[1] + m.life[2] + m.life[3] - m.own;
// 1 a hunter, 3 a sipper, 4 mixed, 0 not grown or under 8 units kept.
const way = (m: Body) => {
  const all = kept(m);
  if (!m.kids || all < 8) return 0;
  if (5 * (m.life[3] - m.own) >= all) return 1;
  if (5 * (m.life[0] + m.life[1]) > 4 * all) return 3;
  return 4;
};
// Can two bodies of this one genome, at any two sizes between starving and
// dividing, be eater and eaten?
// (When the looks in spike/ were made this counted a body at its dividing
// size as a feeder, which it is not. It now reads the page's own function.)
const kin = (g: Genome) => eatsKin(g);
const mid = (v: number[]) => {
  if (!v.length) return -1;
  const s = [...v].sort((a, b) => a - b);
  return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const fed = [0, 0, 0, 0];
let swallowed = 0;
const probe: Probe = {
  fed: (_b, food, units) => void (fed[food] += units),
  bite: (b, _kind, _at, _amount, victim) => void (victim && victim.parent !== b.id && swallowed++),
};
const tank = world(seed, { arm: "inert", bud: false, sink: 0, mutate: !still, founders: [{ genome: { ...FOUNDER, mouth }, count: 160 }], probe });
const rows: unknown[] = [];
const first = { swallow: -1, kin: -1, hunters: -1 };
for (let day = 1; day <= days; day++) {
  for (let i = 0; i < DAY; i++) tank.step();
  tank.check();
  const B = tank.bodies as Body[];
  if (first.swallow < 0 && swallowed) first.swallow = day;
  if (first.kin < 0 && B.some(kin)) first.kin = day;
  if (first.hunters < 0 && B.filter((m) => way(m) === 1).length >= 10) first.hunters = day;
  if (day % every) continue;
  const all = fed[0] + fed[1] + fed[2] + fed[3] || 1;
  const hunters = B.filter((m) => way(m) === 1),
    sippers = B.filter((m) => way(m) === 3);
  rows.push({
    day,
    n: B.length,
    ways: [hunters.length, sippers.length, B.filter((m) => way(m) === 4).length],
    kin: B.filter(kin).length,
    mouths: [7, 8, 9, 10, 11, 12].map((k) => B.filter((m) => (k === 7 ? m.mouth <= 7 : m.mouth === k)).length),
    adult: mid(B.map((m) => m.adult)),
    hunters: [mid(hunters.map((m) => m.mouth)), mid(hunters.map((m) => m.adult))],
    sippers: [mid(sippers.map((m) => m.mouth)), mid(sippers.map((m) => m.adult))],
    from: fed.map((v) => Math.round((100 * v) / all)),
    swallowed,
  });
  fed.fill(0);
  swallowed = 0;
}
console.log(JSON.stringify({ mouth, seed, still, first, empty: tank.bodies.length === 0, rows }));
