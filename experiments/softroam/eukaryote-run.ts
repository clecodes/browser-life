/**
 * Runs one `inner` world from identical founders and prints two lines every --report steps (see apps/lab/src/softroam/inner.ts). A probe: it scores nothing.
 *
 *   deno run -A --no-lock experiments/softroam/eukaryote-run.ts --seed 1 --steps 12000 --report 2000 --ov '{"room":4}'
 */
import { foundSoftRoam } from '../../apps/lab/src/softroam/view.ts';
import { innerCensus, LINE_PASSES, mainJob } from '../../apps/lab/src/softroam/inner.ts';

const a: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
const seed = Number(a.seed ?? 1);
if (!(seed >= 1 && seed <= 4)) throw new Error('only seeds 1 to 4');
const steps = Number(a.steps ?? 12000);
const report = Number(a.report ?? 2000);
const w = foundSoftRoam({ seed, start: 'inner', overrides: JSON.parse(a.ov ?? '{}') });
const f = (v: number[]) => `${v.slice(0, 4).map((x) => x.toFixed(1)).join('/')} ${v.slice(4).map((x) => x.toFixed(1)).join(',')}`;
const t0 = performance.now();
let p = { l: 0, r: 0, f: 0, d: 0, k: 0, s: 0, h: 0, b: 0, v: 0 };
let bad = 0;
console.log(`seed ${seed} ${a.ov ?? ''}`);
for (let s = report; s <= steps; s += report) {
  for (let i = 0; i < report; i++) w.stepOnce();
  const c = innerCensus(w);
  const q = w.census();
  if (q.residual !== 0) bad++;
  const n = { l: w.lightIncome, r: w.recovered, f: w.fedIncome, d: w.digested, k: w.leaked, h: w.shared, s: w.swallowed, b: w.innerBirths, v: w.divisions };
  const per = (k: keyof typeof n, d = 0) => ((n[k] - p[k]) / report).toFixed(d);
  // How many of each main job (feed, light, recover, swim, mixed): cells holding nobody, hosts, guests, guests of an inherited line.
  const by = [0, 1, 2, 3].map(() => [0, 0, 0, 0, 0]);
  for (let x = 0; x < w.cap; x++) {
    if (!w.alive[x]) continue;
    const m = mainJob(w, x);
    const j = m < 0 ? 4 : m;
    if (w.hostOf[x] >= 0) { by[2][j]++; if (w.passes[x] >= LINE_PASSES) by[3][j]++; } else by[w.guestN[x] > 0 ? 1 : 0][j]++;
  }
  console.log(`${String(s).padStart(6)} out ${c.outer} host ${c.hosts} guest ${c.guests} kept ${c.kept} inh ${c.inherited} div ${c.divided} two ${c.twoKinds} | food ${q.food} R ${q.reservoir} | a step: light ${per('l')} fed ${per('f')} rec ${per('r')} dig ${per('d')} leak ${per('k')} share ${per('h')} swal ${per('s', 2)} inborn ${per('b', 2)} divs ${per('v', 2)}`);
  console.log(`       free ${f(c.free)} | host ${f(c.host)} | guest ${f(c.guest)}`);
  console.log(`       F,L,R,S,mixed: free ${by[0]} | host ${by[1]} | guest ${by[2]} | inherited ${by[3]}`);
  p = n;
  if (c.cells === 0) break;
}
console.log(`bad residuals ${bad}; ${Math.round((w.step / (performance.now() - t0)) * 1000)} steps/s`);
