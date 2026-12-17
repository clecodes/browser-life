/**
 * Stage 3 WebGPU Experiment Runner: Uncapped Modular Cassette Genomes, Matter-Paying Gene Pool,
 * Inducible Phage Sensing (#8), Reef Solid Phase (#6), and Phage Transduction (#2).
 *
 * Implements Rung 0 (48x48 anti-bloat gate) and Rung 1 (128x128 5-arm confirmation suite)
 * from `docs/oligomer-organelles-2026-11-21/STAGE3-PLAN.md`.
 *
 * Usage:
 *   deno run -A experiments/oligomer/cassette-gpu-run.ts --rung 0
 *   deno run -A experiments/oligomer/cassette-gpu-run.ts --rung 1 --seeds 4 --steps 20000
 *   deno run -A experiments/oligomer/cassette-gpu-run.ts --rung all --out /tmp/stage3-cassettes
 */

import {
  CASSETTE_NAMES,
  CASSETTE_SLOTS,
  CassetteKernelRef,
  STARTER_SYN_GENOME,
  defaultCassetteKernelConfig,
  observeCassetteTotalMatter,
  observeCassettes,
  packCassetteGenome,
  type CassetteKernelConfig,
} from '../../apps/lab/src/oligomer/cassette-kernel.ts';
import { CassetteGpuSim } from '../../apps/lab/src/oligomer/cassette-gpu.ts';

const VALUE_FLAGS = new Set(['rung', 'arm', 'out', 'seeds', 'size', 'steps', 'census']);
const BOOL_FLAGS = new Set(['trace']);

function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) {
      throw new Error(`Unexpected positional argument: "${a}"`);
    }
    const k = a.slice(2);
    if (BOOL_FLAGS.has(k)) {
      out[k] = 'true';
    } else if (VALUE_FLAGS.has(k)) {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) {
        throw new Error(`Missing value for --${k}`);
      }
      out[k] = next;
      i++;
    } else {
      throw new Error(`Unknown CLI flag: "--${k}"`);
    }
  }
  return out;
}

function parsePositiveInt(raw: string | undefined, fallback: number, name: string): number {
  const v = raw === undefined ? fallback : Number(raw);
  if (!Number.isSafeInteger(v) || v < 1) {
    throw new Error(`Invalid --${name}: ${raw} (expected positive integer)`);
  }
  return v;
}

async function writeAll(f: Deno.FsFile, data: Uint8Array): Promise<void> {
  let offset = 0;
  while (offset < data.length) {
    const n = await f.write(data.subarray(offset));
    if (n <= 0) throw new Error('Short write (0 bytes) while writing TSV output');
    offset += n;
  }
}

async function openTsvWriter(path: string | null, header: string): Promise<Deno.FsFile | null> {
  if (!path) return null;
  const f = await Deno.open(path, { write: true, create: true, truncate: true });
  await writeAll(f, new TextEncoder().encode(header + '\n'));
  return f;
}

async function writeLine(f: Deno.FsFile | null, line: string): Promise<void> {
  if (!f) return;
  await writeAll(f, new TextEncoder().encode(line + '\n'));
}

function seedCassetteArena(ref: CassetteKernelRef, size: number, genome: number, multiAntigen: boolean): void {
  const gridN = Math.max(3, Math.floor(size / 22));
  let idx = 0;
  for (let gy = 0; gy < gridN; gy++) {
    for (let gx = 0; gx < gridN; gx++) {
      const cx = Math.floor(((gx + 0.5) / gridN) * size);
      const cy = Math.floor(((gy + 0.5) / gridN) * size);
      const s = multiAntigen ? idx % CASSETTE_SLOTS : 0;
      ref.seedDroplet(cx, cy, 3, s, 0.85, genome);
      idx++;
    }
  }
}

interface CassetteArm {
  readonly name: string;
  readonly cfgOverrides: Partial<CassetteKernelConfig>;
  readonly initGenome: number;
  readonly multiAntigen: boolean;
}

