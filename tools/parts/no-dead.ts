/**
 * Parts probe: the split test's world, but the dead leave no food. From step `from`, whatever a dying or shrinking
 * body would leave on the ground goes to the reservoir instead. The kernel is not touched: its own `kill` and `shed`
 * are wrapped from outside, and what they put on the ground is moved on. The reservoir re-issues that matter as
 * ordinary food, most of it drift at this drift share, so this raises the drift supply as well as removing the dead.
 *
 *   node tools/parts/no-dead.ts seed=21 [whose=all|motor|sessile|none] [from=0] [steps=90000] [freeze=30000]
 *                               [every=10000] [founder='<PPPP'] [json=out.jsonl]
 *
 * `whose` picks which dead leave nothing, by program: all of them, only those whose program asks for a motor, only
 * those whose program does not, or none (the plain split run, for a check against tools/parts/split.ts).
 */
import { appendFileSync } from 'node:fs';
import { OP_MOTOR, OP_NOSE, PartsWorld, defaultPartsConfig, hash4, programFrom, type Body, type PartsConfig } from '../../apps/lab/src/parts/kernel.ts';
import { buildSplit, type BuildCount } from '../../apps/lab/src/parts/measure.ts';

const args = new Map(process.argv.slice(2).map((a) => { const i = a.indexOf('='); return i < 0 ? [a, '1'] : [a.slice(0, i), a.slice(i + 1)]; }));
const num = (k: string, d: number) => (args.has(k) ? Number(args.get(k)) : d);
const seed = num('seed', 21), steps = num('steps', 90000), freeze = num('freeze', 30000), every = num('every', 10000), from = num('from', 0);
const whose = args.get('whose') ?? 'all';
if (!['all', 'motor', 'sessile', 'none'].includes(whose)) throw new Error(`unknown whose=${whose}`);
const founder = (args.get('founder') ?? '<PPPP').split(',');
const cfg: PartsConfig = { ...defaultPartsConfig(seed), driftShare: 240, noSweep: true, still: 12 };

type Inner = { ground: Int32Array; reservoir: number; step: number; kill(b: Body): void; shed(b: Body): void };
const w = new PartsWorld(cfg);
const x = w as unknown as Inner;
const asksMotor = (b: Body) => b.program.some((op) => op === OP_MOTOR || op === OP_NOSE);
const applies = (b: Body) => x.step >= from && (whose === 'all' || (whose === 'motor') === asksMotor(b)) && whose !== 'none';
let taken = 0;
/** Runs one of the world's own steps on a body, then sends what it left on the body's tiles to the reservoir. */
const without = (act: (b: Body) => void) => (b: Body) => {
  if (!applies(b)) { act(b); return; }
  const tiles = b.cells.slice(), had = tiles.map((t) => x.ground[t]!);
  act(b);
  tiles.forEach((t, i) => {
    const left = x.ground[t]! - had[i]!;
    if (left <= 0) return;
    x.ground[t] = had[i]!; x.reservoir += left; taken += left;
  });
};
x.kill = without(x.kill.bind(w));
x.shed = without(x.shed.bind(w));

for (let i = 0; i < 60; i++) w.found(hash4(seed, i, 1, 90) % cfg.size, hash4(seed, i, 2, 90) % cfg.size, programFrom(founder[i % founder.length]!));
console.log(`# parts no-dead: seed ${seed}, founder "${founder.join(',')}" x ${w.bodies.length}, dead that leave nothing: ${whose}, from step ${from}, copy errors off from ${freeze}, ${steps} steps`);

const pct = (g: BuildCount, k: 'ground' | 'drift') => { const t = g.ground + g.drift + g.grip; return t ? `${Math.round((100 * g[k]) / t)}%` : '-'; };
for (let s = 0; s < steps; s++) {
  if (s === freeze) cfg.mut = 0;
  w.stepOnce();
  if ((s + 1) % every !== 0 && s + 1 !== steps) continue;
  const c = w.census();
  if (c.residual !== 0) throw new Error(`matter not conserved at step ${c.step}: ${c.residual}`);
  const sp = buildSplit(w);
  const byProgram = w.bodies.reduce((n, b) => n + (asksMotor(b) ? 1 : 0), 0);
  console.log(`\nstep ${c.step}: ${w.bodies.length} bodies (${byProgram} whose program asks for a motor), ${sp.grown} grown, ground food ${c.ground}, drift ${c.drift}, reservoir ${c.reservoir}, taken from the dead so far ${taken}, digest ${w.digest()}`);
  console.log(`  with a motor ${sp.motor.n} (ground ${pct(sp.motor, 'ground')}, drift ${pct(sp.motor, 'drift')}) | without ${sp.sessile.n} (ground ${pct(sp.sessile, 'ground')}, drift ${pct(sp.sessile, 'drift')})`);
  for (const p of sp.programs.slice(0, 4)) console.log(`  ${String(p.n).padStart(4)} x ${p.program}   motor cells in ${p.withMotor}, ground ${pct(p, 'ground')}, drift ${pct(p, 'drift')}`);
  if (args.has('json')) appendFileSync(args.get('json')!, JSON.stringify({ seed, whose, from, step: c.step, bodies: w.bodies.length, byProgram, ground: c.ground, drift: c.drift, reservoir: c.reservoir, taken, ...sp }) + '\n');
  if (w.bodies.length === 0) break;
}
