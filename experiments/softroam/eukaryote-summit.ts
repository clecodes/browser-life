/**
 * Unscored, 120,000-step feasibility and slope tests. From the repository root:
 * deno run -A --no-lock experiments/softroam/eukaryote-summit.ts diffusion 8 1 mixed tide
 * Repeat with "control" instead of "mixed" to check founder survival.
 * Each mixed dish starts at 60 free specks + 60 feed/swim outers with
 * one light and one recovery specialist each. Count the intact phenotype,
 * not simply descendants of the outer, and print both kinds separately.
 * For a slope test use slow, leaker, one, two in place of mixed. Only
 * "founders" is mutating, a visual observation with no assigned score.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { HABITATS, type CompartmentRules } from '../../apps/lab/src/softroam/compartments.ts';
import { isStage, speckOptions, paintSpecks, markers } from '../../apps/lab/src/softroam/eukaryote.ts';
import { foundSoftRoam } from '../../apps/lab/src/softroam/view.ts';
import { writePng } from '../bodies/png.ts';

const [name, places, key, prep, trial = 'tide'] = Deno.args;
if (!/^[a-z0-9-]+$/.test(trial)) throw new Error('Use a short trial name');
if (prep !== 'mixed' && prep !== 'control' && prep !== 'founders' && !isStage(prep)) throw new Error('Unknown preparation');
const room = Number(places), seed = Number(key);
if (!Object.hasOwn(HABITATS, trial)) throw new Error('Unknown habitat');
const rules: CompartmentRules = { ...HABITATS[trial], exchange: name as CompartmentRules['exchange'], room };
const opts = speckOptions(seed, prep, rules);
const w = foundSoftRoam(opts);
const p = w.compartments!;
const end = 120000;
const out = 'runs/softroam/eukaryote';
mkdirSync(out, { recursive: true });
const label = [trial, name, 'r' + room, 's' + seed, prep].join('-');
const picture = out + '/' + label + '.png';
const frames = [0, 100, 500, 2000, 10000, 40000, 80000, end];
const scale = 5, side = w.size * scale;
const strip = new Uint8Array((side + 2) * frames.length * side * 4).fill(255);

function count(cells: number) {
  let both = 0, paired5 = 0, light = 0, recover = 0, outer = 0, freeLight = 0, freeRecover = 0;
  const families = [0, 0], intact = [0, 0];
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c] || p.hostCid[c]) continue;
    if (isStage(prep) && p.founder[c] <= 120) {
      const side = 1 - (p.founder[c] % 2);
      families[side]++;
      const list = p.members.get(c) ?? [];
      const needsLight = prep !== 'slow' || side === 1;
      const needsRecovery = prep === 'two' && side === 1;
      if ((!needsLight || list.some(g => p.jobs[4 * g + 1] === 16)) &&
          (!needsRecovery || list.some(g => p.jobs[4 * g + 2] === 16))) intact[side]++;
    }
    if (p.jobs[c * 4 + 1] === 16) freeLight++;
    if (p.jobs[c * 4 + 2] === 16) freeRecover++;
    if (p.jobs[c * 4] !== 10 || p.jobs[c * 4 + 3] !== 6) continue;
    outer++;
    let l = -1, r = -1;
    for (const g of p.members.get(c) ?? []) {
      if (p.jobs[g * 4 + 1] === 16) l = Math.max(l, p.passed[g]);
      if (p.jobs[g * 4 + 2] === 16) r = Math.max(r, p.passed[g]);
    }
    if (l >= 0) light++;
    if (r >= 0) recover++;
    if (Math.min(l, r) >= 0) both++;
    if (Math.min(l, r) >= 5) paired5++;
  }
  return { step: w.step, cells, outer, light, recover, both, paired5, freeLight, freeRecover, carrying: p.members.size,
    ...(isStage(prep) ? { families, intact } : {}) };
}

const rows: ReturnType<typeof count>[] = [];
let lastBoth = 0, maxBoth = 0, maxPaired5 = 0, minBoth = Infinity;
let turnovers = 0, deaths = 0, previous = w.census().cells;
const started = performance.now();
const observations = [];
let two = 0, neither = 0, previousIntact = new Set<number>();
for (let t = 0; t <= end; t++) {
  if (t) w.stepOnce();
  const census = w.census();
  if (census.residual !== 0 || census.largest > 1) throw new Error('Matter or plan changed at step ' + t);
  turnovers += (census.cellDeaths - deaths) / Math.max(1, previous);
  deaths = census.cellDeaths;
  previous = census.cells;
  // For non-pair trials there is no prepared-pair endpoint. Sample the
  // pictured population, but check the matter ledger on every single step.
  if (prep !== 'mixed' && t % 100 !== 0 && t !== 10 && t !== 50) continue;
  const row = count(census.cells);
  if (prep === 'mixed' && (row.both || previousIntact.size)) {
    const intact = new Set<number>();
    for (const [h, list] of p.members) {
      if (p.jobs[h * 4] === 10 && list.some(g => p.jobs[g * 4 + 1] === 16) && list.some(g => p.jobs[g * 4 + 2] === 16))
        intact.add(w.cid[h]);
    }
    for (const child of w.events.births) {
      const id = w.cid[child], parent = p.parents[id];
      if (!previousIntact.has(parent)) continue;
      if (intact.has(parent) && intact.has(id)) two++;
      if (!intact.has(parent) && !intact.has(id)) neither++;
    }
    previousIntact = intact;
  }
  if (row.both) lastBoth = t;
  minBoth = Math.min(minBoth, row.both);
  maxBoth = Math.max(maxBoth, row.both);
  maxPaired5 = Math.max(maxPaired5, row.paired5);
  if (t % 100 === 0 || t === 10 || t === 50) {
    w.checkInvariants();
    rows.push(row);
  }
  const k = frames.indexOf(t);
  if (k >= 0) {
    const marks = markers(w, 1);
    const byDepth = marks.filter(m => m.host).sort((a, b) => b.passed - a.passed);
    const best = byDepth[0]?.host ?? marks.reduce((id, m) => m.generation > (id?.generation ?? -1) ? m : id, marks[0])?.id;
    const sample = marks.filter(m => m.host === best || m.id === best);
    const summary = { step: t, cells: row.cells, both: row.both, outer: row.outer, paired5: row.paired5,
      carrying: row.carrying, inside: byDepth.length, maxPassed: byDepth[0]?.passed ?? 0, founders: new Set(marks.map(m => m.founder)).size,
      ...(isStage(prep) ? { predecessorThenCandidate: row.families, intact: row.intact } : {}),
      generation: Math.max(0, ...marks.map(m => m.generation)), innerBirths: p.innerBirths,
      jobs: [0, 1, 2, 3].map(j => marks.filter(m => m.jobs[j] > 8).length), residual: census.residual };
    console.log(label, JSON.stringify(summary));
    observations.push({ ...summary, sample, lines: sample.map(m => p.ancestry(m.id)), digest: w.digest().toString(16) });
    const px = new Uint8Array(side * side * 4);
    paintSpecks(w, scale, 1, px);
    for (let y = 0; y < side; y++) strip.set(px.subarray(y * side * 4, (y + 1) * side * 4),
      4 * (side + 2) * (y * frames.length + k));
  }
}
writePng(picture, (side + 2) * frames.length, side, strip);
const final = rows[rows.length - 1], gate = rows.find(r => r.step === 10000)!;
const result = {
  label, seed, prep, steps: end, rules, mutations: w.cfg.mut, planMut: w.cfg.planMut,
  initial: rows[0], gate, final, minBoth, maxBoth, maxPaired5, lastBoth, two, neither,
  innerBirths: p.innerBirths, partitions: p.partitions, freed: p.freed, swallowed: p.swallowed,
  digest: w.digest().toString(16), residual: 0, turnovers: +turnovers.toFixed(2), picture,
  seconds: +((performance.now() - started) / 1000).toFixed(1),
  verdict: isStage(prep) ? 'slope comparison' : prep === 'founders' ? 'unscored observation' : prep === 'control' ? (gate.cells && final.cells ? 'founders live' : 'extinct') :
    (gate.both >= rows[0].both && final.both >= rows[0].both ? 'held' : 'failed'),
};
writeFileSync(out + '/' + label + '.json', JSON.stringify({ result, opts, frames, rows, observations }, null, 1));
const series = rows.filter(r => [0, 100, 500, 1000, 2000, 5000, end].includes(r.step));
console.log(label, 'step=' + series.map(r => r.step), 'cells=' + series.map(r => r.cells),
  'intact=' + series.map(r => r.both), 'residual=0');
console.log(JSON.stringify(result));
