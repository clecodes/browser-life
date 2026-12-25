/**
 * Assay 1: what does a one-bit slip of the founder's crust do?
 *
 * First the arithmetic: for each of the twelve slips, how far a grain of the new crust hops and how steep it stands on
 * its own kind, and what one such grain does among founders. Then the desert: the twelve slips make four builds besides
 * the founder's, and a whole desert of each is run to see whether the dunes look different and whether they still work.
 *
 *   deno run -A --no-lock experiments/barchan/mutants.ts run <seed> [steps] [settings as JSON]    writes mutants-seed-<n>.json
 *   deno run -A --no-lock experiments/barchan/mutants.ts sum                                      reads them and says how many
 *
 * "Changes what can be seen": mean heap height at the end, length over width at the end, or speed over the last third
 * differs from the founder's by more than 15 parts in 100, the same way on every seed run. "Still works": at least 4 heaps at the end,
 * still moving downwind.
 */
import { BarchanWorld, defaultBarchanConfig, FOUNDER, gripFit, hopOf, liftFit, slopeOf } from '../../apps/lab/src/barchan/kernel.ts';
import { buildOf } from '../../apps/lab/src/barchan/observe.ts';
import { BUILDS, LOOK_SWEEPS, Watcher } from './_measure.ts';

const DIR = 'runs/ideas-2026-12-24/barchan';
interface Row { name: string; crust: number; build: string; heaps: number; high: number; long: number; wide: number; speed: number | null; rock: number; crescents: number; biggest: number }

if (Deno.args[0] === 'run') {
  const seed = Number(Deno.args[1]), steps = Number(Deno.args[2] ?? 60_000_000), over = JSON.parse(Deno.args[3] ?? '{}');
  const c = { ...defaultBarchanConfig(), ...over };
  console.log(`founder crust ${FOUNDER.toString(2).padStart(12, '0')}: build ${buildOf(FOUNDER)}, hops ${hopOf(c, FOUNDER, FOUNDER)}, stands ${slopeOf(c, FOUNDER, FOUNDER)}`);
  console.log('bit | on its own kind: build, hop, slope | one such grain on founder sand: hop, slope | a founder grain on it: hop, slope');
  const slips = [];
  for (let bit = 0; bit < 12; bit++) {
    const m = FOUNDER ^ (1 << bit);
    const s = { bit, build: buildOf(m), hop: hopOf(c, m, m), slope: slopeOf(c, m, m), loneHop: hopOf(c, m, FOUNDER), loneSlope: slopeOf(c, m, FOUNDER), underHop: hopOf(c, FOUNDER, m), underSlope: slopeOf(c, FOUNDER, m), lift: liftFit(m, m), grip: gripFit(m, m) };
    slips.push(s);
    console.log(`${bit} | ${s.build}, ${s.hop}, ${s.slope} | ${s.loneHop}, ${s.loneSlope} | ${s.underHop}, ${s.underSlope}`);
  }
  const rows: Row[] = [];
  for (const [name, crust] of Object.entries(BUILDS)) {
    const w = new BarchanWorld({ ...over, seed, founder: crust, slip: 0 });
    const watcher = new Watcher(w);
    const every = LOOK_SWEEPS * w.cells, looks = Math.floor(steps / every);
    for (let k = 1; k <= looks; k++) { w.run(every); watcher.look(); if (k === Math.floor((looks * 2) / 3)) watcher.point(); }
    const p = watcher.point();
    const all = Object.values(p.builds);
    const mean = (f: (o: (typeof all)[number]) => number) => +(all.reduce((s, o) => s + f(o) * o.heaps, 0) / Math.max(1, p.heaps)).toFixed(2);
    const row: Row = { name, crust, build: buildOf(crust), heaps: p.heaps, high: mean((o) => o.high), long: mean((o) => o.long), wide: mean((o) => o.wide), speed: p.speed, rock: p.rock, crescents: p.crescents, biggest: p.biggest };
    rows.push(row);
    console.log(JSON.stringify(row));
  }
  await Deno.mkdir(DIR, { recursive: true });
  await Deno.writeTextFile(`${DIR}/mutants-seed-${seed}.json`, JSON.stringify({ seed, steps, settings: c, slips, rows }, null, 1));
} else if (Deno.args[0] === 'sum') {
  const runs: { seed: number; rows: Row[] }[] = [];
  for await (const f of Deno.readDir(DIR)) if (/^mutants-seed-\d+\.json$/.test(f.name)) runs.push(JSON.parse(await Deno.readTextFile(`${DIR}/${f.name}`)));
  runs.sort((a, b) => a.seed - b.seed);
  const names = Object.keys(BUILDS).filter((n) => n !== 'founder');
  let seen = 0, work = 0;
  for (const name of names) {
    const signs: string[] = [];
    let works = true;
    for (const r of runs) {
      const f = r.rows.find((x) => x.name === 'founder')!, m = r.rows.find((x) => x.name === name)!;
      const ratio = (a: number | null, b: number | null) => (a && b ? a / b : 1);
      const d = [ratio(m.high, f.high), ratio(m.long / m.wide, f.long / f.wide), ratio(m.speed, f.speed)];
      signs.push(d.map((v) => (v > 1.15 ? '+' : v < 1 / 1.15 ? '-' : '0')).join(''));
      if (m.heaps < 4 || (m.speed ?? 0) <= 0.02) works = false;
      console.log(`${name} seed ${r.seed}: heaps ${m.heaps} (founder ${f.heaps}), high ${m.high} (${f.high}), long ${m.long} (${f.long}), wide ${m.wide} (${f.wide}), speed ${m.speed} (${f.speed}), rock ${m.rock} (${f.rock}), crescents ${m.crescents} (${f.crescents})`);
    }
    const visible = [0, 1, 2].some((k) => signs.every((s) => s[k] !== '0' && s[k] === signs[0]![k]));
    console.log(`${name}: height, shape, speed against the founder per seed ${signs.join(' ')}: ${visible ? 'can be seen' : 'cannot be seen'}, ${works ? 'works' : 'does not work'}`);
    if (visible) seen++;
    if (works) work++;
  }
  console.log(`of the 4 builds one slip away (12 slips: 4 sticky, 4 loose, 2 steep, 2 flat), ${seen} change what can be seen and ${work} still work, on ${runs.length} seeds`);
} else throw new Error('usage: mutants.ts run <seed> [steps] [settings] | mutants.ts sum');
