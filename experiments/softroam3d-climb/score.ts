/**
 * Orchestrator & Cache Manager for the Soft Roam 3D Rung-4 Hill-Climb.
 *
 * Usage:
 *   deno run -A --no-lock experiments/softroam3d-climb/score.ts \
 *     --in setting.json --seeds 1,2,3,4,5,6 \
 *     [--remote work-mac:bl-climb-3d] [--quick 1] [--cpu 1] \
 *     [--frames runs/softroam3d-climb/iter0] [--out runs/softroam3d-climb/iter0.json]
 *
 * Caches each `(sourceHash, settingHash, seed)` result under `runs/softroam3d-climb/cache/<sourceHash>/`
 * and refuses any remote response or frame bundle whose echoed `(sourceHash, settingHash, seed)` disagrees.
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildClimbConfig,
  canonicalSettingJson,
  type ClimbSetting,
  computeSettingHash,
  computeSourceHash,
  median,
  type SeedClimbResult3d,
} from './lib.ts';

const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const SYNC_SCRIPT = fileURLToPath(new URL('./sync.sh', import.meta.url));

function parseArgs(argv: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 2) {
    const k = argv[i];
    const v = argv[i + 1];
    if (!k?.startsWith('--') || v === undefined) throw new Error(`score.ts: bad argument near ${String(k)}`);
    out[k.slice(2)] = v;
  }
  return out;
}

function parseRemoteSpec(remoteSpec: string): { host: string; dir: string } {
  const idx = remoteSpec.indexOf(':');
  if (idx <= 0 || idx === remoteSpec.length - 1) {
    throw new Error(`invalid --remote ${remoteSpec} (expected host:dir)`);
  }
  const host = remoteSpec.slice(0, idx);
  const dir = remoteSpec.slice(idx + 1);
  if (!/^[A-Za-z0-9._@-]+$/.test(host) || host.startsWith('-')) {
    throw new Error(`unsafe remote host '${host}'`);
  }
  if (!/^[A-Za-z0-9._/-]+$/.test(dir) || dir.startsWith('-') || dir.includes('..')) {
    throw new Error(`unsafe remote dir '${dir}' (spaces, leading '-', and '..' are forbidden for openrsync safety)`);
  }
  return { host, dir };
}

function cachePathFor(sourceHash: string, settingHash: string, seed: number): string {
  const key = createHash('sha256')
    .update(`${sourceHash}\0${settingHash}\0seed=${seed}`)
    .digest('hex')
    .slice(0, 24);
  return join(REPO_ROOT, 'runs', 'softroam3d-climb', 'cache', sourceHash, `${seed}-${key}.json`);
}

function framesMatchProvenance(
  framesDir: string,
  expected: { sourceHash: string; settingHash: string; seed: number; quick: boolean; cpu: boolean },
): boolean {
  const stripPath = join(framesDir, 'strip-grey.png');
  const metaPath = join(framesDir, 'meta.json');
  if (!existsSync(stripPath) || !existsSync(metaPath)) return false;
  try {
    const meta = JSON.parse(readFileSync(metaPath, 'utf8')) as Record<string, unknown>;
    return (
      meta.sourceHash === expected.sourceHash &&
      meta.settingHash === expected.settingHash &&
      meta.seed === expected.seed &&
      meta.quick === expected.quick &&
      meta.cpu === expected.cpu
    );
  } catch {
    return false;
  }
}

function runSync(remoteSpec: string, sourceHash: string): void {
  const { host, dir } = parseRemoteSpec(remoteSpec);
  const res = spawnSync('bash', [SYNC_SCRIPT, host, dir, sourceHash], { cwd: REPO_ROOT, encoding: 'utf8' });
  if (res.status !== 0) {
    throw new Error(`sync.sh failed (${res.status}): ${res.stderr || res.stdout}`);
  }
}

function shQuote(s: string): string {
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

function runSingleJob(opts: {
  settingCanon: string;
  settingHash: string;
  seed: number;
  sourceHash: string;
  quick: boolean;
  cpu: boolean;
  remote?: string;
  framesDir?: string;
}): SeedClimbResult3d {
  const jobArgs = [
    'run', '-A', '--no-lock', 'experiments/softroam3d-climb/job.ts',
    '--setting', opts.settingCanon,
    '--seed', String(opts.seed),
    '--expect-source', opts.sourceHash,
    '--expect-setting', opts.settingHash,
    '--quick', opts.quick ? '1' : '0',
    '--cpu', opts.cpu ? '1' : '0',
  ];

  let stdout = '';
  if (opts.remote) {
    const { host, dir } = parseRemoteSpec(opts.remote);
    const snapDir = `${dir}/.snapshots/${opts.sourceHash}`;
    const frameTag = `${opts.sourceHash}-${opts.settingHash}-s${opts.seed}-p${process.pid}`;
    const remoteFrames = opts.framesDir ? `../../runs/softroam3d-climb/remote-frames/${frameTag}` : undefined;
    const remoteFramesPull = opts.framesDir ? `${dir}/runs/softroam3d-climb/remote-frames/${frameTag}` : undefined;
    const remoteCmdParts = [
      `cd ${shQuote(snapDir)}`,
      ...(remoteFrames ? ['&&', 'rm', '-rf', shQuote(remoteFrames)] : []),
      '&&',
      'nice', '-n', '15', '/opt/homebrew/bin/deno',
      ...jobArgs.map(shQuote),
      ...(remoteFrames ? [shQuote('--frames-dir'), shQuote(remoteFrames)] : []),
    ];
    const res = spawnSync(
      'ssh',
      ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8', host, remoteCmdParts.join(' ')],
      { cwd: REPO_ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
    );
    if (res.status !== 0) {
      throw new Error(`remote job seed ${opts.seed} on ${opts.remote} failed (${res.status}):\n${res.stderr}\n${res.stdout}`);
    }
    stdout = res.stdout.trim();
    if (opts.framesDir && remoteFramesPull) {
      rmSync(opts.framesDir, { recursive: true, force: true });
      mkdirSync(opts.framesDir, { recursive: true });
      const pull = spawnSync('rsync', ['-az', '--delete', `${host}:${remoteFramesPull}/`, `${opts.framesDir}/`], {
        cwd: REPO_ROOT,
        encoding: 'utf8',
      });
      if (pull.status !== 0) {
        throw new Error(`rsync pull frames failed: ${pull.stderr}`);
      }
    }
  } else {
    if (opts.framesDir) rmSync(opts.framesDir, { recursive: true, force: true });
    const localArgs = [...jobArgs, ...(opts.framesDir ? ['--frames-dir', opts.framesDir] : [])];
    const res = spawnSync('deno', localArgs, {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
    if (res.status !== 0) {
      throw new Error(`local job seed ${opts.seed} failed (${res.status}):\n${res.stderr}\n${res.stdout}`);
    }
    stdout = res.stdout.trim();
  }

  const lines = stdout.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const lastLine = lines[lines.length - 1];
  const parsed = JSON.parse(lastLine) as SeedClimbResult3d;
  if (parsed.sourceHash !== opts.sourceHash) {
    throw new Error(`cache poison guard tripped: job returned sourceHash=${parsed.sourceHash}, expected ${opts.sourceHash}`);
  }
  if (parsed.settingHash !== opts.settingHash || parsed.seed !== opts.seed || parsed.quick !== opts.quick) {
    throw new Error(
      `cache poison guard tripped: job returned (settingHash=${parsed.settingHash}, seed=${parsed.seed}, quick=${parsed.quick}), expected (${opts.settingHash}, ${opts.seed}, ${opts.quick})`,
    );
  }
  if (
    opts.framesDir &&
    parsed.checksOk &&
    !framesMatchProvenance(opts.framesDir, {
      sourceHash: opts.sourceHash,
      settingHash: opts.settingHash,
      seed: opts.seed,
      quick: opts.quick,
      cpu: opts.cpu,
    })
  ) {
    throw new Error(`frame provenance mismatch in ${opts.framesDir}/meta.json`);
  }
  return parsed;
}

export interface PanelSummary3d {
  sourceHash: string;
  settingHash: string;
  setting: ClimbSetting;
  quick: boolean;
  seeds: number[];
  medianScore: number;
  meanScore: number;
  totalScore: number;
  seedsClearingRung4: number;
  seedsWithDepthBonus: number;
  allChecksOk: boolean;
  results: SeedClimbResult3d[];
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!args.in && !args.json) throw new Error('score.ts requires --in <setting.json> or --json <inline-json>');
  const setting = (args.json ? JSON.parse(args.json) : JSON.parse(readFileSync(args.in, 'utf8'))) as ClimbSetting;
  const seeds = (args.seeds ?? '1,2,3,4,5,6').split(',').map((s) => Number(s.trim()));
  for (const s of seeds) {
    if (!Number.isSafeInteger(s) || s < 0) throw new Error(`invalid seed ${s}`);
    if (s >= 100) throw new Error(`refusing reserved confirmation seed ${s} in score.ts`);
    buildClimbConfig(setting, s); // validate config upfront before syncing or running
  }
  if (setting.ablateOverrides && Object.keys(setting.ablateOverrides).length > 0) {
    buildClimbConfig(setting, seeds[0], setting.ablateOverrides);
  }

  const quick = args.quick === '1' || args.quick === 'true';
  const cpu = args.cpu === '1' || args.cpu === 'true';
  const remote = args.remote;
  const framesBase = args.frames;
  const sourceHash = computeSourceHash();
  const settingCanon = canonicalSettingJson(setting);
  const settingHash = computeSettingHash(settingCanon, quick, cpu);

  if (remote) runSync(remote, sourceHash);

  const results: SeedClimbResult3d[] = [];
  for (const seed of seeds) {
    const cPath = cachePathFor(sourceHash, settingHash, seed);
    const seedFramesDir = framesBase ? join(framesBase, `seed-${seed}`) : undefined;
    const framesOk =
      seedFramesDir === undefined ||
      framesMatchProvenance(seedFramesDir, { sourceHash, settingHash, seed, quick, cpu });

    if (existsSync(cPath) && framesOk) {
      const cached = JSON.parse(readFileSync(cPath, 'utf8')) as SeedClimbResult3d;
      if (
        cached.checksOk &&
        cached.sourceHash === sourceHash &&
        cached.settingHash === settingHash &&
        cached.seed === seed &&
        cached.quick === quick &&
        (cpu ? cached.backend === 'cpu' : true)
      ) {
        results.push(cached);
        console.error(`[cache hit] seed ${seed}: score=${cached.score} inventions=${cached.inventions.length}`);
        continue;
      }
    }

    const res = runSingleJob({
      settingCanon,
      settingHash,
      seed,
      sourceHash,
      quick,
      cpu,
      remote,
      framesDir: seedFramesDir,
    });
    if (res.checksOk) {
      mkdirSync(dirname(cPath), { recursive: true });
      writeFileSync(cPath, JSON.stringify(res, null, 2));
    }
    results.push(res);
    console.error(
      `[${res.backend}] seed ${seed} (${res.elapsedSec}s): score=${res.score} cells=${res.liveCellsEnd} bodies=${res.bodiesEnd} max=${res.largestBodyEnd} multi3=${(100 * res.multiCellShareEnd).toFixed(1)}% inventions=${res.inventions.length}`,
    );
  }

  const scores = results.map((r) => r.score);
  const totalScore = Number(scores.reduce((a, b) => a + b, 0).toFixed(2));
  const summary: PanelSummary3d = {
    sourceHash,
    settingHash,
    setting,
    quick,
    seeds,
    medianScore: Number(median(scores).toFixed(2)),
    meanScore: Number((totalScore / Math.max(1, scores.length)).toFixed(3)),
    totalScore,
    seedsClearingRung4: results.filter((r) => r.checksOk && r.inventions.length >= 1).length,
    seedsWithDepthBonus: results.filter((r) => r.checksOk && (r.chainedInventions >= 1 || r.coexistence.pass)).length,
    allChecksOk: results.every((r) => r.checksOk),
    results,
  };

  if (args.out) {
    mkdirSync(dirname(args.out), { recursive: true });
    writeFileSync(args.out, JSON.stringify(summary, null, 2));
  }
  console.log(JSON.stringify(summary, null, 2));
}

if (import.meta.main) {
  await main();
}
