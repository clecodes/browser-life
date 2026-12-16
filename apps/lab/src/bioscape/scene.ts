import { H, L, N, W, X, Y, Z, clip, key } from "../tidepool/water.ts";
import { blades } from "../shallows/habitat.ts";
import { drawDevOrganism } from "./devplan.ts";
import {
  anoxicEfficiency,
  bioscape,
  reefTopYOfMass,
  type BioscapeBasin,
  type BioscapeBodyDetail,
  type BioscapeBodyView,
  type BioscapeFoodWebEdge,
  type BioscapeFoodWebNode,
  type BioscapeHistoryPoint,
} from "./model.ts";

export type BioscapeLens = "natural" | "redox" | "chem" | "venom" | "plumes" | "lineages";

const { abs, cos, max, min, sin, PI } = Math;
const rand = (i: number) => key(456, i, 28) / 4294967296;

type C = CanvasRenderingContext2D;

function ramp(c: C, y0: number, y1: number, colors: string[]) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
  return g;
}

function ellipse(c: C, x: number, y: number, w: number, h: number, col: string | CanvasGradient, angle = 0) {
  c.fillStyle = col;
  c.beginPath();
  c.ellipse(x, y, w, h, angle, 0, PI * 2);
  c.fill();
}

/** Procedurally paints a Shallows-grade reef terrain tuned to each of the 3 archipelago biomes. */
function makeBiomeTerrain(biome: "sunlit" | "lagoon" | "deep", w: number, h: number, dpr: number): HTMLCanvasElement {
  const land = document.createElement("canvas");
  land.width = max(1, Math.round(w * dpr));
  land.height = max(1, Math.round(h * dpr));
  const c = land.getContext("2d")!;
  c.scale(dpr, dpr);
  const s = min(w / 1.4, h);
  const seedOff = biome === "sunlit" ? 0 : biome === "lagoon" ? 317 : 743;

  const waterCols =
    biome === "sunlit"
      ? ["#4bd5d9", "#1188a5", "#075978", "#063652", "#042532"]
      : biome === "lagoon"
        ? ["#33b1a3", "#11707a", "#0a4754", "#08303b", "#051f28"]
        : ["#164e7a", "#0a2d52", "#061d3a", "#041226", "#020a16"];
  c.fillStyle = ramp(c, 0, h, waterCols);
  c.fillRect(0, 0, w, h);

  const pool = c.createRadialGradient(w * 0.42, -0.08 * h, 0, w * 0.44, 0, s * 0.96);
  if (biome === "sunlit") {
    pool.addColorStop(0, "#e7ffdad2");
    pool.addColorStop(0.45, "#55fff130");
    pool.addColorStop(1, "#35b6c400");
  } else if (biome === "lagoon") {
    pool.addColorStop(0, "#ffeec096");
    pool.addColorStop(0.45, "#64e8c426");
    pool.addColorStop(1, "#1e887800");
  } else {
    pool.addColorStop(0, "#7ac7ff44");
    pool.addColorStop(0.5, "#3a7bd518");
    pool.addColorStop(1, "#0a1e4000");
  }
  c.fillStyle = pool;
  c.fillRect(0, 0, w, h);

  const ridgeCols =
    biome === "sunlit"
      ? ["#26778748", "#10597a7c", "#0a43599c", "#083746"]
      : biome === "lagoon"
        ? ["#246f6a46", "#1151587a", "#0b3d469c", "#082d35"]
        : ["#12345848", "#0a234280", "#071832a8", "#051125"];
  for (let j = 0; j < 4; j++) {
    const floorY = h * (0.55 + 0.085 * j);
    c.fillStyle = ridgeCols[j];
    c.beginPath();
    c.moveTo(0, h);
    for (let i = 0; i <= 160; i++) {
      const xf = i / 160;
      const bank = (xf * 2 - 1) ** 2;
      const y =
        floorY -
        h *
          ((0.36 - 0.04 * j) * bank +
            0.042 * sin(19 * xf + 3.5 * j + seedOff) +
            0.017 * cos(51 * xf + j + seedOff) +
            0.014 * rand(j * 305 + i + seedOff));
      c.lineTo(w * xf, y);
    }
    c.lineTo(w, h);
    c.fill();
  }

  const floorCols =
    biome === "sunlit"
      ? ["#1b6270", "#5d9589", "#a9b789", "#8c7c5e"]
      : biome === "lagoon"
        ? ["#1e5c5a", "#5f8c74", "#9ca473", "#776b4c"]
        : ["#0b2540", "#193956", "#29465f", "#1d2c3e"];
  c.fillStyle = ramp(c, h * 0.74, h, floorCols);
  c.beginPath();
  c.moveTo(0, h);
  for (let x = 0; x <= w; x += 2) {
    c.lineTo(x, h * (0.768 + 0.014 * sin((x / w) * 8 + seedOff) + 0.007 * sin((x / w) * 16)));
  }
  c.lineTo(w, h);
  c.fill();

  const grainCount = min(1200, Math.round(w * 1.2));
  for (let i = 0; i < grainCount; i++) {
    const k = i + seedOff * 13;
    const y = 0.785 + 0.22 * rand(k + 4561);
    const r = ((0.26 + rand(k + 9441) ** 5 * 3.8) * s) / 880;
    const col =
      biome === "deep"
        ? i % 3 ? "#05102055" : "#70b8ff28"
        : i % 3 ? "#08384342" : "#ffffd552";
    ellipse(c, w * rand(k + 212), y * h, r * 1.8, r * 0.54, col, sin(k) * 0.22);
  }

  function fan(x: number, y: number, r: number, ink: string, n: number) {
    c.save();
    c.translate(x, y);
    c.scale(r, r);
    c.lineCap = "round";
    c.strokeStyle = ink;
    function twig(angle: number, len: number, level: number) {
      c.save();
      c.rotate(angle);
      c.lineWidth = 0.012 + level * 0.006;
      c.beginPath();
      c.moveTo(0, 0.01);
      c.quadraticCurveTo(len * 0.12, -len * 0.64, 0, -len);
      c.stroke();
      c.translate(0, -len);
      if (level) {
        twig(-0.14 - rand(n++) * 0.5, len * (0.64 + rand(n++) * 0.24), level - 1);
        twig(0.16 + rand(n++) * 0.5, len * (0.6 + rand(n++) * 0.28), level - 1);
      } else {
        ellipse(c, 0, 0, 0.015, 0.015, biome === "deep" ? "#7fe2ff90" : "#ffd39390");
      }
      c.restore();
    }
    for (let j = -2; j <= 2; j++) twig(0.42 * j, 0.27, 4);
    c.restore();
  }

  const fanPal =
    biome === "sunlit"
      ? ["#eb8463", "#cd5347", "#e9ac66", "#a23f50"]
      : biome === "lagoon"
        ? ["#e5a95d", "#d47d4e", "#6dc59f", "#b66852"]
        : ["#4a80b8", "#6d60b0", "#3a9aa8", "#7e5599"];
  for (let side = 0; side < 2; side++) {
    const edge = (f: number) => (side ? w - f : f);
    for (let i = 0; i < 4; i++) {
      const k = side * 44 + i + seedOff;
      fan(
        edge(w * (0.04 + rand(351 + k) * 0.26)),
        h * (0.87 + rand(284 + k) * 0.07),
        s * (0.055 + 0.11 * rand(983 + k)),
        fanPal[i % fanPal.length],
        k * 593,
      );
    }
  }
  return land;
}

