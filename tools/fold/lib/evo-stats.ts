// Fold world: S4 (heredity and division) and S5 (evolution) bar logic, docs/fold-2026-12-15/BARS.md as amended.
// Pure functions over plain arrays, plus evaluateS4/evaluateS5 that stream run directories through an injected line
// reader, so tools/fold/evo.ts is a thin Deno CLI and vitest can run the same code under node.
//
// Choices made where BARS left room (also listed in evo.ts's header):
// - A bar written "on at least 3 of 4 seeds" is 3 of 4 fixed: PASS with 3 true seeds, FAIL when true plus unknown
//   (missing arm or seed, or fewer than 4 seeds given) is under 3, else "not evaluable". It is never rescaled.
// - A zero shift or zero difference has no sign; every comparison is strict.
// - Median of an even count is the mean of the two middle values.
// - Spearman uses average ranks for ties and is null (never meets 0.5) when either side has no variance or n < 3.
// - The permutation null shuffles whole daughter vectors between parents within one seed (all bytes move together),
//   200 shuffles from mulberry32(seed 1); its 95th percentile is the nearest rank ceil(0.95 m) of the m non-null values.
// - Byte means (founder, end, shifts) are over all bodies at that census, empty rings included; form medians are over
//   non-empty bodies only. Byte bins for "distinct vectors" are centred on multiples of 16 (round(g / 16), clamped to
//   0..15), because founder bytes sit exactly on multiples of 16 and floor bins would split 175.9 from 176.
// - A seed where an arm has no bodies at the end (extinct) never counts toward a byte; in "form follows bytes" and
//   "selection on form" a seed where either arm has no non-empty body reads false (has no sign), not unknown.
// - Persistence is per arm: each arm on 3 of 4 seeds (not necessarily the same seeds), both arms required.
// - BARS says "7 read bytes"; per the task resemblance uses bytes 0 to 5 and selection bytes 1 to 5 (byte 0 never
//   counts, Amendment 1; bytes 6 and 7 are the markers since c0Max = 0).
// - A run whose census has no parseable row is reported as missing (bars read "not evaluable").
// - Completeness (review 2, finding 1): a run counts only if its census has a row at step 0, its last row is at the
//   expected final step, every gap between rows is the same, and no line failed to parse. The expected final step is
//   the caller's `steps` (evo.ts --steps), else the run's own summary.json `steps` (written only when run.ts ends, and
//   self-certified: a run launched short reads complete by it, so gate evaluations pass --steps). Neither: incomplete.
//   A seed given twice makes every run of that seed a duplicate. Any bar that depends on an incomplete or duplicate
//   run reads "INCOMPLETE" whatever it would otherwise read (PASS, FAIL or not evaluable); `incomplete` lists why.
// - Confirmed division (review 2, finding 3; BARS "Divisions": both daughters still present T_live later): every
//   daughter's lineage id is a body in the first census at or after step + T_live. A daughter that divided (its
//   lineage ended) or merged before then is absent, whatever its own daughters do; descendants never count. The same
//   lookup gives the resemblance pairs. A target past the last census is pending. Presence is by lineage id, which
//   the tracker assigns by bead overlap; bead membership itself is not saved, so overlap cannot be recomputed here.
//   The runner's summary.json `confirmedDivisions` uses another rule (lastSeen or divided at any time) and is
//   reported beside this count, never used by a bar.
// - Founder survivorship (S5, reported): founders are the bodies of the step-0 census row (events.jsonl does not
//   hold the step-0 founders list). A last-census body is attributed to the founder at the root of its division and
//   fragment parent links; a root that is not a step-0 id is unattributed (an orphan). Merges are not followed: beads a
//   body absorbs count under the absorber, so bead shares are body-level attribution (bead ancestry is not saved).
//   "Living bodies" are all bodies at the last census, empty rings included; non-empty counts are given beside.
// - Byte means use the census's per-body means, which run.ts rounds to 0.1; the bead-weighted mean is the sum of
//   body mean times wall beads over all wall beads, so it is the bead-level mean to within 0.05.
// - Paired founders (S5 to S7, reported; registers docs/fold-2026-12-15/posthoc-founders.py, D25): founders are
//   paired across two arms by step-0 id (run.ts places them on the same grid from the same draws); a seed whose
//   step-0 ids differ between the arms is skipped and named, differing step-0 bytes are named but still paired. Bytes
//   are the first arm's step-0 bytes; counts are founderSurvivorship's living bodies (empty rings included). Per seed:
//   Spearman over that seed's founders. Pooled: the within-seed ranks of every seed are concatenated (bytes and counts
//   alike) and Spearman is taken on the concatenation, which ranks them again, exactly as the script does (with tied
//   counts this is not Pearson on the concatenation). A byte with no variance (equal growth bytes) reads null, as does
//   its p. p: two-sided, whole founder byte vectors shuffled within each seed, 2000 times from mulberry32(seed 1), the
//   same shuffles for every byte and count; p = (1 + #{|rho*| >= |rho|}) / (1 + 2000).
// - Mixing measures (S5 to S7, reported, computed on every census row while streaming; first, middle and last row
//   reported, middle = row floor((n - 1) / 2), i.e. step 50,000 of 0..100,000 every 500): a body belongs to the
//   founder at the root of its parent links (as above); orphans and bodies without a saved centroid are left out of
//   all three. `mixing`: over non-empty bodies only (focal and neighbours), the share of each one's min(4, n - 1)
//   nearest others by centroid (ties by id) that belong to another founder, averaged; null under 2 such bodies. It is
//   1 at step 0 by construction (every founder is its own line). `spread`: per founder line with at least one body
//   (empty rings included), the rms distance of its bodies' centroids from the founder's step-0 centroid; the median
//   over those lines (extinct lines are left out); null with none. `reach`: founder lines with at least one body
//   (empty rings included) farther than 64 dish units from the founder's step-0 centroid. Distances are plain
//   Euclidean (the dish has walls, not wrap-around).

export const BYTES = 8;
export const READ_BYTES = [1, 2, 3, 4, 5];
export const MARKERS = [6, 7];
export const NEED = 3, OF = 4, T_LIVE = 2000;
export type Tri = "PASS" | "FAIL" | "not evaluable" | "INCOMPLETE";

// ---------------------------------------------------------------- statistics

export function median(v: number[]): number | null {
  if (!v.length) return null;
  const s = v.slice().sort((p, q) => p - q), h = s.length >> 1;
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
}

