/**
 * Data for a film a person can follow (film-draw.mjs draws it): which named outline each body has, close up and slowed
 * down at a few moments, and the share of all cells each outline holds over the whole run.
 *
 *   deno run -A --no-lock experiments/roam/climb/film-data.ts '{"setting":{...},"seed":3,"steps":100000,
 *     "forms":[{"name":"Bricks","art":"##/##/##/##"}],"chapters":[10000],"out":"dir"}'
 *
 * Without chapters it only prints the shares. The names are for the viewer: nothing in the world knows them.
 */
import { foundRoam } from '../../../apps/lab/src/roam/view.ts';
import { type Cells, overlap, type Setting } from './lib.ts';

const j = JSON.parse(Deno.args[0]) as { setting: Setting; seed: number; steps: number; forms: { name: string; art: string }[]; chapters?: number[]; out?: string; view?: number };
const forms = j.forms.map((f) => f.art.split('/').flatMap((row, y) => [...row].flatMap((ch, x) => (ch === '#' ? [[x, y]] : []))));
const FRAMES = 220;
const PER = 3;
const VIEW = j.view ?? 52;
const w = foundRoam({ ...j.setting, seed: j.seed });
const s = w.size;
const label = new Int32Array(w.n);
const seen = new Map<string, number>();

/** 0 one cell, 1 any other body, 2 and up the named outline it is nearest to, with more than three quarters shared. */
function classOf(at: number[]): number {
  if (at.length === 1) return 0;
  const x0 = at[0] % s, y0 = Math.floor(at[0] / s);
  const near = (d: number) => ((d + s + s / 2) % s) - s / 2;
  const cells: Cells = at.map((c) => [near((c % s) - x0), near(Math.floor(c / s) - y0)]);
  const mx = Math.min(...cells.map((c) => c[0])), my = Math.min(...cells.map((c) => c[1]));
  const placed = cells.map(([x, y]) => [x - mx, y - my]);
  const key = placed.map(([x, y]) => x * 128 + y).sort((a, b) => a - b).join();
  let v = seen.get(key);
  if (v === undefined) {
    v = 1;
    let best = 0.75;
    forms.forEach((f, k) => {
      if (f.length < 0.75 * placed.length || placed.length < 0.75 * f.length) return;
      const o = overlap(placed, f);
      if (o > best) { best = o; v = k + 2; }
    });
    seen.set(key, v);
  }
  return v;
}
function look(): { kind: number[]; body: Int32Array; share: number[] } {
  const sizes = w.bodySizes(label);
  const at: number[][] = sizes.map(() => []);
  let cells = 0;
  for (let i = 0; i < w.n; i++) if (w.alive[i]) { at[label[i] - 1].push(i); cells++; }
  const kind = at.map(classOf);
  const share = Array<number>(forms.length + 2).fill(0);
  at.forEach((a, k) => { share[kind[k]] += a.length / cells; });
  return { kind, body: label, share };
}

const shares: number[][] = [];
const chapters: unknown[] = [];
const at = [...(j.chapters ?? [])];
let shot: { step: number; x: number; y: number; frames: unknown[] } | null = null;
for (;;) {
  const start = at[0] === w.step;
  if (w.step % 1000 === 0 || start || shot) {
    const l = w.step % 1000 === 0 || start || (shot && (w.step - shot.step) % PER === 0) ? look() : null;
    if (l && w.step % 1000 === 0) shares.push(l.share.map((v) => +v.toFixed(4)));
    if (start && l) {
      at.shift();
      // The part of the arena with the most cells in named bodies.
      let best = -1, x = 0, y = 0;
      for (let oy = 0; oy < s; oy += 4) for (let ox = 0; ox < s; ox += 4) {
        let n = 0;
        for (let dy = 0; dy < VIEW; dy++) for (let dx = 0; dx < VIEW; dx++) {
          const c = ((oy + dy) % s) * s + ((ox + dx) % s);
          if (w.alive[c] && l.kind[l.body[c] - 1] > 1) n++;
        }
        if (n > best) { best = n; x = ox; y = oy; }
      }
      shot = { step: w.step, x, y, frames: [] };
    }
    if (shot && l && (w.step - shot.step) % PER === 0) {
      // One string a frame: per tile the food (0-3), or the body and its kind.
      const row: (number | [number, number])[] = [];
      for (let dy = 0; dy < VIEW; dy++) for (let dx = 0; dx < VIEW; dx++) {
        const c = ((shot.y + dy) % s) * s + ((shot.x + dx) % s);
        row.push(w.alive[c] ? [l.body[c], l.kind[l.body[c] - 1]] : Math.min(3, Math.ceil(w.food[c] / 15)));
      }
      shot.frames.push({ step: w.step, share: l.share, row });
      if (shot.frames.length === FRAMES) { chapters.push(shot); shot = null; }
    }
  }
  if (w.step >= j.steps) break;
  w.stepOnce();
}
if (w.census().residual !== 0) throw new Error('matter not conserved');
console.log(['step', 'lone', 'other', ...j.forms.map((f) => f.name)].join('\t'));
shares.forEach((r, k) => { if (k % 4 === 0) console.log([k * 1000, ...r.map((v) => (100 * v).toFixed(0))].join('\t')); });
if (j.out) {
  await Deno.mkdir(j.out, { recursive: true });
  await Deno.writeTextFile(`${j.out}/data.json`, JSON.stringify({ seed: j.seed, steps: j.steps, view: VIEW, forms: j.forms, shares, chapters }));
}
