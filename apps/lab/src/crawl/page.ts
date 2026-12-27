import { drawWorld, type View } from './draw.ts';
import { type Body, CrawlWorld } from './kernel.ts';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = el<HTMLCanvasElement>('sea');
const g = canvas.getContext('2d')!;
const seed = el<HTMLInputElement>('seed'), speed = el<HTMLSelectElement>('speed'), place = el<HTMLInputElement>('place');
const pause = el<HTMLButtonElement>('pause'), follow = el<HTMLButtonElement>('follow'), skip = el<HTMLButtonElement>('skip');

let world: CrawlWorld;
let running = true;
let skipTo = 0;
let followed: number | null = null;
const view: View = { at: 20, across: 28 };
/** Where each body was a while ago, to say how many travel. The world itself does not know. A body settling into its shape
 *  can shift by half a unit, so travelling means more than one. */
let mark = { step: 0, at: new Map<number, number>() };
/** How far each went over the last whole stretch. */
let gone = new Map<number, number>();
let travelling = '…';

function restart(): void {
  const s = Math.max(1, Math.floor(Number(seed.value) || 1));
  seed.value = String(s);
  world = new CrawlWorld({ seed: s });
  skipTo = 0; followed = null; travelling = '…';
  mark = { step: 0, at: new Map() }; gone = new Map();
}

function step(): void {
  world.stepOnce();
  if (world.step - mark.step < 2000) return;
  gone = new Map();
  for (const b of world.bodies) { const was = mark.at.get(b.id); if (was !== undefined) gone.set(b.id, Math.abs(b.middle() - was)); }
  const n = [...gone.values()].filter((d) => d > 1).length;
  travelling = `${n} of ${world.bodies.length}`;
  mark = { step: world.step, at: new Map(world.bodies.map((b) => [b.id, b.middle()])) };
}

function frame(): void {
  if (skipTo > world.step) {
    const until = performance.now() + 30;
    while (world.step < skipTo && performance.now() < until) for (let k = 0; k < 20 && world.step < skipTo; k++) step();
  } else if (running) for (let k = Number(speed.value); k > 0; k--) step();
  const body: Body | undefined = followed === null ? undefined : world.bodies.find((b) => b.id === followed);
  if (body) {
    view.at += (body.middle() - view.at) * 0.1;
    if (Math.abs(body.middle() - view.at) > view.across) view.at = body.middle();
    place.value = String(((view.at % world.cfg.width) + world.cfg.width) % world.cfg.width);
  } else followed = null;
  const wide = Math.round(canvas.clientWidth * devicePixelRatio);
  if (canvas.width !== wide) { canvas.width = wide; canvas.height = Math.round(wide * 0.4); }
  drawWorld(g, world, view, canvas.width, canvas.height);
  el('step').textContent = world.step.toLocaleString('en-US');
  el('bodies').textContent = String(world.bodies.length);
  el('travel').textContent = travelling;
  skip.textContent = skipTo > world.step ? `Skipping… ${Math.round((skipTo - world.step) / 1000)}k to go` : 'Skip 100,000 steps';
  pause.textContent = running ? 'Pause' : 'Play';
  follow.textContent = followed === null ? 'Follow a traveller' : 'Stop following';
  requestAnimationFrame(frame);
}

el('restart').onclick = restart;
pause.onclick = () => { running = !running; };
skip.onclick = () => { skipTo = Math.max(world.step, skipTo) + 100_000; };
place.oninput = () => { followed = null; view.at = Number(place.value); };
follow.onclick = () => {
  if (followed !== null) { followed = null; return; }
  const far = (b: Body) => gone.get(b.id) ?? 0;
  const top = [...world.bodies].sort((a, b) => far(b) - far(a))[0];
  followed = top && far(top) > 1 ? top.id : null; // nobody travels yet
};
restart();
place.max = String(world!.cfg.width);
requestAnimationFrame(frame);
