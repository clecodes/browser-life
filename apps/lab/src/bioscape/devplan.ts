import { clip, key } from "../tidepool/water.ts";

const { abs, atan2, cbrt, cos, hypot, max, min, sin, PI } = Math;

export type ModuleSym = "axial" | "bilateral" | "radial3" | "radial4";
export type ModuleRole = "photo" | "jaw" | "fin" | "armor" | "catalyst" | "gut" | "venom";

export const ALL_SYMS: readonly ModuleSym[] = ["axial", "bilateral", "radial3", "radial4"];
export const ALL_ROLES: readonly ModuleRole[] = [
  "photo",
  "jaw",
  "fin",
  "armor",
  "catalyst",
  "gut",
  "venom",
];

export const MAX_PLAN_MODULES = 9;

export interface BodyModule {
  parent: number; // -1 for root 0; 0 <= parent < idx otherwise
  sym: ModuleSym;
  angle: number; // 0..7 (0=forward, 2..4=splayed, 6..7=trailing)
  aspect: number; // 1..8 (1=needle/whip, 4=capsule, 8=wide frond/shield/bell)
  role: ModuleRole;
  activateMass: number; // 1..20 (heterochronic onset)
}

export interface ExpressedSegment {
  id: number;
  moduleIdx: number;
  parentSeg: number;
  depth: number;
  sym: ModuleSym;
  symBranch: number;
  role: ModuleRole;
  aspect: number;
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  length: number;
  radius: number;
  width: number;
  azim: number;
  segMass: number;
}

export interface DevPlanGeometry {
  segments: ExpressedSegment[];
  activeModules: number;
  totalModules: number;
  comX: number;
  comY: number;
  maxExtent: number;
  // Physical integrals strictly normalized to conserved body mass (zero free subdivision!)
  photoAreaTop: number;
  armorShadeArea: number;
  frontalDrag: number;
  lateralDrag: number;
  rotInertia: number;
  thrustLever: number;
  turnLever: number;
  reach: number;
  jawPower: number;
  toughness: number;
  calcifyShare: number; // fraction 0..0.85 of mass that calcifies into physical reef rock on death
  catalystWeight: number; // anoxic chemosynthesis organ weight (0..1)
  gutWeight: number; // digestive capacity weight (0..16 equiv)
  venomOrgan: number; // structural venom spine count/weight
  photoShare: number; // 0..1 mass fraction in photo
  jawShare: number;
  finShare: number;
  armorShare: number;
  catalystShare: number;
  gutShare: number;
  venomShare: number;
  netDensity: number;
  bedContactArea: number;
  symmetryFamily: string;
}

export function cloneBodyPlan(plan: readonly BodyModule[]): BodyModule[] {
  return plan.map((m) => ({ ...m }));
}

export function bodyPlanKey(plan: readonly BodyModule[], mass: number): string {
  let s = String(mass);
  for (let i = 0; i < plan.length; i++) {
    const m = plan[i];
    s += `|${m.parent},${m.sym[0]}${m.sym[m.sym.length - 1]},${m.angle},${m.aspect},${m.role[0]}${m.role[1]},${m.activateMass}`;
  }
  return s;
}

