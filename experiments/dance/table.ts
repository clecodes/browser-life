/**
 * The note's table, from the files look.ts wrote. Each number is the mean over the looks of the second half of a run.
 *
 *   deno run -A --no-lock experiments/dance/table.ts [folder, default runs/ideas-2026-12-24/dance]
 */
const dir = Deno.args[0] ?? 'runs/ideas-2026-12-24/dance';
type Row = Record<string, number | null>;
const mean = (rows: Row[], key: string): number | null => {
  const v = rows.map((r) => r[key]).filter((x): x is number => typeof x === 'number');
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
const n = (v: number | null, d = 1) => (v === null ? '-' : v.toFixed(d));
const cols: [string, string, number][] = [
  ['width', 'width', 1], ['fromCircle', 'from circle', 1], ['neighbours', 'neighbours', 2], ['strangers', 'strangers', 2],
  ['styles', 'groups of 3+', 1], ['largest', 'largest group', 0], ['fresh', 'fresh', 2], ['topTeacher', 'top teacher', 2], ['copy', 'copy', 2], ['other', 'stranger', 2],
];
console.log(`| run | steps | ${cols.map((c) => c[1]).join(' | ')} | lines at end | digest |`);
console.log(`|---|---|${cols.map(() => '---').join('|')}|---|---|`);
for (const arm of ['seed', 'control-seed']) {
  for (const s of [1, 2, 3, 4]) {
    let run;
    try { run = JSON.parse(await Deno.readTextFile(`${dir}/${arm}-${s}.json`)); } catch { console.log(`| ${arm} ${s} | missing |`); continue; }
    const half: Row[] = run.series.filter((r: Row) => (r.step as number) > run.steps / 2);
    const last = run.series[run.series.length - 1];
    console.log(`| ${arm === 'seed' ? 'eye' : 'control'} ${s} | ${run.steps} | ${cols.map((c) => n(mean(half, c[0]), c[2])).join(' | ')} | ${last.lines} | ${run.digest} |`);
  }
}
// How the eye's runs changed over time: the first look, a quarter, a half, the end.
for (const arm of ['seed', 'control-seed']) {
  for (const s of [1, 2, 3, 4]) {
    try {
      const run = JSON.parse(await Deno.readTextFile(`${dir}/${arm}-${s}.json`));
      const at = (q: number) => run.series[Math.min(run.series.length - 1, Math.round(q * (run.series.length - 1)))];
      console.log(`${arm} ${s}: ` + [0, 0.1, 0.25, 0.5, 0.75, 1].map((q) => { const r = at(q); return `${r.step}: w ${n(r.width)} c ${n(r.fromCircle)} n/s ${n(r.neighbours, 2)}/${n(r.strangers, 2)} g ${r.styles} L ${r.largest} f ${n(r.fresh, 2)}`; }).join(' | '));
    } catch { /* reported above */ }
  }
}
