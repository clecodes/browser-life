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

export const MAX_NODES_PER_BODY = 24;
export const MAX_BODIES = 115;
export const MAX_MOTES = 1600;
export const NODE_MASS_COST = 1; // Every live cell/node holds integer structural mass >= 1!
export const BUILD_NODE_ENERGY = 15;
export const DIV_ENERGY_COST = 10;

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
  baseFreq: number; // 0.08 .. 0.30 rad/tick
  divNodes: number; // target node count before budding/division (3..16)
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
  lastFx: number; // recent hydrodynamic/muscle force for Forces X-Ray lens!
  lastFy: number;
}

export interface PhysLink {
  a: number; // index in organism.nodes
  b: number; // index in organism.nodes
  restLen: number;
  stiffness: number;
  active: boolean;
  phase: number;
  amp: number;
  lastStrain: number; // signed stretch/compression for visual rendering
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
  speedEma: number;
  lastMeal: number;
  lastDiv: number;
  morphClass: "radial" | "bilateral" | "serpentine" | "branching" | "sessile";
}

export interface NutrientMote {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  mass: number; // exact integer conserved matter (usually 1)
  energy: number;
  kind: "food" | "carcass" | "vent" | "waste";
  age: number;
}

export interface MorphoEvent {
  tick: number;
  kind: "bite" | "split" | "calcify" | "birth" | "vent";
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
  classCounts: [number, number, number, number, number]; // radial, bilateral, serpentine, branching, sessile
}

export interface MorphoMutatePatch {
  radialize?: boolean;
  addLimb?: CellRole;
  crankMuscles?: boolean;
  randomMutate?: boolean;
  addRole?: CellRole;
}

export const MORPHO_PRESETS: Record<
  MorphoPreset,
  { label: string; short: string; blurb: string }
> = {
  cambrian: {
    label: "Cambrian Explosion",
    short: "Radiating Proto-Forms",
    blurb:
      "Diverse 3–6 node founders (bells, chains, crawlers, frond-buds) radiate into open rocky basins with hydrothermal vents and calcifying coral beds.",
  },
  abyss_jellies: {
    label: "Abyssal Jellies & Eels",
    short: "Open-Water RFT Swimmers",
    blurb:
      "Deep pelagic column favoring pulsing radial bells, undulating multi-segment eels, and fast bilateral hunters propelled purely by Resistive Force Theory.",
  },
  benthic_reef: {
    label: "Benthic Crawlers & Reefs",
    short: "Calcifying Terrain + Vents",
    blurb:
      "Rugged canyons and anoxic mineral vents reward sticky holdfast crawlers, sessile branching filter-trees, and armored reef-builders whose skeletons sculpt the floor.",
  },
  arms_race: {
    label: "Jaw vs Armor Arms Race",
    short: "Fragmentation & Spines",
    blurb:
      "High-energy predation arena where fang-tipped hunters physically slice prey into living fragments while armored radial stars defend with tough mineral plates.",
  },
  primordial: {
    label: "Zero-Template Soup",
    short: "Identical 2-Node Ancestors",
    blurb:
      "Starts with 100% identical minimal 2-node proto-cells — every symmetry, tentacle, bell, fin, and jaw must emerge from scratch by structural mutation.",
  },
};

function wrapAngle(a: number): number {
  while (a > PI) a -= 2 * PI;
  while (a < -PI) a += 2 * PI;
  return a;
}

function cloneGenome(g: MorphoGenome): MorphoGenome {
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
  const hasRadial = org.genome.edges.some(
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
    case "armor": return 4.2;
    case "jaw": return 2.1;
    case "anchor": return 1.8;
    case "muscle": return 1.3;
    case "sensor": return 0.9;
    case "photo": return 0.7;
  }
}

export function roleUpkeep(role: CellRole): number {
  switch (role) {
    case "jaw": return 0.022;
    case "muscle": return 0.017;
    case "sensor": return 0.015;
    case "armor": return 0.014;
    case "photo": return 0.011;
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

  // BFS expansion of developmental graph (supports radial 3/4/5, bilateral mirror, and serial repeats!)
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
  const parentEdgeDir: number[] = [baseAngle];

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
            phase: targetG.phase + r * 0.75, // automatic travelling wave phase lag down chains!
            amp: targetG.amp,
            toughness: roleBaseToughness(targetG.role),
            anchored: false,
            lastPhotons: 0,
            lastBite: -100,
            lastFx: 0,
            lastFy: 0,
          });
          childrenOf.push([]);
          parentEdgeDir.push(stepAng);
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

          // Add angular spring to maintain body posture & enable active bending!
          if (prevIdx > 0) {
            // Find parent of prevIdx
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

  // Add angular springs between sibling branches radiating from the same hub (keeps radial stars & bilateral fins crisp!)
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

  // Distribute any remaining integer budgetMass onto nodes so sum(node.mass) === budgetMass EXACTLY!
  let extra = floor(budgetMass) - nodes.length;
  let cursor = 0;
  while (extra > 0) {
    nodes[cursor % nodes.length].mass++;
    extra--;
    cursor++;
  }

  return { nodes, links, angles };
}