/** Ranks from 1, ties get the average of the ranks they span. */
export function ranks(v: number[]): number[] {
  const idx = v.map((_, i) => i).sort((p, q) => v[p] - v[q]), r = new Array<number>(v.length);
  for (let i = 0; i < idx.length;) {
    let j = i;
    while (j + 1 < idx.length && v[idx[j + 1]] === v[idx[i]]) j++;
    for (let k = i; k <= j; k++) r[idx[k]] = (i + j) / 2 + 1;
    i = j + 1;
  }
  return r;
}

export function pearson(x: number[], y: number[]): number | null {
  const n = x.length;
  if (n < 3 || y.length !== n) return null;
  let mx = 0, my = 0;
  for (let i = 0; i < n; i++) { mx += x[i]; my += y[i]; }
  mx /= n; my /= n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const dx = x[i] - mx, dy = y[i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null;
}

export const spearman = (x: number[], y: number[]): number | null => x.length === y.length ? pearson(ranks(x), ranks(y)) : null;

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(v: T[], rnd: () => number): T[] {
  const s = v.slice();
  for (let i = s.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [s[i], s[j]] = [s[j], s[i]]; }
  return s;
}

/** Nearest-rank quantile over the non-null values; null if there are none. */
export function quantile(v: (number | null)[], q: number): number | null {
  const s = v.filter((x): x is number => x != null).sort((p, r) => p - r);
  return s.length ? s[Math.max(0, Math.ceil(q * s.length) - 1)] : null;
}

/** A parent's byte vector and one daughter's, from one seed. */
export interface Pair { seed: number; parent: number[]; daughter: number[] }

/** Spearman per byte over pooled pairs (bytes 0 .. nBytes-1). */
export function byteCorrelations(pairs: Pair[], nBytes: number): (number | null)[] {
  return Array.from({ length: nBytes }, (_, b) => spearman(pairs.map((p) => p.parent[b]), pairs.map((p) => p.daughter[b])));
}

/**
 * Permutation null: daughters shuffled between parents within the same seed, `n` times from mulberry32(seed).
 * Returns the q-quantile per byte of the shuffled correlations.
 */
export function permutationNull(pairs: Pair[], nBytes: number, n = 200, seed = 1, q = 0.95): (number | null)[] {
  const rnd = mulberry32(seed), bySeed = new Map<number, Pair[]>();
  for (const p of pairs) { let g = bySeed.get(p.seed); if (!g) bySeed.set(p.seed, (g = [])); g.push(p); }
  const draws: (number | null)[][] = Array.from({ length: nBytes }, () => []);
  for (let k = 0; k < n; k++) {
    const shuffled: Pair[] = [];
    for (const g of bySeed.values()) { const d = shuffle(g.map((p) => p.daughter), rnd); g.forEach((p, i) => shuffled.push({ seed: p.seed, parent: p.parent, daughter: d[i] })); }
    byteCorrelations(shuffled, nBytes).forEach((r, b) => draws[b].push(r));
  }
  return draws.map((d) => quantile(d, q));
}

// ---------------------------------------------------------------- verdict helpers

/** k of n with unknowns: `undefined` = not known (missing arm or seed). Seeds short of `of` count as unknown. */
export function kOfN(v: (boolean | undefined)[], need = NEED, of = OF): Tri {
  const yes = v.filter((x) => x === true).length, unknown = v.filter((x) => x === undefined).length + Math.max(0, of - v.length);
  return yes >= need ? "PASS" : yes + unknown < need ? "FAIL" : "not evaluable";
}

/**
 * Same sign on at least `need` seeds. Per seed: a number, null (data present but no value: never counts), or
 * undefined (missing: unknown). Returns the verdict and the sign that carried it (0 if none).
 */
export function sameSign(v: (number | null | undefined)[], need = NEED, of = OF): { verdict: Tri; sign: number; perSeed: (boolean | undefined)[] } {
  return signedVerdict(v.map((x) => x === undefined ? undefined : x === null ? null : { s: Math.sign(x), ok: true }), need, of);
}

type SeedSign = { s: number; ok: boolean } | null | undefined;
function signedVerdict(v: SeedSign[], need: number, of: number): { verdict: Tri; sign: number; perSeed: (boolean | undefined)[] } {
  const short = Math.max(0, of - v.length);
  let best: { verdict: Tri; sign: number; perSeed: (boolean | undefined)[] } | null = null;
  for (const sign of [1, -1]) {
    const perSeed = v.map((x) => x === undefined ? undefined : x !== null && x.ok && x.s === sign);
    const yes = perSeed.filter((x) => x === true).length, unknown = perSeed.filter((x) => x === undefined).length + short;
    const verdict: Tri = yes >= need ? "PASS" : yes + unknown < need ? "FAIL" : "not evaluable";
    const rank = (t: Tri) => t === "PASS" ? 2 : t === "not evaluable" ? 1 : 0;
    if (!best || rank(verdict) > rank(best.verdict) || (rank(verdict) === rank(best.verdict) && yes > best.perSeed.filter((x) => x === true).length)) best = { verdict, sign, perSeed };
  }
  if (best!.verdict !== "PASS") best!.sign = 0;
  return best!;
}

/** One seed of one byte: between-body shifts (end minus founder). Missing arm = undefined; extinct = null. */
const EPS = 0.05;
export interface ByteSeed { live: number | null | undefined; neutral: number | null | undefined; markers: (number | null | undefined)[] }

/**
 * Selection on one byte (BARS S5, Amendment 1): on at least `need` seeds the live shift has one sign and on each of
 * those seeds |live| > |neutral| and |live| > the larger |marker| shift of the live arm, all on the same seed.
 */
export function byteVerdict(seeds: ByteSeed[], need = NEED, of = OF): { verdict: Tri; sign: number; perSeed: (boolean | undefined)[] } {
  return signedVerdict(seeds.map((x) => {
    if (x.live === undefined || x.neutral === undefined || x.markers.some((m) => m === undefined)) return undefined;
    if (x.live === null || x.neutral === null || x.markers.some((m) => m === null)) return null;
    const live = Math.abs(x.live), mark = Math.max(...x.markers.map((m) => Math.abs(m as number)));
    // EPS: body means are saved to 0.1 and summed in floating point, so identical genotypes can differ by ~1e-13
    // (final review). A shift must clear the others by more than rounding.
    return { s: live > EPS ? Math.sign(x.live) : 0, ok: live > EPS && live - Math.abs(x.neutral) > EPS && live - mark > EPS };
  }), need, of);
}

/** Bar on a count of items (bytes, measures) each with a verdict: PASS at `need` passing, FAIL if even the unknowns can't reach it. */
export function countVerdict(items: Tri[], need: number): Tri {
  const yes = items.filter((t) => t === "PASS").length, unknown = items.filter((t) => t === "not evaluable").length;
  return yes >= need ? "PASS" : yes + unknown < need ? "FAIL" : "not evaluable";
}

// ---------------------------------------------------------------- divisions and lineages

export interface Division { step: number; parent: number; daughters: number[]; parentGenes: number[] }

/** The first census step at or after `target`, or null past the last census. `steps` ascending. */
export function targetCensus(steps: number[], target: number): number | null {
  let lo = 0, hi = steps.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (steps[m] < target) lo = m + 1; else hi = m; }
  return lo < steps.length ? steps[lo] : null;
}

