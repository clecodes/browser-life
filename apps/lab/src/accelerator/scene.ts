import { H, L, W, type SoaWorld } from "./model.ts";

const PATH_COLORS = ["#69f0ae", "#40c4ff", "#ffd740", "#ff8a65", "#ea80fc", "#ff5252"];

export function renderAccelerator(canvas: HTMLCanvasElement, world: SoaWorld) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width, h = canvas.height;
  const skyState = world.sky();
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  const dayMix = Math.max(0.18, Math.min(1, skyState.sun / 95));
  bg.addColorStop(0, `rgb(${Math.round(8 + 20 * dayMix)}, ${Math.round(46 + 96 * dayMix)}, ${Math.round(78 + 104 * dayMix)})`);
  bg.addColorStop(0.55, `rgb(${Math.round(5 + 10 * dayMix)}, ${Math.round(28 + 48 * dayMix)}, ${Math.round(52 + 64 * dayMix)})`);
  bg.addColorStop(1, "#04131d");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const proj = (x: number, y: number, z: number) => {
    const depth = 0.72 + 0.28 * (1 - z / L);
    return { px: (x / W) * w, py: h - (y / H) * h * 0.90 - 14, s: depth * (w / 1280) };
  };

  for (const sh of world.getShafts()) {
    const sx = (sh.x / W) * w, sw = (sh.sigma / W) * w * 1.4;
    const grad = ctx.createLinearGradient(sx, 0, sx, h);
    grad.addColorStop(0, `rgba(170, 245, 255, ${0.10 * Math.max(0.2, skyState.sun / 100)})`);
    grad.addColorStop(1, "rgba(170, 245, 255, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(sx - sw, 0, sw * 2, h);
  }

  const floorY = proj(0, 58, L * 0.5).py;
  const bedGrad = ctx.createLinearGradient(0, floorY - 12, 0, h);
  bedGrad.addColorStop(0, "rgba(28, 62, 74, 0.72)");
  bedGrad.addColorStop(1, "rgba(10, 26, 36, 0.96)");
  ctx.fillStyle = bedGrad;
  ctx.fillRect(0, floorY, w, h - floorY);

  for (let i = 0; i < world.siteCount; i++) {
    const base = proj(world.siteX[i], 50, world.siteZ[i]);
    const tipP = proj(world.siteX[i], world.siteY[i], world.siteZ[i]);
    ctx.strokeStyle = "#3dd4a8";
    ctx.lineWidth = Math.max(2, (world.siteMass[i] / 16) * base.s);
    ctx.beginPath(); ctx.moveTo(base.px, base.py); ctx.lineTo(tipP.px, tipP.py); ctx.stroke();
  }

  for (let i = 0; i < world.snowCount; i++) {
    const p = proj(world.mX[i], world.mY[i], world.mZ[i]);
    ctx.fillStyle = world.mSrc[i] === 1 ? "#ff9e80" : world.mSrc[i] === 2 ? "#ffd180" : "rgba(180,225,240,0.42)";
    ctx.beginPath(); ctx.arc(p.px, p.py, Math.max(1.3, (world.mSrc[i] === 0 ? 1.7 : 2.7) * p.s), 0, Math.PI * 2); ctx.fill();
  }

  for (let i = 0; i < world.bodyCount; i++) {
    const p = proj(world.bX[i], world.bY[i], world.bZ[i]);
    const rad = (5.0 + Math.cbrt(world.bMass[i]) * 4.5) * p.s;
    if (world.bActRx[i] > 0) {
      ctx.strokeStyle = PATH_COLORS[world.gRxPath[i] % 6];
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1.4 * p.s;
      ctx.beginPath(); ctx.arc(p.px, p.py, rad * 1.45, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.save();
    ctx.translate(p.px, p.py);
    ctx.rotate(-world.bYaw[i]);
    const jaw = (world.gAx[i * 5 + 1] + world.gLat[i * 5 + 1]) / 16;
    ctx.fillStyle = `rgb(${Math.round(65 + jaw * 175)},${Math.round(215 - jaw * 75)},${Math.round(180 - jaw * 75 + world.bActTox[i] * 10)})`;
    ctx.beginPath(); ctx.ellipse(0, 0, rad * 1.35, rad * 0.72, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(rad * 0.65, -rad * 0.16, Math.max(1.5, rad * 0.24), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#08141e"; ctx.beginPath(); ctx.arc(rad * 0.72, -rad * 0.16, Math.max(0.9, rad * 0.12), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}
