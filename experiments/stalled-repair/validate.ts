// Load only the frozen candidate list. Injury selection uses the original
// parent, independent of outcomes after the switch.
import {
  encodeCheckpoint,
  genomeFromHex,
  genomeHex,
  ledgerResidual,
  stateHash,
  totalsOf,
  validateState,
  type WorldState,
} from "@bl/schema";
import { requestDevice } from "@bl/sim-gpu";
import {
  advance,
  doc,
  mass,
  repair,
  root,
  sources,
  switchTo,
  wound,
} from "./core.ts";
import { baseOf, change, routeSet } from "./search.ts";
import { batch } from "./batch.ts";
import type { Training } from "./routes.ts";
type Pick = {
  id: number;
  base: string;
  ordinary: number[];
  selected: Training["selected"];
  top?: number;
};
const [dir, mode] = Deno.args;
if (mode && mode !== "followup") throw Error("unexpected panel");
const repeat = mode === "followup";
const firstSeed = repeat ? 74701 : 74601;
const candidates: Pick[] = JSON.parse(
  await Deno.readTextFile(dir + "/candidates.json"),
);
if (!candidates.length) throw Error("no stalls");
const out = dir + (repeat ? "/followup" : "/holdout");
await Deno.mkdir(out);
const digest = async (file: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", await Deno.readFile(file)),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
const frozen = await digest(dir + "/candidates.json");
const save = (name: string, v: unknown) =>
  Deno.writeTextFile(out + "/" + name + ".json", JSON.stringify(v), {
    createNew: true,
  });
await save("lock", {
  frozen,
  followup: repeat ? await digest(doc + "/FOLLOWUP.md") : undefined,
  protocol: await digest(doc + "/PROTOCOL.md"),
  backgrounds: await digest(doc + "/backgrounds.json"),
  histories: await digest(dir + "/histories.json"),
  candidates,
});
const d = await requestDevice(navigator.gpu);
let error = "";
d.addEventListener(
  "uncapturederror",
  (e) => error = (e as GPUUncapturedErrorEvent).error.message,
);
async function controls(states: WorldState[], compare: number[][]) {
  const b = await batch(d, states, compare);
  await b.run(2000);
  const final = await b.snapshots(true);
  const diff = await b.finish();
  for (const [i, s] of final.entries()) {
    const base = totalsOf(s.cfg, states[i].cells);
    base.energy += states[i].heatOut - states[i].lightIn;
    if (
      totalsOf(s.cfg, s.cells).matter !== base.matter ||
      ledgerResidual(base, s) !== 0n || validateState(s).length
    ) throw Error("control balance");
  }
  return { final, diff };
}
const panel = repeat
  ? candidates.filter((c) => [4200033, 4200062].includes(c.id))
  : candidates;
const tallies = new Map(panel.map((c) => [c.id, 0]));
const records = [];
try {
  for (let seed = firstSeed; seed < firstSeed + 32; seed++) {
    const active = panel.filter((c) => tallies.get(c.id)! < 8);
    if (!active.length) break;
    const grown = await advance(
      d,
      active.map((c) => root(sources.find((s) => s.seed === c.id)!, seed)),
      3000,
    );
    const plans = active.map((c, i) => {
      const { id } = c;
      const { hurt, meta } = wound(grown[i]);
      const base = genomeFromHex(c.base);
      const routes = routeSet(base, c.selected.map((r) => r.e));
      const controllers = routes.edits.map((e) => change(base, e));
      const ordinary = controllers.push(change(base, c.ordinary)) - 1;
      const original = controllers.push(change(baseOf(id), [])) - 1;
      return {
        c,
        id,
        grown: grown[i],
        hurt,
        meta,
        routes,
        controllers,
        ordinary,
        original,
      };
    });
    const groups: typeof plans[] = [];
    for (const plan of plans) {
      if (
        !groups.length ||
        groups.at(-1)!.reduce((a, p) => a + p.controllers.length, 0) +
              plan.controllers.length > 80
      ) groups.push([]);
      groups.at(-1)!.push(plan);
    }
    for (const group of groups) {
      const injured: WorldState[] = [],
        intact: WorldState[] = [],
        pairs: number[][] = [];
      const layout = group.map((p) => {
        const offset = injured.length, idx = pairs.length;
        for (const g of p.controllers) {
          injured.push(switchTo(p.hurt, g));
          intact.push(switchTo(p.grown, g));
        }
        for (const [a, b] of p.routes.comparisons) {
          pairs.push([offset + a, offset + b]);
        }
        if (
          stateHash(p.hurt) !== p.meta.hash ||
          stateHash(injured[offset + p.original]) !== p.meta.hash
        ) throw Error("bad original");
        return { ...p, offset, idx };
      });
      const light = await controls(intact, pairs);
      const dark = await controls(
        intact.map((s) => ({
          ...s,
          cfg: { ...s.cfg, lightBase: 0, lightAmp: 0, seasonAmp: 0 },
        })),
        pairs,
      );
      const valid = layout.map((p) =>
        p.meta.valid &&
        mass(light.final[p.offset + p.original]) * 2 >= p.meta.before &&
        mass(dark.final[p.offset + p.original]) * 10 < p.meta.before
      );
      const run = valid.some(Boolean)
        ? await repair(
          d,
          injured,
          group.flatMap((p) => p.controllers.map(() => p.meta)),
          pairs,
          true,
        )
        : undefined;
      if (error) throw Error(error);
      for (const [k, p] of layout.entries()) {
        const { id, meta, original, ordinary, idx, offset, routes } = p;
        const accepted = valid[k];
        const cases = p.controllers.map((g, i) => {
          const lit = mass(light.final[offset + i]),
            unlit = mass(dark.final[offset + i]);
          return {
            hex: genomeHex(g),
            lit,
            unlit,
            viable: lit * 2 >= meta.before && unlit * 10 < meta.before,
            start: stateHash(injured[offset + i]),
            score: accepted ? run!.results[offset + i] : null,
          };
        });
        const paths = routes.paths.map(({ e, q }, j) => {
          if (!q) throw Error("bad path");
          const cmp = idx + routes.comparisons.findIndex((a) => a[1] === q[1]);
          const ref = p.c.selected[j];
          const diff = accepted ? run!.differences[cmp] : null;
          if (
            accepted && diff === null &&
            cases[q[0]].score!.time !== cases[q[1]].score!.time
          ) throw Error("false silence");
          return {
            recipe: ref.index,
            e,
            q,
            passes: ref.passes,
            diff,
            light: light.diff[cmp],
            dark: dark.diff[cmp],
          };
        });
        if (accepted) {
          await Deno.writeFile(
            out + "/" + id + "-" + seed + ".blck",
            encodeCheckpoint(p.hurt),
            { createNew: true },
          );
          tallies.set(id, tallies.get(id)! + 1);
        }
        await save(id + "-" + seed, {
          id,
          seed,
          accepted,
          meta,
          original,
          ordinary,
          paths,
          cases,
        });
        records.push({ id, seed, accepted });
      }
    }
    console.log(seed, [...tallies.values()]);
  }
  if (frozen !== await digest(dir + "/candidates.json")) {
    throw Error("candidate drift");
  }
  await save("index", records);
} finally {
  d.destroy();
}
