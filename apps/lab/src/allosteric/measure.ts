// Observer for Allosteric Reef: infers hierarchical assembly levels and evolutionary trait distributions
// purely from the bond graph, monomer recipes, and flow field.

import {
  CELL_COUNT,
  MAX_PORTS,
  TYPE_ARC,
  TYPE_CAP,
  TYPE_JOINT,
  type AllostericWorld,
} from "./kernel.ts";

export interface HierarchyStats {
  step: number;
  activeParticles: number;
  maxParticles: number;
  freeMonomers: number;
  /** Level 1: connected Tier-1-only motifs of size >= 3 (rings, arcs, rods). */
  l1Motifs: number;
  /** Closed Tier-1 cycles (e.g. 4..8-rings or capsules). */
  l1ClosedRings: number;
  l1MeanSize: number;
  /** Level 2: Tier-1+2 components with >= 2 distinct Level-1 motifs and >= 1 bridging cap (all, docked or not). */
  l2Modules: number;
  /** Level 3: assemblies joining >= 2 distinct Level-2 modules through Tier-3 bonds between modules. */
  l3Reefs: number;
  /** Level-2 modules that sit inside a Level-3 reef. */
  modulesInL3: number;
  /** Module count of the biggest reef. */
  largestReefModules: number;
  /** Tier-3 bonds whose two ends belong to different Tier-1+2 components. */
  interModuleT3Bonds: number;
  /** Largest assembly over all tiers / active particles: a gel warning above ~0.35. */
  gelFraction: number;
  /** Level 4: assemblies joining >= 2 distinct Level-3 reefs through Tier-4 bonds between reefs. */
  l4Colonies: number;
  reefsInL4: number;
  largestColonyReefs: number;
  interReefT4Bonds: number;
  tier4Bonds: number;
  tier4Breaks: number;
  particlesInL2Plus: number;
  particlesInL3: number;
  largestAssembly: number;
  /** Hairball/gelation index: fraction of Tier-2 bonds attached to non-motif monomers (<2 Tier-1 bonds). */
  prematureCrosslinkShare: number;
  tier1Bonds: number;
  tier2Bonds: number;
  tier3Bonds: number;
  anchoredCaps: number;
  flowDeflection: number;
  wakeFraction: number;
  jetFraction: number;
  tier1Breaks: number;
  tier2Breaks: number;
  tier3Breaks: number;
  anchorBreaks: number;
  shedEvents: number;
  // Layer 5: heredity & evolutionary turnover observables.
  births: number;
  deaths: number;
  mutations: number;
  meanGeneration: number;
  distinctClades: number;
  meanArcDeg: number;
  stdArcDeg: number;
  meanCapDeg: number;
  meanMixArc: number;
  meanMixJoint: number;
  meanMixCap: number;
  arcCount: number;
  jointCount: number;
  capCount: number;
  matterResidual: number;
}

