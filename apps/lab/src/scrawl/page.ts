import { drawTips, paintRow, paintSheet } from './draw.ts';
import { ScrawlWorld } from './kernel.ts';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const sheet = el<HTMLCanvasElement>('sheet'), carpet = el<HTMLCanvasElement>('carpet');
const seed = el<HTMLInputElement>('seed'), speed = el<HTMLSelectElement>('speed'), control = el<HTMLInputElement>('control'), bent = el<HTMLInputElement>('bent');
const pause = el<HTMLButtonElement>('pause'), skip = el<HTMLButtonElement>('skip');
const ZOOM = 2;
/** How much finished carpet the page keeps below the sheet, in rows. */
const KEPT = 6000;

let world: ScrawlWorld;
let running = true;
let skipTo = 0;
let image: ImageData, rowImage: ImageData;
/** A copy of the sheet at one pixel a square, scaled up when shown. */
const small = document.createElement('canvas');
/** Rows that left the sheet since the last frame, oldest first. */
let left: Uint8Array[] = [];

function restart(): void {
  const s = Math.max(1, Math.floor(Number(seed.value) || 1));
  seed.value = String(s);
  world = new ScrawlWorld({ seed: s, remember: !control.checked, founderTurns: bent.checked ? 4 : 0 });
  world.onRow = (_y, row) => { left.push(row.slice()); };
  const { width, rows } = world.cfg;
  small.width = width; small.height = rows;
  sheet.width = width * ZOOM; sheet.height = rows * ZOOM;
  carpet.width = width; carpet.height = KEPT;
  carpet.style.width = `${width * ZOOM}px`;
  image = new ImageData(width, rows);
  rowImage = new ImageData(width, 1);
  const c = carpet.getContext('2d')!;
  c.fillStyle = '#eeece6'; c.fillRect(0, 0, width, KEPT);
  left = []; skipTo = 0;
}

/** Push the finished carpet down and lay the rows that just left the sheet on top of it. */
function layCarpet(): void {
  if (!left.length) return;
  const c = carpet.getContext('2d')!, n = Math.min(left.length, KEPT);
  c.globalCompositeOperation = 'copy';
  c.drawImage(carpet, 0, n);
  c.globalCompositeOperation = 'source-over';
  const fresh = left.slice(-n);
  for (let i = 0; i < n; i++) { paintRow(rowImage, fresh[i]); c.putImageData(rowImage, 0, n - 1 - i); }
  left = [];
}

function frame(): void {
  if (skipTo > world.step) {
    const until = performance.now() + 30;
    while (world.step < skipTo && performance.now() < until) for (let k = 0; k < 200 && world.step < skipTo; k++) world.stepOnce();
  } else if (running) for (let k = Number(speed.value); k > 0; k--) world.stepOnce();
  layCarpet();
  paintSheet(image, world);
  small.getContext('2d')!.putImageData(image, 0, 0);
  const g = sheet.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.drawImage(small, 0, 0, sheet.width, sheet.height);
  drawTips(g, world, ZOOM);
  const c = world.census();
  el('step').textContent = world.step.toLocaleString('en-US');
  el('pens').textContent = String(c.pens);
  el('rows').textContent = world.base.toLocaleString('en-US');
  el('ink').textContent = `${c.onSheet.toLocaleString('en-US')} on the sheet, ${c.bottle.toLocaleString('en-US')} in the bottle`;
  el('residual').textContent = String(c.residual);
  skip.textContent = skipTo > world.step ? `Skipping… ${Math.round((skipTo - world.step) / 1000)}k to go` : 'Skip 20,000 steps';
  pause.textContent = running ? 'Pause' : 'Play';
  requestAnimationFrame(frame);
}

el('restart').onclick = restart;
control.onchange = restart;
bent.onchange = restart;
seed.onchange = restart;
pause.onclick = () => { running = !running; };
skip.onclick = () => { skipTo = Math.max(world.step, skipTo) + 20_000; };
restart();
requestAnimationFrame(frame);
