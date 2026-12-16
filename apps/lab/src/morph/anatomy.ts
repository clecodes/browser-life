import type { BodyGeometry, SegmentNode, TissueMix } from "./geometry";
import type { MorphBody } from "./model";

type C = CanvasRenderingContext2D;
const { atan2, cos, hypot, max, min, sin, PI } = Math;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function segmentHue(t: TissueMix, photoGlow: number): {
  base: string;
  hi: string;
  rim: string;
  accent: string;
} {
  const s = 8;
  const p = t.photo / s;
  const j = t.jaw / s;
  const g = t.gut / s;
  const f = t.fin / s;
  const v = t.vac / s;

  const r = Math.round(clamp(55 * p + 220 * j + 205 * g + 235 * f + 125 * v + 12 * photoGlow, 28, 252));
  const gr = Math.round(clamp(205 * p + 120 * j + 150 * g + 110 * f + 205 * v + 44 * photoGlow, 40, 255));
  const b = Math.round(clamp(138 * p + 68 * j + 78 * g + 104 * f + 245 * v + 22 * photoGlow, 40, 255));

  const rHi = Math.min(255, r + 48);
  const gHi = Math.min(255, gr + 52);
  const bHi = Math.min(255, b + 46);
  const rLo = Math.max(12, Math.round(r * 0.48));
  const gLo = Math.max(18, Math.round(gr * 0.52));
  const bLo = Math.max(24, Math.round(b * 0.56));

  return {
    base: `rgb(${r},${gr},${b})`,
    hi: `rgb(${rHi},${gHi},${bHi})`,
    rim: `rgba(${rHi},${gHi},${bHi},0.72)`,
    accent: `rgb(${rLo},${gLo},${bLo})`,
  };
}

interface ProjectedSeg {
  seg: SegmentNode;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  zMid: number;
  rad: number;
  wid: number;
}

const U = 24; // pixels per morph geometry unit at drawScale = 1

export function drawMorphOrganism(
  c: C,
  body: MorphBody,
  time: number,
  bite: number,
  geomOverride?: BodyGeometry,
  options?: { blackSilhouette?: boolean; lineageHue?: number },
) {
  const geom = geomOverride ?? body.geom;
  const black = Boolean(options?.blackSilhouette);
  const photoGlow = clamp(body.lastPhotons / 18, 0, 1);

  // Honest motion phase: wave amplitude strictly follows active strokeForce or bed traction
  const activeStroke = body.stroking ? clamp(body.strokeForce / 75, 0.15, 1.35) : 0;
  const activeCrawl = body.normalLoad > 0.5 ? clamp(body.tractionForce / 30, 0, 1) : 0;
  const phase = (body.cycleTick / 8) * PI * 2 + time * 1.1;

  // Project segments with live articulated flexion along the spine & appendages
  const projected: ProjectedSeg[] = [];
  const pById = new Map<number, ProjectedSeg>();

  for (const seg of geom.segments) {
    const parentP = seg.parent >= 0 ? pById.get(seg.parent) : undefined;
    const x0 = parentP
      ? seg.id === 1
        ? (seg.x0 - geom.comX) * U
        : seg.isLateral
          ? (parentP.x0 + parentP.x1) * 0.5
          : parentP.x1
      : (seg.x0 - geom.comX) * U;
    const y0 = parentP
      ? seg.id === 1
        ? seg.y0 * U
        : seg.isLateral
          ? (parentP.y0 + parentP.y1) * 0.5
          : parentP.y1
      : seg.y0 * U;

    let dx = (seg.x1 - seg.x0) * U;
    let dy = (seg.y1 - seg.y0) * U;
    const dz = (seg.z1 - seg.z0) * U;

    // Articulated stroke wave on posterior axial and lateral fin/walking segments
    if (!seg.isLateral && seg.depth >= 1) {
      const wave = sin(phase - seg.depth * 0.85) * activeStroke * (0.14 + 0.08 * seg.depth);
      const ca = cos(wave);
      const sa = sin(wave);
      const ndx = dx * ca - dy * sa;
      const ndy = dx * sa + dy * ca;
      dx = ndx;
      dy = ndy;
    } else if (seg.isLateral) {
      const isPaddle = seg.tissue.fin >= 2;
      const isLeg = seg.y1 < -0.15 && activeCrawl > 0.02;
      const sweep = isLeg
        ? sin(phase * 1.5 + seg.id * 1.9) * activeCrawl * 0.42
        : isPaddle
          ? sin(phase - seg.depth * 0.7 + (seg.azim > 0 ? 0 : PI * 0.4)) * activeStroke * 0.48
          : sin(time * 0.7 + seg.id) * 0.04;
      const ca = cos(sweep);
      const sa = sin(sweep);
      const ndx = dx * ca - dy * sa;
      const ndy = dx * sa + dy * ca;
      dx = ndx;
      dy = ndy;
    }

    // 2.5D projection of local z into mild vertical parallax so 3D radial whorls read cleanly
    const pyOff = dz * 0.34;
    const x1 = x0 + dx;
    const y1 = y0 - (dy + pyOff); // canvas +y is downward
    const pSeg: ProjectedSeg = {
      seg,
      x0,
      y0,
      x1,
      y1,
      zMid: (seg.z0 + seg.z1) * 0.5,
      rad: seg.radius * U,
      wid: seg.width * U,
    };
    projected.push(pSeg);
    pById.set(seg.id, pSeg);
  }

  // Sort back-to-front by local z so rear fronds/paddles render behind axial trunk
  const ordered = [...projected].sort((a, b) => a.zMid - b.zMid);
  const rearLaterals = ordered.filter((p) => p.seg.isLateral && p.zMid < 0);
  const axials = projected.filter((p) => !p.seg.isLateral);
  const frontLaterals = ordered.filter((p) => p.seg.isLateral && p.zMid >= 0);

  // 1. Rear lateral appendages
  for (const p of rearLaterals) {
    drawAppendage(c, p, photoGlow, black, 0.84);
  }

  // 2. Continuous axial living skin (membrane envelope across head + trunk + tail chain)
  drawAxialSkin(c, axials, body, photoGlow, black, options?.lineageHue);

  // 3. Forefront lateral appendages (with fork membrane gussets)
  for (const p of frontLaterals) {
    drawAppendage(c, p, photoGlow, black, 0.96);
  }

  // 4. Anterior jaw mandibles + eye on head segment 0
  const head = pById.get(0);
  if (head) {
    drawHeadFeatures(c, head, body, bite, black);
  }
}

