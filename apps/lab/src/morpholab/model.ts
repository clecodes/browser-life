import { key, clip } from "../tidepool/water.ts";

export type CellRole = "photo" | "muscle" | "jaw" | "sensor" | "armor" | "anchor";
export type SymmetryKind = "single" | "bilateral" | "radial3" | "radial4" | "radial5";
export type MorphoPreset =
  | "archipelago"
  | "cambrian"
  | "abyss_jellies"
  | "benthic_reef"
  | "arms_race"
  | "primordial";

export type BiomeId = "pelagic" | "shallows" | "trench" | "default";

export const APERTURE_Y_MIN = 120;
export const APERTURE_Y_MAX = 780;

export const CELL_ROLES: readonly CellRole[] = ["photo", "muscle", "jaw", "sensor", "armor", "anchor"];
export const SYMMETRIES: readonly SymmetryKind[] = ["single", "bilateral", "radial3", "radial4", "radial5"];

// Physical reef cross-section dimensions (world pixels)
export const MW = 2200;
export const MH = 1200;
export const GX = 44; // 50u cells
export const GY = 24;
export const CELL_SIZE = 50;
export const GN = GX * GY;

export const MAX_NODES_PER_BODY = 22;
export const MAX_BODIES = 175;
export const MAX_MOTES = 2000;
export const BUILD_NODE_ENERGY = 16;
export const DIV_ENERGY_COST = 9;

const { cos, sin, atan2, hypot, abs, max, min, floor, round, PI, tanh, exp } = Math;

export interface GeneNode {
  role: CellRole;
  size: number; // 0.65 .. 1.65 (radius multiplier)
  phase: number; // 0 .. 2π muscle oscillation phase
  amp: number; // 0 .. 0.42 contraction amplitude
  buoy: number; // -1 .. +1 buoyancy (strongest on anchor/bladder)
  chemKey: number; // 0..15 4-bit chemical defense/detox tag
}

export interface GeneEdge {
  from: number; // index into nodes
  to: number; // index into nodes
  angle: number; // radians relative to parent axis
  dist: number; // 1.15 .. 2.35 rest-length multiplier
  symmetry: SymmetryKind;
  repeat: number; // 1 .. 4 serial chain repeats
  angleStep: number; // -0.55 .. +0.55 curvature per repeat
  taper: number; // 0.72 .. 1.05 size taper per repeat
  stiffness: number; // 0.22 .. 0.85
  active: boolean; // muscle-driven length & bend actuation
}

export interface BrainGenome {
  /** Evolvable steering weights for 6 local physical inputs: [light, chem, prey, jaw, signal, hState] */
  wTurn: [number, number, number, number, number, number];
  /** Evolvable muscle throttle weights for 6 local inputs: [light, chem, prey, jaw, energyDeficit, hState] */
  wThrottle: [number, number, number, number, number, number];
  /** Baseline muscle drive (-1.2 .. +1.2): low = ambush/basking rest, high = continuous cruiser */
  throttleBias: number;
  /** Recurrent state decay (-0.85 .. +0.85) & sensory couplings */
  hDecay: number;
  wHPrey: number;
  wHJaw: number;
  /** Costly bioluminescent signaling handicap (paid before emission; unpaid goes dark!) */
  sigAmp: number; // 0..3 integer
  sigHue: number; // 0..7 integer
  sigTrigger: number; // -1.5..+1.5
}

export interface MetabGenome {
  /** Strictly downhill exergonic reaction index (0..5 in EXERGONIC_RX). */
  rxIdx: number;
  /** Enzyme expression level (0..3 integer; paid upkeep before catalysis). */
  rxRate: number;
}

export interface SymbioGenome {
  /** Physical adhesion affinity (0..3 integer; 0 = solitary; paid upkeep before docking). */
  dockAff: number;
  /** Partner preference based purely on local chemKey Hamming distance: 0=kin (<=1), 1=hetero compound (>=2), 2=any. */
  dockMode: 0 | 1 | 2;
  /** Surplus ATP sharing rate across active symbiotic tether (0..3). */
  shareE: number;
  /** Surplus integer gut-matter sharing willingness across active symbiotic tether (0..3). */
  shareM: number;
}

export interface ExergonicReaction {
  from: 0 | 1 | 2 | 3;
  to: 0 | 1 | 2 | 3;
  yield: number;
  label: string;
  anoxicOnly?: boolean;
  oxicOnly?: boolean;
}

/**
 * Strictly downhill chemical potential ladder:
 *   P(C1 Vent H2S) = 24 > P(C2 Organic DOM) = 8 > P(C3 Acetate) = 4 > P(C0 Inorganic CO2) = 0
 * Every biological & enzymatic conversion satisfies:
 *   ATP_gain + gutEnergy_gain + P(product) < P(substrate) (strictly dissipative, zero dark loopholes!)
 */
export const CHEM_POTENTIALS: readonly [number, number, number, number] = [0, 24, 8, 4];

export const EXERGONIC_RX: readonly ExergonicReaction[] = [
  { from: 1, to: 2, yield: 11.0, label: "H2S→DOM" },
  { from: 1, to: 3, yield: 13.5, label: "H2S→Ace", anoxicOnly: true },
  { from: 1, to: 0, yield: 16.0, label: "H2S→CO2", anoxicOnly: true },
  { from: 2, to: 3, yield: 2.8, label: "DOM→Ace" },
  { from: 2, to: 0, yield: 5.6, label: "DOM→CO2", oxicOnly: true },
  { from: 3, to: 0, yield: 2.8, label: "Ace→CO2" },
];

export interface MorphoGenome {
  nodes: GeneNode[];
  edges: GeneEdge[];
  baseFreq: number; // 0.08 .. 0.34 rad/tick
  divNodes: number; // target node count before budding/division (3..15)
  sensorGain: number; // -2.0 .. +2.0 steering turn modulation from sensor nodes
  lightGain: number; // -1.5 .. +1.5 phototaxis modulation
  chemKey: number; // 0..15 organism-level chemical tag
  brain?: BrainGenome; // evolvable local neural / CPG controller
  metab?: MetabGenome; // evolvable 4-species cross-feeding enzyme
  symbio?: SymbioGenome; // evolvable compound-species physical docking & E<->M exchange
}

export interface PhysNode {
  id: number;
  geneIdx: number;
  role: CellRole;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  targetRadius: number; // full adult blueprint radius for gradual ontogenetic growth
  maturity: number; // 0.30 .. 1.00 continuous growth progress
  mass: number; // exact integer conserved matter units (>= 1)
  buoy: number;
  phase: number;
  amp: number;
  toughness: number;
  anchored: boolean;
  lastPhotons: number;
  lastBite: number;
  lastFx: number; // recent hydrodynamic/muscle force for Forces X-Ray lens
  lastFy: number;
}

export interface PhysLink {
  a: number;
  b: number;
  restLen: number;
  targetRestLen: number; // full adult rest length for gradual limb unfurling
  stiffness: number;
  active: boolean;
  phase: number;
  amp: number;
  lastStrain: number;
}

export interface SymbioTether {
  aId: number;
  bId: number;
  aNodeIdx: number;
  bNodeIdx: number;
  restLen: number;
  formedTick: number;
  hetero: boolean; // true when the partners' chemKeys differ by 2 bits or more; 0 or 1 is kin
  exchangedE: number;
  exchangedM: number;
  lastExchangeTick: number;
}

export interface PhysAngle {
  center: number;
  a: number;
  b: number;
  restAngle: number;
  stiffness: number;
  active: boolean;
  phase: number;
  bendAmp: number;
}

export interface MorphoOrganism {
  id: number;
  parentId: number;
  founderId: number;
  cohortTag: number; // 0 = normal, +1 / -1 = Morpho-Duel cohorts
  generation: number;
  born: number;
  genome: MorphoGenome;
  /** Strict zero-effect neutral shadow genome for live adaptive-excess measurement (D_live - D_shadow). */
  shadow: MorphoGenome;
  nodes: PhysNode[];
  links: PhysLink[];
  angles: PhysAngle[];
  energy: number;
  maxEnergy: number;
  gut: number; // exact integer conserved matter units stored in gut
  gutEnergy: number;
  meals: number;
  offspring: number;
  phaseClock: number;
  turnSignal: number;
  freqBoost: number;
  /** Co-evolved CPG muscle throttle (0..1.65) & recurrent internal state (-1..+1) */
  throttle: number;
  hState: number;
  /** Active paid bioluminescent signaling intensity (0..1) and recent local threat/prey stimulus */
  sigEmit: number;
  /** Paid enzyme & symbiotic docking activation flags resolved BEFORE sensing/catalysis/contact */
  rxActive: boolean;
  dockActive: boolean;
  lastThreat: number;
  lastPrey: number;
  migrationCooldown: number;
  speedEma: number;
  lastMeal: number;
  lastDiv: number;
  morphClass: "radial" | "bilateral" | "serpentine" | "branching" | "sessile";
  trail: Array<{ x: number; y: number }>;
}

export interface NutrientMote {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  mass: number;
  energy: number;
  kind: "food" | "carcass" | "vent" | "waste";
  age: number;
}

export interface MorphoEvent {
  tick: number;
  kind: "bite" | "split" | "calcify" | "birth" | "vent" | "sting" | "bond" | "xfeed";
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  hue?: number;
}

export interface MorphoHistoryPoint {
  day: number;
  pop: number;
  totalNodes: number;
  meanNodes: number;
  morphEntropy: number;
  meanSpeed: number;
  maxGen: number;
  classCounts: [number, number, number, number, number]; // radial, bilateral, serpentine, branching, sessile
}

export interface MorphoMutatePatch {
  radialize?: boolean;
  addLimb?: CellRole;
  crankMuscles?: boolean;
  randomMutate?: boolean;
  boostSymbio?: boolean;
}

export interface MorphoCladeSummary {
  key: string;
  label: string;
  morphClass: MorphoOrganism["morphClass"];
  count: number;
  maxGen: number;
  meanNodes: number;
  meanSpeed: number;
  rep: MorphoOrganism;
}

export interface MorphoCohortSnapshot {
  label: string;
  day: number;
  tick: number;
  meanNodes: number;
  maxGen: number;
  samples: Array<{ genome: MorphoGenome }>;
}

export interface MorphoDuelResult {
  labelA: string;
  labelB: string;
  shareA: number;
  shareSwap1: number;
  shareSwap2: number;
  massA: number;
  massB: number;
  timeline: Array<{ day: number; shareA: number; popA: number; popB: number }>;
  finalFrame: Array<{ x: number; y: number; r: number; cohort: 1 | -1 }>;
}

export const MORPHO_PRESETS: Record<
  MorphoPreset,
  { label: string; short: string; blurb: string }
> = {
  archipelago: {
    label: "3-Basin Morpho-Archipelago",
    short: "Compound Species · 4-Chem · 3 Biomes",
    blurb:
      "Three linked biomes (Sunlit Pelagic ↔ Calcifying Shallows ↔ Dark Vent Trench) with gradual ontogenetic growth, physical compound-species symbiotic tethers, 4-species cross-feeding chemistry (C0–C3), neural CPG brains, and neutral shadow selection tracking.",
  },
  cambrian: {
    label: "Cambrian Explosion",
    short: "Radiating Proto-Forms",
    blurb:
      "Drifting sunbeams, erupting anoxic vents, and 5 proto-body plans with evolvable neural CPG brains drive perpetual multi-generation radiation across radial, bilateral, serpentine, branching, and sessile niches.",
  },
  abyss_jellies: {
    label: "Abyssal Jellies & Eels",
    short: "Open-Water RFT Swimmers",
    blurb:
      "Deep pelagic column with shifting sunlight oases favoring pulsing radial bells, agile serpentine jaw-hunters, and fast winged gliders propelled purely by Resistive Force Theory.",
  },
  benthic_reef: {
    label: "Benthic Crawlers & Reefs",
    short: "Calcifying Terrain + Vents",
    blurb:
      "Rugged canyons and surging hydrothermal vents reward sticky holdfast crawlers, branching coral trees, and armored reef-builders whose skeletons physically grow the terrain.",
  },
  arms_race: {
    label: "Jaw vs Armor Arms Race",
    short: "Fragmentation & Sting",
    blurb:
      "High-turnover predation arena pitting fang-tipped hunters that physically slice prey apart against armored chemical-stinging crawlers and evasive swimmers.",
  },
  primordial: {
    label: "Zero-Template Soup",
    short: "Identical 2-Node Ancestors",
    blurb:
      "Starts with 100% identical minimal 2-node proto-cells — watch jaws, armor, radial bells, and crawling stars emerge completely from scratch.",
  },
};

function wrapAngle(a: number): number {
  while (a > PI) a -= 2 * PI;
  while (a < -PI) a += 2 * PI;
  return a;
}

export function defaultBrain(seedSalt = 0, neutral = false): BrainGenome {
  if (neutral) {
    return {
      wTurn: [0.25, 0.25, 0, 0, 0, 0],
      wThrottle: [0.1, 0.1, 0, 0, 0.15, 0],
      throttleBias: 0.35,
      hDecay: 0.35,
      wHPrey: 0,
      wHJaw: 0,
      sigAmp: 0,
      sigHue: 0,
      sigTrigger: 0,
    };
  }
  const u = (s: number) => ((key(seedSalt, 0, 7700 + s) & 1023) / 1024 - 0.5) * 1.4;
  return {
    wTurn: [u(1), u(2), u(3), u(4), u(5), u(6) * 0.5],
    wThrottle: [u(7) * 0.6, u(8) * 0.6, u(9) * 0.8, u(10) * 0.8, u(11) * 0.7, u(12) * 0.5],
    throttleBias: clip(0.25 + u(13) * 0.45, -0.8, 1.0),
    hDecay: clip(0.3 + u(14) * 0.35, -0.8, 0.8),
    wHPrey: clip(u(15) * 0.6, -1.5, 1.5),
    wHJaw: clip(u(16) * 0.6, -1.5, 1.5),
    sigAmp: key(seedSalt, 0, 7720) & 3,
    sigHue: key(seedSalt, 0, 7721) & 7,
    sigTrigger: clip(u(17), -1.5, 1.5),
  };
}

export function cloneBrain(b?: BrainGenome): BrainGenome {
  if (!b) return defaultBrain(0, true);
  return {
    wTurn: [...b.wTurn] as BrainGenome["wTurn"],
    wThrottle: [...b.wThrottle] as BrainGenome["wThrottle"],
    throttleBias: b.throttleBias,
    hDecay: b.hDecay,
    wHPrey: b.wHPrey,
    wHJaw: b.wHJaw,
    sigAmp: b.sigAmp,
    sigHue: b.sigHue,
    sigTrigger: b.sigTrigger,
  };
}

export function defaultMetab(seedSalt = 0, neutral = false): MetabGenome {
  if (neutral) return { rxIdx: 3, rxRate: 0 };
  const r = key(seedSalt, 0, 8811);
  return {
    rxIdx: r % EXERGONIC_RX.length,
    rxRate: (r >>> 4) & 3, // 0..3 standing variation in cross-feeding enzymes
  };
}

export function cloneMetab(m?: MetabGenome): MetabGenome {
  if (!m) return defaultMetab(0, true);
  return {
    rxIdx: clip(round(m.rxIdx), 0, EXERGONIC_RX.length - 1),
    rxRate: clip(round(m.rxRate), 0, 3),
  };
}

export function defaultSymbio(seedSalt = 0, neutral = false): SymbioGenome {
  if (neutral) return { dockAff: 0, dockMode: 1, shareE: 0, shareM: 0 };
  const r = key(seedSalt, 0, 8837);
  return {
    dockAff: (r & 3), // 0..3 standing variation (both solitary and cooperative founders)
    dockMode: (((r >>> 2) % 3) as 0 | 1 | 2),
    shareE: (r >>> 5) & 3,
    shareM: (r >>> 7) & 3,
  };
}

export function cloneSymbio(s?: SymbioGenome): SymbioGenome {
  if (!s) return defaultSymbio(0, true);
  const mode = round(s.dockMode);
  return {
    dockAff: clip(round(s.dockAff), 0, 3),
    dockMode: (mode === 0 ? 0 : mode === 2 ? 2 : 1) as 0 | 1 | 2,
    shareE: clip(round(s.shareE), 0, 3),
    shareM: clip(round(s.shareM), 0, 3),
  };
}

function popcount4(x: number): number {
  const m = x & 15;
  return (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);
}

function dockModeAccepts(mode: 0 | 1 | 2, hamming: number): boolean {
  if (mode === 0) return hamming <= 1; // kin-preferring colony
  if (mode === 1) return hamming >= 2; // hetero multi-species compound consortium
  return true; // generalist adhesion
}

export function cloneGenome(g: MorphoGenome): MorphoGenome {
  return {
    ...g,
    nodes: g.nodes.map((n) => ({ ...n })),
    edges: g.edges.map((e) => ({ ...e })),
    brain: cloneBrain(g.brain),
    metab: cloneMetab(g.metab),
    symbio: cloneSymbio(g.symbio),
  };
}

/** Projects a MorphoGenome (live or shadow) into a 15-D normalized morphology + behavior + metabolism + symbiosis trait vector for selection tracking. */
function genomeTraitVector(g: MorphoGenome): number[] {
  const b = g.brain ?? defaultBrain(0, true);
  const mt = g.metab ?? defaultMetab(0, true);
  const sy = g.symbio ?? defaultSymbio(0, true);
  const nLen = max(1, g.nodes.length);
  let fPhoto = 0,
    fJaw = 0,
    fArmor = 0,
    fAnchor = 0,
    meanAmp = 0,
    meanBuoy = 0;
  for (const nd of g.nodes) {
    if (nd.role === "photo") fPhoto++;
    else if (nd.role === "jaw") fJaw++;
    else if (nd.role === "armor") fArmor++;
    else if (nd.role === "anchor") fAnchor++;
    meanAmp += nd.amp;
    meanBuoy += nd.buoy;
  }
  let symScore = 0;
  for (const e of g.edges) {
    if (e.symmetry === "bilateral") symScore += 0.5;
    else if (e.symmetry === "radial3" || e.symmetry === "radial4" || e.symmetry === "radial5") symScore += 1.0;
  }
  const eLen = max(1, g.edges.length);
  const wTurnNorm = hypot(b.wTurn[0], b.wTurn[1], b.wTurn[2], b.wTurn[3], b.wTurn[4]) * 0.25;
  return [
    (g.divNodes - 3) / 12,
    fPhoto / nLen,
    fJaw / nLen,
    fArmor / nLen,
    fAnchor / nLen,
    (meanAmp / nLen) / 0.42,
    (meanBuoy / nLen + 1) * 0.5,
    symScore / eLen,
    (g.baseFreq - 0.08) / 0.26,
    (b.throttleBias + 1.2) / 2.4,
    wTurnNorm,
    b.sigAmp / 3,
    mt.rxRate / 3,
    sy.dockAff / 3,
    (sy.shareE + sy.shareM) / 6,
  ];
}

function meanPairwiseDisparity(vecs: number[][]): number {
  const k = vecs.length;
  if (k < 2) return 0;
  let sum = 0,
    pairs = 0;
  for (let i = 0; i < k; i++) {
    const a = vecs[i];
    for (let j = i + 1; j < k; j++) {
      const b = vecs[j];
      let d2 = 0;
      for (let d = 0; d < a.length; d++) {
        const df = a[d] - b[d];
        d2 += df * df;
      }
      sum += Math.sqrt(d2);
      pairs++;
    }
  }
  return pairs > 0 ? sum / pairs : 0;
}

/** True Euclidean distance from the Day-0 founder trait centroid to the current population mean centroid (0 at Day 0!). */
function centroidShiftDistance(vecs: number[][], ref: number[]): number {
  const n = vecs.length;
  if (n === 0 || ref.length === 0) return 0;
  const dim = ref.length;
  let d2 = 0;
  for (let d = 0; d < dim; d++) {
    let meanD = 0;
    for (let i = 0; i < n; i++) meanD += vecs[i][d];
    const df = meanD / n - ref[d];
    d2 += df * df;
  }
  return Math.sqrt(d2);
}

export function classifyMorphology(org: {
  genome: MorphoGenome;
  nodes: PhysNode[];
  links: PhysLink[];
}): MorphoOrganism["morphClass"] {
  const n = org.nodes.length;
  let anchoredCount = 0,
    anchorRoles = 0,
    maxDeg = 0;
  const deg = new Int32Array(n);
  for (const l of org.links) {
    if (l.a < n) deg[l.a]++;
    if (l.b < n) deg[l.b]++;
  }
  for (let i = 0; i < n; i++) {
    if (deg[i] > maxDeg) maxDeg = deg[i];
    if (org.nodes[i].anchored) anchoredCount++;
    if (org.nodes[i].role === "anchor" && org.nodes[i].buoy < -0.15) anchorRoles++;
  }
  const hasRadial =
    maxDeg >= 3 &&
    org.genome.edges.some(
      (e) => e.symmetry === "radial3" || e.symmetry === "radial4" || e.symmetry === "radial5",
    );
  if (anchoredCount > 0 || (anchorRoles >= 2 && maxDeg >= 2)) return "sessile";
  if (hasRadial) return "radial";
  const hasBilateral = org.genome.edges.some((e) => e.symmetry === "bilateral");
  if (hasBilateral && n >= 4) return "bilateral";
  if (maxDeg <= 2 && n >= 3) return "serpentine";
  return "branching";
}

export function roleBaseToughness(role: CellRole): number {
  switch (role) {
    case "armor": return 5.8;
    case "jaw": return 2.1;
    case "anchor": return 1.9;
    case "muscle": return 1.3;
    case "sensor": return 0.9;
    case "photo": return 0.72;
  }
}

export function roleUpkeep(role: CellRole): number {
  switch (role) {
    case "jaw": return 0.019;
    case "muscle": return 0.012;
    case "sensor": return 0.011;
    case "armor": return 0.010;
    case "photo": return 0.012;
    case "anchor": return 0.009;
  }
}

