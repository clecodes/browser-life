/**
 * Parts probe, split test: one founder program, the follow-up rules on (noSweep, still), copy errors off from `freeze`,
 * and a long stretch after that. At each readout it splits grown bodies by build (a motor cell or none) and by program,
 * and counts bodies by founder line, to see whether one line holds two builds on two foods and whether both last.
 *
 *   node tools/parts/split.ts seed=21 [steps=90000] [freeze=30000] [every=10000] [founder='<PPPP'] [founders=60]
 *                             [drift=240] [still=12] [sweep] [json=out.jsonl] [key=value ...any config number]
 *
 * `sweep` turns the noSweep rule off; still=-1 turns the stillness rule off.
 */
import { appendFileSync } from 'node:fs';
import { PartsWorld, defaultPartsConfig, hash4, programFrom, type PartsConfig } from '../../apps/lab/src/parts/kernel.ts';
import { buildSplit, type BuildCount } from '../../apps/lab/src/parts/measure.ts';

const args = new Map(process.argv.slice(2).map((a) => { const i = a.indexOf('='); return i < 0 ? [a, '1'] : [a.slice(0, i), a.slice(i + 1)]; }));
const num = (k: string, d: number) => (args.has(k) ? Number(args.get(k)) : d);
const seed = num('seed', 21), steps = num('steps', 90000), freeze = num('freeze', 30000), every = num('every', 10000), founders = num('founders', 60);
const founder = args.get('founder') ?? '<PPPP';
const cfg: PartsConfig = { ...defaultPartsConfig(seed), driftShare: num('drift', 240) };
for (const [k, v] of args) if (k in cfg && typeof (cfg as unknown as Record<string, unknown>)[k] === 'number') (cfg as unknown as Record<string, number>)[k] = Number(v);
if (!args.has('sweep')) cfg.noSweep = true;
if (num('still', 12) >= 0) cfg.still = num('still', 12);

const w = new PartsWorld(cfg);
const kinds = founder.split(',');
for (let i = 0; i < founders; i++) w.found(hash4(seed, i, 1, 90) % cfg.size, hash4(seed, i, 2, 90) % cfg.size, programFrom(kinds[i % kinds.length]!));
console.log(`# parts split: seed ${seed}, founder "${founder}" x ${w.bodies.length}, drift share ${cfg.driftShare}/256${cfg.noSweep ? ', noSweep' : ''}${cfg.still !== undefined ? `, still ${cfg.still}` : ''}, copy errors off from ${freeze}, ${steps} steps`);

const pct = (g: BuildCount, k: 'ground' | 'drift') => { const t = g.ground + g.drift + g.grip; return t ? `${Math.round((100 * g[k]) / t)}%` : '-'; };
for (let s = 0; s < steps; s++) {
  if (s === freeze) cfg.mut = 0;
  w.stepOnce();
  if ((s + 1) % every !== 0 && s + 1 !== steps) continue;
  const c = w.census();
  if (c.residual !== 0) throw new Error(`matter not conserved at step ${c.step}: ${c.residual}`);
  const sp = buildSplit(w);
  const lines = new Set(w.bodies.map((b) => b.line)).size;
  console.log(`\nstep ${c.step}: ${w.bodies.length} bodies, ${sp.grown} grown, ${lines} founder lines`);
  console.log(`  with a motor ${sp.motor.n} (ground ${pct(sp.motor, 'ground')}, drift ${pct(sp.motor, 'drift')}) | without ${sp.sessile.n} (ground ${pct(sp.sessile, 'ground')}, drift ${pct(sp.sessile, 'drift')}) | no motor but the program asks for one ${sp.sessileWithMotorOp}`);
  for (const p of sp.programs) console.log(`  ${String(p.n).padStart(4)} x ${p.program}   motor cells in ${p.withMotor}, ground ${pct(p, 'ground')}, drift ${pct(p, 'drift')}`);
  if (args.has('json')) appendFileSync(args.get('json')!, JSON.stringify({ seed, founder, drift: cfg.driftShare, noSweep: !!cfg.noSweep, still: cfg.still ?? null, freeze, step: c.step, bodies: w.bodies.length, lines, ...sp }) + '\n');
  if (w.bodies.length === 0) break;
}
