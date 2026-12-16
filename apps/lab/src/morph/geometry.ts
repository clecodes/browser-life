export interface TissueMix {
  photo: number;
  jaw: number;
  gut: number;
  fin: number;
  vac: number;
}

export interface MorphGenome {
  budN: number; // 0..4 lateral buds per axial node
  angle: number; // 1..7 -> 22.5 deg steps from forward axis
  aspect: number; // 1..8 -> lateral width/length ratio (1=spine, 8=broad flat frond)
  axialBias: number; // 0..7 -> heterochronic tail-vs-lateral priority
  ax: TissueMix; // axial tissue allocation (sum === 8)
  lat: TissueMix; // lateral appendage tissue allocation (sum === 8)
  duty: number; // 1..8
  divMass: number; // 10..20 (even)
}

export interface SegmentNode {
  id: number;
  parent: number;
  isLateral: boolean;
  depth: number;
  // Body-local start (x0,y0,z0) and tip (x1,y1,z1) in normalized morph units
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  length: number;
  radius: number;
  width: number; // flat frond/paddle transverse width
  azim: number; // 3D attachment azimuth around spine
  tissue: TissueMix;
}

export interface BodyGeometry {
  segCount: number;
  axialCount: number;
  lateralCount: number;
  segments: SegmentNode[];
  comX: number;
  // Physical integrals derived strictly from grown geometry
  photoAreaTop: number; // exposed overhead photosynthetic area (minus self-occlusion!)
  armorShadeArea: number; // non-productive opaque shading area
  frontalDrag: number; // axial-occluded frontal cross-section + skin friction
  lateralDrag: number; // broadside drag for turning resistance
  rotInertia: number; // parallel-axis moment of inertia around COM
  thrustLever: number; // posterior fin leverage + multi-segment undulation bonus
  turnLever: number; // lateral fin torque moment arm
  reach: number; // head-tip extension from COM
  jawCrushFactor: number; // short stout head crushes harder; long probe reaches farther
  bedContactArea: number; // ventral/lower appendage footprint for traction & benthic pickup
  netDensity: number; // exact mass-weighted density (ONLY vac is buoyant!)
  toughness: number; // physical fracture resistance
  shapeRatio: number; // log((photoAreaTop + 1) / (frontalDrag + 1)) for telemetry
  divLabour: number; // L1 distance between ax and lat tissue mixes (0..16)
}

const { cos, sin, abs, max, min, sqrt, PI, cbrt } = Math;

export function mixSum(m: TissueMix): number {
  return m.photo + m.jaw + m.gut + m.fin + m.vac;
}

export function divLabourL1(a: TissueMix, b: TissueMix): number {
  return (
    abs(a.photo - b.photo) +
    abs(a.jaw - b.jaw) +
    abs(a.gut - b.gut) +
    abs(a.fin - b.fin) +
    abs(a.vac - b.vac)
  );
}

/**
 * Deterministic developmental growth of 2..9 conserved-mass articulated capsules
 * from MorphGenome + current structural mass, plus exact physical geometry integrals.
 */
