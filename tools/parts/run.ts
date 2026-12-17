/**
 * Parts probe, step 3: identical founders, heredity on, and a readout of who is alive and how they feed.
 *
 *   node tools/parts/run.ts seed=1 steps=40000 every=5000 founder=P founders=60 [drift=128] [mut=26] [scramble] [nogrip]
 *                           [freeze=20000] [json=out.jsonl] [key=value ...any config number]
 *
 * freeze=N turns copy errors off from step N, to see whether what arose lasts without new variation.
 */
import { appendFileSync } from 'node:fs';
import { KIND_PLAIN, PartsWorld, defaultPartsConfig, hash4, programFrom, type PartsConfig } from '../../apps/lab/src/parts/kernel.ts';
import { HeredityTally, readout } from '../../apps/lab/src/parts/measure.ts';

const args = new Map(process.argv.slice(2).map((a) => { const i = a.indexOf('='); return i < 0 ? [a, '1'] : [a.slice(0, i), a.slice(i + 1)]; }));
const num = (k: string, d: number) => (args.has(k) ? Number(args.get(k)) : d);
const seed = num('seed', 1), steps = num('steps', 40000), every = num('every', 5000), founders = num('founders', 60), freeze = num('freeze', -1);
const founder = args.get('founder') ?? 'P';
const cfg: PartsConfig = { ...defaultPartsConfig(seed) };
for (const [k, v] of args) if (k in cfg && typeof (cfg as unknown as Record<string, unknown>)[k] === 'number') (cfg as unknown as Record<string, number>)[k] = Number(v);
if (args.has('drift')) cfg.driftShare = num('drift', 128);
if (args.has('scramble')) cfg.scramble = true;
if (args.has('nogrip')) cfg.noGrip = true;
if (args.has('nosweep')) cfg.noSweep = true;
if (args.has('still')) cfg.still = num('still', 1);

const w = new PartsWorld(cfg);
const tally = new HeredityTally();
tally.attach(w);
// Several founders, separated by commas, are dealt in turn.
const kinds = founder.split(',');
for (let i = 0; i < founders; i++) w.found(hash4(seed, i, 1, 90) % cfg.size, hash4(seed, i, 2, 90) % cfg.size, programFrom(kinds[i % kinds.length]!));
console.log(`# parts run: seed ${seed}, founder "${founder}" x ${w.bodies.length}, drift share ${cfg.driftShare}/256, mut ${cfg.mut}/256${cfg.scramble ? ', scrambled' : ''}${cfg.noGrip ? ', no grip' : ''}${freeze >= 0 ? `, copy errors off from ${freeze}` : ''}`);

for (let s = 0; s < steps; s++) {
  if (s === freeze) cfg.mut = 0;
  w.stepOnce();
  if ((s + 1) % every !== 0 && s + 1 !== steps) continue;
  const c = w.census();
  if (c.residual !== 0) throw new Error(`matter not conserved at step ${c.step}: ${c.residual}`);
  const r = readout(w);
  const l = r.living;
  console.log(`\nstep ${r.step}: ${r.bodies} bodies (${r.adults} grown), ${r.cells} cells, ${r.meanCells.toFixed(1)} cells per body, program ${r.meanProgram.toFixed(1)} long, ${r.lines} lines, ${r.distinct} outlines`);
  console.log(`  living: ground ${l.ground}, drift ${l.drift}, grip ${l.grip}, mixed ${l.mixed} | with a motor ${r.motile}, with a pocket ${r.pocketed} | food on ground ${c.ground}, drifting ${c.drift}, reservoir ${c.reservoir}`);
  for (const sh of r.shapes) console.log(`  ${String(sh.n).padStart(4)} x ${sh.rows.join(' / ')}   [${sh.living}]   ${sh.program}`);
  // Grown bodies split by build: with a motor or without, and what each group has eaten so far.
  const split = { motor: { n: 0, ground: 0, drift: 0, grip: 0 }, sessile: { n: 0, ground: 0, drift: 0, grip: 0 } };
  for (const b of w.bodies) {
    if (b.adultShape === null) continue;
    const g = b.kinds.every((k) => k === KIND_PLAIN) ? split.sessile : split.motor;
    g.n++; g.ground += b.intake[0]; g.drift += b.intake[1]; g.grip += b.intake[2];
  }
  console.log(`  grown with a motor ${split.motor.n} (ate ground ${split.motor.ground}, drift ${split.motor.drift}) | without ${split.sessile.n} (ground ${split.sessile.ground}, drift ${split.sessile.drift})`);
  if (args.has('json')) appendFileSync(args.get('json')!, JSON.stringify({ seed, founder, drift: cfg.driftShare, scramble: !!cfg.scramble, noGrip: !!cfg.noGrip, ...(cfg.noSweep ? { noSweep: true } : {}), ...(cfg.still !== undefined ? { still: cfg.still } : {}), freeze, ...r, births: c.births, deaths: c.deaths, ...(args.has('split') ? { split } : {}) }) + '\n');
  if (r.bodies === 0) break;
}
const e = tally.exactSame + tally.exactDiffer, m = tally.mutantSame + tally.mutantDiffer;
console.log(`\nheredity: daughters with an exact copy grew their mother's outline in ${tally.exactSame} of ${e}; daughters with a copy error in ${tally.mutantSame} of ${m}`);
if (args.has('json')) appendFileSync(args.get('json')!, JSON.stringify({ seed, founder, drift: cfg.driftShare, scramble: !!cfg.scramble, noGrip: !!cfg.noGrip, freeze, final: true, exactSame: tally.exactSame, exact: e, mutantSame: tally.mutantSame, mutant: m }) + '\n');
