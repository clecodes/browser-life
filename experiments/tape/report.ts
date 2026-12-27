/**
 * Reads the run files of the tape probe and prints the tables for the note. It runs no world.
 *
 *   deno run -A --no-lock experiments/tape/report.ts [seeds, default 1,2,3,4]
 *
 * For each lead-in seed it checks that sheets A and B forked from the same state, then gives, for each sheet at the
 * end: how many different commonest outlines the sixteen tanks hold, how unlike the tanks are, the same against two
 * yardsticks (a tank against itself earlier, and tanks from different lead-in seeds), and the end rule. Writes
 * runs/ideas-2026-12-24/tape/summary.json.
 */
import { drawShape } from '../../apps/lab/src/parts/measure.ts';
import { mixDistance, type EndRule, type SheetRead, type TankRead } from '../../apps/lab/src/tape/measure.ts';

interface Run {
  sheet: 'A' | 'B'; seed: number;
  settings: { leadIn: number; steps: number; tanks: number };
  fork: { step: number; stateHash: string; read: TankRead };
  reads: { step: number; tanks: TankRead[]; sheet: SheetRead; selfDistance: number }[];
  rule: EndRule;
  final: { digests: number[]; stateHashes: string[] };
}

const dir = 'runs/ideas-2026-12-24/tape';
const seeds = (Deno.args[0] ?? '1,2,3,4').split(',').map(Number);
const load = async (name: string): Promise<Run | null> => {
  try { return JSON.parse(await Deno.readTextFile(`${dir}/${name}.json`)) as Run; } catch { return null; }
};
const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const f2 = (x: number) => (Number.isNaN(x) ? 'n/a' : x.toFixed(2));
const kindsText = (k: Record<string, number>) => Object.entries(k).filter(([, n]) => n > 0).map(([name, n]) => `${n} ${name}`).join(', ');

/** For one sheet: the yardsticks that need every read. */
function sheetNumbers(run: Run) {
  const reads = run.reads, end = reads[reads.length - 1]!, n = end.tanks.length;
  const asLongAgain = reads.reduce((best, r) => (Math.abs(r.step - run.settings.leadIn) < Math.abs(best.step - run.settings.leadIn) ? r : best), reads[1]!);
  // A tank against itself: one read back, and a fifth of the run back.
  const lag = (k: number) => mean(end.tanks.map((t, i) => mixDistance(t, reads[reads.length - 1 - k]!.tanks[i]!)));
  // "The same build at different times": each tank's end mix against the nearest mix another tank ever had after the fork.
  const nearest: number[] = [], sameTime: number[] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if (i === j) continue;
    sameTime.push(mixDistance(end.tanks[i]!, end.tanks[j]!));
    nearest.push(Math.min(...reads.slice(1).map((r) => mixDistance(end.tanks[i]!, r.tanks[j]!))));
  }
  // The same, a tank against its own past (not the last fifth of the run, which is too close to tell).
  const ownPast = end.tanks.map((t, i) => Math.min(...reads.slice(1, Math.floor(reads.length * 0.8)).map((r) => mixDistance(t, r.tanks[i]!))));
  const groups = new Map<string, number[]>();
  end.tanks.forEach((t, i) => { const key = t.outlines[0]?.[0] ?? ''; groups.set(key, [...(groups.get(key) ?? []), i + 1]); });
  return {
    endStep: end.step, asLongAgainStep: asLongAgain.step,
    atAsLongAgain: { distinctTop: asLongAgain.sheet.distinctTop, largestGroup: asLongAgain.sheet.largestGroup, unlike: asLongAgain.sheet.meanDistance, kinds: asLongAgain.sheet.kinds },
    atEnd: { distinctTop: end.sheet.distinctTop, largestGroup: end.sheet.largestGroup, unlike: end.sheet.meanDistance, least: end.sheet.minDistance, kinds: end.sheet.kinds },
    selfOneReadBack: lag(1), selfFifthBack: lag(Math.round((reads.length - 1) / 5)),
    nearestEver: mean(nearest), sameTime: mean(sameTime), ownPastNearest: mean(ownPast),
    rule: run.rule,
    bodies: [Math.min(...end.tanks.map((t) => t.bodies)), Math.max(...end.tanks.map((t) => t.bodies))],
    withMotorShare: end.tanks.map((t) => (t.grown ? t.withMotor / t.grown : 0)),
    meanCells: end.tanks.map((t) => t.meanCells),
    endBuilds: [...groups.entries()].sort((a, b) => b[1].length - a[1].length).map(([outline, tanks]) => ({ tanks, rows: outline ? drawShape(outline) : [] })),
  };
}