/** Diverse, non-fish founder archetypes (radial jellies, armored crawlers, branching fronds, winged hunters, anoxic bulbs). */
export function makeFounderBodyPlan(archetype: number, seedHash: number): BodyModule[] {
  const k = ((archetype % 6) + 6) % 6;
  const jitter = (shift: number, span: number) => (seedHash >>> shift) % span;
  if (k === 0) {
    // Radial pulsing medusa / star phototroph
    return [
      { parent: -1, sym: "axial", angle: 0, aspect: 6, role: "gut", activateMass: 1 },
      { parent: 0, sym: "radial4", angle: 5, aspect: 6 + jitter(0, 3), role: "photo", activateMass: 1 },
      { parent: 1, sym: "axial", angle: 6, aspect: 2, role: "fin", activateMass: 4 },
      { parent: 0, sym: "radial4", angle: 7, aspect: 1 + jitter(4, 2), role: "venom", activateMass: 8 },
    ];
  }
  if (k === 1) {
    // Armored calcifying reef crawler (builds coral limestone spires when it dies!)
    return [
      { parent: -1, sym: "axial", angle: 0, aspect: 5, role: "armor", activateMass: 1 },
      { parent: 0, sym: "bilateral", angle: 1, aspect: 3, role: "jaw", activateMass: 1 },
      { parent: 0, sym: "radial3", angle: 4, aspect: 6, role: "armor", activateMass: 3 },
      { parent: 0, sym: "bilateral", angle: 5, aspect: 2, role: "fin", activateMass: 2 },
      { parent: 0, sym: "axial", angle: 6, aspect: 4, role: "gut", activateMass: 5 },
    ];
  }
  if (k === 2) {
    // Anoxic deep-crevice chemo-catalyst (thrives in low-O2 caves & benthic mats!)
    return [
      { parent: -1, sym: "axial", angle: 0, aspect: 5, role: "catalyst", activateMass: 1 },
      { parent: 0, sym: "radial3", angle: 3 + jitter(2, 3), aspect: 5, role: "catalyst", activateMass: 1 },
      { parent: 0, sym: "radial3", angle: 6, aspect: 2, role: "fin", activateMass: 2 },
      { parent: 0, sym: "bilateral", angle: 2, aspect: 4, role: "armor", activateMass: 6 },
    ];
  }
  if (k === 3) {
    // Swept bilateral apex hunter with pincers & trailing whips
    return [
      { parent: -1, sym: "axial", angle: 0, aspect: 3, role: "jaw", activateMass: 1 },
      { parent: 0, sym: "bilateral", angle: 1, aspect: 2 + jitter(3, 2), role: "jaw", activateMass: 1 },
      { parent: 0, sym: "axial", angle: 7, aspect: 4, role: "gut", activateMass: 1 },
      { parent: 2, sym: "bilateral", angle: 4, aspect: 5, role: "fin", activateMass: 3 },
      { parent: 2, sym: "axial", angle: 7, aspect: 2, role: "fin", activateMass: 5 },
      { parent: 0, sym: "bilateral", angle: 3, aspect: 4, role: "armor", activateMass: 9 },
    ];
  }
  if (k === 4) {
    // Branching siphonophore / leafy sea-frond
    return [
      { parent: -1, sym: "axial", angle: 0, aspect: 4, role: "gut", activateMass: 1 },
      { parent: 0, sym: "bilateral", angle: 3, aspect: 7, role: "photo", activateMass: 1 },
      { parent: 0, sym: "axial", angle: 7, aspect: 3, role: "photo", activateMass: 2 },
      { parent: 2, sym: "bilateral", angle: 4, aspect: 7, role: "photo", activateMass: 4 },
      { parent: 2, sym: "axial", angle: 7, aspect: 2, role: "fin", activateMass: 3 },
    ];
  }
  // Triradial venomous ambush star
  return [
    { parent: -1, sym: "axial", angle: 0, aspect: 4, role: "gut", activateMass: 1 },
    { parent: 0, sym: "radial3", angle: 2, aspect: 3, role: "jaw", activateMass: 1 },
    { parent: 0, sym: "radial3", angle: 5, aspect: 2, role: "venom", activateMass: 2 },
    { parent: 0, sym: "radial3", angle: 6, aspect: 4, role: "fin", activateMass: 3 },
  ];
}

