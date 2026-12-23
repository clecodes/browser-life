import { describe, expect, it } from 'vitest';
import {
  defaultSoftRoamConfig,
  KIND_MOUTH,
  KIND_PLAIN,
  PLAN_MODES,
  PLAN_REST,
  planEntry,
  PULSE_IN,
  SOFT_U,
  softPulseStill,
  SoftRoamWorld,
} from '../../apps/lab/src/softroam/kernel.ts';
import { foundSoftRoam, paintSoftRoam, SoftPaintMemory } from '../../apps/lab/src/softroam/view.ts';
import { assertStrictlyMonochrome, captureGreySnapshot2d, renderGreyBodyInset2d, writeGreyContactSheet2d } from '../softroam/climb/draw.ts';
import {
  assayBehavior2d,
  buildAblatedConfig2d,
  buildClimbConfig2d,
  canonicalizePlan2d,
  CLIMB_FOUNDER_GENES,
  CLIMB_FOUNDER_PLAN,
  computeSeedCacheKey2d,
  computeSourceHash2d,
  evaluateSeed2d,
  expressedGenotypeId2d,
  foundUniform2d,
  genotypeId2d,
  graphMorphDistance2d,
  growAlone2d,
  levelUniformScentFreeFood2d,
  LineageTracker2d,
  makeFounderGenotype2d,
  morphDistance2d,
  runRareInvasion2d,
  type Genotype2d,
  type GrownBody2d,
} from '../softroam/climb/lib.ts';

function makeMultiPlan(modes: Record<number, readonly [number, number, number, number?]>): number[] {
  const pl = Array.from({ length: PLAN_MODES }, (_, m) => planEntry(PLAN_REST, 0, m));
  for (const [m, [act, child, next, kind = 0]] of Object.entries(modes)) {
    pl[Number(m)] = planEntry(act, child, next, kind, 0);
  }
  return pl;
}

