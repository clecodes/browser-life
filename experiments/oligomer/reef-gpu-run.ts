/**
 * Stage 2 WebGPU Experiment Runner: Persistent Dead-Matter "Reef" Solid Phase (`R`)
 * and 3-Guild Ecological Ratchet (Builders -> Crevice-Dwellers -> Reef-Borers).
 *
 * Implements Rung 0 (48x48 persistence & guild anti-cheat gate) and Rung 1 (128x128
 * 5-arm confirmation suite) from `docs/oligomer-organelles-2026-11-21/STAGE2-PLAN.md`.
 *
 * Usage:
 *   deno run -A experiments/oligomer/reef-gpu-run.ts --rung 0
 *   deno run -A experiments/oligomer/reef-gpu-run.ts --rung 1 --seeds 4 --steps 20000
 *   deno run -A experiments/oligomer/reef-gpu-run.ts --rung all --out /tmp/stage2-reef
 */

import {
  DropletKernelRef,
  KERNEL_MOTIFS,
  defaultDropletKernelConfig,
  defaultReefConfig,
  observeReef,
  observeTotalMatter,
  reefPersistenceCorr,
  type DropletKernelConfig,
  type ReefConfig,
} from '../../apps/lab/src/oligomer/droplets-kernel.ts';
import { DropletGpuSim } from '../../apps/lab/src/oligomer/droplets-gpu.ts';

const VALUE_FLAGS = new Set(['rung', 'preset', 'arm', 'out', 'seeds', 'size', 'steps', 'census']);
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

function seedMixedReefArena(ref: DropletKernelRef, size: number, motifs: readonly number[] = [0, 1, 2, 3, 4, 5]): void {
  const gridN = Math.max(3, Math.floor(size / 22));
  let idx = 0;
  for (let gy = 0; gy < gridN; gy++) {
    for (let gx = 0; gx < gridN; gx++) {
      const cx = Math.floor(((gx + 0.5) / gridN) * size);
      const cy = Math.floor(((gy + 0.5) / gridN) * size);
      const m = motifs[idx % motifs.length];
      ref.seedDroplet(cx, cy, 3, m, 0.85);
      idx++;
    }
  }
}

interface ReefArm {
  readonly name: string;
  readonly reef: ReefConfig;
  readonly cfgOverrides: Partial<DropletKernelConfig>;
  readonly guildMeta: Pick<ReefConfig, 'kCalcify' | 'kBore'>;
}

export interface ReefSeedResult {
  readonly arm: string;
  readonly seed: number;
  readonly finalStep: number;
  readonly lateReefMassFracMean: number;
  readonly lateReefAreaFracMean: number;
  readonly lateReefCompMean: number;
  readonly lateLivingWMean: number;
  readonly finalLivingW: number;
  readonly firstExtinctionStep: number | null;
  readonly lateBuilderShareMean: number;
  readonly lateDwellerShareMean: number;
  readonly lateBorerShareMean: number;
  readonly lateGuildD1Mean: number;
  readonly lateShelteredFracMean: number;
  readonly persistenceLagMean: number | null;
  readonly residual: string;
  readonly ms: number;
  readonly sps: number;
}

export interface Stage2Rung0Gates {
  readonly conservationOk: boolean;
  readonly fullCohort: boolean;
  readonly plannedSchedule: boolean;
  readonly persistencePass: boolean;
  readonly borerAntiCheatPass: boolean;
  readonly allPassed: boolean;
}

export interface Stage2Rung1Gates {
  readonly conservationOk: boolean;
  readonly fullCohort: boolean;
  readonly plannedSchedule: boolean;
  readonly g21aPass: boolean;
  readonly g21bPass: boolean;
  readonly allPassed: boolean;
}

const RUNG0_ARMS = ['REEF_PHAGE', 'NO_REEF_NO_PHAGE'] as const;
const RUNG1_ARMS = [
  'REEF_PHAGE',
  'NO_REEF_PHAGE',
  'NO_SHELTER_REEF',
  'REEF_NO_PHAGE',
  'NO_BORER_REEF',
] as const;

