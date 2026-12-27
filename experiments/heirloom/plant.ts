/**
 * Can selection see a good shell if we plant one? A hand-made crush-proof shell line among round founders.
 *
 *   deno run -A --no-lock experiments/heirloom/plant.ts [steps, default 150000] [settings as JSON]
 *
 * The planted shell is scalloped: tips and valleys in turn (pieces 592 and 432 where a round shell has 512). The first
 * line printed says how many of the heaviest stones it stands at the blow in use, by the kernel's own crush test, and
 * that it leaves its shell without tearing. It is given to about 5 of 100 founders (each founder with chance 1 in 20),
 * on seeds 5 and 6, eight different draws of founders each. Beside each run is the same run with the same founders
 * marked but left round, which is what chance alone does.
 *
 * The planted shell differs from a round one in more than its arches: it holds 2.4% less flesh and its longest piece
 * is 16% longer, so it needs more room. A gain or loss in share is for the whole shell, not the arches alone.
 *
 * Read out at ten times: the planted families' share of the tank, and how many of them still carry the shape
 * (unlike the planted outline by less than 10% of the mean piece). Does the share rise above the round twin's?
 */
import { exitTest, hash, HeirloomWorld, PIECES, regrow } from '../../apps/lab/src/heirloom/kernel.ts';
import { proof, shapeOf, unlike } from '../../apps/lab/src/heirloom/measure.ts';

const steps = Number(Deno.args[0] ?? 150_000);
const settings = JSON.parse(Deno.args[1] ?? '{}');
const scalloped = regrow(Array.from({ length: PIECES }, (_, i) => (i & 1 ? 432 : 592))), want = shapeOf(scalloped);
const blow: number = new HeirloomWorld({ ...settings, founders: 0 }).cfg.blow;
console.log(`The planted shell: stands ${(proof(scalloped, blow) * 100).toFixed(0)}% of the heaviest stones (a round founder ${(proof(regrow(new Array(PIECES).fill(1)), blow) * 100).toFixed(0)}%), tears ${exitTest(scalloped, 0).n + exitTest(scalloped, 16).n} pieces leaving its shell.`);

const POINTS = 10, REPS = 8;
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
for (const seed of [5, 6]) {
  const rows: { planted: number[]; twin: number[]; carry: number[] }[] = [];
  for (let rep = 0; rep < REPS; rep++) {
    const one = (plant: boolean) => {
      const w = new HeirloomWorld({ ...settings, seed });
      let n = 0;
      w.animals.forEach((a, i) => { if (hash(seed, 0, i, 100 + rep) % 20 === 0) { a.mark = 1; n++; if (plant) w.setShell(a, scalloped); } });
      const share: number[] = [], carry: number[] = [];
      for (let t = 1; t <= steps; t++) {
        w.stepOnce();
        if (t % Math.floor(steps / POINTS)) continue;
        if (w.census().residual !== 0) throw new Error('not conserved');
        const fam = w.animals.filter((a) => a.mark);
        share.push(w.animals.length ? fam.length / w.animals.length : 0);
        carry.push(fam.filter((a) => unlike(shapeOf(a.r), want) < 0.1).length);
      }
      return { n, share, carry };
    };
    const p = one(true), q = one(false);
    rows.push({ planted: p.share, twin: q.share, carry: p.carry });
    console.log(`seed ${seed} draw ${rep}: ${p.n} founders planted. Share of the tank, planted then round twin: ${p.share.map((s, i) => `${(s * 100).toFixed(0)}/${(q.share[i] * 100).toFixed(0)}`).join(' ')} %; still carrying the shape: ${p.carry.join(' ')}`);
  }
  const at = (k: 'planted' | 'twin', i: number) => mean(rows.map((r) => r[k][i]));
  console.log(`seed ${seed}, mean of ${REPS} draws, share planted/twin: ${Array.from({ length: POINTS }, (_, i) => `${(at('planted', i) * 100).toFixed(1)}/${(at('twin', i) * 100).toFixed(1)}`).join(' ')} %`);
  const last = POINTS - 1;
  console.log(`seed ${seed}: at the end the planted families hold more of the tank than their round twins in ${rows.filter((r) => r.planted[last] > r.twin[last]).length} of ${REPS} draws; planted lines gone in ${rows.filter((r) => r.planted[last] === 0).length}, twins gone in ${rows.filter((r) => r.twin[last] === 0).length}; animals still carrying the shape at the end: ${rows.map((r) => r.carry[last]).join(' ')}`);
}
