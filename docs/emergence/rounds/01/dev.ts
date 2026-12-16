// Development only: is the tank alive, and how fast does it run?
// deno run --no-lock docs/emergence/rounds/01/dev.ts [seed] [arm] [ticks] [every]
import { ballast, FOODS, type Arm } from "../../../../apps/lab/src/emergence/r01/model.ts";
import { H } from "../../../../apps/lab/src/tidepool/water.ts";

const [seed = "1", arm = "evolve", ticks = "40000", every = "5000"] = Deno.args;
const meals = [0, 0, 0, 0];
const g = ballast(+seed, {
  arm: arm as Arm,
  probe: { bite: (_b, kind, _at, amount) => (meals[FOODS.indexOf(kind)] += amount) },
});
const start = performance.now();
const mean = (f: (i: number) => number, n: number) => {
  let s = 0;
  for (let i = 0; i < n; i++) s += f(i);
  return n ? +(s / n).toFixed(2) : 0;
};
const hist = (f: (i: number) => number, n: number, bins: number) => {
  const h = new Array(bins).fill(0);
  for (let i = 0; i < n; i++) h[f(i)]++;
  return h.join(" ");
};
for (let t = 1; t <= +ticks; t++) {
  g.step();
  if (t % 500 === 0) g.check();
  if (t % +every) continue;
  const b = g.bodies,
    n = b.length;
  console.log(
    JSON.stringify({
      t,
      n,
      mass: mean((i) => b[i].oil + b[i].bone, n),
      bone: mean((i) => b[i].bone, n),
      frame: mean((i) => b[i].frame, n),
      adult: mean((i) => b[i].adult, n),
      pace: mean((i) => b[i].pace, n),
      height: mean((i) => b[i].y / H, n),
      gen: mean((i) => b[i].gen, n),
      plants: g.sites.reduce((s, p) => s + p.mass, 0),
      motes: g.motes.length,
      sediment: g.sediment,
      births: g.births,
      frames: hist((i) => b[i].frame, n, 17),
      heights: hist((i) => Math.min(6, Math.floor((b[i].y / H) * 7)), n, 7),
      adults: hist((i) => Math.min(7, b[i].adult >> 4), n, 8),
      meals: meals.join("/"),
      s: +((performance.now() - start) / 1000).toFixed(1),
    }),
  );
  meals.fill(0);
  if (!n) break;
}
