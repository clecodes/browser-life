/**
 * The rung 4 reading of climb 5 (docs/eukaryote-2026-12-25/PROMPT-5.md, section 7). Not to be changed once its hash is logged. What a way of living, a link, a seat and a chain are, and when a chain
 * holds, is in apps/lab/src/softroam/chains.ts, whose hash is logged with this one; what is counted, when, and the bar are here.
 *
 *  - A run is one seed and one arm of a named world (a settings object of inner.ts, by name), from identical founders. Every spell (1,000 steps) the ledger gives the share of all living cells in
 *    each chain. Whether a chain holds is read at the end of every spell over the last ten: a window of 10,000 steps that moves on by one spell.
 *  - **At the end**: it holds at the last spell of the run.
 *  - **Pushed under**: chain X held; from some spell on its average is under 5% and it does not hold, for 20,000 steps, and in the later half of those has less than half of the most it ever had. Chain Y first
 *    held later than X did, holds through that later half, and has grown by 2.5% of all cells or more since X was at its most. Y must differ from X in a step, not in how cells sit only, and
 *    neither may be the first part of the other. The largest such Y is named. A chain is pushed once; a fall within 10,000 steps of the fall before it counts as one with it.
 *  - **Errors off**: the dish at the end of the run goes on for 30,000 steps with no copy error of any kind (`armErrors`); a chain still holds when it holds at the end of those.
 *  - ALIVE: 150 outer cells or more at the end of the run, and at the end of the errors-off steps.
 *  - ONE CELL DOES IT ALL: over the last ten spells half or more of all matter handled was handled by cells that live on light, let out spent matter in the main and had a tenth or less from others.
 *  - **The bar** (ending A): (1) on 3 seeds or more a chain not on the LIST holds at the end and with errors off; (2) on 2 seeds or more chains were pushed under twice or more; (3) the
 *    four seeds do not end with the same set of holding chains; (4) in `armRecipe` 1 and 2 both fail; and every dish is ALIVE with residual 0. It is a reading only for seeds 1 to 4, all
 *    five arms, 360,000 steps, no --ov, the settings the named world has now, one law of forms, and the ledger, the reading and the LIST as they are now; otherwise it is printed as a SCREEN.
 *  - The LIST (experiments/softroam/rung4-list.json): what we would have drawn. The first part of a chain on it is on it too. A name in it may have * for a seat, a way, or one form of a way. Beside a
 *    chain that is not on it the reading says whether its steps are, with cells sitting otherwise.
 *  - Who made a unit of matter is a draw (chains.ts): --redraw N starts that draw elsewhere, in the same world, to see how much the shares owe to it.
 *
 *   deno run -A --no-lock experiments/softroam/rung4-reading.ts --check                                                      the tool on dishes built by hand
 *   deno run -A --no-lock experiments/softroam/rung4-reading.ts --one seed:arm --world NAME [--steps 360000] [--ov '{...}'] [--redraw N] [--keep dish.bin]   one line of JSON
 *   deno run -A --no-lock experiments/softroam/rung4-reading.ts --errors-off kept.bin                                        the chains of a kept dish with errors off
 *   deno run -A --no-lock experiments/softroam/rung4-reading.ts --judge runs.jsonl
 */
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import * as worlds from '../../apps/lab/src/softroam/inner.ts';
import { atLeast, ChainLedger, HOLD, holding, SPELL, type Spell, WINDOW } from '../../apps/lab/src/softroam/chains.ts';
import { keepWorld, wakeWorld } from '../../apps/lab/src/softroam/keep.ts';
import { formsLaw, FOUNDER_TRAITS, packRecipe, planEntry, RECIPE_LEN, ROAM_GENES, type SoftRoamConfig, SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { foundSoftRoam, softRoamConfig } from '../../apps/lab/src/softroam/view.ts';

const FULL = 360_000, OFF = 30_000, LIVE = 150;
/** Spells a chain must be under for, and how close two falls may be to count as one. */
const UNDER = 20, APART = 10;
const SEEDS = [1, 2, 3, 4];
const ARMS: Record<string, Partial<SoftRoamConfig>> = { world: {}, armRecipe: { armRecipe: true }, armNoTrade: { armNoTrade: true }, armNoFlow: { armNoFlow: true }, armReach: { armReach: true } };
const LIST_FILE = new URL('./rung4-list.json', import.meta.url);
/** The reading, the LIST, the ledger and the yield table as they are on disk. */
const code = (): string => ['./rung4-reading.ts', './rung4-list.json', '../../apps/lab/src/softroam/chains.ts', '../../apps/lab/src/softroam/forms.ts'].map((f) => createHash('sha1').update(readFileSync(new URL(f, import.meta.url))).digest('hex')).join(' ');

/** A spell as kept: chains by name as [cells, units crossed]. */
interface Row { step: number; outer: number; cells: number; chains: Record<string, [number, number]>; ways: Record<string, number>; moved: number; alone: number }
interface Run { world: string; /** Every setting the world ran with. */ settings: string; ov: string; law: string; code: string; redraw: number; seed: number; arm: string; steps: number; residual: number; digest: number; spells: Row[]; off: Row[]; joined: number; inner: number }
const rowOf = (s: Spell): Row => ({ step: s.step, outer: s.outer, cells: s.cells, chains: Object.fromEntries(s.chains.map((c) => [c.name, [c.cells, c.crossed]])), ways: s.ways, moved: s.moved, alone: s.alone });
const share = (r: Row, name: string): number => (r.cells === 0 ? 0 : (r.chains[name]?.[0] ?? 0) / r.cells);
const shares = (rows: readonly Row[], name: string, to = rows.length): number[] => rows.slice(Math.max(0, to - WINDOW), to).map((r) => share(r, name));
const mean = (v: readonly number[]): number => (v.length === 0 ? 0 : v.reduce((a, b) => a + b, 0) / v.length);

/** Step a world and read it, whole spells only. `worst` is the largest matter residual seen, every 50 steps. */
function readOn(w: SoftRoamWorld, steps: number, redraw = 1): { spells: Row[]; worst: number } {
  const ledger = new ChainLedger();
  w.watching = true;
  w.makerDraw = redraw;
  const spells: Row[] = [];
  let worst = 0;
  for (let i = 1; i <= steps; i++) {
    w.stepOnce();
    ledger.observe(w);
    if (i % 50 === 0) worst = Math.max(worst, Math.abs(w.census().residual));
    if (i % SPELL === 0) spells.push(rowOf(ledger.close(w)));
  }
  return { spells, worst };
}

function errorsOff(bytes: Uint8Array): { off: Row[]; worst: number } {
  const { world } = wakeWorld(bytes, { armErrors: true });
  const { spells, worst } = readOn(world, OFF);
  return { off: spells, worst };
}

function checkFounders(w: SoftRoamWorld): void {
  if (!w.formsOn) throw new Error('not a world of forms: the livings are still a list we wrote');
  const r = packRecipe(w.table!.founder);
  const first = w.alive.indexOf(1);
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c]) continue;
    for (let k = 0; k < 2 * RECIPE_LEN; k++) if (w.book[c * 2 * RECIPE_LEN + k] !== r[k % RECIPE_LEN]) throw new Error('a founder has another recipe');
    if (FOUNDER_TRAITS.some((v, k) => w.trait[c * 4 + k] !== v) || w.hostOf[c] >= 0 || w.bodySize[w.body[c]] !== 1 || w.pid[c] !== w.pid[first]) throw new Error('the founders are not identical single cells');
    for (let g = 0; g < ROAM_GENES; g++) if (w.genes[c * ROAM_GENES + g] !== w.genes[first * ROAM_GENES + g]) throw new Error('the founders differ in a gene');
    if (w.rolesOn && w.role[c] !== 0) throw new Error('a founder works by its second recipe');
  }
  for (const p of w.plans) for (const e of p) if (e >>> 12 !== 0) throw new Error('a founder plan has a bit set');
}

