// Read only settled screens. Export all penalties and all unadjusted outcomes.
import { stateHash } from "@bl/schema";
import {
  type RecoveryObservation,
  validateObservation,
} from "../recovery-accessibility/observer.ts";
import {
  comparable,
  decide,
  duration,
  genome,
  initial,
  keys,
  pairs,
  quartets,
  routes,
  seeds,
} from "./protocol.ts";
import type { assay } from "./assay.ts";
const [dir, out] = Deno.args;
const get = (n: string | number) => Deno.readTextFile(dir + "/" + n + ".json");
const manifest = JSON.parse(await get("manifest"));
const check = (x: boolean) => {
  if (!x) throw Error("invalid or incomplete evidence");
};
const same = (a: unknown, b: unknown) =>
  check(JSON.stringify(a) === JSON.stringify(b));
for (
  const [name, value] of Object.entries({
    keys,
    pairs,
    quartets,
    routes,
    seeds,
  })
) same(manifest[name], value);
const hash = async (f: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", await Deno.readFile(f)),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
for (const name in manifest.hashes) {
  same(await hash(name), manifest.hashes[name]);
}
for (const s of [74101, 74116]) {
  check((await get(s)) === (await get("replay-" + s)));
}
const cases = [
  "seed,lane,cluster,edits,alive,light_dependent,legacy,clean,reason,target,removed,removed_fraction,remnant,center,radius,final_mass,time,first_growth_difference,first_tile_difference,first_regen_difference,first_dark_difference,first_light_difference,grown_hash,regen_end_hash",
];
const rows = [
  "path,seed,P,A,B,AB,silent,matched,raw_P,raw_A,raw_B,raw_AB,paired_P,paired_A,paired_B,paired_AB,clean_P,clean_A,clean_B,clean_AB,injury_issues",
];
const phases = [
  "grown",
  "tile-lesion-end",
  "regen-end",
  "dark-end",
  "light-end",
];
function issues(obs: RecoveryObservation[]) {
  const tags = new Set<string>(), ab = obs[3], n = ab.target?.mass ?? 0;
  for (const o of obs) {
    const m = o.target?.mass ?? 0;
    if (
      !o.target?.lesion || !o.originalCellsInRemnant || 5 * o.removedMass < m ||
      2 * o.removedMass > m || 5 * o.immediateMass > 4 * m
    ) tags.add("ineligible");
    for (
      const [tag, a, b] of [["target", n, m], [
        "removed",
        ab.removedMass,
        o.removedMass,
      ], ["remnant", ab.immediateMass, o.immediateMass]] as const
    ) {
      if (b <= 0 || 10 * Math.abs(a - b) > b) tags.add(tag);
    }
    if (20 * Math.abs(ab.removedMass * m - o.removedMass * n) > n * m) {
      tags.add("fraction");
    }
  }
  return [...tags].join("|");
}
const all: Parameters<typeof decide>[0][] = [];
for (const seed of seeds) {
  const r: Awaited<ReturnType<typeof assay>> = JSON.parse(await get(seed));
  same(r.seed, seed);
  same(r.keys, keys);
  same(r.pairs, pairs);
  same(r.cases.length, keys.length);
  same(Object.keys(r.divergence), phases);
  for (const phase of phases) {
    const v = r.divergence[phase];
    same(v.length, pairs.length);
    check(
      v.every((x) =>
        x === null ||
        (Number.isInteger(x) && x >= (phase === "grown" ? 0 : 3000) &&
          x <= (phase === "grown" ? 3000 : 5000))
      ),
    );
  }
  for (const [i, { o, ev }] of r.cases.entries()) {
    validateObservation(o);
    same(o.states.initial.hash, stateHash(initial(seed, genome(keys[i]))));
    check(
      Object.values(o.states).every((s) =>
        s.matter === o.states.initial.matter && s.residual === "0"
      ),
    );
    same(+o.R, ev.regenerated);
    const k = pairs.findIndex((q) => q[1] === i);
    const diffs = phases.map((p) =>
      k < 0 ? "na" : r.divergence[p][k] ?? "none"
    );
    if (k >= 0 && diffs.every((x) => x === "none")) {
      const physical = ({ o, ev }: typeof r.cases[number]) => ({
        ...o,
        ev,
        states: Object.values(o.states).map((s) => [s.B, s.P, s.step]),
      });
      same(physical(r.cases[i]), physical(r.cases[pairs[k][0]]));
    }
    cases.push(
      [
        seed,
        i,
        keys[i][0],
        keys[i].slice(1).join(" "),
        ev.survived,
        ev.lightDependent,
        +o.R,
        +o.R_clean,
        o.reason,
        o.target?.mass ?? 0,
        o.removedMass,
        o.target ? o.removedMass / o.target.mass : "",
        o.immediateMass,
        o.target?.lesion?.center,
        o.target?.lesion?.radius,
        o.tracks.normal.mass,
        duration(o),
        ...diffs,
        o.states.grown.hash,
        o.states["regen-end"].hash,
      ].join(","),
    );
  }
  all.push(quartets.map((q, i) => {
    const k = pairs.findIndex((z) => z[0] === q[0] && z[1] === q[1]);
    check(k >= 0);
    const silent = phases.every((p) => r.divergence[p][k] === null);
    const obs = q.map((j) => r.cases[j].o),
      times = obs.map(duration),
      matched = comparable(obs),
      clean = obs.map((o) => +o.R_clean);
    const tags = issues(obs);
    same(!tags, matched);
    rows.push(
      [
        i + 1,
        seed,
        ...q,
        +silent,
        +matched,
        ...times,
        ...times.map((x) => matched ? x : 2050),
        ...clean,
        tags,
      ].join(","),
    );
    return {
      silent,
      matched,
      times,
      clean,
      alive: q.map((j) => r.cases[j].ev.survived),
      light: q.map((j) => r.cases[j].ev.lightDependent),
    };
  }));
}
const results = routes.map((route, i) => ({
  path: i + 1,
  route,
  ...decide(all.map((r) => r[i])),
}));
const winner =
  results.filter((x) => x.pass).sort((a, b) =>
    Math.min(...b.median) - Math.min(...a.median)
  )[0]?.path ?? null;
const summary = { winner, results };
console.log(JSON.stringify(summary));
for (
  const [file, data] of Object.entries({
    "cases.csv": cases.join("\n"),
    "quartets.csv": rows.join("\n"),
    "summary.json": JSON.stringify(summary, null, 2),
    "manifest.json": JSON.stringify(manifest, null, 2),
  })
) await Deno.writeTextFile(out + "/" + file, data + "\n");