export interface CassetteSeedResult {
  readonly arm: string;
  readonly seed: number;
  readonly finalStep: number;
  readonly lateLivingWMean: number;
  readonly finalLivingW: number;
  readonly firstExtinctionStep: number | null;
  readonly lateReefMassFracMean: number;
  readonly lateMeanLength: number;
  readonly lateMaxLength: number;
  readonly lateMeanDistinct: number;
  readonly lateGenotypeCountMean: number;
  readonly latePhenotypeCountMean: number;
  readonly lateGenotypeD1Mean: number;
  readonly cumulativeNovelGenotypes: number;
  readonly lateCargoFracMean: number;
  readonly lateCassetteMeans: readonly number[];
  readonly finalMeanLength: number;
  readonly residual: string;
  readonly ms: number;
  readonly sps: number;
}

export interface Stage3Rung0Gates {
  readonly conservationOk: boolean;
  readonly fullCohort: boolean;
  readonly plannedSchedule: boolean;
  readonly antiBloatPass: boolean;
  readonly allPassed: boolean;
}

export interface Stage3Rung1Gates {
  readonly conservationOk: boolean;
  readonly fullCohort: boolean;
  readonly plannedSchedule: boolean;
  readonly g31aPass: boolean;
  readonly g31bPass: boolean;
  readonly allPassed: boolean;
}

const RUNG0_ARMS = ['ANTI_BLOAT'] as const;
const RUNG1_ARMS = [
  'FULL_ECOLOGY',
  'NO_TRANSDUCTION',
  'FIXED_GENOME',
  'NO_PHAGE_NO_REEF',
  'NO_SWITCH_CASSETTE',
] as const;

