import { H, L, W, type Larva, type LarvaBody } from "./model.ts";
import { drawMorphOrganism } from "../morph/anatomy.ts";
import type { MorphBody } from "../morph/model.ts";

function asMorphView(b: LarvaBody): MorphBody {
  return { ...b, physGeom: b.geom, lastPhotons: 0, lastDivide: -1, offspring: 0 };
}

export function renderLarva(ctx: CanvasRenderingContext2D, world: Larva, width: number, height: number) {
  const skyState = world.sky();
  const sunFrac = Math.min(1, Math.max(0.12, skyState.sun / 840));
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, `rgb(${Math.round(8 + 26 * sunFrac)}, ${Math.round(28 + 64 * sunFrac)}, ${Math.round(48 + 78 * sunFrac)})`);
  bg.addColorStop(0.55, `rgb(${Math.round(6 + 14 * sunFrac)}, ${Math.round(20 + 34 * sunFrac)}, ${Math.round(36 + 44 * sunFrac)})`);
  bg.addColorStop(1, "#05101b");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const sx = (x: number) => (x / W) * width;
  const sy = (y: number) => height - (y / H) * height;
  const depthScale = (z: number) => 0.72 + 0.38 * (1 - z / L);

  if (world.mode !== "uniform_world") {
    const shafts = world.getShafts();
    ctx.save();
    for (const s of shafts) {
      const cx = sx(s.x);
      const rw = (s.sigma / W) * width * 1.15;
      const g = ctx.createLinearGradient(cx, 0, cx, height);
      g.addColorStop(0, `rgba(170, 245, 255, ${(0.20 * sunFrac).toFixed(3)})`);
      g.addColorStop(0.75, `rgba(120, 235, 225, ${(0.11 * sunFrac).toFixed(3)})`);
      g.addColorStop(1, `rgba(145, 255, 210, ${(0.24 * sunFrac).toFixed(3)})`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx - rw * 0.65, 0);
      ctx.lineTo(cx + rw * 0.65, 0);
      ctx.lineTo(cx + rw * 1.05, height);
      ctx.lineTo(cx - rw * 1.05, height);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  const bedY = sy(58);
  const bedGrad = ctx.createLinearGradient(0, bedY - 12, 0, height);
  bedGrad.addColorStop(0, "#122431");
  bedGrad.addColorStop(1, "#071018");
  ctx.fillStyle = bedGrad;
  ctx.fillRect(0, bedY - 4, width, height - bedY + 4);

  for (const st of world.getStorms()) {
    const age = world.t - st.t;
    if (age < 0 || age > 480) continue;
    const alpha = Math.max(0, 1 - age / 480) * 0.45;
    const cx = sx(st.x);
    const rx = (st.r / W) * width;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 162, 110, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.ellipse(cx, bedY + 4, rx, 14, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  for (const s of world.sites) {
    const x = sx(s.x), y0 = sy(s.y), y1 = sy(s.y + s.height);
    const sc = depthScale(s.z);
    const sway = Math.sin(world.t * 0.02 + s.id) * 6 * sc;
    ctx.strokeStyle = `rgba(60, 165, 118, ${(0.35 + 0.35 * sc).toFixed(2)})`;
    ctx.lineWidth = Math.max(1.5, (2 + s.mass * 0.06) * sc);
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.quadraticCurveTo(x + sway, (y0 + y1) * 0.5, x + sway * 1.4, y1);
    ctx.stroke();
  }

  for (const m of world.snow) {
    const x = sx(m.x), y = sy(m.y);
    ctx.fillStyle = m.source === "carcass" ? "rgba(255, 198, 128, 0.72)" : "rgba(182, 224, 232, 0.36)";
    ctx.fillRect(x - 1, y - 1, m.source === "carcass" ? 2.6 : 1.7, m.source === "carcass" ? 2.6 : 1.7);
  }

  const tAnim = world.t / 12;
  const sorted: LarvaBody[] = [...world.bodies].sort((a, b) => b.z - a.z);
  for (const b of sorted) {
    const x = sx(b.x), y = sy(b.y);
    const sc = depthScale(b.z);
    const ds = 0.00058 * Math.min(width, height * 2.05) * sc;

    if (b.stage === "remodeling") {
      const prog = b.remodelTotal > 0 ? 1 - b.remodelLeft / b.remodelTotal : 1;
      const rad = (7 + b.mass * 0.35) * sc;
      ctx.save();
      ctx.fillStyle = "rgba(255, 196, 92, 0.38)";
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, rad + 2.5, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (b.stage === "adult") {
      ctx.fillStyle = "rgba(116, 240, 188, 0.28)";
      ctx.beginPath();
      ctx.ellipse(x, y + 3, (6 + b.mass * 0.3) * sc, 2.8 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = "rgba(130, 228, 255, 0.28)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, (6 + b.mass * 0.25) * sc, 0, Math.PI * 2);
      ctx.stroke();
    }

    const cosYaw = Math.cos(b.yaw);
    const breadth = 0.45 + 0.55 * Math.abs(cosYaw);
    const eating = b.lastMeal >= 0 && world.t - b.lastMeal < 8;
    const bite = eating ? Math.sin(((world.t - b.lastMeal) * Math.PI) / 8) : 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(b.stage === "adult" ? -Math.PI * 0.35 : -b.pitch * cosYaw);
    ctx.scale(ds * breadth * (cosYaw >= 0 ? 1 : -1), ds);
    ctx.globalAlpha = 0.75 + 0.25 * sc;
    drawMorphOrganism(ctx, asMorphView(b), tAnim, bite, b.geom, {});
    ctx.restore();
  }
}
