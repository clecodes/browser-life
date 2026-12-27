/**
 * Score settings for the rung 4 climb and print them side by side.
 *
 *   deno run -A --no-lock experiments/roam/climb/score.ts --in settings.json --seeds 1,2,3,4 [--steps 100000]
 *       [--remote work-mac:bl-climb] [--inert 1] [--quick 1] [--supply 200] [--out runs/hill-climb-rung4/x.json] [--cache dir]
 *
 * Run it from a copy of the checkout made with sync.sh when the rules may be edited meanwhile.
 *
 * settings.json is { "name": { start, drain, ..., overrides } }. At most two jobs run on this Mac, and two more on the
 * remote one when it is named (a copy of this checkout, kept in step by hand). Job answers are kept under
 * runs/hill-climb-rung4/cache by a hash of the rules' source and the job, so a repeat costs nothing. `--quick` leaves
 * out the spreading tests and counts forms that pass everything else, for dropping weak settings early.
 */
import { fingerprint, hex } from './source.ts';
import { art, type Form, type Link, plantedForms, type RunResult, sameForm, type Setting, unit } from './lib.ts';

const args: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) args[Deno.args[i].replace(/^--/, '')] = Deno.args[i + 1];
const root = new URL('../../../', import.meta.url).pathname;
const cache = args.cache ?? `${root}runs/hill-climb-rung4/cache`;
await Deno.mkdir(cache, { recursive: true });
const sources = { run: await fingerprint('run'), invade: await fingerprint('invade') };

const free: string[] = ['', '', ...(args.remote ? [args.remote, args.remote] : [])];
const waiting: ((slot: string) => void)[] = [];
const take = () => free.length ? Promise.resolve(free.pop()!) : new Promise<string>((r) => waiting.push(r));
const give = (slot: string) => { const w = waiting.shift(); if (w) w(slot); else free.push(slot); };
let ran = 0;
// deno-lint-ignore no-explicit-any
async function job(j: Record<string, unknown>): Promise<any> {
  const source = j.kind === 'invade' ? sources.invade : sources.run;
  const file = `${cache}/${await hex(`${source} ${JSON.stringify(j)}`)}.json`;
  try { return JSON.parse(await Deno.readTextFile(file)); } catch { /* not kept yet */ }
  const slot = await take();
  try {
    const text = JSON.stringify({ ...j, source });
    const [host, dir] = slot.split(':');
    const cmd = slot
      ? new Deno.Command('ssh', { args: ['-o', 'BatchMode=yes', host, `cd ${dir} && nice -n 15 /opt/homebrew/bin/deno run -A --no-lock experiments/roam/climb/job.ts '${text}'`], stdin: 'null' })
      : new Deno.Command('nice', { args: ['-n', '15', 'deno', 'run', '-A', '--no-lock', `${root}experiments/roam/climb/job.ts`, text], stdin: 'null' });
    const r = await cmd.output();
    if (!r.success) throw new Error(`${j.kind} failed on ${slot || 'this Mac'}: ${new TextDecoder().decode(r.stderr).slice(-600)}`);
    const line = new TextDecoder().decode(r.stdout).trim().split('\n').pop()!;
    const v = JSON.parse(line);
    await Deno.writeTextFile(file, line);
    ran++;
    return v;
  } finally { give(slot); }
}

const RIVALS = [101, 102, 103, 104, 105, 106, 107, 108];
/** Does `invader` spread from a twentieth among `resident`: to a tenth or more, and twice what the resident's own kind reaches, in 7 of 8 seeds. */
async function spreads(setting: Setting, resident: number[], invader: number[], salt = 0): Promise<{ ok: boolean; wins: number; shares: string[] }> {
  let wins = 0;
  const shares: string[] = [];
  // Two at a time, stopping at the second loss.
  for (let k = 0; k < RIVALS.length && k - wins < 2; k += 2) {
    const got = await Promise.all(RIVALS.slice(k, k + 2).map(async (seed) => {
      const [a, sham] = await Promise.all([job({ kind: 'invade', setting, resident, invader, seed, salt }), job({ kind: 'invade', setting, resident, invader: resident, seed, salt: 0 })]);
      return [a.share, sham.share, a.start];
    }));
    // One that never got as far as its twentieth was not given a fair start, which counts against it.
    for (const [a, b, start] of got) { const started = start >= 0.05; shares.push(`${(100 * a).toFixed(0)}:${(100 * b).toFixed(0)}${started ? '' : ' (no start)'}`); if (started && a >= 0.1 && a >= 2 * b) wins++; }
  }
  return { ok: wins >= 7, wins, shares };
}

/**
 * The census at which one form took over from another, or -1: both were there together while the old one held a tenth,
 * and later the newcomer held a tenth or more, at least twice the old one's share, with the old one at half its earlier
 * peak or less. Never before `after`.
 */
export function replaced(old: number[], now: number[], after = 0): number {
  let peak = 0;
  let met = false;
  for (let t = 0; t < now.length; t++) {
    peak = Math.max(peak, old[t]);
    if (t >= after && met && now[t] >= 0.1 && old[t] <= peak / 2 && now[t] >= 2 * old[t]) return t;
    // Only for later censuses: the one that first shows them together cannot also show the takeover.
    if (old[t] >= 0.1 && now[t] > 0) met = true;
  }
  return -1;
}

