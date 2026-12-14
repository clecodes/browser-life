import { readFileSync } from "node:fs";
const dir = "/Users/nicholas/develop/browser-life-emergent/docs/emergence/rounds/03/";
const load = (f) => readFileSync(dir + f, "utf8").trim().split("\n").map((l) => JSON.parse(l));
const panel = load("panel.jsonl"), post = load("posthoc.jsonl"), p2 = load("posthoc2.jsonl");
const med = (v) => { const s = [...v].sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : NaN; };
console.log("rows", p2.length, "failed", p2.filter((r) => r.failed || r.error).length, ["still", "limecull"].map((k) => p2.filter((r) => r.job === k).length).join(","));
console.log("\n== still ==");
const stills = p2.filter((r) => r.job === "still").sort((a, b) => a.seed - b.seed);
for (const r of stills) {
  const p = panel.find((x) => x.job === "panel" && x.arm === "gape" && x.seed === r.seed).daily[199];
  for (const k of ["off", "on"]) {
    const f = r[k];
    if (f.daily[0].join() !== p.join()) console.log("MISMATCH day 200", r.seed, k);
    const sip = f.daily.map((c) => c[0]), gul = f.daily.map((c) => c[1] + c[2]);
    const zeroS = sip.findIndex((x) => x === 0), zeroG = gul.findIndex((x) => x === 0);
    const at = (d) => f.daily[d - 200] ? f.daily[d - 200].join(",") : "-";
    const tr = f.series.map((s) => s.day + ": s" + s.traits[0][0] + "/" + s.traits[0][1] + " g" + s.traits[2][0]).join(" ");
    console.log(r.seed, k.padEnd(3), "extinct", f.extinct < 0 ? "no" : "day " + Math.ceil(f.extinct / 960), "min sip", Math.min(...sip), "min gulp", Math.min(...gul), "first day sippers 0:", zeroS < 0 ? "-" : 200 + zeroS, "gulpers 0:", zeroG < 0 ? "-" : 200 + zeroG, "| 250:", at(250), "300:", at(300), "350:", at(350), "400:", at(400), "|", tr);
  }
}
for (const k of ["off", "on"]) {
  const ex = stills.filter((r) => r[k].extinct >= 0);
  console.log(k, "died out:", ex.length, "of", stills.length, ex.map((r) => r.seed + "@" + Math.ceil(r[k].extinct / 960)).join(" "), "| lost sippers at some day:", stills.filter((r) => r[k].daily.some((c) => c[0] === 0)).length, "| lost gulpers:", stills.filter((r) => r[k].daily.some((c) => c[1] + c[2] === 0)).map((r) => r.seed).join(","));
  for (const i of [0, 2, 4, 6, 8]) {
    const at = stills.map((r) => r[k].series[i]).filter(Boolean);
    console.log("  day", at[0]?.day, "n", at.length, "gulper adult", med(at.map((s) => s.traits[2][0]).filter((x) => x >= 0)), "sipper adult", med(at.map((s) => s.traits[0][0]).filter((x) => x >= 0)), "sipper mouth", med(at.map((s) => s.traits[0][1]).filter((x) => x >= 0)));
  }
}
// collapse sequences
for (const r of stills) for (const k of ["off", "on"]) {
  const f = r[k];
  if (f.extinct < 0 && !f.daily.some((c) => c[0] === 0 || c[1] + c[2] === 0)) continue;
  const z = f.daily.findIndex((c) => c[0] === 0 || c[1] + c[2] === 0);
  console.log("sequence", r.seed, k, "from day", 200 + Math.max(0, z - 12), f.daily.slice(Math.max(0, z - 12), z + 30).map((c) => c[0] + "/" + (c[1] + c[2])).join(" "));
}

console.log("\n== limecull ==");
let n = 0, pass = { sandOff: 0, cullOff: 0, cullOn: 0 }, tank = { sandOff: 0, cullOff: 0, cullOn: 0 };
for (const r of p2.filter((r) => r.job === "limecull").sort((a, b) => a.seed - b.seed)) {
  const lo = post.find((x) => x.job === "limeoff" && x.seed === r.seed);
  const t = { sandOff: 0, cullOff: 0, cullOn: 0 };
  const cells = [];
  for (const f of r.forks) {
    n++;
    const inPlaceSham = lo.forks.find((x) => x.salt === f.salt).sham;
    const shamIn = inPlaceSham.last / inPlaceSham.first;
    const shamCull = f.cullSham.track[0] ? f.cullSham.track[6] / f.cullSham.track[0] : NaN;
    const ok = (x, sham) => x.track[6] >= 17 && x.track[6] / 8 > sham && x.other >= 10;
    const res = { sandOff: ok(f.sandOff, shamIn), cullOff: ok(f.cullOff, shamCull), cullOn: ok(f.cullOn, shamCull) };
    for (const k in res) if (res[k]) { pass[k]++; t[k]++; }
    cells.push("s" + f.salt + " sandOff " + f.sandOff.track.join(">") + " o" + f.sandOff.other + (res.sandOff ? " R" : " -") + " | cullOff " + f.cullOff.track.join(">") + " o" + f.cullOff.other + (res.cullOff ? " R" : " -") + " | cullOn " + f.cullOn.track.join(">") + " o" + f.cullOn.other + " out" + f.cullOn.outside + (res.cullOn ? " R" : " -") + " | cullSham " + f.cullSham.track[0] + ">" + f.cullSham.track[6] + " freed " + JSON.stringify(f.cullOff.freed));
  }
  for (const k in t) if (t[k] >= 2) tank[k]++;
  console.log(r.seed + "\n  " + cells.join("\n  "));
}
console.log("replicates recovering of", n, JSON.stringify(pass), "tanks of 12", JSON.stringify(tank));
