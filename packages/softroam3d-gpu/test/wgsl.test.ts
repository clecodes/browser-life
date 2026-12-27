import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  CELL_FIELDS, defaultRoam3dConfig, R3_CC_ROUNDS, R3_CH, R3_SENSE, R3_TOUCH_R, roam3dConfigForWorld, roam3dDims,
  roam3dParams, roam3dParamsKey, SIN_QUARTER, type Roam3dConfig,
} from '@bl/softroam3d-ref';
import {
  BINDINGS, buildPasses, factorGroups, hashLayout, MAX_WORKGROUPS_PER_DIM, packParams, PARAM_KEYS, PARAM_WORDS, passShape, R3_CPU_ONLY_PARAMS,
  passSource, prelude, roam3dGpuNeeds, roam3dStageOps, roam3dStages, scratchLayout,
} from '../src/index.ts';

const configs: Record<string, Roam3dConfig> = {
  default: defaultRoam3dConfig(),
  small: { ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800 },
  hunt: { ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, kinds: true, drain: 4, sight: 5, shellBite: 0.5, shellLeak: 0.5, seal: 20 },
  tall: { ...defaultRoam3dConfig(), size: 128, height: 128, cap: 65536, scentIters: 3 },
  engulf: { ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, drain: 1, seal: 150 },
  shelter: { ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, life: 40, wearShelter: 3 },
  oddScent: { ...defaultRoam3dConfig(), size: 64, height: 32, cap: 2048, fieldTiles: 4, scentIters: 3 },
  oneScent: { ...defaultRoam3dConfig(), size: 64, height: 32, cap: 2048, fieldTiles: 8, scentIters: 1 },
  cube128: roam3dConfigForWorld('cube128'),
  cube256: roam3dConfigForWorld('cube256'),
  cube512: roam3dConfigForWorld('cube512'),
  cube512Ft4: { ...roam3dConfigForWorld('cube512'), fieldTiles: 4 },
  steer: { ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, steer: true },
};

/** WGSL with comments removed. */
const code = (s: string): string => s.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');

const intTs = readFileSync(fileURLToPath(new URL('../../softroam3d-ref/src/int.ts', import.meta.url)), 'utf8');

describe('softroam3d-gpu steer pass (2026-11-29)', () => {
  const cmd = (cfg: Roam3dConfig): string[] => {
    const d = roam3dDims(cfg);
    return roam3dStageOps(roam3dParams(cfg), d, scratchLayout(d)).ops.get('commands')!.map((o) => o.pass);
  };
  it('commands run cmdSteer between cmdBody and cmdCell only with steer on and thrust on', () => {
    expect(cmd(configs.steer)).toEqual(expect.arrayContaining(['cmdBody', 'cmdSteer', 'cmdCell']));
    const c = cmd(configs.steer);
    expect(c.indexOf('cmdBody')).toBeLessThan(c.indexOf('cmdSteer'));
    expect(c.indexOf('cmdSteer')).toBeLessThan(c.indexOf('cmdCell'));
    expect(cmd(configs.small)).not.toContain('cmdSteer');
    expect(cmd({ ...configs.steer, thrust: false })).not.toContain('cmdSteer');
    expect(cmd({ ...configs.small, steer: false })).toEqual(cmd(configs.small));
  });
  it('steer must be true or false', () => {
    expect(() => roam3dParams({ ...configs.small, steer: 1 as unknown as boolean })).toThrow(/steer is true or false/);
  });
});