/**
 * Confirmed divisions (BARS S4 "Divisions", one rule, see the header): every daughter is present as a body at the
 * first census at or after step + tLive (`present(id, censusStep)`). No such census: pending. Descendants of a
 * daughter never stand in for it.
 */
export function confirmDivisions(divs: Pick<Division, "step" | "parent" | "daughters">[], censusSteps: number[], present: (id: number, step: number) => boolean, tLive = T_LIVE): { confirmed: number; unconfirmed: number; pending: number; flags: ("confirmed" | "unconfirmed" | "pending")[] } {
  const flags = divs.map((d) => {
    const t = targetCensus(censusSteps, d.step + tLive);
    if (t == null) return "pending" as const;
    return d.daughters.every((id) => present(id, t)) ? "confirmed" as const : "unconfirmed" as const;
  });
  return { confirmed: flags.filter((f) => f === "confirmed").length, unconfirmed: flags.filter((f) => f === "unconfirmed").length, pending: flags.filter((f) => f === "pending").length, flags };
}

// ---------------------------------------------------------------- completeness

/**
 * Why a run's census cannot count (empty when it can): no row at step 0, last row not at `expectedFinal` (null: not
 * known), a gap that differs from the first one (or is not positive), fewer than 2 rows, or lines that did not parse.
 */
/** The coarsest census cadence a run may have and still count; evo.ts sets 2000 (the confirmation window). */
export const limits = { maxEvery: Infinity };
export function completeness(steps: number[], expectedFinal: number | null, badLines = 0): { reasons: string[]; every: number | null } {
  const reasons: string[] = [];
  if (!steps.length) return { reasons: ["no census rows"], every: null };
  if (steps[0] !== 0) reasons.push(`first census at step ${steps[0]}, not 0`);
  if (expectedFinal == null) reasons.push("expected final step unknown (no --steps and no summary.json steps)");
  else if (steps[steps.length - 1] !== expectedFinal) reasons.push(`last census at step ${steps[steps.length - 1]}, expected ${expectedFinal}`);
  if (steps.length < 2 && expectedFinal !== 0) reasons.push(`only ${steps.length} census row`);
  const every = steps.length >= 2 ? steps[1] - steps[0] : null;
  if (every != null && every > limits.maxEvery) reasons.push(`census every ${every} steps, coarser than ${limits.maxEvery}`);
  if (every != null) {
    const bad: string[] = [];
    for (let i = 1; i < steps.length; i++) if (steps[i] - steps[i - 1] !== every || every <= 0) bad.push(`${steps[i - 1]}->${steps[i]}`);
    if (bad.length) reasons.push(`census cadence not constant at ${every} (${bad.length} gap${bad.length > 1 ? "s" : ""}: ${bad.slice(0, 4).join(", ")}${bad.length > 4 ? ", ..." : ""})`);
  }
  if (badLines) reasons.push(`${badLines} line${badLines > 1 ? "s" : ""} did not parse`);
  return { reasons, every };
}

/** Seeds given more than once, each listed once, in first-seen order. */
export function duplicateSeeds(seeds: number[]): number[] {
  const seen = new Set<number>(), dup: number[] = [];
  for (const s of seeds) { if (seen.has(s) && !dup.includes(s)) dup.push(s); seen.add(s); }
  return dup;
}

/** A bar's verdict, made "INCOMPLETE" when any run it depends on is incomplete or duplicated. */
export function gate(verdict: Tri, deps: ({ complete: boolean } | null | undefined)[]): Tri {
  return deps.some((r) => r && !r.complete) ? "INCOMPLETE" : verdict;
}

// ---------------------------------------------------------------- founders

export interface FounderShare { founder: number; startBeads: number; bodies: number; nonEmpty: number; beads: number }

/**
 * Founder survivorship (see the header): `first` and `last` census bodies, `parentOf` from division and fragment
 * links. Shares are over all last-census bodies and their wall beads, unattributed ones included in the totals.
 */
export function founderSurvivorship(first: BodyRow[], last: BodyRow[], parentOf: Map<number, number>) {
  const founders = new Map<number, FounderShare>(first.map((b) => [b.id, { founder: b.id, startBeads: b.beads, bodies: 0, nonEmpty: 0, beads: 0 }]));
  const root = (id: number) => { const seen = new Set<number>(); while (parentOf.has(id) && !seen.has(id)) { seen.add(id); id = parentOf.get(id)!; } return id; };
  let unattributedBodies = 0, unattributedBeads = 0, beads = 0;
  for (const b of last) {
    beads += b.beads;
    const f = founders.get(root(b.id));
    if (!f) { unattributedBodies++; unattributedBeads += b.beads; continue; }
    f.bodies++; f.beads += b.beads; if (!b.empty) f.nonEmpty++;
  }
  const per = [...founders.values()];
  const top = (k: "bodies" | "beads") => per.reduce<FounderShare | null>((m, f) => !m || f[k] > m[k] ? f : m, null);
  const tb = top("bodies"), tw = top("beads");
  return {
    founders: per.length, withLiving: per.filter((f) => f.bodies > 0).length, withNonEmpty: per.filter((f) => f.nonEmpty > 0).length,
    bodies: last.length, beads, unattributedBodies, unattributedBeads,
    topByBodies: tb && tb.bodies > 0 ? { founder: tb.founder, share: tb.bodies / last.length } : null,
    topByBeads: tw && tw.beads > 0 ? { founder: tw.founder, share: tw.beads / beads } : null,
    perFounder: per,
  };
}

/**
 * Lineage depth from parent links in event order. `divisionDepth` counts division generations along the longest
 * chain (a fragment inherits its parent's generation); `linkDepth` counts every parent link, fragments included.
 */
export function lineageDepth(links: { parent: number; child: number; division: boolean }[]): { divisionDepth: number; linkDepth: number } {
  const gen = new Map<number, number>(), link = new Map<number, number>();
  let divisionDepth = 0, linkDepth = 0;
  for (const l of links) {
    const g = (gen.get(l.parent) ?? 0) + (l.division ? 1 : 0), k = (link.get(l.parent) ?? 0) + 1;
    gen.set(l.child, g); link.set(l.child, k);
    divisionDepth = Math.max(divisionDepth, g); linkDepth = Math.max(linkDepth, k);
  }
  return { divisionDepth, linkDepth };
}

