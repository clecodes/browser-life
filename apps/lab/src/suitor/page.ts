import { drawWorld } from './draw.ts';
import { SUITOR, SuitorWorld } from './kernel.ts';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = el<HTMLCanvasElement>('tank');
const g = canvas.getContext('2d')!;
const seed = el<HTMLInputElement>('seed'), control = el<HTMLInputElement>('control'), speed = el<HTMLSelectElement>('speed');
const pause = el<HTMLButtonElement>('pause'), skip = el<HTMLButtonElement>('skip');

let world: SuitorWorld;
let running = true;
let skipTo = 0;

function restart(): void {
  const s = Math.max(1, Math.floor(Number(seed.value) || 1));
  seed.value = String(s);
  world = new SuitorWorld({ seed: s, randomMate: control.checked });
  skipTo = 0;
}

function frame(): void {
  if (skipTo > world.step) {
    const until = performance.now() + 30;
    while (world.step < skipTo && performance.now() < until) for (let k = 0; k < 200 && world.step < skipTo; k++) world.stepOnce();
  } else if (running) for (let k = Number(speed.value); k > 0; k--) world.stepOnce();
  const side = Math.round(canvas.clientWidth * devicePixelRatio);
  if (canvas.width !== side) { canvas.width = side; canvas.height = side; }
  drawWorld(g, world, 0, 0, side);
  const c = world.census();
  const suitors = world.animals.filter((a) => a.sex === SUITOR);
  el('step').textContent = world.step.toLocaleString('en-US');
  el('animals').textContent = `${c.animals} (${c.suitors} suitors)`;
  el('crest').textContent = suitors.length ? (suitors.reduce((n, a) => n + a.crest, 0) / suitors.length).toFixed(1) : '0';
  el('residual').textContent = String(c.residual);
  skip.textContent = skipTo > world.step ? `Skipping… ${Math.round((skipTo - world.step) / 1000)}k to go` : 'Skip 100,000 steps';
  pause.textContent = running ? 'Pause' : 'Play';
  requestAnimationFrame(frame);
}

el('restart').onclick = restart;
control.onchange = restart;
seed.onchange = restart;
pause.onclick = () => { running = !running; };
skip.onclick = () => { skipTo = Math.max(world.step, skipTo) + 100_000; };
restart();
requestAnimationFrame(frame);
