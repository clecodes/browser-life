/**
 * Parts probe, follow-up: two fixed programs in one world, births on, copy errors off unless mut= is given. Counts the
 * bodies of each program over time, so it shows whether each kind grows from rare (a:b founders, default 30:30).
 *
 *   node tools/parts/duel.ts a='<PPPP' b='<MPPPP' seed=11 steps=20000 every=5000 na=30 nb=30 [drift=224] [nosweep] [still=4] [key=value]
 */
import { KIND_PLAIN, PartsWorld, defaultPartsConfig, hash4, programFrom, programText, type PartsConfig } from '../../apps/lab/src/parts/kernel.ts';

const args = new Map(process.argv.slice(2).map((x) => { const i = x.indexOf('='); return i < 0 ? [x, '1'] : [x.slice(0, i), x.slice(i + 1)]; }));
const num = (k: string, d: number) => (args.has(k) ? Number(args.get(k)) : d);
const seed = num('seed', 11), steps = num('steps', 20000), every = num('every', 5000), na = num('na', 30), nb = num('nb', 30);
const a = args.get('a') ?? '<PPPP', b = args.get('b') ?? '<MPPPP';
const cfg: PartsConfig = { ...defaultPartsConfig(seed), mut: 0 };
for (const [k, v] of args) if (k in cfg && typeof (cfg as unknown as Record<string, unknown>)[k] === 'number') (cfg as unknown as Record<string, number>)[k] = Number(v);
if (args.has('drift')) cfg.driftShare = num('drift', 128);
if (args.has('nosweep')) cfg.noSweep = true;
if (args.has('still')) cfg.still = num('still', 1);

const w = new PartsWorld(cfg);
// Founders of the two kinds are dealt in an order shuffled by the seed.
const order = Array.from({ length: na + nb }, (_, i) => (i < na ? a : b));
for (let i = order.length - 1; i > 0; i--) { const j = hash4(seed, i, 91, 1) % (i + 1); const v = order[i]!; order[i] = order[j]!; order[j] = v; }
// A founder dealt onto a taken tile is dropped, so the counts that started are reported, not the counts asked for.
let fa = 0, fb = 0;
order.forEach((p, i) => { if (w.found(hash4(seed, i, 1, 90) % cfg.size, hash4(seed, i, 2, 90) % cfg.size, programFrom(p))) { if (p === a) fa++; else fb++; } });

const row: string[] = [];
for (let s = 0; s < steps; s++) {
  w.stepOnce();
  if ((s + 1) % every !== 0) continue;
  if (w.census().residual !== 0) throw new Error('matter not conserved');
  let ca = 0, cb = 0, still = 0, other = 0;
  for (const body of w.bodies) {
    const t = programText(body.program);
    if (t === a) ca++; else if (t === b) cb++; else other++;
    if (body.kinds.every((k) => k === KIND_PLAIN) && body.adultShape !== null) still++;
  }
  row.push(`${ca}:${cb}${other ? `(+${other})` : ''}`);
  if (args.has('verbose')) console.log(`step ${s + 1}: ${a} ${ca}, ${b} ${cb}, other ${other}, grown without a motor ${still}`);
}
console.log(`seed ${seed} drift ${cfg.driftShare}${cfg.noSweep ? ' nosweep' : ''}${cfg.still !== undefined ? ` still=${cfg.still}` : ''} ${a} vs ${b} from ${fa}:${fb} -> ${row.join('  ')}`);
