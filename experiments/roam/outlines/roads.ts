/**
 * Records apps/lab/src/roam/roads.json (docs/roam-roads-2026-12-28/NOTE.md).
 *
 *   deno run -A --no-lock experiments/roam/outlines/roads.ts            grow everything alone (seconds)
 *   deno run -A --no-lock experiments/roam/outlines/roads.ts --worlds   also run the six living-world tests, side by side
 *
 * Living-world output lands in runs/roam-roads/. A plain run reuses it when plan, setting and seeds still match, so it
 * never throws finished runs away. Anything still running after 20 minutes is stopped and listed as dropped.
 */
import type { Recording } from '../../../apps/lab/src/roam/history.ts';
import { planAt, type Roads, type WorldRun, type WorldTest } from '../../../apps/lab/src/roam/roads.ts';
import { planKey } from '../climb/lib.ts';
import { type Setting, SETTLE } from '../climb/spread.ts';
import { AFTER } from './release.ts';
import { type Alone, build } from './roads-lib.ts';

const at = (path: string) => new URL(`../../../${path}`, import.meta.url).pathname;
const OUT = at('runs/roam-roads');
const JSON_FILE = at('apps/lab/src/roam/roads.json');
const SEEDS = [101, 102, 103, 104];
const HANDING = 8000; // the cap on handing in release.ts
const LIMIT_MS = 20 * 60_000;
/** c3t02 from experiments/roam/record-history.ts, without its seed. release() turns copy errors off. */
const SETTING: Setting = {
  start: 'grown-blocks', drain: 2, planMut: 0.2,
  overrides: {
    leakSide: 0.0078125, leakCell: 0.001953125, moveCost: 0.03125, patchRadius: 3,
    patchFood: 4000, patchEvery: 20, maxBody: 32, ahead: true, openBite: 0.5,
  },
};

interface Choice { slot: string; name: string; sham: boolean; mask: number | null; plan: number[]; body: number }

/** The six plans, fixed before any world was run. */
function choose(data: Alone): Choice[] {
  const node = (slot: string, name: string, mask: number, sham = false): Choice => ({ slot, name, sham, mask, plan: data.nodes[mask].plan, body: data.nodes[mask].body });
  const picks = [
    node('brick', 'Brick’s own plan (luck baseline)', 0, true),
    node('hook', 'Hook: the mode 0 edit only', 1),
    // Mask 11 is evolution's own plan 2834: modes 12, 0 and 3. It works the same as modes 0 and 3 alone.
    node('bent', 'Bent body on evolution’s road (edits at modes 12, 0 and 3)', 11),
    node('arrowhead', 'Arrowhead', 63),
    node('runaway', 'Never stops growing: the mode 15 edit only', 32),
  ];
  const taken = new Set(picks.map((p) => p.body));
  for (const road of data.detours.shown) {
    const step = road.steps.find((s) => s.outside && s.mask & 32 && !(s.mask & 1) && !taken.has(s.body));
    if (!step) continue;
    picks.push({ slot: 'detour', name: 'Longer road’s body, carried where the other would never stop', sham: false, mask: null, plan: planAt(data, step.mask, step.outside), body: step.body });
    break;
  }
  return picks;
}

const jobOf = (data: Alone, c: Choice) => JSON.stringify({ setting: SETTING, resident: data.nodes[0].plan, guest: c.plan, art: data.bodies[c.body].art, seeds: SEEDS });
const read = (path: string): string => { try { return Deno.readTextFileSync(path); } catch (e) { if (e instanceof Deno.errors.NotFound) return ''; throw e; } };

async function runWorlds(data: Alone, picks: Choice[]) {
  await Deno.mkdir(OUT, { recursive: true });
  const started = performance.now();
  let stopped = false;
  const children = picks.map((c) => {
    const job = jobOf(data, c);
    Deno.writeTextFileSync(`${OUT}/${c.slot}.job.json`, job);
    const file = Deno.openSync(`${OUT}/${c.slot}.jsonl`, { write: true, create: true, truncate: true });
    const child = new Deno.Command(Deno.execPath(), {
      args: ['run', '-A', '--no-lock', at('experiments/roam/outlines/release-job.ts'), job],
      cwd: at(''), stdout: 'piped', stderr: 'inherit',
    }).spawn();
    return { c, child, done: child.stdout.pipeTo(file.writable).then(() => child.status) };
  });
  const kill = () => children.forEach(({ child }) => { try { child.kill(); } catch { /* already gone */ } });
  const timer = setTimeout(() => { stopped = true; kill(); }, LIMIT_MS);
  try {
    await Promise.all(children.map(async ({ c, done }) => {
      const status = await done;
      console.log(`${c.slot}: exit ${status.code} after ${Math.round((performance.now() - started) / 1000)} s`);
      if (!status.success && !stopped) { kill(); throw new Error(`${c.slot} failed`); }
    }));
  } finally {
    clearTimeout(timer);
  }
  Deno.writeTextFileSync(`${OUT}/meta.json`, JSON.stringify({ wallSeconds: Math.round((performance.now() - started) / 1000) }));
}

