// See docs/softroam-2026-11-25/HUNTER-PANEL.md for the fixed design and reproduction commands.
import { isDeepStrictEqual } from 'node:util';
import { roam3dWorldPreset } from '@bl/softroam3d-ref';
import { arms, type Arm, type census, config, every, seeds, steps } from './super3d-panel.ts';

// A test imports this file, and that typecheck has no Deno types.
declare const Deno: { args: string[]; readTextFileSync(path: string): string };

const start = 6000;
const bin = 500;
const n = (steps - start) / bin;
const at = (i: number) => start + bin * i;

interface Run {
  seed: number;
  arm: Arm;
  cfg: ReturnType<typeof config>;
  founders: number;
  digest: string;
  every: number;
  maxAbsResidual: number;
  g: number[];
  h: number[];
}

type RawRun = Pick<Run, 'seed' | 'arm' | 'cfg' | 'founders' | 'digest'> & { rows: ReturnType<typeof census>[] };

function pack(dir: string, seed: number, arm: Arm): Run {
  const file = `${dir}/${seed}-${arm}.json`;
  const { rows, ...meta }: RawRun = JSON.parse(Deno.readTextFileSync(file));
  if (rows.some((r, i) => r.step !== i * every || r.residual !== 0)) throw new Error(`Bad census in ${file}`);
  return { ...meta, every, maxAbsResidual: 0, g: rows.map(r => r.g), h: rows.map(r => r.h) };
}

export function validate(runs: Run[]) {
  if (runs.length !== seeds.length * arms.length) throw new Error('Incomplete panel');
  for (const seed of seeds) for (const arm of arms) {
    const run = runs.find(r => r.seed === seed && r.arm === arm);
    if (!run || run.every !== every || run.maxAbsResidual !== 0 || run.founders !== roam3dWorldPreset('tank').founders ||
        !isDeepStrictEqual(run.cfg, config(seed, arm)) || !/^[0-9a-f]{16}$/.test(run.digest) ||
        [run.g, run.h].some(xs => xs.length !== steps / every + 1 || xs.some(x => !Number.isInteger(x) || x < 0)) ||
        run.g.some((g, i) => g + run.h[i] > run.cfg.cap)) {
      throw new Error(`Missing or invalid run: ${seed} ${arm}`);
    }
  }
}

// The last sample (24,000) checks coexistence but cannot start a complete bin.
// Equal-size bin sums keep the relative peak threshold exact.
function sums(xs: number[]) {
  return Array.from({ length: n }, (_, i) =>
    xs.slice(at(i) / every, at(i + 1) / every).reduce((s, x) => s + x, 0));
}

export function peaks(xs: number[], percent = 25) {
  const out: number[] = [];
  for (let i = 1; i < xs.length - 1; i++) {
    const high = xs[i];
    if (high <= xs[i - 1] || high <= xs[i + 1]) continue;
    const left = Math.min(...xs.slice(Math.max(0, i - 3), i));
    const right = Math.min(...xs.slice(i + 1, i + 4));
    if (100 * Math.max(left, right) <= (100 - percent) * high) out.push(i);
  }
  return out;
}

export function match(g: number[], h: number[], offset = 0) {
  const hunters = new Set(h.map(i => (i + offset) % n));
  const pairs: { g: number; h: number }[] = [];
  let next = 0;
  for (const i of g) {
    if (i < next) continue;
    for (let j = i + 1; j <= i + 3; j++) {
      if (!hunters.has(j)) continue;
      pairs.push({ g: i, h: j });
      next = i + 4; // The next matching window cannot reuse this H peak.
      break;
    }
  }
  return pairs;
}

export function score(run: Pick<Run, 'g' | 'h'>, percent = 25) {
  const gp = peaks(sums(run.g), percent), hp = peaks(sums(run.h), percent);
  const pairs = match(gp, hp);
  const minG = Math.min(...run.g.slice(start / every));
  const minH = Math.min(...run.h.slice(start / every));
  const coexist = minG > 0 && minH > 0;
  const swings = coexist && pairs.length >= 3 && pairs.some(p => at(p.g) >= steps - 6000);
  return { gp, hp, pairs, minG, minH, coexist, swings };
}

