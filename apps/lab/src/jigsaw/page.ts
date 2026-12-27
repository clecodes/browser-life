import { CHOSEN } from './chosen.ts';
import { drawSheet, type Pull } from './draw.ts';
import { JigsawWorld } from './kernel.ts';
import { edges, generation, strength } from './readout.ts';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = el<HTMLCanvasElement>('sheet');
const g = canvas.getContext('2d')!;
const seed = el<HTMLInputElement>('seed'), control = el<HTMLInputElement>('control'), speed = el<HTMLSelectElement>('speed');
const pause = el<HTMLButtonElement>('pause'), skip = el<HTMLButtonElement>('skip');

let world: JigsawWorld;
let running = true;
let skipTo = 0;
/** The last pull is drawn for a few sweeps, growing along its route as far as it reaches. */
let shown: { at: number; pull: Pull } | null = null;
let read = { step: -1, text: ['…', '…', '…'] };

function restart(): void {
  const s = Math.max(1, Math.floor(Number(seed.value) || 1));
  seed.value = String(s);
  world = new JigsawWorld({ ...CHOSEN, seed: s, control: control.checked });
  skipTo = 0; shown = null; read = { step: -1, text: ['…', '…', '…'] };
}

function step(): void {
  world.stepOnce();
  const t = world.last;
  if (t && t.step === world.step && t.cost >= 0) shown = { at: world.step, pull: { path: t.path, upto: Math.min(t.cost, t.pull) } };
  // Read the sheet just before a pull, when the last wound has closed.
  if (world.step % 250 === 249) {
    const s = strength(world);
    read = { step: world.step, text: [`${s.mean.toFixed(0)}%`, edges(world).middle.toFixed(2), String(generation(world))] };
  }
}

function frame(): void {
  if (skipTo > world.step) {
    const until = performance.now() + 30;
    while (world.step < skipTo && performance.now() < until) step();
  } else if (running) for (let k = Number(speed.value); k > 0; k--) step();
  const side = Math.round(canvas.clientWidth * devicePixelRatio);
  if (canvas.width !== side) { canvas.width = side; canvas.height = side; }
  const age = shown ? world.step - shown.at : 99;
  drawSheet(g, world, 0, 0, side, shown && age < 24 ? { path: shown.pull.path, upto: Math.round((shown.pull.upto * Math.min(1, (age + 1) / 8))) } : undefined);
  el('step').textContent = world.step.toLocaleString('en-US');
  el('cells').textContent = String(world.ids().length);
  el('tears').textContent = `${world.opened.toLocaleString('en-US')} of ${world.tears.toLocaleString('en-US')}`;
  el('strength').textContent = read.text[0];
  el('wavy').textContent = read.text[1];
  el('gen').textContent = read.text[2];
  skip.textContent = skipTo > world.step ? `Skipping… ${Math.ceil((skipTo - world.step) / 1000)}k to go` : 'Skip 10,000 sweeps';
  pause.textContent = running ? 'Pause' : 'Play';
  requestAnimationFrame(frame);
}

el('restart').onclick = restart;
control.onchange = restart;
pause.onclick = () => { running = !running; };
skip.onclick = () => { skipTo = Math.max(world.step, skipTo) + 10_000; };
restart();
requestAnimationFrame(frame);
