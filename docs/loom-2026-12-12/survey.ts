/// <reference lib="dom" />
// deno run --no-lock docs/loom-2026-12-12/survey.ts [seed...]   (1 runs the long series)
import { create, edit, EMPTY, index, inside, SLOTS, step, turn, type World } from "../../apps/lab/src/loom/kernel.ts";
import { census } from "../../apps/lab/src/loom/observe.ts";

const seeds = Deno.args.length ? Deno.args.map(Number) : [11,23,37,41,53,67,1];
const centre = index(48,48), radius = 12;
function cohort(w: World) {
  const g = w.wires, list = [];
  for (let s = 0; s < SLOTS; s++) {
    const i = s >> 1, j = g.to[s];
    if (j === EMPTY || !inside(i,centre,radius) || !g.uses[s]) continue;
    const alternative = turn(i,j);
    if (j === alternative || alternative === g.to[s ^ 1]) continue;
    list.push({ i, j, alternative, born: g.born[s], far: g.length[s] >= 8 });
  }
  return list;
}

function recovery(w: World, list: ReturnType<typeof cohort>) {
  function tally(farOnly: boolean) {
    let n = 0, present = 0, active = 0, rotated = 0, original = 0;
    const g = w.wires;
    for (const item of list) {
      if (farOnly && !item.far) continue;
      n++;
      for (const s of [item.i*2,item.i*2+1]) {
        if (g.to[s] === item.j) present++;
        if (g.paid[s] <= 8192) continue;
        if (g.to[s] === item.j) {
          active++;
          if (g.born[s] === item.born) original++;
        }
        if (g.to[s] === item.alternative) rotated++;
      }
    }
    return { n, present, active, rotated, original };
  }
  return { all: tally(false), far: tally(true) };
}

for (const seed of seeds) {
  const long = seed === 1, limit = long ? 131072 : 16384;
  const a = create(seed), b = create(seed), local = create(seed), decay = create(seed), stable = create(seed);
  let cut: World | undefined, list: ReturnType<typeof cohort> = [];
  const windows = long ? [1024,4096,8192,16384,32768,65536,98304,131072] : [1024,4096,8192,12288,16384];
  const before = new Map<World,World["totals"]>();
  const worlds = long ? [a] : [a,b,local,decay,stable];
  const reach = worlds.map(() => 0);
  for (let t = 1; t <= limit; t++) {
    if (windows.includes(t+1023)) for (const w of worlds) before.set(w,{...w.totals});
    if (!long) {
      step(b,"turned",true,a);
      step(local,"local");
      step(decay,"decay");
      step(stable,"live",false);
      if (cut) step(cut);
    }
    step(a);
    if (!long && t === 8192) {
      cut = structuredClone(a);
      list = cohort(a);
      edit(cut,"cut",centre,radius);
    }
    for (let i = 0; i < worlds.length; i++) {
      reach[i] = Math.max(windows.includes(t+1023) ? 0 : reach[i], worlds[i].lastReach);
    }
    if (!windows.includes(t)) continue;
    if (!long && a.totals.attempts !== b.totals.attempts) throw Error("Schedules diverged");
    for (const [i,w] of worlds.entries()) {
      const arm = ["live","turned","local","decay","noMutation"][i];
      const counts = census(w);
      const graph = i === 1 ? "driven by live" : counts;
      const recent = Object.fromEntries(Object.entries(w.totals).filter(([k])=> k !== "peak")
        .map(([k,v])=>[k,v - before.get(w)![k as keyof World["totals"]]]));
      const repair = cut && t > 8192 && i === 0 ? {
        cut: recovery(cut,list), sham: recovery(a,list), cutState: census(cut)
      } : undefined;
      console.log(JSON.stringify({seed,arm,t,marked:w.marked,pass:counts.pass,graph,
        recent,windowReach:reach[i],reachRecord:w.totals.peak,repair}));
    }
  }
}
