/**
 * The claim is between tanks, so this reads the saved runs side by side.
 *
 *   deno run -A --no-lock experiments/suitor/compare.ts [--dir <dir>] [seeds, default 1,2,3,4]
 *
 * For the chosen runs and for the control runs it prints, at the end and through time:
 *   within   two suitors from one tank: how many crest pixels one has and the other does not
 *   between  one suitor from each of two tanks: the same
 *   share    those pixels as a share of all the crest pixels in the pairs (0 the same crest, 1 nothing in common)
 *   moved    a tank against itself a tenth of the run earlier
 * Crests are compared pixel for pixel with the bodies lined up (see `apart` in _lib.ts).
 *
 * It refuses to compare runs that are not the same but for the seed and the arm: every file must be there, with the
 * same settings, the same length and looks at the same steps, and none may have ended early.
 * Writes compare.json beside the runs.
 */
import { grow } from '../../apps/lab/src/suitor/kernel.ts';
import { apart, type Looks, RUNS } from './_lib.ts';

const args = [...Deno.args];
const at = args.indexOf('--dir');
const dir = at < 0 ? RUNS : args.splice(at, 2)[1];
const seeds = (args[0] ?? '1,2,3,4').split(',').map(Number);
type Point = { step: number; crest: number; crestMax: number; crested: number; kinds: number; commonest: number; suitors: number; edge: number; told: number; liked: number; likedPlain: number; marks: number; looks: Looks };
type Run = { seed: number; control: boolean; steps: number; ended: number; early: boolean; settings: Record<string, unknown>; series: Point[]; digest: string };
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
const known = (v: (number | null)[]) => v.filter((x): x is number => x !== null);
const meanOrNull = (v: (number | null)[]) => (known(v).length ? mean(known(v)) : null);
const r = (v: number | null, d = 2) => (v === null ? 'n/a' : v.toFixed(d));

const arms: { name: string; runs: Run[] }[] = [];
for (const [prefix, name] of [['', 'choice'], ['control-', 'control']]) {
  const runs: Run[] = [];
  for (const s of seeds) runs.push(JSON.parse(await Deno.readTextFile(`${dir}/${prefix}seed-${s}.json`)));
  arms.push({ name, runs });
}
// The runs must match in everything but the seed and the arm.
const first = arms[0].runs[0];
const same = (a: Run) => JSON.stringify({ ...a.settings, seed: 0, randomMate: false });
for (const { name, runs } of arms) for (const x of runs) {
  const what = `${name} seed ${x.seed}`;
  if (x.early || x.ended !== x.steps) throw new Error(`${what} ended early, at step ${x.ended} of ${x.steps}`);
  if (x.steps !== first.steps || x.series.length !== first.series.length) throw new Error(`${what} is not the same length as the others`);
  if (x.series.some((p, i) => p.step !== first.series[i].step)) throw new Error(`${what} was looked at on different steps`);
  if (same(x) !== same(first)) throw new Error(`${what} ran with different settings`);
  if (x.control !== (name === 'control') || x.settings.randomMate !== x.control) throw new Error(`${what} is in the wrong arm`);
}

