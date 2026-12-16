import { key } from "../tidepool/water";
type C = CanvasRenderingContext2D;
const { sin, cos, PI } = Math;
const rand = (i: number) => key(456, i, 28) / 4294967296;

function ramp(c: C, y: number, h: number, colors: string[]) {
  const g = c.createLinearGradient(0, y, 0, h);
  colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
  return g;
}
function ellipse(
  c: C,
  x: number,
  y: number,
  w: number,
  h: number,
  col: string | CanvasGradient,
  angle = 0,
) {
  c.fillStyle = col;
  c.beginPath();
  c.ellipse(x, y, w, h, angle, 0, PI * 2);
  c.fill();
}
// Cached reefs and sand are inert terrain. All live shoots are drawn separately.
export function landscape(width: number, height: number, dpr: number) {
  const land = document.createElement("canvas");
  land.width = width * dpr;
  land.height = height * dpr;
  const c = land.getContext("2d")!;
  c.scale(dpr, dpr);
  const w = width,
    h = height,
    s = Math.min(w / 1.73, h);
  c.fillStyle = ramp(c, 0, h, [
    "#5bdbdd",
    "#138aa7",
    "#075b79",
    "#073854",
    "#042934",
  ]);
  c.fillRect(0, 0, w, h);
  const pool = c.createRadialGradient(
    w * 0.39,
    -0.09 * h,
    0,
    w * 0.4,
    0,
    s * 0.95,
  );
  pool.addColorStop(0, "#e3ffd6d9");
  pool.addColorStop(0.43, "#55fff12d");
  pool.addColorStop(1, "#35b6c400");
  c.fillStyle = pool;
  c.fillRect(0, 0, w, h);
  // Remote limestone shelves seen through the water.
  for (let j = 0; j < 4; j++) {
    const floor = h * (0.53 + 0.09 * j);
    c.fillStyle = ["#2677874d", "#10597a83", "#0a4359a3", "#083746"][j];
    c.beginPath();
    c.moveTo(0, h);
    for (let i = 0; i <= 300; i++) {
      const x = i / 300,
        bank = (x * 2 - 1) ** 2;
      const y =
        floor -
        h *
          ((0.45 - 0.045 * j) * bank +
            0.046 * sin(23 * x + 4 * j) +
            0.019 * cos(62 * x + j) +
            0.016 * rand(j * 305 + i));
      c.lineTo(w * x, y);
    }
    c.lineTo(w, h);
    c.fill();
  }
  c.fillStyle = ramp(c, h * 0.73, h, [
    "#1b6270",
    "#62978b",
    "#afbb8c",
    "#978666",
  ]);
  c.beginPath();
  c.moveTo(0, h);
  for (let x = 0; x <= w; x += 1)
    c.lineTo(
      x,
      h * (0.752 + 0.016 * sin((x / w) * 9) + 0.008 * sin((x / w) * 17)),
    );
  c.lineTo(w, h);
  c.fill();
  for (let i = 0; i < 3600; i++) {
    const y = 0.775 + 0.235 * rand(i + 4561),
      r = ((0.26 + rand(i + 9441) ** 5 * 4) * s) / 900;
    ellipse(
      c,
      w * rand(i + 212),
      y * h,
      r * 1.8,
      r * 0.54,
      i % 3 ? "#08384342" : "#ffffd55d",
      sin(i) * 0.23,
    );
  }
  // Fans are branched reef skeletons. Each edge forks with a smaller radius.
  function fan(x: number, y: number, r: number, ink: string, n: number) {
    c.save();
    c.translate(x, y);
    c.scale(r, r);
    c.lineCap = "round";
    c.strokeStyle = ink;
    function twig(angle: number, len: number, level: number) {
      c.save();
      c.rotate(angle);
      c.lineWidth = 0.011 + level * 0.006;
      c.beginPath();
      c.moveTo(0, 0.01);
      c.quadraticCurveTo(len * 0.12, -len * 0.64, 0, -len);
      c.stroke();
      c.translate(0, -len);
      if (level) {
        twig(
          -0.14 - rand(n++) * 0.52,
          len * (0.64 + rand(n++) * 0.24),
          level - 1,
        );
        twig(
          0.16 + rand(n++) * 0.52,
          len * (0.6 + rand(n++) * 0.28),
          level - 1,
        );
      } else ellipse(c, 0, 0, 0.014, 0.014, "#ffd39392");
      c.restore();
    }
    for (let j = -2; j <= 2; j++) twig(0.43 * j, 0.28, 5);
    c.restore();
  }
  function stone(x: number, y: number, r: number, k: number) {
    const high = r * (0.39 + rand(k + 31) * 0.62);
    ellipse(c, x, y + r * 0.07, 1.27 * r, 0.23 * r, "#00223440");
    c.save();
    c.translate(x, y);
    c.scale(r, high);
    c.beginPath();
    c.moveTo(-1, 0);
    c.lineTo(-0.88, -0.6);
    c.lineTo(-0.56, -0.77);
    c.lineTo(-0.28, -1);
    c.lineTo(0.48, -0.82);
    c.lineTo(0.86, -0.44);
    c.lineTo(1, 0.07);
    c.lineTo(0.3, 0.21);
    c.lineTo(-0.65, 0.18);
    c.closePath();
    c.fillStyle = ramp(c, -1, 0.22, [
      "#659888",
      "#29595e",
      "#0a3645",
      "#062a36",
    ]);
    c.fill();
    c.clip();
    for (let j = 0; j < 43; j++) {
      const a = k * 53 + j;
      ellipse(
        c,
        rand(a) * 2 - 1,
        rand(a + 2123) * 1.4 - 1,
        0.018 + rand(a + 512) * 0.16,
        0.01 + rand(a + 2222) * 0.06,
        j % 2 ? "#94ca9c28" : "#041b374d",
        -0.39,
      );
    }
    c.restore();
  }
  for (let side = 0; side < 2; side++) {
    const edge = (f: number) => (side ? w - f : f);
    for (let i = 0; i < 28; i++) {
      const x = rand(i + 74 * side) * 0.42;
      stone(
        edge(x * w),
        h * (0.761 + rand(i + 892) * 0.085),
        (0.032 + rand(i + 185) * 0.088) * s * (1 - x * 1.43),
        i + side * 28,
      );
    }
    for (let i = 0; i < 8; i++) {
      const k = side * 44 + i;
      fan(
        edge(w * (0.028 + rand(351 + k) * 0.29)),
        h * (0.86 + rand(284 + k) * 0.07),
        s * (0.053 + 0.14 * rand(983 + k)),
        ["#eb8463", "#cd5347", "#e9ac66", "#a23f50"][i % 4],
        k * 593,
      );
    }
    for (let i = 0; i < 56; i++) {
      const x = rand(i + 321 + 81 * side) * 0.48;
      stone(
        edge(x * w),
        h * (0.907 + rand(i + 356) * 0.1),
        s * (0.01 + rand(i + 294) * 0.085) * (1 - x * 1.65),
        i + side * 56,
      );
    }
  }
  return land;
}

