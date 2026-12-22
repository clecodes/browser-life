// Tables for NOTE-3D-JAWS.md from the runs of jaws.ts: deno run -A --no-lock experiments/softroam/jaws-report.ts <sweepDir>
import type { JawBody, summary } from './jaws.ts';

// deno-lint-ignore no-explicit-any
declare const Deno: any;
type Row = { step: number; hunters: ReturnType<typeof summary>; grazers: ReturnType<typeof summary>; drained: number };

const dir = Deno.args[0] as string;
const runs = ([...Deno.readDirSync(dir)] as { name: string }[]).map((f) => /^s(\d+)-d(\d+)\.json$/.exec(f.name)).filter((m) => m !== null)
  .map((m) => ({ seed: Number(m[1]), drag: Number(m[2]) })).sort((a, b) => a.drag - b.drag || a.seed - b.seed);
const f = (v: number | null | undefined, d = 2): string => (v === null || v === undefined || Number.isNaN(v) ? '-' : v.toFixed(d));
const mean = (v: (number | null)[]): number => { const x = v.filter((n): n is number => n !== null); return x.reduce((a, b) => a + b, 0) / x.length; };
/** Chance that a random a is above a random b (0.5: no telling them apart). */
function auc(a: number[], b: number[]): number {
  let s = 0;
  for (const x of a) for (const y of b) s += x > y ? 1 : x === y ? 0.5 : 0;
  return s / (a.length * b.length);
}
/** Kept mouth-making entries a plan reaches from mode 0, walking daughters' modes and next modes. */
function mouthActs(plan: string): number {
  const seen = new Set<number>(), todo = [0];
  let n = 0;
  while (todo.length > 0) {
    const m = todo.pop()!;
    if (seen.has(m)) continue;
    seen.add(m);
    const e = parseInt(plan.slice(m * 4, m * 4 + 4), 16);
    if ((e & 15) >= 8) continue;
    if ((e & 15) < 4) { if (((e >>> 12) & 3) === 2) n++; todo.push((e >>> 4) & 15); }
    todo.push((e >>> 8) & 15);
  }
  return n;
}

console.log('means over the censuses from step 12,000 on (body means, except cells); H hunter bodies, G grazer bodies');
console.log('drag seed | H cells least..mean | G cells | H size | G size | H mouths | share | H speed (kept its cells) | G speed (same) | bare sides of a mouth | mouth ahead | H lone %');
for (const { seed, drag } of runs) {
  const r = JSON.parse(Deno.readTextFileSync(`${dir}/s${seed}-d${drag}.json`)) as { rows: Row[] };
  const L = r.rows.filter((x) => x.step >= 12000 && x.step <= 24000), H = L.map((x) => x.hunters), G = L.map((x) => x.grazers);
  console.log(`${drag} ${seed} | ${Math.min(...H.map((x) => x.cells))}..${f(mean(H.map((x) => x.cells)), 0)} | ${f(mean(G.map((x) => x.cells)), 0)} | ${f(mean(H.map((x) => x.size)))} | ${f(mean(G.map((x) => x.size)))} | ${f(mean(H.map((x) => x.mouths)))} | ${f(mean(H.map((x) => x.share)))} | ${f(mean(H.map((x) => x.speed)))} (${f(100 * mean(H.filter((x) => x.bodies > 0).map((x) => x.tracked / x.bodies)), 0)}%) | ${f(mean(G.map((x) => x.speed)))} (${f(100 * mean(G.filter((x) => x.bodies > 0).map((x) => x.tracked / x.bodies)), 0)}%) | ${f(mean(H.map((x) => x.bareMouth)))} | ${f(mean(H.map((x) => x.ahead)))} | ${f(100 * mean(H.filter((x) => x.bodies > 0).map((x) => x.singles / x.bodies)), 0)}`);
}
console.log('\nbodies of 2 cells or more at steps 16,000, 20,000 and 24,000 pooled: chance a hunter exceeds a grazer (0.5 = alike)');
for (const { seed, drag } of runs) {
  const all = (Deno.readTextFileSync(`${dir}/s${seed}-d${drag}-bodies.jsonl`) as string).trim().split('\n').map((l) => JSON.parse(l) as JawBody);
  const late = all.filter((b) => b.step >= 15000 && b.step <= 24000), multi = late.filter((b) => b.n > 1);
  const H = multi.filter((b) => b.mouths > 0), G = multi.filter((b) => b.mouths === 0);
  const sp = (v: JawBody[]): number[] => v.map((b) => b.speed).filter((x): x is number => x !== null);
  const spans = (v: JawBody[]): number[] => v.map((b) => b.span).filter((x): x is number => x !== null);
  console.log(`${drag} ${seed} | n ${H.length}/${G.length} | size ${f(auc(H.map((b) => b.n), G.map((b) => b.n)))} | speed ${f(auc(sp(H), sp(G)))} (of ${sp(H).length}/${sp(G).length} that kept their cells) | span ${f(auc(spans(H), spans(G)))}`);
  const hunters = late.filter((b) => b.mouths > 0);
  const hist = (key: (b: JawBody) => string | number, k: number): string => {
    const c = new Map<string | number, number>();
    for (const b of hunters) c.set(key(b), (c.get(key(b)) ?? 0) + 1);
    return [...c].sort((a, b) => b[1] - a[1]).slice(0, k).map(([v, n]) => `${v}: ${Math.round((100 * n) / hunters.length)}%`).join('  ');
  };
  console.log(`      mouths per hunter  ${hist((b) => b.mouths, 6)}`);
  console.log(`      mouth acts in plan ${hist((b) => mouthActs(b.plan), 6)}   (founders: 1)`);
  console.log(`      builds             ${hist((b) => b.build, 7)}`);
  const last = hunters.filter((b) => b.step >= 23000);
  const plans = new Map<string, number>();
  for (const b of last) plans.set(`fam${b.fam}`, (plans.get(`fam${b.fam}`) ?? 0) + 1);
  console.log(`      families at 24,000 ${[...plans].sort((a, b) => b[1] - a[1]).map(([v, n]) => `${v} ${n}`).join(', ')}`);
}