/** True open-ended structural + parametric developmental mutation (duplication, deletion, symmetry shift, heterochrony). */
export function mutateBodyPlan(plan: readonly BodyModule[], seed: number, tick: number, salt: number): BodyModule[] {
  const out = cloneBodyPlan(plan);
  const r1 = key(seed, tick, salt ^ 0x51a3f);
  const r2 = key(seed, tick, salt ^ 0x9b71c);

  // 1. Structural duplication (14% chance when below MAX_PLAN_MODULES)
  if ((r1 & 31) < 4 && out.length < MAX_PLAN_MODULES) {
    const srcIdx = (r1 >>> 5) % out.length;
    const src = out[srcIdx];
    const parent = (r1 >>> 9) % out.length;
    const newMod: BodyModule = {
      parent,
      sym: ((r1 >>> 13) & 3) === 0 ? ALL_SYMS[(r1 >>> 15) % ALL_SYMS.length] : src.sym,
      angle: clip(src.angle + ((((r1 >>> 18) & 1) === 0 ? 1 : -1) * (1 + ((r1 >>> 19) & 1))), 0, 7),
      aspect: clip(src.aspect + (((r1 >>> 20) & 1) === 0 ? 1 : -1), 1, 8),
      role: ((r1 >>> 21) & 3) === 0 ? ALL_ROLES[(r1 >>> 23) % ALL_ROLES.length] : src.role,
      activateMass: clip(src.activateMass + (((r1 >>> 27) & 1) === 0 ? 2 : -2), 1, 20),
    };
    out.push(newMod);
  }
  // 2. Structural leaf deletion (10% chance when length > 2)
  else if ((r1 & 31) >= 29 && out.length > 2) {
    const hasChild = new Uint8Array(out.length);
    for (let i = 1; i < out.length; i++) if (out[i].parent >= 0 && out[i].parent < out.length) hasChild[out[i].parent] = 1;
    const leaves: number[] = [];
    for (let i = 1; i < out.length; i++) if (!hasChild[i]) leaves.push(i);
    if (leaves.length > 0) {
      const kill = leaves[(r1 >>> 8) % leaves.length];
      out.splice(kill, 1);
      for (let i = 1; i < out.length; i++) {
        if (out[i].parent > kill) out[i].parent--;
        if (out[i].parent >= i) out[i].parent = i - 1;
      }
    }
  }

  // 3. Parametric & specialization mutations on 1-2 modules
  const mIdx = (r2 & 15) % out.length;
  const mod = out[mIdx];
  const which = (r2 >>> 4) & 7;
  if (which === 0) mod.angle = clip(mod.angle + (((r2 >>> 8) & 1) === 0 ? 1 : -1), 0, 7);
  else if (which === 1) mod.aspect = clip(mod.aspect + (((r2 >>> 8) & 1) === 0 ? 1 : -1), 1, 8);
  else if (which === 2) mod.role = ALL_ROLES[(r2 >>> 9) % ALL_ROLES.length];
  else if (which === 3 && mIdx > 0) mod.sym = ALL_SYMS[(r2 >>> 9) % ALL_SYMS.length];
  else if (which === 4 && mIdx > 0) mod.activateMass = clip(mod.activateMass + (((r2 >>> 8) & 1) === 0 ? 2 : -2), 1, 20);
  else if (which === 5 && mIdx > 0) mod.parent = (r2 >>> 10) % mIdx;
  else {
    // Gentle role or aspect nudge
    mod.aspect = clip(mod.aspect + (((r2 >>> 12) & 1) === 0 ? 1 : -1), 1, 8);
  }

  // Root module always stays axial & active at mass 1
  out[0].parent = -1;
  out[0].sym = "axial";
  out[0].activateMass = 1;
  return out;
}

function symBranches(sym: ModuleSym): number {
  return sym === "axial" ? 1 : sym === "bilateral" ? 2 : sym === "radial3" ? 3 : 4;
}

/**
 * Strictly mass-conserved developmental growth of a variable-length BodyPlan tree.
 * Every expressed segment receives exact mass `mass / totalSegments` and volume ~ segMass,
 * preventing free-subdivision physics exploits (honoring R18 Sol 6.1 audit).
 */
