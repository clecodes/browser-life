/**
 * Droplet genes: one run of the sandbox kernel, one JSON result file.
 *
 * Usage (deno, no GPU needed):
 *   deno run -A --no-lock experiments/dropgenes/run.ts --genes 2 --cap 16 --gated 1 --mutPar 1e-6 \
 *     --size 64 --steps 200000 --seed 5 --out runs/dropgenes/<name>.json
 *
 * Options: --size N (square), --steps N, --seed N, --genes K, --cap sites per tile at wall 1.0,
 *   --gated 1|0, --mutPar p, --census steps between tracker censuses (default 50),
 *   --report steps between time-series rows (default 2000), --founders grid|one, --spacing tiles (default 16),
 *   --ov '{"kDecT":0.03}' any other DropGenesConfig overrides, --out file (omit to print the summary only),
 *   --snapshot 1 prints an ASCII picture at the end.
 *
 * Ladder worlds (heritable trait, docs/droplet-genes-trait-2026-11-21/PLAN.md): --levels V (levels per gene; turns
 *   the ladder on), --mutLevel p (chance a new copy is one level away), --neutral 1 (neutral twin),
 *   --startLevel v (the level every founder copy starts at, default 0), --series steps between rows of the
 *   level time series (default 500). --mutPar must be 0. The output then has a `ladder` section in the summary,
 *   a `ladder` object on every report row and a `levelSeries` array; nothing else changes.
 * Linked templates (docs/droplet-genes-linked-2026-11-21/PLAN.md) are switched on through --ov, for example
 *   --ov '{"linked":true,"linkSites":"molecule","linkJoin":0.2,"linkBreak":0.001,"linkLoss":0.001}'
 * and --templates linked|single says what the founders carry (default linked when linking is on): two full
 * templates per wall tile, or two single copies of every gene. Either way that is two copies of each gene.
 * A linked run counts a gene wherever it sits (complete, copies, heredity) and adds a `linked` block to the
 * summary and to each report row. Without linking the output is what it was.
 *
 * Added for the second linked screen (docs/droplet-genes-linked2-2026-11-21/PLAN.md), new fields only:
 *   summary.deathGenes        for compartments the tracker saw end: which genes were missing at their last census
 *   summary.lastCompartments  what the arena held at the last census before the first census with no compartment
 *   lengths (beside summary and rows, linked runs only): molecules by genes carried at every census, whole arena
 *
 * GROW worlds (accessory genes, docs/droplet-genes-grow-2026-11-22/PLAN.md, DESIGN.md and BUILD.md):
 *   --grow keeper,builder,hoarder,none,none   the accessory slots (turns GROW on; needs --genes 1)
 *   --strength s  --gain g  --loss l  --twin 1   payoff strength, gain and loss per new copy, the neutral twin
 *   --growFounders core[,keeper,...]   the kinds every founder carries, two copies each per wall tile (default core)
 *   --carryMin n   copies from which a compartment carries a kind (default 8, fixed by the plan)
 *   --addAt step --addKinds keeper[,...]   stage 0c: at that census, add two copies per kind per wall tile to the
 *       compartments whose centre lies on the dark squares of a 16-tile chequerboard
 * The output then has a `grow` section in the summary, a `grow` object on every report row, a `growSeries` table
 * (one row per census) and, with --addAt, an `addSeries` table; nothing else changes. Kind names: core, the
 * paying kinds by function, and the decoys decoyA, decoyB, ... in slot order.
 *
 * "Held" for a run (docs/droplet-genes-2026-11-21/PLAN.md): over the last tenth of the run the mean number of
 * compartments is at least 10 and at least half of them carry every gene.
 */

import { DG_SCALE, DropGenesKernel, defaultDropGenesConfig, type DropGenesConfig } from '../../apps/lab/src/dropgenes/kernel.ts';
import { CompartmentTracker, gene0Share, heredity, heredityDelayed, parasiteShare, type Census } from '../../apps/lab/src/dropgenes/observe.ts';
import {
  DescentWindow,
  heredityLastSeen,
  ladderGene0Share,
  ladderLevelCounts,
  ladderMeanLevel,
  ladderTopShare,
  type ResponseReadout,
} from '../../apps/lab/src/dropgenes/observe.ts';
import { addLinkedCounts, geneCopiesWithLinked, linkedCounts, linkedReadout, type LinkedCounts, type LinkedReadout } from '../../apps/lab/src/dropgenes/observe.ts';
import { deathReadout } from '../../apps/lab/src/dropgenes/observe.ts';
import { dgGrowKindNames, dgGrowSpecies, type DgGrowKind } from '../../apps/lab/src/dropgenes/kernel.ts';
import { CarrierDescent, growCensus, growGeneCountTrait, growLayout, type Compartment, type GrowCensusReadout } from '../../apps/lab/src/dropgenes/observe.ts';
import { GROW_ADD_COLUMNS, GROW_CARRY_MIN, growFirstCarried, growKindIndices, growSeriesColumns, growWindow, growWindowBounds } from './grow-lib.ts';

function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) throw new Error(`Unexpected argument: ${a}`);
    const v = argv[i + 1] !== undefined && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
    out[a.slice(2)] = v;
  }
  return out;
}

function num(args: Record<string, string>, key: string, dflt: number): number {
  if (args[key] === undefined) return dflt;
  const v = Number(args[key]);
  if (!Number.isFinite(v)) throw new Error(`--${key} must be a number, got ${args[key]}`);
  return v;
}

const KNOWN = new Set(['size', 'steps', 'seed', 'genes', 'cap', 'gated', 'mutPar', 'census', 'report', 'founders', 'spacing', 'ov', 'out', 'snapshot', 'label', 'templates']);
for (const k of ['levels', 'mutLevel', 'neutral', 'startLevel', 'series']) KNOWN.add(k); // ladder worlds
const GROW_OPTIONS = ['strength', 'gain', 'loss', 'twin', 'growFounders', 'carryMin', 'addAt', 'addKinds'];
for (const k of ['grow', ...GROW_OPTIONS]) KNOWN.add(k); // GROW worlds
const args = parseArgs(Deno.args);
for (const k of Object.keys(args)) if (!KNOWN.has(k)) throw new Error(`Unknown option --${k}`);

