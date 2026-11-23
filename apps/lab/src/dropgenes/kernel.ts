/**
 * Droplet genes: a sandbox kernel for "genes for the droplets" (docs/droplet-genes-2026-11-21/PLAN.md).
 *
 * A single-wall copy of the Phase B2 droplet reference (apps/lab/src/oligomer/droplets-kernel.ts) with the
 * phage channels replaced by templates T[tile * S + s]:
 *   s in 0..K-1  essential templates ("genes"): wall is only made where every one of them is nearby
 *   s = K        a parasite template: it copies faster and does nothing
 * All matter is conserved exactly: sum(A + F + W + sum_s T_s) never changes.
 *
 * With genes = 0 the template code is skipped and every pass is the reference arithmetic with the same hash
 * channel ids, so A, F and W equal the reference's A, F and W[.., motif 0] bit for bit when the reference runs
 * one wall motif with phage and motif mutation off (apps/lab/test/dropgenes-kernel.test.ts checks this).
 *
 * This file owns no RULE_VERSION world: nothing in packages/ imports it. CPU reference only, no WGSL yet.
 * No floating point inside step().
 */

export const DG_SCALE = 1024; // Q10: 1024 matter units = 1.0 concentration
export const DG_MAX_GENES = 16;
/** Most wall a tile may hold (64.0). The signed products in passes 2 and 3 are proven in range up to here. */
export const DG_WALL_MAX = 64 * DG_SCALE;

export interface DropGenesConfig {
  readonly width: number;
  readonly height: number;
  readonly seed: number;
  readonly initMatterPerTile: number;

  // Wall physics and chemistry: same meaning and arithmetic as DropletKernelConfig.
  readonly bulkB: number;
  readonly kappa: number;
  readonly mobility: number;
  readonly diffW: number;
  readonly noiseAmp: number;
  readonly diffF: number;
  readonly diffA: number;
  readonly kLight: number;
  readonly kSyn: number;
  readonly kDeg: number;

  // Templates.
  /** K essential templates. 0 switches templates off (wall synthesis is then not gated by genes). */
  readonly genes: number;
  /** Template sites on a tile whose wall is 1.0, shared by all K + 1 species (sites scale with wall). */
  readonly capPerTile: number;
  /** Copy rate per step of an essential template when every site is free: F + T_k -> 2 T_k. */
  readonly kRep: number;
  /** Copy rate of the parasite template. PLAN fixes it at 2 * kRep: when not given it follows kRep. */
  readonly kRepPar: number;
  /** Template decay per step: T_s -> A. */
  readonly kDecT: number;
  /** Chance per step that a tile's copies of one species hop to one random neighbour (before the gate). */
  readonly diffT: number;
  /** true: a hop across an edge is scaled by the lower wall of its two tiles (templates stay inside). */
  readonly gated: boolean;
  /** Wall fraction at or below which a gated edge is shut, and at or above which it is fully open. */
  readonly gateLo: number;
  readonly gateHi: number;
  /** Copies of a gene in the 3x3 patch that give full wall synthesis (fewer scale it down, none stop it). */
  readonly geneSat: number;
  /** Chance per tile per step that one essential copy on that tile becomes a parasite copy. */
  readonly mutPar: number;

  // ---- Ladder (heritable trait; docs/droplet-genes-trait-2026-11-21/PLAN.md). All three keys are optional and
  // absent from defaultDropGenesConfig(): without them the kernel is the first-rung kernel bit for bit. ----
  /**
   * V variants ("levels") per gene. Species are then T[tile * K * V + k * V + v] and there is no separate
   * parasite: level 0 copies at kRep with full function, level V - 1 copies at 2 * kRep with none.
   */
  readonly ladderLevels?: number;
  /** Chance that a new copy is made one level away from its template (up or down, each half of it). */
  readonly mutLevel?: number;
  /** Neutral twin: the same ladder and mutation, but every level copies at kRep and has full function. */
  readonly ladderNeutral?: boolean;
  // ---- LINKED (begin): linked templates, docs/droplet-genes-linked-2026-11-21/PLAN.md. All four keys are
  // optional and are left out of defaultDropGenesConfig(): absent means off, and the kernel is then unchanged.
  /** true: templates can be linked (one molecule carrying two or more genes). Needs 2..DG_LINK_MAX_GENES genes. */
  readonly linked?: boolean;
  /** Chance per tile per step of one join attempt between two template molecules on that tile. */
  readonly linkJoin?: number;
  /** Chance per step that a linked template breaks in two. */
  readonly linkBreak?: number;
  /** Chance that a new copy of a linked template is made without one of its genes. */
  readonly linkLoss?: number;
  /**
   * Template sites one linked molecule takes. 'gene' (the default): one per gene it carries, so sites count
   * matter. 'molecule': one, whatever its length, so a tile's sites can hold more gene copies when they are linked.
   */
  readonly linkSites?: 'gene' | 'molecule';
  // ---- LINKED (end) ----
  // ---- GROW (begin): accessory genes, docs/droplet-genes-grow-2026-11-22/PLAN.md and DESIGN.md. All five keys
  // are optional and absent from defaultDropGenesConfig(): without growKinds the kernel is unchanged bit for bit.
  /**
   * One entry per accessory slot; its length is the number of slots. 'keeper' slows wall decay, 'builder' speeds
   * wall synthesis, 'hoarder' slows fuel leaving the tile, 'none' is a decoy (same sites, gain and loss; no
   * payoff). Needs genes = 1. Species are then T[tile * S + s] with s = 0 the core (the one essential gene),
   * s = 1 the parasite, and s = 2 + j accessory slot j, so S = 2 + slots.
   */
  readonly growKinds?: readonly DgGrowKind[];
  /** Payoff strength, 0 to 0.5: the share by which a kind at full function changes its term. */
  readonly growStrength?: number;
  /** Chance that a new core copy is made as an accessory copy (one slot drawn per tile per step). */
  readonly growGain?: number;
  /** Chance that a new accessory copy is made as a core copy. */
  readonly growLoss?: number;
  /** Neutral twin: the same kinds, gain, loss and code path, with the strength read as 0. */
  readonly growNeutral?: boolean;
  // ---- GROW (end) ----
  // ---- INVENT (begin): variants of the one gene that carry their own effect. Optional and absent from the
  // defaults: without inventSlots the kernel is unchanged bit for bit. Uses the GROW layout and copying (core 0,
  // parasite 1, slots 2..), but every slot holds a variant of the core gene with five inherited numbers, a copy
  // error starts a new variant in a free slot, and any variant does the core's job of making wall.
  /** Variants that can be alive at once beside the founding one (1 to DG_GROW_MAX_SLOTS). Needs genes = 1. */
  readonly inventSlots?: number;
  /** Chance that a new gene copy (core or accessory) is made as a new kind. */
  readonly inventMut?: number;
  /** Size of one copy error: one of the variant's five effect numbers moves by this much, up or down (0 to 0.5). */
  readonly inventStep?: number;
  /** The same world with every effect read as 0 (kinds still arise, are copied and are lost). */
  readonly inventNeutral?: boolean;
  /**
   * Bodies that move: the drift, in tiles per step, of a tile whose variants carry east or south = 1/2 (0 to
   * 1/16). Absent = no drift, and a variant has its first five numbers only. With it a variant has three more:
   * east and south (a fixed heading) and chase (drift up the fuel slope, or down it when negative). Wall, every
   * variant's copies and the parasite on a tile all move at that tile's one drift.
   */
  readonly inventMove?: number;
  // ---- INVENT (end) ----
}

/** The five effect numbers of a variant, each from -0.5 to +0.5 (stored in Q10, -512 to 512). */
export const DG_INVENT_TRAITS = ['keep', 'build', 'hoard', 'spread', 'hop', 'east', 'south', 'chase'] as const;
/** Numbers stored per variant. The last three act, and take copy errors, only in a world with inventMove. */
export const DG_INVENT_NT = 8;
/** Numbers a variant has in a world without inventMove. */
export const DG_INVENT_NT_STILL = 5;
/** The largest inventMove, in Q16 (1/16 tile per step); heading and chase together are clamped to twice the world's. */
export const DG_INVENT_MOVE_MAX_Q16 = 4096;
export const DG_INVENT_MAX_Q10 = 512;
/**
 * The most a tile's own wall diffusion may be, in Q16: the largest diffW the configuration allows (0.25). The
 * flux arithmetic of pass 3 and the wall bound DG_WALL_MAX are proven up to that rate, so spread never passes it.
 */
export const DG_INVENT_DIFFW_MAX_Q16 = 16384;

export type DgGrowKind = 'keeper' | 'builder' | 'hoarder' | 'none';

/**
 * kRepPar, when not given, is 2 * kRep (so an override of kRep alone keeps the parasite's 2x advantage; a kRep
 * above 0.5 is then refused by validation rather than capped).
 *
 * Defaults put the wall chemistry in a self-replicating-spot regime (kDeg 0.085, diffW 0.015, diffF 0.30).
 * The Phase B2 defaults (kDeg 0.060, diffW 0.04, diffF 0.20) give travelling rings in a one-wall world.
 */
export function defaultDropGenesConfig(overrides: Partial<DropGenesConfig> = {}): DropGenesConfig {
  const kRep = overrides.kRep ?? 0.2;
  return {
    width: 64,
    height: 64,
    seed: 1,
    initMatterPerTile: DG_SCALE,
    bulkB: 0.3,
    kappa: 0.06,
    mobility: 0.008,
    diffW: 0.015,
    noiseAmp: 1.5,
    diffF: 0.3,
    diffA: 0.22,
    kLight: 0.026,
    kSyn: 1.0,
    kDeg: 0.085,
    genes: 0,
    capPerTile: 16,
    kRep,
    kDecT: 0.02,
    diffT: 0.2,
    gated: true,
    gateLo: 0.03,
    gateHi: 0.125,
    geneSat: 2,
    mutPar: 0,
    ...overrides,
    kRepPar: overrides.kRepPar ?? 2 * kRep,
  };
}

export interface PackedDropGenesParams {
  readonly width: number;
  readonly height: number;
  readonly seed: number;
  readonly bulkBQ16: number;
  readonly kappa6Q16: number;
  readonly mobQ16: number;
  readonly diffWQ16: number;
  readonly noiseQ8: number;
  readonly diffFQ16: number;
  readonly diffAQ16: number;
  readonly kLightQ16: number;
  readonly kSynQ16: number;
  readonly kDegQ16: number;
  readonly genes: number;
  /** K + 1 when genes > 0, else 0. */
  readonly species: number;
  readonly capPerTile: number;
  readonly kRepQ16: number;
  readonly kRepParQ16: number;
  readonly kDecTQ16: number;
  readonly diffTQ16: number;
  readonly gated: number;
  readonly gateLoInt: number;
  readonly gateHiInt: number;
  readonly geneSat: number;
  readonly mutParU32: number;
  // ---- Ladder (see dgLadderTables). ladderLevels 0 = off; the tables are then empty. ----
  readonly ladderLevels: number;
  readonly mutLevelQ16: number;
  readonly ladderNeutral: number;
  /** Copy rate (Q16) per species, length K * V. */
  readonly ladderRateQ16: readonly number[];
  /** Function weight per species, length K * V: V - 1 - level (V - 1 for every level in the neutral twin). */
  readonly ladderWeight: readonly number[];
  /** Weighted copies of a gene in the 3x3 patch that give full wall synthesis: geneSat * (V - 1). */
  readonly ladderSatW: number;
  // ---- GROW (see dgGrowTables). growSlots 0 = off. ----
  readonly growSlots: number;
  /** Payoff strength in Q10 (0 to 512); 0 in the neutral twin, whatever growStrength says. */
  readonly growSQ10: number;
  readonly growGainQ16: number;
  readonly growLossQ16: number;
  readonly growNeutral: number;
  /** Species index of each paying kind, or -1 when it is not on the menu. */
  readonly growKeeper: number;
  readonly growBuilder: number;
  readonly growHoarder: number;
  // ---- INVENT (see dgInventTables). inventOn 0 = off. ----
  readonly inventOn: number;
  readonly inventMutQ16: number;
  readonly inventStepQ10: number;
  readonly inventNeutral: number;
  /** Top drift in Q16 tiles per step (0 = bodies do not move), and how many numbers take copy errors. */
  readonly inventMoveQ16: number;
  readonly inventTraits: number;
}

function q16(x: number): number {
  return Math.max(0, Math.min(65536, Math.round(x * 65536)));
}

function q16Unbounded(x: number): number {
  return Math.max(0, Math.min(0x7fffffff, Math.round(x * 65536)));
}

function probU32(p: number): number {
  if (p <= 0) return 0;
  if (p >= 1) return 0xffffffff;
  return Math.floor(p * 4294967296) >>> 0;
}

export function packDropGenesParams(cfg: DropGenesConfig): PackedDropGenesParams {
  if (!Number.isSafeInteger(cfg.width) || cfg.width < 3 || !Number.isSafeInteger(cfg.height) || cfg.height < 3) {
    throw new Error(`Invalid grid dimensions: ${cfg.width}x${cfg.height}`);
  }
  // The packed dimensions are `>>> 0`: a side above 2^32 - 1 would wrap there while the arrays are sized from the
  // config. The tile count has to stay allocatable and below the matter bound's own scale.
  if (cfg.width > 0xffffffff || cfg.height > 0xffffffff || cfg.width * cfg.height > 0x3fffffff) {
    throw new Error(`Invalid grid dimensions: ${cfg.width}x${cfg.height} (each side at most 4294967295 and at most 1073741823 tiles)`);
  }
  if (!Number.isSafeInteger(cfg.initMatterPerTile) || cfg.initMatterPerTile < 0) {
    throw new Error(`Invalid initMatterPerTile: ${cfg.initMatterPerTile}`);
  }
  if (cfg.width * cfg.height * cfg.initMatterPerTile > 0x3fffffff) {
    throw new Error('Total world matter exceeds Int32-safe bound (1073741823)');
  }
  const ranges: [string, number, number, number][] = [
    // Tighter than the reference's ranges: at bulkB 4, kappa 3 or mobility near 1 a signed 32-bit product in
    // passes 2 and 3 wraps and the wall flux changes sign with no conservation error. These bounds keep every
    // product inside i32 while no tile holds more than DG_WALL_MAX of wall, which step() and seedDroplet enforce.
    ['bulkB', cfg.bulkB, 0, 3],
    ['kappa', cfg.kappa, 0, 2],
    ['mobility', cfg.mobility, 0, 0.1],
    ['diffW', cfg.diffW, 0, 0.25],
    ['noiseAmp', cfg.noiseAmp, 0, 100],
    ['diffF', cfg.diffF, 0, 1],
    ['diffA', cfg.diffA, 0, 1],
    ['kLight', cfg.kLight, 0, 1],
    ['kSyn', cfg.kSyn, 0, 10],
    ['kDeg', cfg.kDeg, 0, 1],
    ['kRep', cfg.kRep, 0, 1],
    ['kRepPar', cfg.kRepPar, 0, 1],
    ['kDecT', cfg.kDecT, 0, 1],
    ['diffT', cfg.diffT, 0, 1],
    ['gateLo', cfg.gateLo, 0, 1],
    ['gateHi', cfg.gateHi, 0, 1],
    ['mutPar', cfg.mutPar, 0, 1],
  ];
  for (const [name, v, lo, hi] of ranges) {
    if (!Number.isFinite(v) || v < lo || v > hi) throw new Error(`Invalid ${name}: ${v} (expected [${lo}, ${hi}])`);
  }
  if (!Number.isSafeInteger(cfg.genes) || cfg.genes < 0 || cfg.genes > DG_MAX_GENES) {
    throw new Error(`Invalid genes: ${cfg.genes} (expected 0..${DG_MAX_GENES})`);
  }
  if (!Number.isSafeInteger(cfg.capPerTile) || cfg.capPerTile < 1 || cfg.capPerTile > 4096) {
    throw new Error(`Invalid capPerTile: ${cfg.capPerTile} (expected 1..4096)`);
  }
  if (!Number.isSafeInteger(cfg.geneSat) || cfg.geneSat < 1 || cfg.geneSat > 1024) {
    throw new Error(`Invalid geneSat: ${cfg.geneSat} (expected 1..1024)`);
  }
  const gateLoInt = Math.round(cfg.gateLo * DG_SCALE);
  const gateHiInt = Math.round(cfg.gateHi * DG_SCALE);
  if (gateHiInt <= gateLoInt) throw new Error(`gateHi (${cfg.gateHi}) must be above gateLo (${cfg.gateLo})`);
  const ladder = dgLadderTables(cfg);
  const invent = dgInventTables(cfg);
  const grow = invent.inventOn ? { growSlots: cfg.inventSlots as number, growSQ10: 0, growGainQ16: 0, growLossQ16: 0, growNeutral: 0, growKeeper: -1, growBuilder: -1, growHoarder: -1 } : dgGrowTables(cfg);
  return {
    width: cfg.width >>> 0,
    height: cfg.height >>> 0,
    seed: cfg.seed >>> 0,
    bulkBQ16: q16Unbounded(cfg.bulkB),
    kappa6Q16: q16Unbounded(cfg.kappa / 6),
    mobQ16: q16(cfg.mobility),
    diffWQ16: q16(cfg.diffW),
    noiseQ8: Math.max(0, Math.min(25600, Math.round(cfg.noiseAmp * 256))),
    diffFQ16: q16(cfg.diffF),
    diffAQ16: q16(cfg.diffA),
    kLightQ16: q16(cfg.kLight),
    kSynQ16: q16Unbounded(cfg.kSyn),
    kDegQ16: q16(cfg.kDeg),
    genes: cfg.genes,
    species: grow.growSlots > 0 ? cfg.genes + 1 + grow.growSlots : cfg.genes > 0 ? (ladder.ladderLevels > 0 ? cfg.genes * ladder.ladderLevels : cfg.genes + 1) : 0,
    capPerTile: cfg.capPerTile,
    kRepQ16: q16(cfg.kRep),
    kRepParQ16: q16(cfg.kRepPar),
    kDecTQ16: q16(cfg.kDecT),
    diffTQ16: q16(cfg.diffT),
    gated: cfg.gated ? 1 : 0,
    gateLoInt,
    gateHiInt,
    geneSat: cfg.geneSat,
    mutParU32: probU32(cfg.mutPar),
    ...ladder,
    ...grow,
    ...invent,
  };
}

