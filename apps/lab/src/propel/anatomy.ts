import type { PropelGenome, Swimmer } from "./model";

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
 * Fixed physical-to-visual palette across all 5 structural tissues.
 * Never normalized across population; identical genomes render identically across seeds.
 */
export function propelColors(g: PropelGenome, energyRatio: number) {
  const f = g.filter / 16;
  const j = g.jaw / 16;
  const u = g.gut / 16;
  const l = g.float / 16;
  const m = g.fin / 16;
  const sat = 0.74 + 0.26 * clamp01(energyRatio);

  // filter -> pearl-cyan, jaw -> gold-indigo, gut -> terracotta-ochre, float -> luminous ice, fin -> cobalt-coral athletic sheen
  const topR = (45 * f + 38 * j + 172 * u + 140 * l + 28 * m) * sat + 32;
  const topG = (205 * f + 108 * j + 95 * u + 225 * l + 132 * m) * sat + 24;
  const topB = (228 * f + 178 * j + 60 * u + 242 * l + 208 * m) * sat + 20;

  const midR = (108 * f + 235 * j + 216 * u + 195 * l + 82 * m) * sat + 32;
  const midG = (226 * f + 168 * j + 124 * u + 238 * l + 176 * m) * sat + 26;
  const midB = (232 * f + 72 * j + 78 * u + 248 * l + 214 * m) * sat + 20;

  const bellyR = 205 + 38 * l + 12 * u;
  const bellyG = 232 - 28 * u + 16 * l;
  const bellyB = 222 - 52 * u + 24 * l;

  const finR = 135 * f + 248 * j + 220 * u + 185 * l + 245 * m + 12;
  const finG = 236 * f + 185 * j + 135 * u + 242 * l + 125 * m + 10;
  const finB = 242 * f + 84 * j + 86 * u + 250 * l + 92 * m + 8;

  return {
    top: rgb(min(255, topR), min(255, topG), min(255, topB)),
    mid: rgb(min(255, midR), min(255, midG), min(255, midB)),
    belly: rgb(min(255, bellyR), min(255, bellyG), min(255, bellyB)),
    fin: rgb(min(255, finR), min(255, finG), min(255, finB), 0.8),
    finEdge: rgb(min(255, finR + 38), min(255, finG + 38), min(255, finB + 32), 0.92),
  };
}

function liveGutColor(b: Swimmer): string | null {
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
  const r = (255 * bloom + 86 * leaf + 214 * det) / sum;
  const g = (222 * bloom + 226 * leaf + 132 * det) / sum;
  const bl = (102 * bloom + 130 * leaf + 70 * det) / sum;
  return rgb(r, g, bl, 0.56 + 0.3 * clamp01(b.gut.length / 4));
}

/**
 * Honest embodied procedural swimmer driven directly by simulated stroke phase,
 * thrust force, normal bed load, traction force, filter gape, and live gut contents.
 */
