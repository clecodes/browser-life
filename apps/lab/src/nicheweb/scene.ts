import { H, L, W, type NicheWebBody, type NicheWebWorld } from "./model.ts";

const PATH_COLORS = ["#69f0ae", "#40c4ff", "#ffd740", "#ff8a65", "#ea80fc", "#ff5252"];

export function renderNicheWeb(canvas: HTMLCanvasElement, world: NicheWebWorld, opts: { showGuilds: boolean; frame: number }) {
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
    ctx.fillStyle = m.source === "carcass" ? "#ff9e80" : m.source === "feed" ? "#ffd180" : "rgba(180,225,240,0.45)";
    ctx.beginPath();
    ctx.arc(p.px, p.py, Math.max(1.3, (m.source === "waste" ? 1.8 : 2.8) * p.s), 0, Math.PI * 2);
    ctx.fill();
  }

  const sorted = [...world.bodies].sort((a, b) => b.z - a.z);
  for (const b of sorted) drawBody(ctx, b, proj(b.x, b.y, b.z), world.t, opts.showGuilds);
}

function drawBody(ctx: CanvasRenderingContext2D, b: NicheWebBody, p: { px: number; py: number; s: number }, t: number, showGuilds: boolean) {
  const rad = (5.0 + Math.cbrt(b.mass) * 4.7) * p.s;
  if (showGuilds && b.activeRxRate > 0) {
    ctx.save();
    ctx.strokeStyle = PATH_COLORS[b.genome.rxPath % 6];
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1.4 * p.s;
    ctx.beginPath();
    ctx.arc(p.px, p.py, rad * 1.45, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (b.lastReject >= 0 && t - b.lastReject < 35) {
    ctx.save();
    ctx.strokeStyle = "#e040fb";
    ctx.lineWidth = 2.0;
    ctx.globalAlpha = 1 - (t - b.lastReject) / 35;
    ctx.beginPath();
    ctx.arc(p.px, p.py, rad * 1.8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(p.px, p.py);
  ctx.rotate(-b.yaw);
  const jaw = (b.genome.ax.jaw + b.genome.lat.jaw) / 16;
  const r = Math.round(65 + jaw * 175);
  const g = Math.round(215 - jaw * 75);
  const bl = Math.round(180 - jaw * 75 + b.activeToxin * 10);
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