function drawAppendage(
  c: C,
  p: ProjectedSeg,
  photoGlow: number,
  black: boolean,
  alpha: number,
) {
  const { seg, x0, y0, x1, y1, rad, wid } = p;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = max(3, hypot(dx, dy));
  const ang = atan2(dy, dx);
  const t = seg.tissue;
  const isFrond = t.photo >= t.fin && t.photo >= t.vac && t.photo >= 2;
  const isFin = t.fin >= 2 && !isFrond;
  const isVac = t.vac >= 3 && !isFrond;
  const wHalf = max(rad * 0.72, wid * 0.56);

  c.save();
  c.translate(x0, y0);
  c.rotate(ang);
  c.globalAlpha *= alpha;

  if (black) {
    c.fillStyle = "#061018";
    c.beginPath();
    c.moveTo(0, -rad * 0.62);
    c.bezierCurveTo(len * 0.32, -wHalf * 1.12, len * 0.82, -wHalf * 0.92, len, 0);
    c.bezierCurveTo(len * 0.82, wHalf * 0.92, len * 0.32, wHalf * 1.12, 0, rad * 0.62);
    c.closePath();
    c.fill();
    c.restore();
    return;
  }

  const col = segmentHue(t, photoGlow);

  // Fork membrane gusset connecting smoothly to parent
  const gus = c.createRadialGradient(0, 0, 1, 0, 0, rad * 1.45);
  gus.addColorStop(0, col.base);
  gus.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = gus;
  c.beginPath();
  c.arc(0, 0, rad * 1.25, 0, PI * 2);
  c.fill();

  const grad = c.createLinearGradient(0, -wHalf, len, wHalf);
  grad.addColorStop(0, col.base);
  grad.addColorStop(0.55, col.hi);
  grad.addColorStop(1, col.accent);

  c.fillStyle = grad;
  c.beginPath();
  if (isFrond) {
    // Scalloped emerald leaf-frond silhouette
    c.moveTo(0, -rad * 0.45);
    c.bezierCurveTo(len * 0.25, -wHalf * 1.15, len * 0.65, -wHalf * 1.25, len * 0.88, -wHalf * 0.48);
    c.quadraticCurveTo(len * 1.06, 0, len * 0.88, wHalf * 0.48);
    c.bezierCurveTo(len * 0.65, wHalf * 1.25, len * 0.25, wHalf * 1.15, 0, rad * 0.45);
  } else if (isFin) {
    // Swept translucent coral paddle with flared tip
    c.moveTo(0, -rad * 0.44);
    c.quadraticCurveTo(len * 0.48, -wHalf * 0.72, len * 0.98, -wHalf * 0.98);
    c.quadraticCurveTo(len * 1.08, 0, len * 0.98, wHalf * 0.98);
    c.quadraticCurveTo(len * 0.48, wHalf * 0.72, 0, rad * 0.44);
  } else {
    // Tapered organic limb / vac-bladder lobe
    c.moveTo(0, -rad * 0.64);
    c.bezierCurveTo(len * 0.34, -wHalf * 1.05, len * 0.82, -wHalf * 0.86, len, 0);
    c.bezierCurveTo(len * 0.82, wHalf * 0.86, len * 0.34, wHalf * 1.05, 0, rad * 0.64);
  }
  c.closePath();
  c.fill();

  // Internal detail strictly matched to segment tissue
  if (isFrond) {
    c.strokeStyle = `rgba(198,255,190,${(0.32 + 0.48 * photoGlow).toFixed(3)})`;
    c.lineWidth = 1.15;
    c.beginPath();
    c.moveTo(2, 0);
    c.lineTo(len * 0.88, 0);
    for (let k = 1; k <= 3; k++) {
      const f = k * 0.24;
      c.moveTo(len * f, 0);
      c.lineTo(len * (f + 0.18), -wHalf * 0.68);
      c.moveTo(len * f, 0);
      c.lineTo(len * (f + 0.18), wHalf * 0.68);
    }
    c.stroke();
    if (photoGlow > 0.08) {
      c.fillStyle = `rgba(130,255,195,${(0.24 * photoGlow).toFixed(3)})`;
      c.beginPath();
      c.ellipse(len * 0.54, 0, len * 0.36, wHalf * 0.52, 0, 0, PI * 2);
      c.fill();
    }
  } else if (isFin) {
    c.strokeStyle = "rgba(255,222,206,0.48)";
    c.lineWidth = 0.9;
    c.beginPath();
    for (let r = -2; r <= 2; r++) {
      c.moveTo(2, r * rad * 0.14);
      c.lineTo(len * 0.92, r * wHalf * 0.36);
    }
    c.stroke();
  } else if (isVac) {
    // Opalescent hydrostatic bladder highlight
    c.fillStyle = "rgba(218,246,255,0.42)";
    c.beginPath();
    c.ellipse(len * 0.52, -wHalf * 0.22, len * 0.32, wHalf * 0.36, 0, 0, PI * 2);
    c.fill();
  }

  // Sun-facing pearlescent dorsal rim
  c.strokeStyle = col.rim;
  c.lineWidth = 0.9;
  c.stroke();
  c.restore();
}

