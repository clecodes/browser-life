import { steeringWorld, type FoodPattern } from './steering.ts';
import { patchRadiusAt } from './kernel.ts';

const canvas = document.querySelector('canvas')!;
const ctx = canvas.getContext('2d')!;
const el = (id: string) => document.getElementById(id)!;
const value = (id: string) => Number((el(id) as HTMLSelectElement).value);
const params = new URLSearchParams(location.search);
const keys = ['seed', 'turn', 'mutation', 'trace', 'ground', 'wear', 'pattern', 'lapse', 'refill', 'scatter', 'distance', 'bite'];
for (const key of keys) {
  const select = el(key) as HTMLSelectElement;
  if (Array.from(select.options).some(o => o.value === params.get(key))) select.value = params.get(key)!;
  select.onchange = () => {
    params.set(key, select.value);
    history.replaceState(null, '', '?' + params);
    restart();
  };
}
let running = !matchMedia('(prefers-reduced-motion: reduce)').matches;
el('play').textContent = running ? 'Pause' : 'Play';
let world: ReturnType<typeof steeringWorld>;
type Track = { id: number; x: number; y: number };
const historyLength = 60;
const paths: Track[][] = [];

function restart() {
  const interval = value('refill');
  (el('scatter') as HTMLSelectElement).disabled = !interval;
  const motion = value('scatter');
  el('spacing').hidden = el('travel').hidden = !interval || motion < 2;
  const placement = motion < 2 ? { scatter: motion === 1 } : { drift: value('distance'), reorder: motion === 3 };
  world = steeringWorld(value('seed'), value('turn'), value('mutation'), value('trace') === 1, value('ground') === 1,
    value('wear'), (el('pattern') as HTMLSelectElement).value as FoodPattern, value('lapse'),
    interval ? { interval, ...placement } : undefined, value('bite'));
  paths.length = 0;
  record();
  draw();
}

function record() {
  const w = world;
  const frame: Track[] = [];
  for (let i = 0; i < w.cap; i++) if (w.alive[i]) frame[i] = { id: w.cid[i], x: w.x[i] / 1024, y: w.y[i] / 1024 };
  paths.push(frame);
  if (paths.length > historyLength / 3 + 1) paths.shift();
}

function draw() {
  const w = world;
  const scale = canvas.width / w.size;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = '#061115';
  ctx.fillRect(0, 0, w.size, w.size);
  ctx.fillStyle = '#f1b34d';
  for (let i = 0; i < w.n; i++) if (w.food[i]) {
    ctx.globalAlpha = Math.min(0.85, 0.15 + w.food[i] / 55);
    ctx.fillRect(i % w.size, Math.floor(i / w.size), 1, 1);
  }
  ctx.strokeStyle = '#ddf6f3';
  ctx.lineCap = 'round';
  for (let k = 1; k < paths.length; k++) {
    ctx.globalAlpha = 0.7 * k / paths.length;
    ctx.lineWidth = 0.18;
    ctx.beginPath();
    paths[k].forEach((p, i) => {
      const a = paths[k - 1][i];
      if (a?.id === p.id && w.cid[i] === p.id && w.alive[i] && Math.hypot(p.x - a.x, p.y - a.y) < 2) {
        ctx.moveTo(a.x, a.y); ctx.lineTo(p.x, p.y);
      }
    });
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#effff9';
  ctx.strokeStyle = '#0a242c';
  ctx.lineWidth = 0.09;
  for (let i = 0; i < w.cap; i++) if (w.alive[i]) {
    ctx.beginPath();
    ctx.arc(w.x[i] / 1024, w.y[i] / 1024, 0.48, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  const { cells, residual, prepaid } = w.census();
  el('stats').textContent = `Step ${w.step.toLocaleString()}  ·  ${cells} swimmers  ·  Matter residual ${residual}`;
  const next = Math.ceil(Math.max(1, w.step) / w.cfg.patchEvery) * w.cfg.patchEvery;
  const radius = w.cfg.patchCycle ? patchRadiusAt(w.cfg.patchCycle, next) : w.cfg.patchRadius;
  el('patch').textContent = 'Next chance of a ' + (radius === 1 ? 'compact' : radius === 8 ? 'wide' : 'standard') +
    ' patch · step ' + (next + 1).toLocaleString();
  if (prepaid !== undefined) el('patch').textContent += ' · ' + prepaid.toLocaleString() + ' set aside';
  if (residual !== 0) throw new Error('Matter changed');
}

el('play').onclick = () => {
  running = !running;
  el('play').textContent = running ? 'Pause' : 'Play';
};
el('restart').onclick = restart;
function tick() {
  if (running) {
    const steps = value('pace');
    for (let j = 0; j < steps; j++) {
      world.stepOnce();
      if (world.step % 3 === 0) record();
    }
    draw();
  }
  requestAnimationFrame(tick);
}
restart();
requestAnimationFrame(tick);
