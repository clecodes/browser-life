// deno run tools/embroidery.ts [ticks] [seed ...]
// Exploratory paired runs. Reading the polygon never feeds back into the bath.
import { inoculate, recipes, step, STOCK, type Settings } from "../apps/lab/src/embroidery/model.ts";
import { WALL, PULP, THREAD, HAIR } from "../apps/lab/src/filaments/engine.ts";

const ticks = Number(Deno.args[0] ?? 1400);
const seeds = Deno.args.length > 1 ? Deno.args.slice(1).map(Number) : [1, 37, 89];
if (!Number.isSafeInteger(ticks) || ticks < 0 || ticks >= 2 ** 32 || seeds.some((seed) => seed >>> 0 !== seed)) {
  throw Error("Expected a tick count below 2^32 and unsigned 32-bit seeds");
}

function measure(seed: number, config: Settings) {
  const m = inoculate(seed);
  for (let i = 0; i < ticks; i++) step(m, config);
  let perimeter = 0,
    twiceArea = 0,
    outside = 0;
  const n = [0, 0, 0, 0, 0],
    wall = [];
  const { x, y, kind, next, prev } = m;
  for (let i = 1; i <= m.high; i++) {
    if (!kind[i]) continue;
    n[kind[i]]++;
    const j = next[i];
    if ((j && prev[j] !== i) || (prev[i] && next[prev[i]] !== i)) throw Error("Broken link");
    if (kind[i] !== WALL) continue;
    wall.push(i);
    perimeter += m.distance(i, j);
    twiceArea += x[i] * y[j] - x[j] * y[i];
  }
  if (n.reduce((a, b) => a + b) + m.reserve !== STOCK) throw Error("Matter drift");
  for (let i = 1; i <= m.high; i++) {
    if (kind[i] !== PULP && kind[i] !== THREAD) continue;
    let inside = false;
    for (const j of wall) {
      const k = next[j];
      if (y[j] > y[i] !== y[k] > y[i] && x[i] < x[j] + ((x[k] - x[j]) * (y[i] - y[j])) / (y[k] - y[j]))
        inside = !inside;
    }
    if (!inside) outside++;
  }
  return [
    n[WALL],
    n[THREAD],
    n[HAIR],
    n[PULP],
    m.reserve,
    outside,
    (perimeter ** 2 / (2 * Math.PI * twiceArea)).toFixed(2),
  ];
}

console.log("seed,mode,ticks,wall,threads,hairs,grains,bath,outside,folding");
for (const seed of seeds) {
  for (const [mode, config] of Object.entries({
    embroidery: recipes.embroidery,
    noThread: { ...recipes.embroidery, stitch: 0 },
    differential: recipes.differential,
    noExcess: { ...recipes.differential, wall: 0 },
  })) {
    console.log([seed, mode, ticks, ...measure(seed, config)].join(","));
  }
}
