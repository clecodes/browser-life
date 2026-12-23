/**
 * Single-seed Soft Roam 2D climb worker (`job.ts`).
 *
 * Usage:
 *   nice -n 15 deno run -A --no-lock experiments/softroam/climb/job.ts \
 *     --seed 1 --setting '{"name":"iter0"}' --out runs/softroam-climb/cache/.../seed-1.json \
 *     --sheet runs/softroam-climb/cache/.../seed-1-grey.png [--clip runs/softroam-climb/cache/.../seed-1-grey.mp4] [--quick]
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { SoftRoamWorld } from '../../../apps/lab/src/softroam/kernel.ts';
import { SoftPaintMemory } from '../../../apps/lab/src/softroam/view.ts';
import { writePng } from '../../bodies/png.ts';
import { captureGreySnapshot2d, renderGreyMp4Clip2d, writeGreyContactSheet2d, type GreyFrameSnapshot2d } from './draw.ts';
import { computeSourceHash2d, evaluateSeed2d, type ClimbSetting2d } from './lib.ts';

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

const args = parseArgs(Deno.args);
const seed = Number(args.seed ?? 1);
if (!Number.isInteger(seed) || seed < 1 || seed > 6) {
  throw new Error(`Refusing seed ${args.seed}: climb jobs ONLY run on exploration seeds 1..6 (never 7+ or 100+).`);
}
const quick = args.quick === true;
const scale = Number(args.scale ?? 4);
const expectedHash = typeof args.expectHash === 'string' ? args.expectHash : null;
const actualHash = computeSourceHash2d();
if (expectedHash && expectedHash !== actualHash) {
  throw new Error(`Source fingerprint mismatch: expected ${expectedHash}, local checkout has ${actualHash}`);
}

let setting: ClimbSetting2d = { name: 'baseline' };
if (typeof args.settingFile === 'string') {
  setting = JSON.parse(readFileSync(args.settingFile, 'utf8')) as ClimbSetting2d;
} else if (typeof args.setting === 'string') {
  setting = JSON.parse(args.setting) as ClimbSetting2d;
}

const steps = setting.steps ?? (quick ? 16000 : 40000);
const sheetPath = typeof args.sheet === 'string' ? args.sheet : null;
const earlyPngPath = typeof args.earlyPng === 'string' ? args.earlyPng : null;
const endPngPath = typeof args.endPng === 'string' ? args.endPng : null;
const clipPath = typeof args.clip === 'string' ? args.clip : null;
const clipFrames = Number(args.clipFrames ?? 600);
const clipEvery = Number(args.clipEvery ?? 2);

const snapSteps = new Set<number>([
  500,
  Math.floor(steps / 3),
  Math.floor((2 * steps) / 3),
  steps,
]);
const clipAnchorStep = clipPath ? Math.max(0, steps - clipFrames * clipEvery) : -1;

const snaps: GreyFrameSnapshot2d[] = [];
const paintMem = new SoftPaintMemory();
let clipAnchorWorld: SoftRoamWorld | null = null;

const result = evaluateSeed2d(setting, seed, {
  quick,
  onStepWorld: (world, st) => {
    if (sheetPath || earlyPngPath || endPngPath) {
      if (st === 0 || snapSteps.has(st)) paintMem.observe(world);
      if (snapSteps.has(st)) {
        const snap = captureGreySnapshot2d(world, scale, paintMem, 4);
        snaps.push(snap);
        if (st === 500 && earlyPngPath) {
          mkdirSync(dirname(earlyPngPath), { recursive: true });
          writePng(earlyPngPath, snap.side, snap.side, snap.rgba);
        }
        if (st === steps && endPngPath) {
          mkdirSync(dirname(endPngPath), { recursive: true });
          writePng(endPngPath, snap.side, snap.side, snap.rgba);
        }
      }
    }
    if (clipPath && st === clipAnchorStep) {
      clipAnchorWorld = world.clone();
    }
  },
});

if (sheetPath && snaps.length > 0) {
  writeGreyContactSheet2d(sheetPath, snaps);
}

if (clipPath) {
  await renderGreyMp4Clip2d({
    outMp4Path: clipPath,
    setting,
    seed,
    endStep: steps,
    frames: clipFrames,
    everyStep: clipEvery,
    scale,
    fromWorld: clipAnchorWorld ?? undefined,
  });
}

if (typeof args.out === 'string') {
  mkdirSync(dirname(args.out), { recursive: true });
  writeFileSync(args.out, `${JSON.stringify(result, null, 2)}\n`);
}

console.log(
  JSON.stringify({
    sourceHash: result.sourceHash,
    cacheKey: result.cacheKey,
    groupHash: result.groupHash,
    seed: result.seed,
    healthy: result.healthy,
    healthFailure: result.healthFailure,
    score: result.score,
    inventions: result.inventions.length,
    sequentialChains: result.sequentialChains,
    coexistingGuilds: result.coexistingGuilds?.pass ?? false,
    finalCells: result.finalCells,
    finalBodies: result.finalBodies,
    finalMultiCellShare: Number(result.finalMultiCellShare.toFixed(3)),
    finalMeanBodyCells: Number(result.finalMeanBodyCells.toFixed(2)),
    elapsedSec: Number(result.elapsedSec.toFixed(1)),
  }),
);
