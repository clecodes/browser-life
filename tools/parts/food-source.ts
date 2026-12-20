/**
 * Parts probe: where does ground food come from, and who eats which? A readout only. It wraps the world's own steps from
 * outside (no rule is touched, and the run is the same run) and keeps, beside the ground food on each tile, how much of
 * it came from each source: a patch from the reservoir, a dead or shrinking body whose program asks for a motor, one
 * whose program does not, or drift that a motor cell knocked to the ground. A bite is shared among a tile's sources in
 * proportion to what lies there.
 *
 *   node tools/parts/food-source.ts seed=21 [steps=90000] [from=30000] [freeze=30000] [founder='<PPPP']
 *
 * Eating is tallied from step `from` on.
 */
import { KIND_PLAIN, OP_MOTOR, OP_NOSE, PartsWorld, defaultPartsConfig, hash4, programFrom, type Body, type PartsConfig } from '../../apps/lab/src/parts/kernel.ts';

const args = new Map(process.argv.slice(2).map((a) => { const i = a.indexOf('='); return i < 0 ? [a, '1'] : [a.slice(0, i), a.slice(i + 1)]; }));
const num = (k: string, d: number) => (args.has(k) ? Number(args.get(k)) : d);
const seed = num('seed', 21), steps = num('steps', 90000), from = num('from', 30000), freeze = num('freeze', 30000);
const founder = (args.get('founder') ?? '<PPPP').split(',');
const cfg: PartsConfig = { ...defaultPartsConfig(seed), driftShare: 240, noSweep: true, still: 12 };

const SOURCES = ['patch', 'dead motor body', 'dead sessile body', 'drift dropped by a motor'] as const;
const PATCH = 0, DEAD_MOTOR = 1, DEAD_SESSILE = 2, DROPPED = 3;
type Inner = {
  ground: Int32Array; drift: Int32Array; n: number; step: number;
  emit(): void; feed(b: Body): void; kill(b: Body): void; shed(b: Body): void; takeDrift(b: Body, t: number, kind: number): void; loseGround(): void;
};
const w = new PartsWorld(cfg);
const x = w as unknown as Inner;
const tag = SOURCES.map(() => new Float64Array(x.n));
const asksMotor = (b: Body) => b.program.some((op) => op === OP_MOTOR || op === OP_NOSE);
const fromBody = (b: Body) => (asksMotor(b) ? DEAD_MOTOR : DEAD_SESSILE);
/** Ground food that arrived by source, and what each build ate by source, both from step `from`. */
const arrived = SOURCES.map(() => 0);
const eaten = { motor: SOURCES.map(() => 0), sessile: SOURCES.map(() => 0) };
const put = (t: number, source: number, amount: number) => { tag[source]![t] += amount; if (x.step >= from) arrived[source] += amount; };

const emit = x.emit.bind(w), feed = x.feed.bind(w), kill = x.kill.bind(w), shed = x.shed.bind(w), takeDrift = x.takeDrift.bind(w), loseGround = x.loseGround.bind(w);
const before = new Int32Array(x.n);
x.emit = () => { before.set(x.ground); emit(); for (let t = 0; t < x.n; t++) if (x.ground[t]! > before[t]!) put(t, PATCH, x.ground[t]! - before[t]!); };
x.kill = (b) => { const cells = b.cells.slice(), store = b.store, s = fromBody(b); kill(b); put(cells[0]!, s, store); for (const t of cells) put(t, s, cfg.cell); };
x.shed = (b) => { const t = b.cells[b.cells.length - 1]!, s = fromBody(b); shed(b); put(t, s, cfg.cell); };
x.takeDrift = (b, t, kind) => { const d = x.drift[t]!; takeDrift(b, t, kind); if (kind !== KIND_PLAIN && d > 0) put(t, DROPPED, d); };
x.feed = (b) => {
  const cells = b.cells.slice(), had = cells.map((t) => x.ground[t]!);
  feed(b);
  const who = asksMotor(b) ? eaten.motor : eaten.sessile;
  cells.forEach((t, i) => {
    const bite = had[i]! - x.ground[t]!;
    if (bite <= 0) return;
    const lying = tag.reduce((a, g) => a + g[t]!, 0);
    for (let k = 0; k < tag.length; k++) {
      const part = lying > 0 ? (bite * tag[k]![t]!) / lying : 0;
      tag[k]![t] = Math.max(0, tag[k]![t]! - part);
      if (x.step >= from) who[k] += part;
    }
  });
};
x.loseGround = () => { loseGround(); for (let t = 0; t < x.n; t++) if (x.ground[t] === 0) for (const g of tag) g[t] = 0; };

for (let i = 0; i < 60; i++) w.found(hash4(seed, i, 1, 90) % cfg.size, hash4(seed, i, 2, 90) % cfg.size, programFrom(founder[i % founder.length]!));
for (let s = 0; s < steps; s++) { if (s === freeze) cfg.mut = 0; w.stepOnce(); }
if (w.census().residual !== 0) throw new Error('matter not conserved');
// The source tallies must add up to the ground food that is really there.
let lying = 0, real = 0;
for (let t = 0; t < x.n; t++) { real += x.ground[t]!; for (const g of tag) lying += g[t]!; }
if (Math.abs(lying - real) > 1 + real / 1000) throw new Error(`source tallies (${lying.toFixed(0)}) do not match the ground food (${real})`);

const share = (v: number[]) => { const t = v.reduce((a, b) => a + b, 0); return SOURCES.map((s, k) => `${s} ${t ? Math.round((100 * v[k]!) / t) : 0}%`).join(', ') + ` (of ${Math.round(t)})`; };
console.log(`# parts food source: seed ${seed}, founder "${founder.join(',')}", steps ${from} to ${steps}, digest ${w.digest()}`);
console.log(`ground food that arrived: ${share(arrived)}`);
console.log(`ground food eaten by bodies whose program asks for a motor: ${share(eaten.motor)}`);
console.log(`ground food eaten by bodies whose program does not: ${share(eaten.sessile)}`);
