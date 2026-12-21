// The pair arm: the mouth and the dividing size are free, and nothing else a
// body inherits may change. The mirror arm (../n01/arms.ts) freed the mouth
// alone, which made hunters in every tank and kept them in none by the
// panel’s test. No rule of the world is changed. The panel, the page and the
// test all start this tank here.
import { FOUNDER, RANGE, world, type Genome, type Probe } from "../r10/model.ts";

export const FREE: readonly (keyof Genome)[] = ["mouth", "adult"];
// Worked out from the model’s own list, so a number added there later is held here too.
export const HELD = (Object.keys(RANGE) as (keyof Genome)[]).filter((name) => !FREE.includes(name));

export const ARMS: Record<string, { mouth: number; mutate: boolean; fixed: (keyof Genome)[]; copy: boolean }> = {
  pair: { mouth: 9, mutate: true, fixed: HELD, copy: true },
};
export const tankOf = (seed: number, arm: string, probe: Probe = {}) => {
  const A = ARMS[arm];
  if (!A) throw Error("No such arm: " + arm);
  return world(seed, { arm: "inert", bud: false, sink: 0, mutate: A.mutate, fixed: [...A.fixed], founders: [{ genome: { ...FOUNDER, mouth: A.mouth }, count: 160 }], probe });
};
