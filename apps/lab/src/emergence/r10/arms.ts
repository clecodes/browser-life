// The four tanks of round 10, in one place, so that the panel, the page
// and the tests all start the same tank. Every one is Veer's world: plants,
// no light-catching, a lift of 16 for every body. They differ in the
// founders' mouth and in what may mutate.
import { FOUNDER, world, type Genome, type Probe } from "./model.ts";

export const ARMS: Record<string, { mouth: number; mutate: boolean; fixed: (keyof Genome)[]; copy: boolean }> = {
  usual: { mouth: FOUNDER.mouth, mutate: true, fixed: [], copy: true },
  narrow: { mouth: 9, mutate: true, fixed: [], copy: true },
  locked: { mouth: 9, mutate: true, fixed: ["mouth"], copy: true },
  still: { mouth: 9, mutate: false, fixed: [], copy: false },
};
export const tankOf = (seed: number, arm: string, probe: Probe = {}) => {
  const A = ARMS[arm];
  if (!A) throw Error("No such arm: " + arm);
  return world(seed, { arm: "inert", bud: false, sink: 0, mutate: A.mutate, fixed: [...A.fixed], founders: [{ genome: { ...FOUNDER, mouth: A.mouth }, count: 160 }], probe });
};
