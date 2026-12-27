/**
 * Can copying reach a working variant from the founder? Two counts.
 *
 * 1. The founder's nearest variants. The only change this world allows is a stored swerve, so the nearest variants are
 *    the straight stretch with one turn stored (96 places, two sides: 192), and with two (the first at place 0, the
 *    second anywhere, four pairs of sides: 380, which is every shape two stored turns can make).
 *    "Changes the drawing" means the squares it would ink in eight stretches on endless blank paper differ from the
 *    founder's (worked out from the turns alone, at each of two headings).
 *    "Still works" means: put alone on a blank sheet, heading up the sheet and then up and across, its family is
 *    still drawing after 5,000 rows, first with copying kept exact (swerves not stored) and then as the world really is.
 *
 * 2. In a founder carpet (seeds 5 and 6, swerves stored): how often is a swerve stored, how often does the pen come
 *    round to that place in its stretch again and make the stored turn, and how often does a fork pass on a changed
 *    stretch? Stores and forks are counted as they happen.
 *
 *   deno run -A --no-lock experiments/scrawl/mutants.ts [steps for part 2, default 200000] [settings as JSON] [every]
 *
 * `every` (default 1) takes only every so-manyth variant, for a quick trial of the tool.
 */
import { DX, DY, ScrawlWorld, tapeText } from '../../apps/lab/src/scrawl/kernel.ts';
import { OUT } from './look.ts';

const settings = JSON.parse(Deno.args[1] ?? '{}');
const base = new ScrawlWorld({ ...settings, pens: 0 }, false).cfg;
const L = base.stretch, ROWS = 5000;
const founder = new Int8Array(L);

/** The squares a stretch inks in eight stretches on endless blank paper. */
function trace(tape: Int8Array, h: number): string {
  let x = 0, y = 0;
  const squares: string[] = [];
  for (let m = 0; m < L * 8; m++) {
    h = (h + tape[m % L]) & 7;
    x += DX[h]; y += DY[h];
    squares.push(`${x},${y}`);
  }
  return squares.join(' ');
}
function alone(tape: Int8Array, h: number, remember: boolean): ScrawlWorld {
  const w = new ScrawlWorld({ ...settings, seed: 5, pens: 0, remember });
  w.addPen(base.width >> 1, base.rows >> 1, h, tape);
  for (let t = 0; t < ROWS * base.scrollEvery; t++) w.stepOnce();
  if (w.census().residual !== 0) throw new Error('ink made or lost');
  return w;
}

interface Count { variants: number; runs: number; seen: number; exact: number; real: number; kept: number }
function scan(variants: Int8Array[]): Count {
  const c: Count = { variants: variants.length, runs: 0, seen: 0, exact: 0, real: 0, kept: 0 };
  for (const tape of variants) {
    const text = tapeText(tape);
    if ([0, 1].some((h) => trace(tape, h) !== trace(founder, h))) c.seen++;
    for (const h of [0, 1]) {
      c.runs++;
      if (alone(tape, h, false).pens.length) c.exact++;
      const real = alone(tape, h, true);
      if (real.pens.length) c.real++;
      if (real.pens.some((p) => tapeText(p.tape) === text)) c.kept++;
    }
  }
  return c;
}
const withTurns = (turns: [number, number][]) => { const t = new Int8Array(L); for (const [at, side] of turns) t[at] = side; return t; };
const one: Int8Array[] = [], twoSame: Int8Array[] = [], twoOpposite: Int8Array[] = [];
for (let at = 0; at < L; at++) for (const s of [1, -1]) one.push(withTurns([[at, s]]));
for (let at = 1; at < L; at++) for (const a of [1, -1]) { twoSame.push(withTurns([[0, a], [at, a]])); twoOpposite.push(withTurns([[0, a], [at, -a]])); }

