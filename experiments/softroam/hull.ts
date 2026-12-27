/**
 * Does build spread out when shape costs and pays? Grows the hull start and, at looks, measures every body of 6 or more cells (NOTE-7): its build
 * (length over width, from the real positions of its cells: a file of n is n, a square block is 1), how fast it goes, how far it gets in 200 steps,
 * how well its heading lies along its length, and which founder cell it descends from. A probe on seen seeds, not an experiment.
 *
 *   deno run -A --no-lock experiments/softroam/hull.ts --seed 1 --steps 24000 [--every 4000] [--opt '{json}'] [--ov '{json}'] [--out file.jsonl]
 *
 * Every founder cell gets a family number of its own here, which each daughter copies, so a body's number names the one cell it descends from.
 * Families are read only by `truce`, which this start has off, so the history is the page's.
 */
import { foundSoftRoam, type SoftRoamOptions } from '../../apps/lab/src/softroam/view.ts';
import { ROAM_GENES, SOFT_U, softRoamCos, softRoamSin, type SoftRoamConfig, type SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';

const args: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) args[Deno.args[i].replace(/^--/, '')] = Deno.args[i + 1];
const seed = Number(args.seed ?? 1), steps = Number(args.steps ?? 24000), every = Number(args.every ?? 4000);
const U = SOFT_U, GO = 200, MIN = 6;
/** Slender: at least three times as long as wide. Squat: at most one and a half times (the founder's own build is 1.33). */
const SLENDER = 3, SQUAT = 1.5;

export interface BodyRow { n: number; build: number; speed: number; net: number; along: number; drive: number; turn: number; fam: number; food: number; pid: number; age: number }

/** Length over width of a set of cells from their second moments; each cell counts as a square one tile wide, so a file of n gives n. */
export function buildOf(w: SoftRoamWorld, cells: readonly number[]): { build: number; ax: number; ay: number } {
  const a = cells[0], n = cells.length;
  let mx = 0, my = 0;
  const xs = cells.map((c) => w.dlt(w.x[a], w.x[c]) / U), ys = cells.map((c) => w.dlt(w.y[a], w.y[c]) / U);
  for (let i = 0; i < n; i++) { mx += xs[i] / n; my += ys[i] / n; }
  let xx = 1 / 12, yy = 1 / 12, xy = 0;
  for (let i = 0; i < n; i++) { xx += (xs[i] - mx) ** 2 / n; yy += (ys[i] - my) ** 2 / n; xy += ((xs[i] - mx) * (ys[i] - my)) / n; }
  const mid = (xx + yy) / 2, r = Math.hypot((xx - yy) / 2, xy), th = Math.atan2(2 * xy, xx - yy) / 2;
  return { build: Math.sqrt((mid + r) / (mid - r)), ax: Math.cos(th), ay: Math.sin(th) };
}

function look(w: SoftRoamWorld): BodyRow[] {
  const by = new Map<number, number[]>();
  for (let c = 0; c < w.cap; c++) if (w.alive[c]) { const l = by.get(w.body[c]); if (l) l.push(c); else by.set(w.body[c], [c]); }
  // Cells in the order of their serials, so the first is the body's root whatever slots they sit in.
  const mine = [...by.values()].filter((l) => l.length >= MIN).map((l) => l.sort((a, b) => w.cid[a] - w.cid[b])).map((cells) => {
    const b = buildOf(w, cells);
    const h = w.heading[cells[0]];
    const mean = (g: number) => cells.reduce((s, c) => s + w.genes[c * ROAM_GENES + g], 0) / cells.length;
    return { cells, cids: cells.map((c) => w.cid[c]), px: cells.map((c) => w.x[c]), py: cells.map((c) => w.y[c]), dx: cells.map((): number[] => []), dy: cells.map((): number[] => []), split: false,
      row: { n: cells.length, build: b.build, speed: 0, net: 0, along: Math.abs((b.ax * softRoamCos(h) + b.ay * softRoamSin(h)) / 16384), drive: mean(1), turn: mean(2), fam: w.fam[cells[0]], pid: w.pid[cells[0]],
        food: cells.reduce((s, c) => s + w.food[(w.y[c] >>> 10) * w.size + (w.x[c] >>> 10)], 0) / cells.length, age: w.step - Math.min(...cells.map((c) => w.bornStep[c])) } };
  });
  // Path in pieces of 10 steps and net distance over all, from the cells still alive at the end (a body whose cells all died, or whose first cells were in two pieces after any step, is left out).
  for (let s = 1; s <= GO; s++) {
    w.advance(1);
    for (const m of mine) {
      let body = 0;
      for (let i = 0; i < m.cells.length; i++) {
        const c = m.cells[i];
        if (!w.alive[c] || w.cid[c] !== m.cids[i]) continue;
        if (body !== 0 && w.body[c] !== body) m.split = true;
        body = w.body[c];
        if (s % 10 !== 0) continue;
        m.dx[i].push(w.dlt(m.px[i], w.x[c]) / U); m.dy[i].push(w.dlt(m.py[i], w.y[c]) / U);
        m.px[i] = w.x[c]; m.py[i] = w.y[c];
      }
    }
  }
  const out: BodyRow[] = [];
  for (const m of mine) {
    const left = m.cells.map((c, i) => (w.alive[c] && w.cid[c] === m.cids[i] ? i : -1)).filter((i) => i >= 0);
    if (left.length === 0 || m.split) continue;
    let path = 0, nx = 0, ny = 0;
    for (let k = 0; k < GO / 10; k++) {
      const x = left.reduce((a, i) => a + m.dx[i][k], 0) / left.length, y = left.reduce((a, i) => a + m.dy[i][k], 0) / left.length;
      path += Math.hypot(x, y); nx += x; ny += y;
    }
    m.row.speed = path / GO;
    m.row.net = Math.hypot(nx, ny);
    out.push(m.row);
  }
  return out;
}

