// Round 9, observation on development seeds only. Nothing here is a panel.
//   deno run --no-lock --allow-read docs/emergence/rounds/09/observe.ts <arm> <founder mouth> <seed> [days] [days between censuses] [sink <still width in particles>]
// Runs one tank (no stop on mutation, even split; with `sink` as the sixth
// word, lift that falls with size; without it the model is round 8's) and
// prints a census every 100 days (or as asked): bodies, bodies wide by inheritance, grown
// bodies by diet, median mouth and adult size, the share of bodies in the
// top tenth of the water and below the middle, and where the oil kept over
// those 100 days came from.
import { FOUNDER, feeding, world, type Arm, type Body, type Genome, type Probe } from "../../../../apps/lab/src/emergence/r09/model.ts";
import { DAY, H } from "../../../../apps/lab/src/tidepool/water.ts";

const [arm, mouth, seed, days, every] = [Deno.args[0] as Arm, Number(Deno.args[1]), Number(Deno.args[2]), Number(Deno.args[3] ?? 400), Number(Deno.args[4] ?? 100)];
const wide = (g: Genome) => feeding(g) > 32;
const kept = (m: Body) => m.life[0] + m.life[1] + m.life[2] + m.life[3] - m.own;
// A grown body's diet: 1 at least four fifths from light, 2 at least four
// fifths from particles and scraps, 3 at least a fifth from bodies not its
// own young, 0 anything else or fewer than 8 units kept.
const diet = (m: Body) => {
  const all = kept(m);
  if (!m.kids || all < 8) return 0;
  if (5 * (m.life[3] - m.own) >= all) return 3;
  if (5 * m.life[2] > 4 * all) return 1;
  if (5 * (m.life[0] + m.life[1]) > 4 * all) return 2;
  return 0;
};
const mid = (v: number[]) => {
  if (!v.length) return -1;
  const s = [...v].sort((a, b) => a - b);
  return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const fed = [0, 0, 0, 0];
const probe: Probe = { fed: (_b, food, units) => void (fed[food] += units) };
const sink = Deno.args[5] === "sink" ? Number(Deno.args[6] ?? 3) : 0;
const tank = world(seed, { arm, bud: false, sink, founders: [{ genome: { ...FOUNDER, mouth }, count: 160 }], probe });
const rows: unknown[] = [];
let first = -1;
for (let day = 1; day <= days; day++) {
  for (let i = 0; i < DAY; i++) tank.step();
  tank.check();
  const B = tank.bodies as Body[];
  if (first < 0 && B.filter((m) => diet(m) === 3 && wide(m)).length >= 10) first = day;
  if (day % every) continue;
  const all = fed[0] + fed[1] + fed[2] + fed[3] || 1;
  rows.push({
    day,
    n: B.length,
    wide: B.filter(wide).length,
    diets: [1, 2, 3].map((k) => B.filter((m) => diet(m) === k).length),
    wideEaters: B.filter((m) => diet(m) === 3 && wide(m)).length,
    mouth: mid(B.map((m) => m.mouth)),
    mouths: [B.filter((m) => m.mouth <= 4).length, B.filter((m) => m.mouth > 4 && m.mouth <= 8).length, B.filter((m) => m.mouth > 8).length],
    adult: mid(B.map((m) => m.adult)),
    top: B.filter((m) => 10 * m.y >= 9 * H).length,
    low: B.filter((m) => 2 * m.y < H).length,
    thirds: [B.filter((m) => 3 * m.y >= 2 * H).length, B.filter((m) => 3 * m.y >= H && 3 * m.y < 2 * H).length, B.filter((m) => 3 * m.y < H).length],
    oils: [mid(B.filter((m) => 3 * m.y >= 2 * H).map((m) => m.oil)), mid(B.filter((m) => 3 * m.y < H).map((m) => m.oil))],
    heights: [1, 2, 3].map((k) => Math.round((100 * mid(B.filter((m) => diet(m) === k).map((m) => m.y))) / H)),
    from: fed.map((v) => Math.round((100 * v) / all)),
    oil: B.reduce((a, m) => a + m.oil, 0),
  });
  fed.fill(0);
}
console.log(JSON.stringify({ arm, mouth, seed, sink, first, rows }));
