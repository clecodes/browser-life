/**
 * Stage 1 WebGPU Experiment Runner: Multi-Phase Flory-Huggins Organelles (Core-Shell Coacervates).
 *
 * Implements Rung 0 (48x48 biophysics, anti-cheat demixing/dependence, composite fission inheritance)
 * and Rung 1 (128x128 6-arm selective advantage, composite Red Queen & de novo emergence) from
 * `docs/oligomer-organelles-2026-11-21/PLAN.md`.
 *
 * Usage:
 *   deno run -A experiments/oligomer/organelles-gpu-run.ts --rung 0
 *   deno run -A experiments/oligomer/organelles-gpu-run.ts --rung 1 --seeds 4 --steps 20000
 *   deno run -A experiments/oligomer/organelles-gpu-run.ts --rung 0 --trace --out /tmp/org-rung0
 */

import {
  DropletKernelRef,
  KERNEL_MOTIFS,
  NestedFissionTracker,
  defaultDropletKernelConfig,
  defaultOrganelleConfig,
  makeOrganelleChiMatrix,
  observeMotifStats,
  observeOrganelles,
  observeTotalMatter,
  type DropletKernelConfig,
  type OrganelleConfig,
} from '../../apps/lab/src/oligomer/droplets-kernel.ts';
import { DropletGpuSim } from '../../apps/lab/src/oligomer/droplets-gpu.ts';

function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
      out[k] = v;
    }
  }
  return out;
}

function pearson(xs: number[], ys: number[]): number | null {
  const n = xs.length;
  if (n < 2) return null;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) {
    mx += xs[i];
    my += ys[i];
  }
  mx /= n;
  my /= n;
  let num = 0;
  let vx = 0;
  let vy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    num += dx * dy;
    vx += dx * dx;
    vy += dy * dy;
  }
  return vx > 1e-12 && vy > 1e-12 ? num / Math.sqrt(vx * vy) : null;
}

function fmtR(r: number | null): string {
  if (r === null) return '  n/a';
  return `${r >= 0 ? '+' : ''}${r.toFixed(2)}`;
}

export function flatChiOrganelleConfig(overrides: Partial<OrganelleConfig> = {}): OrganelleConfig {
  const coreCount = overrides.coreCount ?? 3;
  return defaultOrganelleConfig({
    coreCount,
    bulkB: [0.3, 0.3, 0.3, 0.3, 0.3, 0.3],
    kappa: [0.06, 0.06, 0.06, 0.06, 0.06, 0.06],
    chiMatrix: makeOrganelleChiMatrix(1.5, 1.5, 1.5, coreCount),
    ...overrides,
  });
}

type Rung0SeedMode = 'core+shell' | 'shell-only' | 'core-only';

interface Rung0Arm {
  readonly name: string;
  readonly seedMode: Rung0SeedMode;
  readonly organelle: OrganelleConfig;
}

interface Rung0SeedResult {
  readonly arm: string;
  readonly seed: number;
  readonly finalStep: number;
  readonly coreCountTotal: number;
  readonly nestedCount: number;
  readonly nestedFraction: number;
  readonly maxNestedCount: number;
  readonly meanWrap: number;
  readonly meanCorePurity: number;
  readonly mixedArtifactPeak: number;
  readonly mixedArtifactFinal: number;
  readonly freeShellCount: number;
  readonly coreMassFinal: number;
  readonly shellMassFinal: number;
  readonly totalFissions: number;
  readonly wrappedParentFissions: number;
  readonly resolvedWrappedFissions: number;
  readonly succeededWrappedFissions: number;
  readonly refusedWrappedFissions: number;
  readonly dissolvedWrappedFissions: number;
  readonly unwrappedWrappedFissions: number;
  readonly pendingWrappedFissions: number;
  readonly fissionFidelity: number;
  readonly residual: string;
  readonly ms: number;
}

type Rung1SeedMode = 'mixed' | 'core-only' | 'shell-only';

interface Rung1Arm {
  readonly name: string;
  readonly seedMode: Rung1SeedMode;
  readonly cfgOverrides: Partial<DropletKernelConfig>;
}

