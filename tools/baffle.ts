// deno run -A --no-lock tools/baffle.ts [--seeds 74,75] [--steps 60000]
//     [--frame-every 200] [--out subdirectory] [--skip-assay]
import { encodePng } from "./lib/png.ts";
import { BaffleWorld } from "../apps/lab/src/baffle/kernel.ts";
import type { PresetId } from "../apps/lab/src/baffle/kernel.ts";
import {
  ASSAY_DURATION, accumulateSupply, assaySummary, bodies, census, damSummary, supplyProbe,
} from "../apps/lab/src/baffle/measure.ts";
import { FRAME_HEIGHT, FRAME_WIDTH, renderFrame } from "../apps/lab/src/baffle/view.ts";

function parseArgs(args: string[]) {
  const options = { seeds: [74, 75], steps: 60000, frameEvery: 200, out: "runs/baffle", assay: true };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--skip-assay") {
      options.assay = false;
      continue;
    }
    const flag = args[i];
    const value = args[++i] ?? "";
    if (flag === "--seeds" && /^\d+(,\d+)*$/.test(value)) options.seeds = value.split(",").map(Number);
    else if (flag === "--steps" && /^\d+$/.test(value)) options.steps = Number(value);
    else if (flag === "--frame-every" && /^\d+$/.test(value)) options.frameEvery = Number(value);
    else if (flag === "--out" && /^[a-zA-Z0-9_-]+$/.test(value)) options.out += `/${value}`;
    else throw new Error(`Invalid argument ${flag} ${value}`);
  }
  if (!Number.isSafeInteger(options.steps) || options.steps < 1 || options.steps > 0xffffff00 || !Number.isSafeInteger(options.frameEvery) || options.frameEvery < 1 ||
      options.seeds.some((seed) => seed > 0xffffffff)) throw new Error("Invalid seed or step range");
  return options;
}

const config = parseArgs(Deno.args);
const tracks = ["stream", "tidal", "uniform"] as const;
const display = { stream: "Darcy stream", tidal: "Tidal reversal", uniform: "Uniform control" };
const pickSteps = [...new Set([0, ...[1 / 60, 1 / 10, 1 / 4, 1 / 2, 1].map((f) => Math.floor(config.steps * f))])];
const frameBuffer = new Uint8ClampedArray(FRAME_WIDTH * FRAME_HEIGHT * 4);

async function ffmpeg(args: string[]): Promise<void> {
  const result = await new Deno.Command("ffmpeg", {
    args: ["-hide_banner", "-loglevel", "error", "-y", "-threads", "1", "-filter_threads", "1", "-filter_complex_threads", "1", ...args],
    stdout: "null",
    stderr: "inherit",
  }).output();
  if (!result.success) throw new Error(`FFmpeg failed (exit ${result.code})`);
}

function balanced(world: BaffleWorld): void {
  const residual = world.matterResidual();
  if (residual) throw new Error(`${world.preset}/${world.seed} step ${world.step}: residual ${residual}`);
}

function renderRgb(world: BaffleWorld, phase: number, scale = 1): Uint8Array {
  const rgba = renderFrame(world, phase, frameBuffer);
  const rgb = new Uint8Array(FRAME_WIDTH * FRAME_HEIGHT * 3 / (scale * scale));
  let to = 0;
  for (let y = 0; y < FRAME_HEIGHT; y += scale) {
    for (let x = 0; x < FRAME_WIDTH; x += scale) {
      const from = (y * FRAME_WIDTH + x) * 4;
      rgb[to++] = rgba[from];
      rgb[to++] = rgba[from + 1];
      rgb[to++] = rgba[from + 2];
    }
  }
  return rgb;
}

