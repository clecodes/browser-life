import { key, link, points, shift, site, X, Y } from "../wake/water.ts";
import { join, water } from "../wake/physics.ts";
import { phase } from "../haven/garden.ts";

export type Start = "all" | "mixed" | "none";
export interface Trial {
  seed: number;
  perLayer?: 0 | 1 | 2 | 3;
  start?: Start;
  mode?:
    "on" | "off" | "inert" | "early" | "once" | "earlyInert" | "sham" | "pin";
  hazard?: number;
  q?: number;
  rate?: number;
  still?: boolean;
  noSplit?: boolean;
  noFilm?: boolean;
  stormNoise?: boolean;
  mutate?: boolean;
  redraw?: boolean;
}
export const MIX = 72,
  END = 1500;
export interface Founder {
  sites: number[];
  edges: number[];
  grains: number[];
  bit: number;
}

export function scatter(cfg: Trial) {
  const { seed, perLayer = 2, start = "all" } = cfg;
  const s = water(seed, "flow", phase(seed));
  const founders: Founder[] = [];
  // Draw centres independently, conditioned on no shared grain or immediate
  // contact. No connector or orientation is ever sampled as part of a start.
  for (let h = 1; h <= 4; h++)
    for (let j = 0; j < perLayer; j++) {
      let attempt = 0;
      for (;;) {
        if (++attempt > 2048) throw Error("Failed to find separated centres");
        const flat = key(seed, attempt, 400000 + h * 8 + j) % (X * Y);
        const c = site(flat % X, Math.floor(flat / X), h);
        const rim = Array.from({ length: 6 }, (_, d) => shift(c, d));
        if (
          rim.some(
            (i) => s.degree[i] || points[i].near.some((v) => s.degree[v]),
          )
        )
          continue;
        const contacts = rim
          .map((i, d) => link(i, rim[(d + 1) % 6]))
          .sort((a, b) => a - b);
        for (const k of contacts)
          if (!join(s, k)) throw Error("Invalid starting contact");
        founders.push({
          sites: rim,
          edges: contacts,
          grains: rim.map((i) => s.grain[i]),
          bit: +(start !== "none"),
        });
        break;
      }
    }
  if (start === "mixed") {
    const order = founders
      .map((_, i) => i)
      .sort((a, b) => key(seed, 0, 410000 + a) - key(seed, 0, 410000 + b));
    for (const i of order.slice(0, order.length / 2)) founders[i].bit = 0;
  }
  return { s, founders };
}
