/**
 * The note's table, straight from the raw run files (seed-<n>.json and control-seed-<n>.json). Prints only.
 *
 *   deno run -A --no-lock experiments/lens/table.ts [seeds, default 1,2,3,4]
 */
const DIR = 'runs/ideas-2026-12-24/lens';
const seeds = (Deno.args[0] ?? '1,2,3,4').split(',').map(Number);
type Row = Record<string, number | null>;
const load = (file: string): { steps: number; settings: Record<string, unknown>; founder: Record<string, number>; series: Row[]; digest: string } | null => {
  try { return JSON.parse(Deno.readTextFileSync(`${DIR}/${file}`)); } catch { return null; }
};
const n = (v: number | null | undefined, d = 1) => (v === null || v === undefined ? 'none' : v.toFixed(d));
/** The middle of a list (of two middle ones, the upper). */
const middle = (a: number[]): number => { const s = [...a].sort((p, q) => p - q); return s[s.length >> 1]; };
/** The looks in the last third of a run, and how many of them have the middle drop over the founder. */
const late = (run: { steps: number; founder: Record<string, number>; series: Row[] }) => {
  const rows = run.series.filter((r) => (r.step as number) * 3 > run.steps * 2 && r.catch !== null).map((r) => r.catch as number);
  return { mid: rows.length ? middle(rows) : null, over: rows.filter((v) => v > run.founder.catch).length, of: rows.length };
};
console.log("| Seed | Founder | Run: middle of the last third | Run: late looks over the founder | Run: at the end | Control: middle of the last third | Control: late looks over the founder | Control: at the end | Generations (run, control) |");
console.log("|---|---|---|---|---|---|---|---|---|");
for (const s of seeds) {
  const a = load(`seed-${s}.json`), b = load(`control-seed-${s}.json`);
  const ea = a?.series[a.series.length - 1], eb = b?.series[b.series.length - 1], la = a ? late(a) : null, lb = b ? late(b) : null;
  console.log(`| ${s} | ${n(a?.founder.catch)} | ${n(la?.mid)} | ${la ? `${la.over} of ${la.of}` : "none"} | ${n(ea?.catch)} | ${n(lb?.mid)} | ${lb ? `${lb.over} of ${lb.of}` : "none"} | ${n(eb?.catch)} | ${ea?.generation ?? "none"}, ${eb?.generation ?? "none"} |`);
}
// The control turns over far more slowly, so also compare at the same number of generations: the first look at
// which the run has had as many generations as the control had by its end.
for (const s of seeds) {
  const a = load(`seed-${s}.json`), b = load(`control-seed-${s}.json`);
  if (!a || !b) continue;
  const eb = b.series[b.series.length - 1], at = a.series.find((r) => (r.generation ?? 0) >= (eb.generation ?? 0));
  console.log(`same generations, seed ${s}: control ends at generation ${eb.generation} with catch ${n(eb.catch)}; the run is at generation ${at?.generation} at step ${at?.step} with catch ${n(at?.catch)}`);
}
for (const [name, file] of [['run', 'seed'], ['control', 'control-seed']]) for (const s of seeds) {
  const a = load(`${file}-${s}.json`);
  if (!a) { console.log(`${name} ${s}: no file`); continue; }
  const e = a.series[a.series.length - 1], marks = [0, 0.02, 0.1, 0.25, 0.5, 0.75, 1].map((f) => a.series[Math.round((a.series.length - 1) * f)]);
  console.log(`${name} ${s}: founder ${n(a.founder.catch)}; catch over time ${marks.map((r) => `${r.step}:${n(r.catch)}`).join(' ')}; end step ${e.step} of ${a.steps}, added by bending ${n(e.added)}, share ${n(e.share, 3)}, entered ${n(e.entered)}, fed in the tank ${n(e.fed)}, borrowed ${n(e.borrowed, 2)}, burns in last look ${e.burns}, pieces ${e.pieces}, ${e.kinds} outlines, generation ${e.generation}, births ${e.births}, light used ${n(e.lightUsed, 2)}, settings gain ${a.settings.gain} leak ${a.settings.leak} straight ${a.settings.straight}, digest ${a.digest}`);
}
