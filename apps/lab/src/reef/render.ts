import { type ReefCell, type ReefWorld, wrapDx } from './model.ts';

export type ReefViewMode = 'traits' | 'role' | 'energy' | 'founder';

const FOUNDER_PALETTE = [
  '#4ade80', '#38bdf8', '#f59e0b', '#f472b6', '#a78bfa', '#34d399',
  '#fb7185', '#60a5fa', '#fbbf24', '#c084fc', '#2dd4bf', '#f87171',
];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function cellColor(c: ReefCell, mode: ReefViewMode): string {
  if (mode === 'traits') {
    const r = Math.round(55 + 185 * clamp01(c.digest) + 40 * clamp01(c.armor));
    const g = Math.round(55 + 185 * clamp01(c.pigment) + 35 * clamp01(c.armor));
    const b = Math.round(65 + 145 * clamp01(c.anchor) + 45 * clamp01(c.armor));
    return `rgb(${Math.min(255, r)},${Math.min(255, g)},${Math.min(255, b)})`;
  }
  if (mode === 'role') {
    const tot = c.photoEarned + c.detEarned + c.grazeEarned;
    if (tot < 1e-6) return '#94a3b8';
    const gf = c.grazeEarned / tot;
    const pf = c.photoEarned / tot;
    const df = c.detEarned / tot;
    if (gf >= 0.4) return '#f43f5e'; // grazer / predator
    if (pf >= 0.75) return '#34d399'; // phototroph
    if (df >= 0.75) return '#f59e0b'; // detritivore
    return '#38bdf8'; // mixotroph
  }
  if (mode === 'energy') {
    const e = clamp01(c.energy / 16);
    const r = Math.round(25 + 225 * e * e);
    const g = Math.round(50 + 190 * e);
    const b = Math.round(90 + 140 * (1 - Math.abs(e - 0.5)));
    return `rgb(${r},${g},${b})`;
  }
  return FOUNDER_PALETTE[(c.founderId - 1) % FOUNDER_PALETTE.length];
}

export function renderReef(
  ctx: CanvasRenderingContext2D,
  world: ReefWorld,
  mode: ReefViewMode,
  selectedCellId: number | null,
): void {
  const cw = ctx.canvas.width;
  const ch = ctx.canvas.height;
  const sx = cw / world.width;
  const sy = ch / world.height;

  const { gw, gh, tileSize } = world;
  const tw = tileSize * sx;
  const th = tileSize * sy;

  // 1. Water column background: directional light shafts + shadow cones + nut/det tints
  for (let ty = 0; ty < gh; ty++) {
    const y = ty * th;
    for (let tx = 0; tx < gw; tx++) {
      const idx = ty * gw + tx;
      const light = clamp01(world.lightGrid[idx]);
      const nut = clamp01(world.nut[idx] / 36);
      const det = clamp01(world.det[idx] / 64);

      const r = Math.round(8 + 22 * light + 95 * det);
      const g = Math.round(18 + 56 * light + 55 * det + 26 * nut);
      const b = Math.round(30 + 78 * light + 48 * nut);
      ctx.fillStyle = `rgb(${Math.min(255, r)},${Math.min(255, g)},${Math.min(255, b)})`;
      ctx.fillRect(tx * tw, y, Math.ceil(tw) + 0.5, Math.ceil(th) + 0.5);

      // Subtle marine snow specks for detritus in water
      if (world.det[idx] > 0) {
        const alpha = Math.min(0.8, 0.15 + 0.65 * det);
        ctx.fillStyle = `rgba(217, 174, 108, ${alpha.toFixed(2)})`;
        const h = Math.min(th, Math.max(1.5, th * det * 0.65));
        ctx.fillRect(tx * tw + 1, y + th - h, Math.max(1, tw - 2), h);
      }
    }
  }

  // Seabed line
  ctx.fillStyle = 'rgba(138, 108, 72, 0.55)';
  ctx.fillRect(0, ch - 3, cw, 3);

  // 2. Spring-hinge bonds (skip wrap-around seams cleanly)
  ctx.lineCap = 'round';
  for (let i = 0; i < world.bonds.length; i++) {
    const b = world.bonds[i];
    const dx = wrapDx(b.b.x - b.a.x, world.width);
    const dy = b.b.y - b.a.y;
    const rawDx = Math.abs(b.b.x - b.a.x);
    if (rawDx > world.width * 0.5) continue;

    const avgArmor = 0.5 * (b.a.armor + b.b.armor);
    ctx.strokeStyle = `rgba(226, 240, 248, ${(0.35 + 0.55 * avgArmor).toFixed(2)})`;
    ctx.lineWidth = Math.max(1.2, (1.2 + 2.2 * avgArmor) * ((sx + sy) * 0.25));
    ctx.beginPath();
    ctx.moveTo(b.a.x * sx, b.a.y * sy);
    ctx.lineTo((b.a.x + dx) * sx, (b.a.y + dy) * sy);
    ctx.stroke();
  }

  // 3. Soft-body cells
  const baseR = world.config.cellRadius * Math.min(sx, sy);
  for (let i = 0; i < world.cells.length; i++) {
    const c = world.cells[i];
    const cx = c.x * sx;
    const cy = c.y * sy;
    const r = baseR * (0.78 + 0.35 * clamp01(c.mass / world.config.divMass));

    ctx.fillStyle = cellColor(c, mode);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Armor rim
    if (c.armor > 0.25) {
      ctx.strokeStyle = `rgba(241, 245, 249, ${Math.min(0.95, c.armor).toFixed(2)})`;
      ctx.lineWidth = Math.max(1, 0.8 + 1.8 * c.armor);
      ctx.stroke();
    }

    // Selected cell highlight
    if (selectedCellId === c.id) {
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 3.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}