function drawAxialSkin(
  c: C,
  axials: ProjectedSeg[],
  body: MorphBody,
  photoGlow: number,
  black: boolean,
  lineageHue?: number,
) {
  if (axials.length === 0) return;
  const head = axials[0];
  const tailChain = axials.slice(1).sort((a, b) => a.seg.depth - b.seg.depth);

  // Build ordered spine stations from mouth tip -> root -> tail tip
  const pts: Array<{ x: number; y: number; r: number }> = [
    { x: head.x1, y: head.y1, r: head.rad * 0.56 },
    { x: (head.x0 + head.x1) * 0.5, y: (head.y0 + head.y1) * 0.5, r: head.rad * 1.04 },
    { x: head.x0, y: head.y0, r: max(head.rad, tailChain[0]?.rad ?? head.rad) * 1.02 },
  ];
  for (let i = 0; i < tailChain.length; i++) {
    const s = tailChain[i];
    const isLast = i === tailChain.length - 1;
    pts.push({
      x: (s.x0 + s.x1) * 0.5,
      y: (s.y0 + s.y1) * 0.5,
      r: s.rad * 0.96,
    });
    pts.push({
      x: s.x1,
      y: s.y1,
      r: isLast ? s.rad * 0.38 : s.rad * 0.86,
    });
  }

  // Compute dorsal & ventral skin envelope normals
  const top: Array<{ x: number; y: number }> = [];
  const bot: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[max(0, i - 1)];
    const next = pts[min(pts.length - 1, i + 1)];
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const d = max(0.001, hypot(tx, ty));
    tx /= d;
    ty /= d;
    // Perpendicular pointing upward in canvas (-y when spine runs right->left)
    const nx = ty;
    const ny = -tx;
    top.push({ x: pts[i].x + nx * pts[i].r, y: pts[i].y + ny * pts[i].r });
    bot.push({ x: pts[i].x - nx * pts[i].r, y: pts[i].y - ny * pts[i].r });
  }

  c.save();
  c.beginPath();
  c.moveTo(top[0].x, top[0].y);
  for (let i = 1; i < top.length; i++) {
    const mx = (top[i - 1].x + top[i].x) * 0.5;
    const my = (top[i - 1].y + top[i].y) * 0.5;
    c.quadraticCurveTo(top[i - 1].x, top[i - 1].y, mx, my);
  }
  const lastTop = top[top.length - 1];
  const lastBot = bot[bot.length - 1];
  c.lineTo(lastTop.x, lastTop.y);
  c.quadraticCurveTo(
    pts[pts.length - 1].x + (pts[pts.length - 1].x - pts[pts.length - 2].x) * 0.3,
    pts[pts.length - 1].y + (pts[pts.length - 1].y - pts[pts.length - 2].y) * 0.3,
    lastBot.x,
    lastBot.y,
  );
  for (let i = bot.length - 2; i >= 0; i--) {
    const mx = (bot[i + 1].x + bot[i].x) * 0.5;
    const my = (bot[i + 1].y + bot[i].y) * 0.5;
    c.quadraticCurveTo(bot[i + 1].x, bot[i + 1].y, mx, my);
  }
  c.quadraticCurveTo(pts[0].x + head.rad * 0.35, pts[0].y, top[0].x, top[0].y);
  c.closePath();

  if (black) {
    c.fillStyle = "#061018";
    c.fill();
    c.restore();
    return;
  }

  const col = segmentHue(body.genome.ax, photoGlow);
  const grad = c.createLinearGradient(0, -head.rad * 1.4, 0, head.rad * 1.4);
  grad.addColorStop(0, col.hi);
  grad.addColorStop(0.55, col.base);
  grad.addColorStop(1, col.accent);
  c.fillStyle = grad;
  c.fill();

  c.save();
  c.clip();

  // Optional lineage diagnostic stripe (strictly only when Overlay is toggled ON)
  if (lineageHue !== undefined) {
    c.strokeStyle = `hsla(${lineageHue.toFixed(0)}, 90%, 66%, 0.72)`;
    c.lineWidth = 3.2;
    c.beginPath();
    c.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
    c.stroke();
  }

  // Translucent hydrostatic vac dome on dorsal trunk
  if (body.genome.ax.vac >= 2) {
    const trunkMid = pts[min(3, pts.length - 1)];
    c.fillStyle = `rgba(205,244,255,${(0.22 + 0.08 * body.genome.ax.vac).toFixed(3)})`;
    c.beginPath();
    c.ellipse(trunkMid.x, trunkMid.y - trunkMid.r * 0.32, trunkMid.r * 0.95, trunkMid.r * 0.45, 0, 0, PI * 2);
    c.fill();
  }

  // Live visceral gut chamber proportional strictly to currently held gut items
  if (body.gut.length > 0) {
    const trunkMid = pts[min(3, pts.length - 1)];
    let leafC = 0,
      preyC = 0,
      detC = 0;
    for (const it of body.gut) {
      if (it.origin === "leaf") leafC++;
      else if (it.origin === "prey") preyC++;
      else detC++;
    }
    const gCol =
      preyC >= leafC && preyC >= detC
        ? "rgba(255,112,96,0.74)"
        : leafC >= detC
          ? "rgba(116,225,134,0.74)"
          : "rgba(225,172,88,0.76)";
    const fillFrac = clamp(body.gut.length / 4, 0.35, 1.15);
    c.fillStyle = gCol;
    c.beginPath();
    c.ellipse(
      trunkMid.x,
      trunkMid.y + trunkMid.r * 0.22,
      trunkMid.r * 0.78 * fillFrac,
      trunkMid.r * 0.42 * fillFrac,
      0,
      0,
      PI * 2,
    );
    c.fill();
  }

  // Subtle dorsal chlorophyll shimmer strictly from actual absorbed photons
  if (photoGlow > 0.06 && body.genome.ax.photo >= 1) {
    c.strokeStyle = `rgba(155,255,212,${(0.55 * photoGlow).toFixed(3)})`;
    c.lineWidth = 2.1;
    c.beginPath();
    c.moveTo(top[0].x, top[0].y + 1.2);
    for (let i = 1; i < top.length; i++) c.lineTo(top[i].x, top[i].y + 1.2);
    c.stroke();
  }

  c.restore();

  // Crisp pearlescent outer contour
  c.strokeStyle = col.rim;
  c.lineWidth = 1.0;
  c.stroke();

  // Caudal fin ray fan at posterior tail tip if axial fin tissue is present
  const tail = tailChain[tailChain.length - 1];
  if (tail && body.genome.ax.fin >= 2) {
    const ang = atan2(tail.y1 - tail.y0, tail.x1 - tail.x0);
    const fanLen = (8 + body.genome.ax.fin * 2.6) * (0.85 + 0.1 * tailChain.length);
    const fanSpread = 0.58 + body.genome.ax.fin * 0.05;
    c.save();
    c.translate(tail.x1, tail.y1);
    c.rotate(ang);
    const fGrad = c.createLinearGradient(0, 0, fanLen, 0);
    fGrad.addColorStop(0, col.base);
    fGrad.addColorStop(1, "rgba(255,208,190,0.45)");
    c.fillStyle = fGrad;
    c.beginPath();
    c.moveTo(0, -tail.rad * 0.35);
    c.quadraticCurveTo(fanLen * 0.6, -fanLen * sin(fanSpread), fanLen, -fanLen * sin(fanSpread) * 0.85);
    c.quadraticCurveTo(fanLen * 0.76, 0, fanLen, fanLen * sin(fanSpread) * 0.85);
    c.quadraticCurveTo(fanLen * 0.6, fanLen * sin(fanSpread), 0, tail.rad * 0.35);
    c.closePath();
    c.fill();
    c.restore();
  }

  c.restore();
}

