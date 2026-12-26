/**
 * Does it pay a body to be made of two kinds of cell? A contest placed by hand in a grown dish, scores nothing (climb 3, docs/eukaryote-2026-12-25/CLIMB-3.md).
 * Half of the bodies (a draw on each) get a second split for the daughters they keep; the other half are given the same plan bits and an equal second split, so
 * they differ in nothing. Copy errors are off, so what is given is what is inherited. Prints the givens' share of outer cells, of matter, and of the cells in bodies of 4 or more.
 *   deno run -A --no-lock experiments/softroam/roles-versus.ts --from runs/softroam/kept/b1-seed1.bin --give 0,0,16,0 [--every 2] [--steps 20000] [--ov '{...}']
 * --own 16,0,0,0: the given half's own split is set too, so a kind of body the dish never evolved can be tried against what did evolve.
 * --give same: the control, the given half differs from the rest in nothing. --read 1: also prints, every 5,000 steps, what the frozen scorer reads (inherited, bodies, kinds:
 * % of outer cells) and the inner cells' rates since the last line. --own changes outer cells only.
 * --give swap: a light catcher's kept daughters recover and a recoverer's catch light. --every 2: only plan modes 0, 2, 4 ... make the other kind.
 */
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { wakeWorld } from '../../apps/lab/src/softroam/keep.ts';
import { roamHash } from '../../apps/lab/src/softroam/kernel.ts';
import { read as frozen } from './eukaryote-bodies-score.ts';
const a: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
const { world: w } = wakeWorld(new Uint8Array(gunzipSync(readFileSync(a.from))), { roles: true, jobMut: 0, planMut: 0, traitMut: 0, mut: 0, ...JSON.parse(a.ov ?? '{}') });
if (!(w.cfg.seed >= 1 && w.cfg.seed <= 12)) throw new Error('only seeds 1 to 12');
const every = Number(a.every ?? 1);
const marked = new Map<number, number>();
const plan = (pid: number): number => {
  let to = marked.get(pid);
  if (to === undefined) { to = w.addPlan([...w.plans[pid]].map((e, m) => ((e & 15) < 4 && m % every === 0 ? (e & 0xfff) | 0x1000 : e & 0xfff)), pid); marked.set(pid, to); }
  return to;
};
const roots = new Map<number, number>();
for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.hostOf[c] < 0) roots.set(w.body[c], Math.min(roots.get(w.body[c]) ?? Infinity, w.cid[c]));
for (let c = 0; c < w.cap; c++) {
  if (!w.alive[c]) continue;
  const outer = w.hostOf[c] >= 0 ? w.hostOf[c] : c;
  const root = roots.get(w.body[outer])!;
  const given = roamHash(77, 0, root, 1) & 1;
  w.fam[c] = given ? 1 : 2;
  w.pid[c] = plan(w.pid[c]);
  w.role[c] = 0; // a marked plan entry must mean the added split, also in a dish that already has roles
  // --own: the given half works by this split from now on (the other half keeps what it evolved).
  const own = given && a.own && w.hostOf[c] < 0 ? a.own.split(',').map(Number) : [...w.job.subarray(c * 4, c * 4 + 4)];
  // The others get their own split twice, whatever second one the dish had.
  if (!given) { w.setCell(c, own, w.trait.slice(c * 4, c * 4 + 4)); continue; }
  const other = a.give === 'same' ? own : a.give === 'swap' ? (own[1] >= own[2] ? [0, 0, 16, 0] : [0, 16, 0, 0]) : a.give.split(',').map(Number);
  w.setCell(c, own, w.trait.slice(c * 4, c * 4 + 4), other);
}
const say: string[] = [];
const end = w.step + Number(a.steps ?? 20000);
const read = (): void => {
  const n = [0, 0], big = [0, 0], store = [0, 0];
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c]) continue;
    const f = w.fam[c] - 1; store[f] += w.store[c];
    if (w.hostOf[c] >= 0) continue;
    n[f]++; if (w.bodySize[w.body[c]] >= 4) big[f]++;
  }
  const p = (x: number[]): string => `${((100 * x[0]) / Math.max(1, x[0] + x[1])).toFixed(0).padStart(3)}%`;
  say.push(`${p(n)} ${p(store)} ${p(big)}(${big[0] + big[1]})`);
};
let last = [w.swallowed, w.innerBirths, w.innerDeaths, w.freed];
const more = (): void => {
  if (a.read !== '1') return;
  const r = frozen(w);
  const now = [w.swallowed, w.innerBirths, w.innerDeaths, w.freed];
  const d = now.map((x, i) => x - last[i]);
  last = now;
  const p = (x: number): string => ((100 * x) / Math.max(1, r.outer)).toFixed(1);
  console.log(`  ${w.step} outer ${r.outer} guests ${r.guests} | inherited ${p(r.inherited)} two ${p(r.two)} bodies ${p(r.bodies)} kinds ${p(r.kinds)} | since last: swallowed ${d[0]} born inside ${d[1]} died inside ${d[2]} let out ${d[3]}`);
};
read(); more();
while (w.step < end) { w.stepOnce(); if (w.step % 5000 === 0) { read(); more(); } }
console.log(`${a.from.split('/').at(-1)}${a.own ? ` own ${a.own}` : ''} give ${a.give} every ${every} ${a.ov ?? ''} | outer, matter, in bodies of 4+: ${say.join(' | ')} residual ${w.census().residual}`);
