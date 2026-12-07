/**
 * Headless runner for the replicator prototypes (apps/lab/src/replicators). Node 24+ or Deno.
 *
 *   node experiments/replicators/run.ts --sim strands --condition evolve --seed 1 --out runs/replicators/strands/evolve-1
 *       one run: frames/, movie.mp4 (ffmpeg), sheet.png (8 frames, left to right, top to bottom, evenly spaced
 *       from step 0 to the last step), census.csv
 *   node experiments/replicators/run.ts --sim strands --packet --seeds 1,2,3 --out runs/replicators/strands/packet-r1
 *       the council packet: every condition on every seed (census + sheet; a movie for the first seed), the
 *       head-to-head assay for evolve and neutral on every seed, and summary.md
 *
 * --steps overrides the model's movie length. --no-movie skips frames and ffmpeg.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { CONDITIONS, type Condition, type SimDef } from '../../apps/lab/src/replicators/types.ts';
import { SIM_KEYS, type SimKey, loadSim } from '../../apps/lab/src/replicators/registry.ts';
import { encodePng } from '../bodies/png.ts';

const FRAMES = 240;
const SHEET = 8;
const ROWS = 60;

function args(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) out[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
  return out;
}

interface RunOut { rows: Record<string, number>[]; secs: number; conservedOk: boolean; digest: number }

function runOne(def: SimDef, condition: Condition, seed: number, steps: number, out: string, movie: boolean): RunOut {
  mkdirSync(out, { recursive: true });
  const sim = def.create(seed, condition);
  const px = new Uint8ClampedArray(sim.w * sim.h * 4);
  const start = sim.conserved();
  let conservedOk = true;
  const rows: Record<string, number>[] = [];
  const sheetFrames: Uint8Array[] = [];
  if (movie) { rmSync(`${out}/frames`, { recursive: true, force: true }); mkdirSync(`${out}/frames`); }
  const t0 = Date.now();
  let frame = 0, row = 0, sheet = 0;
  for (let s = 0; s <= steps; s++) {
    if (s > 0) sim.step();
    if (s * (ROWS - 1) >= row * steps) { rows.push({ step: s, ...sim.census() }); row++; if (sim.conserved() !== start) conservedOk = false; }
    const wantSheet = s * (SHEET - 1) >= sheet * steps;
    const wantFrame = movie && s * (FRAMES - 1) >= frame * steps;
    if (wantSheet || wantFrame) {
      sim.render(px);
      if (wantSheet) { sheetFrames.push(new Uint8Array(px)); sheet++; }
      if (wantFrame) { writeFileSync(`${out}/frames/f${String(frame).padStart(4, '0')}.png`, encodePng(sim.w, sim.h, new Uint8Array(px.buffer))); frame++; }
    }
  }
  const secs = (Date.now() - t0) / 1000;
  // Contact sheet: 4 columns, 2 rows, 6 px white gutters.
  const g = 6, cols = 4, rws = Math.ceil(sheetFrames.length / cols);
  const W = cols * sim.w + (cols + 1) * g, H = rws * sim.h + (rws + 1) * g;
  const sh = new Uint8Array(W * H * 4).fill(255);
  sheetFrames.forEach((f, i) => {
    const ox = g + (i % cols) * (sim.w + g), oy = g + Math.floor(i / cols) * (sim.h + g);
    for (let y = 0; y < sim.h; y++) sh.set(f.subarray(y * sim.w * 4, (y + 1) * sim.w * 4), ((oy + y) * W + ox) * 4);
  });
  writeFileSync(`${out}/sheet.png`, encodePng(W, H, sh));
  const keys = Object.keys(rows[0]);
  writeFileSync(`${out}/census.csv`, [keys.join(','), ...rows.map((r) => keys.map((k) => r[k]).join(','))].join('\n') + '\n');
  if (movie) {
    // Even dimensions for yuv420p; nearest-neighbour upscale small pictures so the movie is watchable.
    const scale = Math.max(1, Math.floor(720 / sim.h));
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '24', '-i', `${out}/frames/f%04d.png`, '-vf', `scale=${sim.w * scale}:${sim.h * scale}:flags=neighbor,pad=ceil(iw/2)*2:ceil(ih/2)*2`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', `${out}/movie.mp4`]);
    rmSync(`${out}/frames`, { recursive: true, force: true });
  }
  return { rows, secs, conservedOk, digest: sim.digest() };
}

const fmt = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(3));

async function main() {
  const a = args(process.argv.slice(2));
  const key = a.sim as SimKey;
  if (!SIM_KEYS.includes(key)) throw new Error(`--sim must be one of ${SIM_KEYS.join(', ')}`);
  if (!a.out) throw new Error('--out <dir> is required');
  const def = await loadSim(key);
  const steps = a.steps ? Number(a.steps) : def.movieSteps;
  if (!a.packet) {
    const condition = (a.condition ?? 'evolve') as Condition;
    if (!CONDITIONS.includes(condition)) throw new Error(`--condition must be one of ${CONDITIONS.join(', ')}`);
    const r = runOne(def, condition, Number(a.seed ?? 1), steps, a.out, a['no-movie'] !== 'true');
    const last = r.rows[r.rows.length - 1];
    console.log(`${key} ${condition} seed ${a.seed ?? 1}: ${steps} steps in ${r.secs.toFixed(1)} s; conserved ${r.conservedOk ? 'yes' : 'NO'}; digest ${r.digest.toString(16)}`);
    console.log(Object.entries(last).map(([k, v]) => `${k} ${fmt(v)}`).join('  '));
    return;
  }
  const seeds = (a.seeds ?? '1,2,3').split(',').map(Number);
  if (existsSync(`${a.out}/summary.md`)) throw new Error(`${a.out} already holds a packet; pick a fresh --out`);
  mkdirSync(a.out, { recursive: true });
  const md: string[] = [`# ${def.title} (${key}): council packet`, '', def.summary, '', `Steps per run: ${steps}. Seeds: ${seeds.join(', ')}. Each sheet.png holds ${SHEET} frames, left to right then top to bottom, evenly spaced from step 0 to step ${steps}.`, '', 'Legend: ' + def.legend.map((l) => `${l.colour} = ${l.label}`).join('; ') + '.', ''];
  let allConserved = true;
  for (const condition of CONDITIONS) for (const seed of seeds) {
    const dir = `${a.out}/${condition}-${seed}`;
    const r = runOne(def, condition, seed, steps, dir, seed === seeds[0] && a['no-movie'] !== 'true');
    allConserved &&= r.conservedOk;
    const keys = Object.keys(r.rows[0]).filter((k) => k !== 'step');
    md.push(`## ${condition}, seed ${seed}`, '', `Files: ${condition}-${seed}/census.csv, ${condition}-${seed}/sheet.png. Matter conserved: ${r.conservedOk ? 'yes' : 'NO'}.`, '', `| step | ${keys.join(' | ')} |`, `|${'---|'.repeat(keys.length + 1)}`);
    const at = [...new Set([0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * (r.rows.length - 1))))];
    for (const i of at) md.push(`| ${r.rows[i].step} | ${keys.map((k) => fmt(r.rows[i][k])).join(' | ')} |`);
    md.push('');
    console.log(`${condition} seed ${seed} done in ${r.secs.toFixed(1)} s`);
  }
  if (steps !== def.movieSteps) {
    // The assay grows its own stock for the model's movie length, so it would not match runs of another length.
    md.push('## Head-to-head assay', '', `Not run: these runs are ${steps} steps and the assay is defined at the model's own ${def.movieSteps}.`, '', `Matter conserved in every run: ${allConserved ? 'yes' : 'NO'}.`, '');
    writeFileSync(`${a.out}/summary.md`, md.join('\n'));
    console.log(`packet written to ${a.out} (no assay: --steps differs from the model's movie length)`);
    return;
  }
  md.push('## Head-to-head assay', '', 'End-of-run stock against founder stock, half and half in a fresh world, variation off. `share` is the fraction of replicator material descended from the end-of-run half (0.5 = no advantage).', '', '| condition | seed | share | note |', '|---|---|---|---|');
  const assay: { condition: string; seed: number; share: number; note: string }[] = [];
  for (const condition of ['evolve', 'neutral'] as const) for (const seed of seeds) {
    const r = def.assay(seed, condition);
    assay.push({ condition, seed, ...r });
    md.push(`| ${condition} | ${seed} | ${Number.isNaN(r.share) ? 'not available' : r.share.toFixed(3)} | ${r.note} |`);
    console.log(`assay ${condition} seed ${seed}: share ${r.share.toFixed(3)}`);
  }
  md.push('', `Matter conserved in every run: ${allConserved ? 'yes' : 'NO'}.`, '');
  writeFileSync(`${a.out}/assay.json`, JSON.stringify(assay, null, 2) + '\n');
  writeFileSync(`${a.out}/summary.md`, md.join('\n'));
  console.log(`packet written to ${a.out}`);
}

main();