const size = num(args, 'size', 64);
const steps = num(args, 'steps', 20000);
const seed = num(args, 'seed', 1);
// The kernel reads the seed as a u32, so 1 and 4294967297 would run the same trajectory under two recorded seeds.
if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error(`--seed must be an integer in 0..4294967295, got ${args.seed}`);
const genes = num(args, 'genes', 2);
const censusEvery = num(args, 'census', 50);
const reportEvery = num(args, 'report', 2000);
if (!Number.isInteger(censusEvery) || censusEvery < 1) throw new Error(`--census must be a positive integer, got ${args.census}`);
if (!Number.isInteger(reportEvery) || reportEvery < 1) throw new Error(`--report must be a positive integer, got ${args.report}`);
const founders = args.founders ?? 'grid';
const spacing = num(args, 'spacing', 16);
const overrides = JSON.parse(args.ov ?? '{}') as Partial<DropGenesConfig>;
// A run is identified by its own flags; an override of one of these would make the file name and the recorded
// seed, size or arm disagree with what actually ran.
for (const k of ['seed', 'width', 'height', 'genes', 'capPerTile', 'gated', 'mutPar']) {
  if (k in overrides) throw new Error(`--ov must not set ${k}; use the matching option`);
}
// Ladder worlds: the ladder keys enter the configuration only when --levels is given, so a first-rung run's
// recorded configuration is unchanged.
const ladderLevels = num(args, 'levels', 0);
const ladderOn = ladderLevels > 0;
const ladderNeutral = (args.neutral ?? '0') !== '0';
const startLevel = num(args, 'startLevel', 0);
const seriesEvery = num(args, 'series', 500);
for (const k of ['ladderLevels', 'mutLevel', 'ladderNeutral']) {
  if (k in overrides) throw new Error(`--ov must not set ${k}; use --levels, --mutLevel, --neutral`);
}
if (!ladderOn && (args.mutLevel !== undefined || args.neutral !== undefined || args.startLevel !== undefined || args.series !== undefined)) {
  throw new Error('--mutLevel, --neutral, --startLevel and --series need --levels');
}
if (ladderOn && seriesEvery % censusEvery !== 0) throw new Error('--series must be a multiple of --census');
const ladderCfg: Partial<DropGenesConfig> = ladderOn ? { ladderLevels, mutLevel: num(args, 'mutLevel', 0), ladderNeutral } : {};
// GROW worlds: the GROW keys enter the configuration only when --grow is given, so every other run's recorded
// configuration is unchanged.
const growOn = args.grow !== undefined;
for (const k of ['growKinds', 'growStrength', 'growGain', 'growLoss', 'growNeutral']) {
  if (k in overrides) throw new Error(`--ov must not set ${k}; use --grow, --strength, --gain, --loss, --twin`);
}
if (!growOn) for (const k of GROW_OPTIONS) if (args[k] !== undefined) throw new Error(`--${k} needs --grow`);
if (growOn && ladderOn) throw new Error('--grow and --levels cannot be combined');
const growKinds = growOn ? (args.grow.split(',').map((v) => v.trim()) as DgGrowKind[]) : [];
const growTwin = (args.twin ?? '0') !== '0';
const growCfg: Partial<DropGenesConfig> = growOn
  ? { growKinds, growStrength: num(args, 'strength', 0), growGain: num(args, 'gain', 0), growLoss: num(args, 'loss', 0), growNeutral: growTwin }
  : {};
if (reportEvery % censusEvery !== 0) throw new Error('--report must be a multiple of --census');
if (steps % censusEvery !== 0) throw new Error('--steps must be a multiple of --census');

const cfg = defaultDropGenesConfig({
  width: size,
  height: size,
  seed,
  genes,
  capPerTile: num(args, 'cap', 16),
  gated: (args.gated ?? '1') !== '0',
  mutPar: num(args, 'mutPar', 0),
  ...overrides,
  ...ladderCfg,
  ...growCfg,
});
// PLAN fixes kRepPar = 2 * kRep. defaultDropGenesConfig derives it when only kRep is overridden; refuse any other ratio.
if (cfg.kRepPar !== 2 * cfg.kRep) throw new Error(`kRepPar (${cfg.kRepPar}) must be 2 * kRep (${cfg.kRep}); leave kRepPar out of --ov`);
const world = new DropGenesKernel(cfg);
const K = cfg.genes;
const S = world.p.species;
// GROW: kinds are the core (0) and one per slot (1 + j); kind k is species dgGrowSpecies(k). The kernel has
// validated the menu by now.
const growNames = growOn ? dgGrowKindNames(growKinds) : [];
const growKindCount = growNames.length;
const carryMin = num(args, 'carryMin', GROW_CARRY_MIN);
const growFounderKinds = growOn ? growKindIndices(growKinds, (args.growFounders ?? 'core').split(',').map((v) => v.trim())) : [];
if (growOn && !growFounderKinds.includes(0)) throw new Error('--growFounders must include core');
if ((args.addAt === undefined) !== (args.addKinds === undefined)) throw new Error('--addAt and --addKinds go together');
const addAt = args.addAt === undefined ? null : num(args, 'addAt', 0);
const addKinds = args.addKinds === undefined ? [] : growKindIndices(growKinds, args.addKinds.split(',').map((v) => v.trim()));
/** Stage 0c: the side of a chequerboard square, in tiles. */
const ADD_SQUARE = 16;
if (addAt !== null) {
  if (!Number.isInteger(addAt) || addAt <= 0 || addAt >= steps || addAt % censusEvery !== 0) throw new Error('--addAt must be a census step inside the run');
  if (addKinds.includes(0)) throw new Error('--addKinds cannot hold the core');
  if (size % (2 * ADD_SQUARE) !== 0) throw new Error(`--addAt needs a size that is a multiple of ${2 * ADD_SQUARE} (a chequerboard of ${ADD_SQUARE}-tile squares on a torus)`);
}
const growL = growOn ? growLayout(growKinds, carryMin, cfg.geneSat) : null;
/** Parasite share of a compartment's copies. In a GROW world the slots come after the parasite and count in the total. */
const parShare = (copies: number[]): number | null => (growOn ? parasiteShare(copies, K, S) : parasiteShare(copies, K));

