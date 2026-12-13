import type { Organism, TrophGenome } from "./model";

type C = CanvasRenderingContext2D;
const tau = 2 * Math.PI;
const { sin, max, min, pow } = Math;

function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}
function rgb(r: number, g: number, b: number, a = 1) {
  return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a.toFixed(3)})`;
}
function dot(c: C, x: number, y: number, r: number, col: string) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fillStyle = col;
  c.fill();
}
function eye(c: C, x: number, y: number, r: number) {
  dot(c, x, y, r * 1.15, "#0d2233");
  dot(c, x, y, r, "#ffd56f");
  dot(c, x + 0.08 * r, y, r * 0.76, "#08172b");
  dot(c, x + 0.28 * r, y - 0.36 * r, r * 0.28, "#ffffff");
}

export function trophColors(g: TrophGenome, energyRatio: number) {
  const p = g.photo / 16;
  const j = g.jaw / 16;
  const u = g.gut / 16;
  const m = g.fin / 16;
  const v = g.vac / 16;
  const sat = 0.74 + 0.26 * clamp01(energyRatio);

  // photo -> luminous emerald-teal, jaw -> deep obsidian-gold armor, gut -> warm ochre-amber, fin -> coral-crimson, vac -> crystal ice-pearl
  const topR = (30 * p + 42 * j + 178 * u + 195 * m + 165 * v) * sat + 28;
  const topG = (212 * p + 106 * j + 98 * u + 88 * m + 235 * v) * sat + 24;
  const topB = (146 * p + 172 * j + 58 * u + 112 * m + 248 * v) * sat + 20;

  const midR = (76 * p + 238 * j + 216 * u + 235 * m + 205 * v) * sat + 28;
  const midG = (232 * p + 170 * j + 128 * u + 112 * m + 244 * v) * sat + 22;
  const midB = (168 * p + 74 * j + 74 * u + 86 * m + 250 * v) * sat + 18;

  const bellyR = 200 + 38 * v + 14 * u;
  const bellyG = 236 - 24 * u + 12 * p;
  const bellyB = 216 - 48 * u + 28 * v;

  const finR = 90 * p + 248 * j + 222 * u + 252 * m + 195 * v + 10;
  const finG = 236 * p + 188 * j + 136 * u + 120 * m + 245 * v + 10;
  const finB = 186 * p + 84 * j + 82 * u + 92 * m + 252 * v + 8;

  return {
    top: rgb(min(255, topR), min(255, topG), min(255, topB)),
    mid: rgb(min(255, midR), min(255, midG), min(255, midB)),
    belly: rgb(min(255, bellyR), min(255, bellyG), min(255, bellyB)),
    fin: rgb(min(255, finR), min(255, finG), min(255, finB), 0.8),
    finEdge: rgb(min(255, finR + 36), min(255, finG + 36), min(255, finB + 32), 0.92),
  };
}

function liveGutColor(b: Organism): string | null {
  if (b.gut.length === 0) return null;
  let leaf = 0,
    prey = 0,
    det = 0;
  for (const item of b.gut) {
    if (item.origin === "leaf") leaf++;
    else if (item.origin === "prey") prey++;
    else det++;
  }
  const sum = leaf + prey + det;
  // leaf = emerald (86,226,130), prey = living coral-rose (255,122,118), detritus = amber (214,132,70)
  const r = (86 * leaf + 255 * prey + 214 * det) / sum;
  const g = (226 * leaf + 122 * prey + 132 * det) / sum;
  const bl = (130 * leaf + 118 * prey + 70 * det) / sum;
  return rgb(r, g, bl, 0.58 + 0.3 * clamp01(b.gut.length / 4));
}

export function drawTrophOrganism(
  c: C,
  b: Organism,
  age: number,
  bite: number,
  displayGenome?: TrophGenome,
  lineageHue?: number,
) {
  c.lineJoin = "round";
  c.lineCap = "round";

  const g = displayGenome ?? b.genome;
  const p = g.photo / 16;
  const j = g.jaw / 16;
  const u = g.gut / 16;
  const m = g.fin / 16;
  const v = g.vac / 16;

  const maxEnergy = 75 + b.mass * 10;
  const energyRatio = clamp01(b.energy / maxEnergy);
  const cols = trophColors(g, energyRatio);

  const strokeNorm = b.stroking ? clamp01(b.strokeForce / 90) : 0;
  const phase = (b.cycleTick / 8) * tau + age * (b.stroking ? 9.2 : 1.4) + b.id * 1.7;
  const amp = b.stroking ? 3.5 + 14 * strokeNorm : 1.2;

  const xs = [-58 - 12 * m, -32, -6, 22, 50, 74 + j * 24 - p * 8];
  const ys = xs.map((_, idx) => {
    const k = (5 - idx) / 5;
    return sin(phase - idx * 0.9) * amp * k * k;
  });

  const dorsalVault = 1 + 0.58 * v + 0.32 * j + 0.2 * p;
  const ventralBulge = 1 + 0.62 * u + 0.22 * p + 0.14 * energyRatio;
  const peduncle = 5 + 9 * m + 3 * j;

  const dorsalR = [
    peduncle,
    (12 + 4 * m) * dorsalVault,
    24 * dorsalVault,
    27 * (0.88 + 0.42 * j + 0.36 * v),
    19 * (0.85 + 0.44 * j),
    3 + 3 * j + 3 * p,
  ];
  const ventralR = [
    peduncle * 0.9,
    (11 + 3 * m) * ventralBulge,
    24 * ventralBulge,
    26 * ventralBulge,
    16 * (0.88 + 0.32 * u + 0.24 * j),
    3 + 2 * j + 2 * p,
  ];

  // 1. Translucent photosynthetic emerald mantle fronds (strictly proportional to unshaded photo area & real lastPhotons!)
  const clarity = max(0, 1 - g.jaw / 6);
  if (g.photo >= 2 && clarity > 0.08) {
    const photonGlow = clamp01(b.lastPhotons / 16);
    const frondSpan = (14 + 38 * pow(p, 0.72)) * clarity;
    const lobes = 3 + Math.round(g.photo * 0.3);
    c.save();
    for (const side of [-1, 1]) {
      for (let k = 0; k < lobes; k++) {
        const sx = lerp(xs[1], xs[4], k / max(1, lobes - 1));
        const sy = lerp(ys[1], ys[4], k / max(1, lobes - 1)) + side * 14;
        const sway = sin(phase * 0.7 + k * 1.1) * 5;
        const grad = c.createRadialGradient(sx, sy, 2, sx - 6, sy + side * frondSpan * 0.4, frondSpan);
        grad.addColorStop(0, rgb(92 + 120 * photonGlow, 245, 162 + 50 * photonGlow, (0.38 + 0.36 * photonGlow) * clarity));
        grad.addColorStop(0.7, rgb(42, 206, 150, (0.18 + 0.2 * photonGlow) * clarity));
        grad.addColorStop(1, "rgba(42,206,150,0)");
        c.fillStyle = grad;
        c.beginPath();
        c.ellipse(sx - 6 + sway * 0.4, sy + side * frondSpan * 0.36, frondSpan * 0.30, frondSpan * 0.48, side * (0.25 + sway * 0.02), 0, tau);
        c.fill();
      }
    }
    c.restore();
  }

  // 2. Articulated substrate legs when grounded on bed
  if (b.normalLoad > 0 || g.gut >= 6) {
    const grounded = b.normalLoad > 0;
    const legLen = grounded ? 16 + 20 * clamp01(u + 0.3) : 8 + 14 * u;
    const stride = grounded ? clamp01(b.tractionForce / 28) * 14 : 2;
    c.strokeStyle = grounded ? "rgba(255,212,162,0.88)" : "rgba(244,198,150,0.48)";
    c.lineWidth = grounded ? 2.0 : 1.25;
    for (let k = 0; k < 5; k++) {
      const bx = lerp(xs[1] + 6, xs[4] + 2, k / 4);
      const by = lerp(ys[1] + ventralR[1] * 0.85, ys[4] + ventralR[4] * 0.85, k / 4);
      const stepSwing = sin(phase * 1.4 + k * 1.3) * stride;
      c.beginPath();
      c.moveTo(bx, by);
      c.lineTo(bx + stepSwing * 0.5, by + legLen * 0.55);
      c.lineTo(bx + 6 + stepSwing, by + legLen);
      c.stroke();
    }
  }

  // 3. Caudal propulsion fan
  const tailSpan = 16 + 38 * m + 10 * j + 8 * p;
  const tailLen = 20 + 28 * m + 8 * j;
  const tailSwing = b.stroking ? sin(phase + 0.5) * (0.28 + 0.3 * strokeNorm) : 0.03 * sin(phase);
  c.save();
  c.translate(xs[0], ys[0]);
  c.rotate(tailSwing);
  const tailGrad = c.createLinearGradient(0, -tailSpan, -tailLen, tailSpan);
  tailGrad.addColorStop(0, cols.mid);
  tailGrad.addColorStop(0.55, cols.fin);
  tailGrad.addColorStop(1, cols.finEdge);
  c.fillStyle = tailGrad;
  c.beginPath();
  c.moveTo(5, -dorsalR[0]);
  c.quadraticCurveTo(-tailLen * 0.55, -tailSpan * 0.62, -tailLen, -tailSpan);
  c.quadraticCurveTo(-tailLen * (0.58 - 0.22 * m), 0, -tailLen, tailSpan);
  c.quadraticCurveTo(-tailLen * 0.55, tailSpan * 0.62, 5, ventralR[0]);
  c.closePath();
  c.fill();
  c.strokeStyle = "rgba(232,255,245,0.45)";
  c.lineWidth = 1.2;
  c.stroke();
  c.restore();

  // 4. Main curved-spine body silhouette
  c.beginPath();
  c.moveTo(xs[0], ys[0] - dorsalR[0]);
  for (let i = 1; i < 6; i++) {
    const mx = (xs[i - 1] + xs[i]) * 0.5;
    const my = (ys[i - 1] - dorsalR[i - 1] + ys[i] - dorsalR[i]) * 0.5;
    c.quadraticCurveTo(xs[i - 1], ys[i - 1] - dorsalR[i - 1], mx, my);
  }
  c.lineTo(xs[5], ys[5] - 2);
  const jawGap = (2 + 9 * j) * (0.18 + 0.82 * bite);
  c.lineTo(xs[5] - 6 - 5 * j, ys[5] + jawGap * 0.45);
  c.lineTo(xs[5] - 2, ys[5] + 3 + jawGap);
  for (let i = 5; i >= 1; i--) {
    const mx = (xs[i] + xs[i - 1]) * 0.5;
    const my = (ys[i] + ventralR[i] + ys[i - 1] + ventralR[i - 1]) * 0.5;
    c.quadraticCurveTo(xs[i], ys[i] + ventralR[i], mx, my);
  }
  c.lineTo(xs[0], ys[0] + ventralR[0]);
  c.closePath();

  const bodyGrad = c.createLinearGradient(0, -38 * dorsalVault, 0, 38 * ventralBulge);
  bodyGrad.addColorStop(0, cols.top);
  bodyGrad.addColorStop(0.52, cols.mid);
  bodyGrad.addColorStop(1, cols.belly);
  c.fillStyle = bodyGrad;
  c.fill();

  c.save();
  c.clip();

  // Internal crystalline buoyancy vacuole (ONLY when vac >= 2)
  if (g.vac >= 2) {
    const blW = 14 + 34 * v;
    const blH = 6 + 15 * v;
    const blGrad = c.createRadialGradient(xs[2] + 6, ys[2] - 8 * dorsalVault, 1, xs[2] + 6, ys[2] - 7 * dorsalVault, blW);
    blGrad.addColorStop(0, "rgba(246,255,255,0.92)");
    blGrad.addColorStop(0.55, "rgba(170,248,255,0.48)");
    blGrad.addColorStop(1, "rgba(170,248,255,0)");
    c.fillStyle = blGrad;
    c.beginPath();
    c.ellipse(xs[2] + 6, ys[2] - 8 * dorsalVault, blW, blH, -0.05, 0, tau);
    c.fill();
  }

  // Honest chlorophyll veins inside body glowing ONLY with actual absorbed photons
  if (g.photo >= 3) {
    const pg = clamp01(b.lastPhotons / 18);
    c.strokeStyle = rgb(140 + 110 * pg, 255, 172 + 50 * pg, 0.32 + 0.58 * pg);
    c.lineWidth = 1.6 + 1.8 * p;
    for (let k = -1; k <= 1; k++) {
      c.beginPath();
      c.moveTo(xs[1], ys[1] + k * 9);
      c.quadraticCurveTo(xs[3], ys[3] + k * 14, xs[4] + 10, ys[4] + k * 5);
      c.stroke();
    }
  }

  // Honest live gut window
  const gCol = liveGutColor(b);
  if (gCol) {
    const gw = 12 + 24 * u + b.gut.length * 3.2;
    const gh = 6 + 13 * u + b.gut.length * 1.8;
    c.fillStyle = gCol;
    c.beginPath();
    c.ellipse(xs[2] + 8, ys[2] + 10 * ventralBulge, gw, gh, 0.08, 0, tau);
    c.fill();
  }

  // Armored predator/grazer plates & beak crest when jaw >= 4
  if (g.jaw >= 4) {
    c.fillStyle = rgb(10, 34, 58, 0.25 + 0.44 * j);
    for (let s = 0; s < 3; s++) {
      c.fillRect(xs[1] + 14 + s * 22, -55, 6 + 4 * j, 110);
    }
    c.strokeStyle = rgb(255, 224, 145, 0.58 + 0.35 * j);
    c.lineWidth = 2.2 + 2.4 * j;
    c.beginPath();
    c.moveTo(xs[4], ys[4] - dorsalR[4] * 0.72);
    c.lineTo(xs[5], ys[5] - 1);
    c.lineTo(xs[4] + 6, ys[4] + ventralR[4] * 0.55);
    c.stroke();
  }

  if (lineageHue !== undefined) {
    c.strokeStyle = `hsla(${lineageHue}, 92%, 68%, 0.9)`;
    c.lineWidth = 4.2;
    c.beginPath();
    c.moveTo(xs[0] + 6, ys[0]);
    c.quadraticCurveTo(xs[2], ys[2], xs[4], ys[4]);
    c.stroke();
  }
  c.restore();

  c.strokeStyle = "rgba(225,252,240,0.45)";
  c.lineWidth = 1.25;
  c.stroke();

  // Eye (subtle on pure autotrophs, sharp & alert on heterotrophs with jaw/fin)
  if (g.jaw + g.fin >= 3) {
    eye(c, xs[4] + 4, ys[4] - 5, 5.2 + 2.6 * j + 1.2 * m);
  } else {
    dot(c, xs[4] + 6, ys[4] - 4, 3.6, "#163b34");
    dot(c, xs[4] + 7, ys[4] - 5, 1.3, "#e9fff6");
  }

  if (bite > 0.05) {
    dot(c, xs[5] + 2, ys[5] + 2, 4.0 * bite, "rgba(255,196,170,0.92)");
  }
}