function drawHeadFeatures(
  c: C,
  head: ProjectedSeg,
  body: MorphBody,
  bite: number,
  black: boolean,
) {
  const ang = atan2(head.y1 - head.y0, head.x1 - head.x0);
  const jawAmt = body.genome.ax.jaw;

  // Paired hinged obsidian-gold mandibles at anterior head tip when axial jaw >= 2
  if (jawAmt >= 2) {
    const mLen = 4.5 + jawAmt * 1.9;
    const open = 0.16 + bite * 0.52;
    c.save();
    c.translate(head.x1, head.y1);
    c.rotate(ang);
    c.fillStyle = black ? "#061018" : "#2f2218";
    c.strokeStyle = black ? "#061018" : "#f5cb75";
    c.lineWidth = 1.1;
    for (const sgn of [-1, 1]) {
      c.save();
      c.rotate(sgn * open);
      c.beginPath();
      c.moveTo(-2, sgn * 1.8);
      c.quadraticCurveTo(mLen * 0.62, sgn * (4.2 + jawAmt * 0.35), mLen, sgn * 0.6);
      c.quadraticCurveTo(mLen * 0.45, sgn * 0.8, -2, sgn * 0.2);
      c.closePath();
      c.fill();
      if (!black) c.stroke();
      c.restore();
    }
    c.restore();
  }

  if (black) return;

  // Sensory eye on head segment, slightly dorsal and behind mouth tip
  const ex = head.x0 + (head.x1 - head.x0) * 0.58;
  const ey = head.y0 + (head.y1 - head.y0) * 0.58 - head.rad * 0.28;
  const er = max(2.2, head.rad * 0.26);

  c.save();
  c.fillStyle = "#08141c";
  c.beginPath();
  c.arc(ex, ey, er * 1.22, 0, PI * 2);
  c.fill();

  c.fillStyle = jawAmt >= 4 ? "#ffbb55" : "#e8f6c4";
  c.beginPath();
  c.arc(ex, ey, er * 0.88, 0, PI * 2);
  c.fill();

  c.fillStyle = "#050d12";
  c.beginPath();
  c.arc(ex + er * 0.22, ey, er * 0.48, 0, PI * 2);
  c.fill();

  c.fillStyle = "#ffffff";
  c.beginPath();
  c.arc(ex - er * 0.25, ey - er * 0.28, er * 0.26, 0, PI * 2);
  c.fill();
  c.restore();
}