if (founders === 'one') {
  world.seedDroplet(size >> 1, size >> 1, 3);
} else {
  const gridN = Math.max(1, Math.floor(size / spacing));
  for (let gy = 0; gy < gridN; gy++) {
    for (let gx = 0; gx < gridN; gx++) {
      world.seedDroplet(Math.floor(((gx + 0.5) / gridN) * size), Math.floor(((gy + 0.5) / gridN) * size), 3);
    }
  }
}
// Linked templates: what the founders carry. Two copies of every gene per wall tile in both forms.
const linked = cfg.linked === true;
const founderTemplates = args.templates ?? (linked ? 'linked' : 'single');
if (founderTemplates !== 'linked' && founderTemplates !== 'single') throw new Error(`--templates must be linked or single, got ${founderTemplates}`);
if (founderTemplates === 'linked' && !linked) throw new Error('--templates linked needs "linked": true in --ov');
if (ladderOn && linked) throw new Error('A ladder world cannot have linked templates');
if (growOn) world.seedGrow(2, growFounderKinds.map(dgGrowSpecies), 0.125); // by species: the same tiles, amounts and order as seedTemplates(2, 0.125, 0)
else if (ladderOn) world.seedTemplatesAtLevel(2, startLevel, 0.125);
else if (founderTemplates === 'linked') world.seedLinked(2, 0.125);
else world.seedTemplates(2, 0.125, 0);
/** What the tracker reads: T, or with linking on the per-tile gene copies, single plus linked, in T's layout. */
const copiesBuf = linked ? new Uint32Array(world.T.length) : null;
const copiesNow = (): Uint32Array => (copiesBuf ? geneCopiesWithLinked(world.T, world.L, K, copiesBuf) : world.T);

/** Steps after a split at which daughters are read again for the heredity readout (PLAN.md amendment 1). */
const HEREDITY_DELAY = 500;
// A split seen at census s is read at s + HEREDITY_DELAY, which is only observed when that is a census step.
if (HEREDITY_DELAY % censusEvery !== 0) throw new Error(`--census must divide the heredity delay ${HEREDITY_DELAY}, got ${censusEvery}`);
const tracker = new CompartmentTracker(size, size, S, K, {
  wallMin: cfg.gateHi, bareMax: cfg.gateLo, completeMin: 1, heredityDelay: HEREDITY_DELAY,
  ...(ladderOn ? { ladderLevels, ladderNeutral } : {}),
  ...(growL ? { grow: growL } : {}),
});

interface Row {
  step: number;
  compartments: number;
  complete: number;
  meanArea: number;
  meanCopies: number;
  /** total copies per species over the whole arena (essential genes then parasite) */
  totals: number[];
  strandedShare: number;
  /** stranded split by tile wall: bare (at or below gateLo), halo (between), small patches (below minArea) */
  strandedBareShare: number;
  strandedHaloShare: number;
  strandedSmallShare: number;
  parasiteShare: number;
  /** variance among compartments of the gene-0 share, and of the parasite share */
  varGene0: number | null;
  varParasite: number | null;
  wallShare: number;
  fissions: number;
  fusions: number;
  deaths: number;
  denovo: number;
  /** Linked runs only: the linked-template readout over the whole arena at this census. */
  linked?: LinkedReadout;
  /** Ladder worlds only. */
  ladder?: LadderRow;
  /** GROW worlds only. */
  grow?: GrowRow;
}

/** GROW readouts of one census (kinds: the core, then one per slot). */
interface GrowRow {
  /** Mean gene count and decoy count over the compartments (null: no compartment). */
  meanGeneCount: number | null;
  meanDecoyCount: number | null;
  /** Compartments at each gene count. */
  atCount: number[];
  /** Per kind: the share of compartments that carry it (null: no compartment). */
  carriage: number[] | null;
  /** Working cover per kind: over all compartment tiles, and over the tiles of the compartments that carry it. */
  cover: (number | null)[];
  coverCarriers: (number | null)[];
  /** Response check with gene count as the trait, over the report window that ends at this row. */
  resp: ResponseReadout | null;
}

/** Ladder readouts of one census (levels run 0 .. V - 1; the top level is the parasite end). */
interface LadderRow {
  /** Copy-weighted mean level of the copies inside compartments, and per gene. */
  levelMean: number | null;
  levelMeanByGene: (number | null)[];
  /** Share of the copies inside compartments at each level. */
  levelShares: number[];
  /** Across compartments: the distribution of each compartment's own mean level. */
  compLevel: { n: number; mean: number | null; sd: number | null; min: number | null; q10: number | null; q50: number | null; q90: number | null; max: number | null };
  /** Compartments by their mean level rounded to the nearest level. */
  compLevelCounts: number[];
  /** Free templates, outside every compartment: mean level, shares by level, and the mean on bare tiles only. */
  strandedLevelMean: number | null;
  strandedLevelShares: number[];
  strandedBareLevelMean: number | null;
  /** Mean level of every copy in the arena. */
  allLevelMean: number | null;
  /** Response check over the report window that ends at this row (null for a row with no window before it). */
  resp: ResponseReadout | null;
}

function ladderRowOf(c: Census, resp: ResponseReadout | null): LadderRow {
  const V = ladderLevels;
  const inComp = new Array<number>(S).fill(0);
  for (const k of c.compartments) for (let s = 0; s < S; s++) inComp[s] += k.copies[s];
  const counts = ladderLevelCounts(inComp, K, V);
  const tot = counts.reduce((a, b) => a + b, 0);
  const zs = c.compartments.map((k) => ladderMeanLevel(k.copies, K, V)).filter((v): v is number => v !== null).sort((a, b) => a - b);
  const q = (f: number) => (zs.length ? zs[Math.min(zs.length - 1, Math.floor(f * zs.length))] : null);
  const zMean = zs.length ? zs.reduce((a, b) => a + b, 0) / zs.length : null;
  const zVar = variance(zs);
  const compCounts = new Array<number>(V).fill(0);
  for (const z of zs) compCounts[Math.min(V - 1, Math.round(z))]++;
  const sCounts = ladderLevelCounts(c.stranded, K, V);
  const sTot = sCounts.reduce((a, b) => a + b, 0);
  return {
    levelMean: ladderMeanLevel(inComp, K, V),
    levelMeanByGene: Array.from({ length: K }, (_, k) => ladderMeanLevel(inComp.slice(k * V, (k + 1) * V), 1, V)),
    levelShares: counts.map((n) => (tot > 0 ? n / tot : 0)),
    compLevel: { n: zs.length, mean: zMean, sd: zVar === null ? null : Math.sqrt(zVar), min: q(0), q10: q(0.1), q50: q(0.5), q90: q(0.9), max: zs.length ? zs[zs.length - 1] : null },
    compLevelCounts: compCounts,
    strandedLevelMean: ladderMeanLevel(c.stranded, K, V),
    strandedLevelShares: sCounts.map((n) => (sTot > 0 ? n / sTot : 0)),
    strandedBareLevelMean: ladderMeanLevel(c.strandedBare, K, V),
    allLevelMean: ladderMeanLevel(inComp.map((n, s) => n + c.stranded[s]), K, V),
    resp,
  };
}

