import { key } from "../tidepool/water.ts";
import { sources } from "./sources.ts";
import type { Genes, Mode } from "./model.ts";

export function crossing(
  seed: number,
  mode: Mode,
  ancestor: Genes,
  sham = false,
) {
  const source = (seed + 3) % 4,
    side = +(mode === "off" || mode === "redraw");
  const pool = sources[source].filter((d) => d.genes.b > 0);
  const origin = key(seed, 92, 715) % pool.length;
  const slots = Array.from({ length: 36 }, (_, i) => {
    const donor = pool[(origin + (i >> 1)) % pool.length];
    const intact = i % 2 === side;
    return {
      donor: donor.id,
      amount: donor.genes.b,
      intact,
      genes: {
        ...(mode === "clone" || mode === "redraw" ? ancestor : donor.genes),
        b: intact && !sham ? donor.genes.b : 0,
      },
    };
  });
  return { source: 1801 + source, slots, side };
}