const worldOf = (name: string): Partial<SoftRoamConfig> => {
  const s = (worlds as unknown as Record<string, unknown>)[name];
  if (!/^[A-Z0-9_]+_WORLD$/.test(name) || typeof s !== 'object' || s === null) throw new Error(`inner.ts has no world ${name}`);
  return s as Partial<SoftRoamConfig>;
};

const settingsOf = (name: string, ov: Partial<SoftRoamConfig>, arm: string, seed: number): string => JSON.stringify(foundSoftRoam({ seed, start: 'inner', overrides: { ...worldOf(name), ...ov, ...ARMS[arm] } }).cfg);

function runOne(seed: number, arm: string, name: string, steps: number, ov: Partial<SoftRoamConfig>, keep?: string, redraw = 1): Run {
  if (!(Number.isInteger(seed) && seed >= 1 && seed <= 12)) throw new Error('seeds 1 to 4 (5 to 12 to look): later ones are kept for a confirmation');
  if (!Object.hasOwn(ARMS, arm)) throw new Error(`no arm ${arm}`);
  for (const k of Object.keys(ov)) if (k.startsWith('arm') || k === 'seed') throw new Error(`--ov may not set ${k}`);
  if (!(steps > 0 && steps % (WINDOW * SPELL) === 0)) throw new Error('whole tens of thousands of steps only');
  const w = foundSoftRoam({ seed, start: 'inner', overrides: { ...worldOf(name), ...ov, ...ARMS[arm] } });
  const settings = settingsOf(name, ov, arm, seed);
  if (JSON.stringify(w.cfg) !== settings) throw new Error('the world is not the one named');
  checkFounders(w);
  const was = code();
  const { spells, worst } = readOn(w, steps, redraw);
  if (w.placedInside !== 0 || w.handRecipes !== 0) throw new Error('something was placed by hand');
  const kept = keepWorld(w);
  if (keep) { mkdirSync(dirname(keep), { recursive: true }); writeFileSync(keep, gzipSync(kept, { level: 9 })); }
  let joined = 0, inner = 0, outer = 0;
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c] || w.hostOf[c] >= 0) continue;
    outer++;
    if (w.bodySize[w.body[c]] > 1) joined++;
    let has = false;
    for (let g = w.gHead[c]; g >= 0; g = w.gNext[g]) if (w.passes[g] >= worlds.LINE_PASSES) has = true;
    if (has) inner++;
  }
  const { off, worst: worstOff } = errorsOff(kept);
  return { world: name, settings, ov: JSON.stringify(ov), law: formsLaw(), code: was, redraw, seed, arm, steps, residual: Math.max(worst, worstOff), digest: w.digest(), spells, off, joined: joined / (outer || 1), inner: inner / (outer || 1) };
}

