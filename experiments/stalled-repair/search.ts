import {
  decodeCheckpoint,
  type Genome,
  genomeFromHex,
  genomeHex,
  lowbias32,
  stateHash,
  type WorldState,
} from "@bl/schema";
import {
  intact,
  type Meta,
  repair,
  type Result,
  sources,
  switchTo,
} from "./core.ts";
import { routes } from "../plateau-access/protocol.ts";
export type Row = Meta & {
  viable: boolean;
  id: number;
  seed: number;
  score: Result;
  grown: string;
};
export type Edit = number[];
export type Trial = { edit: Edit; results: Result[] };
export const sum = (trial: Trial) =>
  trial.results.reduce((a, r) => a + r.time, 0);
export const count = (trial: Trial) =>
  trial.results.filter((r) => r.clean).length;
export function beats(a: Trial, b: Trial) {
  if (!a.results.length || a.results.length !== b.results.length) {
    throw Error("panel");
  }
  return sum(b) - sum(a) >= 100 * a.results.length && count(a) >= count(b);
}
export function change(base: Genome, ed: Edit) {
  const g = { ...base, weights: base.weights.slice() };
  for (let k = 0; k < ed.length; k += 2) {
    const v = g.weights[ed[k]] + ed[k + 1];
    if (!Number.isInteger(v) || Math.abs(v) > 127) throw Error("infeasible");
    g.weights[ed[k]] = v;
  }
  return g;
}
export function proposals(base: Genome, id: number, round: number) {
  const edits: Edit[] = [];
  const used = new Set<string>();
  let t = 0;
  const next = () =>
    lowbias32((lowbias32(id) ^ lowbias32(100000 * round + (++t))) >>> 0);
  while (edits.length < 256) {
    const i = next() % 160;
    const delta = (next() % 49 - 24) || 1;
    const adjusted = Math.min(127, Math.max(-127, base.weights[i] + delta)) -
      base.weights[i];
    const e = [i, adjusted];
    if (adjusted && !used.has(e.join())) {
      edits.push(e);
      used.add(e.join());
    }
  }
  return edits;
}
export const recipes = routes.map((q) => q.slice(1));
for (let a = 93; a <= 149; a += 8) {
  for (let b = 93; b <= 149; b += 8) {
    if (a !== b) recipes.push([a, -12, b, 12]);
  }
}
export type Panel = { s: WorldState; grown: WorldState; row: Row };
export function routeSet(g: Genome, ordered = recipes) {
  const edits: Edit[] = [[]], ids = new Map([["", 0]]);
  const slot = (e: Edit) => {
    const k = e.join();
    if (!ids.has(k)) ids.set(k, edits.push(e) - 1);
    return ids.get(k)!;
  };
  const paths = ordered.map((e, index) => {
    try {
      change(g, e);
    } catch {
      return { index: index + 1, e, q: null };
    }
    return {
      index: index + 1,
      e,
      q: [0, slot(e.slice(0, 2)), slot(e.slice(2)), slot(e)],
    };
  });
  const comparisons = [...new Set(paths.flatMap((p) => p.q ? [p.q[1]] : []))]
    .map((i) => [0, i]);
  return { paths, edits, comparisons };
}
export async function assess(
  dev: GPUDevice,
  panel: Panel[],
  base: Genome,
  edits: Edit[],
  pairs: number[][] = [],
  traces = false,
) {
  const trials: Trial[] = edits.map((edit) => ({ edit, results: [] }));
  const physical: (number | null)[][] = [];
  for (const { s, row } of panel) {
    const arr = edits.map((e) => switchTo(s, change(base, e)));
    if (stateHash(s) !== row.hash) throw Error("source altered");
    const { results, differences } = await repair(
      dev,
      arr,
      arr.map(() => row),
      pairs,
      traces,
    );
    physical.push(differences);
    results.forEach((r, i) => trials[i].results.push(r));
  }
  return { trials, physical };
}
export function select(rows: Row[]) {
  const ranked = sources.map((src) => {
    const panel = rows.filter((r) => r.id === src.seed && r.valid && r.viable)
      .sort((a, b) => a.seed - b.seed).slice(0, 3);
    const trial = { edit: [], results: panel.map((r) => r.score) };
    const clean = count(trial);
    return {
      id: src.seed,
      founder: src.founderIndex,
      seeds: panel.map((r) => r.seed),
      clean,
      total: sum(trial),
      tier: clean === 0 ? 2 : clean === 3 ? 1 : 0,
    };
  }).filter((x) => x.seeds.length === 3 && x.total >= 750).sort((a, b) =>
    a.tier - b.tier || b.total - a.total || a.id - b.id
  );
  const first = [
    ...ranked.filter((x) => x.founder === 3).slice(0, 2),
    ...ranked.filter((x) => x.founder === 6).slice(0, 1),
    ...ranked.filter((x) => ![3, 6].includes(x.founder)).slice(0, 1),
  ];
  return [...first, ...ranked.filter((x) => !first.includes(x))];
}
export async function loadPanel(
  dir: string,
  rows: Row[],
  id: number,
  seeds: number[],
) {
  const panel: Panel[] = [];
  for (const seed of seeds) {
    const row = rows.find((r) => r.id === id && r.seed === seed)!;
    const file = dir + "/" + id + "-" + seed;
    const s = decodeCheckpoint(await Deno.readFile(file + ".blck")).state;
    const grown =
      decodeCheckpoint(await Deno.readFile(file + "-grown.blck")).state;
    if (
      stateHash(s) !== row.hash || stateHash(grown) !== row.grown ||
      !row.valid || !row.viable
    ) throw Error("bad source");
    panel.push({ s, grown, row });
  }
  return panel;
}
export async function viable(d: GPUDevice, g: Genome, panel: Panel[]) {
  const checks = [];
  for (const t of panel) {
    checks.push((await intact(d, [switchTo(t.grown, g)]))[0]);
  }
  return checks;
}
export const baseOf = (id: number) =>
  genomeFromHex(sources.find((r) => r.seed === id)!.hex);
export function best(trials: Trial[]) {
  return trials.reduce((a, b) => sum(b) < sum(a) ? b : a);
}
export function match(a: Trial, b: Trial) {
  if (
    a.results.map((r) => r.hash + "-" + r.time).join() !==
      b.results.map((r) => r.hash + "-" + r.time).join()
  ) throw Error("replay mismatch");
}
export async function singleRound(
  d: GPUDevice,
  panel: Panel[],
  id: number,
  round: number,
  g: Genome,
  expected: Trial,
) {
  const edits = proposals(g, id, round);
  const trials: Trial[] = [];
  for (let j = 0; j < 192; j += 64) {
    const t = await assess(d, panel, g, [[], ...edits.slice(j, j + 64)]);
    match(t.trials[0], expected);
    trials.push(...t.trials.slice(1));
    console.log(
      id,
      "round",
      round,
      "tested",
      j + 64,
      "best",
      sum(best(trials)),
    );
  }
  const better = trials.filter((t) => beats(t, expected));
  return {
    base: genomeHex(g),
    trials,
    winner: better.length ? best(better).edit : null,
  };
}

export async function calibration(dir: string) {
  const rows: Row[] = [];
  for (let seed = 74501; seed <= 74516; seed++) {
    if (seed === 74509 && select(rows).length >= 4) break;
    rows.push(
      ...JSON.parse(await Deno.readTextFile(dir + "/cal/" + seed + ".json")),
    );
  }
  return rows;
}