// 5-column bitmap, bit zero at the top. Embedded to keep the output
// independent of fonts and FFmpeg's optional drawtext filter.
const glyphs: Record<string, readonly number[]> = {
  A: [126, 9, 9, 9, 126], B: [127, 73, 73, 73, 54], C: [62, 65, 65, 65, 34],
  D: [127, 65, 65, 34, 28], E: [127, 73, 73, 73, 65], F: [127, 9, 9, 9, 1],
  G: [62, 65, 73, 73, 122], H: [127, 8, 8, 8, 127], I: [65, 65, 127, 65, 65],
  J: [32, 64, 65, 63, 1], K: [127, 8, 20, 34, 65], L: [127, 64, 64, 64, 64],
  M: [127, 2, 12, 2, 127], N: [127, 4, 8, 16, 127], O: [62, 65, 65, 65, 62],
  P: [127, 9, 9, 9, 6], Q: [62, 65, 81, 33, 94], R: [127, 9, 25, 41, 70],
  S: [70, 73, 73, 73, 49], T: [1, 1, 127, 1, 1], U: [63, 64, 64, 64, 63],
  V: [31, 32, 64, 32, 31], W: [127, 32, 24, 32, 127], X: [99, 20, 8, 20, 99],
  Y: [7, 8, 112, 8, 7], Z: [97, 81, 73, 69, 67],
  0: [62, 81, 73, 69, 62], 1: [0, 66, 127, 64, 0], 2: [98, 81, 73, 73, 70],
  3: [34, 65, 73, 73, 54], 4: [24, 20, 18, 127, 16], 5: [39, 69, 69, 69, 57],
  6: [62, 73, 73, 73, 50], 7: [1, 113, 9, 5, 3], 8: [54, 73, 73, 73, 54],
  9: [38, 73, 73, 73, 62], "/": [96, 16, 8, 4, 3],
};

function label(rgb: Uint8Array, width: number, x: number, y: number, title: string, scale = 1): void {
  const ink = [221, 244, 239];
  for (let line = y - 3; line < y + 7 * scale + 3; line++) {
    const offset = (line * width + x - 3) * 3;
    rgb.fill(19, offset, offset + (title.length * 6 * scale + 5) * 3);
  }
  for (const letter of title.toUpperCase()) {
    const columns = glyphs[letter];
    if (columns) {
      for (let u = 0; u < 5 * scale; u++) {
        for (let v = 0; v < 7 * scale; v++) {
          if (columns[(u / scale) | 0] & (1 << ((v / scale) | 0))) rgb.set(ink, ((y + v) * width + x + u) * 3);
        }
      }
    }
    x += 6 * scale;
  }
}

interface Panel {
  rgb: Uint8Array;
  label: string;
}

async function contactSheet(path: string, grid: Panel[][]): Promise<void> {
  const tileW = FRAME_WIDTH / 2;
  const tileH = FRAME_HEIGHT / 2;
  const pad = 12;
  const strideY = tileH + 32;
  const width = grid[0].length * (tileW + pad) + pad;
  const height = grid.length * strideY + pad;
  const sheet = new Uint8Array(width * height * 3);
  sheet.fill(19);
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      const { rgb, label: title } = grid[r][c];
      const x = pad + c * (tileW + pad);
      const y = pad + r * strideY;
      label(sheet, width, x, y + 3, title);
      for (let line = 0; line < tileH; line++) {
        sheet.set(rgb.subarray(line * tileW * 3, (line + 1) * tileW * 3), ((y + 20 + line) * width + x) * 3);
      }
    }
  }
  await Deno.writeFile(path, await encodePng(width, height, sheet));
}

function compareAssayWorlds(worlds: BaffleWorld[], names: string[]): Uint8Array {
  const width = FRAME_WIDTH * 2;
  const rgb = new Uint8Array(width * FRAME_HEIGHT * 2 * 3);
  for (let i = 0; i < worlds.length; i++) {
    const tile = renderRgb(worlds[i], worlds[i].step);
    const x = (i % 2) * FRAME_WIDTH;
    const y = (i >> 1) * FRAME_HEIGHT;
    for (let row = 0; row < FRAME_HEIGHT; row++) {
      rgb.set(tile.subarray(row * FRAME_WIDTH * 3, (row + 1) * FRAME_WIDTH * 3), ((y + row) * width + x) * 3);
    }
    label(rgb, width, x + 12, y + 10, names[i] + " / " + worlds[i].step, 2);
  }
  return rgb;
}