export function buildDevPlanGeometry(plan: readonly BodyModule[], mass: number): DevPlanGeometry {
  const safeMass = max(1, mass);
  // 1. Determine active modules (root always active; child active only if parent is active and mass >= activateMass)
  const active = new Uint8Array(plan.length);
  active[0] = 1;
  let activeModules = 1;
  for (let i = 1; i < plan.length; i++) {
    const p = clip(plan[i].parent, 0, i - 1);
    if (active[p] && safeMass >= plan[i].activateMass) {
      active[i] = 1;
      activeModules++;
    }
  }

  // Count expressed segments per active module (each branch attaches to either root or first segment of parent)
  let totalSegs = 0;
  for (let i = 0; i < plan.length; i++) {
    if (active[i]) totalSegs += symBranches(plan[i].sym);
  }
  const segMass = safeMass / max(1, totalSegs);
  const segScale = cbrt(segMass / 2.2); // volume scales linearly with segMass!

  const segments: ExpressedSegment[] = [];
  const firstSegOfMod = new Int32Array(plan.length).fill(-1);

  for (let mIdx = 0; mIdx < plan.length; mIdx++) {
    if (!active[mIdx]) continue;
    const mod = plan[mIdx];
    const branches = symBranches(mod.sym);
    const parentSegIdx = mIdx === 0 ? -1 : firstSegOfMod[clip(mod.parent, 0, mIdx - 1)];
    const pSeg = parentSegIdx >= 0 ? segments[parentSegIdx] : null;
    const depth = pSeg ? pSeg.depth + 1 : 0;

    // Aspect 1..8 trades length for width at conserved cross-sectional volume
    const aspNorm = (mod.aspect - 1) / 7; // 0 = needle/whip, 1 = broad flat leaf/shield
    const len = (1.55 - 0.68 * aspNorm) * segScale * (mod.role === "fin" ? 1.15 : mod.role === "venom" ? 1.2 : 1.0);
    const rad = (0.20 + 0.28 * aspNorm) * segScale * (mod.role === "gut" ? 1.18 : mod.role === "armor" ? 1.12 : 1.0);
    const wid = (0.24 + 0.92 * aspNorm) * segScale * (mod.role === "photo" ? 1.22 : 1.0);

    // Angle 0..7 maps 0..PI radians from +X (forward) toward -X (rear)
    const theta = mIdx === 0 ? 0 : (mod.angle / 7) * PI;
    const attachX = pSeg ? (mod.sym === "axial" ? pSeg.x1 : pSeg.x0 + (pSeg.x1 - pSeg.x0) * 0.55) : -len * 0.4;
    const attachY = pSeg ? (mod.sym === "axial" ? pSeg.y1 : pSeg.y0 + (pSeg.y1 - pSeg.y0) * 0.55) : 0;
    const attachZ = pSeg ? (mod.sym === "axial" ? pSeg.z1 : pSeg.z0 + (pSeg.z1 - pSeg.z0) * 0.55) : 0;

    for (let br = 0; br < branches; br++) {
      let dx = 0,
        dy = 0,
        dz = 0,
        azim = 0;
      if (mod.sym === "axial") {
        // Angle 0 points forward (+x), angle 7 points backward (-x), middle angles arch dorsally/ventrally
        dx = cos(theta) * len;
        dy = sin(theta) * len * (mIdx % 2 === 0 ? 0.32 : -0.25);
        dz = 0;
        azim = 0;
      } else if (mod.sym === "bilateral") {
        const sign = br === 0 ? 1 : -1;
        azim = sign * (PI * 0.5);
        dx = cos(theta) * len;
        // Spread vertically & laterally in 2.5D so bilateral wings/pincers/legs read vividly!
        dy = sin(theta) * len * 0.82 * sign;
        dz = sin(theta) * len * 0.55 * sign;
      } else {
        // True 3-fold or 4-fold radial symmetry around body axis!
        azim = (br / branches) * PI * 2 + (mIdx * 0.35);
        dx = cos(theta) * len * 0.85;
        dy = sin(theta) * cos(azim) * len;
        dz = sin(theta) * sin(azim) * len;
      }

      const id = segments.length;
      if (br === 0) firstSegOfMod[mIdx] = id;
      segments.push({
        id,
        moduleIdx: mIdx,
        parentSeg: parentSegIdx,
        depth,
        sym: mod.sym,
        symBranch: br,
        role: mod.role,
        aspect: mod.aspect,
        x0: attachX,
        y0: attachY,
        z0: attachZ,
        x1: attachX + dx,
        y1: attachY + dy,
        z1: attachZ + dz,
        length: len,
        radius: rad,
        width: wid,
        azim,
        segMass,
      });
    }
  }

  // Compute Center of Mass & Extent
  let comX = 0,
    comY = 0;
  for (const s of segments) {
    comX += (s.x0 + s.x1) * 0.5;
    comY += (s.y0 + s.y1) * 0.5;
  }
  comX /= max(1, segments.length);
  comY /= max(1, segments.length);

  let maxExtent = 1.1;
  let photoAreaTop = 0;
  let armorShadeArea = 0;
  let frontalDrag = 0;
  let lateralDrag = 0;
  let rotInertia = 0;
  let thrustLever = 0;
  let turnLever = 0;
  let maxFrontX = comX;
  let jawPower = 0;
  let toughness = 0;
  let bedContactArea = 0;
  let densitySum = 0;

  let photoCnt = 0,
    jawCnt = 0,
    finCnt = 0,
    armorCnt = 0,
    catCnt = 0,
    gutCnt = 0,
    venomCnt = 0;
  let radial3Cnt = 0,
    radial4Cnt = 0,
    bilatCnt = 0;

  for (const s of segments) {
    const mx = (s.x0 + s.x1) * 0.5 - comX;
    const my = (s.y0 + s.y1) * 0.5 - comY;
    const mz = (s.z0 + s.z1) * 0.5;
    const rDist = hypot(mx, my, mz);
    maxExtent = max(
      maxExtent,
      abs(s.x0 - comX) + s.radius,
      abs(s.x1 - comX) + s.radius,
      abs(s.y0 - comY) + s.radius,
      abs(s.y1 - comY) + s.radius,
    );
    if (s.x1 > maxFrontX) maxFrontX = s.x1;

    const area = s.length * max(s.radius * 1.4, s.width);
    const crossFront = (hypot(s.y1 - s.y0, s.z1 - s.z0) + s.radius * 1.5) * max(s.radius, s.width * 0.6);
    frontalDrag += crossFront + area * 0.14;
    lateralDrag += (abs(s.x1 - s.x0) + s.radius) * max(s.radius, s.width) * 1.25;
    rotInertia += s.segMass * (rDist * rDist + 0.15 * s.length * s.length);

    if (s.sym === "radial4") radial4Cnt++;
    else if (s.sym === "radial3") radial3Cnt++;
    else if (s.sym === "bilateral") bilatCnt++;

    // Per-role physical contribution (strictly mass/area weighted — no free bonuses!)
    if (s.role === "photo") {
      photoCnt++;
      photoAreaTop += area * 1.45;
      densitySum += s.segMass * 168; // slightly buoyant sunlit fronds
    } else if (s.role === "jaw") {
      jawCnt++;
      const stoutness = 0.75 + (s.aspect / 8) * 0.55;
      jawPower += s.segMass * 2.2 * stoutness;
      armorShadeArea += area * 0.5;
      toughness += s.segMass * 0.7;
      densitySum += s.segMass * 204;
    } else if (s.role === "fin") {
      finCnt++;
      thrustLever += area * (0.75 + rDist * 0.25);
      turnLever += area * (0.5 + abs(my) + abs(mz) * 0.5);
      densitySum += s.segMass * 190;
    } else if (s.role === "armor") {
      armorCnt++;
      toughness += s.segMass * 2.4;
      armorShadeArea += area * 1.1;
      bedContactArea += area * 0.85;
      densitySum += s.segMass * 238; // heavy mineralized shell sinks toward reef floor!
    } else if (s.role === "catalyst") {
      catCnt++;
      armorShadeArea += area * 0.35;
      bedContactArea += area * 0.55;
      densitySum += s.segMass * 222; // denser anoxic chemo-bulbs favor deeper caves/benthos
    } else if (s.role === "gut") {
      gutCnt++;
      densitySum += s.segMass * 158; // buoyant internal sac
    } else {
      venomCnt++;
      toughness += s.segMass * 0.5;
      densitySum += s.segMass * 186;
    }
  }

  // Normalize summed surface integrals by N^(1/3) so subdividing a fixed mass into N identical
  // segments grants ZERO free surface-area / photo / thrust / drag bonus (exact subdivision invariance!).
  const subNorm = 1 / cbrt(max(1, segments.length));
  photoAreaTop *= subNorm;
  armorShadeArea *= subNorm;
  frontalDrag *= subNorm;
  lateralDrag *= subNorm;
  thrustLever *= subNorm;
  turnLever *= subNorm;
  bedContactArea *= subNorm;

  const invN = 1 / max(1, segments.length);
  const photoShare = photoCnt * invN;
  const jawShare = jawCnt * invN;
  const finShare = finCnt * invN;
  const armorShare = armorCnt * invN;
  const catalystShare = catCnt * invN;
  const gutShare = gutCnt * invN;
  const venomShare = venomCnt * invN;

  // Calcification share: armored & tough lineages deposit up to 75% of their dead biomass into permanent reef rock!
  const calcifyShare = clip(armorShare * 0.88 + jawShare * 0.14, 0, 0.78);
  const gutWeight = 2 + Math.round((gutShare * 11 + photoShare * 2 + jawShare * 2) * 1.1);
  const reach = 96 + max(0, maxFrontX - comX) * 28 + cbrt(safeMass) * 18;

  let symmetryFamily = "Ribbon Chain";
  if (radial4Cnt >= 4) symmetryFamily = "Medusa Bell";
  else if (radial3Cnt >= 3) symmetryFamily = "Triradial Star";
  else if (armorShare >= 0.35) symmetryFamily = "Armored Reef-Builder";
  else if (bilatCnt >= 2 && photoShare >= 0.35) symmetryFamily = "Leafy Sea-Frond";
  else if (bilatCnt >= 2 && jawShare >= 0.25) symmetryFamily = "Winged Pincer";
  else if (catalystShare >= 0.35) symmetryFamily = "Anoxic Bulb";
  else if (bilatCnt >= 2) symmetryFamily = "Bilateral Swimmer";

  return {
    segments,
    activeModules,
    totalModules: plan.length,
    comX,
    comY,
    maxExtent,
    photoAreaTop,
    armorShadeArea,
    frontalDrag: max(0.35, frontalDrag),
    lateralDrag: max(0.5, lateralDrag),
    rotInertia: max(0.8, rotInertia),
    thrustLever: max(0.3, thrustLever),
    turnLever: max(0.3, turnLever),
    reach,
    jawPower,
    toughness: max(0.5, toughness),
    calcifyShare,
    catalystWeight: catalystShare,
    gutWeight,
    venomOrgan: venomShare,
    photoShare,
    jawShare,
    finShare,
    armorShare,
    catalystShare,
    gutShare,
    venomShare,
    netDensity: densitySum / safeMass,
    bedContactArea,
    symmetryFamily,
  };
}