async function runArmSuite(
  device: GPUDevice,
  arms: readonly ReefArm[],
  opts: {
    label: string;
    size: number;
    steps: number;
    seeds: number;
    censusEvery: number;
    persistLagSteps: number;
    onlyArm?: string;
    trace: boolean;
    tsvPath: string | null;
  },
): Promise<ReefSeedResult[]> {
  if (opts.persistLagSteps % opts.censusEvery !== 0) {
    throw new Error(
      `Invalid --census ${opts.censusEvery}: must evenly divide persistence lag (${opts.persistLagSteps})`,
    );
  }

  console.log(
    `=== ${opts.label} | size=${opts.size}x${opts.size} | steps=${opts.steps} | seeds=${opts.seeds} | census=${opts.censusEvery} ===`,
  );

  const tsv = await openTsvWriter(
    opts.tsvPath,
    'arm\tseed\tstep\treefMassFrac\treefAreaFrac\treefComps\tlivingW\tbuilderShare\tdwellerShare\tborerShare\tguildD1\tshelteredFrac\tres',
  );

  const lateFrom = Math.floor(opts.steps * 0.4);
  const results: ReefSeedResult[] = [];

  for (const arm of arms) {
    if (opts.onlyArm && arm.name !== opts.onlyArm) continue;
    for (let seed = 1; seed <= opts.seeds; seed++) {
      const t0 = performance.now();
      const cfg = defaultDropletKernelConfig({
        width: opts.size,
        height: opts.size,
        seed,
        ...arm.cfgOverrides,
        reef: arm.reef,
      });
      const ref = new DropletKernelRef(cfg);
      seedMixedReefArena(ref, opts.size);

      const gpu = new DropletGpuSim(device, cfg);
      gpu.uploadFromRef(ref);

      let lateN = 0;
      let reefMassFracSum = 0;
      let reefAreaFracSum = 0;
      let reefCompSum = 0;
      let livingWSum = 0;
      let finalLivingW = 0;
      let firstExtinctionStep: number | null = null;
      let builderSum = 0;
      let dwellerSum = 0;
      let borerSum = 0;
      let guildD1Sum = 0;
      let shelteredSum = 0;
      const rHistory = new Map<number, Uint32Array>();
      const persistSamples: number[] = [];

      let snap = await gpu.readback();
      let worstRes = observeTotalMatter(snap.A, snap.F, snap.W, snap.P, snap.R) - ref.initTotalMatter;

      for (let done = 0; done < opts.steps; ) {
        const dt = Math.min(opts.censusEvery, opts.steps - done);
        gpu.step(dt);
        done += dt;
        snap = await gpu.readback();
        const rArr = snap.R!;
        const obs = observeReef(snap.A, snap.F, snap.W, snap.P, rArr, opts.size, opts.size, arm.guildMeta);
        finalLivingW = obs.totalLivingW;
        if (obs.totalLivingW === 0 && firstExtinctionStep === null) firstExtinctionStep = done;
        const res = observeTotalMatter(snap.A, snap.F, snap.W, snap.P, rArr) - ref.initTotalMatter;
        if (res !== 0n) worstRes = res;

        await writeLine(
          tsv,
          `${arm.name}\t${seed}\t${done}\t${obs.reefMassFraction.toFixed(4)}\t${obs.reefAreaFraction.toFixed(4)}\t${obs.reefComponentCount}\t${obs.totalLivingW}\t${obs.builderShare.toFixed(4)}\t${obs.dwellerShare.toFixed(4)}\t${obs.borerShare.toFixed(4)}\t${obs.guildHillD1.toFixed(4)}\t${obs.shelteredBiomassFraction.toFixed(4)}\t${res}`,
        );

        if (opts.trace && done % Math.max(opts.censusEvery, Math.floor(opts.steps / 8)) === 0) {
          console.log(
            `  [${arm.name} s${seed}] t=${String(done).padStart(5)} R=${(obs.reefMassFraction * 100).toFixed(1)}% W=${obs.totalLivingW} B=${(obs.builderShare * 100).toFixed(0)}% D=${(obs.dwellerShare * 100).toFixed(0)}% Bo=${(obs.borerShare * 100).toFixed(0)}% D1=${obs.guildHillD1.toFixed(2)}`,
          );
        }

        if (done >= lateFrom) {
          lateN++;
          reefMassFracSum += obs.reefMassFraction;
          reefAreaFracSum += obs.reefAreaFraction;
          reefCompSum += obs.reefComponentCount;
          livingWSum += obs.totalLivingW;
          builderSum += obs.builderShare;
          dwellerSum += obs.dwellerShare;
          borerSum += obs.borerShare;
          guildD1Sum += obs.guildHillD1;
          shelteredSum += obs.shelteredBiomassFraction;

          const prevStep = done - opts.persistLagSteps;
          const oldR = rHistory.get(prevStep);
          if (oldR !== undefined) {
            rHistory.delete(prevStep);
            const corr = reefPersistenceCorr(oldR, rArr);
            if (corr !== null) persistSamples.push(corr);
          }
          rHistory.set(done, new Uint32Array(rArr));
        }
      }

      gpu.destroy();
      const ms = Math.round(performance.now() - t0);
      const sps = Math.round((opts.steps / Math.max(1, ms)) * 1000);
      const denom = Math.max(1, lateN);
      const persistMean =
        persistSamples.length > 0
          ? persistSamples.reduce((a, b) => a + b, 0) / persistSamples.length
          : null;

      const row: ReefSeedResult = {
        arm: arm.name,
        seed,
        finalStep: snap.step,
        lateReefMassFracMean: reefMassFracSum / denom,
        lateReefAreaFracMean: reefAreaFracSum / denom,
        lateReefCompMean: reefCompSum / denom,
        lateLivingWMean: livingWSum / denom,
        finalLivingW,
        firstExtinctionStep,
        lateBuilderShareMean: builderSum / denom,
        lateDwellerShareMean: dwellerSum / denom,
        lateBorerShareMean: borerSum / denom,
        lateGuildD1Mean: guildD1Sum / denom,
        lateShelteredFracMean: shelteredSum / denom,
        persistenceLagMean: persistMean,
        residual: worstRes.toString(),
        ms,
        sps,
      };
      results.push(row);

      const extNote = firstExtinctionStep !== null ? ` ext@${firstExtinctionStep}` : '';
      console.log(
        `${arm.name.padEnd(17)} s${seed} | R=${(row.lateReefMassFracMean * 100).toFixed(1).padStart(5)}% (area ${(row.lateReefAreaFracMean * 100).toFixed(0).padStart(2)}%, cmp=${row.lateReefCompMean.toFixed(1).padStart(4)}) ` +
          `| W=${Math.round(row.lateLivingWMean).toString().padStart(7)} (end ${String(finalLivingW).padStart(7)}${extNote}) | B=${(row.lateBuilderShareMean * 100).toFixed(0).padStart(2)}% D=${(row.lateDwellerShareMean * 100).toFixed(0).padStart(2)}% Bo=${(row.lateBorerShareMean * 100).toFixed(0).padStart(2)}% ` +
          `| gD1=${row.lateGuildD1Mean.toFixed(2)} shlt=${(row.lateShelteredFracMean * 100).toFixed(0).padStart(2)}% pers=${persistMean !== null ? persistMean.toFixed(2) : ' n/a'} res=${row.residual} | ${ms}ms (${sps} step/s)`,
      );
    }
  }

  tsv?.close();
  return results;
}

