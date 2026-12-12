/**
 * World runner for the growable-network Reef. One file of census rows and one file of sampled networks per
 * arm and seed; finished runs are skipped, so the job can be stopped and started again.
 *
 *   deno run -A --no-lock experiments/reefgrow/run.ts --out runs/reefgrow/cal --seeds 1-4
 *   deno run -A --no-lock experiments/reefgrow/run.ts --out runs/reefgrow/confirm --seeds 13-20 --confirm
 *
 * Calibration only (refused on unseen seeds): --dup, --del, --ehidden, --steps, --arms A,B
 */

import { defaultReefConfig, type Net, type ReefCell, ReefGrowWorld } from '../../apps/lab/src/reefgrow/model.ts';
import { observeBodies, observeHidden, observeMatter, observeNiches } from '../../apps/lab/src/reefgrow/observe.ts';
import { argOf, assertHeader, exists, guardSeeds, parseSeeds, writeJson, writeRun } from './io.ts';
import { type Arm, arms, CENSUS, CHECKPOINTS, DEL_RATE, DUP_RATE, E_HIDDEN, lcg, pickIndices, SAMPLES, SEEN_MAX_SEED, STEPS, WORLD } from './settings.ts';

export interface CensusRow {
  t: number;
  cells: number;
  mc: number;
  meanSz: number;
  maxSz: number;
  ph: number;
  gr: number;
  arm: number;
  res: number;
  /** Hidden units per cell, expressed network. */
  hid: number;
  hidMin: number;
  hidMax: number;
  /** Hidden units per cell, shadow network (0 when the arm has none). */
  shadowHid: number;
  gen: number;
  fam: number;
  div: number;
}

export interface SampledNet {
  cellId: number;
  gen: number;
  kids: number;
  nHid: number;
  genome: number[];
  family: number[];
}

export interface SampleFile {
  arm: string;
  seed: number;
  /** Sampled networks by checkpoint step. */
  checkpoints: Record<string, SampledNet[]>;
}

/**
 * Sample `k` cells at a checkpoint: uniformly among cells that have divided at least once (so the network is
 * known to be fertile where it lives), topped up from the rest when fewer than `k` have. The draw uses its own
 * generator keyed on seed and step.
 */
export function sampleCells(cells: readonly ReefCell[], k: number, seed: number, t: number): ReefCell[] {
  const next = lcg((Math.imul(seed, 0x9e3779b1) ^ Math.imul(t + 1, 0x85ebca6b)) >>> 0);
  const sorted = [...cells].sort((a, b) => a.id - b.id);
  const proven = sorted.filter((c) => c.kids >= 1);
  const rest = sorted.filter((c) => c.kids < 1);
  const out = pickIndices(proven.length, k, next).map((i) => proven[i]);
  if (out.length < k) out.push(...pickIndices(rest.length, k - out.length, next).map((i) => rest[i]));
  return out;
}

function sampled(cell: ReefCell, which: Arm['sample']): SampledNet {
  const net: Net = which === 'shadow' ? cell.shadow! : { nHid: cell.nHid, genome: cell.genome, family: cell.family };
  return { cellId: cell.id, gen: cell.gen, kids: cell.kids, nHid: net.nHid, genome: Array.from(net.genome), family: Array.from(net.family) };
}

if (import.meta.main) {
  const out = argOf('out');
  const seeds = parseSeeds(argOf('seeds'));
  const confirm = Deno.args.includes('--confirm');
  const dupRate = Number(argOf('dup', String(DUP_RATE)));
  const delRate = Number(argOf('del', String(DEL_RATE)));
  const eHidden = Number(argOf('ehidden', String(E_HIDDEN)));
  const steps = Number(argOf('steps', String(STEPS)));
  const only = argOf('arms', '').split(',').filter((a) => a);
  const unseen = seeds.some((s) => s > SEEN_MAX_SEED);
  if (unseen && (dupRate !== DUP_RATE || delRate !== DEL_RATE || eHidden !== E_HIDDEN || steps !== STEPS || only.length > 0)) {
    throw new Error('a run on unseen seeds takes the frozen settings and every arm: no overrides');
  }
  const code = await guardSeeds(seeds, confirm);

  for (const seed of seeds) {
    for (const arm of arms(dupRate, delRate, eHidden)) {
      if (only.length > 0 && !only.includes(arm.name)) continue;
      const path = `${out}/${arm.name}/seed-${seed}.jsonl`;
      const samplePath = `${out}/${arm.name}/seed-${seed}.samples.json`;
      const meta = { world: 'reefgrow', arm: arm.name, seed, steps, census: CENSUS, ...WORLD, overrides: arm.overrides, checkpoints: CHECKPOINTS.filter((c) => c <= steps), samples: SAMPLES, code };
      if (await exists(path)) {
        await assertHeader(path, meta);
        if (!(await exists(samplePath))) throw new Error(`run without samples: ${path}`);
        continue;
      }
      const t0 = performance.now();
      const world = new ReefGrowWorld(defaultReefConfig({ gw: WORLD.gw, gh: WORLD.gh, seed, ...arm.overrides }));
      world.seedDefaultFounders(WORLD.founders);
      const file: SampleFile = { arm: arm.name, seed, checkpoints: {} };
      const takeSample = (t: number) => {
        file.checkpoints[String(t)] = sampleCells(world.cells, SAMPLES, seed, t).map((c) => sampled(c, arm.sample));
      };
      takeSample(0);
      const rows: CensusRow[] = [];
      for (let t = CENSUS; t <= steps; t += CENSUS) {
        world.stepN(CENSUS);
        const m = observeMatter(world);
        const b = observeBodies(world);
        const n = observeNiches(world);
        const h = observeHidden(world);
        rows.push({
          t, cells: n.cells, mc: b.multicellCellShare, meanSz: b.meanBodySize, maxSz: b.maxBodySize, ph: n.phototrophShare,
          gr: n.grazerShare, arm: n.meanArmor, res: m.residual, hid: h.meanHid, hidMin: h.minHid, hidMax: h.maxHid,
          shadowHid: h.meanShadowHid, gen: h.meanGen, fam: h.meanFamilies, div: world.totalDivisions,
        });
        if ((CHECKPOINTS as readonly number[]).includes(t)) takeSample(t);
      }
      await writeJson(samplePath, file);
      await writeRun(path, meta, rows);
      const last = rows[rows.length - 1];
      console.log(
        `${arm.name} s${seed} ${((performance.now() - t0) / 1000).toFixed(0)}s cells=${last.cells} hid=${last.hid.toFixed(2)} [${last.hidMin},${last.hidMax}] shadow=${last.shadowHid.toFixed(2)} gen=${last.gen.toFixed(0)} mc=${last.mc.toFixed(2)} res=${last.res}`,
      );
    }
  }
}
