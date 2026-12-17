/**
 * Scores docs/parts-2026-12-16/BARS-4.md from the rows tools/parts/duel.ts and tools/parts/cull.ts wrote.
 *
 *   node tools/parts/score-cull.ts <dir with scattered.jsonl, neutral.jsonl and cull.jsonl>
 */
import { readFileSync } from 'node:fs';

const dir = process.argv[2]!;
const read = <T>(name: string): T[] => readFileSync(`${dir}/${name}`, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as T);
type Duel = { seed: number; place: number; counts: [number, number][] };
type Cull = { seed: number; build: 'motor' | 'sessile'; mode: 'cull' | 'neutral'; draw: number; before: number; counts: number[]; other: number[] };
const last = <T>(v: T[]) => v[v.length - 1]!;
const seeds = [21, 22, 25];

// A1: the rare group still has descendants at the end, in how many of the placements.
let a1 = 0;
for (const s of seeds) {
  const alive = (rows: Duel[]) => rows.filter((r) => r.seed === s && last(r.counts)[0] > 0).length;
  const of = (rows: Duel[]) => rows.filter((r) => r.seed === s).length;
  const sc = read<Duel>('scattered.jsonl'), ne = read<Duel>('neutral.jsonl');
  const worse = alive(ne) - alive(sc) >= 3;
  if (worse) a1++;
  console.log(`A1 seed ${s}: rare motor program alive at the end in ${alive(sc)} of ${of(sc)} placements, marked walls in ${alive(ne)} of ${of(ne)}${worse ? ' -> worse off' : ''}`);
}
console.log(`A1: rare motor start worse off in ${a1} of 3 pairs -> ${a1 >= 2 ? 'pass' : 'fail'}\n`);

const rows = read<Cull>('cull.jsonl');
const get = (s: number, build: string, mode: string) => rows.filter((r) => r.seed === s && r.build === build && r.mode === mode).sort((p, q) => p.draw - q.draw);
const back: Record<string, number> = { motor: 0, sessile: 0 };
let b3 = 0, b4 = 0;
for (const s of seeds) {
  let out = 0, chance = 0;
  for (const build of ['motor', 'sessile'] as const) {
    const cut = get(s, build, 'cull'), ctl = get(s, build, 'neutral');
    const came = cut.filter((r) => last(r.counts) >= r.before / 2).length;
    if (came >= 2) back[build]++;
    const above = cut.filter((r, i) => last(r.counts) > last(ctl[i]!.counts)).length;
    if (above >= 2) chance++;
    // The build that was not cut: its number before is the other build's "before" in the same world.
    const otherBefore = get(s, build === 'motor' ? 'sessile' : 'motor', 'cull')[0]!.before;
    out += cut.filter((r) => last(r.other) <= 1.5 * otherBefore).length;
    console.log(`seed ${s} ${build}: ${cut[0]!.before} before the cut; 20,000 steps later ${cut.map((r) => last(r.counts)).join(', ')} (back in ${came} of ${cut.length}); marked group in the control ${ctl.map((r) => last(r.counts)).join(', ')} (cut build above it in ${above}); the other build ${otherBefore} before, then ${cut.map((r) => last(r.other)).join(', ')}`);
  }
  if (out >= 4) b3++;
  if (chance === 2) b4++;
  console.log(`seed ${s}: the build that was not cut stayed within one and a half times its number in ${out} of 6 cuts`);
}
console.log(`\nB1: motor build back in ${back.motor} of 3 worlds -> ${back.motor! >= 2 ? 'pass' : 'fail'}`);
console.log(`B2: sessile build back in ${back.sessile} of 3 worlds -> ${back.sessile! >= 2 ? 'pass' : 'fail'}`);
console.log(`B3: the other build stayed out in ${b3} of 3 worlds -> ${b3 >= 2 ? 'pass' : 'fail'}`);
console.log(`B4: both builds above their control in ${b4} of 3 worlds -> ${b4 >= 2 ? 'pass' : 'fail'}`);