async function runCassetteArms(
  device: GPUDevice,
  arms: readonly CassetteArm[],
  opts: {
    label: string;
    size: number;
    steps: number;
    seeds: number;
    censusEvery: number;
    onlyArm?: string;
    trace: boolean;
    tsvPath: string | null;
  },
): Promise<CassetteSeedResult[]> {
  console.log(
    `=== ${opts.label} | size=${opts.size}x${opts.size} | steps=${opts.steps} | seeds=${opts.seeds} | census=${opts.censusEvery} ===`,
  );

  const tsv = await openTsvWriter(
    opts.tsvPath,
    `arm\tseed\tstep\tlivingW\treefFrac\tmeanL\tmaxL\tdistinctC\tgenoCnt\tphenoCnt\tgenoD1\tcumNovel\tcargoFrac\t${CASSETTE_NAMES.join('\t')}\tres`,
  );

  const lateFrom = Math.floor(opts.steps * 0.4);
  const results: CassetteSeedResult[] = [];

  for (const arm of arms) {
    if (opts.onlyArm && arm.name !== opts.onlyArm) continue;
    for (let seed = 1; seed <= opts.seeds; seed++) {
      const t0 = performance.now();
      const cfg = defaultCassetteKernelConfig({
        width: opts.size,
        height: opts.size,
        seed,
        ...arm.cfgOverrides,
      });
      const ref = new CassetteKernelRef(cfg);
      seedCassetteArena(ref, opts.size, arm.initGenome, arm.multiAntigen);

      const gpu = new CassetteGpuSim(device, cfg);
      gpu.uploadFromRef(ref);

      const seenGenotypes = new Set<number>([arm.initGenome]);
      let lateN = 0;
      let wSum = 0;
      let finalLivingW = 0;
      let firstExtinctionStep: number | null = null;
      let rFracSum = 0;
      let lenSum = 0;
      let maxLenPeak = 0;
      let distSum = 0;
      let genoCntSum = 0;
      let phenoCntSum = 0;
      let genoD1Sum = 0;
      let cargoSum = 0;
      const cassSums = new Float64Array(CASSETTE_NAMES.length);

      let snap = await gpu.readback();
      let obs = observeCassettes(snap.A, snap.F, snap.W, snap.P, snap.R, snap.G, snap.PT);
      let worstRes = observeCassetteTotalMatter(snap.A, snap.F, snap.W, snap.P, snap.R) - ref.initTotalMatter;

      for (let done = 0; done < opts.steps; ) {
        const dt = Math.min(opts.censusEvery, opts.steps - done);
        gpu.step(dt);
        done += dt;
        snap = await gpu.readback();
        obs = observeCassettes(snap.A, snap.F, snap.W, snap.P, snap.R, snap.G, snap.PT);
        finalLivingW = obs.totalLivingW;
        if (obs.totalLivingW === 0 && firstExtinctionStep === null) firstExtinctionStep = done;
        for (const g of obs.activeGenotypes) seenGenotypes.add(g);
        const res = observeCassetteTotalMatter(snap.A, snap.F, snap.W, snap.P, snap.R) - ref.initTotalMatter;
        if (res !== 0n) worstRes = res;

        await writeLine(
          tsv,
          `${arm.name}\t${seed}\t${done}\t${obs.totalLivingW}\t${obs.reefMassFraction.toFixed(4)}\t${obs.meanGenomeLength.toFixed(3)}\t${obs.maxGenomeLength}\t${obs.meanDistinctCassettes.toFixed(3)}\t${obs.activeGenotypeCount}\t${obs.activePhenotypeCount}\t${obs.genotypeHillD1.toFixed(3)}\t${seenGenotypes.size}\t${obs.transductionCargoFraction.toFixed(4)}\t${obs.meanCassetteCopies.map((v) => v.toFixed(3)).join('\t')}\t${res}`,
        );

        if (opts.trace && done % Math.max(opts.censusEvery, Math.floor(opts.steps / 8)) === 0) {
          console.log(
            `  [${arm.name} s${seed}] t=${String(done).padStart(5)} W=${obs.totalLivingW} L=${obs.meanGenomeLength.toFixed(2)} gCnt=${obs.activeGenotypeCount} gD1=${obs.genotypeHillD1.toFixed(2)} nov=${seenGenotypes.size} SW=${obs.meanCassetteCopies[4].toFixed(2)} SH=${obs.meanCassetteCopies[3].toFixed(2)}`,
          );
        }

        if (done >= lateFrom) {
          lateN++;
          wSum += obs.totalLivingW;
          rFracSum += obs.reefMassFraction;
          lenSum += obs.meanGenomeLength;
          if (obs.maxGenomeLength > maxLenPeak) maxLenPeak = obs.maxGenomeLength;
          distSum += obs.meanDistinctCassettes;
          genoCntSum += obs.activeGenotypeCount;
          phenoCntSum += obs.activePhenotypeCount;
          genoD1Sum += obs.genotypeHillD1;
          cargoSum += obs.transductionCargoFraction;
          for (let c = 0; c < CASSETTE_NAMES.length; c++) cassSums[c] += obs.meanCassetteCopies[c];
        }
      }

      gpu.destroy();
      const ms = Math.round(performance.now() - t0);
      const sps = Math.round((opts.steps / Math.max(1, ms)) * 1000);
      const denom = Math.max(1, lateN);
      const lateCassetteMeans = Array.from(cassSums, (v) => v / denom);

      const row: CassetteSeedResult = {
        arm: arm.name,
        seed,
        finalStep: snap.step,
        lateLivingWMean: wSum / denom,
        finalLivingW,
        firstExtinctionStep,
        lateReefMassFracMean: rFracSum / denom,
        lateMeanLength: lenSum / denom,
        lateMaxLength: maxLenPeak,
        lateMeanDistinct: distSum / denom,
        lateGenotypeCountMean: genoCntSum / denom,
        latePhenotypeCountMean: phenoCntSum / denom,
        lateGenotypeD1Mean: genoD1Sum / denom,
        cumulativeNovelGenotypes: seenGenotypes.size,
        lateCargoFracMean: cargoSum / denom,
        lateCassetteMeans,
        finalMeanLength: obs.meanGenomeLength,
        residual: worstRes.toString(),
        ms,
        sps,
      };
      results.push(row);

      const extNote = firstExtinctionStep !== null ? ` ext@${firstExtinctionStep}` : '';
      const cassSummary = CASSETTE_NAMES.map((nm, idx) => `${nm.slice(0, 3)}:${lateCassetteMeans[idx].toFixed(2)}`).join(' ');
      console.log(
        `${arm.name.padEnd(18)} s${seed} | W=${Math.round(row.lateLivingWMean).toString().padStart(7)} (end ${String(finalLivingW).padStart(7)}${extNote}) R=${(row.lateReefMassFracMean * 100).toFixed(1).padStart(4)}% ` +
          `| L=${row.lateMeanLength.toFixed(2)} (max ${String(row.lateMaxLength).padStart(2)}) gCnt=${row.lateGenotypeCountMean.toFixed(1).padStart(5)} gD1=${row.lateGenotypeD1Mean.toFixed(2)} nov=${String(row.cumulativeNovelGenotypes).padStart(3)} ` +
          `| res=${row.residual} | ${ms}ms (${sps} step/s)`,
      );
      console.log(`                   cassettes: ${cassSummary} | cargo=${(row.lateCargoFracMean * 100).toFixed(0)}%`);
    }
  }

  tsv?.close();
  return results;
}