/**
 * Written after the long run was read, to name what the eye saw; it was not fixed beforehand. A "wall on a motor foot"
 * is one plain cell, a motor on its right, and a straight column of plain cells standing on the motor, and nothing
 * else. Returns its cell count, or 0 for any other outline.
 */
function footWall(outline: string): number {
  if (!outline) return 0;
  const cells = outline.split(' ');
  const tall = Math.max(...cells.map((c) => Number(/^-?\d+,(-?\d+)/.exec(c)![1])));
  const want = new Set([`0,${tall}p`, `1,${tall}m`, ...Array.from({ length: tall }, (_, y) => `1,${y}p`)]);
  return tall >= 1 && cells.length === want.size && cells.every((c) => want.has(c)) ? cells.length : 0;
}

/** For one sheet: how many tanks hold that build at chosen reads, how tall, when each tank first held it, and when tanks emptied. */
function footWallNumbers(run: Run) {
  const reads = run.reads, n = reads[0]!.tanks.length;
  const top = (t: TankRead) => footWall(t.outlines[0]?.[0] ?? '');
  const at = (r: Run['reads'][number]) => {
    const sizes = r.tanks.map(top).filter((x) => x > 0).sort((p, q) => p - q);
    return { step: r.step, tanks: sizes.length, smallest: sizes[0] ?? 0, largest: sizes[sizes.length - 1] ?? 0, empty: r.tanks.filter((t) => t.bodies === 0).length };
  };
  const end = reads[reads.length - 1]!;
  return {
    atFork: top(reads[0]!.tanks[0]!),
    reads: [8, 25, 50].map((i) => at(reads[Math.min(i, reads.length - 1)]!)),
    firstHeld: Array.from({ length: n }, (_, i) => reads.slice(1).find((r) => top(r.tanks[i]!) > 0)?.step ?? null),
    firstEmpty: Array.from({ length: n }, (_, i) => reads.slice(1).find((r) => r.tanks[i]!.bodies === 0)?.step ?? null),
    shareAtEnd: end.tanks.map((t) => (t.grown ? Math.round((100 * t.outlines.reduce((sum, [key, k]) => sum + (footWall(key) ? k : 0), 0)) / t.grown) : null)),
  };
}

