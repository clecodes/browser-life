/** The local /crust/ page: two crust jars in step. Left, exact copying; right, copy errors. Dev server only, not in the site build. */

import { type CrustConfig, type CrustLeak, type CrustStart, CrustWorld, defaultCrustConfig } from './kernel.ts';
import { paintCrust, type PoorShare, poorShare } from './view.ts';

const el = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;
const value = (id: string) => el<HTMLSelectElement>(id).value;
const pct = (v: number) => `${Math.round(v * 100)}%`;
const POISON = 8;
const EVEN_RATE = 2.5;
/** Steps between two points of the chart. */
const EVERY = 100;

const ctxs = [0, 1].map((k) => el<HTMLCanvasElement>(`jar${k}`).getContext('2d')!);
let jars: CrustWorld[] = [];
let points: [PoorShare, PoorShare][] = [];
let playing = true;
let poisonOn = true;
let owed = 0;
let last = performance.now();
let shownAt = 0;

function reset(): void {
  const seed = Math.max(0, Math.min(999999, Math.floor(Number(value('seed')) || 0)));
  const even = value('ground') === 'even';
  const start = value('start') as CrustStart;
  const base: CrustConfig = {
    ...defaultCrustConfig(), seed, life: Number(value('life')), poison: poisonOn ? POISON : 0, leak: value('leak') as CrustLeak,
    ...(even ? { rateRich: EVEN_RATE, ratePoor: EVEN_RATE } : {}),
  };
  jars = [new CrustWorld({ ...base, mut: 0 }), new CrustWorld({ ...base, start, mut: start === 'plain' ? 0.02 : 0 })];
  el('right-how').textContent = start === 'plain' ? '1 daughter in 50 has its kind drawn again' : 'All three kinds planted, daughters always like their mother';
  points = [[poorShare(jars[0]), poorShare(jars[1])]];
  owed = 0;
  el('error').textContent = '';
  marks();
  show();
}

/** The buttons for the seeds in the note. A press also puts back the settings those runs used. */
const TESTED: Record<string, string> = { leak: 'touch', life: '400', ground: 'slope', start: 'plain' };
const seedButtons = [...document.querySelectorAll<HTMLButtonElement>('button[data-seed]')];
function marks(): void {
  const asTested = poisonOn && Object.entries(TESTED).every(([id, v]) => value(id) === v);
  for (const b of seedButtons) b.setAttribute('aria-pressed', String(asTested && value('seed') === b.dataset.seed));
}
function watch(seed: string): void {
  for (const [id, v] of Object.entries(TESTED)) el<HTMLSelectElement>(id).value = v;
  el<HTMLInputElement>('seed').value = seed;
  poisonOn = true;
  showPoison();
  reset();
}

/** Both jars go forward together, stopping at each chart point. Gives back the steps it had time for. */
function go(steps: number, budget: number): number {
  const until = performance.now() + budget;
  let done = 0;
  while (done < steps && performance.now() < until) {
    const k = Math.min(20, steps - done, EVERY - (jars[0].step % EVERY));
    for (const w of jars) w.advance(k);
    done += k;
    if (jars[0].step % EVERY === 0) points.push([poorShare(jars[0]), poorShare(jars[1])]);
  }
  return done;
}

function show(): void {
  jars.forEach((w, k) => {
    paintCrust(w, ctxs[k], 600);
    const p = poorShare(w);
    el(`share${k}`).innerHTML = `<i style="width:${p.plain * 100}%;background:var(--plain)"></i><i style="width:${p.oneJob * 100}%;background:linear-gradient(90deg,var(--green) 50%,var(--rust) 50%)"></i>`;
    el(`said${k}`).textContent = `Poorest sixth: pale ${pct(p.plain)}, one-job ${pct(p.oneJob)}, bare ${pct(p.bare)}`;
  });
  const off = jars.some((w) => { const c = w.census(); return c.residualC !== 0 || c.residualM !== 0; });
  el('state').textContent = `Step ${jars[0].step.toLocaleString('en-US')}. Carbon and mineral ${off ? 'do NOT balance' : 'both balance exactly'} in both jars.`;
  chart();
}

function chart(): void {
  const svg = el<SVGSVGElement>('chart');
  const W = svg.clientWidth || 600, H = 240, x0 = 40, y0 = 12, y1 = H - 28;
  const end = Math.max(10000, (points.length - 1) * EVERY);
  const x = (k: number) => x0 + ((k * EVERY) / end) * (W - x0 - 10);
  const y = (v: number) => y1 - v * (y1 - y0);
  const skip = Math.max(1, Math.floor(points.length / 400));
  const line = (get: (p: [PoorShare, PoorShare]) => number, colour: string, dash = '') =>
    `<polyline fill="none" stroke="${colour}" stroke-width="2.5" ${dash && `stroke-dasharray="${dash}"`} points="${points.map((p, k) => (k % skip === 0 || k === points.length - 1 ? `${x(k).toFixed(1)},${y(get(p)).toFixed(1)}` : '')).join(' ')}"/>`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = [0, 0.5, 1].map((v) => `<line x1="${x0}" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${x0 - 6}" y="${y(v) + 4}" text-anchor="end">${v * 100}%</text>`).join('')
    + `<text x="${x0}" y="${H - 8}">step 0</text><text x="${W - 10}" y="${H - 8}" text-anchor="end">step ${end.toLocaleString('en-US')}</text>`
    + line((p) => p[0].plain, 'var(--plain)', '5 5') + line((p) => p[1].plain, 'var(--plain)') + line((p) => p[1].oneJob, 'var(--rust)');
}

function loop(now: number): void {
  const pace = Number(value('pace'));
  if (playing) {
    try {
      if (pace === 0) go(1e6, 26);
      else {
        owed = Math.min(owed + (pace * (now - last)) / 1000, pace);
        owed -= go(Math.floor(owed), 26);
      }
      if (now - shownAt > 60) { shownAt = now; show(); }
    } catch (error) {
      playing = false;
      el('play').textContent = 'Play';
      el('error').textContent = `The jars stopped: ${error instanceof Error ? error.message : String(error)}`;
    }
  }
  last = now;
  requestAnimationFrame(loop);
}

function rules(): void {
  for (const w of jars) w.setRules(poisonOn ? POISON : 0, value('leak') as CrustLeak);
  marks();
}
function showPoison(): void {
  el('poison').textContent = `Poison: ${poisonOn ? 'on' : 'off'}`;
  el('poison').setAttribute('aria-pressed', String(poisonOn));
}

el('play').addEventListener('click', () => { playing = !playing; owed = 0; el('play').textContent = playing ? 'Pause' : 'Play'; });
el('again').addEventListener('click', reset);
for (const b of seedButtons) b.addEventListener('click', () => watch(b.dataset.seed!));
el('poison').addEventListener('click', () => { poisonOn = !poisonOn; showPoison(); rules(); });
el('leak').addEventListener('change', rules);
for (const id of ['seed', 'life', 'ground', 'start']) el(id).addEventListener('change', reset);
window.addEventListener('resize', chart);

showPoison();
reset();
requestAnimationFrame(loop);
