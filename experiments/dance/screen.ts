/**
 * A liveness screen over settings. Seeds 5 and 6 only, the eye only (no control). It does not judge the effect.
 *
 *   deno run -A --no-lock experiments/dance/screen.ts [steps, default 300000] [first setting] [how many]
 *
 * Each setting changes one thing from the defaults. A meadow is alive when, over the last third of the run:
 * - not extinct: the flights have not shrunk away (the mean figure is 6 squares wide or more) and dances are still learned;
 * - not noise: a new dance is nearer its teacher's than an unrelated flyer's;
 * - not frozen: the dances at the end are not the dances of a third of a run earlier. Each end dance's distance to the
 *   nearest earlier dance is more, on average, than one hand-over's error.
 * - still turning over at the end: between the last look and the one a tenth of a run before it, the same distance is
 *   more than half a hand-over's error.
 * A setting is alive when both seeds are. A comparison that cannot be made (nobody to compare) counts as not alive.
 * "Not noise" asks that copying works at all, which is a condition for anything to be inherited; it does not ask
 * whether the eye does anything, and the control is never run here.
 *
 * The rule for picking one, written before the screen ran: the defaults if they are alive; otherwise the alive setting
 * listed first. The list is in order of how little it departs from the council's text.
 */
import { DANCE, type DanceConfig, DanceWorld } from '../../apps/lab/src/dance/kernel.ts';
import { apart, type Figure, Figures, lookAt, strangerTo } from '../../apps/lab/src/dance/measure.ts';

const steps = Number(Deno.args[0] ?? 300_000);
const settings: Partial<DanceConfig>[] = [
  {}, { follow: 48 }, { follow: 144 }, { hide: 4 }, { hide: 0 }, { watch: 96 }, { eyeLag: 1 }, { eyeLag: 3 },
  { drag: 16 }, { drag: 4 }, { push: 28 }, { spring: 128 }, { turnover: 8 }, { view: 40 }, { view: 90 }, { grid: 8 },
];
const from = Number(Deno.args[1] ?? 0), count = Number(Deno.args[2] ?? settings.length);
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN);
/** How far, on average, each dance now is from the nearest dance then. */
const moved = (now: Figure[], then: Figure[]) => (then.length ? mean(now.map((f) => Math.min(...then.map((g) => (f === g ? 0 : apart(f, g)))))) : NaN);

console.log(`liveness screen: ${settings.length} settings in the list, seeds 5 and 6, ${steps} steps each`);
let alive = 0, tried = 0;
for (const over of settings.slice(from, from + count)) {
  tried++;
  const lines: string[] = [];
  let both = true;
  for (const seed of [5, 6]) {
    const w = new DanceWorld({ ...over, seed });
    const figs = new Figures(w.cfg);
    let copy: number[] = [], other: number[] = [];
    w.onLearned = (p, t) => {
      const pupil = w.flyers[p]!, teacher = w.flyers[t]!;
      if (w.step < (steps * 2) / 3 || pupil.mode !== DANCE || pupil.teacherId !== teacher.id || teacher.mode !== DANCE) return;
      const o = strangerTo(w, p, t);
      if (o < 0) return;
      const f = figs.of(pupil.dance);
      copy.push(apart(f, figs.of(teacher.dance)));
      other.push(apart(f, figs.of(w.flyers[o]!.dance)));
    };
    const marks = [Math.round((steps * 2) / 3), Math.round(steps * 0.9), steps];
    const seen: Figure[][] = [];
    let learnedAtThird = 0, width = 0, fromCircle = 0;
    for (const mark of marks) {
      while (w.step < mark) {
        w.stepOnce();
        if (w.step % 1000 === 0 && w.census().residual !== 0) throw new Error('glow lost');
      }
      const { look, figures } = lookAt(w, figs, null);
      seen.push(figures);
      if (mark === marks[0]) learnedAtThird = w.learned;
      width = look.width; fromCircle = look.fromCircle;
    }
    const c = mean(copy), o = mean(other), third = moved(seen[2]!, seen[0]!), tenth = moved(seen[2]!, seen[1]!);
    const ok = width >= 6 && w.learned > learnedAtThird && c < o && third > c && tenth > c / 2;
    both &&= ok;
    lines.push(`seed ${seed}: width ${width.toFixed(1)}, from circle ${fromCircle.toFixed(1)}, copy ${c.toFixed(2)} against ${o.toFixed(2)} for a stranger, moved ${third.toFixed(2)} in a third and ${tenth.toFixed(2)} in a tenth of the run${ok ? '' : '  (not alive)'}`);
  }
  if (both) alive++;
  console.log(`${both ? 'ALIVE' : 'no   '} ${JSON.stringify(over)}\n      ${lines.join('\n      ')}`);
}
console.log(`${tried} settings tried, ${alive} alive`);