/** The founder at the root of `id`'s parent links (cycles stop), memoized; the caller decides if a root is a founder. */
export function rootOf(parentOf: Map<number, number>): (id: number) => number {
  const memo = new Map<number, number>();
  return (id: number) => {
    const m = memo.get(id);
    if (m !== undefined) return m;
    const seen = new Set<number>();
    let r = id;
    while (parentOf.has(r) && !seen.has(r)) { seen.add(r); r = parentOf.get(r)!; }
    memo.set(id, r);
    return r;
  };
}

// ---------------------------------------------------------------- paired founders

/** One seed's founders in one order: step-0 bytes and a count per founder in arm a and arm b. */
export interface PairedSeed { seed: number; genes: number[][]; a: number[]; b: number[] }
export type Rhos = (number | null)[];
export interface PairedResult {
  perSeed: { seed: number; n: number; diff: Rhos; a: Rhos; b: Rhos }[];
  pooled: { diff: Rhos; a: Rhos; b: Rhos };
  p: { diff: Rhos; a: Rhos; b: Rhos } | null;
  nPerm: number;
}

/**
 * Spearman of each step-0 byte against a - b, a and b per seed and pooled over seeds by within-seed ranks, with a
 * two-sided within-seed permutation p for each pooled value (header, "Paired founders"). nPerm 0: no p.
 */
export function pairedFounders(seeds: PairedSeed[], nBytes = BYTES, nPerm = 2000, permSeed = 1): PairedResult {
  const ys = seeds.map((s) => ({ diff: s.a.map((v, i) => v - s.b[i]), a: s.a, b: s.b }));
  const keys = ["diff", "a", "b"] as const;
  const perSeed = seeds.map((s, i) => {
    const col = (k: number) => s.genes.map((g) => g[k]);
    const per = (y: number[]) => Array.from({ length: nBytes }, (_, k) => spearman(col(k), y));
    return { seed: s.seed, n: s.genes.length, diff: per(ys[i].diff), a: per(ys[i].a), b: per(ys[i].b) };
  });
  // Within-seed ranks, fixed for the counts; the bytes' ranks move with the founder shuffles.
  const xr = seeds.map((s) => Array.from({ length: nBytes }, (_, k) => ranks(s.genes.map((g) => g[k]))));
  const yr = { diff: ys.flatMap((y) => ranks(y.diff)), a: ys.flatMap((y) => ranks(y.a)), b: ys.flatMap((y) => ranks(y.b)) };
  const pooledAt = (order: number[][] | null) => {
    const out = { diff: [] as Rhos, a: [] as Rhos, b: [] as Rhos };
    for (let k = 0; k < nBytes; k++) {
      const x = xr.flatMap((r, s) => order ? order[s].map((j) => r[k][j]) : r[k]);
      for (const key of keys) out[key].push(spearman(x, yr[key]));
    }
    return out;
  };
  const pooled = pooledAt(null);
  if (nPerm <= 0) return { perSeed, pooled, p: null, nPerm: 0 };
  const rnd = mulberry32(permSeed), hits = { diff: new Array<number>(nBytes).fill(0), a: new Array<number>(nBytes).fill(0), b: new Array<number>(nBytes).fill(0) };
  for (let n = 0; n < nPerm; n++) {
    const order = seeds.map((s) => shuffle(s.genes.map((_, i) => i), rnd));
    const r = pooledAt(order);
    for (const key of keys) for (let k = 0; k < nBytes; k++) {
      const obs = pooled[key][k], v = r[key][k];
      if (obs != null && v != null && Math.abs(v) >= Math.abs(obs) - 1e-12) hits[key][k]++;
    }
  }
  const p = Object.fromEntries(keys.map((key) => [key, pooled[key].map((obs, k) => obs == null ? null : (1 + hits[key][k]) / (1 + nPerm))])) as PairedResult["p"];
  return { perSeed, pooled, p, nPerm };
}

// ---------------------------------------------------------------- mixing measures

export const MIX_K = 4, REACH_R = 64;
export interface MixRow { step: number; mixing: number | null; spread: number | null; reach: number; lines: number; bodies: number; unattributed: number }

/**
 * Mixing, spread and reach at one census (header, "Mixing measures"). `founderOf`: the founder a body belongs to, or
 * null (orphan); `start`: each founder's step-0 centroid.
 */
export function mixingMeasures(step: number, bodies: BodyRow[], founderOf: (id: number) => number | null, start: Map<number, { cx: number; cy: number }>, k = MIX_K, reachR = REACH_R): MixRow {
  const att: { id: number; f: number; x: number; y: number; empty: boolean }[] = [];
  let unattributed = 0;
  for (const b of bodies) {
    const f = founderOf(b.id);
    if (f == null || !start.has(f) || b.cx == null || b.cy == null) { unattributed++; continue; }
    att.push({ id: b.id, f, x: b.cx, y: b.cy, empty: b.empty });
  }
  const ne = att.filter((b) => !b.empty);
  let mixing: number | null = null;
  if (ne.length >= 2) {
    const kk = Math.min(k, ne.length - 1);
    let sum = 0;
    for (const b of ne) {
      const near = ne.filter((o) => o !== b).map((o) => ({ o, d: (o.x - b.x) ** 2 + (o.y - b.y) ** 2 })).sort((p, q) => p.d - q.d || p.o.id - q.o.id).slice(0, kk);
      sum += near.filter((n) => n.o.f !== b.f).length / kk;
    }
    mixing = sum / ne.length;
  }
  const lines = new Map<number, { ss: number; n: number; far: boolean }>();
  for (const b of att) {
    const s = start.get(b.f)!, d2 = (b.x - s.cx) ** 2 + (b.y - s.cy) ** 2;
    let l = lines.get(b.f);
    if (!l) lines.set(b.f, (l = { ss: 0, n: 0, far: false }));
    l.ss += d2; l.n++; if (d2 > reachR * reachR) l.far = true;
  }
  const ls = [...lines.values()];
  return { step, mixing, spread: median(ls.map((l) => Math.sqrt(l.ss / l.n))), reach: ls.filter((l) => l.far).length, lines: ls.length, bodies: att.length, unattributed };
}

/** First, middle (row floor((n - 1) / 2)) and last of a run's per-row series; null if empty. */
export function pickRows<T>(series: T[]): { first: T; middle: T; end: T } | null {
  return series.length ? { first: series[0], middle: series[Math.floor((series.length - 1) / 2)], end: series[series.length - 1] } : null;
}

