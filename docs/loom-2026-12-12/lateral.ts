/// <reference lib="dom" />
// deno run --no-lock docs/loom-2026-12-12/lateral.ts [seed...]
import { create, step } from "../../apps/lab/src/loom/kernel.ts";
import { census } from "../../apps/lab/src/loom/observe.ts";

for (const seed of Deno.args.length ? Deno.args.map(Number) : [73,79,83,89,97,101]) {
  for (const mode of ["live","decay","lateral"] as const) {
    const w = create(seed);
    for (const t of [8192,16384,32768]) {
      while (w.tick < t-1024) step(w,mode);
      const before = { ...w.totals };
      let recentReach = 0;
      while (w.tick < t) {
        step(w,mode);
        recentReach = Math.max(recentReach,w.lastReach);
      }
      const recent = Object.fromEntries(Object.entries(w.totals)
        .filter(([key])=>key !== "peak").map(([k,v])=>[k,v-before[k as keyof typeof before]]));
      console.log(JSON.stringify({seed,mode,...census(w),recentReach,recent}));
    }
  }
}
