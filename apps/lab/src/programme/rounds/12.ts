import { mobile, type Copy } from "./06.ts";
import { schedule } from "./07.ts";
import {
  arms,
  END,
  gardens,
  type Rhythm,
  type Transfer,
} from "../rhythm-types.ts";
import { histogram, timing } from "../timing.ts";
import type { Spec } from "../measure.ts";

// A child can become a source only after release. A matching ID with a
// different birth stamp is a replacement, even on a same-tick repair.
const identity = (ids: number[], births: number[]) =>
  [...ids, ...births].join("/");
export function transfers() {
  const history: Transfer[] = [];
  const released = new Map<string, Transfer>();
  const siblings = new Map<string, Transfer[]>();
  const success = new Set<Transfer>();
  let repeatSource = 0,
    cohort = 0;
  function add(x: Transfer) {
    const mom = x.ids.slice(-6, -3),
      kid = x.ids.slice(-3);
    const id = identity(mom, x.parentBirths);
    if (x.depth > 1) {
      const prev = released.get(id);
      if (
        !prev ||
        prev.released !== x.previous ||
        x.first! <= prev.released ||
        prev.ids.join() !== x.ids.slice(0, -3).join()
      )
        throw Error("Missing continuous released parent");
      if (
        prev.released > END / 2 &&
        prev.released <= END - 384 &&
        x.released <= prev.released + 384
      )
        success.add(prev);
    }
    if (x.released > END / 2 && x.released <= END - 384) cohort++;
    const other = siblings.get(id) ?? [];
    if (
      x.released > END / 2 &&
      other.some(
        (a) =>
          a.released < x.first! &&
          a.ids.slice(-3).every((g) => !kid.includes(g)),
      )
    )
      repeatSource++;
    other.push(x);
    siblings.set(id, other);
    const child = identity(kid, x.births);
    if (released.has(child)) throw Error("Duplicate child");
    released.set(child, x);
    history.push(x);
  }
  return {
    history,
    add,
    metrics: () => ({
      repeatSource,
      cohort,
      again: success.size,
      chance: cohort ? success.size / cohort : 0,
    }),
  };
}
const bank = new Map<string, number[]>();
function mixture(seed: number, training: string) {
  const k = seed + "/" + training;
  if (!bank.has(k)) {
    const g = rhythm(seed, training);
    for (let i = 0; i < END; i++) g.step();
    g.check();
  }
  return bank.get(k)!.slice();
}
export function rhythm(
  seed: number,
  arm: string,
  displayEvery = 1,
  omit?: { tick: number; port: number },
): Rhythm {
  if (![...arms, ...gardens].some((a) => a === arm))
    throw Error("Unknown timing policy");
  if (omit && arm !== "evolve")
    throw Error("A single mutation can be suppressed only in the evolving run");
  const garden = arm.startsWith("garden");
  const water = garden ? seed + 100000 : seed;
  const mix =
    arm === "gardenEvolved"
      ? mixture(seed, "evolve")
      : arm === "gardenRandom"
        ? mixture(seed, "random")
        : undefined;
  const timer = timing(water, arm, schedule(water, "periodic", END), mix, omit);
  const { bed, rules, codes, rung, until, retry, partner } = timer;
  const counts = transfers();
  let earlyDose = 0;
  const mid = { midH: 0, midR: 0, midL: 0 };
  function onCopy(x: Copy) {
    const links = x.ids.slice(-3, -1);
    const values = (v: Int32Array) => links.map((u) => v[u]);
    counts.add({
      ...x,
      parentCodes: values(timer.parentCodes),
      childCodes: values(timer.childCodes),
      births: values(bed.at().birth),
      parentBirths: values(timer.parentBirths),
      repaired: values(timer.repaired).map(Boolean),
      pinned: values(bed.assistedBy).map(Boolean),
    });
  }
  const loss = new Uint8Array(385).fill(5);
  const sim = mobile(water, {
    end: END,
    displayEvery,
    loss: () => loss,
    rung,
    surface: rules,
    onCopy,
    inspect(f) {
      if (f.t % 192 === 0) {
        const a = bed.account();
        if (f.t === END / 2) {
          earlyDose = a.dose;
          const r: Record<string, number> = timer.counters();
          mid.midH = r.longH;
          mid.midR = r.longR;
          mid.midL = r.longL;
        }
        if (!omit && f.t === END && (arm === "evolve" || arm === "random"))
          bank.set(seed + "/" + arm, histogram(codes));
      }
    },
  });
  return {
    ...sim,
    types: sim.types!,
    history: counts.history,
    contacts: bed.at(),
    codes,
    until,
    retry,
    partner,
    rails: bed.rails,
    charge: bed.charge,
    check() {
      sim.check();
      const a = timer.counters();
      if (a.residual || a.timingCost > a.spent || a.repairs > a.repairPaid)
        throw Error("Timing ledger");
    },
    extras() {
      const a = timer.counters(),
        b = sim.extras!(),
        lateDose = sim.w.sea.t > END / 2 ? a.dose - earlyDose : 0;
      return {
        ...b,
        ...a,
        ...counts.metrics(),
        ...mid,
        lateDose,
        efficiency: lateDose ? (1e6 * b.serial) / lateDose : 0,
      };
    },
  };
}
export const spec: Spec = {
  name: "Rhythm",
  question:
    "Can a strand inherit when to hold, repair and let go, then build again?",
  arms: [...arms, ...gardens],
  contrasts: [
    ...arms.slice(1).map((a) => ["evolve", a] as [string, string]),
    ["gardenEvolved", "gardenRandom"],
    ["gardenEvolved", "gardenFounder"],
  ],
  first: 32001,
  n: 32,
  create: rhythm,
  sampled: rhythm,
};
