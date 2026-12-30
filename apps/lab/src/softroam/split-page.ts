import { splitWorld, SplitWatch, type Film, type Growth } from './split.ts';
import { SOFT_U as U } from './kernel.ts';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const button = (id: string) => el<HTMLButtonElement>(id);
const seed = el<HTMLSelectElement>('seed'), arm = el<HTMLSelectElement>('arm');
const growth = el<HTMLSelectElement>('growth');
const weak = el<HTMLInputElement>('weak'), scrub = el<HTMLInputElement>('scrub');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let watch: SplitWatch;
let playing = false, seeking = false, looping = false;
let last = 0, until = 0;
let target: { step: number; duration: number; daughter?: number } | undefined;
const chapters = document.querySelectorAll<HTMLButtonElement>('[data-watch]');
const colour = (side: number) => side === 1 ? 'Gold' : 'Mint';
const flashes: { x: number; y: number; end: number }[] = [];
const fmt = (n: number) => n.toLocaleString('en-US');
const status = (s: string) => { el('status').textContent = s; };

function draw(id: string, shot: ReturnType<SplitWatch['live']>, film?: Film) {
  const w = watch.world;
  const canvas = el<HTMLCanvasElement>(id);
  const g = canvas.getContext('2d')!;
  const W = canvas.width, H = canvas.height;
  g.fillStyle = '#07110f';
  g.fillRect(0, 0, W, H);
  const cells = new Map(shot.cells.map(c => [c.id, c]));
  // Unwrap around a cell at the join, or its surviving kin. Keep both pieces in view.
  const focus = shot.cells;
  const anchor = film && (cells.get(film.a) ?? cells.get(film.b) ?? focus[0]);
  let cx = w.span / 2, cy = cx, scale = W / w.span;
  if (anchor) {
    const xs = focus.map(c => w.dlt(anchor.x, c.x)), ys = focus.map(c => w.dlt(anchor.y, c.y));
    const x = Math.min(...xs), y = Math.min(...ys), dx = Math.max(...xs) - x, dy = Math.max(...ys) - y;
    cx = (anchor.x + x + dx / 2 + w.span) % w.span;
    cy = (anchor.y + y + dy / 2 + w.span) % w.span;
    scale = Math.min(W / (dx + U * 4), H / (dy + U * 4), H / (U * 10));
  }
  const X = (x: number) => W / 2 + w.dlt(cx, x) * scale;
  const Y = (y: number) => H / 2 + w.dlt(cy, y) * scale;
  const unit = U * scale;
  // A colour may now comprise several separate pieces. Highlight only the
  // one approaching its next split, including both halves at separation.
  const next = film?.later.find(e => e.generation >= 3 && e.step >= shot.step && e.step - shot.step <= 8);
  const focusIds = next && new Set(film!.later.filter(e => e.step === next.step).flatMap(e => [...e.ids]));
  if (!film) for (let t = 0; t < w.food.length; t++) if (w.food[t]) {
    g.fillStyle = 'rgba(59,139,175,' + Math.min(0.6, w.food[t] / 70) + ')';
    g.fillRect(t % w.size * unit, Math.floor(t / w.size) * unit, unit, unit);
  }
  const circle = (x: number, y: number, r: number) => {
    g.beginPath(); g.arc(x, y, unit * r, 0, 2 * Math.PI);
  };
  for (const c of shot.cells) {
    const side = film?.sides.get(c.id);
    g.globalAlpha = focusIds && !focusIds.has(c.id) ? 0.28 : 1;
    const x = X(c.x), y = Y(c.y);
    circle(x, y, 0.455);
    g.fillStyle = side === 1 ? '#ffcb75' : side === 2 ? '#8deac2' : film ? '#96a09f' : c.parent ? '#9fd9c2' : '#f5e1ad';
    g.fill();
    if (film && (c.id === film.a || c.id === film.b)) {
      circle(x, y, 0.49); g.strokeStyle = 'white'; g.lineWidth = 3; g.stroke();
    }
  }
  g.lineCap = 'round';
  for (const c of shot.cells) {
    const m = cells.get(c.parent);
    if (!m) continue;
    g.globalAlpha = focusIds && !focusIds.has(c.id) ? 0.28 : 1;
    const highlighted = film && (c.id === film.b || c.id === film.rebuilt?.daughter ||
      film.later.some(event => event.daughter === c.id && event.step - shot.step <= 12));
    g.strokeStyle = highlighted ? '#e44538' : '#256558';
    g.lineWidth = unit * (0.06 + (w.cfg.equalBonds ? 8 : c.weight) / 60);
    g.beginPath(); g.moveTo(X(c.x), Y(c.y));
    g.lineTo(X(c.x) + w.dlt(c.x, m.x) * scale, Y(c.y) + w.dlt(c.y, m.y) * scale);
    g.stroke();
  }
  g.globalAlpha = 1;
  if (!film) for (const f of flashes) {
    circle(X(f.x), Y(f.y), 0.7); g.strokeStyle = '#ff715b'; g.lineWidth = 4; g.stroke();
  }
}