export type ReefPreset = 'spec' | 'strong-shelter';

function resolveReefPreset(preset: ReefPreset): {
  readonly baseReef: ReefConfig;
  readonly commonPhage: Partial<DropletKernelConfig>;
} {
  if (preset === 'strong-shelter') {
    return {
      baseReef: defaultReefConfig({
        kCalcify: [0.006, 0.006, 0, 0, 0, 0],
        kBore: [0, 0, 0, 0, 0.5, 0.5],
        kWeather: 0.0002,
        rCap: 768,
        reefPhageGateK: 16,
        reefInfectGateK: 16,
        reefLightShade: 0.15,
        kSynOverride: [1.0, 1.0, 1.0, 1.0, 0.96, 0.96],
      }),
      commonPhage: { kInfect: 0.40, kDecayP: 0.015, diffP: 0.22, mutMotif: 0.00002, mutPhage: 0.00001 },
    };
  }
  return {
    baseReef: defaultReefConfig(),
    commonPhage: { kInfect: 0.34, kDecayP: 0.02, diffP: 0.22, mutMotif: 0.00002, mutPhage: 0.00001 },
  };
}

export async function runStage2Rung0(
  device: GPUDevice,
  opts: {
    size: number;
    steps: number;
    seeds: number;
    censusEvery: number;
    preset?: ReefPreset;
    onlyArm?: string;
    trace: boolean;
    outDir?: string;
  },
): Promise<{ results: readonly ReefSeedResult[]; gates: Stage2Rung0Gates }> {
  const preset = opts.preset ?? 'spec';
  const { baseReef, commonPhage } = resolveReefPreset(preset);
  const guildMeta = { kCalcify: baseReef.kCalcify, kBore: baseReef.kBore };

  const arms: ReefArm[] = [
    { name: 'REEF_PHAGE', reef: baseReef, cfgOverrides: commonPhage, guildMeta },
    {
      name: 'NO_REEF_NO_PHAGE',
      reef: { ...baseReef, kCalcify: [0, 0, 0, 0, 0, 0] },
      cfgOverrides: { ...commonPhage, kInfect: 0, mutPhage: 0, mutMotif: 0 },
      guildMeta,
    },
  ];
  if (opts.onlyArm && !arms.some((a) => a.name === opts.onlyArm)) {
    throw new Error(`Unknown Stage 2 Rung 0 --arm "${opts.onlyArm}" (expected one of: ${RUNG0_ARMS.join(', ')})`);
  }

  const results = await runArmSuite(device, arms, {
    label: `Stage 2 Rung 0 (Reef Persistence & Guild Anti-Cheat, preset=${preset})`,
    size: opts.size,
    steps: opts.steps,
    seeds: opts.seeds,
    censusEvery: opts.censusEvery,
    persistLagSteps: 1000,
    onlyArm: opts.onlyArm,
    trace: opts.trace,
    tsvPath: opts.outDir ? `${opts.outDir}/stage2-rung0-census.tsv` : null,
  });

  const reefP = results.filter((r) => r.arm === 'REEF_PHAGE');
  const noReef = results.filter((r) => r.arm === 'NO_REEF_NO_PHAGE');
  const conservationOk = results.length > 0 && results.every((r) => r.residual === '0');
  const fullCohort = opts.onlyArm === undefined && opts.seeds >= 4 && reefP.length >= 4 && noReef.length >= 4;
  const plannedSchedule = preset === 'spec' && opts.size === 48 && opts.steps === 4000 && opts.censusEvery === 250;
  const persistencePass =
    reefP.length > 0 && reefP.every((r) => r.persistenceLagMean !== null && r.persistenceLagMean > 0.5 && r.lateReefMassFracMean > 0.02);
  const borerAntiCheatPass = noReef.length > 0 && noReef.every((r) => r.lateBorerShareMean < 0.15);
  const allPassed = conservationOk && fullCohort && plannedSchedule && persistencePass && borerAntiCheatPass;

  const isConfirmed = fullCohort && plannedSchedule;
  const tag = !isConfirmed ? (conservationOk && persistencePass && borerAntiCheatPass ? 'EXPLORATORY_PASS' : 'EXPLORATORY_FAIL') : allPassed ? 'PASS' : 'FAIL';
  console.log(
    `Gate G2-0b (Reef Persistence & Anti-Cheat): ${tag} (conservationOk=${conservationOk}, fullCohort=${fullCohort}, plannedSchedule=${plannedSchedule}, persistencePass=${persistencePass}, borerAntiCheatPass=${borerAntiCheatPass})`,
  );

  const gates: Stage2Rung0Gates = { conservationOk, fullCohort, plannedSchedule, persistencePass, borerAntiCheatPass, allPassed };
  if (opts.outDir) {
    const runConfig = { preset, size: opts.size, steps: opts.steps, seeds: opts.seeds, censusEvery: opts.censusEvery, onlyArm: opts.onlyArm ?? null };
    await Deno.writeTextFile(`${opts.outDir}/stage2-rung0-summary.json`, JSON.stringify({ runConfig, gates, results }, null, 2));
  }
  return { results, gates };
}

