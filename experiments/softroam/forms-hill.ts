/**
 * Is there a hill? (climb 5, PROMPT-5.md section 6). A dish grown under the rule goes on with every copy error off. In one copy nobody is touched (the control, printed first); in the other
 * a marked half of the cells is given a recipe that lives on what the rest lets out. A line of the marked half is followed by descent, so both copies count the same thing.
 * The test counts only when the control lives (150 outer cells).
 *   deno run -A --no-lock experiments/softroam/forms-hill.ts --dish kept.bin.gz --give "5>3:16" [--steps 6000] [--who all|outer|guests] [--share 2] [--calm] [--ov '{...}']
 * --share n marks one cell in n. --calm sets the digestion of every cell to 0 in both copies (is it the living that fails, or being eaten?). Hand test: nothing here is a scored run.
 */
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { wakeWorld } from '../../apps/lab/src/softroam/keep.ts';
import { mainStep } from '../../apps/lab/src/softroam/forms-view.ts';
import type { SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
const has = (k: string): boolean => Deno.args.includes(`--${k}`);
const arg = (k: string, d = ''): string => { const i = Deno.args.indexOf(`--${k}`); return i < 0 ? d : Deno.args[i + 1]; };
const bytes = new Uint8Array(gunzipSync(readFileSync(arg('dish'))));
const give = arg('give').split(',').map((s) => { const [a, b, p] = s.split(/[>:]/).map(Number); return [a, b, p] as [number, number, number]; });
const steps = Number(arg('steps', '6000')), share = Number(arg('share', '2')), who = arg('who', 'all');
const table = (w: SoftRoamWorld, marked: Set<number>, was: number): { line: string; outer: number } => {
  const known = new Map<number, boolean>();
  const from = (cid: number): boolean => {
    const path: number[] = [];
    let id = cid;
    while (id > was && !known.has(id)) { path.push(id); id = w.kin.mother[id] ?? 0; }
    const v = id > was ? known.get(id)! : marked.has(id);
    for (const p of path) known.set(p, v);
    return v;
  };
  let outer = 0, mo = 0, mi = 0, guests = 0;
  const ways = new Map<string, number>();
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c]) continue;
    const m = from(w.cid[c]);
    if (w.hostOf[c] < 0) { outer++; if (m) mo++; } else { guests++; if (m) mi++; }
    const s = mainStep(w, c), k = `${s[0]}>${s[1]}${w.hostOf[c] < 0 ? '' : 'i'}`;
    ways.set(k, (ways.get(k) ?? 0) + 1);
  }
  return { outer, line: `outer ${outer} (marked half's line ${mo}), inside ${guests} (${mi}); residual ${w.census().residual}; ${[...ways].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => `${k} ${n}`).join(', ')}` };
};
if ('seed' in JSON.parse(arg('ov', '{}'))) throw new Error('--ov may not set the seed');
let lived = false;
for (const copy of ['control', 'given']) {
  const { world: w } = wakeWorld(bytes, { armErrors: true, ...JSON.parse(arg('ov', '{}')) });
  const marked = new Set<number>();
  let k = 0;
  const slots = [...w.alive.keys()].filter((c) => w.alive[c] && (who === 'all' || (w.hostOf[c] >= 0) === (who === 'guests'))).sort((a, b) => w.cid[a] - w.cid[b]);
  for (const c of slots) if (k++ % share === 0) { marked.add(w.cid[c]); if (copy === 'given') w.setRecipe(c, give); }
  if (has('calm')) for (let c = 0; c < w.cap; c++) if (w.alive[c]) w.trait[c * 4 + 1] = 0;
  const was = w.nextCid - 1;
  const start = w.step;
  console.log(`${copy}: ${arg('dish').split('/').pop()} from step ${start}, ${marked.size} marked${copy === 'given' ? `, given ${arg('give')}` : ''}${has('calm') ? ', digestion 0' : ''}`);
  for (const at of [0, 1, 2, 3, 4, 6].map((x) => Math.round((x * steps) / 6))) { while (w.step < start + at) w.stepOnce(); const t = table(w, marked, was); console.log(`  +${String(at).padStart(6)} ${t.line}`); if (copy === 'control') lived = t.outer >= 150; }
  if (copy === 'control' && !lived) { console.log('the control did not live: the test says nothing'); Deno.exit(0); }
}
