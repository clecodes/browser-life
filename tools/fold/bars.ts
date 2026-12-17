// Fold world: evaluate the S3 bars (docs/fold-2026-12-15/BARS.md, as amended) from census.jsonl files.
//   deno run -A --no-lock tools/fold/bars.ts --stage s3 --dir runs/fold/s3/gate --seeds 1,2,3 [--json out.json]
// "Sustained" = true at every census row in the last 30% of the run (never a median). Body = the largest wall loop.
import { parseArgs } from "jsr:@std/cli@1/parse-args";
const a = parseArgs(Deno.args, { string: ["stage", "dir", "seeds", "json"], default: { stage: "s3" } });
const seeds = a.seeds!.split(",").map(Number), ARMS = ["grain-led", "grain-lean", "balanced", "wall-lean", "wall-led"];
type Row = { step: number; residual: number; totals: Record<string, number>; events: Record<string, number>; bodies: Record<string, number | null>[] };
function tail(arm: string, seed: number) {
  let rows: Row[];
  try { rows = Deno.readTextFileSync(`${a.dir}/${arm}-s${seed}/census.jsonl`).trim().split("\n").map((l) => JSON.parse(l)); } catch { return null; }
  if (rows[0].step !== 0 || rows[rows.length - 1].step !== 40000 || rows.length !== 81) { console.error(`INCOMPLETE ${arm} s${seed}: ${rows.length} rows ${rows[0].step}..${rows[rows.length - 1].step}; nothing scored`); Deno.exit(3); }
  const last = rows[rows.length - 1].step, t = rows.filter((r) => r.step >= 0.7 * last);
  const body = (r: Row) => r.bodies.length ? r.bodies.reduce((p, q) => (q.beads as number) > (p.beads as number) ? q : p) : null;
  const b = t.map(body), all = <T>(f: (x: Record<string, number | null>) => T) => b.map((x) => x ? f(x) : null);
  const min = (v: (number | null)[]) => v.some((x) => x == null) ? null : Math.min(...(v as number[])), max = (v: (number | null)[]) => v.some((x) => x == null) ? null : Math.max(...(v as number[]));
  const med = (v: (number | null)[]) => { const s = v.filter((x): x is number => x != null).sort((p, q) => p - q); return s.length ? s[s.length >> 1] : null; };
  const lobe = all((x) => (x.D as number) / (2 * (1 + (x.Eraw as number)))); // 2·Area / Perimeter
  return {
    rows: t.length, residualMax: Math.max(...rows.map((r) => Math.abs(r.residual))), loops: max(t.map((r) => r.bodies.length)), birthsRefused: rows[rows.length - 1].events.birthsRefused,
    Emin: min(all((x) => x.Eraw)), Emax: max(all((x) => x.Eraw)), Eend: b[b.length - 1]?.Eraw ?? null,
    excMin: min(all((x) => (x.fingers ?? 0) + (x.infolds ?? 0))), fingers: med(all((x) => x.fingers)), infolds: med(all((x) => x.infolds)),
    SnormMin: min(all((x) => x.Snorm)), layerMinAbs: min(all((x) => x.layer == null ? null : Math.abs(x.layer))), bDomMin: min(all((x) => x.bDom)), bDomD: med(all((x) => x.bDomD)),
    hairsMin: min(all((x) => x.hairs)), hairSpreadMin: min(all((x) => x.hairSpread)), hairSpreadMed: med(all((x) => x.hairSpread)), struts: med(all((x) => x.struts)), lumensMax: max(all((x) => x.lumens)),
    bDomMax: max(all((x) => x.bDom)), hairsMax: max(all((x) => x.hairs)), strutsMax: max(all((x) => x.struts)),
    // "More than one length", all three clauses on the same row, at every tail row (Sol review 2, finding 7).
    lengthsEveryRow: b.every((x, i) => { if (!x || lobe[i] == null || x.bDomD == null || x.D == null) return false; const w = lobe[i] as number, r = w / (x.bDomD as number); return w >= 8 && (x.D as number) / w >= 2.5 && (r >= 1.5 || r <= 1 / 1.5); }),
    lengthsRows: b.filter((x, i) => { if (!x || lobe[i] == null || x.bDomD == null || x.D == null) return false; const w = lobe[i] as number, r = w / (x.bDomD as number); return w >= 8 && (x.D as number) / w >= 2.5 && (r >= 1.5 || r <= 1 / 1.5); }).length,
    D: med(all((x) => x.D)), lobe: med(lobe), lobeMin: min(lobe), particles: rows[rows.length - 1].totals.W + rows[rows.length - 1].totals.A + rows[rows.length - 1].totals.B + rows[rows.length - 1].totals.P,
  };
}
const SIG = 1.6, L0 = 2, out: Record<string, unknown> = { seeds, perSeed: {} as Record<string, unknown>, bars: {} as Record<string, unknown> };
const T: Record<number, Record<string, NonNullable<ReturnType<typeof tail>>>> = {};
for (const s of seeds) { T[s] = {}; for (const arm of [...ARMS, "ctl-same", "ctl-nohair"]) { const t = tail(arm, s); if (t) T[s][arm] = t; } }
if (new Set(seeds).size !== seeds.length) { console.error("duplicate seeds; nothing scored"); Deno.exit(3); }
for (const s of seeds) for (const arm of [...ARMS, "ctl-same", "ctl-nohair"]) if (!T[s][arm]) { console.error(`missing ${arm} s${s}; nothing scored`); Deno.exit(3); }
out.perSeed = T;
const every = (f: (s: number) => boolean) => seeds.map(f);
const ok = (v: boolean[]) => v.every(Boolean);
const g = (s: number, arm: string) => T[s][arm];
const bars = {
  ledger: every((s) => Object.values(T[s]).every((t) => t.residualMax === 0)),
  oneBody: every((s) => ARMS.every((x) => g(s, x)?.loops === 1)),
  foldsWallLed: every((s) => (g(s, "wall-led").Emin ?? 0) >= 0.35 && (g(s, "wall-led").excMin ?? 0) >= 5),
  grainLedRound: every((s) => (g(s, "grain-led").Emax ?? 9) < 0.15),
  orderedByRatio: every((s) => (g(s, "wall-led").Eend ?? 0) > (g(s, "balanced").Eend ?? 0) && (g(s, "balanced").Eend ?? 0) > (g(s, "grain-led").Eend ?? 9)),
  sortingArms: every((s) => ARMS.filter((x) => (g(s, x).SnormMin ?? 0) >= 0.4).length >= 3),
  layeringArms: every((s) => ARMS.filter((x) => (g(s, x).layerMinAbs ?? 0) >= SIG).length >= 3),
  chambers: every((s) => ARMS.some((x) => (g(s, x).bDomMin ?? 0) >= 2)),
  // controls are read on their maxima over the tail: a control must fail at every row, not at one (review 2, finding 6)
  chambersControlFails: every((s) => g(s, "ctl-same") ? (g(s, "ctl-same").bDomMax ?? 9) < 2 : false),
  differentiationSameArms: every((s) => ARMS.filter((x) => (g(s, x).SnormMin ?? 0) >= 0.4 && (g(s, x).layerMinAbs ?? 0) >= SIG).length >= 3),
  hairs: every((s) => ARMS.some((x) => (g(s, x).hairsMin ?? 0) >= 5)),
  hairSpread: every((s) => ARMS.some((x) => (g(s, x).hairsMin ?? 0) >= 5 && (g(s, x).hairSpreadMin ?? 0) >= 3)),
  hairsControlZero: every((s) => g(s, "ctl-nohair") ? (g(s, "ctl-nohair").hairsMax ?? 1) === 0 && (g(s, "ctl-nohair").strutsMax ?? 1) === 0 : false),
  // more than one length, in any one arm: lobe width >= 4 l0, body size over lobe width >= 2.5, B-domain diameter differs from lobe width by >= 1.5x
  lengths: every((s) => ARMS.some((x) => g(s, x).lengthsEveryRow)),
};
out.bars = Object.fromEntries(Object.entries(bars).map(([k, v]) => [k, { perSeed: v, pass: ok(v) }]));
for (const s of seeds) { console.log(`seed ${s}`); for (const [arm, t] of Object.entries(T[s])) console.log("  " + arm.padEnd(11), `E ${t.Emin}..${t.Emax} exc>=${t.excMin} f/i ${t.fingers}/${t.infolds} Snorm>=${t.SnormMin} |layer|>=${t.layerMinAbs} bDom>=${t.bDomMin} d ${t.bDomD} hairs>=${t.hairsMin} spread>=${t.hairSpreadMin} (med ${t.hairSpreadMed}) struts ${t.struts} lumens<=${t.lumensMax} D ${t.D} lobe ${t.lobe?.toFixed(1)} lengthRows ${t.lengthsRows}/${t.rows} n ${t.particles} resid ${t.residualMax} refused ${t.birthsRefused}`); }
for (const [k, v] of Object.entries(out.bars as Record<string, { perSeed: boolean[]; pass: boolean }>)) console.log(k.padEnd(22), v.pass ? "PASS" : "FAIL", JSON.stringify(v.perSeed));
if (a.json) Deno.writeTextFileSync(a.json, JSON.stringify(out, null, 1));
