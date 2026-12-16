// Development runs on seeds 1 to 4. Prints weekly censuses; scores nothing.
//   deno run --no-lock -A docs/emergence/rounds/02/dev.ts <arm> <seed> <days> [every]
import { lime, quota, type Arm } from "../../../../apps/lab/src/emergence/r02/model.ts";
import { DAY, H } from "../../../../apps/lab/src/tidepool/water.ts";

const [arm = "lime-3", seed = "1", days = "50", every = "10"] = Deno.args;
const tank = lime(+seed, { arm: arm as Arm });
const start = performance.now();
const f = (n: number, d = 1) => (Number.isFinite(n) ? n.toFixed(d) : "-");
console.log("day bodies light heavy adult frameH(0..8+) hL hH boneShare waiting short gritUp sed plants");
for (let day = 1; day <= +days; day++) {
  for (let i = 0; i < DAY; i++) tank.step();
  tank.check();
  if (day % +every && day !== +days) continue;
  const b = tank.bodies;
  const light = b.filter((m) => m.frame === 0),
    heavy = b.filter((m) => m.frame > 0);
  const hist = new Array(9).fill(0);
  for (const m of b) hist[Math.min(8, m.frame)]++;
  const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
  const bone = b.reduce((s, m) => s + m.bone, 0);
  const total = tank.lime();
  console.log(
    [
      day,
      b.length,
      light.length,
      heavy.length,
      f(mean(b.map((m) => m.adult))),
      hist.join("/"),
      f(mean(light.map((m) => m.y)) / H, 2),
      f(mean(heavy.map((m) => m.y)) / H, 2),
      f(bone / total, 2),
      b.filter((m) => m.oil >= m.adult).length,
      heavy.filter((m) => 2 * m.bone < quota(m)).length,
      tank.grit.filter((p) => p.y > 0).length + "/" + tank.grit.length,
      tank.sediment,
      tank.sites.reduce((s, p) => s + p.mass, 0),
    ].join(" "),
  );
}
console.log("ticks/s", Math.round((+days * DAY * 1000) / (performance.now() - start)), "hash", tank.hash());
