import { drawDesert } from './draw.ts';
import { BarchanWorld } from './kernel.ts';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = el<HTMLCanvasElement>('desert');
const g = canvas.getContext('2d')!;
const seed = el<HTMLInputElement>('seed'), pause = el<HTMLButtonElement>('pause'), control = el<HTMLInputElement>('control');

/** Settings can be given in the address, as ?set={"depth100":200}, to look at what a tool ran. */
const given = (() => {
  try { return JSON.parse(new URLSearchParams(location.search).get('set') ?? '{}') as Record<string, number>; } catch { return {}; }
})();

let world: BarchanWorld;
let running = true;

function restart(): void {
  const s = Math.max(1, Math.floor(Number(seed.value) || 1));
  seed.value = String(s);
  world = new BarchanWorld({ ...given, seed: s, copyFrom: control.checked ? 'elsewhere' : 'touching' });
}

function frame(): void {
  if (running) {
    const until = performance.now() + 12;
    while (performance.now() < until) world.run(2000);
  }
  const wide = Math.round(canvas.clientWidth * devicePixelRatio);
  if (canvas.width !== wide) { canvas.width = wide; canvas.height = Math.round((wide * world.cfg.height) / world.cfg.width); }
  drawDesert(g, world, canvas.width, canvas.height);
  el('step').textContent = world.step.toLocaleString('en-US');
  el('sweeps').textContent = Math.floor(world.step / world.cells).toLocaleString('en-US');
  pause.textContent = running ? 'Pause' : 'Play';
  requestAnimationFrame(frame);
}

el('restart').onclick = restart;
control.onchange = restart;
seed.onchange = restart;
pause.onclick = () => { running = !running; };
restart();
requestAnimationFrame(frame);