interface Rung1SeedResult {
  readonly arm: string;
  readonly seed: number;
  readonly finalStep: number;
  readonly lateCoreMassMean: number;
  readonly lateShellMassMean: number;
  readonly lateCoreCountMean: number;
  readonly lateNestedCountMean: number;
  readonly lateNestedFractionMean: number;
  readonly lateMeanWrap: number;
  readonly lateMeanCorePurity: number;
  readonly lateMixedArtifactMean: number;
  readonly lateFreeShellMean: number;
  readonly latePairEntropyMean: number;
  readonly finalNestedFraction: number;
  readonly finalCoreMass: number;
  readonly finalShellMass: number;
  readonly lagR: number | null;
  readonly lagNull: number | null;
  readonly residual: string;
  readonly ms: number;
  readonly sps: number;
}

function seedRung0(ref: DropletKernelRef, mode: Rung0SeedMode): void {
  const cx = Math.floor(ref.cfg.width / 2);
  const cy = Math.floor(ref.cfg.height / 2);
  if (mode === 'core+shell') {
    ref.seedDroplet(cx, cy, 3, 0, 0.85);
    ref.seedDroplet(cx + 5, cy, 2, 3, 0.75);
  } else if (mode === 'shell-only') {
    ref.seedDroplet(cx, cy, 3, 3, 0.85);
  } else {
    ref.seedDroplet(cx, cy, 3, 0, 0.85);
  }
}

