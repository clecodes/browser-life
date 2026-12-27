/**
 * Can selection see a good habit if we plant one? Seeds 5 and 6.
 *
 * Three of the 60 founders (5%) are given a hand-made stretch in place of the straight one, and a mark that forks
 * copy. Each seed is planted 20 times, on pens 0-2, 3-5 and so on, so every founder is planted once. Beside it, the
 * same 20 plantings with the mark alone and the stretch left straight: what drift does to 5%.
 *
 * The main reading is with swerves not stored (the control setting), so the habit is copied exactly and "the share of
 * live pens that carry it" is well defined. A second reading stores swerves as the world does; there the mark only
 * says a pen descends from a planted one, and the pens still carrying the habit itself are counted apart.
 * A planting in which the world ends with no pen drawing has no share, and is counted apart, not averaged in.
 *
 * The habits are built from the sheet's own arithmetic. A row arrives every 4 steps, so a pen that climbs faster
 * than one row in 4 steps spends the rest of its time waiting at the top, and a pen forks once a stretch of 96 moves.
 * A habit that wastes its moves sideways therefore forks more often for each row of carpet, as long as it still climbs
 * fast enough, and as long as the branch, which is the same shape turned a quarter round, still climbs too.
 *   kink     48 one way, 48 an eighth of a turn off it: the gentlest bend there is. It wastes almost nothing, and is
 *            here to show whether a habit is punished in step with how much it bends.
 *   stair    48 one way, 48 at a right angle: climbs 1 row in 2 moves, and so does one branch in two.
 *   serpent  48 across, 14 up, 20 back, 14 up: climbs 30 rows in 96 moves, and one branch in two climbs 28.
 *
 *   deno run -A --no-lock experiments/scrawl/plant.ts [rows, default 10000] [settings as JSON]
 */
import { ScrawlWorld, tapeText } from '../../apps/lab/src/scrawl/kernel.ts';
import { OUT } from './look.ts';

const rows = Number(Deno.args[0] ?? 10_000);
const settings = JSON.parse(Deno.args[1] ?? '{}');
const cfg = new ScrawlWorld(settings, false).cfg;
const L = cfg.stretch, steps = rows * cfg.scrollEvery;
if (L !== 96) throw new Error('the hand-made habits are written for a stretch of 96');

/** A stretch from legs: turn so many eighths (one a move), then straight on for the rest of the leg. */
function habit(legs: [number, number][]): Int8Array {
  const t = new Int8Array(L);
  let at = 0;
  for (const [turn, length] of legs) {
    for (let k = 0; k < Math.abs(turn); k++) t[at + k] = Math.sign(turn);
    at += length;
  }
  if (at !== L || t.reduce((s, v) => s + v, 0) !== 0) throw new Error('a habit must fill the stretch and end as it began');
  return t;
}
const HABITS: Record<string, Int8Array> = { kink: habit([[1, 48], [-1, 48]]), stair: habit([[2, 48], [-2, 48]]), serpent: habit([[2, 48], [-2, 14], [-2, 20], [2, 14]]) };

// First each habit alone, copied exactly, at all eight headings: does its family keep drawing?
const alone: Record<string, number> = {};
for (const [name, tape] of Object.entries(HABITS)) {
  let alive = 0, swerved = 0;
  for (let h = 0; h < 8; h++) {
    // With forking off, two stretches on blank paper: a habit that crosses its own line would swerve.
    const lone = new ScrawlWorld({ ...settings, seed: 5, pens: 0, remember: false, forkAbove: cfg.ink + 1 });
    lone.addPen(cfg.width >> 1, cfg.rows >> 1, h, tape);
    for (let t = 0; t < L * 2; t++) lone.stepOnce();
    if (lone.tally.swerves || lone.tally.stops) swerved++;
    const w = new ScrawlWorld({ ...settings, seed: 5, pens: 0, remember: false });
    w.addPen(cfg.width >> 1, cfg.rows >> 1, h, tape);
    while (w.step < steps) w.stepOnce();
    if (w.pens.length) alive++;
  }
  alone[name] = alive;
  console.log(`${name} (${tapeText(tape)}) alone, copied exactly: family still drawing after ${rows} rows from ${alive} of 8 headings${swerved ? `; it ran into itself from ${swerved}` : ''}.`);
}

interface Line { seed: number; habit: string; remember: boolean; startShare: number; plantings: number; counted: number; meanShare: number; meanExact: number; tookOver: number; gone: number; empty: number; shares: (number | null)[] }
const lines: Line[] = [];
const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;
function plant(seed: number, name: string, remember: boolean): Line {
  const shares: (number | null)[] = [];
  let tookOver = 0, gone = 0, empty = 0, sum = 0, sumExact = 0, startShare = 0;
  const text = name === 'mark only' ? '' : tapeText(HABITS[name]);
  for (let k = 0; k * 3 + 2 < cfg.pens; k++) {
    const w = new ScrawlWorld({ ...settings, seed, remember });
    for (const p of w.pens.slice(k * 3, k * 3 + 3)) w.replant(p.id, text ? HABITS[name] : p.tape, 1);
    startShare = w.pens.filter((p) => p.mark === 1).length / w.pens.length;
    while (w.step < steps) w.stepOnce();
    if (w.census().residual !== 0) throw new Error('ink made or lost');
    if (!w.pens.length) { empty++; shares.push(null); continue; }
    const marked = w.pens.filter((p) => p.mark === 1);
    const share = marked.length / w.pens.length;
    shares.push(Math.round(share * 1000) / 1000);
    sum += share;
    sumExact += (text ? marked.filter((p) => tapeText(p.tape) === text).length : marked.length) / w.pens.length;
    if (share > 0.5) tookOver++;
    if (share === 0) gone++;
  }
  const counted = shares.length - empty;
  return { seed, habit: name, remember, startShare, plantings: shares.length, counted, meanShare: counted ? sum / counted : 0, meanExact: counted ? sumExact / counted : 0, tookOver, gone, empty, shares };
}
for (const seed of [5, 6]) {
  for (const remember of [false, true]) {
    for (const name of ['mark only', ...Object.keys(HABITS)]) {
      const l = plant(seed, name, remember);
      lines.push(l);
      const who = remember ? 'pens descended from the planted ones' : 'marked pens';
      console.log(`seed ${seed}, ${remember ? 'swerves stored' : 'copying exact'}, ${name}: planted on ${pct(l.startShare)} of pens, ${l.plantings} plantings. After ${rows} rows, in the ${l.counted} where pens were still drawing, ${who} were ${pct(l.meanShare)} of live pens on average${name !== 'mark only' && remember ? ` and pens still carrying the habit itself ${pct(l.meanExact)}` : ''}; more than half in ${l.tookOver}, none in ${l.gone}. World empty in ${l.empty}.`);
    }
  }
}
Deno.mkdirSync(OUT, { recursive: true });
Deno.writeTextFileSync(`${OUT}plant.json`, JSON.stringify({ settings: cfg, rows, habits: Object.fromEntries(Object.entries(HABITS).map(([k, v]) => [k, tapeText(v)])), alone, lines }, null, 1));
