// Spike: do founders live where bodies catch light and there is no supplied food?
//   deno run --no-lock --allow-read docs/emergence/rounds/06/spike/spike.ts <seed> <arm> <yield> <founder mouth> <days> [every]
// The logs beside it were made by this script as it stood at each step (see PLAN.md, 'Settings tried').
// deno-lint-ignore-file no-explicit-any
import { DAY, H } from "../../../../../apps/lab/src/tidepool/water.ts";
import { world, FOUNDER, FOODS, feeding } from "../../../../../apps/lab/src/emergence/r06/model.ts";
const [seed, arm, y, mouth, days, every] = [+Deno.args[0], Deno.args[1], +Deno.args[2], +Deno.args[3], +Deno.args[4], +(Deno.args[5] ?? 10)];
const tank = world(seed, { arm: arm as any, yield: y, founders: [{ genome: { ...FOUNDER, mouth }, count: 160 }] });
const t0 = performance.now();
const q = (v: number[], f: number) => v.length ? v[Math.min(v.length - 1, Math.floor(f * v.length))] : NaN;
for (let day = 1; day <= days; day++) {
  const g0 = tank.growth, b0 = tank.burns;
  for (let i = 0; i < DAY; i++) tank.step();
  tank.check();
  if (day % every === 0 || tank.bodies.length === 0) {
    const B = tank.bodies;
    const ash = tank.motes.filter((p: any) => p.kind === "ash").map((p: any) => p.y).sort((a: number, b: number) => a - b);
    const ys = B.map((m: any) => m.y).sort((a: number, b: number) => a - b);
    const leafs = new Array(13).fill(0); for (const m of B) leafs[(m as any).mouth]++;
    const ate = [0, 0, 0, 0]; for (const m of B) (m as any).ate.forEach((v: number, i: number) => ate[i] += v);
    const tot = ate.reduce((a, b) => a + b, 0) || 1;
    // Bodies by what most of their recent oil came from (loose = bloom + scrap).
    const cls: Record<string, { n: number; mouth: number[]; adult: number[]; gape: number[] }> = {};
    for (const m of B as any[]) {
      const [bl, sc, li, fl] = m.ate; const lo = bl + sc; const s = lo + li + fl;
      const k = s === 0 ? "none" : li * 2 > s ? "light" : fl * 2 > s ? "flesh" : lo * 2 > s ? "loose" : "mixed";
      const c = (cls[k] ??= { n: 0, mouth: [], adult: [], gape: [] }); c.n++; c.mouth.push(m.mouth); c.adult.push(m.adult); c.gape.push(feeding(m));
    }
    // The same by each body's own intake since birth, and bodies by the band
    // their adult gape falls in: under 16 swallows nothing, 16 to 32 takes
    // unit particles, over 32 takes bodies only. (Added for the long tanks.)
    const own: Record<string, number> = {}, bands = { closed: 0, particle: 0, body: 0 }, flesh = { closed: 0, particle: 0, body: 0 }, all = { closed: 0, particle: 0, body: 0 };
    for (const m of B as any[]) {
      const [bl, sc, li, fl] = m.life; const lo = bl + sc; const s = lo + li + fl;
      const k = s === 0 ? "none" : li * 2 > s ? "light" : fl * 2 > s ? "flesh" : lo * 2 > s ? "loose" : "mixed";
      own[k] = (own[k] ?? 0) + 1;
      const g = feeding(m), band = g < 16 ? "closed" : g <= 32 ? "particle" : "body";
      bands[band]++; flesh[band] += fl; all[band] += s;
    }
    const share = Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v ? Math.round(100 * (flesh as any)[k] / v) : null]));
    const med = (v: number[]) => { v.sort((x, y) => x - y); return v[v.length >> 1]; };
    const classes = Object.fromEntries(Object.entries(cls).map(([k, c]) => [k, `${c.n} m${med(c.mouth)} a${med(c.adult)} g${med(c.gape)}`]));
    const ad = B.map((m: any) => m.adult).sort((a: number, b: number) => a - b);
    console.log(JSON.stringify({ day, n: B.length, oil: B.reduce((a: number, m: any) => a + m.oil, 0), made: tank.growth - g0, burnt: tank.burns - b0, ash: ash.length, scrap: tank.motes.length - ash.length, ashH: [q(ash, 0.1), q(ash, 0.5), q(ash, 0.9)].map((v) => +(v / H).toFixed(2)), bodyH: [q(ys, 0.1), q(ys, 0.5), q(ys, 0.9)].map((v) => +(v / H).toFixed(2)), mouth: leafs.slice(1).join(" "), ate: FOODS.map((f, i) => f + " " + Math.round(100 * ate[i] / tot)).join(", "), classes, own, bands, fleshShare: share, adult: [q(ad, 0.1), q(ad, 0.5), q(ad, 0.9)], up: +(B.reduce((a: number, m: any) => a + m.up, 0) / (B.length || 1)).toFixed(1), gen: q(B.map((m: any) => m.gen).sort((a: number, b: number) => a - b), 0.5), sec: +((performance.now() - t0) / 1000).toFixed(0) }));
    if (!B.length) break;
  }
}
