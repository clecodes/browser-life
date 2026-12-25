/**
 * Plain pictures of the tape probe from saved run files. It runs no world: no captions, no labels, no colour that
 * stands for a tank, a family or a sheet.
 *
 *   node experiments/tape/film.mjs film <seed> [out.mp4]   sheet A beside sheet B (A on the left), a long exposure of the bodies a frame
 *   node experiments/tape/film.mjs stills <seed>           sheets as they were at the fork, the middle and the end, and the commonest bodies
 *   node experiments/tape/film.mjs blind <seed,seed,...>   blind/run-<n>.png (sheet A at the end) and blind/control-<n>.png (sheet B)
 *
 * Needs Node 24 (it reads the TypeScript drawing code as it is) and ffmpeg. Reads runs/ideas-2026-12-24/tape/.
 * The film starts with the last thirty frames before the fork, when all sixteen tanks are one world.
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { clearImage, exposureTiles, paintTank, sheetLayout, specimenTiles, tankTiles } from '../../apps/lab/src/tape/draw.ts';
import { PartsWorld } from '../../apps/lab/src/parts/kernel.ts';
import { unpack } from '../../apps/lab/src/tape/tape.ts';

const DIR = 'runs/ideas-2026-12-24/tape';
const [mode, arg, outArg] = process.argv.slice(2);
const load = (name) => JSON.parse(readFileSync(`${DIR}/${name}.json`, 'utf8'));
/** The two sheets of a lead-in seed, refused unless they forked from one state under the same settings. */
const pair = (seed) => {
  const a = load(`seed-${seed}`), b = load(`control-seed-${seed}`);
  if (a.fork.stateHash !== b.fork.stateHash || JSON.stringify(a.settings) !== JSON.stringify(b.settings)) throw new Error(`seed ${seed}: the two sheets did not fork from the same state under the same settings`);
  if (a.sheet !== 'A' || b.sheet !== 'B') throw new Error(`seed ${seed}: the run files are not sheet A and sheet B`);
  return [a, b];
};

/** Writes raw frames (three bytes a pixel) to ffmpeg, as a film or as one PNG. */
async function encode(width, height, out, frames, fps = 20) {
  const still = out.endsWith('.png');
  const args = ['-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${width}x${height}`, '-framerate', String(fps), '-i', '-',
    ...(still ? ['-frames:v', '1'] : ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '25', '-movflags', '+faststart']), out];
  const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] });
  for (const frame of frames) if (!ff.stdin.write(frame)) await once(ff.stdin, 'drain');
  ff.stdin.end();
  const [code] = await once(ff, 'close');
  if (code !== 0) throw new Error(`ffmpeg failed on ${out}`);
  console.log(`wrote ${out}`);
}

/** A sheet as one image: `tiles[i]` is tank i's colours, one per tile. */
function sheetImage(layout, tiles) {
  const image = new Uint8Array(layout.width * layout.height * 3);
  clearImage(image, 3);
  tiles.forEach((t, i) => paintTank(image, layout.width, 3, layout, i, t));
  return image;
}

/** The sixteen tanks of a saved state as they stood, food dim behind the bodies. */
const stateTiles = (run, packedTanks) => packedTanks.map((p) => tankTiles(PartsWorld.restore(run.settings.parts, unpack(p))));
const endTiles = (run) => stateTiles(run, run.snapshots.at(-1).tanks);

if (mode === 'film') {
  const [a, b] = pair(arg);
  const fa = a.frames, fb = b.frames;
  if (!fa || !fb || fa.forkFrames !== fb.forkFrames || fa.leadFrames !== fb.leadFrames) throw new Error('the two sheets have no frames, or not the same number');
  const n = fa.size * fa.size, per = fa.tanks * n, count = fa.leadFrames + fa.forkFrames;
  const bytesA = gunzipSync(readFileSync(`${DIR}/${fa.file}`)), bytesB = gunzipSync(readFileSync(`${DIR}/${fb.file}`));
  if (bytesA.length !== count * per || bytesB.length !== count * per) throw new Error('a frame file is not the size its run file says');
  const layout = sheetLayout(fa.size, 4, 8), between = 40;
  const width = layout.width * 2 + between, height = layout.height;
  function* frames() {
    for (let f = 0; f < count; f++) {
      const image = new Uint8Array(width * height * 3);
      clearImage(image, 3);
      [bytesA, bytesB].forEach((bytes, side) => {
        for (let i = 0; i < fa.tanks; i++) paintTank(image, width, 3, layout, i, exposureTiles(bytes.subarray(f * per + i * n, f * per + (i + 1) * n)), side * (layout.width + between), 0);
      });
      yield image;
    }
  }
  await encode(width, height, outArg ?? `${DIR}/tape-seed-${arg}.mp4`, frames());
  console.log(`${count} frames, ${fa.every} steps a frame, the fork at frame ${fa.leadFrames}`);
} else if (mode === 'stills') {
  mkdirSync(`${DIR}/stills`, { recursive: true });
  const [a, b] = pair(arg);
  const layout = sheetLayout(a.settings.parts.size, 5, 8);
  const forkTile = stateTiles(a, [a.fork.snapshot])[0];
  await encode(layout.width, layout.height, `${DIR}/stills/seed-${arg}-fork.png`, [sheetImage(layout, Array.from({ length: a.settings.tanks }, () => forkTile))]);
  const middle = a.snapshots[Math.floor(a.snapshots.length / 2) - 1] ?? a.snapshots[0];
  await encode(layout.width, layout.height, `${DIR}/stills/seed-${arg}-A-middle.png`, [sheetImage(layout, stateTiles(a, middle.tanks))]);
  await encode(layout.width, layout.height, `${DIR}/stills/seed-${arg}-A-end.png`, [sheetImage(layout, endTiles(a))]);
  await encode(layout.width, layout.height, `${DIR}/stills/seed-${arg}-B-end.png`, [sheetImage(layout, endTiles(b))]);
  // The commonest grown bodies of each tank at the end, drawn large: up to three outlines, each on a tenth or more of the grown bodies.
  const specimens = sheetLayout(36, 9, 8);
  for (const [label, run] of [['A', a], ['B', b]]) {
    const tiles = run.reads.at(-1).tanks.map((t) => specimenTiles(t.outlines.filter(([, k]) => k * 10 >= t.grown).slice(0, 3).map(([key]) => key), 36));
    await encode(specimens.width, specimens.height, `${DIR}/stills/seed-${arg}-${label}-bodies.png`, [sheetImage(specimens, tiles)]);
  }
} else if (mode === 'blind') {
  mkdirSync(`${DIR}/blind`, { recursive: true });
  for (const seed of arg.split(',')) {
    const [a, b] = pair(seed);
    for (const [run, out] of [[a, `run-${seed}`], [b, `control-${seed}`]]) {
      // The same drawing for both: the sheet at the end, 5 pixels a tile, 8 between tanks, nothing around it.
      const layout = sheetLayout(run.settings.parts.size, 5, 8);
      await encode(layout.width, layout.height, `${DIR}/blind/${out}.png`, [sheetImage(layout, endTiles(run))]);
    }
  }
} else {
  console.log('usage: node experiments/tape/film.mjs film <seed> [out.mp4] | stills <seed> | blind <seed,seed,...>');
  process.exit(2);
}