/** Curated diverse starter genomes (only used as initial seeds; zero hardcoded behavior rules!) */
function makeArchetypeGenome(kind: number, rSeed: number): MorphoGenome {
  const r = (salt: number) => (key(rSeed, 0, salt) & 1023) / 1024;
  const ck = key(rSeed, 0, 991) & 15;
  if (kind === 0) {
    // Minimal 2-node proto-cell (primordial)
    return {
      nodes: [
        { role: "photo", size: 1.0, phase: 0, amp: 0.18, buoy: 0.15, chemKey: ck },
        { role: "muscle", size: 0.9, phase: 1.2, amp: 0.28, buoy: 0.0, chemKey: ck },
      ],
      edges: [
        { from: 0, to: 1, angle: PI, dist: 1.35, symmetry: "single", repeat: 1, angleStep: 0, taper: 0.92, stiffness: 0.45, active: true },
      ],
      baseFreq: 0.16,
      divNodes: 5,
      sensorGain: 0.6,
      lightGain: 0.4,
      chemKey: ck,
    };
  }
  if (kind === 1) {
    // Pulsing Radial Medusoid (Jellyfish bell with trailing tentacles!)
    const sym: SymmetryKind = r(1) < 0.5 ? "radial4" : "radial5";
    return {
      nodes: [
        { role: "muscle", size: 1.25, phase: 0, amp: 0.34, buoy: 0.28, chemKey: ck },
        { role: "photo", size: 0.95, phase: 0.5, amp: 0.30, buoy: 0.22, chemKey: ck },
        { role: "sensor", size: 0.72, phase: 2.0, amp: 0.22, buoy: -0.1, chemKey: ck },
      ],
      edges: [
        { from: 0, to: 1, angle: 0.3, dist: 1.28, symmetry: sym, repeat: 1, angleStep: 0.1, taper: 0.92, stiffness: 0.42, active: true },
        { from: 1, to: 2, angle: 0.2, dist: 1.35, symmetry: "single", repeat: 2, angleStep: 0.18, taper: 0.84, stiffness: 0.26, active: true },
      ],
      baseFreq: 0.14 + r(2) * 0.08,
      divNodes: 10,
      sensorGain: 0.8,
      lightGain: 0.5,
      chemKey: ck,
    };
  }
  if (kind === 2) {
    // Undulating Serpentine Eel / Swimmer (pure RFT wave propulsion!)
    return {
      nodes: [
        { role: "sensor", size: 1.0, phase: 0, amp: 0.22, buoy: 0.05, chemKey: ck },
        { role: "jaw", size: 0.95, phase: 0.4, amp: 0.20, buoy: 0.0, chemKey: ck },
        { role: "muscle", size: 0.95, phase: 0.8, amp: 0.36, buoy: 0.02, chemKey: ck },
      ],
      edges: [
        { from: 0, to: 1, angle: 0, dist: 1.15, symmetry: "single", repeat: 1, angleStep: 0, taper: 0.95, stiffness: 0.65, active: false },
        { from: 0, to: 2, angle: PI, dist: 1.25, symmetry: "single", repeat: 4, angleStep: 0.06, taper: 0.88, stiffness: 0.48, active: true },
      ],
      baseFreq: 0.20 + r(3) * 0.08,
      divNodes: 8,
      sensorGain: 1.3,
      lightGain: -0.2,
      chemKey: ck,
    };
  }
  if (kind === 3) {
    // Bilateral Winged Grazer / Manta (flapping lateral photo-fins!)
    return {
      nodes: [
        { role: "sensor", size: 1.0, phase: 0, amp: 0.16, buoy: 0.12, chemKey: ck },
        { role: "muscle", size: 1.05, phase: 0.2, amp: 0.32, buoy: 0.10, chemKey: ck },
        { role: "photo", size: 1.12, phase: 1.1, amp: 0.28, buoy: 0.20, chemKey: ck },
      ],
      edges: [
        { from: 0, to: 1, angle: PI, dist: 1.25, symmetry: "single", repeat: 2, angleStep: 0, taper: 0.92, stiffness: 0.52, active: true },
        { from: 1, to: 2, angle: 1.45, dist: 1.35, symmetry: "bilateral", repeat: 2, angleStep: 0.16, taper: 0.86, stiffness: 0.38, active: true },
      ],
      baseFreq: 0.17 + r(4) * 0.07,
      divNodes: 9,
      sensorGain: 0.9,
      lightGain: 0.8,
      chemKey: ck,
    };
  }
  if (kind === 4) {
    // Armored Benthic Crawler / Star (calcifying reef-builder & vent grazer!)
    return {
      nodes: [
        { role: "armor", size: 1.2, phase: 0, amp: 0.20, buoy: -0.55, chemKey: ck },
        { role: "anchor", size: 0.88, phase: 0.9, amp: 0.32, buoy: -0.65, chemKey: ck },
        { role: "jaw", size: 0.85, phase: 1.6, amp: 0.22, buoy: -0.35, chemKey: ck },
      ],
      edges: [
        { from: 0, to: 1, angle: 0.5, dist: 1.3, symmetry: "radial3", repeat: 2, angleStep: 0.22, taper: 0.88, stiffness: 0.58, active: true },
        { from: 0, to: 2, angle: -PI * 0.5, dist: 1.2, symmetry: "single", repeat: 1, angleStep: 0, taper: 0.95, stiffness: 0.65, active: false },
      ],
      baseFreq: 0.13 + r(5) * 0.06,
      divNodes: 9,
      sensorGain: 0.7,
      lightGain: -0.6,
      chemKey: ck,
    };
  }
  // kind === 5: Branching Sessile Sun-Coral / Hydra
  return {
    nodes: [
      { role: "anchor", size: 1.15, phase: 0, amp: 0.12, buoy: -0.75, chemKey: ck },
      { role: "armor", size: 0.95, phase: 0.5, amp: 0.15, buoy: -0.20, chemKey: ck },
      { role: "photo", size: 1.15, phase: 1.2, amp: 0.24, buoy: 0.35, chemKey: ck },
    ],
    edges: [
      { from: 0, to: 1, angle: -PI * 0.5, dist: 1.3, symmetry: "single", repeat: 2, angleStep: 0.08, taper: 0.9, stiffness: 0.72, active: false },
      { from: 1, to: 2, angle: 0.65, dist: 1.3, symmetry: "bilateral", repeat: 2, angleStep: -0.14, taper: 0.9, stiffness: 0.36, active: true },
    ],
    baseFreq: 0.11,
    divNodes: 10,
    sensorGain: 0.3,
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

    // Parametric nudges
    out.baseFreq = clip(out.baseFreq + (u(r1) - 0.5) * 0.05, 0.08, 0.32);
    out.sensorGain = clip(out.sensorGain + (u(r1 >>> 10) - 0.5) * 0.45, -2.0, 2.0);
    out.lightGain = clip(out.lightGain + (u(r1 >>> 20) - 0.5) * 0.4, -1.5, 1.5);
    if ((r2 & 3) === 0) out.divNodes = clip(out.divNodes + (((r2 >>> 2) & 1) === 0 ? 1 : -1), 3, 16);
    if ((r2 & 7) === 0) out.chemKey ^= 1 << ((r2 >>> 4) & 3);

    // Node mutations
    if (out.nodes.length > 0) {
      const ni = (r2 >>> 8) % out.nodes.length;
      const nd = out.nodes[ni];
      nd.size = clip(nd.size + (u(r2 >>> 12) - 0.5) * 0.25, 0.65, 1.65);
      nd.phase = wrapAngle(nd.phase + (u(r2 >>> 22) - 0.5) * 1.1);
      nd.amp = clip(nd.amp + (u(r3) - 0.5) * 0.14, 0, 0.42);
      nd.buoy = clip(nd.buoy + (u(r3 >>> 10) - 0.5) * 0.3, -1, 1);
      if (((r3 >>> 20) & 7) === 0) {
        nd.role = CELL_ROLES[(r3 >>> 23) % CELL_ROLES.length];
      }
    }

    // Structural developmental graph mutations (symmetries, limbs, repeats!)
    const structRoll = r3 & 15;
    if (structRoll < 3 && out.nodes.length < 7) {
      // Add a new gene node + edge!
      const newIdx = out.nodes.length;
      const parentIdx = (r1 >>> 6) % newIdx;
      const newRole = CELL_ROLES[(r1 >>> 14) % CELL_ROLES.length];
      out.nodes.push({
        role: newRole,
        size: 0.75 + u(r2) * 0.65,
        phase: u(r2 >>> 10) * 2 * PI,
        amp: newRole === "muscle" ? 0.32 : 0.18,
        buoy: newRole === "anchor" ? -0.5 : newRole === "photo" ? 0.2 : 0,
        chemKey: out.chemKey,
      });
      out.edges.push({
        from: parentIdx,
        to: newIdx,
        angle: (u(r3) - 0.5) * 2 * PI,
        dist: 1.15 + u(r3 >>> 10) * 0.75,
        symmetry: SYMMETRIES[(r3 >>> 20) % SYMMETRIES.length],
        repeat: 1 + ((r3 >>> 24) % 3),
        angleStep: (u(r1 >>> 16) - 0.5) * 0.6,
        taper: 0.78 + u(r2 >>> 16) * 0.24,
        stiffness: 0.28 + u(r1 >>> 22) * 0.5,
        active: newRole === "muscle" || (r1 & 1) === 0,
      });
    } else if (structRoll === 3 && out.edges.length > 1) {
      // Prune an edge (streamlining!)
      const ei = (r2 >>> 5) % out.edges.length;
      out.edges.splice(ei, 1);
    } else if (out.edges.length > 0) {
      // Mutate an existing developmental edge (symmetry / repeat / angle / stiffness!)
      const ei = (r2 >>> 5) % out.edges.length;
      const e = out.edges[ei];
      if ((r1 & 3) === 0) e.symmetry = SYMMETRIES[(r1 >>> 2) % SYMMETRIES.length];
      if (((r1 >>> 6) & 3) === 0) e.repeat = clip(e.repeat + (((r1 >>> 8) & 1) === 0 ? 1 : -1), 1, 4);
      e.angle = wrapAngle(e.angle + (u(r2 >>> 10) - 0.5) * 0.85);
      e.angleStep = clip(e.angleStep + (u(r2 >>> 20) - 0.5) * 0.25, -0.55, 0.55);
      e.stiffness = clip(e.stiffness + (u(r3 >>> 12) - 0.5) * 0.18, 0.2, 0.85);
      if (((r3 >>> 24) & 7) === 0) e.active = !e.active;
    }
  }
  return out;
}

