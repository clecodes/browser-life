/**
 * Assay 2: plant a second crust in some dunes. Do the herds stay distinct, and does one spread?
 *
 * A founder desert is grown until dunes have formed. Then heaps are taken in an order drawn from the seed until they
 * hold about 5 parts in 100 of the crusted sand that lies in heaps, and every crusted grain in them is given the planted
 * crust. Slips are off, so the two crusts are the only ones. The run goes on and the planted crust's share is followed.
 * The share is of crusted grains; the count of planted-crust grains and of all crusted grains are recorded beside it,
 * so a share that rises only because other crusts wear away can be told apart. The run after planting is a whole number
 * of looks.
 *
 *   deno run -A --no-lock experiments/barchan/plant.ts <seed> <sticky|loose|steep|flat> [--control] [steps after planting] [settings as JSON]
 *
 * "sticky" (one more lift bit fits: hops 3 squares, not 4) is the one written down beforehand as the crust that should
 * win: its dunes pass sand on more slowly, so they should keep what they catch. "loose" is the opposite slip.
 * Writes plant-<crust>-seed-<n>[-control].json. Use seeds 5 and 6.
 */
import { BARE, BarchanWorld, CAP } from '../../apps/lab/src/barchan/kernel.ts';
import { buildOf } from '../../apps/lab/src/barchan/observe.ts';
import { BUILDS, line, LOOK_SWEEPS, Watcher } from './_measure.ts';

if (import.meta.main) {
  const args = [...Deno.args];
  const ci = args.indexOf('--control');
  const control = ci >= 0;
  if (control) args.splice(ci, 1);
  // --of-all (added for the second setting, where a few dunes hold nearly all the sand): heaps are taken in the drawn
  // order while the planted share of ALL crusted grains stays at or under 7.5 parts in 100; if even the first would pass
  // that, the smallest heap alone is planted. Files are written as plant2-... . Without the flag the first way is kept:
  // heaps are taken until they hold 5 parts in 100 of the crusted grains that lie in heaps.
  const ai = args.indexOf('--of-all');
  const ofAll = ai >= 0;
  if (ofAll) args.splice(ai, 1);
  const seed = Number(args[0]), name = args[1] ?? 'sticky', steps = Number(args[2] ?? 150_000_000), over = JSON.parse(args[3] ?? '{}');
  const crust = BUILDS[name];
  if (crust === undefined || name === 'founder') throw new Error('plant sticky, loose, steep or flat');
  if ('founder' in over || 'slip' in over || 'copyFrom' in over) throw new Error('the plant assay sets founder, slip and copyFrom itself');
  const w = new BarchanWorld({ ...over, seed, slip: 0, copyFrom: control ? 'elsewhere' : 'touching' });
  const GROW_SWEEPS = 200;
  w.run(GROW_SWEEPS * w.cells);
  const watcher = new Watcher(w);
  const found = watcher.look();
  // Heaps in an order drawn from the seed.
  const order = found.heaps.map((_, i) => i).sort((a, b) => (Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(seed + 7, 0x85ebca6b)) - (Math.imul(b + 1, 0x9e3779b1) ^ Math.imul(seed + 7, 0x85ebca6b)));
  const inHeaps = found.heaps.reduce((p, d) => p + d.crusted, 0);
  const chosen = new Set<number>();
  let planted = 0;
  if (ofAll) {
    const all = w.census().crusted;
    for (const i of order) if (planted + found.heaps[i]!.crusted <= 0.075 * all) { chosen.add(i); planted += found.heaps[i]!.crusted; }
    if (!chosen.size && found.heaps.length) chosen.add(found.heaps.map((d, i) => [d.crusted, i] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0]![1]);
  } else for (const i of order) { if (planted >= 0.05 * inHeaps) break; chosen.add(i); planted += found.heaps[i]!.crusted; }
  // Before planting no grain has the planted crust: the founder is another crust and slips are off.
  const tally = () => { let n = 0, all = 0; for (let i = 0; i < w.cells; i++) for (let z = 0; z < w.h[i]!; z++) { const c = w.g[i * CAP + z]!; if (c < BARE) { all++; if (c === crust) n++; } } return { n, all }; };
  if (tally().n !== 0) throw new Error('the planted crust was already in the desert');
  for (let i = 0; i < w.cells; i++) if (chosen.has(found.label[i]!)) for (let z = 0; z < w.h[i]!; z++) if (w.g[i * CAP + z]! < BARE) w.g[i * CAP + z] = crust;
  const share = () => { const t = tally(); return t.all ? t.n / t.all : 0; };
  console.log(`seed ${seed}${control ? ' (knock-out)' : ''}: planted ${name} (${buildOf(crust)}) in ${chosen.size} of ${found.heaps.length} heaps, ${(100 * share()).toFixed(1)}% of crusted grains`);
  const every = LOOK_SWEEPS * w.cells, looks = Math.floor(steps / every);
  const series: unknown[] = [];
  watcher.look();
  const first = { ...watcher.point(), share: +share().toFixed(4), planted: tally().n, crustedGrains: tally().all };
  series.push(first);
  console.log(`share ${(100 * first.share).toFixed(1)}% | ${line(first)}`);
  for (let k = 1; k <= looks; k++) {
    w.run(every);
    watcher.look();
    if (Math.floor((k * 30) / looks) !== Math.floor(((k - 1) * 30) / looks)) {
      const p = { ...watcher.point(), share: +share().toFixed(4), planted: tally().n, crustedGrains: tally().all };
      series.push(p);
      console.log(`share ${(100 * p.share).toFixed(1)}% | ${line(p)}`);
    }
  }
  const dir = 'runs/ideas-2026-12-24/barchan';
  await Deno.mkdir(dir, { recursive: true });
  await Deno.writeTextFile(`${dir}/plant${ofAll ? '2' : ''}-${name}-seed-${seed}${control ? '-control' : ''}.json`, JSON.stringify({ seed, control, planted: name, crust, heapsPlanted: chosen.size, heapsThen: found.heaps.length, asked: steps, stepsAfterPlanting: looks * every, settings: w.cfg, digest: w.digest(), series }));
}
