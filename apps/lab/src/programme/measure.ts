import type { World } from "../wake/watch.ts";
import type { Change } from "../wake/physics.ts";
import { clusters } from "./clusters.ts";
export { clusters };
export type Sim = {
  w: World;
  end: number;
  step: () => Change;
  check: () => void;
  types?: Uint8Array;
  copy?: () =>
    | { released: number; ids: number[]; formed: number; depth: number }
    | undefined;
  crossing?: () => number[][];
  crossed?: () => number | undefined;
  trail?: () => string;
  marks?: () => Map<number, string>;
  caption?: () => string;
  extras?: () => Record<string, number>;
};
export type Spec = {
  name: string;
  question: string;
  moment?: [string, number];
  arms: string[];
  contrasts: [string, string][];
  first: number;
  n: number;
  create: (seed: number, arm: string) => Sim;
  sampled?: (seed: number, arm: string, stride: number) => Sim;
};
export function census(w: World) {
  const list = clusters(w);
  const cyclic = list.filter((g) => g.cycles > 0);
  const multi = list.filter((g) => g.cycles >= 2);
  return {
    live: w.bonds.size,
    groups: list.length,
    cyclic: cyclic.length,
    multi: multi.length,
    largest: list.reduce((n, g) => Math.max(n, g.edges.length), 0),
    productive: multi.filter((g) => g.oldest >= 96 && g.youngest < 48).length,
    integrated: multi.filter((g) => g.integrated).length,
    cycles: list.reduce((n, g) => n + g.cycles, 0),
    hexShare: cyclic.filter((g) => g.hex).length / (cyclic.length || 1),
    small: list.filter((g) => g.edges.length <= 5).length,
    medium: list.filter((g) => g.edges.length >= 6 && g.edges.length <= 12)
      .length,
    large: list.filter((g) => g.edges.length >= 13).length,
    oldest: list.reduce((n, g) => Math.max(n, g.oldest), 0),
  };
}
export function observe(spec: Spec, seed: number, arm: string) {
  const sim = spec.sampled?.(seed, arm, 48) ?? spec.create(seed, arm);
  const result: Record<string, number> = {};
  const n = sim.end / 96;
  if (!Number.isInteger(n)) throw Error("Unequal time windows");
  for (let i = 1; i <= sim.end; i++) {
    const log = sim.step();
    const prefix = i <= sim.end / 2 ? "early_" : "";
    const add = (k: string, v: number) => {
      result[prefix + k] = (result[prefix + k] ?? 0) + v;
    };
    add("births", log.joined.length);
    add("breaks", log.broken.length);
    add("fired", log.flashes.length);
    add("signals", log.lit.size);
    if (i % 48 === 0)
      for (const [k, v] of Object.entries(census(sim.w))) add(k, v / n);
  }
  sim.check();
  return { ...result, ...sim.extras?.() };
}
