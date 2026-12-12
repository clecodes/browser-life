// Headless Deno kill-test & movie runner for Track `pulse` ("No Free Thrust").
// Usage:
//   deno run -A --no-lock tools/pulse.ts --suite
//   deno run -A --no-lock tools/pulse.ts --mode ecosystem --seed 77 --steps 45000 --out runs/pulse/eco-s77

import { PulseWorld, type PulseCensus } from "../apps/lab/src/pulse/kernel.ts";
import { ecosystemConfig, isotropicControlConfig, purcellAssayConfig } from "../apps/lab/src/pulse/presets.ts";
import { PulseRenderer, VIEW_PX, rgbaToRgb } from "../apps/lab/src/pulse/view.ts";
import { encodePng } from "./lib/png.ts";

interface RunOpts {
  mode: "ecosystem" | "isotropic" | "assay";
  seed: number;
  steps: number;
  frames: number;
  fps: number;
  outDir: string;
}

interface TelemetrySample extends PulseCensus {
  stdHardness: number;
  meanAbsDivAngle: number;
  meanBraceAff: number;
  meanBraceRatio: number;
}

function sampleTelemetry(w: PulseWorld): TelemetrySample {
  const c = w.census();
  let sumH2 = 0;
  let sumAbsDiv = 0;
  let sumBrace = 0;
  let n = 0;
  for (let i = 0; i < w.maxCells; i++) {
    if (!w.alive[i]) continue;
    n++;
    const dh = w.h[i] - c.meanHardness;
    sumH2 += dh * dh;
    sumAbsDiv += Math.abs(w.divAngle[i]);
    sumBrace += w.braceAff[i];
  }
  let braceBonds = 0;
  let totalBonds = 0;
  for (let e = 0; e < w.maxBonds; e++) {
    if (!w.bondActive[e]) continue;
    totalBonds++;
    if (w.bondIsBrace[e]) braceBonds++;
  }
  return {
    ...c,
    stdHardness: n > 0 ? Math.sqrt(sumH2 / n) : 0,
    meanAbsDivAngle: n > 0 ? sumAbsDiv / n : 0,
    meanBraceAff: n > 0 ? sumBrace / n : 0,
    meanBraceRatio: totalBonds > 0 ? braceBonds / totalBonds : 0,
  };
}

