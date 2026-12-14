import { readFileSync } from "node:fs";
const rows = readFileSync("docs/emergence/rounds/03/panel.jsonl", "utf8").trim().split("\n").map(JSON.parse);
const med = (v) => { const s = [...v].sort((a, b) => a - b); return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2; };
const rng = (v) => Math.min(...v) + "–" + Math.max(...v);
for (const arm of ["gape", "no-slip", "no-prey", "slip-3", "clone"]) {
  const P = rows.filter((r) => r.job === "panel" && r.arm === arm);
  // height at day 200, count weighted
  const h = [0, 0, 0], n = [0, 0, 0];
  for (const r of P) { const s = r.series.find((s) => s.day === 200); s.types.forEach((c, k) => { h[k] += c * s.height[k]; n[k] += c; }); }
  // intake share by matter
  const sw = [0, 0, 0], pa = [0, 0, 0], swAll = [0, 0, 0], paAll = [0, 0, 0];
  for (const r of P) for (let k = 0; k < 3; k++) { sw[k] += r.swallowed.window[k].reduce((a, b) => a + b, 0); pa[k] += r.particles.window[k]; }
  console.log(arm, "n", P.length, "height", h.map((x, k) => n[k] ? (x / n[k]).toFixed(3) : "-").join(" "), "counts", n.join(","), "| body share of intake", sw.map((x, k) => x + pa[k] ? (100 * x / (x + pa[k])).toFixed(1) + "%" : "-").join(" "), "| swallowed oil", sw.join(","), "particles", pa.join(","));
  console.log("  first gulper day", rng(P.map((r) => r.first.gulper < 0 ? -1 : Math.ceil(r.first.gulper / 960))), "first clear", rng(P.map((r) => r.first.clear < 0 ? -1 : Math.ceil(r.first.clear / 960))), "first swallow tick", rng(P.map((r) => r.first.swallow)), "generation", rng(P.map((r) => r.generation)), "med", med(P.map((r) => r.generation)), "births", med(P.map((r) => r.totalBirths)), "widest", rng(P.map((r) => r.widest)));
  const d200 = P.map((r) => r.daily[199]);
  console.log("  day200 sip", rng(d200.map((c) => c[0])), "marg", rng(d200.map((c) => c[1])), "clear", rng(d200.map((c) => c[2])), "bodies", rng(d200.map((c) => c[0] + c[1] + c[2])));
  // plants, motes at day 200
  const s200 = P.map((r) => r.series.find((s) => s.day === 200));
  console.log("  plants", med(s200.map((s) => s.plants)), rng(s200.map((s) => s.plants)), "motes", med(s200.map((s) => s.motes)), "oil in bodies", med(s200.map((s) => s.oil)), "pace", med(s200.map((s) => s.pace)));
  // histogram of feeding gape at day 200 by (adult,mouth)
  if (arm === "gape" || arm === "no-slip") {
    const hist = {}; const am = { s: {}, g: {} };
    for (const r of P) for (const [k, c] of Object.entries(r.lists["200"])) {
      const [adult, mouth] = k.split(",").map(Number);
      hist[k] = (hist[k] || 0) + c;
    }
    console.log("  genomes at day 200 (adult,mouth:count) top:", Object.entries(hist).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, c]) => k + ":" + c).join("  "));
  }
  // minima over window
  const win = P.map((r) => r.daily.slice(149, 200));
  console.log("  window min sip", rng(win.map((w) => Math.min(...w.map((c) => c[0])))), "min gulpers", rng(win.map((w) => Math.min(...w.map((c) => c[1] + c[2])))));
  // deaths window by type [starved, eaten]
  const dz = [[0, 0], [0, 0], [0, 0]];
  for (const r of P) r.deaths.window.forEach((d, k) => { dz[k][0] += d[0]; dz[k][1] += d[1]; });
  console.log("  deaths window [starved,eaten] by type", JSON.stringify(dz));
}
// gulper adult medians trajectory in gape
const G = rows.filter((r) => r.job === "panel" && r.arm === "gape");
for (const d of ["150", "175", "200"]) console.log("gape day", d, "clear adult median per tank", G.map((r) => r.medians[d][2]).join(","), "sipper", G.map((r) => r.medians[d][0]).join(","));
// series over time: day of census medians
for (const day of [10, 20, 30, 50, 70, 100, 130, 150, 170, 200]) console.log("gape day", day, "median types", [0, 1, 2].map((k) => med(G.map((r) => r.series.find((s) => s.day === day).types[k]))).join(","), "bodies", med(G.map((r) => r.series.find((s) => s.day === day).bodies)));
