/**
 * Pure read-only observers and multi-view RGBA renderer for Vascularized Coacervate Tissue.
 * Never mutates simulation state. Works identically on CPU TissueSim or GPU readbacks.
 */

import { PH, TISSUE_PHASES, TISSUE_SCALE } from './kernel.ts';

export type TissueView = 'composite' | 'genes' | 'organelles' | 'vessels' | 'food';

export interface TissueSnapshot {
  readonly width: number;
  readonly height: number;
  readonly A: Uint32Array;
  readonly F: Uint32Array;
  readonly W: Uint32Array;
  readonly G: Uint32Array;
  readonly pressure: Int32Array;
  readonly fluxE: Int32Array;
  readonly fluxS: Int32Array;
  readonly shear: Uint32Array;
}

export interface TissueStats {
  // Mass breakdown (% of total matter)
  readonly corePct: number;
  readonly shellPct: number;
  readonly mortarPct: number;
  readonly foodPct: number;
  // Level 1: nested core-in-shell organelles
  readonly coreDroplets: number;
  readonly nestedCores: number;
  readonly nestedFraction: number;
  readonly multiOrganelleCells: number;
  // Level 2: mosaic seams, anchored reefs, free multi-cell propagules & sheltered chambers
  readonly seamTiles: number;
  readonly multiCellClusters: number;
  readonly anchoredReefs: number;
  readonly freePropagules: number;
  readonly maxCoresInCluster: number;
  readonly shelteredPockets: number;
  // Level 3: vascular flow contrast
  readonly meanShear: number;
  readonly p95Shear: number;
  readonly channelContrast: number;
  // Level 4: heritable architecture trait means & population spread (mass-weighted over living C+H)
  readonly meanMortarGene: number;
  readonly meanShellGene: number;
  readonly meanMosaicGene: number;
  readonly meanBudGene: number;
  readonly geneSpread: number; // RMS std across all 4 traits (measures architectural diversity)
}