const every = Number(Deno.args[2] ?? 1);
const thin = (v: Int8Array[]) => v.filter((_, i) => i % every === 0);
const say = (name: string, c: Count) => console.log(`${name}: ${c.variants} variants. ${c.seen} change the drawing. Family still drawing after ${ROWS} rows, in ${c.runs} runs (two headings each): ${c.exact} with copying exact, ${c.real} as the world is, and in ${c.kept} of those ${c.runs} runs a pen still carries the variant unchanged.`);
const part1 = { founder: scan([founder]), one: scan(thin(one)), twoSame: scan(thin(twoSame)), twoOpposite: scan(thin(twoOpposite)) };
say('The founder itself', part1.founder);
say('One stored turn', part1.one);
say('Two stored turns to the same side', part1.twoSame);
say('Two stored turns to opposite sides', part1.twoOpposite);

// Part 2: what happens to stored swerves in a real founder carpet.
const steps = Number(Deno.args[0] ?? 200_000);
const plainText = tapeText(founder);
const part2 = [];
for (const seed of [5, 6]) {
  const w = new ScrawlWorld({ ...settings, seed, remember: true });
  /** Stored swerves not yet made again, by pen and place in the stretch. */
  const waiting = new Map<number, Set<number>>();
  /** For each pen that ever stored a swerve: when first, and when last seen. */
  const life = new Map<number, { since: number; last: number; netZero: boolean }>();
  const passed = new Set<string>();
  let stores = 0, again = 0, overwritten = 0, forks = 0, changedForks = 0;
  let storedNow = new Set<string>();
  w.watch = (what, id, at, tape) => {
    if (what === 'fork') { forks++; if (tape !== plainText) { changedForks++; passed.add(tape); } return; }
    stores++;
    storedNow.add(`${id}:${at}`);
    const mine = waiting.get(id) ?? new Set<number>();
    if (mine.has(at)) overwritten++;
    mine.add(at);
    waiting.set(id, mine);
    if (!life.has(id)) life.set(id, { since: w.step, last: w.step, netZero: false });
  };
  let phases = new Map<number, number>();
  while (w.step < steps) {
    storedNow = new Set();
    w.stepOnce();
    const now = new Map<number, number>();
    for (const p of w.pens) {
      now.set(p.id, p.phase);
      const l = life.get(p.id);
      if (l) { l.last = w.step; l.netZero = p.tape.reduce((s, t) => s + t, 0) % 8 === 0; }
      // The place it has just drawn, if it moved: a stored swerve there that was not stored this very step was made again.
      const was = phases.get(p.id);
      if (was === undefined || was === p.phase) continue;
      const mine = waiting.get(p.id);
      if (mine?.has(was) && !storedNow.has(`${p.id}:${was}`)) { again++; mine.delete(was); }
    }
    phases = now;
  }
  if (stores !== w.tally.swerves || forks !== w.tally.forks) throw new Error('the watcher missed a store or a fork');
  const all = [...life.values()];
  const lives = all.map((c) => c.last - c.since).sort((a, b) => a - b);
  const line = {
    seed, steps, stores, madeAgain: again, overwrittenFirst: overwritten, pensThatStored: all.length,
    outlivedASheet: all.filter((c) => c.last - c.since >= base.rows * base.scrollEvery).length, netZeroAtLast: all.filter((c) => c.netZero).length,
    middleLife: lives[lives.length >> 1] ?? 0, longestLife: lives.at(-1) ?? 0, forks, changedForks, differentPassedOn: passed.size, pensAtEnd: w.pens.length,
  };
  part2.push(line);
  console.log(`Founder carpet, seed ${seed}, ${steps} steps: ${line.stores} swerves stored, by ${line.pensThatStored} pens. ${line.madeAgain} of the stored swerves were made again a stretch later; ${line.overwrittenFirst} were stored over first; the rest were lost with their pen. Of the ${line.pensThatStored} pens, ${line.outlivedASheet} lasted longer after their first stored swerve than it takes a sheet to pass, and ${line.netZeroAtLast} had no net turn in their stretch when last seen. Middle life after the first stored swerve ${line.middleLife} steps, longest ${line.longestLife}. Of ${line.forks} forks, ${line.changedForks} passed on a changed stretch (${line.differentPassedOn} different ones).`);
}
Deno.mkdirSync(OUT, { recursive: true });
Deno.writeTextFileSync(`${OUT}mutants.json`, JSON.stringify({ settings: base, rows: ROWS, every, part1, part2 }, null, 1));
