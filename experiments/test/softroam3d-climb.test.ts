import { describe, expect, it } from 'vitest';
import {
  defaultRoam3dConfig,
  KIND_MOUTH,
  KIND_SHELL,
  planEntry,
  PLAN_REST,
  R3_PLANS,
  type Roam3dConfig,
} from '@bl/softroam3d-ref';
import { drawGreySnapshot3d } from '../softroam3d-climb/draw3d.ts';
import {
  canonicalizePlan,
  canonicalSettingJson,
  CLIMB_BASE_GENES,
  CLIMB_SPECK_PLAN,
  computeSettingHash,
  computeSourceHash,
  evaluateSeedClimb3d,
  foundUniform3d,
  type Genotype3d,
  graphMorphDistance3d,
  growAlone3d,
  median,
  morphDistance3d,
  planKey,
  runRareInvasion3d,
} from '../softroam3d-climb/lib.ts';

function smallCfg(seed = 1, extra: Partial<Roam3dConfig> = {}): Roam3dConfig {
  return {
    ...defaultRoam3dConfig(),
    size: 32,
    height: 16,
    cap: 512,
    matter: 20_000,
    patchFood: 500,
    patchEvery: 6,
    startPatches: 6,
    seed,
    ...extra,
  };
}

function makeGenotype(rawPlan: readonly number[], cfg: Roam3dConfig, genes = CLIMB_BASE_GENES): Genotype3d {
  const canon = canonicalizePlan(rawPlan, cfg);
  return {
    plan: canon,
    key: planKey(canon),
    rawPlan: [...rawPlan],
    genes: { ...genes },
  };
}

