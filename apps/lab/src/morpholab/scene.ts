import { clip } from "../tidepool/water.ts";
import {
  APERTURE_Y_MAX,
  APERTURE_Y_MIN,
  CELL_SIZE,
  GX,
  GY,
  MH,
  MW,
  type CellRole,
  type MorphoHistoryPoint,
  type MorphoOrganism,
  type MorphoWorld,
  type PhysNode,
} from "./model.ts";

export type MorphoLens = "reef" | "forces" | "redox" | "morphs";

const SIG_HUE_COLORS = [
  "#38bdf8",
  "#f472b6",
  "#fde047",
  "#4ade80",
  "#c084fc",
  "#fb923c",
  "#2dd4bf",
  "#fb7185",
];

const { atan2, cos, hypot, max, min, sin, PI } = Math;

export const ROLE_COLORS: Record<CellRole, { core: string; glow: string; rim: string; label: string }> = {
  photo: { core: "#34e890", glow: "rgba(52, 232, 144, 0.34)", rim: "#b6ffd8", label: "Chloro-Frond" },
  muscle: { core: "#ff8552", glow: "rgba(255, 133, 82, 0.32)", rim: "#ffd3b6", label: "Muscle" },
  jaw: { core: "#ff4d6d", glow: "rgba(255, 77, 109, 0.36)", rim: "#ffc2ce", label: "Chitin Jaw" },
  sensor: { core: "#5ce1ff", glow: "rgba(92, 225, 255, 0.38)", rim: "#d8f8ff", label: "Sensor" },
  armor: { core: "#e2e8f0", glow: "rgba(226, 232, 240, 0.28)", rim: "#ffffff", label: "Armor Plate" },
  anchor: { core: "#2dd4bf", glow: "rgba(45, 212, 191, 0.34)", rim: "#a7fff3", label: "Holdfast" },
};

export const CLASS_COLORS: Record<MorphoOrganism["morphClass"], string> = {
  radial: "#f472b6",
  bilateral: "#38bdf8",
  serpentine: "#fb923c",
  branching: "#4ade80",
  sessile: "#c084fc",
};

const CLASS_ORDER: readonly MorphoOrganism["morphClass"][] = [
  "radial",
  "bilateral",
  "serpentine",
  "branching",
  "sessile",
];

export interface PickResult {
  orgId: number;
  nodeIndex: number;
  nodeId: number;
  linkIndex: number;
  tetherIndex?: number;
}