// ---- Ladder (heritable trait) ------------------------------------------------------------------------------

/**
 * Most species the template arrays and hash channels are laid out for: 500 + s (decay), 520 + s (copying),
 * 540 (first-rung service start), 542 to 557 (ladder service shuffle, 541 + position for positions 1 to 16),
 * 560 and 561 (parasite origin), 570 + s (ladder mutation), 600 + s (hops).
 */
export const DG_MAX_SPECIES = DG_MAX_GENES + 1;

/**
 * Validates the ladder keys and builds the per-species tables. With V = ladderLevels and level v = s % V:
 *
 *   copy rate   rateQ16[v] = floor(kRepQ16 * (V - 1 + v) / (V - 1))     kRep at level 0, exactly 2 * kRepQ16 at V - 1
 *   function    weight[v]  = V - 1 - v                                  V - 1 at level 0, 0 at level V - 1
 *
 * A gene's function on a tile is min(sum over the 3x3 patch of copies * weight, geneSat * (V - 1)) over
 * geneSat * (V - 1): a level-0 copy counts as one copy of the first-rung rule, a top-level copy as none.
 * Neutral twin: rateQ16[v] = kRepQ16 and weight[v] = V - 1 for every v.
 *
 * Bounds: kRep <= 0.5 keeps every rate <= 65536 (the range dgMulStochQ16 is defined for); the largest
 * intermediate is kRepQ16 * (2V - 2) <= 32768 * 32 = 2^20. K * V <= DG_MAX_SPECIES keeps the hash channels of
 * different passes apart. mutPar must be 0: the top level is the parasite, and it arises by mutLevel only.
 */
export function dgLadderTables(cfg: DropGenesConfig): Pick<PackedDropGenesParams, 'ladderLevels' | 'mutLevelQ16' | 'ladderNeutral' | 'ladderRateQ16' | 'ladderWeight' | 'ladderSatW'> {
  const V = cfg.ladderLevels ?? 0;
  const mutLevel = cfg.mutLevel ?? 0;
  if (V === 0) {
    if (mutLevel !== 0 || cfg.ladderNeutral) throw new Error('mutLevel and ladderNeutral need ladderLevels');
    return { ladderLevels: 0, mutLevelQ16: 0, ladderNeutral: 0, ladderRateQ16: [], ladderWeight: [], ladderSatW: 0 };
  }
  if (!Number.isSafeInteger(V) || V < 2) throw new Error(`Invalid ladderLevels: ${V} (expected an integer of at least 2)`);
  if (cfg.genes < 1) throw new Error('ladderLevels needs genes >= 1');
  if (cfg.genes * V > DG_MAX_SPECIES) throw new Error(`genes * ladderLevels is ${cfg.genes * V}, above ${DG_MAX_SPECIES}`);
  if (cfg.mutPar !== 0) throw new Error('mutPar must be 0 with ladderLevels (the top level is the parasite)');
  if (cfg.linked === true) throw new Error('ladderLevels and linked cannot both be set (a ladder world has no linked templates)');
  if (cfg.kRep > 0.5) throw new Error(`kRep (${cfg.kRep}) must be at most 0.5 with ladderLevels (the top level copies at 2 * kRep)`);
  if (!Number.isFinite(mutLevel) || mutLevel < 0 || mutLevel > 1) throw new Error(`Invalid mutLevel: ${mutLevel} (expected [0, 1])`);
  if (mutLevel > 0 && q16(mutLevel) === 0) throw new Error(`mutLevel ${mutLevel} is below the kernel's resolution of 1 / 65536`);
  const kRepQ16 = q16(cfg.kRep);
  const neutral = cfg.ladderNeutral === true;
  const rate: number[] = [];
  const weight: number[] = [];
  for (let s = 0; s < cfg.genes * V; s++) {
    const v = s % V;
    rate.push(neutral ? kRepQ16 : Math.floor((kRepQ16 * (V - 1 + v)) / (V - 1)));
    weight.push(neutral ? V - 1 : V - 1 - v);
  }
  return { ladderLevels: V, mutLevelQ16: q16(mutLevel), ladderNeutral: neutral ? 1 : 0, ladderRateQ16: rate, ladderWeight: weight, ladderSatW: cfg.geneSat * (V - 1) };
}

// ---- GROW (accessory genes) --------------------------------------------------------------------------------

/** Most accessory slots: genes (1) + parasite (1) + slots <= DG_MAX_SPECIES. */
export const DG_GROW_MAX_SLOTS = DG_MAX_SPECIES - 2;

/**
 * Validates the GROW keys and builds the packed fields. Layout (PLAN.md section 3): species 0 is the core, species
 * 1 the parasite, where both are in a one-gene first-rung world, and species 2 + j is accessory slot j.
 *
 * Hash channels in a GROW world: 500 + s decay and 600 + s hops, as ever; 520 the gene pool's births and 521 the
 * parasite's; 540 % 2 the order of pool against parasite; 541 + position (542 up) the shuffle of the deal;
 * 560 and 561 the parasite origin; 570 the gain rounding and 570 + s the loss rounding of slot species s (572 up);
 * 590 the gain slot; 620 + s kind s's share of the deal. 522 to 536 and 571 are unused.
 *
 * Bounds: growSQ10 <= 512 and a function qQ10 <= 1024, so red = (growSQ10 * qQ10) >>> 10 <= 512 and every
 * rate * red product is at most 2^16 * 2^9 = 2^25.
 */
export function dgGrowTables(cfg: DropGenesConfig): Pick<PackedDropGenesParams, 'growSlots' | 'growSQ10' | 'growGainQ16' | 'growLossQ16' | 'growNeutral' | 'growKeeper' | 'growBuilder' | 'growHoarder'> {
  const kinds = cfg.growKinds;
  if (kinds === undefined) {
    if (cfg.growStrength !== undefined || cfg.growGain !== undefined || cfg.growLoss !== undefined || cfg.growNeutral !== undefined) {
      throw new Error('growStrength, growGain, growLoss and growNeutral need growKinds');
    }
    return { growSlots: 0, growSQ10: 0, growGainQ16: 0, growLossQ16: 0, growNeutral: 0, growKeeper: -1, growBuilder: -1, growHoarder: -1 };
  }
  if (!Array.isArray(kinds) || kinds.length < 1) throw new Error('Invalid growKinds: expected a list of at least one slot');
  if (kinds.length > DG_GROW_MAX_SLOTS) throw new Error(`growKinds has ${kinds.length} slots, above ${DG_GROW_MAX_SLOTS} (genes + parasite + slots must be at most ${DG_MAX_SPECIES})`);
  if (cfg.genes !== 1) throw new Error(`growKinds needs genes = 1 (one essential core), got ${cfg.genes}`);
  if (cfg.linked === true) throw new Error('growKinds and linked cannot both be set (a GROW world has no linked templates)');
  if (cfg.ladderLevels !== undefined && cfg.ladderLevels !== 0) throw new Error('growKinds and ladderLevels cannot both be set');
  const at = { keeper: -1, builder: -1, hoarder: -1 };
  const list: readonly DgGrowKind[] = kinds;
  list.forEach((kind, j) => {
    if (kind === 'none') return;
    if (kind !== 'keeper' && kind !== 'builder' && kind !== 'hoarder') throw new Error(`Invalid growKinds entry: ${String(kind)} (expected 'keeper', 'builder', 'hoarder' or 'none')`);
    if (at[kind] >= 0) throw new Error(`growKinds lists ${kind} twice (a paying kind may be listed once)`);
    at[kind] = 2 + j;
  });
  const strength = cfg.growStrength ?? 0;
  const gain = cfg.growGain ?? 0;
  const loss = cfg.growLoss ?? 0;
  if (!Number.isFinite(strength) || strength < 0 || strength > 0.5) throw new Error(`Invalid growStrength: ${strength} (expected [0, 0.5])`);
  if (!Number.isFinite(gain) || gain < 0 || gain > 1) throw new Error(`Invalid growGain: ${gain} (expected [0, 1])`);
  if (!Number.isFinite(loss) || loss < 0 || loss > 1) throw new Error(`Invalid growLoss: ${loss} (expected [0, 1])`);
  if (gain > 0 && q16(gain) === 0) throw new Error(`growGain ${gain} is below the kernel's resolution of 1 / 65536`);
  if (loss > 0 && q16(loss) === 0) throw new Error(`growLoss ${loss} is below the kernel's resolution of 1 / 65536`);
  if (cfg.growNeutral !== undefined && typeof cfg.growNeutral !== 'boolean') throw new Error(`Invalid growNeutral: ${String(cfg.growNeutral)} (expected true or false)`);
  const neutral = cfg.growNeutral === true;
  return {
    growSlots: kinds.length,
    growSQ10: neutral ? 0 : Math.round(strength * 1024),
    growGainQ16: q16(gain),
    growLossQ16: q16(loss),
    growNeutral: neutral ? 1 : 0,
    growKeeper: at.keeper,
    growBuilder: at.builder,
    growHoarder: at.hoarder,
  };
}

/**
 * Names of the kinds of a GROW world, the core first, then one per slot: a paying kind by its function, the
 * decoys 'decoyA', 'decoyB', ... in slot order. Kind index k is species dgGrowSpecies(k).
 */
export function dgGrowKindNames(kinds: readonly DgGrowKind[]): string[] {
  let decoys = 0;
  return ['core', ...kinds.map((kind) => (kind === 'none' ? `decoy${String.fromCharCode(65 + decoys++)}` : kind))];
}

/** Species index of kind k (0 = the core, 1 + j = slot j): the parasite sits between the core and the slots. */
export function dgGrowSpecies(kind: number): number {
  return kind === 0 ? 0 : kind + 1;
}

/**
 * The deal of a tile's pooled births among the kinds present, one kind at a time: with `birthsLeft` births and
 * `copiesLeft` copies still to be served, a kind with `copies` copies takes
 *   floor((birthsLeft * copies + r) / copiesLeft),   r uniform on 0 .. copiesLeft - 1.
 * That is an exact stochastic rounding of birthsLeft * copies / copiesLeft, so by induction over the deal each
 * kind's expected share is births * copies / (all copies), whatever the order. A share is never above
 * birthsLeft (copies <= copiesLeft and r < copiesLeft), and the last kind (copies = copiesLeft) takes exactly
 * what is left, for any r.
 *
 * Bounds: birthsLeft <= 4096 (a tile's sites) and copies < 2^30, so the numerator is below 2^43: exact in a
 * double, and so is the floor of the quotient. Plain arithmetic on purpose: a 32-bit port needs a wide multiply.
 */
export function dgGrowDealShare(birthsLeft: number, copies: number, copiesLeft: number, r: number): number {
  return Math.floor((birthsLeft * copies + r) / copiesLeft);
}

// ---- INVENT (gene kinds that carry their own effect) -------------------------------------------------------

/**
 * Validates the INVENT keys. An INVENT world is a GROW world in layout and copying (species 0 the founding
 * variant, 1 the parasite, 2 + j slot j; pooled births dealt per copy), with growGain and growLoss off. What
 * differs:
 *
 * - Every gene copy is a variant of the one essential gene, and any variant makes wall: the gene function of a
 *   tile counts the copies of all variants in its 3x3 patch together (the patch rule, saturating at geneSat).
 * - Each variant has five effect numbers in Q10 (-512 to 512): keep (wall decay slower), build (wall synthesis
 *   faster), hoard (fuel leaves the tile more slowly), spread (wall diffuses faster) and hop (its own copies
 *   hop more). A negative number is the opposite effect. The founding variant's numbers are all 0.
 * - A tile's change to a rate is the MEAN of the variants' numbers, weighted by their copies in the 3x3 patch
 *   (floor of sum / copies), so it is always within -512..512 and a rare variant changes little. keep, build
 *   and hoard change their rate by up to half; spread goes from half (at -512) to double (at +512), capped at
 *   the largest diffW the configuration allows (0.25), and an edge uses the mean of its two tiles.
 * - Copy error: of the b copies born of a variant on a tile, stochastic rounding of b * inventMut are made as a
 *   NEW variant, in the lowest free slot, with the parent's numbers and one of them moved by inventStep up or
 *   down (channels 570 + s for the rounding, 640 + s for the choice). With no free slot nothing happens.
 *
 * Extra hash channels: 640 + s. The variants' table is state (see DropGenesKernel.digest).
 */
export function dgInventTables(cfg: DropGenesConfig): Pick<PackedDropGenesParams, 'inventOn' | 'inventMutQ16' | 'inventStepQ10' | 'inventNeutral' | 'inventMoveQ16' | 'inventTraits'> {
  if (cfg.inventSlots === undefined) {
    if (cfg.inventMut !== undefined || cfg.inventStep !== undefined || cfg.inventNeutral !== undefined || cfg.inventMove !== undefined) throw new Error('inventMut, inventStep, inventNeutral and inventMove need inventSlots');
    return { inventOn: 0, inventMutQ16: 0, inventStepQ10: 0, inventNeutral: 0, inventMoveQ16: 0, inventTraits: DG_INVENT_NT_STILL };
  }
  const slots = cfg.inventSlots;
  if (!Number.isSafeInteger(slots) || slots < 1 || slots > DG_GROW_MAX_SLOTS) throw new Error(`Invalid inventSlots: ${slots} (expected 1..${DG_GROW_MAX_SLOTS})`);
  if (cfg.growKinds !== undefined || cfg.growStrength !== undefined || cfg.growGain !== undefined || cfg.growLoss !== undefined || cfg.growNeutral !== undefined) throw new Error('inventSlots and the grow keys cannot both be set');
  if (cfg.genes !== 1) throw new Error(`inventSlots needs genes = 1 (one essential core), got ${cfg.genes}`);
  if (cfg.linked === true) throw new Error('inventSlots and linked cannot both be set');
  if (cfg.ladderLevels !== undefined && cfg.ladderLevels !== 0) throw new Error('inventSlots and ladderLevels cannot both be set');
  const mut = cfg.inventMut ?? 0;
  const step = cfg.inventStep ?? 0.125;
  if (!Number.isFinite(mut) || mut < 0 || mut > 1) throw new Error(`Invalid inventMut: ${mut} (expected [0, 1])`);
  if (mut > 0 && q16(mut) === 0) throw new Error(`inventMut ${mut} is below the kernel's resolution of 1 / 65536`);
  if (!Number.isFinite(step) || step <= 0 || step > 0.5 || Math.round(step * 1024) < 1) throw new Error(`Invalid inventStep: ${step} (expected (0, 0.5])`);
  if (cfg.inventNeutral !== undefined && typeof cfg.inventNeutral !== 'boolean') throw new Error(`Invalid inventNeutral: ${String(cfg.inventNeutral)} (expected true or false)`);
  let moveQ16 = 0;
  if (cfg.inventMove !== undefined) {
    const mv = cfg.inventMove;
    moveQ16 = Number.isFinite(mv) ? Math.round(mv * 65536) : -1;
    if (moveQ16 < 1 || moveQ16 > DG_INVENT_MOVE_MAX_Q16) throw new Error(`Invalid inventMove: ${mv} (expected (0, 1/16], at least 1/65536)`);
  }
  return { inventOn: 1, inventMutQ16: q16(mut), inventStepQ10: Math.round(step * 1024), inventNeutral: cfg.inventNeutral === true ? 1 : 0, inventMoveQ16: moveQ16, inventTraits: moveQ16 > 0 ? DG_INVENT_NT : DG_INVENT_NT_STILL };
}

