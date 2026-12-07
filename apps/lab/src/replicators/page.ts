// One page shell for all five replicator prototypes. The world's key comes from <body data-sim="...">.
import { SIM_KEYS, type SimKey, loadSim } from './registry.ts';
import { River } from './lineage.ts';
import { CONDITIONS, type CloseupView, type Condition, type Sim, type SimDef } from './types.ts';

const CONDITION_WORDS: Record<Condition, string> = {
  evolve: 'Copying makes mistakes, and the mistakes matter (the real world)',
  nomut: 'Copying never makes a mistake (control: nothing new can appear)',
  neutral: 'Mistakes happen but change nothing (control: any change is drift)',
};

type View = 'parts' | 'family' | 'race' | 'closeup';
const VIEW_WORDS: Record<View, string> = {
  parts: 'What it is made of',
  family: 'Families: who descends from whom',
  race: 'Race: end-of-run stock against the founder',
  closeup: 'Close-up: one replicator being copied, step by step',
};
const hex = (rgb: number) => '#' + rgb.toString(16).padStart(6, '0');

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
  // Extra views, offered only by worlds that have them: family colours with two rivers, and the assay as a race.
  const views: View[] = ['parts', ...(def.headline ? ['family' as const] : []), ...(def.race ? ['race' as const] : []), ...(def.closeup ? ['closeup' as const] : [])];
  let close: CloseupView | null = null, frameNo = 0, preparing = false;
  let view: View = views.includes(params.get('view') as View) ? (params.get('view') as View) : 'parts';
  let river = new River(), binTs: number[] = [], bins: number[][] = [], shares: number[] = [], nextSample = 0, generation = 0;
  const extra = document.createElement('div'); extra.className = 'extra';
  const riverCap = document.createElement('p'), riverCanvas = document.createElement('canvas');
  const stripCap = document.createElement('p'), stripCanvas = document.createElement('canvas');
  riverCap.className = stripCap.className = 'note'; riverCanvas.className = stripCanvas.className = 'strip';
  riverCanvas.height = 100; stripCanvas.height = 80;
  extra.append(riverCap, riverCanvas, stripCap, stripCanvas);
  canvas.after(extra);
  if (views.length > 1) {
    const label = document.createElement('label'); label.htmlFor = 'view'; label.textContent = 'What to show';
    const vs = document.createElement('select'); vs.id = 'view';
    vs.replaceChildren(...views.map((v) => { const o = document.createElement('option'); o.value = v; o.textContent = VIEW_WORDS[v]; return o; }));
    vs.value = view; label.append(vs);
    $('condition').closest('label')!.before(label);
    vs.addEventListener('change', () => { view = vs.value as View; void reset(); });
  }

  $('title').textContent = def.title;
  $('summary').textContent = def.summary;
  function legend() {
    const items = view === 'family' ? [
      { colour: '#899bb3', label: 'the founder family' },
      { colour: 'linear-gradient(90deg,#e82c58,#5351ec,#18d8b1)', label: 'every other family: a new family takes its parent\'s colour moved a step, so relatives look alike' },
    ] : view === 'race' ? [
      { colour: '#f59e0b', label: 'descended from the stock taken at the end of the run' },
      { colour: '#38bdf8', label: 'descended from founder stock' },
    ] : view === 'closeup' ? [
      { colour: '#3b82f6', label: 'A' }, { colour: '#93c5fd', label: 'U (pairs with A, weakly)' },
      { colour: '#ea580c', label: 'G' }, { colour: '#fdba74', label: 'C (pairs with G, strongly)' },
      { colour: '#ff2d55', label: 'red outline: a wrong letter that stayed (a copying mistake)' },
    ] : def.legend;
    $('legend').replaceChildren(...items.map((l) => {
      const li = document.createElement('li');
      const sw = document.createElement('span'); sw.className = 'swatch'; sw.style.background = l.colour;
      li.append(sw, l.label); return li;
    }));
  }
  const sel = $<HTMLSelectElement>('condition');
  sel.replaceChildren(...CONDITIONS.map((c) => { const o = document.createElement('option'); o.value = c; o.textContent = CONDITION_WORDS[c]; return o; }));
  sel.value = condition;
  const seedBox = $<HTMLInputElement>('seed'); seedBox.value = String(seed);

  async function reset() {
    const mine = ++generation;
    legend();
    extra.hidden = view === 'parts' || view === 'closeup';
    riverCap.hidden = riverCanvas.hidden = view !== 'family';
    preparing = true; // no stepping or sampling of the old world while the new one is made
    let made: Sim | null = def.create(seed, condition);
    if (view === 'race') {
      // The race is the assay's first contest world: grow the run to its usual length first, then plant its stock
      // beside founder stock, with copying mistakes off.
      const until = def.movieSteps;
      while (made.t < until) {
        const stop = performance.now() + 40;
        while (made.t < until && performance.now() < stop) made.step();
        stripCap.textContent = `Growing the run whose stock will race: step ${made.t.toLocaleString()} of ${until.toLocaleString()}…`;
        await new Promise((r) => setTimeout(r));
        if (mine !== generation) return;
      }
      made = def.race!(made, seed);
      if (!made) { stripCap.textContent = 'That run left no stock to plant, so there is no race (the assay has no contest for it either).'; return; }
    }
    sim = made;
    river = new River(); binTs = []; bins = []; shares = []; nextSample = 0; history = [];
    preparing = false;
    // The close-up gets a twin of the fresh world to run ahead, so it can start on a replicator that will copy.
    close = view === 'closeup' ? def.closeup!(sim, def.create(seed, condition)) : null;
    const pw = close?.w ?? sim.w, ph = close?.h ?? sim.h;
    canvas.width = pw; canvas.height = ph; riverCanvas.width = stripCanvas.width = sim.w;
    image = ctx.createImageData(pw, ph);
    draw();
  }
  /** Take a sample for the charts under the world, at a fixed spacing in steps. */
  function sample() {
    if (view === 'parts' || view === 'closeup' || sim.t < nextSample) return;
    nextSample = sim.t + Math.ceil((view === 'race' ? def.raceSteps! : def.movieSteps) / 380);
    binTs.push(sim.t);
    if (view === 'family') { river.push(sim.t, sim.lineage!.counts()); bins.push(sim.lineage!.traitBins()); }
    else shares.push(sim.census().evolvedShare);
    if (binTs.length > 1200) { binTs = binTs.filter((_, i) => i % 2 === 0); bins = bins.filter((_, i) => i % 2 === 0); shares = shares.filter((_, i) => i % 2 === 0); }
  }
  function charts() {
    if (view === 'parts' || view === 'closeup') return;
    const w = sim.w, sc = stripCanvas.getContext('2d')!, H = stripCanvas.height;
    const tMax = Math.max(view === 'race' ? def.raceSteps! : def.movieSteps, sim.t);
    const X = (i: number) => Math.round((binTs[i] / tMax) * (w - 1)), wide = (i: number) => Math.max(1, (i + 1 < binTs.length ? X(i + 1) : X(i) + 1) - X(i));
    sc.fillStyle = '#0a0c10'; sc.fillRect(0, 0, w, H);
    if (view === 'family') {
      const img = new ImageData(w, riverCanvas.height);
      river.draw(img.data, w, 0, 0, w, riverCanvas.height, sim.lineage!.tree, tMax);
      riverCanvas.getContext('2d')!.putImageData(img, 0, 0);
      riverCap.textContent = `Share of each family over time (${river.cols.at(-1)?.size ?? 0} alive now). A new family opens inside its parent's band.`;
      const cols = def.headline!.bins, last = bins.at(-1) ?? [];
      const mean = last.some((v) => v > 0) ? sim.lineage!.traitMean() : 0;
      stripCap.replaceChildren(`${def.headline!.label.toLowerCase().replace(/^./, (c) => c.toUpperCase())} (mean now ${mean.toFixed(2)}), the same replicators sorted by value: `,
        ...cols.map((c, b) => { const s = document.createElement('span'); s.style.color = hex(c); s.style.fontWeight = '700'; s.textContent = `${b}${b === cols.length - 1 ? '+' : ''} `; return s; }));
      bins.forEach((row, i) => {
        const tot = row.reduce((s, v) => s + v, 0); if (!tot) return;
        let acc = 0;
        row.forEach((v, b) => { const ya = Math.round((acc / tot) * H); acc += v; const yb = Math.round((acc / tot) * H); sc.fillStyle = hex(cols[b]); sc.fillRect(X(i), H - yb, wide(i), yb - ya); });
      });
    } else {
      if (shares.length) stripCap.textContent = `Orange holds ${(shares.at(-1)! * 100).toFixed(0)}% of the replicator material (50% = no advantage; the dashed line).`;
      shares.forEach((v, i) => { const o = Math.round(v * H); sc.fillStyle = '#38bdf8'; sc.fillRect(X(i), 0, wide(i), H - o); sc.fillStyle = '#f59e0b'; sc.fillRect(X(i), H - o, wide(i), o); });
      sc.fillStyle = '#fff'; for (let x = 0; x < w; x += 6) sc.fillRect(x, H >> 1, 3, 1);
    }
  }
  function draw() {
    if (close) close.render(image.data); else if (view === 'family') sim.lineage!.render(image.data); else sim.render(image.data);
    ctx.putImageData(image, 0, 0);
    sample(); charts();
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
    if (preparing) { requestAnimationFrame(tick); return; } // still making the world (the race grows its stock first)
    // The close-up runs at a few steps a second (one step every two frames at Fast), so each pairing and bonding can be seen.
    const pace = Number($<HTMLSelectElement>('pace').value);
    if (close) { if (frameNo++ % Math.max(1, 32 / pace) === 0) { sim.step(); draw(); } requestAnimationFrame(tick); return; }
    const n = pace * def.stepsPerFrame;
    const until = performance.now() + 30;
    // Stop at each sampling point so the charts never skip a sample.
    for (let i = 0; i < n && performance.now() < until && (extra.hidden || sim.t < nextSample); i++) sim.step();
    draw(); requestAnimationFrame(tick);
  }
  $('play').addEventListener('click', () => { playing = !playing; $('play').textContent = playing ? 'Pause' : 'Play'; if (playing) requestAnimationFrame(tick); });
  $('restart').addEventListener('click', () => { seed = Number(seedBox.value) | 0; condition = sel.value as Condition; void reset(); });
  sel.addEventListener('change', () => { condition = sel.value as Condition; void reset(); });
  await reset();
  if (params.get('play') !== '0') $('play').click();
}

main().catch((e) => { document.body.dataset.error = String(e); console.error(e); });
