import { readFileSync, writeFileSync } from 'node:fs';
import { routes, comparisons, type compete } from './steering-retention-contest.ts';
import type { analyse, History } from './steering-retention-score.ts';
import { name } from './steering-retention.ts';
import type { branch } from './steering-retention-fork.ts';
const dir = Deno.args[0];
const read = (key:string) => JSON.parse(readFileSync(dir+'/'+key+'.json','utf8'));
const runs: ReturnType<typeof analyse>['summary'][] = read('summary');
const placements: ReturnType<typeof compete>[] = Array.from({length:20},(_,i)=>read('placement-'+i));
const nets = routes(read('s1-w2000-m0.3'));
const contests = comparisons.map(([a,b],k) => {
  const shares: number[] = [], wins = [0,0], gains = [0,0];
  for (const [i,r] of placements.entries()) {
    const pair = r[k];
    if (pair.a !== a || pair.b !== b) throw Error('mismatched contest');
    const {test,neutral} = pair;
    const group = Math.floor(i/10);
    for (const race of [test,neutral]) {
      if (race.seed !== group+1 || race.offset !== i%10 || race.residual !== 0 || race.steps !== 4000 ||
          race.count < 0 || race.count > race.total || !race.total) throw Error('invalid contest');
    }
    shares.push(test.count/test.total);
    if (test.count*10>test.total) {
      gains[group]++;
      if (test.count*neutral.total>neutral.count*test.total) wins[group]++;
    }
  }
  shares.sort((x,y)=>x-y);
  return {a,b,wins,gains,median:(shares[9]+shares[10])/2};
});
const forks: ReturnType<typeof branch>[] = [];
for (const row of runs) {
  const key = name(row.seed,row.wear,row.rate);
  const run: History = read(key);
  if (row.wear !== 2000 || row.rate === 0.9) continue;
  const f: ReturnType<typeof branch> = read(key+'-fork');
  for (const a of f.races) {
    if (a.residual !== 0 || a.snapshots.length !== 25 || JSON.stringify(a.snapshots[0]) !== JSON.stringify(f.races[0].snapshots[0])) throw Error('different start');
    for (const trait of ['memory','rhythm'] as const) {
      const baseline = row[trait].stats.find(s=>s.step===f.start)!;
      if (baseline.count !== a.snapshots[0][trait].old || baseline.total !== a.snapshots[0].total) throw Error('different starting cohort');
    }
    if (a.wear === 2000) {
      if (a.births !== run.births.filter(t=>t.step>f.start&&t.step<=f.end).length) throw Error('control births');
      for (const trait of ['memory','rhythm'] as const) {
        const seen = new Set<number>(read(key+'-score')[trait]);
        const depth = new Map<number,number>();
        for (const c of run.samples.find(t=>t.step===f.start)!.live) if (seen.has(c)) depth.set(c,0);
        run.births.forEach((b,i)=>{
          if (b.step>f.start&&depth.has(b.parent)&&seen.has(i)) depth.set(i,depth.get(b.parent)!+1);
        });
        for (const t of a.snapshots) {
          const ids=run.samples.find(s=>s.step===t.step)!.live, hits=ids.filter(id=>depth.has(id)).map(id=>depth.get(id)!);
          if (ids.length!==t.total || hits.filter(Boolean).length!==t[trait].descendants ||
            hits.filter(d=>!d).length!==t[trait].old || Math.max(0,...hits)!==t[trait].depth) throw Error('replay mismatch');
        }
      }
    }
  }
  forks.push(f);
}
for (const t of ['memory','rhythm'] as const) for (const r of runs) {
  const last=r[t].stats.at(-1)!;
  console.log(t,r.seed,r.rate,r.wear,'born',r.births,'starts',r[t].origins,'peak transfers',r[t].transfers,
    'end',last.count,last.inherited,last.total,'depth',last.transfers,'last deaths',JSON.stringify(r.endings[t]));
}
for (const f of forks) console.log('fork',f.seed,f.mutation,f.races.map(a=>[a.wear,a.snapshots[0].memory.old,a.snapshots.at(-1)!.memory.descendants,a.snapshots.at(-1)!.total]));
console.log(contests);
const line = read('line').map(({ inherited: _a, removed: _b, ...step }: Record<string,unknown>) => step);
const records = { runs, forks, nets, contests, placements, line };
writeFileSync(dir+'/results.json',JSON.stringify(records)+'\n');
