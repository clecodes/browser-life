/**
 * One whole run of Scrawl, with everything a later look needs.
 *
 *   deno run -A --no-lock experiments/scrawl/look.ts <seed> <steps> [--control] [settings as JSON] [--tag name]
 *
 * Writes into runs/ideas-2026-12-24/scrawl/ :
 *   seed-<n>.json (or control-seed-<n>.json)   settings, about 50 points in time, about 50 bands of carpet with their
 *                                              style, the final digest, six snapshots
 *   seed-<n>.carpet (or control-seed-<n>.carpet)   the whole drawing, one bit a square (see carpet.mjs)
 *
 * The readout that carries the claim is read from the ink alone (style.ts), the same way with and without the control:
 * how far late carpet is from early carpet (`change`) and from the carpet before half way (`second`), beside how far
 * late carpet is from the carpet just before it (`wobble`). What the pens carry is recorded too, but in the control it cannot change, so it proves nothing there.
 *
 * The sheet is counted square by square every 16 steps and at every point, and the run throws if ink was made or lost.
 */
import { ScrawlWorld, tapeText } from '../../apps/lab/src/scrawl/kernel.ts';
import { type Band, bandOf, pool, StyleReader, styleOf } from './style.ts';

export const OUT = new URL('../../runs/ideas-2026-12-24/scrawl/', import.meta.url).pathname;

/** What the live pens carry. In the control every stretch is the founder's, by construction. */
export function tips(w: ScrawlWorld) {
  const founder = '0'.repeat(w.cfg.stretch);
  const kinds = new Map<string, number>();
  let changed = 0, turns = 0;
  for (const p of w.pens) {
    const t = tapeText(p.tape);
    kinds.set(t, (kinds.get(t) ?? 0) + 1);
    if (t !== founder) changed++;
    for (let i = 0; i < p.tape.length; i++) if (p.tape[i]) turns++;
  }
  let top = '', topCount = 0;
  for (const [t, n] of kinds) if (t !== founder && (n > topCount || (n === topCount && t < top))) { top = t; topCount = n; }
  const gens = w.pens.map((p) => p.gen).sort((a, b) => a - b);
  return {
    pens: w.pens.length, kinds: kinds.size, changed, commonest: topCount, commonestTape: top,
    turnsPerPen: w.pens.length ? Math.round((100 * turns) / w.pens.length) / 100 : 0, generation: gens[gens.length >> 1] ?? 0,
    // How many pens have ever been made, and the id of the oldest still drawing (-1 if none): ids count up from 0.
    made: w.nextId, oldest: w.pens.length ? w.pens[0].id : -1,
  };
}

export interface LookResult {
  points: Record<string, number | string>[];
  bands: ReturnType<StyleReader['finish']>;
  style: { change: number | null; wobble: number | null; second: number | null };
  snapshots: ReturnType<ScrawlWorld['snapshot']>[];
  carpet: Uint8Array;
  digest: string;
  world: ScrawlWorld;
}

/**
 * Run a fresh world to `steps`, reading the carpet as it leaves. `keepCarpet` false saves the memory in short screens.
 * The style is read from finished rows only (rows that have left the sheet), cut into 50 equal bands; the rows still
 * on the sheet at the end go into the carpet file but into no band.
 */
