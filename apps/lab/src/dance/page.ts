import { drawMeadow } from './draw.ts';
import { DanceWorld } from './kernel.ts';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = el<HTMLCanvasElement>('meadow');
const g = canvas.getContext('2d')!;
const seed = el<HTMLInputElement>('seed'), speed = el<HTMLSelectElement>('speed'), control = el<HTMLInputElement>('control');
const pause = el<HTMLButtonElement>('pause'), skip = el<HTMLButtonElement>('skip');

let world: DanceWorld;
let running = true;
let skipTo = 0;

function restart(): void {
  const s = Math.max(1, Math.floor(Number(seed.value) || 1));
  seed.value = String(s);
  world = new DanceWorld({ seed: s, control: control.checked });
  skipTo = 0;
}

function frame(): void {
  if (skipTo > world.step) {
    const until = performance.now() + 30;
    while (world.step < skipTo && performance.now() < until) for (let k = 0; k < 200 && world.step < skipTo; k++) world.stepOnce();
  } else if (running) for (let k = Number(speed.value); k > 0; k--) world.stepOnce();
  const wide = Math.round(canvas.clientWidth * devicePixelRatio);
  if (canvas.width !== wide) { canvas.width = wide; canvas.height = wide; }
  drawMeadow(g, world, canvas.width, canvas.height);
  el('step').textContent = world.step.toLocaleString('en-US');
  el('learned').textContent = world.learned.toLocaleString('en-US');
  skip.textContent = skipTo > world.step ? `Skipping… ${Math.round((skipTo - world.step) / 1000)}k to go` : 'Skip 100,000 steps';
  pause.textContent = running ? 'Pause' : 'Play';
  requestAnimationFrame(frame);
}

el('restart').onclick = restart;
control.onchange = restart;
pause.onclick = () => { running = !running; };
skip.onclick = () => { skipTo = Math.max(world.step, skipTo) + 100_000; };
restart();
requestAnimationFrame(frame);