function seedRung1(ref: DropletKernelRef, size: number, mode: Rung1SeedMode): void {
  const gridN = Math.max(3, Math.floor(size / 22));
  let idx = 0;
  for (let gy = 0; gy < gridN; gy++) {
    for (let gx = 0; gx < gridN; gx++) {
      const cx = Math.floor(((gx + 0.5) / gridN) * size);
      const cy = Math.floor(((gy + 0.5) / gridN) * size);
      if (mode === 'mixed') {
        const coreM = idx % 3;
        const shellM = 3 + (Math.floor(idx / 3) % 3);
        ref.seedDroplet(cx, cy, 3, coreM, 0.85);
        ref.seedDroplet((cx + 5) % size, cy, 2, shellM, 0.75);
      } else if (mode === 'core-only') {
        ref.seedDroplet(cx, cy, 3, 0, 0.85);
      } else {
        const shellM = 3 + (idx % 3);
        ref.seedDroplet(cx, cy, 3, shellM, 0.85);
      }
      idx++;
    }
  }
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

export interface Rung0Gates {
  readonly conservationOk: boolean;
  readonly fullCohort: boolean;
  readonly g0bPass: boolean;
  readonly g0cPass: boolean;
  readonly allPassed: boolean;
}

export interface Rung0Output {
  readonly results: readonly Rung0SeedResult[];
  readonly gates: Rung0Gates;
}

const RUNG0_ARM_NAMES = ['ORGANELLE', 'FLAT_CHI', 'SHELL_ONLY_CONTROL', 'CORE_ONLY_REF'] as const;
const RUNG1_ARM_NAMES = [
  'ORGANELLE_PHAGE',
  'FLAT_CHI_PHAGE',
  'NO_GATE_PHAGE',
  'ORGANELLE_NO_PHAGE',
  'CORE_ONLY_PHAGE',
  'SHELL_ONLY_CONTROL',
] as const;

async function runRung0(
  device: GPUDevice,
  opts: { size: number; steps: number; seeds: number; censusEvery: number; onlyArm?: string; trace: boolean; outDir?: string },
): Promise<Rung0Output> {
  const arms: Rung0Arm[] = [
    { name: 'ORGANELLE', seedMode: 'core+shell', organelle: defaultOrganelleConfig() },
    { name: 'FLAT_CHI', seedMode: 'core+shell', organelle: flatChiOrganelleConfig() },
    { name: 'SHELL_ONLY_CONTROL', seedMode: 'shell-only', organelle: defaultOrganelleConfig() },
    { name: 'CORE_ONLY_REF', seedMode: 'core-only', organelle: defaultOrganelleConfig() },
  ];
  if (opts.onlyArm && !arms.some((a) => a.name === opts.onlyArm)) {
    throw new Error(`Unknown Rung 0 --arm "${opts.onlyArm}" (expected one of: ${RUNG0_ARM_NAMES.join(', ')})`);
  }

  console.log(
    `=== Stage 1 Rung 0 (Biophysics & Inherited Nesting) | size=${opts.size}x${opts.size} | steps=${opts.steps} | seeds=${opts.seeds} | census=${opts.censusEvery} ===`,
  );

  const tsv = await openTsvWriter(
    opts.outDir ? `${opts.outDir}/rung0-census.tsv` : null,
    'arm\tseed\tstep\tcoreCount\tnestedCount\tnestedFrac\tmeanWrap\tmeanPurity\tmixedArt\tfreeShell\tcoreMass\tshellMass\tres',
  );

  const results: Rung0SeedResult[] = [];
  for (const arm of arms) {
    if (opts.onlyArm && arm.name !== opts.onlyArm) continue;
    for (let seed = 1; seed <= opts.seeds; seed++) {
      const t0 = performance.now();
      const cfg = defaultDropletKernelConfig({
        width: opts.size,
        height: opts.size,
        seed,
        kInfect: 0,
        mutMotif: 0,
        mutPhage: 0,
        organelle: arm.organelle,
      });
      const ref = new DropletKernelRef(cfg);
      seedRung0(ref, arm.seedMode);

      const gpu = new DropletGpuSim(device, cfg);
      gpu.uploadFromRef(ref);

      const tracker = new NestedFissionTracker(opts.size, opts.size, arm.organelle.coreCount, 500);
      let snap = await gpu.readback();
      let obs = tracker.observe(snap.step, snap.W);
      let maxNestedCount = obs.nestedCount;
      let mixedArtifactPeak = obs.mixedArtifactCount;
      let worstRes = observeTotalMatter(snap.A, snap.F, snap.W, snap.P) - ref.initTotalMatter;

      for (let done = 0; done < opts.steps; ) {
        const dt = Math.min(opts.censusEvery, opts.steps - done);
        gpu.step(dt);
        done += dt;
        snap = await gpu.readback();
        obs = tracker.observe(snap.step, snap.W);
        if (obs.nestedCount > maxNestedCount) maxNestedCount = obs.nestedCount;
        if (obs.mixedArtifactCount > mixedArtifactPeak) mixedArtifactPeak = obs.mixedArtifactCount;
        const res = observeTotalMatter(snap.A, snap.F, snap.W, snap.P) - ref.initTotalMatter;
        if (res !== 0n) worstRes = res;

        await writeLine(
          tsv,
          `${arm.name}\t${seed}\t${snap.step}\t${obs.coreCountTotal}\t${obs.nestedCount}\t${obs.nestedFraction.toFixed(4)}\t${obs.meanWrap.toFixed(4)}\t${obs.meanCorePurity.toFixed(4)}\t${obs.mixedArtifactCount}\t${obs.freeShellCount}\t${obs.coreMassTotal}\t${obs.shellMassTotal}\t${res}`,
        );

        if (opts.trace && done % 500 === 0) {
          console.log(
            `  [${arm.name} s${seed}] t=${String(done).padStart(4)} core=${obs.coreCountTotal} nest=${obs.nestedCount} (${(obs.nestedFraction * 100).toFixed(0)}%) wrap=${obs.meanWrap.toFixed(2)} pur=${obs.meanCorePurity.toFixed(2)} mix=${obs.mixedArtifactCount} freeH=${obs.freeShellCount} mC=${obs.coreMassTotal} mH=${obs.shellMassTotal}`,
          );
        }
      }

      gpu.destroy();
      const fiss = tracker.summary();
      const ms = Math.round(performance.now() - t0);
      const row: Rung0SeedResult = {
        arm: arm.name,
        seed,
        finalStep: snap.step,
        coreCountTotal: obs.coreCountTotal,
        nestedCount: obs.nestedCount,
        nestedFraction: obs.nestedFraction,
        maxNestedCount,
        meanWrap: obs.meanWrap,
        meanCorePurity: obs.meanCorePurity,
        mixedArtifactPeak,
        mixedArtifactFinal: obs.mixedArtifactCount,
        freeShellCount: obs.freeShellCount,
        coreMassFinal: obs.coreMassTotal,
        shellMassFinal: obs.shellMassTotal,
        totalFissions: fiss.totalFissions,
        wrappedParentFissions: fiss.wrappedParentFissions,
        resolvedWrappedFissions: fiss.resolvedWrappedFissions,
        succeededWrappedFissions: fiss.succeededWrappedFissions,
        refusedWrappedFissions: fiss.refusedWrappedFissions,
        dissolvedWrappedFissions: fiss.dissolvedWrappedFissions,
        unwrappedWrappedFissions: fiss.unwrappedWrappedFissions,
        pendingWrappedFissions: fiss.pendingWrappedFissions,
        fissionFidelity: fiss.fidelity,
        residual: worstRes.toString(),
        ms,
      };
      results.push(row);

      console.log(
        `${arm.name.padEnd(18)} s${seed} | core=${String(row.coreCountTotal).padStart(2)} nest=${String(row.nestedCount).padStart(2)} (${(row.nestedFraction * 100).toFixed(0).padStart(3)}%) ` +
          `| wrap=${row.meanWrap.toFixed(2)} pur=${row.meanCorePurity.toFixed(2)} mixPk=${row.mixedArtifactPeak} freeH=${row.freeShellCount} ` +
          `| fiss=${row.succeededWrappedFissions}/${row.resolvedWrappedFissions} (fid=${row.fissionFidelity.toFixed(2)}, pend=${row.pendingWrappedFissions}) ` +
          `| mC=${row.coreMassFinal} mH=${row.shellMassFinal} res=${row.residual} | ${row.ms}ms`,
      );
    }
  }

  tsv?.close();

  // Gate G0b & G0c checks (require zero residual and full 4-seed confirmation cohort)
  const orgRows = results.filter((r) => r.arm === 'ORGANELLE');
  const flatRows = results.filter((r) => r.arm === 'FLAT_CHI');
  const shellRows = results.filter((r) => r.arm === 'SHELL_ONLY_CONTROL');
  const coreRows = results.filter((r) => r.arm === 'CORE_ONLY_REF');

  const conservationOk = results.length > 0 && results.every((r) => r.residual === '0');
  const fullCohort =
    opts.onlyArm === undefined &&
    opts.seeds >= 4 &&
    orgRows.length >= 4 &&
    flatRows.length >= 4 &&
    shellRows.length >= 4 &&
    coreRows.length >= 4;

  let g0bPass = false;
  let g0cPass = false;

  if (orgRows.length > 0 && shellRows.length > 0 && coreRows.length > 0) {
    const coreMassMean = coreRows.reduce((s, r) => s + r.coreMassFinal, 0) / coreRows.length;
    const shellPass = shellRows.every((r) => r.freeShellCount === 0 || r.shellMassFinal < 0.1 * coreMassMean);
    const demixPass = orgRows.every((r) => r.coreCountTotal > 0 && r.mixedArtifactFinal === 0 && r.meanCorePurity >= 0.75);
    g0bPass = conservationOk && fullCohort && shellPass && demixPass;
    const tag = !fullCohort ? (conservationOk && shellPass && demixPass ? 'EXPLORATORY_PASS' : 'EXPLORATORY_FAIL') : g0bPass ? 'PASS' : 'FAIL';
    console.log(
      `Gate G0b (Anti-Cheat Demixing & Shell Dependence): ${tag} (conservationOk=${conservationOk}, fullCohort=${fullCohort}, shellPass=${shellPass}, demixPass=${demixPass})`,
    );
  }
  if (orgRows.length > 0 && flatRows.length > 0) {
    const orgWrapPass = orgRows.every(
      (r) => r.nestedCount >= 4 && r.nestedFraction >= 0.75 && r.resolvedWrappedFissions > 0 && r.fissionFidelity >= 0.6,
    );
    const flatPass = flatRows.every((r) => r.nestedFraction <= 0.1);
    g0cPass = conservationOk && fullCohort && orgWrapPass && flatPass;
    const tag = !fullCohort ? (conservationOk && orgWrapPass && flatPass ? 'EXPLORATORY_PASS' : 'EXPLORATORY_FAIL') : g0cPass ? 'PASS' : 'FAIL';
    console.log(
      `Gate G0c (Composite Wrapping & Inherited Division): ${tag} (conservationOk=${conservationOk}, fullCohort=${fullCohort}, orgPass=${orgWrapPass}, flatPass=${flatPass})`,
    );
  }

  const gates: Rung0Gates = {
    conservationOk,
    fullCohort,
    g0bPass,
    g0cPass,
    allPassed: conservationOk && fullCohort && g0bPass && g0cPass,
  };

  if (opts.outDir) {
    await Deno.writeTextFile(`${opts.outDir}/rung0-summary.json`, JSON.stringify({ gates, results }, null, 2));
  }
  return { results, gates };
}

export interface Rung1Gates {
  readonly conservationOk: boolean;
  readonly fullCohort: boolean;
  readonly g1aPass: boolean;
  readonly g1bPass: boolean;
  readonly allPassed: boolean;
}

export interface Rung1Output {
  readonly results: readonly Rung1SeedResult[];
  readonly gates: Rung1Gates;
}

async function runRung1(
  device: GPUDevice,
  opts: {
    size: number;
    steps: number;
    seeds: number;
    censusEvery: number;
    onlyArm?: string;
    trace: boolean;
    outDir?: string;
  },
): Promise<Rung1Output> {
  const commonPhage = {
    kInfect: 0.34,
    kDecayP: 0.02,
    diffP: 0.22,
    mutMotif: 0.00002,
    mutPhage: 0.00001,
    neutralPhage: false,
  };

  const arms: Rung1Arm[] = [
    {
      name: 'ORGANELLE_PHAGE',
      seedMode: 'mixed',
      cfgOverrides: { ...commonPhage, organelle: defaultOrganelleConfig({ phageGateK: 128 }) },
    },
    {
      name: 'FLAT_CHI_PHAGE',
      seedMode: 'mixed',
      cfgOverrides: { ...commonPhage, organelle: flatChiOrganelleConfig({ phageGateK: 128 }) },
    },
    {
      name: 'NO_GATE_PHAGE',
      seedMode: 'mixed',
      cfgOverrides: { ...commonPhage, organelle: defaultOrganelleConfig({ phageGateK: 0 }) },
    },
    {
      name: 'ORGANELLE_NO_PHAGE',
      seedMode: 'mixed',
      cfgOverrides: {
        ...commonPhage,
        kInfect: 0,
        mutPhage: 0,
        organelle: defaultOrganelleConfig({ phageGateK: 128 }),
      },
    },
    {
      name: 'CORE_ONLY_PHAGE',
      seedMode: 'core-only',
      cfgOverrides: { ...commonPhage, organelle: defaultOrganelleConfig({ phageGateK: 128 }) },
    },
    {
      name: 'SHELL_ONLY_CONTROL',
      seedMode: 'shell-only',
      cfgOverrides: {
        ...commonPhage,
        kInfect: 0,
        mutPhage: 0,
        mutMotif: 0,
        organelle: defaultOrganelleConfig({ phageGateK: 128 }),
      },
    },
  ];
  if (opts.onlyArm && !arms.some((a) => a.name === opts.onlyArm)) {
    throw new Error(`Unknown Rung 1 --arm "${opts.onlyArm}" (expected one of: ${RUNG1_ARM_NAMES.join(', ')})`);
  }

  console.log(
    `=== Stage 1 Rung 1 (Selective Advantage & De Novo Emergence) | size=${opts.size}x${opts.size} | steps=${opts.steps} | seeds=${opts.seeds} | census=${opts.censusEvery} ===`,
  );

  const tsv = await openTsvWriter(
    opts.outDir ? `${opts.outDir}/rung1-census.tsv` : null,
    'arm\tseed\tstep\tcoreCount\tnestedCount\tnestedFrac\tmeanWrap\tmeanPurity\tmixedArt\tfreeShell\tpairD1\tcoreMass\tshellMass\tres',
  );

  const results: Rung1SeedResult[] = [];
  const lateFrom = Math.floor(opts.steps * 0.4);

  for (const arm of arms) {
    if (opts.onlyArm && arm.name !== opts.onlyArm) continue;
    for (let seed = 1; seed <= opts.seeds; seed++) {
      const t0 = performance.now();
      const cfg = defaultDropletKernelConfig({
        width: opts.size,
        height: opts.size,
        seed,
        ...arm.cfgOverrides,
      });
      const coreCount = cfg.organelle?.coreCount ?? 3;
      const ref = new DropletKernelRef(cfg);
      seedRung1(ref, opts.size, arm.seedMode);

      const gpu = new DropletGpuSim(device, cfg);
      gpu.uploadFromRef(ref);

      let lateN = 0;
      let coreMassSum = 0;
      let shellMassSum = 0;
      let coreCountSum = 0;
      let nestedCountSum = 0;
      let nestedFracSum = 0;
      let wrapSum = 0;
      let puritySum = 0;
      let mixedSum = 0;
      let freeShellSum = 0;
      let pairD1Sum = 0;
      const motifHist: number[][] = [];
      const phageHist: number[][] = [];

      let snap = await gpu.readback();
      let obs = observeOrganelles(snap.W, opts.size, opts.size, coreCount);
      let worstRes = observeTotalMatter(snap.A, snap.F, snap.W, snap.P) - ref.initTotalMatter;

      for (let done = 0; done < opts.steps; ) {
        const dt = Math.min(opts.censusEvery, opts.steps - done);
        gpu.step(dt);
        done += dt;
        snap = await gpu.readback();
        obs = observeOrganelles(snap.W, opts.size, opts.size, coreCount);
        const st = observeMotifStats(snap.W, snap.P);
        const res = observeTotalMatter(snap.A, snap.F, snap.W, snap.P) - ref.initTotalMatter;
        if (res !== 0n) worstRes = res;

        await writeLine(
          tsv,
          `${arm.name}\t${seed}\t${done}\t${obs.coreCountTotal}\t${obs.nestedCount}\t${obs.nestedFraction.toFixed(4)}\t${obs.meanWrap.toFixed(4)}\t${obs.meanCorePurity.toFixed(4)}\t${obs.mixedArtifactCount}\t${obs.freeShellCount}\t${obs.compositePairEntropy.toFixed(4)}\t${obs.coreMassTotal}\t${obs.shellMassTotal}\t${res}`,
        );

        if (opts.trace && done % 2000 === 0) {
          console.log(
            `  [${arm.name} s${seed}] t=${String(done).padStart(5)} core=${String(obs.coreCountTotal).padStart(3)} nest=${String(obs.nestedCount).padStart(3)} (${(obs.nestedFraction * 100).toFixed(0)}%) pairD1=${obs.compositePairEntropy.toFixed(2)} mC=${obs.coreMassTotal} mH=${obs.shellMassTotal}`,
          );
        }

        if (done >= lateFrom) {
          lateN++;
          coreMassSum += obs.coreMassTotal;
          shellMassSum += obs.shellMassTotal;
          coreCountSum += obs.coreCountTotal;
          nestedCountSum += obs.nestedCount;
          nestedFracSum += obs.nestedFraction;
          wrapSum += obs.meanWrap;
          puritySum += obs.meanCorePurity;
          mixedSum += obs.mixedArtifactCount;
          freeShellSum += obs.freeShellCount;
          pairD1Sum += obs.compositePairEntropy;
          const pSum = st.phageTotals.reduce((a, b) => a + b, 0);
          const pShares = st.phageTotals.map((v) => (pSum > 0 ? v / pSum : 0));
          motifHist.push(st.shares);
          phageHist.push(pShares);
        }
      }

      gpu.destroy();

      const lagCorrTimeShift = (tShift: number): number | null => {
        const xs: number[] = [];
        const ys: number[] = [];
        const T = motifHist.length;
        if (T < 3) return null;
        const pairs = tShift === 1 ? T - 1 : T;
        for (let m = 0; m < KERNEL_MOTIFS; m++) {
          let mx = 0;
          let my = 0;
          for (let k = 0; k < pairs; k++) {
            mx += motifHist[k][m];
            my += phageHist[(k + tShift) % T][m];
          }
          mx /= pairs;
          my /= pairs;
          for (let k = 0; k < pairs; k++) {
            xs.push(motifHist[k][m] - mx);
            ys.push(phageHist[(k + tShift) % T][m] - my);
          }
        }
        return pearson(xs, ys);
      };

      const lagR = lagCorrTimeShift(1);
      const lagNull = motifHist.length >= 6 ? lagCorrTimeShift(Math.floor(motifHist.length / 2)) : null;
      const ms = Math.round(performance.now() - t0);
      const sps = Math.round((opts.steps / Math.max(1, ms)) * 1000);
      const denom = Math.max(1, lateN);

      const row: Rung1SeedResult = {
        arm: arm.name,
        seed,
        finalStep: snap.step,
        lateCoreMassMean: coreMassSum / denom,
        lateShellMassMean: shellMassSum / denom,
        lateCoreCountMean: coreCountSum / denom,
        lateNestedCountMean: nestedCountSum / denom,
        lateNestedFractionMean: nestedFracSum / denom,
        lateMeanWrap: wrapSum / denom,
        lateMeanCorePurity: puritySum / denom,
        lateMixedArtifactMean: mixedSum / denom,
        lateFreeShellMean: freeShellSum / denom,
        latePairEntropyMean: pairD1Sum / denom,
        finalNestedFraction: obs.nestedFraction,
        finalCoreMass: obs.coreMassTotal,
        finalShellMass: obs.shellMassTotal,
        lagR,
        lagNull,
        residual: worstRes.toString(),
        ms,
        sps,
      };
      results.push(row);

      console.log(
        `${arm.name.padEnd(19)} s${seed} | mC=${Math.round(row.lateCoreMassMean).toString().padStart(7)} mH=${Math.round(row.lateShellMassMean).toString().padStart(7)} ` +
          `| core=${row.lateCoreCountMean.toFixed(1).padStart(5)} nest=${(row.lateNestedFractionMean * 100).toFixed(0).padStart(3)}% ` +
          `| wrap=${row.lateMeanWrap.toFixed(2)} pur=${row.lateMeanCorePurity.toFixed(2)} mix=${row.lateMixedArtifactMean.toFixed(1)} ` +
          `| pairD1=${row.latePairEntropyMean.toFixed(2)} lagR=${fmtR(row.lagR)} (null ${fmtR(row.lagNull)}) res=${row.residual} | ${row.ms}ms (${row.sps} step/s)`,
      );
    }
  }

  tsv?.close();

  const byArm = (name: string) => results.filter((r) => r.arm === name);
  const orgP = byArm('ORGANELLE_PHAGE');
  const flatP = byArm('FLAT_CHI_PHAGE');
  const noGateP = byArm('NO_GATE_PHAGE');
  const coreOnlyP = byArm('CORE_ONLY_PHAGE');

  const conservationOk = results.length > 0 && results.every((r) => r.residual === '0');
  const fullCohort =
    opts.onlyArm === undefined &&
    opts.seeds >= 4 &&
    orgP.length >= 4 &&
    flatP.length >= 4 &&
    noGateP.length >= 4 &&
    coreOnlyP.length >= 4;

  let g1aPass = false;
  let g1bPass = false;

  if (orgP.length > 0 && flatP.length > 0 && noGateP.length > 0) {
    const minOrgMass = Math.min(...orgP.map((r) => r.lateCoreMassMean));
    const maxFlatMass = Math.max(...flatP.map((r) => r.lateCoreMassMean));
    const maxNoGateMass = Math.max(...noGateP.map((r) => r.lateCoreMassMean));
    const minOrgCount = Math.min(...orgP.map((r) => r.lateCoreCountMean));
    const maxFlatCount = Math.max(...flatP.map((r) => r.lateCoreCountMean));
    const maxNoGateCount = Math.max(...noGateP.map((r) => r.lateCoreCountMean));
    const massSep = minOrgMass > maxFlatMass && minOrgMass > maxNoGateMass;
    const countSep = minOrgCount > maxFlatCount && minOrgCount > maxNoGateCount;
    const nestOk = orgP.every((r) => r.lateNestedFractionMean >= 0.5 && r.residual === '0');
    const rawOk = conservationOk && (massSep || countSep) && nestOk;
    g1aPass = fullCohort && rawOk;
    const tag = !fullCohort ? (rawOk ? 'EXPLORATORY_PASS' : 'EXPLORATORY_FAIL') : g1aPass ? 'PASS' : 'FAIL';
    console.log(
      `Gate G1a (Topology-Dependent Fitness Gain): ${tag} ` +
        `(conservationOk=${conservationOk}, fullCohort=${fullCohort}, massSep=${massSep}, countSep=${countSep}, nestOk=${nestOk})`,
    );
  }
  if (orgP.length > 0 && coreOnlyP.length > 0) {
    const rqPass = orgP.every((r) => r.latePairEntropyMean > 3.0 && r.lagR !== null && r.lagR > 0);
    const deNovoHits = coreOnlyP.filter((r) => r.lateNestedFractionMean >= 0.3 || r.finalNestedFraction >= 0.3).length;
    const deNovoPass = deNovoHits >= Math.ceil(coreOnlyP.length * 0.75);
    const rawOk = conservationOk && rqPass && deNovoPass;
    g1bPass = fullCohort && rawOk;
    const tag = !fullCohort ? (rawOk ? 'EXPLORATORY_PASS' : 'EXPLORATORY_FAIL') : g1bPass ? 'PASS' : 'FAIL';
    console.log(
      `Gate G1b (Composite Red Queen & De Novo Emergence): ${tag} ` +
        `(conservationOk=${conservationOk}, fullCohort=${fullCohort}, rqPass=${rqPass}, deNovoHits=${deNovoHits}/${coreOnlyP.length})`,
    );
  }

  const gates: Rung1Gates = {
    conservationOk,
    fullCohort,
    g1aPass,
    g1bPass,
    allPassed: conservationOk && fullCohort && g1aPass && g1bPass,
  };

  if (opts.outDir) {
    await Deno.writeTextFile(`${opts.outDir}/rung1-summary.json`, JSON.stringify({ gates, results }, null, 2));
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
  const outDir = args.out;
  const seeds = parsePositiveInt(args.seeds, 4, 'seeds');
  const size0 = parsePositiveInt(args.size, 48, 'size');
  const steps0 = parsePositiveInt(args.steps, 4000, 'steps');
  const census0 = parsePositiveInt(args.census, 50, 'census');
  const size1 = parsePositiveInt(args.size, 128, 'size');
  const steps1 = parsePositiveInt(args.steps, 20000, 'steps');
  const census1 = parsePositiveInt(args.census, 500, 'census');

  if (onlyArm) {
    if (rung === 'all') {
      throw new Error('Cannot combine --arm with --rung all (use --rung 0 or --rung 1 with --arm)');
    }
    const valid =
      rung === '0'
        ? (RUNG0_ARM_NAMES as readonly string[])
        : (RUNG1_ARM_NAMES as readonly string[]);
    if (!valid.includes(onlyArm)) {
      throw new Error(`Unknown --arm "${onlyArm}" for --rung ${rung} (expected one of: ${valid.join(', ')})`);
    }
  }

  if (outDir) {
    await Deno.mkdir(outDir, { recursive: true });
  }

  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter available');
  const device = await adapter.requestDevice();
  device.addEventListener?.('uncapturederror', (e) => {
    console.error('WebGPU error:', (e as GPUUncapturedErrorEvent).error.message);
  });

  let exitCode = 0;

  if (rung === '0' || rung === 'all') {
    const out0 = await runRung0(device, {
      size: size0,
      steps: steps0,
      seeds,
      censusEvery: census0,
      onlyArm: rung === '0' ? onlyArm : undefined,
      trace,
      outDir,
    });
    if (!out0.gates.conservationOk) {
      console.error('STOP: Rung 0 matter conservation failed.');
      exitCode = 1;
    } else if (rung === 'all' && !out0.gates.allPassed) {
      console.error('STOP GATE: Rung 0 (G0b/G0c) failed — refusing to proceed into Rung 1 per PLAN.md §6.');
      exitCode = 2;
    }
  }
  if ((rung === '1' || rung === 'all') && exitCode === 0) {
    const out1 = await runRung1(device, {
      size: size1,
      steps: steps1,
      seeds,
      censusEvery: census1,
      onlyArm: rung === '1' ? onlyArm : undefined,
      trace,
      outDir,
    });
    if (!out1.gates.conservationOk) {
      console.error('STOP: Rung 1 matter conservation failed.');
      exitCode = 1;
    }
  }

  device.destroy();
  if (exitCode !== 0) Deno.exit(exitCode);
}