describe('Soft Roam 2D Phase 0 climb scorer & falsification suite', () => {
  it('kernel clone(), cullBody(), replaceBodyWithPropagule(), and birthParentCids preserve exact digests and invariants', () => {
    const w1 = foundSoftRoam({ seed: 3, size: 64, start: 'bodies', pulse: true });
    w1.advance(120);
    w1.checkInvariants();

    const w2 = w1.clone();
    w2.checkInvariants();
    expect(w2.digest()).toBe(w1.digest());
    for (let s = 0; s < 200; s++) {
      w1.stepOnce();
      w2.stepOnce();
      expect(w1.events.births.length).toBe(w1.events.birthParentCids.length);
      for (const pCid of w1.events.birthParentCids) expect(pCid).toBeGreaterThan(0);
    }
    expect(w2.digest()).toBe(w1.digest());
    w2.checkInvariants();

    // clone(cfgOverride) with kinds disabled sanitizes plan entries cleanly so checkInvariants and stepping never throw.
    const noKindsCfg = { ...w2.cfg };
    delete noKindsCfg.kinds;
    delete noKindsCfg.shellBite;
    delete noKindsCfg.shellLeak;
    delete noKindsCfg.crack;
    delete noKindsCfg.toughness;
    delete noKindsCfg.grip;
    delete noKindsCfg.sight;
    delete noKindsCfg.fear;
    delete noKindsCfg.jaws;
    delete noKindsCfg.pack;
    delete noKindsCfg.crowd;
    delete noKindsCfg.shellThrust;
    delete noKindsCfg.leaf;
    delete noKindsCfg.leafPool;
    delete noKindsCfg.leafPoolMax;
    delete noKindsCfg.steer;
    const wNoKinds = w2.clone(noKindsCfg);
    wNoKinds.checkInvariants();
    wNoKinds.advance(20);
    wNoKinds.checkInvariants();

    // clone(cfgOverride) with depth deleted (`ablateOverrides: { depth: null }`) works without throwing.
    const depthCfg = buildClimbConfig2d({ size: 64, founders: 20, overrides: { depth: 2 } }, 1);
    const ablNoDepth = buildAblatedConfig2d(depthCfg, { overrides: { depth: 2 }, ablateOverrides: { depth: null } });
    expect(ablNoDepth.depth).toBeUndefined();
    const grownDepth = growAlone2d(makeFounderGenotype2d(depthCfg), depthCfg, 300);
    const behNoDepth = assayBehavior2d(grownDepth, makeFounderGenotype2d(depthCfg), depthCfg, ablNoDepth);
    expect(behNoDepth.healthError).toBeNull();

    // clone(cfgOverride) with leafPool disabled returns leafPool matter to reservoir without stranding matter,
    // and cloning >150,000 plans never overflows the call stack!
    expect(w1.leafPool).toBeGreaterThanOrEqual(0);
    w1.reservoir -= 500;
    w1.leafPool += 500;
    expect(w1.residual()).toBe(0);
    const noPoolCfg = { ...w1.cfg };
    delete noPoolCfg.leafPool;
    delete noPoolCfg.leafPoolMax;
    const wNoPool = w1.clone(noPoolCfg);
    expect(wNoPool.leafPool).toBe(0);
    expect(wNoPool.reservoir).toBe(w1.reservoir + w1.leafPool);
    expect(wNoPool.residual()).toBe(0);
    w1.leafPool -= 500;
    w1.reservoir += 500;

    const wBigPlans = new SoftRoamWorld({ ...defaultSoftRoamConfig(), size: 16 });
    const dummyPlan = Uint16Array.from(CLIMB_FOUNDER_PLAN);
    for (let i = 0; i < 150_005; i++) {
      wBigPlans.plans.push(dummyPlan);
      wBigPlans.planParent.push(0);
    }
    const wBigClone = wBigPlans.clone();
    expect(wBigClone.planParent.length).toBe(wBigPlans.planParent.length);

    let targetBody = -1;
    for (let c = 0; c < w2.cap; c++) {
      if (w2.alive[c] && w2.bodySize[w2.body[c]] >= 3) {
        targetBody = w2.body[c];
        break;
      }
    }
    expect(targetBody).toBeGreaterThan(0);
    const removed = w2.cullBody(targetBody);
    expect(removed).toBeGreaterThanOrEqual(3);
    w2.checkInvariants();
    expect(w2.census().residual).toBe(0);
    w2.advance(40);
    w2.checkInvariants();
  });

  it('refuses forbidden scripted sier rules, missing pulse, and out-of-range seeds (7+ or 100+)', () => {
    expect(() => buildClimbConfig2d({ overrides: { sier: 3 } }, 1)).toThrow(/sier/);
    expect(() => buildClimbConfig2d({ overrides: { pulse: null } }, 1)).toThrow(/pulse/);
    expect(() => evaluateSeed2d({ steps: 10 }, 7)).toThrow(/1\.\.6/);
    expect(() => evaluateSeed2d({ steps: 10 }, 100)).toThrow(/1\.\.6/);
  });

  it('--paint grey and BFS-unwrapped body insets are strictly monochrome (R === G === B)', () => {
    const wGarden = foundSoftRoam({ seed: 1, size: 64, start: 'garden', overrides: { crack: 3 } });
    const memG = new SoftPaintMemory();
    memG.observe(wGarden);
    const wSeasons = foundSoftRoam({ seed: 3, size: 64, start: 'seasons' });
    const memS = new SoftPaintMemory();
    memS.observe(wSeasons);
    let maxMouths = 0, maxShells = 0, maxLeaves = 0;
    for (let s = 0; s < 450; s++) {
      wGarden.stepOnce();
      memG.observe(wGarden);
      wSeasons.stepOnce();
      memS.observe(wSeasons);
      const cg = wGarden.census();
      const cs = wSeasons.census();
      if (cg.mouths > maxMouths) maxMouths = cg.mouths;
      if (cg.shells > maxShells) maxShells = cg.shells;
      if (cs.leaves > maxLeaves) maxLeaves = cs.leaves;
    }
    expect(maxMouths).toBeGreaterThan(0);
    expect(maxShells).toBeGreaterThan(0);
    expect(maxLeaves).toBeGreaterThan(0);

    for (const [w, mem] of [[wGarden, memG], [wSeasons, memS]] as const) {
      const snap = captureGreySnapshot2d(w, 4, mem, 4);
      expect(snap.insets.length).toBe(4);
      expect(snap.insetSide * 4 + 3 * 4).toBeLessThanOrEqual(snap.side);
      assertStrictlyMonochrome(snap.rgba);
      for (const inset of snap.insets) assertStrictlyMonochrome(inset);
      void writeGreyContactSheet2d;
    }

    // Extended chain spanning > half of a 16-tile torus unwraps via BFS along mother links without tearing.
    const wChain = new SoftRoamWorld({ ...defaultSoftRoamConfig(), size: 16 });
    const chainPid = wChain.addPlan(Array.from({ length: PLAN_MODES }, (_, m) => planEntry(PLAN_REST, 0, m)));
    let prev = -1;
    for (let i = 0; i < 10; i++) {
      const s = wChain.found(((14 + i) % 16) * SOFT_U, 8 * SOFT_U, CLIMB_FOUNDER_GENES, 1, 100, chainPid);
      expect(s).toBeGreaterThanOrEqual(0);
      if (prev >= 0) {
        wChain.mother[s] = prev;
        wChain.body[s] = wChain.body[prev];
        wChain.bodySize[wChain.body[prev]]++;
        wChain.bodyCount--;
      }
      prev = s;
    }
    const insetChain = renderGreyBodyInset2d(wChain, wChain.body[prev], 96);
    assertStrictlyMonochrome(insetChain);

    const wA = new SoftRoamWorld({ ...defaultSoftRoamConfig(), size: 16, kinds: true, leaf: 1, day: 400 });
    const pid = wA.addPlan(CLIMB_FOUNDER_PLAN);
    const sA = wA.found(8 * SOFT_U, 8 * SOFT_U, CLIMB_FOUNDER_GENES, 1, 120, pid);
    wA.kind[sA] = KIND_PLAIN;

    const wB = wA.clone();
    wB.fam[sA] = 14;
    wB.kind[sA] = KIND_MOUTH;

    // Tiny render scale (`16 * 1 = 16 px` arena) still renders all 4 body insets into the contact sheet without dropping any!
    const tinySnap = captureGreySnapshot2d(wA, 1, undefined, 4);
    expect(tinySnap.side).toBe(16);
    expect(tinySnap.insets.length).toBe(4);

    const pxA = new Uint8Array(16 * 4 * 16 * 4 * 4);
    const pxB = new Uint8Array(16 * 4 * 16 * 4 * 4);
    paintSoftRoam(wA, 'grey', 4, 1, pxA);
    paintSoftRoam(wB, 'grey', 4, 1, pxB);
    assertStrictlyMonochrome(pxA);
    expect(pxA).toEqual(pxB);
  });

  it('morphDistance2d is strictly symmetric and O(2)-invariant (translation, 2D rotation, reflection) to < 1e-12', () => {
    const transformCloud = (pts: [number, number][], theta: number, reflect: boolean, tx: number, ty: number): GrownBody2d => {
      const c = Math.cos(theta), s = Math.sin(theta);
      const raw = pts.map(([x, y]) => {
        const ry = reflect ? -y : y;
        return [c * x - s * ry + tx, s * x + c * ry + ty] as [number, number];
      });
      const mx = raw.reduce((acc, p) => acc + p[0], 0) / raw.length;
      const my = raw.reduce((acc, p) => acc + p[1], 0) / raw.length;
      const pos = new Float64Array(2 * raw.length);
      raw.forEach(([x, y], i) => {
        pos[2 * i] = x - mx;
        pos[2 * i + 1] = y - my;
      });
      return {
        cells: raw.length,
        pos,
        kinds: new Uint8Array(raw.length),
        edges: [],
        edgeRests: [],
        releases: 0,
        settled: true,
        healthError: null,
        spanMajorD: 3,
        spanMinorD: 2,
        diameterD: 4,
        grownWorld: null,
        focalBody: 1,
      };
    };

    const lShape: [number, number][] = [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [0, 2]];
    const line6: [number, number][] = [[-2.5, 0], [-1.5, 0], [-0.5, 0], [0.5, 0], [1.5, 0], [2.5, 0]];
    const baseL = transformCloud(lShape, 0, false, 0, 0);
    const baseLine = transformCloud(line6, 0, false, 0, 0);

    for (const ang of [0.37, 1.23, 2.71, 4.89]) {
      for (const refl of [false, true]) {
        const rotL = transformCloud(lShape, ang, refl, 17.3, -9.1);
        expect(morphDistance2d(baseL, rotL)).toBeLessThan(1e-12);
      }
    }

    const dRef = morphDistance2d(baseL, baseLine);
    expect(dRef).toBeGreaterThan(0.25);
    expect(Math.abs(dRef - morphDistance2d(baseLine, baseL))).toBeLessThan(1e-14);
    for (const angA of [0.19, 1.81, 3.92]) {
      for (const reflA of [false, true]) {
        const a = transformCloud(lShape, angA, reflA, -4, 11);
        const b = transformCloud(line6, angA * 1.7 + 0.6, !reflA, 8, -3);
        expect(Math.abs(morphDistance2d(a, b) - dRef)).toBeLessThan(1e-12);
      }
    }
  });

  it('LineageTracker2d preserves cryptic unreachable-mode mutations and assigns distinct originIds to real kernel convergent births', () => {
    // With `mut: 1.0, planMut: 0, pulseMut: 0`, each dividing founder cell mutates each of the 5 genes by +-mutStep
    // (2^5 = 32 possible mutant genotypes, none equal to the founder). Giving 48 founders `store = 2 * birthStore`
    // and calling real `w.stepOnce()` divides all 48 founders through `SoftRoamWorld.divide()`; by the Pigeonhole
    // Principle (48 > 32), genuine kernel births deterministically produce multiple independent convergent pairs!
    const cfg = buildClimbConfig2d(
      {
        size: 64,
        founders: 48,
        overrides: { mut: 1.0, planMut: 0, pulseMut: 0 },
      },
      2,
    );
    const fg = makeFounderGenotype2d(cfg);
    const w = foundUniform2d(cfg, { founders: 48, genotype: fg });
    for (let c = 0; c < w.cap; c++) {
      if (w.alive[c]) {
        const add = 2 * cfg.birthStore + 4 - w.store[c];
        if (add > 0 && w.reservoir >= add) {
          w.store[c] += add;
          w.reservoir -= add;
        }
      }
    }
    w.checkInvariants();
    const tracker = new LineageTracker2d(w, fg);

    // Also verify levelUniformScentFreeFood2d sets strictly uniform food across every tile and exact zero scent!
    levelUniformScentFreeFood2d(w, 6);
    expect(w.census().residual).toBe(0);
    expect(Math.min(...w.food)).toBe(Math.max(...w.food));
    expect(Math.max(...w.scent)).toBe(0);

    // Step the real kernel once: all 48 founders divide via `SoftRoamWorld.divide()`.
    w.stepOnce();
    expect(w.events.births.length).toBeGreaterThan(32);
    tracker.observeStep(w);

    const nodesByGid = new Map<string, number[]>();
    for (const node of tracker.nodes) {
      if (node.nodeId === 0) continue;
      const list = nodesByGid.get(node.gid) ?? [];
      list.push(node.nodeId);
      nodesByGid.set(node.gid, list);
    }
    const convergentGroups = [...nodesByGid.values()].filter((ids) => ids.length >= 2);
    expect(convergentGroups.length).toBeGreaterThan(0);
    const [originA, originB] = convergentGroups[0];
    expect(originA).not.toBe(originB);
    expect(tracker.nodes[originA].parentNodeId).toBe(0);
    expect(tracker.nodes[originB].parentNodeId).toBe(0);

    // Cryptic mutation in currently-unreachable mode 7 changes `genotypeId2d` (rawKey) while `expressedGenotypeId2d` matches.
    const crypticRaw = [...CLIMB_FOUNDER_PLAN];
    crypticRaw[7] = planEntry(0, 7, 15, 0, 0);
    const crypticCanon = canonicalizePlan2d(crypticRaw, cfg);
    const crypticG: Genotype2d = { ...fg, ...crypticCanon };
    expect(genotypeId2d(crypticG)).not.toBe(genotypeId2d(fg));
    expect(expressedGenotypeId2d(crypticG)).toBe(expressedGenotypeId2d(fg));

    const sh = computeSourceHash2d();
    expect(sh).toMatch(/^[0-9a-f]{64}$/);
    const k1 = computeSeedCacheKey2d(sh, { size: 64 }, 1, false);
    const k2 = computeSeedCacheKey2d(sh, { size: 64 }, 2, false);
    const k3 = computeSeedCacheKey2d(sh, { size: 64, overrides: { bite: 5 } }, 1, false);
    expect(k1).toMatch(/^[0-9a-f]{64}$/);
    expect(k1).not.toBe(k2);
    expect(k1).not.toBe(k3);
  });

  it('runRareInvasion2d sham-vs-sham control has exact zero bias (invader === resident gives diff === 0)', () => {
    const cfg = buildClimbConfig2d({ size: 64, founders: 64 }, 1);
    const fg = makeFounderGenotype2d(cfg);
    const shamCheck = runRareInvasion2d(cfg, fg, fg, {
      seed: 1,
      draws: 3,
      eqSteps: 300,
      invSteps: 500,
      founders: 64,
    });
    expect(shamCheck.validContest).toBe(true);
    expect(shamCheck.healthError).toBeNull();
    expect(shamCheck.pass).toBe(false);
    expect(shamCheck.medianDiff).toBe(0);
    expect(shamCheck.invaderShares).toEqual(shamCheck.shamShares);
  });

  it('Falsification A: returns score === 0 on high-mutation neutral drift (planMut = 0.25 with flat/ablated physics)', () => {
    const res = evaluateSeed2d(
      {
        name: 'falsify-neutral-drift',
        size: 64,
        founders: 36,
        steps: 2500,
        cadence: 250,
        overrides: {
          planMut: 0.25,
          mut: 0.15,
          pulseMut: 0.25,
          pulseThrust: 0,
          pulseFlex: 0,
          drain: null,
          kinds: null,
        },
      },
      1,
      { quick: true },
    );
    expect(res.healthy).toBe(true);
    expect(res.distinctGenotypesEver).toBeGreaterThan(20);
    expect(res.inventions.length).toBe(0);
    expect(res.score).toBe(0);
  });

  it('Falsification B: returns score === 0 on blocked/starved crooked growth of a founder or cyclic chain plan', () => {
    const cfg = buildClimbConfig2d({ size: 64, founders: 32 }, 2);
    const fg = makeFounderGenotype2d(cfg);

    const grownFounder = growAlone2d(fg, cfg);
    expect(grownFounder.cells).toBe(1);
    expect(grownFounder.settled).toBe(true);

    const chainA: Genotype2d = {
      ...fg,
      ...canonicalizePlan2d(makeMultiPlan({ 0: [0, 1, 15], 1: [0, 2, 15], 2: [0, 3, 15], 3: [0, 4, 15], 4: [4, 0, 4] }), cfg),
    };
    const chainB: Genotype2d = {
      ...fg,
      ...canonicalizePlan2d(makeMultiPlan({ 0: [0, 7, 15], 7: [0, 3, 15], 3: [0, 9, 15], 9: [0, 12, 15], 12: [4, 0, 12] }), cfg),
    };
    const gA = growAlone2d(chainA, cfg);
    const gB = growAlone2d(chainB, cfg);
    expect(gA.cells).toBe(5);
    expect(gB.cells).toBe(5);
    expect(graphMorphDistance2d(gA, gB)).toBe(0);
    expect(morphDistance2d(gA, gB)).toBeLessThan(0.08);

    const starvedRun = evaluateSeed2d(
      {
        name: 'falsify-starved-crooked',
        size: 64,
        founders: 30,
        steps: 1500,
        cadence: 250,
        overrides: {
          planMut: 0.08,
          leakCell: 0.06,
          leakSide: 0.04,
          patchEvery: 80,
          pulseThrust: 0,
          pulseFlex: 0,
        },
      },
      2,
      { quick: true },
    );
    expect(starvedRun.score).toBe(0);
  });

  it('Falsification C: rejects a neutral/costly shape mutation hitchhiking on BOTH scalar-gene and 1-cell pulse-throttle winners', () => {
    const cfg = buildClimbConfig2d(
      {
        size: 64,
        founders: 64,
        founderGenes: [0, 384, -512, 0, 0],
        overrides: {
          drain: null,
          kinds: null,
          pulseThrust: 0.8,
          pulseFlex: 0,
          moveCost: 0.08,
          scentGain: 6,
          leakSide: 0.012,
        },
      },
      3,
    );
    const wastefulFounder = makeFounderGenotype2d(cfg, [0, 384, -512, 0, 0]);
    // Energy-saving pulse network (`go = -127` throttles wasteful blind drive) + better chase gene `[420, 64, -128, 0, 0]`.
    const savingPulse = softPulseStill();
    savingPulse[2 * PULSE_IN] = -127;
    const fastGenes: [number, number, number, number, number] = [420, 64, -128, 0, 0];

    const hitchPlan = canonicalizePlan2d(
      makeMultiPlan({ 0: [0, 1, 15], 1: [0, 2, 15], 2: [0, 3, 15], 3: [4, 0, 3] }),
      cfg,
    );
    const hitchhiker: Genotype2d = {
      ...wastefulFounder,
      ...hitchPlan,
      genes: fastGenes,
      pulseW: savingPulse,
      pulseKey: savingPulse.join(','),
    };

    const grownHitch = growAlone2d(hitchhiker, cfg);
    expect(grownHitch.cells).toBe(4);

    // Against the fully matched 1-cell resident `(founderPlan, fastGenes, savingPulse)` enforced by our hitchhiking guard,
    // the 4-cell hitchhiker has zero multi-cell fitness edge (`pass === false`)!
    const fullyMatchedResident: Genotype2d = {
      ...wastefulFounder,
      genes: fastGenes,
      pulseW: savingPulse,
      pulseKey: savingPulse.join(','),
    };
    expect(genotypeId2d(hitchhiker)).not.toBe(genotypeId2d(fullyMatchedResident));
    const vsMatched = runRareInvasion2d(cfg, fullyMatchedResident, hitchhiker, {
      seed: 3,
      draws: 3,
      eqSteps: 400,
      invSteps: 1500,
      founders: 64,
    });
    expect(vsMatched.pass).toBe(false);
  });
});