const ROLE_COLORS: Record<ModuleRole, { fill: string; hi: string; stroke: string }> = {
  photo: { fill: "#38d989", hi: "#a8ffcf", stroke: "#156b43" },
  jaw: { fill: "#f26457", hi: "#ffb4a8", stroke: "#7a1d1d" },
  fin: { fill: "#f0ad4e", hi: "#ffe3a8", stroke: "#8a5212" },
  armor: { fill: "#9cc5cf", hi: "#e6fbff", stroke: "#315362" },
  catalyst: { fill: "#b975ff", hi: "#ebd0ff", stroke: "#4c1d85" },
  gut: { fill: "#6cc5e8", hi: "#ccf2ff", stroke: "#1c5678" },
  venom: { fill: "#f056c8", hi: "#ffbef0", stroke: "#781363" },
};

const U = 24;

/**
 * Zero-hardcoded-fish renderer: draws EVERY expressed segment of the creature's developmental tree
 * according to its true evolved role, symmetry, and geometry (medusae, stars, fronds, crawlers, pincers, bulbs!).
 */
export function drawDevOrganism(
  c: CanvasRenderingContext2D,
  geom: DevPlanGeometry,
  state: {
    cycleTick: number;
    stroking: boolean;
    time: number;
    bite: number;
    photoGlow: number;
    gutLen: number;
    eyeSize: number;
    toxinKey: number;
    anoxicGlow: number;
    tintHue?: number;
  },
) {
  const segs = geom.segments;
  if (segs.length === 0) return;

  const phase = (state.cycleTick / 8) * PI * 2 + state.time * 1.8;
  const strokeAmp = state.stroking ? 0.24 : 0.06;

  // Project segments with honest alive articulation (radial pulse, fin sweep, pincer snap!)
  const proj: Array<{
    s: ExpressedSegment;
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    zMid: number;
    rad: number;
    wid: number;
  }> = new Array(segs.length);

  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const p = s.parentSeg >= 0 ? proj[s.parentSeg] : null;
    const baseDx = (s.x1 - s.x0) * U;
    const baseDy = -(s.y1 - s.y0) * U; // canvas +y down
    const baseDz = (s.z1 - s.z0) * U;

    let x0 = (s.x0 - geom.comX) * U;
    let y0 = -(s.y0 - geom.comY) * U - s.z0 * U * 0.28;
    if (p) {
      const f = s.sym === "axial" ? 1.0 : 0.55;
      x0 = p.x0 + (p.x1 - p.x0) * f;
      y0 = p.y0 + (p.y1 - p.y0) * f;
    }

    let flex = 0;
    if (s.role === "fin") {
      flex = sin(phase - s.depth * 0.9 + s.symBranch * 1.1) * strokeAmp * 1.5;
    } else if (s.role === "jaw") {
      const sign = s.symBranch % 2 === 0 ? 1 : -1;
      flex = state.bite * 0.34 * sign + sin(state.time * 2.2 + s.id) * 0.04;
    } else if (s.sym === "radial3" || s.sym === "radial4") {
      // Jellyfish / star rhythmic bell pulse!
      flex = sin(phase + s.depth * 0.5) * strokeAmp * 0.9 * (s.symBranch % 2 === 0 ? 1 : -1);
    } else if (s.depth >= 1) {
      flex = sin(phase - s.depth * 0.8) * strokeAmp * 0.65;
    }

    const ca = cos(flex),
      sa = sin(flex);
    const dx = baseDx * ca - baseDy * sa;
    const dy = baseDx * sa + baseDy * ca - baseDz * 0.28;

    proj[i] = {
      s,
      x0,
      y0,
      x1: x0 + dx,
      y1: y0 + dy,
      zMid: (s.z0 + s.z1) * 0.5,
      rad: max(2.2, s.radius * U),
      wid: max(2.2, s.width * U),
    };
  }

  // Sort back-to-front by local Z
  const order = [...proj].sort((a, b) => a.zMid - b.zMid);

  for (const item of order) {
    const { s, x0, y0, x1, y1, rad, wid } = item;
    const dx = x1 - x0,
      dy = y1 - y0;
    const len = max(3, hypot(dx, dy));
    const ang = atan2(dy, dx);

    const pal = ROLE_COLORS[s.role];
    const fill =
      state.tintHue !== undefined
        ? `hsl(${(state.tintHue + s.depth * 14) % 360}, 78%, 58%)`
        : s.role === "venom"
          ? `hsl(${(state.toxinKey * 360) / 256}, 88%, 62%)`
          : pal.fill;

    c.save();
    c.translate(x0, y0);
    c.rotate(ang);

    if (s.role === "photo") {
      // Veined translucent photosynthetic leaf / frond
      c.fillStyle = fill;
      c.strokeStyle = pal.stroke;
      c.lineWidth = 1.1;
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(len * 0.45, -wid * 0.85, len, 0);
      c.quadraticCurveTo(len * 0.45, wid * 0.85, 0, 0);
      c.fill();
      c.stroke();
      // Midrib vein & sunlit shimmer
      c.strokeStyle = state.photoGlow > 0.2 ? "#e5ffdb" : pal.hi;
      c.lineWidth = 0.9;
      c.beginPath();
      c.moveTo(2, 0);
      c.lineTo(len * 0.88, 0);
      c.stroke();
    } else if (s.role === "jaw") {
      // Articulated curved snapping pincer / fang claw!
      c.fillStyle = fill;
      c.strokeStyle = pal.stroke;
      c.lineWidth = 1.1;
      const curve = (s.symBranch % 2 === 0 ? -1 : 1) * max(3, rad * 0.7);
      c.beginPath();
      c.moveTo(0, -rad * 0.55);
      c.quadraticCurveTo(len * 0.65, -rad * 0.7 + curve * 0.4, len * 1.05, curve * 0.35);
      c.quadraticCurveTo(len * 0.55, rad * 0.5 + curve * 0.2, 0, rad * 0.55);
      c.closePath();
      c.fill();
      c.stroke();
      // Pale mineralized cutting edge
      c.strokeStyle = "#ffdcd6";
      c.lineWidth = 0.85;
      c.beginPath();
      c.moveTo(len * 0.3, 0);
      c.lineTo(len, curve * 0.3);
      c.stroke();
    } else if (s.role === "armor") {
      // Faceted calcified limestone carapace plate!
      c.fillStyle = fill;
      c.strokeStyle = pal.stroke;
      c.lineWidth = 1.3;
      const w = max(rad, wid * 0.68);
      c.beginPath();
      c.moveTo(0, -w * 0.65);
      c.lineTo(len * 0.35, -w);
      c.lineTo(len * 0.85, -w * 0.75);
      c.lineTo(len, 0);
      c.lineTo(len * 0.85, w * 0.75);
      c.lineTo(len * 0.35, w);
      c.lineTo(0, w * 0.65);
      c.closePath();
      c.fill();
      c.stroke();
      // Specular mineral ridge
      c.strokeStyle = pal.hi;
      c.lineWidth = 1.0;
      c.beginPath();
      c.moveTo(len * 0.15, -w * 0.4);
      c.lineTo(len * 0.75, -w * 0.45);
      c.stroke();
    } else if (s.role === "catalyst") {
      // Bioluminescent anoxic chemosynthetic organ bulb!
      c.fillStyle = fill;
      c.strokeStyle = pal.stroke;
      c.lineWidth = 1.1;
      c.beginPath();
      c.ellipse(len * 0.55, 0, len * 0.56, max(rad * 0.9, wid * 0.55), 0, 0, PI * 2);
      c.fill();
      c.stroke();
      // Glowing catalytic core brightens in anoxic water
      c.fillStyle = state.anoxicGlow > 0.3 ? "#f5e3ff" : pal.hi;
      c.globalAlpha *= 0.5 + 0.5 * state.anoxicGlow;
      c.beginPath();
      c.ellipse(len * 0.6, 0, len * 0.25, rad * 0.42, 0, 0, PI * 2);
      c.fill();
    } else if (s.role === "fin") {
      // Translucent ribbed muscular paddle / whip / medusa ribbon
      c.fillStyle = fill;
      c.globalAlpha *= 0.76;
      c.beginPath();
      c.moveTo(0, -rad * 0.35);
      c.quadraticCurveTo(len * 0.55, -wid * 0.8, len, -wid * 0.22);
      c.lineTo(len * 0.9, 0);
      c.lineTo(len, wid * 0.22);
      c.quadraticCurveTo(len * 0.55, wid * 0.8, 0, rad * 0.35);
      c.closePath();
      c.fill();
      c.strokeStyle = pal.hi;
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(len * 0.85, 0);
      c.stroke();
    } else if (s.role === "venom") {
      // Tapered electric barbed stinger / cnidocyte tentacle
      c.strokeStyle = fill;
      c.lineWidth = max(1.4, rad * 0.55);
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(len, 0);
      c.stroke();
      c.fillStyle = "#fff0fc";
      c.beginPath();
      c.arc(len, 0, max(1.6, rad * 0.45), 0, PI * 2);
      c.fill();
    } else {
      // Translucent digestive / buoyancy sac ("gut")
      c.fillStyle = fill;
      c.strokeStyle = pal.stroke;
      c.lineWidth = 1.0;
      c.beginPath();
      c.ellipse(len * 0.5, 0, len * 0.58, max(rad * 0.95, wid * 0.5), 0, 0, PI * 2);
      c.fill();
      c.stroke();
      // Visible digested food globules inside gut sac
      if (state.gutLen > 0) {
        c.fillStyle = "#ffe58f";
        const dots = min(4, state.gutLen);
        for (let k = 0; k < dots; k++) {
          c.beginPath();
          c.arc(len * (0.28 + k * 0.16), (k % 2 === 0 ? -1 : 1) * rad * 0.2, max(1.4, rad * 0.24), 0, PI * 2);
          c.fill();
        }
      }
    }
    c.restore();
  }

  // Subtle organic eyespots ONLY when eyeSize >= 2, placed on anterior-most expressed tip (never a cartoon fish head!)
  if (state.eyeSize >= 2) {
    let front = proj[0];
    for (const item of proj) if (item.x1 > front.x1) front = item;
    const ex = front.x0 + (front.x1 - front.x0) * 0.72;
    const ey = front.y0 + (front.y1 - front.y0) * 0.72;
    const er = max(1.5, min(3.4, front.rad * 0.28 + state.eyeSize * 0.22));
    c.fillStyle = "#081c28";
    c.beginPath();
    c.arc(ex, ey - er * 0.55, er, 0, PI * 2);
    c.fill();
    c.fillStyle = "#e6ffff";
    c.beginPath();
    c.arc(ex + er * 0.28, ey - er * 0.72, er * 0.36, 0, PI * 2);
    c.fill();
  }
}
