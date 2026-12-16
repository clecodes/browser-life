/**
 * The contract every replicator prototype meets (2026-12-07). Five worlds, each built around a different answer to
 * "what is the thing that copies itself?". Shared hard rules:
 *
 * 1. No copy primitive. No rule duplicates a replicator, or its heritable record, in one call. Offspring have to
 *    come out of many small local events (pairing, attaching, placing, reacting, reducing) that can each fail.
 * 2. Replicators are inferred by an observer from the state; the rules never name one.
 * 3. Deterministic: the same seed and condition give the same run on any machine (integer state, the seeded Rng
 *    in ./rng.ts, no Math.random, no Date, no float accumulation that could differ between engines).
 * 4. Matter is closed: the parts replicators are made of are conserved, and `conserved()` proves it.
 */

/** One world. `w` x `h` is the size of its picture in pixels. */
export interface Sim {
  readonly w: number;
  readonly h: number;
  /** Steps taken so far. */
  readonly t: number;
  step(): void;
  /** Paint the world into `out` (w*h*4 bytes, RGBA, alpha 255). Never changes the run. */
  render(out: Uint8ClampedArray): void;
  /** Numbers for the readout and census.csv. Same keys on every call. Never changes the run. Must include
   *  `replicators` (how many the observer finds now) and `births` (replication events inferred so far). */
  census(): Record<string, number>;
  /** A count that must not change over the run (total parts of all kinds). */
  conserved(): number;
  /** FNV-1a style digest of the full state, for the determinism test. */
  digest(): number;
  /** Optional observer-side family view (see ./lineage.ts). Reading it never changes the run or the digest. */
  lineage?: LineageView;
}

/** Who descends from whom, as the observer reconstructs it. A family is one heritable record (a tape, a layer
 *  pattern); a new family's parent is the family of the individual it was copied from. */
export interface LineageView {
  tree: import('./lineage.ts').Genealogy;
  /** Paint the world with every replicator in its family's colour. */
  render(out: Uint8ClampedArray): void;
  /** How much replicator material each family (tree id) holds now. */
  counts(): Map<number, number>;
  /** The same material sorted by the headline trait: one count per bin of `SimDef.headline`. */
  traitBins(): number[];
  /** The mean of that trait over the same material, before binning (NaN when there is none). */
  traitMean(): number;
}

/** `evolve`: variation on, heritable differences matter. `nomut`: variation off (copying is exact, no novelty).
 *  `neutral`: variation on, but heritable differences change no rate (drift only). */
export type Condition = 'evolve' | 'nomut' | 'neutral';
export const CONDITIONS: readonly Condition[] = ['evolve', 'nomut', 'neutral'];

/** A head-to-head test. Run `condition` from `seed` for the movie length, take what the world holds at the end,
 *  and put it in a fresh world beside the founder stock, half and half, with variation off. Material carries a hidden
 *  origin tag that no rule reads. `share` is the fraction of replicator material descended from the evolved half at
 *  the end (0.5 = no advantage). */
export interface AssayResult { share: number; note: string }

export interface SimDef {
  key: string;
  title: string;
  /** Two or three plain sentences: what the parts are, how a copy comes about, what can vary. */
  summary: string;
  /** What each colour in the picture means. */
  legend: { colour: string; label: string }[];
  /** Which census keys are heritable traits worth plotting (2 to 4 of them). */
  traits: string[];
  /** Optional (with a family view): the one heritable trait that best shows the direction of change, as a small
   *  whole number per replicator. `bins` are the colours of its values 0, 1, 2, ... (the last bin is "or more"). */
  headline?: { label: string; bins: number[] };
  /** Default length of a movie run, in steps. */
  movieSteps: number;
  /** Steps per animation frame on the page. */
  stepsPerFrame: number;
  create(seed: number, condition: Condition): Sim;
  assay(seed: number, condition: Condition): AssayResult;
  /** Optional: the first contest world of the assay, as a world to watch. `source` is a run of this model taken to
   *  `movieSteps`; the result is painted by hidden origin (end-of-run stock against founder stock) and its census
   *  carries `evolvedShare`, the assay's measure. Null when the run left no stock to plant (the assay has no
   *  contest then either). */
  race?(source: Sim, seed: number): Sim | null;
  /** Length of a race, in steps. */
  raceSteps?: number;
  /** Optional: a close-up picture of one replicator being copied, drawn from `sim` (a world made by `create`).
   *  `twin`, if given, is a second world in exactly the same state; the view may run it ahead (and so use it up) to
   *  choose a replicator worth watching. */
  closeup?(sim: Sim, twin?: Sim): CloseupView;
}

/** A second picture of a running world, with its own size. Drawing it never changes the run. */
export interface CloseupView { readonly w: number; readonly h: number; render(out: Uint8ClampedArray): void }
