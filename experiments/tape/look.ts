/**
 * Replay the tape: one Parts world run to a fork step, then sixteen copies of that state run on, differing only in
 * the salt of the copy-error draws (sheet A), or the same with descent cut (sheet B, `--control`).
 *
 *   deno run -A --no-lock experiments/tape/look.ts <seed> <steps> [--control] [settings as JSON]
 *
 * <steps> is how long each tank runs after the fork, a multiple of 6,000. Settings: `leadIn` (steps before the fork,
 * default 30,000), `tanks` (default 16), `frames` (false to save none), `parts` (Parts settings to change).
 *
 * Writes runs/ideas-2026-12-24/tape/seed-<n>.json, or control-seed-<n>.json: the settings, the fork state and a hash
 * of it (the two sheets of a seed must show the same hash), fifty reads of every tank, the end rule, the final
 * digests, and the sixteen states at five evenly spaced steps. Beside it, frames-*.bin.gz holds long exposures of
 * the bodies for the film. Throws if matter is ever off the books. A run file made under other settings is never
 * written over: the new run goes beside it as smoke-seed-<n>.json.
 */
import { EXPOSURE_SAMPLES, addExposure } from '../../apps/lab/src/tape/draw.ts';
import { endRule, mixDistance, readSheet, readTank, topOutline, type TankRead } from '../../apps/lab/src/tape/measure.ts';
import { FOUNDER, TANKS, fork, foundWorld, hostConfig, pack, stateHash, stepTank } from '../../apps/lab/src/tape/tape.ts';
import type { PartsWorld } from '../../apps/lab/src/parts/kernel.ts';

const control = Deno.args.includes('--control');
const rest = Deno.args.filter((a) => a !== '--control');
const seed = Number(rest[0]), steps = Number(rest[1]);
const settings = JSON.parse(rest[2] ?? '{}') as { leadIn?: number; tanks?: number; frames?: boolean; parts?: Record<string, number | boolean> };
const leadIn = settings.leadIn ?? 30000, tanks = settings.tanks ?? TANKS;
const READS = 50, FRAMES_PER_READ = 12, LEAD_FRAMES = 30;
if (!(seed >= 1) || !(steps >= 6000) || steps % 6000 !== 0) throw new Error('usage: look.ts <seed> <steps, a multiple of 6,000> [--control] [settings as JSON]');
if (!Number.isInteger(seed) || !Number.isInteger(leadIn) || leadIn < 0 || !Number.isInteger(tanks) || tanks < 2 || tanks > TANKS) throw new Error('seed, leadIn and tanks must be whole numbers, with two to sixteen tanks');
if (settings.parts && ('copySalt' in settings.parts || 'seed' in settings.parts || 'scramble' in settings.parts)) throw new Error('copySalt, seed and scramble are not settings of a run: the salt is the tank number, and the lead-in has none');
const interval = steps / READS, every = interval / FRAMES_PER_READ, sub = every / EXPOSURE_SAMPLES;
const saveFrames = settings.frames !== false;
if (saveFrames && leadIn < LEAD_FRAMES * every) throw new Error('the lead-in is too short for the frames before the fork');

const cfg = hostConfig(seed, settings.parts ?? {});
const dir = 'runs/ideas-2026-12-24/tape';
await Deno.mkdir(dir, { recursive: true });
// A run never writes over a saved run made under other settings (a short try-out after a long run, say): it is
// written beside it under a "smoke-" name.
const runSettings = { leadIn, steps, tanks, founder: FOUNDER, parts: cfg };
let name = `${control ? 'control-' : ''}seed-${seed}`;
try {
  const old = JSON.parse(await Deno.readTextFile(`${dir}/${name}.json`)) as { settings?: unknown };
  if (JSON.stringify(old.settings) !== JSON.stringify(runSettings)) {
    console.log(`${name}.json holds a run under other settings and is left alone; this run is written as smoke-${name}`);
    name = `smoke-${name}`;
  }
} catch (error) {
  if (!(error instanceof Deno.errors.NotFound)) throw error;
}
const checked = (w: PartsWorld) => { const r = w.census().residual; if (r !== 0) throw new Error(`matter off the books by ${r} at step ${w.step}`); };

