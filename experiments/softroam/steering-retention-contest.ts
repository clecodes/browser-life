/** Seen seeds only. Test the added A to B connection, intact and missing the older direct input.
 * The two early swimmers already have constant full thrust. */
import { readFileSync, writeFileSync } from 'node:fs';
import { contest, recover } from './steering-contest.ts';
import type { History } from './steering-retention-score.ts';
import { carried } from './steering-memory.ts';

export function routes(run: History) {
  if (run.digest !== 1641374303 || run.births[5733].parent !== 5706) throw Error('wrong family');
  const both = recover(run,5733), direct = recover(run,5706), late = recover(run,22795);
  const relay = both.with(13,0), neither = direct.with(13,0);
  if (both[13] !== 16 || both[11] !== -16 || both.with(11,0).join() !== direct.join() ||
    ![both,direct,relay].every(n => carried(n)) || carried(neither) ||
    both.slice(20,30).join() !== '64,0,0,0,0,0,0,0,0,0') throw Error('wrong circuit');
  return { both, direct, relay, neither, late, lateDirect: late.with(11,0) };
}

export const comparisons = [['both','direct'],['relay','neither'],['direct','neither'],['late','lateDirect']] as const;
export function compete(run: History, seed: number, offset: number) {
  const nets = routes(run);
  const cache = new Map<string, ReturnType<typeof contest>>();
  function race(a: keyof typeof nets, b: keyof typeof nets) {
    const key = a + '-' + b;
    if (!cache.has(key)) cache.set(key,contest(seed,nets[a],nets[b],offset,4000,48,true));
    const r = cache.get(key)!;
    if (r.residual !== 0) throw Error('matter');
    return r;
  }
  return comparisons.map(([a,b]) => ({ a,b, test:race(a,b), neutral:race(b,b) }));
}

if (import.meta.main) {
  const [dir, job] = Deno.args;
  if (job === undefined || !Number.isInteger(+job) || +job < 0 || +job >= 20) throw Error('give OUT and placement 0..19');
  const run = JSON.parse(readFileSync(dir + '/s1-w2000-m0.3.json','utf8'));
  const data = compete(run,1+Math.floor(+job/10),+job%10);
  writeFileSync(dir + '/placement-' + job + '.json', JSON.stringify(data),{flag:'wx'});
  console.log('placement', job);
}
