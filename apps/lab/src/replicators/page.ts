// One page shell for all five replicator prototypes. The world's key comes from <body data-sim="...">.
import { SIM_KEYS, type SimKey, loadSim } from './registry.ts';
import { CONDITIONS, type Condition, type Sim, type SimDef } from './types.ts';

const CONDITION_WORDS: Record<Condition, string> = {
  evolve: 'Copying makes mistakes, and the mistakes matter (the real world)',
  nomut: 'Copying never makes a mistake (control: nothing new can appear)',
  neutral: 'Mistakes happen but change nothing (control: any change is drift)',
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

async function main() {
  const key = document.body.dataset.sim as SimKey;
  if (!SIM_KEYS.includes(key)) throw new Error(`unknown sim ${key}`);
  const def: SimDef = await loadSim(key);
  const canvas = $<HTMLCanvasElement>('world');
  const ctx = canvas.getContext('2d')!;
  const params = new URLSearchParams(location.search);
  let seed = Number(params.get('seed') ?? 1) | 0;
  let condition = (CONDITIONS.includes(params.get('condition') as Condition) ? params.get('condition') : 'evolve') as Condition;
  let sim: Sim, image: ImageData, playing = false, history: Record<string, number>[] = [];

  $('title').textContent = def.title;
  $('summary').textContent = def.summary;
  $('legend').replaceChildren(...def.legend.map((l) => {
    const li = document.createElement('li');
    const sw = document.createElement('span'); sw.className = 'swatch'; sw.style.background = l.colour;
    li.append(sw, l.label); return li;
  }));
  const sel = $<HTMLSelectElement>('condition');
  sel.replaceChildren(...CONDITIONS.map((c) => { const o = document.createElement('option'); o.value = c; o.textContent = CONDITION_WORDS[c]; return o; }));
  sel.value = condition;
  const seedBox = $<HTMLInputElement>('seed'); seedBox.value = String(seed);

  function reset() {
    sim = def.create(seed, condition);
    canvas.width = sim.w; canvas.height = sim.h;
    image = ctx.createImageData(sim.w, sim.h);
    history = [];
    draw();
  }
  function draw() {
    sim.render(image.data); ctx.putImageData(image, 0, 0);
    const c = sim.census();
    history.push({ step: sim.t, ...c }); if (history.length > 400) history.splice(0, history.length - 400);
    $('readout').replaceChildren(...[['step', sim.t] as [string, number], ...Object.entries(c)].map(([k, v]) => {
      const row = document.createElement('tr');
      const th = document.createElement('th'); th.textContent = k;
      const td = document.createElement('td'); td.textContent = Number.isInteger(v) ? v.toLocaleString() : v.toFixed(3);
      row.append(th, td); return row;
    }));
    plot();
  }
  function plot() {
    const pc = $<HTMLCanvasElement>('plot'); const p = pc.getContext('2d')!;
    p.clearRect(0, 0, pc.width, pc.height);
    const colours = ['#c2410c', '#1d4ed8', '#15803d', '#7e22ce'];
    def.traits.forEach((k, i) => {
      const ys = history.map((h) => h[k] ?? 0); const lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1;
      p.strokeStyle = colours[i % colours.length]; p.beginPath();
      ys.forEach((y, j) => { const X = (j / Math.max(1, ys.length - 1)) * (pc.width - 2) + 1, Y = pc.height - 3 - ((y - lo) / span) * (pc.height - 6); j ? p.lineTo(X, Y) : p.moveTo(X, Y); });
      p.stroke();
    });
    $('plot-key').replaceChildren(...def.traits.map((k, i) => { const s = document.createElement('span'); s.style.color = colours[i % colours.length]; s.textContent = k; return s; }));
  }
  function tick() {
    if (!playing) return;
    const n = Number($<HTMLSelectElement>('pace').value) * def.stepsPerFrame;
    const until = performance.now() + 30;
    for (let i = 0; i < n && performance.now() < until; i++) sim.step();
    draw(); requestAnimationFrame(tick);
  }
  $('play').addEventListener('click', () => { playing = !playing; $('play').textContent = playing ? 'Pause' : 'Play'; if (playing) requestAnimationFrame(tick); });
  $('restart').addEventListener('click', () => { seed = Number(seedBox.value) | 0; condition = sel.value as Condition; reset(); });
  sel.addEventListener('change', () => { condition = sel.value as Condition; reset(); });
  reset();
  if (params.get('play') !== '0') $('play').click();
}

main().catch((e) => { document.body.dataset.error = String(e); console.error(e); });