export function morphoRenderer(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d", { alpha: false })!;
  let cw = 0,
    ch = 0,
    dpr = 1;
  let scale = 1,
    ox = 0,
    oy = 0;

  function resize() {
    cw = canvas.clientWidth || window.innerWidth;
    ch = canvas.clientHeight || window.innerHeight;
    dpr = min(2, window.devicePixelRatio || 1);
    canvas.width = max(1, Math.round(cw * dpr));
    canvas.height = max(1, Math.round(ch * dpr));
    scale = max(cw / MW, ch / MH);
    ox = (cw - MW * scale) * 0.5;
    oy = (ch - MH * scale) * 0.5;
  }

  function screenToWorld(sx: number, sy: number) {
    return {
      x: clip((sx - ox) / scale, 0, MW),
      y: clip((sy - oy) / scale, 0, MH),
    };
  }

  function worldToScreen(wx: number, wy: number) {
    return { x: wx * scale + ox, y: wy * scale + oy };
  }

  function pick(world: MorphoWorld, sx: number, sy: number, preferLink = false): PickResult | null {
    const pt = screenToWorld(sx, sy);
    let bestOrg = -1,
      bestNode = -1,
      bestNodeId = -1,
      bestD = 34;

    for (const o of world.organisms) {
      for (let i = 0; i < o.nodes.length; i++) {
        const nd = o.nodes[i];
        const d = hypot(pt.x - nd.x, pt.y - nd.y) - nd.radius;
        if (d < bestD) {
          bestD = d;
          bestOrg = o.id;
          bestNode = i;
          bestNodeId = nd.id;
        }
      }
    }

    let bestLinkOrg = -1,
      bestLinkIdx = -1,
      bestLinkD = 24;
    for (const o of world.organisms) {
      for (let li = 0; li < o.links.length; li++) {
        const l = o.links[li];
        const a = o.nodes[l.a],
          b = o.nodes[l.b];
        if (!a || !b) continue;
        const dx = b.x - a.x,
          dy = b.y - a.y;
        const l2 = max(1, dx * dx + dy * dy);
        const u = clip(((pt.x - a.x) * dx + (pt.y - a.y) * dy) / l2, 0, 1);
        const px = a.x + dx * u,
          py = a.y + dy * u;
        const d = hypot(pt.x - px, pt.y - py);
        if (d < bestLinkD) {
          bestLinkD = d;
          bestLinkOrg = o.id;
          bestLinkIdx = li;
        }
      }
    }

    let bestTetherIdx = -1,
      bestTetherD = 26;
    if (world.tethers.length > 0) {
      const byId = new Map<number, MorphoOrganism>();
      for (const o of world.organisms) byId.set(o.id, o);
      for (let ti = 0; ti < world.tethers.length; ti++) {
        const th = world.tethers[ti];
        const a = byId.get(th.aId),
          b = byId.get(th.bId);
        if (!a || !b || th.aNodeIdx >= a.nodes.length || th.bNodeIdx >= b.nodes.length) continue;
        const na = a.nodes[th.aNodeIdx],
          nb = b.nodes[th.bNodeIdx];
        const dx = nb.x - na.x,
          dy = nb.y - na.y;
        const l2 = max(1, dx * dx + dy * dy);
        const u = clip(((pt.x - na.x) * dx + (pt.y - na.y) * dy) / l2, 0, 1);
        const px = na.x + dx * u,
          py = na.y + dy * u;
        const d = hypot(pt.x - px, pt.y - py);
        if (d < bestTetherD) {
          bestTetherD = d;
          bestTetherIdx = ti;
        }
      }
    }

    if (preferLink && bestTetherIdx >= 0 && (bestLinkOrg < 0 || bestTetherD <= bestLinkD)) {
      return { orgId: -1, nodeIndex: -1, nodeId: -1, linkIndex: -1, tetherIndex: bestTetherIdx };
    }
    if (preferLink && bestLinkOrg >= 0) {
      return { orgId: bestLinkOrg, nodeIndex: 0, nodeId: -1, linkIndex: bestLinkIdx };
    }
    if (bestOrg >= 0) {
      return {
        orgId: bestOrg,
        nodeIndex: bestNode,
        nodeId: bestNodeId,
        linkIndex: bestLinkOrg === bestOrg ? bestLinkIdx : -1,
      };
    }
    if (bestLinkOrg >= 0) {
      return { orgId: bestLinkOrg, nodeIndex: 0, nodeId: -1, linkIndex: bestLinkIdx };
    }
    return null;
  }

  function drawNodeOrganelle(
    c: CanvasRenderingContext2D,
    nd: PhysNode,
    outAng: number,
    t: number,
    lens: MorphoLens,
    morphCol: string,
    isSelected: boolean,
  ) {
    const pal = ROLE_COLORS[nd.role];
    const r = nd.radius;

    const glowR = r * (nd.role === "photo" ? 1.7 + nd.lastPhotons * 0.7 : 1.55);
    const halo = c.createRadialGradient(nd.x, nd.y, r * 0.2, nd.x, nd.y, glowR);
    halo.addColorStop(0, lens === "morphs" ? `${morphCol}66` : pal.glow);
    halo.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = halo;
    c.beginPath();
    c.arc(nd.x, nd.y, glowR, 0, PI * 2);
    c.fill();

    const bodyGrad = c.createRadialGradient(nd.x - r * 0.3, nd.y - r * 0.3, r * 0.1, nd.x, nd.y, r);
    const coreCol = lens === "morphs" ? morphCol : pal.core;
    bodyGrad.addColorStop(0, pal.rim);
    bodyGrad.addColorStop(0.55, coreCol);
    bodyGrad.addColorStop(1, "rgba(6, 26, 40, 0.85)");
    c.fillStyle = bodyGrad;
    c.beginPath();
    c.arc(nd.x, nd.y, r, 0, PI * 2);
    c.fill();

    c.strokeStyle = isSelected ? "#ffffff" : nd.maturity < 0.94 ? "rgba(210, 255, 240, 0.92)" : `${pal.rim}aa`;
    c.lineWidth = isSelected ? 1.8 : nd.maturity < 0.94 ? 1.5 : 1.0;
    c.stroke();

    // Luminous embryonic bud halo while node is actively growing (maturity < 0.94)
    if (nd.maturity < 0.94) {
      const growProg = 1 - nd.maturity;
      const pulse = 1 + 0.14 * sin(t * 0.24 + nd.id);
      c.strokeStyle = `rgba(182, 255, 232, ${(0.35 + growProg * 0.55).toFixed(2)})`;
      c.lineWidth = 1.25;
      c.beginPath();
      c.arc(nd.x, nd.y, (r + 3.2) * pulse, 0, PI * 2);
      c.stroke();
    }

    c.save();
    c.translate(nd.x, nd.y);
    c.rotate(outAng);

    if (nd.role === "photo") {
      c.fillStyle = `rgba(198, 255, 190, ${(0.55 + nd.lastPhotons * 0.4).toFixed(2)})`;
      for (let k = 0; k < 3; k++) {
        const a = (k * 2 * PI) / 3 + t * 0.02;
        c.beginPath();
        c.arc(cos(a) * r * 0.36, sin(a) * r * 0.36, r * 0.22, 0, PI * 2);
        c.fill();
      }
    } else if (nd.role === "jaw") {
      const snap = t - nd.lastBite < 10 ? 0.10 : 0.42 + 0.08 * sin(t * 0.18 + nd.id);
      c.strokeStyle = "#ffd6de";
      c.lineWidth = max(1.6, r * 0.22);
      c.lineCap = "round";
      for (const sgn of [-1, 1]) {
        c.beginPath();
        c.moveTo(r * 0.35, sgn * r * 0.28);
        c.quadraticCurveTo(r * 1.15, sgn * r * (0.55 + snap), r * 1.48, sgn * r * (0.14 + snap * 0.35));
        c.stroke();
      }
    } else if (nd.role === "armor") {
      c.strokeStyle = "rgba(255, 255, 255, 0.88)";
      c.lineWidth = 1.4;
      c.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * PI) / 3;
        const px = cos(a) * r * 0.72,
          py = sin(a) * r * 0.72;
        if (k === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      c.closePath();
      c.stroke();
      c.beginPath();
      c.moveTo(r * 0.8, 0);
      c.lineTo(r * 1.42, 0);
      c.stroke();
    } else if (nd.role === "sensor") {
      c.fillStyle = "#ffffff";
      c.beginPath();
      c.arc(r * 0.25, 0, r * 0.28, 0, PI * 2);
      c.fill();
      c.strokeStyle = "rgba(150, 244, 255, 0.78)";
      c.lineWidth = 1.0;
      for (const sgn of [-0.55, 0, 0.55]) {
        c.beginPath();
        c.moveTo(r * 0.85, sgn * r * 0.35);
        c.lineTo(r * 1.65, sgn * r * 1.15);
        c.stroke();
      }
    } else if (nd.role === "muscle") {
      c.strokeStyle = "rgba(255, 224, 178, 0.82)";
      c.lineWidth = 1.4;
      c.beginPath();
      c.arc(0, 0, r * 0.52, 0, PI * 2);
      c.stroke();
    } else if (nd.role === "anchor") {
      c.strokeStyle = "#b5fff5";
      c.lineWidth = 1.2;
      c.beginPath();
      c.arc(0, 0, r * 0.45, 0, PI * 2);
      c.stroke();
    }

    c.restore();

    if (nd.anchored) {
      c.strokeStyle = "rgba(110, 255, 232, 0.78)";
      c.lineWidth = 1.3;
      for (let k = -1; k <= 1; k++) {
        c.beginPath();
        c.moveTo(nd.x + k * r * 0.4, nd.y + r * 0.6);
        c.lineTo(nd.x + k * r * 0.75, nd.y + r + 8);
        c.stroke();
      }
    }
  }

  function render(
    world: MorphoWorld,
    opts: {
      lens: MorphoLens;
      selectedOrgId: number | null;
      grabbedNode?: { orgId: number; nodeId: number } | null;
    },
  ) {
    const { lens, selectedOrgId, grabbedNode } = opts;
    const m = world.metrics();
    const tSec = world.t * 0.04;
    const isTrench = m.biomeId === "trench";
    const isPelagic = m.biomeId === "pelagic";
    const sun = clip(m.dayPhase * m.sunMult * (isTrench ? 0.12 : isPelagic ? 1.15 : 1.0), 0.05, 1.0);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bg = ctx.createLinearGradient(0, 0, 0, ch);
    if (isTrench) {
      bg.addColorStop(0, "#050b1c");
      bg.addColorStop(0.42, "#07091b");
      bg.addColorStop(0.8, "#0a0718");
      bg.addColorStop(1, "#05030d");
    } else if (isPelagic) {
      bg.addColorStop(0, sun > 0.45 ? "#1b90b8" : "#0e4369");
      bg.addColorStop(0.35, "#094b72");
      bg.addColorStop(0.75, "#042342");
      bg.addColorStop(1, "#020e20");
    } else {
      bg.addColorStop(0, sun > 0.45 ? "#177b9c" : "#0b3656");
      bg.addColorStop(0.32, "#073d5e");
      bg.addColorStop(0.72, "#041e38");
      bg.addColorStop(1, "#020c1a");
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);

    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, ox * dpr, oy * dpr);

    // 2. Drifting Overhead Solar Oasis Beam (dimmed naturally in Dark Vent Trench!)
    if (!isTrench) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const oasis = ctx.createRadialGradient(m.sunFocusX, -40, 20, m.sunFocusX, 240, MW * 0.46);
      oasis.addColorStop(0, `rgba(205, 255, 235, ${(0.34 * sun).toFixed(3)})`);
      oasis.addColorStop(0.45, `rgba(74, 218, 224, ${(0.12 * sun).toFixed(3)})`);
      oasis.addColorStop(1, "rgba(10, 60, 100, 0)");
      ctx.fillStyle = oasis;
      ctx.fillRect(0, 0, MW, MH * 0.85);

      ctx.globalAlpha = 0.16 + 0.34 * sun;
      const shaftGrad = ctx.createLinearGradient(0, 0, 0, MH * 0.85);
      shaftGrad.addColorStop(0, "rgba(182, 255, 240, 0.38)");
      shaftGrad.addColorStop(0.5, "rgba(74, 212, 224, 0.12)");
      shaftGrad.addColorStop(1, "rgba(20, 90, 140, 0)");
      ctx.fillStyle = shaftGrad;
      for (let i = 0; i < 11; i++) {
        const bx = ((i + 0.4) / 11) * MW + sin(tSec * 0.4 + i * 1.7) * 55;
        const distFactor = Math.exp(-(((bx - m.sunFocusX) / (MW * 0.38)) ** 2));
        const bw = (38 + (i % 3) * 28) * (0.65 + 0.65 * distFactor);
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.lineTo(bx + bw, 0);
        ctx.lineTo(bx + bw * 2.4 + 120, MH * 0.9);
        ctx.lineTo(bx + 90, MH * 0.9);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 2b. Glowing Physical Migration Aperture Portals (3-Basin Archipelago!)
    if (m.apertureEnabled) {
      const drawPortal = (xEdge: number, dir: number) => {
        const grad = ctx.createLinearGradient(xEdge, 0, xEdge + dir * 70, 0);
        grad.addColorStop(0, "rgba(92, 242, 199, 0.32)");
        grad.addColorStop(1, "rgba(92, 242, 199, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(dir > 0 ? xEdge : xEdge - 70, APERTURE_Y_MIN, 70, APERTURE_Y_MAX - APERTURE_Y_MIN);
        ctx.strokeStyle = "rgba(116, 252, 224, 0.65)";
        ctx.lineWidth = 3;
        ctx.setLineDash([12, 10]);
        ctx.beginPath();
        ctx.moveTo(xEdge + dir * 6, APERTURE_Y_MIN);
        ctx.lineTo(xEdge + dir * 6, APERTURE_Y_MAX);
        ctx.stroke();
        ctx.setLineDash([]);
      };
      drawPortal(0, 1);
      drawPortal(MW, -1);
    }

    // 3. 4-Species Compositional Redox X-Ray Overlay — 4 quadrants per cell so coexisting C0/C1/C2/C3 are ALL visible simultaneously!
    if (lens === "redox") {
      const half = CELL_SIZE * 0.5;
      for (let gy = 0; gy < GY; gy++) {
        const py = gy * CELL_SIZE;
        for (let gx = 0; gx < GX; gx++) {
          const px = gx * CELL_SIZE;
          const i = gx + GX * gy;
          const c0 = world.dissolvedC0[i];
          const c1 = world.anoxicC[i];
          const c2 = world.chemC2[i];
          const c3 = world.chemC3[i];
          const o2 = world.oxygen[i];
          if (c0 > 0) {
            ctx.fillStyle = `rgba(52, 232, 144, ${clip(c0 * 0.11, 0.08, 0.52).toFixed(2)})`;
            ctx.fillRect(px, py, half, half);
          }
          if (c1 > 0) {
            ctx.fillStyle = `rgba(245, 158, 11, ${clip(c1 * 0.14, 0.10, 0.60).toFixed(2)})`;
            ctx.fillRect(px + half, py, half, half);
          }
          if (c2 > 0) {
            ctx.fillStyle = `rgba(232, 121, 249, ${clip(c2 * 0.16, 0.11, 0.62).toFixed(2)})`;
            ctx.fillRect(px, py + half, half, half);
          }
          if (c3 > 0) {
            ctx.fillStyle = `rgba(56, 189, 248, ${clip(c3 * 0.16, 0.11, 0.60).toFixed(2)})`;
            ctx.fillRect(px + half, py + half, half, half);
          }
          if (o2 > 0.72 && gy < GY * 0.55) {
            ctx.fillStyle = `rgba(165, 243, 252, ${((o2 - 0.72) * 0.12).toFixed(3)})`;
            ctx.fillRect(px, py, CELL_SIZE, CELL_SIZE);
          }
        }
      }
    }

    // 4. Hydrothermal Anoxic Vent Plumes (active surging vent glows brighter & taller!)
    for (let vi = 0; vi < world.ventCols.length; vi++) {
      const vc = world.ventCols[vi];
      const isSurging = vi === m.activeVentIdx;
      const vx = (vc + 0.5) * CELL_SIZE;
      const vy = world.bedYAtX(vx);
      const rad = isSurging ? 185 : 120;
      const vg = ctx.createRadialGradient(vx, vy - 18, 4, vx, vy - rad * 0.7, rad);
      vg.addColorStop(0, isSurging ? "rgba(255, 178, 72, 0.62)" : "rgba(255, 152, 76, 0.28)");
      vg.addColorStop(0.45, isSurging ? "rgba(202, 114, 255, 0.28)" : "rgba(166, 98, 225, 0.12)");
      vg.addColorStop(1, "rgba(80, 40, 120, 0)");
      ctx.fillStyle = vg;
      ctx.beginPath();
      ctx.arc(vx, vy - rad * 0.52, rad, 0, PI * 2);
      ctx.fill();

      ctx.fillStyle = isSurging ? "rgba(255, 224, 156, 0.58)" : "rgba(255, 200, 140, 0.28)";
      const nBub = isSurging ? 8 : 4;
      for (let b = 0; b < nBub; b++) {
        const prog = (world.t * (isSurging ? 0.022 : 0.012) + b / nBub + vc * 0.13) % 1;
        const bx = vx + sin(prog * 9 + b) * (isSurging ? 20 : 12);
        const by = vy - prog * (isSurging ? 290 : 170);
        ctx.beginPath();
        ctx.arc(bx, by, 2.2 + (1 - prog) * (isSurging ? 4.2 : 2.8), 0, PI * 2);
        ctx.fill();
      }
    }

    // 5. Sculpted Seabed Terrain + Calcified Coral Crust (exact CELL_SIZE alignment!)
    ctx.beginPath();
    ctx.moveTo(0, MH);
    for (let gx = 0; gx < GX; gx++) {
      ctx.lineTo(gx * CELL_SIZE, MH - world.baseBed[gx]);
    }
    ctx.lineTo(MW, MH - world.baseBed[GX - 1]);
    ctx.lineTo(MW, MH);
    ctx.closePath();
    const rockGrad = ctx.createLinearGradient(0, MH - 320, 0, MH);
    rockGrad.addColorStop(0, "#194358");
    rockGrad.addColorStop(0.5, "#0d2638");
    rockGrad.addColorStop(1, "#05121e");
    ctx.fillStyle = rockGrad;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, MH);
    for (let gx = 0; gx < GX; gx++) {
      const x = gx * CELL_SIZE;
      ctx.lineTo(x, world.bedYAtX(x));
    }
    ctx.lineTo(MW, world.bedYAtX(MW));
    ctx.lineTo(MW, MH);
    ctx.closePath();
    ctx.strokeStyle = "rgba(165, 232, 238, 0.45)";
    ctx.lineWidth = 2.4;
    ctx.stroke();

    for (let gx = 0; gx < GX; gx++) {
      const cAmt = world.calcifiedRock[gx];
      if (cAmt <= 0) continue;
      const x = (gx + 0.5) * CELL_SIZE;
      const yTop = world.bedYAtX(x);
      const yBase = MH - world.baseBed[gx];
      ctx.fillStyle = "rgba(226, 240, 248, 0.68)";
      ctx.beginPath();
      ctx.ellipse(x, (yTop + yBase) * 0.5, CELL_SIZE * 0.58, max(5, (yBase - yTop) * 0.6), 0, 0, PI * 2);
      ctx.fill();
    }

    // 6. Floating Motes
    for (const mt of world.motes) {
      const col =
        mt.kind === "food"
          ? "#ffe47a"
          : mt.kind === "carcass"
            ? "#ff9b82"
            : mt.kind === "vent"
              ? "#d89cff"
              : "#94b8c8";
      const r = mt.kind === "food" ? 3.8 : mt.kind === "carcass" ? 3.2 : 2.2;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(mt.x, mt.y, r, 0, PI * 2);
      ctx.fill();
      if (mt.kind === "food") {
        ctx.fillStyle = "rgba(255, 228, 122, 0.24)";
        ctx.beginPath();
        ctx.arc(mt.x, mt.y, r * 2.5, 0, PI * 2);
        ctx.fill();
      }
    }

    // 7. Bioluminescent Motion Trails behind fast swimmers!
    for (const o of world.organisms) {
      if (o.trail.length < 3 || o.speedEma < 0.35) continue;
      const col = CLASS_COLORS[o.morphClass];
      ctx.strokeStyle = `${col}33`;
      ctx.lineWidth = 3.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let i = 0; i < o.trail.length; i++) {
        const pt = o.trail[i];
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
    }

    // 7b. Emergent Compound Species Symbiotic Tethers (braided gold-magenta for hetero compounds, cyan-mint for kin!)
    if (world.tethers.length > 0) {
      const orgById = new Map<number, MorphoOrganism>();
      for (const o of world.organisms) orgById.set(o.id, o);
      ctx.save();
      ctx.lineCap = "round";
      for (let ti = 0; ti < world.tethers.length; ti++) {
        const th = world.tethers[ti];
        const a = orgById.get(th.aId),
          b = orgById.get(th.bId);
        if (!a || !b || th.aNodeIdx >= a.nodes.length || th.bNodeIdx >= b.nodes.length) continue;
        const na = a.nodes[th.aNodeIdx],
          nb = b.nodes[th.bNodeIdx];
        const dx = nb.x - na.x,
          dy = nb.y - na.y;
        const dist = max(1, hypot(dx, dy));
        const px = -dy / dist,
          py = dx / dist;
        const mx = (na.x + nb.x) * 0.5,
          my = (na.y + nb.y) * 0.5;
        const wave = sin(world.t * 0.14 + ti * 1.7) * min(9, dist * 0.16);

        // Soft glowing outer symbiotic sheath
        ctx.strokeStyle = th.hetero ? "rgba(251, 191, 36, 0.24)" : "rgba(56, 189, 248, 0.22)";
        ctx.lineWidth = th.hetero ? 10 : 8;
        ctx.beginPath();
        ctx.moveTo(na.x, na.y);
        ctx.lineTo(nb.x, nb.y);
        ctx.stroke();

        // Dual braided bio-strands
        const grad = ctx.createLinearGradient(na.x, na.y, nb.x, nb.y);
        if (th.hetero) {
          grad.addColorStop(0, "#fbbf24");
          grad.addColorStop(0.5, "#f472b6");
          grad.addColorStop(1, "#38bdf8");
        } else {
          grad.addColorStop(0, "#38bdf8");
          grad.addColorStop(1, "#5cf2c7");
        }
        ctx.strokeStyle = grad;
        ctx.lineWidth = th.hetero ? 2.6 : 2.1;
        ctx.beginPath();
        ctx.moveTo(na.x, na.y);
        ctx.quadraticCurveTo(mx + px * wave, my + py * wave, nb.x, nb.y);
        ctx.stroke();

        ctx.strokeStyle = th.hetero ? "rgba(255, 228, 150, 0.72)" : "rgba(180, 255, 245, 0.62)";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(na.x, na.y);
        ctx.quadraticCurveTo(mx - px * wave, my - py * wave, nb.x, nb.y);
        ctx.stroke();

        // Traveling ATP / Matter exchange pulse bead when partners actively trade across the bridge!
        if (world.t - th.lastExchangeTick < 26) {
          const p1 = (world.t * 0.06 + ti * 0.37) % 1;
          const bx = na.x + dx * p1,
            by = na.y + dy * p1;
          ctx.fillStyle = th.hetero ? "#fef08a" : "#e0f2fe";
          ctx.beginPath();
          ctx.arc(bx, by, 3.2, 0, PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 8. Multi-Node Spring-Muscle Creatures
    for (const o of world.organisms) {
      if (o.nodes.length === 0) continue;
      const isSel = o.id === selectedOrgId;
      const morphCol = CLASS_COLORS[o.morphClass];

      // Costly bioluminescent signaling aura (visible ONLY when organism paid ATP to glow!)
      if (o.sigEmit > 0.12 && lens !== "redox") {
        const root = o.nodes[0];
        const sigCol = SIG_HUE_COLORS[(o.genome.brain?.sigHue ?? 0) & 7];
        const sigR = (30 + o.sigEmit * 28) * (0.92 + 0.10 * sin(world.t * 0.18 + o.id));
        const aura = ctx.createRadialGradient(root.x, root.y, 4, root.x, root.y, sigR);
        aura.addColorStop(0, `${sigCol}${isTrench ? "55" : "30"}`);
        aura.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(root.x, root.y, sigR, 0, PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.lineCap = "round";
      for (const l of o.links) {
        const na = o.nodes[l.a],
          nb = o.nodes[l.b];
        if (!na || !nb) continue;
        const avgR = (na.radius + nb.radius) * 0.5;
        ctx.strokeStyle =
          lens === "morphs"
            ? `${morphCol}44`
            : isSel
              ? "rgba(182, 255, 244, 0.42)"
              : "rgba(92, 218, 224, 0.22)";
        ctx.lineWidth = avgR * 1.45;
        ctx.beginPath();
        ctx.moveTo(na.x, na.y);
        ctx.lineTo(nb.x, nb.y);
        ctx.stroke();

        if (l.active) {
          const strain = clip(l.lastStrain * 3.5, -1, 1);
          ctx.strokeStyle =
            lens === "forces"
              ? strain < 0
                ? "rgba(255, 96, 84, 0.95)"
                : "rgba(72, 220, 255, 0.95)"
              : strain < 0
                ? "rgba(255, 152, 102, 0.85)"
                : "rgba(128, 238, 232, 0.65)";
          ctx.lineWidth = lens === "forces" ? 3.5 : max(2.0, avgR * 0.34);
        } else {
          ctx.strokeStyle = "rgba(216, 238, 245, 0.52)";
          ctx.lineWidth = max(1.6, avgR * 0.24);
        }
        ctx.beginPath();
        ctx.moveTo(na.x, na.y);
        ctx.lineTo(nb.x, nb.y);
        ctx.stroke();
      }
      ctx.restore();

      const outDir = new Float64Array(o.nodes.length);
      for (let i = 0; i < o.nodes.length; i++) {
        let sx = 0,
          sy = 0,
          cnt = 0;
        for (const l of o.links) {
          if (l.b === i) {
            sx += o.nodes[i].x - o.nodes[l.a].x;
            sy += o.nodes[i].y - o.nodes[l.a].y;
            cnt++;
          } else if (l.a === i) {
            sx += o.nodes[l.b].x - o.nodes[i].x;
            sy += o.nodes[l.b].y - o.nodes[i].y;
            cnt++;
          }
        }
        outDir[i] = cnt > 0 ? atan2(sy, sx) : atan2(o.nodes[i].vy, o.nodes[i].vx + 0.01);
      }

      for (let i = 0; i < o.nodes.length; i++) {
        const nd = o.nodes[i];
        drawNodeOrganelle(ctx, nd, outDir[i], world.t, lens, morphCol, isSel);

        if (lens === "forces") {
          const fMag = hypot(nd.lastFx, nd.lastFy);
          if (fMag > 0.08) {
            const len = min(46, fMag * 28);
            const ux = nd.lastFx / fMag,
              uy = nd.lastFy / fMag;
            ctx.strokeStyle = "rgba(255, 238, 120, 0.9)";
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(nd.x, nd.y);
            ctx.lineTo(nd.x + ux * len, nd.y + uy * len);
            ctx.stroke();
          }
        }

        if (grabbedNode && grabbedNode.orgId === o.id && grabbedNode.nodeId === nd.id) {
          ctx.strokeStyle = "#fff59d";
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(nd.x, nd.y, nd.radius + 7, 0, PI * 2);
          ctx.stroke();
        }
      }

      if (isSel) {
        let minX = Infinity,
          maxX = -Infinity,
          minY = Infinity,
          maxY = -Infinity;
        for (const nd of o.nodes) {
          if (nd.x - nd.radius < minX) minX = nd.x - nd.radius;
          if (nd.x + nd.radius > maxX) maxX = nd.x + nd.radius;
          if (nd.y - nd.radius < minY) minY = nd.y - nd.radius;
          if (nd.y + nd.radius > maxY) maxY = nd.y + nd.radius;
        }
        const cx = (minX + maxX) * 0.5,
          cy = (minY + maxY) * 0.5;
        const rad = max(24, hypot(maxX - minX, maxY - minY) * 0.56);
        ctx.strokeStyle = "rgba(182, 255, 242, 0.85)";
        ctx.lineWidth = 1.9;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // 9. Live Physics VFX (bites, fragmentation splits, chemical stings, calcifications, births!)
    for (const ev of world.recentEvents) {
      const age = world.t - ev.tick;
      if (age < 0 || age > 18) continue;
      const prog = age / 18;
      if (ev.kind === "bite") {
        ctx.strokeStyle = `rgba(255, 92, 118, ${((1 - prog) * 0.92).toFixed(2)})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(ev.x2 ?? ev.x, ev.y2 ?? ev.y, 6 + prog * 28, 0, PI * 2);
        ctx.stroke();
      } else if (ev.kind === "sting" && ev.x2 !== undefined && ev.y2 !== undefined) {
        const mx = (ev.x + ev.x2) * 0.5 + sin(age * 9) * 8;
        const my = (ev.y + ev.y2) * 0.5 + cos(age * 11) * 8;
        ctx.strokeStyle = `rgba(232, 121, 249, ${((1 - prog) * 0.95).toFixed(2)})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(ev.x, ev.y);
        ctx.lineTo(mx, my);
        ctx.lineTo(ev.x2, ev.y2);
        ctx.stroke();
      } else if (ev.kind === "split") {
        ctx.strokeStyle = `rgba(255, 226, 112, ${((1 - prog) * 0.9).toFixed(2)})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(ev.x, ev.y, 8 + prog * 36, 0, PI * 2);
        ctx.stroke();
      } else if (ev.kind === "calcify") {
        ctx.fillStyle = `rgba(235, 246, 255, ${((1 - prog) * 0.85).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(ev.x, ev.y, 4 + prog * 14, 0, PI * 2);
        ctx.fill();
      } else if (ev.kind === "birth") {
        ctx.strokeStyle = `rgba(92, 242, 199, ${((1 - prog) * 0.8).toFixed(2)})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(ev.x, ev.y, 6 + prog * 26, 0, PI * 2);
        ctx.stroke();
      } else if (ev.kind === "bond") {
        const bx = ev.x2 !== undefined ? (ev.x + ev.x2) * 0.5 : ev.x;
        const by = ev.y2 !== undefined ? (ev.y + ev.y2) * 0.5 : ev.y;
        ctx.strokeStyle = `rgba(251, 191, 36, ${((1 - prog) * 0.92).toFixed(2)})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(bx, by, 7 + prog * 30, 0, PI * 2);
        ctx.stroke();
      } else if (ev.kind === "xfeed") {
        ctx.strokeStyle = `rgba(232, 121, 249, ${((1 - prog) * 0.78).toFixed(2)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(ev.x, ev.y, 4 + prog * 18, 0, PI * 2);
        ctx.stroke();
      }
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const dark = clip((1 - sun) * 0.42, 0, 0.44);
    if (dark > 0.02) {
      ctx.fillStyle = `rgba(2, 12, 34, ${dark.toFixed(3)})`;
      ctx.fillRect(0, 0, cw, ch);
    }
  }

  resize();
  return { render, resize, pick, screenToWorld, worldToScreen };
}

/** Renders the selected creature's Recursive Developmental Genome Graph. */
export function renderGenomeGraph(canvas: HTMLCanvasElement, org: MorphoOrganism) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width,
    h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#041826";
  ctx.fillRect(0, 0, w, h);

  const g = org.genome;
  const n = g.nodes.length;
  if (n === 0) return;

  const cx = w * 0.5,
    cy = h * 0.52;
  const rx = min(w * 0.36, 98),
    ry = min(h * 0.34, 48);
  const pos = g.nodes.map((_, i) => {
    if (n === 1) return { x: cx, y: cy };
    const a = -PI * 0.5 + (i / n) * PI * 2;
    return { x: cx + cos(a) * rx, y: cy + sin(a) * ry };
  });

  for (const e of g.edges) {
    const a = pos[e.from],
      b = pos[e.to];
    if (!a || !b) continue;
    ctx.strokeStyle = e.active ? "rgba(255, 166, 108, 0.85)" : "rgba(140, 224, 232, 0.55)";
    ctx.lineWidth = e.active ? 2.2 : 1.5;
    ctx.beginPath();
    if (e.from === e.to) ctx.arc(a.x, a.y - 16, 12, 0, PI * 2);
    else { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
    ctx.stroke();

    const mx = (a.x + b.x) * 0.5;
    const my = e.from === e.to ? a.y - 30 : (a.y + b.y) * 0.5 - 4;
    const tag =
      (e.symmetry === "bilateral"
        ? "Bi"
        : e.symmetry === "radial3"
          ? "R3"
          : e.symmetry === "radial4"
            ? "R4"
            : e.symmetry === "radial5"
              ? "R5"
              : "1") + (e.repeat > 1 ? `×${e.repeat}` : "");
    ctx.fillStyle = "rgba(4, 22, 36, 0.9)";
    ctx.fillRect(mx - 14, my - 7, 28, 13);
    ctx.fillStyle = "#b8fff0";
    ctx.font = "700 9px ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.fillText(tag, mx, my + 3);
  }

  for (let i = 0; i < n; i++) {
    const nd = g.nodes[i],
      p = pos[i];
    const pal = ROLE_COLORS[nd.role];
    const r = 9 + nd.size * 3.5;
    ctx.fillStyle = pal.core;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#031320";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = "#041622";
    ctx.font = "800 8.5px ui-sans-serif, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(nd.role.slice(0, 3).toUpperCase(), p.x, p.y + 3);
  }
  ctx.textAlign = "left";
}

/** Stacked Body-Plan Radiation Streamgraph showing clade rises & turnovers over time! */
export function renderStreamgraph(canvas: HTMLCanvasElement, history: MorphoHistoryPoint[]) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width,
    h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "rgba(4, 20, 32, 0.78)";
  ctx.fillRect(0, 0, w, h);
  if (history.length < 2) return;

  const padT = 14,
    padB = 6;
  const plotH = h - padT - padB;
  const n = history.length;

  for (let c = 4; c >= 0; c--) {
    ctx.fillStyle = `${CLASS_COLORS[CLASS_ORDER[c]]}cc`;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const pt = history[i];
      const tot = max(1, pt.pop);
      let cum = 0;
      for (let k = 0; k <= c; k++) cum += pt.classCounts[k];
      const x = (i / (n - 1)) * w;
      const y = padT + plotH * (1 - cum / tot);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.lineTo(w, padT + plotH);
    ctx.lineTo(0, padT + plotH);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = "rgba(220, 248, 248, 0.85)";
  ctx.font = "600 9px ui-monospace, monospace";
  ctx.fillText("BODY-PLAN RADIATION SHARE OVER TIME", 6, 10);
}

/** Live miniature anatomical thumbnail of an evolved species clade! */
export function renderCladeThumb(canvas: HTMLCanvasElement, org: MorphoOrganism) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width,
    h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#041826";
  ctx.fillRect(0, 0, w, h);
  if (org.nodes.length === 0) return;

  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const nd of org.nodes) {
    if (nd.x - nd.radius < minX) minX = nd.x - nd.radius;
    if (nd.x + nd.radius > maxX) maxX = nd.x + nd.radius;
    if (nd.y - nd.radius < minY) minY = nd.y - nd.radius;
    if (nd.y + nd.radius > maxY) maxY = nd.y + nd.radius;
  }
  const cx = (minX + maxX) * 0.5,
    cy = (minY + maxY) * 0.5;
  const span = max(36, maxX - minX, maxY - minY);
  const sc = (min(w, h) * 0.78) / span;

  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.scale(sc, sc);
  ctx.translate(-cx, -cy);

  ctx.lineCap = "round";
  for (const l of org.links) {
    const a = org.nodes[l.a],
      b = org.nodes[l.b];
    if (!a || !b) continue;
    ctx.strokeStyle = l.active ? "rgba(255, 166, 108, 0.85)" : "rgba(140, 224, 232, 0.65)";
    ctx.lineWidth = max(2.2, (a.radius + b.radius) * 0.25);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  for (const nd of org.nodes) {
    const pal = ROLE_COLORS[nd.role];
    ctx.fillStyle = pal.core;
    ctx.beginPath();
    ctx.arc(nd.x, nd.y, nd.radius, 0, PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.rim;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();
}

export interface ScatterHit {
  x: number;
  y: number;
  orgId: number;
}

/** Live 2D Morphospace Scatter Plot (clickable dots to select creatures directly!). */
export function renderMorphospace(
  canvas: HTMLCanvasElement,
  organisms: MorphoOrganism[],
  selectedOrgId: number | null,
): ScatterHit[] {
  const ctx = canvas.getContext("2d");
  if (!ctx) return [];
  const w = canvas.width,
    h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "rgba(4, 20, 32, 0.78)";
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "rgba(130, 215, 225, 0.12)";
  ctx.lineWidth = 1;
  for (let gx = 1; gx < 4; gx++) {
    const x = (gx / 4) * w;
    ctx.beginPath(); ctx.moveTo(x, 12); ctx.lineTo(x, h - 18); ctx.stroke();
  }
  for (let gy = 1; gy < 3; gy++) {
    const y = 12 + (gy / 3) * (h - 30);
    ctx.beginPath(); ctx.moveTo(18, y); ctx.lineTo(w - 8, y); ctx.stroke();
  }

  const hits: ScatterHit[] = [];
  for (const o of organisms) {
    const fx = clip((o.nodes.length - 1) / 16, 0, 1);
    const fy = clip(o.speedEma / 1.8, 0, 1);
    const x = 18 + fx * (w - 28);
    const y = h - 18 - fy * (h - 32);
    hits.push({ x, y, orgId: o.id });
    const r = o.id === selectedOrgId ? 6.5 : 4.0;
    ctx.fillStyle = CLASS_COLORS[o.morphClass];
    ctx.beginPath();
    ctx.arc(x, y, r, 0, PI * 2);
    ctx.fill();
    if (o.id === selectedOrgId) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  ctx.fillStyle = "rgba(190, 235, 240, 0.72)";
  ctx.font = "600 9px ui-monospace, monospace";
  ctx.fillText("NODES (COMPLEXITY) →", w * 0.3, h - 5);
  ctx.fillText("↑ RFT SPEED", 6, 11);
  return hits;
}
