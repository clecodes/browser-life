/**
 * Read only saved observations. Use the file stem of a full trial, such as
 *   deno run --allow-read --allow-write --no-lock experiments/softroam/eukaryote-strip.ts score-inlet-1
 *   inkscape runs/softroam/eukaryote/score-inlet-1.svg -o docs/eukaryote-2026-12-25/strip.png
 * The snapshot at each date picks the deepest unbroken transmission.
 * No interpolation, no replay under later rules, no inferred ancestors.
 */
import { REACH } from '../../apps/lab/src/softroam/compartments.ts';
import { palette, type CellMark } from '../../apps/lab/src/softroam/eukaryote.ts';

const [name] = Deno.args;
if (!/^[a-z0-9-]+$/.test(name)) throw Error('Provide a saved trial name');
const path = 'runs/softroam/eukaryote/' + name;
const read = (suffix: string) => JSON.parse(Deno.readTextFileSync(path + suffix + '.json'));
const scored = name.startsWith('score-');
const report = read('');
const data = scored ? report : report.result;
if (data.steps !== 120000 || (scored ? data.stats.residual : data.residual) !== 0 ||
    ![1, 2, 3, 4].includes(data.seed) || !data.rules.tide) throw Error('Expected a full tide-pool run');

type Snapshot = { step: number; cells: number; carrying: number; inside: number; sample: CellMark[]; residual: number };
const frames: Snapshot[] = scored ? [0, 30000, 60000, 90000, 120000].map(step => {
  const snapshot = read('-t' + step);
  if (snapshot.seed !== data.seed || snapshot.t !== step) throw Error('Snapshot mismatch');
  const marks: CellMark[] = snapshot.marks, guests = marks.filter(m => m.host);
  const focus = guests.sort((a,b) => b.passed - a.passed || a.id - b.id)[0]?.host ??
    marks.slice().sort((a,b) => b.generation - a.generation || a.id - b.id)[0]?.id;
  return { step, cells: marks.length, carrying: new Set(guests.map(g => g.host)).size, inside: guests.length,
    sample: marks.filter(m => m.id === focus || m.host === focus), residual: snapshot.residual };
}) : report.observations.filter((f: Snapshot) => [0, 100, 500, 10000, 120000].includes(f.step));
if (frames.length !== 5 || frames.some(f => f.residual)) throw Error('Incomplete series');
const out = ['<svg xmlns="http://www.w3.org/2000/svg" width="1580" height="910" viewBox="0 0 1580 910">',
  '<rect width="1580" height="910" fill="#071923"/>',
  '<g font-family="Helvetica Neue, Helvetica, sans-serif" fill="#f5f4e9">'];
const colors = palette.map(c => 'rgb(' + c.join(',') + ')');
const muted = '#a6c4ca', ink = '#f5f4e9', accent = '#83e5d5';
const val = (v: number) => v.toLocaleString('en-US');
function text(x: number, y: number, label: string, size = 18, fill = ink, weight = 400) {
  out.push(`<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" font-weight="${weight}">${label}</text>`);
}
function line(x: number, y: number, x2: number, y2: number, color = '#2c4855', width = 1) {
  out.push(`<path d="M${x} ${y}L${x2} ${y2}" stroke="${color}" stroke-width="${width}"/>`);
}
function rim(m: CellMark, x: number, y: number, radius: number) {
  const point = (i: number) => {
    const a = m.angle + Math.PI * i / 8, r = radius * REACH[m.rim[i & 15]] / 512;
    return [r * Math.cos(a), r * Math.sin(a)];
  };
  const xy = (a: number[], k = 1) => a.map(n => (n*k).toFixed(2)).join(' ');
  const mid = (a: number[], b: number[]) => xy(a.map((n, j) => n + b[j]), 0.5);
  out.push(`<g transform="translate(${x} ${y})">`);
  for (let i = 0; i < 16; i++) {
    const a = point(i - 1), b = point(i), c = point(i + 1), color = colors[m.rim[i]];
    const d = `M${mid(a,b)}Q${xy(b)} ${mid(b,c)}`;
    out.push(`<path d="${d}L0 0Z" fill="#0b1d27"/><path d="${d}L0 0Z" fill="${color}" opacity=".32"/>`,
      `<path d="${d} M${xy(b,0.74)}L${xy(b,0.9)}" stroke="${color}" stroke-width="${radius > 70 ? 2.4 : 1.3}" fill="none"/>`);
  }
  out.push('</g>');
}
text(48, 50, 'SOFT ROAM    /    2D     +     ' + name.toUpperCase() + '     /     SEED ' + data.seed, 17, accent, 600);
text(48, 112, scored ? 'From identical free cells' : 'Prepared cells, mutations off', 50, ink, 700);
text(48, 152, 'One specimen per date, chosen for the longest current inner lineage. Each coloured site is an inherited job.', 21, muted);
['Feed', 'Light', 'Recover', 'Swim'].forEach((name, i) => {
  const x = 1090 + i * 110;
  line(x, 92, x + 16, 92, colors[i], 12);
  text(x+24, 99, name, 18, colors[i], 500);
});
frames.forEach((s, k) => {
  const x = 48 + k * 300;
  line(x, 188, x + 279, 188);
  text(x, 226, 'Step ' + val(s.step), 24, ink, 600);
  const h = s.sample.find(m => !m.host), guests = s.sample.filter(m => m.host);
  if (h) {
    rim(h, x + 136, 384, 137);
    guests.forEach((g, i) => {
      const theta = Math.PI * 2 * i / guests.length, d = guests.length === 1 ? 0 : 36;
      rim(g, x + 136 + Math.cos(theta)*d, 384+Math.sin(theta)*d, Math.min(guests.length === 1 ? 44 : 30, 110 / guests.length));
    });
    text(x, 555, '#' + h.id + '   ·   Generation ' + val(h.generation), 17, ink, 600);
    text(x, 585, 'Outer jobs   ' + h.jobs.join(' / '), 17, muted);
    const best = guests.slice().sort((a,b) => b.passed - a.passed)[0];
    text(x, 615, best ? 'Inner jobs   ' + best.jobs.join(' / ') : 'No cell inside', 17, muted);
    if (best) text(x, 645, val(best.passed) + ' outer divisions passed', 17, accent);
  } else text(x, 384, 'No living cells', 20, muted);
  line(x, 679, x + 279, 679);
  text(x, 719, val(s.cells) + ' cells in the dish', 20, ink, 600);
  text(x, 750, val(s.inside) + ' inside ' + val(s.carrying) + ' others', 18, muted);
  console.log(name, 'step', s.step, 'cells', s.cells, 'outer', h?.id, 'guests', guests.map(g => [g.id,g.passed]), 'residual', s.residual);
});
line(48, 788, 1528, 788);
text(48, 833, scored ? 'Level ' + data.level + ' on seed ' + data.seed + '     /     ' + data.controls.map((a: {arm:string;outcome:string}) => a.arm + ' ' + a.outcome).join('     /     ') :
  'Prepared comparison only. It measures survival of supplied arrangements and does not score evolution.', 20, accent, 500);
text(48, 873, 'Jobs in legend order. Inner cells enlarged for clarity. Different dates may show different families. Matter residual 0 throughout.', 18, muted);
out.push('</g></svg>');
Deno.writeTextFileSync(path + '.svg', out.join('\n'));
console.log(path + '.svg');
