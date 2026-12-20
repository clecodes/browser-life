/**
 * Scores docs/parts-2026-12-16/BARS-5.md from the rows tools/parts/split.ts and tools/parts/cull.ts wrote.
 *
 *   node tools/parts/score-confirm.ts <dir with split.jsonl [and cull.jsonl]> <first seed> <last seed> [list] [draws=5]
 *
 * `list` prints only the seeds whose world holds a split at the cut step, for the cut runs to be started on.
 */
import { existsSync, readFileSync } from 'node:fs';

const [dir, lo, hi, what] = [process.argv[2]!, Number(process.argv[3]), Number(process.argv[4]), process.argv[5]];
const read = <T>(name: string): T[] => readFileSync(`${dir}/${name}`, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as T);
type Count = { n: number; ground: number; drift: number; grip: number };
type Split = { seed: number; step: number; bodies: number; grown: number; motor: Count; sessile: Count };
type Cull = { seed: number; founder: string; at: number; freeze: number; after: number; every: number; keep: number; build: 'motor' | 'sessile'; mode: 'cull' | 'sham'; draw: number; before: number; otherBefore: number; removed: number; counts: number[]; own: number[]; other: number[] };
const DRAWS = Number(process.argv.find((a) => a.startsWith('draws='))?.slice(6) ?? 5), MOST = Math.floor(DRAWS / 2) + 1;
const AT = 90000, MIN_GROWN = 5, MIN_BEFORE = 24, KEEP = 6, AFTER = 20000, FREEZE = 30000, MIN_WORLDS = 4;
const last = <T>(v: T[]) => v[v.length - 1]!;
const share = (g: Count, k: 'ground' | 'drift') => { const t = g.ground + g.drift + g.grip; return t ? g[k] / t : 0; };

// Which worlds hold a split at the cut step: every seed must have exactly one row there.
const splits = read<Split>('split.jsonl');
const holds: number[] = [];
for (let s = lo; s <= hi; s++) {
  const rows = splits.filter((r) => r.seed === s && r.step === AT);
  // A world that emptied before the cut step has no row there: it does not hold a split.
  if (rows.length === 0 && splits.some((r) => r.seed === s && r.bodies === 0)) { if (what !== 'list') console.log(`seed ${s}: empty before step ${AT}`); continue; }
  if (rows.length !== 1) throw new Error(`seed ${s}: ${rows.length} rows at step ${AT}, wanted one`);
  const r = rows[0]!;
  const ok = r.motor.n >= MIN_GROWN && r.sessile.n >= MIN_GROWN && r.motor.n >= 0.15 * r.grown && r.sessile.n >= 0.15 * r.grown && share(r.sessile, 'drift') >= 0.6 && share(r.motor, 'ground') >= 0.6;
  if (ok) holds.push(s);
  if (what !== 'list') console.log(`seed ${s} at step ${AT}: ${r.grown} grown, with a motor ${r.motor.n} (ground ${Math.round(100 * share(r.motor, 'ground'))}%), without ${r.sessile.n} (drift ${Math.round(100 * share(r.sessile, 'drift'))}%)${ok ? ' -> holds a split' : ''}`);
}
if (what === 'list') { console.log(holds.join(' ')); process.exit(0); }
console.log(`\n${holds.length} of ${hi - lo + 1} worlds hold a split at step ${AT}: ${holds.join(', ') || 'none'}`);
if (!existsSync(`${dir}/cull.jsonl`)) { console.log('no cull.jsonl yet'); process.exit(0); }

