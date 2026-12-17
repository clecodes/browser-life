// Post-injury variant of ../plateau-access/assay.ts. Keep that frozen run unchanged.
import { clusters, expand, forks, parent } from "./fork.ts";
import { encodeCheckpoint, isLiving, stateHash } from "@bl/schema";
// Single-tile specialization of packages/search/src/evaluate.ts for matched seeds.
import {
  clampLesionRadius,
  cloneState,
  ledgerResidual,
  totalsOf,
  type WorldState,
} from "@bl/schema";
import { census, individuals, Tracker } from "@bl/metrics";
import { applyLesion, RefSim } from "@bl/sim-ref";
import type { EvalEvidence, Evaluation } from "@bl/search";
import {
  RecoveryObserver,
  type Target,
  validateObservation,
} from "../recovery-accessibility/observer.ts";
import { batch } from "../plateau-access/batch.ts";
import { genome, initial, keys, pairs } from "../plateau-access/protocol.ts";
const input = (s: WorldState) => ({
  cfg: s.cfg,
  step: s.step,
  cells: s.cells,
  genomeHead: s.genome.subarray(0, 4 * 4096),
});
const mass = (s: WorldState) => {
  const m = totalsOf(s.cfg, s.cells);
  return Number(m.B + m.P);
};
const delta = (x: number, y: number) =>
  Math.min(Math.abs(x - y), 64 - Math.abs(x - y));
