import { H, L, W } from "../tidepool/water.ts";
import { gaia, bodyRadius, GAIA_TOTAL_DAYS, type GaiaBodyView } from "./model.ts";

export function renderGaia(canvas: HTMLCanvasElement, world: ReturnType<typeof gaia>) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const cw = canvas.width, ch = canvas.height;
  ctx.clearRect(0, 0, cw, ch);

  const nB = world.numBasins;
  const panelW = cw / nB;

  const palettes = [
    ["#062946", "#05192e", "#030e1c"], // Sunlit Reef
    ["#0c2a3a", "#081c28", "#040f17"], // Warm Lagoon
    ["#051629", "#030e1c", "#020710"], // Deep Basin
  ];

  for (let b = 0; b < nB; b++) {
    const x0 = b * panelW;
    const bs = world.basins[b];
    const pal = palettes[nB === 1 ? 0 : b];
    const grad = ctx.createLinearGradient(0, 0, 0, ch);
    grad.addColorStop(0, pal[0]);
    grad.addColorStop(0.55, pal[1]);
    grad.addColorStop(1, pal[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(x0, 0, panelW, ch);

    // Basin divider & aperture window markers when 3 basins
    if (nB === 3 && b > 0) {
      ctx.strokeStyle = "rgba(110, 225, 200, 0.25)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x0, ch); ctx.stroke();
      const apTop = ch * 0.30, apBot = ch * 0.70;
      ctx.strokeStyle = "rgba(122, 245, 221, 0.75)";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x0, apTop); ctx.lineTo(x0, apBot); ctx.stroke();
    }

    // Plant sites
    for (let i = 0; i < bs.siteCount; i++) {
      const sx = x0 + (bs.siteX[i] / W) * panelW;
      const sy = ch - (bs.siteY[i] / H) * ch;
      ctx.strokeStyle = "rgba(70, 220, 150, 0.55)";
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(sx, ch); ctx.lineTo(sx, sy); ctx.stroke();
    }

    // Snow motes
    for (let i = 0; i < bs.snowCount; i++) {
      const mx = x0 + (bs.mX[i] / W) * panelW;
      const my = ch - (bs.mY[i] / H) * ch;
      ctx.fillStyle = bs.mSrc[i] === 1 ? "rgba(255, 190, 130, 0.48)" : "rgba(150, 215, 255, 0.26)";
      ctx.fillRect(mx - 1, my - 1, 2, 2);
    }

    // Basin header label
    ctx.fillStyle = "rgba(180, 238, 225, 0.72)";
    ctx.font = "11px ui-monospace, Menlo, monospace";
    ctx.fillText(`${bs.profile.name} (n=${bs.bodyCount})`, x0 + 10, ch - 12);
  }

  // Draw all bodies sorted by depth z
  const views: GaiaBodyView[] = world.bodyViews();
  views.sort((a, b) => a.z - b.z);
  for (const v of views) {
    const x0 = v.basin * panelW;
    const px = x0 + (v.x / W) * panelW;
    const py = ch - (v.y / H) * ch;
    const r = Math.max(2.6, (bodyRadius(v.mass) / W) * panelW * 0.55);
    const depthAlpha = 0.55 + 0.45 * (v.z / L);
    const hue = v.jaw >= 6 ? 15 + (v.toxinKey % 35) : v.photo >= 5 ? 140 + (v.rxPath * 10) : 195 + (v.rxPath * 8);
    ctx.fillStyle = `hsla(${hue}, 82%, 62%, ${depthAlpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(px, py, r * 1.35, r * 0.85, -v.yaw * 0.15, 0, Math.PI * 2);
    ctx.fill();
    if (v.toxinLoad >= 4) {
      ctx.strokeStyle = `hsla(${(v.toxinKey * 360) / 256}, 95%, 70%, 0.72)`;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(px, py, r * 1.6, 0, Math.PI * 2); ctx.stroke();
    }
  }

  // Day progress bar at very bottom
  const frac = Math.min(1, world.t / (GAIA_TOTAL_DAYS * 960));
  ctx.fillStyle = "rgba(122, 245, 221, 0.75)";
  ctx.fillRect(0, ch - 3, cw * frac, 3);
}
