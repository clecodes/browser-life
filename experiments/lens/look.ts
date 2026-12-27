/**
 * One full run, looked at about fifty times, and always at its end.
 *
 * The readout that carries the claim is `catch`: take each living outline alone, at a standard size, with the light
 * bending, across the sun's swing, and count the packets that land on its own spot per cast. The number is the middle
 * drop's (`catchTop` is the drop nine tenths of the way up). Beside it is `straightCatch`, the same with straight
 * rays: it is the same for every outline whose whole spot lies in its jelly. `added` is the middle of each
 * outline's own catch less its own straight catch: what bending adds, whatever the spot's place does.
 * `share` is the catch as a part of the light that entered the drop; it also rises when a drop merely gets narrower,
 * which is why it is not the headline. All are measured the same way in the control, where drops are fed by straight
 * rays. Nothing in the world knows these numbers. They are null if nothing is alive.
 *
 * Also kept, from the tank itself: packets a spot really caught per cast (`fed`), the part of them that had just
 * left another drop (`borrowed`, rough where drops crowd), how often spots burnt, pieces per ring, how many different
 * outlines are alive.
 *
 *   deno run -A --no-lock experiments/lens/look.ts <seed> <steps> [--control] [settings as JSON]
 *
 * Writes runs/ideas-2026-12-24/lens/seed-<n>.json or control-seed-<n>.json, with snapshots at a 48th, a 24th and
 * a 12th of the run and then at every sixth; the last is the end.
 */
import { founderGenome, LensWorld, type Snapshot } from '../../apps/lab/src/lens/kernel.ts';
import { bench, outlines } from './_measure.ts';

const args = Deno.args.filter((a) => a !== '--control'), control = Deno.args.includes('--control');
const [seed, steps] = args.map(Number);
if (!(Number.isInteger(steps) && steps > 0)) throw new Error('steps must be a whole number');
const w = new LensWorld({ ...JSON.parse(args[2] ?? '{}'), seed, straight: control });
const measure = bench(w.cfg), f = measure(founderGenome());
const founder = { catch: f.bent / f.casts, straightCatch: f.straight / f.casts, added: (f.bent - f.straight) / f.casts, entered: f.entered / f.casts, share: f.share };
const LOOK = Math.max(w.cfg.lightEvery, Math.round(steps / 50));
const SAVE = new Set([1 / 48, 1 / 24, 1 / 12, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6, 1].map((p) => Math.round(steps * p)));
const series: Record<string, number | null>[] = [], snapshots: Snapshot[] = [];
let hits = 0, borrowed = 0, casts = 0, dropCasts = 0, was = w.census();
const t0 = Date.now(), r3 = (v: number) => Math.round(v * 1000) / 1000;
console.log(`seed ${seed}${control ? ' control' : ''}, ${steps} steps; alone, the founder's spot catches ${founder.catch.toFixed(1)} packets a cast with bent light and ${founder.straightCatch.toFixed(1)} with straight rays`);
for (let t = 0; ; t++) {
  if (t % LOOK === 0 || t === steps || !w.drops.length) {
    const c = w.census(), o = outlines(w, measure);
    const row = {
      step: t, drops: c.drops, water: r3(c.water / c.total), births: c.births, deaths: c.deaths, burns: c.burns - was.burns,
      catch: o && r3(o.catch), catchTop: o && r3(o.catchTop), catchLow: o && r3(o.catchLow), straightCatch: o && r3(o.straightCatch),
      added: o && r3(o.added), addedTop: o && r3(o.addedTop),
      entered: o && r3(o.entered), share: o && r3(o.share), straightShare: o && r3(o.straightShare),
      fed: dropCasts ? r3(hits / dropCasts) : null, borrowed: hits ? r3(borrowed / hits) : null, lightUsed: casts ? r3(hits / (casts * w.cfg.packets)) : null,
      pieces: o && o.pieces, kinds: o && o.kinds, commonest: o && o.commonest, generation: o && o.generation,
    };
    series.push(row);
    console.log(`${t}: ${row.drops} drops, catch ${row.catch} (top ${row.catchTop}, straight ${row.straightCatch}, bending adds ${row.added}), share ${row.share}, fed ${row.fed}, borrowed ${row.borrowed}, burns ${row.burns}, ${row.kinds} outlines, pieces ${row.pieces}, generation ${row.generation}, births ${row.births}`);
    hits = 0; borrowed = 0; casts = 0; dropCasts = 0; was = c;
  }
  if (t && SAVE.has(t)) snapshots.push(w.snapshot());
  if (t === steps || !w.drops.length) break;
  const cast = w.step % w.cfg.lightEvery === 0;
  w.stepOnce();
  const c = w.census();
  if (c.residual !== 0 || c.lightResidual !== 0) throw new Error(`step ${t}: ${c.residual} jelly, ${c.lightResidual} light`);
  if (cast && w.last) { casts++; dropCasts += w.last.hits.length; for (const h of w.last.hits) hits += h; for (const b of w.last.foreign) borrowed += b; }
}
if (!snapshots.length || snapshots[snapshots.length - 1].step !== w.step) snapshots.push(w.snapshot()); // always the end, also when the world died early
w.check();
const end = series[series.length - 1];
if (end.step !== w.step) throw new Error('the last row is not the end of the run');
await Deno.mkdir('runs/ideas-2026-12-24/lens', { recursive: true });
const file = `runs/ideas-2026-12-24/lens/${control ? 'control-' : ''}seed-${seed}.json`;
await Deno.writeTextFile(file, JSON.stringify({ seed, steps, control, settings: w.cfg, founder, series, digest: w.digest(), census: w.census(), snapshots }));
console.log(`end at step ${w.step}: catch ${end.catch} (founder ${founder.catch.toFixed(1)}), straight ${end.straightCatch}, digest ${w.digest()}, ${Math.round((Date.now() - t0) / 1000)} s, wrote ${file}`);
