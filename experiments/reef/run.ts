/**
 * Rung 1 controlled evolution runner for The Reef.
 * Compares FULL vs NO_SHADOW vs NO_GRAVITY vs NO_BONDS starting from identical simple founders.
 *
 * Usage:
 *   deno run -A experiments/reef/run.ts --steps 12000 --seeds 4 --gw 40 --gh 20
 */

import {
  ReefWorld,
  defaultReefConfig,
  type ReefConfig,
} from '../../apps/lab/src/reef/model.ts';
import {
  observeBodies,
  observeMatter,
  observeNiches,
} from '../../apps/lab/src/reef/observe.ts';

interface ArmDef {
  name: string;
  overrides: Partial<ReefConfig>;
}

const ARMS: ArmDef[] = [
  { name: 'FULL', overrides: { shadows: true, gravity: true, bonds: true } },
  { name: 'NO_SHADOW', overrides: { shadows: false, gravity: true, bonds: true } },
  { name: 'NO_GRAVITY', overrides: { shadows: true, gravity: false, bonds: true } },
  { name: 'NO_BONDS', overrides: { shadows: true, gravity: true, bonds: false } },
];

function parseArg(name: string, fallback: number): number {
  const idx = Deno.args.indexOf(`--${name}`);
  if (idx >= 0 && idx + 1 < Deno.args.length) {
    const v = Number(Deno.args[idx + 1]);
    if (Number.isFinite(v)) return v;
  }
  return fallback;
}

const steps = parseArg('steps', 12000);
const seeds = parseArg('seeds', 4);
const gw = parseArg('gw', 40);
const gh = parseArg('gh', 20);
const censusEvery = parseArg('census', 1000);

console.log(
  `# Reef Rung 1 Pilot: ${gw}x${gh}, ${steps} steps, ${seeds} seeds/arm, census every ${censusEvery}\n`,
);
console.log(
  '| Arm | Seed | Cells | MC% | MeanSz | MaxSz | CanH90 | dPig | dAnc | dDig | Photo% | Det% | Mix% | Pig | Arm | Dig | Anc | BndK | Res |',
);
console.log(
  '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
);

const t0 = performance.now();

for (const arm of ARMS) {
  for (let s = 1; s <= seeds; s++) {
    const world = new ReefWorld(
      defaultReefConfig({
        gw,
        gh,
        seed: s,
        ...arm.overrides,
      }),
    );
    world.seedDefaultFounders(24);

    // Average metrics over the second half of the run (late window)
    let samples = 0;
    let sumCells = 0, sumMc = 0, sumMeanSz = 0, sumMaxSz = 0, sumCanH = 0;
    let sumDPig = 0, sumDAnc = 0, sumDDig = 0;
    let sumPhoto = 0, sumDet = 0, sumMix = 0;
    let sumPig = 0, sumArm = 0, sumDig = 0, sumAnc = 0, sumBnd = 0;
    let maxAbsRes = 0;

    for (let t = censusEvery; t <= steps; t += censusEvery) {
      world.stepN(censusEvery);
      const m = observeMatter(world);
      if (Math.abs(m.residual) > maxAbsRes) maxAbsRes = Math.abs(m.residual);
      if (t >= steps / 2) {
        const b = observeBodies(world);
        const n = observeNiches(world);
        samples++;
        sumCells += n.cells;
        sumMc += b.multicellCellShare;
        sumMeanSz += b.meanBodySize;
        sumMaxSz += b.maxBodySize;
        sumCanH += b.canopyHeight90;
        sumDPig += b.diffPigment;
        sumDAnc += b.diffAnchor;
        sumDDig += b.diffDigest;
        sumPhoto += n.phototrophShare;
        sumDet += n.detritivoreShare;
        sumMix += n.mixotrophShare;
        sumPig += n.meanPigment;
        sumArm += n.meanArmor;
        sumDig += n.meanDigest;
        sumAnc += n.meanAnchor;
        sumBnd += n.meanBondKeep;
      }
    }

    const inv = 1 / Math.max(1, samples);
    const fmt = (v: number, d = 2) => v.toFixed(d);
    const fmtS = (v: number) => (v >= 0 ? `+${v.toFixed(3)}` : v.toFixed(3));
    console.log(
      `| ${arm.name} | ${s} | ${fmt(sumCells * inv, 0)} | ${fmt(sumMc * inv * 100, 1)}% | ${fmt(sumMeanSz * inv, 2)} | ${fmt(sumMaxSz * inv, 0)} | ${fmt(sumCanH * inv, 1)} | ${fmtS(sumDPig * inv)} | ${fmtS(sumDAnc * inv)} | ${fmtS(sumDDig * inv)} | ${fmt(sumPhoto * inv * 100, 0)}% | ${fmt(sumDet * inv * 100, 0)}% | ${fmt(sumMix * inv * 100, 0)}% | ${fmt(sumPig * inv)} | ${fmt(sumArm * inv)} | ${fmt(sumDig * inv)} | ${fmt(sumAnc * inv)} | ${fmt(sumBnd * inv)} | ${maxAbsRes} |`,
    );
  }
}

const elapsed = (performance.now() - t0) / 1000;
console.log(`\nDone in ${elapsed.toFixed(1)}s.`);