/** Deterministically grows a physical multi-node spring-muscle phenotype from a recursive MorphoGenome! */
export function developPhenotype(
  genome: MorphoGenome,
  cx: number,
  cy: number,
  baseAngle: number,
  budgetMass: number,
  nextNodeId: () => number,
  initialMaturity = 1.0,
): { nodes: PhysNode[]; links: PhysLink[]; angles: PhysAngle[] } {
  const nodes: PhysNode[] = [];
  const links: PhysLink[] = [];
  const angles: PhysAngle[] = [];
  if (genome.nodes.length === 0 || budgetMass < 1) return { nodes, links, angles };

  const mat = clip(initialMaturity, 0.30, 1.0);
  const rootMat = mat < 1.0 ? min(1.0, mat + 0.22) : 1.0;
  const maxNodes = min(MAX_NODES_PER_BODY, max(1, floor(budgetMass)));
  const rootG = genome.nodes[0];
  const rootTargetR = round(10.5 * clip(rootG.size, 0.65, 1.65));
  const rootR = max(3.5, rootTargetR * rootMat);
  nodes.push({
    id: nextNodeId(),
    geneIdx: 0,
    role: rootG.role,
    x: cx,
    y: cy,
    vx: 0,
    vy: 0,
    radius: rootR,
    targetRadius: rootTargetR,
    maturity: rootMat,
    mass: 1,
    buoy: rootG.buoy,
    phase: rootG.phase,
    amp: rootG.amp,
    toughness: roleBaseToughness(rootG.role),
    anchored: false,
    lastPhotons: 0,
    lastBite: -100,
    lastFx: 0,
    lastFy: 0,
  });

  interface QueueItem {
    nodeIdx: number;
    geneIdx: number;
    heading: number;
    scale: number;
    depth: number;
    mirror: number;
  }
  const queue: QueueItem[] = [{ nodeIdx: 0, geneIdx: 0, heading: baseAngle, scale: 1.0, depth: 0, mirror: 1 }];
  const childrenOf: number[][] = [[]];

  let qHead = 0;
  while (qHead < queue.length && nodes.length < maxNodes) {
    const cur = queue[qHead++];
    if (cur.depth >= 4) continue;

    for (const edge of genome.edges) {
      if (edge.from !== cur.geneIdx || edge.to < 0 || edge.to >= genome.nodes.length) continue;
      if (nodes.length >= maxNodes) break;

      const branches: Array<{ ang: number; mir: number }> = [];
      if (edge.symmetry === "single") {
        branches.push({ ang: cur.heading + edge.angle * cur.mirror, mir: cur.mirror });
      } else if (edge.symmetry === "bilateral") {
        branches.push({ ang: cur.heading + edge.angle, mir: 1 });
        branches.push({ ang: cur.heading - edge.angle, mir: -1 });
      } else {
        const k = edge.symmetry === "radial3" ? 3 : edge.symmetry === "radial4" ? 4 : 5;
        for (let m = 0; m < k; m++) {
          branches.push({ ang: cur.heading + edge.angle + (m * 2 * PI) / k, mir: 1 });
        }
      }

      const targetG = genome.nodes[edge.to];
      for (const br of branches) {
        let prevIdx = cur.nodeIdx;
        let prevHeading = br.ang;
        let curScale = cur.scale;

        const reps = clip(round(edge.repeat), 1, 4);
        for (let r = 0; r < reps && nodes.length < maxNodes; r++) {
          curScale = clip(curScale * edge.taper, 0.55, 1.45);
          const pNode = nodes[prevIdx];
          const childTargetR = max(6, round(10.0 * clip(targetG.size * curScale, 0.55, 1.6)));
          const childR = max(3.5, childTargetR * mat);
          const targetRestLen = max(
            pNode.targetRadius + childTargetR + 3,
            (pNode.targetRadius + childTargetR) * clip(edge.dist, 1.05, 2.2),
          );
          const minMat = min(pNode.maturity, mat);
          const restLen = max(pNode.radius + childR + 1.5, targetRestLen * (0.42 + 0.58 * minMat));
          const stepAng = r === 0 ? prevHeading : prevHeading + edge.angleStep * br.mir;
          const nx = clip(pNode.x + cos(stepAng) * restLen, 24, MW - 24);
          const ny = clip(pNode.y + sin(stepAng) * restLen, 24, MH - 40);

          const cIdx = nodes.length;
          nodes.push({
            id: nextNodeId(),
            geneIdx: edge.to,
            role: targetG.role,
            x: nx,
            y: ny,
            vx: 0,
            vy: 0,
            radius: childR,
            targetRadius: childTargetR,
            maturity: mat,
            mass: 1,
            buoy: targetG.buoy,
            phase: targetG.phase + r * 0.75,
            amp: targetG.amp,
            toughness: roleBaseToughness(targetG.role),
            anchored: false,
            lastPhotons: 0,
            lastBite: -100,
            lastFx: 0,
            lastFy: 0,
          });
          childrenOf.push([]);
          childrenOf[prevIdx].push(cIdx);

          const isAct = edge.active || targetG.role === "muscle" || pNode.role === "muscle";
          const rawAmp = max(targetG.amp, pNode.amp);
          links.push({
            a: prevIdx,
            b: cIdx,
            restLen,
            targetRestLen,
            stiffness: clip(edge.stiffness, 0.18, 0.85),
            active: isAct && rawAmp > 0,
            phase: targetG.phase + r * 0.8,
            amp: isAct ? rawAmp : 0,
            lastStrain: 0,
          });

          if (prevIdx > 0) {
            const parentLink = links.find((l) => l.b === prevIdx);
            if (parentLink) {
              const grandIdx = parentLink.a;
              const angA = atan2(nodes[grandIdx].y - pNode.y, nodes[grandIdx].x - pNode.x);
              const angB = atan2(ny - pNode.y, nx - pNode.x);
              angles.push({
                center: prevIdx,
                a: grandIdx,
                b: cIdx,
                restAngle: wrapAngle(angB - angA),
                stiffness: isAct ? 0.14 : 0.10,
                active: isAct && rawAmp > 0,
                phase: targetG.phase + r * 0.85,
                bendAmp: isAct && rawAmp > 0 ? clip(rawAmp * 1.35, 0, 0.58) : 0,
              });
            }
          }

          prevIdx = cIdx;
          prevHeading = stepAng;
          if (r === reps - 1 && edge.to !== cur.geneIdx) {
            queue.push({
              nodeIdx: cIdx,
              geneIdx: edge.to,
              heading: stepAng,
              scale: curScale,
              depth: cur.depth + 1,
              mirror: br.mir,
            });
          }
        }
      }
    }
  }

  // Sibling angular springs around branching hubs (keeps radial medusae & bilateral fins crisp!)
  for (let hub = 0; hub < childrenOf.length; hub++) {
    const ch = childrenOf[hub];
    if (ch.length < 2) continue;
    for (let k = 0; k < ch.length; k++) {
      const a = ch[k];
      const b = ch[(k + 1) % ch.length];
      if (a === b) continue;
      const p = nodes[hub];
      const angA = atan2(nodes[a].y - p.y, nodes[a].x - p.x);
      const angB = atan2(nodes[b].y - p.y, nodes[b].x - p.x);
      const isRadialHub = ch.length >= 3;
      const anyMus =
        nodes[hub].role === "muscle" || nodes[a].role === "muscle" || nodes[b].role === "muscle";
      const hubAmp = max(nodes[hub].amp, nodes[a].amp, nodes[b].amp);
      angles.push({
        center: hub,
        a,
        b,
        restAngle: wrapAngle(angB - angA),
        stiffness: isRadialHub ? 0.16 : 0.13,
        active: anyMus && hubAmp > 0,
        phase: nodes[hub].phase + (isRadialHub ? 0 : k * 0.5),
        bendAmp: anyMus && hubAmp > 0 ? clip(hubAmp * (isRadialHub ? 0.95 : 1.15), 0, 0.48) : 0,
      });
    }
  }

  let extra = floor(budgetMass) - nodes.length;
  let cursor = 0;
  while (extra > 0) {
    nodes[cursor % nodes.length].mass++;
    extra--;
    cursor++;
  }

  return { nodes, links, angles };
}

function makeArchetypeGenome(kind: number, rSeed: number): MorphoGenome {
  const r = (salt: number) => (key(rSeed, 0, salt) & 1023) / 1024;
  const ck = key(rSeed, 0, 991) & 15;
  if (kind === 0) {
    return {
      nodes: [
        { role: "photo", size: 1.0, phase: 0, amp: 0.18, buoy: 0.15, chemKey: ck },
        { role: "muscle", size: 0.9, phase: 1.2, amp: 0.30, buoy: 0.0, chemKey: ck },
      ],
      edges: [
        { from: 0, to: 1, angle: PI, dist: 1.35, symmetry: "single", repeat: 1, angleStep: 0.05, taper: 0.92, stiffness: 0.45, active: true },
      ],
      baseFreq: 0.18,
      divNodes: 3,
      sensorGain: 0.8,
      lightGain: 0.5,
      chemKey: ck,
      brain: defaultBrain(rSeed, true),
      metab: defaultMetab(rSeed, true),
      symbio: defaultSymbio(rSeed, true),
    };
  }
  if (kind === 1) {
    const sym: SymmetryKind = r(1) < 0.5 ? "radial4" : "radial5";
    return {
      nodes: [
        { role: "muscle", size: 1.2, phase: 0, amp: 0.34, buoy: 0.24, chemKey: ck },
        { role: "photo", size: 0.92, phase: 0.5, amp: 0.30, buoy: 0.20, chemKey: ck },
        { role: "sensor", size: 0.72, phase: 2.0, amp: 0.22, buoy: -0.05, chemKey: ck },
      ],
      edges: [
        { from: 0, to: 1, angle: 0.3, dist: 1.28, symmetry: sym, repeat: 1, angleStep: 0.1, taper: 0.92, stiffness: 0.44, active: true },
        { from: 1, to: 2, angle: 0.2, dist: 1.32, symmetry: "single", repeat: 2, angleStep: 0.16, taper: 0.84, stiffness: 0.28, active: true },
      ],
      baseFreq: 0.15 + r(2) * 0.08,
      divNodes: 9,
      sensorGain: 0.9,
      lightGain: 0.7,
      chemKey: ck,
      brain: defaultBrain(rSeed + 11),
      metab: defaultMetab(rSeed + 11),
      symbio: defaultSymbio(rSeed + 11),
    };
  }
  if (kind === 2) {
    // Fast Serpentine Fang-Eel Predator (pure RFT wave propulsion + evolvable prey-seeking neural CPG!)
    return {
      nodes: [
        { role: "sensor", size: 0.95, phase: 0, amp: 0.24, buoy: 0.04, chemKey: ck },
        { role: "jaw", size: 1.0, phase: 0.3, amp: 0.20, buoy: 0.02, chemKey: ck },
        { role: "muscle", size: 0.95, phase: 0.85, amp: 0.38, buoy: 0.02, chemKey: ck },
      ],
      edges: [
        { from: 0, to: 1, angle: 0, dist: 1.15, symmetry: "single", repeat: 1, angleStep: 0, taper: 0.95, stiffness: 0.65, active: false },
        { from: 0, to: 2, angle: PI, dist: 1.26, symmetry: "single", repeat: 4, angleStep: 0.05, taper: 0.88, stiffness: 0.50, active: true },
      ],
      baseFreq: 0.22 + r(3) * 0.08,
      divNodes: 7,
      sensorGain: 1.6,
      lightGain: 0.1,
      chemKey: ck,
      brain: defaultBrain(rSeed + 23),
      metab: defaultMetab(rSeed + 23),
      symbio: defaultSymbio(rSeed + 23),
    };
  }
  if (kind === 3) {
    // Bilateral Winged Manta / Glider (flapping lateral photo-fins!)
    return {
      nodes: [
        { role: "sensor", size: 0.95, phase: 0, amp: 0.18, buoy: 0.10, chemKey: ck },
        { role: "muscle", size: 1.02, phase: 0.2, amp: 0.34, buoy: 0.08, chemKey: ck },
        { role: "photo", size: 1.08, phase: 1.1, amp: 0.28, buoy: 0.18, chemKey: ck },
      ],
      edges: [
        { from: 0, to: 1, angle: PI, dist: 1.25, symmetry: "single", repeat: 2, angleStep: 0, taper: 0.92, stiffness: 0.52, active: true },
        { from: 1, to: 2, angle: 1.45, dist: 1.32, symmetry: "bilateral", repeat: 2, angleStep: 0.16, taper: 0.86, stiffness: 0.40, active: true },
      ],
      baseFreq: 0.18 + r(4) * 0.07,
      divNodes: 8,
      sensorGain: 1.1,
      lightGain: 0.9,
      chemKey: ck,
      brain: defaultBrain(rSeed + 37),
      metab: defaultMetab(rSeed + 37),
      symbio: defaultSymbio(rSeed + 37),
    };
  }
  if (kind === 4) {
    // Armored Benthic Vent-Crawler Star
    return {
      nodes: [
        { role: "armor", size: 1.15, phase: 0, amp: 0.22, buoy: -0.52, chemKey: ck },
        { role: "anchor", size: 0.88, phase: 0.9, amp: 0.34, buoy: -0.62, chemKey: ck },
        { role: "jaw", size: 0.88, phase: 1.6, amp: 0.22, buoy: -0.30, chemKey: ck },
      ],
      edges: [
        { from: 0, to: 1, angle: 0.5, dist: 1.28, symmetry: "radial3", repeat: 2, angleStep: 0.20, taper: 0.88, stiffness: 0.58, active: true },
        { from: 0, to: 2, angle: -PI * 0.5, dist: 1.18, symmetry: "single", repeat: 1, angleStep: 0, taper: 0.95, stiffness: 0.65, active: false },
      ],
      baseFreq: 0.14 + r(5) * 0.06,
      divNodes: 8,
      sensorGain: 0.8,
      lightGain: -0.6,
      chemKey: ck,
      brain: defaultBrain(rSeed + 53),
      metab: defaultMetab(rSeed + 53),
      symbio: defaultSymbio(rSeed + 53),
    };
  }
  // kind === 5: Branching Sessile Coral / Vent Hydra
  return {
    nodes: [
      { role: "anchor", size: 1.12, phase: 0, amp: 0.14, buoy: -0.72, chemKey: ck },
      { role: "armor", size: 0.92, phase: 0.5, amp: 0.16, buoy: -0.22, chemKey: ck },
      { role: "photo", size: 1.10, phase: 1.2, amp: 0.24, buoy: 0.32, chemKey: ck },
    ],
    edges: [
      { from: 0, to: 1, angle: -PI * 0.5, dist: 1.28, symmetry: "single", repeat: 2, angleStep: 0.08, taper: 0.9, stiffness: 0.70, active: false },
      { from: 1, to: 2, angle: 0.65, dist: 1.28, symmetry: "bilateral", repeat: 2, angleStep: -0.14, taper: 0.9, stiffness: 0.38, active: true },
    ],
    baseFreq: 0.12,
    divNodes: 9,
    sensorGain: 0.4,
    lightGain: 0.9,
    chemKey: ck,
    brain: defaultBrain(rSeed + 71),
    metab: defaultMetab(rSeed + 71),
    symbio: defaultSymbio(rSeed + 71),
  };
}

export function mutateGenome(g: MorphoGenome, seed: number, tick: number, salt: number, strong = false): MorphoGenome {
  const out = cloneGenome(g);
  const passes = strong ? 3 : 1;
  for (let p = 0; p < passes; p++) {
    const r1 = key(seed, tick + p * 31, salt * 13 + 1);
    const r2 = key(seed, tick + p * 47, salt * 17 + 2);
    const r3 = key(seed, tick + p * 61, salt * 23 + 3);
    const u = (x: number) => (x & 1023) / 1024;

    out.baseFreq = clip(out.baseFreq + (u(r1) - 0.5) * 0.06, 0.08, 0.34);
    out.sensorGain = clip(out.sensorGain + (u(r1 >>> 10) - 0.5) * 0.55, -2.0, 2.0);
    out.lightGain = clip(out.lightGain + (u(r1 >>> 20) - 0.5) * 0.45, -1.5, 1.5);
    if ((r2 & 3) === 0) out.divNodes = clip(out.divNodes + (((r2 >>> 2) & 1) === 0 ? 1 : -1), 3, 15);
    if ((r2 & 3) === 0) out.chemKey ^= 1 << ((r2 >>> 4) & 3);

    // Mutate evolvable neural CPG & costly signaling weights alongside morphology!
    const br = out.brain ?? (out.brain = defaultBrain(seed + salt, true));
    const rb1 = key(seed, tick + p * 53, salt * 29 + 7);
    const rb2 = key(seed, tick + p * 71, salt * 31 + 11);
    const wi1 = rb1 % 6;
    const wi2 = (rb1 >>> 4) % 6;
    br.wTurn[wi1] = clip(br.wTurn[wi1] + (u(rb1 >>> 8) - 0.5) * 0.9, -2.5, 2.5);
    br.wThrottle[wi2] = clip(br.wThrottle[wi2] + (u(rb1 >>> 18) - 0.5) * 0.85, -2.2, 2.2);
    br.throttleBias = clip(br.throttleBias + (u(rb2) - 0.5) * 0.36, -1.2, 1.2);
    br.hDecay = clip(br.hDecay + (u(rb2 >>> 10) - 0.5) * 0.25, -0.85, 0.85);
    if ((rb2 & 3) === 0) br.wHPrey = clip(br.wHPrey + (u(rb2 >>> 20) - 0.5) * 0.7, -2.0, 2.0);
    if (((rb2 >>> 2) & 3) === 0) br.wHJaw = clip(br.wHJaw + (u(rb1 >>> 22) - 0.5) * 0.7, -2.0, 2.0);
    if (((rb2 >>> 4) & 3) === 0) br.sigAmp = clip(br.sigAmp + (((rb2 >>> 6) & 1) === 0 ? 1 : -1), 0, 3);
    if (((rb2 >>> 7) & 3) === 0) br.sigHue = (br.sigHue + (((rb2 >>> 9) & 1) === 0 ? 1 : 7)) & 7;
    br.sigTrigger = clip(br.sigTrigger + (u(rb1 >>> 14) - 0.5) * 0.45, -1.5, 1.5);

    // Mutate 4-species cross-feeding enzyme & compound-species symbiosis genes!
    const mt = out.metab ?? (out.metab = defaultMetab(seed + salt, true));
    const sy = out.symbio ?? (out.symbio = defaultSymbio(seed + salt, true));
    const rm = key(seed, tick + p * 83, salt * 41 + 19);
    if ((rm & 3) === 0) mt.rxRate = clip(mt.rxRate + (((rm >>> 2) & 1) === 0 ? 1 : -1), 0, 3);
    if (((rm >>> 3) & 3) === 0) mt.rxIdx = (rm >>> 5) % EXERGONIC_RX.length;
    if (((rm >>> 9) & 3) === 0) sy.dockAff = clip(sy.dockAff + (((rm >>> 11) & 1) === 0 ? 1 : -1), 0, 3);
    if (((rm >>> 12) & 7) === 0) sy.dockMode = (((rm >>> 15) % 3) as 0 | 1 | 2);
    if (((rm >>> 18) & 3) === 0) sy.shareE = clip(sy.shareE + (((rm >>> 20) & 1) === 0 ? 1 : -1), 0, 3);
    if (((rm >>> 21) & 3) === 0) sy.shareM = clip(sy.shareM + (((rm >>> 23) & 1) === 0 ? 1 : -1), 0, 3);

    if (out.nodes.length > 0) {
      const ni = (r2 >>> 8) % out.nodes.length;
      const nd = out.nodes[ni];
      nd.size = clip(nd.size + (u(r2 >>> 12) - 0.5) * 0.28, 0.65, 1.65);
      nd.phase = wrapAngle(nd.phase + (u(r2 >>> 22) - 0.5) * 1.2);
      nd.amp = clip(nd.amp + (u(r3) - 0.5) * 0.16, 0, 0.42);
      nd.buoy = clip(nd.buoy + (u(r3 >>> 10) - 0.5) * 0.34, -1, 1);
      if (((r3 >>> 20) & 3) === 0) {
        nd.role = CELL_ROLES[(r3 >>> 23) % CELL_ROLES.length];
      }
    }

    const pickBalancedSym = (bits: number): SymmetryKind => {
      const m = bits & 7;
      if (m <= 2) return "single";
      if (m <= 4) return "bilateral";
      if (m === 5) return "radial3";
      if (m === 6) return "radial4";
      return "radial5";
    };

    const structRoll = r3 & 15;
    if (structRoll < 3 && out.nodes.length < 7) {
      const newIdx = out.nodes.length;
      const parentIdx = (r1 >>> 6) % newIdx;
      const newRole = CELL_ROLES[(r1 >>> 14) % CELL_ROLES.length];
      out.nodes.push({
        role: newRole,
        size: 0.75 + u(r2) * 0.65,
        phase: u(r2 >>> 10) * 2 * PI,
        amp: newRole === "muscle" ? 0.34 : 0.20,
        buoy: newRole === "anchor" ? -0.5 : newRole === "photo" ? 0.2 : 0,
        chemKey: out.chemKey,
      });
      out.edges.push({
        from: parentIdx,
        to: newIdx,
        angle: (u(r3) - 0.5) * 2 * PI,
        dist: 1.15 + u(r3 >>> 10) * 0.72,
        symmetry: pickBalancedSym(r3 >>> 20),
        repeat: 1 + ((r3 >>> 24) % 3),
        angleStep: (u(r1 >>> 16) - 0.5) * 0.6,
        taper: 0.78 + u(r2 >>> 16) * 0.24,
        stiffness: 0.28 + u(r1 >>> 22) * 0.5,
        active: newRole === "muscle" || (r1 & 1) === 0,
      });
    } else if (structRoll === 3 && out.edges.length > 1) {
      const ei = (r2 >>> 5) % out.edges.length;
      out.edges.splice(ei, 1);
    } else if (out.edges.length > 0) {
      const ei = (r2 >>> 5) % out.edges.length;
      const e = out.edges[ei];
      if ((r1 & 3) === 0) e.symmetry = pickBalancedSym(r1 >>> 2);
      if (((r1 >>> 6) & 3) === 0) e.repeat = clip(e.repeat + (((r1 >>> 8) & 1) === 0 ? 1 : -1), 1, 4);
      e.angle = wrapAngle(e.angle + (u(r2 >>> 10) - 0.5) * 0.9);
      e.angleStep = clip(e.angleStep + (u(r2 >>> 20) - 0.5) * 0.28, -0.55, 0.55);
      e.stiffness = clip(e.stiffness + (u(r3 >>> 12) - 0.5) * 0.2, 0.2, 0.85);
      if (((r3 >>> 24) & 7) === 0) e.active = !e.active;
    }
  }
  return out;
}