export const quant = (a: readonly number[], p: number): number => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(p * (s.length - 1))] : NaN; };
/** Rank correlation (equal values share their mean rank; 0 when either side does not vary). */
export function rank(a: readonly number[], b: readonly number[]): number {
  const r = (v: readonly number[]) => { const o = v.map((x, i) => [x, i] as const).sort((p, q) => p[0] - q[0]); const out = new Array<number>(v.length); for (let k = 0; k < o.length;) { let e = k; while (e + 1 < o.length && o[e + 1][0] === o[k][0]) e++; for (let j = k; j <= e; j++) out[o[j][1]] = (k + e) / 2; k = e + 1; } return out; };
  const x = r(a), y = r(b), n = a.length, m = (n - 1) / 2;
  let xy = 0, xx = 0, yy = 0;
  for (let i = 0; i < n; i++) { xy += (x[i] - m) * (y[i] - m); xx += (x[i] - m) ** 2; yy += (y[i] - m) ** 2; }
  return xx > 0 && yy > 0 ? xy / Math.sqrt(xx * yy) : 0;
}

if (import.meta.main) {
  const o: SoftRoamOptions = { seed, start: 'hull', ...(JSON.parse(args.opt ?? '{}') as Partial<SoftRoamOptions>), overrides: JSON.parse(args.ov ?? '{}') as Partial<SoftRoamConfig> };
  const w = foundSoftRoam(o);
  if (w.cfg.truce) throw new Error('families name founders here, and truce reads them: leave truce off');
  if (!Number.isInteger(every) || steps % every !== 0 || every <= GO) throw new Error(`--steps must be a multiple of --every, and --every above ${GO}`);
  let f = 0;
  for (let c = 0; c < w.cap; c++) if (w.alive[c]) { w.fam[c] = 999 + w.cid[c]; f++; }
  const t0 = performance.now();
  const f2 = (x: number) => x.toFixed(2), f3 = (x: number) => x.toFixed(3);
  const lines: string[] = [];
  console.log(`seed ${seed} hull ${w.cfg.hull ?? 'off'} ov ${args.ov ?? '{}'} founders ${f}`);
  while (w.step < steps) {
    // Bodies and counts are taken as a look starts; the look then runs GO steps, ending on a multiple of --every.
    w.advance(every - GO);
    const at = w.step;
    const cen = w.census();
    const rows = look(w);
    if (cen.residual !== 0) throw new Error(`residual ${cen.residual}`);
    for (const r of rows) lines.push(JSON.stringify({ seed, hull: w.cfg.hull ?? 0, at, ...r }));
    const b = rows.map((r) => r.build);
    const kinds = [rows.filter((r) => r.build >= SLENDER), rows.filter((r) => r.build <= SQUAT)];
    const fams = kinds.map((k) => new Set(k.map((r) => r.fam)));
    const shared = [...fams[0]].filter((x) => fams[1].has(x)).length;
    const med = (k: BodyRow[], g: (r: BodyRow) => number, d = f3) => d(quant(k.map(g), 0.5));
    console.log(`${String(at).padStart(6)}: cells ${cen.cells} bodies ${cen.bodies} biggest ${cen.largest} food ${cen.food} store ${cen.reservoir} | of 6+: ${rows.length} build p10 ${f2(quant(b, 0.1))} p50 ${f2(quant(b, 0.5))} p90 ${f2(quant(b, 0.9))} max ${f2(quant(b, 1))}; build~speed ${f2(rank(b, rows.map((r) => r.speed)))} build~net ${f2(rank(b, rows.map((r) => r.net)))}`);
    for (const [i, name] of ['slender', 'squat'].entries()) {
      const k = kinds[i];
      if (k.length) console.log(`        ${name} ${k.length}: cells ${med(k, (r) => r.n, String)} speed ${med(k, (r) => r.speed)} gets ${med(k, (r) => r.net, f2)} heading along ${med(k, (r) => r.along, f2)} drive ${med(k, (r) => r.drive, (x) => x.toFixed(0))} turn ${med(k, (r) => r.turn, (x) => x.toFixed(0))} food under ${med(k, (r) => r.food, f2)} founders ${fams[i].size}`);
    }
    console.log(`        founder cells with living 6+ bodies of both builds: ${shared}; releases so far ${cen.releases}; plans alive ${new Set(rows.map((r) => r.pid)).size}`);
  }
  w.checkInvariants();
  console.log(`done in ${((performance.now() - t0) / 1000).toFixed(0)} s, digest ${w.digest()}`);
  if (args.out) Deno.writeTextFileSync(args.out, lines.join('\n') + '\n');
}