function variance(xs: number[]): number | null {
  if (xs.length < 2) return null;
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return xs.reduce((a, b) => a + (b - m) * (b - m), 0) / (xs.length - 1);
}

function rowOf(c: Census): Row {
  const comps = c.compartments;
  const totals = new Array<number>(S).fill(0);
  let inComp = 0;
  let area = 0;
  for (const k of comps) {
    area += k.area;
    for (let s = 0; s < S; s++) { totals[s] += k.copies[s]; inComp += k.copies[s]; }
  }
  let strandedTot = 0;
  for (let s = 0; s < S; s++) { totals[s] += c.stranded[s]; strandedTot += c.stranded[s]; }
  const all = inComp + strandedTot;
  const share = (part: number[]) => (all > 0 ? part.reduce((a, b) => a + b, 0) / all : 0);
  let wall = 0;
  for (let i = 0; i < world.nTiles; i++) wall += world.W[i];
  const g0 = comps.map((k) => gene0Share(k.copies, K)).filter((v): v is number => v !== null);
  const ps = comps.map((k) => parShare(k.copies)).filter((v): v is number => v !== null);
  if (ladderOn) return ladderBaseRow(c, totals, inComp, strandedTot, area, wall, share);
  return {
    step: c.step,
    compartments: comps.length,
    complete: comps.filter((k) => k.complete).length,
    meanArea: comps.length ? area / comps.length : 0,
    meanCopies: comps.length ? inComp / comps.length : 0,
    totals,
    strandedShare: all > 0 ? strandedTot / all : 0,
    strandedBareShare: share(c.strandedBare),
    strandedHaloShare: share(c.strandedHalo),
    strandedSmallShare: share(c.strandedSmall),
    parasiteShare: all > 0 && S > 0 ? totals[K] / all : 0,
    varGene0: K >= 2 ? variance(g0) : null,
    varParasite: variance(ps),
    wallShare: wall / (world.nTiles * cfg.initMatterPerTile),
    fissions: tracker.totals.fissions,
    fusions: tracker.totals.fusions,
    deaths: tracker.totals.deaths,
    denovo: tracker.totals.denovo,
    ...(linked ? { linked: linkedReadout(linkedCounts(world.T, world.L, K)) } : {}),
  };
}

/** Copies per species over the whole arena and inside compartments at one census (linked runs: a gene counted wherever it sits). */
function holdings(c: Census): { step: number; compartments: number; complete: number; arena: number[]; inCompartments: number[] } {
  const inCompartments = new Array<number>(S).fill(0);
  for (const k of c.compartments) for (let s = 0; s < S; s++) inCompartments[s] += k.copies[s];
  return {
    step: c.step,
    compartments: c.compartments.length,
    complete: c.compartments.filter((k) => k.complete).length,
    arena: inCompartments.map((v, s) => v + c.stranded[s]),
    inCompartments,
  };
}

/**
 * The first-rung row fields for a ladder world, where the species layout differs: the parasite share is the
 * share at the top level, and the gene-0 share counts gene 0 at every level.
 */
function ladderBaseRow(c: Census, totals: number[], inComp: number, strandedTot: number, area: number, wall: number, share: (part: number[]) => number): Row {
  const comps = c.compartments;
  const all = inComp + strandedTot;
  const g0 = comps.map((k) => ladderGene0Share(k.copies, K, ladderLevels)).filter((v): v is number => v !== null);
  const ps = comps.map((k) => ladderTopShare(k.copies, K, ladderLevels)).filter((v): v is number => v !== null);
  return {
    step: c.step,
    compartments: comps.length,
    complete: comps.filter((k) => k.complete).length,
    meanArea: comps.length ? area / comps.length : 0,
    meanCopies: comps.length ? inComp / comps.length : 0,
    totals,
    strandedShare: all > 0 ? strandedTot / all : 0,
    strandedBareShare: share(c.strandedBare),
    strandedHaloShare: share(c.strandedHalo),
    strandedSmallShare: share(c.strandedSmall),
    parasiteShare: ladderTopShare(totals, K, ladderLevels) ?? 0,
    varGene0: K >= 2 ? variance(g0) : null,
    varParasite: variance(ps),
    wallShare: wall / (world.nTiles * cfg.initMatterPerTile),
    fissions: tracker.totals.fissions,
    fusions: tracker.totals.fusions,
    deaths: tracker.totals.deaths,
    denovo: tracker.totals.denovo,
  };
}

// Ladder accumulators (unused in a first-rung run).
const levelTrait = (copies: number[]) => ladderMeanLevel(copies, K, ladderLevels);
/** [step, compartments, copies anywhere, mean level of all copies, mean level in compartments, top-level share of all copies] */
const levelSeries: (number | null)[][] = [];
const lateLadder = { n: 0, level: 0, compMean: 0, compMeanN: 0, compSd: 0, compSdN: 0, top: 0, stranded: 0, strandedN: 0, all: 0, allN: 0 };
let peakAllLevel: number | null = null;
let lastWithCopies: { step: number; copies: number; allLevelMean: number; topShare: number } | null = null;
let descent: DescentWindow | null = null;
const responses: { step: number; r: ResponseReadout }[] = [];
function ladderCensus(c: Census, s: number, late: boolean): ResponseReadout | null {
  const V = ladderLevels;
  const inComp = new Array<number>(S).fill(0);
  for (const k of c.compartments) for (let sp = 0; sp < S; sp++) inComp[sp] += k.copies[sp];
  const everywhere = inComp.map((n, sp) => n + c.stranded[sp]);
  const copies = everywhere.reduce((a, b) => a + b, 0);
  const allLevel = ladderMeanLevel(everywhere, K, V);
  const compLevel = ladderMeanLevel(inComp, K, V);
  if (allLevel !== null && copies >= 50) {
    if (peakAllLevel === null || allLevel > peakAllLevel) peakAllLevel = allLevel;
    lastWithCopies = { step: s, copies, allLevelMean: allLevel, topShare: ladderTopShare(everywhere, K, V) ?? 0 };
  }
  if (s % seriesEvery === 0) levelSeries.push([s, c.compartments.length, copies, allLevel, compLevel, ladderTopShare(everywhere, K, V)]);
  if (late) {
    if (compLevel !== null) {
      lateLadder.n++;
      lateLadder.level += compLevel;
      lateLadder.top += ladderTopShare(inComp, K, V) ?? 0;
    }
    const zs = c.compartments.map((k) => levelTrait(k.copies)).filter((v): v is number => v !== null);
    if (zs.length > 0) {
      lateLadder.compMean += zs.reduce((a, b) => a + b, 0) / zs.length;
      lateLadder.compMeanN++;
    }
    const zv = variance(zs);
    if (zv !== null) {
      lateLadder.compSd += Math.sqrt(zv);
      lateLadder.compSdN++;
    }
    const st = ladderMeanLevel(c.stranded, K, V);
    if (st !== null) {
      lateLadder.stranded += st;
      lateLadder.strandedN++;
    }
    if (allLevel !== null) {
      lateLadder.all += allLevel;
      lateLadder.allN++;
    }
  }
  // Response check: one window per report interval.
  let resp: ResponseReadout | null = null;
  if (descent) descent.update(c);
  if (s % reportEvery === 0) {
    if (descent) {
      resp = descent.finish(c);
      responses.push({ step: s, r: resp });
    }
    descent = new DescentWindow(c, levelTrait);
  }
  return resp;
}