// ------------------------------------------------------------------ the LIST and the bar

interface List { ours: string[]; codex: string[] }
const partFits = (p: string, t: string): boolean => p === '*' || p === t || (p.includes('>') && t.includes('>') && p.split('>').every((x, i) => x === '*' || x === t.split('>')[i]));
const parts = (name: string): string[] => name.split(' ');
export const listed = (name: string, list: readonly string[]): boolean => list.some((l) => { const p = parts(l), t = parts(name); return p.length >= t.length && t.every((x, i) => partFits(p[i], x)); });
/** The steps of a chain without the seats. */
const stepsOf = (name: string): string => parts(name).filter((_, i) => i % 2 === 0).join(' ');
const partOf = (a: string, b: string): boolean => a === b || b.startsWith(`${a} `);

interface Told { name: string; first: number; pushed: number; by: string; end: number; endHolds: boolean; off: number; offHolds: boolean; crossed: number; most: number; mostAt: number; onList: boolean; stepsOnList: boolean }
export function tell(r: Pick<Run, 'spells' | 'off'>, list: readonly string[]): Told[] {
  const W = r.spells, n = W.length;
  const names = new Set(W.flatMap((x) => Object.keys(x.chains)));
  const at = new Map<string, { hold: boolean[]; mean: number[]; first: number }>();
  for (const k of names) {
    const v = W.map((x) => share(x, k));
    const hold = v.map((_, i) => holding(v.slice(0, i + 1).slice(-WINDOW)));
    if (hold.includes(true)) at.set(k, { hold, mean: v.map((_, i) => mean(v.slice(Math.max(0, i + 1 - WINDOW), i + 1))), first: hold.indexOf(true) });
  }
  const bare = list.map(stepsOf);
  return [...at].map(([name, x]) => {
    // Whole windows only.
    const full = x.mean.map((v, i) => (i + 1 >= WINDOW ? v : 0));
    let mostAt = 0;
    full.forEach((v, i) => { if (v > full[mostAt]) mostAt = i; });
    let pushed = -1, by = '';
    for (let j = x.first + 1; j + UNDER <= n && pushed < 0; j++) {
      if (!atLeast(x.mean[j - 1], HOLD)) continue;
      const span = Array.from({ length: UNDER }, (_, d) => j + d), late = span.slice(UNDER / 2);
      let peak = x.first;
      for (let i = WINDOW - 1; i < j; i++) if (full[i] > full[peak]) peak = i;
      if (span.some((i) => x.hold[i] || atLeast(x.mean[i], HOLD)) || late.some((i) => atLeast(x.mean[i], full[peak] / 2))) continue;
      const last = late[late.length - 1];
      const later = [...at].filter(([k, y]) => y.first > x.first && late.every((i) => y.hold[i]) && atLeast(y.mean[last] - y.mean[peak], HOLD / 2) && stepsOf(k) !== stepsOf(name) && !partOf(k, name) && !partOf(name, k));
      if (later.length === 0) continue;
      later.sort((a, b) => b[1].mean[last] - a[1].mean[last] || (a[0] < b[0] ? -1 : 1));
      pushed = j;
      by = later[0][0];
    }
    const off = shares(r.off, name);
    return { name, first: x.first, pushed, by, end: x.mean[n - 1], endHolds: x.hold[n - 1], off: mean(off), offHolds: holding(off), crossed: W.slice(Math.max(0, mostAt + 1 - WINDOW), mostAt + 1).reduce((t, w) => t + (w.chains[name]?.[1] ?? 0), 0), most: full[mostAt], mostAt, onList: listed(name, list), stepsOnList: listed(stepsOf(name), bare) };
  }).sort((a, b) => a.first - b.first || b.most - a.most || (a.name < b.name ? -1 : 1));
}
/** Falls to later chains, those within APART spells of the one before counted as one. */
export function pushes(told: readonly Told[]): number {
  let n = 0, last = -Infinity;
  for (const t of told.filter((x) => x.pushed >= 0).sort((a, b) => a.pushed - b.pushed)) { if (t.pushed - last > APART) n++; last = t.pushed; }
  return n;
}
const alive = (r: Run): boolean => r.spells[r.spells.length - 1].outer >= LIVE && r.off[r.off.length - 1].outer >= LIVE;

