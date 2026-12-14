import { H, L, W, type ArchipelagoWorld } from "./model.ts";

const BASIN_TINTS = [
  ["#1778a8", "#0b3d5c", "#051926"], // Sunlit Reef
  ["#1e6a73", "#113d42", "#071b1e"], // Warm Lagoon
  ["#113256", "#091b33", "#040c18"], // Deep Basin
];

export function renderArchipelago(canvas: HTMLCanvasElement, world: ArchipelagoWorld) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width, h = canvas.height;
  const panelW = w / 3;

  for (let bIdx = 0; bIdx < 3; bIdx++) {
    const B = world.basins[bIdx];
    const x0 = bIdx * panelW;
    const tint = BASIN_TINTS[bIdx];
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, tint[0]);
    grad.addColorStop(0.55, tint[1]);
    grad.addColorStop(1, tint[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(x0, 0, panelW, h);

    const proj = (x: number, y: number, z: number) => ({
      px: x0 + (x / W) * panelW,
      py: h - (y / H) * h * 0.88 - 14,
      s: (0.72 + 0.28 * (1 - z / L)) * (panelW / 460),
    });

    // Sites
    for (const s of B.sites) {
      const base = proj(s.x, 50, s.z), tip = proj(s.x, s.y, s.z);
      ctx.strokeStyle = "#3dd4a8";
      ctx.lineWidth = Math.max(1.5, (s.mass / 18) * base.s);
      ctx.beginPath(); ctx.moveTo(base.px, base.py); ctx.lineTo(tip.px, tip.py); ctx.stroke();
    }
    // Snow
    for (const m of B.snow) {
      const p = proj(m.x, m.y, m.z);
      ctx.fillStyle = m.source === "carcass" ? "#ff9e80" : m.source === "feed" ? "#ffd180" : "rgba(180,225,240,0.4)";
      ctx.beginPath(); ctx.arc(p.px, p.py, Math.max(1.2, 2.2 * p.s), 0, Math.PI * 2); ctx.fill();
    }
    // Bodies
    for (const b of B.bodies) {
      const p = proj(b.x, b.y, b.z);
      const rad = (4.6 + Math.cbrt(b.mass) * 3.8) * p.s;
      if (b.isMigrant) {
        ctx.strokeStyle = "#ffd740"; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(p.px, p.py, rad * 1.5, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.save();
      ctx.translate(p.px, p.py);
      ctx.rotate(-b.yaw);
      const photo = (b.genome.ax.photo + b.genome.lat.photo) / 16;
      const jaw = (b.genome.ax.jaw + b.genome.lat.jaw) / 16;
      ctx.fillStyle = `rgb(${Math.round(70 + jaw * 175)},${Math.round(205 + photo * 40 - jaw * 75)},${Math.round(180 - jaw * 75)})`;
      ctx.beginPath(); ctx.ellipse(0, 0, rad * 1.35, rad * 0.72, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(rad * 0.65, -rad * 0.16, Math.max(1.2, rad * 0.22), 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Basin divider & label
    if (bIdx > 0) {
      ctx.strokeStyle = "rgba(130, 230, 255, 0.35)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x0, h); ctx.stroke();
    }
    ctx.fillStyle = "rgba(210, 245, 255, 0.85)";
    ctx.font = "600 12px -apple-system, sans-serif";
    ctx.fillText(`${B.profile.name} · pop ${B.bodies.length}`, x0 + 14, h - 18);
  }
}
