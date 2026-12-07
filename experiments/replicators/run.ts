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
 *   node experiments/replicators/run.ts --sim builders --triptych --seed 1 --out runs/replicators/builders/triptych-1
 *       the three conditions side by side in family colours (every replicator in the colour of its family; a new
 *       family takes its parent's colour moved a step), each with its river of family shares and one trait over time
 *   node experiments/replicators/run.ts --sim builders --race --seed 1 --out runs/replicators/builders/race-1
 *       the head-to-head assay as a movie: the first contest world of the evolve assay beside that of the neutral
 *       assay, end-of-run stock in orange and founder stock in blue
 *       (both need a world with a family view / a race; both write movie.mp4 and still-0..3.png)
 *   node experiments/replicators/run.ts --sim strands --closeup --seed 1 --out runs/replicators/strands/closeup-1
 *       one replicator close up at one step per frame, the founder beside the end of the evolve run (strands only)
 *
 * --steps overrides the model's movie length. --no-movie skips frames and ffmpeg (the three view modes then write
 * only their stills).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { CONDITIONS, type Condition, type SimDef } from '../../apps/lab/src/replicators/types.ts';
import { SIM_KEYS, type SimKey, loadSim } from '../../apps/lab/src/replicators/registry.ts';
import { encodePng } from '../bodies/png.ts';
import { CONDITION_LABEL, FamilyPane, Picture, RacePane, ViewPane, familyPaneHeight, racePaneHeight, viewPaneHeight } from './pane.ts';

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

/** Step several panes' worlds in lockstep and write the composed frames as movie.mp4 plus four stills. */
function film(out: string, panes: (FamilyPane | RacePane | ViewPane)[], height: number, steps: number, movie: boolean, frames = FRAMES, fps = 24): void {
  mkdirSync(out, { recursive: true });
  frames = Math.min(frames, steps + 1); // a short run has fewer frames than a movie's usual count
  for (let i = 0; i < 4; i++) rmSync(`${out}/still-${i}.png`, { force: true });
  rmSync(`${out}/frames`, { recursive: true, force: true }); if (movie) mkdirSync(`${out}/frames`);
  const gap = 8, pw = panes[0].sim.w;
  const W = panes.length * pw + (panes.length - 1) * gap, H = height + (height & 1);
  let frame = 0;
  for (let s = 0; s <= steps; s++) {
    if (s > 0) for (const p of panes) p.sim.step();
    if (s * (frames - 1) < frame * steps) continue;
    const pic = new Picture(W + (W & 1), H);
    panes.forEach((p, i) => { p.sample(); p.draw(pic, i * (pw + gap)); });
    const png = encodePng(pic.w, pic.h, pic.px);
    if (movie) writeFileSync(`${out}/frames/f${String(frame).padStart(4, '0')}.png`, png);
    const still = [Math.round(frames / 4), Math.round(frames / 2), Math.round((3 * frames) / 4), frames - 1].indexOf(frame);
    if (still >= 0) writeFileSync(`${out}/still-${still}.png`, png);
    frame++;
  }
  if (!movie) return;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', `${out}/frames/f%04d.png`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', `${out}/movie.mp4`]);
  rmSync(`${out}/frames`, { recursive: true, force: true });
}

function triptych(def: SimDef, seed: number, steps: number, out: string, movie: boolean): void {
  if (!def.headline) throw new Error(`${def.key} has no family view`);
  const panes = CONDITIONS.map((c) => new FamilyPane(def.create(seed, c), `${def.title} - ${c}`, CONDITION_LABEL[c], def.headline!, steps));
  film(out, panes, familyPaneHeight(panes[0].sim), steps, movie);
  console.log(`${def.key} triptych seed ${seed}: ${out}/movie.mp4; mean ${def.headline.label.toLowerCase()} at the end: ${panes.map((p) => `${p.title.split(' - ')[1]} ${fmt(p.mean())}`).join(', ')}; digests ${panes.map((p) => p.sim.digest().toString(16)).join(' ')}`);
}

function race(def: SimDef, seed: number, out: string, movie: boolean): void {
  if (!def.race || !def.raceSteps) throw new Error(`${def.key} has no race view`);
  const panes = (['evolve', 'neutral'] as const).map((c) => {
    const src = def.create(seed, c);
    for (let s = 0; s < def.movieSteps; s++) src.step();
    const world = def.race!(src, seed);
    if (!world) throw new Error(`${def.key} ${c} seed ${seed}: the run left no stock to plant, so there is no race (and no assay contest)`);
    return new RacePane(world, `Race: end-of-run stock (orange) vs founder (blue)`, c === 'evolve' ? 'STOCK FROM THE RUN WHERE MISTAKES MATTER' : 'CONTROL: STOCK FROM THE RUN WHERE THEY DO NOT', def.raceSteps!);
  });
  film(out, panes, racePaneHeight(panes[0].sim), def.raceSteps, movie);
  console.log(`${def.key} race seed ${seed}: ${out}/movie.mp4; orange share at the end: evolve stock ${fmt(panes[0].sim.census().evolvedShare)}, neutral stock ${fmt(panes[1].sim.census().evolvedShare)}`);
}

/** One replicator close up, one step per frame: the founder at the start beside what the run holds at the end. */
function closeup(def: SimDef, seed: number, steps: number, out: string, movie: boolean): void {
  if (!def.closeup) throw new Error(`${def.key} has no close-up view`);
  const at = (t: number) => { const sim = def.create(seed, 'evolve'); for (let s = 0; s < t; s++) sim.step(); return sim; };
  const early = at(0), late = at(steps);
  const panes = [new ViewPane(early, def.closeup(early, at(0)), `${def.title}: one strand copying, step 0`, 'THE FOUNDER'), new ViewPane(late, def.closeup(late, at(steps)), `Step ${steps}`, 'WHAT EVOLVED')];
  const frames = 432; // twelve tides at one step per frame
  film(out, panes, viewPaneHeight(panes[0].view), frames - 1, movie, frames, 12);
  console.log(`${def.key} close-up seed ${seed}: ${out}/movie.mp4`);
}

const fmt = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(3));

async function main() {
  const a = args(process.argv.slice(2));
  const key = a.sim as SimKey;
  if (!SIM_KEYS.includes(key)) throw new Error(`--sim must be one of ${SIM_KEYS.join(', ')}`);
  if (!a.out) throw new Error('--out <dir> is required');
  const def = await loadSim(key);
  const steps = a.steps ? Number(a.steps) : def.movieSteps;
  const movie = a['no-movie'] !== 'true';
  if (a.triptych) return triptych(def, Number(a.seed ?? 1), steps, a.out, movie);
  if (a.race) return race(def, Number(a.seed ?? 1), a.out, movie);
  if (a.closeup) return closeup(def, Number(a.seed ?? 1), steps, a.out, movie);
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
