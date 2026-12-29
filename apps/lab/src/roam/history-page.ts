import { ancestry, chapterOf, chapters, grow, mutation, points, position, type Recording } from './history.ts';
import type { GrowthFrame } from './alone.ts';
import dataUrl from './seed2.json?url';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const fmt = (n: number) => n.toLocaleString('en-US');
const button = (id: string) => el<HTMLButtonElement>(id);
const world = el<HTMLCanvasElement>('world');
const timeline = el<HTMLInputElement>('timeline');
const growth = el<HTMLInputElement>('growth');
const bodyList = el<HTMLSelectElement>('body');

function bounds(cells: number[][]) {
  const xs = cells.map(c => c[0]), ys = cells.map(c => c[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x + 1, h: Math.max(...ys) - y + 1 };
}

// Both growth pictures share a grid, so the same row and column always describe the same position.
function describeOutline(cells: number[][], box: ReturnType<typeof bounds>) {
  const rows = Array.from({ length: box.h }, () => [] as number[]);
  for (const [x, y] of cells) rows[y - box.y].push(x - box.x + 1);
  const occupied = rows.map((cols, i) => cols.length
    ? 'Row ' + (i + 1) + ', ' + (cols.length === 1 ? 'column ' : 'columns ') + cols.sort((a, b) => a - b).join(', ')
    : '').filter(Boolean);
  return 'Founder in row ' + (1 - box.y) + ', column ' + (1 - box.x) + '. ' + occupied.join('. ') + '.';
}

function draw(canvas: HTMLCanvasElement, cells: number[][], colour: string, box = bounds(cells), dot = false) {
  const g = canvas.getContext('2d')!;
  const unit = Math.floor(Math.min(canvas.width / (box.w + 0.6), canvas.height / (box.h + 0.6)));
  const x0 = (canvas.width - unit * box.w) / 2 - box.x * unit;
  const y0 = (canvas.height - unit * box.h) / 2 - box.y * unit;
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = colour;
  const gap = unit * 0.044;
  for (const [x, y] of cells) {
    g.beginPath();
    g.roundRect(x0 + x * unit + gap, y0 + y * unit + gap, unit - gap * 2, unit - gap * 2, unit * 0.15);
    g.fill();
  }
  if (dot) {
    g.fillStyle = '#12211b';
    g.beginPath();
    g.arc(x0 + 0.5 * unit, y0 + 0.5 * unit, 0.12 * unit, 0, Math.PI * 2);
    g.fill();
  }
}

function thumbnail(cells: number[][], colour: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  draw(canvas, cells, colour);
  return canvas;
}

function tank(record: Recording, frame: number, selected: number) {
  const g = world.getContext('2d')!;
  g.fillStyle = '#070f0d';
  g.fillRect(0, 0, world.width, world.height);
  const scale = world.width / record.size;
  const bodies = record.frames[frame];
  let count = 0;
  const choices = bodies.map((body, i) => {
    const shape = chapters[chapterOf(body, record.size)];
    g.fillStyle = shape?.colour ?? '#83938e';
    for (const tile of body.slice(1)) {
      g.fillRect((tile % record.size) * scale, Math.floor(tile / record.size) * scale, scale - 1, scale - 1);
      count++;
    }
    return new Option('#' + (i + 1) + ' · ' + (shape?.name ?? fmt(body.length - 1) + ' cells') + ' · Plan ' + body[0], String(i));
  });
  g.strokeStyle = '#ffd078';
  g.lineWidth = 4;
  const tiles = bodies[selected].slice(1);
  // Draw a halo at each visible piece of a body that crosses the boundary.
  const marked = new Set<string>();
  for (const tile of tiles) {
    const x = tile % record.size, y = Math.floor(tile / record.size);
    const local = tiles.map(t => [t % record.size, Math.floor(t / record.size)])
      .filter(([u, v]) => Math.abs(u - x) < 32 && Math.abs(v - y) < 32);
    const b = bounds(local);
    const corner = b.x + ',' + b.y;
    if (marked.has(corner)) continue;
    marked.add(corner);
    g.beginPath();
    g.roundRect(b.x * scale - 10, b.y * scale - 10, b.w * scale + 20, b.h * scale + 20, 10);
    g.stroke();
  }
  bodyList.replaceChildren(...choices);
  bodyList.selectedIndex = selected;
  el('population').textContent = fmt(bodies.length) + ' bodies · ' + fmt(count) + ' cells';
  el('time').textContent = 'Step ' + fmt(frame * record.interval);
}

function start(record: Recording) {
  el('loading').hidden = true;
  el('viewer').hidden = false;
  let state = position(record, location.hash);
  let playback = 0, regrowing = 0;
  const genes = (id: number) => record.plans[id].slice(2);
  const cache = new Map<number, ReturnType<typeof grow>>();
  const first = new Map<number, string>();
  record.frames.forEach((bodies, frame) => bodies.forEach(([id], body) => {
    if (!first.has(id)) first.set(id, '#frame=' + frame + '&body=' + body + '&edge=' + (ancestry(record, id).length - 1));
  }));
  function sample(id: number) {
    if (!cache.has(id)) cache.set(id, grow(genes(id)));
    return cache.get(id)!;
  }
  function stop() {
    clearInterval(playback);
    playback = 0;
    button('play').textContent = 'Play';
  }
  // A tick replaces the ancestry buttons, sighting link and body choices.
  el('line').closest('section')!.addEventListener('focusin', stop);
  bodyList.addEventListener('focus', stop);
  function stopGrowth() {
    clearInterval(regrowing);
    button('grow').textContent = 'Regrow';
    regrowing = 0;
  }
  function save() {
    const { frame, body, edge, undo } = state;
    history.replaceState(null, '', '#frame=' + frame + '&body=' + body + '&edge=' + edge + (undo ? '&undo=1' : ''));
    button('share').textContent = 'Copy link';
  }
  function compare() {
    stopGrowth();
    const { line, edge, undo } = state;
    const id = line[edge], parent = line[edge - 1];
    const edit = parent ? mutation(genes(parent), genes(id)) : null;
    const left = sample(parent ?? id);
    const right = edit && undo ? grow(edit.reverted) : sample(id);
    const same = JSON.stringify(left.form.cells) === JSON.stringify(right.form.cells);
    el('when').textContent = parent ? 'Step ' + fmt(record.plans[id][1]) : 'Step 0';
    const sighting = first.get(id);
    if (sighting) {
      const link = document.createElement('a');
      link.href = sighting;
      link.textContent = 'See plan ' + id + ' in its first recorded snapshot →';
      el('first').replaceChildren(link);
    } else {
      el('first').textContent = 'This plan was copied between snapshots. No body carrying it was caught on film.';
    }
    el('field').textContent = edit ? 'Mode ' + edit.mode + ' · ' + edit.field : 'Founder plan';
    el('change').textContent = edit ? edit.before + ' → ' + edit.after : 'A two-by-four brick';
    el('effect').textContent = !edit ? 'This is the starting plan for every family in this run.'
      : undo ? 'With the original instruction restored, the child grows the parent’s outline.'
      : same ? 'This edit leaves the final outline unchanged here.' : 'This edit changes the outline when grown alone.';
    button('undo').disabled = !parent;
    button('undo').textContent = undo ? 'Redo mutation' : 'Undo mutation';
    button('prev').disabled = !parent;
    button('next').disabled = edge === line.length - 1;
    const lineBox = el('line');
    [...lineBox.children].forEach((node, i) => node.setAttribute('aria-current', String(i === edge)));

    const stages = [...new Set([...left.frames, ...right.frames].map(f => f.step))].sort((a, b) => a - b);
    const box = bounds([...left.frames.at(-1)!.cells, ...right.frames.at(-1)!.cells]);
    function picture(side: string, title: string, frames: GrowthFrame[], colour: string, capped: boolean) {
      const cells = frames.findLast(f => f.step <= stages[Number(growth.value)])!.cells;
      const figure = el(side);
      figure.querySelector('figcaption')!.textContent = title;
      const canvas = figure.querySelector('canvas')!;
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', describeOutline(cells, box));
      draw(canvas, cells, colour, box, true);
      const count = cells.length + (cells.length === 1 ? ' cell' : ' cells') + (capped && cells.length === 32 ? ' · capped' : '');
      figure.querySelector('span')!.textContent = count;
      return title + ', ' + count;
    }
    function paint() {
      const before = picture('before', parent ? 'Parent · ' + parent : 'Founder', left.frames, '#a9c9fb', left.form.capped);
      const after = picture('after', undo ? 'Restored' : parent ? 'Child · ' + id : 'Copy', right.frames, '#97e5bc', right.form.capped);
      growth.setAttribute('aria-valuetext', 'Step ' + stages[Number(growth.value)] + '. ' + before + '. ' + after + '.');
    }
    growth.max = String(stages.length - 1);
    growth.value = growth.max;
    button('grow').disabled = growth.disabled = stages.length === 1;
    growth.oninput = () => { stop(); stopGrowth(); paint(); };
    button('grow').onclick = () => {
      stop();
      if (regrowing) { stopGrowth(); return; }
      growth.value = '0';
      paint();
      button('grow').textContent = 'Pause';
      regrowing = window.setInterval(() => {
        growth.stepUp();
        paint();
        if (growth.value === growth.max) stopGrowth();
      }, 400);
    };
    paint();
    save();
  }

  function jump(edge: number) {
    stop();
    state.edge = edge;
    state.undo = false;
    compare();
  }
  function render() {
    const { frame, body, line } = state;
    timeline.value = String(frame);
    timeline.setAttribute('aria-valuetext', 'Step ' + fmt(frame * record.interval));
    tank(record, frame, body);
    [...el('chapters').children].forEach((node, i) => node.setAttribute('aria-current', String(frame * record.interval === chapters[i].step)));
    el('count').textContent = (line.length - 1) + (line.length === 2 ? ' mutation' : ' mutations');
    const cells = record.frames[frame][body].length - 1;
    const observed = cells + (cells === 1 ? ' cell' : ' cells');
    el('selection').textContent = 'Body #' + (body + 1) + ' carries plan ' + line.at(-1) + ' · ' + observed + ' in the tank. '
      + (line.length === 1 ? 'Its plan is still the original brick.' : 'Pick a copy to compare it with its parent.');
    el('line').replaceChildren(...line.map((id, i) => {
      const item = document.createElement('button');
      item.setAttribute('aria-label', (i ? 'Plan ' + id : 'Founder') + ', ' + sample(id).form.cells.length + ' cells');
      item.append(thumbnail(sample(id).frames.at(-1)!.cells, '#d4dfd7'), i ? String(id) : 'Founder');
      item.onclick = () => jump(i);
      return item;
    }));
    compare();
  }
  function seek(frame: number, body?: number) {
    state = position(record, '#frame=' + frame + (body === undefined ? '' : '&body=' + body));
    // Open on the last edit that changed the shape. Silent copies are still in the strip.
    state.edge = lastChange();
    render();
  }
  function lastChange() {
    for (let i = state.line.length - 1; i > 0; i--) {
      if (JSON.stringify(sample(state.line[i]).form.cells) !== JSON.stringify(sample(state.line[i - 1]).form.cells)) return i;
    }
    return state.line.length - 1;
  }
  chapters.forEach(c => {
    const item = document.createElement('button');
    const label = document.createElement('span');
    const step = document.createElement('small');
    step.textContent = 'Step ' + fmt(c.step);
    label.append(c.name, step);
    item.append(thumbnail(points(c.art), c.colour), label);
    item.onclick = () => { stop(); seek(c.step / record.interval); };
    el('chapters').append(item);
  });
  timeline.max = String(record.frames.length - 1);
  timeline.oninput = () => { stop(); seek(Number(timeline.value)); };
  bodyList.onchange = () => { stop(); seek(state.frame, bodyList.selectedIndex); };
  world.onclick = e => {
    stop();
    const rect = world.getBoundingClientRect();
    const x = (e.clientX - rect.left) * record.size / rect.width;
    const y = (e.clientY - rect.top) * record.size / rect.height;
    let best = 2.5, pick = -1;
    record.frames[state.frame].forEach((b, i) => {
      for (const tile of b.slice(1)) {
        const d = Math.hypot(tile % record.size + 0.5 - x, Math.floor(tile / record.size) + 0.5 - y);
        if (d < best) { best = d; pick = i; }
      }
    });
    if (pick >= 0) seek(state.frame, pick);
  };
  button('prev').onclick = () => jump(state.edge - 1);
  button('next').onclick = () => jump(state.edge + 1);
  button('undo').onclick = () => { stop(); state.undo = !state.undo; compare(); };
  button('play').onclick = () => {
    if (playback) { stop(); return; }
    stopGrowth();
    if (state.frame === record.frames.length - 1) seek(0);
    button('play').textContent = 'Pause';
    playback = window.setInterval(() => {
      seek(state.frame + 1);
      if (state.frame === record.frames.length - 1) stop();
    }, 450);
  };
  button('share').onclick = async () => {
    stop();
    try {
      await navigator.clipboard.writeText(location.href);
      button('share').textContent = 'Copied';
    } catch { button('share').textContent = 'Copy the address bar'; }
  };
  function restore() {
    stop();
    state = position(record, location.hash);
    if (!new URLSearchParams(location.hash.slice(1)).has('edge')) state.edge = lastChange();
    render();
  }
  window.onhashchange = restore;
  restore();
}

fetch(dataUrl).then(async response => {
  if (!response.ok) throw new Error('Recording unavailable');
  start(await response.json());
}).catch(error => {
  el('loading').hidden = false;
  el('loading').textContent = 'Could not load the recording. ' + error.message;
});
