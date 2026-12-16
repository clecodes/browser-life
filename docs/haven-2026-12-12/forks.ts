// Branch after each verified initial discharge, once per founder.
import { Tank } from "../../apps/lab/src/haven/tank.ts";
import { copy, intervene } from "../../apps/lab/src/haven/fork.ts";
import { edges } from "../../apps/lab/src/wake/water.ts";
import type { Event } from "../../apps/lab/src/wake/watch.ts";
import { audit } from "../../apps/lab/src/wake/audit.ts";
import { same } from "../../apps/lab/src/wake/measure.ts";

function count(a: Event[], b: Event[]) {
  const missing = (x: Event[], y: Event[]) =>
    x.filter((e) => !y.some((f) => e.tick === f.tick && same(e.edges, f.edges)))
      .length;
  return [missing(a, b), missing(b, a)];
}
function branch(seed: number, individualCooling: boolean) {
  const control = new Tank({
    seed,
    founders: "rivals",
    effect: "shelter",
    individualCooling,
  });
  const outputs = [];
  const forks: { i: number; mode: string; t: Tank; units: number }[] = [];
  for (let tick = 1; tick <= 460; tick++) {
    control.step();
    for (const [i, f] of control.writers.entries()) {
      if (f.root?.tick !== tick) continue;
      for (const mode of individualCooling
        ? ["erase"]
        : ["erase", "move", "footprint"]) {
        const t = copy(control);
        const sites = new Set(f.list.flatMap((k) => [edges[k].a, edges[k].b]));
        const units =
          mode === "footprint"
            ? t.bed.erase(sites)
            : intervene(t, f.root, mode === "move");
        forks.push({ i, mode, t, units });
      }
    }
  }
  audit(control.w.sea);
  const summary = (t: Tank) =>
    t.writers.map((f) => ({
      a: f.root?.tick ?? 0,
      b: f.descendants.map((e) => e.tick),
      c: f.third.map((e) => e.tick),
    }));
  for (const { i, mode, t, units } of forks) {
    const tick = t.w.sea.t;
    t.run(460);
    audit(t.w.sea);
    const delta = [i, 1 - i].map((j) => {
      const x = control.writers[j],
        y = t.writers[j];
      return {
        b: count(x.descendants, y.descendants),
        c: count(x.third, y.third),
      };
    });
    outputs.push({
      i,
      mode,
      units,
      delta,
      prior: control.writers[1 - i].descendants.filter((b) => b.tick <= tick)
        .length,
      after: summary(t),
    });
  }
  return { before: summary(control), outputs };
}
for (let seed = Number(Deno.args[0]); seed <= Number(Deno.args[1]); seed++)
  console.log(
    JSON.stringify({
      seed,
      base: branch(seed, false),
      grain: branch(seed, true),
    }),
  );