export function waterlight(c: C, w: number, h: number, t: number, sun: number) {
  c.save();
  c.globalCompositeOperation = "screen";
  c.globalAlpha = 0.27 + 0.73 * sun;
  const breadth = Math.min(w, 1.9 * h);
  for (let i = 0; i < 34; i++) {
    const x =
      (rand(i + 16) * 1.24 - 0.12) * w + breadth * 0.034 * sin(i + t * 0.18);
    const dx = (x - w * 0.41) * 0.36 - 0.13 * breadth;
    const thick = breadth * (0.003 + rand(i) ** 3 * 0.059);
    const g = ramp(c, 0, h, ["#f3ffe922", "#96ffe911", "#8fffff00"]);
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x + thick, 0);
    c.lineTo(x + dx + thick * 3, h);
    c.lineTo(x + dx, h);
    c.fill();
  }
  for (let i = 0; i < 185; i++) {
    const x = rand(i + 18) * w + sin(i + t * 0.2) * w * 0.017;
    const y = rand(i + 832) ** 2 * h * 0.061;
    ellipse(
      c,
      x,
      y,
      rand(i + 341) * w * 0.042,
      h * (0.00035 + 0.003 * rand(i + 712)),
      "#dbfff637",
      0.028 * sin(i + t * 0.41),
    );
  }
  // Slow overlapping shafts leave refracted bands on the sandy floor.
  for (let i = 0; i < 108; i++) {
    const x = rand(i + 98) * w + w * 0.036 * cos(t * 0.24 + sin(i));
    const y = (0.78 + rand(i + 184) * 0.23) * h;
    c.strokeStyle = "#aaffdf28";
    c.lineWidth = 1.4 + 2 * rand(i + 543);
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(
      x + 0.029 * w,
      y + sin(t + i) * 8,
      x + 0.062 * w,
      y + cos(i) * 7,
    );
    c.stroke();
  }
  for (let i = 0; i < 240; i++) {
    const x =
      (rand(i + 850) * w +
        t * (0.6 + rand(i + 120) * 1.3) +
        6 * sin(t * 0.28 + i)) %
      w;
    const y = (rand(i + 781) * h + t * 0.83 + sin(t * 0.21 + i) * 5) % h;
    const r = 0.26 + 1.3 * rand(i + 94) ** 3;
    ellipse(c, x, y, r, r, "#e9ffeb55");
  }
  c.restore();
}
// Curved, split-colour ribbon blades and branching leafy stems. Tip height
// follows the measured store. Deflection follows the water at the live tip.
export function blades(
  c: C,
  x: number,
  y: number,
  h: number,
  id: number,
  t: number,
  flow: number,
  depth: number,
) {
  c.save();
  c.translate(x, y);
  const stalks = id % 3 === 1,
    count = stalks ? 5 : 10;
  const size = Math.max(4, h);
  for (let j = 0; j < count; j++) {
    const k = id * 17 + j,
      f = j / count - 0.5,
      r = rand(k);
    const len = size * (j === 0 ? 1 : 0.34 + 0.63 * r);
    const base = f * size * 0.24;
    const drift =
      (flow * 0.003 + 0.045 * sin(0.72 * t + k) + 0.022 * sin(1.37 * t + k)) *
      len;
    const dx = drift + (j ? f * 0.85 : 0) * size;
    const bow = (rand(k + 481) - 0.5) * len * 0.29;
    const a = stalks ? 0.019 : Math.min(0.092, 14 / len);
    const greens = [
      ["#065754", "#3bbc86", "#b1e985"],
      ["#0a4b47", "#24856c", "#7ed190"],
      ["#093c48", "#258f85", "#81cf91"],
      ["#155353", "#7aaf54", "#d9ef97"],
    ][(id + j) % 4];
    const col = ramp(c, 0, -len, greens);
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(base, 0);
    c.bezierCurveTo(
      base + bow - a * len,
      -len * 0.43,
      dx - bow - a * len,
      -len * 0.67,
      dx,
      -len,
    );
    c.bezierCurveTo(
      dx - bow + a * len,
      -len * 0.71,
      base + bow + a * len,
      -len * 0.4,
      base,
      0,
    );
    c.fill();
    c.fillStyle = "#00273d39";
    c.beginPath();
    c.moveTo(base, 0);
    c.bezierCurveTo(base + bow, -len * 0.41, dx - bow, -len * 0.69, dx, -len);
    c.bezierCurveTo(
      dx - bow + a * len,
      -len * 0.71,
      base + bow + a * len,
      -len * 0.4,
      base,
      0,
    );
    c.fill();
    if (stalks) {
      for (let l = 1; l < 12; l++) {
        const q = l / 12,
          z = 1 - q,
          sign = l % 2 ? 1 : -1;
        const bx =
          z ** 3 * base +
          3 * q * z * z * (base + bow) +
          3 * q * q * z * (dx - bow) +
          q ** 3 * dx;
        const by = -len * q * (1.22 - 0.22 * q);
        const width = len * (0.038 + 0.071 * rand(k * 13 + l));
        ellipse(
          c,
          bx + sign * width * 0.55,
          by - width * 0.62,
          width,
          0.3 * width,
          col,
          -sign * (0.7 + 0.16 * sin(k + l + t)),
        );
      }
    }
  }
  if (depth > 0.63) ellipse(c, 0, 1, Math.max(9, size * 0.16), 2, "#0a38465a");
  c.restore();
}