const culls = read<Cull>('cull.jsonl');
const get = (s: number, build: string, mode: string) => {
  const rows = culls.filter((r) => r.seed === s && r.build === build && r.mode === mode).sort((p, q) => p.draw - q.draw);
  if (rows.length !== DRAWS || rows.some((r, i) => r.draw !== i + 1)) throw new Error(`seed ${s} ${build} ${mode}: wanted draws 1 to ${DRAWS}, found ${rows.map((r) => r.draw).join(',') || 'none'}`);
  for (const r of rows) {
    if (r.at !== AT || r.freeze !== FREEZE || r.after !== AFTER || r.founder !== '<PPPP' || r.counts.length !== AFTER / r.every || r.other.length !== r.counts.length) throw new Error(`seed ${s} ${build} ${mode} draw ${r.draw}: not the run the bars name`);
    if (r.keep !== KEEP || r.before !== rows[0]!.before || r.otherBefore !== rows[0]!.otherBefore) throw new Error(`seed ${s} ${build} ${mode} draw ${r.draw}: the draws do not start from one world with ${KEEP} left`);
  }
  return rows;
};
const builds = ['motor', 'sessile'] as const;
const back = { motor: 0, sessile: 0 }, alone = { motor: 0, sessile: 0 }, among = { motor: 0, sessile: 0 };
const tested: number[] = [];
for (const s of holds) {
  const befores = builds.map((b) => get(s, b, 'cull')[0]!.before);
  if (Math.min(...befores) < MIN_BEFORE) { console.log(`seed ${s}: a build has only ${Math.min(...befores)} bodies by program at the cut, under ${MIN_BEFORE} -> not tested`); continue; }
  tested.push(s);
  for (const build of builds) {
    const cut = get(s, build, 'cull'), sham = get(s, build, 'sham');
    const pre = cut[0]!.before / (cut[0]!.before + cut[0]!.otherBefore);
    // The share of all bodies that descends from the six: alone of their kind after the cut, among their kind under the sham.
    const end = cut.map((r) => { const n = last(r.counts), t = n + last(r.other); return t ? n / t : 0; });
    const shamEnd = sham.map((r) => { const t = last(r.own) + last(r.other); return t ? last(r.counts) / t : 0; });
    // Back means both: half the number before the cut, and half the share of all bodies before the cut.
    const half = cut[0]!.before / 2;
    const came = cut.filter((r, i) => last(r.counts) >= half && end[i]! >= pre / 2).length, shamCame = sham.filter((r, i) => last(r.counts) >= half && shamEnd[i]! >= pre / 2).length;
    if (came >= MOST) back[build]++;
    alone[build] += came; among[build] += shamCame;
    const pc = (v: number) => `${Math.round(100 * v)}%`;
    console.log(`seed ${s} ${build}: ${cut[0]!.before} bodies, ${pc(pre)} of all, before the cut; 20,000 steps later ${cut.map((r) => last(r.counts)).join(', ')} bodies, ${end.map(pc).join(', ')} of all (back to half its number and share in ${came} of ${DRAWS}); the same six among their own kind under the sham left ${sham.map((r) => last(r.counts)).join(', ')}, ${shamEnd.map(pc).join(', ')} of all (that far in ${shamCame} of ${DRAWS}); matter removed, cut ${cut.map((r) => r.removed).join(', ')}, sham ${sham.map((r) => r.removed).join(', ')}`);
  }
}
const q = tested.length, need = Math.ceil((2 * q) / 3);
console.log(`\n${q} worlds tested; a bar needs ${need} of them`);
if (q < MIN_WORLDS) { console.log(`fewer than ${MIN_WORLDS} worlds tested -> inconclusive, no bar scored`); process.exit(0); }
const say = (n: number) => `${n} of ${q} -> ${n >= need ? 'pass' : 'fail'}`;
console.log(`C1: motor build back to half its number and share in ${say(back.motor)}`);
console.log(`C2: sessile build back to half its number and share in ${say(back.sessile)}`);
const n = q * DRAWS;
const more = (b: 'motor' | 'sessile') => `alone in ${alone[b]} of ${n} draws, among their own kind in ${among[b]} of ${n} -> ${alone[b] >= 0.6 * n && alone[b] >= 2 * among[b] ? 'pass' : 'fail'}`;
console.log(`C3: six motor bodies come to half the build's old number and share ${more('motor')}`);
console.log(`C4: six sessile bodies come to half the build's old number and share ${more('sessile')}`);