export async function runStage2Rung1(
  device: GPUDevice,
  opts: {
    size: number;
    steps: number;
    seeds: number;
    censusEvery: number;
    preset?: ReefPreset;
    onlyArm?: string;
    trace: boolean;
    outDir?: string;
  },
): Promise<{ results: readonly ReefSeedResult[]; gates: Stage2Rung1Gates }> {
  const preset = opts.preset ?? 'spec';
  const { baseReef, commonPhage } = resolveReefPreset(preset);
  const guildMeta = { kCalcify: baseReef.kCalcify, kBore: baseReef.kBore };

  const arms: ReefArm[] = [
    { name: 'REEF_PHAGE', reef: baseReef, cfgOverrides: commonPhage, guildMeta },
    {
      name: 'NO_REEF_PHAGE',
      reef: { ...baseReef, kCalcify: [0, 0, 0, 0, 0, 0] },
      cfgOverrides: commonPhage,
      guildMeta,
    },
    {
      name: 'NO_SHELTER_REEF',
      reef: { ...baseReef, reefPhageGateK: 0, reefInfectGateK: 0 },
      cfgOverrides: commonPhage,
      guildMeta,
    },
    {
      name: 'REEF_NO_PHAGE',
      reef: baseReef,
      cfgOverrides: { ...commonPhage, kInfect: 0, mutPhage: 0 },
      guildMeta,
    },
    {
      name: 'NO_BORER_REEF',
      reef: { ...baseReef, kBore: [0, 0, 0, 0, 0, 0] },
      cfgOverrides: commonPhage,
      guildMeta,
    },
  ];
  if (opts.onlyArm && !arms.some((a) => a.name === opts.onlyArm)) {
    throw new Error(`Unknown Stage 2 Rung 1 --arm "${opts.onlyArm}" (expected one of: ${RUNG1_ARMS.join(', ')})`);
  }

  const results = await runArmSuite(device, arms, {
    label: `Stage 2 Rung 1 (3-Guild Reef Ecological Ratchet, preset=${preset})`,
    size: opts.size,
    steps: opts.steps,
    seeds: opts.seeds,
    censusEvery: opts.censusEvery,
    persistLagSteps: 2000,
    onlyArm: opts.onlyArm,
    trace: opts.trace,
    tsvPath: opts.outDir ? `${opts.outDir}/stage2-rung1-census.tsv` : null,
  });

  const byArm = (n: string) => results.filter((r) => r.arm === n);
  const rp = byArm('REEF_PHAGE');
  const nrp = byArm('NO_REEF_PHAGE');
  const nsr = byArm('NO_SHELTER_REEF');
  const rnp = byArm('REEF_NO_PHAGE');
  const nbr = byArm('NO_BORER_REEF');

  const conservationOk = results.length > 0 && results.every((r) => r.residual === '0');
  const fullCohort =
    opts.onlyArm === undefined &&
    opts.seeds >= 4 &&
    rp.length >= 4 &&
    nrp.length >= 4 &&
    nsr.length >= 4 &&
    rnp.length >= 4 &&
    nbr.length >= 4;
  const plannedSchedule = preset === 'spec' && opts.size === 128 && opts.steps === 20000 && opts.censusEvery === 500;
  const isConfirmed = fullCohort && plannedSchedule;

  let g21aRaw = false;
  let g21bRaw = false;

  if (rp.length > 0 && nsr.length > 0 && rnp.length > 0) {
    const minRpReef = Math.min(...rp.map((r) => r.lateReefMassFracMean));
    const maxNsrReef = Math.max(...nsr.map((r) => r.lateReefMassFracMean));
    const maxRnpReef = Math.max(...rnp.map((r) => r.lateReefMassFracMean));
    const minRpBuilder = Math.min(...rp.map((r) => r.lateBuilderShareMean));
    const maxNsrBuilder = Math.max(...nsr.map((r) => r.lateBuilderShareMean));
    const maxRnpBuilder = Math.max(...rnp.map((r) => r.lateBuilderShareMean));
    const builderOk = minRpBuilder > maxNsrBuilder && minRpBuilder > maxRnpBuilder;
    const persOk = rp.every((r) => r.persistenceLagMean !== null && r.persistenceLagMean >= 0.4);
    g21aRaw = conservationOk && minRpReef > maxNsrReef && minRpReef > maxRnpReef && builderOk && persOk;
    const tag = !isConfirmed ? (g21aRaw ? 'EXPLORATORY_PASS' : 'EXPLORATORY_FAIL') : g21aRaw ? 'PASS' : 'FAIL';
    console.log(
      `Gate G2-1a (Phage-Selected Reef Architecture): ${tag} (minRP=${(minRpReef * 100).toFixed(1)}% vs maxNoShlt=${(maxNsrReef * 100).toFixed(1)}%, maxNoPhage=${(maxRnpReef * 100).toFixed(1)}%, builderOk=${builderOk}, persOk=${persOk})`,
    );
  }
  if (rp.length > 0 && nrp.length > 0 && nbr.length > 0) {
    const minRpBorer = Math.min(...rp.map((r) => r.lateBorerShareMean));
    const maxNrpBorer = Math.max(...nrp.map((r) => r.lateBorerShareMean));
    const d1Ok = rp.every((r) => r.lateGuildD1Mean >= 2.0);
    const minRpW = Math.min(...rp.map((r) => r.lateLivingWMean));
    const maxNbrW = Math.max(...nbr.map((r) => r.lateLivingWMean));
    const maxRpReef = Math.max(...rp.map((r) => r.lateReefMassFracMean));
    const minNbrReef = Math.min(...nbr.map((r) => r.lateReefMassFracMean));
    const recycleOk = minRpW > maxNbrW || maxRpReef < minNbrReef;
    g21bRaw = conservationOk && minRpBorer > maxNrpBorer && d1Ok && recycleOk;
    const tag = !isConfirmed ? (g21bRaw ? 'EXPLORATORY_PASS' : 'EXPLORATORY_FAIL') : g21bRaw ? 'PASS' : 'FAIL';
    console.log(
      `Gate G2-1b (3-Guild Ratchet & Recycling): ${tag} (minRP_Bo=${(minRpBorer * 100).toFixed(1)}% vs maxNoReef_Bo=${(maxNrpBorer * 100).toFixed(1)}%, d1Ok=${d1Ok}, recycleOk=${recycleOk})`,
    );
  }

  const gates: Stage2Rung1Gates = {
    conservationOk,
    fullCohort,
    plannedSchedule,
    g21aPass: isConfirmed && g21aRaw,
    g21bPass: isConfirmed && g21bRaw,
    allPassed: conservationOk && isConfirmed && g21aRaw && g21bRaw,
  };
  if (opts.outDir) {
    const runConfig = { preset, size: opts.size, steps: opts.steps, seeds: opts.seeds, censusEvery: opts.censusEvery, onlyArm: opts.onlyArm ?? null };
    await Deno.writeTextFile(`${opts.outDir}/stage2-rung1-summary.json`, JSON.stringify({ runConfig, gates, results }, null, 2));
  }
  return { results, gates };
}