export async function runStage3Rung0(
  device: GPUDevice,
  opts: { size: number; steps: number; seeds: number; censusEvery: number; onlyArm?: string; trace: boolean; outDir?: string },
): Promise<{ results: readonly CassetteSeedResult[]; gates: Stage3Rung0Gates }> {
  const bloated = packCassetteGenome([2, 0, 0, 1, 1, 0, 1, 0]); // L = 5 viable bloated seed
  const arms: CassetteArm[] = [
    {
      name: 'ANTI_BLOAT',
      cfgOverrides: {
        kInfect: 0,
        mutPhage: 0,
        reefEnabled: false,
        pTransduce: 0,
        mutGene: 0.0005,
      },
      initGenome: bloated,
      multiAntigen: false,
    },
  ];
  if (opts.onlyArm && !arms.some((a) => a.name === opts.onlyArm)) {
    throw new Error(`Unknown Stage 3 Rung 0 --arm "${opts.onlyArm}" (expected one of: ${RUNG0_ARMS.join(', ')})`);
  }

  const results = await runCassetteArms(device, arms, {
    label: 'Stage 3 Rung 0 (Anti-Bloat Gene-Overhead Gate)',
    size: opts.size,
    steps: opts.steps,
    seeds: opts.seeds,
    censusEvery: opts.censusEvery,
    onlyArm: opts.onlyArm,
    trace: opts.trace,
    tsvPath: opts.outDir ? `${opts.outDir}/stage3-rung0-census.tsv` : null,
  });

  const conservationOk = results.length > 0 && results.every((r) => r.residual === '0');
  const fullCohort = opts.onlyArm === undefined && opts.seeds >= 4 && results.length >= 4;
  const plannedSchedule = opts.size === 48 && opts.steps === 4000 && opts.censusEvery === 250;
  const antiBloatPass =
    results.length > 0 &&
    results.every(
      (r) =>
        r.finalLivingW > 10000 &&
        r.finalMeanLength >= 1.0 &&
        r.finalMeanLength < 3.5 &&
        r.lateLivingWMean > 10000,
    );
  const isConfirmed = fullCohort && plannedSchedule;
  const allPassed = conservationOk && isConfirmed && antiBloatPass;

  const tag = !isConfirmed ? (conservationOk && antiBloatPass ? 'EXPLORATORY_PASS' : 'EXPLORATORY_FAIL') : allPassed ? 'PASS' : 'FAIL';
  console.log(
    `Gate G3-0b (Anti-Bloat Matter-Paying Discipline): ${tag} (conservationOk=${conservationOk}, fullCohort=${fullCohort}, plannedSchedule=${plannedSchedule}, antiBloatPass=${antiBloatPass})`,
  );

  const gates: Stage3Rung0Gates = { conservationOk, fullCohort, plannedSchedule, antiBloatPass, allPassed };
  if (opts.outDir) {
    const runConfig = { size: opts.size, steps: opts.steps, seeds: opts.seeds, censusEvery: opts.censusEvery, onlyArm: opts.onlyArm ?? null };
    await Deno.writeTextFile(`${opts.outDir}/stage3-rung0-summary.json`, JSON.stringify({ runConfig, gates, results }, null, 2));
  }
  return { results, gates };
}