// ---------------------------------------------------------------- per-census body measures

export interface BodyRow { id: number; beads: number; A: number; B: number; D: number | null; Eraw: number | null; hairs: number; empty: boolean; genes: number[]; cx?: number | null; cy?: number | null }
export interface RowSummary { step: number; bodies: BodyRow[] }

/** Between-body mean (mean of body means) and bead-weighted mean per byte; null with no bodies. */
export function byteMeans(bodies: BodyRow[]): { between: number[]; weighted: number[] } | null {
  if (!bodies.length) return null;
  const between = new Array<number>(BYTES).fill(0), weighted = new Array<number>(BYTES).fill(0);
  let beads = 0;
  for (const b of bodies) { beads += b.beads; for (let k = 0; k < BYTES; k++) { between[k] += b.genes[k] / bodies.length; weighted[k] += b.genes[k] * b.beads; } }
  return { between, weighted: weighted.map((w, k) => beads > 0 ? w / beads : between[k]) };
}

/** Distinct byte vectors with each byte binned to 16 centred levels. */
export function distinctVectors(bodies: BodyRow[]): number {
  return new Set(bodies.map((b) => b.genes.map((g) => Math.min(15, Math.max(0, Math.round(g / 16)))).join(","))).size;
}

export function formStats(r: RowSummary | null) {
  const live = r ? r.bodies.filter((b) => !b.empty) : [];
  const num = (v: (number | null)[]) => v.filter((x): x is number => x != null);
  return {
    step: r?.step ?? null, bodies: r?.bodies.length ?? 0, nonEmpty: live.length,
    Eraw: median(num(live.map((b) => b.Eraw))), hairs: median(live.map((b) => b.hairs)), D: median(num(live.map((b) => b.D))),
    beads: median(live.map((b) => b.beads)), grains: median(live.map((b) => b.A + b.B)),
    emptyShare: r && r.bodies.length ? r.bodies.filter((b) => b.empty).length / r.bodies.length : null,
  };
}

// ---------------------------------------------------------------- one run, streamed

/** Returns the lines of `<dir>/<arm>-s<seed>/<file>`, or null if the file does not exist. */
export type Reader = (arm: string, seed: number, file: "census.jsonl" | "events.jsonl" | "summary.json") => Iterable<string> | null;

export interface RunScan {
  arm: string; seed: number; rows: number; badLines: number; firstStep: number; lastStep: number;
  /** Completeness (header): expected final step and where it came from, cadence, reasons it cannot count. */
  complete: boolean; expectedSteps: number | null; expectedFrom: "--steps" | "summary.json" | null; every: number | null; incomplete: string[];
  runnerConfirmed: number | null; parentOf: Map<number, number>;
  residualMax: number; birthsRefused: number | null;
  timeline: { step: number; bodies: number; nonEmpty: number }[];
  first: RowSummary; form: RowSummary | null; last: RowSummary;
  divisions: number; confirmed: number; unconfirmed: number; pending: number; deaths: number; merges: number; fragments: number;
  turnover: { window: string; divisions: number; deaths: number }[];
  divisionDepth: number; linkDepth: number;
  pairs: Pair[]; pairsMissed: number; pairsUnresolved: number;
  summary: { divisions?: number; confirmedDivisions?: number; deaths?: number; residualMax?: number } | null;
  /** Mixing measures on every census row (scanRun's `mix`), else null. */
  mix: MixRow[] | null;
}

type Raw = Record<string, unknown>;
function body(b: Raw): BodyRow {
  return { id: b.id as number, beads: b.beads as number, A: (b.A as number) ?? 0, B: (b.B as number) ?? 0, D: (b.D as number | null) ?? null, Eraw: (b.Eraw as number | null) ?? null, hairs: (b.hairs as number) ?? 0, empty: !!b.empty, genes: b.genes as number[], cx: (b.cx as number | null) ?? null, cy: (b.cy as number | null) ?? null };
}

/**
 * One pass over events.jsonl (small) then one over census.jsonl. Holds the census steps, pending daughter lookups and
 * which daughters they found, and the first, form and last rows; nothing else from the census. A line that does not
 * parse (a run still writing) is skipped, counted, and makes the run incomplete. `formStep`: the census at exactly
 * that step is kept as the form row (null if there is none). `expectedSteps`: the caller's final step (evo.ts
 * --steps); null reads summary.json `steps`. `mix`: compute the mixing measures on every row (founders and their
 * start centroids from the first row).
 */
