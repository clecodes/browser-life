/**
 * Multi-seed Soft Roam 2D Hill-Climb Panel Runner (`score.ts`).
 *
 * Enforces:
 * - Unique explore seeds in `1..6` ONLY (refuses duplicate seeds, `7+`, and unseen confirmation seeds `100+`).
 * - Strict full-SHA-256 cache provenance hashing `(kernel.ts + scorer files + exact resolved config JSON + ablated config JSON + seed)`
 *   under `runs/softroam-climb/cache/<groupHash>/<cacheKey>.json`.
 * - At most 2 low-priority (`nice -n 15`) Deno worker processes concurrently.
 * - Automatically renders `--paint grey` contact sheets for every seed + 600-frame MP4 clips
 *   for the median and best seeds on full panels (or when `--clips` is passed).
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { renderGreyMp4Clip2d } from './draw.ts';
import {
  computeSeedCacheKey2d,
  computeSettingGroupHash2d,
  computeSourceHash2d,
  medianOf,
  type ClimbSetting2d,
  type SeedScoreResult2d,
} from './lib.ts';

function parseArgs(argv: readonly string[]): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) throw new Error(`Unexpected argument: ${a}`);
    const k = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) {
      out[k] = true;
    } else {
      out[k] = next;
      i++;
    }
  }
  return out;
}

function runWorker(cmd: string, cmdArgs: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolvePromise, reject) => {
    const proc = spawn(cmd, cmdArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (d: Uint8Array) => {
      stdout += Buffer.from(d).toString('utf8');
    });
    proc.stderr.on('data', (d: Uint8Array) => {
      stderr += Buffer.from(d).toString('utf8');
    });
    proc.on('close', (code) => resolvePromise({ code: code ?? 1, stdout, stderr }));
    proc.on('error', reject);
  });
}

const args = parseArgs(Deno.args);
const seedsStr = typeof args.seeds === 'string' ? args.seeds : '1,2,3,4,5,6';
const seeds = seedsStr.split(',').map((s) => Number(s.trim()));
const seenSeeds = new Set<number>();
for (const s of seeds) {
  if (!Number.isInteger(s) || s < 1 || s > 6) {
    throw new Error(`Invalid seed ${s}: Soft Roam 2D climb explores ONLY seeds 1..6 (never 7+ or 100+).`);
  }
  if (seenSeeds.has(s)) {
    throw new Error(`Duplicate seed ${s} in --seeds ${seedsStr}: every panel seed must be distinct.`);
  }
  seenSeeds.add(s);
}

const quick = args.quick === true;
const maxParallel = Math.max(1, Math.min(2, Number(args.parallel ?? 2)));
const noCache = args.noCache === true;
const wantClips = args.clips === true || (!quick && seeds.length >= 6 && args.noClips !== true);

let setting: ClimbSetting2d = { name: 'baseline' };
if (typeof args.settingFile === 'string') {
  setting = JSON.parse(readFileSync(args.settingFile, 'utf8')) as ClimbSetting2d;
} else if (typeof args.setting === 'string') {
  setting = JSON.parse(args.setting) as ClimbSetting2d;
}

const sourceHash = computeSourceHash2d();
const groupHash = computeSettingGroupHash2d(sourceHash, setting, quick);
const cacheDir = resolve(`runs/softroam-climb/cache/${groupHash}`);
mkdirSync(cacheDir, { recursive: true });
const settingPath = join(cacheDir, 'setting.json');
writeFileSync(settingPath, `${JSON.stringify(setting, null, 2)}\n`);

const resultsBySeed = new Map<number, SeedScoreResult2d>();
const pathsBySeed = new Map<number, { jsonPath: string; sheetPath: string; earlyPath: string; endPath: string }>();
const queue = [...seeds];

async function workerLoop(): Promise<void> {
  while (queue.length > 0) {
    const seed = queue.shift()!;
    const cacheKey = computeSeedCacheKey2d(sourceHash, setting, seed, quick);
    const jsonPath = join(cacheDir, `${cacheKey}.json`);
    const sheetPath = join(cacheDir, `${cacheKey}-grey-sheet.png`);
    const earlyPath = join(cacheDir, `${cacheKey}-step500-grey.png`);
    const endPath = join(cacheDir, `${cacheKey}-end-grey.png`);
    pathsBySeed.set(seed, { jsonPath, sheetPath, earlyPath, endPath });

    if (!noCache && existsSync(jsonPath) && existsSync(sheetPath)) {
      const cached = JSON.parse(readFileSync(jsonPath, 'utf8')) as SeedScoreResult2d;
      if (cached.sourceHash === sourceHash && cached.cacheKey === cacheKey && cached.seed === seed) {
        resultsBySeed.set(seed, cached);
        continue;
      }
    }

    const jobArgs = [
      '-n',
      '15',
      'deno',
      'run',
      '-A',
      '--no-lock',
      'experiments/softroam/climb/job.ts',
      '--seed',
      String(seed),
      '--settingFile',
      settingPath,
      '--expectHash',
      sourceHash,
      '--out',
      jsonPath,
      '--sheet',
      sheetPath,
      '--earlyPng',
      earlyPath,
      '--endPng',
      endPath,
    ];
    if (quick) jobArgs.push('--quick');

    const res = await runWorker('nice', jobArgs);
    if (res.code !== 0) {
      throw new Error(`job.ts failed on seed ${seed} (code ${res.code}):\n${res.stderr}\n${res.stdout}`);
    }
    const parsed = JSON.parse(readFileSync(jsonPath, 'utf8')) as SeedScoreResult2d;
    if (parsed.sourceHash !== sourceHash || parsed.cacheKey !== cacheKey) {
      throw new Error(`Worker cacheKey mismatch on seed ${seed}: got ${parsed.cacheKey}, expected ${cacheKey}`);
    }
    resultsBySeed.set(seed, parsed);
  }
}

await Promise.all(Array.from({ length: Math.min(maxParallel, seeds.length) }, () => workerLoop()));

const ordered = seeds.map((s) => resultsBySeed.get(s)!);
const scores = ordered.map((r) => r.score);
const medianScore = medianOf(scores);
const totalScore = scores.reduce((a, b) => a + b, 0);
const passingSeeds = ordered.filter((r) => r.score > 0).length;
const chainOrGuildSeeds = ordered.filter((r) => r.sequentialChains > 0 || r.coexistingGuilds?.pass === true).length;

const clipPaths: Record<number, string> = {};
if (wantClips && ordered.length > 0) {
  const rankedByScore = [...ordered].sort(
    (a, b) => b.score - a.score || b.finalMultiCellShare - a.finalMultiCellShare || a.seed - b.seed,
  );
  const bestSeed = rankedByScore[0].seed;
  const medianSeed = rankedByScore[Math.floor(rankedByScore.length / 2)].seed;
  const clipSeeds = [...new Set([bestSeed, medianSeed])];
  for (const s of clipSeeds) {
    const cacheKey = computeSeedCacheKey2d(sourceHash, setting, s, quick);
    const mp4 = join(cacheDir, `${cacheKey}-end-grey.mp4`);
    if (noCache || !existsSync(mp4)) {
      const steps = setting.steps ?? (quick ? 16000 : 40000);
      await renderGreyMp4Clip2d({
        outMp4Path: mp4,
        setting,
        seed: s,
        endStep: steps,
        frames: 600,
        everyStep: 2,
        scale: 4,
      });
    }
    clipPaths[s] = mp4;
  }
}

const summary = {
  timestamp: new Date().toISOString(),
  sourceHash,
  groupHash,
  settingName: setting.name ?? 'baseline',
  quick,
  cacheDir,
  seeds,
  medianScore,
  totalScore: Number(totalScore.toFixed(3)),
  passingSeeds,
  chainOrGuildSeeds,
  clipPaths,
  perSeed: ordered.map((r) => {
    const p = pathsBySeed.get(r.seed)!;
    return {
      seed: r.seed,
      cacheKey: r.cacheKey,
      healthy: r.healthy,
      healthFailure: r.healthFailure,
      score: r.score,
      inventions: r.inventions.length,
      sequentialChains: r.sequentialChains,
      coexistingGuilds: r.coexistingGuilds?.pass ?? false,
      activeBehavior: r.inventions.some((v) => v.behavior.activeBehavior),
      finalCells: r.finalCells,
      finalBodies: r.finalBodies,
      finalMultiCellShare: Number(r.finalMultiCellShare.toFixed(3)),
      finalMeanBodyCells: Number(r.finalMeanBodyCells.toFixed(2)),
      sheet: p.sheetPath,
      earlyPng: p.earlyPath,
      endPng: p.endPath,
      clipMp4: clipPaths[r.seed] ?? null,
      inventionDetails: r.inventions.map((v) => ({
        originId: v.originId,
        cellsAlone: v.cellsAlone,
        diameterD: Number(v.diameterD.toFixed(2)),
        noveltyKind: v.noveltyKind,
        minDistAnc: Number(v.minDistFromAncestors.toFixed(3)),
        invDiff: Number(v.invasion.medianDiff.toFixed(3)),
        invRatio: Number(v.invasion.medianGrowthRatio.toFixed(2)),
        bodyMult: Number(v.invasion.medianBodyMultiplication.toFixed(2)),
        ablationDrop: Number(v.ablationDrop.toFixed(3)),
        dispBodyLengths: Number(v.behavior.dispBodyLengths.toFixed(2)),
        activeGait: v.behavior.activeGait,
        activeCapture: v.behavior.activeCapture,
        chainedFromOriginId: v.chainedFromOriginId,
      })),
    };
  }),
};

const summaryPath = join(cacheDir, 'summary.json');
writeFileSync(summaryPath, `${JSON.stringify(summary, null, 2)}\n`);
if (typeof args.out === 'string') {
  writeFileSync(resolve(args.out), `${JSON.stringify(summary, null, 2)}\n`);
}

console.log(JSON.stringify(summary, null, 2));
