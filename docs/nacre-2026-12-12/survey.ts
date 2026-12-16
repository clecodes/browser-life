// deno run --no-lock docs/nacre-2026-12-12/survey.ts
import {
  experiment,
  passage,
  advance,
  alter,
  WRITE,
  type Trial,
  type Control,
} from "../../apps/lab/src/nacre/protocol.ts";
import { openWater, lift, compare } from "../../apps/lab/src/nacre/water.ts";
import { tidepool } from "../../apps/lab/src/nacre/source.ts";
import { pairsOf } from "../../apps/lab/src/nacre/graph.ts";
const emit = (row: object) => console.log(JSON.stringify(row));
function score(w: Trial) {
  const r = passage(w);
  return [
    r.code,
    r.vertices,
    r.edges,
    r.rings,
    r.components,
    w.clipped,
    pairsOf(w.bed.bonds),
  ];
}
const first = Number(Deno.args[0] ?? 11),
  last = Number(Deno.args[1] ?? 74);
if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || last < first)
  throw Error("Invalid bounds");
const donor = tidepool();
for (let seed = first; seed <= last; seed++) {
  for (const code of [donor, "33", "2", "3"]) {
    const modes: Control[] =
      code.length === 1
        ? ["move"]
        : ["move", "stay", "scramble", "blank", "delay", "turn"];
    for (const mode of modes) {
      const n = mode === "move" && code.length === 2 ? 12 : 2;
      const w = experiment(code, seed, mode, n);
      const series = [score(w)];
      if (code === donor && mode === "move") {
        const sham = structuredClone(w),
          edit = structuredClone(w);
        const eligible = alter(edit.bed, edit.at);
        emit({
          seed,
          arm: "edit",
          eligible,
          edited: [score(edit), score(edit)],
          sham: [score(sham), score(sham)],
        });
      }
      while (series.length < n) series.push(score(w));
      emit({ seed, arm: mode, code, series });
    }
  }
  // Transfer the other donor's field at the first empty tick. No second swap.
  if (seed < 15) {
    const a = experiment(donor, seed),
      b = experiment("33", seed);
    for (let i = 0; i <= WRITE; i++) {
      advance(a);
      advance(b);
    }
    if (a.bed.units || b.bed.units) throw Error("Not empty");
    const normal = structuredClone(b);
    [a.bed.trace, b.bed.trace] = [b.bed.trace, a.bed.trace];
    for (let i = 0; i < 2; i++) {
      score(a);
      score(normal);
      for (const k of ["trace", "bonds", "degree", "salt"] as const)
        if (!a.bed[k].every((v, j) => v === normal.bed[k][j]))
          throw Error("Source leakage");
    }
  }
  const start = openWater(seed, 400);
  for (const mode of ["stay", "scramble"] as const) {
    const w = lift(start, seed, mode);
    const overlap = Array.from({ length: 2 }, () => {
      passage(w);
      return [
        ...compare(start.bonds, w.bed.bonds),
        w.clipped,
        pairsOf(w.bed.bonds),
      ];
    });
    emit({ seed, arm: "water", mode, start: pairsOf(start.bonds), overlap });
  }
}
