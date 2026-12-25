/** Visual observer only. Draw sector lengths, allocation and changes from
 * the founder in the cell's frame. Contents are magnified schematically. */
import { FOUNDER_RIM, REACH } from './compartments.ts';
import { palette, type CellMark } from './eukaryote.ts';

const tau = 2 * Math.PI;
const color = palette.map(rgb => 'rgb(' + rgb.join(',') + ')');
const names = ['Feed', 'Light', 'Recover', 'Swim'];

export function leadingJob(m: Pick<CellMark, 'jobs'>): string {
  const n = Math.max(...m.jobs);
  return n && m.jobs.indexOf(n) === m.jobs.lastIndexOf(n) ? names[m.jobs.indexOf(n)] : '';
}

/** Displayed frames only. Prefer a pair with long runs on both sides.
 * Never use a tie, or two variants of the same capture, as distinct jobs. */
export function findRetainedPair<T extends Pick<CellMark, 'host' | 'origin' | 'jobs' | 'passed'>>(marks: T[]) {
  const groups = new Map<number, T[]>();
  let best: [T, T] | undefined, depth = 4;
  for (const m of marks) {
    if (!m.host || m.passed <= depth || !leadingJob(m)) continue;
    const group = groups.get(m.host) ?? [];
    for (const g of group) {
      if (g.origin === m.origin || leadingJob(g) === leadingJob(m)) continue;
      const common = Math.min(m.passed, g.passed);
      if (common > depth) { depth = common; best = [g, m]; }
    }
    group.push(m);
    groups.set(m.host, group);
  }
  return best;
}

/** Compare homologous sites at the same rotation. The population is not
 * interpolated. Each thumbnail is the actual genome at the indicated hop. */
export function drawDescent(canvas: HTMLCanvasElement, ids: number[], codes: number[]) {
  const ctx = canvas.getContext('2d')!;
  const n = Math.min(6, ids.length), width = canvas.width / n;
  ctx.fillStyle = '#081923';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  for (let i = 0; i < n; i++) {
    const gen = n === 1 ? 0 : Math.round(i * (ids.length - 1) / (n - 1));
    const k = ids.length - 1 - gen, x = (i + 0.5) * width;
    drawRim(ctx, Array.from({ length: 16 }, (_, j) => (codes[k] >>> (2 * j)) & 3), x, 72, 63, 0);
    ctx.font = '600 23px system-ui';
    ctx.fillStyle = '#e7f4f1';
    ctx.fillText('Gen ' + gen, x, 163);
    ctx.font = '20px system-ui';
    ctx.fillStyle = '#a2c0c9';
    ctx.fillText('#' + ids[k], x, 196);
  }
}

export function drawRim(ctx: CanvasRenderingContext2D, sites: number[], x: number, y: number, size: number, rotation: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  const at = (i: number, scale = 1) => {
    const r = size * REACH[sites[i & 15]] * scale / 512;
    return { x: Math.cos(tau * i / 16) * r, y: Math.sin(tau * i / 16) * r };
  };
  function sector(i: number) {
    const a = at(i - 1), b = at(i), c = at(i + 1);
    ctx.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2);
    ctx.quadraticCurveTo(b.x, b.y, (b.x + c.x) / 2, (b.y + c.y) / 2);
  }
  ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const j = sites[i];
    ctx.beginPath();
    sector(i);
    ctx.lineTo(0, 0);
    ctx.closePath();
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, size * REACH[j] / 512);
    glow.addColorStop(0, '#0b202a');
    glow.addColorStop(1, 'rgba(' + palette[j].join(',') + ',0.55)');
    ctx.fillStyle = glow;
    ctx.fill();
    ctx.beginPath();
    sector(i);
    ctx.lineWidth = Math.max(1.8, size / 36);
    ctx.strokeStyle = color[j];
    ctx.stroke();
    const a = at(i, 0.74), b = at(i, 0.92);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineWidth = Math.max(1, size / 65);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawLens(canvas: HTMLCanvasElement, cell: CellMark | undefined, inside: CellMark[], founders: boolean) {
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#081923';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = '500 23px system-ui';
  ctx.fillStyle = '#bed1d6';
  if (!cell) { ctx.fillText('No living cell in view', 36, 64); return; }
  drawRim(ctx, cell.rim, 215, 213, 186, cell.angle);
  inside.forEach((g, k) => {
    const theta = tau * k / inside.length, r = inside.length > 1 ? 54 : 0;
    drawRim(ctx, g.rim, 215 + r * Math.cos(theta), 213 + r * Math.sin(theta),
      Math.min(inside.length === 1 ? 68 : 38, 158 / inside.length), g.angle);
  });
  ctx.fillStyle = '#f4f9f7';
  ctx.font = '600 30px system-ui';
  ctx.fillText('Cell #' + cell.id, 434, 63);
  ctx.font = '500 22px system-ui';
  ctx.fillStyle = '#b1c8ce';
  ctx.fillText('Generation ' + cell.generation + '   /   ' + inside.length + ' inside', 434, 101);
  cell.jobs.forEach((n, j) => {
    const y = 157 + j * 43;
    ctx.fillStyle = color[j];
    ctx.fillText(names[j], 434, y);
    ctx.fillText(String(n), 841, y);
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = n > i ? color[j] : '#233a45';
      ctx.fillRect(554 + i * 16, y - 16, 12, 15);
    }
  });
  ctx.fillStyle = '#b1c8ce';
  ctx.fillText('Store   ' + cell.store + ' / ' + cell.threshold, 434, 352);
  ctx.fillText('Net transfer   ' + (cell.inputs[3] > 0 ? '+' : '') + cell.inputs[3], 434, 390);
  if (founders) {
    drawRim(ctx, FOUNDER_RIM, 80, 64, 37, cell.angle);
    ctx.fillStyle = '#aac6cc';
    ctx.font = '500 18px system-ui';
    ctx.fillText('Ancestor', 39, 128);
  }
}
