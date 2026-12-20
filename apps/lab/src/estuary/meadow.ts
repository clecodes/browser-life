import { H, W, sin, clip } from "../tidepool/water.ts";
import type { Grain, Node } from "./pool.ts";

export const groves = [1216, W / 2, W - 1216];
export const dusk = 15680;
// Always exclude the outer water tile, including in the two shifted layouts.
export function strips(shift = 0) {
  return groves.map((x) => ({
    left: Math.max(512, x + shift - 480),
    right: Math.min(W - 512, x + shift + 480),
  }));
}
const centre = strips();
const left = strips(-480);
const right = strips(480);
function inside(p: Sample, zones: ReturnType<typeof strips>) {
  return (
    p.y >= 512 &&
    p.y < 1792 &&
    zones.some((z) => p.x >= z.left && p.x < z.right)
  );
}
export function stripSide(p: Sample) {
  return inside(p, left) ? 0 : inside(p, right) ? 1 : -1;
}
export function inGrove(p: { x: number; y: number }) {
  return inside(p, centre);
}
export const slots = 11;
export const reach = 152;
export type MeadowOptions = {
  even?: boolean;
  shift?: -480 | 480;
  silent?: boolean;
  darkAfter?: number;
  releaseAfter?: number;
};

export function cushion(a: number, limit: number) {
  return Math.round(
    (Math.max(0, 228 - a) - Math.max(0, a - (limit - 229))) / 9,
  );
}

export type Site = {
  x: number;
  y: number;
  grain?: Grain;
  since: number;
  index: number;
};
type Sample = { x: number; y: number };
const bin = (p: Sample) => 1 + (p.x >> 8) + 28 * (1 + (p.y >> 8));
const offsets = [-29, -28, -27, -1, 0, 1, 27, 28, 29];

// The support is substrate. Each blade is a reference to exactly one grain
// still in the particle ledger. Empty sockets cannot feed, charge or seed.
export function meadow(even = false, shift = 0) {
  const stands = Array.from({ length: 9 }, (_, i) => {
    const x = even
      ? 768 + i * 640
      : groves[Math.floor(i / 3)] + shift + ((i % 3) - 1) * 222;
    return {
      x,
      y: 0,
      blades: Array.from({ length: slots }, (_, j): Site => ({
        x,
        y: 130 + 148 * j,
        index: i * slots + j,
        since: 0,
      })),
    };
  });
  const vacancies = Array.from({ length: 448 }, () => [] as Site[]);
  const bound = new Map<Grain, Site>();
  const bites: {
    tick: number;
    x: number;
    y: number;
    cell: Node;
    index: number;
    kind: number;
  }[] = [];
  let recruited = 0,
    grazed = 0,
    released = 0;
  function prepare(t: number, flow: (p: Sample) => number, enabled: boolean) {
    while (bites.length && t - bites[0].tick >= 14) bites.shift();
    if (!enabled) {
      if (bound.size) {
        released += bound.size;
        for (const site of bound.values()) site.grain = undefined;
        bound.clear();
      }
      return;
    }
    // Sample the local current at the previous stem. A segment bends by
    // at most 35 units per 148 units of rise. Recruitment sees the previous
    // occupancy, so a growth front can advance at most one socket per step.
    for (const bucket of vacancies) bucket.length = 0;
    for (const [i, stem] of stands.entries()) {
      let x = stem.x;
      for (const [j, site] of stem.blades.entries()) {
        x += clip(
          2 * flow(site) +
            ((i % 3) - 1) * 8 +
            Math.round((9 * sin(t * 2 + i * 79 - j * 18)) / 1024),
          -35,
          35,
        );
        site.x = x;
        if (site.grain) {
          site.grain.x = x;
          site.grain.y = site.y;
        } else if (
          !j ||
          stem.blades[j - 1].grain ||
          stem.blades[j + 1]?.grain
        ) {
          vacancies[bin(site)].push(site);
        }
      }
    }
  }
  function attach(p: Grain, t: number) {
    const b = bin(p);
    let best: Site | undefined,
      dd = reach * reach;
    for (const offset of offsets)
      for (const site of vacancies[b + offset]) {
        if (site.grain) continue;
        const d = (site.x - p.x) ** 2 + (site.y - p.y) ** 2;
        if (d < dd) {
          best = site;
          dd = d;
        }
      }
    if (!best) return;
    bound.set(p, best);
    best.grain = p;
    best.since = t;
    p.x = best.x;
    p.y = best.y;
    recruited++;
  }
  function graze(p: Grain, cell: Node, tick: number) {
    const site = bound.get(p);
    if (!site) return;
    site.grain = undefined;
    bound.delete(p);
    grazed++;
    bites.push({ tick, x: p.x, y: p.y, cell, index: site.index, kind: p.kind });
    return site;
  }
  function check(grains: Grain[]) {
    if (recruited - grazed - released !== bound.size)
      throw Error("meadow balance");
    let count = 0;
    for (const p of grains) {
      const site = bound.get(p);
      if (!site) continue;
      if (
        site.grain !== p ||
        p.x !== site.x ||
        p.y !== site.y ||
        site.y >= H ||
        p.x < 0 ||
        p.x >= W
      )
        throw Error("misplaced blade");
      count++;
    }
    if (count !== bound.size) throw Error("missing blade");
  }
  return {
    stands,
    bites,
    bound,
    prepare,
    attach,
    graze,
    check,
    get recruited() {
      return recruited;
    },
    get grazed() {
      return grazed;
    },
    get released() {
      return released;
    },
  };
}
