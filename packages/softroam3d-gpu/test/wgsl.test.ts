import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  CELL_FIELDS, defaultRoam3dConfig, R3_CC_ROUNDS, R3_CH, R3_SENSE, R3_TOUCH_R, roam3dDims, roam3dParams, SIN_QUARTER,
  type Roam3dConfig,
} from '@bl/softroam3d-ref';
import {
  BINDINGS, buildPasses, packParams, passShape, Roam3dGpu, PARAM_KEYS, PARAM_WORDS, passSource, prelude, roam3dStageOps, roam3dStages, scratchLayout,
} from '../src/index.ts';

const configs: Record<string, Roam3dConfig> = {
  default: defaultRoam3dConfig(),
  small: { ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800 },
  hunt: { ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, kinds: true, drain: 4, sight: 5, shellBite: 0.5, shellLeak: 0.5, seal: 20 },
  tall: { ...defaultRoam3dConfig(), size: 128, height: 128, cap: 65536, scentIters: 3 },
  steer: { ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, steer: true },
};

/** WGSL with comments removed. */
const code = (s: string): string => s.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');

const intTs = readFileSync(fileURLToPath(new URL('../../softroam3d-ref/src/int.ts', import.meta.url)), 'utf8');

describe('softroam3d-gpu steer pass (2026-11-29)', () => {
  const cmd = (cfg: Roam3dConfig): string[] => {
    const d = roam3dDims(cfg);
    return roam3dStageOps(roam3dParams(cfg), d, scratchLayout(d)).ops.get('commands')!.map(([name]) => name);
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
      expect(Object.keys(p)).toEqual([...PARAM_KEYS]);
      const packed = packParams(p);
      PARAM_KEYS.forEach((k, i) => expect(packed[i] >>> 0, k).toBe(p[k] >>> 0));
    }
    for (const k of PARAM_KEYS) expect(pre).toContain(`  ${k}: i32,`);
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

  it('channels, cell fields and kernel constants are generated from the reference', () => {
    for (const [k, v] of Object.entries(R3_CH)) expect(pre).toContain(`const CH_${k}: u32 = ${v}u;`);
    CELL_FIELDS.forEach((f, i) => expect(pre).toContain(`const O_${f}: u32 = ${i * d.cap}u;`));
    expect(pre).toContain(`const SENSE2: u32 = ${R3_SENSE * R3_SENSE}u;`);
    expect(pre).toContain(`const TOUCH_R2: u32 = ${R3_TOUCH_R * R3_TOUCH_R}u;`);
    expect(pre).toContain(`const CC_ROUNDS: u32 = ${R3_CC_ROUNDS}u;`);
  });

  it('every binding of the layout is declared in every pass, and no pass declares another', () => {
    for (const p of buildPasses()) {
      const src = passSource(p, d, lay);
      const decl = [...src.matchAll(/@group\(0\) @binding\((\d+)\) var<[^>]+> (\w+)/g)].map((m) => [Number(m[1]), m[2]]);
      expect(decl, p.name).toEqual(BINDINGS.map((n, i) => [i, n]));
    }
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

  it('every pass a stage names exists, the uniforms fit, and the stage list is stepOnce\'s', () => {
    const names = new Set(buildPasses().map((p) => p.name));
    expect(names.size).toBe(buildPasses().length);
    for (const cfg of Object.values(configs)) {
      const p = roam3dParams(cfg);
      const dc = roam3dDims(cfg);
      const plan = roam3dStageOps(p, dc, scratchLayout(dc));
      expect(plan.slots.size).toBeLessThanOrEqual(64);
      for (const st of roam3dStages(p)) {
        const ops = plan.ops.get(st);
        expect(ops, st).toBeDefined();
        for (const [pass, key] of ops!) {
          expect(names.has(pass), pass).toBe(true);
          expect(plan.slots.has(key), key).toBe(true);
        }
      }
      const stages = roam3dStages(p);
      expect(stages.includes('touch')).toBe(p.drain > 0);
      expect(stages.filter((s) => s.startsWith('mechanicsSubstep')).length).toBe(p.substeps);
    }
  });

  it('the scratch arrays do not overlap and fit the binding limits up to 128^3 at cap 65536', () => {
    for (const cfg of Object.values(configs)) {
      const dc = roam3dDims(cfg);
      const lc = scratchLayout(dc);
      const offs = Object.entries(lc.off).sort((a, b) => a[1] - b[1]);
      // Each array starts at or past the end of the one before it (start + the words reserved for it), the first past the
      // scalars, and the last ends inside the buffer: a start-only check would pass with bTmp given one word (PR #191
      // review).
      expect(offs[0][1]).toBeGreaterThanOrEqual(64);
      for (let k = 0; k < offs.length; k++) {
        const [name, start] = offs[k];
        expect(lc.len[name], name).toBeGreaterThan(0);
        if (k > 0) expect(start, `${name} starts inside ${offs[k - 1][0]}`).toBeGreaterThanOrEqual(offs[k - 1][1] + lc.len[offs[k - 1][0]]);
      }
      const [lastName, lastStart] = offs[offs.length - 1];
      expect(lastStart + lc.len[lastName]).toBeLessThanOrEqual(lc.words);
      // The lengths the passes assume, stated apart from the layout's own table for a few arrays of each kind.
      for (const n of ['bucketOf', 'bTmp', 'bCells', 'lab0', 'lab1', 'bNx', 'bSc', 'viable']) expect(lc.len[n], n).toBe(dc.cap);
      for (const n of ['bNu', 'bSu', 'sel', 'selH', 'reqD', 'reqP', 'reqJ']) expect(lc.len[n], n).toBe(4 * dc.cap);
      for (const n of ['bCnt', 'bBeg', 'bFill', 'voxAsk', 'voxGot', 'down', 'src']) expect(lc.len[n], n).toBe(dc.coarseCount);
      for (const n of ['tileAsk', 'tileGot']) expect(lc.len[n], n).toBe(dc.floorCount);
      expect(lc.len.superOcc).toBe(dc.superCount);
      expect(lc.words * 4).toBeLessThanOrEqual(128 * 1024 * 1024);
      expect(CELL_FIELDS.length * dc.cap * 4).toBeLessThanOrEqual(128 * 1024 * 1024);
    }
  });

  it('the brace request passes run a thread per request slot (4 per cell), so no request past cap is dropped', () => {
    for (const cfg of Object.values(configs)) {
      const dc = roam3dDims(cfg);
      const lc = scratchLayout(dc);
      const reqLen = lc.off.reqP - lc.off.reqD;
      expect(reqLen).toBe(4 * dc.cap);
      for (const p of buildPasses().filter((q) => q.name === 'braceGrant' || q.name === 'braceWrite')) {
        expect(Roam3dGpu.threads(p, dc)).toBeGreaterThanOrEqual(reqLen);
        // The workgroups `create` dispatches come from the same passShape (gpu.test.ts checks the dispatches themselves).
        expect(Roam3dGpu.groups(p, dc) * passShape(p.size, dc).workgroupSize).toBeGreaterThanOrEqual(reqLen);
        expect(passSource(p, dc, lc)).toContain(`if (i >= ${reqLen}u) { return; }`);
      }
      // Every other list a pass walks by thread index holds at most one entry per cell.
      for (const p of buildPasses().filter((q) => ['divRank', 'divBirth', 'braceReq'].includes(q.name))) expect(Roam3dGpu.threads(p, dc)).toBe(dc.cap);
    }
  });

  it('atomics are declared only on scratch, water and floor, and every atomic call has its buffer typed atomic', () => {
    for (const p of buildPasses()) {
      const src = code(passSource(p, d, lay));
      const hasAtomicCall = /\batomic(Add|Sub|Min|Max|Or|Store|Load)\(&S\[/.test(src);
      if (hasAtomicCall) expect(src).toContain('array<atomic<i32>>');
      expect(src).not.toMatch(/var<storage, read_write> (C|SN|RD): array<atomic/);
    }
  });
});