function judge(path: string): void {
  const list = JSON.parse(readFileSync(LIST_FILE, 'utf8')) as List;
  const both = [...list.ours, ...list.codex];
  const runs = readFileSync(path, 'utf8').split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l) as Run);
  const pct = (x: number): string => `${(100 * x).toFixed(1)}%`;
  for (const id of new Set(runs.map((r) => `${r.world} ${r.ov}`))) {
    const mine = runs.filter((r) => `${r.world} ${r.ov}` === id);
    const wrong: string[] = [];
    for (const s of SEEDS) for (const a of Object.keys(ARMS)) { const n = mine.filter((r) => r.seed === s && r.arm === a).length; if (n !== 1) wrong.push(`seed ${s} ${a}: ${n} runs`); }
    if (mine.some((r) => !SEEDS.includes(r.seed))) wrong.push('a seed that is not 1 to 4');
    if (mine.some((r) => r.steps !== FULL)) wrong.push(`not all ${FULL} steps`);
    if (mine.some((r) => r.ov !== '{}')) wrong.push('run with --ov');
    if (mine.some((r) => r.settings !== settingsOf(r.world, JSON.parse(r.ov) as Partial<SoftRoamConfig>, r.arm, r.seed))) wrong.push('not the settings that world has now');
    const hash = code();
    if (mine.some((r) => r.law !== formsLaw())) wrong.push('grown under another law of forms');
    if (mine.some((r) => r.code !== hash)) wrong.push('read with another ledger, reading or LIST');
    if (mine.some((r) => r.redraw !== 1)) wrong.push('makers drawn anew');
    const dead = mine.filter((r) => !alive(r) || r.residual !== 0);
    console.log(`RUNG 4 READING${wrong.length === 0 ? '' : ` (SCREEN, not a reading: ${wrong.slice(0, 3).join('; ')}${wrong.length > 3 ? `; ${wrong.length - 3} more` : ''})`} ${id}`);
    const verdict = new Map<string, { unlisted: number[]; pushes: number[]; ends: string[] }>();
    for (const arm of Object.keys(ARMS)) {
      const v = { unlisted: [] as number[], pushes: [] as number[], ends: [] as string[] };
      for (const r of mine.filter((x) => x.arm === arm).sort((a, b) => a.seed - b.seed)) {
        const last = r.spells[r.spells.length - 1], tail = r.spells.slice(-WINDOW), offLast = r.off[r.off.length - 1];
        const told = tell(r, both);
        const good = told.filter((t) => !t.onList && t.endHolds && t.offHolds);
        const falls = pushes(told);
        if (good.length > 0) v.unlisted.push(r.seed);
        if (falls >= 2) v.pushes.push(r.seed);
        v.ends.push(told.filter((t) => t.endHolds).map((t) => t.name).sort().join(' + '));
        const moved = tail.reduce((t, x) => t + x.moved, 0), solo = moved === 0 ? 0 : tail.reduce((t, x) => t + x.alone, 0) / moved;
        console.log(`seed ${r.seed} ${arm}: ${alive(r) ? 'ALIVE' : 'not ALIVE'} (${last.outer} outer of ${last.cells} cells at step ${last.step}, least ${Math.min(...tail.map((x) => x.outer))} in the last ten counts, ${pct(r.joined)} of outer joined, ${pct(r.inner)} hold an inherited inner cell), residual ${r.residual}; errors off ${offLast.outer} outer of ${offLast.cells}`);
        console.log(`  ways: ${Object.entries(last.ways).sort((a, b) => b[1] - a[1]).slice(0, 9).map(([k, n]) => `${k || 'none'} ${n}`).join(', ')}`);
        for (const t of told) console.log(`  ${t.onList ? 'on the LIST ' : 'NOT ON LIST '} [${t.name}] first held at ${r.spells[t.first].step}, most ${pct(t.most)} at ${r.spells[t.mostAt].step} (about ${t.crossed} units crossed then, by drawn makers), at the end ${pct(t.end)}${t.endHolds ? ' holds' : ''}, errors off ${pct(t.off)}${t.offHolds ? ' holds' : ''}${t.pushed >= 0 ? `, pushed under 5% at ${r.spells[t.pushed].step} by [${t.by}]` : ''}${/ gr /.test(t.name) ? '; over open ground in part' : ''}${!t.onList && t.stepsOnList ? '; its steps are on the LIST, cells sitting otherwise' : ''}`);
        if (told.length === 0) console.log('  no chain held 5% at any time');
        console.log(`  unlisted and holding with errors off: ${good.length}; falls to later chains: ${falls}; last arrival at ${told.length === 0 ? 'none' : r.spells[Math.max(...told.map((t) => t.first))].step}`);
        console.log(`  ONE CELL DOES IT ALL: ${solo >= 0.5 ? 'yes' : 'no'} (${pct(solo)} of the matter handled)`);
      }
      verdict.set(arm, v);
    }
    const w = verdict.get('world')!, a = verdict.get('armRecipe')!;
    const one = (v: typeof w): boolean => v.unlisted.length >= 3, two = (v: typeof w): boolean => v.pushes.length >= 2;
    const three = w.ends.length === 4 && new Set(w.ends).size > 1;
    const four = a.ends.length === 4 && !one(a) && !two(a);
    console.log(`BAR 1 an unlisted chain holds, errors off too, on 3 seeds or more: ${one(w) ? 'yes' : 'no'} (seeds ${w.unlisted.join(', ') || 'none'})`);
    console.log(`BAR 2 chains pushed under by later ones twice or more on 2 seeds or more: ${two(w) ? 'yes' : 'no'} (seeds ${w.pushes.join(', ') || 'none'})`);
    console.log(`BAR 3 the four seeds do not all end with the same chains: ${three ? 'yes' : 'no'}`);
    console.log(`BAR 4 in armRecipe 1 and 2 both fail: ${four ? 'yes' : 'no'} (${a.ends.length} runs; seeds ${a.unlisted.join(', ') || 'none'} and ${a.pushes.join(', ') || 'none'})`);
    console.log(`ALIVE and residual 0 in every run: ${dead.length === 0 ? 'yes' : `no (${dead.map((r) => `seed ${r.seed} ${r.arm}`).join(', ')})`}`);
    console.log(`${wrong.length === 0 ? 'THE BAR' : 'As a screen'}: ${one(w) && two(w) && three && four && dead.length === 0 ? 'MET' : 'not met'}`);
  }
}

