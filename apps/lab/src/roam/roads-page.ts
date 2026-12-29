/** /roam/roads/: the map of every plan between the brick and the arrowhead, a road walker and a small live tank. */
import type { GrowthFrame } from './alone.ts';
import { grow } from './history.ts';
import { bitsOf, planAt, type Body, type DetourStep, type Roads } from './roads.ts';
import { aloneLabel, choose, evolvedOrder, formatHash, layout, maskOf, parseHash, roadLine, roadMasks, START, type State,
  stepWords, trouble, undo, valleyRoad, worldFor, worldLabel } from './roads-view.ts';
import type { RoadsFromWorker, RoadsToWorker } from './roads.worker.ts';
import type { TankState } from './roads-tank.ts';
import dataUrl from './roads.json?url';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const button = (id: string) => el<HTMLButtonElement>(id);
const fmt = (n: number) => n.toLocaleString('en-US');
const pct = (share: number) => (share > 0 && share < 0.005 ? '<1%' : Math.round(share * 100) + '%');
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = '') => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
const COLOUR = { fine: '#97e5bc', runaway: '#f28b6f', sterile: '#9aa8e8' };

function bounds(cells: number[][]) {
  const xs = cells.map(c => c[0]), ys = cells.map(c => c[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x + 1, h: Math.max(...ys) - y + 1 };
}

function draw(canvas: HTMLCanvasElement, cells: number[][], colour: string, box = bounds(cells), dot = false) {
  const g = canvas.getContext('2d')!;
  const unit = Math.floor(Math.min(canvas.width / (box.w + 0.3), canvas.height / (box.h + 0.3)));
  const x0 = (canvas.width - unit * box.w) / 2 - box.x * unit;
  const y0 = (canvas.height - unit * box.h) / 2 - box.y * unit;
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = colour;
  const gap = unit * 0.05;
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

function thumbnail(body: Body, size = 64) {
  const canvas = make('canvas');
  canvas.width = canvas.height = size;
  canvas.setAttribute('aria-hidden', 'true');
  draw(canvas, body.cells, COLOUR[trouble(body)]);
  return canvas;
}

const KIND = {
  brick: 'Scored as the brick’s kind (the outlines may still differ).',
  arrowhead: 'Scored as the arrowhead’s kind.',
  neither: 'Neither the brick’s kind nor the arrowhead’s.',
};

/** One plan on the road being walked. */
interface Stop { mask: number; body: number; plan: number[]; onMap: boolean; detour: DetourStep | null }

function start(data: Roads) {
  el('loading').hidden = true;
  el('viewer').hidden = false;
  let state: State = parseHash(location.hash, data);
  let regrowing = 0;
  const grown = new Map<string, ReturnType<typeof grow>>();
  const sample = (plan: number[]) => {
    const key = plan.join();
    if (!grown.has(key)) grown.set(key, grow(plan));
    return grown.get(key)!;
  };
  const max = data.source.maxBody;
  const name = (mask: number) => mask === 0 ? 'The brick' : mask === 63 ? 'The arrowhead'
    : 'Plan with edits to modes ' + bitsOf(mask).map(b => data.edits[b].mode).join(', ');

  function stops(): Stop[] {
    if (state.detour === null) {
      return roadMasks(state.order).map(mask => ({ mask, body: data.nodes[mask].body, plan: data.nodes[mask].plan, onMap: true, detour: null }));
    }
    return data.detours.shown[state.detour].steps.map(s => ({
      mask: s.mask, body: s.body, plan: planAt(data, s.mask, s.outside), onMap: !s.outside, detour: s,
    }));
  }
  const evidenceOf = (stop: Stop) => worldFor(data, stop.plan, stop.body, stop.onMap ? stop.mask : null);

  // ---- The map ----
  const map = el('map');
  const at = layout(data);
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 1000 1000');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const layer = () => svg.appendChild(document.createElementNS(NS, 'g'));
  const goldLayer = layer(), edgeLayer = layer(), pathLayer = layer();
  const line = (parent: Element, from: number, to: number, cls: string) => {
    const l = document.createElementNS(NS, 'line');
    l.setAttribute('x1', String(at[from].x * 1000));
    l.setAttribute('y1', String(at[from].y * 1000));
    l.setAttribute('x2', String(at[to].x * 1000));
    l.setAttribute('y2', String(at[to].y * 1000));
    l.setAttribute('class', cls);
    parent.append(l);
    return l;
  };
  const edges = data.edges.map(e => ({ e, line: line(edgeLayer, e.from, e.to, 'edge ' + e.effect) }));
  data.evolved.masks.slice(1).forEach((mask, i) => line(goldLayer, data.evolved.masks[i], mask, 'gold'));
  map.append(svg);
  // Tab order goes column by column, top to bottom.
  const order = data.nodes.map(n => n.mask).sort((a, b) => at[a].x - at[b].x || at[a].y - at[b].y);
  const nodes: HTMLButtonElement[] = [];
  for (const mask of order) {
    const body = data.bodies[data.nodes[mask].body];
    const found = worldFor(data, data.nodes[mask].plan, data.nodes[mask].body, mask);
    const node = make('button', '', 'node ' + trouble(body));
    if (found.world !== 'not tested') node.classList.add('tested');
    if (found.world === 'same working plan') node.classList.add('same');
    node.style.left = at[mask].x * 100 + '%';
    node.style.top = at[mask].y * 100 + '%';
    node.dataset.mask = String(mask);
    const label = name(mask) + '. ' + aloneLabel(body, max) + '. ' + worldLabel(found.world) + '.';
    node.setAttribute('aria-label', label);
    node.title = label;
    node.append(thumbnail(body));
    if (mask === 0 || mask === 63) node.append(make('span', mask ? 'Arrowhead' : 'Brick', 'end'));
    node.onclick = () => go(choose(state, mask));
    nodes[mask] = node;
    map.append(node);
  }
  for (let k = 0; k <= 6; k++) el('columns').append(make('span', k === 0 ? '0 edits' : String(k)));
  el('sterile-key').hidden = !data.bodies.some(b => trouble(b) === 'sterile');

  // ---- What the whole map says ----
  const onMap = [...new Set(data.nodes.map(n => n.body))];
  el('n-bodies').textContent = String(onMap.length);
  el('t-bodies').textContent = 'different bodies among the 64 plans, in one order of cell division';
  el('orders').textContent = 'Cells that are ready together can divide in another order. Over ' + data.orders.seeds + ' such orders, '
    + data.orders.varying + ' of the 64 plans grew more than one outline, and '
    + (data.orders.flips ? data.orders.flips + ' changed between viable and not.' : 'none changed between viable and not.');
  el('n-clean').textContent = fmt(data.roads.clean);
  el('t-clean').textContent = 'of ' + fmt(data.roads.total) + ' orders of the edits stay viable all the way, grown alone';
  el('n-crossing').textContent = fmt(data.roads.crossing);
  el('t-crossing').textContent = 'cross the valley: ' + data.nodes.filter(n => !data.bodies[n.body].viable).length + ' plans grow a body that is not viable';
  const silent = data.edits.filter(e => e.effects.silent === 32).map(e => e.mode);
  const evolvedClean = data.evolved.masks.every(mask => data.bodies[data.nodes[mask].body].viable);
  el('verdict').textContent = [
    silent.length ? silent.length + ' of the six edits (modes ' + silent.join(', ') + ') change nothing here, in any combination.' : '',
    data.roads.everyRoadCrosses ? 'Every direct road crosses the valley.'
      : data.roads.crossing ? 'The valley does not wall the arrowhead off: ' + fmt(data.roads.clean) + ' direct roads walk round it.' : 'No direct road meets a valley.',
    evolvedClean ? 'Evolution’s road is one that stays viable.' : 'Evolution’s road crosses the valley.',
  ].filter(Boolean).join(' ');
  const depth = el('depth');
  depth.append(make('span', 'Orders of the edits, by how many plans on the way are in the valley', 'title'));
  const most = Math.max(...data.roads.depth);
  data.roads.depth.forEach((count, k) => {
    const bar = make('i', '', k ? '' : 'fine');
    bar.style.width = (100 * count) / most + '%';
    depth.append(make('span', k === 0 ? 'none' : String(k)), bar, make('span', fmt(count)));
  });
  el('rule').textContent = data.roads.rule;
  el('rule').hidden = !data.roads.rule;

  el('bodies-title').textContent = 'The ' + onMap.length + ' bodies (pick one to see it on the map)';
  for (const index of onMap) {
    const body = data.bodies[index];
    const having = data.nodes.filter(n => n.body === index).sort((a, b) => a.edits - b.edits || a.mask - b.mask);
    const item = make('button', '', trouble(body));
    const what = body.viable ? body.cells.length + ' cells' : body.stops ? 'cannot breed' : 'never stops';
    item.append(thumbnail(body), what, make('small', having.length + (having.length === 1 ? ' plan' : ' plans')
      + (body.kind === 'neither' ? '' : ' · ' + body.kind + ' kind')));
    item.onclick = () => go(choose(state, having[0].mask));
    el('bodies').append(item);
  }

  // ---- Longer roads ----
  el('detour-needed').textContent = data.detours.needed ? 'A detour is needed to get from the brick to the arrowhead through viable bodies.'
    : 'No detour is needed to get there through viable bodies.';
  el('detour-note').textContent = data.detours.note;
  // The note usually opens with the same answer: then say it once.
  el('detour-needed').hidden = /^(No|A) detour is needed/.test(data.detours.note);
  el('ring').textContent = 'With one outside copy error allowed on top there are ' + fmt(data.ring.plans) + ' other plans, but only '
    + fmt(data.ring.bodies) + ' different working plans. Grown alone, in one order of cell division only, ' + fmt(data.ring.viable) + ' of those are viable ('
    + fmt(data.ring.outlines) + ' different outlines), ' + fmt(data.ring.sterile) + ' cannot breed and ' + fmt(data.ring.neverStops) + ' never stop.';
  // What the living world said about the longer-road body that was tried, if one was.
  const tried = data.worlds.tests.find(t => t.mask === null);
  const luck = data.worlds.tests.find(t => t.sham);
  if (tried && luck) {
    const range = (t: typeof tried) => pct(Math.min(...t.runs.map(r => r.share))) + ' to ' + pct(Math.max(...t.runs.map(r => r.share)));
    el('ring').after(make('p', 'One longer-road body was tried among bricks. It ended with ' + range(tried) + ' of cells; bricks handed their own plan ended with '
      + range(luck) + '. Walkable grown alone is not the same as doing well in a world.'));
  }
  data.detours.shown.forEach((detour, row) => {
    const box = make('div', '', 'detour');
    const out = detour.steps.find(s => s.outside)?.outside;
    box.append(make('h3', 'Road ' + (row + 1) + ': edits in the order modes ' + detour.order.map(b => data.edits[b].mode).join(', ')
      + ' · ' + detour.extra + (detour.extra === 1 ? ' extra step' : ' extra steps')
      + (out ? ' · borrowing mode ' + out.mode + ' (' + out.field + ': ' + out.before + ' → ' + out.after + ')' : '')));
    const list = make('ol');
    detour.steps.forEach((step, i) => {
      const body = data.bodies[step.body];
      const item = make('button', '', trouble(body) + (step.outside ? ' outside' : ''));
      const edit = step.bit !== null ? data.edits[step.bit] : null;
      const words = step.move === 'start' ? 'Start: brick'
        : step.move === 'pick up' ? 'Pick up outside edit'
        : step.move === 'drop' ? 'Drop outside edit'
        : 'Edit mode ' + edit!.mode + ' → ' + edit!.after.replace(/^mode /, 'next ');
      item.append(thumbnail(body), words);
      const found = worldFor(data, planAt(data, step.mask, step.outside), step.body, step.outside ? null : step.mask);
      if (found.world !== 'not tested') item.classList.add('tested');
      if (found.world === 'same working plan') item.classList.add('same');
      item.title = aloneLabel(body, max) + '. ' + worldLabel(found.world) + '.';
      item.setAttribute('aria-label', words + '. ' + item.title);
      item.onclick = () => {
        go({ order: [], at: i, detour: row });
        toWalk();
      };
      const li = make('li');
      li.append(item);
      list.append(li);
    });
    box.append(list);
    el('detours').append(box);
  });

  // ---- What was run ----
  el('ran').textContent = data.worlds.ran;
  el('dropped').replaceChildren(...data.worlds.dropped.map(text => make('li', text)));
  el('limits').textContent = 'Bodies are grown with a ' + max + '-cell limit, which is ours. “Never stops” means still growing when it got there. Map made ' + data.made + '.';

  // ---- The walker ----
  /** Scroll to the walker and take the keyboard with it. */
  function toWalk() {
    el('walk-title').scrollIntoView({ block: 'start' });
    el('walk-title').focus({ preventScroll: true });
  }
  /** The plan we stepped from: the one before on the road, or the one just past it after an undo. */
  const cameFrom = (road: Stop[]) => (state.back ? road[state.at + 1] : state.at > 0 ? road[state.at - 1] : null);
  const growth = el<HTMLInputElement>('growth');
  function stopGrowth() {
    clearInterval(regrowing);
    regrowing = 0;
    button('grow').textContent = 'Regrow';
  }

  function pair(road: Stop[]) {
    stopGrowth();
    const here = road[state.at], parent = cameFrom(road);
    const right = sample(here.plan), left = parent ? sample(parent.plan) : right;
    const stages = [...new Set([...left.frames, ...right.frames].map(f => f.step))].sort((a, b) => a - b);
    const box = bounds([...left.frames.at(-1)!.cells, ...right.frames.at(-1)!.cells]);
    el('before').hidden = !parent;
    function picture(id: string, title: string, frames: GrowthFrame[], body: Body) {
      const cells = frames.findLast(f => f.step <= stages[Number(growth.value)])!.cells;
      const figure = el(id);
      figure.className = trouble(body) === 'runaway' ? 'runaway' : '';
      figure.querySelector('figcaption')!.textContent = title;
      const canvas = figure.querySelector('canvas')!;
      const count = cells.length + (cells.length === 1 ? ' cell' : ' cells') + (!body.stops && cells.length >= max ? ' · still growing' : '');
      canvas.setAttribute('aria-label', title + ', ' + count);
      draw(canvas, cells, COLOUR[trouble(body)], box, true);
      figure.querySelector('span')!.textContent = count;
    }
    function paint() {
      if (parent) picture('before', 'Before this step', left.frames, data.bodies[parent.body]);
      picture('after', parent ? 'After it' : 'The brick', right.frames, data.bodies[here.body]);
      growth.setAttribute('aria-valuetext', 'Growth step ' + stages[Number(growth.value)]);
    }
    growth.max = String(stages.length - 1);
    growth.value = growth.max;
    button('grow').disabled = growth.disabled = stages.length === 1;
    growth.oninput = () => { stopGrowth(); paint(); };
    button('grow').onclick = () => {
      if (regrowing) { stopGrowth(); return; }
      growth.value = '0';
      paint();
      button('grow').textContent = 'Pause growth';
      regrowing = window.setInterval(() => {
        growth.stepUp();
        paint();
        if (growth.value === growth.max) stopGrowth();
      }, 220);
    };
    paint();
  }

  function words(road: Stop[]) {
    const here = road[state.at], parent = cameFrom(road);
    const box = el('field').parentElement!;
    if (!parent) {
      el('field').textContent = 'Start';
      el('change').textContent = 'The founder’s two-by-four brick';
      el('effect').textContent = 'Pick a plan on the map, or one of the steps below.';
      box.className = 'edit';
      return;
    }
    const step = here.detour;
    if (step && (step.move === 'pick up' || step.move === 'drop')) {
      const out = (step.move === 'pick up' ? step.outside : parent.detour!.outside)!;
      el('field').textContent = (step.move === 'pick up' ? 'Pick up' : 'Drop') + ' an outside edit · mode ' + out.mode + ' · ' + out.field;
      el('change').textContent = step.move === 'pick up' ? out.before + ' → ' + out.after : out.after + ' → ' + out.before;
    } else {
      const bit = step?.bit ?? Math.log2(here.mask ^ parent.mask);
      const edit = data.edits[bit];
      const back = !(here.mask & (1 << bit));
      el('field').textContent = 'Mode ' + edit.mode + ' · ' + edit.field + ' · evolution’s edit ' + edit.evolved + ' of 6';
      // On a longer road the edit can overwrite the borrowed one at the same mode.
      const borrowed = parent.detour?.outside?.mode === edit.mode ? parent.detour.outside.after : null;
      el('change').textContent = back ? edit.after + ' → ' + edit.before : (borrowed ?? edit.before) + ' → ' + edit.after;
    }
    const did = stepWords(data, parent.body, here.body);
    el('effect').textContent = did.words;
    box.className = 'edit ' + did.effect;
  }

  function evidenceCard(road: Stop[]) {
    const here = road[state.at];
    const body = data.bodies[here.body];
    el('alone').textContent = aloneLabel(body, max);
    el('alone').className = trouble(body);
    const found = evidenceOf(here);
    el('world-label').textContent = worldLabel(found.world);
    el('world-label').className = found.world === 'not tested' ? 'untested' : '';
    el('kind').textContent = KIND[body.kind];
    const runs = el('runs');
    runs.replaceChildren();
    const test = found.test;
    if (!test) return;
    const sham = data.worlds.tests.find(t => t.sham);
    runs.append(make('p', 'Plan run: ' + test.name));
    const table = make('table');
    const row = (cells: string[], tag: 'th' | 'td') => {
      const tr = make('tr');
      tr.append(...cells.map(c => make(tag, c)));
      table.append(tr);
    };
    row(['Seed', test.sham ? 'Brick among bricks' : 'Tested plan', 'Near that outline', ...(test.sham || !sham ? [] : ['Brick’s own'])], 'th');
    for (const run of test.runs) {
      const own = sham?.runs.find(r => r.seed === run.seed);
      row([String(run.seed), pct(run.share), pct(run.shaped), ...(test.sham || !sham ? [] : [own ? pct(own.share) : 'not run'])], 'td');
    }
    runs.append(table, make('p', 'Share of living cells ' + fmt(data.worlds.after) + ' steps after handing stopped. “Near that outline” counts only cells in bodies that overlap the outline grown alone by more than three quarters. “Brick’s own” hands bricks their own plan: what luck alone does. '
      + test.runs.length + ' seeds are too few for a verdict.'),
      make('p', 'Every plan here was handed to a world of bricks. In the recorded run, later plans arose among their own parents, so a poor showing here says nothing about that.'));
  }

  function stepButtons(road: Stop[]) {
    const here = road[state.at];
    const box = el('steps');
    // Outside-edit roads are walked with Earlier and Later.
    if (here.detour?.outside) {
      box.replaceChildren(make('p', 'This plan carries an outside edit, so it is not on the map. Use Earlier and Later.'));
      return;
    }
    box.replaceChildren(...data.edits.map(edit => {
      const next = here.mask ^ (1 << edit.bit);
      const carried = (here.mask & (1 << edit.bit)) !== 0;
      const did = stepWords(data, here.body, data.nodes[next].body);
      const item = make('button', '', did.effect);
      item.append((carried ? 'Undo mode ' : 'Mode ') + edit.mode + ': ' + (carried ? edit.after + ' → ' + edit.before : edit.before + ' → ' + edit.after),
        make('small', did.effect === 'silent' ? 'changes nothing from here' : did.effect === 'breaks' ? 'into the valley'
          : did.effect === 'repairs' ? 'out of the valley' : data.bodies[here.body].art === data.bodies[data.nodes[next].body].art ? 'same outline' : 'changes the outline'));
      item.dataset.bit = String(edit.bit);
      item.onclick = () => {
        go(carried ? undo(state, here.mask, edit.bit) : choose(state, next));
        el('steps').querySelector<HTMLButtonElement>('[data-bit="' + edit.bit + '"]')?.focus({ preventScroll: true });
      };
      return item;
    }));
  }

  function mark(road: Stop[]) {
    const here = road[state.at];
    const walked = new Set(road.filter(s => s.onMap).map(s => s.mask));
    nodes.forEach((node, mask) => {
      node.classList.toggle('walked', road.length > 1 && walked.has(mask));
      node.classList.toggle('outside', !here.onMap && here.mask === mask);
      node.setAttribute('aria-current', String(here.onMap && here.mask === mask));
    });
    el('detours').querySelectorAll('ol').forEach((list, row) => list.querySelectorAll('button').forEach((item, i) =>
      item.setAttribute('aria-current', String(state.detour === row && state.at === i))));
    for (const { e, line: l } of edges) l.classList.toggle('near', here.onMap && (e.from === here.mask || e.to === here.mask));
    pathLayer.replaceChildren();
    road.slice(1).forEach((stop, i) => {
      if (stop.mask !== road[i].mask) line(pathLayer, road[i].mask, stop.mask, 'path' + (stop.onMap && road[i].onMap ? '' : ' outside'));
    });
  }

  function render() {
    const road = stops();
    el('road').textContent = (state.detour !== null ? 'Longer road ' + (state.detour + 1) + '. ' : '') + roadLine(data, road.map(s => s.body));
    el('where').textContent = 'Step ' + state.at + ' of ' + (road.length - 1);
    button('prev').disabled = state.at === 0;
    button('next').disabled = state.at === road.length - 1;
    mark(road);
    words(road);
    pair(road);
    evidenceCard(road);
    stepButtons(road);
    button('share').textContent = 'Copy link';
    // On a phone the panel is below the map: say what was picked right under it.
    el('peek').hidden = state.at === 0 && state.detour === null && !state.back;
    el('peek-text').textContent = el('effect').textContent;
    const plan = road[state.at].plan.join();
    if (tankPlan && tankPlan !== plan) stopTank();
  }

  function go(next: State) {
    state = next;
    history.replaceState(null, '', formatHash(state) || location.pathname + location.search);
    render();
  }

  // ---- The live tank ----
  const TANK_END = 40_000;
  const tankCanvas = el<HTMLCanvasElement>('tank');
  const trace = el<HTMLCanvasElement>('trace');
  let worker: Worker | null = null;
  let tankPlan = '';
  let paused = false;
  let waiting = false;
  let timer = 0;
  let points: TankState[] = [];

  /** Ends the run; the picture stays unless the panel is closed too. */
  function halt() {
    worker?.terminate();
    worker = null;
    clearTimeout(timer);
    waiting = false;
    paused = false;
    button('pause').textContent = 'Pause';
    button('pause').disabled = button('stop').disabled = true;
  }
  function stopTank() {
    halt();
    tankPlan = '';
    el('tank-run').hidden = true;
    el('share-value').textContent = '–';
  }
  function step() {
    if (!worker || paused || waiting) return;
    waiting = true;
    worker.postMessage({ type: 'step' } satisfies RoadsToWorker);
  }
  function paintTank(size: number, picture: Uint8Array) {
    const g = tankCanvas.getContext('2d')!;
    const u = tankCanvas.width / size;
    const ground = ['#070f0d', '#0e1d17', '#153025', '#1d4433'];
    picture.forEach((b, i) => {
      g.fillStyle = b < 8 ? ground[b] : '#070f0d';
      g.fillRect((i % size) * u, Math.floor(i / size) * u, u, u);
    });
    picture.forEach((b, i) => {
      if (b < 8) return;
      const x = (i % size) * u, y = Math.floor(i / size) * u;
      g.fillStyle = b & 4 ? '#ffd078' : '#9dc4ff';
      g.fillRect(x + 0.6, y + 0.6, u - 1.2, u - 1.2);
      if (b & 1) g.fillRect(x + u - 1, y + 1.5, 2, u - 3);
      if (b & 2) g.fillRect(x + 1.5, y + u - 1, u - 3, 2);
    });
  }
  function paintTrace() {
    const g = trace.getContext('2d')!;
    const last = Math.max(12_000, points.at(-1)!.step);
    const x = (s: number) => (s / last) * trace.width;
    const y = (share: number) => trace.height - 6 - share * (trace.height - 24);
    g.clearRect(0, 0, trace.width, trace.height);
    g.font = '13px system-ui,sans-serif';
    g.fillStyle = '#b1beb7';
    g.fillText('share of cells, 0 to 100%, over ' + fmt(last) + ' steps', 8, 13);
    const handed = points.find(p => p.phase !== 'settling');
    if (handed) {
      const done = points.find(p => p.phase === 'alone');
      g.fillStyle = '#ffd07822';
      g.fillRect(x(handed.step), 18, Math.max(2, x((done ?? points.at(-1)!).step) - x(handed.step)), trace.height - 18);
    }
    g.strokeStyle = '#ffd078';
    g.lineWidth = 2;
    g.beginPath();
    points.forEach((p, i) => (i ? g.lineTo(x(p.step), y(p.share)) : g.moveTo(x(p.step), y(p.share))));
    g.stroke();
  }
  button('release').onclick = () => {
    halt();
    const road = stops();
    const plan = road[state.at].plan;
    tankPlan = plan.join();
    points = [];
    el('tank-run').hidden = false;
    el('share-value').textContent = '–';
    el('tank-phase').textContent = 'Starting…';
    button('pause').disabled = button('stop').disabled = false;
    worker = new Worker(new URL('./roads.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<RoadsFromWorker>) => {
      const m = event.data;
      waiting = false;
      if (m.type === 'error') {
        el('tank-phase').textContent = 'The tank stopped: ' + m.message;
        halt();
        return;
      }
      const s = m.state;
      points.push(s);
      paintTank(m.size, m.picture);
      paintTrace();
      el('share-value').textContent = pct(s.share);
      el('tank-phase').textContent = 'Step ' + fmt(s.step) + ' · ' + (s.phase === 'settling' ? 'bricks alone, settling in'
        : s.phase === 'handing' ? 'handing this plan to about half of newborns (' + s.given + ' so far)'
        : 'left alone. ' + s.given + ' newborns were handed this plan.') + (plan.join() === data.nodes[0].plan.join() ? ' These are bricks handed to bricks.' : '');
      // The run ends here, so the tank never steps on unwatched for good.
      if (s.step >= TANK_END) {
        halt();
        el('tank-phase').textContent += ' Finished.';
        return;
      }
      timer = window.setTimeout(step, 30);
    };
    worker.onerror = event => {
      el('tank-phase').textContent = 'The tank stopped: ' + event.message;
      halt();
    };
    waiting = true;
    worker.postMessage({ type: 'start', resident: data.nodes[0].plan, guest: plan, seed: 101 } satisfies RoadsToWorker);
  };
  button('pause').onclick = () => {
    paused = !paused;
    button('pause').textContent = paused ? 'Resume' : 'Pause';
    if (!paused) { clearTimeout(timer); step(); }
  };
  button('stop').onclick = () => {
    halt();
    el('tank-phase').textContent += ' Stopped.';
  };

  // ---- Buttons ----
  button('evolved').onclick = () => go({ order: evolvedOrder(data), at: 6, detour: null });
  const bad = valleyRoad(data);
  button('valley').disabled = !bad;
  button('valley').onclick = () => {
    const first = roadMasks(bad!).findIndex(mask => !data.bodies[data.nodes[mask].body].viable);
    go({ order: bad!.slice(), at: first, detour: null });
  };
  button('restart').onclick = () => go({ ...START });
  button('peek').onclick = toWalk;
  button('prev').onclick = () => go({ ...state, at: state.at - 1, back: false });
  button('next').onclick = () => go({ ...state, at: state.at + 1, back: false });
  button('share').onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      button('share').textContent = 'Copied';
    } catch { button('share').textContent = 'Copy the address bar'; }
  };
  window.onhashchange = () => { state = parseHash(location.hash, data); render(); };
  halt();
  render();
  // A shared link to a walked road marks the same plans on the map.
  if (maskOf(state.order, state.at) !== 0 || state.detour !== null) nodes[stops()[state.at].mask].scrollIntoView({ block: 'nearest' });
}

fetch(dataUrl).then(async response => {
  if (!response.ok) throw new Error('Map unavailable');
  start(await response.json());
}).catch(error => {
  el('loading').hidden = false;
  el('loading').textContent = 'Could not load the map. ' + error.message;
});