if (import.meta.main) {
  const args = parseArgs(Deno.args);
  const rung = args.rung ?? '0';
  if (rung !== '0' && rung !== '1' && rung !== 'all') {
    throw new Error(`Invalid --rung "${rung}" (expected 0, 1, or all)`);
  }
  const presetRaw = args.preset ?? 'spec';
  if (presetRaw !== 'spec' && presetRaw !== 'strong-shelter') {
    throw new Error(`Invalid --preset "${presetRaw}" (expected spec or strong-shelter)`);
  }
  const preset: ReefPreset = presetRaw;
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
    const out0 = await runStage2Rung0(device, {
      size: size0,
      steps: steps0,
      seeds,
      censusEvery: census0,
      preset,
      onlyArm: rung === '0' ? onlyArm : undefined,
      trace,
      outDir,
    });
    if (!out0.gates.conservationOk) {
      exitCode = 1;
    } else if (rung === 'all' && !out0.gates.allPassed) {
      console.error('STOP GATE: Stage 2 Rung 0 (G2-0b) failed — refusing to proceed into Rung 1.');
      exitCode = 2;
    }
  }
  if ((rung === '1' || rung === 'all') && exitCode === 0) {
    const out1 = await runStage2Rung1(device, {
      size: size1,
      steps: steps1,
      seeds,
      censusEvery: census1,
      preset,
      onlyArm: rung === '1' ? onlyArm : undefined,
      trace,
      outDir,
    });
    if (!out1.gates.conservationOk) exitCode = 1;
  }

  device.destroy();
  if (exitCode !== 0) Deno.exit(exitCode);
}
