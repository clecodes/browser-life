/** Prints how the points are split inside hosts: a probe for the eukaryote climb, scores nothing. --seed --steps --ov --hosts 8 */
import { foundSoftRoam } from '../../apps/lab/src/softroam/view.ts';
import { LINE_PASSES } from '../../apps/lab/src/softroam/inner.ts';
const a: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
const seed = Number(a.seed ?? 1);
if (!(seed >= 1 && seed <= 4)) throw new Error('only seeds 1 to 4');
const overrides = JSON.parse(a.ov ?? '{}');
if ('seed' in overrides) throw new Error('set the seed with --seed');
const w = foundSoftRoam({ seed, start: 'inner', overrides });
for (let i = 0; i < Number(a.steps ?? 20000); i++) w.stepOnce();
const sp = (c: number) => [0, 1, 2, 3].map((k) => w.job[c * 4 + k]).join('.');
const hist = (cs: number[], j: number) => { const h = new Array(17).fill(0); for (const c of cs) h[w.job[c * 4 + j]]++; return h.join(' '); };
const free = [...w.live.subarray(0, w.liveN)].filter((c) => w.guestN[c] === 0), hosts = [...w.live.subarray(0, w.liveN)].filter((c) => w.guestN[c] > 0), guests = [...w.guests];
console.log(`seed ${seed} step ${w.step} ${a.ov ?? ''} residual ${w.census().residual}`);
for (const [n, cs] of [['free', free], ['hosts', hosts], ['guests', guests], ['inherited', guests.filter((g) => w.passes[g] >= LINE_PASSES)]] as [string, number[]][]) console.log(`${n} ${cs.length}\n  light points 0..16:   ${hist(cs, 1)}\n  recover points 0..16: ${hist(cs, 2)}`);
hosts.sort((x, y) => w.cid[x] - w.cid[y]);
const n = Number(a.hosts ?? 8);
for (let i = 0; i < n && i < hosts.length; i++) { const h = hosts[Math.floor((i * hosts.length) / n)]; const gs: string[] = []; for (let g = w.gHead[h]; g >= 0; g = w.gNext[g]) gs.push(`${sp(g)}${w.passes[g] >= LINE_PASSES ? '*' : ''}(${w.store[g]})`); console.log(`host ${sp(h)} store ${w.store[h]}: ${gs.join(' ')}`); }
