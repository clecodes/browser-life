import type { Body, Genome } from "./model";

type C = CanvasRenderingContext2D;
const tau = 2 * Math.PI;
const { sin, cos, max, min, pow } = Math;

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

/**
 * Fixed physical-to-visual color transfer function.
 * NEVER normalizes across population; identical genomes always draw identically across seeds.
 */
export function tissueColors(g: Genome, energyRatio: number) {
  const f = g.filter / 16;
  const j = g.jaw / 16;
  const u = g.gut / 16;
  const l = g.float / 16;
  const sat = 0.72 + 0.28 * clamp01(energyRatio);

  // Dorsal body pigment: filter -> aqua-silver, jaw -> deep indigo-gold, gut -> warm terracotta-ochre, float -> luminous pearl-cyan
  const topR = lerp(42, 42 * f + 28 * j + 168 * u + 120 * l, 1) * sat + 30;
  const topG = lerp(120, 205 * f + 96 * j + 102 * u + 225 * l, 1) * sat + 25;
  const topB = lerp(150, 225 * f + 185 * j + 66 * u + 235 * l, 1) * sat + 20;

  const midR = (105 * f + 235 * j + 208 * u + 185 * l) * sat + 35;
  const midG = (225 * f + 165 * j + 132 * u + 235 * l) * sat + 28;
  const midB = (232 * f + 72 * j + 88 * u + 245 * l) * sat + 22;

  const bellyR = 205 + 40 * l;
  const bellyG = 235 - 25 * u + 15 * l;
  const bellyB = 225 - 50 * u + 25 * l;

  const finR = 135 * f + 250 * j + 220 * u + 185 * l + 15;
  const finG = 238 * f + 185 * j + 145 * u + 242 * l + 10;
  const finB = 242 * f + 84 * j + 95 * u + 250 * l + 5;

  return {
    top: rgb(min(255, topR), min(255, topG), min(255, topB)),
    mid: rgb(min(255, midR), min(255, midG), min(255, midB)),
    belly: rgb(min(255, bellyR), min(255, bellyG), min(255, bellyB)),
    fin: rgb(min(255, finR), min(255, finG), min(255, finB), 0.78),
    finEdge: rgb(min(255, finR + 40), min(255, finG + 40), min(255, finB + 35), 0.9),
  };
}

/**
 * Honest gut coloration strictly from currently held gut contents (never lifetime history).
 */
function gutColor(b: Body): string | null {
  if (b.gut.length === 0) return null;
  let bloom = 0,
    leaf = 0,
    det = 0;
  for (const item of b.gut) {
    if (item.origin === "bloom") bloom++;
    else if (item.origin === "leaf") leaf++;
    else det++;
  }
  const sum = bloom + leaf + det;
  // bloom = gold (255,222,102), leaf = emerald (86,226,130), detritus = amber (214,132,70)
  const r = (255 * bloom + 86 * leaf + 214 * det) / sum;
  const g = (222 * bloom + 226 * leaf + 132 * det) / sum;
  const bl = (102 * bloom + 130 * leaf + 70 * det) / sum;
  return rgb(r, g, bl, 0.52 + 0.32 * clamp01(b.gut.length / 4));
}

/**
 * One continuous 6-section curved-spine procedural body.
 * Every visible anatomical feature maps directly to an active physical parameter.
 */