export async function runStage3Rung1(
  device: GPUDevice,
  opts: { size: number; steps: number; seeds: number; censusEvery: number; onlyArm?: string; trace: boolean; outDir?: string },
): Promise<{ results: readonly CassetteSeedResult[]; gates: Stage3Rung1Gates }> {
  const arms: CassetteArm[] = [
    {
      name: 'FULL_ECOLOGY',
      cfgOverrides: {},
      initGenome: STARTER_SYN_GENOME,
      multiAntigen: false,
    },
    {
      name: 'NO_TRANSDUCTION',
      cfgOverrides: { pTransduce: 0 },
      initGenome: STARTER_SYN_GENOME,
      multiAntigen: false,
    },
    {
      name: 'FIXED_GENOME',
      cfgOverrides: { mutGene: 0, pTransduce: 0, switchEnabled: false },
      initGenome: STARTER_SYN_GENOME,
      multiAntigen: false,
    },
    {
      name: 'NO_PHAGE_NO_REEF',
      cfgOverrides: { kInfect: 0, mutPhage: 0, reefEnabled: false, pTransduce: 0 },
      initGenome: STARTER_SYN_GENOME,
      multiAntigen: false,
    },
    {
      name: 'NO_SWITCH_CASSETTE',
      cfgOverrides: { switchEnabled: false },
      initGenome: STARTER_SYN_GENOME,
      multiAntigen: false,
    },
  ];
  if (opts.onlyArm && !arms.some((a) => a.name === opts.onlyArm)) {
    throw new Error(`Unknown Stage 3 Rung 1 --arm "${opts.onlyArm}" (expected one of: ${RUNG1_ARMS.join(', ')})`);
  }

  const results = await runCassetteArms(device, arms, {
    label: 'Stage 3 Rung 1 (Uncapped Modular Cassette Evolution & Transduction)',
    size: opts.size,
    steps: opts.steps,
    seeds: opts.seeds,
    censusEvery: opts.censusEvery,
    onlyArm: opts.onlyArm,
    trace: opts.trace,
    tsvPath: opts.outDir ? `${opts.outDir}/stage3-rung1-census.tsv` : null,
  });

  const byArm = (n: string) => results.filter((r) => r.arm === n);
  const full = byArm('FULL_ECOLOGY');
  const fixed = byArm('FIXED_GENOME');
  const noPR = byArm('NO_PHAGE_NO_REEF');

  const conservationOk = results.length > 0 && results.every((r) => r.residual === '0');
  const fullCohort =
    opts.onlyArm === undefined &&
    opts.seeds >= 4 &&
    full.length >= 4 &&
    fixed.length >= 4 &&
    noPR.length >= 4;
  const plannedSchedule = opts.size === 128 && opts.steps === 20000 && opts.censusEvery === 500;
  const isConfirmed = fullCohort && plannedSchedule;

  let g31aRaw = false;
  let g31bRaw = false;

  if (full.length > 0 && noPR.length > 0) {
    const minFullL = Math.min(...full.map((r) => r.lateMeanLength));
    const maxNoPrL = Math.max(...noPR.map((r) => r.lateMeanLength));
    const minFullD1 = Math.min(...full.map((r) => r.lateGenotypeD1Mean));
    const maxNoPrD1 = Math.max(...noPR.map((r) => r.lateGenotypeD1Mean));
    const breaksSix = full.every((r) => r.lateGenotypeCountMean > 6);
    g31aRaw = conservationOk && minFullL > maxNoPrL && minFullD1 > maxNoPrD1 && breaksSix;
    const tag = !isConfirmed ? (g31aRaw ? 'EXPLORATORY_PASS' : 'EXPLORATORY_FAIL') : g31aRaw ? 'PASS' : 'FAIL';
    console.log(
      `Gate G3-1a (Selected Genome Complexity): ${tag} (minFullL=${minFullL.toFixed(2)} vs maxNoPrL=${maxNoPrL.toFixed(2)}, minFullD1=${minFullD1.toFixed(2)} vs maxNoPrD1=${maxNoPrD1.toFixed(2)}, breaksSix=${breaksSix})`,
    );
  }
  if (full.length > 0 && fixed.length > 0 && noPR.length > 0) {
    const minFullW = Math.min(...full.map((r) => r.lateLivingWMean));
    const maxFixedW = Math.max(...fixed.map((r) => r.lateLivingWMean));
    const minFullSw = Math.min(...full.map((r) => r.lateCassetteMeans[4]));
    const maxNoPrSw = Math.max(...noPR.map((r) => r.lateCassetteMeans[4]));
    g31bRaw = conservationOk && minFullW > maxFixedW && minFullSw > maxNoPrSw;
    const tag = !isConfirmed ? (g31bRaw ? 'EXPLORATORY_PASS' : 'EXPLORATORY_FAIL') : g31bRaw ? 'PASS' : 'FAIL';
    console.log(
      `Gate G3-1b (Uncapped Fitness & Inducible Sensing): ${tag} (minFullW=${Math.round(minFullW)} vs maxFixedW=${Math.round(maxFixedW)}, minFullSW=${minFullSw.toFixed(2)} vs maxNoPrSW=${maxNoPrSw.toFixed(2)})`,
    );
  }

  const gates: Stage3Rung1Gates = {
    conservationOk,
    fullCohort,
    plannedSchedule,
    g31aPass: isConfirmed && g31aRaw,
    g31bPass: isConfirmed && g31bRaw,
    allPassed: conservationOk && isConfirmed && g31aRaw && g31bRaw,
  };
  if (opts.outDir) {
    const runConfig = { size: opts.size, steps: opts.steps, seeds: opts.seeds, censusEvery: opts.censusEvery, onlyArm: opts.onlyArm ?? null };
    await Deno.writeTextFile(`${opts.outDir}/stage3-rung1-summary.json`, JSON.stringify({ runConfig, gates, results }, null, 2));
  }
  return { results, gates };
}

