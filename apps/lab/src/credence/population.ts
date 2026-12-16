import { key } from "../wake/water.ts";
import { late, releaseCounts } from "../succession/study.ts";
import { SWITCH, FORK } from "../imprint/memory.ts";
import {
  trustStudy,
  type Settings,
  type TrustStudy,
  type Transfer,
} from "./trust.ts";

export const ROUNDS = 8;
export const regimes = ["steady", "shifting"] as const;
export type Regime = (typeof regimes)[number];
export interface Bank {
  genes: number[];
  shadows: number[];
}
const eight = (fn: (i: number) => number) =>
  Array.from({ length: 8 }, (_, i) => fn(i));

// Independent balanced columns within a bank. The two climates receive
// exactly the same starting founders, and the same water seeds throughout.
export function start(id: number): Bank {
  function rules(base: number) {
    const shuffle = (offset: number) => {
      const seq = eight((i) => i);
      for (let j = 7; j > 0; j--) {
        const k = key(id, j, base + offset) % (j + 1);
        [seq[j], seq[k]] = [seq[k], seq[j]];
      }
      return seq;
    };
    const cap = shuffle(0),
      fade = shuffle(1),
      gain = shuffle(2);
    return eight(
      (i) => (cap[i] & 3) | ((fade[i] & 1) << 2) | ((gain[i] & 1) << 3),
    );
  }
  return { genes: rules(1000000), shadows: rules(1000010) };
}

const empty = () => ({
  active: Array(16).fill(0) as number[],
  silent: Array(16).fill(0) as number[],
});
function count(hist: ReturnType<typeof empty>, gene: number, shadow: number) {
  hist.active[gene]++;
  hist.silent[shadow]++;
}
function settle(
  id: number,
  round: number,
  migrants: Transfer[],
  initial: Bank,
) {
  if (!migrants.length) return initial;
  const draws = eight((i) =>
    Math.floor((key(id, round, 1000100 + i) * migrants.length) / 2 ** 32),
  );
  return {
    genes: draws.map((j) => migrants[j].gene),
    shadows: draws.map((j) => migrants[j].shadow),
  };
}
export function score(run: TrustStudy) {
  run.tank.check();
  const t = run.tide,
    c = t.counts,
    paid = c.joined + c.redirected;
  if (
    paid !== run.tank.connections.filter((o) => o.tick > SWITCH).length ||
    c.spent !== paid * 32 + 16 * c.braced ||
    t.missed !== 2 * (t.predictions - t.correct)
  )
    throw Error("Charge ledger mismatch");
  return {
    ...releaseCounts(run.rims.filter(late)),
    predictions: t.predictions,
    correct: t.correct,
    missed: t.missed,
    paid,
    mutations: t.transfers.filter((b) => b.gene !== b.parentGene).length,
    births: t.transfers.length,
  };
}

export function passage(
  id: number,
  round: number,
  regime: Regime,
  bank: Bank,
  neutral = false,
  foundersOnly = false,
) {
  const seed = id * 10 + round;
  const run = trustStudy({ seed, regime, ...bank, neutral }).run();
  const t = run.tide;
  const pool = empty(),
    depth = [empty(), empty(), empty()];
  // An optional dispersal-only intervention. The simulation above is unchanged.
  const migrants = t.transfers.filter(
    (b) => b.tick > FORK && (!foundersOnly || b.founder),
  );
  for (const b of migrants) count(pool, b.gene, b.shadow);
  if (!migrants.length)
    bank.genes.forEach((g, i) => count(pool, g, bank.shadows[i]));
  // Transmission depth is measured contact by contact. It does not require
  // that a six-sided ring was recovered by the independent observer.
  for (const b of t.transfers)
    if (b.depth >= 4 && b.depth <= 6)
      count(depth[b.depth - 4], b.gene, b.shadow);
  const lit = new Set(
    t.transfers
      .filter((b) => b.tick > SWITCH)
      .map((b) => b.tick * t.gene.length + b.edge),
  );
  let observers = 0,
    twice = 0,
    six = 0,
    fading = 0,
    conflicts = 0;
  for (const p of t.lessons) {
    if (!p.learned || !lit.has(p.born * t.gene.length + p.edge)) continue;
    observers += +(p.age === 48);
    twice += +(p.age === 96);
    six += +(p.age === 288);
    fading += +(p.age % 96 === 0 && p.weight !== 0);
    conflicts += +(p.weight * (p.rough === p.colour ? 1 : -1) < 0);
  }
  return {
    next: settle(id, round, migrants, bank),
    row: {
      seed,
      ...bank,
      ...score(run),
      pool,
      depth,
      rescued: !migrants.length,
      sourced: migrants.filter((b) => b.founder).length,
      observers,
      twice,
      six,
      fading,
      conflicts,
    },
  };
}
export function train(
  id: number,
  regime: Regime,
  neutral = false,
  foundersOnly = false,
) {
  let bank = start(id);
  const rows = [];
  for (let round = 1; round <= ROUNDS; round++) {
    const { row, next } = passage(
      id,
      round,
      regime,
      bank,
      neutral,
      foundersOnly,
    );
    rows.push(row);
    bank = next;
  }
  return { rows, bank };
}
export function population(id: number, neutral = false) {
  if (!Number.isSafeInteger(id) || id < 1 || id > 99999)
    throw Error("Invalid population ID");
  const steady = train(id, "steady", neutral),
    shifting = train(id, "shifting", neutral);
  const row = { id, steady: steady.rows, shifting: shifting.rows };
  if (neutral) return row;
  const test = (regime: Regime) => {
    const run = (cfg: Partial<Settings>) =>
      score(
        trustStudy({ seed: id * 10 + 9, regime, frozen: true, ...cfg }).run(),
      );
    return {
      steady: run({ genes: steady.bank.genes }),
      shifting: run({ genes: shifting.bank.genes }),
      steadySilent: run({ genes: steady.bank.shadows }),
      shiftingSilent: run({ genes: shifting.bank.shadows }),
      copy: run({ fixed: 3 }),
      local: run({ fixed: 0 }),
      swift: run({ fixed: 13 }),
    };
  };
  return {
    ...row,
    garden: { steady: test("steady"), shifting: test("shifting") },
  };
}