async function runOne(opts: RunOpts): Promise<void> {
  const t0 = performance.now();
  await Deno.mkdir(opts.outDir, { recursive: true });
  const tmpFramesDir = `${opts.outDir}/_frames`;
  await Deno.mkdir(tmpFramesDir, { recursive: true });

  const cfg =
    opts.mode === "assay"
      ? purcellAssayConfig(opts.seed)
      : opts.mode === "isotropic"
        ? isotropicControlConfig(opts.seed)
        : ecosystemConfig(opts.seed);

  const world = new PulseWorld(cfg);
  const renderer = new PulseRenderer();
  const rgba = new Uint8ClampedArray(VIEW_PX * VIEW_PX * 4);
  const rgb = new Uint8Array(VIEW_PX * VIEW_PX * 3);

  // Space-time motion strip captured continuously for 300 steps mid-run (dense diagonal vs vertical check!)
  const stripH = 300;
  const stripStart = opts.mode === "assay" ? 100 : Math.floor(opts.steps * 0.5);
  const stripRgba = new Uint8ClampedArray(VIEW_PX * stripH * 4);
  const rowRgba = new Uint8ClampedArray(VIEW_PX * 4);
  let stripY = 0;

  const frameStride = Math.max(1, Math.floor(opts.steps / Math.max(1, opts.frames - 1)));
  const snapSteps =
    opts.mode === "assay"
      ? new Set([0, 200, 450, 700, opts.steps])
      : new Set([0, Math.floor(opts.steps * 0.25), Math.floor(opts.steps * 0.5), Math.floor(opts.steps * 0.75), opts.steps]);

  const series: TelemetrySample[] = [];
  const logStride = Math.max(1, Math.floor(opts.steps / 18));
  let frameIdx = 0;
  let maxResidual = 0;

  const captureFrame = async (step: number, saveSnap: boolean) => {
    renderer.paint(world, rgba);
    rgbaToRgb(rgba, rgb);
    const png = await encodePng(VIEW_PX, VIEW_PX, rgb);
    const fname = `${tmpFramesDir}/frame_${String(frameIdx).padStart(4, "0")}.png`;
    await Deno.writeFile(fname, png);
    frameIdx++;
    if (saveSnap) {
      const sname = `${opts.outDir}/snap_${String(step).padStart(5, "0")}.png`;
      await Deno.writeFile(sname, png);
    }
  };

  console.log(`\n[pulse] START ${opts.mode} seed=${opts.seed} steps=${opts.steps} -> ${opts.outDir}`);
  series.push(sampleTelemetry(world));
  await captureFrame(0, snapSteps.has(0));

  for (let t = 1; t <= opts.steps; t++) {
    world.advance();

    // Keep wake trails smoothly populated over the 40 steps leading into any captured frame
    const distToFrame = frameStride - (t % frameStride);
    const isFrameStep = t % frameStride === 0 || t === opts.steps;
    if (frameStride <= 40 || distToFrame <= 40 || isFrameStep) {
      if ((t & 1) === 0) renderer.updateWakes(world, 242);
    } else if (distToFrame === 42) {
      renderer.clearWakes();
    }

    // Space-time strip capture
    if (t >= stripStart && stripY < stripH && (t & 1) === 0) {
      renderer.paintStripRow(world, rowRgba);
      stripRgba.set(rowRgba, stripY * VIEW_PX * 4);
      stripY++;
    }

    if (t % 500 === 0 || t === opts.steps) {
      const res = Math.abs(world.matterResidual());
      if (res > maxResidual) maxResidual = res;
    }

    if (t % logStride === 0 || t === opts.steps) {
      const s = sampleTelemetry(world);
      series.push(s);
      console.log(
        `  t=${String(t).padStart(5)} cells=${String(s.cells).padStart(3)} multi=${String(s.multiBodies).padStart(3)}(${String(s.multiCells).padStart(3)}c) specks=${String(s.specks).padStart(3)} cmSpd=${(s.multiCmSpeedFx / 1024).toFixed(3)} g/o/h=${s.grazers}/${s.omnivores}/${s.hunters} h=${s.meanHardness.toFixed(0)}±${s.stdHardness.toFixed(0)} mFis=${s.multiFissions} lin=${s.lineageCounts.join(",")} res=${s.residual}`,
      );
    }

    if (isFrameStep || snapSteps.has(t)) {
      if (isFrameStep) {
        await captureFrame(t, snapSteps.has(t));
      } else {
        // Dedicated snapshot off frame grid
        renderer.paint(world, rgba);
        rgbaToRgb(rgba, rgb);
        const png = await encodePng(VIEW_PX, VIEW_PX, rgb);
        await Deno.writeFile(`${opts.outDir}/snap_${String(t).padStart(5, "0")}.png`, png);
      }
    }
  }

  // Save space-time strip PNG
  const stripRgb = rgbaToRgb(stripRgba);
  await Deno.writeFile(`${opts.outDir}/strip.png`, await encodePng(VIEW_PX, stripH, stripRgb));

  // Encode MP4 via ffmpeg with yuv420p
  const mp4Path = `${opts.outDir}/movie.mp4`;
  const ff = new Deno.Command("ffmpeg", {
    args: [
      "-y",
      "-framerate",
      String(opts.fps),
      "-i",
      `${tmpFramesDir}/frame_%04d.png`,
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-crf",
      "20",
      "-movflags",
      "+faststart",
      mp4Path,
    ],
    stdout: "null",
    stderr: "piped",
  });
  const ffRes = await ff.output();
  if (!ffRes.success) {
    const errTxt = new TextDecoder().decode(ffRes.stderr);
    throw new Error(`ffmpeg failed for ${mp4Path}: ${errTxt.slice(-400)}`);
  }

  // Clean up temporary frame sequence after encoding mp4 (keep snap_*.png + strip.png + movie.mp4 + summary.json)
  await Deno.remove(tmpFramesDir, { recursive: true });

  const elapsedSec = (performance.now() - t0) / 1000;
  const summary = {
    mode: opts.mode,
    seed: opts.seed,
    steps: opts.steps,
    frames: frameIdx,
    fps: opts.fps,
    elapsedSec: Number(elapsedSec.toFixed(2)),
    maxResidual,
    final: series[series.length - 1],
    series,
  };
  await Deno.writeTextFile(`${opts.outDir}/summary.json`, JSON.stringify(summary, null, 2));
  console.log(`[pulse] DONE ${opts.mode} seed=${opts.seed} in ${elapsedSec.toFixed(1)}s -> ${mp4Path} (maxResidual=${maxResidual})`);
}

function parseArgs(args: string[]): { suite: boolean; opts: RunOpts } {
  let suite = false;
  const opts: RunOpts = {
    mode: "ecosystem",
    seed: 77,
    steps: 45000,
    frames: 180,
    fps: 15,
    outDir: "runs/pulse/eco-s77",
  };
  if (args.length === 0) suite = true;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--suite") suite = true;
    else if (a === "--mode") opts.mode = args[++i] as RunOpts["mode"];
    else if (a === "--seed") opts.seed = Number(args[++i]);
    else if (a === "--steps") opts.steps = Number(args[++i]);
    else if (a === "--frames") opts.frames = Number(args[++i]);
    else if (a === "--fps") opts.fps = Number(args[++i]);
    else if (a === "--out") opts.outDir = args[++i];
  }
  return { suite, opts };
}

if (import.meta.main) {
  const { suite, opts } = parseArgs(Deno.args);
  if (suite) {
    // Run sequentially to respect high machine load!
    await runOne({ mode: "assay", seed: 77, steps: 900, frames: 90, fps: 15, outDir: "runs/pulse/assay" });
    await runOne({ mode: "ecosystem", seed: 77, steps: 45000, frames: 180, fps: 15, outDir: "runs/pulse/eco-s77" });
    await runOne({ mode: "isotropic", seed: 77, steps: 45000, frames: 180, fps: 15, outDir: "runs/pulse/iso-s77" });
    await runOne({ mode: "ecosystem", seed: 78, steps: 45000, frames: 180, fps: 15, outDir: "runs/pulse/eco-s78" });
    await runOne({ mode: "isotropic", seed: 78, steps: 45000, frames: 180, fps: 15, outDir: "runs/pulse/iso-s78" });
  } else {
    await runOne(opts);
  }
}
