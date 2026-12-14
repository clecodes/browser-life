import { key, clip } from "../tidepool/water.ts";

export type CellRole = "photo" | "muscle" | "jaw" | "sensor" | "armor" | "anchor";
export type SymmetryKind = "single" | "bilateral" | "radial3" | "radial4" | "radial5";
export type MorphoPreset =
  | "cambrian"
  | "abyss_jellies"
  | "benthic_reef"
  | "arms_race"
  | "primordial";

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

export interface MorphoGenome {
  nodes: GeneNode[];
  edges: GeneEdge[];
  baseFreq: number; // 0.08 .. 0.34 rad/tick
  divNodes: number; // target node count before budding/division (3..15)
  sensorGain: number; // -2.0 .. +2.0 steering turn modulation from sensor nodes
  lightGain: number; // -1.5 .. +1.5 phototaxis modulation
  chemKey: number; // 0..15 organism-level chemical tag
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
  stiffness: number;
  active: boolean;
  phase: number;
  amp: number;
  lastStrain: number;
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
  kind: "bite" | "split" | "calcify" | "birth" | "vent" | "sting";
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
  cambrian: {
    label: "Cambrian Explosion",
    short: "Radiating Proto-Forms",
    blurb:
      "Drifting sunbeams, erupting anoxic vents, and 5 proto-body plans drive perpetual multi-generation radiation across radial, bilateral, serpentine, branching, and sessile niches.",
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

export function cloneGenome(g: MorphoGenome): MorphoGenome {
  return {
    ...g,
    nodes: g.nodes.map((n) => ({ ...n })),
    edges: g.edges.map((e) => ({ ...e })),
  };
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
): { nodes: PhysNode[]; links: PhysLink[]; angles: PhysAngle[] } {
  const nodes: PhysNode[] = [];
  const links: PhysLink[] = [];
  const angles: PhysAngle[] = [];
  if (genome.nodes.length === 0 || budgetMass < 1) return { nodes, links, angles };

  const maxNodes = min(MAX_NODES_PER_BODY, max(1, floor(budgetMass)));
  const rootG = genome.nodes[0];
  const rootR = round(10.5 * clip(rootG.size, 0.65, 1.65));
  nodes.push({
    id: nextNodeId(),
    geneIdx: 0,
    role: rootG.role,
    x: cx,
    y: cy,
    vx: 0,
    vy: 0,
    radius: rootR,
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
          const childR = max(6, round(10.0 * clip(targetG.size * curScale, 0.55, 1.6)));
          const restLen = max(pNode.radius + childR + 3, (pNode.radius + childR) * clip(edge.dist, 1.05, 2.2));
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
    };
  }
  if (kind === 2) {
    // Fast Serpentine Fang-Eel Predator (pure RFT wave propulsion + prey-seeking sensor!)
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

export interface MorphoLabOptions {
  preset?: MorphoPreset;
  noMutation?: boolean;
  customOrganisms?: Array<{ x: number; y: number; mass: number; genome: MorphoGenome; cohortTag?: number }>;
}

export function morpholab(seed: number, options: MorphoLabOptions = {}) {
  const preset: MorphoPreset = options.preset ?? "cambrian";

  const dissolvedC0 = new Int32Array(GN);
  const dissolvedNext = new Int32Array(GN);
  const anoxicC = new Int32Array(GN);
  const anoxicNext = new Int32Array(GN);
  const oxygen = new Float32Array(GN);
  const shade = new Float32Array(GN);
  const sediment = new Int32Array(GX);
  const calcifiedRock = new Int32Array(GX);
  const baseBed = new Float32Array(GX);
  const ventCols: number[] = [];

  for (let gx = 0; gx < GX; gx++) {
    const f = gx / (GX - 1);
    const rugged =
      preset === "benthic_reef"
        ? 110 + 95 * sin(f * PI * 5.2 + seed) + 52 * cos(f * PI * 11.4) + 34 * sin(f * PI * 21)
        : preset === "abyss_jellies"
          ? 52 + 28 * sin(f * PI * 3.5 + seed)
          : 78 + 56 * sin(f * PI * 4.4 + seed) + 32 * cos(f * PI * 9.5);
    baseBed[gx] = clip(round(rugged), 38, 290);
    sediment[gx] = preset === "benthic_reef" ? 28 : 24;
    calcifiedRock[gx] = 0;
  }

  for (const frac of [0.20, 0.50, 0.80]) {
    ventCols.push(clip(round(frac * (GX - 1)), 2, GX - 3));
  }

  for (let gy = 0; gy < GY; gy++) {
    for (let gx = 0; gx < GX; gx++) {
      const idx = gx + GX * gy;
      const depthFrac = gy / (GY - 1);
      dissolvedC0[idx] = depthFrac < 0.7 ? 2 : 1;
      anoxicC[idx] = depthFrac > 0.65 ? 2 : 0;
      oxygen[idx] = clip(1.0 - depthFrac * 0.75, 0.12, 1.0);
    }
  }

  let t = 0;
  let serial = 0;
  let nodeSerial = 0;
  let births = 0;
  let deaths = 0;
  let totalBites = 0;
  let totalSplits = 0;
  let totalStings = 0;
  let totalCalcifications = 0;
  let maxGeneration = 0;
  let lastResidual = 0;
  let mutationMult = options.noMutation ? 0 : 1;
  let sunMult = 1.0;

  const organisms: MorphoOrganism[] = [];
  const motes: NutrientMote[] = [];
  const recentEvents: MorphoEvent[] = [];
  const history: MorphoHistoryPoint[] = [];

  /** Drifting horizontal sunlit bloom zone (breaks static surface camping!). */
  function sunFocusX(): number {
    return MW * (0.5 + 0.34 * sin(t * 0.0024 + seed * 0.1));
  }

  /** Which hydrothermal vent is currently surging (rotates every ~750 ticks!). */
  function activeVentIndex(): number {
    return floor(t / 750) % ventCols.length;
  }

  /** Local irradiance strictly at (x, y) — zero global oracle, includes drifting sunbeam + vertical Beer-Lambert shading! */
  function localIrradiance(x: number, y: number): number {
    const dayPhase = 0.62 + 0.38 * sin((t * 2 * PI) / 480);
    const sx = sunFocusX();
    const dx = (x - sx) / (MW * 0.36);
    const beam = 0.42 + 0.95 * exp(-dx * dx * 1.15);
    const depthFrac = clip(y / MH, 0, 1);
    const ci = cellIdx(x, y);
    return max(0.04, dayPhase * sunMult * beam * exp(-depthFrac * 2.25 - shade[ci] * 0.65));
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
      id: ++serial,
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
  ): MorphoOrganism {
    const id = ++serial;
    const fId = founderId || id;
    const ang = ((key(seed, t, id * 71) & 1023) / 1024) * 2 * PI - PI;
    const dev = developPhenotype(genome, x, y, ang, mass, () => ++nodeSerial);
    for (const nd of dev.nodes) {
      const floorY = bedYAtX(nd.x) - nd.radius - 6;
      if (nd.y > floorY) nd.y = floorY;
    }
    const org: MorphoOrganism = {
      id,
      parentId,
      founderId: fId,
      cohortTag,
      generation,
      born: t,
      genome: cloneGenome(genome),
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
    const nStart = preset === "primordial" ? 44 : 38;
    const canonicalProto = preset === "primordial" ? makeArchetypeGenome(0, seed) : null;
    for (let k = 0; k < nStart; k++) {
      const r = key(seed, 0, 1000 + k);
      const x = 120 + ((r & 1023) / 1024) * (MW - 240);
      const floorY = bedYAtX(x) - 80;
      const y = clip(110 + (((r >>> 10) & 1023) / 1024) * (floorY - 130), 90, floorY);
      let kind = 0;
      if (preset === "primordial") kind = 0;
      else if (preset === "abyss_jellies") kind = k % 3 === 0 ? 1 : k % 3 === 1 ? 2 : 3;
      else if (preset === "benthic_reef") kind = k % 3 === 0 ? 4 : k % 3 === 1 ? 5 : 3;
      else if (preset === "arms_race") kind = k % 3 === 0 ? 2 : k % 3 === 1 ? 4 : 1;
      else kind = 1 + (k % 5);
      const g = canonicalProto ? cloneGenome(canonicalProto) : makeArchetypeGenome(kind, seed + k * 97);
      const startMass = preset === "primordial" ? 2 : 5 + (k % 4);
      spawnOrganism(g, x, y, startMass, 0, 0, 0, 74);
    }
  }

  function totalMatter(): number {
    let s = 0;
    for (let i = 0; i < GN; i++) s += dissolvedC0[i] + anoxicC[i];
    for (let i = 0; i < GX; i++) s += sediment[i] + calcifiedRock[i];
    for (const m of motes) s += m.mass;
    for (const o of organisms) {
      s += o.gut;
      for (const nd of o.nodes) s += nd.mass;
    }
    return s;
  }
  const TOTAL_MATTER = totalMatter();

  function waterVelocity(x: number, y: number): { ux: number; uy: number } {
    const f = t * 0.012;
    const ux = 0.36 * sin((y / MH) * PI * 2.2 + f) + 0.18 * cos((x / MW) * PI * 3.1 - f * 0.7);
    let uy = 0.14 * cos((x / MW) * PI * 4.0 + f * 0.8);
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

      if (grp.length < 2 || eShare <= 0 || (gi > 0 && organisms.length + survivors.length >= MAX_BODIES)) {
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
        id: gi === 0 ? org.id : ++serial,
        parentId: gi === 0 ? org.parentId : org.id,
        founderId: org.founderId,
        cohortTag: org.cohortTag,
        generation: org.generation,
        born: gi === 0 ? org.born : t,
        genome: cloneGenome(org.genome),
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

  /** Step 1: Environment chemistry, surging vents, O2/redox diffusion, and light shading. */
  function stepEnvironment() {
    const activeV = activeVentIndex();
    for (let gx = 0; gx < GX; gx++) {
      const ventIdx = ventCols.indexOf(gx);
      const rate = ventIdx === activeV ? 8 : ventIdx >= 0 ? 3 : 3;
      if (sediment[gx] > 0 && (key(seed, t, 500 + gx) & 31) < rate) {
        sediment[gx]--;
        const botCell = gx + GX * (GY - 1);
        if (ventIdx >= 0) {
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
    }

    if ((t & 1) === 0) {
      dissolvedNext.fill(0);
      anoxicNext.fill(0);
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
        }
      }
      dissolvedC0.set(dissolvedNext);
      anoxicC.set(anoxicNext);
    }

    shade.fill(0);
    for (let gy = 0; gy < GY; gy++) {
      const targetO2 = clip(1.0 - (gy / (GY - 1)) * 0.82, 0.08, 1.0);
      for (let gx = 0; gx < GX; gx++) {
        const i = gx + GX * gy;
        const ventPull = gy >= GY - 4 && ventCols.some((vc) => abs(vc - gx) <= 2) ? 0.07 : targetO2;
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

  /** Step 2: True Multi-Node Spring-Muscle + Restoring Angular Springs + RFT Hydrodynamics + Local Sensor Steering! */
  function stepPhysics() {
    const SUBSTEPS = 2;
    const dtSub = 1 / SUBSTEPS;

    for (const o of organisms) {
      // Local sensor nodes read local nutrient, light, prey & threat gradients (zero oracle!)
      let turnAcc = 0,
        senseUrgency = 0,
        sensorCount = 0;
      const hasJaw = o.nodes.some((nd) => nd.role === "jaw");
      const heading =
        o.nodes.length >= 2
          ? atan2(o.nodes[0].y - o.nodes[1].y, o.nodes[0].x - o.nodes[1].x)
          : atan2(o.nodes[0].vy, o.nodes[0].vx + 0.01);
      const rightX = -sin(heading),
        rightY = cos(heading);

      for (const nd of o.nodes) {
        if (nd.role !== "sensor") continue;
        sensorCount++;
        const gx = clip(floor(nd.x / CELL_SIZE), 0, GX - 1);
        const gy = clip(floor(nd.y / CELL_SIZE), 0, GY - 1);
        const cL = gx > 0 ? dissolvedC0[gx - 1 + GX * gy] + anoxicC[gx - 1 + GX * gy] : 0;
        const cR = gx + 1 < GX ? dissolvedC0[gx + 1 + GX * gy] + anoxicC[gx + 1 + GX * gy] : 0;
        const cU = gy > 0 ? dissolvedC0[gx + GX * (gy - 1)] + anoxicC[gx + GX * (gy - 1)] : 0;
        const cD = gy + 1 < GY ? dissolvedC0[gx + GX * (gy + 1)] + anoxicC[gx + GX * (gy + 1)] : 0;
        const irrL = localIrradiance(clip(nd.x - 45, 10, MW - 10), nd.y);
        const irrR = localIrradiance(clip(nd.x + 45, 10, MW - 10), nd.y);
        const irrU = localIrradiance(nd.x, clip(nd.y - 45, 10, MH - 10));
        const irrD = localIrradiance(nd.x, clip(nd.y + 45, 10, MH - 10));

        // True 2D gradient projection onto lateral right axis (zero oracle, no sign-flip jump!)
        const gradChemSide = (cR - cL) * rightX + (cD - cU) * rightY;
        const gradLightSide = (irrR - irrL) * rightX + (irrD - irrU) * rightY;
        let sideStim = gradChemSide * 0.25 + gradLightSide * 1.4 * o.genome.lightGain;
        for (let k = 0; k < motes.length; k++) {
          const mt = motes[k];
          const dx = mt.x - nd.x,
            dy = mt.y - nd.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 190 * 190 && d2 > 4) {
            const inv = 1 / Math.sqrt(d2);
            sideStim += (dx * rightX + dy * rightY) * inv * 0.45;
            senseUrgency += 0.18;
          }
        }
        // Strictly local physical node sensing within 210u radius (chemical mismatch, never founderId!)
        for (let oi = 0; oi < organisms.length; oi++) {
          const other = organisms[oi];
          if (other === o || other.nodes.length === 0) continue;
          const chemDiff = ((other.genome.chemKey ^ o.genome.chemKey) & 15) !== 0;
          for (let ni = 0; ni < other.nodes.length; ni++) {
            const on = other.nodes[ni];
            const dx = on.x - nd.x,
              dy = on.y - nd.y;
            const d2 = dx * dx + dy * dy;
            if (d2 > 210 * 210 || d2 < 4) continue;
            const inv = 1 / Math.sqrt(d2);
            const proj = (dx * rightX + dy * rightY) * inv;
            if (hasJaw && chemDiff) {
              // Hunters steer toward nearby chemically distinct prey nodes and burst-stroke!
              sideStim += proj * 0.85;
              senseUrgency += 0.45;
              break;
            } else if (!hasJaw && on.role === "jaw") {
              // Soft prey steer AWAY from nearby visible jaw nodes and whip-flee!
              sideStim -= proj * 1.35;
              senseUrgency += 0.85;
              break;
            }
          }
        }
        turnAcc += tanh(sideStim * 0.55) * o.genome.sensorGain;
      }

      o.turnSignal = sensorCount > 0 ? clip(turnAcc / sensorCount, -1.35, 1.35) : 0;
      o.freqBoost = sensorCount > 0 ? clip(1.0 + min(0.55, senseUrgency * 0.22), 1.0, 1.55) : 1.0;
      o.phaseClock += o.genome.baseFreq * o.freqBoost;

      let availE = max(0, o.energy);

      for (let sub = 0; sub < SUBSTEPS; sub++) {
        const n = o.nodes.length;
        for (let i = 0; i < n; i++) {
          o.nodes[i].lastFx = 0;
          o.nodes[i].lastFy = 0;
        }

        // A. Linear spring-muscle forces (exact Newton's 3rd law + strict energy budget!)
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
          if (l.active && l.amp > 0 && availE > 0.05) {
            const ph = o.phaseClock + l.phase;
            const wave = sin(ph) + 0.28 * sin(2 * ph);
            targetLen = l.restLen * (1 + l.amp * wave);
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
              l.amp * dtSub * 0.0018;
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
          if (an.active && an.bendAmp > 0 && availE > 0.05) {
            const ph = o.phaseClock + an.phase;
            targetAng = wrapAngle(an.restAngle + an.bendAmp * sin(ph) + o.turnSignal * 0.24);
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

        // E. Integrate each node with buoyancy, drag, walls & sculpted seabed contact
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

          if (nd.x < nd.radius + 8) { nd.x = nd.radius + 8; nd.vx = abs(nd.vx) * 0.5; }
          else if (nd.x > MW - nd.radius - 8) { nd.x = MW - nd.radius - 8; nd.vx = -abs(nd.vx) * 0.5; }
          if (nd.y < nd.radius + 14) { nd.y = nd.radius + 14; nd.vy = abs(nd.vy) * 0.4; }
          const newFloor = bedYAtX(nd.x) - nd.radius;
          if (nd.y > newFloor) {
            nd.y = newFloor;
            if (nd.vy > 0) nd.vy = -nd.vy * 0.18;
          }
        }
      }

      o.energy = availE;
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
    const nx = clip(pLive.x + dx, 20, MW - 20);
    const ny = clip(pLive.y + dy, 20, bedYAtX(nx) - newBpNode.radius - 4);

    o.nodes.push({
      ...newBpNode,
      id: ++nodeSerial,
      x: nx,
      y: ny,
      vx: pLive.vx,
      vy: pLive.vy,
      mass: 1,
    });
    o.links.push(
      bpLink
        ? { ...bpLink, a: parentIdx, b: curLen, lastStrain: 0 }
        : {
            a: parentIdx,
            b: curLen,
            restLen: max(pLive.radius + newBpNode.radius + 4, hypot(dx, dy)),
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

  /** Step 3: Photosynthesis, obligate anoxic catalysis, predation, chemical sting, fragmentation, senescence & reproduction! */
  function stepEcology() {
    for (const o of organisms) {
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
        } else if (nd.role === "anchor" && nd.buoy < -0.1) {
          const o2Inhib = clip(1.0 - oxygen[ci] * 1.12, 0, 1);
          if (o2Inhib > 0.12 && anoxicC[ci] > 0) {
            anoxicC[ci]--;
            const redoxGain = 26 * o2Inhib;
            if (o.gut < o.nodes.length * 2) {
              const storeE = min(10, redoxGain * 0.45);
              o.energy = min(o.maxEnergy, o.energy + (redoxGain - storeE));
              o.gut++;
              o.gutEnergy += storeE;
            } else {
              o.energy = min(o.maxEnergy, o.energy + redoxGain);
              dissolvedC0[ci]++;
            }
          }
        }
      }
      o.energy -= upkeep;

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

    // Inter-organism collisions (exact AABB broad-phase + momentum-conserving impulse), lethal jaws vs armor, chemical counter-sting & physical fragmentation!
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
    for (let i = 0; i < organisms.length; i++) {
      const a = organisms[i];
      if (a.nodes.length === 0) continue;
      const boxA = aabbs[i];
      for (let j = i + 1; j < organisms.length; j++) {
        if (a.nodes.length === 0) break;
        const b = organisms[j];
        if (b.nodes.length === 0) continue;
        const boxB = aabbs[j];
        if (boxA.maxX < boxB.minX || boxB.maxX < boxA.minX || boxA.maxY < boxB.minY || boxB.maxY < boxA.minY) continue;

        for (let ni = a.nodes.length - 1; ni >= 0; ni--) {
          if (ni >= a.nodes.length) continue;
          const na = a.nodes[ni];
          for (let nj = b.nodes.length - 1; nj >= 0; nj--) {
            if (nj >= b.nodes.length) continue;
            const nb = b.nodes[nj];
            const dx = nb.x - na.x,
              dy = nb.y - na.y;
            const minD = na.radius + nb.radius;
            const d2 = dx * dx + dy * dy;
            if (d2 >= minD * minD || d2 < 1e-4) continue;

            const d = Math.sqrt(d2);
            const invMa = 1 / max(0.8, na.mass * 0.75 + 0.5);
            const invMb = 1 / max(0.8, nb.mass * 0.75 + 0.5);
            const imp = ((minD - d) * 0.44) / (invMa + invMb);
            const nx = dx / d,
              ny = dy / d;
            na.vx -= nx * imp * invMa;
            na.vy -= ny * imp * invMa;
            nb.vx += nx * imp * invMb;
            nb.vy += ny * imp * invMb;

            const tryBite = (pred: MorphoOrganism, pNode: PhysNode, prey: MorphoOrganism, vIdx: number) => {
              if (pNode.role !== "jaw" || t - pNode.lastBite < 8) return false;
              const vNode = prey.nodes[vIdx];
              const mismatch = (pred.genome.chemKey ^ prey.genome.chemKey) & 15;
              const pop = (mismatch & 1) + ((mismatch >> 1) & 1) + ((mismatch >> 2) & 1) + ((mismatch >> 3) & 1);
              const biteChance = clip(0.84 / (vNode.toughness * (1 + pop * 0.14)), 0.08, 0.86);
              const roll = (key(seed, t, pNode.id * 97 + vNode.id) & 1023) / 1024;
              pNode.lastBite = t;
              if (roll >= biteChance) {
                // Failed bite against armor or mismatched chemKey triggers defensive sting recoil!
                if (vNode.role === "armor" || pop >= 3) {
                  pred.energy = max(0, pred.energy - (1.8 + pop * 0.8));
                  totalStings++;
                  pushEvent({ tick: t, kind: "sting", x: vNode.x, y: vNode.y, x2: pNode.x, y2: pNode.y });
                }
                return false;
              }

              // Thermodynamically closed bite yield (< BUILD_NODE_ENERGY = 18! Zero cannibal perpetual motion!)
              const biteEnergyPerMass = vNode.role === "jaw" ? 9 : 14;
              pred.gut += vNode.mass;
              pred.gutEnergy += biteEnergyPerMass * vNode.mass;
              pred.meals++;
              pred.lastMeal = t;
              totalBites++;
              pushEvent({ tick: t, kind: "bite", x: pNode.x, y: pNode.y, x2: vNode.x, y2: vNode.y });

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
          if (vic.gut > 0) dissolvedC0[0] += vic.gut;
          organisms.splice(idx, 1);
          deaths++;
        } else {
          const frags = splitIfDisconnected(vic);
          organisms.splice(idx, 1, ...frags);
          if (frags.length === 0) deaths++;
        }
      }
    }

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
            // Genome blueprint fully realized — store conserved mass on root node for impending division
            o.gut--;
            o.gutEnergy = max(0, o.gutEnergy - ePerUnit);
            o.nodes[0].mass++;
            o.energy = max(0, o.energy - assemblyCost * 0.65);
            syncMaxEnergy(o);
          } else if (o.energy < o.maxEnergy * 0.72 || o.gut > o.nodes.length) {
            // Dissipative catabolic respiration of excess gut back to inorganic C0 (yield < 1.0!)
            o.energy = min(o.maxEnergy, o.energy + ePerUnit * 0.78);
            o.gut--;
            o.gutEnergy = max(0, o.gutEnergy - ePerUnit);
            dissolvedC0[cellIdx(o.nodes[0].x, o.nodes[0].y)]++;
          }
        } else if (o.energy < o.maxEnergy * 0.72 || o.gut > o.nodes.length) {
          o.energy = min(o.maxEnergy, o.energy + ePerUnit * 0.78);
          o.gut--;
          o.gutEnergy = max(0, o.gutEnergy - ePerUnit);
          dissolvedC0[cellIdx(o.nodes[0].x, o.nodes[0].y)]++;
        }
      }

      // Realistic finite lifespan senescence (prevents immortal Gen-1 hoarding while letting healthy lineages breed!)
      const age = t - o.born;
      if (age > 780) {
        o.energy -= (age - 780) * 0.00055 * (1 + o.nodes.length * 0.04);
      }

      if (o.energy <= 0 || o.nodes.length === 0) {
        deaths++;
        for (const nd of o.nodes) {
          const gx = clip(floor(nd.x / CELL_SIZE), 0, GX - 1);
          if (nd.role === "armor" && nd.y > bedYAtX(nd.x) - 220) {
            calcifiedRock[gx] += nd.mass;
            totalCalcifications += nd.mass;
            pushEvent({ tick: t, kind: "calcify", x: nd.x, y: bedYAtX(nd.x) - 4 });
          } else {
            addMote(nd.x, nd.y, nd.vx * 0.4, nd.vy * 0.4, nd.mass, 16, "carcass");
          }
        }
        if (o.gut > 0) {
          const ref = o.nodes[0];
          addMote(ref ? ref.x : MW * 0.5, ref ? ref.y : MH * 0.5, 0, 0.2, o.gut, 10, "waste");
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
        organisms.length + newborns.length < MAX_BODIES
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
          const ang = ((key(seed, t, o.id * 113 + births) & 255) / 255) * 2 * PI;
          const cx = clip(o.nodes[0].x + cos(ang) * 52, 50, MW - 50);
          const cy = clip(o.nodes[0].y + sin(ang) * 42, 50, bedYAtX(cx) - 40);
          const childId = ++serial;
          const dev = developPhenotype(childGenome, cx, cy, ang, collected, () => ++nodeSerial);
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

  function check(): boolean {
    for (let i = 0; i < GN; i++) {
      if (!Number.isSafeInteger(dissolvedC0[i]) || dissolvedC0[i] < 0 || !Number.isSafeInteger(anoxicC[i]) || anoxicC[i] < 0) {
        throw new Error(`Invalid chemical pool at t=${t}, cell=${i}`);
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
    for (const o of organisms) {
      if (o.nodes.length === 0) throw new Error(`Empty organism at t=${t}, id=${o.id}`);
      if (!Number.isSafeInteger(o.gut) || o.gut < 0 || !Number.isFinite(o.energy) || !Number.isFinite(o.gutEnergy) || o.gutEnergy < 0) {
        throw new Error(`Invalid organism inventory at t=${t}, id=${o.id}`);
      }
      const n = o.nodes.length;
      for (const nd of o.nodes) {
        if (!Number.isSafeInteger(nd.mass) || nd.mass < 1 || !Number.isFinite(nd.x) || !Number.isFinite(nd.y) || !Number.isFinite(nd.vx) || !Number.isFinite(nd.vy)) {
          throw new Error(`Invalid node state at t=${t}, org=${o.id}, node=${nd.id}`);
        }
      }
      for (const l of o.links) {
        if (l.a < 0 || l.a >= n || l.b < 0 || l.b >= n || l.a === l.b) {
          throw new Error(`Invalid link index at t=${t}, org=${o.id}`);
        }
      }
      for (const an of o.angles) {
        if (an.center < 0 || an.center >= n || an.a < 0 || an.a >= n || an.b < 0 || an.b >= n) {
          throw new Error(`Invalid angle index at t=${t}, org=${o.id}`);
        }
      }
    }
    const cur = totalMatter();
    lastResidual = cur - TOTAL_MATTER;
    if (!Number.isSafeInteger(cur) || cur !== TOTAL_MATTER) {
      throw new Error(`MorphoLab matter conservation violation at t=${t}: ${cur} !== ${TOTAL_MATTER}`);
    }
    return true;
  }

  // ==================== CONSERVED INTERACTIVE SANDBOX & VAULT TOOLS ====================

  function liftNutrients(x: number, y: number): number {
    const gx0 = clip(floor(x / CELL_SIZE), 0, GX - 1);
    let lifted = 0;
    for (let d = 0; d < GX && lifted < 8; d++) {
      const gx = (gx0 + (d % 2 === 0 ? d >> 1 : -(d >> 1) - 1) + GX) % GX;
      while (sediment[gx] > 0 && lifted < 8) {
        sediment[gx]--;
        const r = key(seed, t, serial + lifted * 37 + gx);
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

  function sculptTerrain(x: number, deltaH: number) {
    const gx0 = clip(floor(x / CELL_SIZE), 0, GX - 1);
    for (let dx = -2; dx <= 2; dx++) {
      const gx = gx0 + dx;
      if (gx < 0 || gx >= GX) continue;
      const w = 1 - abs(dx) / 3;
      baseBed[gx] = clip(baseBed[gx] + deltaH * w, 30, 420);
    }
  }

  function mutateBodyPlan(orgId: number, patch: MorphoMutatePatch): boolean {
    const org = organisms.find((o) => o.id === orgId);
    if (!org || org.nodes.length === 0) return false;
    let g = cloneGenome(org.genome);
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
      g = mutateGenome(g, seed, t, org.id + 99, true);
    }

    let cx = 0,
      cy = 0,
      totalNodeMass = 0;
    for (const nd of org.nodes) {
      cx += nd.x;
      cy += nd.y;
      totalNodeMass += nd.mass;
    }
    cx /= org.nodes.length;
    cy /= org.nodes.length;
    const dev = developPhenotype(g, cx, cy, 0, totalNodeMass, () => ++nodeSerial);
    for (const nd of dev.nodes) {
      const fy = bedYAtX(nd.x) - nd.radius - 4;
      if (nd.y > fy) nd.y = fy;
    }
    org.genome = g;
    org.nodes = dev.nodes;
    org.links = dev.links;
    org.angles = dev.angles;
    org.morphClass = classifyMorphology(org);
    return true;
  }

  /** Spawns a saved/imported MorphoGenome blueprint at (x, y) using strictly conserved local matter (atomic & validated)! */
  function spawnBlueprint(genome: MorphoGenome, x: number, y: number, desiredMass = 6): number | null {
    if (organisms.length >= MAX_BODIES) return null;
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
    if (!src || organisms.length >= MAX_BODIES) return null;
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
      speedSum = 0;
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
    for (const o of organisms) {
      totalNodes += o.nodes.length;
      speedSum += o.speedEma;
      classCounts[o.morphClass]++;
      for (const nd of o.nodes) roleCounts[nd.role]++;
    }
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

    return {
      t,
      day: t / 480,
      preset,
      pop: organisms.length,
      totalNodes,
      meanNodes: organisms.length > 0 ? totalNodes / organisms.length : 0,
      meanSpeed: organisms.length > 0 ? speedSum / organisms.length : 0,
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
    sculptTerrain,
    mutateBodyPlan,
    spawnBlueprint,
    cloneCreature,
    getTopClades,
    snapshotCohort,
    cohortMass,
    cohortCount,
    setMutationMult(m: number) { mutationMult = m; },
    setSunMult(s: number) { sunMult = s; },
    organisms,
    motes,
    dissolvedC0,
    anoxicC,
    oxygen,
    baseBed,
    calcifiedRock,
    ventCols,
    recentEvents,
    history,
    get t() { return t; },
    get totalMatterConst() { return TOTAL_MATTER; },
    get preset() { return preset; },
    get seed() { return seed; },
  };
}

/** Non-blocking paired slot-swapped Morpho-Duel runner (exact common-garden starting mass, frozen mutation). */
export function createMorphoDuelRunner(
  seed: number,
  snapA: MorphoCohortSnapshot,
  snapB: MorphoCohortSnapshot,
  ticks = 960,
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
    return morpholab(safeSeed, { preset: "cambrian", noMutation: true, customOrganisms });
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
): MorphoDuelResult {
  const safeTicks = Number.isFinite(ticks) ? max(1, floor(ticks)) : 960;
  const runner = createMorphoDuelRunner(seed, snapA, snapB, safeTicks);
  let out = runner.stepChunk(safeTicks * 2 + 10);
  while (!out.done) out = runner.stepChunk(safeTicks * 2 + 10);
  return out.result!;
}
