import { drawWorld } from './draw.ts';
import { LensWorld } from './kernel.ts';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = el<HTMLCanvasElement>('tank');
const g = canvas.getContext('2d')!;
const seed = el<HTMLInputElement>('seed'), straight = el<HTMLInputElement>('straight'), speed = el<HTMLSelectElement>('speed');
const pause = el<HTMLButtonElement>('pause'), skip = el<HTMLButtonElement>('skip');

let world: LensWorld;
let running = true;
let skipTo = 0;

function restart(): void {
  const s = Math.max(1, Math.floor(Number(seed.value) || 1));
  seed.value = String(s);
  // The settings the screen picked on seeds 5 and 6, the ones the saved runs used.
  world = new LensWorld({ seed: s, straight: straight.checked, gain: 32, leak: 48 });
  skipTo = 0;
}

function frame(): void {
  if (skipTo > world.step) {
    const until = performance.now() + 30;
    while (world.step < skipTo && performance.now() < until) for (let k = 0; k < 16 && world.step < skipTo; k++) world.stepOnce();
  } else if (running) for (let k = Number(speed.value); k > 0; k--) world.stepOnce();
  const wide = Math.round(canvas.clientWidth * devicePixelRatio);
  if (canvas.width !== wide) { canvas.width = wide; canvas.height = Math.round((wide * world.cfg.height) / world.cfg.width); }
  drawWorld(g, world, canvas.width, canvas.height);
  el('step').textContent = world.step.toLocaleString('en-US');
  el('drops').textContent = String(world.drops.length);
  skip.textContent = skipTo > world.step ? `Skipping… ${Math.round((skipTo - world.step) / 1000)}k to go` : 'Skip 50,000 steps';
  pause.textContent = running ? 'Pause' : 'Play';
  requestAnimationFrame(frame);
}

el('restart').onclick = restart;
straight.onchange = restart;
seed.onchange = restart;
pause.onclick = () => { running = !running; };
skip.onclick = () => { skipTo = Math.max(world.step, skipTo) + 50_000; };
restart();
requestAnimationFrame(frame);
