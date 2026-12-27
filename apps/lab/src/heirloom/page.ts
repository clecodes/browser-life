import { drawWorld } from './draw.ts';
import { HeirloomWorld } from './kernel.ts';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = el<HTMLCanvasElement>('tank');
const g = canvas.getContext('2d')!;
const seed = el<HTMLInputElement>('seed'), control = el<HTMLInputElement>('control'), speed = el<HTMLSelectElement>('speed');
const pause = el<HTMLButtonElement>('pause'), skip = el<HTMLButtonElement>('skip');

let world: HeirloomWorld;
let running = true;
let skipTo = 0;

function restart(): void {
  const s = Math.max(1, Math.floor(Number(seed.value) || 1));
  seed.value = String(s);
  world = new HeirloomWorld({ seed: s, control: control.checked });
  skipTo = 0;
}

let tick = 0;
function frame(): void {
  if (skipTo > world.step) {
    const until = performance.now() + 30;
    while (world.step < skipTo && performance.now() < until) for (let k = 0; k < 50 && world.step < skipTo; k++) world.stepOnce();
  } else if (running) {
    // "slow" is one step every third picture, so a stone can be followed across the tank.
    const n = Number(speed.value);
    if (n >= 1) for (let k = 0; k < n; k++) world.stepOnce();
    else if (tick++ % Math.round(1 / n) === 0) world.stepOnce();
  }
  const size = Math.round(canvas.clientWidth * devicePixelRatio);
  if (canvas.width !== size) { canvas.width = size; canvas.height = size; }
  drawWorld(g, world, size);
  el('step').textContent = world.step.toLocaleString('en-US');
  el('animals').textContent = String(world.animals.length);
  el('births').textContent = world.births.toLocaleString('en-US');
  el('crushed').textContent = world.crushed.toLocaleString('en-US');
  skip.textContent = skipTo > world.step ? `Skipping… ${Math.ceil((skipTo - world.step) / 1000)}k to go` : 'Skip 20,000 steps';
  pause.textContent = running ? 'Pause' : 'Play';
  requestAnimationFrame(frame);
}

el('restart').onclick = restart;
control.onchange = restart;
pause.onclick = () => { running = !running; };
skip.onclick = () => { skipTo = Math.max(world.step, skipTo) + 20_000; };
restart();
requestAnimationFrame(frame);
