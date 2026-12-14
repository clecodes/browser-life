// Looks made AFTER the panel, at what the panel's file already holds. None is
// a criterion. Each was thought of after the tables were read.
//   node docs/emergence/rounds/04/checks/after.mjs docs/emergence/rounds/04/panel.jsonl
import { readFileSync } from "node:fs";
const rows = readFileSync(process.argv[2], "utf8").trim().split("\n").map((l) => JSON.parse(l));
const seeds = Array.from({ length: 12 }, (_, i) => 401 + i);
const run = (arm, seed) => rows.find((r) => r.job === "run" && r.arm === arm && r.seed === seed);
const med = (v) => {
  const s = v.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : NaN;
};
const f = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : "none");
const W = ["food", "small", "large", "up", "roam"];
const at = (r, day) => r.series.find((s) => s.day === day);
const mean = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN);
const ARMS = ["veer", "plain", "shadow", "scramble", "gape", "remains"];

console.log("## A. Do the two forms steer differently on depth and roaming? (lists at day 200 and 400)");
for (const arm of ["veer", "plain", "scramble", "shadow", "gape"]) {
  for (const day of [200, 400]) {
    let upN = 0, roamN = 0, n = 0;
    const d = { up: [], roam: [] };
    for (const s of seeds) {
      const list = run(arm, s).lists[day];
      const by = [0, 1].map((c) => list.filter((b) => +(b[0] > 0) === c));
      if (by[0].length < 10 || by[1].length < 10) continue;
      n++;
      const m = (c, k) => mean(by[c].map((b) => b[4 + W.indexOf(k)]));
      if (m(1, "up") > m(0, "up")) upN++;
      if (m(1, "roam") > m(0, "roam")) roamN++;
      d.up.push(m(1, "up") - m(0, "up"));
      d.roam.push(m(1, "roam") - m(0, "roam"));
    }
    console.log(`${arm} day ${day}: hunters' mean \`up\` above prey's in ${upN} of ${n} tanks (median gap ${f(med(d.up))}); \`roam\` above in ${roamN} of ${n} (median gap ${f(med(d.roam))})`);
  }
}

console.log("\n## B. Is the size race still running? (series; adult size by class, and mouths over 40)");
for (const arm of ["veer", "plain", "shadow", "gape"]) {
  for (const c of [0, 1]) {
    const line = [100, 200, 300, 400].map((day) => f(med(seeds.map((s) => { const x = at(run(arm, s), day); return x && [x.types[0], x.types[1] + x.types[2]][c] >= 10 ? x.adult[c] : NaN; }))));
    const rising = seeds.filter((s) => { const a = at(run(arm, s), 300), b = at(run(arm, s), 400); const n = (x) => [x.types[0], x.types[1] + x.types[2]][c]; return n(a) >= 10 && n(b) >= 10 && b.adult[c] > a.adult[c]; }).length;
    const both = seeds.filter((s) => { const a = at(run(arm, s), 300), b = at(run(arm, s), 400); const n = (x) => [x.types[0], x.types[1] + x.types[2]][c]; return n(a) >= 10 && n(b) >= 10; }).length;
    console.log(`${arm} ${c ? "large-mouthed" : "small-mouthed"}: median adult size at days 100, 200, 300, 400: ${line.join(", ")}; larger at 400 than at 300 in ${rising} of ${both} tanks`);
  }
  const big = [200, 250, 300, 350, 400].map((day) => f(med(seeds.map((s) => run(arm, s).daily[day - 1][2])), 0));
  const mid = [200, 250, 300, 350, 400].map((day) => f(med(seeds.map((s) => run(arm, s).daily[day - 1][1])), 0));
  console.log(`${arm}: median count of mouths over 40 at days 200, 250, 300, 350, 400: ${big.join(", ")}; of middle mouths: ${mid.join(", ")}`);
}
console.log("veer, by seed, day 400 (small, middle, large) and share of the large-mouthed class that is over 40:");
for (const s of seeds) { const d = run("veer", s).daily[399]; console.log(`  ${s}: ${d.join(", ")} · ${f((100 * d[2]) / Math.max(1, d[1] + d[2]), 0)}%`); }