export interface MorphoLabOptions {
  preset?: MorphoPreset;
  customOrganisms?: Array<{ x: number; y: number; mass: number; genome: MorphoGenome }>;
}

export function morpholab(seed: number, options: MorphoLabOptions = {}) {
  const preset: MorphoPreset = options.preset ?? "cambrian";

  // Conserved integer pools:
  // 1. dissolvedC0[GN] (aerobic inorganic nutrient, sunlit upper/mid water)
  // 2. anoxicC[GN] (reduced vent nutrient near crevices/floor — fuels chemo-anchors/crawlers, inhibited by high O2!)
  // 3. sediment[GX] (bed mineral bank per column)
  // 4. calcifiedRock[GX] (conserved calcified skeletons deposited on reef floor — physically raises terrain!)
  // 5. motes[] (floating food/carcass/vent motes)
  // 6. organisms[] (sum of every node.mass + org.gut)
  const dissolvedC0 = new Int32Array(GN);
  const dissolvedNext = new Int32Array(GN);
  const anoxicC = new Int32Array(GN);
  const anoxicNext = new Int32Array(GN);
  const oxygen = new Float32Array(GN); // open O2 field (emitted by photo, consumed by respiration/vents)
  const shade = new Float32Array(GN);
  const sediment = new Int32Array(GX);
  const calcifiedRock = new Int32Array(GX);
  const baseBed = new Float32Array(GX); // sculpted base rocky seabed height from bottom (y = MH - bedHeight)
  const ventCols: number[] = [];

  // Build rugged sculpted seabed (canyons, ridges, hydrothermal vent chimneys!)
  for (let gx = 0; gx < GX; gx++) {
    const f = gx / (GX - 1);
    const rugged =
      preset === "benthic_reef"
        ? 110 + 95 * sin(f * PI * 5.2 + seed) + 52 * cos(f * PI * 11.4) + 34 * sin(f * PI * 21)
        : preset === "abyss_jellies"
          ? 52 + 28 * sin(f * PI * 3.5 + seed)
          : 78 + 56 * sin(f * PI * 4.4 + seed) + 32 * cos(f * PI * 9.5);
    baseBed[gx] = clip(round(rugged), 38, 290);
    sediment[gx] = preset === "benthic_reef" ? 26 : 22;
    calcifiedRock[gx] = 0;
  }

  // Place 3 hydrothermal anoxic vents in canyon troughs
  for (const frac of [0.22, 0.52, 0.80]) {
    ventCols.push(clip(round(frac * (GX - 1)), 2, GX - 3));
  }

  for (let gy = 0; gy < GY; gy++) {
    for (let gx = 0; gx < GX; gx++) {
      const idx = gx + GX * gy;
      const depthFrac = gy / (GY - 1); // 0 = surface, 1 = bottom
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
  let totalCalcifications = 0;
  let maxGeneration = 0;
  let lastResidual = 0;
  let mutationMult = 1; // 0 = stasis, 1 = normal, 3 = hyper
  let sunMult = 1.0;

  const organisms: MorphoOrganism[] = [];
  const motes: NutrientMote[] = [];
  const recentEvents: MorphoEvent[] = [];
  const history: MorphoHistoryPoint[] = [];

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
    if (recentEvents.length > 80) recentEvents.splice(0, recentEvents.length - 80);
  }

  function addMote(x: number, y: number, vx: number, vy: number, mass: number, energy: number, kind: NutrientMote["kind"]) {
    if (mass <= 0) return;
    if (motes.length >= MAX_MOTES) {
      // Conserved fallback to bed sediment!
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

  function spawnOrganism(genome: MorphoGenome, x: number, y: number, mass: number, parentId = 0, founderId = 0, generation = 0, energy = 58): MorphoOrganism {
    const id = ++serial;
    const fId = founderId || id;
    const ang = ((key(seed, t, id * 71) & 1023) / 1024) * 2 * PI - PI;
    const dev = developPhenotype(genome, x, y, ang, mass, () => ++nodeSerial);
    // Keep spawned nodes above seabed!
    for (const nd of dev.nodes) {
      const floorY = bedYAtX(nd.x) - nd.radius - 6;
      if (nd.y > floorY) nd.y = floorY;
    }
    const org: MorphoOrganism = {
      id,
      parentId,
      founderId: fId,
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
      speedEma: 0,
      lastMeal: -100,
      lastDiv: -100,
      morphClass: "branching",
    };
    org.morphClass = classifyMorphology(org);
    organisms.push(org);
    return org;
  }

  // Seed initial population
  if (options.customOrganisms) {
    for (const c of options.customOrganisms) {
      spawnOrganism(c.genome, c.x, c.y, c.mass, 0, 0, 0, 80);
    }
  } else {
    const nStart = preset === "primordial" ? 42 : 36;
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
      const g = makeArchetypeGenome(kind, seed + k * 97);
      const startMass = preset === "primordial" ? 3 : 5 + (k % 4);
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
    const ux = 0.35 * sin((y / MH) * PI * 2.2 + f) + 0.18 * cos((x / MW) * PI * 3.1 - f * 0.7);
    let uy = 0.14 * cos((x / MW) * PI * 4.0 + f * 0.8);
    // Gentle rising hydrothermal plumes over vents!
    for (const vc of ventCols) {
      const vx = (vc + 0.5) * CELL_SIZE;
      const dx = x - vx;
      if (abs(dx) < 110 && y > MH * 0.4) {
        uy -= 0.65 * (1 - abs(dx) / 110) * ((y - MH * 0.4) / (MH * 0.6));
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
      classCounts: counts,
    });
    if (history.length > 200) history.shift();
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

    // Multiple disconnected pieces! Conserve exact mass (gut + node.mass) across fragments!
    totalSplits++;
    groups.sort((a, b) => b.length - a.length);
    const totalNodeMass = org.nodes.reduce((acc, nd) => acc + nd.mass, 0);
    let remGut = org.gut;
    let remEnergy = org.energy;
    const survivors: MorphoOrganism[] = [];

    for (let gi = 0; gi < groups.length; gi++) {
      const grp = groups[gi];
      const grpMass = grp.reduce((acc, idx) => acc + org.nodes[idx].mass, 0);
      const frac = totalNodeMass > 0 ? grpMass / totalNodeMass : 0;
      const gutShare = gi === groups.length - 1 ? remGut : min(remGut, round(org.gut * frac));
      remGut -= gutShare;
      const eShare = gi === groups.length - 1 ? remEnergy : remEnergy * frac;
      remEnergy -= eShare;

      // Single detached cell without energy becomes carcass motes (exact conservation!); >= 2 nodes survive as a live fragment!
      if (grp.length < 2 || (gi > 0 && organisms.length + survivors.length >= MAX_BODIES)) {
        for (const idx of grp) {
          const nd = org.nodes[idx];
          addMote(nd.x, nd.y, nd.vx * 0.5, nd.vy * 0.5, nd.mass, 14, "carcass");
        }
        if (gutShare > 0) {
          const nd = org.nodes[grp[0]];
          addMote(nd.x, nd.y, 0, 0.3, gutShare, 8, "waste");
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

      const frag: MorphoOrganism = {
        id: gi === 0 ? org.id : ++serial,
        parentId: gi === 0 ? org.parentId : org.id,
        founderId: org.founderId,
        generation: org.generation,
        born: gi === 0 ? org.born : t,
        genome: cloneGenome(org.genome),
        nodes: newNodes,
        links: newLinks,
        angles: newAngles,
        energy: min(36 + grpMass * 16, max(12, eShare)),
        maxEnergy: 36 + grpMass * 16,
        gut: gutShare,
        gutEnergy: gutShare * 10,
        meals: gi === 0 ? org.meals : 0,
        offspring: gi === 0 ? org.offspring : 0,
        phaseClock: org.phaseClock + gi * 0.9,
        turnSignal: 0,
        speedEma: org.speedEma,
        lastMeal: org.lastMeal,
        lastDiv: org.lastDiv,
        morphClass: "branching",
      };
      frag.morphClass = classifyMorphology(frag);
      survivors.push(frag);
      if (gi > 0) {
        pushEvent({ tick: t, kind: "split", x: newNodes[0].x, y: newNodes[0].y });
      }
    }
    return survivors;
  }

  /** Step 1: Environment chemistry, hydrothermal vents, O2/redox diffusion, and light shading. */
  function stepEnvironment() {
    // 1. Sediment remineralization & slow calcified-rock erosion (conserved!)
    for (let gx = 0; gx < GX; gx++) {
      if (sediment[gx] > 0 && (key(seed, t, 500 + gx) & 31) < 3) {
        sediment[gx]--;
        const isVent = ventCols.includes(gx);
        const botCell = gx + GX * (GY - 1);
        if (isVent) {
          anoxicC[botCell]++;
          if ((t + gx) % 18 === 0) {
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

    // 2. Conserved integer nutrient diffusion (dissolvedC0 rises gently; anoxicC hugs deep crevices/vents)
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
            let rem = c0 - stay;
            for (let k = 0; k < rem; k++) {
              const r = key(seed, t, (i << 8) + k) & 7;
              let nx = gx,
                ny = gy;
              if (r === 0 && gx > 0) nx--;
              else if (r === 1 && gx + 1 < GX) nx++;
              else if (r <= 4 && gy > 0) ny--; // upward mixing into sunlit zone
              else if (gy + 1 < GY) ny++;
              dissolvedNext[nx + GX * ny]++;
            }
          }
          const ca = anoxicC[i];
          if (ca > 0) {
            const stay = ca - floor(ca * 0.24);
            anoxicNext[i] += stay;
            let rem = ca - stay;
            for (let k = 0; k < rem; k++) {
              const r = key(seed, t, (i << 8) + k + 131072) & 7;
              let nx = gx,
                ny = gy;
              if (r <= 1 && gx > 0) nx--;
              else if (r <= 3 && gx + 1 < GX) nx++;
              else if (r === 4 && gy > 0) ny--;
              else if (gy + 1 < GY) ny++; // hugs floor
              anoxicNext[nx + GX * ny]++;
            }
          }
        }
      }
      dissolvedC0.set(dissolvedNext);
      anoxicC.set(anoxicNext);
    }

    // 3. O2 relaxation (surface oxygenated, vents anoxic) + organism shade reset
    shade.fill(0);
    for (let gy = 0; gy < GY; gy++) {
      const targetO2 = clip(1.0 - (gy / (GY - 1)) * 0.82, 0.08, 1.0);
      for (let gx = 0; gx < GX; gx++) {
        const i = gx + GX * gy;
        const ventPull = gy >= GY - 4 && ventCols.some((vc) => abs(vc - gx) <= 2) ? 0.08 : targetO2;
        oxygen[i] += (ventPull - oxygen[i]) * 0.04;
      }
    }
    for (const o of organisms) {
      for (const nd of o.nodes) {
        shade[cellIdx(nd.x, nd.y)] += nd.radius * 0.025;
      }
    }

    // 4. Advect & settle motes (exact conservation!)
    for (let i = motes.length - 1; i >= 0; i--) {
      const m = motes[i];
      m.age++;
      const wv = waterVelocity(m.x, m.y);
      const sink = m.kind === "vent" ? -0.35 : m.kind === "food" ? 0.22 : 0.42;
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
        if (m.age > 260) {
          sediment[clip(floor(m.x / CELL_SIZE), 0, GX - 1)] += m.mass;
          motes.splice(i, 1);
          continue;
        }
      }
    }
  }

  /** Step 2: True Multi-Node Spring-Muscle + Angular Springs + Resistive Force Theory Hydrodynamics! */
  function stepPhysics() {
    const SUBSTEPS = 2;
    const dtSub = 1 / SUBSTEPS;

    for (const o of organisms) {
      o.phaseClock += o.genome.baseFreq;

      // Local sensor nodes read real chemical/food gradients & light (zero oracle!)
      let turnAcc = 0,
        sensorCount = 0;
      for (const nd of o.nodes) {
        if (nd.role !== "sensor") continue;
        sensorCount++;
        const gx = clip(floor(nd.x / CELL_SIZE), 0, GX - 1);
        const gy = clip(floor(nd.y / CELL_SIZE), 0, GY - 1);
        const cL = gx > 0 ? dissolvedC0[gx - 1 + GX * gy] + anoxicC[gx - 1 + GX * gy] : 0;
        const cR = gx + 1 < GX ? dissolvedC0[gx + 1 + GX * gy] + anoxicC[gx + 1 + GX * gy] : 0;
        // Also feel nearby motes within 160u
        let mDx = 0;
        for (let k = 0; k < motes.length; k += 2) {
          const mt = motes[k];
          const dx = mt.x - nd.x,
            dy = mt.y - nd.y;
          if (dx * dx + dy * dy < 160 * 160) mDx += dx > 0 ? 1 : -1;
        }
        const lightGrad = (0.5 - gy / GY) * o.genome.lightGain;
        turnAcc += tanh((cR - cL + mDx * 0.4) * 0.35) * o.genome.sensorGain + lightGrad * 0.25;
      }
      o.turnSignal = sensorCount > 0 ? clip(turnAcc / sensorCount, -1.2, 1.2) : 0;

      // Track remaining energy live across substeps so muscles NEVER perform unpaid work!
      let availE = max(0, o.energy);

      for (let sub = 0; sub < SUBSTEPS; sub++) {
        // Reset per-node forces
        const n = o.nodes.length;
        for (let i = 0; i < n; i++) {
          o.nodes[i].lastFx = 0;
          o.nodes[i].lastFy = 0;
        }

        // A. Linear spring-muscle forces (exact equal-and-opposite Newton's 3rd law!)
        for (const l of o.links) {
          const na = o.nodes[l.a],
            nb = o.nodes[l.b];
          const dx = nb.x - na.x,
            dy = nb.y - na.y;
          const dist = max(1e-3, hypot(dx, dy));
          const ux = dx / dist,
            uy = dy / dist;

          // Asymmetric bell/wave contraction wave (only when energy budget covers work!)
          let targetLen = l.restLen;
          let activeNow = false;
          if (l.active && l.amp > 0 && availE > 0.05) {
            const ph = o.phaseClock + l.phase;
            const wave = sin(ph) + 0.25 * sin(2 * ph);
            targetLen = l.restLen * (1 + l.amp * wave);
            activeNow = true;
          }
          const stretch = dist - targetLen;
          l.lastStrain = stretch / max(1, l.restLen);
          const relV = (nb.vx - na.vx) * ux + (nb.vy - na.vy) * uy;
          let fMag = stretch * l.stiffness * 0.85 + relV * 0.22;
          if (activeNow) {
            const workCost = abs(fMag * relV) * 0.0028 + l.amp * 0.0018;
            if (workCost > availE) {
              // Scale back to passive rest-length force if unaffordable (zero unpaid work!)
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

          // B. Resistive Force Theory (RFT) anisotropic water drag on the link!
          // Perpendicular drag >> parallel drag => REAL emergent swimming from shape + muscle phase!
          const midX = (na.x + nb.x) * 0.5,
            midY = (na.y + nb.y) * 0.5;
          const wv = waterVelocity(midX, midY);
          const vrx = (na.vx + nb.vx) * 0.5 - wv.ux;
          const vry = (na.vy + nb.vy) * 0.5 - wv.uy;
          const vPar = vrx * ux + vry * uy;
          const px = -uy,
            py = ux;
          const vPerp = vrx * px + vry * py;

          const area = l.restLen * 0.055;
          const speedMag = hypot(vrx, vry);
          const dragScale = 1 + speedMag * 0.14;
          const fDragPar = -vPar * 0.025 * area * dragScale;
          const fDragPerp = -vPerp * 0.56 * area * dragScale;
          const dfx = (ux * fDragPar + px * fDragPerp) * 0.5;
          const dfy = (uy * fDragPar + py * fDragPerp) * 0.5;
          na.lastFx += dfx;
          na.lastFy += dfy;
          nb.lastFx += dfx;
          nb.lastFy += dfy;
        }

        // C. Angular posture & active bending muscles (strictly restoring + equal-and-opposite!)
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
            targetAng = wrapAngle(an.restAngle + an.bendAmp * sin(ph) + o.turnSignal * 0.16);
            activeAng = true;
          }
          let diff = wrapAngle(targetAng - curAng);
          let tau = clip(diff * an.stiffness * 8.2, -5.8, 5.8);
          if (activeAng) {
            const angCost = abs(tau) * 0.0014;
            if (angCost > availE) {
              diff = wrapAngle(an.restAngle - curAng);
              tau = clip(diff * an.stiffness * 8.2, -5.8, 5.8);
            } else {
              availE -= angCost;
            }
          }
          // Restoring signs: diff > 0 increases (angB - angA) => arm A rotates clockwise (+ay,-ax), arm B rotates CCW (-by,+bx)!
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

        // D. Internal self-collision repulsion so nodes never fold into a zero-area blob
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

        // E. Integrate each node with buoyancy, spherical Stokes drag, wall & sculpted-seabed contact!
        for (let i = 0; i < n; i++) {
          const nd = o.nodes[i];
          const invM = 1 / max(0.8, nd.mass * 0.75 + 0.5);
          const wv = waterVelocity(nd.x, nd.y);

          // Buoyancy + role density (armor sinks, photo/anchor floats or anchors)
          const roleDens =
            nd.role === "armor" ? 0.14 : nd.role === "jaw" ? 0.04 : nd.role === "photo" ? -0.05 : 0;
          const fBuoyY = (roleDens - nd.buoy * 0.13) * (nd.mass * 0.5 + 0.5);

          // Isotropic node drag (low so link RFT anisotropy dominates propulsion!)
          const dragK = nd.role === "photo" ? 0.08 : 0.042;
          nd.lastFx += (wv.ux - nd.vx) * dragK;
          nd.lastFy += (wv.uy - nd.vy) * dragK + fBuoyY;

          // Floor anchor / crawling stick-slip traction!
          const floorY = bedYAtX(nd.x) - nd.radius;
          nd.anchored = false;
          if (nd.y >= floorY - 3) {
            if (nd.role === "anchor" && nd.buoy < -0.15) {
              nd.anchored = true;
              // Real stick-slip grip: high static traction lets crawlers walk and sessile hydras hold fast!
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

          // World walls & sculpted reef floor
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

      // Commit exact paid mechanical muscle energy
      o.energy = availE;
      // Track smoothed center-of-mass speed
      let vxSum = 0,
        vySum = 0;
      for (const nd of o.nodes) { vxSum += nd.vx; vySum += nd.vy; }
      const sp = hypot(vxSum / o.nodes.length, vySum / o.nodes.length);
      o.speedEma = o.speedEma * 0.92 + sp * 0.08;
    }
  }

  /** Step 3: Node-level collisions, biting, physical fragmentation, grazing, photosynthesis, anoxic catalysis, growth & budding! */
  function stepEcology() {
    const dayPhase = 0.58 + 0.42 * sin((t * 2 * PI) / 480);
    const surfaceSun = max(0.08, dayPhase * sunMult);

    // 1. Photosynthesis (aerobic sunlit) + Anoxic Vent Chemosynthesis (O2-inhibited!) + Mote eating
    for (const o of organisms) {
      let upkeep = 0;
      for (const nd of o.nodes) {
        upkeep += roleUpkeep(nd.role) * (0.65 + nd.mass * 0.35);
        const ci = cellIdx(nd.x, nd.y);
        nd.lastPhotons = 0;

        if (nd.role === "photo") {
          const depthFrac = clip(nd.y / MH, 0, 1);
          const irr = surfaceSun * exp(-depthFrac * 2.2 - shade[ci] * 0.45);
          const eGain = irr * 0.42 * (nd.radius / 10);
          o.energy = min(o.maxEnergy, o.energy + eGain);
          nd.lastPhotons = irr;
          // Emit O2 into local cell!
          oxygen[ci] = min(1.3, oxygen[ci] + irr * 0.018);
          // Conserved C0 uptake when energetic!
          if (o.energy >= BUILD_NODE_ENERGY + 12 && dissolvedC0[ci] > 0 && o.gut < o.nodes.length * 2) {
            dissolvedC0[ci]--;
            o.gut++;
            o.gutEnergy += 12;
          }
        } else if (nd.role === "anchor" && nd.buoy < -0.1) {
          // Obligate Anoxic Chemo-Catalysis! Inhibited by high O2 so deep vents & dark crevices belong to benthic forms!
          const o2Inhib = clip(1.0 - oxygen[ci] * 1.15, 0, 1);
          if (o2Inhib > 0.15 && anoxicC[ci] > 0) {
            anoxicC[ci]--;
            // Converts reduced anoxic C into energy + conserved C0 or direct gut biomass!
            o.energy = min(o.maxEnergy, o.energy + 11 * o2Inhib);
            if (o.gut < o.nodes.length * 2) {
              o.gut++;
              o.gutEnergy += 9;
            } else {
              dissolvedC0[ci]++;
            }
          }
        }
      }
      o.energy -= upkeep;

      // Consume colliding motes via jaw, sensor, or anchor nodes
      for (const nd of o.nodes) {
        if (nd.role !== "jaw" && nd.role !== "anchor" && nd.role !== "sensor") continue;
        if (o.gut >= o.nodes.length * 2) break;
        const reach = nd.radius + (nd.role === "jaw" ? 10 : 5);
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

    // 2. Inter-organism node collisions & JAW BITES (with real physical severing & fragmentation!)
    const severedVictims = new Set<MorphoOrganism>();
    for (let i = 0; i < organisms.length; i++) {
      const a = organisms[i];
      if (a.nodes.length === 0) continue;
      for (let j = i + 1; j < organisms.length; j++) {
        if (a.nodes.length === 0) break;
        const b = organisms[j];
        if (b.nodes.length === 0) continue;
        // Quick bounding check using node 0
        const d0x = a.nodes[0].x - b.nodes[0].x,
          d0y = a.nodes[0].y - b.nodes[0].y;
        if (d0x * d0x + d0y * d0y > 320 * 320) continue;

        for (let ni = a.nodes.length - 1; ni >= 0; ni--) {
          const na = a.nodes[ni];
          for (let nj = b.nodes.length - 1; nj >= 0; nj--) {
            const nb = b.nodes[nj];
            const dx = nb.x - na.x,
              dy = nb.y - na.y;
            const minD = na.radius + nb.radius;
            const d2 = dx * dx + dy * dy;
            if (d2 >= minD * minD || d2 < 1e-4) continue;

            // Soft elastic collision push
            const d = Math.sqrt(d2);
            const push = (minD - d) * 0.22;
            const nx = dx / d,
              ny = dy / d;
            na.vx -= nx * push;
            na.vy -= ny * push;
            nb.vx += nx * push;
            nb.vy += ny * push;

            // Check jaw bite in either direction!
            const tryBite = (pred: MorphoOrganism, pNode: PhysNode, prey: MorphoOrganism, vIdx: number) => {
              if (pNode.role !== "jaw" || t - pNode.lastBite < 10) return false;
              const vNode = prey.nodes[vIdx];
              // 4-bit chemical defense check + armor toughness!
              const mismatch = ((pred.genome.chemKey ^ prey.genome.chemKey) & 15);
              const pop = ((mismatch & 1) + ((mismatch >> 1) & 1) + ((mismatch >> 2) & 1) + ((mismatch >> 3) & 1));
              const biteChance = clip(0.62 / (vNode.toughness * (1 + pop * 0.14)), 0.08, 0.72);
              const roll = (key(seed, t, pNode.id * 97 + vNode.id) & 1023) / 1024;
              pNode.lastBite = t;
              if (roll >= biteChance) return false;

              // Successful bite! Transfer exact conserved integer matter vNode.mass -> pred.gut!
              pred.gut += vNode.mass;
              pred.gutEnergy += 18 * vNode.mass;
              pred.meals++;
              pred.lastMeal = t;
              totalBites++;
              pushEvent({ tick: t, kind: "bite", x: pNode.x, y: pNode.y, x2: vNode.x, y2: vNode.y });

              // Remove victim node & prune incident links/angles!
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
              severedVictims.add(prey);
              return true;
            };

            if (tryBite(a, na, b, nj)) continue;
            if (tryBite(b, nb, a, ni)) break;
          }
        }
      }
    }

    // Handle fragmentation of bitten victims!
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

    // 3. Digestion, growth, starvation, calcification, and mutated offspring budding!
    const newborns: MorphoOrganism[] = [];
    for (let i = organisms.length - 1; i >= 0; i--) {
      const o = organisms[i];
      // Digest gut units into energy + tissue growth!
      if (o.gut > 0 && (t + o.id) % 4 === 0) {
        const ePerUnit = o.gutEnergy / o.gut;
        o.energy = min(o.maxEnergy, o.energy + max(5, ePerUnit * 0.72));
        if (o.nodes.length < min(MAX_NODES_PER_BODY, o.genome.divNodes + 2) && o.energy >= BUILD_NODE_ENERGY) {
          // Grow a new physical node according to genome (or reinforce existing node mass)!
          o.gut--;
          o.gutEnergy = max(0, o.gutEnergy - ePerUnit);
          o.energy -= BUILD_NODE_ENERGY * 0.6;
          // Attach a new bud node to a random existing node using a genome edge or direct bud!
          const curMass = o.nodes.reduce((acc, nd) => acc + nd.mass, 0);
          const pIdx = key(seed, t, o.id * 41 + curMass) % o.nodes.length;
          const pNd = o.nodes[pIdx];
          const gNd = o.genome.nodes[(o.nodes.length) % o.genome.nodes.length];
          const edge = o.genome.edges.find((e) => e.from === pNd.geneIdx) ?? o.genome.edges[0];
          const ang = edge ? edge.angle + (o.nodes.length * 1.1) : (o.nodes.length * 2.1);
          const rNew = max(6, round(9.8 * clip(gNd.size, 0.65, 1.55)));
          const dist = pNd.radius + rNew + 5;
          const nx = clip(pNd.x + cos(ang) * dist, 20, MW - 20);
          const ny = clip(pNd.y + sin(ang) * dist, 20, bedYAtX(nx) - rNew - 4);
          const newIdx = o.nodes.length;
          o.nodes.push({
            id: ++nodeSerial,
            geneIdx: (o.nodes.length) % o.genome.nodes.length,
            role: gNd.role,
            x: nx,
            y: ny,
            vx: pNd.vx,
            vy: pNd.vy,
            radius: rNew,
            mass: 1,
            buoy: gNd.buoy,
            phase: gNd.phase + newIdx * 0.7,
            amp: gNd.amp,
            toughness: roleBaseToughness(gNd.role),
            anchored: false,
            lastPhotons: 0,
            lastBite: -100,
            lastFx: 0,
            lastFy: 0,
          });
          const isAct = gNd.role === "muscle" || pNd.role === "muscle" || Boolean(edge?.active);
          o.links.push({
            a: pIdx,
            b: newIdx,
            restLen: dist,
            stiffness: edge ? edge.stiffness : 0.45,
            active: isAct,
            phase: gNd.phase + newIdx * 0.7,
            amp: isAct ? max(0.14, gNd.amp) : 0,
            lastStrain: 0,
          });
          o.maxEnergy = 36 + (curMass + 1) * 16;
          o.morphClass = classifyMorphology(o);
        } else {
          // Excess digested matter returns conservatively as dissolved C0!
          o.gut--;
          o.gutEnergy = max(0, o.gutEnergy - ePerUnit);
          dissolvedC0[cellIdx(o.nodes[0].x, o.nodes[0].y)]++;
        }
      }

      // Senescence wear & starvation
      const age = t - o.born;
      if (age > 1600) o.energy -= (age - 1600) * 0.00018;

      if (o.energy <= 0 || o.nodes.length === 0) {
        // Death! Armor nodes near bed CALCIFY into physical reef rock; others become carcass motes (exact conservation!)
        deaths++;
        for (const nd of o.nodes) {
          const gx = clip(floor(nd.x / CELL_SIZE), 0, GX - 1);
          if (nd.role === "armor" && nd.y > bedYAtX(nd.x) - 180) {
            calcifiedRock[gx] += nd.mass;
            totalCalcifications += nd.mass;
            pushEvent({ tick: t, kind: "calcify", x: nd.x, y: bedYAtX(nd.x) - 4 });
          } else {
            addMote(nd.x, nd.y, nd.vx * 0.4, nd.vy * 0.4, nd.mass, 15, "carcass");
          }
        }
        if (o.gut > 0) {
          const ref = o.nodes[0];
          addMote(ref ? ref.x : MW * 0.5, ref ? ref.y : MH * 0.5, 0, 0.2, o.gut, 10, "waste");
        }
        organisms.splice(i, 1);
        continue;
      }

      // Reproduction! Bud/divide when developed to divNodes + energetic (conserved exact matter split!)
      const totalOrgMass = o.nodes.reduce((acc, nd) => acc + nd.mass, 0) + o.gut;
      const childNeed = max(3, min(8, floor(o.genome.divNodes * 0.65)));
      if (
        o.nodes.length >= o.genome.divNodes &&
        totalOrgMass >= childNeed + 3 &&
        o.energy >= 28 + childNeed * 4 &&
        organisms.length + newborns.length < MAX_BODIES
      ) {
        // Withdraw exact `childNeed` conserved integer mass from gut first, then trim tail/outer nodes!
        let collected = 0;
        const fromGut = min(o.gut, childNeed);
        o.gut -= fromGut;
        o.gutEnergy = o.gut > 0 ? o.gutEnergy * (o.gut / (o.gut + fromGut)) : 0;
        collected += fromGut;

        // First shave extra mass > 1 from nodes, then trim outer leaf nodes if needed (keeping >= 2 parent nodes!)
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
          const eAvail = o.energy - DIV_ENERGY_COST;
          const childE = max(18, eAvail * 0.48);
          o.energy = max(12, eAvail - childE);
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
          const cx = clip(o.nodes[0].x + cos(ang) * 48, 50, MW - 50);
          const cy = clip(o.nodes[0].y + sin(ang) * 40, 50, bedYAtX(cx) - 40);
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
            speedEma: 0,
            lastMeal: -100,
            lastDiv: t,
            morphClass: "branching",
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
    const cur = totalMatter();
    lastResidual = cur - TOTAL_MATTER;
    if (cur !== TOTAL_MATTER) {
      throw new Error(`MorphoLab matter conservation violation at t=${t}: ${cur} !== ${TOTAL_MATTER}`);
    }
    for (let i = 0; i < GN; i++) {
      if (dissolvedC0[i] < 0 || anoxicC[i] < 0) throw new Error(`Negative chemical pool at t=${t}`);
    }
    for (let i = 0; i < GX; i++) {
      if (sediment[i] < 0 || calcifiedRock[i] < 0) throw new Error(`Negative bed pool at t=${t}`);
    }
    return true;
  }

  // ==================== CONSERVED INTERACTIVE SANDBOX TOOLS ====================

  /** Lifts conserved integer matter from bed sediment into glowing buoyant nutrient motes & dissolved C0! */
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

  /** Physically slices a spring link on an organism — triggers real fragmentation into living pieces! */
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

  /** Sculpt terrain heightfield (adds/subtracts base rock elevation cleanly — purely geometric!). */
  function sculptTerrain(x: number, deltaH: number) {
    const gx0 = clip(floor(x / CELL_SIZE), 0, GX - 1);
    for (let dx = -2; dx <= 2; dx++) {
      const gx = gx0 + dx;
      if (gx < 0 || gx >= GX) continue;
      const w = 1 - abs(dx) / 3;
      baseBed[gx] = clip(baseBed[gx] + deltaH * w, 30, 420);
    }
  }

  /** Live Body-Plan Studio: mutates an organism's genome & re-develops its living body with EXACT conserved mass! */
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
        g.divNodes = min(16, max(g.divNodes, g.nodes.length + 3));
      } else {
        g.nodes[g.nodes.length - 1].role = patch.addLimb;
      }
    }
    if (patch.crankMuscles) {
      g.baseFreq = clip(g.baseFreq + 0.04, 0.08, 0.32);
      for (const nd of g.nodes) nd.amp = clip(nd.amp + 0.08, 0.12, 0.42);
      for (const e of g.edges) e.active = true;
    }
    if (patch.randomMutate) {
      g = mutateGenome(g, seed, t, org.id + 99, true);
    }

    // Re-develop live physical body at same center of mass with EXACT SAME integer total node mass!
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

  /** Spawns a conserved clone of `orgId` nearby by withdrawing exact integer mass from sediment + dissolvedC0! */
  function cloneCreature(orgId: number): number | null {
    const src = organisms.find((o) => o.id === orgId);
    if (!src || organisms.length >= MAX_BODIES) return null;
    const need = max(2, src.nodes.reduce((a, nd) => a + nd.mass, 0));
    let avail = 0;
    for (let i = 0; i < GX; i++) avail += sediment[i];
    for (let i = 0; i < GN; i++) avail += dissolvedC0[i];
    if (avail < need) return null;

    let rem = need;
    const gx0 = clip(floor(src.nodes[0].x / CELL_SIZE), 0, GX - 1);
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
    const cx = clip(src.nodes[0].x + 65, 60, MW - 60);
    const cy = clip(src.nodes[0].y - 35, 60, bedYAtX(cx) - 40);
    const copy = spawnOrganism(src.genome, cx, cy, need, src.id, src.founderId, src.generation, max(45, src.energy));
    return copy.id;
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
      totalCalcifications,
      calcifiedRockTotal: totalCalc,
      morphEntropy,
      classCounts,
      roleCounts,
      totalMatter: TOTAL_MATTER,
      matterResidual: lastResidual,
      dayPhase: 0.58 + 0.42 * sin((t * 2 * PI) / 480),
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
    cloneCreature,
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