/** One live kind of an INVENT world, as read by pages and runners. */
export interface DgInventKind {
  /** Species index (2 + slot). Slots are reused; `id` is the kind's own serial number and never is. */
  readonly species: number;
  readonly id: number;
  /** Serial number of the kind it was copied from; 0 = the core. */
  readonly parent: number;
  readonly bornStep: number;
  /** keep, build, hoard, spread, hop in Q10 (-512 to 512). */
  readonly eff: readonly number[];
  /** Copies in the arena at the start of the latest step. */
  readonly copies: number;
}

/** Counter-based 32-bit hash, identical to the reference `kernelHash32`. */
export function dgHash32(seed: number, step: number, tile: number, ch: number): number {
  let h = (seed ^ Math.imul(step, 0x9e3779b1) ^ Math.imul(tile, 0x85ebca6b) ^ Math.imul(ch, 0xc2b2ae35)) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/** Stochastic rounding of (val * rateQ16) / 65536 for u32 `val` and `rateQ16` in [0, 65536]. */
export function dgMulStochQ16(val: number, rateQ16: number, rnd: number): number {
  const hi = Math.imul(val >>> 16, rateQ16) >>> 0;
  const lo = (Math.imul(val & 0xffff, rateQ16) + (rnd & 0xffff)) >>> 0;
  return (hi + (lo >>> 16)) >>> 0;
}

function diffSend(val: number, rateQ16: number, rnd: number, dir: number): number {
  if (val === 0 || rateQ16 === 0) return 0;
  let out = dgMulStochQ16(val, rateQ16, rnd);
  if (out > val) out = val;
  if (out === 0) return 0;
  const q = out >>> 2;
  const rem = out & 3;
  let extra = 0;
  if (rem === 1) {
    if (((rnd >>> 16) & 3) === dir) extra = 1;
  } else if (rem === 2) {
    const pairIdx = (rnd >>> 16) % 6;
    const a = pairIdx < 3 ? 0 : pairIdx < 5 ? 1 : 2;
    const b = pairIdx < 3 ? pairIdx + 1 : pairIdx < 5 ? pairIdx - 1 : 3;
    if (dir === a || dir === b) extra = 1;
  } else if (rem === 3) {
    if (((rnd >>> 16) & 3) !== dir) extra = 1;
  }
  return (q + extra) >>> 0;
}

function diffOut(val: number, rateQ16: number, rnd: number): number {
  if (val === 0 || rateQ16 === 0) return 0;
  let out = dgMulStochQ16(val, rateQ16, rnd);
  if (out > val) out = val;
  return out >>> 0;
}

/** Q10 openness of a gated edge whose lower wall is `minW` (0 = shut, 1024 = open). */
export function dgGateQ10(minW: number, gateLoInt: number, gateHiInt: number): number {
  if (minW <= gateLoInt) return 0;
  if (minW >= gateHiInt) return 1024;
  return Math.floor(((minW - gateLoInt) * 1024) / (gateHiInt - gateLoInt));
}

export function dgTotalMatter(A: Uint32Array, F: Uint32Array, W: Uint32Array, T: Uint32Array): bigint {
  let total = 0n;
  for (let i = 0; i < A.length; i++) total += BigInt(A[i] + F[i] + W[i]);
  for (let i = 0; i < T.length; i++) total += BigInt(T[i]);
  return total;
}

/** FNV-1a 32-bit digest of the whole state. */
export function dgDigest(A: Uint32Array, F: Uint32Array, W: Uint32Array, T: Uint32Array): number {
  let h = 2166136261 >>> 0;
  const mix = (arr: Uint32Array) => {
    for (let i = 0; i < arr.length; i++) {
      h ^= arr[i];
      h = Math.imul(h, 16777619) >>> 0;
    }
  };
  mix(A);
  mix(F);
  mix(W);
  mix(T);
  return h >>> 0;
}

// ---- LINKED (begin): linked templates, docs/droplet-genes-linked-2026-11-21/PLAN.md ----
//
// A linked template is one molecule that carries a set of two or more genes: a bitmask m, bit k = gene k, each
// gene at most once. With `len` = the number of genes it carries, one molecule
//   holds `len` units of matter, is made from `len` units of fuel, returns `len` units of A when it decays,
//   and is copied at kRep / len per step when every site is free.
// So one molecule takes up fuel at the rate a single gene does, and its matter grows `len` times more slowly.
// Sites: `len` per molecule with linkSites 'gene' (the default), one per molecule with linkSites 'molecule'.
// Decay and hopping are per molecule at the single-gene rates. The parasite is never linked.
//
// State: L[tile * masks + m] molecules, for m with two or more bits (the other entries stay 0).
// Arithmetic bounds: every count is at most the world's total matter (below 2^30, packDropGenesParams), so
// count * len, the sums of sites and the per-tile gene counts stay below 2^30 as well. Rates are Q16 in
// [0, 65536] and go through dgMulStochQ16; the copy rate floor(kRepQ16 * free / (cap * len)) is computed in a
// double from factors below 2^17 and 2^12, exactly.

/** Most genes a world with linking may have (2^genes template kinds per tile). */
export const DG_LINK_MAX_GENES = 8;

/** Hash channels of the linked rules. The unlinked rules use channels 10 to 616; these start at 20000. */
const LK_CH_DECAY = 20000; // + mask (below 256)
const LK_CH_COPY = 20256; // + mask
const LK_CH_LOSS = 20512; // + mask
const LK_CH_LOSS_GENE = 20768; // + mask
const LK_CH_BREAK = 21024; // + mask
const LK_CH_BREAK_AT = 21280; // + mask
const LK_CH_HOP = 21536; // + mask
const LK_CH_ORDER = 21792;
const LK_CH_JOIN = 21794;
const LK_CH_JOIN_A = 21795;
const LK_CH_JOIN_B = 21796;
const LK_CH_CARRIER = 21797;
const LK_CH_SHUFFLE = 22000; // + position in the tile's list of linked kinds (below 256)

export interface PackedDropGenesLinkParams {
  readonly on: boolean;
  /** 2^genes when linking is on, else 0: the stride of L. */
  readonly masks: number;
  /** The masks with two or more genes, ascending. */
  readonly multi: Uint16Array;
  /** len[m] = number of genes in mask m. */
  readonly len: Uint8Array;
  readonly joinU32: number;
  readonly breakQ16: number;
  readonly lossQ16: number;
  /** true: a linked molecule takes one site; false: one site per gene. */
  readonly siteless: boolean;
}

export function packDropGenesLinkParams(cfg: DropGenesConfig): PackedDropGenesLinkParams {
  if (cfg.linked !== undefined && typeof cfg.linked !== 'boolean') throw new Error(`Invalid linked: ${cfg.linked} (expected true or false)`);
  const rates: [string, number | undefined][] = [['linkJoin', cfg.linkJoin], ['linkBreak', cfg.linkBreak], ['linkLoss', cfg.linkLoss]];
  for (const [name, v] of rates) {
    if (v === undefined) continue;
    if (!Number.isFinite(v) || v < 0 || v > 1) throw new Error(`Invalid ${name}: ${v} (expected [0, 1])`);
    if (cfg.linked !== true && v !== 0) throw new Error(`${name} is set but linked is not true`);
  }
  if (cfg.linkSites !== undefined && cfg.linkSites !== 'gene' && cfg.linkSites !== 'molecule') throw new Error(`Invalid linkSites: ${cfg.linkSites} (expected 'gene' or 'molecule')`);
  if (cfg.linked !== true && cfg.linkSites !== undefined) throw new Error('linkSites is set but linked is not true');
  if (cfg.linked !== true) return { on: false, masks: 0, multi: new Uint16Array(0), len: new Uint8Array(0), joinU32: 0, breakQ16: 0, lossQ16: 0, siteless: false };
  if (!Number.isSafeInteger(cfg.genes) || cfg.genes < 2 || cfg.genes > DG_LINK_MAX_GENES) {
    throw new Error(`Invalid genes for linked templates: ${cfg.genes} (expected 2..${DG_LINK_MAX_GENES})`);
  }
  const masks = 1 << cfg.genes;
  const len = new Uint8Array(masks);
  const multi: number[] = [];
  for (let m = 1; m < masks; m++) {
    let c = 0;
    for (let k = 0; k < cfg.genes; k++) if ((m >>> k) & 1) c++;
    len[m] = c;
    if (c >= 2) multi.push(m);
  }
  const joinU32 = probU32(cfg.linkJoin ?? 0);
  const breakQ16 = q16(cfg.linkBreak ?? 0);
  const lossQ16 = q16(cfg.linkLoss ?? 0);
  // A rate too small for its fixed-point form would be silently off.
  if ((cfg.linkJoin ?? 0) > 0 && joinU32 === 0) throw new Error(`linkJoin ${cfg.linkJoin} is below the resolution 2^-32`);
  if ((cfg.linkBreak ?? 0) > 0 && breakQ16 === 0) throw new Error(`linkBreak ${cfg.linkBreak} is below the resolution 2^-17`);
  if ((cfg.linkLoss ?? 0) > 0 && lossQ16 === 0) throw new Error(`linkLoss ${cfg.linkLoss} is below the resolution 2^-17`);
  return { on: true, masks, multi: Uint16Array.from(multi), len, joinU32, breakQ16, lossQ16, siteless: cfg.linkSites === 'molecule' };
}

/** dgDigest continued over the linked templates. */
export function dgDigestLinked(A: Uint32Array, F: Uint32Array, W: Uint32Array, T: Uint32Array, L: Uint32Array): number {
  let h = dgDigest(A, F, W, T);
  for (let i = 0; i < L.length; i++) {
    h ^= L[i];
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** The lowest `count` genes of mask m, as a mask. */
function lkLowGenes(m: number, count: number): number {
  let out = 0;
  for (let k = 0; count > 0 && k < 31; k++) {
    if ((m >>> k) & 1) {
      out |= 1 << k;
      count--;
    }
  }
  return out;
}
// ---- LINKED (end) ----

export class DropGenesKernel {
  readonly cfg: DropGenesConfig;
  readonly p: PackedDropGenesParams;
  readonly nTiles: number;
  stepCount = 0;

  A: Uint32Array;
  F: Uint32Array;
  W: Uint32Array;
  /** T[tile * species + s]; empty when genes = 0. */
  T: Uint32Array;

  private A2: Uint32Array;
  private F2: Uint32Array;
  private W2: Uint32Array;
  private T2: Uint32Array;
  private readonly mu: Int32Array;
  private readonly jE: Int32Array;
  private readonly jS: Int32Array;
  private readonly geneQ: Uint16Array;
  private readonly rndF: Uint32Array;
  private readonly rndA: Uint32Array;
  /** Ladder: copies of each species born on the tile being processed (cleared by ladderMutateTile). */
  private readonly ladderBorn: Uint32Array;
  /** Ladder: the order species are served in on the tile being processed (see ladderServiceOrder). */
  private readonly ladderOrder: Uint8Array;
  /**
   * Ladder tallies, per species copied from: new copies, and those made one level up or down. Whole numbers
   * kept for tests and readouts; they are not state, are not in the digest and are never read by step().
   */
  readonly ladderMutUp: Float64Array;
  readonly ladderMutDown: Float64Array;
  readonly ladderBirths: Float64Array;

  // ---- GROW (begin): fields (all empty when growKinds is absent) ----
  /** Per tile, from pass 0: red = (strength * function) >>> 10 of the keeper and of the builder (0 to 512). */
  private readonly growKeepRed: Uint16Array;
  private readonly growBuildRed: Uint16Array;
  /** Per tile, from pass 0: the Q16 rate at which fuel leaves this tile (diffF less the hoarder's share). */
  private readonly growFuelRate: Uint32Array;
  /** Copies of each species born on the tile being processed (cleared by growMutateTile). */
  private readonly growBorn: Uint32Array;
  /** The gene pool's kinds present on the tile being processed, in the order the deal serves them. */
  private readonly growOrder: Uint8Array;
  /**
   * Tallies per species: copies born (by the kind of the template, before gain and loss), accessory copies
   * gained into each slot, and copies of each slot made as core copies. Whole numbers kept for tests and
   * readouts; they are not state, are not in the digest and are never read by step().
   */
  readonly growBirths: Float64Array;
  readonly growGained: Float64Array;
  readonly growLost: Float64Array;
  // ---- GROW (end) ----

  // ---- INVENT (begin): fields (all empty when inventSlots is absent) ----
  /** State: effect numbers of the kind in each species slot, stride DG_INVENT_NT (0 for the core, the parasite and empty slots). */
  readonly inventEff: Int16Array;
  /** State: serial number of the kind in each slot (0 = empty), its parent's, and the step it arose. */
  readonly inventId: Uint32Array;
  readonly inventParent: Uint32Array;
  readonly inventBorn: Uint32Array;
  /** State: the next serial number. */
  inventNextId = 1;
  /** Copies of each species in the arena at the start of the step now running. */
  private readonly inventTotals: Float64Array;
  /** Per tile, from pass 0: the signed Q10 change to wall decay and to wall synthesis (-512 to 512). */
  private readonly inventKeep: Int16Array;
  private readonly inventBuild: Int16Array;
  /** Per tile, from pass 0: the tile's own wall diffusion rate in Q16 (diffW where no variant changes it). */
  private readonly inventDiffW: Int32Array;
  /** Per tile, from pass 0, in a world with inventMove: the tile's drift east and south in signed Q16 tiles per step. */
  private readonly inventVx: Int32Array;
  private readonly inventVy: Int32Array;
  /** Scratch: copies of each species still on the tile being worked on in pass 4, after its hops. */
  private readonly inventLeft: Uint32Array;
  /** Slots with copies at the start of the step, for pass 0. */
  private readonly inventLive: Uint8Array;
  /** Tallies, not state: kinds started, and copy errors dropped because no slot was free. */
  inventMade = 0;
  inventBlocked = 0;
  // ---- INVENT (end) ----

  // ---- LINKED (begin): fields ----
  readonly lk: PackedDropGenesLinkParams;
  /** L[tile * lk.masks + m]: molecules of the linked template with gene set m. Empty when linking is off. */
  L: Uint32Array;
  private L2: Uint32Array;
  /** Scratch: per-tile copies of each gene, single plus linked (stride genes), filled by pass 0. */
  private readonly lkG: Uint32Array;
  /** Scratch: lossy copies made on the tile being worked on, by the mask of the shortened product. */
  private readonly lkBorn: Uint32Array;
  private readonly lkBornList: Uint16Array;
  /** Scratch: the linked kinds present on the tile being worked on, in the order they are served. */
  private readonly lkOrder: Uint16Array;
  private readonly lkCnt: Uint32Array;
  /** Scratch: A and F of the tile after lkDecayCopy. */
  private lkA = 0;
  private lkF = 0;
  // ---- LINKED (end) ----

  readonly initTotalMatter: bigint;

  constructor(cfg: DropGenesConfig) {
    this.cfg = cfg;
    this.p = packDropGenesParams(cfg);
    const n = this.p.width * this.p.height;
    this.nTiles = n;
    this.A = new Uint32Array(n);
    this.F = new Uint32Array(n);
    this.W = new Uint32Array(n);
    this.T = new Uint32Array(n * this.p.species);
    this.A2 = new Uint32Array(n);
    this.F2 = new Uint32Array(n);
    this.W2 = new Uint32Array(n);
    this.T2 = new Uint32Array(n * this.p.species);
    this.mu = new Int32Array(n);
    this.jE = new Int32Array(n);
    this.jS = new Int32Array(n);
    this.geneQ = new Uint16Array(n);
    this.rndF = new Uint32Array(n);
    this.rndA = new Uint32Array(n);
    this.ladderBorn = new Uint32Array(this.p.species);
    this.ladderOrder = new Uint8Array(this.p.species);
    this.ladderMutUp = new Float64Array(this.p.species);
    this.ladderMutDown = new Float64Array(this.p.species);
    this.ladderBirths = new Float64Array(this.p.species);
    // ---- GROW (begin): arrays ----
    const growOn = this.p.growSlots > 0;
    this.growKeepRed = new Uint16Array(growOn ? n : 0);
    this.growBuildRed = new Uint16Array(growOn ? n : 0);
    this.growFuelRate = new Uint32Array(growOn ? n : 0);
    this.growBorn = new Uint32Array(growOn ? this.p.species : 0);
    this.growOrder = new Uint8Array(growOn ? this.p.species : 0);
    this.growBirths = new Float64Array(growOn ? this.p.species : 0);
    this.growGained = new Float64Array(growOn ? this.p.species : 0);
    this.growLost = new Float64Array(growOn ? this.p.species : 0);
    // ---- GROW (end) ----
    // ---- INVENT (begin): arrays ----
    const invOn = this.p.inventOn !== 0;
    this.inventEff = new Int16Array(invOn ? this.p.species * DG_INVENT_NT : 0);
    this.inventId = new Uint32Array(invOn ? this.p.species : 0);
    this.inventParent = new Uint32Array(invOn ? this.p.species : 0);
    this.inventBorn = new Uint32Array(invOn ? this.p.species : 0);
    this.inventTotals = new Float64Array(invOn ? this.p.species : 0);
    this.inventKeep = new Int16Array(invOn ? n : 0);
    this.inventBuild = new Int16Array(invOn ? n : 0);
    this.inventLive = new Uint8Array(invOn ? this.p.species : 0);
    this.inventDiffW = new Int32Array(invOn ? n : 0);
    const moveOn = invOn && this.p.inventMoveQ16 > 0;
    this.inventVx = new Int32Array(moveOn ? n : 0);
    this.inventVy = new Int32Array(moveOn ? n : 0);
    this.inventLeft = new Uint32Array(moveOn ? this.p.species : 0);
    if (invOn) {
      this.growFuelRate.fill(this.p.diffFQ16); // before the first step no variant has changed a rate
      this.inventDiffW.fill(this.p.diffWQ16);
    }
    // ---- INVENT (end) ----
    const initF = cfg.initMatterPerTile >>> 1;
    this.F.fill(initF);
    this.A.fill(cfg.initMatterPerTile - initF);
    this.initTotalMatter = dgTotalMatter(this.A, this.F, this.W, this.T);

    // ---- LINKED (begin): arrays (all empty when linking is off) ----
    this.lk = packDropGenesLinkParams(cfg);
    this.L = new Uint32Array(n * this.lk.masks);
    this.L2 = new Uint32Array(n * this.lk.masks);
    this.lkG = new Uint32Array(this.lk.on ? n * cfg.genes : 0);
    this.lkBorn = new Uint32Array(this.lk.masks);
    this.lkBornList = new Uint16Array(this.lk.masks);
    this.lkOrder = new Uint16Array(this.lk.masks);
    this.lkCnt = new Uint32Array(this.lk.on ? cfg.genes : 0);
    // ---- LINKED (end) ----
  }

  totalMatter(): bigint {
    return dgTotalMatter(this.A, this.F, this.W, this.T) + this.linkedMatter(); // LINKED: + linked templates (0 when off)
  }

  digest(): number {
    if (this.p.inventOn !== 0) return this.inventDigest(); // INVENT: the kinds' table is state too
    return this.lk.on ? dgDigestLinked(this.A, this.F, this.W, this.T, this.L) : dgDigest(this.A, this.F, this.W, this.T); // LINKED
  }

  /** Seed a disc of wall at (cx, cy), drawing the matter from the soluble pools exactly as the reference does. */
  seedDroplet(cx: number, cy: number, radius: number, density = 0.85): void {
    if (!Number.isSafeInteger(cx) || !Number.isSafeInteger(cy)) throw new Error(`Invalid droplet coordinates: (${cx}, ${cy})`);
    if (!Number.isFinite(radius) || radius < 0) throw new Error(`Invalid droplet radius: ${radius}`);
    if (!Number.isFinite(density) || density < 0 || density > 32) throw new Error(`Invalid droplet density: ${density} (expected [0, 32])`);
    // The grid the arrays were allocated for, not whatever the caller's config object says now.
    const W = this.p.width;
    const H = this.p.height;
    const target = Math.round(density * DG_SCALE);
    const r2 = radius * radius;
    // The centre is taken modulo the grid, so a centre outside it names the tile it wraps to.
    const cxn = ((cx % W) + W) % W;
    const cyn = ((cy % H) + H) % H;
    const targets: number[] = [];
    let needed = 0;
    for (let y = 0; y < H; y++) {
      let dy = Math.abs(y - cyn);
      if (dy > H * 0.5) dy = H - dy;
      for (let x = 0; x < W; x++) {
        let dx = Math.abs(x - cxn);
        if (dx > W * 0.5) dx = W - dx;
        if (dx * dx + dy * dy <= r2) {
          targets.push(y * W + x);
          needed += target;
        }
      }
    }
    // Refuse before any pool is debited: a tile may not end above the wall bound the flux arithmetic is proven for.
    for (const i of targets) {
      if (this.W[i] + target > DG_WALL_MAX) throw new Error(`Seeding tile ${i} would put its wall at ${this.W[i] + target}, above the bound ${DG_WALL_MAX}`);
    }
    let totalSoluble = 0;
    for (let i = 0; i < this.nTiles; i++) totalSoluble += this.A[i] + this.F[i];
    if (totalSoluble < needed) throw new Error(`Not enough soluble matter (need ${needed}, have ${totalSoluble})`);
    const startOff = cyn * W + cxn;
    let rem = needed;
    for (let pass = 0; pass < 2 && rem > 0; pass++) {
      const pool = pass === 0 ? this.A : this.F;
      let poolSum = 0;
      for (let i = 0; i < this.nTiles; i++) poolSum += pool[i];
      if (poolSum <= 0) continue;
      let left = Math.min(rem, poolSum);
      for (let off = 0; off < this.nTiles && left > 0; off++) {
        const i = (startOff + off) % this.nTiles;
        const v = pool[i];
        if (v <= 0) continue;
        const share = Math.min(v, Math.floor((v * left) / poolSum));
        pool[i] -= share;
        poolSum -= v;
        left -= share;
        rem -= share;
      }
      for (let off = 0; off < this.nTiles && left > 0; off++) {
        const i = (startOff + off) % this.nTiles;
        if (pool[i] > 0) {
          pool[i] -= 1;
          left -= 1;
          rem -= 1;
        }
      }
    }
    for (const i of targets) this.W[i] += target;
  }

  /**
   * Put `perGene` copies of every essential template (and `parasite` copies of the parasite) on each tile whose
   * wall is at least `minWall`, taking the matter from that tile's A then F. Returns the number of tiles seeded.
   * `only` restricts the essential genes seeded (for tests of a droplet that is missing one).
   */
  seedTemplates(perGene: number, minWall = 0.125, parasite = 0, only?: readonly number[]): number {
    const S = this.p.species;
    const K = this.p.genes;
    if (S === 0) return 0;
    if (this.p.ladderLevels > 0) throw new Error('With ladderLevels use seedTemplatesAtLevel');
    if (this.p.growSlots > 0) throw new Error('With growKinds use seedGrow (seedTemplates would give every slot the parasite amount)');
    if (!Number.isSafeInteger(perGene) || perGene < 0 || !Number.isSafeInteger(parasite) || parasite < 0) {
      throw new Error('Template seed amounts must be non-negative integers');
    }
    const thresh = Math.round(minWall * DG_SCALE);
    let seeded = 0;
    for (let i = 0; i < this.nTiles; i++) {
      if (this.W[i] < thresh) continue;
      const amounts: number[] = [];
      let want = 0;
      for (let s = 0; s < S; s++) {
        const amt = s < K ? (only && !only.includes(s) ? 0 : perGene) : parasite;
        amounts.push(amt);
        want += amt;
      }
      if (this.A[i] + this.F[i] < want) throw new Error(`Not enough soluble matter on tile ${i} to seed templates`);
      const fromA = Math.min(this.A[i], want);
      this.A[i] -= fromA;
      this.F[i] -= want - fromA;
      for (let s = 0; s < S; s++) this.T[i * S + s] += amounts[s];
      seeded++;
    }
    return seeded;
  }

  // ---- Ladder (heritable trait) ----------------------------------------------------------------------------

  /**
   * Ladder worlds: put `perGene` copies of every gene, all at `level`, on each tile whose wall is at least
   * `minWall`, taking the matter from that tile's A then F. Returns the number of tiles seeded.
   */
  seedTemplatesAtLevel(perGene: number, level: number, minWall = 0.125): number {
    const V = this.p.ladderLevels;
    const K = this.p.genes;
    if (V === 0) throw new Error('seedTemplatesAtLevel needs ladderLevels');
    if (!Number.isSafeInteger(perGene) || perGene < 0) throw new Error('Template seed amounts must be non-negative integers');
    if (!Number.isSafeInteger(level) || level < 0 || level >= V) throw new Error(`Invalid level: ${level} (expected 0..${V - 1})`);
    const thresh = Math.round(minWall * DG_SCALE);
    const want = perGene * K;
    let seeded = 0;
    for (let i = 0; i < this.nTiles; i++) {
      if (this.W[i] < thresh) continue;
      if (this.A[i] + this.F[i] < want) throw new Error(`Not enough soluble matter on tile ${i} to seed templates`);
      const fromA = Math.min(this.A[i], want);
      this.A[i] -= fromA;
      this.F[i] -= want - fromA;
      for (let k = 0; k < K; k++) this.T[i * this.p.species + k * V + level] += perGene;
      seeded++;
    }
    return seeded;
  }

  /**
   * Ladder pass 0: geneQ = 1024 * min_k min(patch_k, satW) / satW, where patch_k is the sum over the 3x3 patch
   * and over gene k's levels of copies * weight. Same reads and the same skip of wall-less tiles as the
   * first-rung pass 0.
   *
   * Bounds: the nine tiles are distinct, so the weighted sum is at most (V - 1) * (total matter) <=
   * 16 * (2^30 - 1) < 2^34, exact in a JS number (a 32-bit port must saturate each term at satW <= 1024 * 16).
   * minS * 1024 <= satW * 1024 <= 2^24, and geneQ <= 1024 fits the Uint16Array.
   */
  private ladderGeneFunction(): void {
    const p = this.p;
    const Wd = p.width;
    const H = p.height;
    const K = p.genes;
    const V = p.ladderLevels;
    const S = p.species;
    const T = this.T;
    const weight = p.ladderWeight;
    const satW = p.ladderSatW;
    const geneQ = this.geneQ;
    for (let y = 0; y < H; y++) {
      const yU = (y > 0 ? y - 1 : H - 1) * Wd;
      const y0 = y * Wd;
      const yD = (y + 1 < H ? y + 1 : 0) * Wd;
      for (let x = 0; x < Wd; x++) {
        const i = y0 + x;
        if (this.W[i] === 0) {
          geneQ[i] = 0;
          continue;
        }
        const xL = x > 0 ? x - 1 : Wd - 1;
        const xR = x + 1 < Wd ? x + 1 : 0;
        const b0 = (yU + xL) * S;
        const b1 = (yU + x) * S;
        const b2 = (yU + xR) * S;
        const b3 = (y0 + xL) * S;
        const b4 = i * S;
        const b5 = (y0 + xR) * S;
        const b6 = (yD + xL) * S;
        const b7 = (yD + x) * S;
        const b8 = (yD + xR) * S;
        let minS = satW;
        for (let k = 0; k < K && minS > 0; k++) {
          let sum = 0;
          for (let v = 0; v < V; v++) {
            const s = k * V + v;
            const wgt = weight[s];
            if (wgt === 0) continue;
            sum += (T[b0 + s] + T[b1 + s] + T[b2 + s] + T[b3 + s] + T[b4 + s] + T[b5 + s] + T[b6 + s] + T[b7 + s] + T[b8 + s]) * wgt;
          }
          if (sum < minS) minS = sum;
        }
        geneQ[i] = Math.floor((minS * 1024) / satW);
      }
    }
  }

  /**
   * Ladder service order for one tile's copying. The first rung serves species in index order from a hashed
   * start. That is not even-handed among the species present: with species 0 and 1 present out of ten, 0 is
   * served before 1 for nine of the ten starts, and when free sites or fuel run out the species served first
   * gets the copy. On a ladder the index is the level, so that would favour low levels, in the neutral twin
   * too. A ladder world instead serves the species present on the tile in a uniformly random order: a
   * Fisher-Yates shuffle of the list of present species, one hash per swap (channel 541 + position, at most
   * 16 of them). Every order of the present species is equally likely, so what a species gets depends on its
   * own count and on the counts of the others, not on which index, level or gene any of them has. (Picking a
   * random start and direction round the index ring is not enough: neighbours in index would still be
   * neighbours in the order, which shows when counts are unequal.)
   *
   * Species absent from the tile fill the rest of the order and are skipped by the copy loop. A species absent
   * at the start of the loop stays absent through it: copying only adds to species present, and mutation is
   * applied after the loop. `hash % (j + 1)` is biased by less than (j + 1) / 2^32.
   */
  private ladderServiceOrder(i: number, tb: number, step: number): void {
    const S = this.p.species;
    const order = this.ladderOrder;
    let n = 0;
    for (let s = 0; s < S; s++) if (this.T[tb + s] > 0) order[n++] = s;
    let fill = n;
    for (let s = 0; s < S && fill < S; s++) if (this.T[tb + s] === 0) order[fill++] = s;
    for (let j = n - 1; j >= 1; j--) {
      const pick = dgHash32(this.p.seed, step, i, 541 + j) % (j + 1);
      const tmp = order[j];
      order[j] = order[pick];
      order[pick] = tmp;
    }
  }

  /**
   * Ladder mutation on one tile, after that tile's copying. Of the b copies of species s born this step,
   * m = stochastic rounding of b * mutLevel (so its mean is exactly b * mutLevelQ16 / 65536, and m <= b) are
   * one level away from their template: all m up or all m down, by one hash bit, each direction half the
   * time. A move below level 0 or above level V - 1 is dropped (those copies keep their template's level), so
   * the realised rate is mutLevel / 2 per new copy in each direction that exists.
   *
   * Conservation: the m copies were already added to T[s] out of F by the copy step; here they only change
   * species. T[s] >= b >= m, so nothing goes below zero.
   */
  private ladderMutateTile(i: number, tb: number, step: number): void {
    const p = this.p;
    const V = p.ladderLevels;
    const S = p.species;
    const born = this.ladderBorn;
    for (let s = 0; s < S; s++) {
      const b = born[s];
      if (b === 0) continue;
      born[s] = 0;
      this.ladderBirths[s] += b;
      if (p.mutLevelQ16 === 0) continue;
      const r = dgHash32(p.seed, step, i, 570 + s);
      let m = dgMulStochQ16(b, p.mutLevelQ16, r);
      if (m === 0) continue;
      if (m > b) m = b;
      const v = s % V;
      if (((r >>> 16) & 1) === 1) {
        if (v + 1 >= V) continue;
        this.T[tb + s] -= m;
        this.T[tb + s + 1] += m;
        this.ladderMutUp[s] += m;
      } else {
        if (v === 0) continue;
        this.T[tb + s] -= m;
        this.T[tb + s - 1] += m;
        this.ladderMutDown[s] += m;
      }
    }
  }

  // ---- GROW (begin): methods. None is reached from step() when growKinds is absent. ----

  /**
   * GROW worlds: put `perKind` copies of each species in `kinds` (0 = the core, 2 + j = slot j; never 1, the
   * parasite) on each tile whose wall is at least `minWall`, taking the matter from that tile's A then F, in
   * tile order, exactly as seedTemplates does. `tiles` restricts it to those tiles (stage 0c's addition).
   *
   * A tile with too little soluble matter: with `short` 'throw' (the default, as seedTemplates) that is an
   * error; with 'reduce' every listed kind gets the same smaller amount, floor(soluble / kinds), so the set
   * stays whole on the tile, and the tile and the copies not added are counted in the result.
   */
  seedGrow(
    perKind: number,
    kinds: readonly number[],
    minWall = 0.125,
    opts: { readonly tiles?: ArrayLike<number>; readonly short?: 'throw' | 'reduce' } = {},
  ): { tiles: number; copies: number; shortTiles: number; shortCopies: number } {
    const S = this.p.species;
    if (this.p.growSlots === 0) throw new Error('seedGrow needs growKinds');
    if (!Number.isSafeInteger(perKind) || perKind < 0) throw new Error('Template seed amounts must be non-negative integers');
    if (kinds.length === 0) throw new Error('seedGrow needs at least one kind');
    for (const s of kinds) {
      if (!Number.isSafeInteger(s) || s < 0 || s >= S || s === 1) throw new Error(`Invalid species for seedGrow: ${s} (expected 0 or 2..${S - 1})`);
    }
    if (new Set(kinds).size !== kinds.length) throw new Error('seedGrow: a species is listed twice');
    const reduce = opts.short === 'reduce';
    let only: Uint8Array | null = null;
    if (opts.tiles) {
      only = new Uint8Array(this.nTiles);
      for (let j = 0; j < opts.tiles.length; j++) {
        const i = opts.tiles[j];
        if (!Number.isSafeInteger(i) || i < 0 || i >= this.nTiles) throw new Error(`Invalid tile for seedGrow: ${i}`);
        only[i] = 1;
      }
    }
    const thresh = Math.round(minWall * DG_SCALE);
    const out = { tiles: 0, copies: 0, shortTiles: 0, shortCopies: 0 };
    for (let i = 0; i < this.nTiles; i++) {
      if (only && only[i] === 0) continue;
      if (this.W[i] < thresh) continue;
      const soluble = this.A[i] + this.F[i];
      let each = perKind;
      if (soluble < perKind * kinds.length) {
        if (!reduce) throw new Error(`Not enough soluble matter on tile ${i} to seed templates`);
        each = Math.floor(soluble / kinds.length);
        out.shortTiles++;
        out.shortCopies += (perKind - each) * kinds.length;
      }
      const want = each * kinds.length;
      const fromA = Math.min(this.A[i], want);
      this.A[i] -= fromA;
      this.F[i] -= want - fromA;
      for (const s of kinds) this.T[i * S + s] += each;
      out.tiles++;
      out.copies += want;
    }
    return out;
  }

  /**
   * GROW pass 0, after the core's: the function of each paying kind on a tile is the core's patch rule,
   * qQ10 = floor(1024 * min(copies of the kind in the 3x3 patch, geneSat) / geneSat), from the counts at the
   * start of the step. Stored as red = (growSQ10 * qQ10) >>> 10 for the keeper and the builder, and as the
   * tile's own fuel outflow rate diffFQ16 - ((diffFQ16 * red) >>> 10) for the hoarder.
   *
   * The keeper and the builder are read only where there is wall, so tiles with none are skipped as the
   * core's are. Fuel leaves every tile, so the hoarder's rate is worked out on every tile, wall or not
   * (BUILD.md). The neutral twin runs these same lines with growSQ10 = 0.
   *
   * Bounds: a patch sum is below 2^30; min(.., geneSat) * 1024 <= 2^20; red <= 512; diffFQ16 * red <= 2^25.
   */
  private growFunction(): void {
    const p = this.p;
    const Wd = p.width;
    const H = p.height;
    const S = p.species;
    const T = this.T;
    const sat = p.geneSat;
    const sQ10 = p.growSQ10;
    const kp = p.growKeeper;
    const bd = p.growBuilder;
    const hd = p.growHoarder;
    const keepRed = this.growKeepRed;
    const buildRed = this.growBuildRed;
    const fuelRate = this.growFuelRate;
    for (let y = 0; y < H; y++) {
      const yU = (y > 0 ? y - 1 : H - 1) * Wd;
      const y0 = y * Wd;
      const yD = (y + 1 < H ? y + 1 : 0) * Wd;
      for (let x = 0; x < Wd; x++) {
        const i = y0 + x;
        const xL = x > 0 ? x - 1 : Wd - 1;
        const xR = x + 1 < Wd ? x + 1 : 0;
        const b0 = (yU + xL) * S;
        const b1 = (yU + x) * S;
        const b2 = (yU + xR) * S;
        const b3 = (y0 + xL) * S;
        const b4 = i * S;
        const b5 = (y0 + xR) * S;
        const b6 = (yD + xL) * S;
        const b7 = (yD + x) * S;
        const b8 = (yD + xR) * S;
        let hoardRed = 0;
        if (hd >= 0) {
          const c = T[b0 + hd] + T[b1 + hd] + T[b2 + hd] + T[b3 + hd] + T[b4 + hd] + T[b5 + hd] + T[b6 + hd] + T[b7 + hd] + T[b8 + hd];
          hoardRed = Math.imul(sQ10, Math.floor(((c < sat ? c : sat) * 1024) / sat)) >>> 10;
        }
        fuelRate[i] = p.diffFQ16 - (Math.imul(p.diffFQ16, hoardRed) >>> 10);
        if (this.W[i] === 0) {
          keepRed[i] = 0;
          buildRed[i] = 0;
          continue;
        }
        let kRed = 0;
        if (kp >= 0) {
          const c = T[b0 + kp] + T[b1 + kp] + T[b2 + kp] + T[b3 + kp] + T[b4 + kp] + T[b5 + kp] + T[b6 + kp] + T[b7 + kp] + T[b8 + kp];
          kRed = Math.imul(sQ10, Math.floor(((c < sat ? c : sat) * 1024) / sat)) >>> 10;
        }
        keepRed[i] = kRed;
        let bRed = 0;
        if (bd >= 0) {
          const c = T[b0 + bd] + T[b1 + bd] + T[b2 + bd] + T[b3 + bd] + T[b4 + bd] + T[b5 + bd] + T[b6 + bd] + T[b7 + bd] + T[b8 + bd];
          bRed = Math.imul(sQ10, Math.floor(((c < sat ? c : sat) * 1024) / sat)) >>> 10;
        }
        buildRed[i] = bRed;
      }
    }
  }

  /**
   * GROW copying on one tile, after decay, with `free0` free sites of `cap` and `f` fuel. Returns the fuel left.
   *
   * Two groups are served, in the order hash(540) % 2 (0: the gene pool first), which is today's two-species
   * order: the gene pool (the core and every slot, copying at kRep) and the parasite (species 1, at kRepPar).
   * Each group's rate is floor(k * free0 / cap) on the sites free after decay, its births are rounded on its
   * own channel (520, 521) and clipped by the sites and the fuel left, as each species' are in the first rung.
   *
   * The pool's births B are then dealt among the kinds present in proportion to their copies before the
   * births (dgGrowDealShare), in a shuffled order (Fisher-Yates, channel 541 + position, as the ladder's
   * service order), each share on its kind's own channel 620 + s. Clipping acts on B, before the deal, so a
   * rare kind has no edge per copy when sites or fuel run short. With one kind present it takes B and nothing
   * is drawn: with the core alone this is the first rung's arithmetic.
   */
  private growCopyTile(i: number, tb: number, step: number, free0: number, cap: number, f: number): number {
    const p = this.p;
    const S = p.species;
    const T = this.T;
    const seed = p.seed;
    const born = this.growBorn;
    let freeLeft = free0;
    const first = dgHash32(seed, step, i, 540) % 2;
    for (let off = 0; off < 2 && freeLeft > 0 && f > 0; off++) {
      if (((first + off) & 1) === 1) {
        const t = T[tb + 1];
        if (t === 0) continue;
        const rateQ16 = Math.floor((p.kRepParQ16 * free0) / cap);
        let b = dgMulStochQ16(t, rateQ16, dgHash32(seed, step, i, 521));
        if (b > freeLeft) b = freeLeft;
        if (b > f) b = f;
        if (b > 0) {
          T[tb + 1] = t + b;
          f -= b;
          freeLeft -= b;
          born[1] = b;
        }
        continue;
      }
      let pool = T[tb];
      for (let s = 2; s < S; s++) pool += T[tb + s];
      if (pool === 0) continue;
      const rateQ16 = Math.floor((p.kRepQ16 * free0) / cap);
      let births = dgMulStochQ16(pool, rateQ16, dgHash32(seed, step, i, 520));
      if (births > freeLeft) births = freeLeft;
      if (births > f) births = f;
      if (births === 0) continue;
      f -= births;
      freeLeft -= births;
      const order = this.growOrder;
      let n = 0;
      if (T[tb] > 0) order[n++] = 0;
      for (let s = 2; s < S; s++) if (T[tb + s] > 0) order[n++] = s;
      if (n === 1) {
        const s = order[0];
        T[tb + s] += births;
        born[s] = births;
        continue;
      }
      for (let j = n - 1; j >= 1; j--) {
        const pick = dgHash32(seed, step, i, 541 + j) % (j + 1);
        const tmp = order[j];
        order[j] = order[pick];
        order[pick] = tmp;
      }
      let birthsLeft = births;
      let copiesLeft = pool;
      for (let j = 0; j < n && birthsLeft > 0; j++) {
        const s = order[j];
        const c = T[tb + s];
        const share = j === n - 1 ? birthsLeft : dgGrowDealShare(birthsLeft, c, copiesLeft, dgHash32(seed, step, i, 620 + s) % copiesLeft);
        copiesLeft -= c;
        if (share > 0) {
          T[tb + s] = c + share;
          born[s] = share;
          birthsLeft -= share;
        }
      }
    }
    return f;
  }

  /**
   * GROW gain and loss on one tile, after that tile's copying (the place and the way of ladderMutateTile).
   * Gain: of the b core copies born, m = stochastic rounding of b * growGain are made as an accessory kind; the
   * slot is one draw, uniform over the slots, the same for all m (channels 570 and 590). Loss: of the b copies
   * of slot species s born, m = stochastic rounding of b * growLoss are made as core copies (channel 570 + s).
   * The parasite is never touched.
   *
   * Conservation: the m copies were already added to T out of F by the copy step; here they only change
   * species on the tile. m <= b <= the count they are taken from, so nothing goes below zero.
   */
  private growMutateTile(i: number, tb: number, step: number): void {
    const p = this.p;
    const S = p.species;
    const T = this.T;
    const born = this.growBorn;
    for (let s = 0; s < S; s++) {
      const b = born[s];
      if (b === 0) continue;
      born[s] = 0;
      this.growBirths[s] += b;
      if (s === 1) continue;
      const rateQ16 = s === 0 ? p.growGainQ16 : p.growLossQ16;
      if (rateQ16 === 0) continue;
      let m = dgMulStochQ16(b, rateQ16, dgHash32(p.seed, step, i, 570 + s));
      if (m === 0) continue;
      if (m > b) m = b;
      if (s === 0) {
        const slot = 2 + (dgHash32(p.seed, step, i, 590) % p.growSlots);
        T[tb] -= m;
        T[tb + slot] += m;
        this.growGained[slot] += m;
      } else {
        T[tb + s] -= m;
        T[tb] += m;
        this.growLost[s] += m;
      }
    }
  }

  /**
   * GROW parasite origin: one gene copy on the tile becomes one parasite copy. The copy is drawn uniformly
   * among the gene pool's copies (channel 561), not among the kinds present, so a rare kind is not hit more
   * often per copy than the core. With the core alone it is a core copy, as in the first rung.
   */
  private growParasiteOrigin(i: number, tb: number, step: number): void {
    const S = this.p.species;
    const T = this.T;
    let pool = T[tb];
    for (let s = 2; s < S; s++) pool += T[tb + s];
    if (pool === 0) return;
    let j = dgHash32(this.p.seed, step, i, 561) % pool;
    let s = 0;
    if (j >= T[tb]) {
      j -= T[tb];
      for (s = 2; s < S; s++) {
        if (j < T[tb + s]) break;
        j -= T[tb + s];
      }
    }
    T[tb + s] -= 1;
    T[tb + 1] += 1;
  }

  // ---- GROW (end) ----

  // ---- INVENT (begin): methods. None is reached from step() when inventSlots is absent. ----

  /** The digest of an INVENT world: the fields, then the kinds' table and the next serial number. */
  private inventDigest(): number {
    let h = dgDigest(this.A, this.F, this.W, this.T);
    const mix = (v: number) => {
      h ^= v >>> 0;
      h = Math.imul(h, 16777619) >>> 0;
    };
    for (let j = 0; j < this.inventEff.length; j++) mix(this.inventEff[j]);
    for (let s = 0; s < this.inventId.length; s++) {
      mix(this.inventId[s]);
      mix(this.inventParent[s]);
      mix(this.inventBorn[s]);
    }
    mix(this.inventNextId);
    return h >>> 0;
  }

  /**
   * The per-tile changes the latest step applied, for pictures: keep and build in signed Q10, and the tile's
   * own fuel outflow rate in Q16 (diffF where no kind changes it). Views of the kernel's arrays: do not write.
   */
  inventField(): { readonly keep: Int16Array; readonly build: Int16Array; readonly fuelRate: Uint32Array; readonly diffW: Int32Array; readonly vx: Int32Array; readonly vy: Int32Array } {
    return { keep: this.inventKeep, build: this.inventBuild, fuelRate: this.growFuelRate, diffW: this.inventDiffW, vx: this.inventVx, vy: this.inventVy };
  }

  /** The kinds alive at the start of the latest step, in slot order. */
  inventKinds(): DgInventKind[] {
    const out: DgInventKind[] = [];
    const S = this.p.species;
    const totals = new Float64Array(S);
    for (let i = 0; i < this.nTiles; i++) for (let s = 2; s < S; s++) totals[s] += this.T[i * S + s];
    for (let s = 2; s < S; s++) {
      if (this.inventId[s] === 0 || totals[s] === 0) continue;
      const e = s * DG_INVENT_NT;
      out.push({
        species: s,
        id: this.inventId[s],
        parent: this.inventParent[s],
        bornStep: this.inventBorn[s],
        eff: Array.from(this.inventEff.subarray(e, e + DG_INVENT_NT)),
        copies: totals[s],
      });
    }
    return out;
  }

  /**
   * Put a kind with the given effect numbers (Q10, each -512 to 512) in the lowest empty slot and seed `perTile`
   * copies of it on every tile with wall at least `minWall`, as seedGrow does. For founders and for pictures
   * of what an effect does; evolution itself never calls this. Returns the kind's species index.
   */
  inventPlant(eff: readonly number[], perTile: number, minWall = 0.125): number {
    if (this.p.inventOn === 0) throw new Error('inventPlant needs inventSlots');
    if (!Number.isSafeInteger(perTile) || perTile < 0) throw new Error('Template seed amounts must be non-negative integers');
    eff = this.inventNumbers(eff, 'inventPlant');
    const S = this.p.species;
    const totals = new Float64Array(S);
    for (let i = 0; i < this.nTiles; i++) for (let s = 2; s < S; s++) totals[s] += this.T[i * S + s];
    let slot = -1;
    for (let s = 2; s < S && slot < 0; s++) if (totals[s] === 0 && this.inventId[s] === 0) slot = s;
    if (slot < 0) throw new Error('inventPlant: no empty slot');
    // Seed first: if a tile is short of matter seedGrow throws before the table is touched.
    this.seedGrow(perTile, [slot], minWall);
    for (let t = 0; t < DG_INVENT_NT; t++) this.inventEff[slot * DG_INVENT_NT + t] = eff[t];
    this.inventId[slot] = this.inventSerial();
    this.inventParent[slot] = 0;
    this.inventBorn[slot] = this.stepCount;
    return slot;
  }

  /** The next serial number. They are 32-bit and never reused: a world that runs out stops instead of wrapping. */
  /**
   * Starts a variant with these numbers and hands it every founding copy on the tiles in columns x0..x1-1 (all
   * rows). Parasite copies and other variants on those tiles stay as they are, so the tiles begin with that
   * variant alone only in a world that held founding copies and nothing else. Copies only change variant: no
   * matter moves. For the side-by-side looks only; a world never calls it.
   */
  inventRecast(eff: readonly number[], x0: number, x1: number): number {
    if (this.p.inventOn === 0) throw new Error('inventRecast needs inventSlots');
    eff = this.inventNumbers(eff, 'inventRecast');
    const w = this.cfg.width;
    if (!Number.isSafeInteger(x0) || !Number.isSafeInteger(x1) || x0 < 0 || x1 > w || x0 >= x1) throw new Error(`inventRecast: columns ${x0}..${x1} are not inside 0..${w}`);
    const S = this.p.species;
    const totals = new Float64Array(S);
    for (let i = 0; i < this.nTiles; i++) for (let s = 2; s < S; s++) totals[s] += this.T[i * S + s];
    let slot = -1;
    for (let s = 2; s < S && slot < 0; s++) if (totals[s] === 0 && this.inventId[s] === 0) slot = s;
    if (slot < 0) throw new Error('inventRecast: no empty slot');
    const id = this.inventSerial(); // throws when serial numbers run out, before anything is changed
    for (let i = 0; i < this.nTiles; i++) {
      const x = i % w;
      if (x < x0 || x >= x1) continue;
      this.T[i * S + slot] += this.T[i * S];
      this.T[i * S] = 0;
    }
    for (let t = 0; t < DG_INVENT_NT; t++) this.inventEff[slot * DG_INVENT_NT + t] = eff[t];
    this.inventId[slot] = id;
    this.inventParent[slot] = 0;
    this.inventBorn[slot] = this.stepCount;
    return slot;
  }

  /** A variant's numbers checked and padded to DG_INVENT_NT: five, or eight in a world with inventMove. */
  private inventNumbers(eff: readonly number[], who: string): readonly number[] {
    const n = this.p.inventTraits;
    if (eff.length !== DG_INVENT_NT_STILL && eff.length !== n) throw new Error(`${who} needs ${DG_INVENT_NT_STILL}${n > DG_INVENT_NT_STILL ? ` or ${n}` : ''} effect numbers`);
    for (const e of eff) if (!Number.isSafeInteger(e) || Math.abs(e) > DG_INVENT_MAX_Q10) throw new Error(`Invalid effect number: ${e} (expected -${DG_INVENT_MAX_Q10}..${DG_INVENT_MAX_Q10})`);
    const out = new Array<number>(DG_INVENT_NT).fill(0);
    for (let t = 0; t < eff.length; t++) out[t] = eff[t];
    return out;
  }

  private inventSerial(): number {
    if (this.inventNextId > 0xffffffff) throw new Error('INVENT: out of serial numbers for variants');
    return this.inventNextId++;
  }

  /**
   * Start of an INVENT step: count each slot's copies, free the slots whose kind has died out (its numbers and
   * serial are cleared), and list the slots that hold copies.
   */
  private inventScan(): void {
    const S = this.p.species;
    const T = this.T;
    const totals = this.inventTotals;
    totals.fill(0);
    for (let i = 0, N = this.nTiles; i < N; i++) {
      const tb = i * S;
      for (let s = 2; s < S; s++) totals[s] += T[tb + s];
    }
    for (let s = 2; s < S; s++) {
      if (totals[s] === 0 && this.inventId[s] !== 0) {
        this.inventId[s] = 0;
        this.inventParent[s] = 0;
        this.inventBorn[s] = 0;
        this.inventEff.fill(0, s * DG_INVENT_NT, (s + 1) * DG_INVENT_NT);
      }
      this.inventLive[s] = totals[s] > 0 ? 1 : 0;
    }
  }

  /**
   * INVENT pass 0, after the core's. With no variant beside the founding one it changes nothing. Otherwise, per
   * tile, from the 3x3 patch at the start of the step: the gene function counts every variant's copies together
   * (any variant makes wall), and the changes to wall decay (keep), wall synthesis (build), the tile's fuel
   * outflow (hoard) and its wall diffusion (spread) are the copy-weighted means of the variants' numbers.
   * The neutral twin runs the same lines and then reads the four means as 0.
   *
   * Bounds: |number| <= 512 and a patch holds fewer than 2^30 copies, so a weighted sum is below 2^39 in size:
   * exact in a double, as is the floor of its quotient, which is within -512..512. A rate (<= 2^16) times a
   * change (<= 2^9) is below 2^25. Rates are clamped to 0..65536.
   */
  private inventFunction(): void {
    const p = this.p;
    const Wd = p.width;
    const H = p.height;
    const S = p.species;
    const T = this.T;
    const sat = p.geneSat;
    const eff = this.inventEff;
    const live = this.inventLive;
    const keep = this.inventKeep;
    const build = this.inventBuild;
    const fuelRate = this.growFuelRate;
    const diffW = this.inventDiffW;
    const geneQ = this.geneQ;
    const neutral = p.inventNeutral !== 0;
    const moveQ16 = p.inventMoveQ16;
    const MV = moveQ16 > 0;
    const vx = this.inventVx;
    const vy = this.inventVy;
    const F = this.F;
    let any = false;
    for (let s = 2; s < S; s++) if (live[s] !== 0) any = true;
    if (!any) {
      keep.fill(0);
      build.fill(0);
      fuelRate.fill(p.diffFQ16);
      diffW.fill(p.diffWQ16);
      vx.fill(0);
      vy.fill(0);
      return;
    }
    for (let y = 0; y < H; y++) {
      const yU = (y > 0 ? y - 1 : H - 1) * Wd;
      const y0 = y * Wd;
      const yD = (y + 1 < H ? y + 1 : 0) * Wd;
      for (let x = 0; x < Wd; x++) {
        const i = y0 + x;
        const xL = x > 0 ? x - 1 : Wd - 1;
        const xR = x + 1 < Wd ? x + 1 : 0;
        const b0 = (yU + xL) * S;
        const b1 = (yU + x) * S;
        const b2 = (yU + xR) * S;
        const b3 = (y0 + xL) * S;
        const b4 = i * S;
        const b5 = (y0 + xR) * S;
        const b6 = (yD + xL) * S;
        const b7 = (yD + x) * S;
        const b8 = (yD + xR) * S;
        let pool = T[b0] + T[b1] + T[b2] + T[b3] + T[b4] + T[b5] + T[b6] + T[b7] + T[b8];
        let kSum = 0;
        let bSum = 0;
        let hSum = 0;
        let wSum = 0;
        let eSum = 0;
        let sSum = 0;
        let cSum = 0;
        for (let s = 2; s < S; s++) {
          if (live[s] === 0) continue;
          const c = T[b0 + s] + T[b1 + s] + T[b2 + s] + T[b3 + s] + T[b4 + s] + T[b5 + s] + T[b6 + s] + T[b7 + s] + T[b8 + s];
          if (c === 0) continue;
          pool += c;
          const e = s * DG_INVENT_NT;
          kSum += eff[e] * c;
          bSum += eff[e + 1] * c;
          hSum += eff[e + 2] * c;
          wSum += eff[e + 3] * c;
          if (MV) {
            eSum += eff[e + 5] * c;
            sSum += eff[e + 6] * c;
            cSum += eff[e + 7] * c;
          }
        }
        if (this.W[i] !== 0) geneQ[i] = Math.floor(((pool < sat ? pool : sat) * 1024) / sat);
        let k = 0;
        let b = 0;
        let h = 0;
        let w = 0;
        if (pool > 0 && !neutral) {
          k = Math.floor(kSum / pool);
          b = Math.floor(bSum / pool);
          h = Math.floor(hSum / pool);
          w = Math.floor(wSum / pool);
        }
        keep[i] = k;
        build[i] = b;
        const fr = p.diffFQ16 - (Math.imul(p.diffFQ16, h) >> 10);
        fuelRate[i] = fr > 65536 ? 65536 : fr < 0 ? 0 : fr;
        // spread: +512 doubles the tile's wall diffusion, -512 halves it; never above the largest diffW allowed.
        const dw = p.diffWQ16 + (w >= 0 ? Math.imul(p.diffWQ16, w) >> 9 : Math.imul(p.diffWQ16, w) >> 10);
        diffW[i] = dw > DG_INVENT_DIFFW_MAX_Q16 ? DG_INVENT_DIFFW_MAX_Q16 : dw < 0 ? 0 : dw;
        if (MV) {
          // Drift: the heading (east, south) is the copy-weighted mean, +-512 giving +-inventMove. Chase adds
          // up to inventMove along the fuel slope across the 3x3 patch (east column less west column over
          // their sum, and likewise south less north), so a tile in a body's middle feels the slope across
          // the body. Each part is within +-moveQ16 (<= 2^12); the sum is clamped to twice that.
          let ux = 0;
          let uy = 0;
          if (pool > 0 && !neutral) {
            ux = Math.imul(moveQ16, Math.floor(eSum / pool)) >> 9;
            uy = Math.imul(moveQ16, Math.floor(sSum / pool)) >> 9;
            const ch = Math.floor(cSum / pool);
            if (ch !== 0) {
              const cv = Math.imul(moveQ16, ch) >> 9;
              const fE = F[yU + xR] + 2 * F[y0 + xR] + F[yD + xR];
              const fW = F[yU + xL] + 2 * F[y0 + xL] + F[yD + xL];
              const fS = F[yD + xL] + 2 * F[yD + x] + F[yD + xR];
              const fN = F[yU + xL] + 2 * F[yU + x] + F[yU + xR];
              // Slopes in Q10, within -1024..1024; the quotients are exact in a double (sums below 2^35).
              const gx = Math.trunc(((fE - fW) * 1024) / (fE + fW + 1));
              const gy = Math.trunc(((fS - fN) * 1024) / (fS + fN + 1));
              ux += Math.imul(cv, gx) >> 10;
              uy += Math.imul(cv, gy) >> 10;
            }
            const top = 2 * moveQ16;
            ux = ux > top ? top : ux < -top ? -top : ux;
            uy = uy > top ? top : uy < -top ? -top : uy;
          }
          vx[i] = ux;
          vy[i] = uy;
        }
      }
    }
  }

  /**
   * INVENT copy errors on one tile, after that tile's copying (the place of growMutateTile). Of the b copies
   * born of gene kind s (the core or a slot; never the parasite), m = stochastic rounding of b * inventMut are
   * made as a new variant in the lowest free slot: the parent's five numbers with one of them, chosen by hash,
   * moved by inventStep up or down and clamped. A slot is free when it held no copy at the start of the step
   * and has not been taken since. With no free slot the copies stay their parent's kind.
   *
   * Conservation: the m copies were already added to T out of F by the copy step; here they change species.
   */
  private inventMutateTile(i: number, tb: number, step: number): void {
    const p = this.p;
    const S = p.species;
    const T = this.T;
    const born = this.growBorn;
    for (let s = 0; s < S; s++) {
      const b = born[s];
      if (b === 0) continue;
      born[s] = 0;
      this.growBirths[s] += b;
      if (s === 1 || p.inventMutQ16 === 0) continue;
      let m = dgMulStochQ16(b, p.inventMutQ16, dgHash32(p.seed, step, i, 570 + s));
      if (m === 0) continue;
      if (m > b) m = b;
      let slot = -1;
      for (let t = 2; t < S; t++) {
        if (this.inventTotals[t] === 0 && this.inventId[t] === 0) {
          slot = t;
          break;
        }
      }
      if (slot < 0) {
        this.inventBlocked++;
        continue;
      }
      const r = dgHash32(p.seed, step, i, 640 + s);
      const trait = (r >>> 1) % p.inventTraits;
      const d = (r & 1) === 0 ? p.inventStepQ10 : -p.inventStepQ10;
      const from = s * DG_INVENT_NT;
      const to = slot * DG_INVENT_NT;
      for (let t = 0; t < DG_INVENT_NT; t++) this.inventEff[to + t] = this.inventEff[from + t];
      const v = this.inventEff[to + trait] + d;
      this.inventEff[to + trait] = v > DG_INVENT_MAX_Q10 ? DG_INVENT_MAX_Q10 : v < -DG_INVENT_MAX_Q10 ? -DG_INVENT_MAX_Q10 : v;
      this.inventId[slot] = this.inventSerial();
      this.inventParent[slot] = this.inventId[s];
      this.inventBorn[slot] = step;
      this.inventTotals[slot] = m; // taken: not free again this step
      T[tb + s] -= m;
      T[tb + slot] += m;
      this.inventMade++;
    }
  }

  // ---- INVENT (end) ----

  step(): void {
    const step = (++this.stepCount) >>> 0;
    const p = this.p;
    const Wd = p.width;
    const H = p.height;
    const N = this.nTiles;
    const seed = p.seed;
    const K = p.genes;
    const S = p.species;
    const geneQ = this.geneQ;
    const LV = p.ladderLevels; // ladder levels per gene; 0 = first-rung kernel
    const LK = this.lk.on; // LINKED: read by the linked blocks below; false leaves every pass as it was
    const GR = p.growSlots > 0; // GROW: read by the GROW lines below; false leaves every pass as it was
    const IV = p.inventOn !== 0; // INVENT: a GROW world (GR is true) whose slots carry their own effect numbers
    const MV = p.inventMoveQ16 > 0; // INVENT with bodies that move; false leaves passes 3 and 4 as they were
    if (IV) this.inventScan();

    // ---- LINKED (begin): pass 0 with a gene counted wherever it sits; the unlinked pass 0 below is then skipped ----
    if (LK) this.lkPass0();
    else
    // ---- LINKED (end) ----
    // Pass 0: gene function per tile, from the 3x3 patch of template counts at the start of the step.
    // geneQ = 1024 * min_k min(patch_k, geneSat) / geneSat. Only read where wall is present.
    if (LV > 0) this.ladderGeneFunction();
    if (K > 0 && LV === 0 && !LK) { // !LK: with linking on, lkPass0 above has already filled geneQ
      const T = this.T;
      const sat = p.geneSat;
      for (let y = 0; y < H; y++) {
        const yU = (y > 0 ? y - 1 : H - 1) * Wd;
        const y0 = y * Wd;
        const yD = (y + 1 < H ? y + 1 : 0) * Wd;
        for (let x = 0; x < Wd; x++) {
          const i = y0 + x;
          if (this.W[i] === 0) {
            geneQ[i] = 0;
            continue;
          }
          const xL = x > 0 ? x - 1 : Wd - 1;
          const xR = x + 1 < Wd ? x + 1 : 0;
          const b0 = (yU + xL) * S;
          const b1 = (yU + x) * S;
          const b2 = (yU + xR) * S;
          const b3 = (y0 + xL) * S;
          const b4 = i * S;
          const b5 = (y0 + xR) * S;
          const b6 = (yD + xL) * S;
          const b7 = (yD + x) * S;
          const b8 = (yD + xR) * S;
          let minS = sat;
          for (let k = 0; k < K && minS > 0; k++) {
            const s = T[b0 + k] + T[b1 + k] + T[b2 + k] + T[b3 + k] + T[b4 + k] + T[b5 + k] + T[b6 + k] + T[b7 + k] + T[b8 + k];
            if (s < minS) minS = s;
          }
          geneQ[i] = Math.floor((minS * 1024) / sat);
        }
      }
    }
    if (IV) this.inventFunction(); // INVENT: the live kinds' summed effects, by the same patch rule
    else if (GR) this.growFunction(); // GROW: the paying kinds' functions, by the same patch rule

    // Pass 1: local conserved chemistry, in place on A, F, W, T.
    for (let i = 0; i < N; i++) {
      let a = this.A[i];
      let f = this.F[i];
      const w0 = this.W[i];
      const solvQ10 = w0 < DG_SCALE ? DG_SCALE - w0 : 0;

      // 1a. Light: A -> F in dilute solvent.
      if (a > 0 && p.kLightQ16 > 0 && solvQ10 > 0) {
        const lightRateQ16 = Math.imul(p.kLightQ16, solvQ10) >>> 10;
        let dAF = dgMulStochQ16(a, lightRateQ16, dgHash32(seed, step, i, 10));
        if (dAF > a) dAF = a;
        a -= dAF;
        f += dAF;
      }

      // ---- LINKED (begin): decay and copying of single and linked templates; 1t below is then skipped ----
      if (LK) {
        this.lkDecayCopy(i, step, a, f, w0);
        a = this.lkA;
        f = this.lkF;
      } else
      // ---- LINKED (end) ----
      // 1t. Templates: decay T_s -> A, then copying F + T_s -> 2 T_s into free sites.
      if (S > 0) {
        const tb = i * S;
        let tot = 0;
        for (let s = 0; s < S; s++) {
          let t = this.T[tb + s];
          if (t === 0) continue;
          let d = dgMulStochQ16(t, p.kDecTQ16, dgHash32(seed, step, i, 500 + s));
          if (d > t) d = t;
          t -= d;
          a += d;
          this.T[tb + s] = t;
          tot += t;
        }
        if (tot > 0 && f > 0) {
          const wc = w0 > DG_SCALE ? DG_SCALE : w0;
          const cap = Math.imul(wc, p.capPerTile) >>> 10;
          if (cap > tot) {
            const free0 = cap - tot;
            let freeLeft = free0;
            // ---- GROW (begin): pooled copying dealt per copy, then gain and loss; the loop below is then skipped ----
            if (GR) {
              f = this.growCopyTile(i, tb, step, free0, cap, f);
              if (IV) this.inventMutateTile(i, tb, step);
              else this.growMutateTile(i, tb, step);
            } else {
            // ---- GROW (end) ----
            const s0 = dgHash32(seed, step, i, 540) % S;
            if (LV > 0) this.ladderServiceOrder(i, tb, step);
            for (let off = 0; off < S && freeLeft > 0 && f > 0; off++) {
              const s = LV > 0 ? this.ladderOrder[off] : (s0 + off) % S;
              const t = this.T[tb + s];
              if (t === 0) continue;
              const kq = LV > 0 ? p.ladderRateQ16[s] : s < K ? p.kRepQ16 : p.kRepParQ16;
              const rateQ16 = Math.floor((kq * free0) / cap);
              let b = dgMulStochQ16(t, rateQ16, dgHash32(seed, step, i, 520 + s));
              if (b > freeLeft) b = freeLeft;
              if (b > f) b = f;
              if (b > 0) {
                this.T[tb + s] = t + b;
                f -= b;
                freeLeft -= b;
                if (LV > 0) this.ladderBorn[s] = b;
              }
            }
            if (LV > 0) this.ladderMutateTile(i, tb, step);
            } // GROW: end of the first-rung and ladder copy loop
          }
        }
      }

      // 1b. Hydrolysis W -> A and synthesis F + 2W -> 3W (scaled by gene function when genes > 0).
      const f0 = f;
      let wm = w0;
      if (wm > 0) {
        // GROW keeper: wall decay slower by strength * function on this tile (red = 0 without it, and in the twin).
        let kDegQ16 = GR && !IV ? p.kDegQ16 - (Math.imul(p.kDegQ16, this.growKeepRed[i]) >>> 10) : p.kDegQ16;
        if (IV) {
          // INVENT keep: wall decay slower (or, for a negative sum, faster) by the tile's signed change.
          const kd = p.kDegQ16 - (Math.imul(p.kDegQ16, this.inventKeep[i]) >> 10);
          kDegQ16 = kd > 65536 ? 65536 : kd < 0 ? 0 : kd;
        }
        let dWA = dgMulStochQ16(wm, kDegQ16, dgHash32(seed, step, i, 20));
        if (dWA > wm) dWA = wm;
        wm -= dWA;
        a += dWA;
        if (f0 > 0) {
          const wm0 = wm + dWA;
          const c = wm0 > 1536 ? 1536 : wm0;
          const c2Q10 = Math.imul(c, c) >>> 10;
          const rateQ16 = Math.imul(p.kSynQ16, c2Q10) >>> 10;
          let clampedRate = rateQ16 > 65536 ? 65536 : rateQ16;
          // GROW builder: wall synthesis faster by strength * function, under the same cap.
          if (IV) {
            // INVENT build: wall synthesis faster or slower by the tile's signed change, under the same cap.
            const up = clampedRate + (Math.imul(clampedRate, this.inventBuild[i]) >> 10);
            clampedRate = up > 65536 ? 65536 : up < 0 ? 0 : up;
          } else if (GR) {
            const up = clampedRate + (Math.imul(clampedRate, this.growBuildRed[i]) >>> 10);
            clampedRate = up > 65536 ? 65536 : up;
          }
          if (K > 0) clampedRate = Math.imul(clampedRate, geneQ[i]) >>> 10;
          const f0Clamped = f0 > 0xffff ? 0xffff : f0;
          const dem = (Math.imul(f0Clamped, clampedRate) >>> 8) >>> 0;
          if (dem > 0) {
            const f0Q8 = (f0Clamped << 8) >>> 0;
            let effQ8 = dem;
            if (dem > f0Q8) {
              const num = f0Q8 >>> 8;
              const den = Math.max(1, dem >>> 8);
              const scaleQ16 = Math.floor(((num << 16) >>> 0) / den) >>> 0;
              effQ8 = dgMulStochQ16(dem, scaleQ16 > 65536 ? 65536 : scaleQ16, 0);
            }
            const rnd = dgHash32(seed, step, i, 40) & 0xff;
            let dFW = ((effQ8 + rnd) >>> 8) >>> 0;
            if (dFW > f0) dFW = f0;
            f -= dFW;
            wm += dFW;
          }
        }
      }

      // ---- LINKED (begin): parasite origin from any carrier, then breaking and joining; 1m below is then skipped ----
      if (LK) this.lkOriginBreakJoin(i, step);
      else
      // ---- LINKED (end) ----
      // 1m. Rare parasite origin: one essential copy on this tile becomes one parasite copy. The gene is chosen
      // by hash among the genes present on the tile (with every gene present this is hash % K).
      if (K > 0 && p.mutParU32 > 0 && dgHash32(seed, step, i, 560) < p.mutParU32) {
        const tb = i * S;
        if (GR) this.growParasiteOrigin(i, tb, step); // GROW: the copy is drawn among copies, not among kinds
        else {
        let present = 0;
        for (let k = 0; k < K; k++) if (this.T[tb + k] > 0) present++;
        if (present > 0) {
          let j = dgHash32(seed, step, i, 561) % present;
          let k = 0;
          for (; k < K; k++) if (this.T[tb + k] > 0 && j-- === 0) break;
          this.T[tb + k] -= 1;
          this.T[tb + K] += 1;
        }
        }
      }

      // Checked after the chemistry, so that neither last step's flux nor this step's synthesis can hand passes
      // 2 and 3 a wall above the bound their signed arithmetic is proven for.
      if (wm > DG_WALL_MAX) throw new Error(`Wall on tile ${i} is ${wm}, above the bound ${DG_WALL_MAX} the flux arithmetic is proven for`);
      this.A[i] = a;
      this.F[i] = f;
      this.W[i] = wm;
    }

    // Pass 2: chemical potential mu (signed Q10), one wall channel so the cross-wall chi term is zero.
    for (let y = 0; y < H; y++) {
      const yU = (y > 0 ? y - 1 : H - 1) * Wd;
      const y0 = y * Wd;
      const yD = (y + 1 < H ? y + 1 : 0) * Wd;
      for (let x = 0; x < Wd; x++) {
        const xL = x > 0 ? x - 1 : Wd - 1;
        const xR = x + 1 < Wd ? x + 1 : 0;
        const i = y0 + x;
        const wm = this.W[i];
        const c = wm > 2048 ? 2048 : wm;
        const wmCap = wm > 4096 ? 4096 : wm;
        const wE = this.W[y0 + xR];
        const wW = this.W[y0 + xL];
        const wS = this.W[yD + x];
        const wN = this.W[yU + x];
        const card = (wE > 4096 ? 4096 : wE) + (wW > 4096 ? 4096 : wW) + (wS > 4096 ? 4096 : wS) + (wN > 4096 ? 4096 : wN);
        const d0 = this.W[yU + xL];
        const d1 = this.W[yU + xR];
        const d2 = this.W[yD + xL];
        const d3 = this.W[yD + xR];
        const diag = (d0 > 4096 ? 4096 : d0) + (d1 > 4096 ? 4096 : d1) + (d2 > 4096 ? 4096 : d2) + (d3 > 4096 ? 4096 : d3);
        const lap9Raw = (4 * card + diag - 20 * wmCap) | 0;
        const lapClamped = lap9Raw > 65536 ? 65536 : lap9Raw < -65536 ? -65536 : lap9Raw;
        const lapTerm = Math.imul(p.kappa6Q16, lapClamped) >> 16;
        const t1 = Math.imul(c, 1024 - c) >> 10;
        const t2 = Math.imul(t1, 1024 - 2 * c) >> 10;
        const pack = c > 1024 ? 2 * (c - 1024) : 0;
        const bulkTerm = Math.imul(p.bulkBQ16, t2 + pack) >> 16;
        this.mu[i] = (bulkTerm - lapTerm) | 0;
      }
    }

    // Pass 3: conservative Cahn-Hilliard edge fluxes jE, jS.
    for (let y = 0; y < H; y++) {
      const y0 = y * Wd;
      const yD = (y + 1 < H ? y + 1 : 0) * Wd;
      for (let x = 0; x < Wd; x++) {
        const xR = x + 1 < Wd ? x + 1 : 0;
        const i = y0 + x;
        const wi = this.W[i];
        const mui = this.mu[i];
        {
          const iE = y0 + xR;
          const we = this.W[iE];
          const r = dgHash32(seed, step, i, 100);
          const nSigned = ((r >>> 16) - 32768) | 0;
          const noiseQ16 = p.noiseQ8 > 0 ? Math.imul(nSigned, p.noiseQ8) >> 8 : 0;
          const dMu = (mui - this.mu[iE]) | 0;
          const dW = (wi - we) | 0;
          // INVENT spread: an edge diffuses wall at the mean of its two tiles' own rates.
          const dwQ16 = IV ? (this.inventDiffW[i] + this.inventDiffW[iE]) >> 1 : p.diffWQ16;
          const rawQ16 = (Math.imul(p.mobQ16, dMu) + Math.imul(dwQ16, dW) + noiseQ16) | 0;
          let j = (rawQ16 + (r & 0xffff)) >> 16;
          let v = 0;
          if (MV) {
            // Drift: the edge carries the upstream tile's wall at the mean of the two tiles' drifts, rounded
            // by its own draw. |v| <= 2^13 and wall <= 2^16, so the product is below 2^29.
            v = (this.inventVx[i] + this.inventVx[iE]) >> 1;
            if (v > 0) j += (Math.imul(v, wi) + (dgHash32(seed, step, i, 102) & 0xffff)) >>> 16;
            else if (v < 0) j -= (Math.imul(-v, we) + (dgHash32(seed, step, i, 102) & 0xffff)) >>> 16;
          }
          const maxOutI = (wi >>> 2) | 0;
          const maxOutE = (we >>> 2) | 0;
          if (j > maxOutI) j = maxOutI;
          if (j < -maxOutE) j = -maxOutE;
          if (MV) {
            // A directed flux can pile wall up, so no edge may bring a tile more than a quarter of its room
            // under DG_WALL_MAX: four edges then cannot take it past the bound.
            const roomE = we < DG_WALL_MAX ? (DG_WALL_MAX - we) >> 2 : 0;
            const roomI = wi < DG_WALL_MAX ? (DG_WALL_MAX - wi) >> 2 : 0;
            if (j > roomE) j = roomE;
            if (j < -roomI) j = -roomI;
          }
          this.jE[i] = j;
        }
        {
          const iS = yD + x;
          const ws = this.W[iS];
          const r = dgHash32(seed, step, i, 101);
          const nSigned = ((r >>> 16) - 32768) | 0;
          const noiseQ16 = p.noiseQ8 > 0 ? Math.imul(nSigned, p.noiseQ8) >> 8 : 0;
          const dMu = (mui - this.mu[iS]) | 0;
          const dW = (wi - ws) | 0;
          const dwQ16 = IV ? (this.inventDiffW[i] + this.inventDiffW[iS]) >> 1 : p.diffWQ16;
          const rawQ16 = (Math.imul(p.mobQ16, dMu) + Math.imul(dwQ16, dW) + noiseQ16) | 0;
          let j = (rawQ16 + (r & 0xffff)) >> 16;
          let v = 0;
          if (MV) {
            v = (this.inventVy[i] + this.inventVy[iS]) >> 1;
            if (v > 0) j += (Math.imul(v, wi) + (dgHash32(seed, step, i, 103) & 0xffff)) >>> 16;
            else if (v < 0) j -= (Math.imul(-v, ws) + (dgHash32(seed, step, i, 103) & 0xffff)) >>> 16;
          }
          const maxOutI = (wi >>> 2) | 0;
          const maxOutS = (ws >>> 2) | 0;
          if (j > maxOutI) j = maxOutI;
          if (j < -maxOutS) j = -maxOutS;
          if (MV) {
            const roomS = ws < DG_WALL_MAX ? (DG_WALL_MAX - ws) >> 2 : 0;
            const roomI = wi < DG_WALL_MAX ? (DG_WALL_MAX - wi) >> 2 : 0;
            if (j > roomS) j = roomS;
            if (j < -roomI) j = -roomI;
          }
          this.jS[i] = j;
        }
      }
    }

    // Pass 4: apply wall fluxes, diffuse F and A (pull form, as the reference), hop templates.
    for (let i = 0; i < N; i++) {
      this.rndF[i] = dgHash32(seed, step, i, 200);
      this.rndA[i] = dgHash32(seed, step, i, 201);
    }
    if (S > 0) this.T2.set(this.T);
    if (LK) this.L2.set(this.L); // LINKED
    // INVENT drift: this step's two draws (Q16), shared by every tile; see the drift lines below.
    const tickX = MV ? dgHash32(seed, step, 0, 104) & 0xffff : 0;
    const tickY = MV ? dgHash32(seed, step, 0, 105) & 0xffff : 0;
    const fuelRate = GR ? this.growFuelRate : null; // GROW hoarder: each tile's own fuel outflow rate
    for (let y = 0; y < H; y++) {
      const yU = (y > 0 ? y - 1 : H - 1) * Wd;
      const y0 = y * Wd;
      const yD = (y + 1 < H ? y + 1 : 0) * Wd;
      for (let x = 0; x < Wd; x++) {
        const xL = x > 0 ? x - 1 : Wd - 1;
        const xR = x + 1 < Wd ? x + 1 : 0;
        const i = y0 + x;
        const iE = y0 + xR;
        const iW = y0 + xL;
        const iS = yD + x;
        const iN = yU + x;

        this.W2[i] = ((this.W[i] | 0) + this.jE[iW] - this.jE[i] + this.jS[iN] - this.jS[i]) >>> 0;

        {
          const f0 = this.F[i];
          // GROW hoarder: every transfer uses its sender's rate and its sender's draw, so the four sends of a
          // tile still add up to its diffOut and fuel is conserved exactly.
          const outF = diffOut(f0, fuelRate ? fuelRate[i] : p.diffFQ16, this.rndF[i]);
          const inW = diffSend(this.F[iW], fuelRate ? fuelRate[iW] : p.diffFQ16, this.rndF[iW], 0);
          const inE = diffSend(this.F[iE], fuelRate ? fuelRate[iE] : p.diffFQ16, this.rndF[iE], 1);
          const inN = diffSend(this.F[iN], fuelRate ? fuelRate[iN] : p.diffFQ16, this.rndF[iN], 2);
          const inS = diffSend(this.F[iS], fuelRate ? fuelRate[iS] : p.diffFQ16, this.rndF[iS], 3);
          this.F2[i] = (f0 - outF + inW + inE + inN + inS) >>> 0;
        }
        {
          const a0 = this.A[i];
          const outA = diffOut(a0, p.diffAQ16, this.rndA[i]);
          const inW = diffSend(this.A[iW], p.diffAQ16, this.rndA[iW], 0);
          const inE = diffSend(this.A[iE], p.diffAQ16, this.rndA[iE], 1);
          const inN = diffSend(this.A[iN], p.diffAQ16, this.rndA[iN], 2);
          const inS = diffSend(this.A[iS], p.diffAQ16, this.rndA[iS], 3);
          this.A2[i] = (a0 - outA + inW + inE + inN + inS) >>> 0;
        }

        // Template hop: all the copies that move from this tile this step go to one neighbour, chosen by hash.
        // The amount is (copies * diffT * gate); the gate reads the wall before this step's wall flux.
        if (MV) for (let s = 0; s < S; s++) this.inventLeft[s] = this.T[i * S + s];
        if (S > 0 && p.diffTQ16 > 0) {
          const tb = i * S;
          for (let s = 0; s < S; s++) {
            const t = this.T[tb + s];
            if (t === 0) continue;
            const r = dgHash32(seed, step, i, 600 + s);
            const dir = r & 3;
            const nb = dir === 0 ? iE : dir === 1 ? iW : dir === 2 ? iS : iN;
            let rateQ16 = p.diffTQ16;
            if (IV && s >= 2 && p.inventNeutral === 0) {
              // INVENT hop: this kind's own copies hop more (or less) by its own number.
              const e = this.inventEff[s * DG_INVENT_NT + 4];
              if (e !== 0) {
                const hr = rateQ16 + (Math.imul(rateQ16, e) >> 10);
                rateQ16 = hr > 65536 ? 65536 : hr < 0 ? 0 : hr;
              }
            }
            if (p.gated !== 0) {
              const wi = this.W[i];
              const wn = this.W[nb];
              const g = dgGateQ10(wi < wn ? wi : wn, p.gateLoInt, p.gateHiInt);
              if (g === 0) continue;
              rateQ16 = Math.imul(rateQ16, g) >>> 10;
            }
            let out = dgMulStochQ16(t, rateQ16, r >>> 8);
            if (out > t) out = t;
            if (out > 0) {
              this.T2[tb + s] -= out;
              this.T2[nb * S + s] += out;
              if (MV) this.inventLeft[s] -= out;
            }
          }
        }
        // INVENT drift: on a step whose draw falls under the tile's drift, ALL the copies the hops left on the
        // tile (every variant and the parasite) move one tile along it, east or west and south or north (both
        // gives the diagonal). The two draws are the same for every tile in a step, so the tiles of a body,
        // which share a drift, move on the same steps and the body keeps its shape. Moving a fraction each
        // step instead leaves copies behind that regrow, and the body smears into a streak. Not gated: a
        // body carries its genes; the wall follows by drift (pass 3) and by being rebuilt around them.
        if (MV) {
          const ux = this.inventVx[i];
          const uy = this.inventVy[i];
          const dx = ux !== 0 && tickX < (ux > 0 ? ux : -ux) ? (ux > 0 ? 1 : -1) : 0;
          const dy = uy !== 0 && tickY < (uy > 0 ? uy : -uy) ? (uy > 0 ? 1 : -1) : 0;
          if (dx !== 0 || dy !== 0) {
            const tx = dx > 0 ? xR : dx < 0 ? xL : x;
            const to = ((dy > 0 ? yD : dy < 0 ? yU : y0) + tx) * S;
            const tb = i * S;
            for (let s = 0; s < S; s++) {
              const out = this.inventLeft[s];
              if (out === 0) continue;
              this.T2[tb + s] -= out;
              this.T2[to + s] += out;
            }
          }
        }
        // ---- LINKED (begin): linked templates hop as single ones do ----
        if (LK && p.diffTQ16 > 0) this.lkHop(i, step, iE, iW, iS, iN);
        // ---- LINKED (end) ----
      }
    }

    let tmp = this.A; this.A = this.A2; this.A2 = tmp;
    tmp = this.F; this.F = this.F2; this.F2 = tmp;
    tmp = this.W; this.W = this.W2; this.W2 = tmp;
    if (S > 0) { tmp = this.T; this.T = this.T2; this.T2 = tmp; }
    if (LK) { tmp = this.L; this.L = this.L2; this.L2 = tmp; } // LINKED
  }

  // ---- LINKED (begin): methods. None is reached from step() when linking is off. ----

  /** Matter held in linked templates: one unit per gene per molecule. */
  linkedMatter(): bigint {
    const lk = this.lk;
    if (!lk.on) return 0n;
    const M = lk.masks;
    const multi = lk.multi;
    let sum = 0;
    for (let i = 0; i < this.nTiles; i++) {
      const lb = i * M;
      for (let j = 0; j < multi.length; j++) sum += this.L[lb + multi[j]] * lk.len[multi[j]];
    }
    return BigInt(sum);
  }

  /**
   * Put `count` molecules of the linked template `mask` (default: every gene) on each tile whose wall is at least
   * `minWall`, taking count * len units of matter from that tile's A then F. Returns the number of tiles seeded.
   */
  seedLinked(count: number, minWall = 0.125, mask?: number): number {
    const lk = this.lk;
    if (!lk.on) throw new Error('seedLinked needs linked: true');
    const m = mask ?? lk.masks - 1;
    if (!Number.isSafeInteger(count) || count < 0) throw new Error('Template seed amounts must be non-negative integers');
    if (!Number.isSafeInteger(m) || m < 1 || m >= lk.masks || lk.len[m] < 2) throw new Error(`Invalid linked template mask: ${m}`);
    const want = count * lk.len[m];
    const thresh = Math.round(minWall * DG_SCALE);
    let seeded = 0;
    for (let i = 0; i < this.nTiles; i++) {
      if (this.W[i] < thresh) continue;
      if (this.A[i] + this.F[i] < want) throw new Error(`Not enough soluble matter on tile ${i} to seed templates`);
      const fromA = Math.min(this.A[i], want);
      this.A[i] -= fromA;
      this.F[i] -= want - fromA;
      this.L[i * lk.masks + m] += count;
      seeded++;
    }
    return seeded;
  }

  /** Add `count` molecules with gene set m to a tile: a single gene goes to T, anything longer to L. */
  private lkAdd(i: number, m: number, count: number): void {
    if (this.lk.len[m] === 1) this.T[i * this.p.species + (31 - Math.clz32(m))] += count;
    else this.L[i * this.lk.masks + m] += count;
  }

  /**
   * Pass 0 with linking on: lkG[tile * K + k] = single copies of gene k plus linked templates that carry it, then
   * geneQ from the 3x3 patch of those counts by the same formula as the unlinked pass 0.
   */
  private lkPass0(): void {
    const p = this.p;
    const lk = this.lk;
    const K = p.genes;
    const S = p.species;
    const M = lk.masks;
    const multi = lk.multi;
    const N = this.nTiles;
    const Wd = p.width;
    const H = p.height;
    const G = this.lkG;
    const geneQ = this.geneQ;
    for (let i = 0; i < N; i++) {
      const gb = i * K;
      const tb = i * S;
      const lb = i * M;
      for (let k = 0; k < K; k++) G[gb + k] = this.T[tb + k];
      for (let j = 0; j < multi.length; j++) {
        const m = multi[j];
        const n = this.L[lb + m];
        if (n === 0) continue;
        for (let k = 0; k < K; k++) if ((m >>> k) & 1) G[gb + k] += n;
      }
    }
    const sat = p.geneSat;
    for (let y = 0; y < H; y++) {
      const yU = (y > 0 ? y - 1 : H - 1) * Wd;
      const y0 = y * Wd;
      const yD = (y + 1 < H ? y + 1 : 0) * Wd;
      for (let x = 0; x < Wd; x++) {
        const i = y0 + x;
        if (this.W[i] === 0) {
          geneQ[i] = 0;
          continue;
        }
        const xL = x > 0 ? x - 1 : Wd - 1;
        const xR = x + 1 < Wd ? x + 1 : 0;
        const b0 = (yU + xL) * K;
        const b1 = (yU + x) * K;
        const b2 = (yU + xR) * K;
        const b3 = (y0 + xL) * K;
        const b4 = i * K;
        const b5 = (y0 + xR) * K;
        const b6 = (yD + xL) * K;
        const b7 = (yD + x) * K;
        const b8 = (yD + xR) * K;
        let minS = sat;
        for (let k = 0; k < K && minS > 0; k++) {
          const s = G[b0 + k] + G[b1 + k] + G[b2 + k] + G[b3 + k] + G[b4 + k] + G[b5 + k] + G[b6 + k] + G[b7 + k] + G[b8 + k];
          if (s < minS) minS = s;
        }
        geneQ[i] = Math.floor((minS * 1024) / sat);
      }
    }
  }

  /**
   * Rule 1t with linking on, for tile i whose A and F are `a` and `f` after the light step. Leaves the tile's
   * A and F in lkA and lkF.
   *
   * Decay: every molecule, single or linked, decays at kDecT; a linked one returns one unit of A per gene.
   * Sites: floor(min(W, 1.0) * capPerTile), as unlinked; a linked molecule takes one per gene (linkSites 'gene')
   * or one (linkSites 'molecule').
   * Copying: singles and the parasite exactly as unlinked (same order, rates and hash channels). A linked
   * template of `len` genes is copied at kRep / len * free / sites per molecule, and a copy needs `len` units of
   * fuel and as many free sites as the new molecule takes. With chance linkLoss a copy is made without one of
   * the genes (it then takes len - 1 units of fuel, and len - 1 sites under 'gene'); all the lossy copies of one
   * kind on a tile in a step lack the same gene. Which copies are whole and which lossy is settled before the
   * limits of fuel and free sites are applied, each at its own cost; whether the whole or the lossy copies of a
   * kind are served first is one hash bit.
   * Which is served first, the singles or the linked templates, is one hash bit per tile per step. The linked
   * kinds present on the tile are served in a hashed random order (a shuffle of the kinds present, so a kind's
   * place does not depend on its mask number or on which other kinds are absent; the orders are equally likely
   * up to the modulo bias of a 32-bit hash, below 2^-24).
   * With no linked molecule on the tile this is the unlinked rule 1t bit for bit.
   */
  private lkDecayCopy(i: number, step: number, a: number, f: number, w0: number): void {
    const p = this.p;
    const lk = this.lk;
    const K = p.genes;
    const S = p.species;
    const M = lk.masks;
    const multi = lk.multi;
    const seed = p.seed;
    const tb = i * S;
    const lb = i * M;
    let tot = 0;
    for (let s = 0; s < S; s++) {
      let t = this.T[tb + s];
      if (t === 0) continue;
      let d = dgMulStochQ16(t, p.kDecTQ16, dgHash32(seed, step, i, 500 + s));
      if (d > t) d = t;
      t -= d;
      a += d;
      this.T[tb + s] = t;
      tot += t;
    }
    let nLinked = 0;
    for (let j = 0; j < multi.length; j++) {
      const m = multi[j];
      let n = this.L[lb + m];
      if (n === 0) continue;
      let d = dgMulStochQ16(n, p.kDecTQ16, dgHash32(seed, step, i, LK_CH_DECAY + m));
      if (d > n) d = n;
      n -= d;
      a += d * lk.len[m];
      this.L[lb + m] = n;
      tot += lk.siteless ? n : n * lk.len[m];
      nLinked += n;
    }
    if (tot > 0 && f > 0) {
      const wc = w0 > DG_SCALE ? DG_SCALE : w0;
      const cap = Math.imul(wc, p.capPerTile) >>> 10;
      if (cap > tot) {
        const free0 = cap - tot;
        let freeLeft = free0;
        let nBorn = 0;
        const linkedFirst = nLinked > 0 && (dgHash32(seed, step, i, LK_CH_ORDER) & 1) === 1;
        for (let turn = 0; turn < 2; turn++) {
          if ((turn === 0) === linkedFirst) {
            if (nLinked === 0) continue;
            // The kinds present, shuffled by hash (Fisher-Yates): every order equally likely, up to modulo bias.
            const order = this.lkOrder;
            let nPresent = 0;
            for (let j = 0; j < multi.length; j++) if (this.L[lb + multi[j]] !== 0) order[nPresent++] = multi[j];
            for (let q = nPresent - 1; q > 0; q--) {
              const r = dgHash32(seed, step, i, LK_CH_SHUFFLE + q) % (q + 1);
              const swap = order[q];
              order[q] = order[r];
              order[r] = swap;
            }
            for (let off = 0; off < nPresent && freeLeft > 0 && f > 0; off++) {
              const m = order[off];
              const n = this.L[lb + m];
              const len = lk.len[m];
              const rateQ16 = Math.floor((p.kRepQ16 * free0) / (cap * len));
              const b = dgMulStochQ16(n, rateQ16, dgHash32(seed, step, i, LK_CH_COPY + m));
              if (b === 0) continue;
              // Whole and lossy copies are told apart first; each is then limited by fuel and free sites at its
              // own cost (len, or len - 1 for a lossy copy; one site each under 'molecule').
              const hl = lk.lossQ16 > 0 ? dgHash32(seed, step, i, LK_CH_LOSS + m) : 0;
              let lost = lk.lossQ16 > 0 ? dgMulStochQ16(b, lk.lossQ16, hl) : 0;
              if (lost > b) lost = b;
              let whole = b - lost;
              const siteWhole = lk.siteless ? 1 : len;
              const siteLost = lk.siteless ? 1 : len - 1;
              const lossyFirst = ((hl >>> 16) & 1) === 1;
              for (let part = 0; part < 2; part++) {
                if ((part === 0) === lossyFirst) {
                  const roomSites = Math.floor(freeLeft / siteLost);
                  if (lost > roomSites) lost = roomSites;
                  const roomFuel = Math.floor(f / (len - 1));
                  if (lost > roomFuel) lost = roomFuel;
                  f -= lost * (len - 1);
                  freeLeft -= lost * siteLost;
                } else {
                  const roomSites = Math.floor(freeLeft / siteWhole);
                  if (whole > roomSites) whole = roomSites;
                  const roomFuel = Math.floor(f / len);
                  if (whole > roomFuel) whole = roomFuel;
                  f -= whole * len;
                  freeLeft -= whole * siteWhole;
                }
              }
              this.L[lb + m] = n + whole;
              if (lost > 0) {
                // The gene left out: the (hash % len)-th gene of m. The shortened copies are added after both
                // turns, so nothing made in this step is copied in this step.
                let g = dgHash32(seed, step, i, LK_CH_LOSS_GENE + m) % len;
                let k = 0;
                for (; k < K; k++) if (((m >>> k) & 1) === 1 && g-- === 0) break;
                const m2 = m & ~(1 << k);
                if (this.lkBorn[m2] === 0) this.lkBornList[nBorn++] = m2;
                this.lkBorn[m2] += lost;
              }
            }
          } else {
            const s0 = dgHash32(seed, step, i, 540) % S;
            for (let off = 0; off < S && freeLeft > 0 && f > 0; off++) {
              const s = (s0 + off) % S;
              const t = this.T[tb + s];
              if (t === 0) continue;
              const kq = s < K ? p.kRepQ16 : p.kRepParQ16;
              const rateQ16 = Math.floor((kq * free0) / cap);
              let b = dgMulStochQ16(t, rateQ16, dgHash32(seed, step, i, 520 + s));
              if (b > freeLeft) b = freeLeft;
              if (b > f) b = f;
              if (b > 0) {
                this.T[tb + s] = t + b;
                f -= b;
                freeLeft -= b;
              }
            }
          }
        }
        for (let q = 0; q < nBorn; q++) {
          const m2 = this.lkBornList[q];
          this.lkAdd(i, m2, this.lkBorn[m2]);
          this.lkBorn[m2] = 0;
        }
      }
    }
    this.lkA = a;
    this.lkF = f;
  }

  /**
   * Rule 1m with linking on, then the two rules that make and unmake linked templates. None of them changes A,
   * F or W: matter only moves between template kinds on the tile.
   *
   * Parasite origin: the same event, at the same rate and with the same gene choice as unlinked (hash channels
   * 560 and 561, over the genes present on the tile in any form). The carrier is then chosen by hash among every
   * molecule on the tile that carries that gene. A single copy becomes one parasite copy, as unlinked; a linked
   * template loses that gene (it becomes the template of the other genes) and one parasite copy is added.
   *
   * Breaking: each linked template breaks with chance linkBreak per step, between two genes that are next to
   * each other in gene order: the lowest `cut` genes become one piece, the rest the other. All the molecules of
   * one kind that break on a tile in a step break at the same point.
   *
   * Joining: with chance linkJoin per tile per step, two different slots are drawn by hash from the tile's
   * capPerTile slots (the sites of a tile whose wall is 1.0; when the tile holds more molecules than that, from as
   * many slots as molecules). The tile's gene-carrying molecules (parasite excluded) fill the first slots. If both
   * slots hold a molecule and the two have no gene in common, they become one molecule carrying both gene sets.
   * So on a tile holding no more molecules than capPerTile the chance that two given molecules meet does not
   * depend on how many others are there (mass action), and a tile with few molecules joins rarely. Above that
   * (a tile over its slots, which hops and breaks can make) every draw finds two molecules and the chance for a
   * given pair falls with the number on the tile. Joining needs no fuel. Under linkSites 'gene' breaking and joining leave the sites taken unchanged;
   * under 'molecule' a break takes one more site (it is not held back when none is free, so a tile can be over
   * its sites, as it can after hops) and a join frees one.
   */
  private lkOriginBreakJoin(i: number, step: number): void {
    const p = this.p;
    const lk = this.lk;
    const K = p.genes;
    const S = p.species;
    const M = lk.masks;
    const multi = lk.multi;
    const seed = p.seed;
    const tb = i * S;
    const lb = i * M;

    if (p.mutParU32 > 0 && dgHash32(seed, step, i, 560) < p.mutParU32) {
      const cnt = this.lkCnt;
      for (let k = 0; k < K; k++) cnt[k] = this.T[tb + k];
      for (let j = 0; j < multi.length; j++) {
        const m = multi[j];
        const n = this.L[lb + m];
        if (n === 0) continue;
        for (let k = 0; k < K; k++) if ((m >>> k) & 1) cnt[k] += n;
      }
      let present = 0;
      for (let k = 0; k < K; k++) if (cnt[k] > 0) present++;
      if (present > 0) {
        let j = dgHash32(seed, step, i, 561) % present;
        let k = 0;
        for (; k < K; k++) if (cnt[k] > 0 && j-- === 0) break;
        let r = dgHash32(seed, step, i, LK_CH_CARRIER) % cnt[k];
        if (r < this.T[tb + k]) {
          this.T[tb + k] -= 1;
        } else {
          r -= this.T[tb + k];
          for (let q = 0; q < multi.length; q++) {
            const m = multi[q];
            if (((m >>> k) & 1) === 0) continue;
            const n = this.L[lb + m];
            if (r < n) {
              this.L[lb + m] = n - 1;
              this.lkAdd(i, m & ~(1 << k), 1);
              break;
            }
            r -= n;
          }
        }
        this.T[tb + K] += 1;
      }
    }

    if (lk.breakQ16 > 0) {
      // Ascending masks: both pieces of m are smaller than m, so a piece is never visited after it is made.
      for (let j = 0; j < multi.length; j++) {
        const m = multi[j];
        const n = this.L[lb + m];
        if (n === 0) continue;
        let b = dgMulStochQ16(n, lk.breakQ16, dgHash32(seed, step, i, LK_CH_BREAK + m));
        if (b > n) b = n;
        if (b === 0) continue;
        const cut = 1 + (dgHash32(seed, step, i, LK_CH_BREAK_AT + m) % (lk.len[m] - 1));
        const lo = lkLowGenes(m, cut);
        this.L[lb + m] = n - b;
        this.lkAdd(i, lo, b);
        this.lkAdd(i, m ^ lo, b);
      }
    }

    if (lk.joinU32 > 0 && dgHash32(seed, step, i, LK_CH_JOIN) < lk.joinU32) {
      let n = 0;
      for (let k = 0; k < K; k++) n += this.T[tb + k];
      for (let j = 0; j < multi.length; j++) n += this.L[lb + multi[j]];
      if (n >= 2) {
        const slots = n > p.capPerTile ? n : p.capPerTile;
        const r1 = dgHash32(seed, step, i, LK_CH_JOIN_A) % slots;
        let r2 = dgHash32(seed, step, i, LK_CH_JOIN_B) % (slots - 1);
        if (r2 >= r1) r2++;
        if (r1 < n && r2 < n) {
          const m1 = this.lkPick(i, r1);
          const m2 = this.lkPick(i, r2);
          if ((m1 & m2) === 0) {
            this.lkAdd(i, m1, -1);
            this.lkAdd(i, m2, -1);
            this.L[lb + (m1 | m2)] += 1;
          }
        }
      }
    }
  }

  /** Gene set of the r-th gene-carrying molecule on tile i, counting singles in gene order and then linked templates by mask. */
  private lkPick(i: number, r: number): number {
    const K = this.p.genes;
    const tb = i * this.p.species;
    const lb = i * this.lk.masks;
    const multi = this.lk.multi;
    for (let k = 0; k < K; k++) {
      const t = this.T[tb + k];
      if (r < t) return 1 << k;
      r -= t;
    }
    for (let j = 0; j < multi.length; j++) {
      const n = this.L[lb + multi[j]];
      if (r < n) return multi[j];
      r -= n;
    }
    throw new Error(`lkPick: index past the molecules on tile ${i}`);
  }

  /** Rule 6 for linked templates: the same hop rate, gate and one-neighbour rule as single copies, per molecule. */
  private lkHop(i: number, step: number, iE: number, iW: number, iS: number, iN: number): void {
    const p = this.p;
    const M = this.lk.masks;
    const multi = this.lk.multi;
    const lb = i * M;
    for (let j = 0; j < multi.length; j++) {
      const m = multi[j];
      const n = this.L[lb + m];
      if (n === 0) continue;
      const r = dgHash32(p.seed, step, i, LK_CH_HOP + m);
      const dir = r & 3;
      const nb = dir === 0 ? iE : dir === 1 ? iW : dir === 2 ? iS : iN;
      let rateQ16 = p.diffTQ16;
      if (p.gated !== 0) {
        const wi = this.W[i];
        const wn = this.W[nb];
        const g = dgGateQ10(wi < wn ? wi : wn, p.gateLoInt, p.gateHiInt);
        if (g === 0) continue;
        rateQ16 = Math.imul(rateQ16, g) >>> 10;
      }
      let out = dgMulStochQ16(n, rateQ16, r >>> 8);
      if (out > n) out = n;
      if (out > 0) {
        this.L2[lb + m] -= out;
        this.L2[nb * M + m] += out;
      }
    }
  }
  // ---- LINKED (end) ----
}