if (import.meta.main) {
  const args = parseArgs(Deno.args);
  const rung = args.rung ?? '0';
  if (rung !== '0' && rung !== '1' && rung !== 'all') {
    throw new Error(`Invalid --rung "${rung}" (expected 0, 1, or all)`);
  }
  const trace = args.trace === 'true';
  const onlyArm = args.arm;
  if (onlyArm && rung === 'all') {
    throw new Error('Cannot combine --arm with --rung all');
  }
  const outDir = args.out;
  const seeds = parsePositiveInt(args.seeds, 4, 'seeds');
  const size0 = parsePositiveInt(args.size, 48, 'size');
  const steps0 = parsePositiveInt(args.steps, 4000, 'steps');
  const census0 = parsePositiveInt(args.census, 250, 'census');
  const size1 = parsePositiveInt(args.size, 128, 'size');
  const steps1 = parsePositiveInt(args.steps, 20000, 'steps');
  const census1 = parsePositiveInt(args.census, 500, 'census');

  if (onlyArm) {
    const valid = rung === '0' ? (RUNG0_ARMS as readonly string[]) : (RUNG1_ARMS as readonly string[]);
    if (!valid.includes(onlyArm)) {
      throw new Error(`Unknown --arm "${onlyArm}" for --rung ${rung} (expected one of: ${valid.join(', ')})`);
    }
  }
  if (outDir) await Deno.mkdir(outDir, { recursive: true });

  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter available');
  const device = await adapter.requestDevice();
  device.addEventListener?.('uncapturederror', (e) => {
    console.error('WebGPU error:', (e as GPUUncapturedErrorEvent).error.message);
  });

  let exitCode = 0;
  if (rung === '0' || rung === 'all') {
    const out0 = await runStage3Rung0(device, {
      size: size0,
      steps: steps0,
      seeds,
      censusEvery: census0,
      onlyArm: rung === '0' ? onlyArm : undefined,
      trace,
      outDir,
    });
    if (!out0.gates.conservationOk) {
      exitCode = 1;
    } else if (rung === 'all' && !out0.gates.allPassed) {
      console.error('STOP GATE: Stage 3 Rung 0 (G3-0b) failed — refusing to proceed into Rung 1.');
      exitCode = 2;
    }
  }
  if ((rung === '1' || rung === 'all') && exitCode === 0) {
    const out1 = await runStage3Rung1(device, {
      size: size1,
      steps: steps1,
      seeds,
      censusEvery: census1,
      onlyArm: rung === '1' ? onlyArm : undefined,
      trace,
      outDir,
    });
    if (!out1.gates.conservationOk) exitCode = 1;
  }

  device.destroy();
  if (exitCode !== 0) Deno.exit(exitCode);
}