function target(s: WorldState): Target | null {
  const c = census(input(s)),
    k =
      individuals(c, { threshold: 48, minMass: 128 }).sort((a, b) =>
        b.mass - a.mass
      )[0];
  if (!k) return null;
  const cells = Array.from(c.labels.keys()).filter((i) =>
    c.labels[i] === k.idx
  );
  const t: Target = { tile: 0, idx: k.idx, mass: k.mass, cells, lesion: null };
  if (cells.length < 4) return t;
  const d = (i: number, j: number) =>
    delta(i % 64, j % 64) ** 2 +
    delta(Math.floor(i / 64), Math.floor(j / 64)) ** 2;
  const mid = Math.round(k.cy) * 64 + Math.round(k.cx);
  const center = cells.reduce((a, b) => d(b, mid) > d(a, mid) ? b : a);
  const covered = (r: number) =>
    cells.filter((i) => d(i, center) <= r * r).length;
  let radius = 1;
  while (
    radius < clampLesionRadius(s.cfg, 64) && covered(radius) < .3 * cells.length
  ) radius++;
  if (covered(radius) >= .25 * cells.length) t.lesion = { center, radius };
  return t;
}
function injure(s: WorldState, l: Target["lesion"]) {
  const sim = new RefSim(cloneState(s));
  if (l) applyLesion(sim, l.center % 64, Math.floor(l.center / 64), l.radius);
  return sim.state;
}
type Phase = Extract<EvalEvidence, { kind: "state" }>["phase"];
export async function assay(
  device: GPUDevice,
  seed: number,
  save: (id: number, bytes: Uint8Array) => Promise<void>,
) {
  const roots = clusters.map((c) => initial(seed, genome([c])));
  const start = expand(roots);
  const observers = start.map(() => new RecoveryObserver());
  const divergence: Record<string, (number | null)[]> = {};
  async function mark(phase: Phase, states: WorldState[]) {
    for (const [i, state] of states.entries()) {
      await observers[i].observe({ kind: "state", phase, state });
    }
  }
  async function branch(
    phase: Phase,
    states: WorldState[],
    steps: number,
    cadence = steps,
    visit?: (s: WorldState, i: number) => Promise<void>,
  ) {
    const sim = await batch(
      device,
      states,
      phase === "grown" ? [[0, 1]] : pairs,
    );
    let out: WorldState[] = [];
    for (let t = cadence; t <= steps; t += cadence) {
      await sim.run(cadence);
      out = await sim.snapshots(t === steps);
      if (visit) { for (const [i, s] of out.entries()) await visit(s, i); }
    }
    const d = await sim.finish();
    if (phase !== "grown") divergence[phase] = d;
    await mark(phase, phase === "grown" ? expand(out) : out);
    return out;
  }
  await mark("initial", start);
  const stats = roots.map(() => ({
    tracker: new Tracker({ threshold: 48, minMass: 128 }),
    last: new Map<number, number[]>(),
    repro: 0,
    dist: 0,
    n: 0,
  }));
  const parents = await branch("grown", roots, 3000, 100, async (s, i) => {
    const a = stats[i];
    for (const e of a.tracker.update(census(input(s)))) {
      if (
        (e.kind === "fission" || e.kind === "birth") &&
        a.tracker.alive.has(e.kind === "fission" ? e.parent : e.id)
      ) a.repro++;
    }
    for (const v of a.tracker.alive.values()) {
      const prev = a.last.get(v.id);
      if (prev) {
        a.dist += Math.hypot(delta(v.cx, prev[0]), delta(v.cy, prev[1]));
        a.n++;
      }
      a.last.set(v.id, [v.cx, v.cy]);
    }
  });
  const grown = expand(parents);
  const plans = parents.map(target);
  const sources = parents.map((s, i) => injure(s, plans[i]?.lesion ?? null));
  for (const [i, s] of sources.entries()) {
    await save(clusters[i], encodeCheckpoint(s));
  }
  const regen = forks(sources);
  const intact = forks(parents);
  const tile = await branch(
    "tile-lesion-end",
    forks(parents.map((s) => injure(s, { center: 2080, radius: 19 }))),
    2000,
  );
  const targets = expand(plans);
  for (const [i, t] of targets.entries()) {
    await observers[i].observe({ kind: "targets", targets: t ? [t] : [] });
  }

  await mark("regen-start", regen);
  const watch = regen.map((s, i) => {
    const t = targets[i], c = census(input(s));
    const tracker = new Tracker({ threshold: 48, minMass: 128 });
    tracker.update(c);
    const votes = new Map<number, number>();
    for (const j of t?.cells ?? []) {
      const l = c.labels[j];
      if (l >= 0) votes.set(l, (votes.get(l) ?? 0) + 1);
    }
    const best = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0];
    const id =
      t?.lesion && best !== undefined && c.components[best].mass <= .8 * t.mass
        ? tracker.idOf(best)
        : undefined;
    return { tracker, id };
  });
  const baseline = totalsOf(start[0].cfg, start[0].cells);
  await branch("regen-end", regen, 2000, 25, async (s, i) => {
    if (
      totalsOf(s.cfg, s.cells).matter !== baseline.matter ||
      ledgerResidual(baseline, s) !== 0n
    ) throw Error("census balance");
    if (s.step % 50 === 0) watch[i].tracker.update(census(input(s)));
    await observers[i].observe({ kind: "regen-census", input: input(s) });
  });
  const dark = await branch(
    "dark-end",
    intact.map((s) => ({
      ...s,
      cfg: { ...s.cfg, lightBase: 0, lightAmp: 0, seasonAmp: 0 },
    })),
    2000,
  );
  const light = await branch("light-end", intact, 2000);
  const cases = grown.map((s, i) => {
    const before = mass(s),
      inds = individuals(census(input(s)), { threshold: 48, minMass: 128 }),
      a = stats[parent(i)];
    const alive = before > 0 && inds.length > 0;
    const recovery = alive ? Math.min(1, mass(tile[i]) / before) : 0;
    const { id, tracker } = watch[i];
    const ev: Evaluation = {
      survived: +alive,
      recovered: +(alive && recovery >= .9),
      lightDependent: +(alive && mass(dark[i]) < .1 * before &&
        mass(light[i]) >= .5 * before),
      reps: 1,
      individuals: inds.length,
      meanMass: inds.length
        ? inds.reduce((v, k) => v + k.mass, 0) / inds.length
        : 0,
      speed: a.n ? a.dist / a.n : 0,
      mass: before,
      recovery,
      reproduction: a.repro,
      regenerated: +(alive && id !== undefined &&
        (tracker.alive.get(id)?.mass ?? 0) >= .9 * targets[i]!.mass),
    };
    const o = observers[i].finish(ev);
    validateObservation(o);
    return { o, ev };
  });
  return {
    seed,
    keys,
    pairs,
    divergence,
    cases,
    sources: sources.map((s) => ({
      hash: stateHash(s),
      living: Array.from({ length: 4096 }, (_, i) => +isLiving(s, i)).reduce(
        (a, b) => a + b,
        0,
      ),
    })),
  };
}