// GROW accumulators (unused in any other run).
/** One row per census: see growSeriesColumns. */
const growSeries: number[][] = [];
/** Stage 0c, one row per census from the addition on: see GROW_ADD_COLUMNS. */
const addSeries: number[][] = [];
const geneCountTrait = (copies: number[]) => growGeneCountTrait(copies, growL!);
const carriesSet = (c: Compartment) => addKinds.every((k) => c.carried![k]);
let growDescent: DescentWindow | null = null;
const growResponses: { step: number; r: ResponseReadout }[] = [];
let carrierDescent: CarrierDescent | null = null;
let addition: Record<string, unknown> | null = null;

/**
 * Stage 0c's addition, right after the census `c` of step --addAt: two copies of each kind of the test set on
 * every tile of the compartments whose centre lies on a dark square, the matter taken from those tiles as
 * seeding does. A tile short of soluble matter gets a whole smaller set (kernel.seedGrow, 'reduce'), counted
 * below. The lines of descent are marked from the compartments that received the set.
 */
function growAddition(c: Census): void {
  const labels = tracker.labels!;
  const squares = size / ADD_SQUARE;
  const chosen = new Set<number>();
  c.compartments.forEach((k, idx) => {
    const sx = Math.floor(k.cx / ADD_SQUARE) % squares;
    const sy = Math.floor(k.cy / ADD_SQUARE) % squares;
    if ((sx + sy) % 2 === 1) chosen.add(idx);
  });
  const tiles: number[] = [];
  for (let i = 0; i < world.nTiles; i++) if (labels[i] > 0 && chosen.has(labels[i] - 1)) tiles.push(i);
  const species = addKinds.map(dgGrowSpecies);
  const res = world.seedGrow(2, species, cfg.gateHi, { tiles, short: 'reduce' });
  // What each compartment holds of the set just after the addition.
  const held = c.compartments.map(() => new Array<number>(species.length).fill(0));
  for (let i = 0; i < world.nTiles; i++) {
    if (labels[i] === 0) continue;
    for (let j = 0; j < species.length; j++) held[labels[i] - 1][j] += world.T[i * S + species[j]];
  }
  const received = c.compartments.filter((_, idx) => chosen.has(idx) && held[idx].every((v) => v > 0));
  const marked = new Set(received.map((k) => k.uid));
  let fromMarked = 0;
  let fromOther = 0;
  let nonMarked = 0;
  c.compartments.forEach((k, idx) => {
    const carrier = held[idx].every((v) => v >= carryMin);
    if (carrier && marked.has(k.uid)) fromMarked++;
    else if (carrier) fromOther++;
    else if (marked.has(k.uid)) nonMarked++;
  });
  carrierDescent = new CarrierDescent(c, marked);
  const n = c.compartments.length;
  addSeries.push([c.step, n, fromMarked + fromOther, fromMarked, fromOther, nonMarked, n - fromMarked - fromOther - nonMarked, 0, 0]);
  addition = {
    step: c.step, kinds: addKinds.map((k) => growNames[k]), perKind: 2, square: ADD_SQUARE,
    /** Compartments at the census of the addition; those on dark squares; those that got at least one copy of every kind. */
    compartments: n, chosen: chosen.size, received: received.length,
    /** Compartments holding carryMin or more of every kind of the set just after the addition. */
    carriersAfter: fromMarked + fromOther,
    tiles: res.tiles, copies: res.copies, shortTiles: res.shortTiles, shortCopies: res.shortCopies,
  };
}

function growCensusStep(c: Census, s: number): { g: GrowCensusReadout; resp: ResponseReadout | null } {
  const g = growCensus(c, growL!);
  let area = 0;
  let copies = 0;
  let sumG = 0;
  let sumD = 0;
  for (const k of c.compartments) {
    area += k.area;
    sumG += k.geneCount!;
    sumD += k.decoyCount!;
    for (let sp = 0; sp < S; sp++) copies += k.copies[sp];
  }
  growSeries.push([s, g.compartments, area, copies, sumG, sumD, ...g.carriers]);
  // Response check with gene count as the trait: one window per report interval, as the ladder's.
  let resp: ResponseReadout | null = null;
  if (growDescent) growDescent.update(c);
  if (s % reportEvery === 0) {
    if (growDescent) {
      resp = growDescent.finish(c);
      growResponses.push({ step: s, r: resp });
    }
    growDescent = new DescentWindow(c, geneCountTrait);
  }
  // Stage 0c. The census of the addition itself is read before the copies are added; the first row of addSeries
  // is the state just after.
  if (addAt !== null && s === addAt) growAddition(c);
  else if (carrierDescent) {
    carrierDescent.update(c);
    const cc = carrierDescent.counts(c, carriesSet);
    addSeries.push([s, cc.compartments, cc.carriersFromCarriers + cc.carriersFromNon + cc.orphanCarriers, cc.carriersFromCarriers, cc.carriersFromNon, cc.nonFromCarriers, cc.nonFromNon, cc.orphanCarriers, cc.orphanNon]);
  }
  return { g, resp };
}
function growRowOf(g: GrowCensusReadout, resp: ResponseReadout | null): GrowRow {
  return {
    meanGeneCount: g.meanGeneCount, meanDecoyCount: g.meanDecoyCount, atCount: g.atCount,
    carriage: g.compartments > 0 ? g.carriers.map((v) => v / g.compartments) : null,
    cover: g.cover, coverCarriers: g.coverCarriers, resp,
  };
}