export function scanRun(read: Reader, arm: string, seed: number, formStep: number | null = null, expectedSteps: number | null = null, every = 10000, tLive = T_LIVE, mix = false): RunScan | null {
  const evLines = read(arm, seed, "events.jsonl"), censusLines = read(arm, seed, "census.jsonl");
  if (!evLines || !censusLines) return null;
  let badLines = 0;
  const divs: Division[] = [], deathSteps: number[] = [], links: { parent: number; child: number; division: boolean }[] = [];
  let merges = 0, fragments = 0;
  for (const line of evLines) {
    if (!line.trim()) continue;
    let e: Raw;
    try { e = JSON.parse(line); } catch { badLines++; continue; }
    for (const d of (e.divisions as Raw[]) ?? []) {
      const pc = d.parentCensus as Raw;
      divs.push({ step: d.step as number, parent: d.parent as number, daughters: d.daughters as number[], parentGenes: pc.genes as number[] });
      for (const c of d.daughters as number[]) links.push({ parent: d.parent as number, child: c, division: true });
    }
    for (const f of (e.fragments as Raw[]) ?? []) { fragments++; links.push({ parent: f.parent as number, child: f.lineage as number, division: false }); }
    merges += ((e.merges as Raw[]) ?? []).length;
    for (const d of (e.deaths as Raw[]) ?? []) deathSteps.push(d.step as number);
  }
  // Daughter lookups at the first census at or after division step + tLive, in target order.
  const pending = divs.flatMap((d) => d.daughters.map((id) => ({ id, target: d.step + tLive, parent: d.parentGenes }))).sort((p, q) => p.target - q.target);
  let next = 0, pairsMissed = 0;
  const pairs: Pair[] = [], found = new Set<string>(), steps: number[] = [], timeline: RunScan["timeline"] = [];
  let rows = 0, firstStep = NaN, residualMax = 0, birthsRefused: number | null = null;
  let first: RowSummary | null = null, form: RowSummary | null = null, last: RowSummary | null = null;
  const parentOf = new Map(links.map((l) => [l.child, l.parent])), root = rootOf(parentOf);
  const mixRows: MixRow[] = [], start = new Map<number, { cx: number; cy: number }>();
  const founderOf = (id: number) => { const r = root(id); return start.has(r) ? r : null; };
  for (const line of censusLines) {
    if (!line.trim()) continue;
    let r: Raw;
    try { r = JSON.parse(line); } catch { badLines++; continue; }
    const step = r.step as number, bodies = ((r.bodies as Raw[]) ?? []).map(body);
    rows++; steps.push(step);
    if (rows === 1) firstStep = step;
    residualMax = Math.max(residualMax, Math.abs((r.residual as number) ?? 0));
    birthsRefused = ((r.events as Raw | undefined)?.birthsRefused as number | undefined) ?? birthsRefused;
    if (next < pending.length && pending[next].target <= step) {
      const byId = new Map(bodies.map((b) => [b.id, b]));
      for (; next < pending.length && pending[next].target <= step; next++) {
        const d = byId.get(pending[next].id);
        if (d) { pairs.push({ seed, parent: pending[next].parent, daughter: d.genes }); found.add(`${step}:${d.id}`); } else pairsMissed++;
      }
    }
    const row = { step, bodies };
    if (!first) {
      first = row;
      if (mix) for (const b of bodies) if (b.cx != null && b.cy != null) start.set(b.id, { cx: b.cx, cy: b.cy });
    }
    if (mix) mixRows.push(mixingMeasures(step, bodies, founderOf, start));
    if (formStep != null && !form && step === formStep) form = row;
    if (step % every === 0) timeline.push({ step, bodies: bodies.length, nonEmpty: bodies.filter((b) => !b.empty).length });
    last = row;
  }
  if (!first || !last) return null;
  if (timeline[timeline.length - 1]?.step !== last.step) timeline.push({ step: last.step, bodies: last.bodies.length, nonEmpty: last.bodies.filter((b) => !b.empty).length });
  const conf = confirmDivisions(divs, steps, (id, t) => found.has(`${t}:${id}`), tLive);
  const turnover: RunScan["turnover"] = [];
  for (let k = 0; k * every < last.step; k++) {
    const lo = k * every, hi = (k + 1) * every, inW = (s: number) => s > lo && s <= hi;
    turnover.push({ window: `${lo}-${hi}`, divisions: divs.filter((d) => inW(d.step)).length, deaths: deathSteps.filter(inW).length });
  }
  let summary: Raw | null = null;
  const sl = read(arm, seed, "summary.json");
  if (sl) try { summary = JSON.parse([...sl].join("\n")); } catch { summary = null; }
  const sumSteps = typeof summary?.steps === "number" ? summary.steps : null;
  const expected = expectedSteps ?? sumSteps, c = completeness(steps, expected, badLines);
  if (expectedSteps != null && sumSteps != null && sumSteps !== expectedSteps) c.reasons.push(`summary.json steps ${sumSteps} differs from --steps ${expectedSteps}`);
  return {
    arm, seed, rows, badLines, firstStep, lastStep: last.step,
    complete: c.reasons.length === 0, expectedSteps: expected, expectedFrom: expectedSteps != null ? "--steps" : sumSteps != null ? "summary.json" : null, every: c.every, incomplete: c.reasons,
    runnerConfirmed: typeof summary?.confirmedDivisions === "number" ? summary.confirmedDivisions : null, parentOf,
    residualMax, birthsRefused, timeline, first, form: formStep == null ? null : form, last,
    divisions: divs.length, confirmed: conf.confirmed, unconfirmed: conf.unconfirmed, pending: conf.pending, deaths: deathSteps.length, merges, fragments,
    turnover, ...lineageDepth(links), pairs, pairsMissed, pairsUnresolved: pending.length - next,
    summary: summary && { divisions: summary.divisions as number, confirmedDivisions: summary.confirmedDivisions as number, deaths: summary.deaths as number, residualMax: summary.residualMax as number },
    mix: mix ? mixRows : null,
  };
}

function runReport(r: RunScan) {
  const { pairs: _p, first: _f, form: _m, last: _l, parentOf: _o, mix: _x, ...rest } = r;
  return rest;
}

/**
 * Marks runs of a duplicated seed incomplete, and lists every incomplete run as "<arm> s<seed>: reason; reason". Run
 * once per stage over all scanned runs, before any bar is gated.
 */
function seal(seeds: number[], runs: (RunScan | null)[]): { duplicates: number[]; incomplete: string[] } {
  const duplicates = duplicateSeeds(seeds), incomplete: string[] = [], listed = new Set<RunScan>();
  for (const r of runs) {
    if (!r || listed.has(r)) continue;
    listed.add(r);
    if (duplicates.includes(r.seed) && !r.incomplete.some((x) => x.startsWith("seed "))) { r.incomplete.push(`seed ${r.seed} given more than once`); r.complete = false; }
    const line = `${r.arm} s${r.seed}: ${r.incomplete.join("; ")}`;
    if (!r.complete && !incomplete.includes(line)) incomplete.push(line);
  }
  return { duplicates, incomplete };
}

// ---------------------------------------------------------------- S4

export const S4_FORM_STEP = 40000;

