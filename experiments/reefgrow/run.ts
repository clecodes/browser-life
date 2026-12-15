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
import { decodeNet } from './assay.ts';
import { digest, exists, readJson, readRun, type Study, studyOptions, writeJson, writeRun } from './io.ts';
import { type Arm, CENSUS, CHECKPOINTS, lcg, pickIndices, SAMPLES, WORLD } from './settings.ts';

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

function header(study: Study, arm: Arm, seed: number) {
  const { steps, code } = study;
  return { world: 'reefgrow', arm: arm.name, seed, steps, census: CENSUS, ...WORLD,
    overrides: arm.overrides, checkpoints: CHECKPOINTS.filter(c => c <= steps), samples: SAMPLES, code };
}

/** The census file commits to the exact sample file. Validate both before reuse or analysis. */
export async function loadSamples(study: Study, arm: Arm, seed: number) {
  const base = `${study.out}/${arm.name}/seed-${seed}`;
  const file = await readJson<SampleFile>(base + '.samples.json');
  const { meta, rows } = await readRun<CensusRow>(base + '.jsonl');
  const want = { ...header(study, arm, seed), sampleHash: await digest(file) };
  if (JSON.stringify(meta) !== JSON.stringify(want) || file.arm !== arm.name || file.seed !== seed ||
      JSON.stringify(Object.keys(file.checkpoints)) !== JSON.stringify(want.checkpoints.map(String))) {
    throw new Error(`run header or samples mismatch: ${base}`);
  }
  if (rows.length !== study.steps / CENSUS || rows.some((r, i) =>
    r.t !== (i + 1) * CENSUS || r.res !== 0 || !Number.isSafeInteger(r.cells) || r.cells < 0)) {
    throw new Error(`incomplete or nonconserving run: ${base}`);
  }
  for (const t of want.checkpoints) {
    const samples = file.checkpoints[t];
    const cells = t ? rows[t / CENSUS - 1].cells : WORLD.founders;
    if (!Array.isArray(samples) || samples.length !== Math.min(SAMPLES, cells) ||
        new Set(samples.map(s => s.cellId)).size !== samples.length) {
      throw new Error(`invalid sample count or duplicate cell at ${base} step ${t}`);
    }
    for (const sample of samples) decodeNet(sample);
  }
  return { file, meta: want, base };
}

if (import.meta.main) {
  const study = await studyOptions();
  const { seeds, selected, out, steps } = study;
  for (const seed of seeds) {
    for (const arm of selected) {
      const path = `${out}/${arm.name}/seed-${seed}.jsonl`;
      const samplePath = `${out}/${arm.name}/seed-${seed}.samples.json`;
      if (await exists(path)) {
        await loadSamples(study, arm, seed);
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
        if (m.residual !== 0) throw new Error(`matter residual ${m.residual} at ${path} step ${t}`);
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
      await writeRun(path, { ...header(study, arm, seed), sampleHash: await digest(file) }, rows);
      const last = rows[rows.length - 1];
      console.log(
        `${arm.name} s${seed} ${((performance.now() - t0) / 1000).toFixed(0)}s cells=${last.cells} hid=${last.hid.toFixed(2)} [${last.hidMin},${last.hidMax}] shadow=${last.shadowHid.toFixed(2)} gen=${last.gen.toFixed(0)} mc=${last.mc.toFixed(2)} res=${last.res}`,
      );
    }
  }
}