const rows: Row[] = [];
const lateFrom = steps - Math.floor(steps / 10);
let lateN = 0;
let lateComps = 0;
let lateComplete = 0;
let extinctAt: number | null = null;
const t0 = performance.now();
let lastCensus = tracker.observe(0, world.W, copiesNow());
/** Linked runs: counts summed over the censuses of the late window (pooled, so a census with more templates weighs more). */
let lateLinked: LinkedCounts | null = null;
let lateLinkedN = 0;
/** Linked runs: molecules by genes carried (byLength[len - 1]) at every census from step 0, whole arena. */
const lengthSeries: number[][] = [];
if (linked) lengthSeries.push(linkedCounts(world.T, world.L, K).byLength);
/** The last census that had a compartment, and (frozen at the first census with none) what the arena held then. */
type Holdings = ReturnType<typeof holdings> & { byLength?: number[] };
let lastWith: Holdings | null = lastCensus.compartments.length > 0 ? { ...holdings(lastCensus), ...(linked ? { byLength: lengthSeries[0] } : {}) } : null;
let lastCompartments: Holdings | null = null;
if (ladderOn) ladderCensus(lastCensus, 0, false);
if (growOn) growCensusStep(lastCensus, 0);
for (let s = 1; s <= steps; s++) {
  world.step();
  if (s % censusEvery === 0) {
    const c = tracker.observe(s, world.W, copiesNow());
    lastCensus = c;
    const lcNow = linked ? linkedCounts(world.T, world.L, K) : null;
    if (lcNow) lengthSeries.push(lcNow.byLength.slice());
    if (lcNow && s > lateFrom) {
      const lc = lcNow;
      if (lateLinked === null) lateLinked = lc;
      else addLinkedCounts(lateLinked, lc);
      lateLinkedN++;
    }
    if (c.compartments.length === 0 && extinctAt === null) {
      extinctAt = s;
      lastCompartments = lastWith;
    }
    if (c.compartments.length > 0) lastWith = { ...holdings(c), ...(lcNow ? { byLength: lcNow.byLength.slice() } : {}) };
    if (s > lateFrom) {
      lateN++;
      lateComps += c.compartments.length;
      lateComplete += c.compartments.filter((k) => k.complete).length;
    }
    const resp = ladderOn ? ladderCensus(c, s, s > lateFrom) : null;
    const grown = growOn ? growCensusStep(c, s) : null;
    if (s % reportEvery === 0) {
      const r = rowOf(c);
      if (ladderOn) r.ladder = ladderRowOf(c, resp);
      if (grown) r.grow = growRowOf(grown.g, grown.resp);
      rows.push(r);
      console.error(
        `t=${s} comps=${r.compartments} complete=${r.complete} copies/comp=${r.meanCopies.toFixed(1)} par=${r.parasiteShare.toFixed(3)} ` +
          `fis=${r.fissions} fus=${r.fusions} dead=${r.deaths} denovo=${r.denovo} wall=${r.wallShare.toFixed(3)}`,
      );
      if (r.grow) {
        const gr = r.grow;
        console.error(
          `   genes=${gr.meanGeneCount?.toFixed(3) ?? 'n/a'} decoys=${gr.meanDecoyCount?.toFixed(3) ?? 'n/a'} ` +
            `carried=${gr.carriage ? gr.carriage.map((v, k) => `${growNames[k]}:${v.toFixed(2)}`).join(' ') : 'n/a'} between=${gr.resp?.between?.toFixed(4) ?? 'n/a'}`,
        );
      }
      if (r.ladder) {
        const l = r.ladder;
        console.error(
          `   level=${l.levelMean?.toFixed(3) ?? 'n/a'} comp sd=${l.compLevel.sd?.toFixed(3) ?? 'n/a'} shares=${l.levelShares.map((v) => v.toFixed(2)).join('/')} ` +
            `free=${l.strandedLevelMean?.toFixed(3) ?? 'n/a'} cov=${l.resp?.cov?.toFixed(4) ?? 'n/a'} between=${l.resp?.between?.toFixed(4) ?? 'n/a'} within=${l.resp?.within?.toFixed(4) ?? 'n/a'}`,
        );
      }
    }
    // A world with no wall and no templates cannot change again: stop early, the late window counts as zeros.
    if (c.compartments.length === 0) {
      let anyWall = false;
      for (let i = 0; i < world.nTiles && !anyWall; i++) if (world.W[i] > 0) anyWall = true;
      if (!anyWall) {
        const remaining = Math.floor(steps / censusEvery) - Math.floor(s / censusEvery);
        lateN += Math.max(0, Math.min(remaining, Math.floor((steps - Math.max(s, lateFrom)) / censusEvery)));
        break;
      }
    }
  }
}
const residual = world.totalMatter() - world.initTotalMatter;
const seconds = (performance.now() - t0) / 1000;

const lateMeanComps = lateN > 0 ? lateComps / lateN : 0;
const lateCompleteShare = lateComps > 0 ? lateComplete / lateComps : 0;
const held = lateMeanComps >= 10 && lateCompleteShare >= 0.5;
function ages(xs: number[]): { n: number; median: number | null } {
  const sorted = xs.slice().sort((a, b) => a - b);
  return { n: sorted.length, median: sorted.length ? sorted[sorted.length >> 1] : null };
}
const lifetimes = tracker.totals.lifetimes.slice().sort((a, b) => a - b);
const summary = {
  label: args.label ?? null,
  config: cfg,
  size,
  steps,
  stepsRun: world.stepCount,
  /** Steps between tracker censuses: fissions, fusions and deaths (and complete/incomplete at death) depend on it. */
  census: censusEvery,
  /** How the run was set up and observed, so runs made differently cannot be tabled together unnoticed. */
  protocol: { census: censusEvery, report: reportEvery, heredityDelay: HEREDITY_DELAY, founders, spacing, seedPerGene: 2 },
  /** Effective parasite copy-rate advantage, kRepPar / kRep (PLAN: 2). */
  kRepParRatio: cfg.kRep > 0 ? cfg.kRepPar / cfg.kRep : null,
  seed,
  genes: K,
  gated: cfg.gated,
  mutPar: cfg.mutPar,
  capPerTile: cfg.capPerTile,
  residual: residual.toString(),
  seconds,
  stepsPerSecond: world.stepCount / seconds,
  extinctAt,
  lateMeanCompartments: lateMeanComps,
  lateCompleteShare,
  held,
  fissions: tracker.totals.fissions,
  fusions: tracker.totals.fusions,
  deaths: tracker.totals.deaths,
  deathsComplete: tracker.totals.deathsComplete,
  deathsIncomplete: tracker.totals.deathsIncomplete,
  denovo: tracker.totals.denovo,
  /** Median age at death over observed deaths only (censored: leaves out absorbed and still-alive compartments). */
  medianLifetime: lifetimes.length ? lifetimes[lifetimes.length >> 1] : null,
  ages: {
    observedDeaths: ages(tracker.totals.lifetimes),
    absorbedByFusion: ages(tracker.totals.absorbedAges),
    aliveAtEnd: ages(lastCensus.compartments.map((k) => lastCensus.step - k.bornStep)),
  },
  heredityGene0: K >= 2 ? heredity(tracker.fissionRecords, (c) => gene0Share(c, K)) : null,
  heredityParasite: K >= 1 ? heredity(tracker.fissionRecords, parShare) : null,
  heredityDelay: HEREDITY_DELAY,
  heredityGene0Delayed: K >= 2 ? heredityDelayed(tracker.fissionRecords, (c) => gene0Share(c, K)) : null,
  heredityParasiteDelayed: K >= 1 ? heredityDelayed(tracker.fissionRecords, parShare) : null,
  fissionRecordsKept: tracker.fissionRecords.length,
  /** Compartments the tracker saw end: the genes missing at their last census (observe.ts, DeathReadout). */
  // Not in ladder worlds: the death records and the per-species holdings read copies in the first-rung layout.
  ...(ladderOn ? {} : { deathGenes: deathReadout(tracker.deathRecords, K) }),
  /**
   * The last census that still had a compartment before the first census with none (null: the run never had
   * none): copies per species over the whole arena and inside compartments, and for linked runs molecules by length.
   */
  ...(ladderOn ? {} : { lastCompartments }),
  ...(linked
    ? {
        linked: {
          founders: founderTemplates,
          sites: cfg.linkSites ?? 'gene',
          /** Pooled over the censuses of the last tenth that were reached (0 censuses: the run ended first). */
          lateCensuses: lateLinkedN,
          late: lateLinked ? linkedReadout(lateLinked) : null,
          /** The same readout at the last census the run reached. */
          atEnd: linkedReadout(linkedCounts(world.T, world.L, K)),
        },
      }
    : {}),
};

