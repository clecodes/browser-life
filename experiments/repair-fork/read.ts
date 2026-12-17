import {
  canonicalObserverJSON,
  cellCount,
  CH,
  decodeCheckpoint,
  ledgerResidual,
  stateHash,
  totalsOf,
} from "@bl/schema";
import { census } from "@bl/metrics";
import {
  type RecoveryObservation,
  validateObservation,
} from "../recovery-accessibility/observer.ts";
import {
  duration,
  genome,
  initial,
  keys,
  pairs,
  quartets,
  routes,
} from "../plateau-access/protocol.ts";
import { clusters, parent, retrospective, rewrite, seeds } from "./fork.ts";
import type { assay } from "./assay.ts";
const [dir, out] = Deno.args;
const load = (name: string | number) =>
  Deno.readTextFile(dir + "/" + name + ".json");
const digest = async (file: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", await Deno.readFile(file)),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
function same(x: unknown, y: unknown, field: string) {
  if (canonicalObserverJSON(x) !== canonicalObserverJSON(y)) {
    throw Error("invalid " + field);
  }
}
const manifest = JSON.parse(await load("manifest"));
for (
  const [key, val] of Object.entries({
    keys,
    pairs,
    quartets,
    routes,
    seeds,
    retrospective,
    replays: [74301, 74332],
  })
) same(manifest[key], val, key);
for (const name in manifest.hashes) {
  same(await digest(name), manifest.hashes[name], name);
}
for (const seed of manifest.replays) {
  if (await load(seed) !== await load("replay-" + seed)) throw Error("replay");
}
const rows = [
  "panel,seed,lane,cluster,edits,eligible,clean,reason,time,target,removed,remnant,original_cells,center,radius,final,light_dependent,light_mass,dark_mass,source_hash,switched_hash,end_hash,rewritten_cells,first_regen_difference,first_light_difference,first_dark_difference,first_tile_difference,injured_tile_mass,first_lost_50,first_lost_25,first_lost_low,first_lost_high,low_recovered,high_recovered,fast_time",
];
const panelRows = [
  "panel,seed,path,cluster,eligible,silent,P,A,B,AB,clean_P,clean_A,clean_B,clean_AB,light_P,light_A,light_B,light_AB,intact_P,intact_A,intact_B,intact_AB,final_P,final_A,final_B,final_AB,target",
];
const phases = ["regen-end", "light-end", "dark-end", "tile-lesion-end"];
const bound = (o: RecoveryObservation, p: string) =>
  Number(o.states[p].B) + Number(o.states[p].P);
for (const seed of [...retrospective, ...seeds]) {
  const panel = retrospective.includes(seed) ? "prior" : "fresh";
  const r: Awaited<ReturnType<typeof assay>> = JSON.parse(await load(seed));
  same([r.seed, r.keys, r.pairs, r.cases.length], [
    seed,
    keys,
    pairs,
    keys.length,
  ], "batch");
  for (const phase of phases) {
    const d = r.divergence[phase];
    if (
      d.length !== pairs.length ||
      d.some((v) =>
        v !== null && (!Number.isInteger(v) || v < 3000 || v > 5000)
      )
    ) throw Error("invalid comparison");
  }
  const sources = await Promise.all(
    clusters.map(async (c) =>
      decodeCheckpoint(
        await Deno.readFile(dir + "/" + seed + "-" + c + ".blck"),
      ).state
    ),
  );
  const valid = sources.map((s, i) => {
    const c = clusters[i],
      root = initial(seed, genome([c])),
      baseline = totalsOf(root.cfg, root.cells);
    same(s.cfg, root.cfg, "config");
    same(
      [
        s.step,
        stateHash(s),
        totalsOf(s.cfg, s.cells).matter.toString(),
        ledgerResidual(baseline, s).toString(),
      ],
      [3000, r.sources[i].hash, baseline.matter.toString(), "0"],
      "source",
    );
    const ref = r.cases[keys.findIndex((k) => k.length === 1 && k[0] === c)].o;
    same(ref.states.initial.hash, stateHash(root), "root");
    same(ref.states["regen-start"].hash, stateHash(s), "sham");
    const n = cellCount(s.cfg), t = ref.target;
    const after = census({
      cfg: s.cfg,
      step: s.step,
      cells: s.cells,
      genomeHead: s.genome.subarray(0, n * 4),
    });
    const label = ref.tracks.normal.initialLabel;
    const remnant = label === null ? 0 : after.components[label].mass;
    const removed = ref.targetCells.reduce(
      (v, x) =>
        v + x.B + x.P - s.cells[CH.B * n + x.cell] - s.cells[CH.P * n + x.cell],
      0,
    );
    const original = ref.targetCells.filter((x) =>
      after.labels[x.cell] === label
    ).length;
    const m = t?.mass ?? 0;
    same([m, remnant, removed, original], [
      ref.targetCells.reduce((v, x) => v + x.B + x.P, 0),
      ref.immediateMass,
      ref.removedMass,
      ref.originalCellsInRemnant,
    ], "injury");
    return !!t?.lesion && original > 0 && m > 0 && 5 * removed >= m &&
      2 * removed <= m && 5 * remnant <= 4 * m;
  });
  for (const [j, { o, ev }] of r.cases.entries()) {
    validateObservation(o);
    const i = parent(j),
      key = keys[j],
      s = sources[i],
      q = keys.findIndex((k) => k.length === 1 && k[0] === key[0]),
      p = r.cases[q].o;
    const fork = rewrite(s, key);
    same([stateHash(fork.state), fork.living], [
      o.states["regen-start"].hash,
      r.sources[i].living,
    ], "controller");
    const invariant = (
      x: RecoveryObservation,
    ) => [
      x.states.initial,
      x.states.grown,
      x.target,
      x.targetCells,
      x.removedMass,
      x.immediateMass,
      x.originalCellsInRemnant,
      x.tracks.normal.initialLabel,
      x.tracks.fast.initialLabel,
    ];
    same(invariant(o), invariant(p), "shared state");
    for (const item of Object.values(o.states)) {
      same(
        [item.matter, item.residual],
        [o.states.initial.matter, "0"],
        "balance",
      );
    }
    const alive = ev.individuals > 0 && bound(o, "grown") > 0;
    same(
      [
        +o.R,
        +alive,
        +(alive && 10 * bound(o, "dark-end") < bound(o, "grown") &&
          2 * bound(o, "light-end") >= bound(o, "grown")),
      ],
      [ev.regenerated, ev.survived, ev.lightDependent],
      "controls",
    );
    same(
      o.R,
      alive && !!o.target?.lesion && o.originalCellsInRemnant > 0 &&
        5 * o.immediateMass <= 4 * o.target.mass && o.tracks.normal.retained,
      "legacy",
    );
    if (!valid[i] && o.R_clean) throw Error("invalid success");
    const k = pairs.findIndex((v) => v[1] === j);
    const diffs = phases.map((phase) =>
      k < 0 ? "na" : r.divergence[phase][k] ?? "none"
    );
    if (k >= 0 && diffs.every((x) => x === "none")) {
      same(o.tracks, p.tracks, "silent remnant");
      same(ev, r.cases[q].ev, "silent outcome");
    }
    rows.push(
      [
        panel,
        seed,
        j,
        key[0],
        key.slice(1).join(" "),
        +valid[i],
        +o.R_clean,
        o.reason,
        duration(o),
        o.target?.mass ?? 0,
        o.removedMass,
        o.immediateMass,
        o.originalCellsInRemnant,
        o.target?.lesion?.center,
        o.target?.lesion?.radius,
        o.tracks.normal.mass,
        ev.lightDependent,
        bound(o, "light-end"),
        bound(o, "dark-end"),
        r.sources[i].hash,
        o.states["regen-start"].hash,
        o.states["regen-end"].hash,
        fork.living,
        ...diffs,
        bound(o, "regen-end"),
        ...["normal", "fast", "low", "high"].map((track) => {
          const first = o.tracks[track].history.find((x) => x.lost);
          return first ? first.step - 3000 : "";
        }),
        +o.sensitivity.low,
        +o.sensitivity.high,
        o.R_clean
          ? 25 *
            (2 +
              o.tracks.fast.history.findLastIndex((h) =>
                10 * h.mass < 9 * o.target!.mass
              ))
          : 2050,
      ].join(","),
    );
  }
  for (const [i, q] of quartets.entries()) {
    const k = pairs.findIndex((pair) => pair[1] === q[1]),
      silent = phases.every((phase) => r.divergence[phase][k] === null);
    const cases = q.map((j) => r.cases[j]), obs = cases.map((c) => c.o);
    panelRows.push(
      [
        panel,
        seed,
        i + 1,
        routes[i][0],
        +valid[parent(q[0])],
        +silent,
        ...obs.map(duration),
        ...obs.map((o) => +o.R_clean),
        ...cases.map((c) => c.ev.lightDependent),
        ...obs.map((o) => bound(o, "light-end")),
        ...obs.map((o) => o.tracks.normal.mass),
        obs[0].target?.mass ?? 0,
      ].join(","),
    );
  }
}
for (
  const [name, content] of Object.entries({
    "cases.csv": rows.join("\n"),
    "quartets.csv": panelRows.join("\n"),
    "manifest.json": JSON.stringify(manifest, null, 2),
  })
) await Deno.writeTextFile(out + "/" + name, content + "\n");
console.log(
  "validated",
  rows.length - 1,
  "cases",
  panelRows.length - 1,
  "quartets",
);