const report: Record<string, unknown> = { steps: first.steps, seeds, settings: first.settings };
for (const { name, runs } of arms) {
  const plain = grow([], first.settings.flesh as number, first.settings.core as number);
  const n = first.series.length;
  const back = Math.max(1, Math.round((n - 1) / 10));
  const time = [];
  for (let i = 0; i < n; i++) {
    const within = runs.map((x) => apart(x.series[i].looks, x.series[i].looks, plain, true));
    const between = [];
    for (let a = 0; a < runs.length; a++) for (let b = a + 1; b < runs.length; b++) between.push(apart(runs[a].series[i].looks, runs[b].series[i].looks, plain));
    const moved = i >= back ? runs.map((x) => apart(x.series[i].looks, x.series[i - back].looks, plain)) : [];
    time.push({
      step: first.series[i].step, crest: mean(runs.map((x) => x.series[i].crest)), crested: mean(runs.map((x) => x.series[i].crested)),
      within: meanOrNull(within.map((x) => x.pixels)), between: meanOrNull(between.map((x) => x.pixels)), moved: meanOrNull(moved.map((x) => x.pixels)),
      withinShare: meanOrNull(within.map((x) => x.share)), betweenShare: meanOrNull(between.map((x) => x.share)), movedShare: meanOrNull(moved.map((x) => x.share)),
    });
  }
  // Each tank at the end, against itself and against each of the others.
  const end = runs.map((x) => {
    const p = x.series[n - 1];
    const others = runs.filter((y) => y !== x).map((y) => apart(p.looks, y.series[n - 1].looks, plain));
    const own = apart(p.looks, p.looks, plain, true);
    const late = x.series.slice(Math.floor(n / 2));
    // Changes of fashion: each time the tank's crests have come to differ from those at the last change by more than
    // half of their pixels, and by at least 10 pixels a pair. Too small a crest to say counts as no change.
    let turns = 0, ref = 0;
    for (let i = 1; i < n; i++) {
      const d = apart(x.series[i].looks, x.series[ref].looks, plain);
      if (d.share !== null && d.share > 0.5 && d.pixels !== null && d.pixels >= 10) { turns++; ref = i; }
    }
    const self = [];
    for (let i = Math.floor(n / 2); i < n; i++) self.push(apart(x.series[i].looks, x.series[i - back].looks, plain));
    return {
      turns, moved: meanOrNull(self.map((d) => d.pixels)), movedShare: meanOrNull(self.map((d) => d.share)),
      seed: x.seed, steps: x.ended, crest: p.crest, crestMax: p.crestMax, crested: p.crested, kinds: p.kinds, commonest: p.commonest, suitors: p.suitors,
      within: own.pixels, withinShare: own.share, between: meanOrNull(others.map((o) => o.pixels)), betweenShare: meanOrNull(others.map((o) => o.share)),
      edgeLate: mean(late.map((q) => q.edge)), toldLate: mean(late.map((q) => q.told)), crestLate: mean(late.map((q) => q.crest)), crestTop: Math.max(...x.series.map((q) => q.crest)),
      likedMore: p.liked - p.likedPlain, digest: x.digest,
    };
  });
  const lateT = time.slice(Math.floor(n / 2));
  const late = {
    crest: mean(lateT.map((t) => t.crest)), within: meanOrNull(lateT.map((t) => t.within)), between: meanOrNull(lateT.map((t) => t.between)), moved: meanOrNull(lateT.map((t) => t.moved)),
    withinShare: meanOrNull(lateT.map((t) => t.withinShare)), betweenShare: meanOrNull(lateT.map((t) => t.betweenShare)), movedShare: meanOrNull(lateT.map((t) => t.movedShare)),
  };
  report[name] = { end, time, late };
  console.log(`\n${name === 'control' ? 'CONTROL (a random one of those looked at)' : 'CHOICE'}: ${runs.length} tanks, ${first.steps} steps, ${n} looks each`);
  console.log('| Seed | Crest pixels, end | second-half mean | biggest mean | Suitors with a crest | Crest pixels that differ within the tank | from the other tanks | share within | share between | from itself a tenth of the run before (second half) | as a share | changes of fashion | edge, second half |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const e of end) console.log(`| ${e.seed} | ${r(e.crest, 1)} | ${r(e.crestLate, 1)} | ${r(e.crestTop, 1)} | ${r(100 * e.crested, 0)}% | ${r(e.within, 1)} | ${r(e.between, 1)} | ${r(e.withinShare)} | ${r(e.betweenShare)} | ${r(e.moved, 1)} | ${r(e.movedShare)} | ${e.turns} | ${r(e.edgeLate, 3)} |`);
  console.log('through time (mean of tanks or of pairs of tanks): step, crest, within, between, moved, and the three as shares');
  for (let i = 0; i < n; i += Math.max(1, Math.round(n / 10))) {
    const t = time[i];
    console.log(`  ${String(t.step).padStart(9)}  crest ${r(t.crest, 1).padStart(5)}  within ${r(t.within, 1).padStart(5)}  between ${r(t.between, 1).padStart(5)}  moved ${r(t.moved, 1).padStart(5)}  shares ${r(t.withinShare)} ${r(t.betweenShare)} ${r(t.movedShare)}`);
  }
  console.log(`second half, mean over looks: crest ${r(late.crest, 1)}; pixels within ${r(late.within, 1)}, between ${r(late.between, 1)}, moved ${r(late.moved, 1)}; shares within ${r(late.withinShare)}, between ${r(late.betweenShare)}, moved ${r(late.movedShare)}`);
}
await Deno.writeTextFile(`${dir}/compare.json`, JSON.stringify(report));