export function measureWorld(w: AllostericWorld): HierarchyStats {
  const n = w.n;
  let activeParticles = 0;
  let freeMonomers = 0;
  let tier1Bonds = 0;
  let tier2Bonds = 0;
  let tier3Bonds = 0;
  let prematureT2 = 0;
  let anchoredCaps = 0;

  let sumArcDeg = 0;
  let sumCapDeg = 0;
  let sumMixArc = 0;
  let sumMixJoint = 0;
  let sumGen = 0;
  let arcCount = 0;
  let jointCount = 0;
  let capCount = 0;
  const clades = new Set<number>();

  const t1Deg = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (!w.alive[i]) continue;
    activeParticles++;
    if (w.type[i] === TYPE_ARC) arcCount++;
    else if (w.type[i] === TYPE_JOINT) jointCount++;
    else capCount++;

    sumArcDeg += w.gArcDeg[i];
    sumCapDeg += w.gCapDeg[i];
    sumMixArc += w.gMixArc[i];
    sumMixJoint += w.gMixJoint[i];
    sumGen += w.generation[i];
    clades.add(w.cladeId[i]);

    const base = i * MAX_PORTS;
    let deg = 0;
    for (let p = 0; p < MAX_PORTS; p++) {
      const t = w.bondTier[base + p];
      if (t > 0) {
        deg++;
        if (t === 1) t1Deg[i]++;
        const j = w.bondTarget[base + p];
        if (j > i) {
          if (t === 1) tier1Bonds++;
          else if (t === 2) tier2Bonds++;
          else if (t === 3) tier3Bonds++;
        }
      }
    }
    if (deg === 0) freeMonomers++;
    if (w.anchored[i]) anchoredCaps++;
  }

  const invAct = activeParticles > 0 ? 1 / activeParticles : 0;
  const meanArcDeg = sumArcDeg * invAct;
  let varArc = 0;
  for (let i = 0; i < n; i++) {
    if (!w.alive[i]) continue;
    const d = w.gArcDeg[i] - meanArcDeg;
    varArc += d * d;
  }
  const stdArcDeg = activeParticles > 0 ? Math.sqrt(varArc * invAct) : 0;
  const meanCapDeg = sumCapDeg * invAct;
  const meanMixArc = sumMixArc * invAct;
  const meanMixJoint = sumMixJoint * invAct;
  const meanMixCap = Math.max(0, 100 - meanMixArc - meanMixJoint);
  const meanGeneration = sumGen * invAct;

  for (let i = 0; i < n; i++) {
    if (!w.alive[i]) continue;
    const base = i * MAX_PORTS;
    for (let p = 0; p < MAX_PORTS; p++) {
      if (w.bondTier[base + p] !== 2) continue;
      const j = w.bondTarget[base + p];
      if (j <= i) continue;
      const ti = w.type[i];
      const tj = w.type[j];
      const coreNode = ti === TYPE_ARC || ti === TYPE_JOINT ? i : tj === TYPE_ARC || tj === TYPE_JOINT ? j : -1;
      if (coreNode >= 0 && t1Deg[coreNode] < 2) prematureT2++;
    }
  }

  // 1. Level-1 connected components over Tier-1 bonds ONLY.
  const l1Comp = new Int32Array(n).fill(-1);
  const queue = new Int32Array(n);
  let l1Count = 0;
  let l1Motifs = 0;
  let l1ClosedRings = 0;
  let l1TotalNodes = 0;
  const motifIsReal: boolean[] = [];

  for (let i = 0; i < n; i++) {
    if (!w.alive[i] || l1Comp[i] >= 0) continue;
    if (w.type[i] === TYPE_CAP) continue;
    let qh = 0;
    let qt = 0;
    l1Comp[i] = l1Count;
    queue[qt++] = i;
    let edges = 0;
    let allDeg2 = true;
    while (qh < qt) {
      const u = queue[qh++];
      const base = u * MAX_PORTS;
      let uT1 = 0;
      for (let p = 0; p < MAX_PORTS; p++) {
        if (w.bondTier[base + p] !== 1) continue;
        uT1++;
        edges++;
        const v = w.bondTarget[base + p];
        if (l1Comp[v] < 0) {
          l1Comp[v] = l1Count;
          queue[qt++] = v;
        }
      }
      if (uT1 !== 2) allDeg2 = false;
    }
    const isMotif = qt >= 3;
    motifIsReal.push(isMotif);
    if (isMotif) {
      l1Motifs++;
      l1TotalNodes += qt;
      if (allDeg2 && (edges >> 1) >= qt) l1ClosedRings++;
    }
    l1Count++;
  }

  // 2. Level-2 modules: components over Tier-1 + Tier-2 bonds holding >= 2 real motifs and >= 1 bridging cap.
  const l2Comp = new Int32Array(n).fill(-1);
  const moduleIsReal: boolean[] = [];
  const moduleSize: number[] = [];
  let l2Count = 0;
  for (let i = 0; i < n; i++) {
    if (!w.alive[i] || l2Comp[i] >= 0) continue;
    let qh = 0;
    let qt = 0;
    l2Comp[i] = l2Count;
    queue[qt++] = i;
    const motifsSeen = new Set<number>();
    let bridgingCaps = 0;
    while (qh < qt) {
      const u = queue[qh++];
      const mId = l1Comp[u];
      if (mId >= 0 && motifIsReal[mId]) motifsSeen.add(mId);
      const base = u * MAX_PORTS;
      let capT2 = 0;
      for (let p = 0; p < MAX_PORTS; p++) {
        const t = w.bondTier[base + p];
        if (t !== 1 && t !== 2) continue;
        if (t === 2) capT2++;
        const v = w.bondTarget[base + p];
        if (l2Comp[v] < 0) {
          l2Comp[v] = l2Count;
          queue[qt++] = v;
        }
      }
      if (w.type[u] === TYPE_CAP && capT2 >= 2) bridgingCaps++;
    }
    moduleIsReal.push(motifsSeen.size >= 2 && bridgingCaps >= 1);
    moduleSize.push(qt);
    l2Count++;
  }

  // 3. Level-3 reefs: full-graph components joining >= 2 distinct real modules through Tier-3 bonds
  // between different modules. Anchoring alone never makes a reef.
  const fullComp = new Int32Array(n).fill(-1);
  const reefIsReal = new Uint8Array(n);
  let l2Modules = 0;
  let l3Reefs = 0;
  let modulesInL3 = 0;
  let largestReefModules = 0;
  let interModuleT3Bonds = 0;
  let particlesInL2Plus = 0;
  let particlesInL3 = 0;
  let largestAssembly = 0;

  for (let i = 0; i < n; i++) {
    if (!w.alive[i] || fullComp[i] >= 0) continue;
    let qh = 0;
    let qt = 0;
    fullComp[i] = i;
    queue[qt++] = i;
    const modulesSeen = new Set<number>();
    let compInterT3 = 0;
    while (qh < qt) {
      const u = queue[qh++];
      if (moduleIsReal[l2Comp[u]]) modulesSeen.add(l2Comp[u]);
      const base = u * MAX_PORTS;
      for (let p = 0; p < MAX_PORTS; p++) {
        const t = w.bondTier[base + p];
        if (t === 0 || t === 4) continue;
        const v = w.bondTarget[base + p];
        if (t === 3 && v > u && l2Comp[u] !== l2Comp[v]) compInterT3++;
        if (fullComp[v] < 0) {
          fullComp[v] = i;
          queue[qt++] = v;
        }
      }
    }
    if (qt > largestAssembly) largestAssembly = qt;
    interModuleT3Bonds += compInterT3;
    l2Modules += modulesSeen.size;
    let modParticles = 0;
    for (const m of modulesSeen) modParticles += moduleSize[m];
    particlesInL2Plus += modParticles;
    if (modulesSeen.size >= 2 && compInterT3 >= 1) {
      reefIsReal[i] = 1;
      l3Reefs++;
      modulesInL3 += modulesSeen.size;
      particlesInL3 += qt;
      if (modulesSeen.size > largestReefModules) largestReefModules = modulesSeen.size;
    }
  }

  // 4. Level-4 colonies: components over all tiers joining >= 2 distinct reefs through Tier-4 bonds between them.
  const colComp = new Int32Array(n).fill(-1);
  let l4Colonies = 0;
  let reefsInL4 = 0;
  let largestColonyReefs = 0;
  let interReefT4Bonds = 0;
  let tier4Bonds = 0;
  for (let i = 0; i < n; i++) {
    if (!w.alive[i] || colComp[i] >= 0) continue;
    let qh = 0;
    let qt = 0;
    colComp[i] = i;
    queue[qt++] = i;
    const reefsSeen = new Set<number>();
    let compInterT4 = 0;
    while (qh < qt) {
      const u = queue[qh++];
      if (reefIsReal[fullComp[u]]) reefsSeen.add(fullComp[u]);
      const base = u * MAX_PORTS;
      for (let p = 0; p < MAX_PORTS; p++) {
        const t = w.bondTier[base + p];
        if (t === 0) continue;
        const v = w.bondTarget[base + p];
        if (t === 4 && v > u) {
          tier4Bonds++;
          if (fullComp[u] !== fullComp[v]) compInterT4++;
        }
        if (colComp[v] < 0) {
          colComp[v] = i;
          queue[qt++] = v;
        }
      }
    }
    if (qt > largestAssembly) largestAssembly = qt;
    interReefT4Bonds += compInterT4;
    if (reefsSeen.size >= 2 && compInterT4 >= 1) {
      l4Colonies++;
      reefsInL4 += reefsSeen.size;
      if (reefsSeen.size > largestColonyReefs) largestColonyReefs = reefsSeen.size;
    }
  }

  // 5. Flow field metrics.
  const spd = w.flow.speed;
  let mean = 0;
  let wakeCells = 0;
  let jetCells = 0;
  for (let i = 0; i < CELL_COUNT; i++) {
    const s = spd[i];
    mean += s;
    if (s < 0.72) wakeCells++;
    else if (s > 1.25) jetCells++;
  }
  mean /= CELL_COUNT;
  let varSum = 0;
  for (let i = 0; i < CELL_COUNT; i++) {
    const d = spd[i] - mean;
    varSum += d * d;
  }

  return {
    step: w.stepCount,
    activeParticles,
    maxParticles: w.n,
    freeMonomers,
    l1Motifs,
    l1ClosedRings,
    l1MeanSize: l1Motifs > 0 ? l1TotalNodes / l1Motifs : 0,
    l2Modules,
    l3Reefs,
    modulesInL3,
    largestReefModules,
    interModuleT3Bonds,
    gelFraction: activeParticles > 0 ? largestAssembly / activeParticles : 0,
    l4Colonies,
    reefsInL4,
    largestColonyReefs,
    interReefT4Bonds,
    tier4Bonds,
    tier4Breaks: w.tier4Breaks,
    particlesInL2Plus,
    particlesInL3,
    largestAssembly,
    prematureCrosslinkShare: tier2Bonds > 0 ? prematureT2 / tier2Bonds : 0,
    tier1Bonds,
    tier2Bonds,
    tier3Bonds,
    anchoredCaps,
    flowDeflection: Math.sqrt(varSum / CELL_COUNT),
    wakeFraction: wakeCells / CELL_COUNT,
    jetFraction: jetCells / CELL_COUNT,
    tier1Breaks: w.tier1Breaks,
    tier2Breaks: w.tier2Breaks,
    tier3Breaks: w.tier3Breaks,
    anchorBreaks: w.anchorBreaks,
    shedEvents: w.shedEvents,
    births: w.births,
    deaths: w.deaths,
    mutations: w.mutations,
    meanGeneration,
    distinctClades: clades.size,
    meanArcDeg,
    stdArcDeg,
    meanCapDeg,
    meanMixArc,
    meanMixJoint,
    meanMixCap,
    arcCount,
    jointCount,
    capCount,
    matterResidual: w.matterResidual(),
  };
}