export function observeTissue(snap: TissueSnapshot): TissueStats {
  const W = snap.width;
  const H = snap.height;
  const N = W * H;

  let totalMatter = 0;
  let coreMass = 0;
  let shellMass = 0;
  let mortarMass = 0;
  let foodMass = 0;
  let seamTiles = 0;

  // Mass-weighted genome moments over living C+H tiles
  let livingWeight = 0;
  let sumG0 = 0;
  let sumG1 = 0;
  let sumG2 = 0;
  let sumG3 = 0;
  let sumSqG0 = 0;
  let sumSqG1 = 0;
  let sumSqG2 = 0;
  let sumSqG3 = 0;

  const coreField = new Uint32Array(N);
  const shellField = new Uint32Array(N);
  const mortarField = new Uint32Array(N);
  const tissueMask = new Uint8Array(N);

  for (let i = 0; i < N; i++) {
    const base = i * TISSUE_PHASES;
    const c1 = snap.W[base + PH.C1];
    const c2 = snap.W[base + PH.C2];
    const h1 = snap.W[base + PH.H1];
    const h2 = snap.W[base + PH.H2];
    const m = snap.W[base + PH.M];
    const a = snap.A[i];
    const f = snap.F[i];

    const cTot = c1 + c2;
    const hTot = h1 + h2;
    const liv = cTot + hTot;
    totalMatter += a + f + liv + m;
    coreMass += cTot;
    shellMass += hTot;
    mortarMass += m;
    foodMass += f;

    coreField[i] = cTot;
    shellField[i] = hTot;
    mortarField[i] = m;
    if (liv + m >= 240) tissueMask[i] = 1;
    if (h1 >= 140 && h2 >= 140) seamTiles++;

    if (liv >= 128) {
      const gw = snap.G[i];
      const g0 = gw & 0xff;
      const g1 = (gw >>> 8) & 0xff;
      const g2 = (gw >>> 16) & 0xff;
      const g3 = (gw >>> 24) & 0xff;
      livingWeight += liv;
      sumG0 += liv * g0;
      sumG1 += liv * g1;
      sumG2 += liv * g2;
      sumG3 += liv * g3;
      sumSqG0 += liv * g0 * g0;
      sumSqG1 += liv * g1 * g1;
      sumSqG2 += liv * g2 * g2;
      sumSqG3 += liv * g3 * g3;
    }
  }

  for (let y = 0; y < H; y++) {
    const y0 = y * W;
    const yD = (y + 1 < H ? y + 1 : 0) * W;
    for (let x = 0; x < W; x++) {
      const xR = x + 1 < W ? x + 1 : 0;
      const i = y0 + x;
      const h1 = snap.W[i * TISSUE_PHASES + PH.H1];
      const h2 = snap.W[i * TISSUE_PHASES + PH.H2];
      if (h1 >= 260 && h2 < 140) {
        if (snap.W[(y0 + xR) * TISSUE_PHASES + PH.H2] >= 260 || snap.W[(yD + x) * TISSUE_PHASES + PH.H2] >= 260) {
          seamTiles++;
        }
      } else if (h2 >= 260 && h1 < 140) {
        if (snap.W[(y0 + xR) * TISSUE_PHASES + PH.H1] >= 260 || snap.W[(yD + x) * TISSUE_PHASES + PH.H1] >= 260) {
          seamTiles++;
        }
      }
    }
  }

  // Level 1: Find 4-connected Core droplets (C1+C2 >= 220, area >= 3) & check Shell wrap
  const visited = new Uint8Array(N);
  const queue = new Int32Array(N);
  const coreCompId = new Int32Array(N);
  const coreDomType: number[] = [0];
  let coreDroplets = 0;
  let nestedCores = 0;

  for (let start = 0; start < N; start++) {
    if (visited[start] || coreField[start] < 220) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    visited[start] = 1;
    let c1Sum = 0;
    let c2Sum = 0;
    while (head < tail) {
      const i = queue[head++];
      c1Sum += snap.W[i * TISSUE_PHASES + PH.C1];
      c2Sum += snap.W[i * TISSUE_PHASES + PH.C2];
      const x = i % W;
      const y = (i / W) | 0;
      const xL = x > 0 ? x - 1 : W - 1;
      const xR = x + 1 < W ? x + 1 : 0;
      const yU = y > 0 ? y - 1 : H - 1;
      const yD = y + 1 < H ? y + 1 : 0;
      const nbs = [y * W + xR, y * W + xL, yD * W + x, yU * W + x];
      for (let d = 0; d < 4; d++) {
        const nb = nbs[d];
        if (!visited[nb] && coreField[nb] >= 220) {
          visited[nb] = 1;
          queue[tail++] = nb;
        }
      }
    }
    if (tail < 3) continue;
    const compId = ++coreDroplets;
    coreDomType.push(c1Sum >= c2Sum ? 0 : 1);
    for (let k = 0; k < tail; k++) coreCompId[queue[k]] = compId;

    const perimSeen = new Set<number>();
    let wrapped = 0;
    for (let k = 0; k < tail; k++) {
      const i = queue[k];
      const x = i % W;
      const y = (i / W) | 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = (y + dy + H) % H;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = (x + dx + W) % W;
          const nb = ny * W + nx;
          if (coreCompId[nb] === compId || perimSeen.has(nb)) continue;
          perimSeen.add(nb);
          if (shellField[nb] >= 150) wrapped++;
        }
      }
    }
    if (perimSeen.size > 0 && wrapped / perimSeen.size >= 0.65) {
      nestedCores++;
    }
  }

  // Multi-organelle cells (C+H components containing both C1 and C2)
  visited.fill(0);
  let multiOrganelleCells = 0;
  for (let start = 0; start < N; start++) {
    if (visited[start] || coreField[start] + shellField[start] < 240) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    visited[start] = 1;
    let hasC1 = false;
    let hasC2 = false;
    while (head < tail) {
      const i = queue[head++];
      const cid = coreCompId[i];
      if (cid > 0) {
        if (coreDomType[cid] === 0) hasC1 = true;
        else hasC2 = true;
      }
      const x = i % W;
      const y = (i / W) | 0;
      const xL = x > 0 ? x - 1 : W - 1;
      const xR = x + 1 < W ? x + 1 : 0;
      const yU = y > 0 ? y - 1 : H - 1;
      const yD = y + 1 < H ? y + 1 : 0;
      const nbs = [y * W + xR, y * W + xL, yD * W + x, yU * W + x];
      for (let d = 0; d < 4; d++) {
        const nb = nbs[d];
        if (!visited[nb] && coreField[nb] + shellField[nb] >= 240) {
          visited[nb] = 1;
          queue[tail++] = nb;
        }
      }
    }
    if (hasC1 && hasC2) multiOrganelleCells++;
  }

  // Level 2: Connected tissue+mortar components: classify into anchored reefs vs free multi-cell propagules
  visited.fill(0);
  let multiCellClusters = 0;
  let anchoredReefs = 0;
  let freePropagules = 0;
  let maxCoresInCluster = 0;

  for (let start = 0; start < N; start++) {
    if (visited[start] || tissueMask[start] === 0) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    visited[start] = 1;
    const coresHere = new Set<number>();
    let compMortar = 0;
    let compLiving = 0;

    while (head < tail) {
      const i = queue[head++];
      const cid = coreCompId[i];
      if (cid > 0) coresHere.add(cid);
      compMortar += mortarField[i];
      compLiving += coreField[i] + shellField[i];
      const x = i % W;
      const y = (i / W) | 0;
      const xL = x > 0 ? x - 1 : W - 1;
      const xR = x + 1 < W ? x + 1 : 0;
      const yU = y > 0 ? y - 1 : H - 1;
      const yD = y + 1 < H ? y + 1 : 0;
      const nbs = [y * W + xR, y * W + xL, yD * W + x, yU * W + x];
      for (let d = 0; d < 4; d++) {
        const nb = nbs[d];
        if (!visited[nb] && tissueMask[nb] !== 0) {
          visited[nb] = 1;
          queue[tail++] = nb;
        }
      }
    }

    const nCores = coresHere.size;
    if (nCores >= 2) multiCellClusters++;
    if (nCores > maxCoresInCluster) maxCoresInCluster = nCores;

    // Anchored reef: substantial mortar fraction (>= 10% of cluster mass or >= 1200 mortar units) and >= 2 cores
    // Free propagule: detached coherent living cluster (>= 1 core + shell, area >= 12, low mortar < 8%)
    const totalComp = compLiving + compMortar;
    if (totalComp > 0 && nCores >= 1) {
      const mShare = compMortar / totalComp;
      if (nCores >= 2 && (compMortar >= 1800 || mShare >= 0.10)) {
        anchoredReefs++;
      } else if (tail >= 12 && compLiving >= 6000 && mShare < 0.08) {
        freePropagules++;
      }
    }
  }

  // Sheltered pockets / enclosed lumens inside tissue
  visited.fill(0);
  let shelteredPockets = 0;
  for (let start = 0; start < N; start++) {
    if (visited[start] || tissueMask[start] !== 0) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    visited[start] = 1;
    let borderTotal = 0;
    while (head < tail) {
      const i = queue[head++];
      const x = i % W;
      const y = (i / W) | 0;
      const xL = x > 0 ? x - 1 : W - 1;
      const xR = x + 1 < W ? x + 1 : 0;
      const yU = y > 0 ? y - 1 : H - 1;
      const yD = y + 1 < H ? y + 1 : 0;
      const nbs = [y * W + xR, y * W + xL, yD * W + x, yU * W + x];
      for (let d = 0; d < 4; d++) {
        const nb = nbs[d];
        if (tissueMask[nb] !== 0) {
          borderTotal++;
        } else if (!visited[nb]) {
          visited[nb] = 1;
          queue[tail++] = nb;
        }
      }
    }
    if (tail >= 4 && tail <= Math.floor(N * 0.12) && borderTotal > 0) {
      shelteredPockets++;
    }
  }

  // Level 3: Darcy shear distribution
  const shears = new Uint32Array(snap.shear);
  let shearSum = 0;
  for (let i = 0; i < N; i++) shearSum += shears[i];
  shears.sort();
  const meanShear = shearSum / N;
  const medShear = shears[N >> 1];
  const p95Shear = shears[Math.min(N - 1, Math.floor(N * 0.95))];
  const channelContrast = medShear > 0 ? p95Shear / medShear : meanShear > 0 ? p95Shear / meanShear : 1;

  // Level 4: Mass-weighted trait means and RMS spread
  const invW = livingWeight > 0 ? 1 / livingWeight : 0;
  const meanMortarGene = livingWeight > 0 ? sumG0 * invW : 128;
  const meanShellGene = livingWeight > 0 ? sumG1 * invW : 128;
  const meanMosaicGene = livingWeight > 0 ? sumG2 * invW : 128;
  const meanBudGene = livingWeight > 0 ? sumG3 * invW : 128;
  const v0 = livingWeight > 0 ? Math.max(0, sumSqG0 * invW - meanMortarGene * meanMortarGene) : 0;
  const v1 = livingWeight > 0 ? Math.max(0, sumSqG1 * invW - meanShellGene * meanShellGene) : 0;
  const v2 = livingWeight > 0 ? Math.max(0, sumSqG2 * invW - meanMosaicGene * meanMosaicGene) : 0;
  const v3 = livingWeight > 0 ? Math.max(0, sumSqG3 * invW - meanBudGene * meanBudGene) : 0;
  const geneSpread = Math.sqrt((v0 + v1 + v2 + v3) * 0.25);

  const invTot = totalMatter > 0 ? 100 / totalMatter : 0;
  return {
    corePct: coreMass * invTot,
    shellPct: shellMass * invTot,
    mortarPct: mortarMass * invTot,
    foodPct: foodMass * invTot,
    coreDroplets,
    nestedCores,
    nestedFraction: coreDroplets > 0 ? nestedCores / coreDroplets : 0,
    multiOrganelleCells,
    seamTiles,
    multiCellClusters,
    anchoredReefs,
    freePropagules,
    maxCoresInCluster,
    shelteredPockets,
    meanShear,
    p95Shear,
    channelContrast,
    meanMortarGene,
    meanShellGene,
    meanMosaicGene,
    meanBudGene,
    geneSpread,
  };
}