export interface IdAllocator {
  nextSerial: () => number;
  nextNode: () => number;
}

export interface BiomeConfig {
  id: BiomeId;
  label: string;
  sunScale: number;
  ventFracs: number[];
  anoxicBase: number;
  sedBase: number;
  o2Floor: number;
  bedStyle: "default" | "pelagic" | "reef" | "trench";
  maxBodies?: number;
}

export const ARCHIPELAGO_BIOMES: readonly BiomeConfig[] = [
  {
    id: "pelagic",
    label: "Sunlit Pelagic Gyre",
    sunScale: 1.35,
    ventFracs: [0.50],
    anoxicBase: 1,
    sedBase: 20,
    o2Floor: 0.20,
    bedStyle: "pelagic",
    maxBodies: 145,
  },
  {
    id: "shallows",
    label: "Calcifying Reef Shallows",
    sunScale: 0.98,
    ventFracs: [0.28, 0.72],
    anoxicBase: 2,
    sedBase: 28,
    o2Floor: 0.14,
    bedStyle: "reef",
    maxBodies: 145,
  },
  {
    id: "trench",
    label: "Dark Anoxic Vent Trench",
    sunScale: 0.06,
    ventFracs: [0.16, 0.39, 0.61, 0.84],
    anoxicBase: 5,
    sedBase: 38,
    o2Floor: 0.05,
    bedStyle: "trench",
    maxBodies: 145,
  },
];

export interface MorphoLabOptions {
  preset?: MorphoPreset;
  biome?: BiomeConfig;
  apertureEnabled?: boolean;
  idAlloc?: IdAllocator;
  noMutation?: boolean;
  /** Optional shared founder genome pool so multi-basin runs start from 100% genetically identical founders. */
  sharedFounders?: MorphoGenome[];
  customOrganisms?: Array<{ x: number; y: number; mass: number; genome: MorphoGenome; cohortTag?: number }>;
}