/** Fast atmospheric underwater light shafts & floor caustics. */
function fastWaterlight(c: C, w: number, h: number, t: number, sun: number) {
  c.save();
  c.globalCompositeOperation = "screen";
  c.globalAlpha = 0.28 + 0.72 * sun;
  const breadth = min(w, 1.8 * h);
  const shaftGrad = ramp(c, 0, h, ["#f3ffe924", "#96ffe912", "#8fffff00"]);
  c.fillStyle = shaftGrad;
  for (let i = 0; i < 12; i++) {
    const x = (rand(i + 16) * 1.2 - 0.1) * w + breadth * 0.03 * sin(i + t * 0.18);
    const dx = (x - w * 0.42) * 0.34 - 0.11 * breadth;
    const thick = breadth * (0.015 + rand(i) ** 2 * 0.055);
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x + thick, 0);
    c.lineTo(x + dx + thick * 2.8, h);
    c.lineTo(x + dx, h);
    c.fill();
  }
  c.strokeStyle = "#aaffdf2c";
  c.lineWidth = 1.8;
  for (let i = 0; i < 24; i++) {
    const x = rand(i + 98) * w + w * 0.03 * cos(t * 0.24 + i);
    const y = (0.79 + rand(i + 184) * 0.20) * h;
    const len = (18 + rand(i + 543) * 36) * (0.6 + 0.4 * sin(t * 0.4 + i));
    c.beginPath();
    c.moveTo(x - len * 0.5, y);
    c.lineTo(x + len * 0.5, y + 1.5 * sin(i + t));
    c.stroke();
  }
  c.restore();
}

export interface HitCandidate {
  x: number;
  y: number;
  r: number;
  bodyId: number;
  basin: number;
}