// The lead-in: one world, nothing salted, nothing cut.
const lead = foundWorld(cfg);
const leadFrames: Uint8Array<ArrayBuffer>[] = [];
const filmFrom = leadIn - LEAD_FRAMES * every;
let exposure = new Uint8Array(lead.n);
while (lead.step < leadIn) {
  lead.stepOnce();
  checked(lead);
  const k = lead.step - filmFrom;
  if (saveFrames && k > 0 && k % sub === 0) {
    addExposure(exposure, lead);
    if (k % every === 0) { leadFrames.push(exposure); exposure = new Uint8Array(lead.n); }
  }
}
const at = lead.snapshot();
const forkRead = readTank(lead);
const forkHash = stateHash(lead);
console.log(`${name}: fork at step ${leadIn}, state ${forkHash}: ${forkRead.bodies} bodies, ${forkRead.grown} grown, ${forkRead.lines} families, ${forkRead.kind}, ${forkRead.programs} programs, commonest on ${forkRead.topProgramN}: ${forkRead.topProgram}`);

const worlds = Array.from({ length: tanks }, (_, i) => fork(cfg, at, i + 1));
const frames: Uint8Array<ArrayBuffer>[] = saveFrames ? Array.from({ length: steps / every }, () => new Uint8Array(tanks * lead.n)) : [];
const reads: { step: number; tanks: TankRead[]; sheet: ReturnType<typeof readSheet>; selfDistance: number }[] = [];
const tops: string[][] = [Array.from({ length: tanks }, () => topOutline(forkRead))];
const snapshots: { step: number; tanks: ReturnType<typeof pack>[] }[] = [];
let before: TankRead[] = worlds.map(() => forkRead);
reads.push({ step: 0, tanks: before, sheet: readSheet(before), selfDistance: 0 });

for (let r = 1; r <= READS; r++) {
  worlds.forEach((w, i) => {
    for (let s = 0; s < interval; s++) {
      stepTank(w, control);
      checked(w);
      const k = w.step - leadIn;
      if (saveFrames && k % sub === 0) addExposure(frames[Math.ceil(k / every) - 1]!.subarray(i * w.n, (i + 1) * w.n), w);
    }
  });
  const now = worlds.map(readTank), sheet = readSheet(now);
  const selfDistance = now.reduce((sum, t, i) => sum + mixDistance(t, before[i]!), 0) / tanks;
  reads.push({ step: r * interval, tanks: now, sheet, selfDistance });
  tops.push(now.map(topOutline));
  before = now;
  if (r % (READS / 5) === 0) snapshots.push({ step: r * interval, tanks: worlds.map((w) => pack(w.snapshot())) });
  const kinds = Object.entries(sheet.kinds).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${k}`).join(', ');
  console.log(`+${r * interval}: ${sheet.distinctTop} commonest outlines among ${tanks} tanks (largest group ${sheet.largestGroup}); unlike ${sheet.meanDistance.toFixed(2)} (least ${sheet.minDistance.toFixed(2)}), against itself one read back ${selfDistance.toFixed(2)}; ${kinds}; bodies ${Math.min(...now.map((t) => t.bodies))} to ${Math.max(...now.map((t) => t.bodies))}`);
}

const rule = endRule(tops);
console.log(`end rule: ${JSON.stringify(rule)}`);
let framesInfo: Record<string, number | string> | null = null;
if (saveFrames) {
  const file = `frames-${name}.bin.gz`;
  // Frames before the fork are the one lead-in tank, written once for every tank, so the file is all whole sheets.
  const all = [...leadFrames.flatMap((f) => Array.from({ length: tanks }, () => f)), ...frames];
  await Deno.writeFile(`${dir}/${file}`, ReadableStream.from(all).pipeThrough(new CompressionStream('gzip')));
  framesInfo = { file, every, samples: EXPOSURE_SAMPLES, leadFrames: leadFrames.length, forkFrames: frames.length, tanks, size: cfg.size };
}
await Deno.writeTextFile(`${dir}/${name}.json`, JSON.stringify({
  key: 'tape', sheet: control ? 'B' : 'A', seed, settings: runSettings,
  fork: { step: leadIn, stateHash: forkHash, read: forkRead, snapshot: pack(at) },
  reads, rule, frames: framesInfo,
  final: { digests: worlds.map((w) => w.digest()), stateHashes: worlds.map(stateHash) },
  snapshots,
}));
console.log(`${name}: wrote ${dir}/${name}.json`);
