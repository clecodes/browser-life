/**
 * A look at an INVENT world (variants of the one gene that carry their own effect; see dgInventTables in the kernel): runs one
 * world, prints a row and the live kinds every --report steps, and writes one picture sheet with a column per
 * --frames steps. Top row: the walls alone (form). Bottom row: the same walls coloured by the variant with most
 * copies on each tile (paint): grey = the founding variant; pink is the parasite.
 *
 *   deno run -A --no-lock experiments/dropgenes/invent-look.ts --seed 1 --steps 60000 --mut 0.001 --out runs/invent/a
 *
 * Options: --seed, --steps, --size (64), --cap (64), --slots (15), --mut (copy-error chance, 0.0001), --step (0.125),
 * --neutral 1 (effects read as 0), --mutPar (1e-5), --report (5000), --frames (steps between columns; default
 * steps / 6), --scale (4), --ov '{json}' (config overrides), --out dir.
 * A probe, not an experiment runner: no arms, no summary file beyond rows.json.
 */

import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { type DropGenesConfig } from '../../apps/lab/src/dropgenes/kernel.ts';
import { INVENT_CENSUS_EVERY, foundInventPlants, foundInventStart, inventConfig, type InventPlant, type InventStart, inventReadouts, inventTracker, paintInvent } from '../../apps/lab/src/dropgenes/invent-view.ts';
import { writePng } from '../bodies/png.ts';

const args: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) args[Deno.args[i].replace(/^--/, '')] = Deno.args[i + 1];
const num = (k: string, d: number) => (args[k] === undefined ? d : Number(args[k]));

const size = num('size', 64);
const steps = num('steps', 60000);
const report = num('report', 5000);
const framesEvery = num('frames', Math.max(50, Math.round(steps / 6 / 50) * 50));
const scale = num('scale', 4);
const out = args.out ?? 'runs/invent/look';
const overrides = JSON.parse(args.ov ?? '{}') as Partial<DropGenesConfig>;
if (args.mutPar !== undefined) Object.assign(overrides, { mutPar: Number(args.mutPar) });
if (args.cap !== undefined) Object.assign(overrides, { capPerTile: Number(args.cap) });
if (args.slots !== undefined) Object.assign(overrides, { inventSlots: Number(args.slots) });
const cfg = inventConfig({ seed: num('seed', 1), size, mut: num('mut', 1e-4), step: num('step', 0.125), neutral: (args.neutral ?? '0') !== '0', move: num('move', 0), overrides });
// --plant: a JSON list of { eff, from, to } (columns as fractions of the width) instead of a named --start.
const world = args.plant ? foundInventPlants(cfg, JSON.parse(args.plant) as InventPlant[]) : foundInventStart(cfg, (args.start ?? 'founder') as InventStart);
const movie = args.movie !== undefined ? Number(args.movie) : 0;
let movieN = 0;
const tracker = inventTracker(world);

function paint(): { form: Uint8Array; tint: Uint8Array } {
  const form = new Uint8Array(world.nTiles * 4);
  const tint = new Uint8Array(world.nTiles * 4);
  paintInvent(world, form, tint);
  return { form, tint };
}

const columns: { form: Uint8Array; tint: Uint8Array }[] = [];
const rows: unknown[] = [];
const t0 = performance.now();
let lastCensus = tracker.observe(0, world.W, world.T);

// How far the wall picture moved over the last LAG steps: the shift (east, south, within +-8 tiles) at which the
// wall now best matches the wall then; and the share of gene copies (parasite left out) on tiles with full wall.
const LAG = num('lag', 200);
if (cfg.inventMove !== undefined && !(LAG > 0 && LAG < report)) throw new Error(`--lag ${LAG} must be above 0 and below --report ${report}`);
let then: Uint32Array | null = null;
let shift = { east: 0, south: 0, match: 0 };
function measureShift(): void {
  if (!then) return;
  let best = -1;
  for (let dy = -8; dy <= 8; dy++) {
    for (let dx = -8; dx <= 8; dx++) {
      let sum = 0;
      for (let y = 0; y < size; y++) {
        const y2 = ((y + dy + size) % size) * size;
        for (let x = 0; x < size; x++) sum += Math.min(then[y * size + x], world.W[y2 + ((x + dx + size) % size)]);
      }
      // On a tie the smaller move wins, so two like pictures read as no move.
      if (sum > best || (sum === best && Math.abs(dx) + Math.abs(dy) < Math.abs(shift.east) + Math.abs(shift.south))) {
        best = sum;
        shift = { east: dx, south: dy, match: 0 };
      }
    }
  }
  let total = 0;
  for (let i = 0; i < world.nTiles; i++) total += then[i];
  shift.match = total > 0 ? best / total : 0;
}
function genesInside(): number {
  const S = world.p.species;
  const full = Math.round(cfg.gateHi * 1024);
  let all = 0;
  let inside = 0;
  for (let i = 0; i < world.nTiles; i++) {
    let c = world.T[i * S];
    for (let s = 2; s < S; s++) c += world.T[i * S + s];
    all += c;
    if (world.W[i] >= full) inside += c;
  }
  return all > 0 ? inside / all : 0;
}