export function run(w: ScrawlWorld, steps: number, keepCarpet = true, checkEvery = 16): LookResult {
  const { width, rows, scrollEvery } = w.cfg;
  if (w.step !== 0) throw new Error('run() starts from a fresh world: the carpet before a restored one is not known');
  if (width % 8) throw new Error('the carpet file needs a width that is a multiple of 8');
  const finished = Math.floor(steps / scrollEvery), total = finished + rows;
  const stride = width >> 3;
  const carpet = new Uint8Array(keepCarpet ? total * stride : 0);
  const reader = new StyleReader(width, Math.max(1, Math.floor(finished / 50)), 50);
  const take = (y: number, row: Uint8Array) => {
    reader.push(y, row);
    if (!keepCarpet) return;
    for (let x = 0; x < width; x++) if (row[x]) carpet[y * stride + (x >> 3)] |= 1 << (x & 7);
  };
  w.onRow = take;
  const every = Math.max(1, Math.round(steps / 50)), shot = Math.max(1, Math.round(steps / 6));
  const points: Record<string, number | string>[] = [];
  const snapshots: ReturnType<ScrawlWorld['snapshot']>[] = [];
  let was = { ...w.tally };
  const check = () => {
    const c = w.census();
    if (c.residual !== 0) throw new Error(`ink made or lost: residual ${c.residual} at step ${w.step}`);
    return c;
  };
  check();
  while (w.step < steps) {
    w.stepOnce();
    if (w.step % checkEvery === 0) check();
    if (w.step % every === 0 || w.step === steps) {
      const c = check(), now = { ...w.tally }, t = tips(w);
      const since = Object.fromEntries(Object.keys(now).map((k) => [k, now[k as keyof typeof now] - was[k as keyof typeof was]]));
      was = now;
      const { commonestTape: _tape, ...shown } = t;
      points.push({ step: w.step, ...shown, bottle: c.bottle, onSheet: c.onSheet, ...since });
    }
    if (w.step % shot === 0 || w.step === steps) if (snapshots.at(-1)?.step !== w.step) snapshots.push(w.snapshot());
  }
  w.onRow = null;
  // The rows still on the sheet finish the carpet.
  for (let y = w.base; y < w.base + rows; y++) take(y, w.rowAt(y));
  const bands = reader.finish();
  const { change, wobble, second } = styleOf(bands, rows);
  const r3 = (v: number | null) => (v === null ? null : Math.round(v * 1000) / 1000);
  return { points, bands, style: { change: r3(change), wobble: r3(wobble), second: r3(second) }, snapshots, carpet, digest: w.digest(), world: w };
}

if (import.meta.main) {
  const args = [...Deno.args];
  const flag = (name: string) => { const i = args.indexOf(name); if (i < 0) return false; args.splice(i, 1); return true; };
  const option = (name: string) => { const i = args.indexOf(name); if (i < 0) return undefined; return args.splice(i, 2)[1]; };
  const control = flag('--control'), tag = option('--tag');
  const [seed, steps] = args.slice(0, 2).map(Number);
  if (!Number.isInteger(seed) || !Number.isInteger(steps) || steps < 16 * 50) throw new Error('usage: look.ts <seed> <steps> [--control] [settings as JSON] [--tag name]');
  const settings = JSON.parse(args[2] ?? '{}');
  const started = Date.now();
  const w = new ScrawlWorld({ ...settings, seed, remember: !control });
  const r = run(w, steps);
  const name = `${tag ? `${tag}-` : ''}${control ? 'control-' : ''}seed-${seed}`;
  Deno.mkdirSync(OUT, { recursive: true });
  Deno.writeFileSync(`${OUT}${name}.carpet`, r.carpet);
  const t = tips(w);
  Deno.writeTextFileSync(`${OUT}${name}.json`, JSON.stringify({
    idea: 'scrawl', seed, control, steps, settings: w.cfg, seconds: Math.round((Date.now() - started) / 1000),
    style: r.style, end: { ...t, census: w.census() }, digest: r.digest, carpet: `${name}.carpet`, carpetRows: r.carpet.length / (w.cfg.width >> 3),
    points: r.points, bands: r.bands, snapshots: r.snapshots,
  }));
  // Pooled over five bands, not averaged band by band. The first band holds the founding sheet and is left out.
  const pooled = (b: Band[]) => bandOf(pool(b), b[0].rows[0], b[b.length - 1].rows[1], w.cfg.width);
  const first = pooled(r.bands.slice(1, 6)), last = pooled(r.bands.slice(-5));
  const say = (b: Band) => `density ${b.density} straight ${b.straight} diagonal ${b.diagonal} bends ${b.bends} meets ${b.meets}`;
  console.log(`${name}: ${steps} steps, ${t.pens} pens at the end, ${t.kinds} kinds of stretch, ${t.changed} changed, commonest changed one on ${t.commonest} pens, ${t.turnsPerPen} turns a pen, generation ${t.generation}`);
  console.log(`  style change ${r.style.change}, second half ${r.style.second} (wobble ${r.style.wobble}); early: ${say(first)}; late: ${say(last)}`);
  console.log(`  digest ${r.digest}, ${Math.round((Date.now() - started) / 1000)} s`);
}