// Ladder worlds: replace the first-rung readouts that read the species layout K genes + parasite, and add the
// ladder section. A first-rung run does not enter this block and its summary is unchanged.
if (ladderOn) {
  const V = ladderLevels;
  const recs = tracker.fissionRecords;
  const recsLate = recs.filter((r) => r.step > steps / 2);
  const g0 = (c: number[]) => ladderGene0Share(c, K, V);
  const top = (c: number[]) => ladderTopShare(c, K, V);
  const mean = (xs: (number | null)[]) => {
    const v = xs.filter((x): x is number => x !== null && Number.isFinite(x));
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const respOf = (rs: { step: number; r: ResponseReadout }[]) => ({
    windows: rs.length,
    windowsWithCov: rs.filter((x) => x.r.cov !== null).length,
    negativeCov: rs.filter((x) => x.r.cov !== null && x.r.cov < 0).length,
    meanN: mean(rs.map((x) => x.r.n)),
    meanCov: mean(rs.map((x) => x.r.cov)),
    meanBetween: mean(rs.map((x) => x.r.between)),
    meanWithin: mean(rs.map((x) => x.r.within)),
    meanW: mean(rs.map((x) => x.r.meanW)),
    orphans: rs.reduce((a, x) => a + x.r.orphans, 0),
    traitless: rs.reduce((a, x) => a + x.r.traitless, 0),
  });
  const av = (sum: number, n: number) => (n > 0 ? sum / n : null);
  Object.assign(summary, {
    kRepParRatio: world.p.ladderNeutral ? 1 : 2,
    heredityGene0: K >= 2 ? heredity(recs, g0) : null,
    heredityParasite: heredity(recs, top),
    heredityGene0Delayed: K >= 2 ? heredityDelayed(recs, g0) : null,
    heredityParasiteDelayed: heredityDelayed(recs, top),
    ladder: {
      levels: V,
      mutLevel: cfg.mutLevel ?? 0,
      /** The rate the kernel uses: mutLevel rounded to 1 / 65536. */
      mutLevelEffective: world.p.mutLevelQ16 / 65536,
      neutral: ladderNeutral,
      startLevel,
      /** Copy rate (Q16) and function weight by level, as the kernel built them. */
      rateQ16: world.p.ladderRateQ16.slice(0, V),
      weight: world.p.ladderWeight.slice(0, V),
      seriesEvery,
      /** Means over the censuses of the last tenth of the planned run (null: no census there had copies). */
      lateLevelMean: av(lateLadder.level, lateLadder.n),
      lateLevelCensuses: lateLadder.n,
      lateTopShare: av(lateLadder.top, lateLadder.n),
      lateCompLevelMean: av(lateLadder.compMean, lateLadder.compMeanN),
      lateCompLevelSd: av(lateLadder.compSd, lateLadder.compSdN),
      lateStrandedLevelMean: av(lateLadder.stranded, lateLadder.strandedN),
      lateAllLevelMean: av(lateLadder.all, lateLadder.allN),
      /** Highest mean level of all copies at any census with at least 50 copies, and the last such census. */
      peakAllLevelMean: peakAllLevel,
      lastWithCopies,
      /** Parent to daughter resemblance in mean level: at the census of the split (at most `census` steps after it),
       * at the delayed read (survivors only), and scored when last seen (not conditioned on surviving). */
      heredityLevel: heredity(recs, levelTrait),
      heredityLevelDelayed: heredityDelayed(recs, levelTrait),
      heredityLevelLastSeen: heredityLastSeen(recs, levelTrait),
      /** The same three over the splits of the second half of the planned run only. While the level is still
       * moving (the climb from a low start), every compartment resembles every other through the time trend,
       * which inflates parent and control correlations alike; the second half is read after that. */
      heredityLevelSecondHalf: heredity(recsLate, levelTrait),
      heredityLevelDelayedSecondHalf: heredityDelayed(recsLate, levelTrait),
      heredityLevelLastSeenSecondHalf: heredityLastSeen(recsLate, levelTrait),
      /** Response check, one window per report interval: all windows, and those ending in the last tenth. */
      response: respOf(responses),
      responseLate: respOf(responses.filter((x) => x.step > lateFrom)),
      /** The windows that end in the second half of the planned run: what the pass rule reads. */
      responseSecondHalf: respOf(responses.filter((x) => x.step > steps / 2)),
      responseWindowSteps: reportEvery,
    },
  });
}

// GROW worlds: add the grow section. No other run enters this block.
if (growOn) {
  const recs = tracker.fissionRecords;
  const mean = (xs: (number | null)[]) => {
    const v = xs.filter((x): x is number => x !== null && Number.isFinite(x));
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const respOf = (rs: { step: number; r: ResponseReadout }[]) => ({
    windows: rs.length,
    windowsWithBetween: rs.filter((x) => x.r.between !== null).length,
    meanN: mean(rs.map((x) => x.r.n)),
    meanCov: mean(rs.map((x) => x.r.cov)),
    meanBetween: mean(rs.map((x) => x.r.between)),
    meanWithin: mean(rs.map((x) => x.r.within)),
    meanW: mean(rs.map((x) => x.r.meanW)),
    orphans: rs.reduce((a, x) => a + x.r.orphans, 0),
    traitless: rs.reduce((a, x) => a + x.r.traitless, 0),
  });
  const bounds = growWindowBounds(steps);
  Object.assign(summary, {
    grow: {
      /** Kind names in kind order (the core, then one per slot), and the menu as the kernel was given it. */
      kinds: growNames,
      menu: growKinds,
      strength: cfg.growStrength ?? 0,
      /** The strength the kernel uses, in 1024ths: 0 in the twin. */
      strengthQ10: world.p.growSQ10,
      gain: cfg.growGain ?? 0,
      loss: cfg.growLoss ?? 0,
      /** The rates the kernel uses: rounded to 1 / 65536. */
      gainEffective: world.p.growGainQ16 / 65536,
      lossEffective: world.p.growLossQ16 / 65536,
      twin: growTwin,
      founders: growFounderKinds.map((k) => growNames[k]),
      carryMin,
      /** Stage 0c: what was added, where and how much (null: no addition). */
      addition,
      /** DESIGN.md section 6: the last tenth of the planned run, and the tenth before it (see GrowWindow). */
      late: growWindow(growSeries, censusEvery, bounds.late[0], bounds.late[1], growKindCount),
      before: growWindow(growSeries, censusEvery, bounds.before[0], bounds.before[1], growKindCount),
      /** Compartments at the last census the run reached. */
      lastCensus: { step: lastCensus.step, compartments: lastCensus.compartments.length },
      /** Per kind: the first census at which any compartment carried it (null: never). */
      firstCarried: growFirstCarried(growSeries, growKindCount),
      /** Kernel tallies per species (0 core, 1 parasite, 2 up the slots): copies born, gained into a slot, made as core from a slot. */
      tallies: { births: Array.from(world.growBirths), gained: Array.from(world.growGained), lost: Array.from(world.growLost) },
      /** Parent to daughter resemblance in gene count (as the ladder's level readouts). */
      heredityGeneCount: heredity(recs, geneCountTrait),
      heredityGeneCountDelayed: heredityDelayed(recs, geneCountTrait),
      heredityGeneCountLastSeen: heredityLastSeen(recs, geneCountTrait),
      /** Response check with gene count as the trait, one window per report interval: all, and those ending in the second half. */
      response: respOf(growResponses),
      responseSecondHalf: respOf(growResponses.filter((x) => x.step > steps / 2)),
      responseWindowSteps: reportEvery,
    },
  });
}

if (args.snapshot === '1' || args.snapshot === 'true') {
  const snapCopies = copiesNow();
  for (let y = 0; y < size; y++) {
    let line = '';
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const w = world.W[i];
      let n = 0;
      let par = 0;
      for (let k = 0; k < K; k++) if (snapCopies[i * S + k] > 0) n++; // linked runs: a gene counted wherever it sits
      if (S > 0) par = world.T[i * S + K];
      if (ladderOn) {
        // Ladder layout: the digit counts genes with a working copy (below the top level; any level in the
        // neutral twin), and 'p' / '!' mark top-level copies.
        n = 0;
        par = 0;
        const working = ladderNeutral ? ladderLevels : ladderLevels - 1;
        for (let k = 0; k < K; k++) {
          let has = 0;
          for (let v = 0; v < working; v++) has += world.T[i * S + k * ladderLevels + v];
          if (has > 0) n++;
          par += world.T[i * S + k * ladderLevels + ladderLevels - 1];
        }
      }
      line += w < 0.03 * DG_SCALE ? (par > 0 ? '!' : ' ') : w < cfg.gateHi * DG_SCALE ? '.' : par > 0 ? 'p' : String.fromCharCode(48 + Math.min(9, n));
    }
    console.error(line);
  }
}

console.log(JSON.stringify({ ...summary, config: undefined }, null, 0));
if (args.out) {
  const slash = args.out.lastIndexOf('/');
  if (slash > 0) await Deno.mkdir(args.out.slice(0, slash), { recursive: true });
  // A run that broke conservation is written beside the requested name, never under it, so a sweep cannot
  // take it for a finished run. A good run appears under its name only once it is complete.
  if (residual !== 0n) {
    await Deno.writeTextFile(`${args.out}.failed`, JSON.stringify(ladderOn ? { summary, rows, levelSeries } : { summary, rows }, null, 1));
  } else {
    if (ladderOn) {
      await Deno.writeTextFile(`${args.out}.tmp`, JSON.stringify(ladderOn ? { summary, rows, levelSeries } : { summary, rows }, null, 1));
    } else if (growOn) {
      // GROW: the per-census tables are written one row per line after summary and rows.
      const body = JSON.stringify({ summary, rows }, null, 1);
      const table = (name: string, columns: readonly string[], data: number[][]) =>
        `,\n "${name}": {\n  "census": ${censusEvery},\n  "columns": ${JSON.stringify(columns)},\n  "rows": [\n${data.map((r) => `   ${JSON.stringify(r)}`).join(',\n')}\n  ]\n }`;
      const tables = table('growSeries', growSeriesColumns(growNames), growSeries) + (addAt !== null ? table('addSeries', GROW_ADD_COLUMNS, addSeries) : '');
      await Deno.writeTextFile(`${args.out}.tmp`, `${body.slice(0, body.lastIndexOf('\n}'))}${tables}\n}`);
    } else {
      // `lengths` is written on one line per census; summary and rows are laid out as before.
      const body = JSON.stringify({ summary, rows }, null, 1);
      const lengths = linked ? `,\n "lengths": {\n  "census": ${censusEvery},\n  "byLength": [\n${lengthSeries.map((r) => `   ${JSON.stringify(r)}`).join(',\n')}\n  ]\n }\n}` : null;
      await Deno.writeTextFile(`${args.out}.tmp`, lengths === null ? body : body.slice(0, body.lastIndexOf('\n}')) + lengths);
    }
    await Deno.rename(`${args.out}.tmp`, args.out);
  }
}
if (residual !== 0n) {
  console.error(`CONSERVATION RESIDUAL ${residual}`);
  Deno.exit(2);
}