// ------------------------------------------------------------------ the tool on dishes built by hand

/** Dishes in which every chain was put there by hand, and dishes with cells that only look like one. Cells neither move, swallow, digest, divide by themselves nor err. */
function check(): void {
  const cells = (name: string, want: string[], build: (w: SoftRoamWorld, rest: number, put: (x: number, y: number, steps: [number, number, number][], store?: number, plan?: number) => number, into: (h: number, steps: [number, number, number][]) => number) => void, ways?: Record<string, number>, arm: Partial<SoftRoamConfig> = {}, solo = false): boolean => {
    const w = new SoftRoamWorld(softRoamConfig({ seed: 1, start: 'inner', overrides: { ...worlds.FORMS_WORLD, armErrors: true, gulpRate: 0, digestMax: 0, leakMax: 0, shareMax: 0, life: 1_000_000, birthStore: 256, minStore: 1, day: undefined, foodSpread: 0, ...arm } as Partial<SoftRoamConfig> }));
    const rest = w.addPlan(new Array(16).fill(8));
    const still = new Array<number>(ROAM_GENES).fill(0);
    const put = (x: number, y: number, steps: [number, number, number][], store = 300, plan = rest): number => { const c = w.found(x * 1024 + 512, y * 1024 + 512, still, 0, store, plan); if (c < 0) throw new Error('no room'); w.setRecipe(c, steps); return c; };
    const into = (h: number, steps: [number, number, number][]): number => { const c = w.foundInside(h, still, 0, 300, rest, [4, 4, 4, 4], [0, 0, 0, 0]); if (c < 0) throw new Error('no room inside'); w.setRecipe(c, steps); return c; };
    build(w, rest, put, into);
    w.watching = true;
    const ledger = new ChainLedger();
    let s!: Spell;
    // Every cell is held where it was put and at a store of 300, matter to and from the reservoir, so that nothing starves, fills up or drifts off.
    const at = Array.from({ length: w.cap }, (_, c) => (w.alive[c] ? [w.x[c], w.y[c]] : null));
    for (let i = 1; i <= 2 * SPELL; i++) {
      w.stepOnce();
      ledger.observe(w);
      for (let c = 0; c < w.cap; c++) { const p = at[c]; if (!p || !w.alive[c]) continue; w.reservoir += w.store[c] - 300; w.store[c] = 300; if (w.hostOf[c] < 0) { [w.x[c], w.y[c]] = p; w.vx[c] = w.vy[c] = 0; } }
      if (i % SPELL === 0) s = ledger.close(w);
    }
    const got = s.chains.map((c) => `${c.name} x${c.cells}`).sort();
    const ok = JSON.stringify(got) === JSON.stringify([...want].sort()) && w.census().residual === 0 && (solo ? s.alone === s.moved && s.moved > 0 : s.alone === 0) && (ways === undefined || Object.entries(ways).every(([k, n]) => s.ways[k] === n));
    console.log(`${ok ? 'ok  ' : 'BAD '} ${name}: found ${got.join(', ') || 'no chain'}${ok ? '' : `; wanted ${want.join(', ') || 'none'}; ways ${JSON.stringify(s.ways)}`}`);
    return ok;
  };
  const all = [
    cells('a maker with two takers inside it, three times', ['6>5 in 5>3 by 3>1 x9'], (_w, _r, put, into) => { for (const x of [5, 25, 45]) { const h = put(x, 10, [[6, 5, 16]]); into(h, [[5, 3, 16]]); into(h, [[3, 1, 16]]); } }),
    cells('a host living on what its guest lets out, and feeding another guest', ['6>4 on 4>3 in 3>2 x3'], (_w, _r, put, into) => { const h = put(10, 10, [[4, 3, 16]]); into(h, [[6, 4, 16]]); into(h, [[3, 2, 16]]); }),
    cells('one link only is no chain', [], (_w, _r, put, into) => { const h = put(10, 10, [[6, 5, 16]]); into(h, [[5, 3, 16]]); }, { '6>5': 1, '5>3': 1 }),
    cells('the same three ways in three places apart: nothing crosses, no chain', [], (_w, _r, put) => { put(5, 5, [[6, 5, 16]]); put(25, 25, [[5, 3, 16]]); put(45, 45, [[3, 1, 16]]); }, { '6>5': 1 }),
    cells('one cell doing it all is a way, not a chain', [], (_w, _r, put) => { put(10, 10, [[6, 4, 4], [4, 2, 6], [2, 0, 6]]); }, { '6>0': 1 }, { jobMix: 0, armReach: true }, true),
    cells('three cells on one spot of open ground', ['6>4 gr 4>3 gr 3>1 x3'], (w, _r, put) => { put(10, 10, [[6, 4, 16]]); const b = put(30, 10, [[4, 3, 16]]); const c = put(50, 10, [[3, 1, 16]]); for (const [k, dx] of [[b, -200], [c, 200]]) { w.x[k] = 10 * 1024 + 512 + dx; w.y[k] = 10 * 1024 + 512; } }),
    cells('two joined cells with a taker inside the second', ['6>4 to 4>2 in 2>0 x3'], (w, _r, put, into) => {
      const plan = w.addPlan([planEntry(0, 1, 1, 1), ...new Array(15).fill(8)]);
      const m = put(10, 10, [[6, 4, 16]], 600, plan);
      w.setRecipe(m, [[6, 4, 16]], [[4, 2, 16]]);
      w.stepOnce();
      const d = [...w.alive.keys()].find((c) => w.alive[c] && c !== m)!;
      into(d, [[2, 0, 16]]);
    }),
    cells('the same two joined with nothing let through the bond: what is taken off the ground says ground', ['6>4 gr 4>2 in 2>0 x3'], (w, _r, put, into) => {
      const plan = w.addPlan([planEntry(0, 1, 1, 1), ...new Array(15).fill(8)]);
      const m = put(10, 10, [[6, 4, 16]], 600, plan);
      w.setRecipe(m, [[6, 4, 16]], [[4, 2, 16]]);
      w.stepOnce();
      const d = [...w.alive.keys()].find((c) => w.alive[c] && c !== m)!;
      w.x[d] = w.x[m] + 200; w.y[d] = w.y[m];
      into(d, [[2, 0, 16]]);
    }, undefined, { armNoFlow: true }),
    cells('a chain that starts with a cell living on nobody known is none', [], (w, _r, put, into) => {
      const h = put(10, 10, [[4, 2, 16]]); into(h, [[2, 1, 16]]); into(h, [[1, 0, 16]]);
      const once = w.stepOnce.bind(w);
      w.stepOnce = () => { const n = Math.min(12, w.reservoir); w.reservoir -= n; w.within[h * w.formN + 3] += n; w.withinBy[h * w.formN + 3] = 99_999; once(); };
    }, { '4>2': 1, '2>1': 1, '1>0': 1 }),
    cells('the same living on the dead is one', ['3>2 in 2>1 by 1>0 x3'], (w, _r, put, into) => {
      const h = put(10, 10, [[3, 2, 16]]); into(h, [[2, 1, 16]]); into(h, [[1, 0, 16]]);
      const once = w.stepOnce.bind(w);
      w.stepOnce = () => { const n = Math.min(12, w.reservoir); w.reservoir -= n; w.within[h * w.formN + 2] += n; w.withinBy[h * w.formN + 2] = 0; once(); };
    }),
  ];
  // A pool two makers fill in shares of about ten to one: what is credited to each must follow what each let out.
  {
    const w = new SoftRoamWorld(softRoamConfig({ seed: 1, start: 'inner', overrides: { ...worlds.FORMS_WORLD, armErrors: true, gulpRate: 0, digestMax: 0, leakMax: 0, shareMax: 0, life: 1_000_000, birthStore: 256, minStore: 1, day: undefined } as Partial<SoftRoamConfig> }));
    const rest = w.addPlan(new Array(16).fill(8)), still = new Array<number>(ROAM_GENES).fill(0);
    const h = w.found(10_000, 10_000, still, 0, 300, rest);
    w.setRecipe(h, [[4, 3, 16]]);
    const guests = [16, 5].map((p) => { const g = w.foundInside(h, still, 0, 300, rest, [4, 4, 4, 4], [0, 0, 0, 0]); w.setRecipe(g, [[6, 4, p]]); return g; });
    w.watching = true;
    const ledger = new ChainLedger();
    for (let i = 1; i <= SPELL; i++) { w.stepOnce(); ledger.observe(w); for (const c of [h, ...guests]) { w.reservoir += w.store[c] - 300; w.store[c] = 300; } }
    ledger.close(w);
    const took = ledger.living(w.cid[h])!, out = guests.map((g) => ledger.living(w.cid[g])!.out[4]), got = guests.map((g) => (took.makers.get(w.cid[g] * 8 + 4) ?? []).reduce((a, b) => a + b, 0));
    const real = out[1] / (out[0] + out[1]), said = got[1] / (got[0] + got[1]);
    const ok = real > 0.03 && Math.abs(real - said) < 0.02;
    console.log(`${ok ? 'ok  ' : 'BAD '} one pool, two makers: the small one let out ${(100 * real).toFixed(1)}% of it and is credited with ${(100 * said).toFixed(1)}% of what was taken (units by maker are an estimate)`);
    all.push(ok);
  }
  // Three cells said to feed one another in a ring: the walk ends where it began. No world is stepped; the ledger is told of the meals.
  {
    const meals: number[] = [];
    for (const [taker, maker, from, to, units, left] of [[1, 3, 3, 5, 60, 45], [2, 1, 5, 3, 60, 30], [3, 2, 3, 3, 60, 60]]) meals.push(taker, maker, from, to, units, left, 3);
    const w = { watching: true, cap: 3, formN: 5, step: SPELL, alive: [1, 1, 1], cid: [1, 2, 3], hostOf: [-1, -1, -1], body: [1, 1, 1], meals } as unknown as SoftRoamWorld;
    const ledger = new ChainLedger();
    ledger.observe(w);
    const s = ledger.close(w);
    const ok = s.chains.length === 0;
    console.log(`${ok ? 'ok  ' : 'BAD '} a ring of three is no chain, and the walk ends: found ${s.chains.length} chains`);
    all.push(ok);
  }
  // Falls, on shares written by hand: ten thousand steps a window, two hundred spells of a thousand cells.
  {
    const X = '6>4 gr 4>2 gr 2>0', Y = '6>4 gr 4>3 gr 3>1', Z = '6>5 in 5>3 gr 3>2';
    type Shares = Record<string, number | undefined>;
    const run = (f: (i: number) => Shares): Pick<Run, 'spells' | 'off'> => { const spells = Array.from({ length: 200 }, (_, i): Row => ({ step: (i + 1) * SPELL, outer: 900, cells: 1000, chains: Object.fromEntries(Object.entries(f(i)).map(([k, v]) => [k, [v ?? 0, 100]])), ways: {}, moved: 1, alone: 0 })); return { spells, off: spells.slice(-30) }; };
    const falls = (f: (i: number) => Shares): number => pushes(tell(run(f), []));
    const cases: [string, number, number][] = [
      ['one takes the place of another', falls((i) => (i < 80 ? { [X]: 300 } : { [Y]: 300 })), 1],
      ['two such falls, far apart', falls((i) => (i < 60 ? { [X]: 300 } : i < 130 ? { [Y]: 300 } : { [Z]: 300 })), 2],
      ['two fall at once to one', falls((i) => (i < 80 ? { [X]: 300, [Y]: 200 } : { [Z]: 300 })), 1],
      ['one dies out long before another comes', falls((i) => (i < 40 ? { [X]: 300 } : i < 120 ? {} : { [Y]: 300 })), 0],
      ['one that wavers about 5% beside another', falls((i) => ({ [X]: i % 30 < 15 ? 52 : 47, ...(i > 40 ? { [Y]: 300 } : {}) })), 0],
      ['the same steps with cells sitting otherwise', falls((i) => (i < 80 ? { [X]: 300 } : { '6>4 to 4>2 gr 2>0': 300 })), 0],
      ['a chain that grows by a cell', falls((i) => (i < 80 ? { [X.slice(0, -1) + '1']: 300 } : { [`${X.slice(0, -1)}1 gr 1>0`]: 300 })), 0],
      ['one that is large and drops to nothing at once is under from when its average is', tell(run((i) => (i < 80 ? { [X]: 300 } : { [Y]: 300 })), []).find((t) => t.name === X)!.pushed, 88],
      ['three falls nine windows apart are one', falls((i) => (i < 60 ? { [X]: 300, [Y]: 200, '6>4 gr 4>2 gr 2>1': 100 } : i < 69 ? { [Y]: 200, '6>4 gr 4>2 gr 2>1': 100, [Z]: 300 } : i < 78 ? { '6>4 gr 4>2 gr 2>1': 100, [Z]: 300 } : { [Z]: 300 })), 1],
      ['exactly a twentieth holds', tell(run(() => ({ [X]: 50 })), []).length, 1],
      ['one high count is not holding', tell(run((i) => (i === 195 ? { [X]: 900 } : {})), []).length, 0],
    ];
    for (const [what, got, want] of cases) { console.log(`${got === want ? 'ok  ' : 'BAD '} ${what}: ${got} (wanted ${want})`); all.push(got === want); }
    const list = ['6>4 gr 4>3 gr 3>2 gr 2>1'];
    const ok = listed('6>4 gr 4>3 gr 3>2', list) && listed(list[0], list) && !listed('6>4 gr 4>3 in 3>2', list) && !listed(`${list[0]} gr 1>0`, list);
    console.log(`${ok ? 'ok  ' : 'BAD '} the LIST covers a chain on it and its first parts, and nothing longer or sitting otherwise`);
    all.push(ok);
  }
  console.log(all.every(Boolean) ? `CHECK passed: ${all.length} of ${all.length} cases read as built` : `CHECK FAILED: ${all.filter((x) => !x).length} of ${all.length}`);
  if (!all.every(Boolean)) Deno.exit(1);
}

