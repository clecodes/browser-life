// deno run --no-lock docs/haven-2026-12-12/survey.ts garden 301 444
import {
  GardenRun,
  type Code,
  type Design,
} from "../../apps/lab/src/haven/garden.ts";
import {
  Tank,
  type Trial,
  type Founders,
} from "../../apps/lab/src/haven/tank.ts";
import { audit } from "../../apps/lab/src/wake/audit.ts";
import { findLoose } from "../../apps/lab/src/wake/measure.ts";

function garden(seed: number, code: Code) {
  const arms: Record<string, object> = {};
  let emission: string | undefined;
  function test(key: string, opts: Partial<Design>) {
    const g = new GardenRun({
      seed,
      code,
      garden: "home",
      effect: "shelter",
      ...opts,
    }).run();
    audit(g.w.sea);
    const budget = JSON.stringify([g.root, g.packets, g.startBudget]);
    if (!opts.silent && emission !== undefined && budget !== emission)
      throw Error("Different launch");
    emission ??= budget;
    if (g.investment !== (opts.garden === "none" ? 0 : 960) || g.shots !== 240)
      throw Error("Exposure");
    arms[key] = {
      hit: g.hit?.tick ?? 0,
      form: g.formed,
      best: g.best,
      full: g.useful,
      other: g.other,
      deeper: g.deeper,
      stock: g.stock,
      empty: g.atRisk,
      cover: g.cover,
      peak: g.peak,
      saved: g.effects.saved,
      held: g.effects.stayed,
      turned: g.effects.moved,
      blocked: g.effects.blocked,
    };
  }
  for (const garden of ["home", "rival", "none", "turn", "away"] as const)
    test(garden, { garden });
  for (const garden of ["home", "rival"] as const) {
    for (const reach of [3, 4, 5] as const)
      test(garden + reach, { garden, reach });
    for (const effect of ["divert", "retain", "guard", "all"] as const)
      test(garden + effect, { garden, effect });
  }
  for (const garden of ["home", "rival", "none"] as const)
    test(garden + "calm", { garden, shear: 0 });
  test("silent", { silent: true });
  const [root, packets, power] = JSON.parse(emission!);
  return { released: !!root, packets, power, arms };
}
const base = {
  wake: { effect: "bare", shear: 0 },
  bare: { effect: "bare" },
  shelter: { effect: "shelter" },
  all: { effect: "all" },
} as const;
function race(seed: number, founders: Founders) {
  const runs: Record<string, object> = {};
  const variants: Record<string, Partial<Trial> & Pick<Trial, "effect">> = {
    ...base,
  };
  if (founders === "rivals")
    for (const independent of [false, true]) {
      const id = independent ? "split" : "shelter";
      variants[id] = { effect: "shelter", independent };
      for (const erase of [0, 1])
        variants[id + erase] = { effect: "shelter", erase, independent };
    }
  const controls: string[] = [];
  for (const [key, opts] of Object.entries(variants)) {
    const t = new Tank({ seed, founders, ...opts }).run(460);
    audit(t.w.sea);
    if (opts.effect === "shelter") {
      if (opts.erase === undefined)
        controls.splice(0, 2, ...t.writers.map((f) => JSON.stringify(f.root)));
      else if (
        controls[opts.erase] !== JSON.stringify(t.writers[opts.erase].root)
      )
        throw Error("Release mismatch");
    }
    runs[key] = {
      full: t.total,
      cost: t.bed.cost,
      founders: t.writers.map((f) => ({
        a: f.root?.tick ?? 0,
        b: f.descendants.map((e) => e.tick),
        c: f.third.map((e) => e.tick),
        removed: f.removed,
      })),
    };
  }
  return runs;
}
function long(seed: number) {
  return Object.fromEntries(
    Object.entries(base).map(([key, opts]) => {
      const tank = new Tank({ seed, founders: "loose", ...opts });
      const windows = [];
      for (let t = 2400; t <= 7200; t += 2400) {
        tank.run(t);
        audit(tank.w.sea);
        windows.push({
          t,
          bonds: tank.w.sea.bonded.size,
          cost: tank.bed.cost,
          groups: 0,
          largest: 0,
          chains: [] as number[],
        });
      }
      const { groups, verified } = findLoose(tank.w.records, true);
      for (const g of groups) {
        const a = windows[Math.floor((g.tick - 1) / 2400)];
        a.groups++;
        a.largest = Math.max(a.largest, g.edges.length);
      }
      for (const [, , g] of verified)
        windows[Math.floor((g.tick - 1) / 2400)].chains.push(g.edges.length);
      return [key, windows];
    }),
  );
}
const [mode, lo, hi] = Deno.args;
for (let seed = Number(lo); seed <= Number(hi); seed++) {
  if (mode === "garden")
    console.log(
      JSON.stringify({ seed, 22: garden(seed, "22"), 33: garden(seed, "33") }),
    );
  else if (mode === "race")
    console.log(
      JSON.stringify({
        seed,
        rivals: race(seed, "rivals"),
        ring: race(seed, "ring"),
      }),
    );
  else if (mode === "long")
    console.log(JSON.stringify({ seed, ...long(seed) }));
  else throw Error("Choose garden, race or long");
}
