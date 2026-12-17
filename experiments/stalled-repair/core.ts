import {
  cellCount,
  clampLesionRadius,
  cloneState,
  encodeGenome,
  G,
  type Genome,
  genomeFromHex,
  isLiving,
  ledgerResidual,
  stateHash,
  totalsOf,
  validateState,
  type WorldState,
} from "@bl/schema";
import { applyLesion, RefSim } from "@bl/sim-ref";
import { census, individuals } from "@bl/metrics";
import {
  RemnantTrack,
  type Target,
} from "../recovery-accessibility/observer.ts";
import { initial } from "../plateau-access/protocol.ts";
import { batch } from "./batch.ts";
export const doc = "docs/autophage-2026-12-15/stalled-repair";
export type Source = {
  seed: number;
  hex: string;
  founderIndex: number;
  lineage: string;
  cells: number;
};
export const sources: Source[] = JSON.parse(
  await Deno.readTextFile(doc + "/backgrounds.json"),
);
export const root = (b: Source, seed: number) =>
  initial(seed, genomeFromHex(b.hex));
const input = (s: WorldState) => ({
  cfg: s.cfg,
  step: s.step,
  cells: s.cells,
  genomeHead: s.genome.subarray(0, 4 * 4096),
});
export const mass = (s: WorldState) => {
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
export function labelAt(s: WorldState, t: Target | null) {
  const c = census(input(s)), votes = new Map<number, number>();
  for (const i of t?.cells ?? []) {
    const id = c.labels[i];
    if (id >= 0) votes.set(id, (votes.get(id) ?? 0) + 1);
  }
  const label = [...votes].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0];
  return {
    c,
    label,
    remnant: label === undefined ? 0 : c.components[label].mass,
  };
}
export function wound(s: WorldState) {
  const t = target(s), hurt = injure(s, t?.lesion ?? null);
  const { remnant, label } = labelAt(hurt, t);
  const removed = (t?.cells ?? []).reduce(
    (v, j) =>
      v + s.cells[4096 + j] + s.cells[12288 + j] - hurt.cells[4096 + j] -
      hurt.cells[12288 + j],
    0,
  );
  const m = t?.mass ?? 0;
  const valid = !!t?.lesion && label !== undefined && m > 0 &&
    5 * removed >= m && 2 * removed <= m && 5 * remnant <= 4 * m;
  return {
    hurt,
    meta: {
      target: t,
      removed,
      remnant,
      valid,
      hash: stateHash(hurt),
      before: mass(s),
    },
  };
}
export type Meta = ReturnType<typeof wound>["meta"];
export function switchTo(s: WorldState, g: Genome) {
  const copy = cloneState(s), w = encodeGenome(g, 0, 1), n = cellCount(s.cfg);
  for (let i = 0; i < n; i++) {
    if (isLiving(s, i)) {
      for (let k = 0; k < G.W0; k++) {
        if (copy.genome[k * n + i] !== w[k]) {
          throw Error("noncontroller change");
        }
      }
      for (let k = G.W0; k < w.length; k++) copy.genome[k * n + i] = w[k];
    }
  }
  return copy;
}
function check(s: WorldState, base: ReturnType<typeof totalsOf>) {
  if (
    totalsOf(s.cfg, s.cells).matter !== base.matter ||
    ledgerResidual(base, s) !== 0n
  ) throw Error("ledger");
}
export async function advance(
  d: GPUDevice,
  start: WorldState[],
  steps: number,
) {
  const b = await batch(d, start, []);
  await b.run(steps);
  const end = await b.snapshots(true);
  await b.finish();
  for (const [i, s] of end.entries()) {
    const init = start[i], base = totalsOf(init.cfg, init.cells);
    check(s, { ...base, energy: base.energy + init.heatOut - init.lightIn });
    const errors = validateState(s);
    if (errors.length) throw Error(errors.join());
  }
  return end;
}
export async function intact(d: GPUDevice, start: WorldState[]) {
  const light = await advance(d, start, 2000);
  const dark = await advance(
    d,
    start.map((s) => ({
      ...s,
      cfg: { ...s.cfg, lightBase: 0, lightAmp: 0, seasonAmp: 0 },
    })),
    2000,
  );
  return light.map((s, i) => ({
    lit: mass(s),
    dark: mass(dark[i]),
    viable: 2 * mass(s) >= mass(start[i]) &&
      10 * mass(dark[i]) < mass(start[i]),
  }));
}
export async function repair(
  d: GPUDevice,
  start: WorldState[],
  meta: Meta[],
  pairs: number[][] = [],
  traces = false,
) {
  const sim = await batch(d, start, pairs);
  const tracks = start.map((s, i) => {
    const { c, label } = labelAt(s, meta[i].target),
      m = meta[i].target?.mass ?? 0;
    const base = totalsOf(s.cfg, s.cells);
    base.energy += s.heatOut - s.lightIn;
    return {
      base,
      m,
      normal: new RemnantTrack(c, label, m),
      fast: new RemnantTrack(c, label, m),
    };
  });
  let last: WorldState[] = [];
  for (let step = 25; step <= 2000; step += 25) {
    await sim.run(25);
    last = await sim.snapshots(step === 2000);
    for (const [i, s] of last.entries()) {
      const a = tracks[i];
      check(s, a.base);
      if (!meta[i].valid) continue;
      const c = census(input(s));
      a.fast.update(c);
      if (step % 50 === 0) a.normal.update(c);
    }
  }
  const differences = await sim.finish();
  const results = tracks.map(({ normal, fast, m }, i) => {
    const a = normal.result(),
      b = fast.result(),
      clean = meta[i].valid && a.recovered && b.recovered;
    const time = clean
      ? 50 * (2 + a.history.findLastIndex((h) => 10 * h.mass < 9 * m))
      : 2050;
    const reason = !meta[i].valid
      ? "invalid"
      : clean
      ? "recovery"
      : a.merged || b.merged
      ? "fusion"
      : a.lost || b.lost
      ? "lost"
      : "short";
    const end = last[i];
    const errors = validateState(end);
    if (errors.length) throw Error(errors.join());
    return {
      time,
      clean,
      reason,
      final: a.mass,
      hash: stateHash(end),
      trace: traces ? [a, b] : undefined,
    };
  });
  return { results, differences };
}
export type Result = Awaited<ReturnType<typeof repair>>["results"][number];