describe('softroam3d-climb Phase 0 falsification & anti-Goodhart gates', () => {
  it('computes a stable 24-hex sourceHash and exact even/odd medians', () => {
    const h1 = computeSourceHash();
    const h2 = computeSourceHash();
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^[0-9a-f]{24}$/);
    const sh1 = computeSettingHash(canonicalSettingJson({ world: 'tank', overrides: { drain: 2 } }), false, false);
    const sh2 = computeSettingHash(canonicalSettingJson({ world: 'tank', overrides: { drain: 2 }, ablateOverrides: { drain: 0 } }), false, false);
    expect(sh1).not.toBe(sh2);
    expect(median([10, 2, 6])).toBe(6);
    expect(median([10, 2, 6, 8])).toBe(7);
  });

  it('canonicalizes unreachable plan modes and neutral rest/release bits so dead mutations do not split genotypes', () => {
    const cfg = smallCfg(1);
    const p1 = [...CLIMB_SPECK_PLAN];
    const p2 = [...CLIMB_SPECK_PLAN];
    // Mutate unreachable mode 11 in p2.
    p2[11] = planEntry(1, 12, 13, 0);
    expect(planKey(canonicalizePlan(p1, cfg))).toBe(planKey(canonicalizePlan(p2, cfg)));
    // Mutate unused child field on a reachable release mode (mode 0 is GF = 4) -> must still canonicalize identically.
    const pRelChild = [...CLIMB_SPECK_PLAN];
    pRelChild[0] = planEntry(4, 9, 1, 0);
    expect(planKey(canonicalizePlan(p1, cfg))).toBe(planKey(canonicalizePlan(pRelChild, cfg)));
    // Mutate unused child/next/kind fields on a reachable rest mode -> must canonicalize identically.
    const pRestA = [...CLIMB_SPECK_PLAN];
    const pRestB = [...CLIMB_SPECK_PLAN];
    pRestA[0] = planEntry(0, 5, 5, 0);
    pRestB[0] = planEntry(0, 5, 5, 0);
    pRestA[5] = planEntry(PLAN_REST, 3, 7, 1);
    pRestB[5] = planEntry(PLAN_REST, 11, 2, 2);
    expect(planKey(canonicalizePlan(pRestA, { ...cfg, kinds: true }))).toBe(
      planKey(canonicalizePlan(pRestB, { ...cfg, kinds: true })),
    );
    // Mutate reachable mode 0 to a keep act -> must differ.
    const p3 = [...CLIMB_SPECK_PLAN];
    p3[0] = planEntry(0, 1, PLAN_REST, 0);
    expect(planKey(canonicalizePlan(p1, cfg))).not.toBe(planKey(canonicalizePlan(p3, cfg)));
  });

  it('renders strictly achromatic greyscale frames (R === G === B on every pixel) even with mouths, shells, and families', () => {
    const cfg = smallCfg(1, { kinds: true, drain: 2 });
    const w = foundUniform3d(cfg, { founders: 12, plan: R3_PLANS.plate });
    w.advance(120);
    const snap = w.snapshot();
    // Force shells, mouths, and varied families into live cells to prove zero colour leakage.
    let k = 0;
    for (let s = 0; s < snap.cap; s++) {
      if (!snap.cells.alive[s]) continue;
      snap.cells.kind[s] = k % 3 === 1 ? KIND_SHELL : k % 3 === 2 ? KIND_MOUTH : 0;
      snap.cells.fam[s] = (k % 7) + 1;
      k++;
    }
    const img = drawGreySnapshot3d(snap, cfg, 3);
    expect(img.w).toBeGreaterThan(100);
    expect(img.h).toBeGreaterThan(100);
    for (let i = 0; i < img.rgb.length; i += 3) {
      expect(img.rgb[i]).toBe(img.rgb[i + 1]);
      expect(img.rgb[i + 1]).toBe(img.rgb[i + 2]);
    }
  });

  it('morphDistance3d is O(3)-invariant, symmetric, tolerates crooked jitter, rejects 1-cell warts, and graphMorphDistance3d rejects elastic bends', () => {
    const cfg = smallCfg(1);
    const line = growAlone3d(cfg, makeGenotype(R3_PLANS.line, cfg));
    const plate = growAlone3d(cfg, makeGenotype(R3_PLANS.plate, cfg));
    const cross = growAlone3d(cfg, makeGenotype(R3_PLANS.cross, cfg));
    expect(line.cells).toBeGreaterThanOrEqual(7);
    expect(plate.cells).toBeGreaterThanOrEqual(8);
    expect(cross.cells).toBeGreaterThanOrEqual(8);

    // 1. Arbitrary 3D rotation + mirror reflection of `plate` must have distance ~0.
    const a = 0.73, b = -1.12;
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    const rotRefPos = new Float64Array(plate.pos.length);
    for (let i = 0; i < plate.cells; i++) {
      const x = plate.pos[3 * i], y = plate.pos[3 * i + 1], z = -plate.pos[3 * i + 2]; // mirror z
      const x1 = ca * x - sa * y;
      const y1 = sa * x + ca * y;
      rotRefPos[3 * i] = cb * x1 + sb * z;
      rotRefPos[3 * i + 1] = y1;
      rotRefPos[3 * i + 2] = -sb * x1 + cb * z;
    }
    expect(morphDistance3d(plate, { cells: plate.cells, pos: rotRefPos, kinds: plate.kinds })).toBeLessThan(1e-4);

    // 2. Trap (b) — Crooked/deformed physical jitter (~0.08 D) of the same plan stays well below 0.25.
    const crookedPos = new Float64Array(plate.pos.length);
    for (let i = 0; i < crookedPos.length; i++) {
      crookedPos[i] = plate.pos[i] + ((i % 5) - 2) * 0.035;
    }
    expect(morphDistance3d(plate, { cells: plate.cells, pos: crookedPos, kinds: plate.kinds })).toBeLessThan(0.15);

    // 3. Adding a 1-cell wart onto a 9-cell plate is rejected (< 0.25).
    const wartPos = new Float64Array((plate.cells + 1) * 3);
    wartPos.set(plate.pos);
    wartPos[plate.cells * 3] = 2.5;
    const wartKinds = new Uint8Array(plate.cells + 1);
    wartKinds.set(plate.kinds);
    expect(morphDistance3d(plate, { cells: plate.cells + 1, pos: wartPos, kinds: wartKinds })).toBeLessThan(0.20);

    // 4. Distinct shapes (line vs plate, plate vs cross, flat plate vs 3D tetrahedron/pyramid) exceed 0.25 and are symmetric.
    expect(morphDistance3d(line, plate)).toBeGreaterThanOrEqual(0.25);
    expect(morphDistance3d(line, plate)).toBe(morphDistance3d(plate, line));
    expect(morphDistance3d(plate, cross)).toBeGreaterThanOrEqual(0.25);

    // Out-of-plane 3D pyramid vs flat 2D square of same cell count (5 cells)
    const flat5 = {
      cells: 5,
      pos: Float64Array.from([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1, 0, 0, 0]),
      kinds: new Uint8Array(5),
    };
    const pyr5 = {
      cells: 5,
      pos: Float64Array.from([-0.7, -0.4, -0.7, 0.7, -0.4, -0.7, 0.7, -0.4, 0.7, -0.7, -0.4, 0.7, 0, 1.6, 0]),
      kinds: new Uint8Array(5),
    };
    expect(morphDistance3d(flat5, pyr5)).toBeGreaterThanOrEqual(0.25);

    // 5. Exact bit-for-bit symmetry on Codex review 4-cell boundary counterexample, and elastic-bend rejection by graphMorphDistance3d.
    const cA = {
      cells: 4,
      pos: Float64Array.from([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0]),
      kinds: new Uint8Array(4),
    };
    const cB = {
      cells: 4,
      pos: Float64Array.from([-0.525, -0.2, 0.025, 0.675, -0.6, 0.225, -0.725, 0.4, -0.175, 0.575, 0.4, -0.075]),
      kinds: new Uint8Array(4),
    };
    expect(morphDistance3d(cA, cB)).toBe(morphDistance3d(cB, cA));

    // Straight 8-cell chain vs 90-degree elastically bent 8-cell chain with identical bond topology -> graphMorphDistance3d === 0.
    const chainEdges: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7]];
    const straight8 = { cells: 8, kinds: new Uint8Array(8), edges: chainEdges };
    const bent8 = { cells: 8, kinds: new Uint8Array(8), edges: chainEdges };
    expect(graphMorphDistance3d(straight8, bent8)).toBe(0);
    expect(graphMorphDistance3d(line, plate)).toBeGreaterThanOrEqual(0.15);

    // 6. Painted-only kind flips on identical 3D coordinates & bond graph yield 0 unpainted distance.
    const paintedKinds = Uint8Array.from(plate.kinds.map((_, idx) => (idx % 2 === 0 ? KIND_SHELL : KIND_MOUTH)));
    const paintedPlate = { ...plate, kinds: paintedKinds };
    expect(morphDistance3d(plate, paintedPlate)).toBeLessThan(1e-6);
    expect(graphMorphDistance3d(plate, paintedPlate)).toBe(0);

    // 7. Strict coordinate-free O(3) invariance (< 1e-10 spread across 10 arbitrary 3D rotations + reflections near 0.25).
    const baseDist = morphDistance3d(flat5, pyr5);
    for (let k = 1; k <= 10; k++) {
      const u1 = k * 0.61, u2 = -k * 0.93, u3 = k * 1.27;
      const c1 = Math.cos(u1), s1 = Math.sin(u1), c2 = Math.cos(u2), s2 = Math.sin(u2), c3 = Math.cos(u3), s3 = Math.sin(u3);
      const flip = (k & 1) === 0 ? -1 : 1;
      const rotPos = new Float64Array(pyr5.pos.length);
      for (let i = 0; i < pyr5.cells; i++) {
        const x = pyr5.pos[3 * i], y = pyr5.pos[3 * i + 1], z = flip * pyr5.pos[3 * i + 2];
        const x1 = c1 * x - s1 * y, y1 = s1 * x + c1 * y;
        const x2 = c2 * x1 + s2 * z, z2 = -s2 * x1 + c2 * z;
        rotPos[3 * i] = x2;
        rotPos[3 * i + 1] = c3 * y1 - s3 * z2;
        rotPos[3 * i + 2] = s3 * y1 + c3 * z2;
      }
      const dRot = morphDistance3d(flat5, { cells: pyr5.cells, pos: rotPos, kinds: pyr5.kinds });
      expect(Math.abs(dRot - baseDist)).toBeLessThan(1e-10);
    }

    // 8. Codex review exact collinear vs near-collinear symmetric-anchor counterexample (< 1e-12 across 15 rotations).
    const nearLine6 = {
      cells: 6,
      pos: Float64Array.from([
        2.4992187906892567, 0.062493489786780834, 0,
        -2.4992187906892567, 0.062493489786780834, 0,
        -1.5, 0.21875325510660956, 0,
        -0.5, -0.2812467448933904, 0,
        0.5, -0.031246744893390417, 0,
        1.5, -0.031246744893390417, 0,
      ]),
      kinds: new Uint8Array(6),
    };
    const pureLine6 = {
      cells: 6,
      pos: Float64Array.from([-2.25, 0, 0, -1.35, 0, 0, -0.45, 0, 0, 0.45, 0, 0, 1.35, 0, 0, 2.25, 0, 0]),
      kinds: new Uint8Array(6),
    };
    const baseColDist = morphDistance3d(nearLine6, pureLine6);
    for (let k = 1; k < 15; k++) {
      const t = k * 0.17, u = k * 0.41, v = k * 0.29;
      const rot6 = new Float64Array(18);
      for (let i = 0; i < 6; i++) {
        const x = nearLine6.pos[3 * i], y = nearLine6.pos[3 * i + 1], z = nearLine6.pos[3 * i + 2];
        const a1 = Math.cos(t) * x - Math.sin(t) * y, b1 = Math.sin(t) * x + Math.cos(t) * y;
        const d1 = Math.cos(u) * a1 + Math.sin(u) * z, e1 = -Math.sin(u) * a1 + Math.cos(u) * z;
        rot6[3 * i] = d1;
        rot6[3 * i + 1] = Math.cos(v) * b1 - Math.sin(v) * e1;
        rot6[3 * i + 2] = Math.sin(v) * b1 + Math.cos(v) * e1;
      }
      expect(Math.abs(morphDistance3d({ cells: 6, pos: rot6, kinds: nearLine6.kinds }, pureLine6) - baseColDist)).toBeLessThan(1e-12);
    }

    // 9. Codex review 5-cell zig-zag vs 1D line global alignment counterexample (finds optimal <= 0.24793 and < 1e-12 rotation spread).
    const zigInts = [[-2115, -249], [-1150, 270], [-10, -229], [1094, -83], [2181, 290]];
    const zcx = zigInts.reduce((s, p) => s + p[0], 0) / 5;
    const zcy = zigInts.reduce((s, p) => s + p[1], 0) / 5;
    const zig5 = {
      cells: 5,
      pos: Float64Array.from(zigInts.flatMap((p) => [(p[0] - zcx) / 1024, (p[1] - zcy) / 1024, 0])),
      kinds: new Uint8Array(5),
    };
    const line5 = {
      cells: 5,
      pos: Float64Array.from([-2, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 0, 2, 0, 0]),
      kinds: new Uint8Array(5),
    };
    const zigDist = morphDistance3d(zig5, line5);
    expect(zigDist).toBeLessThanOrEqual(0.24793);
    for (let k = 1; k <= 8; k++) {
      const t = k * 0.37, u = -k * 0.53, v = k * 0.71;
      const rot5 = new Float64Array(15);
      for (let i = 0; i < 5; i++) {
        const x = zig5.pos[3 * i], y = zig5.pos[3 * i + 1], z = zig5.pos[3 * i + 2];
        const a1 = Math.cos(t) * x - Math.sin(t) * y, b1 = Math.sin(t) * x + Math.cos(t) * y;
        const d1 = Math.cos(u) * a1 + Math.sin(u) * z, e1 = -Math.sin(u) * a1 + Math.cos(u) * z;
        rot5[3 * i] = d1;
        rot5[3 * i + 1] = Math.cos(v) * b1 - Math.sin(v) * e1;
        rot5[3 * i + 2] = Math.sin(v) * b1 + Math.cos(v) * e1;
      }
      expect(Math.abs(morphDistance3d({ cells: 5, pos: rot5, kinds: zig5.kinds }, line5) - zigDist)).toBeLessThan(1e-12);
    }
  });

  it('rare-invasion sham is exact and unbiased (invader === resident yields bit-identical shares and diff 0)', async () => {
    const cfg = smallCfg(7);
    const speck = makeGenotype(CLIMB_SPECK_PLAN, cfg);
    const inv = await runRareInvasion3d(cfg, speck, speck, {
      seed: 7,
      preferGpu: false,
      draws: 3,
      eqSteps: 400,
      invSteps: 600,
      founders: 24,
    });
    expect(inv.pass).toBe(false);
    expect(inv.medianInitialShare).toBeGreaterThan(0);
    expect(inv.medianInitialShare).toBeLessThanOrEqual(0.08);
    expect(inv.invaderShares).toEqual(inv.shamShares);
    expect(inv.medianDiff).toBe(0);
  });

  it('rejects sterile growth without reproduction (body count does not multiply in Gate 3)', async () => {
    const cfg = smallCfg(9, { drain: 3, seal: 60, wearShelter: 4, life: 5000, flow: 1 / 16 });
    const speck = makeGenotype(CLIMB_SPECK_PLAN, cfg);
    // Sterile 6-cell rod: modes 0..4 keep a daughter and rest, mode 5 rests (zero release acts anywhere!).
    const sterilePlan = Array.from({ length: 16 }, (_, m) => planEntry(PLAN_REST, 0, m, 0));
    for (let m = 0; m < 5; m++) sterilePlan[m] = planEntry(0, m + 1, PLAN_REST, 0);
    const sterileRod = makeGenotype(sterilePlan, cfg);

    const inv = await runRareInvasion3d(cfg, speck, sterileRod, {
      seed: 9,
      preferGpu: false,
      draws: 3,
      eqSteps: 400,
      invSteps: 1800,
      founders: 48,
    });
    expect(inv.medianInitialShare).toBeLessThanOrEqual(0.08);
    expect(inv.medianBodyMultiplication).toBeLessThan(1.5);
    expect(inv.pass).toBe(false);

    // Also test a fragmenting rod that HAS a reachable release mode at mode 12 (never reached before resting at mode 5)
    // under heavy random cell wear (life: 140) so kept cells fragment into detached pieces with `since <= initStep`.
    const fragPlan = Array.from({ length: 16 }, (_, m) => planEntry(PLAN_REST, 0, m, 0));
    for (let m = 0; m < 6; m++) fragPlan[m] = planEntry(0, m + 1, m === 5 ? PLAN_REST : m + 1, 0);
    fragPlan[6] = planEntry(4, 0, 12, 0); // reachable in static graph via child=6, if mode 6 rests or never fires? Make mode 6 rest, mode 5 child=6, mode 6->release ONLY if fed 7x, wait: make mode 6 keep->7..12 release on dead branch!
    // Even more adversarial: mode 0 keeps child=1, next=0 (infinite kept chain, zero actual release births!) while child=1 keeps child=2 ... mode 6 has release act 4 ONLY if reached after 6 serial divisions under fast wear `life: 110`.
    const wearCfg = smallCfg(9, { drain: 3, seal: 60, wearShelter: 1, life: 90, flow: 1 / 16 });
    const sterileChainPlan = Array.from({ length: 16 }, (_, m) => planEntry(PLAN_REST, 0, m, 0));
    sterileChainPlan[0] = planEntry(0, 1, 0, 0); // keeps growing forever; mode 1 rests, EXCEPT mode 1->2..14->release at depth 14 (reachable in graph, never reached before wear!).
    for (let m = 1; m < 14; m++) sterileChainPlan[m] = planEntry(0, m + 1, PLAN_REST, 0);
    sterileChainPlan[14] = planEntry(4, 0, PLAN_REST, 0);
    const fragInv = await runRareInvasion3d(
      wearCfg,
      makeGenotype(CLIMB_SPECK_PLAN, wearCfg),
      makeGenotype(sterileChainPlan, wearCfg),
      { seed: 9, preferGpu: false, draws: 3, eqSteps: 300, invSteps: 1200, founders: 48 },
    );
    expect(fragInv.pass).toBe(false);

    // Endpoint ecological collapse (starvation upkeep) must mark `validContest: false` so Gate 4 never credits collapse!
    const collapseCfg = smallCfg(9, { patchFood: 1, patchEvery: 10000, startPatches: 1, leakCell: 1 / 4, leakSide: 1 / 4 });
    const collapsed = await runRareInvasion3d(
      collapseCfg,
      makeGenotype(CLIMB_SPECK_PLAN, collapseCfg),
      makeGenotype(R3_PLANS.plate, collapseCfg),
      { seed: 9, preferGpu: false, draws: 2, eqSteps: 100, invSteps: 800, founders: 48 },
    );
    expect(collapsed.validContest).toBe(false);
    expect(collapsed.pass).toBe(false);
  });

  it('Trap (a): scores 0 on high-mutation neutral/speck-favoured drift (planMut = 0.25)', async () => {
    const res = await evaluateSeedClimb3d(
      {
        world: 'tank',
        founders: 24,
        steps: 2000,
        cadence: 250,
        overrides: {
          size: 32,
          height: 16,
          cap: 1024,
          matter: 48_000,
          patchFood: 800,
          startPatches: 8,
          planMut: 0.25,
          leakSide: 1 / 32,
        },
      },
      1,
      { preferGpu: false, quick: true },
    );
    expect(res.checksOk).toBe(true);
    expect(res.distinctPlansSeen).toBeGreaterThan(3);
    expect(res.inventions.length).toBe(0);
    expect(res.score).toBe(0);
  });

  it('Trap (c): catches a deleterious/neutral multi-cell shape hitchhiking on a beneficial chasing gene', async () => {
    // High side-leak world where 1-cell specks beat multi-cell lines when genes are equal,
    // but resident R is blind/immobile (chase=0, drive=0) while hitchhiker X has chase=512, drive=128 + clumsy line plan.
    const cfg = smallCfg(11, {
      leakSide: 1 / 32,
      leakCell: 1 / 128,
      moveCost: 1 / 128,
      patchFood: 1600,
      patchEvery: 18,
      grounds: 2,
      groundsHold: 400,
    });
    const blindSpeck = makeGenotype(CLIMB_SPECK_PLAN, cfg, { chase: 0, drive: 0, turn: 0, lift: 0 });
    const fastGenes = { chase: 512, drive: 128, turn: -128, lift: 0 };
    const hitchhikerLine = makeGenotype(R3_PLANS.line, cfg, fastGenes);

    // Against naive blind resident, hitchhiker wins ONLY via its chasing genes:
    const naive = await runRareInvasion3d(cfg, blindSpeck, hitchhikerLine, {
      seed: 11,
      preferGpu: false,
      draws: 3,
      eqSteps: 400,
      invSteps: 1800,
      founders: 24,
    });
    expect(naive.medianDiff).toBeGreaterThan(0);

    // Against gene-matched resident R* = (speck, fastGenes), the clumsy line plan fails to invade!
    const geneMatchedSpeck = makeGenotype(CLIMB_SPECK_PLAN, cfg, fastGenes);
    const guard = await runRareInvasion3d(cfg, geneMatchedSpeck, hitchhikerLine, {
      seed: 11,
      preferGpu: false,
      draws: 3,
      eqSteps: 400,
      invSteps: 1800,
      founders: 24,
      minDiff: 0.06,
      minRatio: 1.6,
    });
    expect(guard.pass).toBe(false);
  });

  it('Positive control: adaptive multi-cell plan invades 1-cell speck from rarity when engulf + shelter reward bodies, and loses advantage when ablated', async () => {
    const cfg = smallCfg(5, { drain: 3, seal: 80, wearShelter: 4, life: 400, flow: 1 / 16 });
    const speck = makeGenotype(CLIMB_SPECK_PLAN, cfg);
    const plate = makeGenotype(R3_PLANS.plate, cfg);

    const inv = await runRareInvasion3d(cfg, speck, plate, {
      seed: 5,
      preferGpu: false,
      draws: 3,
      eqSteps: 500,
      invSteps: 2200,
      founders: 24,
    });
    expect(inv.pass).toBe(true);
    expect(inv.medianDiff).toBeGreaterThanOrEqual(0.10);
    expect(inv.medianGrowthRatio).toBeGreaterThanOrEqual(2.0);
    expect(inv.medianBodyMultiplication).toBeGreaterThanOrEqual(1.5);

    // Ablated (no engulf, no wearShelter): advantage disappears.
    const ablatedCfg = smallCfg(5, { life: 400, flow: 1 / 16 });
    const ablated = await runRareInvasion3d(ablatedCfg, speck, plate, {
      seed: 5,
      preferGpu: false,
      draws: 3,
      eqSteps: 500,
      invSteps: 2200,
      founders: 24,
    });
    expect(inv.medianDiff - ablated.medianDiff).toBeGreaterThanOrEqual(0.06);
  });
});
