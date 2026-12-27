/**
 * One line, filmed: both passes on one seed of the host (the Parts world, untouched).
 *
 *   deno run -A --no-lock experiments/longshot/look.ts <seed> <steps> [--control] [settings as JSON]
 *
 * Pass one runs the host and writes down every birth. The largest body alive at the end is traced back to a founder.
 * Pass two runs the same seed again and keeps a window around that one line, the same number of frames for each body
 * on it. It throws if the host's matter is ever off, if the line has a gap, or if the second pass ever differs from
 * the first.
 *
 * Writes into runs/ideas-2026-12-24/longshot/ :
 *   seed-<n>.json        (control-seed-<n>.json)       settings, the readouts, the line, about 50 points of the world
 *   shot-seed-<n>.json   (control-shot-seed-<n>.json)  the frames, for film.mjs
 *
 * The host has no way to save and reload a state, and this idea may not give it one. In place of saved states the
 * files hold the frames themselves, and fingerprints at six evenly spaced steps that any rerun of the seed can be held to.
 */
import { CROP_H, CROP_W, defaultLongshotConfig, hostConfig, packFrame, takeShot } from '../../apps/lab/src/longshot/kernel.ts';

const flags = Deno.args.filter((a) => a.startsWith('--'));
const rest = Deno.args.filter((a) => !a.startsWith('--'));
const seed = Number(rest[0]), steps = Number(rest[1]);
if (!Number.isInteger(seed) || !Number.isInteger(steps) || steps < 1) throw new Error('usage: look.ts <seed> <steps> [--control] [settings as JSON]');
const control = flags.includes('--control');
const cfg = { ...defaultLongshotConfig(seed), ...JSON.parse(rest[2] ?? '{}'), seed, steps, control };
const dir = new URL('../../runs/ideas-2026-12-24/longshot/', import.meta.url).pathname;
Deno.mkdirSync(dir, { recursive: true });
const name = `${control ? 'control-' : ''}seed-${seed}`;

const every = Math.max(1, Math.round(steps / 50));
const world: { step: number; bodies: number; cells: number; births: number; deaths: number }[] = [];
// The watcher is handed a copy of the host's totals, never the world.
const t0 = performance.now();
const shot = takeShot(cfg, {
  watch: (c) => {
    if (c.step % every !== 0 && c.step !== steps) return;
    world.push({ step: c.step, bodies: c.bodies, cells: c.cells, births: c.births, deaths: c.deaths });
  },
});
if (!shot) {
  Deno.writeTextFileSync(`${dir}${name}.json`, JSON.stringify({ settings: cfg, host: hostConfig(cfg), extinct: true, world }, null, 1));
  console.log(`${name}: the world is empty after ${steps} steps; there is no line to follow`);
  console.log(`${name}: done`);
  Deno.exit(0);
}

// Six of the first pass's fingerprints, at evenly spaced steps. The second pass matched every one it left.
const r = shot.readout;
const marks = [...shot.prints.keys()].sort((a, b) => a - b);
const prints: Record<string, string> = {};
for (let k = 1; k <= 6; k++) { const at = marks[Math.round((k * (marks.length - 1)) / 6)]!; prints[String(at)] = shot.prints.get(at)!; }

const pick = (n: number) => Array.from({ length: Math.min(n, shot.looks.length) }, (_, j) => Math.round((j * (shot.looks.length - 1)) / Math.max(1, Math.min(n, shot.looks.length) - 1)));
const series = pick(50).map((k) => {
  const q = shot.looks[k]!;
  return { link: k, id: q.id, step: q.to, cells: q.cells, motors: q.motors, program: q.program, outline: q.last };
});
Deno.writeTextFileSync(`${dir}${name}.json`, JSON.stringify({
  what: 'longshot: one line of the Parts world, followed from a founder to the largest body alive at the end',
  settings: cfg, host: hostConfig(cfg),
  readout: r,
  checks: {
    matter: 'the host residual was 0 at every step of both passes (a nonzero residual throws)',
    chain: `unbroken: ${shot.chain.length} links, each the daughter of the one before, each alive through its turn`,
    chainPrint: shot.chainPrint,
    fingerprintsCompared: shot.compared,
    finalFingerprint: shot.finalPrint,
    hostDigest: shot.hostDigest,
    prints,
  },
  census: shot.census,
  framesPerLink: shot.per,
  extent: shot.extent,
  series,
  world,
  line: shot.looks,
  sideLines: shot.sides,
}, null, 1));
Deno.writeTextFileSync(`${dir}${control ? 'control-' : ''}shot-seed-${seed}.json`, JSON.stringify({
  settings: cfg, per: shot.per, crop: [CROP_W, CROP_H], extent: shot.extent, stills: r.stillLinks, looks: shot.looks,
  frames: shot.frames.map(packFrame),
}));

const secs = ((performance.now() - t0) / 1000).toFixed(1);
console.log(`${name}: ${steps} steps, ${shot.census.bodies} bodies alive, ${shot.census.births} births; ${secs} s`);
console.log(`  line: ${r.links} links, ${shot.per} frames each, ${shot.frames.length} frames; ${shot.compared} fingerprints equal, final ${shot.finalPrint}`);
console.log(`  founder ${r.founder.program} (${r.founder.cells} cells, ${r.founder.motors} motors) -> last body ${r.descendant.program} (${r.descendant.cells} cells, ${r.descendant.motors} motors); ${r.founderToDescendant} cells differ; largest the body got ${shot.extent[0]} across, ${shot.extent[1]} down`);
console.log(`  programs that differ from the mother's ${r.programChanges}; looks the same as its mother at the end of its turn ${r.sameAsMother} of ${r.compared}; ${r.distinct} different outlines`);
console.log(`  host's grown outlines: same as mother's ${r.grown.same} of ${r.grown.compared}; ${r.grown.distinct} different among ${r.grown.known} known`);
console.log(`  ${r.stills.length} stills: ${r.order.distinct} different, machine ordering ${r.order.score.toFixed(2)} (chance ${r.order.chance.toFixed(2)})`);
console.log(`  side lines ${r.sideLines}, ended ${r.sideLinesEnded}`);
console.log(`${name}: done`);