function paintTank() {
  const w = watch.world, census = w.census();
  if (census.residual !== 0) throw new Error('Matter imbalance');
  draw('tank', watch.live());
  el('time').textContent = 'Step ' + fmt(w.step);
  el('ledger').textContent = fmt(census.cells) + ' cells · ' + fmt(census.bodies) + ' bodies · ' + fmt(watch.breaks)
    + ' broken joins · ' + fmt(watch.joined) + ' with two or more cells on both sides · 0 matter missing';
}

function paintFilm() {
  const f = watch.film!, shot = f.shots[Number(scrub.value)];
  draw('detail', shot, f);
  const offset = shot.step - f.step;
  const later = f.later.filter(event => event.step === shot.step && shot.phase === 'break');
  const elapsed = (offset > 0 ? '+' : '') + offset + (Math.abs(offset) === 1 ? ' step' : ' steps');
  el('offset').textContent = shot.phase === 'rebuilt' ? 'Rebuilt · same step'
    : shot.phase === 'growth' ? 'Growth · same step' : offset === 0 ? 'Break' : elapsed;
  scrub.setAttribute('aria-valuetext', el('offset').textContent!);
  function describe(side: number) {
    const cells = shot.cells.filter(c => f.sides.get(c.id) === side);
    const count = cells.length + (cells.length === 1 ? ' cell' : ' cells');
    if (offset < 0 || !cells.length) return count;
    // Without healing, each connected piece has exactly one cell with no mother link.
    const groups = cells.filter(c => !c.parent).length;
    return count + ' in ' + groups + (groups === 1 ? ' piece' : ' pieces');
  }
  const others = shot.cells.filter(c => !f.sides.get(c.id)).length;
  const summary = 'Gold ' + describe(1) + ' · Mint ' + describe(2) + (others ? ' · Grey ' + others + ' outside the two pieces' : '');
  el('detail').setAttribute('aria-label', el('offset').textContent + '. ' + summary);
  const eventText = later.map(({ side, cut, generation, initial }) => {
    const subject = generation === 2 ? colour(side) : 'Split ' + generation + ' · The highlighted '
      + colour(side).toLowerCase() + ' piece grew from ' + initial + ' to ' + (cut.left + cut.right) + ' and';
    return subject + ' split into ' + cut.left + ' and ' + cut.right
      + ' at step ' + fmt(shot.step) + '. Stretch ' + cut.extension + ', limit ' + cut.limit + '.';
  }).join(' ');
  if (eventText) el('detail').setAttribute('aria-label', summary + '. ' + eventText);
  el('detail-note').textContent = summary + '. ' + (eventText || 'At the first break, the join stretched '
    + f.cut.extension + ' units past rest. Its limit was ' + f.cut.limit + ' (average 64).');
}

function moments(f: Film) {
  const row = el('moments');
  row.replaceChildren();
  const buttons: { index: number; button: HTMLButtonElement }[] = [];
  function mark(name: string, step: number, last = false) {
    const index = last ? f.shots.findLastIndex(s => s.step === step) : f.shots.findIndex(s => s.step === step);
    if (index < 0) return;
    const b = document.createElement('button');
    b.textContent = name;
    b.onclick = () => { loop(false); scrub.value = String(index); paintFilm(); };
    buttons.push({ index, button: b });
  }
  mark('Before', f.step - 1);
  mark('Break', f.step);
  if (f.rebuilt) mark('Rebuilt', f.rebuilt.step, true);
  if (f.rebuilt?.broke && !f.later.some(e => e.daughter === f.rebuilt?.daughter)) mark('Broke again', f.rebuilt.broke);
  for (const event of f.later) {
    if (event.generation === 2) {
      mark('Before ' + colour(event.side), event.step - 1, true);
      mark(colour(event.side) + ' splits', event.step);
    } else {
      mark('Before ' + fmt(event.step), event.step - 1, true);
      mark('Split ' + event.generation + ' · ' + fmt(event.step), event.step);
    }
  }
  mark('End', f.end, true);
  for (const entry of buttons.sort((a, b) => a.index - b.index)) row.append(entry.button);
  const again = f.rebuilt ? ' It rebuilt the join at step ' + fmt(f.rebuilt.step)
    + (f.rebuilt.broke ? ' and that join broke at ' + fmt(f.rebuilt.broke) + '.' : '.') : '';
  el('origin').textContent = 'Cell ' + f.a + ' used instruction ' + f.mode + ' of plan ' + f.plan + '.' + again;
}

