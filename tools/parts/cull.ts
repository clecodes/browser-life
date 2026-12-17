/**
 * Parts probe, return-from-rare inside a grown world. Replays a split world to `at` (copy errors off from `freeze`),
 * then, from copies of that one world:
 *
 *   cull     removes all but `keep` of the bodies whose program asks for a motor (or of those whose program does not),
 *            sending their matter to the reservoir so the dead leave no food, and counts that build afterwards;
 *   neutral  removes nothing, marks `keep` bodies of that build, and counts their descendants: how far a group of
 *            that size moves when it has no room to grow into.
 *
 *   node tools/parts/cull.ts seed=21 [at=90000] [freeze=30000] [after=20000] [every=5000] [keep=6] [draws=3]
 *                            [founder='<PPPP'] [json=out.jsonl]
 */
import { appendFileSync } from 'node:fs';
import { OP_MOTOR, OP_NOSE, PartsWorld, defaultPartsConfig, hash4, programFrom, type Body, type PartsConfig } from '../../apps/lab/src/parts/kernel.ts';

const args = new Map(process.argv.slice(2).map((a) => { const i = a.indexOf('='); return i < 0 ? [a, '1'] : [a.slice(0, i), a.slice(i + 1)]; }));
const num = (k: string, d: number) => (args.has(k) ? Number(args.get(k)) : d);
const seed = num('seed', 21), at = num('at', 90000), freeze = num('freeze', 30000), after = num('after', 20000), every = num('every', 5000), keep = num('keep', 6), draws = num('draws', 3);
const founder = (args.get('founder') ?? '<PPPP').split(',');
const cfg: PartsConfig = { ...defaultPartsConfig(seed), driftShare: 240, noSweep: true, still: 12 };

/** The world's own fields, reached from outside for the cull and the copy. */
type Inner = { owner: Int32Array; kind: Uint8Array; reservoir: number; bodies: Body[]; byId: Map<number, Body>; cfg: PartsConfig };
const inner = (w: PartsWorld) => w as unknown as Inner;
const copy = (w: PartsWorld): PartsWorld => Object.assign(Object.create(PartsWorld.prototype), structuredClone({ ...w, onDeath: null, onAdult: null })) as PartsWorld;
const asksMotor = (b: Body) => b.program.some((op) => op === OP_MOTOR || op === OP_NOSE);
const count = (w: PartsWorld, motor: boolean) => w.bodies.reduce((n, b) => n + (asksMotor(b) === motor ? 1 : 0), 0);
/** The bodies of one build, in an order set by the draw. */
const dealt = (w: PartsWorld, motor: boolean, draw: number) => w.bodies.filter((b) => asksMotor(b) === motor).sort((p, q) => hash4(seed, p.id, draw, 77) - hash4(seed, q.id, draw, 77) || p.id - q.id);

const base = new PartsWorld(cfg);
for (let i = 0; i < 60; i++) base.found(hash4(seed, i, 1, 90) % cfg.size, hash4(seed, i, 2, 90) % cfg.size, programFrom(founder[i % founder.length]!));
for (let s = 0; s < at; s++) { if (s === freeze) cfg.mut = 0; base.stepOnce(); }
if (freeze >= at) cfg.mut = 0;
// A copy must run on exactly as the original would: checked against the original itself at the end.
const probe = copy(base);
for (let s = 0; s < 200; s++) probe.stepOnce();
console.log(`# parts cull: seed ${seed}, founder "${founder.join(',')}", at step ${at}: ${count(base, true)} bodies whose program asks for a motor, ${count(base, false)} whose program does not; keep ${keep}, ${after} steps after`);

for (const motor of [true, false]) {
  const name = motor ? 'motor' : 'sessile';
  for (let draw = 1; draw <= draws; draw++) {
    for (const mode of ['cull', 'neutral'] as const) {
      const w = copy(base), x = inner(w);
      const order = dealt(w, motor, draw), kept = new Set(order.slice(0, keep).map((b) => b.id));
      const before = order.length;
      if (mode === 'cull') {
        for (const b of order.slice(keep)) {
          for (const t of b.cells) { x.owner[t] = 0; x.kind[t] = 0; }
          x.reservoir += b.cells.length * x.cfg.cell + b.store;
          b.store = 0; b.cells.length = 0; x.byId.delete(b.id);
        }
        x.bodies = x.bodies.filter((b) => b.cells.length > 0);
      } else for (const b of w.bodies) b.line = kept.has(b.id) ? -1 : b.line;   // descent from the marked bodies
      const counts: number[] = [], other: number[] = [];
      for (let s = 0; s < after; s++) {
        w.stepOnce();
        if ((s + 1) % every !== 0) continue;
        if (w.census().residual !== 0) throw new Error('matter not conserved');
        counts.push(mode === 'cull' ? count(w, motor) : w.bodies.reduce((n, b) => n + (b.line === -1 ? 1 : 0), 0));
        other.push(count(w, !motor));
      }
      console.log(`seed ${seed} ${name} ${mode} draw ${draw}: ${before} before, ${Math.min(keep, before)} ${mode === 'cull' ? 'left' : 'marked'} -> ${counts.join('  ')}   (the other build: ${other.join('  ')})`);
      if (args.has('json')) appendFileSync(args.get('json')!, JSON.stringify({ seed, build: name, mode, draw, before, keep: Math.min(keep, before), every, counts, other }) + '\n');
    }
  }
}
for (let s = 0; s < 200; s++) base.stepOnce();
if (base.digest() !== probe.digest() || base.census().residual !== 0) throw new Error('a copied world did not run on as the original does');
console.log('copy check: a copied world ran on exactly as the original');
