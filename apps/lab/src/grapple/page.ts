import { drawWorld, type View } from './draw.ts';
import evolved from './evolved.json';
import { outline, type Plan } from './plan.ts';
import { type Body, GrappleWorld, ready } from './world.ts';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = el<HTMLCanvasElement>('tank');
const g = canvas.getContext('2d')!;
const start = el<HTMLSelectElement>('start'), speed = el<HTMLSelectElement>('speed'), place = el<HTMLInputElement>('place');
const pause = el<HTMLButtonElement>('pause'), skip = el<HTMLButtonElement>('skip'), fight = el<HTMLButtonElement>('fight');
const groups = evolved as { name: string; seed: number; plans: Plan[] }[];
for (const [i, s] of groups.entries()) start.add(new Option(s.name, `e${i}`));

let world: GrappleWorld;
let running = true, skipTo = 0, chase = false;
let quarry: Body | null = null, bit = 0;
/** Following one body the viewer clicked, rather than whichever is fighting. */
let held = false;
const view: View = { at: 20, across: 24 };

function restart(): void {
  world?.free();
  const v = start.value, group = v.startsWith('e') ? groups[Number(v.slice(1))] : null;
  world = group ? new GrappleWorld({ seed: group.seed }, group.plans) : new GrappleWorld({ seed: Number(v) });
  skipTo = 0; quarry = null; held = false;
  place.max = String(world.cfg.width);
}

/** What a wire listens to, in words, in the order of SENSES. */
const WHEN = ['', 'on the ground', 'touching another body', 'its left side is stretched', 'its right side is stretched', 'the square before it squeezes left', 'the square before it squeezes right', 'the square before it touches something', 'its left side is tired', 'its right side is tired'];

/** Why the followed body does what it does: its working wires in words, lit while they pull. */
function explain(): void {
  const b = quarry && world.bodies.includes(quarry) ? quarry : null;
  const box = el('why');
  if (!b) { box.replaceChildren(document.createTextNode('Click a body to see what drives it.')); return; }
  const line = (text: string, on = 0) => { const d = document.createElement('div'); d.textContent = text; d.style.color = on > 0.25 ? 'var(--accent)' : ''; return d; };
  const rows = [line(`Generation ${b.generation}, ${b.triangles() / 2} of ${b.squares.length} squares left, ${b.stock} food in store. ${b.grip ? 'Biting.' : ''}`)];
  b.squares.forEach((q, s) => {
    if (!b.any(s)) return;
    for (const w of b.plan.kinds[q.kind].wires) {
      // A wire that does nothing here: too weak, a grip that is not the mouth's, or the mouth listening for a parent it has not got.
      if (Math.abs(w.w) < 0.3 || (w.to === 2 && s !== 0) || (s === 0 && w.from >= 5 && w.from <= 7)) continue;
      const verb = w.to === 2 ? (w.w > 0 ? 'bite' : 'let go') : `${w.w > 0 ? 'squeeze' : 'stretch'} its ${w.to ? 'right' : 'left'} side`;
      rows.push(line(`${s === 0 ? 'Mouth' : `Square ${s + 1}`}: ${w.from === 0 ? 'always' : `when ${WHEN[w.from]}`}, ${verb}`, Math.abs(world.hear(b, s, w.from) * w.w)));
    }
  });
  if (rows.length === 1) rows.push(line('No working wires: it lies where it falls.'));
  box.replaceChildren(...rows);
}

canvas.onclick = (e) => {
  const r = canvas.getBoundingClientRect(), unit = r.width / view.across;
  const x = view.at - view.across / 2 + (e.clientX - r.left) / unit, y = (r.height - (e.clientY - r.top)) / unit - 0.7;
  let near = 0.8; let found: Body | null = null;
  for (const b of world.bodies) for (let i = 0; i < b.at.length; i += 2) { const d = Math.hypot(b.at[i] - x, b.at[i + 1] - y); if (d < near) { near = d; found = b; } }
  quarry = found; chase = false; held = !!found;
};
function frame(): void {
  if (skipTo > world.step) {
    const until = performance.now() + 40;
    while (world.step < skipTo && performance.now() < until) world.stepOnce();
  } else if (running) {
    const until = performance.now() + 40;
    for (let k = Number(speed.value); k > 0 && performance.now() < until; k--) world.stepOnce();
  }
  if (held && quarry && world.bodies.includes(quarry)) { view.at += (quarry.mid[0] - view.at) * 0.06; place.value = String(view.at); }
  if (chase) {
    // Stay with a body until it has not bitten for a second and a half, then go to the next one that bites.
    if (quarry?.grip) bit = world.step;
    if (!quarry || !world.bodies.includes(quarry) || world.step - bit > 90) {
      const next = world.bodies.find((b) => b.grip);
      if (next) { quarry = next; bit = world.step; }
    }
    if (quarry && world.bodies.includes(quarry)) view.at += (quarry.mid[0] - view.at) * 0.06;
    place.value = String(view.at);
  }
  const wide = Math.round(canvas.clientWidth * devicePixelRatio);
  if (canvas.width !== wide) { canvas.width = wide; canvas.height = Math.round(wide * 0.36); }
  drawWorld(g, world, view, canvas.width, canvas.height);
  el('step').textContent = world.step.toLocaleString('en-US');
  el('bodies').textContent = String(world.bodies.length);
  el('shapes').textContent = String(new Set(world.bodies.map((b) => outline(b.squares))).size);
  el('biting').textContent = String(world.bodies.filter((b) => b.grip).length);
  el('wounded').textContent = String(world.bodies.filter((b) => b.lost).length);
  skip.textContent = skipTo > world.step ? `Skipping… ${(skipTo - world.step).toLocaleString('en-US')} to go` : 'Skip 5,000 steps';
  explain();
  pause.textContent = running ? 'Pause' : 'Play';
  fight.textContent = chase ? 'Stop following' : 'Follow a fight';
  requestAnimationFrame(frame);
}

await ready();
el('restart').onclick = restart;
start.onchange = restart;
pause.onclick = () => { running = !running; };
skip.onclick = () => { skipTo = Math.max(world.step, skipTo) + 5000; };
fight.onclick = () => { chase = !chase; quarry = null; held = false; };
place.oninput = () => { chase = held = false; view.at = Number(place.value); };
start.selectedIndex = groups.length ? start.options.length - groups.length : 0;
restart();
Object.assign(window, { grapple: { get world() { return world; } } });
requestAnimationFrame(frame);