function row(): void {
  const r = { ...inventReadouts(world, lastCensus), fissions: tracker.totals.fissions, deaths: tracker.totals.deaths, residual: (world.totalMatter() - world.initTotalMatter).toString(), shift: { ...shift, lag: LAG }, genesInside: genesInside() };
  const kinds = r.kinds;
  rows.push(r);
  const f = (v: number) => (v / 1024).toFixed(2).padStart(5);
  console.log(
    `step ${String(r.step).padStart(7)}  comps ${String(r.compartments).padStart(3)}  area ${r.meanArea.toFixed(1).padStart(5)} (max ${String(r.maxArea).padStart(4)})  par ${r.parasiteShare.toFixed(3)}  inv ${r.inventedShare.toFixed(3)}  fis ${r.fissions} dth ${r.deaths}  made ${r.made} blocked ${r.blocked}  res ${r.residual}  ${((performance.now() - t0) / 1000).toFixed(0)}s`,
  );
  if (cfg.inventMove !== undefined) console.log(`    wall moved ${shift.east} east, ${shift.south} south over the last ${LAG} steps (match ${shift.match.toFixed(2)}); gene copies on full wall ${r.genesInside.toFixed(3)}`);
  console.log(`    founding variant leads ${r.founderLeads} of ${r.compartments}  (mean size ${r.founderLeadArea.toFixed(1)})`);
  for (const k of kinds.filter((k) => k.leads > 0 || k.carriers > 1).sort((x, y) => y.copies - x.copies)) {
    console.log(`    variant ${String(k.id).padStart(6)} (from ${String(k.parent).padStart(6)}, step ${String(k.bornStep).padStart(6)})  keep ${f(k.eff[0])} build ${f(k.eff[1])} hoard ${f(k.eff[2])} spread ${f(k.eff[3])} hop ${f(k.eff[4])}${cfg.inventMove !== undefined ? ` east ${f(k.eff[5])} south ${f(k.eff[6])} chase ${f(k.eff[7])}` : ''}  copies ${String(k.copies).padStart(6)}  carriers ${String(k.carriers).padStart(3)}  leads ${String(k.leads).padStart(3)}  size ${k.leadArea.toFixed(1)}`);
  }
}

// --movie N: a numbered picture every N steps (form on the left, paint on the right) under <out>/frames, for a time-lapse.
function movieFrame(): void {
  const { form, tint } = paint();
  const cell = size * scale;
  const gap = 8;
  const Wpx = 2 * cell + gap;
  const img = new Uint8Array(Wpx * cell * 4).fill(255);
  [form, tint].forEach((src, k) => {
    for (let y = 0; y < cell; y++) {
      for (let x = 0; x < cell; x++) {
        const a = (((y / scale) | 0) * size + ((x / scale) | 0)) * 4;
        const b = (y * Wpx + k * (cell + gap) + x) * 4;
        img[b] = src[a];
        img[b + 1] = src[a + 1];
        img[b + 2] = src[a + 2];
        img[b + 3] = 255;
      }
    }
  });
  writePng(`${out}/frames/f${String(movieN++).padStart(5, '0')}.png`, Wpx, cell, img);
}
if (movie > 0) {
  // Frames are numbered from 0, so pictures left by an earlier run would be encoded after this one's.
  if (existsSync(`${out}/frames`) && readdirSync(`${out}/frames`).length > 0) throw new Error(`${out}/frames already holds pictures; choose another --out`);
  mkdirSync(`${out}/frames`, { recursive: true });
  movieFrame();
}

columns.push(paint());
row();
for (let s = 1; s <= steps; s++) {
  world.step();
  if (movie > 0 && s % movie === 0) movieFrame();
  if (s % INVENT_CENSUS_EVERY === 0) {
    lastCensus = tracker.observe(s, world.W, world.T);
    tracker.totals.lifetimes.length = 0;
    tracker.totals.absorbedAges.length = 0;
  }
  if (s % report === report - LAG) then = world.W.slice();
  if (s % report === 0) measureShift();
  if (s % framesEvery === 0) columns.push(paint());
  if (s % report === 0) row();
  if (s % 50 === 0 && lastCensus.compartments.length === 0) {
    console.log(`no compartment left at step ${s}`);
    if (s % report !== 0) row();
    columns.push(paint());
    break;
  }
}

mkdirSync(out, { recursive: true });
const cell = size * scale;
const gap = 4;
const Wpx = columns.length * cell + (columns.length - 1) * gap;
const Hpx = 2 * cell + gap;
const sheet = new Uint8Array(Wpx * Hpx * 4).fill(255);
columns.forEach((col, ci) => {
  [col.form, col.tint].forEach((img, ri) => {
    for (let y = 0; y < cell; y++) {
      for (let x = 0; x < cell; x++) {
        const src = (((y / scale) | 0) * size + ((x / scale) | 0)) * 4;
        const dst = ((ri * (cell + gap) + y) * Wpx + ci * (cell + gap) + x) * 4;
        sheet[dst] = img[src];
        sheet[dst + 1] = img[src + 1];
        sheet[dst + 2] = img[src + 2];
        sheet[dst + 3] = 255;
      }
    }
  });
});
writePng(`${out}/sheet.png`, Wpx, Hpx, sheet);
writeFileSync(`${out}/rows.json`, JSON.stringify({ cfg, framesEvery, rows }, null, 1));
console.log(`wrote ${out}/sheet.png (${columns.length} columns, one per ${framesEvery} steps) and rows.json`);
