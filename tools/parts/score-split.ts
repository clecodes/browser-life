/**
 * Scores the split test against docs/parts-2026-12-16/BARS-3.md from the rows tools/parts/split.ts wrote.
 *
 *   node tools/parts/score-split.ts runs/parts-2026-12-16/split/split.jsonl
 *
 * Bar 5 (each build returns from rare) needs duels; this prints the two programs to duel for each qualifying seed.
 */
import { readFileSync } from 'node:fs';
import type { BuildCount, BuildSplit } from '../../apps/lab/src/parts/measure.ts';

type Row = BuildSplit & { seed: number; step: number; bodies: number; lines: number };
const rows: Row[] = readFileSync(process.argv[2]!, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const seeds = [...new Set(rows.map((r) => r.seed))].sort((a, b) => a - b);
// Every seed must have each readout exactly once, or a missing or repeated row would be scored as if it were data.
for (const s of seeds) for (let step = 10000; step <= 90000; step += 10000) {
  const n = rows.filter((r) => r.seed === s && r.step === step).length;
  if (n !== 1 && !(n === 0 && rows.some((r) => r.seed === s && r.bodies === 0))) throw new Error(`seed ${s} has ${n} rows at step ${step}; expected 1`);
}
const at = (seed: number, step: number) => rows.find((r) => r.seed === seed && r.step === step);
const share = (g: BuildCount, k: 'ground' | 'drift') => { const t = g.ground + g.drift + g.grip; return t ? g[k] / t : 0; };
const pc = (x: number) => `${Math.round(100 * x)}%`;

/** The definition in BARS-3.md: each build 5 or more and 15% or more of grown bodies, each on its own food. */
export function holdsSplit(r: Row | undefined): boolean {
  if (!r || r.grown === 0) return false;
  return r.motor.n >= 5 && r.sessile.n >= 5 && r.motor.n >= 0.15 * r.grown && r.sessile.n >= 0.15 * r.grown
    && share(r.sessile, 'drift') >= 0.6 && share(r.motor, 'ground') >= 0.6;
}
const mean = (seed: number, steps: number[], k: 'motor' | 'sessile') => steps.reduce((a, s) => a + (at(seed, s)?.[k].n ?? 0), 0) / steps.length;
const verdict = (n: number, need: number, min: number, of: number) => (of < min ? 'untested' : n >= need ? 'pass' : 'fail');

console.log('seed | step 30,000: motor / sessile (food) | step 90,000: motor / sessile (food) | split at 30,000 | at 90,000');
for (const s of seeds) {
  const d = (r: Row | undefined) => (r ? `${r.motor.n} (${pc(share(r.motor, 'ground'))} ground) / ${r.sessile.n} (${pc(share(r.sessile, 'drift'))} drift) of ${r.grown}` : 'empty');
  console.log(`${s} | ${d(at(s, 30000))} | ${d(at(s, 90000))} | ${holdsSplit(at(s, 30000)) ? 'yes' : 'no'} | ${holdsSplit(at(s, 90000)) ? 'yes' : 'no'}`);
}

const early = seeds.filter((s) => holdsSplit(at(s, 30000)));
const late = seeds.filter((s) => holdsSplit(at(s, 90000)));
const lasted = early.filter((s) => holdsSplit(at(s, 90000)));
console.log(`\nbar 1: split at step 30,000 in ${early.length} of ${seeds.length} (seeds ${early.join(', ') || 'none'}) -> ${early.length >= 4 ? 'pass' : 'fail'}`);
console.log(`bar 2: still split at step 90,000 in ${lasted.length} of those ${early.length} -> ${verdict(lasted.length, 0.75 * early.length, 2, early.length)}`);

const steady = late.filter((s) => (['motor', 'sessile'] as const).every((k) => mean(s, [70000, 80000, 90000], k) >= (2 / 3) * mean(s, [40000, 50000, 60000], k)));
for (const s of late) console.log(`  seed ${s}: motor ${mean(s, [40000, 50000, 60000], 'motor').toFixed(1)} -> ${mean(s, [70000, 80000, 90000], 'motor').toFixed(1)}, sessile ${mean(s, [40000, 50000, 60000], 'sessile').toFixed(1)} -> ${mean(s, [70000, 80000, 90000], 'sessile').toFixed(1)}`);
console.log(`bar 3: neither build fading in ${steady.length} of ${late.length} seeds split at step 90,000 -> ${verdict(steady.length, late.length, 2, late.length)}`);

const pairs = new Map<number, { motor: string; sessile: string; ok: boolean }>();
for (const s of late) {
  const r = at(s, 90000)!;
  // The commonest program among bodies with a motor, and among bodies without. The row keeps the 8 commonest programs.
  const m = [...r.programs].sort((a, b) => b.withMotor - a.withMotor)[0]!;
  const q = [...r.programs].sort((a, b) => (b.n - b.withMotor) - (a.n - a.withMotor))[0]!;
  const ok = m.motorOp && !q.motorOp && r.sessileWithMotorOp < 0.1 * r.sessile.n;
  pairs.set(s, { motor: m.program, sessile: q.program, ok });
  console.log(`  seed ${s}: motor bodies mostly ${m.program}, the others mostly ${q.program}, ${r.sessileWithMotorOp} of ${r.sessile.n} without a motor carry a program that asks for one`);
}
const two = [...pairs.values()].filter((p) => p.ok).length;
console.log(`bar 4: two programs in ${two} of ${late.length} -> ${verdict(two, late.length, 2, late.length)}`);
console.log('bar 5 is not scored here. Duel these, 6 among 54 both ways, same seed, 20,000 steps, and apply the bar by hand:');
for (const [s, p] of pairs) console.log(`  seed=${s} a='${p.motor}' b='${p.sessile}'`);

const rest = seeds.filter((s) => !early.includes(s));
const general = rest.filter((s) => { const r = at(s, 30000); if (!r || r.grown === 0) return false; const g = share(r.motor, 'ground'); return r.motor.n >= 0.8 * r.grown && g >= 0.35 && g <= 0.65; });
console.log(`bar 6: one build on both foods in ${general.length} of the ${rest.length} seeds without a split at step 30,000 (seeds ${general.join(', ') || 'none'}) -> ${verdict(general.length, 0.75 * rest.length, 2, rest.length)}`);
