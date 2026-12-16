// Added after the panel, prompted by the visual review. Descriptive only:
// nothing here was a criterion. For one `evolve` seed, the bone gene among
// the living at day 208, and where and what each bone value lives on.
//   deno run --no-lock --allow-read docs/emergence/rounds/01/posthoc.ts 101
import { ballast } from "../../../../apps/lab/src/emergence/r01/model.ts";
import { H } from "../../../../apps/lab/src/tidepool/water.ts";
import { TICKS } from "./run.ts";

const seed = +Deno.args[0];
const g = ballast(seed, { arm: "evolve" });
for (let t = 0; t < TICKS; t++) g.step();
const rows = Array.from({ length: 17 }, () => ({ n: 0, y: 0, ate: [0, 0, 0, 0], adult: 0 }));
for (const b of g.bodies) {
  const r = rows[b.frame];
  r.n++;
  r.y += b.y / H;
  r.adult += b.adult;
  for (let i = 0; i < 4; i++) r.ate[i] += b.ate[i];
}
const hist = rows.map((r) => r.n);
// Two peaks count as separate when the lowest bin between them holds less
// than half of the smaller peak.
let valley = false;
for (let a = 0; a < 17; a++)
  for (let b = a + 2; b < 17; b++) {
    const low = Math.min(...hist.slice(a + 1, b));
    if (Math.min(hist[a], hist[b]) >= 8 && low * 2 < Math.min(hist[a], hist[b])) valley = true;
  }
// Correlation between the bone gene and height among the living.
const n = g.bodies.length;
const mx = g.bodies.reduce((s, b) => s + b.frame, 0) / n,
  my = g.bodies.reduce((s, b) => s + b.y, 0) / n;
let sxy = 0,
  sxx = 0,
  syy = 0;
for (const b of g.bodies) {
  sxy += (b.frame - mx) * (b.y - my);
  sxx += (b.frame - mx) ** 2;
  syy += (b.y - my) ** 2;
}
console.log(
  JSON.stringify({
    seed,
    n,
    hist,
    valley,
    r: +(sxy / Math.sqrt(sxx * syy || 1)).toFixed(3),
    by: rows
      .map((r, frame) => ({ frame, ...r }))
      .filter((r) => r.n >= 5)
      .map((r) => {
        const sum = r.ate.reduce((a, b) => a + b, 0) || 1;
        return { frame: r.frame, n: r.n, height: +(r.y / r.n).toFixed(2), adult: +(r.adult / r.n).toFixed(0), ate: r.ate.map((v) => +(v / sum).toFixed(2)) };
      }),
  }),
);
