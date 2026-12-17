import { requestDevice } from "@bl/sim-gpu";
import { genomeFromHex } from "@bl/schema";
import {
  assess,
  beats,
  best,
  calibration,
  loadPanel,
  match,
  proposals,
  routeSet,
  type Row,
  sum,
  type Trial,
} from "./search.ts";
export interface History {
  id: number;
  status: string;
  round: number;
  seeds: number[];
  base: string;
  current: Trial;
  moves: number[][];
}
export async function testRoutes(
  d: GPUDevice,
  dir: string,
  record: History,
  rows: Row[],
) {
  const { id, base, round, seeds, current } = record;
  const g = genomeFromHex(base);
  const panel = await loadPanel(dir + "/cal", rows, id, seeds);
  const set = routeSet(g);
  const assays = await assess(d, panel, g, set.edits, set.comparisons);
  match(assays.trials[0], current);
  const routes = set.paths.map(({ q, e, index }) => {
    if (!q) return { q, e, index, silent: false, gain: null, passes: false };
    const [p, a, b, ab] = q.map((i) => assays.trials[i]);
    const k = set.comparisons.findIndex((v) => v[1] === q[1]);
    if (k === -1) throw Error("pair absent");
    const silent = assays.physical.every((v) => v[k] === null);
    if (silent && p.results.some((r, i) => r.time !== a.results[i].time)) {
      throw Error("false silence");
    }
    const gain = Math.min(sum(p), sum(a), sum(b)) - sum(ab);
    const passes = silent && [p, a, b].every((t) => beats(ab, t)) &&
      !beats(a, p) && !beats(b, p);
    return { q, e, index, silent, gain, passes };
  });
  const cont = await assess(d, panel, g, [
    [],
    ...proposals(g, id, round).slice(192),
  ]);
  match(cont.trials[0], current);
  const choices = cont.trials.slice(1),
    safe = choices.filter((t) =>
      t.results.filter((r) => r.clean).length >=
        current.results.filter((r) => r.clean).length
    );
  const ordinary = best(safe.length ? safe : choices);
  const top =
    routes.filter((r) => r.silent).sort((a, b) => b.gain! - a.gain!)[0];
  const selected = routes.filter((r) =>
    r.q && (r.index <= 9 || r.passes || r === top)
  ).filter((r, i, all) =>
    all.findIndex((x) => x.e.join() === r.e.join()) === i
  );
  return {
    id,
    base,
    round,
    seeds,
    routes,
    assays,
    continuation: choices,
    ordinary,
    top: top?.index,
    selected,
  };
}
export type Training = Awaited<ReturnType<typeof testRoutes>>;
if (import.meta.main) {
  const [dir] = Deno.args;
  const records: History[] = JSON.parse(
    await Deno.readTextFile(dir + "/histories.json"),
  );
  const d = await requestDevice(navigator.gpu);
  let error = "";
  d.addEventListener(
    "uncapturederror",
    (e) => error = (e as GPUUncapturedErrorEvent).error.message,
  );
  const rows = await calibration(dir);
  const candidates = [];
  try {
    for (const h of records.filter((r) => r.status === "stalled")) {
      const t = await testRoutes(d, dir, h, rows);
      if (error) throw Error(error);
      console.log(
        t.id,
        "silent",
        t.routes.filter((r) => r.silent).length,
        "passes",
        t.routes.filter((r) => r.passes).length,
        "top",
        t.top,
        "P1",
        t.routes[0],
        "ordinary",
        t.ordinary.edit,
        sum(t.ordinary),
      );
      await Deno.writeTextFile(
        dir + "/routes-" + t.id + ".json",
        JSON.stringify(t),
        { createNew: true },
      );
      candidates.push({
        id: t.id,
        base: t.base,
        ordinary: t.ordinary.edit,
        selected: t.selected,
        top: t.top,
      });
    }
    await Deno.writeTextFile(
      dir + "/candidates.json",
      JSON.stringify(candidates),
      { createNew: true },
    );
  } finally {
    d.destroy();
  }
}