export function report(runs: Run[]) {
  validate(runs);
  const results = runs.map(r => ({ seed: r.seed, arm: r.arm, ...score(r) }));
  const full = results.filter(r => r.arm === 'full').sort((a, b) => a.pairs.length - b.pairs.length || a.seed - b.seed);
  const replay = full[Math.floor((full.length - 1) / 2)].seed;
  const summary = arms.map(arm => {
    const group = results.filter(r => r.arm === arm);
    const total = (offset: number) => group.reduce((sum, r) => sum + match(r.gp, r.hp, offset).length, 0);
    const rotations = Array.from({ length: n - 1 }, (_, i) => total(i + 1));
    const pairs = total(0);
    // Exploratory sensitivity after inspecting the historical runs. Primary scoring stays at 25%.
    const passing = (pct: number) => runs.filter(r => r.arm === arm && score(r, pct).swings).map(r => r.seed);
    return { arm, passingAt20: passing(20), passingAt30: passing(30), coexist: group.filter(r => r.coexist).length, swings: group.filter(r => r.swings).length,
      pairs, rotationsAtLeastObserved: rotations.filter(x => x >= pairs).length, rotations };
  });
  return { replay, summary, results };
}

// Same scale and window for every run. Dots identify matched peaks, including in subthreshold runs.
function plot(runs: Run[]) {
  const colors = { g: '#007467', h: '#b43a13' };
  const labels = ['Full', 'No steer', 'No drift', 'Half to reservoir'];
  const traces = runs.map(r => ({ ...r, ...score(r), g: sums(r.g), h: sums(r.h) }));
  const maxMean = Math.max(...traces.flatMap(r => [...r.g, ...r.h])) / (bin / every);
  const top = Math.ceil(maxMean / 500) * 500;
  const x = (i: number) => 7 * i + 3.5;
  const y = (v: number) => (100 * (1 - v / (bin / every) / top)).toFixed(1);
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="1190" height="890" font-family="system-ui,sans-serif" font-size="16" fill="#233849">',
    '<rect width="100%" height="100%" fill="white"/>',
    `<text x="20" y="30" font-weight="bold">Cells per 500-step bin (mean)</text>`,
    `<text x="320" y="30" fill="${colors.g}">Grazers</text><text x="410" y="30" fill="${colors.h}">Hunters</text>`,
    `<text x="535" y="30">Dots mark paired peaks. Shading marks steps 18,000–24,000.</text>`,
  ];
  labels.forEach((label, col) => svg.push(`<text text-anchor="middle" x="${236 + col * 270}" y="67" font-weight="bold">${label}</text>`));
  for (const r of traces) {
    const row = seeds.indexOf(r.seed), col = arms.indexOf(r.arm);
    svg.push(`<g transform="translate(${110 + col * 270} ${84 + row * 128})">`,
      '<rect x="168" width="84" height="100" fill="#eff3f6"/>',
      '<path d="M0 0H252M0 50H252M0 100H252" stroke="#c9d5d9"/>');
    if (!col) svg.push(`<text x="-95" y="56" font-weight="bold">${r.seed}</text>`,
      `<text x="-7" y="6" text-anchor="end" font-size="13">${top}</text><text x="-7" y="104" text-anchor="end" font-size="13">0</text>`);
    if (row === seeds.length - 1) for (let t = 6; t <= 24; t += 6) {
      svg.push(`<text x="${14 * (t - 6)}" y="125" font-size="14" text-anchor="${t === 6 ? 'start' : t === 24 ? 'end' : 'middle'}">${t}k</text>`);
    }
    for (const key of ['g', 'h'] as const) {
      const path = r[key].map((v, i) => `${x(i)},${y(v)}`).join(' ');
      svg.push(`<polyline points="${path}" fill="none" stroke="${colors[key]}" stroke-width="2"/>`);
      for (const p of r.pairs) svg.push(`<circle cx="${x(p[key])}" cy="${y(r[key][p[key]])}" r="4" fill="${colors[key]}"/>`);
    }
    svg.push('</g>');
  }
  return [...svg, '<text x="646" y="878" text-anchor="middle">Simulation step</text></svg>'].join('\n');
}

if (import.meta.main) {
  const [mode, path] = Deno.args;
  if (mode === 'pack' && path) {
    const runs = seeds.flatMap(seed => arms.map(arm => pack(path, seed, arm)));
    validate(runs);
    for (const run of runs) console.log(JSON.stringify(run));
  } else if ((mode === 'score' || mode === 'plot') && path) {
    const runs = Deno.readTextFileSync(path).trim().split('\n').map(line => JSON.parse(line));
    const { replay, summary, results } = report(runs);
    if (mode === 'plot') console.log(plot(runs));
    else console.log(JSON.stringify({ replay, summary, results: results.map(r => ({
      seed: r.seed, arm: r.arm, minG: r.minG, minH: r.minH, coexist: r.coexist, swings: r.swings,
      gPeaks: r.gp.map(at), hPeaks: r.hp.map(at), pairs: r.pairs.map(p => [at(p.g), at(p.h)]),
    })) }, null, 2));
  } else throw new Error('Expected pack <run-directory> or score|plot <panel.jsonl>');
}
