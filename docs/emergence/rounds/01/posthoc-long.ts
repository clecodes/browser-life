// Added after the panel. Descriptive only. Runs one `evolve` seed for twice
// the panel's length and prints the bone gene's histogram every 52 days, to
// see whether two peaks seen at day 208 are a lasting pair or a replacement
// in progress.
//   deno run --no-lock --allow-read docs/emergence/rounds/01/posthoc-long.ts 101
import { ballast } from "../../../../apps/lab/src/emergence/r01/model.ts";
import { DAY } from "../../../../apps/lab/src/tidepool/water.ts";

const seed = +Deno.args[0];
const g = ballast(seed, { arm: "evolve" });
const out: unknown[] = [];
for (let t = 1; t <= 400_000; t++) {
  g.step();
  if (t % 50_000 === 0) {
    const hist = new Array(17).fill(0);
    let adult = 0;
    for (const b of g.bodies) {
      hist[b.frame]++;
      adult += b.adult;
    }
    out.push({ day: Math.round(t / DAY), n: g.bodies.length, adult: +(adult / g.bodies.length).toFixed(1), hist: hist.slice(2, 13) });
  }
}
console.log(JSON.stringify({ seed, out }));
