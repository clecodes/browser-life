import { H, L, W, type BrainBody, type BrainWorld } from "./model.ts";

export function renderBrain(
  canvas: HTMLCanvasElement,
  world: BrainWorld,
  opts: { showSynapses: boolean; frame: number },
) {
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

  const shafts = world.getShafts();
  ctx.save();
  for (const sh of shafts) {
    const sx = (sh.x / W) * w, sw = (sh.sigma / W) * w * 1.4;
    const grad = ctx.createLinearGradient(sx, 0, sx, h);
    grad.addColorStop(0, `rgba(170, 245, 255, ${0.10 * Math.max(0.2, skyState.sun / 100)})`);
    grad.addColorStop(1, "rgba(170, 245, 255, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(sx - sw, 0, sw * 2, h);
  }
  ctx.restore();

  const floorY = proj(0, 58, L * 0.5).py;
  const bedGrad = ctx.createLinearGradient(0, floorY - 12, 0, h);
  bedGrad.addColorStop(0, "rgba(28, 62, 74, 0.72)");
  bedGrad.addColorStop(1, "rgba(10, 26, 36, 0.96)");
  ctx.fillStyle = bedGrad;
  ctx.fillRect(0, floorY, w, h - floorY);

  for (const s of world.sites) {
    const base = proj(s.x, 50, s.z), tipP = proj(s.x, s.y, s.z);
    ctx.strokeStyle = "#3dd4a8";
    ctx.lineWidth = Math.max(2, (s.mass / 16) * base.s);
    ctx.beginPath();
    ctx.moveTo(base.px, base.py);
    ctx.quadraticCurveTo(base.px + Math.sin(world.t * 0.02 + s.id) * 8, (base.py + tipP.py) * 0.5, tipP.px, tipP.py);
    ctx.stroke();
  }

  for (const m of world.snow) {
    const p = proj(m.x, m.y, m.z);
    ctx.fillStyle = m.source === "feedA" ? "#ffca28" : m.source === "feedB" ? "#ea80fc" : m.source === "carcass" ? "#ff8a65" : "rgba(180,225,240,0.42)";
    ctx.beginPath();
    ctx.arc(p.px, p.py, Math.max(1.4, (m.source === "waste" ? 1.7 : 3.0) * p.s), 0, Math.PI * 2);
    ctx.fill();
  }

  const sorted = [...world.bodies].sort((a, b) => b.z - a.z);
  for (const b of sorted) drawBody(ctx, b, proj(b.x, b.y, b.z), opts.showSynapses);
}

function drawBody(ctx: CanvasRenderingContext2D, b: BrainBody, p: { px: number; py: number; s: number }, showSyn: boolean) {
  const rad = (5.4 + Math.cbrt(b.mass) * 4.5) * p.s;
  let fMag = 0;
  for (let i = 0; i < 14; i++) fMag += Math.abs(b.F[i]);
  const plastGlow = Math.min(1, fMag / 8);

  if (showSyn && plastGlow > 0.05) {
    ctx.save();
    ctx.strokeStyle = `rgba(255, 220, 110, ${0.22 + 0.55 * plastGlow})`;
    ctx.lineWidth = 1.6 * p.s;
    ctx.beginPath();
    ctx.arc(p.px, p.py, rad * (1.35 + 0.3 * plastGlow), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(p.px, p.py);
  ctx.rotate(-b.yaw);
  const etaFrac = (b.genome.eta[0] + b.genome.eta[1]) / 30;
  const r = Math.round(70 + etaFrac * 155);
  const g = Math.round(215 - etaFrac * 45);
  const bl = Math.round(190 + (b.h[0] + 1) * 30);
  ctx.fillStyle = `rgb(${r},${g},${bl})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, rad * 1.35, rad * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(rad * 0.65, -rad * 0.16, Math.max(1.5, rad * 0.24), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#08141e";
  ctx.beginPath();
  ctx.arc(rad * 0.72, -rad * 0.16, Math.max(0.9, rad * 0.12), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