async function assayMovie(): Promise<void> {
  const root = `${config.out}/assay`;
  await Deno.mkdir(`${root}/frames`, { recursive: true });
  const cases = [
    { uniform: false, gapOpen: true, label: "Darcy / open gap" },
    { uniform: false, gapOpen: false, label: "Darcy / closed gap" },
    { uniform: true, gapOpen: true, label: "Uniform / open gap" },
    { uniform: true, gapOpen: false, label: "Uniform / closed gap" },
  ];
  const worlds = cases.map((c) => new BaffleWorld({ preset: "assay", seed: 74, ...c }));
  const supply = cases.map(() => [0, 0, 0, 0]);
  const sheet: Panel[][] = cases.map(() => []);
  let frame = 0;
  for (let step = 0; step <= ASSAY_DURATION; step++) {
    for (let i = 0; i < worlds.length; i++) {
      const world = worlds[i];
      if (step) {
        world.tick();
        accumulateSupply(world, supply[i]);
      }
      balanced(world);
      if (step === 0 || step === 80 || step === 160 || step === ASSAY_DURATION) {
        sheet[i].push({ rgb: renderRgb(world, step, 2), label: `${cases[i].label} / ${step}` });
      }
    }
    if (step % 4 === 0) {
      await Deno.writeFile(`${root}/frames/${String(frame++).padStart(5, "0")}.png`,
        await encodePng(FRAME_WIDTH * 2, FRAME_HEIGHT * 2, compareAssayWorlds(worlds, cases.map((c) => c.label))));
    }
  }
  await contactSheet(`${root}/contact.png`, sheet);
  await ffmpeg(["-framerate", "12", "-i", `${root}/frames/%05d.png`, "-frames:v", String(frame),
    "-c:v", "libx264", "-preset", "veryfast", "-threads", "1",
    "-pix_fmt", "yuv420p", "-movflags", "+faststart", `${root}/assay.mp4`]);

  const dam = [];
  const damSheet: Panel[][] = [];
  for (const uniform of [false, true]) {
    const world = new BaffleWorld({ preset: "assay", seed: 74, dam: true, uniform });
    const row: Panel[] = [];
    for (let step = 0; step <= 140; step++) {
      if (step) world.tick();
      balanced(world);
      if (step % 35 === 0) {
        row.push({ rgb: renderRgb(world, step, 2), label: `${uniform ? "Uniform" : "Darcy"} dam / ${step}` });
      }
    }
    dam.push({ uniform, ...damSummary(world) });
    damSheet.push(row);
  }
  await contactSheet(`${root}/dam.png`, damSheet);
  await Deno.writeTextFile(`${root}/metrics.json`, JSON.stringify({
    seed: 74,
    cases: cases.map((c, i) => ({ ...c, ...assaySummary(worlds[i], supply[i]) })),
    dam,
  }, null, 2) + "\n");
}

async function evolution(seed: number, preset: Exclude<PresetId, "assay">): Promise<Panel[]> {
  const root = `${config.out}/seed-${seed}/${preset}`;
  await Deno.mkdir(`${root}/frames`, { recursive: true });
  const world = new BaffleWorld({ preset, seed });
  const time = performance.now();
  const snapshots = [];
  const probes = [];
  const panels: Panel[] = [];
  let frame = 0;
  for (let step = 0; step <= config.steps; step++) {
    if (step) world.tick();
    balanced(world);
    if (pickSteps.includes(step)) panels.push({ rgb: renderRgb(world, step / 9, 2), label: `${display[preset]} / ${step}` });
    if (step % config.frameEvery === 0 || step === config.steps) {
      const index = String(frame++).padStart(5, "0");
      const path = `${root}/frames/${index}.png`;
      const rgb = renderRgb(world, step / 9);
      label(rgb, FRAME_WIDTH, 12, 10, `${display[preset]} / seed ${seed} / ${step}`, 2);
      await Deno.writeFile(path, await encodePng(FRAME_WIDTH, FRAME_HEIGHT, rgb));
      const components = bodies(world);
      const row = { frame: index, ...census(world, components) };
      snapshots.push(row);
      if (step % (config.frameEvery * 5) === 0 || step === config.steps) {
        probes.push({ step, direction: world.flow.direction, bodies: supplyProbe(world, components) });
      }
      if (step % 10000 === 0 || step === config.steps) {
        console.log(`${preset} / seed ${seed} / step ${step} / ${row.count} cells / depth ${row.maximumDepth} / ${((performance.now() - time) / 1000).toFixed(1)}s`);
      }
    }
  }
  await Deno.writeTextFile(`${root}/metrics.json`, JSON.stringify({ seed, preset, snapshots, probes }, null, 2) + "\n");
  await ffmpeg(["-framerate", "12", "-i", `${root}/frames/%05d.png`, "-frames:v", String(frame),
    "-c:v", "libx264", "-preset", "veryfast", "-threads", "1", "-pix_fmt", "yuv420p",
    "-movflags", "+faststart", `${root}/${preset}.mp4`]);
  return panels;
}

if (config.assay) await assayMovie();
for (const seed of config.seeds) {
  const sheets: Panel[][] = [];
  for (const preset of tracks) sheets.push(await evolution(seed, preset));
  await contactSheet(`${config.out}/seed-${seed}/comparison.png`, sheets);
}
