// Checks posthoc.jsonl against numbers already held in panel.jsonl, then prints the readings.
import { readFileSync } from "node:fs";
const dir = "/Users/nicholas/develop/browser-life-emergent/docs/emergence/rounds/03/";
const load = (f) => readFileSync(dir + f, "utf8").trim().split("\n").map((l) => JSON.parse(l));
const panel = load("panel.jsonl"),
  post = load("posthoc.jsonl");
console.log("rows", post.length, "failed", post.filter((r) => r.failed || r.error).length, "kinds", ["long", "calm", "limeoff"].map((k) => post.filter((r) => r.job === k).length).join(","));
const gape = (seed) => panel.find((r) => r.job === "panel" && r.arm === "gape" && r.seed === seed);
const med = (v) => { const s = [...v].sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : NaN; };

// long
console.log("\n== long ==");
let bad = 0;
for (const r of post.filter((r) => r.job === "long").sort((a, b) => a.seed - b.seed)) {
  const p = gape(r.seed).daily[199];
  const c = r.series[0].types;
  if (p.join() !== c.join()) { bad++; console.log("MISMATCH day 200", r.seed, p, c); }
  console.log(r.seed, "extinct", r.extinct, "fewest", r.fewest.join("/"), r.series.map((s) => s.day + ":" + s.types.join(",") + " ga" + s.traits[2][0] + " sa" + s.traits[0][0] + " sf" + s.traits[0][2] + " gf" + s.traits[2][2]).join(" | "));
}
console.log("day-200 mismatches", bad);
const longs = post.filter((r) => r.job === "long");
for (const i of [0, 1, 2, 3, 4, 5, 6, 7, 8]) {
  const at = longs.map((r) => r.series[i]).filter(Boolean);
  if (!at.length) continue;
  console.log("day", at[0].day, "n", at.length, "median sippers", med(at.map((s) => s.types[0])), "marginal", med(at.map((s) => s.types[1])), "clear", med(at.map((s) => s.types[2])), "| gulper adult med", med(at.map((s) => s.traits[2][0]).filter((x) => x >= 0)), "range", Math.min(...at.map((s) => s.traits[2][0])), Math.max(...at.map((s) => s.traits[2][0])), "| sipper adult", med(at.map((s) => s.traits[0][0])), "sipper feeding", med(at.map((s) => s.traits[0][2])), "gulper feeding", med(at.map((s) => s.traits[2][2])), "gulper mouth", med(at.map((s) => s.traits[2][1])), "sipper mouth", med(at.map((s) => s.traits[0][1])));
}

// calm
console.log("\n== calm ==");
const calms = post.filter((r) => r.job === "calm").sort((a, b) => a.seed - b.seed);
let s0 = 0, top0 = 0;
for (const r of calms) { s0 += r["as it was"][0].sippers; top0 += r["as it was"][0].layers[6]; }
console.log("as it was day 0 pooled sippers", s0, "(expect 609) top", top0, "(expect 244)");
for (const kind of ["calm", "as it was"]) {
  for (let i = 0; i < 6; i++) {
    const at = calms.map((r) => r[kind][i]);
    const n = at.reduce((a, x) => a + x.sippers, 0), layers = [0, 0, 0, 0, 0, 0, 0];
    for (const x of at) x.layers.forEach((v, j) => (layers[j] += v));
    console.log(kind.padEnd(9), "day", String(at[0].day).padStart(2), "sippers", n, "layers", layers.join(","), "top share pooled", (layers[6] / n).toFixed(3), "per-tank top", at.map((x) => x.top.toFixed(2)).join(" "));
  }
}
let up = 0;
for (const r of calms) if (r.calm[5].top > r["as it was"][5].top) up++;
console.log("tanks where top share at day 20 is higher with gulpers gone:", up, "of", calms.length);
for (const d of [1, 2, 3, 4, 5]) console.log("day", calms[0].calm[d].day, "higher in", calms.filter((r) => r.calm[d].top > r["as it was"][d].top).length);

// limeoff
console.log("\n== limeoff ==");
const forkRow = (seed, focal, kind, salt) => panel.find((r) => r.job === "fork" && r.world === "lime" && r.seed === seed && r.focal === focal && r.kind === kind && r.salt === salt);
let agree = 0, total = 0, shamOk = 0, onPass = 0, offPass = 0, tanksOff = 0, tanksOn = 0;
for (const r of post.filter((r) => r.job === "limeoff").sort((a, b) => a.seed - b.seed)) {
  let okOff = 0, okOn = 0;
  const cells = [];
  for (const f of r.forks) {
    const rare = forkRow(r.seed, "bony", "in place", f.salt), sham = forkRow(r.seed, "bony", "sham", f.salt);
    const last = rare.track[rare.track.length - 1], sl = sham.track[sham.track.length - 1];
    const line = last[1][1], other = last[0][0] + last[1][0] + last[2][0];
    const panelOk = line >= 17 && line / rare.track[0][1][1] > sl[1][1] / sham.track[0][1][1] && other >= 10;
    // the on-run here must reproduce the panel fork's line
    total++;
    if (f.on.last.n === line && f.on.first.n === 8) agree++; else console.log("on-run line differs", r.seed, f.salt, f.on.last.n, line);
    if (f.sham.first === sham.track[0][1][1]) shamOk++; else console.log("sham first differs", r.seed, f.salt, f.sham.first, sham.track[0][1][1]);
    if (panelOk) { okOn++; onPass++; }
    if (f.recovers) { okOff++; offPass++; }
    cells.push("s" + f.salt + " on " + f.on.first.n + "→" + f.on.last.n + " q" + f.on.first.quota + "→" + f.on.last.quota + " fr" + f.on.first.frame + "→" + f.on.last.frame + " ad" + f.on.first.adult + "→" + f.on.last.adult + " | off " + f.off.first.n + "→" + f.off.last.n + " other " + f.off.other + " sham " + f.sham.first + "→" + f.sham.last + (f.recovers ? " REC" : " no"));
  }
  if (okOff >= 2) tanksOff++;
  if (okOn >= 2) tanksOn++;
  console.log(r.seed, cells.join("  ||  "));
}
console.log("on-run reproduces panel line:", agree, "of", total, "; sham first matches:", shamOk, "of", total);
console.log("mutation on (panel rule recomputed): replicates", onPass, "tanks", tanksOn, "of 12 (analysis said 12)");
console.log("mutation off: replicates", offPass, "tanks", tanksOff, "of 12");