export function drawOrganism(
  c: C,
  b: Body,
  age: number,
  bite: number,
  lineageHue?: number,
  displayGenome?: Genome,
) {
  c.lineJoin = "round";
  c.lineCap = "round";

  const g = displayGenome ?? b.genome;
  const f = g.filter / 16;
  const j = g.jaw / 16;
  const u = g.gut / 16;
  const l = g.float / 16;

  const maxEnergy = 80 + b.mass * 12;
  const energyRatio = clamp01(b.energy / maxEnergy);
  const cols = tissueColors(g, energyRatio);

  // Traveling wave along the 6-section spine, amplitude driven by real thrust effort
  const effortNorm = clamp01(b.effort / 130);
  const freq = 4.2 + 4.8 * effortNorm + 1.5 * f;
  const phase = age * freq + b.id * 2.399;
  const amp = 4.5 + 8.5 * effortNorm;

  // 6 spine stations from tail root (0) to snout tip (5)
  const xs = [-58, -32, -6, 22, 50, 76 + j * 22];
  const ys = xs.map((_, idx) => {
    const k = (5 - idx) / 5; // tail waves more than head
    return sin(phase - idx * 0.85) * amp * k * k;
  });

  // Dorsal & ventral half-heights at each of the 6 sections from physical tissues
  const dorsalVault = 1 + 0.55 * l + 0.35 * j - 0.18 * f;
  const ventralBulge = 1 + 0.62 * u + 0.15 * energyRatio + 0.08 * b.gut.length - 0.15 * f;
  const dorsalR = [
    5 + 4 * j,
    13 * dorsalVault,
    24 * dorsalVault,
    27 * (0.9 + 0.4 * j + 0.35 * l),
    19 * (0.85 + 0.45 * j),
    3 + 3 * j,
  ];
  const ventralR = [
    5 + 3 * j,
    12 * ventralBulge,
    24 * ventralBulge,
    26 * ventralBulge,
    16 * (0.9 + 0.3 * u + 0.25 * j),
    3 + 2 * j,
  ];

  // 1. Caudal tail fan (scales with mass & propulsion / filter-slenderness)
  const tailSpan = 22 + 18 * j + 16 * f + 6 * l;
  const tailLen = 28 + 14 * f + 10 * j;
  const tailSwing = sin(phase + 0.6) * (0.18 + 0.22 * effortNorm);
  c.save();
  c.translate(xs[0], ys[0]);
  c.rotate(tailSwing);
  const tailGrad = c.createLinearGradient(0, -tailSpan, -tailLen, tailSpan);
  tailGrad.addColorStop(0, cols.mid);
  tailGrad.addColorStop(0.5, cols.fin);
  tailGrad.addColorStop(1, cols.finEdge);
  c.fillStyle = tailGrad;
  c.beginPath();
  c.moveTo(4, -dorsalR[0]);
  c.quadraticCurveTo(-tailLen * 0.55, -tailSpan * 0.6, -tailLen, -tailSpan);
  c.quadraticCurveTo(-tailLen * (0.62 - 0.18 * f), 0, -tailLen, tailSpan);
  c.quadraticCurveTo(-tailLen * 0.55, tailSpan * 0.6, 4, ventralR[0]);
  c.closePath();
  c.fill();
  c.strokeStyle = "rgba(230,255,245,0.42)";
  c.lineWidth = 1.2;
  c.stroke();
  // Delicate caudal rays
  c.strokeStyle = "rgba(255,255,235,0.28)";
  c.lineWidth = 0.9;
  for (let r = -3; r <= 3; r++) {
    c.beginPath();
    c.moveTo(0, r * 1.4);
    c.lineTo(-tailLen * 0.88, (r / 3.2) * tailSpan * 0.88);
    c.stroke();
  }
  c.restore();

  // 2. Dorsal crest/fin (taller with float/jaw, sweeping with filter)
  const dorsalH = 12 + 26 * j + 14 * f + 10 * l;
  c.fillStyle = cols.fin;
  c.beginPath();
  c.moveTo(xs[1], ys[1] - dorsalR[1] * 0.85);
  c.quadraticCurveTo(
    xs[2] - 12,
    ys[2] - dorsalR[2] - dorsalH,
    xs[3] + 6,
    ys[3] - dorsalR[3] * 0.9,
  );
  c.lineTo(xs[2], ys[2] - dorsalR[2] * 0.6);
  c.closePath();
  c.fill();
  c.strokeStyle = cols.finEdge;
  c.lineWidth = 1.1;
  c.stroke();

  // 3. Feathery filter fans (ONLY pronounced when g.filter > 2; honest drag & sweep surface!)
  if (g.filter >= 2) {
    const fanScale = pow(f, 0.75);
    const fanLen = 22 + 54 * fanScale;
    const rays = 4 + Math.round(g.filter * 0.5);
    c.save();
    c.translate(xs[3] + 8, ys[3] + 2);
    c.rotate(-0.2 + 0.14 * sin(phase * 0.7));
    const fanGrad = c.createRadialGradient(0, 0, 2, -fanLen * 0.4, 0, fanLen);
    fanGrad.addColorStop(0, "rgba(185,255,248,0.68)");
    fanGrad.addColorStop(0.65, "rgba(116,238,242,0.34)");
    fanGrad.addColorStop(1, "rgba(180,255,250,0.06)");
    c.fillStyle = fanGrad;
    c.beginPath();
    c.moveTo(0, -4);
    c.quadraticCurveTo(-fanLen * 0.45, -fanLen * 0.72, -fanLen, -fanLen * 0.25);
    c.quadraticCurveTo(-fanLen * 0.85, fanLen * 0.28, -fanLen * 0.35, fanLen * 0.68);
    c.quadraticCurveTo(-8, fanLen * 0.2, 0, 6);
    c.closePath();
    c.fill();
    c.strokeStyle = "rgba(218,255,252,0.55)";
    c.lineWidth = 1.0;
    for (let r = 0; r < rays; r++) {
      const a = lerp(-0.85, 0.75, r / max(1, rays - 1));
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(-cos(a) * fanLen * 0.92, sin(a) * fanLen * 0.72);
      c.stroke();
    }
    c.restore();
  }

  // 4. Ventral benthic barbels / suction fringe (ONLY pronounced when g.gut >= 5)
  if (g.gut >= 5) {
    const barbLen = 10 + 26 * u;
    c.strokeStyle = "rgba(248,204,158,0.72)";
    c.lineWidth = 1.3;
    for (let k = 0; k < 4; k++) {
      const bx = lerp(xs[3], xs[5] - 8, k / 3);
      const by = lerp(ys[3] + ventralR[3] * 0.82, ys[5] + ventralR[5], k / 3);
      c.beginPath();
      c.moveTo(bx, by);
      c.quadraticCurveTo(
        bx + 6 + sin(phase + k) * 5,
        by + barbLen * 0.6,
        bx + 12 + sin(phase + k * 1.1) * 7,
        by + barbLen,
      );
      c.stroke();
    }
  }

  // 5. Main body silhouette from the 6 dorsal & ventral cross-sections
  c.beginPath();
  c.moveTo(xs[0], ys[0] - dorsalR[0]);
  for (let i = 1; i < 6; i++) {
    const mx = (xs[i - 1] + xs[i]) * 0.5;
    const my = (ys[i - 1] - dorsalR[i - 1] + ys[i] - dorsalR[i]) * 0.5;
    c.quadraticCurveTo(xs[i - 1], ys[i - 1] - dorsalR[i - 1], mx, my);
  }
  c.lineTo(xs[5], ys[5] - 2);
  // Mouth / jaw aperture
  const jawGap = (2 + 7 * j) * (0.25 + 0.75 * bite);
  c.lineTo(xs[5] - 6 - 4 * j, ys[5] + jawGap * 0.45);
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

  // Clipped internal anatomy (translucent bladder, honest gut contents, structural jaw ridges)
  c.save();
  c.clip();

  // 5a. Translucent internal dorsal buoyancy/lipid bladder (scales directly with g.float!)
  if (g.float >= 2) {
    const blW = 14 + 34 * l;
    const blH = 5 + 14 * l;
    const blGrad = c.createRadialGradient(
      xs[2] + 6,
      ys[2] - 8 * dorsalVault,
      1,
      xs[2] + 6,
      ys[2] - 7 * dorsalVault,
      blW,
    );
    blGrad.addColorStop(0, "rgba(240,255,252,0.88)");
    blGrad.addColorStop(0.55, "rgba(160,248,255,0.42)");
    blGrad.addColorStop(1, "rgba(160,248,255,0)");
    c.fillStyle = blGrad;
    c.beginPath();
    c.ellipse(xs[2] + 6, ys[2] - 8 * dorsalVault, blW, blH, -0.06, 0, tau);
    c.fill();
  }

  // 5b. Honest translucent gut window (color = actual ingested & recent assimilated food)
  const gCol = gutColor(b);
  if (gCol) {
    const gw = 12 + 24 * u + b.gut.length * 3.2;
    const gh = 6 + 13 * u + b.gut.length * 1.8;
    c.fillStyle = gCol;
    c.beginPath();
    c.ellipse(xs[2] + 8, ys[2] + 10 * ventralBulge, gw, gh, 0.08, 0, tau);
    c.fill();
  }

  // 5c. Structural armor bars / muscular bands (ONLY visible when g.jaw >= 4)
  if (g.jaw >= 4) {
    c.fillStyle = rgb(10, 34, 58, 0.22 + 0.42 * j);
    for (let s = 0; s < 3; s++) {
      const sx = xs[1] + 14 + s * 22;
      c.fillRect(sx, -55, 6 + 4 * j, 110);
    }
    // Reinforced beak crest
    c.strokeStyle = rgb(255, 232, 165, 0.55 + 0.35 * j);
    c.lineWidth = 2 + 2.5 * j;
    c.beginPath();
    c.moveTo(xs[4], ys[4] - dorsalR[4] * 0.7);
    c.lineTo(xs[5], ys[5] - 1);
    c.lineTo(xs[4] + 6, ys[4] + ventralR[4] * 0.5);
    c.stroke();
  }

  // Subtle dorsal rim highlight
  c.strokeStyle = "rgba(255,253,220,0.52)";
  c.lineWidth = 3.2;
  c.beginPath();
  c.moveTo(xs[1], ys[1] - dorsalR[1] * 0.85);
  c.quadraticCurveTo(xs[3], ys[3] - dorsalR[3] * 1.05, xs[5] - 6, ys[5] - 4);
  c.stroke();

  // Optional lineage overlay accent (ONLY when explicitly enabled by diagnostic toggle!)
  if (lineageHue !== undefined) {
    c.strokeStyle = `hsla(${lineageHue}, 92%, 68%, 0.9)`;
    c.lineWidth = 4.2;
    c.beginPath();
    c.moveTo(xs[0] + 6, ys[0]);
    c.quadraticCurveTo(xs[2], ys[2], xs[4], ys[4]);
    c.stroke();
  }

  c.restore();

  // Body outline rim
  c.strokeStyle = "rgba(225,252,240,0.45)";
  c.lineWidth = 1.25;
  c.stroke();

  // 6. Paired pectoral fin (articulated)
  c.save();
  c.translate(xs[3] + 4, ys[3] + 5);
  c.rotate(-0.32 + 0.24 * sin(phase + 0.9));
  c.fillStyle = cols.fin;
  c.beginPath();
  c.moveTo(0, -3);
  c.quadraticCurveTo(-18 - 14 * f, -10, -28 - 16 * f, 4);
  c.quadraticCurveTo(-16, 15, 0, 5);
  c.closePath();
  c.fill();
  c.restore();

  // 7. Eye (positioned cleanly at anterior station)
  eye(c, xs[4] + 4, ys[4] - 5, 6.2 + 2.2 * j);

  // Bite flash at exact mouth aperture
  if (bite > 0.05) {
    dot(c, xs[5] + 2, ys[5] + 2, 3.6 * bite, "rgba(255,250,196,0.9)");
  }
}

