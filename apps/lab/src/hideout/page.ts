import { drawWorld } from './draw.ts';
import { HideoutWorld, PLAIN } from './kernel.ts';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = el<HTMLCanvasElement>('world');
const g = canvas.getContext('2d')!;
const seed = el<HTMLInputElement>('seed'), speed = el<HTMLSelectElement>('speed'), control = el<HTMLSelectElement>('control'), kind = el<HTMLSelectElement>('kind');
const pause = el<HTMLButtonElement>('pause'), skip = el<HTMLButtonElement>('skip'), ground = el<HTMLButtonElement>('ground');

const LAYOUTS = [0, 1, 2, PLAIN];
const LAYOUT_NAMES = ['home', 'moved one band along', 'moved two bands along', 'plain'];
let world: HideoutWorld;
let running = true;
let skipTo = 0;
/** Counts at the start of the current stretch of 1,000 strikes, and the readout from the stretch before. */
let mark = { catches: 0, misses: 0, touches: 0 };
let caught = '…', blind = '…';

function restart(): void {
  const s = Math.max(1, Math.floor(Number(seed.value) || 1));
  seed.value = String(s);
  // Woven ground with a nearly whole skin is the world the full runs used. Rough ground is the first design, as screened.
  const ground = kind.value === 'rough' ? { ground: 'rough' as const, minSkin: 226 } : { ground: 'woven' as const, minSkin: 400 };
  world = new HideoutWorld({ ...ground, seed: s, control: control.value === 'lot' });
  skipTo = 0; caught = '…'; blind = '…';
  mark = { catches: 0, misses: 0, touches: 0 };
}

function step(): void {
  world.stepOnce();
  const strikes = world.catches + world.misses - mark.catches - mark.misses;
  if (strikes < 1000) return;
  caught = String(world.catches - mark.catches);
  blind = String(Math.round((world.touches - mark.touches) / world.cfg.glances));
  mark = { catches: world.catches, misses: world.misses, touches: world.touches };
}

function frame(): void {
  if (skipTo > world.step) {
    const until = performance.now() + 30;
    while (world.step < skipTo && performance.now() < until) for (let k = 0; k < 20 && world.step < skipTo; k++) step();
  } else if (running) for (let k = Number(speed.value); k > 0; k--) step();
  drawWorld(g, world, canvas.width, canvas.height);
  el('step').textContent = world.step.toLocaleString('en-US');
  el('animals').textContent = String(world.living);
  el('caught').textContent = caught;
  el('blind').textContent = blind;
  el('layout').textContent = LAYOUT_NAMES[LAYOUTS.indexOf(world.layout)];
  skip.textContent = skipTo > world.step ? `Skipping… ${Math.ceil((skipTo - world.step) / 1000)}k to go` : 'Skip 20,000 strikes';
  pause.textContent = running ? 'Pause' : 'Play';
  requestAnimationFrame(frame);
}

el('restart').onclick = restart;
control.onchange = restart;
kind.onchange = restart;
seed.onchange = restart;
pause.onclick = () => { running = !running; };
skip.onclick = () => { skipTo = Math.max(world.step, skipTo) + 20_000; };
ground.onclick = () => { world.setLayout(LAYOUTS[(LAYOUTS.indexOf(world.layout) + 1) % LAYOUTS.length]); };
restart();
requestAnimationFrame(frame);