const runs = new Map<string, Run>();
const summary: Record<string, unknown>[] = [];
for (const seed of seeds) {
  const a = await load(`seed-${seed}`), b = await load(`control-seed-${seed}`);
  if (a) runs.set(`A${seed}`, a);
  if (b) runs.set(`B${seed}`, b);
  if (!a && !b) { console.log(`seed ${seed}: no run files`); continue; }
  const one = (a ?? b)!;
  const sameFork = a && b ? a.fork.stateHash === b.fork.stateHash : null;
  if (sameFork === false) throw new Error(`seed ${seed}: sheets A and B did not fork from the same state`);
  if (a && b && JSON.stringify(a.settings) !== JSON.stringify(b.settings)) throw new Error(`seed ${seed}: sheets A and B were not run under the same settings`);
  for (const run of [a, b]) if (run && new Set(run.final.stateHashes).size !== run.final.stateHashes.length) console.log(`seed ${seed}, sheet ${run.sheet}: NOTE two tanks ended in the very same state`);
  const fr = one.fork.read;
  console.log(`\n## Lead-in seed ${seed}: fork at step ${one.fork.step} (state ${one.fork.stateHash}${sameFork ? ', the same for both sheets' : ''})`);
  console.log(`At the fork: ${fr.bodies} bodies, ${fr.grown} grown, ${fr.lines} founder families, kind ${fr.kind}, ${fr.withMotor} grown with a motor, ${fr.programs} programs, the commonest on ${fr.topProgramN} bodies (${fr.topProgram}); ${fr.outlines.length} outlines, the commonest on ${fr.outlines[0]?.[1] ?? 0} of ${fr.grown} grown.`);
  const row: Record<string, unknown> = { seed, fork: { step: one.fork.step, stateHash: one.fork.stateHash, sameForBothSheets: sameFork, bodies: fr.bodies, grown: fr.grown, families: fr.lines, kind: fr.kind, programs: fr.programs, commonestProgramOn: fr.topProgramN, outlines: fr.outlines.length } };
  for (const [label, run] of [['A', a], ['B', b]] as const) {
    if (!run) continue;
    const s = sheetNumbers(run);
    row[label] = s;
    console.log(`Sheet ${label}, ${s.endStep} steps after the fork:`);
    console.log(`  after as long again (+${s.asLongAgainStep}): ${s.atAsLongAgain.distinctTop} different commonest outlines among ${run.settings.tanks} (largest group ${s.atAsLongAgain.largestGroup}), unlike ${f2(s.atAsLongAgain.unlike)}; ${kindsText(s.atAsLongAgain.kinds)}`);
    console.log(`  at the end: ${s.atEnd.distinctTop} different commonest outlines (largest group ${s.atEnd.largestGroup}), unlike ${f2(s.atEnd.unlike)} (least ${f2(s.atEnd.least)}); ${kindsText(s.atEnd.kinds)}; bodies ${s.bodies[0]} to ${s.bodies[1]}`);
    console.log(`  a tank against itself: one read back ${f2(s.selfOneReadBack)}, a fifth of the run back ${f2(s.selfFifthBack)}`);
    console.log(`  two tanks at the end ${f2(s.sameTime)}; the same two with the second taken at whichever read after the fork it was nearest ${f2(s.nearestEver)} (mean over pairs); a tank against its own nearest read in the first four fifths ${f2(s.ownPastNearest)}`);
    console.log(`  end rule: ${JSON.stringify(s.rule)}`);
    console.log(`  share of grown bodies that have a motor now, tank by tank: ${s.withMotorShare.map((x) => Math.round(x * 100)).join(' ')}`);
    console.log(`  cells a grown body has now (after any shedding), tank by tank: ${s.meanCells.map((x) => x.toFixed(1)).join(' ')}`);
    const fw = footWallNumbers(run);
    (row[label] as Record<string, unknown>).footWall = fw;
    console.log(`  wall on a motor foot (named after the run): the fork state ${fw.atFork ? `held it, ${fw.atFork} cells` : 'did not hold it'}; ${fw.reads.map((r) => `at +${r.step} it is the commonest outline in ${r.tanks} of ${run.settings.tanks} tanks (${r.smallest} to ${r.largest} cells), ${r.empty} tanks empty`).join('; ')}`);
    console.log(`  first read at which each tank held it: ${fw.firstHeld.map((x) => x ?? 'never').join(' ')}`);
    console.log(`  first read at which each tank was empty: ${fw.firstEmpty.map((x) => x ?? '-').join(' ')}`);
    console.log(`  share of grown bodies with that build at the end, tank by tank: ${fw.shareAtEnd.map((x) => x ?? '-').join(' ')}`);
    const kindReads = (i: number, kind: string) => run.reads.slice(1).filter((r) => r.tanks[i]!.kind === kind).map((r) => r.step);
    const everSplit = s.withMotorShare.map((_, i) => kindReads(i, 'split'));
    const kindsOverTime = { tanksEverSplit: everSplit.filter((x) => x.length > 0).length, lastSplitRead: everSplit.map((x) => x[x.length - 1] ?? null), firstMotorRead: s.withMotorShare.map((_, i) => kindReads(i, 'motor')[0] ?? null) };
    (row[label] as Record<string, unknown>).kindsOverTime = kindsOverTime;
    console.log(`  kinds over time: ${kindsOverTime.tanksEverSplit} of ${run.settings.tanks} tanks read "split" at some read; last such read, tank by tank: ${kindsOverTime.lastSplitRead.map((x) => x ?? '-').join(' ')}`);
    console.log(`  first read at which each tank read "motor": ${kindsOverTime.firstMotorRead.map((x) => x ?? 'never').join(' ')}`);
    for (const g of s.endBuilds) console.log(`  tanks ${g.tanks.join(',')} end with commonest outline:\n${g.rows.map((r) => `      ${r}`).join('\n')}`);
  }
  summary.push(row);
}

// Tanks that share nothing: the ends of sheet A (and of sheet B) from different lead-in seeds.
const across: Record<string, number> = {};
for (const label of ['A', 'B']) {
  const d: number[] = [];
  for (const s of seeds) for (const t of seeds) {
    if (s >= t) continue;
    const x = runs.get(`${label}${s}`), y = runs.get(`${label}${t}`);
    if (!x || !y) continue;
    if (x.settings.steps !== y.settings.steps || x.settings.leadIn !== y.settings.leadIn) throw new Error(`seeds ${s} and ${t} were not run to the same length`);
    for (const p of x.reads[x.reads.length - 1]!.tanks) for (const q of y.reads[y.reads.length - 1]!.tanks) d.push(mixDistance(p, q));
  }
  across[label] = mean(d);
  console.log(`\nSheet ${label} tanks from different lead-in seeds, at the end: unlike ${f2(across[label]!)} (${d.length} pairs)`);
}
await Deno.writeTextFile(`${dir}/summary.json`, JSON.stringify({ seeds, across, rows: summary }, null, 1));
