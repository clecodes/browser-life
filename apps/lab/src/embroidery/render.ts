import { WALL, THREAD, HAIR, PULP, UNIT, hash } from "../filaments/engine.ts";
import type { Frame } from "./sim.worker.ts";

export const palettes = {
  reef: [
    "#07090c",
    "#ffc1a3",
    "#ff7868",
    "#fba749",
    "#53eee0",
    "#49a4fc",
    "#ffa3ae",
    "#f55756",
    "#ffaa46",
    "#30b69f",
    "#657cf7",
  ],
  orchid: [
    "#090710",
    "#e8caff",
    "#b39afc",
    "#ef85c8",
    "#f6c55f",
    "#f8c1ea",
    "#d3a7ff",
    "#9957fd",
    "#e35ca5",
    "#eda739",
    "#fb9781",
  ],
  ice: [
    "#050a13",
    "#def5ff",
    "#6fb3fa",
    "#b1fbff",
    "#a5a2ff",
    "#e6f4ff",
    "#aedefa",
    "#3f7dbe",
    "#65cddb",
    "#5b5df5",
    "#c9e5fa",
  ],
  paper: [
    "#f5f0eb",
    "#513b40",
    "#973c37",
    "#d49030",
    "#318781",
    "#506799",
    "#973c37",
    "#ce5448",
    "#e7a729",
    "#3ba598",
    "#4d6791",
  ],
};
export type Palette = keyof typeof palettes;
const ink = (kind: number, pigment: number) =>
  kind === WALL ? 1 : kind === HAIR ? 6 : (kind === THREAD ? 2 : 7) + pigment;

// Cache microscope grain, highlights and out-of-focus light. Every sprite is
// centered on a simulated unit. The line work below follows actual bonds.
function spot(color: string, grain: boolean, variant: number, paper: boolean) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 64;
  const c = tile.getContext("2d")!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, color + (grain ? "ca" : "72"));
  g.addColorStop(0.28, color + (grain ? "85" : "39"));
  g.addColorStop(0.54, color + "15");
  g.addColorStop(1, color + "00");
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  for (let k = 0; k < (grain ? 22 : 10); k++) {
    const h = hash(variant, k, 0, 17);
    const angle = h * 0.013;
    const r = Math.sqrt(h & 255) * (grain ? 1.07 : 0.67);
    c.fillStyle = k % 4 ? color : paper ? "#482923" : "#fff6e5";
    c.globalAlpha = 0.28 + (h >>> 24) / 430;
    c.beginPath();
    c.arc(32 + Math.sin(angle) * r, 32 + Math.cos(angle) * r, 0.9 + ((h >> 8) & 15) / 6, 0, Math.PI * 2);
    c.fill();
  }
  return tile;
}

export function microscope(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d", { alpha: false })!;
  let sprites: HTMLCanvasElement[][] = [];
  let last: Palette | undefined;
  return (m: Frame, palette: Palette, zoom: number, raw: boolean, panX = 0, panY = 0) => {
    const colors = palettes[palette],
      paper = palette === "paper";
    if (palette !== last) {
      sprites = colors.map((color, i) => Array.from({ length: 8 }, (_, j) => spot(color, i >= 7, j, paper)));
      last = palette;
    }
    const { x, y, high, kind, next, pigment, anchor } = m;
    let left = Infinity,
      top = Infinity,
      right = -Infinity,
      bottom = -Infinity;
    for (let i = 1; i <= high; i++)
      if (kind[i]) {
        left = Math.min(left, x[i]);
        top = Math.min(top, y[i]);
        right = Math.max(right, x[i]);
        bottom = Math.max(bottom, y[i]);
      }
    const w = canvas.width,
      h = canvas.height;
    const scale = Math.min(w / Math.max(50 * UNIT, right - left), h / Math.max(50 * UNIT, bottom - top)) * 0.88 * zoom;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = colors[0];
    c.fillRect(0, 0, w, h);
    c.setTransform(
      scale,
      0,
      0,
      scale,
      w * (0.5 + panX) - (scale * (right + left)) / 2,
      h * (0.5 + panY) - (scale * (bottom + top)) / 2,
    );
    c.lineJoin = c.lineCap = "round";
    const paths = colors.map(() => new Path2D());
    const dots = colors.map(() => new Path2D());
    for (let i = 1; i <= high; i++) {
      if (!kind[i]) continue;
      const id = ink(kind[i], pigment[i]);
      const j = next[i],
        a = m.prev[i] || anchor[i];
      const path = paths[id];
      if (!raw && (a || j)) {
        // Interpolate adjacent half-links for the optical view. The raw view
        // below always draws the exact segment between the bead centers.
        const l = a || i,
          r = j || i;
        if (anchor[i]) {
          path.moveTo(x[l], y[l]);
          path.lineTo((x[l] + x[i]) / 2, (y[l] + y[i]) / 2);
        } else path.moveTo((x[l] + x[i]) / 2, (y[l] + y[i]) / 2);
        path.quadraticCurveTo(x[i], y[i], (x[i] + x[r]) / 2, (y[i] + y[r]) / 2);
      }
      if (raw) {
        if (j) {
          path.moveTo(x[i], y[i]);
          path.lineTo(x[j], y[j]);
        }
        if (anchor[i]) {
          path.moveTo(x[i], y[i]);
          path.lineTo(x[a], y[a]);
        }
        const r = kind[i] === PULP ? 325 : 220;
        dots[id].moveTo(x[i] + r, y[i]);
        dots[id].arc(x[i], y[i], r, 0, 2 * Math.PI);
      }
    }
    if (!raw) {
      c.globalCompositeOperation = paper ? "multiply" : "screen";
      for (let i = 1; i <= high; i++) {
        if (!kind[i]) continue;
        const id = ink(kind[i], pigment[i]);
        const noise = hash(m.seed, 0, i, 13);
        const size = (kind[i] === PULP ? 2400 : 1950) + (noise & 511);
        c.globalAlpha = 0.32 + (noise >>> 24) / 380;
        c.drawImage(sprites[id][(noise >> 9) & 7], x[i] - size / 2, y[i] - size / 2, size, size);
      }
      c.globalCompositeOperation = "source-over";
    }
    for (let i = 1; i < colors.length; i++) {
      c.strokeStyle = c.fillStyle = colors[i];
      if (raw) {
        c.globalAlpha = 1;
        c.lineWidth = 90;
        c.stroke(paths[i]);
        c.fill(dots[i]);
      } else if (i < 7) {
        const width = i === 1 ? 1.45 : i === 6 ? 0.84 : 1;
        c.lineWidth = 650 * width;
        c.globalAlpha = 0.27;
        c.stroke(paths[i]);
        c.lineWidth = 205 * width;
        c.globalAlpha = 0.78;
        c.stroke(paths[i]);
        c.strokeStyle = paper ? "#40262a" : "#fff6df";
        c.lineWidth = 75 * width;
        c.globalAlpha = 0.52;
        c.stroke(paths[i]);
      }
    }
    c.globalAlpha = 1;
    return scale * UNIT;
  };
}