function loop(on: boolean) {
  looping = on;
  button('loop').textContent = on ? 'Pause replay' : 'Replay';
  last = performance.now();
}
function run(on: boolean) {
  playing = on;
  button('play').textContent = on ? 'Pause' : 'Play';
  button('step').disabled = on;
}
function search(on: boolean) {
  seeking = on;
  button('seek').textContent = on ? 'Cancel search' : 'Find a split';
  weak.disabled = on || arm.value === 'equal';
  chapters.forEach(b => { b.disabled = on; });
  button('play').disabled = on;
  run(on);
}
function reset() {
  target = undefined;
  chapters.forEach(b => b.setAttribute('aria-pressed', 'false'));
  loop(false);
  search(false);
  if (arm.value === 'equal') weak.checked = false;
  watch = new SplitWatch(splitWorld(Number(seed.value), arm.value === 'equal', growth.value as Growth));
  flashes.length = 0;
  el('replay').hidden = true;
  status('Find a split to follow both pieces up close.');
  run(!reduced);
  paintTank();
}

function advance(steps: number) {
  const w = watch.world, deadline = performance.now() + 14;
  for (let i = 0; i < steps; i++) {
    const done = watch.tick(seeking, weak.checked, target);
    for (const cut of w.events.breaks) {
      flashes.push({ x: w.x[cut.daughter], y: w.y[cut.daughter], end: performance.now() + 300 });
    }
    if (done && seeking) {
      const f = watch.film!;
      search(false);
      el('replay').hidden = false;
      scrub.max = String(f.shots.length - 1);
      scrub.value = String(reduced ? f.shots.findIndex(s => s.step === f.step) : 0);
      moments(f);
      status('Step ' + fmt(f.step) + ' · ' + f.cut.left + ' cells on one side, ' + f.cut.right + ' on the other.');
      paintFilm();
      loop(!reduced);
      break;
    }
    if (seeking && !watch.film && w.step >= until) {
      search(false);
      status(target ? 'The selected split did not occur at step ' + fmt(target.step) + '.'
        : 'No matching split in 10,000 steps. Find a split continues from here.');
      break;
    }
    if (performance.now() >= deadline) break;
  }
  while (flashes.length && flashes[0].end < performance.now()) flashes.shift();
  paintTank();
}
button('seek').onclick = () => {
  target = undefined;
  chapters.forEach(b => b.setAttribute('aria-pressed', 'false'));
  loop(false);
  watch.film = undefined;
  el('replay').hidden = true;
  search(!seeking);
  until = watch.world.step + 10000;
  status(seeking ? 'Watching for a split and recording the next 240 steps…' : 'Search cancelled.');
};
function featured(chapter: HTMLButtonElement) {
  const step = Number(chapter.dataset.watch);
  seed.value = chapter.dataset.seed!;
  growth.value = chapter.dataset.growth!;
  arm.value = chapter.dataset.arm ?? 'weighted';
  weak.checked = step === 3097;
  reset();
  button('seek').click();
  chapter.setAttribute('aria-pressed', 'true');
  target = { step, duration: Number(chapter.dataset.duration ?? 240),
    daughter: chapter.dataset.daughter ? Number(chapter.dataset.daughter) : undefined };
  until = step;
  status('Replaying seed ' + seed.value + ' to step ' + fmt(step) + '…');
}
chapters.forEach(chapter => { chapter.onclick = () => featured(chapter); });
button('play').onclick = () => run(!playing);
button('step').onclick = () => advance(1);
button('reset').onclick = growth.onchange = seed.onchange = arm.onchange = reset;
button('loop').onclick = () => loop(!looping);
scrub.oninput = () => { loop(false); paintFilm(); };
function animate(now: number) {
  if (playing) advance(seeking ? 300 : Number(el<HTMLSelectElement>('speed').value));
  else if (flashes.length && flashes[0].end < now) {
    while (flashes.length && flashes[0].end < now) flashes.shift();
    paintTank();
  }
  const shot = looping && watch.film?.shots[Number(scrub.value)];
  if (shot && now - last > (shot.phase === 'break' ? 1100 : 75)) {
    last = now;
    scrub.value = String((Number(scrub.value) + 1) % watch.film!.shots.length);
    paintFilm();
  }
  requestAnimationFrame(animate);
}
const requested = new URLSearchParams(location.search).get('watch');
const chapter = Array.from(chapters).find(b => b.dataset.watch === requested);
if (chapter) featured(chapter);
else reset();
requestAnimationFrame(animate);