export function bioscapeRenderer(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d", { alpha: false })!;
  let cw = 0,
    ch = 0,
    dpr = 1;
  let terrains: HTMLCanvasElement[] = [];
  let terrainKey = "";
  let mood = 0.85;
  let camZoom = 1;
  let camOx = 0;
  let camOy = 0;
  let hits: HitCandidate[] = [];

  function resize() {
    cw = canvas.clientWidth || window.innerWidth;
    ch = canvas.clientHeight || window.innerHeight;
    dpr = min(2, window.devicePixelRatio || 1);
    canvas.width = max(1, Math.round(cw * dpr));
    canvas.height = max(1, Math.round(ch * dpr));
    terrainKey = "";
  }

  function ensureTerrains(numBasins: number, singleView: boolean) {
    const panelW = singleView ? cw : cw / numBasins;
    const k = `${Math.round(panelW)}x${Math.round(ch)}x${numBasins}x${singleView ? 1 : 0}`;
    if (terrainKey === k && terrains.length === numBasins) return;
    terrainKey = k;
    const biomes: Array<"sunlit" | "lagoon" | "deep"> = ["sunlit", "lagoon", "deep"];
    terrains = [];
    for (let b = 0; b < numBasins; b++) {
      terrains.push(makeBiomeTerrain(biomes[b % 3], panelW, ch, dpr));
    }
  }

  function projectInPanel(x: number, y: number, z: number, panelX: number, panelW: number, parallax: number) {
    const zf = z / L;
    return {
      x: panelX + panelW * (0.5 + (x / W - 0.5) * (0.91 + 0.14 * zf) + parallax * (zf - 0.5)),
      y: ch * (0.79 + 0.15 * zf - (y / H) * (0.70 + 0.13 * zf)),
      z: zf,
    };
  }

  function screenToWater(
    sx: number,
    sy: number,
    numBasins: number,
    cameraBasin: number,
  ): { basin: number; x: number; y: number; z: number } {
    const wx = (sx - camOx) / camZoom;
    const wy = (sy - camOy) / camZoom;
    const singleView = cameraBasin >= 0 || numBasins === 1;
    const basin = singleView
      ? max(0, min(numBasins - 1, cameraBasin >= 0 ? cameraBasin : 0))
      : clip(Math.floor((wx / cw) * numBasins), 0, numBasins - 1);
    const panelW = singleView ? cw : cw / numBasins;
    const panelX = singleView ? 0 : basin * panelW;
    const zf = 0.52;
    const rx = ((wx - panelX) / panelW - 0.5) / (0.91 + 0.14 * zf) + 0.5;
    const ry = (0.79 + 0.15 * zf - wy / ch) / (0.70 + 0.13 * zf);
    return {
      basin,
      x: clip(Math.round(rx * W), 120, W - 120),
      y: clip(Math.round(ry * H), 80, H - 150),
      z: Math.round(zf * L),
    };
  }

  function pick(sx: number, sy: number): { bodyId: number; basin: number } | null {
    let best: HitCandidate | null = null;
    let bestD = Infinity;
    for (const h of hits) {
      const hx = h.x * camZoom + camOx;
      const hy = h.y * camZoom + camOy;
      const d = Math.hypot(sx - hx, sy - hy);
      if (d < max(20, h.r * camZoom) && d < bestD) {
        best = h;
        bestD = d;
      }
    }
    return best ? { bodyId: best.bodyId, basin: best.basin } : null;
  }

  /** Renders real conserved calcified reef limestone spires grown from dead armored ancestors! */
  function drawCalcifiedReef(bs: BioscapeBasin, px0: number, panelW: number, parallax: number) {
    const biome = bs.profile.biome;
    const rockHi = biome === "sunlit" ? "#9ed1cc" : biome === "lagoon" ? "#99bfa8" : "#567da1";
    const rockMid = biome === "sunlit" ? "#457d84" : biome === "lagoon" ? "#406c69" : "#244364";
    const rockLo = biome === "sunlit" ? "#163d4a" : biome === "lagoon" ? "#183739" : "#0e1f38";

    for (let z = 0; z < Z; z++) {
      const wz = (z + 0.5) * 512;
      for (let x = 0; x < X; x++) {
        const col = x + X * z;
        const rm = bs.reefMass[col];
        if (rm <= 0) continue;
        const wx = (x + 0.5) * 512;
        const topY = reefTopYOfMass(rm);
        const pBase = projectInPanel(wx, 0, wz, px0, panelW, parallax);
        const pTop = projectInPanel(wx, topY, wz, px0, panelW, parallax);
        const colW = (panelW / X) * (0.78 + 0.34 * pBase.z);
        const spireH = max(8, pBase.y - pTop.y);
        const seedR = rand(col * 37 + bs.idx * 113);

        // Sculpted layered limestone spire
        const grad = ctx.createLinearGradient(0, pTop.y, 0, pBase.y);
        grad.addColorStop(0, rockHi);
        grad.addColorStop(0.42, rockMid);
        grad.addColorStop(1, rockLo);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(pBase.x - colW * 0.62, pBase.y + 4);
        ctx.lineTo(pTop.x - colW * (0.34 + seedR * 0.14), pTop.y + spireH * 0.22);
        ctx.lineTo(pTop.x - colW * 0.16, pTop.y);
        ctx.lineTo(pTop.x + colW * 0.2, pTop.y + spireH * 0.08);
        ctx.lineTo(pTop.x + colW * (0.38 + (1 - seedR) * 0.12), pTop.y + spireH * 0.32);
        ctx.lineTo(pBase.x + colW * 0.62, pBase.y + 4);
        ctx.closePath();
        ctx.fill();

        // Mineral rim highlight + anoxic crevice glow at base when local O2 is low!
        ctx.strokeStyle = "rgba(220, 252, 250, 0.24)";
        ctx.lineWidth = 1;
        ctx.stroke();

        const bedO2 = bs.o2[x + X * z];
        if (bedO2 < 24 && rm >= 4) {
          const glowA = clip(((24 - bedO2) / 24) * 0.36, 0.04, 0.36);
          const cg = ctx.createRadialGradient(pBase.x, pBase.y - spireH * 0.22, 2, pBase.x, pBase.y - spireH * 0.22, colW * 0.72);
          cg.addColorStop(0, `rgba(196, 118, 255, ${glowA.toFixed(3)})`);
          cg.addColorStop(1, "rgba(196, 118, 255, 0)");
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.arc(pBase.x, pBase.y - spireH * 0.22, colW * 0.72, 0, PI * 2);
          ctx.fill();
        }
      }
    }
  }

  function render(
    world: ReturnType<typeof bioscape>,
    opts: {
      cameraBasin: number;
      selectedBodyId: number | null;
      lens: BioscapeLens;
      frac: number;
      dt: number;
    },
  ) {
    const { cameraBasin, selectedBodyId, lens, frac, dt } = opts;
    const numBasins = world.numBasins;
    const singleView = cameraBasin >= 0 || numBasins === 1;
    const activeBasin = singleView ? clip(cameraBasin >= 0 ? cameraBasin : 0, 0, numBasins - 1) : -1;
    ensureTerrains(numBasins, singleView);

    const tSec = (world.t + frac) / 12;
    const m = world.metrics();
    const climMult = world.climatePulse === "volcanic" ? 0.35 : world.climatePulse === "bloom" ? 1.25 : 1.0;
    const targetMood = clip((m.sun / 840) * climMult, 0.08, 1.0);
    const relax = 1 - Math.exp(-dt * 4.5);
    mood += (targetMood - mood) * relax;
    const parallax = 0.009 * sin(tSec * 0.14);

    const panelW = singleView ? cw : cw / numBasins;
    const views = world.bodyViews();
    const selView = selectedBodyId !== null ? views.find((v) => v.id === selectedBodyId) ?? null : null;

    let targetZoom = 1;
    let targetOx = 0;
    let targetOy = 0;
    if (selView && (activeBasin === -1 || activeBasin === selView.basin)) {
      const pX = singleView ? 0 : selView.basin * panelW;
      const sp = projectInPanel(selView.x + frac * selView.vx, selView.y + frac * selView.vy, selView.z + frac * selView.vz, pX, panelW, parallax);
      targetZoom = singleView ? 1.85 : 1.75;
      targetOx = clip(cw * 0.5 - sp.x * targetZoom, cw - cw * targetZoom, 0);
      targetOy = clip(ch * 0.48 - sp.y * targetZoom, ch - ch * targetZoom, 0);
    }
    camZoom += (targetZoom - camZoom) * relax;
    camOx += (targetOx - camOx) * relax;
    camOy += (targetOy - camOy) * relax;

    ctx.setTransform(dpr * camZoom, 0, 0, dpr * camZoom, camOx * dpr, camOy * dpr);

    const basinsToDraw = singleView ? [activeBasin] : [0, 1, 2].slice(0, numBasins);
    for (const b of basinsToDraw) {
      const bs = world.basins[b];
      const px0 = singleView ? 0 : b * panelW;

      ctx.save();
      ctx.beginPath();
      ctx.rect(px0, 0, panelW, ch);
      ctx.clip();

      ctx.drawImage(terrains[b], px0, 0, panelW, ch);
      ctx.save();
      ctx.translate(px0, 0);
      const basinMood = clip(mood * (bs.profile.lightWeight / 40), 0.12, 1.0);
      fastWaterlight(ctx, panelW, ch, tSec + b * 2.1, basinMood);
      ctx.restore();

      // REDOX (O2) X-Ray Lens: bright cyan oxygenated surface vs crimson-violet anoxic caves & deep mats!
      if (lens === "redox") {
        const cellW = panelW / X;
        const cellH = (ch * 0.80) / Y;
        for (let y = 0; y < Y; y++) {
          for (let x = 0; x < X; x++) {
            let o2Sum = 0;
            for (let z = 0; z < Z; z++) o2Sum += bs.o2[x + X * (z + Z * y)];
            const o2Avg = o2Sum / Z;
            if (o2Avg < 28) {
              // Anoxic zone (crimson-violet)
              const a = clip(((28 - o2Avg) / 28) * 0.52, 0.08, 0.54);
              ctx.fillStyle = `rgba(216, 70, 239, ${a.toFixed(3)})`;
            } else {
              // Oxic zone (bright oxygen cyan)
              const a = clip(((o2Avg - 28) / 60) * 0.36, 0.04, 0.38);
              ctx.fillStyle = `rgba(72, 238, 255, ${a.toFixed(3)})`;
            }
            ctx.fillRect(px0 + x * cellW, ch * 0.05 + (Y - 1 - y) * cellH, cellW + 1, cellH + 1);
          }
        }
      }

      // Chemistry X-Ray Lens
      if (lens === "chem") {
        const cellW = panelW / X;
        const cellH = (ch * 0.78) / Y;
        const speciesCols: Array<[number, number, number]> = [
          [56, 232, 148],
          [72, 206, 255],
          [255, 196, 86],
          [198, 120, 255],
        ];
        for (let y = 0; y < Y; y++) {
          for (let x = 0; x < X; x++) {
            let maxSp = 0,
              maxVal = 0,
              sumAll = 0;
            for (let sp = 0; sp < 4; sp++) {
              let colSum = 0;
              for (let z = 0; z < Z; z++) colSum += bs.chem[sp * N + x + X * (z + Z * y)];
              sumAll += colSum;
              if (colSum > maxVal) {
                maxVal = colSum;
                maxSp = sp;
              }
            }
            if (sumAll > 6) {
              const rgb = speciesCols[maxSp];
              const a = clip((maxVal / 58) * 0.42, 0.04, 0.44);
              ctx.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a.toFixed(3)})`;
              ctx.fillRect(px0 + x * cellW, ch * 0.06 + (Y - 1 - y) * cellH, cellW + 1, cellH + 1);
            }
          }
        }
      }

      // Physical Calcified Reef Canyons grown from dead armored ancestors!
      drawCalcifiedReef(bs, px0, panelW, parallax);

      // Active swirl eddies
      for (const ed of bs.eddies) {
        const ep = projectInPanel(ed.x, ed.y, ed.z, px0, panelW, parallax);
        const alpha = clip(ed.ttl / 70, 0, 1) * 0.55;
        ctx.save();
        ctx.translate(ep.x, ep.y);
        ctx.rotate(tSec * 2.8);
        ctx.strokeStyle = `rgba(155, 245, 255, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 2;
        for (let arm = 0; arm < 3; arm++) {
          ctx.beginPath();
          const a0 = (arm * PI * 2) / 3;
          ctx.arc(0, 0, 26 + (70 - ed.ttl) * 0.9, a0, a0 + 1.3);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Swaying kelp / ribbon plant sites
      for (let i = 0; i < bs.siteCount; i++) {
        const top = projectInPanel(bs.siteX[i], bs.siteY[i], bs.siteZ[i], px0, panelW, parallax);
        const root = projectInPanel(bs.siteX[i], 0, bs.siteZ[i], px0, panelW, parallax);
        const len = max(14, root.y - top.y);
        const ci = clip(bs.siteX[i] >> 9, 0, X - 1) + X * (clip(bs.siteZ[i] >> 9, 0, Z - 1) + Z * clip(bs.siteY[i] >> 9, 0, Y - 1));
        ctx.save();
        ctx.globalAlpha = 0.84;
        blades(ctx, top.x, root.y, len, bs.siteId[i], tSec, bs.field.u[ci], top.z);
        ctx.restore();
      }

      // Snow & feed motes
      for (let i = 0; i < bs.snowCount; i++) {
        const mp = projectInPanel(bs.mX[i], bs.mY[i], bs.mZ[i], px0, panelW, parallax);
        const src = bs.mSrc[i];
        const r = (src === 2 ? 3.2 : src === 1 ? 2.2 : 1.45) * (0.72 + mp.z * 0.45);
        if (lens === "plumes" && (src === 2 || src === 1)) {
          const halo = ctx.createRadialGradient(mp.x, mp.y, 0, mp.x, mp.y, r * 7.5);
          halo.addColorStop(0, src === 2 ? "rgba(255,228,118,0.34)" : "rgba(255,160,120,0.28)");
          halo.addColorStop(1, "rgba(255,228,118,0)");
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(mp.x, mp.y, r * 7.5, 0, PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = src === 2 ? "#ffe37a" : src === 1 ? "#ffd0a6" : "#c79a6b99";
        ctx.beginPath();
        ctx.arc(mp.x, mp.y, r, 0, PI * 2);
        ctx.fill();
      }

      // Crisp top basin pill badge (safely clear of topbar)
      if (!singleView) {
        const bx0 = px0 + 14;
        const by0 = 76;
        let reefSum = 0;
        for (let c = 0; c < bs.reefMass.length; c++) reefSum += bs.reefMass[c];
        let o2Sum = 0;
        for (let k = 0; k < N; k++) o2Sum += bs.o2[k];
        const o2Mean = Math.round(o2Sum / N);
        ctx.fillStyle = "rgba(4, 20, 32, 0.58)";
        ctx.beginPath();
        ctx.roundRect(bx0, by0, 178, 34, 9);
        ctx.fill();
        ctx.strokeStyle = "rgba(138, 224, 228, 0.22)";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = "rgba(232, 252, 250, 0.92)";
        ctx.font = "700 10.5px ui-sans-serif, system-ui, sans-serif";
        ctx.fillText(bs.profile.name.toUpperCase(), bx0 + 10, by0 + 14);
        ctx.fillStyle = "rgba(162, 224, 228, 0.80)";
        ctx.font = "500 9.5px ui-monospace, SFMono-Regular, monospace";
        ctx.fillText(`n=${bs.bodyCount} · O₂ ${o2Mean} · reef ${reefSum}`, bx0 + 10, by0 + 27);
      }

      ctx.restore();
    }

    // 2. Migration Aperture Portals
    if (!singleView && numBasins === 3) {
      const apMode = world.apertureMode;
      const apHalf = apMode === "wide" ? 0.32 : apMode === "narrow" ? 0.20 : 0;
      const apTop = ch * (0.79 - (0.5 + apHalf) * 0.70);
      const apBot = ch * (0.79 - (0.5 - apHalf) * 0.70);
      for (let div = 1; div < 3; div++) {
        const dx = div * panelW;
        ctx.strokeStyle = apMode === "sealed" ? "rgba(255, 118, 118, 0.32)" : "rgba(128, 220, 218, 0.20)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(dx, 0);
        ctx.lineTo(dx, ch);
        ctx.stroke();

        if (apMode !== "sealed") {
          const pulse = 0.65 + 0.35 * sin(tSec * 2.2 + div);
          const glow = ctx.createLinearGradient(dx - 16, 0, dx + 16, 0);
          glow.addColorStop(0, "rgba(88, 245, 222, 0)");
          glow.addColorStop(0.5, `rgba(98, 252, 228, ${(0.22 * pulse).toFixed(3)})`);
          glow.addColorStop(1, "rgba(88, 245, 222, 0)");
          ctx.fillStyle = glow;
          ctx.fillRect(dx - 16, apTop, 32, apBot - apTop);

          ctx.strokeStyle = `rgba(124, 255, 232, ${(0.75 * pulse).toFixed(3)})`;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(dx, apTop);
          ctx.lineTo(dx, apBot);
          ctx.stroke();

          ctx.strokeStyle = "rgba(180, 255, 244, 0.55)";
          ctx.lineWidth = 1.4;
          for (let k = 0; k < 4; k++) {
            const cy = apTop + ((k + 0.5) / 4) * (apBot - apTop);
            const drift = ((tSec * 14 + k * 7) % 16) - 8;
            ctx.beginPath();
            ctx.moveTo(dx + drift - 3, cy - 4);
            ctx.lineTo(dx + drift + 2, cy);
            ctx.lineTo(dx + drift - 3, cy + 4);
            ctx.stroke();
          }
        } else {
          ctx.strokeStyle = "rgba(255, 130, 130, 0.45)";
          ctx.lineWidth = 2;
          for (let y = ch * 0.28; y < ch * 0.68; y += 14) {
            ctx.beginPath();
            ctx.moveTo(dx - 5, y);
            ctx.lineTo(dx + 5, y + 6);
            ctx.stroke();
          }
        }
      }
    }

    // 3. Draw bodies (floor shadows, stolon filaments, ZERO-FISH emergent developmental anatomy & X-Ray overlays!)
    const visibleViews = singleView ? views.filter((v) => v.basin === activeBasin) : views;
    const viewById = new Map<number, BioscapeBodyView>();
    for (const v of visibleViews) viewById.set(v.id, v);
    const scaleBase = min(panelW, ch * 1.45);

    // devplan.ts already scales every segment by cbrt(mass); apply ONLY perspective depth scaling here (no double cbrt!)
    const bodyVisualScale = (z: number) => {
      return 0.00095 * scaleBase * (0.72 + 0.44 * z);
    };

    // Shadows on floor/reef
    for (const v of visibleViews) {
      const px0 = singleView ? 0 : v.basin * panelW;
      const sp = projectInPanel(v.x + frac * v.vx, 0, v.z + frac * v.vz, px0, panelW, parallax);
      const r = 18 * bodyVisualScale(sp.z) * max(1, v.geom.maxExtent);
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, r, r * 0.14, 0, 0, PI * 2);
      ctx.fillStyle = `rgba(0, 18, 34, ${(0.22 * (1 - v.y / H) ** 2).toFixed(3)})`;
      ctx.fill();
    }

    // R28 Living Stolon Colony Filaments
    ctx.save();
    for (const b of basinsToDraw) {
      const bs = world.basins[b];
      const px0 = singleView ? 0 : b * panelW;
      for (const lk of bs.links) {
        const a = viewById.get(lk.aId);
        const bv = viewById.get(lk.bId);
        if (!a || !bv) continue;
        const pa = projectInPanel(a.x + frac * a.vx, a.y + frac * a.vy, a.z + frac * a.vz, px0, panelW, parallax);
        const pb = projectInPanel(bv.x + frac * bv.vx, bv.y + frac * bv.vy, bv.z + frac * bv.vz, px0, panelW, parallax);
        ctx.strokeStyle =
          lk.stretchTicks > 0
            ? "rgba(255, 168, 130, 0.88)"
            : lk.lastFlux !== 0
              ? "rgba(124, 255, 224, 0.94)"
              : "rgba(176, 238, 246, 0.65)";
        ctx.lineWidth = lk.lastFlux !== 0 ? 2.6 : 1.7;
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
        if (lk.lastFlux !== 0) {
          const prog = (tSec * 2.4) % 1;
          const u = lk.lastFlux > 0 ? prog : 1 - prog;
          ctx.fillStyle = "#bafff0";
          ctx.beginPath();
          ctx.arc(pa.x + (pb.x - pa.x) * u, pa.y + (pb.y - pa.y) * u, 2.4, 0, PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();

    visibleViews.sort((a, b) => a.z - b.z);
    hits = [];

    for (const v of visibleViews) {
      const px0 = singleView ? 0 : v.basin * panelW;
      const p = projectInPanel(v.x + frac * v.vx, v.y + frac * v.vy, v.z + frac * v.vz, px0, panelW, parallax);
      const ds = bodyVisualScale(p.z);
      const hitR = max(14, ds * v.geom.maxExtent * 24);
      hits.push({ x: p.x, y: p.y, r: hitR, bodyId: v.id, basin: v.basin });

      const simYaw = v.yaw + frac * v.vyaw;
      const simPitch = v.pitch + frac * v.vpitch;
      const cosYaw = cos(simYaw);
      const breadth = 0.38 + 0.62 * abs(cosYaw);
      const eating = v.lastMeal >= 0 && world.t - v.lastMeal < 8;
      const bite = eating ? sin(((world.t - v.lastMeal + frac) * PI) / 8) : 0;

      const tintHue =
        lens === "lineages"
          ? (v.founderId * 137.508) % 360
          : lens === "venom"
            ? (v.toxinKey * 360) / 256
            : undefined;

      if (lens === "plumes") {
        const wl = (48 + v.whiskerLen * 34) * (panelW / W) * 0.9;
        const dx = cos(simYaw) * wl;
        const dy = -sin(simPitch) * wl * 0.7;
        ctx.strokeStyle = "rgba(130, 245, 255, 0.55)";
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + dx - dy * 0.45, p.y + dy + dx * 0.45);
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + dx + dy * 0.45, p.y + dy - dx * 0.45);
        ctx.stroke();
      }

      if (lens === "lineages" && v.compSize >= 2) {
        ctx.strokeStyle = "rgba(104, 252, 208, 0.55)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, hitR * 0.85, 0, PI * 2);
        ctx.stroke();
      }

      // Draw true non-fish variable-length developmental tree!
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(-simPitch * cosYaw);
      ctx.scale(ds * breadth * (cosYaw >= 0 ? 1 : -1), ds);
      ctx.globalAlpha = v.id === selectedBodyId ? 1 : 0.86 + 0.14 * p.z;
      drawDevOrganism(ctx, v.geom, {
        cycleTick: v.cycleTick,
        stroking: v.stroking,
        time: tSec,
        bite,
        photoGlow: clip(v.lastPhotons / 16, 0, 1),
        gutLen: v.gutLen,
        eyeSize: v.eyeSize,
        toxinKey: v.toxinKey,
        anoxicGlow: anoxicEfficiency(v.localO2),
        tintHue,
      });
      ctx.restore();

      // Lens overlays on organisms
      if (lens === "redox") {
        if (v.geom.catalystShare >= 0.25) {
          ctx.strokeStyle = "rgba(216, 118, 255, 0.88)";
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(p.x, p.y, hitR * 0.9, 0, PI * 2);
          ctx.stroke();
        } else if (v.geom.photoShare >= 0.30) {
          ctx.strokeStyle = "rgba(86, 252, 212, 0.72)";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(p.x, p.y, hitR * 0.85, 0, PI * 2);
          ctx.stroke();
        }
      } else if (lens === "venom") {
        if (v.toxinLoad > 0) {
          ctx.strokeStyle = `hsla(${(v.toxinKey * 360) / 256}, 95%, 66%, 0.85)`;
          ctx.lineWidth = 1 + v.toxinLoad * 0.42;
          ctx.beginPath();
          ctx.arc(p.x, p.y, hitR * 0.85, 0, PI * 2);
          ctx.stroke();
        }
        if (v.detoxLoad > 0) {
          ctx.strokeStyle = `hsla(${(v.detoxKey * 360) / 256}, 90%, 72%, 0.78)`;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(p.x, p.y, hitR * 1.05, -0.8, -0.8 + (v.detoxLoad / 7) * PI * 1.6);
          ctx.stroke();
        }
      } else if (lens === "chem" && v.rxRate > 0) {
        ctx.strokeStyle = `hsla(${155 + v.rxPath * 28}, 92%, 68%, 0.72)`;
        ctx.lineWidth = 1.2 + v.rxRate * 0.45;
        ctx.beginPath();
        ctx.arc(p.x, p.y, hitR * 0.82, 0, PI * 2);
        ctx.stroke();
      }
    }

    // 4. Live Physics VFX (engulf, venom clash, catalysis, migration, colony, calcification glints!)
    for (const ev of world.recentEvents) {
      const age = world.t - ev.tick;
      if (age < 0 || age > 18) continue;
      if (singleView && ev.basin !== activeBasin) continue;
      const prog = (age + frac) / 18;
      const px0 = singleView ? 0 : ev.basin * panelW;
      const p1 = projectInPanel(ev.x, ev.y, ev.z, px0, panelW, parallax);

      if (ev.kind === "engulf") {
        ctx.strokeStyle = `rgba(255, 138, 92, ${((1 - prog) * 0.92).toFixed(3)})`;
        ctx.lineWidth = 2.6 * (1 - prog * 0.5);
        ctx.beginPath();
        ctx.arc(p1.x, p1.y, 10 + prog * 36, 0, PI * 2);
        ctx.stroke();
      } else if (ev.kind === "venom" && ev.x2 !== undefined && ev.y2 !== undefined && ev.z2 !== undefined) {
        const p2 = projectInPanel(ev.x2, ev.y2, ev.z2, px0, panelW, parallax);
        const mx = (p1.x + p2.x) * 0.5 + sin(age * 9) * 6;
        const my = (p1.y + p2.y) * 0.5 + cos(age * 11) * 6;
        ctx.strokeStyle = `hsla(${ev.hue ?? 300}, 98%, 72%, ${((1 - prog) * 0.95).toFixed(3)})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(mx, my);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      } else if (ev.kind === "catalysis") {
        ctx.fillStyle = `hsla(${ev.hue ?? 275}, 95%, 74%, ${((1 - prog) * 0.72).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p1.x, p1.y - prog * 14, 2.2 + prog * 3, 0, PI * 2);
        ctx.fill();
      } else if (ev.kind === "calcify") {
        // Mineralized ivory-teal crystallization burst as a dead armored body adds reef rock!
        ctx.strokeStyle = `rgba(210, 250, 248, ${((1 - prog) * 0.85).toFixed(3)})`;
        ctx.lineWidth = 1.6;
        const rad = 4 + prog * 18;
        ctx.beginPath();
        ctx.moveTo(p1.x - rad, p1.y);
        ctx.lineTo(p1.x, p1.y - rad);
        ctx.lineTo(p1.x + rad, p1.y);
        ctx.lineTo(p1.x, p1.y + rad * 0.5);
        ctx.closePath();
        ctx.stroke();
      } else if (ev.kind === "migrate") {
        ctx.strokeStyle = `rgba(116, 255, 232, ${((1 - prog) * 0.9).toFixed(3)})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(p1.x, p1.y, 6 + prog * 28, 0, PI * 2);
        ctx.stroke();
      } else if (ev.kind === "colony" && ev.x2 !== undefined && ev.y2 !== undefined && ev.z2 !== undefined) {
        const p2 = projectInPanel(ev.x2, ev.y2, ev.z2, px0, panelW, parallax);
        ctx.strokeStyle = `rgba(128, 255, 212, ${((1 - prog) * 0.92).toFixed(3)})`;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
    }

    // 5. Twilight glaze + night bioluminescence (anoxic catalysts & venomous creatures glow softly!)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const nightAlpha = clip((1 - mood) * 0.44, 0, 0.46);
    if (nightAlpha > 0.01) {
      ctx.fillStyle =
        world.climatePulse === "volcanic"
          ? `rgba(18, 12, 26, ${(nightAlpha * 1.1).toFixed(3)})`
          : `rgba(2, 14, 48, ${nightAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, cw, ch);
    }
    if (mood < 0.62) {
      ctx.save();
      ctx.setTransform(dpr * camZoom, 0, 0, dpr * camZoom, camOx * dpr, camOy * dpr);
      ctx.globalCompositeOperation = "screen";
      const nightStrength = (0.62 - mood) / 0.62;
      for (const v of visibleViews) {
        if (v.toxinLoad < 4 && v.geom.catalystShare < 0.25) continue;
        const px0 = singleView ? 0 : v.basin * panelW;
        const p = projectInPanel(v.x + frac * v.vx, v.y + frac * v.vy, v.z + frac * v.vz, px0, panelW, parallax);
        const r = max(14, bodyVisualScale(p.z) * max(1, v.geom.maxExtent) * 28);
        const hue = v.geom.catalystShare >= 0.25 ? 276 : (v.toxinKey * 360) / 256;
        const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        glow.addColorStop(0, `hsla(${hue}, 95%, 70%, ${(0.34 * nightStrength).toFixed(3)})`);
        glow.addColorStop(1, `hsla(${hue}, 95%, 50%, 0)`);
        ctx.fillStyle = glow;
        ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
      }
      ctx.restore();
    }

    // Cinematic vignette
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const vig = ctx.createLinearGradient(0, 0, 0, ch);
    vig.addColorStop(0, "rgba(0, 20, 32, 0.44)");
    vig.addColorStop(0.14, "rgba(0, 20, 32, 0)");
    vig.addColorStop(0.82, "rgba(0, 14, 24, 0)");
    vig.addColorStop(1, "rgba(0, 12, 22, 0.58)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, cw, ch);

    // Selection targeting reticle
    if (selView && (activeBasin === -1 || activeBasin === selView.basin)) {
      const px0 = singleView ? 0 : selView.basin * panelW;
      const p = projectInPanel(selView.x + frac * selView.vx, selView.y + frac * selView.vy, selView.z + frac * selView.vz, px0, panelW, parallax);
      const tx = p.x * camZoom + camOx;
      const ty = p.y * camZoom + camOy;
      const rad = 28 + 3 * sin(tSec * 4);
      ctx.strokeStyle = "rgba(182, 255, 242, 0.90)";
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(tx, ty, rad, PI * 0.5 * i + 0.45, PI * 0.5 * i + 1.12);
        ctx.stroke();
      }
    }
  }

  resize();
  return { render, resize, pick, screenToWater };
}

/** Magnified animated live portrait of the creature's developmental tree. */
export function renderSpecimenPortrait(canvas: HTMLCanvasElement, detail: BioscapeBodyDetail, tSec: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width,
    h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 6, w * 0.5, h * 0.5, w * 0.62);
  bg.addColorStop(0, detail.geom.catalystShare >= 0.25 ? "#2e164a" : "#104c66");
  bg.addColorStop(1, "#041826");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  if (detail.toxinLoad > 0) {
    ctx.strokeStyle = `hsla(${(detail.toxinKey * 360) / 256}, 92%, 68%, 0.45)`;
    ctx.lineWidth = 2 + detail.toxinLoad * 0.4;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, min(w, h) * 0.42, 0, PI * 2);
    ctx.stroke();
  }

  const scale = (min(w, h) * 0.36) / (max(1.2, detail.geom.maxExtent) * 24);
  ctx.save();
  ctx.translate(w * 0.5, h * 0.52);
  ctx.scale(scale, scale);
  drawDevOrganism(ctx, detail.geom, {
    cycleTick: detail.cycleTick,
    stroking: true,
    time: tSec * 1.4,
    bite: 0.25 + 0.25 * sin(tSec * 3.5),
    photoGlow: 0.65,
    gutLen: detail.gutLen,
    eyeSize: detail.eyeSize,
    toxinKey: detail.toxinKey,
    anoxicGlow: anoxicEfficiency(detail.localO2),
  });
  ctx.restore();
}

/** Dual-trace live telemetry sparklines (Basin Pop + Mass / Modules / Anoxic% / Reef Rock). */
export function renderSparklines(canvas: HTMLCanvasElement, history: BioscapeHistoryPoint[]) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width,
    h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "rgba(4, 20, 32, 0.72)";
  ctx.fillRect(0, 0, w, h);
  if (history.length < 2) return;

  const padL = 8,
    padR = 8,
    mid = Math.floor(h * 0.5);

  ctx.strokeStyle = "rgba(130, 215, 225, 0.14)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padL, mid);
  ctx.lineTo(w - padR, mid);
  ctx.stroke();

  const drawSeries = (vals: number[], yTop: number, yBot: number, color: string, maxOverride?: number) => {
    let hi = maxOverride ?? 1;
    for (const v of vals) if (v > hi) hi = v;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    for (let i = 0; i < vals.length; i++) {
      const x = padL + (i / max(1, vals.length - 1)) * (w - padL - padR);
      const y = yBot - (vals[i] / hi) * (yBot - yTop);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };

  const maxPop = max(40, ...history.flatMap((p) => p.pop));
  drawSeries(history.map((p) => p.pop[0]), 16, mid - 6, "#56e8dc", maxPop);
  drawSeries(history.map((p) => p.pop[1]), 16, mid - 6, "#f5be63", maxPop);
  drawSeries(history.map((p) => p.pop[2]), 16, mid - 6, "#7aa8ff", maxPop);

  ctx.fillStyle = "rgba(210, 245, 245, 0.72)";
  ctx.font = "600 9px ui-monospace, monospace";
  ctx.fillText("OPEN POP BY BASIN: SUNLIT / LAGOON / DEEP", padL, 11);

  const maxTrait = max(18, ...history.map((p) => max(p.meanMass, p.meanModules * 3, p.anoxicShare * 25, p.reefTotal / 18)));
  drawSeries(history.map((p) => p.meanMass), mid + 16, h - 6, "#ff8b6b", maxTrait);
  drawSeries(history.map((p) => p.meanModules * 3), mid + 16, h - 6, "#5cf2c7", maxTrait);
  drawSeries(history.map((p) => p.anoxicShare * 25), mid + 16, h - 6, "#d08cff", maxTrait);
  drawSeries(history.map((p) => p.reefTotal / 18), mid + 16, h - 6, "#9cc5cf", maxTrait);
  ctx.fillText("MASS / MODULES / ANOXIC% / REEF ROCK", padL, mid + 12);
}

/** Live circular 6-guild interaction food-web diagram. */
export function renderFoodWeb(
  canvas: HTMLCanvasElement,
  nodes: BioscapeFoodWebNode[],
  edges: BioscapeFoodWebEdge[],
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width,
    h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "rgba(4, 20, 32, 0.72)";
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5,
    cy = h * 0.51;
  const rx = w * 0.35,
    ry = h * 0.34;
  const pos = nodes.map((_, i) => {
    const a = -PI * 0.5 + (i / nodes.length) * PI * 2;
    return { x: cx + cos(a) * rx, y: cy + sin(a) * ry };
  });

  let maxW = 1;
  for (const e of edges) if (e.weight > maxW) maxW = e.weight;
  const edgeCol: Record<BioscapeFoodWebEdge["kind"], string> = {
    engulf: "rgba(255, 108, 92, 0.78)",
    nip: "rgba(255, 184, 92, 0.62)",
    venom: "rgba(232, 121, 249, 0.72)",
    catalysis: "rgba(92, 242, 199, 0.62)",
  };
  for (const e of edges) {
    const a = pos[e.from],
      b = pos[e.to];
    if (!a || !b) continue;
    ctx.strokeStyle = edgeCol[e.kind];
    ctx.lineWidth = 1 + (e.weight / maxW) * 3.2;
    ctx.beginPath();
    if (e.from === e.to) {
      ctx.arc(a.x, a.y - 16, 12, 0, PI * 2);
    } else {
      const mx = (a.x + b.x) * 0.5 + (cy - (a.y + b.y) * 0.5) * 0.16;
      const my = (a.y + b.y) * 0.5 + ((a.x + b.x) * 0.5 - cx) * 0.16;
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
    }
    ctx.stroke();
  }

  let maxBio = 10;
  for (const n of nodes) if (n.biomass > maxBio) maxBio = n.biomass;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i],
      p = pos[i];
    const r = 7 + (n.biomass / maxBio) * 11;
    ctx.fillStyle = n.count > 0 ? n.color : "rgba(120, 145, 160, 0.35)";
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(4, 18, 28, 0.9)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "rgba(235, 250, 250, 0.9)";
    ctx.font = "600 9.5px ui-sans-serif, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${n.short} (${n.count})`, p.x, p.y + r + 11);
  }
  ctx.textAlign = "left";
}