/** `steps`: the expected final step of every run (evo.ts --steps); null reads each run's summary.json. */
export function evaluateS4(read: Reader, seeds: number[], steps: number | null = null) {
  const missing: string[] = [], perSeed: Record<number, Record<string, unknown>> = {};
  const folder: (RunScan | null)[] = [], rounder: (RunScan | null)[] = [];
  for (const s of seeds) {
    const fArm = read("folder", s, "census.jsonl") ? "folder" : "live";
    const f = scanRun(read, fArm, s, S4_FORM_STEP, steps), r = scanRun(read, "rounder", s, S4_FORM_STEP, steps);
    if (!f) missing.push(`folder (or live) s${s}`);
    if (!r) missing.push(`rounder s${s}`);
    folder.push(f); rounder.push(r);
  }
  const { duplicates, incomplete } = seal(seeds, [...folder, ...rounder]);
  // Form reads the census at exactly step 40,000; a run without it cannot count for that bar (never an earlier row).
  const formIncomplete: string[] = [];
  const formDep = (r: RunScan | null) => r && { complete: r.complete && r.form != null };
  for (const r of [...folder, ...rounder]) if (r && r.form == null) formIncomplete.push(`${r.arm} s${r.seed}: no census at step ${S4_FORM_STEP}`);
  seeds.forEach((s, i) => {
    const f = folder[i], r = rounder[i];
    perSeed[s] = {
      folderArm: f ? f.arm : null,
      folder: f && { ...runReport(f), form: formStats(f.form), formExact: f.form?.step === S4_FORM_STEP },
      rounder: r && { ...runReport(r), form: formStats(r.form), formExact: r.form?.step === S4_FORM_STEP },
    };
  });
  if (seeds.length < OF) missing.push(`${OF - seeds.length} of the ${OF} gate seeds not given`);
  const division = kOfN(folder.map((f) => f ? f.confirmed >= 6 : undefined));
  const pairs = folder.flatMap((f) => f?.pairs ?? []);
  const rho = byteCorrelations(pairs, 6), nullP95 = permutationNull(pairs, 6);
  const resemblanceComplete = seeds.length >= OF && folder.every(Boolean);
  const nMeet = rho.filter((x) => x != null && x >= 0.5).length;
  const resemblance: Tri = !resemblanceComplete ? "not evaluable" : nMeet >= 3 ? "PASS" : "FAIL";
  const formPer = folder.map((f, i) => {
    const r = rounder[i];
    if (!f || !r) return undefined;
    const a = formStats(f.form).Eraw, b = formStats(r.form).Eraw;
    return a != null && b != null && a > b;
  });
  const ledgerPer = seeds.map((_, i) => [folder[i], rounder[i]].filter((x): x is RunScan => !!x).every((x) => x.residualMax === 0));
  const all = [...folder, ...rounder];
  return {
    stage: "s4", seeds, steps, missing, duplicates, incomplete, formIncomplete, perSeed,
    resemblanceDetail: { nPairs: pairs.length, pairsMissed: folder.reduce((n, f) => n + (f?.pairsMissed ?? 0), 0), pairsUnresolved: folder.reduce((n, f) => n + (f?.pairsUnresolved ?? 0), 0), rho, nullP95, bytesMeeting: nMeet },
    bars: {
      division: { verdict: gate(division, folder), perSeed: folder.map((f) => f ? f.confirmed >= 6 : null), confirmed: folder.map((f) => f?.confirmed ?? null) },
      resemblance: { verdict: gate(resemblance, folder), bytesMeeting: nMeet },
      formFollowsBytes: { verdict: gate(kOfN(formPer), [...folder, ...rounder].map(formDep)), perSeed: formPer.map((x) => x ?? null) },
      ledger: { verdict: gate(ledgerPer.every(Boolean) ? "PASS" : "FAIL", all), perSeed: ledgerPer, note: "hard requirement over the runs present" },
    },
  };
}

// ---------------------------------------------------------------- S5

/**
 * Paired founders of arm `a` against arm `b` per seed (header). Seeds where either run is missing or the step-0 ids
 * differ are skipped and named; `complete` is false when a run used is incomplete or a seed was skipped.
 */
export function pairedFoundersOf(seeds: number[], a: (RunScan | null)[], b: (RunScan | null)[], aArm: string, bArm: string, nPerm = 2000) {
  const use: { seed: number; ids: number[]; ra: RunScan; rb: RunScan }[] = [], skipped: string[] = [], notes: string[] = [];
  seeds.forEach((s, i) => {
    const ra = a[i], rb = b[i];
    if (!ra || !rb) return void skipped.push(`s${s}: ${!ra ? aArm : bArm} missing`);
    const ids = ra.first.bodies.map((x) => x.id).sort((p, q) => p - q), idsB = rb.first.bodies.map((x) => x.id).sort((p, q) => p - q);
    if (ids.join() !== idsB.join()) return void skipped.push(`s${s}: step-0 founder ids differ between ${aArm} and ${bArm}`);
    const gb = new Map(rb.first.bodies.map((x) => [x.id, x.genes]));
    const off = ra.first.bodies.filter((x) => x.genes.some((g, k) => Math.abs(g - gb.get(x.id)![k]) > 1e-9)).map((x) => x.id);
    if (off.length) notes.push(`s${s}: step-0 bytes differ between ${aArm} and ${bArm} for founders ${off.join(",")} (${aArm}'s bytes used)`);
    use.push({ seed: s, ids, ra, rb });
  });
  const counts = (r: RunScan, k: "bodies" | "beads") => new Map(founderSurvivorship(r.first.bodies, r.last.bodies, r.parentOf).perFounder.map((f) => [f.founder, f[k]]));
  const build = (k: "bodies" | "beads"): PairedSeed[] => use.map(({ seed, ids, ra, rb }) => {
    const g = new Map(ra.first.bodies.map((x) => [x.id, x.genes])), ca = counts(ra, k), cb = counts(rb, k);
    return { seed, genes: ids.map((id) => g.get(id)!), a: ids.map((id) => ca.get(id) ?? 0), b: ids.map((id) => cb.get(id) ?? 0) };
  });
  const complete = !skipped.length && use.every((u) => u.ra.complete && u.rb.complete);
  return { a: aArm, b: bArm, complete, seeds: use.map((u) => u.seed), skipped, notes, founders: use.map((u) => u.ids.length), bodies: pairedFounders(build("bodies"), BYTES, nPerm), beads: pairedFounders(build("beads"), BYTES, 0) };
}

/** Mixing measures at the first, middle and last census of each run, per seed and arm, and mechanism minus control. */
function mixingReport(seeds: number[], arms: Record<string, (RunScan | null)[]>, mechanism: string, control: string | null) {
  const perSeed: Record<number, Record<string, { complete: boolean; first: MixRow; middle: MixRow; end: MixRow } | null>> = {};
  seeds.forEach((s, i) => { perSeed[s] = Object.fromEntries(Object.entries(arms).map(([k, v]) => { const r = v[i], p = r?.mix ? pickRows(r.mix) : null; return [k, r && p ? { complete: r.complete, ...p } : null]; })); });
  const sub = (x: number | null | undefined, y: number | null | undefined) => x == null || y == null ? null : x - y;
  const compare = control == null ? null : seeds.map((s) => {
    const m = perSeed[s][mechanism], c = perSeed[s][control];
    if (!m || !c) return { seed: s, complete: false, middle: null, end: null };
    const at = (w: "middle" | "end") => ({ mixing: sub(m[w].mixing, c[w].mixing), spread: sub(m[w].spread, c[w].spread), reach: m[w].reach - c[w].reach });
    return { seed: s, complete: m.complete && c.complete, middle: at("middle"), end: at("end") };
  });
  const all = Object.values(arms).flat();
  return { arms: Object.keys(arms), mechanism, control, k: MIX_K, reachR: REACH_R, complete: all.every((r) => r != null && r.complete), perSeed, compare };
}

/**
 * `steps`: the expected final step of every run (evo.ts --steps); null reads each run's summary.json. `control`: a
 * third arm (S6 "still", S7 "noshade") scanned beside live and neutral; the bars read live and neutral only, the
 * control arm enters the reported paired-founder and mixing blocks (and the incomplete list).
 */
