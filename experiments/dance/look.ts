/**
 * One meadow from 64 plain circles, looked at about fifty times.
 *
 *   deno run -A --no-lock experiments/dance/look.ts <seed> <steps> [--control] [settings as JSON] [--out file.json] [--looks 50]
 *
 * Writes runs/ideas-2026-12-24/dance/seed-<n>.json (control-seed-<n>.json with --control): the settings, the looks, the
 * final digest, and six snapshots (near the start, then every fifth of the run, the last at the very end).
 *
 * The looks are in apps/lab/src/dance/measure.ts. Two more are gathered here. As dances are learned: how far each new
 * dance is from its teacher's and from a stranger's (in squares), counted only as a pair and only when the teacher has a
 * settled dance. As teachers are chosen: the share of a stretch's choices that went to its single most chosen teacher.
 * Nothing in the world reads any of them.
 */
import { DANCE, DanceWorld } from '../../apps/lab/src/dance/kernel.ts';
import { apart, type Figure, Figures, type Look, lookAt, SAME_STYLE, strangerTo } from '../../apps/lab/src/dance/measure.ts';

const args = [...Deno.args];
const take = (flag: string): string | undefined => { const k = args.indexOf(flag); return k < 0 ? undefined : args.splice(k, 2)[1]; };
const out = take('--out');
const LOOKS = Number(take('--looks') ?? 50);
const control = args.includes('--control');
const rest = args.filter((a) => a !== '--control');
const seed = Number(rest[0]), steps = Number(rest[1]);
if (!Number.isInteger(seed) || !Number.isInteger(steps) || steps < 1000) throw new Error('look.ts <seed> <steps> [--control] [settings as JSON]');
const w = new DanceWorld({ ...JSON.parse(rest[2] ?? '{}'), seed, control });
const figs = new Figures(w.cfg);

const every = Math.max(w.cfg.beatSteps, Math.round(steps / LOOKS / w.cfg.beatSteps) * w.cfg.beatSteps);
const early = Math.min(4000, every);
const snapAt = new Set([early, ...[1, 2, 3, 4].map((k) => Math.round((steps * k) / 5 / every) * every), steps]);

let copy: number[] = [], other: number[] = [];
let taught = new Map<number, number>();
w.onChose = (_p, t) => { const id = w.flyers[t]!.id; taught.set(id, (taught.get(id) ?? 0) + 1); };
w.onLearned = (p, t) => {
  const pupil = w.flyers[p]!, teacher = w.flyers[t]!;
  // Called after the step, so the perches may have changed hands: compare only if both are who they were.
  if (pupil.mode !== DANCE || pupil.teacherId !== teacher.id || teacher.mode !== DANCE) return;
  const o = strangerTo(w, p, t);
  if (o < 0) return;
  const f = figs.of(pupil.dance);
  copy.push(apart(f, figs.of(teacher.dance)));
  other.push(apart(f, figs.of(w.flyers[o]!.dance)));
};
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
const round = (v: number | null) => (v === null ? null : Math.round(v * 1000) / 1000);

type Row = Look & { learned: number; restarts: number; copy: number | null; other: number | null; pairs: number; topTeacher: number | null; choices: number };
const series: Row[] = [];
const snapshots: unknown[] = [];
let before: Figure[] | null = null;
const t0 = performance.now();
console.log(`seed ${seed}${control ? ' control' : ''}, ${steps} steps, a look every ${every}; same style means nearer than ${SAME_STYLE} squares`);
while (w.step < steps) {
  w.stepOnce();
  if (w.step % 1000 === 0 || w.step === steps) {
    const s = w.census();
    if (s.residual !== 0) throw new Error(`glow not conserved at step ${w.step}: residual ${s.residual}`);
  }
  if (snapAt.has(w.step)) snapshots.push(w.snapshot());
  if (w.step % every === 0 || w.step === steps) {
    const { look, figures } = lookAt(w, figs, before);
    before = figures;
    const choices = [...taught.values()].reduce((a, b) => a + b, 0);
    const row: Row = {
      ...look, fromCircle: round(look.fromCircle)!, width: round(look.width)!, neighbours: round(look.neighbours), strangers: round(look.strangers), fresh: round(look.fresh),
      restAxis: round(look.restAxis), restAgree: round(look.restAgree), sameKindNeighbours: round(look.sameKindNeighbours), sameKindStrangers: round(look.sameKindStrangers),
      learned: w.learned, restarts: w.restarts, copy: round(mean(copy)), other: round(mean(other)), pairs: copy.length,
      topTeacher: choices ? round(Math.max(...taught.values()) / choices) : null, choices,
    };
    series.push(row);
    const n = (v: number | null, d = 2) => (v === null ? '-' : v.toFixed(d));
    console.log(`${String(w.step).padStart(8)}: from circle ${n(row.fromCircle)}, width ${n(row.width, 1)}, neighbours ${n(row.neighbours)} strangers ${n(row.strangers)}, groups ${row.styles} (largest ${row.largest} of ${row.dancers}), rings ${row.rings}, fresh ${n(row.fresh)}, lines ${row.lines}, copy ${n(row.copy)} stranger ${n(row.other)}, top teacher ${n(row.topTeacher)}`);
    copy = []; other = []; taught = new Map();
  }
}
const digest = w.digest();
const file = out ?? `runs/ideas-2026-12-24/dance/${control ? 'control-' : ''}seed-${seed}.json`;
await Deno.mkdir(file.slice(0, file.lastIndexOf('/')), { recursive: true });
await Deno.writeTextFile(file, JSON.stringify({ settings: w.cfg, steps, sameStyle: SAME_STYLE, series, digest, snapshotSteps: [...snapAt].sort((a, b) => a - b), snapshots }));
console.log(`digest ${digest}; ${((performance.now() - t0) / 1000).toFixed(0)} s; wrote ${file}`);