export function drawSwimmer(
  c: C,
  b: Swimmer,
  age: number,
  bite: number,
  lineageHue?: number,
) {
  c.lineJoin = "round";
  c.lineCap = "round";

  const g = b.genome;
  const f = g.filter / 16;
  const j = g.jaw / 16;
  const u = g.gut / 16;
  const l = g.float / 16;
  const m = g.fin / 16;

  const maxEnergy = 72 + b.mass * 10;
  const energyRatio = clamp01(b.energy / maxEnergy);
  const cols = propelColors(g, energyRatio);

  // Honest stroke-phase wave: vigorous during active stroke, sleek motionless glide when coasting!
  const strokeNorm = b.stroking ? clamp01(b.strokeForce / 90) : 0;
  const phase = (b.cycleTick / 8) * tau + age * (b.stroking ? 9.5 : 1.2) + b.id * 1.7;
  const amp = b.stroking ? 3.5 + 14.5 * strokeNorm : 1.1;

  // Mantle pulse compression for low-duty pulse-and-glide swimmers during active pulse
  const pulseSqueeze = b.stroking && g.duty <= 3 ? 0.14 * strokeNorm : 0;

  const xs = [-60 - 12 * m, -33, -6, 22, 50, 74 + j * 24];
  const ys = xs.map((_, idx) => {
    const k = (5 - idx) / 5;
    return sin(phase - idx * 0.9) * amp * k * k;
  });

  const dorsalVault = (1 + 0.52 * l + 0.34 * j - 0.15 * f) * (1 - pulseSqueeze);
  const ventralBulge = (1 + 0.65 * u + 0.14 * energyRatio + 0.08 * b.gut.length - 0.14 * f) * (1 - pulseSqueeze);
  const peduncle = 5 + 9 * m + 3 * j;

  const dorsalR = [
    peduncle,
    (12 + 4 * m) * dorsalVault,
    24 * dorsalVault,
    27 * (0.88 + 0.42 * j + 0.36 * l),
    19 * (0.84 + 0.45 * j),
    3 + 3 * j,
  ];
  const ventralR = [
    peduncle * 0.9,
    (11 + 3 * m) * ventralBulge,
    24 * ventralBulge,
    26 * ventralBulge,
    16 * (0.88 + 0.32 * u + 0.25 * j),
    3 + 2 * j,
  ];

  // 1. Articulated substrate traction legs when resting/crawling on sand bed (or dense gut morph)
  if (b.normalLoad > 0 || g.gut >= 5) {
    const grounded = b.normalLoad > 0;
    const legLen = grounded ? 16 + 22 * clamp01(u + 0.3) : 8 + 16 * u;
    const strideAmp = grounded ? clamp01(b.tractionForce / 28) * 14 : 2;
    c.strokeStyle = grounded ? "rgba(255,212,162,0.88)" : "rgba(244,198,150,0.52)";
    c.lineWidth = grounded ? 2.1 : 1.3;
    for (let k = 0; k < 5; k++) {
      const bx = lerp(xs[1] + 6, xs[4] + 2, k / 4);
      const by = lerp(ys[1] + ventralR[1] * 0.85, ys[4] + ventralR[4] * 0.85, k / 4);
      const stepSwing = sin(phase * 1.4 + k * 1.3) * strideAmp;
      const kneeX = bx + stepSwing * 0.5;
      const kneeY = by + legLen * 0.55;
      const footX = bx + 6 + stepSwing;
      const footY = by + legLen;
      c.beginPath();
      c.moveTo(bx, by);
      c.lineTo(kneeX, kneeY);
      c.lineTo(footX, footY);
      c.stroke();
    }
  }

  // 2. Caudal propulsion fan (scales strongly with fin muscle!)
  const tailSpan = 16 + 38 * m + 12 * f + 8 * j;
  const tailLen = 22 + 28 * m + 10 * f;
  const tailSwing = b.stroking ? sin(phase + 0.5) * (0.28 + 0.32 * strokeNorm) : 0.03 * sin(phase);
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
  c.strokeStyle = "rgba(232,255,245,0.48)";
  c.lineWidth = 1.25;
  c.stroke();
  c.strokeStyle = "rgba(255,255,235,0.3)";
  c.lineWidth = 0.9;
  for (let r = -3; r <= 3; r++) {
    c.beginPath();
    c.moveTo(0, r * 1.5);
    c.lineTo(-tailLen * 0.88, (r / 3.2) * tailSpan * 0.86);
    c.stroke();
  }
  c.restore();

  // 3. Dorsal stabilizer fin
  const dorsalH = 10 + 24 * m + 22 * j + 10 * l;
  c.fillStyle = cols.fin;
  c.beginPath();
  c.moveTo(xs[1], ys[1] - dorsalR[1] * 0.85);
  c.quadraticCurveTo(
    xs[2] - 10,
    ys[2] - dorsalR[2] - dorsalH,
    xs[3] + 8,
    ys[3] - dorsalR[3] * 0.88,
  );
  c.lineTo(xs[2], ys[2] - dorsalR[2] * 0.55);
  c.closePath();
  c.fill();
  c.strokeStyle = cols.finEdge;
  c.lineWidth = 1.1;
  c.stroke();

  // 4. Expanded translucent oral/pectoral filter sieve (scales with filter AND live gapeOpen!)
  if (g.filter >= 2) {
    const deploy = 0.45 + 0.55 * b.gapeOpen;
    const fanScale = pow(f, 0.72) * deploy;
    const fanLen = 20 + 58 * fanScale;
    const rays = 4 + Math.round(g.filter * 0.55);
    c.save();
    c.translate(xs[4] + 2, ys[4] + 2);
    c.rotate(-0.12 + 0.1 * sin(phase * 0.6));
    const fanGrad = c.createRadialGradient(0, 0, 2, -fanLen * 0.35, 0, fanLen);
    fanGrad.addColorStop(0, "rgba(185,255,248,0.72)");
    fanGrad.addColorStop(0.65, "rgba(116,238,242,0.34)");
    fanGrad.addColorStop(1, "rgba(180,255,250,0.05)");
    c.fillStyle = fanGrad;
    c.beginPath();
    c.moveTo(0, -5);
    c.quadraticCurveTo(-fanLen * 0.45, -fanLen * 0.75, -fanLen, -fanLen * 0.25);
    c.quadraticCurveTo(-fanLen * 0.85, fanLen * 0.3, -fanLen * 0.35, fanLen * 0.7);
    c.quadraticCurveTo(-8, fanLen * 0.2, 0, 7);
    c.closePath();
    c.fill();
    c.strokeStyle = "rgba(218,255,252,0.58)";
    c.lineWidth = 1.0;
    for (let r = 0; r < rays; r++) {
      const a = lerp(-0.85, 0.78, r / max(1, rays - 1));
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(-cos(a) * fanLen * 0.92, sin(a) * fanLen * 0.74);
      c.stroke();
    }
    c.restore();

    // Open anterior sieving hoop when actively ram-filtering moving water
    if (b.gapeOpen > 0.18) {
      const hoopR = (7 + 16 * f) * b.gapeOpen;
      c.strokeStyle = "rgba(198,255,246,0.72)";
      c.fillStyle = "rgba(142,246,242,0.22)";
      c.lineWidth = 1.4;
      c.beginPath();
      c.ellipse(xs[5] + 4, ys[5] + 2, hoopR * 0.45, hoopR, 0.1, 0, tau);
      c.fill();
      c.stroke();
    }
  }

  // 5. Main 6-station curved-spine body silhouette
  c.beginPath();
  c.moveTo(xs[0], ys[0] - dorsalR[0]);
  for (let i = 1; i < 6; i++) {
    const mx = (xs[i - 1] + xs[i]) * 0.5;
    const my = (ys[i - 1] - dorsalR[i - 1] + ys[i] - dorsalR[i]) * 0.5;
    c.quadraticCurveTo(xs[i - 1], ys[i - 1] - dorsalR[i - 1], mx, my);
  }
  c.lineTo(xs[5], ys[5] - 2);
  const jawGap = (2 + 8 * j) * (0.2 + 0.8 * bite) + 6 * b.gapeOpen;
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

  c.save();
  c.clip();

  // Internal translucent buoyancy bladder (strictly scaled by g.float)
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
    blGrad.addColorStop(0, "rgba(240,255,252,0.9)");
    blGrad.addColorStop(0.55, "rgba(160,248,255,0.44)");
    blGrad.addColorStop(1, "rgba(160,248,255,0)");
    c.fillStyle = blGrad;
    c.beginPath();
    c.ellipse(xs[2] + 6, ys[2] - 8 * dorsalVault, blW, blH, -0.06, 0, tau);
    c.fill();
  }

  // Honest live gut window (ONLY when currently holding gut items)
  const gCol = liveGutColor(b);
  if (gCol) {
    const gw = 12 + 24 * u + b.gut.length * 3.2;
    const gh = 6 + 13 * u + b.gut.length * 1.8;
    c.fillStyle = gCol;
    c.beginPath();
    c.ellipse(xs[2] + 8, ys[2] + 10 * ventralBulge, gw, gh, 0.08, 0, tau);
    c.fill();
  }

  // Structural jaw bands & reinforced beak crest
  if (g.jaw >= 4) {
    c.fillStyle = rgb(10, 34, 58, 0.24 + 0.44 * j);
    for (let s = 0; s < 3; s++) {
      c.fillRect(xs[1] + 14 + s * 22, -55, 6 + 4 * j, 110);
    }
    c.strokeStyle = rgb(255, 232, 165, 0.55 + 0.35 * j);
    c.lineWidth = 2 + 2.5 * j;
    c.beginPath();
    c.moveTo(xs[4], ys[4] - dorsalR[4] * 0.7);
    c.lineTo(xs[5], ys[5] - 1);
    c.lineTo(xs[4] + 6, ys[4] + ventralR[4] * 0.5);
    c.stroke();
  }

  // Posterior muscle striations when fin >= 5
  if (g.fin >= 5) {
    c.strokeStyle = rgb(255, 210, 140, 0.25 + 0.35 * m);
    c.lineWidth = 1.6;
    for (let k = 0; k < 4; k++) {
      const cx = xs[0] + 14 + k * 11;
      c.beginPath();
      c.moveTo(cx - 5, -14);
      c.lineTo(cx + 4, 0);
      c.lineTo(cx - 5, 14);
      c.stroke();
    }
  }

  c.strokeStyle = "rgba(255,253,220,0.52)";
  c.lineWidth = 3.0;
  c.beginPath();
  c.moveTo(xs[1], ys[1] - dorsalR[1] * 0.85);
  c.quadraticCurveTo(xs[3], ys[3] - dorsalR[3] * 1.05, xs[5] - 6, ys[5] - 4);
  c.stroke();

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

  // Paired pectoral steering fin (sculls with turning torque & stroke phase)
  c.save();
  c.translate(xs[3] + 4, ys[3] + 5);
  const pecAngle = -0.3 + (b.stroking ? 0.36 * sin(phase + 0.9) : 0.08 * sin(phase));
  c.rotate(pecAngle);
  c.fillStyle = cols.fin;
  c.beginPath();
  c.moveTo(0, -3);
  c.quadraticCurveTo(-18 - 18 * m - 10 * f, -10, -28 - 20 * m - 12 * f, 4);
  c.quadraticCurveTo(-16, 15, 0, 5);
  c.closePath();
  c.fill();
  c.restore();

  eye(c, xs[4] + 4, ys[4] - 5, 6.2 + 2.2 * j);

  if (bite > 0.05) {
    dot(c, xs[5] + 2, ys[5] + 2, 3.8 * bite, "rgba(255,250,196,0.9)");
  }
}

export function drawSwimmerHeadOn(c: C, b: Swimmer, age: number) {
  const g = b.genome;
  const f = g.filter / 16;
  const j = g.jaw / 16;
  const u = g.gut / 16;
  const l = g.float / 16;
  const m = g.fin / 16;
  const cols = propelColors(g, clamp01(b.energy / (72 + b.mass * 10)));

  const rx = 12 + 8 * u + 6 * j - 3 * f;
  const ry = 20 + 14 * l + 12 * j + 10 * u;
  const flick = b.stroking ? sin(age * 9 + b.id * 2.1) : 0.1 * sin(age * 2 + b.id);

  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    c.rotate(0.24 * flick);
    c.fillStyle = cols.fin;
    c.beginPath();
    c.moveTo(rx * 0.5, 2);
    c.quadraticCurveTo(rx * (1.8 + 1.5 * m + f), 2, rx * (2.2 + 1.8 * m + 1.2 * f), ry * 0.44);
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
  dot(c, 0, ry * 0.12, 2 + 2.2 * j + 4 * b.gapeOpen, "#102338");
}