/**
 * Head-on view during smooth yaw transitions, derived from the same physical tissues.
 */
export function drawHeadOn(c: C, b: Body, age: number) {
  const g = b.genome;
  const f = g.filter / 16;
  const j = g.jaw / 16;
  const u = g.gut / 16;
  const l = g.float / 16;
  const cols = tissueColors(g, clamp01(b.energy / (80 + b.mass * 12)));

  const rx = 12 + 8 * u + 6 * j - 3 * f;
  const ry = 20 + 14 * l + 12 * j + 10 * u;
  const flick = sin(age * 6 + b.id * 2.399);

  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    c.rotate(0.2 * flick);
    c.fillStyle = cols.fin;
    c.beginPath();
    c.moveTo(rx * 0.5, 2);
    c.quadraticCurveTo(rx * (1.8 + 1.4 * f), 2, rx * (2.2 + 1.8 * f), ry * 0.42);
    c.quadraticCurveTo(rx * 1.2, ry * 0.32, 0, ry * 0.3);
    c.fill();
    c.restore();
  }

  c.beginPath();
  c.ellipse(0, 0, rx, ry, 0, 0, tau);
  const grad = c.createLinearGradient(0, -ry, 0, ry);
  grad.addColorStop(0, cols.top);
  grad.addColorStop(0.55, cols.mid);
  grad.addColorStop(1, cols.belly);
  c.fillStyle = grad;
  c.fill();

  for (const side of [-1, 1]) {
    eye(c, side * rx * 0.78, -ry * 0.14, 4.6 + 1.4 * j);
  }
  dot(c, 0, ry * 0.12, 2 + 1.8 * j, "#102338");
}