describe('softroam3d-gpu WGSL sources', () => {
  const d = roam3dDims(configs.small);
  const lay = scratchLayout(d);
  const pre = prelude(d, lay);

  it('the params struct follows roam3dParams key for key, for every kind of config', () => {
    for (const cfg of Object.values(configs)) {
      const p = roam3dParams(cfg);
      expect(Object.keys(p).filter((k) => !(R3_CPU_ONLY_PARAMS as readonly string[]).includes(k))).toEqual([...PARAM_KEYS]);
      const packed = packParams(p);
      PARAM_KEYS.forEach((k, i) => expect(packed[i] >>> 0, k).toBe(p[k] >>> 0));
    }
    for (const k of PARAM_KEYS) expect(pre).toContain(`  ${k}: i32,`);
  });

  it('refuses a config that turns on a reference-only rule instead of stepping without it', () => {
    const base = roam3dConfigForWorld('tank', 1);
    for (const extra of [{ corpseOut: 0.5 }, { kinds: true, drain: 1, hunters: true }, { kinds: true, mouthDrag: 64 }] as Partial<Roam3dConfig>[]) {
      expect(() => packParams(roam3dParams({ ...base, ...extra }))).toThrow(/reference-kernel-only/);
    }
    expect(() => packParams(roam3dParams({ ...base, hunters: false, kinds: true, mouthDrag: 0, corpseOut: 0 }))).not.toThrow();
  });

  it('engulf and sheltered wear: expo scratch, touch stage, wearThreshold in dieFlag, params key', () => {
    const lc = scratchLayout(roam3dDims(configs.engulf));
    expect(lc.persistent).toContain('expo');
    expect(lc.len.expo).toBe(roam3dDims(configs.engulf).cap);
    expect(roam3dStages(roam3dParams(configs.engulf))).toContain('touch');
    expect(roam3dStages(roam3dParams(configs.small))).not.toContain('touch');
    const dc = roam3dDims(configs.shelter);
    const sl = scratchLayout(dc);
    const byName = new Map(buildPasses().map((p) => [p.name, p]));
    const die = passSource(byName.get('dieFlag')!, dc, sl);
    expect(die).toContain('wearThreshold');
    expect(die).toContain('S_expo');
    expect(passSource(byName.get('upkeep')!, dc, sl)).toContain('S_expo');
    // The entry points themselves, not just the prelude declarations: upkeep writes exposure, dieFlag reads it.
    expect(byName.get('upkeep')!.body).toMatch(/ss\(S_expo \+ s, exposed\)/);
    expect(byName.get('dieFlag')!.body).toMatch(/wearThreshold\(wq, u32\(P\.wearShelter\), u32\(sl\(S_expo \+ s\)\)\)/);
    expect(pre).toContain('fn wearThreshold(');
    expect(roam3dParamsKey(roam3dParams(configs.small))).not.toContain('wearShelter');
    expect(roam3dParamsKey(roam3dParams(configs.shelter))).toMatch(/,wearShelter=3$/);
    expect(roam3dParams(configs.shelter).wearShelter).toBe(3);
  });

  it('the sine table is uploaded from int.ts, not retyped', () => {
    const packed = packParams(roam3dParams(configs.small));
    expect(Array.from(packed.slice(PARAM_WORDS, PARAM_WORDS + 257))).toEqual([...SIN_QUARTER]);
    expect(pre).toContain('sinq: array<vec4<i32>, 65>');
  });

  it('the hash multipliers are the ones in int.ts', () => {
    const body = intTs.slice(intTs.indexOf('export function roamHash'), intTs.indexOf('export function pairHash'));
    const hexes = body.match(/0x[0-9a-f]{8}/gi) ?? [];
    expect(hexes.length).toBe(5);
    const wgsl = pre.slice(pre.indexOf('fn roamHash'), pre.indexOf('fn pairHash'));
    const got = (wgsl.match(/0x[0-9a-f]{8}u/gi) ?? []).map((h) => h.slice(0, -1).toLowerCase());
    expect(got).toEqual(hexes.map((h) => h.toLowerCase()));
    const shifts = [...body.matchAll(/h \^= h >>> (\d+)/g)].map((m) => m[1]);
    expect(shifts).toEqual(['16', '15', '16']);
    expect([...wgsl.matchAll(/h \^= h >> (\d+)u/g)].map((m) => m[1])).toEqual(shifts);
  });

  it('channels, cell fields, fieldTiles geometry and kernel constants are generated from the reference', () => {
    for (const [k, v] of Object.entries(R3_CH)) expect(pre).toContain(`const CH_${k}: u32 = ${v}u;`);
    CELL_FIELDS.forEach((f, i) => expect(pre).toContain(`const O_${f}: u32 = ${i * d.cap}u;`));
    expect(pre).toContain(`const SENSE2: u32 = ${R3_SENSE * R3_SENSE}u;`);
    expect(pre).toContain(`const TOUCH_R2: u32 = ${R3_TOUCH_R * R3_TOUCH_R}u;`);
    expect(pre).toContain(`const CC_ROUNDS: u32 = ${R3_CC_ROUNDS}u;`);
    for (const key of ['cube128', 'cube256', 'cube512', 'cube512Ft4'] as const) {
      const dc = roam3dDims(configs[key]);
      const pc = prelude(dc, scratchLayout(dc));
      expect(pc, key).toContain(`const FX: u32 = ${dc.fx}u; const FY: u32 = ${dc.fy}u; const FZ: u32 = ${dc.fz}u;`);
      expect(pc, key).toContain(`const FTILES: u32 = ${dc.fieldTiles}u;`);
      expect(pc, key).toContain(`const FSHIFT: u32 = ${dc.fieldShift}u;`);
      expect(pc, key).toContain(`const FREACH: i32 = ${1 << dc.fieldShift};`);
    }
    const mf = buildPasses().find((p) => p.name === 'mechForces')!;
    expect(passSource(mf, d, lay)).toContain('if (big >= 0x80000u)');
  });

  it('every binding of @group(0) is declared, @group(1) IND/RD only on indirect/pack passes, H read-only on consumers, and storage buffers <= 8', () => {
    for (const p of buildPasses()) {
      const src = passSource(p, d, lay);
      const decl0 = [...src.matchAll(/@group\(0\) @binding\((\d+)\) var<[^>]+> (\w+)/g)].map((m) => [Number(m[1]), m[2]]);
      expect(decl0, p.name).toEqual(BINDINGS.map((n, i) => [i, n]));
      const decl1 = [...src.matchAll(/@group\(1\) @binding\((\d+)\) var<[^>]+> (\w+)/g)].map((m) => [Number(m[1]), m[2]]);
      expect(decl1, p.name).toEqual(p.opts.indirectWrite ? [[0, 'IND']] : p.opts.renderWrite ? [[0, 'RD']] : []);
      const storageCount = [...src.matchAll(/var<storage,/g)].length;
      expect(storageCount, p.name).toBeLessThanOrEqual(8);
      const hMode = p.opts.hashAccess ?? 'read';
      if (hMode === 'read') expect(src, p.name).toContain('@group(0) @binding(4) var<storage, read> H: array<i32>;');
      else if (hMode === 'write') expect(src, p.name).toContain('@group(0) @binding(4) var<storage, read_write> H: array<i32>;');
      else expect(src, p.name).toContain('@group(0) @binding(4) var<storage, read_write> H: array<atomic<i32>>;');
    }
    expect(buildPasses().some((p) => p.name === 'hashScanFixup')).toBe(false);
  });

  it('no simulation pass has a float type or literal', () => {
    const float = /\b(f32|f16)\b|vec[234]f|vec[234]h|mat\d|\b\d+\.\d*|\b\d+(e[+-]?\d+)?[fh]\b/;
    for (const cfg of Object.values(configs)) {
      const dc = roam3dDims(cfg);
      const lc = scratchLayout(dc);
      for (const p of buildPasses()) {
        const m = code(passSource(p, dc, lc)).match(float);
        expect(m?.[0], `${p.name}: ${m?.[0]}`).toBeUndefined();
      }
    }
  });

  it('every pass a stage names exists, indirect buffers never collide, uniforms fit, and stages match stepOnce', () => {
    const byName = new Map(buildPasses().map((p) => [p.name, p]));
    expect(byName.size).toBe(buildPasses().length);
    for (const [label, cfg] of Object.entries(configs)) {
      const p = roam3dParams(cfg);
      const dc = roam3dDims(cfg);
      const plan = roam3dStageOps(p, dc, scratchLayout(dc));
      expect(plan.slots.size, label).toBeLessThanOrEqual(64);
      for (const st of roam3dStages(p)) {
        const ops = plan.ops.get(st);
        expect(ops, `${label}:${st}`).toBeDefined();
        for (const o of ops!) {
          const def = byName.get(o.pass);
          expect(def, o.pass).toBeDefined();
          expect(plan.slots.has(o.slot), o.slot).toBe(true);
          expect(Boolean(o.indWrite), `${o.pass} indirectWrite mismatch`).toBe(Boolean(def!.opts.indirectWrite));
          if (o.indRead && o.indWrite) expect(o.indRead, `${o.pass} hazard`).not.toBe(o.indWrite);
        }
      }
      const stages = roam3dStages(p);
      expect(stages.includes('touch')).toBe(p.drain > 0);
      expect(stages.filter((s) => s.startsWith('mechanicsSubstep')).length).toBe(p.substeps);
      // aimInit skipped when sight == 0.
      const cmdPasses = plan.ops.get('commands')!.map((o) => o.pass);
      expect(cmdPasses.includes('aimInit')).toBe(p.sight > 0);
      // scentCopy only emitted when scentIters == 1.
      const fieldPasses = plan.ops.get('fieldsStep')!.map((o) => o.pass);
      expect(fieldPasses.includes('scentCopy')).toBe(p.scentIters === 1);
    }
  });

  it('stage-aliased scratch has zero overlap within persistent or any stage group, and fits default WebGPU limits up to 512^3', () => {
    for (const [label, cfg] of Object.entries(configs)) {
      const dc = roam3dDims(cfg);
      const lc = scratchLayout(dc);
      // Persistent region: non-overlapping, starting >= 64, ending <= unionBase.
      const pOffs = lc.persistent.map((n) => [n, lc.off[n], lc.len[n]] as const).sort((a, b) => a[1] - b[1]);
      expect(pOffs[0][1], label).toBeGreaterThanOrEqual(64);
      for (let k = 0; k < pOffs.length; k++) {
        expect(pOffs[k][2], `${label}:${pOffs[k][0]}`).toBeGreaterThan(0);
        if (k > 0) expect(pOffs[k][1], `${label}:${pOffs[k][0]} overlaps ${pOffs[k - 1][0]}`).toBeGreaterThanOrEqual(pOffs[k - 1][1] + pOffs[k - 1][2]);
      }
      const pLast = pOffs[pOffs.length - 1];
      expect(pLast[1] + pLast[2], label).toBeLessThanOrEqual(lc.unionBase);

      // Each stage-aliased group: starts >= unionBase, non-overlapping within the group, ends <= words.
      for (const [gName, members] of Object.entries(lc.groups)) {
        const gOffs = members.map((n) => [n, lc.off[n], lc.len[n]] as const).sort((a, b) => a[1] - b[1]);
        expect(gOffs[0][1], `${label}:${gName}`).toBeGreaterThanOrEqual(lc.unionBase);
        for (let k = 0; k < gOffs.length; k++) {
          expect(gOffs[k][2], `${label}:${gName}:${gOffs[k][0]}`).toBeGreaterThan(0);
          if (k > 0) expect(gOffs[k][1], `${label}:${gName}:${gOffs[k][0]} overlaps ${gOffs[k - 1][0]}`).toBeGreaterThanOrEqual(gOffs[k - 1][1] + gOffs[k - 1][2]);
        }
        const gLast = gOffs[gOffs.length - 1];
        expect(gLast[1] + gLast[2], `${label}:${gName}`).toBeLessThanOrEqual(lc.words);
      }

      // Check hash buffer H layout: non-overlapping, exact array lengths.
      const hc = hashLayout(dc);
      const hOffs = Object.keys(hc.off).map((n) => [n, hc.off[n], hc.len[n]] as const).sort((a, b) => a[1] - b[1]);
      expect(hOffs[0][1], `${label}:H`).toBe(0);
      for (let k = 0; k < hOffs.length; k++) {
        expect(hOffs[k][2], `${label}:H:${hOffs[k][0]}`).toBeGreaterThan(0);
        if (k > 0) expect(hOffs[k][1], `${label}:H:${hOffs[k][0]} overlaps ${hOffs[k - 1][0]}`).toBeGreaterThanOrEqual(hOffs[k - 1][1] + hOffs[k - 1][2]);
      }
      const hLast = hOffs[hOffs.length - 1];
      expect(hLast[1] + hLast[2], `${label}:H`).toBe(hc.words);
      expect(hc.len.occBits, label).toBe(Math.ceil(dc.coarseCount / 32));
      expect(hc.len.superOccBits, label).toBe(Math.ceil(dc.superCount / 32));
      expect(hc.len.ht, `${label}:H:ht`).toBe(16 * dc.cap);
      expect(hc.len.bPos, `${label}:H:bPos`).toBe(4 * dc.cap);
      for (const n of ['occSlots', 'cellHtSlot', 'bCells']) expect(hc.len[n], `${label}:H:${n}`).toBe(dc.cap);

      // Check expected scratch array lengths.
      for (const n of ['reqD', 'reqP', 'reqH', 'reqRest', 'reqNext', 'reqGrant']) {
        expect(lc.len[n], `${label}:${n}`).toBe(4 * dc.cap);
      }
      expect(lc.len.viableList, label).toBe(dc.cap);
      for (const n of ['voxAsk', 'voxGot']) expect(lc.len[n], `${label}:${n}`).toBe(dc.fieldCount);
      for (const n of ['tileAsk', 'tileGot']) expect(lc.len[n], `${label}:${n}`).toBe(dc.floorCount);

      // Check roam3dGpuNeeds fits default WebGPU limits for all presets including 512^3!
      const needs = roam3dGpuNeeds(dc);
      expect(needs.maxStorageBufferBindingSize, label).toBeLessThanOrEqual(128 * 1024 * 1024);
      expect(needs.maxBufferSize, label).toBeLessThanOrEqual(256 * 1024 * 1024);
      expect(needs.maxStorageBuffersPerShaderStage, label).toBe(8);
      expect(needs.maxComputeWorkgroupsPerDimension, label).toBeLessThanOrEqual(MAX_WORKGROUPS_PER_DIM);
      expect(needs.maxComputeWorkgroupStorageSize, label).toBeLessThanOrEqual(16384);
      expect(needs.maxComputeInvocationsPerWorkgroup, label).toBeLessThanOrEqual(256);
      expect(needs.totalBytes, label).toBeGreaterThan(needs.maxStorageBufferBindingSize);
    }
  });

  it('2D/3D dispatch shapes cover every thread and never exceed 65,535 workgroups per dimension', () => {
    expect(factorGroups(65535)).toEqual([65535, 1, 1]);
    expect(factorGroups(65536)).toEqual([65535, 2, 1]);
    expect(factorGroups(200000)).toEqual([65535, 4, 1]);
    for (const [label, cfg] of Object.entries(configs)) {
      const dc = roam3dDims(cfg);
      for (const p of buildPasses()) {
        const sh = passShape(p.size, dc);
        for (const g of sh.groups) expect(g, `${label}:${p.name}`).toBeLessThanOrEqual(MAX_WORKGROUPS_PER_DIM);
        const totalInvoc = sh.groups[0] * sh.groups[1] * sh.groups[2] * sh.workgroupSize[0] * sh.workgroupSize[1] * sh.workgroupSize[2];
        expect(totalInvoc, `${label}:${p.name}`).toBeGreaterThanOrEqual(sh.threads);
      }
      // 2.5D scentPass2 tiles (12x12xchunk) cover the full field grid.
      const s2 = passShape('scent2', dc);
      expect(s2.groups[0] * 12, label).toBeGreaterThanOrEqual(dc.fx);
      expect(s2.groups[1] * 12, label).toBeGreaterThanOrEqual(dc.fz);
      expect(s2.groups[2] * Math.min(dc.fy, 16), label).toBeGreaterThanOrEqual(dc.fy);
    }
  });

  it('atomics are declared only on scratch, hash builders, water and floor, and every atomic call has its buffer typed atomic', () => {
    const hashConsumers = new Set(['mechForces', 'upkeep', 'divCand', 'divRival', 'braceReq', 'touchSel', 'aimFind', 'eatRemW', 'eatRemF']);
    for (const p of buildPasses()) {
      const src = code(passSource(p, d, lay));
      const hasAtomicS = /\batomic(Add|Sub|Min|Max|Or|Store|Load|Exchange|CompareExchangeWeak)\(&S\[/.test(src);
      if (hasAtomicS) expect(src, p.name).toContain('S: array<atomic<i32>>');
      const hasAtomicH = /\batomic(Add|Sub|Min|Max|Or|Store|Load|Exchange|CompareExchangeWeak)\(&H\[/.test(src);
      if (hasAtomicH) expect(src, p.name).toContain('H: array<atomic<i32>>');
      if (hashConsumers.has(p.name)) {
        expect(hasAtomicH, `${p.name} must not use atomicLoad on H`).toBe(false);
        expect(src, p.name).toContain('var<storage, read> H: array<i32>');
      }
      const hasAtomicW = /\batomic(Add|Sub|Load)\(&WA\[/.test(src);
      if (hasAtomicW) expect(src, p.name).toContain('WA: array<atomic<u32>>');
      const hasAtomicF = /\batomic(Add|Sub|Load)\(&FL\[/.test(src);
      if (hasAtomicF) expect(src, p.name).toContain('FL: array<atomic<u32>>');
      expect(src, p.name).not.toMatch(/var<storage, read_write> (C|SN0|SN1|RD|IND): array<atomic/);
    }
  });
});