if (import.meta.main) {
  const arg = (k: string): string | undefined => { const i = Deno.args.indexOf(`--${k}`); return i < 0 ? undefined : Deno.args[i + 1]; };
  if (Deno.args.includes('--check')) check();
  else if (arg('judge')) judge(arg('judge')!);
  else if (arg('errors-off')) {
    const { off, worst } = errorsOff(new Uint8Array(gunzipSync(readFileSync(arg('errors-off')!))));
    const last = off[off.length - 1];
    console.log(`errors off, 30,000 steps from ${arg('errors-off')}: ${last.outer} outer of ${last.cells} cells, residual ${worst}`);
    for (const k of new Set(off.flatMap((r) => Object.keys(r.chains)))) if (holding(shares(off, k))) console.log(`  [${k}] ${(100 * mean(shares(off, k))).toFixed(1)}%`);
  } else if (arg('one')) {
    const [seed, arm] = arg('one')!.split(':');
    if (!arg('world')) throw new Error('--world NAME');
    console.log(JSON.stringify(runOne(Number(seed), arm, arg('world')!, Number(arg('steps') ?? FULL), JSON.parse(arg('ov') ?? '{}') as Partial<SoftRoamConfig>, arg('keep'), Number(arg('redraw') ?? 1))));
  } else throw new Error('--check, --one, --errors-off or --judge');
}
