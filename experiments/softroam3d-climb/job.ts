/**
 * Single-seed worker job for the Soft Roam 3D Rung-4 hill-climb (runs locally or on `work-mac` over SSH).
 *
 * Usage:
 *   deno run -A --no-lock experiments/softroam3d-climb/job.ts \
 *     --setting '<json>' --seed 1 [--expect-source <sha256-24>] [--expect-setting <sha256-24>] \
 *     [--quick 1] [--cpu 1] [--frames-dir DIR]
 */

import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Roam3dConfig, Roam3dSnapshot } from '@bl/softroam3d-ref';
import { drawGreySnapshot3d, type GreyImage, stitchGreyStrip, writeGreyPng } from './draw3d.ts';
import {
  canonicalSettingJson,
  type ClimbSetting,
  computeSettingHash,
  computeSourceHash,
  evaluateSeedClimb3d,
} from './lib.ts';

function parseArgs(argv: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 2) {
    const k = argv[i];
    const v = argv[i + 1];
    if (!k?.startsWith('--') || v === undefined) {
      throw new Error(`job.ts: bad argument near ${String(k)}`);
    }
    out[k.slice(2)] = v;
  }
  return out;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const localHash = computeSourceHash();
  if (args['expect-source'] && args['expect-source'] !== localHash) {
    console.error(`SOURCE_HASH_MISMATCH: expected ${args['expect-source']}, worker has ${localHash}`);
    process.exit(2);
  }
  if (!args.setting || !args.seed) {
    throw new Error('job.ts requires --setting <json> and --seed <int>');
  }
  const setting = JSON.parse(args.setting) as ClimbSetting;
  const seed = Number(args.seed);
  if (!Number.isSafeInteger(seed) || seed < 0) throw new Error(`invalid --seed ${args.seed}`);
  // Guard unseen confirmation seeds (100+) during hill-climbing.
  if (seed >= 100 && args['allow-confirm'] !== '1') {
    throw new Error(`refusing reserved confirmation seed ${seed} during hill-climbing`);
  }
  const quick = args.quick === '1' || args.quick === 'true';
  const cpu = args.cpu === '1' || args.cpu === 'true';
  const preferGpu = !cpu;
  const settingCanon = canonicalSettingJson(setting);
  const settingHash = computeSettingHash(settingCanon, quick, cpu);
  if (args['expect-setting'] && args['expect-setting'] !== settingHash) {
    console.error(`SETTING_HASH_MISMATCH: expected ${args['expect-setting']}, worker computed ${settingHash}`);
    process.exit(3);
  }
  const framesDir = args['frames-dir'];

  const totalSteps = setting.steps ?? (quick ? 16000 : 36000);
  const cadence = setting.cadence ?? 250;
  // Build the exact sequence of census steps `evaluateSeedClimb3d` visits (even when totalSteps % cadence !== 0).
  const expectedCensuses: number[] = [0];
  {
    let done = 0;
    while (done < totalSteps) {
      done += Math.min(cadence, totalSteps - done);
      expectedCensuses.push(done);
    }
  }
  const lastIdx = expectedCensuses.length - 1;
  const stripSteps = new Set<number>([
    0,
    expectedCensuses[Math.min(lastIdx, Math.max(1, Math.round(500 / Math.max(1, cadence))))],
    expectedCensuses[Math.round(lastIdx * 0.25)],
    expectedCensuses[Math.round(lastIdx * 0.5)],
    expectedCensuses[Math.round(lastIdx * 0.75)],
    expectedCensuses[lastIdx],
  ]);
  // Record the last <= 11 actual census steps for a short unpainted clip when `--frames-dir` is given,
  // plus every census up to step 1000 so an early-extinct run still captures its final pre-extinction/extinction census.
  const frameSteps = new Set<number>(stripSteps);
  if (framesDir) {
    rmSync(framesDir, { recursive: true, force: true });
    mkdirSync(framesDir, { recursive: true });
    for (let i = Math.max(0, lastIdx - 10); i <= lastIdx; i++) frameSteps.add(expectedCensuses[i]);
    for (const st of expectedCensuses) {
      if (st <= 2000) frameSteps.add(st);
    }
  }
  const stripImages: { step: number; img: GreyImage }[] = [];
  let lastRendered: { step: number; img: GreyImage } | null = null;

  const result = await evaluateSeedClimb3d(setting, seed, {
    preferGpu,
    quick,
    sourceHash: localHash,
    settingHash,
    frameSteps: framesDir ? frameSteps : undefined,
    onFrameSnapshot: framesDir
      ? async (step: number, snap: Roam3dSnapshot, cfg: Roam3dConfig) => {
          const img = drawGreySnapshot3d(snap, cfg);
          await writeGreyPng(join(framesDir, `step-${String(step).padStart(6, '0')}.png`), img);
          lastRendered = { step, img };
          if (stripSteps.has(step)) stripImages.push({ step, img });
        }
      : undefined,
  });

  if (framesDir && lastRendered && !stripImages.some((x) => x.step === lastRendered!.step)) {
    stripImages.push(lastRendered);
  }

  if (framesDir && stripImages.length > 0 && result.checksOk) {
    stripImages.sort((a, b) => a.step - b.step);
    const strip = stitchGreyStrip(stripImages.map((x) => x.img));
    await writeGreyPng(join(framesDir, 'strip-grey.png'), strip);
    writeFileSync(
      join(framesDir, 'meta.json'),
      JSON.stringify({ sourceHash: localHash, settingHash, seed, quick, cpu }, null, 2),
    );
  }

  const postHash = computeSourceHash();
  if (postHash !== localHash) {
    console.error(`SOURCE_RACE_DETECTED: startup hash ${localHash} changed to ${postHash} during execution`);
    process.exit(4);
  }
  console.log(JSON.stringify(result));
}

if (import.meta.main) {
  await main();
}