export function morpholab(seed: number, options: MorphoLabOptions = {}) {
  const preset: MorphoPreset = options.preset ?? "cambrian";
  const biome: BiomeConfig = options.biome ?? {
    id: "default",
    label: MORPHO_PRESETS[preset].label,
    sunScale: 1.0,
    ventFracs: [0.20, 0.50, 0.80],
    anoxicBase: 2,
    sedBase: preset === "benthic_reef" ? 28 : 24,
    o2Floor: 0.12,
    bedStyle: preset === "benthic_reef" ? "reef" : preset === "abyss_jellies" ? "pelagic" : "default",
    maxBodies: MAX_BODIES,
  };
  const basinMaxBodies = biome.maxBodies ?? MAX_BODIES;
  const apertureEnabled = Boolean(options.apertureEnabled);

  const dissolvedC0 = new Int32Array(GN);
  const dissolvedNext = new Int32Array(GN);
  const anoxicC = new Int32Array(GN);
  const anoxicNext = new Int32Array(GN);
  const chemC2 = new Int32Array(GN);
  const chemC2Next = new Int32Array(GN);
  const chemC3 = new Int32Array(GN);
  const chemC3Next = new Int32Array(GN);
  // Exact unit-level observational cross-feeding provenance queues (length === chemC2[i]/chemC3[i]; NEVER read by physics or sensors!)
  const chemProdC2: number[][] = Array.from({ length: GN }, () => []);
  const chemProdC2Next: number[][] = Array.from({ length: GN }, () => []);
  const chemProdC3: number[][] = Array.from({ length: GN }, () => []);
  const chemProdC3Next: number[][] = Array.from({ length: GN }, () => []);
  const oxygen = new Float32Array(GN);
  const shade = new Float32Array(GN);
  const sediment = new Int32Array(GX);
  const calcifiedRock = new Int32Array(GX);
  const baseBed = new Float32Array(GX);
  const ventCols: number[] = [];

  const chemPools: readonly [Int32Array, Int32Array, Int32Array, Int32Array] = [
    dissolvedC0,
    anoxicC,
    chemC2,
    chemC3,
  ];

  for (let gx = 0; gx < GX; gx++) {
    const f = gx / (GX - 1);
    const rugged =
      biome.bedStyle === "reef"
        ? 110 + 95 * sin(f * PI * 5.2 + seed) + 52 * cos(f * PI * 11.4) + 34 * sin(f * PI * 21)
        : biome.bedStyle === "pelagic"
          ? 52 + 28 * sin(f * PI * 3.5 + seed)
          : biome.bedStyle === "trench"
            ? 90 + 75 * sin(f * PI * 6.0 + seed) + 42 * cos(f * PI * 13.0)
            : 78 + 56 * sin(f * PI * 4.4 + seed) + 32 * cos(f * PI * 9.5);
    baseBed[gx] = clip(round(rugged), 38, 290);
    sediment[gx] = biome.sedBase;
    calcifiedRock[gx] = 0;
  }

  for (const frac of biome.ventFracs) {
    ventCols.push(clip(round(frac * (GX - 1)), 2, GX - 3));
  }

  for (let gy = 0; gy < GY; gy++) {
    for (let gx = 0; gx < GX; gx++) {
      const idx = gx + GX * gy;
      const depthFrac = gy / (GY - 1);
      dissolvedC0[idx] = depthFrac < 0.7 ? 2 : 1;
      anoxicC[idx] = depthFrac > 0.62 ? biome.anoxicBase : 0;
      oxygen[idx] = clip(1.0 - depthFrac * (1.0 - biome.o2Floor), biome.o2Floor, 1.0);
    }
  }

  let t = 0;
  let localSerial = 0;
  let localNodeSerial = 0;
  const nextSerial = options.idAlloc ? options.idAlloc.nextSerial : () => ++localSerial;
  const nextNode = options.idAlloc ? options.idAlloc.nextNode : () => ++localNodeSerial;
  let births = 0;
  let deaths = 0;
  let totalBites = 0;
  let totalSplits = 0;
  let totalStings = 0;
  let totalCalcifications = 0;
  let totalTethersFormed = 0;
  let totalSymbioE = 0;
  let totalSymbioM = 0;
  let totalEnzymeRx = 0;
  let totalCrossFeeds = 0;
  let maxGeneration = 0;
  let lastResidual = 0;
  let mutationMult = options.noMutation ? 0 : 1;
  let sunMult = 1.0;

  const organisms: MorphoOrganism[] = [];
  const tethers: SymbioTether[] = [];
  const motes: NutrientMote[] = [];
  const recentEvents: MorphoEvent[] = [];
  const history: MorphoHistoryPoint[] = [];

  function removeTethersForOrg(orgId: number) {
    for (let i = tethers.length - 1; i >= 0; i--) {
      if (tethers[i].aId === orgId || tethers[i].bId === orgId) {
        tethers.splice(i, 1);
      }
    }
  }

  function onNodeSplicedFromOrg(
    orgId: number,
    vIdx: number,
    cache?: { pairs: Set<string>; deg: Map<number, number> },
  ) {
    for (let i = tethers.length - 1; i >= 0; i--) {
      const th = tethers[i];
      let drop = false;
      if (th.aId === orgId) {
        if (th.aNodeIdx === vIdx) drop = true;
        else if (th.aNodeIdx > vIdx) th.aNodeIdx--;
      }
      if (!drop && th.bId === orgId) {
        if (th.bNodeIdx === vIdx) drop = true;
        else if (th.bNodeIdx > vIdx) th.bNodeIdx--;
      }
      if (drop) {
        tethers.splice(i, 1);
        if (cache) {
          const pk = th.aId < th.bId ? `${th.aId}:${th.bId}` : `${th.bId}:${th.aId}`;
          cache.pairs.delete(pk);
          cache.deg.set(th.aId, max(0, (cache.deg.get(th.aId) ?? 0) - 1));
          cache.deg.set(th.bId, max(0, (cache.deg.get(th.bId) ?? 0) - 1));
        }
      }
    }
  }

  function pruneInvalidTethers() {
    if (tethers.length === 0) return;
    const byId = new Map<number, MorphoOrganism>();
    for (const o of organisms) byId.set(o.id, o);
    const seenPairs = new Set<string>();
    const deg = new Map<number, number>();
    let write = 0;
    for (let i = 0; i < tethers.length; i++) {
      const th = tethers[i];
      if (
        !Number.isSafeInteger(th.aId) ||
        !Number.isSafeInteger(th.bId) ||
        !Number.isSafeInteger(th.aNodeIdx) ||
        !Number.isSafeInteger(th.bNodeIdx) ||
        th.aId === th.bId ||
        !Number.isFinite(th.restLen) ||
        th.restLen <= 0
      ) {
        continue;
      }
      const a = byId.get(th.aId);
      const b = byId.get(th.bId);
      if (!a || !b) continue;
      if (th.aNodeIdx < 0 || th.aNodeIdx >= a.nodes.length || th.bNodeIdx < 0 || th.bNodeIdx >= b.nodes.length) {
        continue;
      }
      const pk = th.aId < th.bId ? `${th.aId}:${th.bId}` : `${th.bId}:${th.aId}`;
      if (seenPairs.has(pk)) continue;
      const da = deg.get(th.aId) ?? 0;
      const db = deg.get(th.bId) ?? 0;
      if (da >= 2 || db >= 2) continue;
      seenPairs.add(pk);
      deg.set(th.aId, da + 1);
      deg.set(th.bId, db + 1);
      tethers[write++] = th;
    }
    tethers.length = write;
  }

  /** Atomic conserved unit-level chemical helpers (keep chemC2/chemC3 and provenance queues strictly in lockstep!). */
  function addChemUnit(species: 0 | 1 | 2 | 3, ci: number, producerId = 0) {
    chemPools[species][ci]++;
    if (species === 2) chemProdC2[ci].push(producerId);
    else if (species === 3) chemProdC3[ci].push(producerId);
  }

  function takeChemUnit(species: 0 | 1 | 2 | 3, ci: number): number | null {
    if (chemPools[species][ci] <= 0) return null;
    chemPools[species][ci]--;
    if (species === 2) return chemProdC2[ci].pop() ?? 0;
    if (species === 3) return chemProdC3[ci].pop() ?? 0;
    return 0;
  }

  /** Conservedly converts up to `count` units from dissolvedC0 into a target species at cell `ci` (for controlled assays/tests). */
  function seedChemFromC0(species: 1 | 2 | 3, ci: number, count: number, producerId = 0): number {
    let moved = 0;
    for (let i = 0; i < GN && moved < count; i++) {
      const take = min(count - moved, dissolvedC0[i]);
      dissolvedC0[i] -= take;
      for (let k = 0; k < take; k++) addChemUnit(species, ci, producerId);
      moved += take;
    }
    return moved;
  }

  /** Drifting horizontal sunlit bloom zone (breaks static surface camping!). */
  function sunFocusX(): number {
    return MW * (0.5 + 0.34 * sin(t * 0.0024 + seed * 0.1));
  }

  /** Which hydrothermal vent is currently surging (rotates every ~750 ticks!). */
  function activeVentIndex(): number {
    return ventCols.length > 0 ? floor(t / 750) % ventCols.length : -1;
  }

  /** Local irradiance strictly at (x, y) — zero global oracle, includes drifting sunbeam + vertical Beer-Lambert shading! */
  function localIrradiance(x: number, y: number): number {
    const dayPhase = 0.62 + 0.38 * sin((t * 2 * PI) / 480);
    const sx = sunFocusX();
    const dx = (x - sx) / (MW * 0.36);
    const beam = 0.42 + 0.95 * exp(-dx * dx * 1.15);
    const depthFrac = clip(y / MH, 0, 1);
    const ci = cellIdx(x, y);
    return max(0.01 * biome.sunScale, dayPhase * sunMult * biome.sunScale * beam * exp(-depthFrac * 2.25 - shade[ci] * 0.65));
  }

  function bedYAtX(x: number): number {
    const fx = clip(x / CELL_SIZE, 0, GX - 1.001);
    const gx0 = floor(fx);
    const gx1 = min(GX - 1, gx0 + 1);
    const a = fx - gx0;
    const h0 = baseBed[gx0] + min(220, calcifiedRock[gx0] * 4.5);
    const h1 = baseBed[gx1] + min(220, calcifiedRock[gx1] * 4.5);
    return MH - (h0 * (1 - a) + h1 * a);
  }

  function cellIdx(x: number, y: number): number {
    return clip(floor(x / CELL_SIZE), 0, GX - 1) + GX * clip(floor(y / CELL_SIZE), 0, GY - 1);
  }

  function pushEvent(ev: MorphoEvent) {
    recentEvents.push(ev);
    if (recentEvents.length > 96) recentEvents.splice(0, recentEvents.length - 96);
  }

  function addMote(x: number, y: number, vx: number, vy: number, mass: number, energy: number, kind: NutrientMote["kind"]) {
    if (mass <= 0) return;
    if (motes.length >= MAX_MOTES) {
      const gx = clip(floor(x / CELL_SIZE), 0, GX - 1);
      sediment[gx] += mass;
      return;
    }
    motes.push({
      id: nextSerial(),
      x: clip(x, 12, MW - 12),
      y: clip(y, 12, MH - 12),
      vx,
      vy,
      mass,
      energy,
      kind,
      age: 0,
    });
  }

  function spawnOrganism(
    genome: MorphoGenome,
    x: number,
    y: number,
    mass: number,
    parentId = 0,
    founderId = 0,
    generation = 0,
    energy = 58,
    cohortTag = 0,
    shadowGenome?: MorphoGenome,
  ): MorphoOrganism {
    const id = nextSerial();
    const fId = founderId || id;
    const ang = ((key(seed, t, id * 71) & 1023) / 1024) * 2 * PI - PI;
    const dev = developPhenotype(genome, x, y, ang, mass, nextNode);
    for (const nd of dev.nodes) {
      const floorY = bedYAtX(nd.x) - nd.radius - 6;
      if (nd.y > floorY) nd.y = floorY;
    }
    const gCopy = cloneGenome(genome);
    const org: MorphoOrganism = {
      id,
      parentId,
      founderId: fId,
      cohortTag,
      generation,
      born: t,
      genome: gCopy,
      shadow: shadowGenome ? cloneGenome(shadowGenome) : cloneGenome(gCopy),
      nodes: dev.nodes,
      links: dev.links,
      angles: dev.angles,
      energy,
      maxEnergy: 36 + mass * 16,
      gut: 0,
      gutEnergy: 0,
      meals: 0,
      offspring: 0,
      phaseClock: ((key(seed, t, id * 29) & 255) / 255) * 2 * PI,
      turnSignal: 0,
      freqBoost: 1,
      throttle: 1.0,
      hState: 0,
      sigEmit: 0,
      rxActive: false,
      dockActive: false,
      lastThreat: 0,
      lastPrey: 0,
      migrationCooldown: 0,
      speedEma: 0,
      lastMeal: -100,
      lastDiv: -100,
      morphClass: "branching",
      trail: [{ x, y }],
    };
    org.morphClass = classifyMorphology(org);
    organisms.push(org);
    return org;
  }

  if (options.customOrganisms) {
    for (const c of options.customOrganisms) {
      spawnOrganism(c.genome, c.x, c.y, c.mass, 0, 0, 0, 80, c.cohortTag ?? 0);
    }
  } else {
    const nStart = options.sharedFounders ? options.sharedFounders.length : preset === "primordial" ? 44 : 38;
    const canonicalProto = !options.sharedFounders && preset === "primordial" ? makeArchetypeGenome(0, seed) : null;
    for (let k = 0; k < nStart; k++) {
      const r = key(seed, 0, 1000 + k);
      const x = 120 + ((r & 1023) / 1024) * (MW - 240);
      const floorY = bedYAtX(x) - 80;
      const y = clip(110 + (((r >>> 10) & 1023) / 1024) * (floorY - 130), 90, floorY);
      let g: MorphoGenome;
      if (options.sharedFounders) {
        g = cloneGenome(options.sharedFounders[k]);
      } else if (canonicalProto) {
        g = cloneGenome(canonicalProto);
      } else {
        let kind = 0;
        if (preset === "abyss_jellies") kind = k % 3 === 0 ? 1 : k % 3 === 1 ? 2 : 3;
        else if (preset === "benthic_reef") kind = k % 3 === 0 ? 4 : k % 3 === 1 ? 5 : 3;
        else if (preset === "arms_race") kind = k % 3 === 0 ? 2 : k % 3 === 1 ? 4 : 1;
        else kind = 1 + (k % 5);
        g = makeArchetypeGenome(kind, seed + k * 97);
      }
      const startMass = preset === "primordial" ? 2 : 5 + (k % 4);
      spawnOrganism(g, x, y, startMass, 0, 0, 0, 74);
    }
  }

  function totalMatter(): number {
    let s = 0;
    for (let i = 0; i < GN; i++) s += dissolvedC0[i] + anoxicC[i] + chemC2[i] + chemC3[i];
    for (let i = 0; i < GX; i++) s += sediment[i] + calcifiedRock[i];
    for (const m of motes) s += m.mass;
    for (const o of organisms) {
      s += o.gut;
      for (const nd of o.nodes) s += nd.mass;
    }
    return s;
  }
  const TOTAL_MATTER = totalMatter();

  // Compute Day-0 founder trait centroid for live vs shadow directional adaptation tracking
  const founderCentroid: number[] = (() => {
    if (organisms.length === 0) return [];
    const vecs = organisms.map((o) => genomeTraitVector(o.genome));
    const dim = vecs[0].length;
    const c = new Array<number>(dim).fill(0);
    for (const v of vecs) for (let d = 0; d < dim; d++) c[d] += v[d];
    for (let d = 0; d < dim; d++) c[d] /= vecs.length;
    return c;
  })();

  // Fast 11x6 spatial hash grid (200u buckets) with growable, overflow-safe deduplication stamp
  const SX = 11;
  const SY = 6;
  const SCELL = 200;
  const orgGrid: number[][] = Array.from({ length: SX * SY }, () => []);
  const moteGrid: number[][] = Array.from({ length: SX * SY }, () => []);
  let pairStamp = new Int32Array(256);
  let pairStampId = 0;

  function nextPairStamp(): number {
    if (organisms.length > pairStamp.length) {
      let cap = pairStamp.length;
      while (cap < organisms.length) cap *= 2;
      pairStamp = new Int32Array(cap);
      pairStampId = 0;
    }
    if (pairStampId >= 0x7ffffff0) {
      pairStamp.fill(0);
      pairStampId = 0;
    }
    return ++pairStampId;
  }

  function rebuildSpatialGrids() {
    for (let i = 0; i < SX * SY; i++) {
      orgGrid[i].length = 0;
      moteGrid[i].length = 0;
    }
    for (let oi = 0; oi < organisms.length; oi++) {
      const o = organisms[oi];
      if (o.nodes.length === 0) continue;
      let minX = Infinity,
        maxX = -Infinity,
        minY = Infinity,
        maxY = -Infinity;
      for (const nd of o.nodes) {
        if (nd.x - nd.radius < minX) minX = nd.x - nd.radius;
        if (nd.x + nd.radius > maxX) maxX = nd.x + nd.radius;
        if (nd.y - nd.radius < minY) minY = nd.y - nd.radius;
        if (nd.y + nd.radius > maxY) maxY = nd.y + nd.radius;
      }
      const x0 = clip(floor(minX / SCELL), 0, SX - 1);
      const x1 = clip(floor(maxX / SCELL), 0, SX - 1);
      const y0 = clip(floor(minY / SCELL), 0, SY - 1);
      const y1 = clip(floor(maxY / SCELL), 0, SY - 1);
      for (let gy = y0; gy <= y1; gy++) {
        for (let gx = x0; gx <= x1; gx++) {
          orgGrid[gx + SX * gy].push(oi);
        }
      }
    }
    for (let mi = 0; mi < motes.length; mi++) {
      const mt = motes[mi];
      const gx = clip(floor(mt.x / SCELL), 0, SX - 1);
      const gy = clip(floor(mt.y / SCELL), 0, SY - 1);
      moteGrid[gx + SX * gy].push(mi);
    }
  }

  function waterVelocity(x: number, y: number): { ux: number; uy: number } {
    const f = t * 0.012;
    let ux = 0.36 * sin((y / MH) * PI * 2.2 + f) + 0.18 * cos((x / MW) * PI * 3.1 - f * 0.7);
    let uy = 0.14 * cos((x / MW) * PI * 4.0 + f * 0.8);
    if (apertureEnabled && y >= APERTURE_Y_MIN && y <= APERTURE_Y_MAX) {
      // Gentle physical ring-current near migration portals so swimmers cross between linked biomes!
      const band = sin(((y - APERTURE_Y_MIN) / (APERTURE_Y_MAX - APERTURE_Y_MIN)) * PI);
      if (x > MW - 280) ux += 0.58 * band * (1 - (MW - x) / 280);
      else if (x < 280) ux -= 0.28 * band * (1 - x / 280) * sin(t * 0.005);
    }
    const activeV = activeVentIndex();
    for (let vi = 0; vi < ventCols.length; vi++) {
      const vc = ventCols[vi];
      const vx = (vc + 0.5) * CELL_SIZE;
      const dx = x - vx;
      if (abs(dx) < 120 && y > MH * 0.35) {
        const surge = vi === activeV ? 1.5 : 0.45;
        uy -= 0.58 * surge * (1 - abs(dx) / 120) * ((y - MH * 0.35) / (MH * 0.65));
      }
    }
    return { ux, uy };
  }

  function sampleHistory() {
    const counts: [number, number, number, number, number] = [0, 0, 0, 0, 0];
    const mapIdx: Record<MorphoOrganism["morphClass"], number> = {
      radial: 0,
      bilateral: 1,
      serpentine: 2,
      branching: 3,
      sessile: 4,
    };
    let nSum = 0,
      spSum = 0;
    for (const o of organisms) {
      counts[mapIdx[o.morphClass]]++;
      nSum += o.nodes.length;
      spSum += o.speedEma;
    }
    let H = 0;
    const tot = max(1, organisms.length);
    for (const c of counts) {
      if (c > 0) {
        const p = c / tot;
        H -= p * Math.log2(p);
      }
    }
    history.push({
      day: t / 480,
      pop: organisms.length,
      totalNodes: nSum,
      meanNodes: organisms.length > 0 ? nSum / organisms.length : 0,
      morphEntropy: H,
      meanSpeed: organisms.length > 0 ? spSum / organisms.length : 0,
      maxGen: maxGeneration,
      classCounts: counts,
    });
    if (history.length > 220) history.shift();
  }
  sampleHistory();

  /** Splits an organism into separate living fragments whenever severing disconnects its graph! */
  function splitIfDisconnected(org: MorphoOrganism): MorphoOrganism[] {
    const n = org.nodes.length;
    if (n === 0) return [];
    const adj: number[][] = Array.from({ length: n }, () => []);
    for (const l of org.links) {
      if (l.a >= 0 && l.a < n && l.b >= 0 && l.b < n && l.a !== l.b) {
        adj[l.a].push(l.b);
        adj[l.b].push(l.a);
      }
    }
    const comp = new Int32Array(n).fill(-1);
    const groups: number[][] = [];
    for (let i = 0; i < n; i++) {
      if (comp[i] !== -1) continue;
      const gIdx = groups.length;
      const g: number[] = [];
      const stack = [i];
      comp[i] = gIdx;
      while (stack.length > 0) {
        const u = stack.pop()!;
        g.push(u);
        for (const v of adj[u]) {
          if (comp[v] === -1) {
            comp[v] = gIdx;
            stack.push(v);
          }
        }
      }
      groups.push(g);
    }
    if (groups.length === 1) {
      org.morphClass = classifyMorphology(org);
      return [org];
    }

    totalSplits++;
    removeTethersForOrg(org.id);
    groups.sort((a, b) => b.length - a.length);
    const totalNodeMass = org.nodes.reduce((acc, nd) => acc + nd.mass, 0);
    let remGut = org.gut;
    let remGutE = max(0, org.gutEnergy);
    let remEnergy = max(0, org.energy);
    const survivors: MorphoOrganism[] = [];

    for (let gi = 0; gi < groups.length; gi++) {
      const grp = groups[gi];
      const grpMass = grp.reduce((acc, idx) => acc + org.nodes[idx].mass, 0);
      const frac = totalNodeMass > 0 ? grpMass / totalNodeMass : 0;
      const gutShare = gi === groups.length - 1 ? remGut : min(remGut, round(org.gut * frac));
      remGut -= gutShare;
      const gutEShare = gi === groups.length - 1 ? remGutE : (org.gut > 0 ? remGutE * (gutShare / max(1, remGut + gutShare)) : 0);
      remGutE = max(0, remGutE - gutEShare);
      const eShare = gi === groups.length - 1 ? remEnergy : remEnergy * frac;
      remEnergy = max(0, remEnergy - eShare);

      if (grp.length < 2 || eShare <= 0 || (gi > 0 && organisms.length + survivors.length >= basinMaxBodies)) {
        for (const idx of grp) {
          const nd = org.nodes[idx];
          addMote(nd.x, nd.y, nd.vx * 0.5, nd.vy * 0.5, nd.mass, 15, "carcass");
        }
        if (gutShare > 0) {
          const nd = org.nodes[grp[0]];
          addMote(nd.x, nd.y, 0, 0.3, gutShare, gutEShare, "waste");
        }
        continue;
      }

      const oldToNew = new Map<number, number>();
      const newNodes = grp.map((oldIdx, newIdx) => {
        oldToNew.set(oldIdx, newIdx);
        return org.nodes[oldIdx];
      });
      const newLinks: PhysLink[] = [];
      for (const l of org.links) {
        const na = oldToNew.get(l.a),
          nb = oldToNew.get(l.b);
        if (na !== undefined && nb !== undefined) newLinks.push({ ...l, a: na, b: nb });
      }
      const newAngles: PhysAngle[] = [];
      for (const an of org.angles) {
        const nc = oldToNew.get(an.center),
          na = oldToNew.get(an.a),
          nb = oldToNew.get(an.b);
        if (nc !== undefined && na !== undefined && nb !== undefined) {
          newAngles.push({ ...an, center: nc, a: na, b: nb });
        }
      }

      const fragMaxE = 36 + grpMass * 16;
      const frag: MorphoOrganism = {
        id: gi === 0 ? org.id : nextSerial(),
        parentId: gi === 0 ? org.parentId : org.id,
        founderId: org.founderId,
        cohortTag: org.cohortTag,
        generation: org.generation,
        born: gi === 0 ? org.born : t,
        genome: cloneGenome(org.genome),
        shadow: cloneGenome(org.shadow),
        nodes: newNodes,
        links: newLinks,
        angles: newAngles,
        energy: min(fragMaxE, max(0, eShare)),
        maxEnergy: fragMaxE,
        gut: gutShare,
        gutEnergy: max(0, gutEShare),
        meals: gi === 0 ? org.meals : 0,
        offspring: gi === 0 ? org.offspring : 0,
        phaseClock: org.phaseClock + gi * 0.9,
        turnSignal: 0,
        freqBoost: 1,
        throttle: org.throttle,
        hState: org.hState,
        sigEmit: 0,
        rxActive: false,
        dockActive: false,
        lastThreat: 0,
        lastPrey: 0,
        migrationCooldown: org.migrationCooldown,
        speedEma: org.speedEma,
        lastMeal: org.lastMeal,
        lastDiv: org.lastDiv,
        morphClass: "branching",
        trail: [{ x: newNodes[0].x, y: newNodes[0].y }],
      };
      frag.morphClass = classifyMorphology(frag);
      survivors.push(frag);
      if (gi > 0) {
        pushEvent({ tick: t, kind: "split", x: newNodes[0].x, y: newNodes[0].y });
      }
    }
    return survivors;
  }

  /** Step 1: Environment chemistry, surging vents, lateral sediment slumping (Δ0), O2/redox diffusion, and light shading. */
  function stepEnvironment() {
    const activeV = activeVentIndex();
    const isTrench = biome.id === "trench";
    for (let gx = 0; gx < GX; gx++) {
      const ventIdx = ventCols.indexOf(gx);
      const nearVent = isTrench && ventCols.some((vc) => abs(vc - gx) <= 1);
      const rate = ventIdx === activeV ? (isTrench ? 12 : 8) : (ventIdx >= 0 || nearVent) ? (isTrench ? 7 : 3) : 3;
      if (sediment[gx] > 0 && (key(seed, t, 500 + gx) & 31) < rate) {
        sediment[gx]--;
        const botCell = gx + GX * (GY - 1);
        if (ventIdx >= 0 || nearVent) {
          anoxicC[botCell]++;
          if ((t + gx) % 14 === 0) {
            pushEvent({ tick: t, kind: "vent", x: (gx + 0.5) * CELL_SIZE, y: bedYAtX((gx + 0.5) * CELL_SIZE) - 6 });
          }
        } else {
          dissolvedC0[botCell]++;
        }
      }
      if (calcifiedRock[gx] > 0 && (key(seed, t, 900 + gx) & 255) === 0) {
        calcifiedRock[gx]--;
        dissolvedC0[gx + GX * (GY - 1)]++;
      }
      // Conserved anoxic benthic reduction: in low-O2 bottom water, excess dissolvedC0 precipitates back to sediment (closes deep-trench carbon loop!)
      const botCell = gx + GX * (GY - 1);
      if (dissolvedC0[botCell] > 0 && oxygen[botCell] < 0.28 && (key(seed, t, 1700 + gx) & 3) === 0) {
        dissolvedC0[botCell]--;
        sediment[gx]++;
      }
    }
    // Conserved lateral benthic sediment diffusion (keeps vent reservoirs supplied while preserving exact Δ0!)
    if ((t & 3) === 0) {
      for (let gx = 0; gx < GX - 1; gx++) {
        if (sediment[gx] > sediment[gx + 1] + 2) {
          sediment[gx]--;
          sediment[gx + 1]++;
        } else if (sediment[gx + 1] > sediment[gx] + 2) {
          sediment[gx + 1]--;
          sediment[gx]++;
        }
      }
    }

    if ((t & 1) === 0) {
      dissolvedNext.fill(0);
      anoxicNext.fill(0);
      chemC2Next.fill(0);
      chemC3Next.fill(0);
      for (let i = 0; i < GN; i++) {
        chemProdC2Next[i].length = 0;
        chemProdC3Next[i].length = 0;
      }
      for (let gy = 0; gy < GY; gy++) {
        for (let gx = 0; gx < GX; gx++) {
          const i = gx + GX * gy;
          const c0 = dissolvedC0[i];
          if (c0 > 0) {
            const stay = c0 - floor(c0 * 0.28);
            dissolvedNext[i] += stay;
            const rem = c0 - stay;
            for (let k = 0; k < rem; k++) {
              const r = key(seed, t, (i << 8) + k) & 7;
              let nx = gx,
                ny = gy;
              if (r === 0 && gx > 0) nx--;
              else if (r === 1 && gx + 1 < GX) nx++;
              else if (r <= 4 && gy > 0) ny--;
              else if (gy + 1 < GY) ny++;
              dissolvedNext[nx + GX * ny]++;
            }
          }
          const ca = anoxicC[i];
          if (ca > 0) {
            const stay = ca - floor(ca * 0.24);
            anoxicNext[i] += stay;
            const rem = ca - stay;
            for (let k = 0; k < rem; k++) {
              const r = key(seed, t, (i << 8) + k + 131072) & 7;
              let nx = gx,
                ny = gy;
              if (r <= 1 && gx > 0) nx--;
              else if (r <= 3 && gx + 1 < GX) nx++;
              else if (r === 4 && gy > 0) ny--;
              else if (gy + 1 < GY) ny++;
              anoxicNext[nx + GX * ny]++;
            }
          }
          const c2 = chemC2[i];
          if (c2 > 0) {
            const q2 = chemProdC2[i];
            const stay = c2 - floor(c2 * 0.24);
            const rem = c2 - stay;
            for (let k = 0; k < rem; k++) {
              const prod = q2.pop() ?? 0;
              const r = key(seed, t, (i << 8) + k + 262144) & 7;
              let nx = gx,
                ny = gy;
              if (r <= 1 && gx > 0) nx--;
              else if (r <= 3 && gx + 1 < GX) nx++;
              else if (r <= 5 && gy > 0) ny--;
              else if (gy + 1 < GY) ny++;
              const ni = nx + GX * ny;
              chemC2Next[ni]++;
              chemProdC2Next[ni].push(prod);
            }
            for (let k = 0; k < stay; k++) {
              chemC2Next[i]++;
              chemProdC2Next[i].push(q2.pop() ?? 0);
            }
          }
          const c3 = chemC3[i];
          if (c3 > 0) {
            const q3 = chemProdC3[i];
            const stay = c3 - floor(c3 * 0.26);
            const rem = c3 - stay;
            for (let k = 0; k < rem; k++) {
              const prod = q3.pop() ?? 0;
              const r = key(seed, t, (i << 8) + k + 393216) & 7;
              let nx = gx,
                ny = gy;
              if (r <= 1 && gx > 0) nx--;
              else if (r <= 3 && gx + 1 < GX) nx++;
              else if (r <= 5 && gy > 0) ny--;
              else if (gy + 1 < GY) ny++;
              const ni = nx + GX * ny;
              chemC3Next[ni]++;
              chemProdC3Next[ni].push(prod);
            }
            for (let k = 0; k < stay; k++) {
              chemC3Next[i]++;
              chemProdC3Next[i].push(q3.pop() ?? 0);
            }
          }
        }
      }
      dissolvedC0.set(dissolvedNext);
      anoxicC.set(anoxicNext);
      chemC2.set(chemC2Next);
      chemC3.set(chemC3Next);
      for (let i = 0; i < GN; i++) {
        chemProdC2[i].length = 0;
        for (let k = 0; k < chemProdC2Next[i].length; k++) chemProdC2[i].push(chemProdC2Next[i][k]);
        chemProdC3[i].length = 0;
        for (let k = 0; k < chemProdC3Next[i].length; k++) chemProdC3[i].push(chemProdC3Next[i][k]);
      }

      // Slow conserved abiotic remineralization (abiotic products get producerId = 0 so they never inflate biological cross-feeds!)
      for (let i = 0; i < GN; i++) {
        if (chemC3[i] > 0 && (key(seed, t, 450000 + i) & 511) === 0) {
          takeChemUnit(3, i);
          addChemUnit(0, i, 0);
        }
        if (chemC2[i] > 0 && (key(seed, t, 550000 + i) & 511) === 0) {
          takeChemUnit(2, i);
          addChemUnit(3, i, 0);
        }
      }
    }

    shade.fill(0);
    for (let gy = 0; gy < GY; gy++) {
      const targetO2 = clip(1.0 - (gy / (GY - 1)) * (1.0 - biome.o2Floor), biome.o2Floor, 1.0);
      for (let gx = 0; gx < GX; gx++) {
        const i = gx + GX * gy;
        const ventPull = gy >= GY - 4 && ventCols.some((vc) => abs(vc - gx) <= 2) ? 0.05 : targetO2;
        oxygen[i] += (ventPull - oxygen[i]) * 0.04;
      }
    }
    for (const o of organisms) {
      for (const nd of o.nodes) {
        shade[cellIdx(nd.x, nd.y)] += nd.radius * 0.03;
      }
    }

    for (let i = motes.length - 1; i >= 0; i--) {
      const m = motes[i];
      m.age++;
      const wv = waterVelocity(m.x, m.y);
      const sink = m.kind === "vent" ? -0.35 : m.kind === "food" ? 0.20 : 0.40;
      m.vx = m.vx * 0.92 + wv.ux * 0.08;
      m.vy = m.vy * 0.92 + (wv.uy + sink) * 0.08;
      m.x = clip(m.x + m.vx, 10, MW - 10);
      m.y += m.vy;
      if (m.y < 10) { m.y = 10; m.vy = abs(m.vy) * 0.2; }
      const floorY = bedYAtX(m.x) - 4;
      if (m.y >= floorY) {
        m.y = floorY;
        m.vx *= 0.7;
        m.vy = 0;
        if (m.age > 240) {
          sediment[clip(floor(m.x / CELL_SIZE), 0, GX - 1)] += m.mass;
          motes.splice(i, 1);
          continue;
        }
      }
    }
  }

  /** Step 2: Costly Signaling Payment + Evolvable Neural CPG + Multi-Node Spring-Muscle + RFT Hydrodynamics! */
  function stepPhysics() {
    const SUBSTEPS = 2;
    const dtSub = 1 / SUBSTEPS;

    // 2a. Resolve costly signaling, enzyme, and symbiotic dock upkeeps BEFORE sensing, catalysis, or contact!
    for (const o of organisms) {
      if (o.migrationCooldown > 0) o.migrationCooldown--;
      const br = o.genome.brain;
      if (br && br.sigAmp > 0) {
        const drive = clip(0.5 + 0.5 * tanh(br.sigTrigger * (o.lastThreat + o.lastPrey - 0.35)), 0, 1);
        const sigCost = br.sigAmp * drive * 0.012;
        if (drive > 0.15 && o.energy >= sigCost + 2.0) {
          o.energy -= sigCost;
          o.sigEmit = (br.sigAmp * drive) / 3;
        } else {
          o.sigEmit = 0;
        }
      } else {
        o.sigEmit = 0;
      }

      const mt = o.genome.metab;
      if (mt && mt.rxRate > 0) {
        const rxCost = mt.rxRate * 0.008;
        if (o.energy >= rxCost + 2.0) {
          o.energy -= rxCost;
          o.rxActive = true;
        } else {
          o.rxActive = false;
        }
      } else {
        o.rxActive = false;
      }

      const sy = o.genome.symbio;
      if (sy && sy.dockAff > 0) {
        const dockCost = sy.dockAff * 0.005;
        if (o.energy >= dockCost + 2.0) {
          o.energy -= dockCost;
          o.dockActive = true;
        } else {
          o.dockActive = false;
        }
      } else {
        o.dockActive = false;
      }
    }

    // 2b. Build fast 11x6 spatial hash grids and run ALL sensing against frozen pre-integration positions!
    rebuildSpatialGrids();

    for (let oiSelf = 0; oiSelf < organisms.length; oiSelf++) {
      const o = organisms[oiSelf];
      if (o.nodes.length === 0) continue;
      const br = o.genome.brain ?? defaultBrain(0, true);

      let inLight = 0,
        inChem = 0,
        inPrey = 0,
        inJaw = 0,
        inSig = 0,
        threatMag = 0,
        preyMag = 0,
        sensorCount = 0;
      const heading =
        o.nodes.length >= 2
          ? atan2(o.nodes[0].y - o.nodes[1].y, o.nodes[0].x - o.nodes[1].x)
          : atan2(o.nodes[0].vy, o.nodes[0].vx + 0.01);
      const rightX = -sin(heading),
        rightY = cos(heading);

      const rxSubPool =
        o.rxActive && o.genome.metab && o.genome.metab.rxRate > 0
          ? chemPools[EXERGONIC_RX[o.genome.metab.rxIdx % EXERGONIC_RX.length].from]
          : null;

      for (const nd of o.nodes) {
        if (nd.role !== "sensor") continue;
        sensorCount++;
        const gx = clip(floor(nd.x / CELL_SIZE), 0, GX - 1);
        const gy = clip(floor(nd.y / CELL_SIZE), 0, GY - 1);
        const cellChem = (cx: number, cy: number) => {
          const ci = cx + GX * cy;
          return dissolvedC0[ci] + anoxicC[ci] + chemC2[ci] + chemC3[ci] + (rxSubPool ? rxSubPool[ci] * 2 : 0);
        };
        const cL = gx > 0 ? cellChem(gx - 1, gy) : 0;
        const cR = gx + 1 < GX ? cellChem(gx + 1, gy) : 0;
        const cU = gy > 0 ? cellChem(gx, gy - 1) : 0;
        const cD = gy + 1 < GY ? cellChem(gx, gy + 1) : 0;
        const irrL = localIrradiance(clip(nd.x - 45, 10, MW - 10), nd.y);
        const irrR = localIrradiance(clip(nd.x + 45, 10, MW - 10), nd.y);
        const irrU = localIrradiance(nd.x, clip(nd.y - 45, 10, MH - 10));
        const irrD = localIrradiance(nd.x, clip(nd.y + 45, 10, MH - 10));

        inChem += ((cR - cL) * rightX + (cD - cU) * rightY) * 0.25;
        inLight += ((irrR - irrL) * rightX + (irrD - irrU) * rightY) * 1.4 * o.genome.lightGain;

        const sx0 = clip(floor((nd.x - 210) / SCELL), 0, SX - 1);
        const sx1 = clip(floor((nd.x + 210) / SCELL), 0, SX - 1);
        const sy0 = clip(floor((nd.y - 210) / SCELL), 0, SY - 1);
        const sy1 = clip(floor((nd.y + 210) / SCELL), 0, SY - 1);

        for (let gyb = sy0; gyb <= sy1; gyb++) {
          for (let gxb = sx0; gxb <= sx1; gxb++) {
            const mBucket = moteGrid[gxb + SX * gyb];
            for (let mk = 0; mk < mBucket.length; mk++) {
              const mt = motes[mBucket[mk]];
              const dx = mt.x - nd.x,
                dy = mt.y - nd.y;
              const d2 = dx * dx + dy * dy;
              if (d2 < 190 * 190 && d2 > 4) {
                const inv = 1 / Math.sqrt(d2);
                inChem += (dx * rightX + dy * rightY) * inv * 0.45;
              }
            }
          }
        }

        const stamp = nextPairStamp();
        for (let gyb = sy0; gyb <= sy1; gyb++) {
          for (let gxb = sx0; gxb <= sx1; gxb++) {
            const oBucket = orgGrid[gxb + SX * gyb];
            for (let ok = 0; ok < oBucket.length; ok++) {
              const otherIdx = oBucket[ok];
              if (otherIdx === oiSelf || pairStamp[otherIdx] === stamp) continue;
              pairStamp[otherIdx] = stamp;
              const other = organisms[otherIdx];
              if (other.nodes.length === 0) continue;
              const chemDiff = ((other.genome.chemKey ^ o.genome.chemKey) & 15) !== 0;
              let sawPrey = false,
                sawJaw = false,
                sawSig = false;
              for (let ni = 0; ni < other.nodes.length; ni++) {
                const on = other.nodes[ni];
                const dx = on.x - nd.x,
                  dy = on.y - nd.y;
                const d2 = dx * dx + dy * dy;
                if (d2 > 210 * 210 || d2 < 4) continue;
                const inv = 1 / Math.sqrt(d2);
                const proj = (dx * rightX + dy * rightY) * inv;
                if (!sawPrey && chemDiff) {
                  inPrey += proj;
                  preyMag += 1;
                  sawPrey = true;
                }
                if (!sawJaw && on.role === "jaw") {
                  inJaw += proj;
                  threatMag += 1;
                  sawJaw = true;
                }
                if (!sawSig && other.sigEmit > 0.1) {
                  inSig += proj * other.sigEmit;
                  sawSig = true;
                }
                if (sawPrey && sawJaw && sawSig) break;
              }
            }
          }
        }
      }

      const normS = sensorCount > 0 ? 1 / sensorCount : 0;
      const x0 = tanh(inLight * normS);
      const x1 = tanh(inChem * normS);
      const x2 = tanh(inPrey * normS);
      const x3 = tanh(inJaw * normS);
      const x4 = tanh(inSig * normS);
      const xE = clip(0.5 - o.energy / max(1, o.maxEnergy), -0.5, 0.5) * 2;

      o.lastThreat = min(2, threatMag * normS);
      o.lastPrey = min(2, preyMag * normS);
      o.hState = tanh(br.hDecay * o.hState + br.wHPrey * o.lastPrey + br.wHJaw * o.lastThreat);

      if (sensorCount > 0) {
        const rawTurn =
          br.wTurn[0] * x0 +
          br.wTurn[1] * x1 +
          br.wTurn[2] * x2 +
          br.wTurn[3] * x3 +
          br.wTurn[4] * x4 +
          br.wTurn[5] * o.hState;
        o.turnSignal = clip(tanh(rawTurn) * o.genome.sensorGain, -1.45, 1.45);
      } else {
        o.turnSignal = 0;
      }

      const rawThrot =
        br.throttleBias +
        br.wThrottle[0] * abs(x0) +
        br.wThrottle[1] * abs(x1) +
        br.wThrottle[2] * o.lastPrey +
        br.wThrottle[3] * o.lastThreat +
        br.wThrottle[4] * xE +
        br.wThrottle[5] * o.hState;
      o.throttle = rawThrot < -1.15 ? 0.0 : clip(0.82 + 0.85 * tanh(rawThrot), 0.05, 1.65);
      o.freqBoost = 0.50 + 0.65 * o.throttle;
      o.phaseClock += o.genome.baseFreq * o.freqBoost;
    }

    // 2c. Synchronous multi-body substep integration: internal spring-muscles, RFT, angular springs, self-repulsion, AND physical compound-species SymbioTethers!
    pruneInvalidTethers();
    const orgById = new Map<number, MorphoOrganism>();
    const availEnergies = new Float64Array(organisms.length);
    for (let oi = 0; oi < organisms.length; oi++) {
      orgById.set(organisms[oi].id, organisms[oi]);
      availEnergies[oi] = max(0, organisms[oi].energy);
    }
    const snappedTethers = new Set<number>();

    for (let sub = 0; sub < SUBSTEPS; sub++) {
      // Zero per-substep force accumulators across all organisms
      for (let oi = 0; oi < organisms.length; oi++) {
        const nds = organisms[oi].nodes;
        for (let i = 0; i < nds.length; i++) {
          nds[i].lastFx = 0;
          nds[i].lastFy = 0;
        }
      }

      // Compute internal spring-muscle, RFT, angular, and self-repulsion forces
      for (let oiSelf = 0; oiSelf < organisms.length; oiSelf++) {
        const o = organisms[oiSelf];
        const n = o.nodes.length;
        if (n === 0) continue;
        let availE = availEnergies[oiSelf];

        // A. Linear spring-muscle forces (exact Newton's 3rd law + co-evolved throttle + maturity scaling + strict energy budget!)
        for (const l of o.links) {
          const na = o.nodes[l.a],
            nb = o.nodes[l.b];
          const dx = nb.x - na.x,
            dy = nb.y - na.y;
          const dist = max(1e-3, hypot(dx, dy));
          const ux = dx / dist,
            uy = dy / dist;

          let targetLen = l.restLen;
          let activeNow = false;
          const matScale = min(na.maturity, nb.maturity);
          const effAmp = l.amp * o.throttle * matScale;
          if (l.active && effAmp > 0.002 && availE > 0.05) {
            const ph = o.phaseClock + l.phase;
            const wave = sin(ph) + 0.28 * sin(2 * ph);
            targetLen = l.restLen * (1 + min(0.48, effAmp) * wave);
            activeNow = true;
          }
          const stretch = dist - targetLen;
          l.lastStrain = stretch / max(1, l.restLen);
          const relV = (nb.vx - na.vx) * ux + (nb.vy - na.vy) * uy;
          let fMag = stretch * l.stiffness * 0.85 + relV * 0.22;
          if (activeNow) {
            const deltaRest = abs(targetLen - l.restLen);
            const workCost =
              (abs(fMag * relV) + abs(fMag) * deltaRest * o.genome.baseFreq * 0.25) * dtSub * 0.0038 +
              effAmp * dtSub * 0.0018;
            if (workCost > availE) {
              targetLen = l.restLen;
              fMag = (dist - l.restLen) * l.stiffness * 0.85 + relV * 0.22;
            } else {
              availE -= workCost;
            }
          }
          const fx = ux * fMag,
            fy = uy * fMag;
          na.lastFx += fx;
          na.lastFy += fy;
          nb.lastFx -= fx;
          nb.lastFy -= fy;

          // B. Resistive Force Theory (RFT) anisotropic drag via 2-point Gauss quadrature (captures both translation & rotational torque!)
          const px = -uy,
            py = ux;
          const areaHalf = l.restLen * 0.029;
          const G1 = 0.21132486540518713; // 0.5 - 1/(2*sqrt(3))
          const G2 = 0.7886751345948129; // 0.5 + 1/(2*sqrt(3))
          for (let gp = 0; gp < 2; gp++) {
            const s = gp === 0 ? G1 : G2;
            const oms = 1 - s;
            const gxPt = na.x * oms + nb.x * s;
            const gyPt = na.y * oms + nb.y * s;
            const wv = waterVelocity(gxPt, gyPt);
            const vrx = na.vx * oms + nb.vx * s - wv.ux;
            const vry = na.vy * oms + nb.vy * s - wv.uy;
            const vPar = vrx * ux + vry * uy;
            const vPerp = vrx * px + vry * py;
            const speedMag = hypot(vrx, vry);
            const dragScale = 1 + speedMag * 0.14;
            const fDragPar = -vPar * 0.024 * areaHalf * dragScale;
            const fDragPerp = -vPerp * 0.58 * areaHalf * dragScale;
            const dfx = ux * fDragPar + px * fDragPerp;
            const dfy = uy * fDragPar + py * fDragPerp;
            na.lastFx += dfx * oms;
            na.lastFy += dfy * oms;
            nb.lastFx += dfx * s;
            nb.lastFy += dfy * s;
          }
        }

        // C. Restoring angular posture & active bending muscles (strictly restoring + equal-and-opposite!)
        for (const an of o.angles) {
          const nc = o.nodes[an.center],
            na = o.nodes[an.a],
            nb = o.nodes[an.b];
          const ax = na.x - nc.x,
            ay = na.y - nc.y;
          const bx = nb.x - nc.x,
            by = nb.y - nc.y;
          const la = max(4, hypot(ax, ay)),
            lb = max(4, hypot(bx, by));
          const curAng = wrapAngle(atan2(by, bx) - atan2(ay, ax));
          let targetAng = an.restAngle;
          let activeAng = false;
          const effBend = an.bendAmp * o.throttle * min(nc.maturity, na.maturity, nb.maturity);
          if (an.active && (effBend > 0.002 || abs(o.turnSignal) > 0.01) && availE > 0.05) {
            const ph = o.phaseClock + an.phase;
            targetAng = wrapAngle(an.restAngle + min(0.65, effBend) * sin(ph) + o.turnSignal * 0.28);
            activeAng = true;
          }
          let diff = wrapAngle(targetAng - curAng);
          let tau = clip(diff * an.stiffness * 8.2, -5.8, 5.8);
          if (activeAng) {
            const omA = (ax * (na.vy - nc.vy) - ay * (na.vx - nc.vx)) / (la * la);
            const omB = (bx * (nb.vy - nc.vy) - by * (nb.vx - nc.vx)) / (lb * lb);
            const dCurAng = omB - omA;
            const angShift = abs(wrapAngle(targetAng - an.restAngle));
            const angCost = (abs(tau * dCurAng) * 0.006 + abs(tau) * angShift * 0.002 + abs(tau) * 0.0008) * dtSub;
            if (angCost > availE) {
              diff = wrapAngle(an.restAngle - curAng);
              tau = clip(diff * an.stiffness * 8.2, -5.8, 5.8);
            } else {
              availE -= angCost;
            }
          }
          const fax = (ay / la) * (tau / la) * 14;
          const fay = (-ax / la) * (tau / la) * 14;
          const fbx = (-by / lb) * (tau / lb) * 14;
          const fby = (bx / lb) * (tau / lb) * 14;
          na.lastFx += fax;
          na.lastFy += fay;
          nb.lastFx += fbx;
          nb.lastFy += fby;
          nc.lastFx -= fax + fbx;
          nc.lastFy -= fay + fby;
        }

        // D. Internal self-collision repulsion
        for (let i = 0; i < n; i++) {
          const ni = o.nodes[i];
          for (let j = i + 1; j < n; j++) {
            const nj = o.nodes[j];
            const dx = nj.x - ni.x,
              dy = nj.y - ni.y;
            const minD = (ni.radius + nj.radius) * 0.92;
            const d2 = dx * dx + dy * dy;
            if (d2 < minD * minD && d2 > 1e-4) {
              const d = Math.sqrt(d2);
              const push = (minD - d) * 0.25;
              const nx = dx / d,
                ny = dy / d;
              ni.lastFx -= nx * push;
              ni.lastFy -= ny * push;
              nj.lastFx += nx * push;
              nj.lastFy += ny * push;
            }
          }
        }

        availEnergies[oiSelf] = availE;
      }

      // D2. Physical compound-species SymbioTether adhesion springs (exact Newton's 3rd law!)
      for (let ti = 0; ti < tethers.length; ti++) {
        if (snappedTethers.has(ti)) continue;
        const th = tethers[ti];
        const a = orgById.get(th.aId);
        const b = orgById.get(th.bId);
        if (!a || !b || th.aNodeIdx >= a.nodes.length || th.bNodeIdx >= b.nodes.length) {
          snappedTethers.add(ti);
          continue;
        }
        const na = a.nodes[th.aNodeIdx];
        const nb = b.nodes[th.bNodeIdx];
        const dx = nb.x - na.x,
          dy = nb.y - na.y;
        const dist = max(1e-3, hypot(dx, dy));
        const maxStretch = th.restLen * (a.dockActive || b.dockActive ? 2.65 : 1.75);
        if (dist > maxStretch) {
          snappedTethers.add(ti);
          continue;
        }
        const ux = dx / dist,
          uy = dy / dist;
        const relV = (nb.vx - na.vx) * ux + (nb.vy - na.vy) * uy;
        const fMag = clip((dist - th.restLen) * 0.30 + relV * 0.14, -7.5, 7.5);
        const fx = ux * fMag,
          fy = uy * fMag;
        na.lastFx += fx;
        na.lastFy += fy;
        nb.lastFx -= fx;
        nb.lastFy -= fy;
      }

      // E. Integrate every node with buoyancy, drag, walls & sculpted seabed contact
      for (let oiSelf = 0; oiSelf < organisms.length; oiSelf++) {
        const o = organisms[oiSelf];
        const n = o.nodes.length;
        for (let i = 0; i < n; i++) {
          const nd = o.nodes[i];
          const invM = 1 / max(0.8, nd.mass * 0.75 + 0.5);
          const wv = waterVelocity(nd.x, nd.y);
          const roleDens =
            nd.role === "armor" ? 0.14 : nd.role === "jaw" ? 0.03 : nd.role === "photo" ? -0.04 : 0;
          const fBuoyY = (roleDens - nd.buoy * 0.13) * (nd.mass * 0.5 + 0.5);
          const dragK = nd.role === "photo" ? 0.08 : 0.04;
          nd.lastFx += (wv.ux - nd.vx) * dragK;
          nd.lastFy += (wv.uy - nd.vy) * dragK + fBuoyY;

          const floorY = bedYAtX(nd.x) - nd.radius;
          nd.anchored = false;
          if (nd.y >= floorY - 3) {
            if (nd.role === "anchor" && nd.buoy < -0.15) {
              nd.anchored = true;
              nd.vx *= 0.35;
              nd.vy *= 0.35;
            } else {
              nd.vx *= 0.84;
            }
          }

          nd.vx = clip(nd.vx + nd.lastFx * invM * dtSub, -11, 11);
          nd.vy = clip(nd.vy + nd.lastFy * invM * dtSub, -11, 11);
          nd.x += nd.vx * dtSub;
          nd.y += nd.vy * dtSub;

          const inApertureY = apertureEnabled && nd.y >= APERTURE_Y_MIN && nd.y <= APERTURE_Y_MAX && o.migrationCooldown === 0;
          if (!inApertureY) {
            if (nd.x < nd.radius + 8) { nd.x = nd.radius + 8; nd.vx = abs(nd.vx) * 0.5; }
            else if (nd.x > MW - nd.radius - 8) { nd.x = MW - nd.radius - 8; nd.vx = -abs(nd.vx) * 0.5; }
          } else {
            // Soft outer clamp until archipelago wrapper completes atomic cross-basin transfer
            if (nd.x < 4) nd.x = 4;
            else if (nd.x > MW - 4) nd.x = MW - 4;
          }
          if (nd.y < nd.radius + 14) { nd.y = nd.radius + 14; nd.vy = abs(nd.vy) * 0.4; }
          const newFloor = bedYAtX(nd.x) - nd.radius;
          if (nd.y > newFloor) {
            nd.y = newFloor;
            if (nd.vy > 0) nd.vy = -nd.vy * 0.18;
          }
        }
      }
    }

    if (snappedTethers.size > 0) {
      for (let ti = tethers.length - 1; ti >= 0; ti--) {
        if (snappedTethers.has(ti)) tethers.splice(ti, 1);
      }
    }

    for (let oiSelf = 0; oiSelf < organisms.length; oiSelf++) {
      const o = organisms[oiSelf];
      if (o.nodes.length === 0) continue;
      o.energy = availEnergies[oiSelf];
      let vxSum = 0,
        vySum = 0,
        cx = 0,
        cy = 0;
      for (const nd of o.nodes) {
        vxSum += nd.vx;
        vySum += nd.vy;
        cx += nd.x;
        cy += nd.y;
      }
      const nLen = o.nodes.length;
      const sp = hypot(vxSum / nLen, vySum / nLen);
      o.speedEma = o.speedEma * 0.90 + sp * 0.10;
      if ((t & 3) === 0) {
        o.trail.push({ x: cx / nLen, y: cy / nLen });
        if (o.trail.length > 10) o.trail.shift();
      }
    }
  }

  function syncMaxEnergy(o: MorphoOrganism) {
    let mSum = 0;
    for (const nd of o.nodes) mSum += nd.mass;
    o.maxEnergy = 36 + mSum * 16;
    if (o.energy > o.maxEnergy) o.energy = o.maxEnergy;
  }

  /** Blueprint-faithful ontogenetic node addition in the live parent's exact local coordinate frame! */
  function growOntogeneticNode(o: MorphoOrganism): boolean {
    const curLen = o.nodes.length;
    if (curLen === 0 || curLen >= MAX_NODES_PER_BODY) return false;
    // Develop canonical blueprint centered away from walls at angle 0, then compute exact rotation from live reference bond -> blueprint reference bond
    const bp = developPhenotype(o.genome, MW * 0.5, MH * 0.5, 0, curLen + 1, () => 0);
    if (bp.nodes.length <= curLen) return false;

    const newBpNode = bp.nodes[curLen];
    const bpLink = bp.links.find((l) => l.b === curLen && l.a < curLen);
    const parentIdx = bpLink ? bpLink.a : curLen - 1;
    const pLive = o.nodes[parentIdx];
    const pBp = bp.nodes[parentIdx];

    // Match parent's live incoming bond (or 0->1 reference bond) to the blueprint's same bond so edge angles are never doubled!
    let rot = 0;
    const refLink =
      bp.links.find((l) => l.b === parentIdx && l.a < curLen) ??
      (curLen >= 2 ? bp.links.find((l) => l.a === 0 && l.b === 1) : undefined);
    if (refLink && refLink.a < curLen && refLink.b < curLen) {
      const liveA = o.nodes[refLink.a],
        liveB = o.nodes[refLink.b];
      const bpA = bp.nodes[refLink.a],
        bpB = bp.nodes[refLink.b];
      const liveAng = atan2(liveB.y - liveA.y, liveB.x - liveA.x);
      const bpAng = atan2(bpB.y - bpA.y, bpB.x - bpA.x);
      rot = wrapAngle(liveAng - bpAng);
    }
    const rawDx = newBpNode.x - pBp.x;
    const rawDy = newBpNode.y - pBp.y;
    const cosR = cos(rot),
      sinR = sin(rot);
    const dx = rawDx * cosR - rawDy * sinR;
    const dy = rawDx * sinR + rawDy * cosR;
    const initMat = 0.32;
    const budR = max(3.5, newBpNode.targetRadius * initMat);
    const fullRestLen = bpLink ? bpLink.targetRestLen : max(pLive.targetRadius + newBpNode.targetRadius + 4, hypot(dx, dy));
    const initRestLen = max(pLive.radius + budR + 1.5, fullRestLen * (0.42 + 0.58 * min(pLive.maturity, initMat)));
    const budFrac = fullRestLen > 1 ? initRestLen / fullRestLen : 0.45;
    const nx = clip(pLive.x + dx * budFrac, 20, MW - 20);
    const ny = clip(pLive.y + dy * budFrac, 20, bedYAtX(nx) - budR - 4);

    o.nodes.push({
      ...newBpNode,
      id: nextNode(),
      x: nx,
      y: ny,
      vx: pLive.vx,
      vy: pLive.vy,
      radius: budR,
      targetRadius: newBpNode.targetRadius,
      maturity: initMat,
      mass: 1,
    });
    o.links.push(
      bpLink
        ? { ...bpLink, a: parentIdx, b: curLen, restLen: initRestLen, targetRestLen: fullRestLen, lastStrain: 0 }
        : {
            a: parentIdx,
            b: curLen,
            restLen: initRestLen,
            targetRestLen: fullRestLen,
            stiffness: 0.45,
            active: newBpNode.role === "muscle" || pLive.role === "muscle",
            phase: newBpNode.phase,
            amp: newBpNode.amp,
            lastStrain: 0,
          },
    );
    for (const an of bp.angles) {
      if ((an.a === curLen || an.b === curLen || an.center === curLen) && an.a <= curLen && an.b <= curLen && an.center <= curLen) {
        o.angles.push({ ...an });
      }
    }
    return true;
  }

  /** Step 3: Gradual maturation, photosynthesis, 4-species cross-feeding catalysis, predation, compound docking & private E<->M exchange! */
  function stepEcology() {
    for (const o of organisms) {
      // 3a. Paid continuous ontogenetic maturation of embryonic buds (smooth physical unfurling!)
      let anyMatured = false;
      for (const nd of o.nodes) {
        if (nd.maturity < 1.0 && o.energy >= 6.0) {
          o.energy -= 0.04;
          nd.maturity = min(1.0, nd.maturity + 0.025);
          nd.radius = max(3.5, nd.targetRadius * nd.maturity);
          anyMatured = true;
        }
      }
      if (anyMatured) {
        for (const l of o.links) {
          const na = o.nodes[l.a],
            nb = o.nodes[l.b];
          if (!na || !nb) continue;
          const minMat = min(na.maturity, nb.maturity);
          l.restLen = max(na.radius + nb.radius + 1.5, l.targetRestLen * (0.42 + 0.58 * minMat));
        }
      }

      let upkeep = 0;
      for (const nd of o.nodes) {
        upkeep += roleUpkeep(nd.role) * (0.65 + nd.mass * 0.35);
        const ci = cellIdx(nd.x, nd.y);
        nd.lastPhotons = 0;

        if (nd.role === "photo") {
          const irr = localIrradiance(nd.x, nd.y);
          const eGain = irr * 1.38 * (nd.radius / 10);
          o.energy = min(o.maxEnergy, o.energy + eGain);
          nd.lastPhotons = irr;
          oxygen[ci] = min(1.3, oxygen[ci] + irr * 0.02);
          // Carbon fixation strictly transfers captured solar energy into organic gutEnergy (zero free energy!)
          const needMoreMatter = o.nodes.length + o.gut < o.genome.divNodes + 3;
          if (irr > 0.02 && needMoreMatter && o.energy >= 24 && dissolvedC0[ci] > 0 && o.gut < max(2, o.nodes.length)) {
            dissolvedC0[ci]--;
            o.energy -= 10;
            o.gut++;
            o.gutEnergy += 10;
          }
        } else if (nd.role === "anchor") {
          const o2Inhib = clip(1.0 - oxygen[ci] * 1.08, 0, 1);
          if (o2Inhib > 0.10 && anoxicC[ci] > 0) {
            anoxicC[ci]--;
            // Strictly bounded by CHEM_POTENTIALS[1] = 24 (ATP + gutEnergy + P(product) < 24 in every branch!)
            if (o.gut < o.nodes.length * 2) {
              const redoxGain = 20.0 * o2Inhib; // <= 20.0 < 24
              const storeE = redoxGain * 0.48;
              o.energy = min(o.maxEnergy, o.energy + (redoxGain - storeE));
              o.gut++;
              o.gutEnergy += storeE;
            } else {
              // Full-gut partial oxidation: C1 (24) -> C2 (8) + <= 11.0 ATP = <= 19.0 < 24!
              o.energy = min(o.maxEnergy, o.energy + 11.0 * o2Inhib);
              addChemUnit(2, ci, o.founderId);
            }
          }
        }
      }

      // 3b. Paid evolvable 4-species compositional cross-feeding enzyme catalysis (strictly downhill, Δ0 & exact unit provenance!)
      if (o.rxActive && o.genome.metab && o.genome.metab.rxRate > 0 && o.nodes.length > 0) {
        const rx = EXERGONIC_RX[o.genome.metab.rxIdx % EXERGONIC_RX.length];
        const maxSteps = o.genome.metab.rxRate;
        for (let k = 0; k < maxSteps; k++) {
          const nd = o.nodes[k % o.nodes.length];
          const ci = cellIdx(nd.x, nd.y);
          if (chemPools[rx.from][ci] <= 0) continue;
          const o2 = oxygen[ci];
          let envFactor = 1.0;
          if (rx.anoxicOnly) {
            envFactor = clip(1.0 - o2 * 1.05, 0, 1);
            if (envFactor <= 0.12) continue;
          } else if (rx.oxicOnly) {
            if (o2 <= 0.22) continue;
            envFactor = clip((o2 - 0.12) * 1.25, 0.25, 1.0);
          } else if (rx.from === 1) {
            envFactor = clip(1.15 - o2 * 0.85, 0.25, 1.0);
          }
          // Debit source and credit destination atomically with exact unit-level producer provenance!
          const prodId = takeChemUnit(rx.from, ci);
          if (prodId === null) continue;
          addChemUnit(rx.to, ci, o.founderId);
          o.energy = min(o.maxEnergy, o.energy + rx.yield * envFactor);
          totalEnzymeRx++;
          if ((rx.from === 2 || rx.from === 3) && prodId > 0 && prodId !== o.founderId) {
            totalCrossFeeds++;
            if ((t + o.id) % 16 === 0) pushEvent({ tick: t, kind: "xfeed", x: nd.x, y: nd.y });
          }
        }
      }
      o.energy = max(0, o.energy - upkeep);

      for (const nd of o.nodes) {
        if (nd.role !== "jaw" && nd.role !== "anchor" && nd.role !== "sensor") continue;
        if (o.gut >= o.nodes.length * 2) break;
        const reach = nd.radius + (nd.role === "jaw" ? 12 : 6);
        const reach2 = reach * reach;
        for (let mi = motes.length - 1; mi >= 0; mi--) {
          const mt = motes[mi];
          const dx = mt.x - nd.x,
            dy = mt.y - nd.y;
          if (dx * dx + dy * dy <= reach2) {
            o.gut += mt.mass;
            o.gutEnergy += mt.energy;
            o.meals++;
            o.lastMeal = t;
            nd.lastBite = t;
            motes.splice(mi, 1);
            break;
          }
        }
      }
    }

    // Inter-organism collisions (spatial hash + exact AABB broad-phase + momentum-conserving impulse), lethal jaws vs armor, chemical counter-sting, physical fragmentation & symbiotic compound docking!
    pruneInvalidTethers();
    const tetherPairs = new Set<string>();
    const tetherDeg = new Map<number, number>();
    for (const th of tethers) {
      const pk = th.aId < th.bId ? `${th.aId}:${th.bId}` : `${th.bId}:${th.aId}`;
      tetherPairs.add(pk);
      tetherDeg.set(th.aId, (tetherDeg.get(th.aId) ?? 0) + 1);
      tetherDeg.set(th.bId, (tetherDeg.get(th.bId) ?? 0) + 1);
    }

    rebuildSpatialGrids();
    const aabbs = organisms.map((o) => {
      let minX = Infinity,
        maxX = -Infinity,
        minY = Infinity,
        maxY = -Infinity;
      for (const nd of o.nodes) {
        if (nd.x - nd.radius < minX) minX = nd.x - nd.radius;
        if (nd.x + nd.radius > maxX) maxX = nd.x + nd.radius;
        if (nd.y - nd.radius < minY) minY = nd.y - nd.radius;
        if (nd.y + nd.radius > maxY) maxY = nd.y + nd.radius;
      }
      return { minX, maxX, minY, maxY };
    });
    const severedVictims = new Set<MorphoOrganism>();
    const cand: number[] = [];
    for (let i = 0; i < organisms.length; i++) {
      const a = organisms[i];
      if (a.nodes.length === 0) continue;
      const boxA = aabbs[i];
      const gx0 = clip(floor(boxA.minX / SCELL), 0, SX - 1);
      const gx1 = clip(floor(boxA.maxX / SCELL), 0, SX - 1);
      const gy0 = clip(floor(boxA.minY / SCELL), 0, SY - 1);
      const gy1 = clip(floor(boxA.maxY / SCELL), 0, SY - 1);
      const stamp = nextPairStamp();
      cand.length = 0;
      for (let gyb = gy0; gyb <= gy1; gyb++) {
        for (let gxb = gx0; gxb <= gx1; gxb++) {
          const bucket = orgGrid[gxb + SX * gyb];
          for (let bk = 0; bk < bucket.length; bk++) {
            const j = bucket[bk];
            if (j <= i || pairStamp[j] === stamp) continue;
            pairStamp[j] = stamp;
            cand.push(j);
          }
        }
      }
      if (cand.length > 1) cand.sort((x, y) => x - y);
      for (let ck = 0; ck < cand.length; ck++) {
        const j = cand[ck];
        if (a.nodes.length === 0) break;
        const b = organisms[j];
        if (b.nodes.length === 0) continue;
        const boxB = aabbs[j];
        if (boxA.maxX + 8 < boxB.minX || boxB.maxX + 8 < boxA.minX || boxA.maxY + 8 < boxB.minY || boxB.maxY + 8 < boxA.minY) continue;

        const pairKey = a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`;
        let isPairTethered = tetherPairs.has(pairKey);

        for (let ni = a.nodes.length - 1; ni >= 0; ni--) {
          if (ni >= a.nodes.length) continue;
          const na = a.nodes[ni];
          for (let nj = b.nodes.length - 1; nj >= 0; nj--) {
            if (nj >= b.nodes.length) continue;
            const nb = b.nodes[nj];
            const dx = nb.x - na.x,
              dy = nb.y - na.y;
            const minD = na.radius + nb.radius;
            const dockD = minD + 7;
            const d2 = dx * dx + dy * dy;
            if (d2 >= dockD * dockD || d2 < 1e-4) continue;

            const d = Math.sqrt(d2);
            if (d < minD) {
              const invMa = 1 / max(0.8, na.mass * 0.75 + 0.5);
              const invMb = 1 / max(0.8, nb.mass * 0.75 + 0.5);
              const imp = ((minD - d) * 0.44) / (invMa + invMb);
              const nx = dx / d,
                ny = dy / d;
              na.vx -= nx * imp * invMa;
              na.vy -= ny * imp * invMa;
              nb.vx += nx * imp * invMb;
              nb.vy += ny * imp * invMb;
            }

            // Mutual physical symbiotic docking (compound species formation!) — checked before biting when both paid dock upkeep and prefer each other!
            if (
              !isPairTethered &&
              a.dockActive &&
              b.dockActive &&
              a.genome.symbio &&
              b.genome.symbio &&
              (tetherDeg.get(a.id) ?? 0) < 2 &&
              (tetherDeg.get(b.id) ?? 0) < 2
            ) {
              const ham = popcount4(a.genome.chemKey ^ b.genome.chemKey);
              if (dockModeAccepts(a.genome.symbio.dockMode, ham) && dockModeAccepts(b.genome.symbio.dockMode, ham)) {
                const effAff = min(a.genome.symbio.dockAff, b.genome.symbio.dockAff);
                const dockRoll = (key(seed, t, na.id * 131 + nb.id * 17 + 911) & 1023) / 1024;
                if (dockRoll < 0.16 * effAff) {
                  const restLen = max(minD + 3, min(dockD, d));
                  tethers.push({
                    aId: a.id,
                    bId: b.id,
                    aNodeIdx: ni,
                    bNodeIdx: nj,
                    restLen,
                    formedTick: t,
                    hetero: ham >= 2, // the same line dockModeAccepts draws: 0 or 1 bits apart is kin
                    exchangedE: 0,
                    exchangedM: 0,
                    lastExchangeTick: -100,
                  });
                  tetherPairs.add(pairKey);
                  tetherDeg.set(a.id, (tetherDeg.get(a.id) ?? 0) + 1);
                  tetherDeg.set(b.id, (tetherDeg.get(b.id) ?? 0) + 1);
                  isPairTethered = true;
                  totalTethersFormed++;
                  pushEvent({ tick: t, kind: "bond", x: na.x, y: na.y, x2: nb.x, y2: nb.y });
                  continue;
                }
              }
            }

            // Paid bite suppression applies ONLY when the tether is actively maintained by both paid docks!
            const biteSuppressed = isPairTethered && a.dockActive && b.dockActive;
            if (biteSuppressed || d >= minD) continue;

            const tryBite = (pred: MorphoOrganism, pNode: PhysNode, prey: MorphoOrganism, vIdx: number) => {
              if (pNode.role !== "jaw" || pNode.maturity < 0.60 || t - pNode.lastBite < 8) return false;
              const vNode = prey.nodes[vIdx];
              const pop = popcount4(pred.genome.chemKey ^ prey.genome.chemKey);
              const biteChance = clip(0.84 / (vNode.toughness * (1 + pop * 0.14)), 0.08, 0.86);
              const roll = (key(seed, t, pNode.id * 97 + vNode.id) & 1023) / 1024;
              pNode.lastBite = t;
              if (roll >= biteChance) {
                if (vNode.role === "armor" || pop >= 3) {
                  pred.energy = max(0, pred.energy - (1.8 + pop * 0.8));
                  totalStings++;
                  pushEvent({ tick: t, kind: "sting", x: vNode.x, y: vNode.y, x2: pNode.x, y2: pNode.y });
                }
                return false;
              }

              const biteEnergyPerMass = vNode.role === "jaw" ? 9 : 14;
              pred.gut += vNode.mass;
              pred.gutEnergy += biteEnergyPerMass * vNode.mass;
              pred.meals++;
              pred.lastMeal = t;
              totalBites++;
              pushEvent({ tick: t, kind: "bite", x: pNode.x, y: pNode.y, x2: vNode.x, y2: vNode.y });

              onNodeSplicedFromOrg(prey.id, vIdx, { pairs: tetherPairs, deg: tetherDeg });
              isPairTethered = tetherPairs.has(pairKey);
              prey.nodes.splice(vIdx, 1);
              prey.links = prey.links
                .filter((l) => l.a !== vIdx && l.b !== vIdx)
                .map((l) => ({ ...l, a: l.a > vIdx ? l.a - 1 : l.a, b: l.b > vIdx ? l.b - 1 : l.b }));
              prey.angles = prey.angles
                .filter((an) => an.center !== vIdx && an.a !== vIdx && an.b !== vIdx)
                .map((an) => ({
                  ...an,
                  center: an.center > vIdx ? an.center - 1 : an.center,
                  a: an.a > vIdx ? an.a - 1 : an.a,
                  b: an.b > vIdx ? an.b - 1 : an.b,
                }));
              syncMaxEnergy(prey);
              severedVictims.add(prey);
              return true;
            };

            if (tryBite(a, na, b, nj)) continue;
            if (tryBite(b, nb, a, ni)) break;
          }
        }
      }
    }

    if (severedVictims.size > 0) {
      for (const vic of severedVictims) {
        const idx = organisms.indexOf(vic);
        if (idx < 0) continue;
        if (vic.nodes.length === 0) {
          removeTethersForOrg(vic.id);
          if (vic.gut > 0) dissolvedC0[0] += vic.gut;
          organisms.splice(idx, 1);
          deaths++;
        } else {
          const frags = splitIfDisconnected(vic);
          organisms.splice(idx, 1, ...frags);
          if (frags.length === 0) {
            removeTethersForOrg(vic.id);
            deaths++;
          }
        }
      }
    }

    // 3c. Conserved private Energy <-> Matter exchange across active PAID symbiotic compound tethers (dissipative 4% loss, exact Δ0!)
    pruneInvalidTethers();
    if (tethers.length > 0) {
      const orgMap = new Map<number, MorphoOrganism>();
      for (const o of organisms) orgMap.set(o.id, o);
      for (const th of tethers) {
        const a = orgMap.get(th.aId);
        const b = orgMap.get(th.bId);
        if (!a || !b || !a.dockActive || !b.dockActive) continue;
        const transferDir = (donor: MorphoOrganism, rec: MorphoOrganism) => {
          const sy = donor.genome.symbio;
          if (!sy) return;
          if (sy.shareE > 0 && donor.energy > donor.maxEnergy * 0.58 && rec.energy < rec.maxEnergy * 0.65) {
            const room = max(0, rec.maxEnergy - rec.energy);
            const surplus = max(0, donor.energy - donor.maxEnergy * 0.52);
            const tx = min(1.1 * sy.shareE, surplus, room / 0.96);
            if (tx > 0.05) {
              donor.energy -= tx;
              rec.energy = min(rec.maxEnergy, rec.energy + tx * 0.96);
              th.exchangedE += tx;
              th.lastExchangeTick = t;
              totalSymbioE += tx;
            }
          }
          if (sy.shareM > 0 && donor.gut >= 2 && rec.gut < rec.nodes.length * 2 && donor.gut > rec.gut) {
            const eUnit = donor.gutEnergy / donor.gut;
            donor.gut--;
            donor.gutEnergy = max(0, donor.gutEnergy - eUnit);
            rec.gut++;
            rec.gutEnergy += eUnit * 0.96;
            th.exchangedM++;
            th.lastExchangeTick = t;
            totalSymbioM++;
          }
        };
        transferDir(a, b);
        transferDir(b, a);
      }
    }

    const catabolizeGutUnit = (o: MorphoOrganism, ePerUnit: number) => {
      // Strictly reserve product chemical potential BEFORE allocating dissipative ATP (ATP + P(product) <= ePerUnit ALWAYS!)
      const ci = cellIdx(o.nodes[0].x, o.nodes[0].y);
      const preferOrganic = ((o.id + t) & 1) === 1;
      if (preferOrganic && ePerUnit >= CHEM_POTENTIALS[2] + 0.5) {
        const surplus = ePerUnit - CHEM_POTENTIALS[2];
        o.energy = min(o.maxEnergy, o.energy + surplus * 0.72);
        addChemUnit(2, ci, o.founderId);
      } else if (preferOrganic && ePerUnit >= CHEM_POTENTIALS[3] + 0.5) {
        const surplus = ePerUnit - CHEM_POTENTIALS[3];
        o.energy = min(o.maxEnergy, o.energy + surplus * 0.72);
        addChemUnit(3, ci, o.founderId);
      } else {
        o.energy = min(o.maxEnergy, o.energy + ePerUnit * 0.72);
        addChemUnit(0, ci, 0);
      }
      o.gut--;
      o.gutEnergy = max(0, o.gutEnergy - ePerUnit);
    };

    // Digestion, blueprint-faithful growth, realistic senescence turnover, calcification & budding!
    const newborns: MorphoOrganism[] = [];
    for (let i = organisms.length - 1; i >= 0; i--) {
      const o = organisms[i];
      if (o.gut > 0 && (t + o.id) % 3 === 0) {
        const ePerUnit = max(0, o.gutEnergy / o.gut);
        const curMass = o.nodes.reduce((acc, nd) => acc + nd.mass, 0);
        const assemblyCost = max(4, BUILD_NODE_ENERGY - ePerUnit * 0.75);
        if (o.nodes.length < min(MAX_NODES_PER_BODY, o.genome.divNodes + 2) && o.energy >= assemblyCost + 10) {
          if (growOntogeneticNode(o)) {
            o.gut--;
            o.gutEnergy = max(0, o.gutEnergy - ePerUnit);
            o.energy = max(0, o.energy - assemblyCost);
            syncMaxEnergy(o);
            o.morphClass = classifyMorphology(o);
          } else if (curMass < o.genome.divNodes + 2) {
            // Genome blueprint fully realized — store conserved mass on root node at full assemblyCost (>= BUILD_NODE_ENERGY total!)
            o.gut--;
            o.gutEnergy = max(0, o.gutEnergy - ePerUnit);
            o.nodes[0].mass++;
            o.energy = max(0, o.energy - assemblyCost);
            syncMaxEnergy(o);
          } else if (o.energy < o.maxEnergy * 0.72 || o.gut > o.nodes.length) {
            catabolizeGutUnit(o, ePerUnit);
          }
        } else if (o.energy < o.maxEnergy * 0.72 || o.gut > o.nodes.length) {
          catabolizeGutUnit(o, ePerUnit);
        }
      }

      // Realistic finite lifespan senescence (prevents immortal Gen-1 hoarding while letting healthy lineages breed!)
      const age = t - o.born;
      if (age > 780) {
        o.energy = max(0, o.energy - (age - 780) * 0.00055 * (1 + o.nodes.length * 0.04));
      }

      if (o.energy <= 0 || o.nodes.length === 0) {
        deaths++;
        removeTethersForOrg(o.id);
        for (const nd of o.nodes) {
          const gx = clip(floor(nd.x / CELL_SIZE), 0, GX - 1);
          if (nd.role === "armor" && nd.y > bedYAtX(nd.x) - 220) {
            calcifiedRock[gx] += nd.mass;
            totalCalcifications += nd.mass;
            pushEvent({ tick: t, kind: "calcify", x: nd.x, y: bedYAtX(nd.x) - 4 });
          } else {
            addMote(nd.x, nd.y, nd.vx * 0.4, nd.vy * 0.4, nd.mass, min(14 * nd.mass, 16), "carcass");
          }
        }
        if (o.gut > 0) {
          const ref = o.nodes[0];
          // Strictly preserve exact remaining gutEnergy (zero energy regeneration on death!)
          addMote(ref ? ref.x : MW * 0.5, ref ? ref.y : MH * 0.5, 0, 0.2, o.gut, max(0, o.gutEnergy), "waste");
        }
        organisms.splice(i, 1);
        continue;
      }

      const totalOrgMass = o.nodes.reduce((acc, nd) => acc + nd.mass, 0) + o.gut;
      const childNeed = o.genome.divNodes <= 3 ? 2 : max(3, min(7, floor(o.genome.divNodes * 0.6)));
      const readyBySize = o.nodes.length >= o.genome.divNodes || (o.nodes.length >= 2 && totalOrgMass >= o.genome.divNodes + 1);
      if (
        readyBySize &&
        totalOrgMass >= childNeed + 2 &&
        o.energy >= DIV_ENERGY_COST + 28 + childNeed * 3.0 &&
        organisms.length + newborns.length < basinMaxBodies
      ) {
        let collected = 0;
        const fromGut = min(o.gut, childNeed);
        o.gut -= fromGut;
        o.gutEnergy = o.gut > 0 ? o.gutEnergy * (o.gut / (o.gut + fromGut)) : 0;
        collected += fromGut;

        for (let k = o.nodes.length - 1; k >= 0 && collected < childNeed; k--) {
          while (o.nodes[k].mass > 1 && collected < childNeed) {
            o.nodes[k].mass--;
            collected++;
          }
        }
        while (collected < childNeed && o.nodes.length > 2) {
          const rm = o.nodes.length - 1;
          onNodeSplicedFromOrg(o.id, rm);
          collected += o.nodes[rm].mass;
          o.nodes.pop();
          o.links = o.links.filter((l) => l.a < o.nodes.length && l.b < o.nodes.length);
          o.angles = o.angles.filter((an) => an.center < o.nodes.length && an.a < o.nodes.length && an.b < o.nodes.length);
        }

        if (collected >= 2) {
          const eAvail = max(0, o.energy - DIV_ENERGY_COST);
          const childE = eAvail * 0.50;
          o.energy = eAvail - childE;
          syncMaxEnergy(o);
          o.offspring++;
          o.lastDiv = t;
          births++;
          const nextGen = o.generation + 1;
          if (nextGen > maxGeneration) maxGeneration = nextGen;

          const childGenome =
            mutationMult === 0
              ? cloneGenome(o.genome)
              : mutateGenome(o.genome, seed, t, o.id + births * 31, mutationMult >= 3);
          // Disjoint shadow mutation stream: zero effect on physical RNG or state!
          const childShadow =
            mutationMult === 0
              ? cloneGenome(o.shadow)
              : mutateGenome(o.shadow, seed ^ 0x5a5a5a5a, t, o.id + births * 37, mutationMult >= 3);
          const ang = ((key(seed, t, o.id * 113 + births) & 255) / 255) * 2 * PI;
          const cx = clip(o.nodes[0].x + cos(ang) * 52, 50, MW - 50);
          const cy = clip(o.nodes[0].y + sin(ang) * 42, 50, bedYAtX(cx) - 40);
          const childId = nextSerial();
          // Newborn daughters emerge as soft juveniles (maturity 0.56) and visibly unfurl into full adults!
          const dev = developPhenotype(childGenome, cx, cy, ang, collected, nextNode, 0.56);
          for (const nd of dev.nodes) {
            const fy = bedYAtX(nd.x) - nd.radius - 4;
            if (nd.y > fy) nd.y = fy;
          }
          const child: MorphoOrganism = {
            id: childId,
            parentId: o.id,
            founderId: o.founderId,
            cohortTag: o.cohortTag,
            generation: nextGen,
            born: t,
            genome: childGenome,
            shadow: childShadow,
            nodes: dev.nodes,
            links: dev.links,
            angles: dev.angles,
            energy: min(36 + collected * 16, childE),
            maxEnergy: 36 + collected * 16,
            gut: 0,
            gutEnergy: 0,
            meals: 0,
            offspring: 0,
            phaseClock: o.phaseClock + 1.2,
            turnSignal: 0,
            freqBoost: 1,
            throttle: 1.0,
            hState: 0,
            sigEmit: 0,
            rxActive: false,
            dockActive: false,
            lastThreat: 0,
            lastPrey: 0,
            migrationCooldown: 0,
            speedEma: 0,
            lastMeal: -100,
            lastDiv: t,
            morphClass: "branching",
            trail: [{ x: cx, y: cy }],
          };
          child.morphClass = classifyMorphology(child);
          newborns.push(child);
          pushEvent({ tick: t, kind: "birth", x: cx, y: cy });
        }
      }
    }

    for (const nb of newborns) organisms.push(nb);
    pruneInvalidTethers();
  }

  function step() {
    t++;
    stepEnvironment();
    stepPhysics();
    stepEcology();
    if (t % 24 === 0) {
      lastResidual = totalMatter() - TOTAL_MATTER;
      sampleHistory();
    }
  }

  function check(skipTotalCheck = false): boolean {
    for (let i = 0; i < GN; i++) {
      if (
        !Number.isSafeInteger(dissolvedC0[i]) ||
        dissolvedC0[i] < 0 ||
        !Number.isSafeInteger(anoxicC[i]) ||
        anoxicC[i] < 0 ||
        !Number.isSafeInteger(chemC2[i]) ||
        chemC2[i] < 0 ||
        !Number.isSafeInteger(chemC3[i]) ||
        chemC3[i] < 0 ||
        chemProdC2[i].length !== chemC2[i] ||
        chemProdC3[i].length !== chemC3[i]
      ) {
        throw new Error(`Invalid chemical pool/provenance at t=${t}, cell=${i}`);
      }
    }
    for (let i = 0; i < GX; i++) {
      if (!Number.isSafeInteger(sediment[i]) || sediment[i] < 0 || !Number.isSafeInteger(calcifiedRock[i]) || calcifiedRock[i] < 0) {
        throw new Error(`Invalid bed pool at t=${t}, col=${i}`);
      }
    }
    for (const m of motes) {
      if (!Number.isSafeInteger(m.mass) || m.mass < 1 || !Number.isFinite(m.x) || !Number.isFinite(m.y) || !Number.isFinite(m.vx) || !Number.isFinite(m.vy) || !Number.isFinite(m.energy) || m.energy < 0) {
        throw new Error(`Invalid mote state at t=${t}, id=${m.id}`);
      }
    }
    const orgById = new Map<number, MorphoOrganism>();
    for (const o of organisms) {
      if (o.nodes.length === 0) throw new Error(`Empty organism at t=${t}, id=${o.id}`);
      if (!Number.isSafeInteger(o.gut) || o.gut < 0 || !Number.isFinite(o.energy) || !Number.isFinite(o.gutEnergy) || o.gutEnergy < 0) {
        throw new Error(`Invalid organism inventory at t=${t}, id=${o.id}`);
      }
      orgById.set(o.id, o);
      const n = o.nodes.length;
      for (const nd of o.nodes) {
        const expectedR = max(3.5, nd.targetRadius * nd.maturity);
        if (
          !Number.isSafeInteger(nd.mass) ||
          nd.mass < 1 ||
          !Number.isFinite(nd.x) ||
          !Number.isFinite(nd.y) ||
          !Number.isFinite(nd.vx) ||
          !Number.isFinite(nd.vy) ||
          !Number.isFinite(nd.radius) ||
          nd.radius <= 0 ||
          !Number.isFinite(nd.targetRadius) ||
          nd.targetRadius <= 0 ||
          !Number.isFinite(nd.maturity) ||
          nd.maturity < 0.30 - 1e-9 ||
          nd.maturity > 1.0 + 1e-9 ||
          abs(nd.radius - expectedR) > 1e-5
        ) {
          throw new Error(`Invalid node state at t=${t}, org=${o.id}, node=${nd.id}`);
        }
      }
      for (const l of o.links) {
        if (
          !Number.isSafeInteger(l.a) ||
          !Number.isSafeInteger(l.b) ||
          l.a < 0 ||
          l.a >= n ||
          l.b < 0 ||
          l.b >= n ||
          l.a === l.b ||
          !Number.isFinite(l.restLen) ||
          l.restLen <= 0 ||
          !Number.isFinite(l.targetRestLen) ||
          l.targetRestLen <= 0
        ) {
          throw new Error(`Invalid link index/geometry at t=${t}, org=${o.id}`);
        }
      }
      for (const an of o.angles) {
        if (
          !Number.isSafeInteger(an.center) ||
          !Number.isSafeInteger(an.a) ||
          !Number.isSafeInteger(an.b) ||
          an.center < 0 ||
          an.center >= n ||
          an.a < 0 ||
          an.a >= n ||
          an.b < 0 ||
          an.b >= n
        ) {
          throw new Error(`Invalid angle index at t=${t}, org=${o.id}`);
        }
      }
    }
    const seenPairs = new Set<string>();
    const tetherDeg = new Map<number, number>();
    for (const th of tethers) {
      if (
        !Number.isSafeInteger(th.aId) ||
        !Number.isSafeInteger(th.bId) ||
        !Number.isSafeInteger(th.aNodeIdx) ||
        !Number.isSafeInteger(th.bNodeIdx) ||
        th.aId === th.bId ||
        !Number.isFinite(th.restLen) ||
        th.restLen <= 0
      ) {
        throw new Error(`Invalid tether endpoints/length at t=${t}`);
      }
      const a = orgById.get(th.aId);
      const b = orgById.get(th.bId);
      if (!a || !b) {
        throw new Error(`Dangling tether endpoint at t=${t}: ${th.aId} <-> ${th.bId}`);
      }
      if (th.aNodeIdx < 0 || th.aNodeIdx >= a.nodes.length || th.bNodeIdx < 0 || th.bNodeIdx >= b.nodes.length) {
        throw new Error(`Out-of-bounds tether node index at t=${t}: ${th.aId}[${th.aNodeIdx}] <-> ${th.bId}[${th.bNodeIdx}]`);
      }
      const pk = th.aId < th.bId ? `${th.aId}:${th.bId}` : `${th.bId}:${th.aId}`;
      if (seenPairs.has(pk)) {
        throw new Error(`Duplicate tether pair at t=${t}: ${pk}`);
      }
      seenPairs.add(pk);
      const da = (tetherDeg.get(th.aId) ?? 0) + 1;
      const db = (tetherDeg.get(th.bId) ?? 0) + 1;
      if (da > 2 || db > 2) {
        throw new Error(`Tether degree exceeded 2 at t=${t}`);
      }
      tetherDeg.set(th.aId, da);
      tetherDeg.set(th.bId, db);
    }
    if (!skipTotalCheck) {
      const cur = totalMatter();
      lastResidual = cur - TOTAL_MATTER;
      if (!Number.isSafeInteger(cur) || cur !== TOTAL_MATTER) {
        throw new Error(`MorphoLab matter conservation violation at t=${t}: ${cur} !== ${TOTAL_MATTER}`);
      }
    }
    return true;
  }

  /** Computes a valid rigid-body shift (dx, dy) placing EVERY node inside basin walls & above terrain without deforming any link! */
  function computeRigidPlacement(org: MorphoOrganism, desiredRootX: number): { dx: number; dy: number } | null {
    if (org.nodes.length === 0) return null;
    let dx = desiredRootX - org.nodes[0].x;
    let minX = Infinity,
      maxX = -Infinity;
    for (const nd of org.nodes) {
      const nx = nd.x + dx;
      if (nx - nd.radius < minX) minX = nx - nd.radius;
      if (nx + nd.radius > maxX) maxX = nx + nd.radius;
    }
    if (minX < 14) dx += 14 - minX;
    if (maxX > MW - 14) dx -= maxX - (MW - 14);
    // Verify horizontal span fits cleanly inside [14, MW - 14]
    for (const nd of org.nodes) {
      const nx = nd.x + dx;
      if (nx - nd.radius < 10 || nx + nd.radius > MW - 10) return null;
    }
    let minAllowedDy = -Infinity;
    let maxAllowedDy = Infinity;
    for (const nd of org.nodes) {
      const nx = nd.x + dx;
      const topLim = nd.radius + 16;
      const botLim = bedYAtX(nx) - nd.radius - 6;
      if (topLim > botLim) return null;
      minAllowedDy = max(minAllowedDy, topLim - nd.y);
      maxAllowedDy = min(maxAllowedDy, botLim - nd.y);
    }
    if (minAllowedDy > maxAllowedDy) return null;
    const dy = clip(0, minAllowedDy, maxAllowedDy);
    return { dx, dy };
  }

  /** Lists organisms ready to cross the left/right aperture (does NOT mutate organisms[] so transactional capacity stays exact!). */
  function listMigrantCandidates(): Array<{ dir: -1 | 1; org: MorphoOrganism }> {
    if (!apertureEnabled) return [];
    const out: Array<{ dir: -1 | 1; org: MorphoOrganism }> = [];
    for (let i = 0; i < organisms.length; i++) {
      const o = organisms[i];
      if (o.nodes.length === 0 || o.migrationCooldown > 0) continue;
      const root = o.nodes[0];
      if (root.y < APERTURE_Y_MIN || root.y > APERTURE_Y_MAX) continue;
      if (root.x < 42) out.push({ dir: -1, org: o });
      else if (root.x > MW - 42) out.push({ dir: 1, org: o });
    }
    return out;
  }

  function removeOrganismExact(org: MorphoOrganism): boolean {
    const idx = organisms.indexOf(org);
    if (idx < 0) return false;
    removeTethersForOrg(org.id);
    organisms.splice(idx, 1);
    return true;
  }

  function hasCapacity(): boolean {
    return organisms.length < basinMaxBodies;
  }

  /** Atomically accepts an incoming articulated organism via rigid translation (zero link compression!). */
  function acceptMigrant(org: MorphoOrganism, travelDir: -1 | 1): boolean {
    if (organisms.length >= basinMaxBodies || org.nodes.length === 0) return false;
    const targetRootX = travelDir === 1 ? 66 : MW - 66;
    const shift = computeRigidPlacement(org, targetRootX);
    if (!shift) return false;
    for (const nd of org.nodes) {
      nd.x += shift.dx;
      nd.y += shift.dy;
      nd.anchored = false;
    }
    org.migrationCooldown = 60;
    org.trail = [{ x: org.nodes[0].x, y: org.nodes[0].y }];
    if (org.generation > maxGeneration) maxGeneration = org.generation;
    organisms.push(org);
    pushEvent({ tick: t, kind: "birth", x: org.nodes[0].x, y: org.nodes[0].y });
    return true;
  }

  /** Rigidly reflects a rejected migrant in-place inside its source basin (zero link compression, zero overfill!). */
  function bounceInPlace(org: MorphoOrganism, travelDir: -1 | 1) {
    const targetRootX = travelDir === 1 ? MW - 64 : 64;
    const shift = computeRigidPlacement(org, targetRootX);
    if (shift) {
      for (const nd of org.nodes) {
        nd.x += shift.dx;
        nd.y += shift.dy;
        nd.vx = -nd.vx * 0.5;
      }
    } else {
      for (const nd of org.nodes) nd.vx = -nd.vx * 0.5;
    }
    org.migrationCooldown = 16;
  }

  // ==================== CONSERVED INTERACTIVE SANDBOX & VAULT TOOLS ====================

  function liftNutrients(x: number, y: number): number {
    const gx0 = clip(floor(x / CELL_SIZE), 0, GX - 1);
    let lifted = 0;
    for (let d = 0; d < GX && lifted < 8; d++) {
      const gx = (gx0 + (d % 2 === 0 ? d >> 1 : -(d >> 1) - 1) + GX) % GX;
      while (sediment[gx] > 0 && lifted < 8) {
        sediment[gx]--;
        const r = key(seed, t, nextSerial() + lifted * 37 + gx);
        if (lifted < 5) {
          addMote(
            clip(x + ((r & 127) - 64), 20, MW - 20),
            clip(y + (((r >>> 8) & 127) - 64), 20, bedYAtX(x) - 16),
            (((r >>> 16) & 31) - 16) * 0.12,
            -0.8,
            1,
            18,
            "food",
          );
        } else {
          dissolvedC0[cellIdx(x, y)]++;
        }
        lifted++;
      }
    }
    return lifted;
  }

  function severLink(orgId: number, linkIndex: number): boolean {
    const idx = organisms.findIndex((o) => o.id === orgId);
    if (idx < 0) return false;
    const org = organisms[idx];
    if (linkIndex < 0 || linkIndex >= org.links.length) return false;
    const lk = org.links[linkIndex];
    org.links.splice(linkIndex, 1);
    org.angles = org.angles.filter(
      (an) =>
        !(
          (an.center === lk.a && (an.a === lk.b || an.b === lk.b)) ||
          (an.center === lk.b && (an.a === lk.a || an.b === lk.a))
        ),
    );
    const frags = splitIfDisconnected(org);
    organisms.splice(idx, 1, ...frags);
    return true;
  }

  function severTether(tetherIndex: number): boolean {
    if (tetherIndex < 0 || tetherIndex >= tethers.length) return false;
    const th = tethers[tetherIndex];
    const a = organisms.find((o) => o.id === th.aId);
    const b = organisms.find((o) => o.id === th.bId);
    tethers.splice(tetherIndex, 1);
    if (a && b && th.aNodeIdx < a.nodes.length && th.bNodeIdx < b.nodes.length) {
      pushEvent({
        tick: t,
        kind: "split",
        x: (a.nodes[th.aNodeIdx].x + b.nodes[th.bNodeIdx].x) * 0.5,
        y: (a.nodes[th.aNodeIdx].y + b.nodes[th.bNodeIdx].y) * 0.5,
      });
    }
    return true;
  }

  function sculptTerrain(x: number, deltaH: number) {
    const gx0 = clip(floor(x / CELL_SIZE), 0, GX - 1);
    for (let dx = -2; dx <= 2; dx++) {
      const gx = gx0 + dx;
      if (gx < 0 || gx >= GX) continue;
      const w = 1 - abs(dx) / 3;
      baseBed[gx] = clip(baseBed[gx] + deltaH * w, 30, 420);
    }
  }

  /** The genome a studio edit makes from `src`. Reads only `src` and the fixed seed, tick and body id. */
  function editedGenome(src: MorphoGenome, patch: MorphoMutatePatch, orgId: number): MorphoGenome {
    let g = cloneGenome(src);
    if (patch.radialize) {
      for (const e of g.edges) {
        e.symmetry =
          e.symmetry === "single"
            ? "bilateral"
            : e.symmetry === "bilateral"
              ? "radial3"
              : e.symmetry === "radial3"
                ? "radial4"
                : e.symmetry === "radial4"
                  ? "radial5"
                  : "single";
      }
    }
    if (patch.addLimb) {
      if (g.nodes.length < 8) {
        const idx = g.nodes.length;
        g.nodes.push({
          role: patch.addLimb,
          size: 1.05,
          phase: idx * 1.1,
          amp: patch.addLimb === "muscle" ? 0.36 : 0.24,
          buoy: patch.addLimb === "anchor" ? -0.55 : patch.addLimb === "photo" ? 0.25 : 0,
          chemKey: g.chemKey,
        });
        g.edges.push({
          from: 0,
          to: idx,
          angle: 1.2,
          dist: 1.32,
          symmetry: "bilateral",
          repeat: 2,
          angleStep: 0.14,
          taper: 0.88,
          stiffness: 0.46,
          active: true,
        });
        g.divNodes = min(15, max(g.divNodes, g.nodes.length + 2));
      } else {
        g.nodes[g.nodes.length - 1].role = patch.addLimb;
      }
    }
    if (patch.crankMuscles) {
      g.baseFreq = clip(g.baseFreq + 0.04, 0.08, 0.34);
      for (const nd of g.nodes) nd.amp = clip(nd.amp + 0.08, 0.12, 0.42);
      for (const e of g.edges) e.active = true;
    }
    if (patch.randomMutate) {
      g = mutateGenome(g, seed, t, orgId + 99, true);
    }
    if (patch.boostSymbio) {
      const sy = g.symbio ?? (g.symbio = defaultSymbio(seed + orgId, true));
      sy.dockAff = 3;
      sy.dockMode = 1; // hetero multi-species compound consortium!
      sy.shareE = max(2, sy.shareE);
      sy.shareM = max(2, sy.shareM);
      const mt = g.metab ?? (g.metab = defaultMetab(seed + orgId, true));
      mt.rxRate = max(2, mt.rxRate);
    }
    return g;
  }

  function mutateBodyPlan(orgId: number, patch: MorphoMutatePatch): boolean {
    const org = organisms.find((o) => o.id === orgId);
    if (!org || org.nodes.length === 0) return false;
    const g = editedGenome(org.genome, patch, org.id);
    // A hand edit is not selection: the neutral shadow takes the same edit, so the live-minus-shadow gap ignores it.
    org.shadow = editedGenome(org.shadow, patch, org.id);

    // Non-structural symbiosis/metabolism edit updates genome in-place without bypassing paid juvenile maturation!
    const structuralEdit = Boolean(patch.radialize || patch.addLimb || patch.crankMuscles || patch.randomMutate);
    if (!structuralEdit) {
      org.genome = g;
      return true;
    }

    let cx = 0,
      cy = 0,
      totalNodeMass = 0;
    const oldMaturities = org.nodes.map((nd) => nd.maturity);
    let minOldMat = 1.0;
    for (const nd of org.nodes) {
      cx += nd.x;
      cy += nd.y;
      totalNodeMass += nd.mass;
      if (nd.maturity < minOldMat) minOldMat = nd.maturity;
    }
    cx /= org.nodes.length;
    cy /= org.nodes.length;
    const dev = developPhenotype(g, cx, cy, 0, totalNodeMass, nextNode);
    for (let i = 0; i < dev.nodes.length; i++) {
      const nd = dev.nodes[i];
      const m = i < oldMaturities.length ? oldMaturities[i] : min(0.32, minOldMat);
      nd.maturity = clip(m, 0.30, 1.0);
      nd.radius = max(3.5, nd.targetRadius * nd.maturity);
      const fy = bedYAtX(nd.x) - nd.radius - 4;
      if (nd.y > fy) nd.y = fy;
    }
    for (const l of dev.links) {
      const na = dev.nodes[l.a],
        nb = dev.nodes[l.b];
      const minMat = min(na.maturity, nb.maturity);
      l.restLen = max(na.radius + nb.radius + 1.5, l.targetRestLen * (0.42 + 0.58 * minMat));
    }
    removeTethersForOrg(org.id);
    org.genome = g;
    org.nodes = dev.nodes;
    org.links = dev.links;
    org.angles = dev.angles;
    org.morphClass = classifyMorphology(org);
    return true;
  }

  /** Spawns a saved/imported MorphoGenome blueprint at (x, y) using conserved matter from anywhere in this basin, sediment under (x, y) first (atomic & validated)! */
  function spawnBlueprint(genome: MorphoGenome, x: number, y: number, desiredMass = 6): number | null {
    if (organisms.length >= basinMaxBodies) return null;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(desiredMass)) return null;
    if (!genome || !Array.isArray(genome.nodes) || genome.nodes.length === 0 || !Array.isArray(genome.edges)) {
      return null;
    }
    const need = clip(round(desiredMass), 2, MAX_NODES_PER_BODY);
    const cx = clip(x, 60, MW - 60);
    const cy = clip(y, 60, bedYAtX(cx) - 45);

    // Dry-run phenotype development BEFORE withdrawing any matter!
    const dryDev = developPhenotype(genome, cx, cy, 0, need, () => 0);
    if (dryDev.nodes.length === 0) return null;
    const dryMass = dryDev.nodes.reduce((a, nd) => a + nd.mass, 0);
    if (!Number.isSafeInteger(dryMass) || dryMass !== need) return null;

    let avail = 0;
    for (let i = 0; i < GX; i++) avail += sediment[i];
    for (let i = 0; i < GN; i++) avail += dissolvedC0[i];
    if (avail < need) return null;

    let rem = need;
    const gx0 = clip(floor(cx / CELL_SIZE), 0, GX - 1);
    for (let k = 0; k < GX && rem > 0; k++) {
      const gx = (gx0 + k) % GX;
      const take = min(rem, sediment[gx]);
      sediment[gx] -= take;
      rem -= take;
    }
    for (let i = 0; i < GN && rem > 0; i++) {
      const take = min(rem, dissolvedC0[i]);
      dissolvedC0[i] -= take;
      rem -= take;
    }
    const created = spawnOrganism(genome, cx, cy, need, 0, 0, 0, 74);
    return created.id;
  }

  function cloneCreature(orgId: number): number | null {
    const src = organisms.find((o) => o.id === orgId);
    if (!src || organisms.length >= basinMaxBodies) return null;
    const need = max(2, src.nodes.reduce((a, nd) => a + nd.mass, 0));
    const cx = clip(src.nodes[0].x + 65, 60, MW - 60);
    const cy = clip(src.nodes[0].y - 35, 60, bedYAtX(cx) - 40);
    const cid = spawnBlueprint(src.genome, cx, cy, need);
    if (cid !== null) {
      const created = organisms.find((o) => o.id === cid);
      if (created) {
        created.parentId = src.id;
        created.founderId = src.founderId;
        created.generation = src.generation;
        created.shadow = cloneGenome(src.shadow);
      }
    }
    return cid;
  }

  /** Returns the top living evolutionary clades (grouped by founder + morphClass) for the Hall of Species! */
  function getTopClades(limit = 4): MorphoCladeSummary[] {
    const map = new Map<string, { list: MorphoOrganism[]; morphClass: MorphoOrganism["morphClass"] }>();
    for (const o of organisms) {
      const k = `${o.founderId}:${o.morphClass}`;
      let entry = map.get(k);
      if (!entry) {
        entry = { list: [], morphClass: o.morphClass };
        map.set(k, entry);
      }
      entry.list.push(o);
    }
    const sorted = [...map.entries()].sort((a, b) => b[1].list.length - a[1].list.length).slice(0, limit);
    return sorted.map(([k, entry]) => {
      const list = entry.list;
      let maxG = 0,
        nSum = 0,
        spSum = 0;
      let rep = list[0];
      for (const o of list) {
        if (o.generation > maxG) maxG = o.generation;
        nSum += o.nodes.length;
        spSum += o.speedEma;
        if (o.nodes.length > rep.nodes.length) rep = o;
      }
      const domRole = (() => {
        const rc: Record<CellRole, number> = { photo: 0, muscle: 0, jaw: 0, sensor: 0, armor: 0, anchor: 0 };
        for (const nd of rep.nodes) rc[nd.role]++;
        return (Object.entries(rc).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "photo") as CellRole;
      })();
      const titleMap: Record<CellRole, string> = {
        photo: "Sun-Frond",
        muscle: "Wave-Pulse",
        jaw: "Fang-Hunter",
        sensor: "Scout",
        armor: "Carapace",
        anchor: "Vent-Grip",
      };
      return {
        key: k,
        label: `${entry.morphClass[0].toUpperCase()}${entry.morphClass.slice(1)} ${titleMap[domRole]}`,
        morphClass: entry.morphClass,
        count: list.length,
        maxGen: maxG,
        meanNodes: nSum / list.length,
        meanSpeed: spSum / list.length,
        rep,
      };
    });
  }

  function snapshotCohort(label: string): MorphoCohortSnapshot {
    const want = min(16, organisms.length);
    const samples: Array<{ genome: MorphoGenome }> = [];
    let nSum = 0;
    for (let k = 0; k < want; k++) {
      const idx = floor((k * organisms.length) / want);
      const o = organisms[idx];
      samples.push({ genome: cloneGenome(o.genome) });
      nSum += o.nodes.length;
    }
    return {
      label,
      day: t / 480,
      tick: t,
      meanNodes: want > 0 ? nSum / want : 0,
      maxGen: maxGeneration,
      samples,
    };
  }

  function cohortMass(tag: number): number {
    let s = 0;
    for (const o of organisms) {
      if (o.cohortTag === tag) {
        s += o.gut;
        for (const nd of o.nodes) s += nd.mass;
      }
    }
    return s;
  }

  function cohortCount(tag: number): number {
    let s = 0;
    for (const o of organisms) if (o.cohortTag === tag) s++;
    return s;
  }

  function metrics() {
    let totalNodes = 0,
      speedSum = 0,
      throttleSum = 0,
      signalingCount = 0,
      maturitySum = 0;
    const classCounts: Record<MorphoOrganism["morphClass"], number> = {
      radial: 0,
      bilateral: 0,
      serpentine: 0,
      branching: 0,
      sessile: 0,
    };
    const roleCounts: Record<CellRole, number> = {
      photo: 0,
      muscle: 0,
      jaw: 0,
      sensor: 0,
      armor: 0,
      anchor: 0,
    };
    const liveVecs: number[][] = [];
    const shadowVecs: number[][] = [];
    for (const o of organisms) {
      totalNodes += o.nodes.length;
      speedSum += o.speedEma;
      throttleSum += o.throttle;
      if (o.sigEmit > 0.1) signalingCount++;
      classCounts[o.morphClass]++;
      for (const nd of o.nodes) {
        roleCounts[nd.role]++;
        maturitySum += nd.maturity;
      }
      liveVecs.push(genomeTraitVector(o.genome));
      shadowVecs.push(genomeTraitVector(o.shadow));
    }
    const liveDisparity = meanPairwiseDisparity(liveVecs);
    const shadowDisparity = meanPairwiseDisparity(shadowVecs);
    const liveShift = centroidShiftDistance(liveVecs, founderCentroid);
    const shadowShift = centroidShiftDistance(shadowVecs, founderCentroid);

    let morphEntropy = 0;
    const tot = max(1, organisms.length);
    for (const c of Object.values(classCounts)) {
      if (c > 0) {
        const p = c / tot;
        morphEntropy -= p * Math.log2(p);
      }
    }
    let totalCalc = 0;
    for (let i = 0; i < GX; i++) totalCalc += calcifiedRock[i];
    let c0Sum = 0,
      c1Sum = 0,
      c2Sum = 0,
      c3Sum = 0;
    for (let i = 0; i < GN; i++) {
      c0Sum += dissolvedC0[i];
      c1Sum += anoxicC[i];
      c2Sum += chemC2[i];
      c3Sum += chemC3[i];
    }
    let heteroTetherCount = 0,
      kinTetherCount = 0;
    for (const th of tethers) {
      if (th.hetero) heteroTetherCount++;
      else kinTetherCount++;
    }

    return {
      t,
      day: t / 480,
      preset,
      biomeId: biome.id,
      biomeLabel: biome.label,
      apertureEnabled,
      pop: organisms.length,
      totalNodes,
      meanNodes: organisms.length > 0 ? totalNodes / organisms.length : 0,
      meanMaturity: totalNodes > 0 ? maturitySum / totalNodes : 1,
      meanSpeed: organisms.length > 0 ? speedSum / organisms.length : 0,
      meanThrottle: organisms.length > 0 ? throttleSum / organisms.length : 0,
      signalingCount,
      tetherCount: tethers.length,
      heteroTetherCount,
      kinTetherCount,
      totalTethersFormed,
      totalSymbioE,
      totalSymbioM,
      totalEnzymeRx,
      totalCrossFeeds,
      chemTotals: [c0Sum, c1Sum, c2Sum, c3Sum] as [number, number, number, number],
      liveDisparity,
      shadowDisparity,
      adaptiveDisparity: liveDisparity - shadowDisparity,
      liveShift,
      shadowShift,
      adaptiveShift: liveShift - shadowShift,
      maxGeneration,
      births,
      deaths,
      totalBites,
      totalSplits,
      totalStings,
      totalCalcifications,
      calcifiedRockTotal: totalCalc,
      morphEntropy,
      classCounts,
      roleCounts,
      totalMatter: TOTAL_MATTER,
      matterResidual: lastResidual,
      dayPhase: 0.62 + 0.38 * sin((t * 2 * PI) / 480),
      sunFocusX: sunFocusX(),
      activeVentIdx: activeVentIndex(),
      mutationMult,
      sunMult,
    };
  }

  return {
    step,
    check,
    totalMatter,
    metrics,
    bedYAtX,
    liftNutrients,
    severLink,
    severTether,
    sculptTerrain,
    mutateBodyPlan,
    spawnBlueprint,
    cloneCreature,
    getTopClades,
    snapshotCohort,
    cohortMass,
    cohortCount,
    listMigrantCandidates,
    removeOrganismExact,
    hasCapacity,
    acceptMigrant,
    bounceInPlace,
    addChemUnit,
    takeChemUnit,
    seedChemFromC0,
    setMutationMult(m: number) { mutationMult = m; },
    setSunMult(s: number) { sunMult = s; },
    organisms,
    tethers,
    motes,
    dissolvedC0,
    anoxicC,
    chemC2,
    chemC3,
    oxygen,
    baseBed,
    calcifiedRock,
    ventCols,
    recentEvents,
    history,
    biome,
    get t() { return t; },
    get totalMatterConst() { return TOTAL_MATTER; },
    get preset() { return preset; },
    get seed() { return seed; },
  };
}

export type MorphoBasin = ReturnType<typeof morpholab>;

export interface BasinSummary {
  index: number;
  id: BiomeId;
  label: string;
  pop: number;
  maxGen: number;
  morphEntropy: number;
  adaptiveShift: number;
  meanThrottle: number;
  dominantClass: MorphoOrganism["morphClass"];
}

/**
 * 3-Basin Morpho-Archipelago: connects 3 physically distinct biomes in a conserved ring
 * (Basin 0: Sunlit Pelagic Gyre <-> Basin 1: Calcifying Reef Shallows <-> Basin 2: Dark Anoxic Vent Trench)
 * with physical migration apertures, globally unique IDs, and exact integer matter conservation across all 3 basins!
 */
export function morphoArchipelago(seed: number, options: { noMutation?: boolean } = {}) {
  let globalSerial = 0;
  let globalNodeSerial = 0;
  const idAlloc: IdAllocator = {
    nextSerial: () => ++globalSerial,
    nextNode: () => ++globalNodeSerial,
  };

  // All 3 basins start from the EXACT SAME shared founder genome pool (independent environmental seeds) — every divergence is pure emergent selection!
  const sharedFounders: MorphoGenome[] = Array.from({ length: 38 }, (_, k) =>
    makeArchetypeGenome(1 + (k % 5), seed + k * 97),
  );
  const basins: MorphoBasin[] = ARCHIPELAGO_BIOMES.map((biome, bi) =>
    morpholab(seed + bi * 1009, {
      preset: "archipelago",
      biome,
      apertureEnabled: true,
      idAlloc,
      sharedFounders,
      noMutation: options.noMutation,
    }),
  );

  const GLOBAL_TOTAL_MATTER = basins.reduce((s, b) => s + b.totalMatter(), 0);
  let activeBasinIdx = 0;
  let totalMigrations = 0;
  let lastGlobalResidual = 0;

  function totalMatter(): number {
    return basins[0].totalMatter() + basins[1].totalMatter() + basins[2].totalMatter();
  }

  function step() {
    for (let bi = 0; bi < 3; bi++) basins[bi].step();

    // Transactional cross-basin physical migration: only move an organism when destination has free capacity & valid rigid placement (never overfills any basin!)
    const candidates: Array<{ src: number; dst: number; dir: -1 | 1; org: MorphoOrganism }> = [];
    for (let bi = 0; bi < 3; bi++) {
      for (const m of basins[bi].listMigrantCandidates()) {
        const dst = (bi + (m.dir === 1 ? 1 : 2)) % 3;
        candidates.push({ src: bi, dst, dir: m.dir, org: m.org });
      }
    }
    for (const p of candidates) {
      if (basins[p.dst].hasCapacity() && basins[p.dst].acceptMigrant(p.org, p.dir)) {
        basins[p.src].removeOrganismExact(p.org);
        totalMigrations++;
      } else {
        basins[p.src].bounceInPlace(p.org, p.dir);
      }
    }

    // Conserved dissolved chemical exchange across adjacent aperture wall cells (every 4 ticks)
    const tickNow = basins[0].t;
    if ((tickNow & 3) === 0) {
      const gyMin = clip(floor(APERTURE_Y_MIN / CELL_SIZE), 0, GY - 1);
      const gyMax = clip(floor(APERTURE_Y_MAX / CELL_SIZE), 0, GY - 1);
      for (let bi = 0; bi < 3; bi++) {
        const bA = basins[bi];
        const bB = basins[(bi + 1) % 3];
        for (let gy = gyMin; gy <= gyMax; gy++) {
          const iRight = GX - 1 + GX * gy;
          const iLeft = 0 + GX * gy;
          if (bA.dissolvedC0[iRight] > bB.dissolvedC0[iLeft] + 1) {
            bA.dissolvedC0[iRight]--;
            bB.dissolvedC0[iLeft]++;
          } else if (bB.dissolvedC0[iLeft] > bA.dissolvedC0[iRight] + 1) {
            bB.dissolvedC0[iLeft]--;
            bA.dissolvedC0[iRight]++;
          }
          if (bA.anoxicC[iRight] > bB.anoxicC[iLeft] + 1) {
            bA.anoxicC[iRight]--;
            bB.anoxicC[iLeft]++;
          } else if (bB.anoxicC[iLeft] > bA.anoxicC[iRight] + 1) {
            bB.anoxicC[iLeft]--;
            bA.anoxicC[iRight]++;
          }
          if (bA.chemC2[iRight] > bB.chemC2[iLeft] + 1) {
            const pId = bA.takeChemUnit(2, iRight);
            if (pId !== null) bB.addChemUnit(2, iLeft, pId);
          } else if (bB.chemC2[iLeft] > bA.chemC2[iRight] + 1) {
            const pId = bB.takeChemUnit(2, iLeft);
            if (pId !== null) bA.addChemUnit(2, iRight, pId);
          }
          if (bA.chemC3[iRight] > bB.chemC3[iLeft] + 1) {
            const pId = bA.takeChemUnit(3, iRight);
            if (pId !== null) bB.addChemUnit(3, iLeft, pId);
          } else if (bB.chemC3[iLeft] > bA.chemC3[iRight] + 1) {
            const pId = bB.takeChemUnit(3, iLeft);
            if (pId !== null) bA.addChemUnit(3, iRight, pId);
          }
        }
      }
    }

    if (tickNow % 24 === 0) {
      lastGlobalResidual = totalMatter() - GLOBAL_TOTAL_MATTER;
    }
  }

  function check(): boolean {
    const seenOrgIds = new Set<number>();
    const seenNodeIds = new Set<number>();
    for (let bi = 0; bi < 3; bi++) {
      basins[bi].check(true);
      const cap = basins[bi].biome.maxBodies ?? MAX_BODIES;
      if (basins[bi].organisms.length > cap) {
        throw new Error(`Archipelago basin ${bi} exceeded capacity: ${basins[bi].organisms.length} > ${cap}`);
      }
      for (const o of basins[bi].organisms) {
        if (seenOrgIds.has(o.id)) {
          throw new Error(`Duplicate global organism id ${o.id} across archipelago basins!`);
        }
        seenOrgIds.add(o.id);
        for (const nd of o.nodes) {
          if (seenNodeIds.has(nd.id)) {
            throw new Error(`Duplicate global node id ${nd.id} across archipelago basins!`);
          }
          seenNodeIds.add(nd.id);
        }
      }
    }
    const cur = totalMatter();
    lastGlobalResidual = cur - GLOBAL_TOTAL_MATTER;
    if (!Number.isSafeInteger(cur) || cur !== GLOBAL_TOTAL_MATTER) {
      throw new Error(`Archipelago global matter conservation violation: ${cur} !== ${GLOBAL_TOTAL_MATTER}`);
    }
    return true;
  }

  function basinSummaries(): BasinSummary[] {
    return basins.map((b, index) => {
      const m = b.metrics();
      let dom: MorphoOrganism["morphClass"] = "branching";
      let best = -1;
      for (const [k, v] of Object.entries(m.classCounts)) {
        if (v > best) {
          best = v;
          dom = k as MorphoOrganism["morphClass"];
        }
      }
      return {
        index,
        id: b.biome.id,
        label: b.biome.label,
        pop: m.pop,
        maxGen: m.maxGeneration,
        morphEntropy: m.morphEntropy,
        adaptiveShift: m.adaptiveShift,
        meanThrottle: m.meanThrottle,
        dominantClass: dom,
      };
    });
  }

  const curBasin = () => basins[activeBasinIdx];

  return {
    isArchipelago: true as const,
    basins,
    step,
    check,
    totalMatter,
    basinSummaries,
    setActiveBasin(idx: number) {
      activeBasinIdx = clip(floor(idx), 0, 2);
    },
    get activeBasinIndex() { return activeBasinIdx; },
    get totalMigrations() { return totalMigrations; },
    snapshotBasin(idx: number, label?: string) {
      const bi = clip(floor(idx), 0, 2);
      return basins[bi].snapshotCohort(label ?? basins[bi].biome.label);
    },
    metrics() {
      const m = curBasin().metrics();
      return {
        ...m,
        totalMatter: GLOBAL_TOTAL_MATTER,
        matterResidual: lastGlobalResidual,
        totalPopAllBasins: basins[0].organisms.length + basins[1].organisms.length + basins[2].organisms.length,
        totalMigrations,
      };
    },
    bedYAtX(x: number) { return curBasin().bedYAtX(x); },
    liftNutrients(x: number, y: number) { return curBasin().liftNutrients(x, y); },
    severLink(orgId: number, linkIndex: number) { return curBasin().severLink(orgId, linkIndex); },
    severTether(tetherIndex: number) { return curBasin().severTether(tetherIndex); },
    sculptTerrain(x: number, deltaH: number) { curBasin().sculptTerrain(x, deltaH); },
    mutateBodyPlan(orgId: number, patch: MorphoMutatePatch) { return curBasin().mutateBodyPlan(orgId, patch); },
    spawnBlueprint(genome: MorphoGenome, x: number, y: number, desiredMass = 6) {
      return curBasin().spawnBlueprint(genome, x, y, desiredMass);
    },
    cloneCreature(orgId: number) { return curBasin().cloneCreature(orgId); },
    getTopClades(limit = 4) { return curBasin().getTopClades(limit); },
    snapshotCohort(label: string) { return curBasin().snapshotCohort(label); },
    setMutationMult(m: number) { for (const b of basins) b.setMutationMult(m); },
    setSunMult(s: number) { for (const b of basins) b.setSunMult(s); },
    get organisms() { return curBasin().organisms; },
    get tethers() { return curBasin().tethers; },
    get motes() { return curBasin().motes; },
    get dissolvedC0() { return curBasin().dissolvedC0; },
    get anoxicC() { return curBasin().anoxicC; },
    get chemC2() { return curBasin().chemC2; },
    get chemC3() { return curBasin().chemC3; },
    get oxygen() { return curBasin().oxygen; },
    get baseBed() { return curBasin().baseBed; },
    get calcifiedRock() { return curBasin().calcifiedRock; },
    get ventCols() { return curBasin().ventCols; },
    get recentEvents() { return curBasin().recentEvents; },
    get history() { return curBasin().history; },
    get biome() { return curBasin().biome; },
    get t() { return basins[0].t; },
    get totalMatterConst() { return GLOBAL_TOTAL_MATTER; },
    get preset(): MorphoPreset { return "archipelago"; },
    get seed() { return seed; },
  };
}

export type MorphoWorld = MorphoBasin | ReturnType<typeof morphoArchipelago>;

/** Non-blocking paired slot-swapped Morpho-Duel runner (exact common-garden starting mass, frozen mutation). */
export function createMorphoDuelRunner(
  seed: number,
  snapA: MorphoCohortSnapshot,
  snapB: MorphoCohortSnapshot,
  ticks = 960,
  biome?: BiomeConfig,
) {
  const safeSeed = Number.isFinite(seed) ? round(seed) : 7001;
  const safeTicks = Number.isFinite(ticks) ? max(1, floor(ticks)) : 960;
  const nEach = min(14, snapA.samples.length, snapB.samples.length);
  const sampleEvery = max(1, floor(safeTicks / 20));
  const buildHalf = (swapped: boolean) => {
    const customOrganisms: Array<{ x: number; y: number; mass: number; genome: MorphoGenome; cohortTag: number }> = [];
    for (let k = 0; k < nEach; k++) {
      const slot0 = k * 2,
        slot1 = k * 2 + 1;
      const posOf = (sl: number) => {
        const r = key(safeSeed, 0, 5000 + sl);
        return {
          x: 160 + ((r & 1023) / 1024) * (MW - 320),
          y: 160 + (((r >>> 10) & 1023) / 1024) * (MH - 440),
        };
      };
      const p0 = posOf(slot0),
        p1 = posOf(slot1);
      if (!swapped) {
        customOrganisms.push({ ...p0, mass: 5, genome: cloneGenome(snapA.samples[k].genome), cohortTag: +1 });
        customOrganisms.push({ ...p1, mass: 5, genome: cloneGenome(snapB.samples[k].genome), cohortTag: -1 });
      } else {
        customOrganisms.push({ ...p0, mass: 5, genome: cloneGenome(snapB.samples[k].genome), cohortTag: -1 });
        customOrganisms.push({ ...p1, mass: 5, genome: cloneGenome(snapA.samples[k].genome), cohortTag: +1 });
      }
    }
    return morpholab(safeSeed, { preset: "cambrian", biome, noMutation: true, customOrganisms });
  };

  let halfIdx = 0;
  let stepInHalf = 0;
  let arena = nEach > 0 ? buildHalf(false) : null;
  const hTimeline: Array<Array<{ day: number; shareA: number; popA: number; popB: number }>> = [[], []];
  const hShares = [0.5, 0.5];
  const hMassA = [0, 0];
  const hMassB = [0, 0];
  let finalFrame: MorphoDuelResult["finalFrame"] = [];
  let done = nEach === 0;

  function stepChunk(maxSteps: number): { done: boolean; progress: number; result?: MorphoDuelResult } {
    if (done || !arena) {
      return {
        done: true,
        progress: 1,
        result: {
          labelA: snapA.label,
          labelB: snapB.label,
          shareA: 0.5 * (hShares[0] + hShares[1]),
          shareSwap1: hShares[0],
          shareSwap2: hShares[1],
          massA: hMassA[0] + hMassA[1],
          massB: hMassB[0] + hMassB[1],
          timeline: hTimeline[0].map((pt, idx) => ({
            day: pt.day,
            shareA: 0.5 * (pt.shareA + (hTimeline[1][idx]?.shareA ?? pt.shareA)),
            popA: round(0.5 * (pt.popA + (hTimeline[1][idx]?.popA ?? pt.popA))),
            popB: round(0.5 * (pt.popB + (hTimeline[1][idx]?.popB ?? pt.popB))),
          })),
          finalFrame,
        },
      };
    }
    const budget = Number.isFinite(maxSteps) ? max(0, floor(maxSteps)) : 0;
    let steps = 0;
    while (steps < budget && !done) {
      arena.step();
      stepInHalf++;
      steps++;
      if (stepInHalf % sampleEvery === 0 || stepInHalf === safeTicks) {
        const mA = arena.cohortMass(+1),
          mB = arena.cohortMass(-1);
        hTimeline[halfIdx].push({
          day: stepInHalf / 480,
          shareA: mA + mB > 0 ? mA / (mA + mB) : 0.5,
          popA: arena.cohortCount(+1),
          popB: arena.cohortCount(-1),
        });
      }
      if (stepInHalf >= safeTicks) {
        arena.check();
        const mA = arena.cohortMass(+1),
          mB = arena.cohortMass(-1);
        hShares[halfIdx] = mA + mB > 0 ? mA / (mA + mB) : 0.5;
        hMassA[halfIdx] = mA;
        hMassB[halfIdx] = mB;
        if (halfIdx === 0) {
          finalFrame = arena.organisms
            .filter((o) => o.nodes.length > 0)
            .map((o) => ({
              x: o.nodes[0].x / MW,
              y: o.nodes[0].y / MH,
              r: 3 + o.nodes.length * 0.45,
              cohort: (o.cohortTag >= 0 ? 1 : -1) as 1 | -1,
            }));
          halfIdx = 1;
          stepInHalf = 0;
          arena = buildHalf(true);
        } else {
          done = true;
        }
      }
    }
    const progress = done ? 1 : (halfIdx * safeTicks + stepInHalf) / (2 * safeTicks);
    return done ? stepChunk(0) : { done: false, progress };
  }
  return { stepChunk };
}

export function runMorphoDuel(
  seed: number,
  snapA: MorphoCohortSnapshot,
  snapB: MorphoCohortSnapshot,
  ticks = 960,
  biome?: BiomeConfig,
): MorphoDuelResult {
  const safeTicks = Number.isFinite(ticks) ? max(1, floor(ticks)) : 960;
  const runner = createMorphoDuelRunner(seed, snapA, snapB, safeTicks, biome);
  let out = runner.stepChunk(safeTicks * 2 + 10);
  while (!out.done) out = runner.stepChunk(safeTicks * 2 + 10);
  return out.result!;
}
