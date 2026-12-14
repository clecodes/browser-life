// Spike check: who are the bodies of the end of a long tank descended from?
//   deno run --no-lock --allow-read docs/emergence/rounds/06/spike/lines.ts <seed> <arm> <founder mouth> <day> [<day> ...]
// At each day given, and against each earlier one: bodies by the band their
// grown gape falls in, generations, adult sizes, and which band the ancestors
// alive on the earlier day were in.
// deno-lint-ignore-file no-explicit-any
import { DAY } from "../../../../../apps/lab/src/tidepool/water.ts";
import { world, FOUNDER, feeding } from "../../../../../apps/lab/src/emergence/r06/model.ts";
const [seed, arm, mouth, ...rest] = Deno.args;
const days = rest.map(Number);
const parent = new Map<number, number>();
const tank = world(+seed, { arm: arm as any, founders: [{ genome: { ...FOUNDER, mouth: +mouth }, count: 160 }], probe: { birth: (p: any, c: any) => void parent.set(c.id, p.id) } });
const band = (m: any) => { const g = feeding(m); return g < 16 ? "closed" : g <= 32 ? "particle" : "body"; };
const q = (v: number[], f: number) => { v.sort((a, b) => a - b); return v[Math.min(v.length - 1, Math.floor(f * v.length))]; };
const snaps: { day: number; band: Map<number, string> }[] = [];
for (let day = 1; day <= days[days.length - 1]; day++) {
  for (let i = 0; i < DAY; i++) tank.step();
  if (!days.includes(day)) continue;
  const B = tank.bodies as any[];
  const now = new Map<number, string>(B.map((m) => [m.id, band(m)]));
  const out: any = { day, n: B.length };
  for (const k of ["closed", "particle", "body"]) {
    const L = B.filter((m) => band(m) === k);
    if (L.length) out[k] = { n: L.length, gen: [q(L.map((m) => m.gen), 0.1), q(L.map((m) => m.gen), 0.5), q(L.map((m) => m.gen), 0.9)], adult: [q(L.map((m) => m.adult), 0.1), q(L.map((m) => m.adult), 0.5), q(L.map((m) => m.adult), 0.9)], mouth: q(L.map((m) => m.mouth), 0.5), founders: new Set(L.map((m) => m.founder)).size };
  }
  // Each living body's ancestor (or itself) alive at each earlier snapshot, by that ancestor's band then.
  for (const s of snaps) {
    const from: Record<string, number> = {}, anc = new Set<number>();
    for (const m of B) {
      let id = m.id;
      while (!s.band.has(id) && parent.has(id)) id = parent.get(id)!;
      const k = s.band.get(id) ?? "unknown";
      from[k] = (from[k] ?? 0) + 1; anc.add(id);
    }
    out["from day " + s.day] = { ...from, ancestors: anc.size };
  }
  snaps.push({ day, band: now });
  console.log(JSON.stringify(out));
}