/**
 * Render a TissueSnapshot into an RGB (stride=3) or RGBA (stride=4) byte buffer.
 */
export function renderTissue(
  snap: TissueSnapshot,
  view: TissueView,
  out: Uint8Array | Uint8ClampedArray,
  stride: 3 | 4 = 4,
): void {
  const N = snap.width * snap.height;
  const clamp255 = (v: number) => (v <= 0 ? 0 : v >= 255 ? 255 : v | 0);
  const norm = (v: number, scale = TISSUE_SCALE) => {
    const x = v / scale;
    return x >= 1 ? 1 : x <= 0 ? 0 : x;
  };

  for (let i = 0; i < N; i++) {
    const base = i * TISSUE_PHASES;
    const c1 = norm(snap.W[base + PH.C1], 900);
    const c2 = norm(snap.W[base + PH.C2], 900);
    const h1 = norm(snap.W[base + PH.H1], 900);
    const h2 = norm(snap.W[base + PH.H2], 900);
    const m = norm(snap.W[base + PH.M], 820);
    const f = norm(snap.F[i], 700);
    const sh = Math.min(1, snap.shear[i] / 260);
    const o = i * stride;

    let r = 0;
    let g = 0;
    let b = 0;

    if (view === 'composite') {
      const flowGlow = sh * sh;
      r = 9 + flowGlow * 10 + f * 6;
      g = 14 + flowGlow * 28 + f * 18;
      b = 24 + flowGlow * 54 + f * 20;

      const h1s = Math.sqrt(h1);
      const h2s = Math.sqrt(h2);
      r = r * (1 - 0.65 * h1s) + 28 * h1s;
      g = g * (1 - 0.65 * h1s) + 158 * h1s;
      b = b * (1 - 0.65 * h1s) + 136 * h1s;

      r = r * (1 - 0.65 * h2s) + 118 * h2s;
      g = g * (1 - 0.65 * h2s) + 78 * h2s;
      b = b * (1 - 0.65 * h2s) + 214 * h2s;

      const seam = Math.min(1, 4 * h1 * h2);
      if (seam > 0.05) {
        r *= 1 - 0.35 * seam;
        g *= 1 - 0.35 * seam;
        b *= 1 - 0.35 * seam;
      }

      const ms = Math.pow(m, 0.75);
      r = r * (1 - 0.85 * ms) + 236 * ms;
      g = g * (1 - 0.85 * ms) + 224 * ms;
      b = b * (1 - 0.85 * ms) + 196 * ms;

      const c1s = Math.pow(c1, 0.7);
      const c2s = Math.pow(c2, 0.7);
      r += c1s * 245 + c2s * 24;
      g += c1s * 165 + c2s * 225;
      b += c1s * 26 + c2s * 245;
    } else if (view === 'genes') {
      // Lineage architecture color map:
      //   R = gMortar (fortress reef builders -> crimson/coral)
      //   G = (gShell + gMosaic)/2 (mosaic honeycomb / sheet builders -> emerald/lime)
      //   B = gBud (fast-budding dispersers -> electric blue/cyan)
      // Mortar M renders as warm ivory outlines; dark flow channels glow faintly underneath.
      const gw = snap.G[i];
      const gMort = (gw & 0xff) / 255;
      const gShell = ((gw >>> 8) & 0xff) / 255;
      const gMos = ((gw >>> 16) & 0xff) / 255;
      const gBud = ((gw >>> 24) & 0xff) / 255;

      const liv = Math.min(1, Math.sqrt(Math.min(1, c1 + c2 + h1 + h2)));
      const coreBoost = 0.65 + 0.35 * Math.min(1, c1 + c2);
      const bgR = 8 + sh * 10;
      const bgG = 12 + sh * 20;
      const bgB = 20 + sh * 38;

      // Boost contrast around baseline 0.5 so diverging lineages pop clearly
      const stretch = (v: number) => Math.max(0.08, Math.min(1, 0.5 + (v - 0.5) * 1.9));
      const trR = stretch(gMort) * 255 * coreBoost;
      const trG = stretch(0.5 * (gShell + gMos)) * 245 * coreBoost;
      const trB = stretch(gBud) * 255 * coreBoost;

      r = bgR * (1 - liv) + trR * liv;
      g = bgG * (1 - liv) + trG * liv;
      b = bgB * (1 - liv) + trB * liv;

      const ms = Math.pow(m, 0.8);
      r = r * (1 - 0.65 * ms) + 235 * ms;
      g = g * (1 - 0.65 * ms) + 225 * ms;
      b = b * (1 - 0.65 * ms) + 205 * ms;
    } else if (view === 'organelles') {
      r = 10 + m * 55;
      g = 12 + m * 52;
      b = 18 + m * 46;
      r += h1 * 24 + h2 * 125 + c1 * 255 + c2 * 30;
      g += h1 * 145 + h2 * 55 + c1 * 175 + c2 * 240;
      b += h1 * 125 + h2 * 225 + c1 * 20 + c2 * 255;
    } else if (view === 'vessels') {
      const jet = Math.pow(Math.min(1, snap.shear[i] / 220), 0.8);
      const liv = Math.min(1, c1 + c2 + h1 + h2);
      r = 8 + jet * 40 + liv * 34 + m * 235;
      g = 14 + jet * 195 + liv * 56 + m * 205;
      b = 26 + jet * 245 + liv * 52 + m * 155;
    } else {
      const pNorm = Math.max(-1, Math.min(1, snap.pressure[i] / 12000));
      const pPos = pNorm > 0 ? pNorm : 0;
      const pNeg = pNorm < 0 ? -pNorm : 0;
      r = 12 + pPos * 190 + m * 120;
      g = 14 + Math.sqrt(f) * 215 + m * 105;
      b = 22 + pNeg * 205 + m * 85;
    }

    out[o] = clamp255(r);
    out[o + 1] = clamp255(g);
    out[o + 2] = clamp255(b);
    if (stride === 4) out[o + 3] = 255;
  }
}
