import { Study, measure } from "../../apps/lab/src/succession/study.ts";
import type { Settings } from "../../apps/lab/src/succession/weather.ts";
type Options = Omit<Settings, "seed">;

export const arms: Record<string, Options> = {
  inherit: {},
  sham: { arm: "sham" },
  blocked: { arm: "blocked" },
  transient: { arm: "transient" },
  revert: { arm: "revert" },
  redraw: { arm: "redraw" },
  freeze: { arm: "freeze" },
  shuffle: { arm: "shuffle" },
  fixed: { arm: "fixed" },
  inert: { arm: "inert" },
  resetLinks: { arm: "resetLinks" },
  resetSignals: { arm: "resetSignals" },
  calm: { calm: true },
  calmOff: { calm: true, arm: "blocked" },
  full: { full: true },
  fullOff: { full: true, arm: "blocked" },
  fast: { period: 173 },
  fastOff: { period: 173, arm: "blocked" },
  unsplit: { noSplit: true },
  unsplitOff: { noSplit: true, arm: "blocked" },
};

export function runArm(seed: number, name: string, shared = false) {
  const base =
    name === "independent"
      ? "inherit"
      : name === "independentOff"
        ? "blocked"
        : name;
  if (!Object.hasOwn(arms, base)) throw Error("Unknown treatment " + name);
  const study = new Study({
    seed,
    ...arms[base],
    shared: shared && base === name,
  });
  return study;
}

export function score(study: Study, shared = false) {
  const row = measure(study);
  if (shared) {
    const ms = study.rims;
    for (const [i, fields] of row.depth.entries()) {
      const at = ms.filter((m) => m.stage === i);
      const founders = new Set(at.map((m) => m.id));
      let balanced = 0;
      for (const id of founders) {
        const family = at.filter((m) => m.id === id);
        balanced += family.reduce((n, m) => n + m.bits, 0) / family.length;
      }
      fields.push(
        founders.size,
        balanced,
        at.filter((m) => m.bits === 6).length,
      );
    }
  }
  return row;
}

export function trialRow(seed: number, names: string[], shared = false) {
  const runs: Record<string, ReturnType<typeof measure>> = {};
  for (const name of names) {
    runs[name] = score(runArm(seed, name, shared).run(), shared);
  }
  return shared ? { seed, shared, runs } : { seed, runs };
}
if (import.meta.main) {
  const [lo, hi, ...names] = Deno.args;
  if (!Number.isInteger(+lo) || !Number.isInteger(+hi) || +hi < +lo)
    throw Error("Supply first and last seed, inclusive");
  const shared = names[0] === "--shared";
  if (shared) names.shift();
  for (let seed = +lo; seed <= +hi; seed++)
    console.log(
      JSON.stringify(
        trialRow(seed, names.length ? names : Object.keys(arms), shared),
      ),
    );
}
