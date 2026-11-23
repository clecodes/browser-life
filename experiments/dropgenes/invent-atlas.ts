/**
 * What can the five effect numbers do to form? Plants one kind with fixed numbers in every founder (no copy
 * errors) and runs each world for --steps; writes one sheet of the walls at the end, one cell per setting, and
 * prints a row per cell. A picture of the reachable forms, not a result.
 *
 *   deno run -A --no-lock experiments/dropgenes/invent-atlas.ts --steps 12000 --out runs/invent/atlas --cells '[[0,0,0,0,0],[0,0,0,512,0]]'
 *
 * --cells: a JSON list of [keep, build, hoard, spread, hop] in Q10 (-512..512). --cols: cells per row of the sheet.
 * --ovs: instead of --cells, a JSON list of config overrides, one world each with no planted kind (what a
 * rate does to form when it is changed everywhere).
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { DG_SCALE } from '../../apps/lab/src/dropgenes/kernel.ts';
import { foundInvent, inventConfig, inventReadouts, inventTracker, paintInvent } from '../../apps/lab/src/dropgenes/invent-view.ts';
import { writePng } from '../bodies/png.ts';

const args: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) args[Deno.args[i].replace(/^--/, '')] = Deno.args[i + 1];
const steps = Number(args.steps ?? 12000);
const size = Number(args.size ?? 64);
const seed = Number(args.seed ?? 1);
const scale = Number(args.scale ?? 3);
const cols = Number(args.cols ?? 9);
const out = args.out ?? 'runs/invent/atlas';
const ovs = args.ovs ? (JSON.parse(args.ovs) as Record<string, number>[]) : null;
const cells = ovs ? ovs.map(() => [0, 0, 0, 0, 0]) : (JSON.parse(args.cells) as number[][]);
const ov = JSON.parse(args.ov ?? '{}');

const pics: Uint8Array[] = [];
const rows: unknown[] = [];
for (let n = 0; n < cells.length; n++) {
  const eff = cells[n];
  const world = foundInvent(inventConfig({ seed, size, mut: 0, step: 0.125, neutral: false, overrides: { ...ov, ...(ovs ? ovs[n] : {}) } }));
  // Every --cells world gets the planted variant at the same dose, the all-zero cell included, so cells differ
  // only in the numbers. --ovs worlds plant nothing.
  // --pure 1: the cell's variant takes every founding copy, so it acts at full strength (planted beside the
  // founding copies it acts at about half).
  if (!ovs) {
    if ((args.pure ?? '0') !== '0') world.inventRecast(eff, 0, size);
    else world.inventPlant(eff, 2);
  }
  const tracker = inventTracker(world);
  let census = tracker.observe(0, world.W, world.T);
  let ended = 0;
  for (let s = 1; s <= steps; s++) {
    world.step();
    if (s % 50 === 0) {
      census = tracker.observe(s, world.W, world.T);
      tracker.totals.lifetimes.length = 0;
      tracker.totals.absorbedAges.length = 0;
      if (census.compartments.length === 0) {
        ended = s;
        break;
      }
    }
  }
  const r = inventReadouts(world, census);
  let wall = 0;
  for (let i = 0; i < world.nTiles; i++) wall += world.W[i];
  const form = new Uint8Array(world.nTiles * 4);
  const tint = new Uint8Array(world.nTiles * 4);
  paintInvent(world, form, tint);
  pics.push(form);
  const row = { eff, ov: ovs ? ovs[n] : undefined, compartments: r.compartments, meanArea: +r.meanArea.toFixed(1), maxArea: r.maxArea, wallPerTile: +(wall / world.nTiles / DG_SCALE).toFixed(3), parasiteShare: +r.parasiteShare.toFixed(3), plantedShare: +r.inventedShare.toFixed(3), fissions: tracker.totals.fissions, deaths: tracker.totals.deaths, ended };
  rows.push(row);
  console.log(JSON.stringify(row));
}

mkdirSync(out, { recursive: true });
const cell = size * scale;
const gap = 4;
const nRows = Math.ceil(cells.length / cols);
const Wpx = cols * cell + (cols - 1) * gap;
const Hpx = nRows * cell + (nRows - 1) * gap;
const sheet = new Uint8Array(Wpx * Hpx * 4).fill(255);
pics.forEach((img, n) => {
  const cx = (n % cols) * (cell + gap);
  const cy = Math.floor(n / cols) * (cell + gap);
  for (let y = 0; y < cell; y++) {
    for (let x = 0; x < cell; x++) {
      const src = (((y / scale) | 0) * size + ((x / scale) | 0)) * 4;
      const dst = ((cy + y) * Wpx + cx + x) * 4;
      sheet[dst] = img[src];
      sheet[dst + 1] = img[src + 1];
      sheet[dst + 2] = img[src + 2];
      sheet[dst + 3] = 255;
    }
  }
});
writePng(`${out}/sheet.png`, Wpx, Hpx, sheet);
writeFileSync(`${out}/rows.json`, JSON.stringify({ steps, seed, cells, rows }, null, 1));
console.log(`wrote ${out}/sheet.png`);