interface Judged { art: string; share: number; from: number; size: number; why: string; plan: number[] }
async function judge(setting: Setting, r: RunResult, planted: (Form & { name: string })[]): Promise<{ chain: number; forms: Judged[] }> {
  let chain = 0;
  const forms: Judged[] = [];
  for (const line of r.lines) {
    // The rival is whatever plan last held a tenth of the cells in this line, whether or not it counted as an invention.
    let before: { plan: number[]; form: Form } = r.founder;
    const earlier: Form[] = [r.founder.form];
    let here = 0;
    let last: Link | null = null;
    let when = 0;
    for (const l of line as Link[]) {
      let why = '';
      const like = planted.find((p) => sameForm(p.cells, l.form.cells));
      if (earlier.some((e) => sameForm(e.cells, l.form.cells))) why = 'like an earlier form';
      else if (like) why = `like the planted ${like.name}`;
      else if (earlier.some((e) => unit(e.cells) === unit(l.form.cells))) why = 'an earlier form made longer or wider';
      else if (l.form.capped) why = 'ends only at a size limit';
      else if (!args.quick) {
        const s = await spreads(setting, before.plan, l.plan);
        if (!s.ok) why = `does not spread (${s.wins} wins; ${s.shares.join(' ')})`;
      }
      forms.push({ art: art(l.form.cells), share: l.share, from: l.from, size: l.size, why: why || 'INVENTION', plan: l.plan });
      if (!why) {
        // A chain is one form taking over from another, not two living side by side.
        const t = last === null ? -1 : replaced(last.held, l.held, when);
        here = t >= 0 ? here + 1 : 1;
        when = Math.max(t, 0);
        chain = Math.max(chain, here);
        last = l;
      }
      before = l;
      earlier.push(l.form);
    }
  }
  return { chain, forms };
}

if (import.meta.main) {
  const settings: Record<string, Setting> = JSON.parse(await Deno.readTextFile(args.in));
  if (args.self) {
    // The spreading test on itself: the founder plan handed to its own kind, drawn differently from the sham.
    for (const [name, setting] of Object.entries(settings)) {
      const plan = (await job({ kind: 'run', setting, seed: 1, steps: 100 })).founder.plan;
      const all = await Promise.all([1, 2, 3].map((salt) => spreads(setting, plan, plan, salt)));
      for (const r of all) console.log(`${name}: own kind as invader, ${r.ok ? 'PASSES (wrong)' : 'does not pass'}: ${r.wins} wins; ${r.shares.join(' ')}`);
    }
    Deno.exit(0);
  }
  const seeds = (args.seeds ?? '1,2,3,4').split(',').map(Number);
  const steps = Number(args.steps ?? 100000);
  const t0 = performance.now();
  const rows = await Promise.all(Object.entries(settings).map(async ([name, setting]) => {
    const planted = plantedForms(setting);
    const [sup, ...runs] = await Promise.all([args.supply ? job({ kind: 'supply', setting, n: Number(args.supply) }) : null, ...seeds.map(async (seed) => {
      const r: RunResult = await job({ kind: 'run', setting, seed, steps, inert: args.inert === '1' });
      return { r, ...(await judge(setting, r, planted)) };
    })]);
    const c = runs.map((x) => x.chain);
    const sorted = [...c].sort((a, b) => a - b);
    const half = sorted.length >> 1;
    const median = sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
    return { name, setting, chain: median, reach: c.filter((x) => x > 0).length, supply: sup, seeds: runs.map((x, i) => ({ seed: seeds[i], chain: x.chain, cells: x.r.cells, bodies: x.r.bodies, largest: x.r.largest, plansEver: x.r.plansEver, genes: x.r.genes.map(Math.round), forms: x.forms })) };
  }));
  rows.sort((a, b) => b.chain - a.chain || b.reach - a.reach || (b.supply?.both ?? 0) - (a.supply?.both ?? 0));
  for (const r of rows) {
    console.log(`\n== ${r.name}: chain ${r.chain}, reach ${r.reach}/${seeds.length}${r.supply ? `, supply ${r.supply.both}/${r.supply.n} (different ${r.supply.different}, fertile ${r.supply.fertile})` : ''}`);
    for (const s of r.seeds) {
      console.log(`  seed ${s.seed}: chain ${s.chain}; ${s.cells} cells, ${s.bodies} bodies, largest ${s.largest}, ${s.plansEver} plans`);
      for (const f of s.forms) console.log(`    ${(100 * f.share).toFixed(0)}% from ${f.from}, to ${f.size} cells: ${f.why}  ${f.art.length > 200 ? f.art.slice(0, 200) + '…' : f.art}`);
    }
  }
  console.log(`\n${ran} jobs run, ${((performance.now() - t0) / 1000).toFixed(0)} s`);
  if (args.out) await Deno.writeTextFile(args.out, JSON.stringify({ seeds, steps, inert: args.inert === '1', quick: !!args.quick, rows }, null, 1));
}