console.log("\n## C. Tanks that did not last: which form fell under 10, and when (days 300 to 400)");
for (const arm of ["scramble", "gape", "remains", "shadow"]) {
  for (const s of seeds) {
    const r = run(arm, s);
    const w = r.daily.slice(299, 400).map((d) => [d[0], d[1] + d[2]]);
    if (w.every((d) => d[0] >= 10 && d[1] >= 10)) continue;
    const minS = Math.min(...w.map((d) => d[0])), minL = Math.min(...w.map((d) => d[1]));
    const end = r.daily[399];
    const gone = [0, 1].map((c) => { const i = r.daily.findIndex((d, j) => j >= 100 && [d[0], d[1] + d[2]][c] === 0); return i < 0 ? "never" : "day " + (i + 1); });
    console.log(`${arm} ${s}: least small ${minS}, least large-mouthed ${minL}; day 400: ${end.join(", ")}; small first at zero ${gone[0]}, large-mouthed ${gone[1]}`);
  }
}

console.log("\n## D. How big are the weights nobody selected? (mean absolute weight on bodies, large-mouthed class, day 200)");
for (const arm of ["veer", "shadow"]) {
  const v = { small: [], large: [] };
  for (const s of seeds) {
    const list = run(arm, s).lists[200].filter((b) => b[0] > 0);
    if (list.length < 10) continue;
    v.small.push(mean(list.map((b) => Math.abs(b[5]))));
    v.large.push(mean(list.map((b) => Math.abs(b[6]))));
  }
  console.log(`${arm}: |smaller| median over tanks ${f(med(v.small))}, |larger| ${f(med(v.large))}`);
}

console.log("\n## E. How did the losers in the gardens die? died[mark][starved, eaten], summed over replicates and tanks; mark 1 = raised in veer");
for (const kind of ["hunters", "hunted", "drifted", "unhunted"]) {
  const d = [[0, 0], [0, 0], [0, 0]], t = [0, 0, 0], start = [0, 0, 0], end = [0, 0, 0];
  for (const r of rows.filter((r) => r.job === "garden" && r.kind === kind)) {
    r.died.forEach((x, i) => { d[i][0] += x[0]; d[i][1] += x[1]; });
    r.time.forEach((x, i) => (t[i] += x));
    r.track[0].forEach((x, i) => (start[i] += x));
    r.track[r.track.length - 1].forEach((x, i) => (end[i] += x));
  }
  const rate = (i, k) => f((d[i][k] / t[i]) * 960 * 100, 2);
  console.log(`${kind}: raised in veer ${start[1]} -> ${end[1]}, others ${start[2]} -> ${end[2]}; per 100 body-days: veer-raised starved ${rate(1, 0)}, eaten ${rate(1, 1)}; others starved ${rate(2, 0)}, eaten ${rate(2, 1)}`);
}

console.log("\n## F. Deafened copies, by tank: median ratio (eaten per small body; matter per large-mouthed body) for each kind");
for (const kind of ["larger", "smaller", "smaller and food"]) {
  const out = [];
  for (const s of seeds) {
    const v = [];
    for (const r of rows.filter((r) => r.job === "deaf" && r.kind === kind && r.seed === s)) {
      const p = rows.find((q) => q.job === "deaf" && q.kind === "none" && q.seed === s && q.salt === r.salt);
      const k = kind === "larger" ? 0 : 1, what = kind === "larger" ? "eaten" : "taken";
      if (r.time[k] > 0 && p.time[k] > 0 && p[what] > 0) v.push((r[what] * p.time[k]) / (p[what] * r.time[k]));
    }
    out.push(f(med(v), 2));
  }
  console.log(`${kind}: ${out.join(" ")}`);
}

console.log("\n## G. What hunters swallow, by matter, days 150 to 200 and 300 to 400, pooled (foods in the model's order)");
for (const arm of ARMS) {
  for (const w of [1, 2]) {
    const sum = [];
    for (const s of seeds) { const m = run(arm, s).matter[w]; for (const k of [1, 2]) m[k].forEach((x, i) => (sum[i] = (sum[i] ?? 0) + x)); }
    const all = sum.reduce((a, b) => a + b, 0);
    console.log(`${arm} window ${w}: ${sum.map((x) => f((100 * x) / all, 0) + "%").join(" ")}`);
  }
}
