/**
 * Can attention see a striking dance if we plant one? Three flyers of 64 (about 5%) are given one hand-made dance in a
 * meadow of plain circles, and the meadow runs for 60,000 steps (about 15 lifetimes), with the eye and with the control.
 *
 *   deno run -A --no-lock experiments/dance/plant.ts [steps] [settings as JSON]
 *
 * Seeds 5 and 6 only, two planted dances (a dash and a figure of eight), three placements each: twelve meadows an arm.
 *
 * What is counted:
 * - at once: every time a newcomer chose a teacher in the first 8,000 steps and one of the three planted flyers (the
 *   very ones, still on their perches) was among those it saw moving: how often it chose a planted one, beside how
 *   often it would by chance (one over the number it saw moving, summed). This is the eye itself.
 * - spread: at the end, the share of settled dances whose teaching line goes back to a planted flyer (the planted
 *   flyers themselves are not counted). With no preference this stays near 5% on average: each meadow drifts to 0 or
 *   to all, and to all about one time in twenty.
 * - kept: how far those descendants' dances are from the planted figure, and from the plain circle. Spread without
 *   likeness would mean the line won but the dance did not.
 */
import { DANCE, DanceWorld, founderDance } from '../../apps/lab/src/dance/kernel.ts';
import { apart, figureOf } from '../../apps/lab/src/dance/measure.ts';
import { dash, eight } from './_panel.ts';

const steps = Number(Deno.args[0] ?? 60_000);
const over = JSON.parse(Deno.args[1] ?? '{}');
const placements = [[9, 30, 51], [3, 28, 53], [18, 39, 60]];
const plants = [{ name: 'dash', dance: dash }, { name: 'eight', dance: eight }];
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN);

console.log(`planted at 3 of 64, ${steps} steps, settings ${JSON.stringify(over)}`);
for (const control of [false, true]) {
  console.log(`\n${control ? 'control (any flyer seen moving)' : 'the eye (strongest pull)'}`);
  let took = 0, all = 0, sawAll = 0, choseAll = 0, chanceAll = 0;
  for (const plant of plants) {
    for (const seed of [5, 6]) {
      for (const where of placements) {
        const w = new DanceWorld({ ...over, seed, control });
        const c = w.cfg;
        for (const p of where) w.flyers[p]!.dance = [...plant.dance];
        const planted = new Set(where);
        const plantIds = new Set(where.map((p) => w.flyers[p]!.id));
        let saw = 0, chose = 0, chance = 0;
        w.onChose = (_p, t, seenMoving) => {
          if (w.step > 8000 || !seenMoving.some((q) => plantIds.has(w.flyers[q]!.id))) return;
          saw++;
          chance += seenMoving.filter((q) => plantIds.has(w.flyers[q]!.id)).length / seenMoving.length;
          if (plantIds.has(w.flyers[t]!.id)) chose++;
        };
        while (w.step < steps) {
          w.stepOnce();
          if (w.step % 1000 === 0 && w.census().residual !== 0) throw new Error('glow lost');
        }
        const settled = w.flyers.filter((f) => f.mode === DANCE && !plantIds.has(f.id));
        const kin = settled.filter((f) => planted.has(f.root));
        const target = figureOf(c, plant.dance), circle = figureOf(c, founderDance(c.beats));
        const toPlant = mean(kin.map((f) => apart(figureOf(c, f.dance), target))), toCircle = mean(kin.map((f) => apart(figureOf(c, f.dance), circle)));
        console.log(`  ${plant.name.padEnd(5)} seed ${seed} at ${where.join(',').padEnd(8)}: at once ${chose} of ${saw} (chance ${chance.toFixed(1)}); spread ${kin.length} of ${settled.length}` + (kin.length ? `; their dances are ${toPlant.toFixed(1)} from the plant, ${toCircle.toFixed(1)} from the circle` : ''));
        all++; sawAll += saw; choseAll += chose; chanceAll += chance;
        if (kin.length * 2 > settled.length) took++;
      }
    }
  }
  console.log(`  in all: chosen at once ${choseAll} of ${sawAll} (chance ${chanceAll.toFixed(0)}); the planted line holds more than half the meadow in ${took} of ${all}`);
}
