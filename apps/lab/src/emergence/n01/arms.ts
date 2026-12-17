// The mirror arm: the first experiment after the ten rounds. Kin's world
// with no rule changed, and one new tank beside two of Kin's own. In
// `mirror` the founders have a mouth of 9 and the mouth is the only
// inherited number that may change. It is the mirror of Kin's `locked`,
// where everything may change but the mouth. The panel, the page and the
// tests all start their tanks here.
import { ARMS as KIN, tankOf as kinTank } from "../r10/arms.ts";
import { FOUNDER, RANGE, world, type Genome, type Probe } from "../r10/model.ts";

// Every inherited number the model has, but the mouth. Worked out from the
// model's own list, so a number added there later is held here too.
export const OTHERS = (Object.keys(RANGE) as (keyof Genome)[]).filter((name) => name !== "mouth");

export const ARMS: Record<string, { mouth: number; mutate: boolean; fixed: (keyof Genome)[]; copy: boolean }> = {
  mirror: { mouth: 9, mutate: true, fixed: OTHERS, copy: true },
  // Kin's own two, the same objects.
  narrow: KIN.narrow,
  locked: KIN.locked,
};
export const tankOf = (seed: number, arm: string, probe: Probe = {}) => {
  const A = ARMS[arm];
  if (!A) throw Error("No such arm: " + arm);
  // Kin's tanks are started by Kin's own file.
  if (KIN[arm] === A) return kinTank(seed, arm, probe);
  return world(seed, { arm: "inert", bud: false, sink: 0, mutate: A.mutate, fixed: [...A.fixed], founders: [{ genome: { ...FOUNDER, mouth: A.mouth }, count: 160 }], probe });
};
