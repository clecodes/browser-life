// The 3D fern look: does a body's form follow its plan or its food? Each plan is planted alone, twice: one spore in rich
// food and one in thin food, no copy errors and no wear, so nothing but the plan and the place can differ.
//
//   deno run -A --no-lock experiments/softroam/fern3d-move.ts --from runs/fern3d/c-s1-m1 --seed 1 --out runs/fern3d/move-s1.jsonl [--picks 6 --rich 12 --thin 6 --cells 36 --steps 7000]
//
// --from takes plans from the last look of an evolved world: of its bodies of 12 cells or more, one for each different
// plan, the --picks with the least hash of (seed, cid) (fixed before the first run). Without --from: the frond as written, and the same
// frond with its leaflets cut to two cells or let grow for ever.
// Measured when the spore's own body first has --cells cells (looked at every 100 steps), so both are the same size.
import { planEntry, roamHash } from "@bl/softroam3d-ref";
import { FERN3D_PLANS, Fern3dWorld } from "../../apps/lab/src/softroam3d/fern3d.ts";
import { bodiesOf, type Fern3dBody } from "./fern3d.ts";

declare const Deno: { args: string[]; readTextFileSync(p: string): string; writeTextFileSync(p: string, t: string): void };
const o: Record<string, string> = { seed: "1", picks: "6", rich: "12", thin: "6", every: "10", cells: "36", steps: "7000" };
for (let i = 0; i < Deno.args.length; i += 2) o[Deno.args[i].slice(2)] = Deno.args[i + 1];
const seed = +o.seed, plans: { name: string; plan: number[] }[] = [];
const hex = (p: readonly number[]): string => p.map((e) => e.toString(16).padStart(4, "0")).join("");
if (o.from) {
  const all = Deno.readTextFileSync(`${o.from}/bodies.jsonl`).trim().split("\n").map((l) => JSON.parse(l) as Fern3dBody), last = Math.max(...all.map((b) => b.step)), seen = new Set<string>();
  const order = (b: Fern3dBody): number => roamHash(seed, 0, b.id, 77);
  for (const b of all.filter((v) => v.step === last && v.n >= 12).sort((a, c) => order(a) - order(c))) {
    if (seen.has(b.plan) || plans.length >= +o.picks) continue;
    seen.add(b.plan);
    plans.push({ name: `${b.plan === hex(FERN3D_PLANS.frond) ? "founder" : "mutant"}-${b.id}`, plan: b.plan.match(/.{4}/g)!.map((e) => parseInt(e, 16)) });
  }
} else {
  const f = FERN3D_PLANS.frond, short = [...f], long = [...f];
  short[6] = planEntry(4, 0, 6); long[7] = planEntry(0, 7, 15);
  plans.push({ name: "leaflets-2", plan: short }, { name: "leaflets-4", plan: [...f] }, { name: "leaflets-endless", plan: long });
}
const rows: string[] = [];
for (const p of plans) {
  const w = new Fern3dWorld({ seed, plan: p.plan, rich: +o.rich, thin: +o.thin, every: +o.every, mutate: false });
  const got: (Fern3dBody | null)[] = [null, null];
  while (w.step < +o.steps && got.includes(null)) {
    w.advance(100);
    const b = bodiesOf(w);
    for (const k of [0, 1]) {
      // Founders are cid 1 (left, rich) and 2 (right, thin); without wear neither dies of age.
      const mine = b.find((v) => v.id === k + 1);
      if (!got[k] && mine && mine.n >= +o.cells) got[k] = mine;
    }
  }
  if (w.residual() !== 0) throw new Error("residual");
  const last = bodiesOf(w), say = (k: number): string => { const b = got[k] ?? last.find((v) => v.id === k + 1); return b ? `${got[k] ? "" : "(small) "}${b.n} cells at ${b.step}: ${b.length} x ${b.width}, bare ${b.bare}` : "gone"; };
  rows.push(JSON.stringify({ seed, name: p.name, plan: hex(p.plan), rich: got[0], thin: got[1], end: w.step }));
  console.log(`s${seed} ${p.name}: RICH ${say(0)} | THIN ${say(1)}`);
}
Deno.writeTextFileSync(o.out, rows.join("\n") + "\n");
