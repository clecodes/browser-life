import { mobile, type Copy } from "./06.ts";
import { schedule } from "./07.ts";
import { transfers } from "./12.ts";
import { END } from "../rhythm-types.ts";
import {
  policies,
  type Fledge,
  type FledgeTransfer,
  type Policy,
  type Options,
} from "../fledge-types.ts";
import { maturation } from "../maturation.ts";
import { timing } from "../timing.ts";
import type { Spec } from "../measure.ts";

export function fledge(
  seed: number,
  arm: string,
  displayEvery = 1,
  options: Options = {},
): Fledge {
  if (!policies.some((a) => a === arm)) throw Error("Unknown Fledge policy");
  const gate = maturation(seed, arm as Policy, options);
  const timer = timing(
    seed,
    "evolve",
    schedule(seed, "periodic", END),
    undefined,
    undefined,
    gate,
  );
  const { bed, rules, codes, rung, until, retry, partner } = timer;
  const counts = transfers();
  const history: FledgeTransfer[] = [];
  let earlyDose = 0,
    committedPairs = 0,
    earlyPairs = 0,
    continued = 0;
  function onCopy(x: Copy) {
    const links = x.ids.slice(-3, -1);
    const values = (v: ArrayLike<number>) => links.map((u) => v[u]);
    const offers = links.map((u) => ({ ...gate.live[u]! }));
    const transfer: FledgeTransfer = {
      ...x,
      offers,
      sourceReady: links.map((u) => gate.sourceReady[u]),
      parentCodes: values(timer.parentCodes),
      childCodes: values(codes),
      births: values(bed.at().birth),
      parentBirths: values(timer.parentBirths),
      repaired: values(timer.repaired).map(Boolean),
      pinned: values(bed.assistedBy).map(Boolean),
    };
    for (const [i, p] of offers.entries()) {
      if (
        p.u !== links[i] ||
        p.born !== transfer.births[i] ||
        p.discarded ||
        p.x !== x.ids.at(i - 6) ||
        p.y !== x.ids.at(i - 5) ||
        (p.committed ? p.next : p.old) !== codes[p.u]
      )
        throw Error("Unverified proposal");
    }
    if (x.released > END / 2) {
      if (offers.every((p) => p.committed)) {
        committedPairs++;
        if (offers.every((p) => p.committed < x.released)) earlyPairs++;
      } else if (arm !== "timer") throw Error("Uncommitted release");
      if (x.depth >= 2 && transfer.sourceReady.every(Boolean)) continued++;
    }
    counts.add(transfer);
    history.push(transfer);
  }
  const loss = new Uint8Array(385).fill(5);
  const sim = mobile(seed, {
    end: END,
    displayEvery,
    loss: () => loss,
    rung,
    surface: rules,
    onCopy,
    inspect(f) {
      if (f.t === END / 2) earlyDose = bed.account().dose;
    },
  });
  function extras() {
    const a = timer.counters(),
      b = sim.extras!();
    const lateDose = sim.w.sea.t > END / 2 ? a.dose - earlyDose : 0;
    return {
      ...a,
      ...b,
      ...gate.metrics(),
      ...counts.metrics(),
      committedPairs,
      earlyPairs,
      continued,
      lateDose,
      efficiency: lateDose ? (1e6 * b.serial) / lateDose : 0,
    };
  }
  return {
    ...sim,
    types: sim.types!,
    history,
    contacts: bed.at(),
    codes,
    until,
    retry,
    partner,
    rails: bed.rails,
    charge: bed.charge,
    pending: gate.pending,
    events: gate.events,
    extras,
    check() {
      sim.check();
      const a = timer.counters(),
        g = gate.metrics();
      if (
        a.residual ||
        a.timingCost > a.spent ||
        a.repairs > a.repairPaid ||
        g.proposals !== a.guided ||
        g.proposals !== a.writes + g.open + g.discarded
      )
        throw Error("Fledge ledger");
    },
  };
}
export const spec: Spec = {
  name: "Fledge",
  question:
    "Can waiting for separation before passing on a rule help a strand build again?",
  arms: [...policies],
  contrasts: policies.slice(1).map((a) => ["local", a] as [string, string]),
  first: 33001,
  n: 128,
  create: fledge,
  sampled: fledge,
};