/** Whatever finished runs on disk belong to the current plans. */
function worlds(data: Alone, picks: Choice[]): Roads['worlds'] {
  const tests: WorldTest[] = [];
  const short: string[] = [];
  for (const c of picks) {
    const runs: WorldRun[] = [];
    if (read(`${OUT}/${c.slot}.job.json`) === jobOf(data, c)) {
      // A line cut off by a kill is not a finished seed.
      for (const line of read(`${OUT}/${c.slot}.jsonl`).split('\n').slice(0, -1)) {
        const { seed, given, handed, start, share, shaped, cells, endBodies, shares } = JSON.parse(line);
        runs.push({ seed, given, handed, start, share, shaped, cells, endBodies, shares });
      }
    }
    if (runs.length < SEEDS.length) short.push(`${c.name}: ${SEEDS.length - runs.length} of ${SEEDS.length} seeds not finished.`);
    if (runs.length) tests.push({ name: c.name, sham: c.sham, mask: c.mask, plan: c.plan, body: c.body, runs });
  }
  const tested = new Set(tests.map((t) => t.body));
  const lattice = new Set(data.nodes.map((n) => n.body));
  const untested = [...lattice].filter((b) => !tested.has(b)).map((b) => data.bodies[b]);
  const meta = read(`${OUT}/meta.json`);
  return {
    ran: tests.length
      ? `${tests.length} plans let into a living world of bricks, seeds ${SEEDS.join(', ')} (seen seeds); ${tests.filter((t) => t.runs.length === SEEDS.length).length} of them finished all ${SEEDS.length}. Copy errors off. ${SETTLE.toLocaleString('en-US')} steps to settle, at most ${HANDING.toLocaleString('en-US')} of handing, then ${AFTER.toLocaleString('en-US')} more.`
      : 'No living-world run has been made.',
    dropped: [
      ...short,
      ...(untested.length ? [`${untested.length} of the ${lattice.size} bodies on the map were not tested: ${untested.map((b) => (b.viable ? `one of ${b.cells.length} cells` : 'one that never stops growing')).join(', ')}.`] : []),
      'All other bodies on the longer roads were not tested.',
      'Seeds 105 to 108 were not run. Four seeds are too few to say a plan spreads.',
    ],
    seeds: SEEDS, settle: SETTLE, handing: HANDING, after: AFTER,
    wallSeconds: tests.length && meta ? JSON.parse(meta).wallSeconds : 0,
    setting: SETTING,
    tests,
  };
}

const record = JSON.parse(await Deno.readTextFile(at('apps/lab/src/roam/seed2.json'))) as Recording;
const data = build(record);
const picks = choose(data);
if (planKey(data.nodes[11].plan) !== planKey(data.nodes[3].plan)) throw new Error('mask 11 no longer works like mask 3');
if (Deno.args.includes('--worlds')) await runWorlds(data, picks);
const w = worlds(data, picks);
for (const n of data.nodes) {
  const exact = w.tests.findIndex((t) => t.mask === n.mask);
  const test = exact >= 0 ? exact : w.tests.findIndex((t) => t.body === n.body);
  n.world = test >= 0 ? { test, exact: exact >= 0 } : null;
}
const out: Roads = { made: new Date().toLocaleDateString('en-CA'), ...data, worlds: w };
await Deno.writeTextFile(JSON_FILE, JSON.stringify(out) + '\n');
console.log(JSON.stringify({
  edits: data.edits.map((e) => ({ mode: e.mode, field: e.field, before: e.before, after: e.after, evolved: e.evolved, step: e.step, effects: e.effects })),
  bodies: data.bodies.map((b, i) => `${i} ${b.art} ${b.kind} ${b.viable ? 'viable' : b.breeds ? 'never stops' : 'sterile'}`),
  roads: data.roads, evolved: data.evolved, ring: data.ring, orders: data.orders,
  detours: { found: data.detours.found, foundOneOrder: data.detours.foundOneOrder, needed: data.detours.needed, note: data.detours.note, shown: data.detours.shown.map((d) => `extra ${d.extra}: ${d.steps.map((s) => `${s.move}${s.outside ? `[m${s.outside.mode} ${s.outside.field} ${s.outside.before}>${s.outside.after}]` : ''} ${s.mask}:b${s.body}`).join(' | ')}`) },
  picks: picks.map((p) => `${p.slot} mask ${p.mask} body ${p.body}`),
  tests: w.tests.map((t) => ({ name: t.name, runs: t.runs.map((r) => [r.seed, +r.start.toFixed(3), +r.share.toFixed(3), +r.shaped.toFixed(3)]) })),
  wallSeconds: w.wallSeconds,
}, null, 1));