export function buildBodyGeometry(g: MorphGenome, mass: number): BodyGeometry {
  const segCount = Math.max(2, Math.min(9, Math.floor(mass * 0.52)));
  const scale = cbrt(mass / 12);
  const segs: SegmentNode[] = [];

  // Segment 0: Head (anterior axial)
  const headLen = (1.15 + 0.06 * g.ax.jaw - 0.03 * g.ax.photo) * scale;
  const headRad = (0.48 + 0.05 * g.ax.gut + 0.04 * g.ax.vac + 0.03 * g.ax.jaw) * scale;
  segs.push({
    id: 0,
    parent: -1,
    isLateral: false,
    depth: 0,
    x0: 0,
    y0: 0,
    z0: 0,
    x1: headLen,
    y1: 0,
    z1: 0,
    length: headLen,
    radius: headRad,
    width: headRad * 1.15,
    azim: 0,
    tissue: g.ax,
  });

  // Segment 1: Trunk (posterior from root)
  const trunkLen = (1.15 + 0.05 * g.ax.fin) * scale;
  const trunkRad = (0.46 + 0.06 * g.ax.gut + 0.05 * g.ax.vac) * scale;
  segs.push({
    id: 1,
    parent: 0,
    isLateral: false,
    depth: 1,
    x0: 0,
    y0: 0,
    z0: 0,
    x1: -trunkLen,
    y1: 0,
    z1: 0,
    length: trunkLen,
    radius: trunkRad,
    width: trunkRad * 1.1,
    azim: 0,
    tissue: g.ax,
  });

  const axialIndices = [0, 1];
  let axialCount = 2;
  let lateralCount = 0;
  // Track how many lateral buds each axial node has sprouted
  const budsOn = new Int32Array(12);
  const branchRadAngle = (g.angle * 22.5 * PI) / 180; // 22.5..157.5 deg from +x

  for (let k = 2; k < segCount; k++) {
    const canBud =
      g.budN > 0 && axialIndices.some((ai) => budsOn[ai] < g.budN);
    const preferAxial =
      !canBud || axialCount * 8 < g.axialBias * (lateralCount + 1);

    if (preferAxial) {
      const parentIdx = axialIndices[axialIndices.length - 1];
      const par = segs[parentIdx];
      const taper = max(0.42, 1 - axialCount * 0.11);
      const len = (0.95 + 0.07 * g.ax.fin) * scale * (0.85 + 0.15 * taper);
      const rad = (0.38 + 0.04 * g.ax.fin + 0.04 * g.ax.vac) * scale * taper;
      const idx = segs.length;
      segs.push({
        id: idx,
        parent: parentIdx,
        isLateral: false,
        depth: axialCount,
        x0: par.x1,
        y0: par.y1,
        z0: par.z1,
        x1: par.x1 - len,
        y1: par.y1,
        z1: par.z1,
        length: len,
        radius: rad,
        width: rad * (1 + 0.1 * g.ax.photo),
        azim: 0,
        tissue: g.ax,
      });
      axialIndices.push(idx);
      axialCount++;
    } else {
      // Pick earliest axial node with available lateral bud slot
      let hostIdx = axialIndices[0];
      for (const ai of axialIndices) {
        if (budsOn[ai] < g.budN) {
          hostIdx = ai;
          break;
        }
      }
      const slot = budsOn[hostIdx]++;
      const par = segs[hostIdx];
      const anchorX = (par.x0 + par.x1) * 0.5;
      const anchorY = (par.y0 + par.y1) * 0.5;
      const anchorZ = (par.z0 + par.z1) * 0.5;

      // 3D azimuth around spine from budN: 1->dorsal/ventral, 2->bilateral left/right, 3->120 deg whorl, 4->90 deg star
      let azim = 0;
      if (g.budN === 1) azim = slot % 2 === 0 ? PI * 0.5 : -PI * 0.5;
      else if (g.budN === 2) azim = slot === 0 ? 0 : PI;
      else if (g.budN === 3) azim = (slot * 2 * PI) / 3 + PI / 6;
      else azim = (slot * PI) / 2 + PI / 4;

      // aspect 1..8: low = long slender spine/leg, high = broad flat photosynthetic frond/paddle
      const asp = g.aspect / 8; // 0.125..1.0
      const len = (1.55 - 0.65 * asp) * scale * (0.82 + 0.05 * g.lat.fin + 0.04 * g.lat.photo);
      const rad = (0.16 + 0.24 * asp) * scale;
      const width = (0.22 + 0.95 * asp) * scale;

      const dx = cos(branchRadAngle) * len;
      const radial = sin(branchRadAngle) * len;
      const dy = sin(azim) * radial * 0.65;
      const dz = cos(azim) * radial;

      const idx = segs.length;
      segs.push({
        id: idx,
        parent: hostIdx,
        isLateral: true,
        depth: par.depth + 1,
        x0: anchorX,
        y0: anchorY,
        z0: anchorZ,
        x1: anchorX + dx,
        y1: anchorY + dy,
        z1: anchorZ + dz,
        length: len,
        radius: rad,
        width,
        azim,
        tissue: g.lat,
      });
      lateralCount++;
    }
  }

  // Compute Center of Mass (equal structural mass slice per segment -> strict mass conservation)
  const segMass = mass / segs.length;
  let comX = 0;
  for (const s of segs) comX += (s.x0 + s.x1) * 0.5;
  comX /= segs.length;

  // 1. Exposed overhead photosynthetic footprint (with pairwise upper-segment self-occlusion!)
  let photoAreaTop = 0;
  let armorShadeArea = 0;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const horizLen = sqrt((s.x1 - s.x0) ** 2 + (s.z1 - s.z0) ** 2);
    const topFootprint = (horizLen + s.radius) * max(s.radius * 1.4, s.width);
    // Check self-shading by any higher segment overlapping in (x, z)
    let occluded = 0;
    const mx = (s.x0 + s.x1) * 0.5;
    const my = (s.y0 + s.y1) * 0.5;
    const mz = (s.z0 + s.z1) * 0.5;
    for (let j = 0; j < segs.length; j++) {
      if (i === j) continue;
      const o = segs[j];
      const oy = (o.y0 + o.y1) * 0.5;
      if (oy > my + 0.15) {
        const ox = (o.x0 + o.x1) * 0.5;
        const oz = (o.z0 + o.z1) * 0.5;
        const d2 = (mx - ox) ** 2 + (mz - oz) ** 2;
        const ovR = o.width + s.width;
        if (d2 < ovR * ovR) {
          occluded = min(0.75, occluded + 0.45 * (1 - sqrt(d2) / ovR));
        }
      }
    }
    const exposed = topFootprint * (1 - occluded);
    const clarity = max(0, 1 - s.tissue.jaw / 4);
    const pShare = s.tissue.photo / 8;
    photoAreaTop += exposed * clarity * clarity * (0.2 + 2.8 * pShare * pShare) * s.tissue.photo;
    armorShadeArea += exposed * (1 - clarity) * 0.8;
  }

  // 2. Directional frontal drag (with axial slipstream shadowing behind upstream segments) + skin friction
  let frontalDrag = 0;
  let lateralDrag = 0;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const dyz = sqrt((s.y1 - s.y0) ** 2 + (s.z1 - s.z0) ** 2);
    const rawFront = (dyz + s.radius * 1.6) * max(s.radius, s.width * 0.65);
    const skin = s.length * max(s.radius, s.width) * 0.16;
    // Axial slipstream shadowing: trailing axial segments hide behind upstream segments!
    const slipstream = !s.isLateral && i >= 2 ? 0.28 : 1.0;
    frontalDrag += rawFront * slipstream + skin;
    lateralDrag += (abs(s.x1 - s.x0) + s.radius) * max(s.radius, s.width) * 1.4;
  }

  // 3. Parallel-axis rotational inertia, posterior propulsion leverage & turning torque
  let rotInertia = 0;
  let thrustLever = 0;
  let turnLever = 0;
  let bedContactArea = 0;
  let densitySum = 0;
  let jawTotal = 0;
  let finTotal = 0;
  let gutTotal = 0;
  let photoTotal = 0;
  let maxHeadX = segs[0].x1;
  let minY = 0;
  for (const s of segs) minY = min(minY, s.y0, s.y1);

  for (const s of segs) {
    const mx = (s.x0 + s.x1) * 0.5 - comX;
    const my = (s.y0 + s.y1) * 0.5;
    const mz = (s.z0 + s.z1) * 0.5;
    const r2 = mx * mx + my * my + mz * mz;
    rotInertia += segMass * (0.35 * s.length * s.length + r2);

    const finShare = s.tissue.fin / 8;
    if (s.tissue.fin > 0) {
      const rearArm = max(0.35, -mx + 0.5);
      const paddleArea = s.length * max(s.radius, s.width);
      thrustLever += s.tissue.fin * (0.35 + 0.45 * rearArm) * (0.5 + 0.5 * finShare) * sqrt(max(0.2, paddleArea));
      const latArm = sqrt(my * my + mz * mz) + 0.35;
      turnLever += s.tissue.fin * latArm * (s.isLateral ? 1.4 : 0.75);
    }

    // Ventral/lower appendage bed footprint
    if (min(s.y0, s.y1) <= minY + 0.35) {
      bedContactArea += s.length * max(s.radius, s.width * 0.7) * (1 + 0.15 * s.tissue.gut);
    }

    // Exact tissue density per segment: ONLY vac is lighter than water!
    const segDens =
      166 +
      4 * s.tissue.photo +
      10 * s.tissue.jaw +
      12 * s.tissue.gut +
      8 * s.tissue.fin -
      28 * s.tissue.vac;
    densitySum += segDens;

    jawTotal += s.tissue.jaw;
    finTotal += s.tissue.fin;
    gutTotal += s.tissue.gut;
    photoTotal += s.tissue.photo;
    if (s.x1 > maxHeadX) maxHeadX = s.x1;
  }

  // Articulated multi-segment undulation wave bonus for 3+ axial segments
  if (axialCount >= 3) {
    thrustLever *= 1 + 0.18 * min(4, axialCount - 2);
  }

  const netDensity = densitySum / segs.length;
  const nSeg = segs.length;
  const meanJaw = (jawTotal / nSeg) * 2; // normalized to 0..16 scale
  const meanFin = (finTotal / nSeg) * 2;
  const meanGut = (gutTotal / nSeg) * 2;
  const meanPhoto = (photoTotal / nSeg) * 2;

  const toughness =
    (8 + 10 * meanJaw + 3 * meanFin + 2 * meanGut + 1 * meanPhoto) *
    (0.65 + 0.035 * mass);

  const reach = 115 + (maxHeadX - comX) * 26 + mass * 2.5;
  const jawCrushFactor = (headRad / max(0.55, headLen)) * 1.45;
  const shapeRatio = Math.log((photoAreaTop + 1) / (frontalDrag + 1));

  return {
    segCount: segs.length,
    axialCount,
    lateralCount,
    segments: segs,
    comX,
    photoAreaTop,
    armorShadeArea,
    frontalDrag: max(0.4, frontalDrag),
    lateralDrag: max(1.2, lateralDrag),
    rotInertia: max(4, rotInertia),
    thrustLever,
    turnLever: max(0.5, turnLever),
    reach,
    jawCrushFactor,
    bedContactArea,
    netDensity,
    toughness,
    shapeRatio,
    divLabour: divLabourL1(g.ax, g.lat),
  };
}