export function evaluateS5(read: Reader, seeds: number[], steps: number | null = null, opts: { stage?: string; control?: string; nPerm?: number } = {}) {
  const missing: string[] = [], perSeed: Record<number, Record<string, unknown>> = {};
  const live: (RunScan | null)[] = [], neutral: (RunScan | null)[] = [], control: (RunScan | null)[] = [];
  const ctl = opts.control ?? null;
  const shift = (r: RunScan | null) => {
    if (!r) return undefined;
    const f = byteMeans(r.first.bodies), e = byteMeans(r.last.bodies);
    return {
      founder: f?.between ?? null, firstWeighted: f?.weighted ?? null, endBetween: e?.between ?? null, endWeighted: e?.weighted ?? null,
      within: e ? e.weighted.map((w, k) => w - e.between[k]) : null,
      shift: f && e ? e.between.map((v, k) => v - f.between[k]) : null,
    };
  };
  const shifts: { live: ReturnType<typeof shift>; neutral: ReturnType<typeof shift>; control: ReturnType<typeof shift> }[] = [];
  const founders = (r: RunScan | null) => r && founderSurvivorship(r.first.bodies, r.last.bodies, r.parentOf);
  for (const s of seeds) {
    const l = scanRun(read, "live", s, null, steps, 10000, T_LIVE, true), n = scanRun(read, "neutral", s, null, steps, 10000, T_LIVE, true);
    const c = ctl == null ? null : scanRun(read, ctl, s, null, steps, 10000, T_LIVE, true);
    if (!l) missing.push(`live s${s}`);
    if (!n) missing.push(`neutral s${s}`);
    if (ctl != null && !c) missing.push(`${ctl} s${s}`);
    live.push(l); neutral.push(n); control.push(c);
    shifts.push({ live: shift(l), neutral: shift(n), control: shift(c) });
  }
  const { duplicates, incomplete } = seal(seeds, [...live, ...neutral, ...control]);
  const report = (r: RunScan | null, sh: ReturnType<typeof shift>) => r && { ...runReport(r), end: formStats(r.last), distinct: distinctVectors(r.last.bodies), bytes: sh, founders: founders(r) };
  seeds.forEach((s, i) => {
    const sh = shifts[i];
    perSeed[s] = { live: report(live[i], sh.live), neutral: report(neutral[i], sh.neutral) };
    if (ctl != null) perSeed[s][ctl] = report(control[i], sh.control);
  });
  const nPerm = opts.nPerm ?? 2000;
  const paired = [pairedFoundersOf(seeds, live, neutral, "live", "neutral", nPerm)];
  if (ctl != null) paired.push(pairedFoundersOf(seeds, live, control, "live", ctl, nPerm));
  const mixing = mixingReport(seeds, ctl == null ? { live, neutral } : { live, neutral, [ctl]: control }, "live", ctl);
  const both = [...live, ...neutral];
  if (seeds.length < OF) missing.push(`${OF - seeds.length} of the ${OF} gate seeds not given`);
  const alive = (r: RunScan | null) => r ? r.last.bodies.some((b) => !b.empty) : undefined;
  // Persistence is read per arm: each arm on 3 of 4 seeds (not the same 3), then both arms must pass.
  const persistLive = live.map(alive), persistNeutral = neutral.map(alive);
  const pl = gate(kOfN(persistLive), live), pn = gate(kOfN(persistNeutral), neutral);
  const persistence: Tri = pl === "INCOMPLETE" || pn === "INCOMPLETE" ? "INCOMPLETE" : pl === "PASS" && pn === "PASS" ? "PASS" : pl === "FAIL" || pn === "FAIL" ? "FAIL" : "not evaluable";
  const shiftOf = (x: ReturnType<typeof shift>, k: number) => x === undefined ? undefined : x.shift ? x.shift[k] : null;
  const byteRows = Array.from({ length: BYTES }, (_, k) => {
    const table: ByteSeed[] = shifts.map((x) => ({ live: shiftOf(x.live, k), neutral: shiftOf(x.neutral, k), markers: MARKERS.map((m) => shiftOf(x.live, m)) }));
    const v = byteVerdict(table);
    return { byte: k, counts: READ_BYTES.includes(k), table, ...v, verdict: gate(v.verdict, both), ungated: v.verdict };
  });
  const bytesCounting = byteRows.filter((r) => r.counts);
  const formRows = (["Eraw", "hairs", "D"] as const).map((m) => {
    const diffs = seeds.map((_, i) => {
      if (!live[i] || !neutral[i]) return undefined;
      const a = formStats(live[i]!.last)[m], b = formStats(neutral[i]!.last)[m];
      return a == null || b == null ? null : a - b;
    });
    const v = sameSign(diffs);
    return { measure: m, diffs, ...v, verdict: gate(v.verdict, both), ungated: v.verdict };
  });
  const liveEnd = live.filter((r): r is RunScan => !!r).flatMap((r) => r.last.bodies);
  const pooledEmpty = liveEnd.length ? liveEnd.filter((b) => b.empty).length / liveEnd.length : null;
  return {
    stage: opts.stage ?? "s5", control: ctl, seeds, steps, missing, duplicates, incomplete, perSeed, byteRows, formRows,
    pairedFounders: paired, mixing,
    emptyRings: {
      live: live.map((r) => r ? formStats(r.last).emptyShare : null), neutral: neutral.map((r) => r ? formStats(r.last).emptyShare : null),
      livePooled: pooledEmpty, stripped: pooledEmpty != null && pooledEmpty > 0.5,
      strippedPerSeed: live.map((r) => { const e = r ? formStats(r.last).emptyShare : null; return e == null ? null : e > 0.5; }),
    },
    bars: {
      persistence: { verdict: gate(persistence, both), live: { verdict: pl, perSeed: persistLive.map((x) => x ?? null) }, neutral: { verdict: pn, perSeed: persistNeutral.map((x) => x ?? null) } },
      selectionOnBytes: { verdict: gate(countVerdict(bytesCounting.map((r) => r.verdict), 2), both), bytes: bytesCounting.filter((r) => r.verdict === "PASS").map((r) => r.byte) },
      selectionOnForm: { verdict: gate(countVerdict(formRows.map((r) => r.verdict), 1), both), measures: formRows.filter((r) => r.verdict === "PASS").map((r) => r.measure) },
      ledger: { verdict: gate(!both.some((r) => r) ? "not evaluable" : both.every((r) => !r || r.residualMax === 0) ? "PASS" : "FAIL", both), note: "hard requirement over the runs present" },
    },
  };
}
