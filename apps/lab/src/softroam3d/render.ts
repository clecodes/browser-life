/**
 * Zero-readback WebGPU 3D renderer for Soft Roam 3D (/softroam3d/).
 *
 * Reads ONLY the three GPU storage buffers in `Roam3dRenderSource` (`cells`, `floorFood`, `waterFood`):
 * no per-frame CPU readback and no per-frame CPU geometry construction.
 *
 * Pipeline stages (two GPU render passes implementing the three architectural stages):
 * 1. Opaque scene target (`rgba16float` + `depth32float`):
 *    - Pass 3 (Floor & soft column shadows): floor quad at y = 0 shaded by manual bilinear `floorFood`,
 *      a subtle 16-tile grid, and vertical `waterFood` column attenuation; followed by instanced soft
 *      radial cell shadows projected straight down from each live cell onto y = 0 (accumulating smoothly
 *      where cells stack in a column).
 *    - Pass 1 (Spheres & bonds): instanced sphere impostors (`cap` instances, dead slots culled in VS via
 *      `flags & 1`) with exact perspective ray-sphere intersection and `frag_depth`, coloured by cell kind
 *      and deterministic hash of `root` slot with `store` as brightness; followed by instanced camera-facing
 *      cylindrical bond ribbons from each live cell to its `mother` slot (skipped when `mother < 0`, mother
 *      dead, clipped, or crossing the x/z periodic wrap seam by more than half `spanXZ`).
 * 2. Volumetric composite to output target (`format`):
 *    - Pass 2 (Volumetric water & marine-snow haze + glass tank edges): full-screen front-to-back raymarch
 *      through the 2-tile `waterFood` storage buffer (manual trilinear interpolation), composited against
 *      the Pass 1+3 `sceneDepth` and `sceneColor`, with analytic anti-aliased glass tank edges, Fresnel
 *      glass rim, and optional top peel / south slice clipping planes.
 */

import { R3_RENDER_STRIDE, type Roam3dRenderSource } from '@bl/softroam3d-ref';
import { Disposer } from '../volume3d/approaches/disposer.ts';
import { Roam3dCamera, type Roam3dCameraMatrices } from './camera.ts';

export interface Roam3dRenderOpts {
  /** Fraction of tank height peeled from the surface down, in [0, 0.95]. Default 0. */
  peel?: number;
  /** Fraction of tank depth kept from the north wall (z = 0), in [0.05, 1]. Default 1. */
  slice?: number;
  /** Volumetric marine-snow and water haze intensity, in [0, 1.5]. Default 0.75. */
  haze?: number;
  /** Draw glass tank edges and Fresnel rim. Default true. */
  glass?: boolean;
  /** Raymarch samples per coarse voxel. Default 1.0. */
  detail?: number;
  /** Cell radius multiplier (1.0 = exact 1024-unit diameter). Default 1.0. */
  cellScale?: number;
  /** Disable per-frame raymarch jitter phase shift for deterministic captures/tests. Default false. */
  still?: boolean;
  /** Optional offscreen output texture (used by headless Deno tests when canvasContext is null). */
  target?: GPUTexture;
  /**
   * How cells are drawn. 'spheres' (default): lit sphere impostors and bond ribbons at the exact kernel positions.
   * 'glow': Soft Roam's garden look in 3D — each body's cells fuse into one soft membrane over a wide glow, drawn from
   * display positions that ease toward the kernel's (see `GLOW_EASE_TAU`), so a cell glides between steps instead of
   * jumping. The look never changes the world.
   */
  look?: Roam3dLook;
  /** Seconds since the last frame for the glow look's easing (tests); absent: measured from the clock. */
  frameDt?: number;
  /** True on the first frame after the caller stopped drawing for a while: the glow look's easing starts from one frame. */
  resumed?: boolean;
}

export type Roam3dLook = 'spheres' | 'glow';

/**
 * Glow look tuning, in cell diameters D (1 tile) unless noted; matched by eye to Soft Roam's garden look (view.ts FIELD_R,
 * THRESH, GLOW_R).
 * - FIELD_R: reach of one cell's soft field; THRESH: the membrane lies where the summed field crosses it (a lone cell's
 *   membrane is about 0.55 D across its radius, two bonded cells at 1 D fuse into one outline).
 * - HALO_R: reach of the wide soft glow.
 * - EASE_TAU: seconds for a drawn position to close 63% of the gap to the kernel's; SNAP: a gap of more than this many
 *   units (after taking the short way across the x/z wrap) is jumped, not eased. A reused slot (another cid) and a
 *   restart or source change (`snap()`, or new buffers) jump too.
 */
export const GLOW_FIELD_R = 1.2;
export const GLOW_THRESH = 0.5;
export const GLOW_HALO_R = 1.9;
export const GLOW_EASE_TAU = 0.07;
export const GLOW_SNAP_UNITS = 3072;

/** The WGSL `hashU32` (COMMON_WGSL), for tests that need to know what the shaders will draw. */
export function renderHashU32(x: number): number {
  let h = Math.imul((x ^ 0x9e3779b1) >>> 0, 0x85ebca6b) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h = (h ^ (h >>> 15)) >>> 0;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** The glow look's identity channel of a body (WGSL `bodyChannel`): two bodies in one channel fuse where they touch. */
export function glowChannel(rootSlot: number): number {
  return (renderHashU32((Math.imul(rootSlot >>> 0, 2654435761) + 911) >>> 0) >>> 13) & 7;
}

export interface Roam3dRenderer {
  render(camera: Roam3dCamera | Roam3dCameraMatrices, opts?: Roam3dRenderOpts): void;
  /** Rebind the renderer to a different `Roam3dRenderSource` (e.g. when switching CPU worker to GPU twin). */
  setSource(source: Roam3dRenderSource): void;
  /**
   * Build bind groups for `source` without mutating active draw state; returns a commit function
   * that swaps them in only after caller-side WebGPU validation succeeds.
   */
  stageSource?(source: Roam3dRenderSource): () => void;
  /** The glow look's drawn positions jump to the kernel's on the next frame (a restart that keeps the same buffers). */
  snap?(): void;
  resize(w: number, h: number): void;
  destroy(): void;
  /** Returns WGSL compilation error messages across all shader modules (empty array when all are valid). */
  checkShaders(): Promise<string[]>;
}

/**
 * Display calibration scales against the real Phase A default aquarium (`defaultRoam3dConfig()`):
 * - `waterFood` non-zero voxels: fresh snow ~90–140, sinking plumes p50 ~5–16 / p90 ~34–53, peaks ~250–357.
 * - `floorFood` non-zero tiles: p50 ~2–11, p90 ~7–29, p99 ~35–42, peaks ~46–86.
 * - Cell `store`: `minStore = 16`, divides at `2 * birthStore = 200`, `cap4 = 400`, median ~150–160.
 */
export const ROAM3D_WATER_FOOD_SCALE = 120;
export const ROAM3D_FLOOR_FOOD_SCALE = 32;
export const ROAM3D_STORE_SCALE = 200;
export const ROAM3D_MAX_RAY_STEPS = 256;

/** Effective volumetric raymarch step length, ensuring `ROAM3D_MAX_RAY_STEPS` covers `spanLen` at every detail setting. */
export function raymarchStepLength(voxLen: number, detail: number, spanLen: number): number {
  const requested = Math.max(voxLen / Math.max(detail, 0.25), 0.004);
  return Math.max(requested, Math.max(0, spanLen) / (ROAM3D_MAX_RAY_STEPS - 1));
}

const SCENE_COLOR_FORMAT: GPUTextureFormat = 'rgba16float';
const SCENE_DEPTH_FORMAT: GPUTextureFormat = 'depth32float';
const UNIFORM_BYTES = 72 * 4; // 288 bytes, strictly 16-byte aligned

// WebGPU GPUShaderStage bit values (spec constants, safe to import in Node/Vitest without WebGPU globals).
const STAGE_VERTEX = 0x1;
const STAGE_FRAGMENT = 0x2;
const STAGE_VF = STAGE_VERTEX | STAGE_FRAGMENT;
const STAGE_COMPUTE = 0x4;
const GLOW_FIELD_FORMAT: GPUTextureFormat = 'rgba16float';
const EASE_UNIFORM_BYTES = 16;
const EASE_WG = 64;

/** Declared bind-group layouts per stage; exported so unit tests can audit them against WGSL sources. */
export const ROAM3D_BINDINGS = {
  cells: [
    { binding: 0, visibility: STAGE_VF, buffer: { type: 'uniform' as const } },
    { binding: 1, visibility: STAGE_VERTEX, buffer: { type: 'read-only-storage' as const } },
  ],
  floor: [
    { binding: 0, visibility: STAGE_VF, buffer: { type: 'uniform' as const } },
    { binding: 1, visibility: STAGE_FRAGMENT, buffer: { type: 'read-only-storage' as const } },
    { binding: 2, visibility: STAGE_FRAGMENT, buffer: { type: 'read-only-storage' as const } },
  ],
  haze: [
    { binding: 0, visibility: STAGE_FRAGMENT, buffer: { type: 'uniform' as const } },
    { binding: 1, visibility: STAGE_FRAGMENT, buffer: { type: 'read-only-storage' as const } },
    { binding: 2, visibility: STAGE_FRAGMENT, texture: { sampleType: 'unfilterable-float' as const } },
    { binding: 3, visibility: STAGE_FRAGMENT, texture: { sampleType: 'depth' as const } },
  ],
  ease: [
    { binding: 0, visibility: STAGE_COMPUTE, buffer: { type: 'uniform' as const } },
    { binding: 1, visibility: STAGE_COMPUTE, buffer: { type: 'read-only-storage' as const } },
    { binding: 2, visibility: STAGE_COMPUTE, buffer: { type: 'storage' as const } },
  ],
  glowField: [
    { binding: 0, visibility: STAGE_VF, buffer: { type: 'uniform' as const } },
    { binding: 1, visibility: STAGE_VERTEX, buffer: { type: 'read-only-storage' as const } },
    { binding: 2, visibility: STAGE_VERTEX, buffer: { type: 'read-only-storage' as const } },
  ],
  glowComposite: [
    { binding: 0, visibility: STAGE_FRAGMENT, buffer: { type: 'uniform' as const } },
    { binding: 1, visibility: STAGE_FRAGMENT, texture: { sampleType: 'unfilterable-float' as const } },
    { binding: 2, visibility: STAGE_FRAGMENT, texture: { sampleType: 'unfilterable-float' as const } },
    { binding: 3, visibility: STAGE_FRAGMENT, texture: { sampleType: 'unfilterable-float' as const } },
    { binding: 4, visibility: STAGE_FRAGMENT, texture: { sampleType: 'unfilterable-float' as const } },
  ],
} as const;

const COMMON_WGSL = /* wgsl */ `
struct Uniforms {
  viewProj: mat4x4<f32>,
  invViewProj: mat4x4<f32>,
  right: vec4<f32>,  // xyz = camera right, w = viewport width px
  up: vec4<f32>,     // xyz = camera up,    w = viewport height px
  back: vec4<f32>,   // xyz = camera back,  w = world cell radius
  eye: vec4<f32>,    // xyz = camera eye,   w = frame index
  ext: vec4<f32>,    // xyz = box extent (1, height/size, 1), w = 1 / spanXZ
  vis: vec4<f32>,    // xyz = visible max (peel/slice), w = clipped flag (0 or 1)
  bg: vec4<f32>,     // rgb = backdrop tint, w = glass on (0 or 1)
  opts: vec4<f32>,   // x = haze strength, y = water food norm, z = floor food norm, w = detail
  dims0: vec4<u32>,  // x = size, y = height, z = cap, w = spanXZ
  dims1: vec4<u32>,  // x = cx,   y = cy,     z = cz,  w = spanY
};

@group(0) @binding(0) var<uniform> u: Uniforms;

const CELL_STRIDE: u32 = ${R3_RENDER_STRIDE}u;
const SUN_DIR: vec3<f32> = vec3<f32>(0.273861, 0.899830, 0.244519); // normalized (0.28, 0.92, 0.25)

fn hashU32(x_in: u32) -> u32 {
  var h: u32 = (x_in ^ 0x9e3779b1u) * 0x85ebca6bu;
  h = h ^ (h >> 16u);
  h = h * 0x7feb352du;
  h = h ^ (h >> 15u);
  h = h * 0x846ca68bu;
  h = h ^ (h >> 16u);
  return h;
}

fn hsvToRgb(h: f32, s: f32, v: f32) -> vec3<f32> {
  let k = vec3<f32>(1.0, 2.0 / 3.0, 1.0 / 3.0);
  let p = abs(fract(vec3<f32>(h) + k) * 6.0 - vec3<f32>(3.0));
  return v * mix(vec3<f32>(1.0), clamp(p - vec3<f32>(1.0), vec3<f32>(0.0), vec3<f32>(1.0)), s);
}

fn bodyBaseColor(rootSlot: u32) -> vec3<f32> {
  let h = hashU32(rootSlot + 17u);
  let hue = f32(h & 0xffffu) / 65536.0;
  let sat = 0.56 + 0.24 * (f32((h >> 16u) & 0xffu) / 255.0);
  let val = 0.78 + 0.16 * (f32((h >> 24u) & 0xffu) / 255.0);
  return hsvToRgb(hue, sat, val);
}

fn cellAlbedo(kind: u32, rootSlot: u32) -> vec3<f32> {
  let body = bodyBaseColor(rootSlot);
  if (kind == 1u) {
    // Shell: pale bone armour softly tinted by body identity
    return mix(vec3<f32>(0.90, 0.88, 0.80), body, 0.16);
  }
  if (kind == 2u) {
    // Mouth: warm rose-crimson
    return mix(vec3<f32>(0.94, 0.34, 0.28), body, 0.18);
  }
  // Plain cell (Phase A has only kinds 0 plain, 1 shell, 2 mouth)
  return body;
}
`;

export const SPHERE_WGSL = /* wgsl */ `${COMMON_WGSL}
@group(0) @binding(1) var<storage, read> cells: array<i32>;

struct VOut {
  @builtin(position) clipPos: vec4<f32>,
  @location(0) worldPos: vec3<f32>,
  @location(1) @interpolate(flat) center: vec3<f32>,
  @location(2) @interpolate(flat) col: vec3<f32>,
  @location(3) @interpolate(flat) props: vec3<f32>, // x = radius, y = shell flag, z = brightness
};

@vertex
fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VOut {
  var out: VOut;
  out.clipPos = vec4<f32>(2.0, 2.0, 2.0, 1.0);
  out.worldPos = vec3<f32>(0.0);
  out.center = vec3<f32>(0.0);
  out.col = vec3<f32>(0.0);
  out.props = vec3<f32>(0.0);

  if (ii >= u.dims0.z) {
    return out;
  }
  let base = ii * CELL_STRIDE;
  let flags = cells[base + 3u];
  if ((flags & 1i) == 0i) {
    return out;
  }

  let ix = cells[base + 0u];
  let iy = cells[base + 1u];
  let iz = cells[base + 2u];
  let center = vec3<f32>(f32(ix), f32(iy), f32(iz)) * u.ext.w;
  if (center.y > u.vis.y || center.z > u.vis.z) {
    return out;
  }

  let kind = (bitcast<u32>(flags) >> 8u) & 255u;
  let storeU = bitcast<u32>(cells[base + 4u]);
  let rootSlot = bitcast<u32>(cells[base + 6u]);
  let energy = clamp(f32(storeU) / ${ROAM3D_STORE_SCALE}.0, 0.0, 2.0);
  let bright = 0.44 + 0.72 * (1.0 - exp(-energy * 1.35));
  let shell = select(0.0, 1.0, kind == 1u);
  let rad = u.back.w;

  var quad = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(1.0, 1.0),
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, 1.0), vec2<f32>(-1.0, 1.0),
  );
  let q = quad[vi];
  // Pad the billboard in perspective so off-axis silhouettes never clip the ray-sphere intersection.
  let pad = 1.36;
  let worldPos = center + (u.right.xyz * q.x + u.up.xyz * q.y) * (rad * pad);

  out.clipPos = u.viewProj * vec4<f32>(worldPos, 1.0);
  out.worldPos = worldPos;
  out.center = center;
  out.col = cellAlbedo(kind, rootSlot);
  out.props = vec3<f32>(rad, shell, bright);
  return out;
}

struct FOut {
  @location(0) color: vec4<f32>,
  @builtin(frag_depth) depth: f32,
};

@fragment
fn fs(in: VOut) -> FOut {
  let rad = in.props.x;
  let shell = in.props.y;
  let bright = in.props.z;

  let ro = u.eye.xyz;
  let rd = normalize(in.worldPos - ro);
  let oc = ro - in.center;
  let b = dot(oc, rd);
  let c = dot(oc, oc) - rad * rad;
  let disc = b * b - c;
  if (disc < 0.0) {
    discard;
  }
  let t = -b - sqrt(disc);
  if (t <= 0.0) {
    discard;
  }

  let p = ro + rd * t;
  let n = normalize(p - in.center);
  let V = -rd;

  let clip = u.viewProj * vec4<f32>(p, 1.0);
  let depth = clip.z / clip.w;
  if (depth < 0.0 || depth > 1.0) {
    discard;
  }

  let depthFrac = clamp(p.y / max(u.ext.y, 1e-4), 0.0, 1.0);
  let waterLight = 0.42 + 0.58 * depthFrac;
  let wrap = clamp((dot(n, SUN_DIR) + 0.38) / 1.38, 0.0, 1.0);
  let hemi = mix(vec3<f32>(0.07, 0.11, 0.18), vec3<f32>(0.34, 0.44, 0.56), n.y * 0.5 + 0.5) * (0.45 + 0.55 * waterLight);
  var lit = in.col * bright * (vec3<f32>(1.10, 1.03, 0.92) * wrap * (0.35 + 0.65 * waterLight) + hemi * 0.72);

  let H = normalize(SUN_DIR + V);
  let specPow = mix(24.0, 48.0, shell);
  let spec = pow(max(dot(n, H), 0.0), specPow) * mix(0.22, 0.48, shell) * (0.4 + 0.6 * waterLight);
  lit += vec3<f32>(0.98, 0.96, 0.90) * spec;

  let rim = pow(1.0 - max(dot(n, V), 0.0), 2.5);
  let rimCol = mix(in.col * 0.9 + vec3<f32>(0.12), vec3<f32>(0.96, 0.92, 0.78), shell * 0.72);
  lit += rimCol * rim * (0.28 + 0.24 * shell);

  var out: FOut;
  out.color = vec4<f32>(lit, 1.0);
  out.depth = depth;
  return out;
}
`;

export const BOND_WGSL = /* wgsl */ `${COMMON_WGSL}
@group(0) @binding(1) var<storage, read> cells: array<i32>;

struct VOut {
  @builtin(position) clipPos: vec4<f32>,
  @location(0) worldPos: vec3<f32>,
  @location(1) uv: vec2<f32>,
  @location(2) @interpolate(flat) col: vec3<f32>,
  @location(3) @interpolate(flat) halfW: f32,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VOut {
  var out: VOut;
  out.clipPos = vec4<f32>(2.0, 2.0, 2.0, 1.0);
  out.worldPos = vec3<f32>(0.0);
  out.uv = vec2<f32>(0.0);
  out.col = vec3<f32>(0.0);
  out.halfW = 0.0;

  if (ii >= u.dims0.z) {
    return out;
  }
  let base = ii * CELL_STRIDE;
  let flags = cells[base + 3u];
  if ((flags & 1i) == 0i) {
    return out;
  }

  let mother = cells[base + 5u];
  if (mother < 0i) {
    return out;
  }
  let mSlot = u32(mother);
  if (mSlot >= u.dims0.z) {
    return out;
  }
  let mBase = mSlot * CELL_STRIDE;
  let mFlags = cells[mBase + 3u];
  if ((mFlags & 1i) == 0i) {
    return out;
  }

  let ax = cells[base + 0u];
  let ay = cells[base + 1u];
  let az = cells[base + 2u];
  let bx = cells[mBase + 0u];
  let by = cells[mBase + 1u];
  let bz = cells[mBase + 2u];

  // Skip bonds whose two endpoints lie on opposite sides of the periodic x or z wrap seam.
  let halfSpan = i32(u.dims0.w >> 1u);
  if (abs(ax - bx) > halfSpan || abs(az - bz) > halfSpan) {
    return out;
  }

  let pA = vec3<f32>(f32(ax), f32(ay), f32(az)) * u.ext.w;
  let pB = vec3<f32>(f32(bx), f32(by), f32(bz)) * u.ext.w;
  if (pA.y > u.vis.y || pA.z > u.vis.z || pB.y > u.vis.y || pB.z > u.vis.z) {
    return out;
  }

  let t = select(0.0, 1.0, vi == 1u || vi == 2u || vi == 4u);
  let s = select(-1.0, 1.0, vi == 2u || vi == 4u || vi == 5u);
  let halfW = u.back.w * 0.42;
  let p = mix(pA, pB, t);

  let rootSlot = bitcast<u32>(cells[base + 6u]);
  let bodyCol = bodyBaseColor(rootSlot);
  let storeA = f32(bitcast<u32>(cells[base + 4u]));
  let storeB = f32(bitcast<u32>(cells[mBase + 4u]));
  let glow = 0.65 + 0.45 * clamp(0.5 * (storeA + storeB) / ${ROAM3D_STORE_SCALE}.0, 0.0, 1.0);

  out.col = mix(vec3<f32>(0.95, 0.90, 0.72), bodyCol, 0.35) * glow;
  out.uv = vec2<f32>(t, s);
  out.halfW = halfW;

  let c = u.viewProj * vec4<f32>(p, 1.0);
  let ca = u.viewProj * vec4<f32>(pA, 1.0);
  let cb = u.viewProj * vec4<f32>(pB, 1.0);
  let vp = vec2<f32>(u.right.w, u.up.w);

  if (ca.w > 1e-4 && cb.w > 1e-4 && c.w > 1e-4 && vp.x > 0.0 && vp.y > 0.0) {
    let cu = u.viewProj * vec4<f32>(p + u.up.xyz * halfW, 1.0);
    if (cu.w > 1e-4) {
      let px = 0.5 * vp;
      let sd = (cb.xy / cb.w - ca.xy / ca.w) * px;
      let sl = length(sd);
      let perp = select(vec2<f32>(1.0, 0.0), vec2<f32>(-sd.y, sd.x) / max(sl, 1e-6), sl > 1e-4);
      let hpx = max(length((cu.xy / cu.w - c.xy / c.w) * px), 0.9);
      out.worldPos = p;
      out.clipPos = vec4<f32>(c.xy + (perp * s * hpx / px) * c.w, c.z, c.w);
      return out;
    }
  }

  var side = cross(pB - pA, u.eye.xyz - 0.5 * (pA + pB));
  let sl = length(side);
  side = select(u.right.xyz, side / max(sl, 1e-6), sl > 1e-5);
  let wp = p + side * s * halfW;
  out.worldPos = wp;
  out.clipPos = u.viewProj * vec4<f32>(wp, 1.0);
  return out;
}

struct FOut {
  @location(0) color: vec4<f32>,
  @builtin(frag_depth) depth: f32,
};

@fragment
fn fs(in: VOut) -> FOut {
  let radial2 = 1.0 - in.uv.y * in.uv.y;
  if (radial2 <= 0.0) {
    discard;
  }
  let radial = sqrt(radial2);
  let viewDir = normalize(u.eye.xyz - in.worldPos);
  let pSurf = in.worldPos + viewDir * (radial * in.halfW * 0.65);
  let clip = u.viewProj * vec4<f32>(pSurf, 1.0);
  let depth = clip.z / clip.w;
  if (depth < 0.0 || depth > 1.0) {
    discard;
  }
  let shade = 0.48 + 0.52 * radial;
  var out: FOut;
  out.color = vec4<f32>(in.col * shade, 1.0);
  out.depth = depth;
  return out;
}
`;

export const FLOOR_WGSL = /* wgsl */ `${COMMON_WGSL}
@group(0) @binding(1) var<storage, read> floorFood: array<u32>;
@group(0) @binding(2) var<storage, read> waterFood: array<u32>;

struct VOut {
  @builtin(position) clipPos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32) -> VOut {
  // CCW when seen from +y so back-face culling lets the camera look up from below y = 0.
  var verts = array<vec2<f32>, 6>(
    vec2<f32>(0.0, 0.0), vec2<f32>(0.0, 1.0), vec2<f32>(1.0, 1.0),
    vec2<f32>(0.0, 0.0), vec2<f32>(1.0, 1.0), vec2<f32>(1.0, 0.0),
  );
  let q = verts[vi];
  let worldXZ = vec2<f32>(q.x * u.vis.x, q.y * u.vis.z);
  var out: VOut;
  out.uv = worldXZ;
  out.clipPos = u.viewProj * vec4<f32>(worldXZ.x, 0.0, worldXZ.y, 1.0);
  return out;
}

fn sampleFloorFood(uv: vec2<f32>) -> f32 {
  let sz = u.dims0.x;
  let mask = i32(sz - 1u);
  let p = uv * f32(sz) - vec2<f32>(0.5);
  let i0 = vec2<i32>(floor(p));
  let f = fract(p);
  let x0 = u32(i0.x & mask);
  let x1 = u32((i0.x + 1i) & mask);
  let z0 = u32(i0.y & mask);
  let z1 = u32((i0.y + 1i) & mask);
  let c00 = f32(floorFood[z0 * sz + x0]);
  let c10 = f32(floorFood[z0 * sz + x1]);
  let c01 = f32(floorFood[z1 * sz + x0]);
  let c11 = f32(floorFood[z1 * sz + x1]);
  return mix(mix(c00, c10, f.x), mix(c01, c11, f.x), f.y);
}

fn waterColumnShadow(uv: vec2<f32>) -> f32 {
  let cx = u.dims1.x;
  let cy = u.dims1.y;
  let cz = u.dims1.z;
  let vx = u32(i32(floor(uv.x * f32(cx))) & i32(cx - 1u));
  let vz = u32(i32(floor(uv.y * f32(cz))) & i32(cz - 1u));
  var sum: u32 = 0u;
  let strideY = cz * cx;
  var idx = vz * cx + vx;
  for (var vy: u32 = 0u; vy < cy; vy = vy + 1u) {
    sum = sum + waterFood[idx];
    idx = idx + strideY;
  }
  let density = f32(sum) * u.opts.y * 0.06;
  return exp(-density * 0.55);
}

@fragment
fn fs(in: VOut) -> @location(0) vec4<f32> {
  // Compute derivatives in uniform control flow before any conditional logic.
  let gridCoord = in.uv * 8.0;
  let fw = max(fwidth(gridCoord), vec2<f32>(0.001));
  let g = abs(fract(gridCoord - 0.5) - 0.5) / fw;
  let line = 1.0 - min(min(g.x, g.y), 1.0);

  let foodRaw = sampleFloorFood(in.uv);
  let food = 1.0 - exp(-foodRaw * u.opts.z);

  var col = vec3<f32>(0.024, 0.040, 0.060);
  col += vec3<f32>(0.06, 0.24, 0.34) * food + vec3<f32>(0.10, 0.36, 0.32) * (food * food);
  col = mix(col, vec3<f32>(0.24, 0.38, 0.54), line * 0.13);

  // Overhead marine-snow column shadow onto the floor.
  let colShade = mix(0.58, 1.0, waterColumnShadow(in.uv));
  col *= colShade;

  // Subtle bright floor rim at tank edges.
  let edgeDist = min(in.uv, vec2<f32>(1.0) - in.uv);
  let rim = 1.0 - smoothstep(0.0, 0.007, min(edgeDist.x, edgeDist.y));
  col = mix(col, vec3<f32>(0.34, 0.54, 0.74), rim * 0.36);

  return vec4<f32>(col, 1.0);
}
`;

export const SHADOW_WGSL = /* wgsl */ `${COMMON_WGSL}
@group(0) @binding(1) var<storage, read> cells: array<i32>;

struct VOut {
  @builtin(position) clipPos: vec4<f32>,
  @location(0) uv: vec2<f32>,
  @location(1) worldXZ: vec2<f32>,
  @location(2) @interpolate(flat) alpha: f32,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VOut {
  var out: VOut;
  out.clipPos = vec4<f32>(2.0, 2.0, 2.0, 1.0);
  out.uv = vec2<f32>(0.0);
  out.worldXZ = vec2<f32>(-1.0);
  out.alpha = 0.0;

  if (ii >= u.dims0.z) {
    return out;
  }
  let base = ii * CELL_STRIDE;
  let flags = cells[base + 3u];
  if ((flags & 1i) == 0i) {
    return out;
  }

  let center = vec3<f32>(f32(cells[base + 0u]), f32(cells[base + 1u]), f32(cells[base + 2u])) * u.ext.w;
  if (center.y > u.vis.y || center.z > u.vis.z) {
    return out;
  }

  // CCW when seen from +y so shadows also back-face cull when viewing from below.
  var quad = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(-1.0, 1.0), vec2<f32>(1.0, 1.0),
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, 1.0), vec2<f32>(1.0, -1.0),
  );
  let q = quad[vi];
  let hNorm = clamp(center.y / max(u.ext.y, 1e-4), 0.0, 1.0);
  let r = u.back.w * (1.35 + 1.45 * hNorm);
  let p = vec3<f32>(center.x + q.x * r, 0.00025, center.z + q.y * r);

  out.clipPos = u.viewProj * vec4<f32>(p, 1.0);
  out.uv = q;
  out.worldXZ = p.xz;
  out.alpha = 0.28 * (1.0 - 0.55 * hNorm);
  return out;
}

@fragment
fn fs(in: VOut) -> @location(0) vec4<f32> {
  if (in.worldXZ.x < 0.0 || in.worldXZ.x > u.vis.x || in.worldXZ.y < 0.0 || in.worldXZ.y > u.vis.z) {
    discard;
  }
  let r2 = dot(in.uv, in.uv);
  if (r2 > 1.0) {
    discard;
  }
  let soft = 1.0 - r2;
  return vec4<f32>(0.004, 0.008, 0.016, soft * soft * in.alpha);
}
`;

export const HAZE_WGSL = /* wgsl */ `${COMMON_WGSL}
@group(0) @binding(1) var<storage, read> waterFood: array<u32>;
@group(0) @binding(2) var sceneCol: texture_2d<f32>;
@group(0) @binding(3) var sceneDep: texture_depth_2d;

@vertex
fn vs(@builtin(vertex_index) vi: u32) -> @builtin(position) vec4<f32> {
  var p = array<vec2<f32>, 3>(vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0));
  return vec4<f32>(p[vi], 0.0, 1.0);
}

const WATER_COL: vec3<f32> = vec3<f32>(0.045, 0.165, 0.255);
const FOOD_COL: vec3<f32> = vec3<f32>(0.24, 0.72, 0.86);

fn ign(p: vec2<f32>) -> f32 {
  return fract(52.9829189 * fract(dot(p, vec2<f32>(0.06711056, 0.00583715))));
}

fn worldFromNdc(x: f32, y: f32, z: f32) -> vec3<f32> {
  let h = u.invViewProj * vec4<f32>(x, y, z, 1.0);
  return h.xyz / h.w;
}

fn boxSpan(ro: vec3<f32>, rd: vec3<f32>, hi: vec3<f32>) -> vec2<f32> {
  let d = select(rd, vec3<f32>(1e-6), abs(rd) < vec3<f32>(1e-6));
  let t0 = (vec3<f32>(0.0) - ro) / d;
  let t1 = (hi - ro) / d;
  return vec2<f32>(
    max(max(min(t0.x, t1.x), min(t0.y, t1.y)), min(t0.z, t1.z)),
    min(min(max(t0.x, t1.x), max(t0.y, t1.y)), max(t0.z, t1.z)),
  );
}

fn loadWater(vx: u32, vy: u32, vz: u32) -> f32 {
  let idx = (vy * u.dims1.z + vz) * u.dims1.x + vx;
  return f32(waterFood[idx]);
}

// Manual trilinear read of the 2-tile coarse waterFood storage buffer (periodic X/Z, clamped Y).
fn sampleWaterFood(p: vec3<f32>) -> f32 {
  let cx = u.dims1.x;
  let cy = u.dims1.y;
  let cz = u.dims1.z;
  let maskX = i32(cx - 1u);
  let maskZ = i32(cz - 1u);
  let maxY = i32(cy - 1u);

  let uvw = p / max(u.ext.xyz, vec3<f32>(1e-4));
  let g = uvw * vec3<f32>(f32(cx), f32(cy), f32(cz)) - vec3<f32>(0.5);
  let i0 = vec3<i32>(floor(g));
  let f = fract(g);

  let x0 = u32(i0.x & maskX);
  let x1 = u32((i0.x + 1i) & maskX);
  let y0 = u32(clamp(i0.y, 0i, maxY));
  let y1 = u32(clamp(i0.y + 1i, 0i, maxY));
  let z0 = u32(i0.z & maskZ);
  let z1 = u32((i0.z + 1i) & maskZ);

  let c000 = loadWater(x0, y0, z0);
  let c100 = loadWater(x1, y0, z0);
  let c010 = loadWater(x0, y1, z0);
  let c110 = loadWater(x1, y1, z0);
  let c001 = loadWater(x0, y0, z1);
  let c101 = loadWater(x1, y0, z1);
  let c011 = loadWater(x0, y1, z1);
  let c111 = loadWater(x1, y1, z1);

  let c00 = mix(c000, c100, f.x);
  let c10 = mix(c010, c110, f.x);
  let c01 = mix(c001, c101, f.x);
  let c11 = mix(c011, c111, f.x);
  let c0 = mix(c00, c10, f.y);
  let c1 = mix(c01, c11, f.y);
  return mix(c0, c1, f.z);
}

fn boxEdgeFactor(p: vec3<f32>, hi: vec3<f32>, width: f32) -> f32 {
  let d = max(min(p, hi - p), vec3<f32>(0.0));
  let m0 = min(d.x, min(d.y, d.z));
  let m2 = max(d.x, max(d.y, d.z));
  let second = (d.x + d.y + d.z) - m0 - m2;
  return 1.0 - smoothstep(0.0, width, second);
}

fn glassRim(p: vec3<f32>, rd: vec3<f32>, hi: vec3<f32>, tDist: f32) -> vec3<f32> {
  let halfExt = max(0.5 * hi, vec3<f32>(1e-4));
  let q = (p - halfExt) / halfExt;
  let aq = abs(q);
  var n = vec3<f32>(0.0, 0.0, sign(q.z));
  if (aq.x >= aq.y && aq.x >= aq.z) {
    n = vec3<f32>(sign(q.x), 0.0, 0.0);
  } else if (aq.y >= aq.z) {
    n = vec3<f32>(0.0, sign(q.y), 0.0);
  }
  let fres = pow(1.0 - clamp(abs(dot(n, rd)), 0.0, 1.0), 3.0);
  let spec = pow(max(dot(reflect(rd, n), SUN_DIR), 0.0), 42.0);
  let edgeW = max(0.0022, tDist * 0.0024);
  let edge = boxEdgeFactor(p, hi, edgeW);
  let topSheen = select(0.0, 0.045, n.y > 0.5);
  return vec3<f32>(0.44, 0.70, 0.90) * (fres * 0.22 + edge * 0.42 + topSheen) + vec3<f32>(1.0, 0.94, 0.80) * spec * 0.30;
}

fn toneFinish(c: vec3<f32>) -> vec4<f32> {
  let mapped = vec3<f32>(1.0) - exp(-max(c, vec3<f32>(0.0)) * 1.25);
  return vec4<f32>(pow(clamp(mapped, vec3<f32>(0.0), vec3<f32>(1.0)), vec3<f32>(1.0 / 2.2)), 1.0);
}

@fragment
fn fs(@builtin(position) fp: vec4<f32>) -> @location(0) vec4<f32> {
  let texSize = vec2<f32>(textureDimensions(sceneCol));
  let px = vec2<i32>(fp.xy);
  let ndc = vec2<f32>(fp.x / texSize.x * 2.0 - 1.0, 1.0 - fp.y / texSize.y * 2.0);
  let ro = u.eye.xyz;
  let rd = normalize(worldFromNdc(ndc.x, ndc.y, 1.0) - worldFromNdc(ndc.x, ndc.y, 0.0));

  let gradT = clamp(1.0 - fp.y / texSize.y, 0.0, 1.0);
  let bgCol = pow(u.bg.rgb, vec3<f32>(2.2)) * (0.72 + 0.55 * gradT);

  let d = textureLoad(sceneDep, px, 0);
  let hit = d < 1.0;
  var tHit = 1e9;
  if (hit) {
    tHit = dot(worldFromNdc(ndc.x, ndc.y, d) - ro, rd);
  }
  let behind = select(bgCol, textureLoad(sceneCol, px, 0).rgb, hit);

  let full = boxSpan(ro, rd, u.ext.xyz);
  let s0 = boxSpan(ro, rd, u.vis.xyz);
  let span = vec2<f32>(max(s0.x, 0.0), min(s0.y, tHit));
  let glass = u.bg.w > 0.5;
  let clipped = u.vis.w > 0.5;

  if (span.y <= span.x) {
    var out = behind;
    if (glass && full.y > max(full.x, 0.0)) {
      if (full.x > 0.0 && full.x < tHit) {
        out += glassRim(ro + rd * full.x, rd, u.ext.xyz, full.x) * 0.75;
      }
      if (full.y < tHit) {
        out += glassRim(ro + rd * full.y, rd, u.ext.xyz, full.y) * 0.45;
      }
    }
    return toneFinish(out);
  }

  let voxLen = min(u.ext.x / f32(u.dims1.x), min(u.ext.y / f32(u.dims1.y), u.ext.z / f32(u.dims1.z)));
  let detail = max(u.opts.w, 0.25);
  let spanLen = span.y - span.x;
  let h = max(max(voxLen / detail, 0.004), spanLen / f32(${ROAM3D_MAX_RAY_STEPS - 1}u));
  let hazeStrength = max(u.opts.x, 0.0);
  let waterAbs = 0.04 + 0.26 * hazeStrength;
  let foodSig = 3.2 * hazeStrength;

  var col = vec3<f32>(0.0);
  var T = 1.0;
  let jitter = ign(fp.xy + vec2<f32>(fract(u.eye.w * 0.6180339) * 64.0));
  var t = span.x + jitter * h;
  var first = true;

  for (var it: i32 = 0; it < ${ROAM3D_MAX_RAY_STEPS}; it = it + 1) {
    if (t >= span.y || T < 0.025) {
      break;
    }
    let seg = min(h, span.y - t);
    let p = ro + rd * t;
    let rawFood = sampleWaterFood(p);
    let food = 1.0 - exp(-rawFood * u.opts.y);
    let yFrac = clamp(p.y / max(u.ext.y, 1e-4), 0.0, 1.0);
    let lit = 0.22 + 0.78 * yFrac * yFrac;

    let sig = waterAbs + foodSig * food;
    let scat = WATER_COL * waterAbs * (0.14 + 1.55 * lit) + FOOD_COL * foodSig * food * (0.45 + 0.85 * lit);
    let tr = exp(-sig * seg * 1.15);
    col += T * scat * (1.0 - tr) / max(sig, 1e-4);
    T *= tr;

    t += seg;
    if (first) {
      t = span.x + seg;
    }
    first = false;
  }

  var out = col + T * behind;

  if (glass) {
    if (full.x > 0.0 && full.x < tHit) {
      out += glassRim(ro + rd * full.x, rd, u.ext.xyz, full.x);
    }
    if (full.y > 0.0 && full.y < tHit) {
      out += T * glassRim(ro + rd * full.y, rd, u.ext.xyz, full.y) * 0.52;
    }
    if (clipped && s0.x > 0.0 && s0.x < tHit) {
      let cutEdge = boxEdgeFactor(ro + rd * s0.x, u.vis.xyz, max(0.0024, s0.x * 0.0026));
      out += vec3<f32>(0.92, 0.74, 0.38) * cutEdge * 0.55;
    }
  }

  return toneFinish(out);
}
`;

/**
 * Glow look, step 1 (compute): ease each slot's drawn position toward the kernel's. Positions are kept in sixteenths of a
 * unit (i32, under 2^22 on the default tank) with the cell's serial in w, so a reused slot or a jump past SNAP snaps
 * instead of gliding across the tank; a cell crossing the x/z wrap glides the short way across the seam. Restarts snap by
 * the uniform flag. Draws only: nothing here reaches the simulation.
 */
export const EASE_WGSL = /* wgsl */ `
struct Ease {
  k: f32,     // share of the gap closed this frame (1 = exact)
  snap: u32,  // 1: jump every slot to the kernel's position
  cap: u32,
  span: u32,  // spanXZ in units
};

@group(0) @binding(0) var<uniform> e: Ease;
@group(0) @binding(1) var<storage, read> cells: array<i32>;
@group(0) @binding(2) var<storage, read_write> disp: array<vec4<i32>>;

const CELL_STRIDE: u32 = ${R3_RENDER_STRIDE}u;
const SNAP16: i32 = ${GLOW_SNAP_UNITS * 16}i;

@compute @workgroup_size(${EASE_WG})
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= e.cap) {
    return;
  }
  let base = i * CELL_STRIDE;
  if ((cells[base + 3u] & 1i) == 0i) {
    disp[i] = vec4<i32>(0i);
    return;
  }
  let cur = vec3<i32>(cells[base + 0u], cells[base + 1u], cells[base + 2u]) * 16i;
  let cid = cells[base + 7u];
  let d = disp[i];
  let span16 = i32(e.span) * 16i;
  let half16 = span16 / 2i;
  var dl = cur - d.xyz;
  if (dl.x > half16) { dl.x -= span16; } else if (dl.x < -half16) { dl.x += span16; }
  if (dl.z > half16) { dl.z -= span16; } else if (dl.z < -half16) { dl.z += span16; }
  let far = abs(dl.x) > SNAP16 || abs(dl.y) > SNAP16 || abs(dl.z) > SNAP16;
  if (e.snap != 0u || d.w != cid || far) {
    disp[i] = vec4<i32>(cur, cid);
    return;
  }
  var p = d.xyz + vec3<i32>(round(vec3<f32>(dl) * e.k));
  p.x = ((p.x % span16) + span16) % span16;
  p.z = ((p.z % span16) + span16) % span16;
  disp[i] = vec4<i32>(p, cid);
}
`;

/**
 * Glow look, step 2: every live cell adds into four HDR targets (additively, with no depth test): a compact field
 * (location 0, rgb = colour x weight, a = weight) whose threshold is the membrane, a wide halo (location 1), and its
 * body's one-hot identity channel (locations 2 and 3). The composite draws the result over floor, haze and glass. Billboards are sized in world units, so far bodies are smaller; a depth cue dims the far side.
 */
export const GLOW_FIELD_WGSL = /* wgsl */ `${COMMON_WGSL}
@group(0) @binding(1) var<storage, read> cells: array<i32>;
@group(0) @binding(2) var<storage, read> disp: array<vec4<i32>>;

const FIELD_R: f32 = ${GLOW_FIELD_R.toFixed(4)};
const HALO_R: f32 = ${GLOW_HALO_R.toFixed(4)};

struct VOut {
  @builtin(position) clipPos: vec4<f32>,
  @location(0) q: vec2<f32>, // offset from the centre in cell diameters
  @location(1) @interpolate(flat) col: vec3<f32>,
  @location(2) @interpolate(flat) chan: u32, // the body's identity channel, 0..7, hashed from its root
};

/** A body's identity channel: one of 8, so two different bodies share one with chance 1/8. */
fn bodyChannel(rootSlot: u32) -> u32 {
  return (hashU32(rootSlot * 2654435761u + 911u) >> 13u) & 7u;
}

@vertex
fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VOut {
  var out: VOut;
  out.clipPos = vec4<f32>(2.0, 2.0, 2.0, 1.0);
  out.q = vec2<f32>(0.0);
  out.col = vec3<f32>(0.0);
  out.chan = 0u;
  if (ii >= u.dims0.z) {
    return out;
  }
  let base = ii * CELL_STRIDE;
  let flags = cells[base + 3u];
  if ((flags & 1i) == 0i) {
    return out;
  }
  let dp = disp[ii];
  var center = vec3<f32>(f32(cells[base + 0u]), f32(cells[base + 1u]), f32(cells[base + 2u])) * u.ext.w;
  if (dp.w == cells[base + 7u]) {
    center = vec3<f32>(dp.xyz) * (u.ext.w / 16.0);
  }
  if (center.y > u.vis.y || center.z > u.vis.z) {
    return out;
  }

  let kind = (bitcast<u32>(flags) >> 8u) & 255u;
  let storeU = bitcast<u32>(cells[base + 4u]);
  let rootSlot = bitcast<u32>(cells[base + 6u]);
  let energy = clamp(f32(storeU) / ${ROAM3D_STORE_SCALE}.0, 0.0, 2.0);
  let bright = 0.50 + 0.62 * (1.0 - exp(-energy * 1.35));

  // Depth cue: the near side of the tank at full strength, the far side at about 60%.
  let mid = 0.5 * u.ext.xyz;
  let dc = length(u.eye.xyz - mid);
  let reach = 0.5 * length(u.ext.xyz);
  let far = smoothstep(dc - reach, dc + reach, length(u.eye.xyz - center));
  let fade = mix(1.0, 0.58, far);

  let diam = 2.0 * u.back.w;
  var quad = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(1.0, 1.0),
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, 1.0), vec2<f32>(-1.0, 1.0),
  );
  let q = quad[vi];
  let worldPos = center + (u.right.xyz * q.x + u.up.xyz * q.y) * (HALO_R * diam);
  out.clipPos = u.viewProj * vec4<f32>(worldPos, 1.0);
  out.q = q * HALO_R;
  out.col = cellAlbedo(kind, rootSlot) * bright * fade;
  out.chan = bodyChannel(rootSlot);
  return out;
}

struct FOut {
  @location(0) field: vec4<f32>,
  @location(1) halo: vec4<f32>,
  @location(2) identLo: vec4<f32>,
  @location(3) identHi: vec4<f32>,
};

@fragment
fn fs(in: VOut) -> FOut {
  let r = length(in.q);
  let a = r / FIELD_R;
  let kf = select(0.0, pow(max(1.0 - a * a, 0.0), 3.0), a < 1.0);
  let h = r / HALO_R;
  let g = select(0.0, pow(max(1.0 - h * h, 0.0), 2.0), h < 1.0);
  if (kf <= 0.0 && g <= 0.0) {
    discard;
  }
  var out: FOut;
  out.field = vec4<f32>(in.col * kf, kf);
  out.halo = vec4<f32>(in.col * g, g);
  // The field again, one-hot in the body's channel (channels 0-3 in identLo, 4-7 in identHi).
  let c = in.chan & 3u;
  let oneHot = vec4<f32>(select(0.0, 1.0, c == 0u), select(0.0, 1.0, c == 1u), select(0.0, 1.0, c == 2u), select(0.0, 1.0, c == 3u)) * kf;
  out.identLo = select(vec4<f32>(0.0), oneHot, in.chan < 4u);
  out.identHi = select(oneHot, vec4<f32>(0.0), in.chan < 4u);
  return out;
}
`;

/**
 * Glow look, step 3: a full-screen pass over the finished (haze-composited) frame. Where the summed field crosses the
 * threshold a pale membrane is drawn, the inside is a translucent tint of the body's colour that brightens toward each
 * cell's centre, and the halo is added on top. Output is premultiplied (blend one, one-minus-src-alpha).
 */
export const GLOW_COMPOSITE_WGSL = /* wgsl */ `${COMMON_WGSL}
@group(0) @binding(1) var fieldTex: texture_2d<f32>;
@group(0) @binding(2) var haloTex: texture_2d<f32>;
@group(0) @binding(3) var identLoTex: texture_2d<f32>;
@group(0) @binding(4) var identHiTex: texture_2d<f32>;

const THRESH: f32 = ${GLOW_THRESH.toFixed(4)};

@vertex
fn vs(@builtin(vertex_index) vi: u32) -> @builtin(position) vec4<f32> {
  var p = array<vec2<f32>, 3>(vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0));
  return vec4<f32>(p[vi], 0.0, 1.0);
}

@fragment
fn fs(@builtin(position) fp: vec4<f32>) -> @location(0) vec4<f32> {
  let px = vec2<i32>(fp.xy);
  let fv = textureLoad(fieldTex, px, 0);
  let hv = textureLoad(haloTex, px, 0);
  // The membrane is drawn on the strongest body's field less the next strongest, as Soft Roam's 2D garden does, so
  // touching bodies keep separate outlines. Bodies are told apart by 8 hashed channels: two bodies that share one
  // (chance 1/8) still fuse where they touch.
  var m1 = 0.0;
  var m2 = 0.0;
  let lo = textureLoad(identLoTex, px, 0);
  let hi = textureLoad(identHiTex, px, 0);
  let ch = array<f32, 8>(lo.x, lo.y, lo.z, lo.w, hi.x, hi.y, hi.z, hi.w);
  for (var k: i32 = 0; k < 8; k = k + 1) {
    let v = ch[k];
    if (v > m1) {
      m2 = m1;
      m1 = v;
    } else if (v > m2) {
      m2 = v;
    }
  }
  let fa = m1 - m2;
  // Held to a quarter so a steep edge beside empty water never pulls THRESH - aa below zero (grey fringes on nothing).
  let aa = clamp(fwidth(fa), 0.015, 0.25);
  let base = select(vec3<f32>(0.0), fv.rgb / max(fv.a, 1e-5), fv.a > 1e-5);
  let halo = select(vec3<f32>(0.0), hv.rgb / max(hv.a, 1e-5), hv.a > 1e-5) * (1.0 - exp(-hv.a * 0.9));

  let inside = smoothstep(THRESH - aa, THRESH + aa, fa);
  // The membrane: a thin bright band just inside the threshold.
  let band = 1.0 - smoothstep(0.0, 1.6 * aa + 0.09, abs(fa - (THRESH + 0.07)));
  let core = smoothstep(THRESH, THRESH + 1.1, fa);

  // Garden palette: body colours softened toward a pale glow, as Soft Roam's 2D garden draws them.
  let lum = dot(base, vec3<f32>(0.299, 0.587, 0.114));
  let soft = mix(base, vec3<f32>(lum), 0.30) * 0.85 + vec3<f32>(0.10, 0.11, 0.12);
  let interior = soft * (0.16 + 0.46 * core);
  let membrane = mix(soft, vec3<f32>(0.97, 0.96, 0.90), 0.38) * 1.15;
  let alpha = clamp(inside * 0.58 + band * 0.45, 0.0, 1.0);
  let rgb = interior * inside * 0.70 + membrane * band * 0.85 + halo * 0.42;
  return vec4<f32>(rgb, alpha);
}
`;

export const ROAM3D_SHADERS = {
  sphere: SPHERE_WGSL,
  bond: BOND_WGSL,
  floor: FLOOR_WGSL,
  shadow: SHADOW_WGSL,
  haze: HAZE_WGSL,
  ease: EASE_WGSL,
  glowField: GLOW_FIELD_WGSL,
  glowComposite: GLOW_COMPOSITE_WGSL,
} as const;

export function createRoam3dRenderer(
  device: GPUDevice,
  canvasContext: GPUCanvasContext | null,
  format: GPUTextureFormat,
  source: Roam3dRenderSource,
): Roam3dRenderer {
  const owned = new Disposer();
  const sized = new Disposer();
  /** The glow targets, apart from `sized` so they are made only when the glow look draws. */
  const glowSized = new Disposer();
  let glowW = 0;
  let glowH = 0;

  if (canvasContext) {
    canvasContext.configure({ device, format, alphaMode: 'opaque' });
  }

  const cellLayout = device.createBindGroupLayout({
    label: 'softroam3d-cell-bgl',
    entries: [...ROAM3D_BINDINGS.cells],
  });
  const floorLayout = device.createBindGroupLayout({
    label: 'softroam3d-floor-bgl',
    entries: [...ROAM3D_BINDINGS.floor],
  });
  const hazeLayout = device.createBindGroupLayout({
    label: 'softroam3d-haze-bgl',
    entries: [...ROAM3D_BINDINGS.haze],
  });
  const easeLayout = device.createBindGroupLayout({
    label: 'softroam3d-ease-bgl',
    entries: [...ROAM3D_BINDINGS.ease],
  });
  const glowFieldLayout = device.createBindGroupLayout({
    label: 'softroam3d-glow-field-bgl',
    entries: [...ROAM3D_BINDINGS.glowField],
  });
  const glowCompLayout = device.createBindGroupLayout({
    label: 'softroam3d-glow-composite-bgl',
    entries: [...ROAM3D_BINDINGS.glowComposite],
  });

  const mSphere = device.createShaderModule({ label: 'softroam3d-sphere', code: SPHERE_WGSL });
  const mBond = device.createShaderModule({ label: 'softroam3d-bond', code: BOND_WGSL });
  const mFloor = device.createShaderModule({ label: 'softroam3d-floor', code: FLOOR_WGSL });
  const mShadow = device.createShaderModule({ label: 'softroam3d-shadow', code: SHADOW_WGSL });
  const mHaze = device.createShaderModule({ label: 'softroam3d-haze', code: HAZE_WGSL });
  const mEase = device.createShaderModule({ label: 'softroam3d-ease', code: EASE_WGSL });
  const mGlowField = device.createShaderModule({ label: 'softroam3d-glow-field', code: GLOW_FIELD_WGSL });
  const mGlowComp = device.createShaderModule({ label: 'softroam3d-glow-composite', code: GLOW_COMPOSITE_WGSL });
  const modules: readonly [string, GPUShaderModule][] = [
    ['sphere', mSphere],
    ['bond', mBond],
    ['floor', mFloor],
    ['shadow', mShadow],
    ['haze', mHaze],
    ['ease', mEase],
    ['glowField', mGlowField],
    ['glowComposite', mGlowComp],
  ];

  const cellPipeLayout = device.createPipelineLayout({ bindGroupLayouts: [cellLayout] });
  const floorPipeLayout = device.createPipelineLayout({ bindGroupLayouts: [floorLayout] });
  const hazePipeLayout = device.createPipelineLayout({ bindGroupLayouts: [hazeLayout] });
  const easePipeLayout = device.createPipelineLayout({ bindGroupLayouts: [easeLayout] });
  const glowFieldPipeLayout = device.createPipelineLayout({ bindGroupLayouts: [glowFieldLayout] });
  const glowCompPipeLayout = device.createPipelineLayout({ bindGroupLayouts: [glowCompLayout] });

  const pFloor = device.createRenderPipeline({
    label: 'softroam3d-floor',
    layout: floorPipeLayout,
    vertex: { module: mFloor, entryPoint: 'vs' },
    fragment: { module: mFloor, entryPoint: 'fs', targets: [{ format: SCENE_COLOR_FORMAT }] },
    primitive: { topology: 'triangle-list', frontFace: 'ccw', cullMode: 'back' },
    depthStencil: { format: SCENE_DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'less' },
  });

  const pShadow = device.createRenderPipeline({
    label: 'softroam3d-shadow',
    layout: cellPipeLayout,
    vertex: { module: mShadow, entryPoint: 'vs' },
    fragment: {
      module: mShadow,
      entryPoint: 'fs',
      targets: [{
        format: SCENE_COLOR_FORMAT,
        blend: {
          color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
          alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
        },
      }],
    },
    primitive: { topology: 'triangle-list', frontFace: 'ccw', cullMode: 'back' },
    depthStencil: { format: SCENE_DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'less-equal' },
  });

  const pSphere = device.createRenderPipeline({
    label: 'softroam3d-sphere',
    layout: cellPipeLayout,
    vertex: { module: mSphere, entryPoint: 'vs' },
    fragment: { module: mSphere, entryPoint: 'fs', targets: [{ format: SCENE_COLOR_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: SCENE_DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'less' },
  });

  const pBond = device.createRenderPipeline({
    label: 'softroam3d-bond',
    layout: cellPipeLayout,
    vertex: { module: mBond, entryPoint: 'vs' },
    fragment: { module: mBond, entryPoint: 'fs', targets: [{ format: SCENE_COLOR_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: SCENE_DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'less' },
  });

  const pHaze = device.createRenderPipeline({
    label: 'softroam3d-haze',
    layout: hazePipeLayout,
    vertex: { module: mHaze, entryPoint: 'vs' },
    fragment: { module: mHaze, entryPoint: 'fs', targets: [{ format }] },
    primitive: { topology: 'triangle-list' },
  });

  const pEase = device.createComputePipeline({
    label: 'softroam3d-ease',
    layout: easePipeLayout,
    compute: { module: mEase, entryPoint: 'main' },
  });

  const additive: GPUBlendState = {
    color: { srcFactor: 'one', dstFactor: 'one' },
    alpha: { srcFactor: 'one', dstFactor: 'one' },
  };
  const pGlowField = device.createRenderPipeline({
    label: 'softroam3d-glow-field',
    layout: glowFieldPipeLayout,
    vertex: { module: mGlowField, entryPoint: 'vs' },
    fragment: {
      module: mGlowField,
      entryPoint: 'fs',
      targets: [
        { format: GLOW_FIELD_FORMAT, blend: additive },
        { format: GLOW_FIELD_FORMAT, blend: additive },
        { format: GLOW_FIELD_FORMAT, blend: additive },
        { format: GLOW_FIELD_FORMAT, blend: additive },
      ],
    },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    // Flat sprites at a cell's centre depth would be cut by straight lines where they dip below the floor, so they are
    // not depth tested (cells never go below y = 0), so the pass has no depth attachment.
  });

  const pGlowComp = device.createRenderPipeline({
    label: 'softroam3d-glow-composite',
    layout: glowCompPipeLayout,
    vertex: { module: mGlowComp, entryPoint: 'vs' },
    fragment: {
      module: mGlowComp,
      entryPoint: 'fs',
      targets: [{
        format,
        blend: {
          color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
          alpha: { srcFactor: 'zero', dstFactor: 'one' },
        },
      }],
    },
    primitive: { topology: 'triangle-list' },
  });

  const ubo = owned.add(device.createBuffer({
    label: 'softroam3d-uniforms',
    size: UNIFORM_BYTES,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  }));
  const easeUbo = owned.add(device.createBuffer({
    label: 'softroam3d-ease-uniforms',
    size: EASE_UNIFORM_BYTES,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  }));
  const easeBuf = new ArrayBuffer(EASE_UNIFORM_BYTES);
  const easeF32 = new Float32Array(easeBuf);
  const easeU32 = new Uint32Array(easeBuf);
  const makeDisp = (cap: number): GPUBuffer => device.createBuffer({
    label: 'softroam3d-glow-positions',
    size: Math.max(16, cap * 16),
    usage: GPUBufferUsage.STORAGE,
  });

  let currentSource = source;
  let cellGroup!: GPUBindGroup;
  let floorGroup!: GPUBindGroup;
  let colView: GPUTextureView | null = null;
  let depView: GPUTextureView | null = null;
  let hazeGroup: GPUBindGroup | null = null;
  let dispBuf!: GPUBuffer;
  let dispCap = -1;
  /** Position buffers made for a staged source and not yet committed: freed on a failed build and on destroy. */
  const pendingDisp = new Set<GPUBuffer>();
  let easeGroup!: GPUBindGroup;
  let glowFieldGroup!: GPUBindGroup;
  let fieldView: GPUTextureView | null = null;
  let haloView: GPUTextureView | null = null;
  let identView: GPUTextureView | null = null;
  let identHiView: GPUTextureView | null = null;
  let glowCompGroup: GPUBindGroup | null = null;
  /** Jump the drawn glow positions to the kernel's on the next glow frame (new source, look switched on). */
  let snapNext = true;
  let lastLook: Roam3dLook = 'spheres';
  let lastFrameMs = -1;
  let targetW = 0;
  let targetH = 0;
  let frameNo = 0;
  let destroyed = false;

  const uboBuf = new ArrayBuffer(UNIFORM_BYTES);
  const uboF32 = new Float32Array(uboBuf);
  const uboU32 = new Uint32Array(uboBuf);

  function buildSourceBindGroups(src: Roam3dRenderSource): {
    cellGroup: GPUBindGroup;
    floorGroup: GPUBindGroup;
    hazeGroup: GPUBindGroup | null;
    colView: GPUTextureView | null;
    depView: GPUTextureView | null;
    disp: GPUBuffer;
    dispCap: number;
    easeGroup: GPUBindGroup;
    glowFieldGroup: GPUBindGroup;
  } {
    // A source of another capacity gets its own position buffer (swapped in, and the old one freed, on commit).
    const cap = src.dims.cap;
    const fresh = !(dispCap === cap && dispBuf);
    const disp = fresh ? makeDisp(cap) : dispBuf;
    if (fresh) pendingDisp.add(disp);
    try {
      return buildGroups(src, disp, cap);
    } catch (err) {
      if (fresh) { pendingDisp.delete(disp); disp.destroy(); }
      throw err;
    }
  }

  function buildGroups(src: Roam3dRenderSource, disp: GPUBuffer, cap: number): ReturnType<typeof buildSourceBindGroups> {
    const nextEaseGroup = device.createBindGroup({
      label: 'softroam3d-ease-bg',
      layout: easeLayout,
      entries: [
        { binding: 0, resource: { buffer: easeUbo } },
        { binding: 1, resource: { buffer: src.cells } },
        { binding: 2, resource: { buffer: disp } },
      ],
    });
    const nextGlowFieldGroup = device.createBindGroup({
      label: 'softroam3d-glow-field-bg',
      layout: glowFieldLayout,
      entries: [
        { binding: 0, resource: { buffer: ubo } },
        { binding: 1, resource: { buffer: src.cells } },
        { binding: 2, resource: { buffer: disp } },
      ],
    });
    const nextCellGroup = device.createBindGroup({
      label: 'softroam3d-cell-bg',
      layout: cellLayout,
      entries: [
        { binding: 0, resource: { buffer: ubo } },
        { binding: 1, resource: { buffer: src.cells } },
      ],
    });
    const nextFloorGroup = device.createBindGroup({
      label: 'softroam3d-floor-bg',
      layout: floorLayout,
      entries: [
        { binding: 0, resource: { buffer: ubo } },
        { binding: 1, resource: { buffer: src.floorFood } },
        { binding: 2, resource: { buffer: src.waterFood } },
      ],
    });
    const nextHazeGroup = colView && depView
      ? device.createBindGroup({
        label: 'softroam3d-haze-bg',
        layout: hazeLayout,
        entries: [
          { binding: 0, resource: { buffer: ubo } },
          { binding: 1, resource: { buffer: src.waterFood } },
          { binding: 2, resource: colView },
          { binding: 3, resource: depView },
        ],
      })
      : null;
    return {
      cellGroup: nextCellGroup,
      floorGroup: nextFloorGroup,
      hazeGroup: nextHazeGroup,
      colView,
      depView,
      disp,
      dispCap: cap,
      easeGroup: nextEaseGroup,
      glowFieldGroup: nextGlowFieldGroup,
    };
  }

  /** Make a staged source's glow resources the active ones; the drawn positions snap on the next glow frame. */
  function commitGlow(staged: { disp: GPUBuffer; dispCap: number; easeGroup: GPUBindGroup; glowFieldGroup: GPUBindGroup }): void {
    if (dispBuf && staged.disp !== dispBuf) dispBuf.destroy();
    pendingDisp.delete(staged.disp);
    dispBuf = staged.disp;
    dispCap = staged.dispCap;
    easeGroup = staged.easeGroup;
    glowFieldGroup = staged.glowFieldGroup;
    snapNext = true;
  }

  {
    const initial = buildSourceBindGroups(currentSource);
    cellGroup = initial.cellGroup;
    floorGroup = initial.floorGroup;
    hazeGroup = initial.hazeGroup;
    commitGlow(initial);
  }

  function ensureTargets(w: number, h: number): void {
    const rw = Math.max(1, Math.floor(w));
    const rh = Math.max(1, Math.floor(h));
    if (colView && rw === targetW && rh === targetH) return;
    sized.disposeAll();
    glowSized.disposeAll();
    fieldView = null; haloView = null; identView = null; identHiView = null; glowCompGroup = null;
    glowW = 0; glowH = 0;
    targetW = rw;
    targetH = rh;
    const usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING;
    colView = sized.add(device.createTexture({
      label: 'softroam3d-scene-color',
      size: [rw, rh],
      format: SCENE_COLOR_FORMAT,
      usage,
    })).createView();
    depView = sized.add(device.createTexture({
      label: 'softroam3d-scene-depth',
      size: [rw, rh],
      format: SCENE_DEPTH_FORMAT,
      usage,
    })).createView();
    hazeGroup = device.createBindGroup({
      label: 'softroam3d-haze-bg',
      layout: hazeLayout,
      entries: [
        { binding: 0, resource: { buffer: ubo } },
        { binding: 1, resource: { buffer: currentSource.waterFood } },
        { binding: 2, resource: colView },
        { binding: 3, resource: depView },
      ],
    });
  }

  /** The glow look's four targets, made at the current size on first glow use (spheres-only drawing never pays for them). */
  function ensureGlowTargets(): void {
    if (glowCompGroup && glowW === targetW && glowH === targetH) return;
    glowSized.disposeAll();
    const rw = targetW, rh = targetH;
    glowW = rw;
    glowH = rh;
    const usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING;
    fieldView = glowSized.add(device.createTexture({
      label: 'softroam3d-glow-field',
      size: [rw, rh],
      format: GLOW_FIELD_FORMAT,
      usage,
    })).createView();
    haloView = glowSized.add(device.createTexture({
      label: 'softroam3d-glow-halo',
      size: [rw, rh],
      format: GLOW_FIELD_FORMAT,
      usage,
    })).createView();
    identView = glowSized.add(device.createTexture({
      label: 'softroam3d-glow-ident',
      size: [rw, rh],
      format: GLOW_FIELD_FORMAT,
      usage,
    })).createView();
    identHiView = glowSized.add(device.createTexture({
      label: 'softroam3d-glow-ident-hi',
      size: [rw, rh],
      format: GLOW_FIELD_FORMAT,
      usage,
    })).createView();
    glowCompGroup = device.createBindGroup({
      label: 'softroam3d-glow-composite-bg',
      layout: glowCompLayout,
      entries: [
        { binding: 0, resource: { buffer: ubo } },
        { binding: 1, resource: fieldView },
        { binding: 2, resource: haloView },
        { binding: 3, resource: identView },
        { binding: 4, resource: identHiView },
      ],
    });
  }

  return {
    stageSource(nextSource: Roam3dRenderSource): () => void {
      if (destroyed) return () => {};
      const staged = buildSourceBindGroups(nextSource);
      return () => {
        if (destroyed) return;
        currentSource = nextSource;
        cellGroup = staged.cellGroup;
        floorGroup = staged.floorGroup;
        commitGlow(staged);
        if (colView && depView) {
          hazeGroup = staged.colView === colView && staged.depView === depView
            ? staged.hazeGroup
            : device.createBindGroup({
              label: 'softroam3d-haze-bg',
              layout: hazeLayout,
              entries: [
                { binding: 0, resource: { buffer: ubo } },
                { binding: 1, resource: { buffer: nextSource.waterFood } },
                { binding: 2, resource: colView },
                { binding: 3, resource: depView },
              ],
            });
        } else {
          hazeGroup = null;
        }
      };
    },

    snap(): void {
      snapNext = true;
    },

    setSource(nextSource: Roam3dRenderSource): void {
      if (destroyed) return;
      const staged = buildSourceBindGroups(nextSource);
      currentSource = nextSource;
      cellGroup = staged.cellGroup;
      floorGroup = staged.floorGroup;
      hazeGroup = staged.hazeGroup;
      commitGlow(staged);
    },

    resize(w: number, h: number): void {
      if (destroyed) return;
      ensureTargets(w, h);
    },

    render(camera: Roam3dCamera | Roam3dCameraMatrices, opts: Roam3dRenderOpts = {}): void {
      if (destroyed) return;
      const outTex = opts.target ?? canvasContext?.getCurrentTexture();
      if (!outTex) {
        throw new Error('softroam3d: render requires either a configured GPUCanvasContext or opts.target');
      }
      const w = outTex.width;
      const h = outTex.height;
      ensureTargets(w, h);
      if (!colView || !depView || !hazeGroup) return;

      const d = currentSource.dims;
      const cam = camera instanceof Roam3dCamera ? camera.matrices(w / h) : camera;

      const extX = 1.0;
      const extY = d.height / d.size;
      const extZ = 1.0;

      const peel = Math.max(0, Math.min(0.95, opts.peel ?? 0));
      const slice = Math.max(0.05, Math.min(1, opts.slice ?? 1));
      const visY = extY * (1 - peel);
      const visZ = extZ * slice;
      const clipped = peel > 1e-4 || slice < 1 - 1e-4 ? 1 : 0;

      const cellScale = Math.max(0.25, Math.min(2.5, opts.cellScale ?? 1.0));
      const cellRad = (0.5 / d.size) * cellScale;
      const haze = opts.haze ?? 0.75;
      const glass = opts.glass ?? true;
      const detail = opts.detail ?? 1.0;
      const jitterFrame = opts.still ? 0 : frameNo++;
      const look: Roam3dLook = opts.look ?? 'spheres';
      if (look === 'glow' && d.cap > 0 && colView) ensureGlowTargets();
      const glow = look === 'glow' && d.cap > 0 && !!fieldView && !!haloView && !!identView && !!identHiView && !!glowCompGroup;
      if (look !== lastLook) {
        snapNext = true;
        lastLook = look;
      }

      uboF32.set(cam.viewProj, 0);
      uboF32.set(cam.invViewProj, 16);
      uboF32[32] = cam.right[0]; uboF32[33] = cam.right[1]; uboF32[34] = cam.right[2]; uboF32[35] = w;
      uboF32[36] = cam.up[0];    uboF32[37] = cam.up[1];    uboF32[38] = cam.up[2];    uboF32[39] = h;
      uboF32[40] = cam.back[0];  uboF32[41] = cam.back[1];  uboF32[42] = cam.back[2];  uboF32[43] = cellRad;
      uboF32[44] = cam.eye[0];   uboF32[45] = cam.eye[1];   uboF32[46] = cam.eye[2];   uboF32[47] = jitterFrame;
      uboF32[48] = extX;         uboF32[49] = extY;         uboF32[50] = extZ;         uboF32[51] = 1 / d.spanXZ;
      uboF32[52] = extX;         uboF32[53] = visY;         uboF32[54] = visZ;         uboF32[55] = clipped;
      // Deep marine dark-jar backdrop (matches --field look).
      uboF32[56] = 0.032;        uboF32[57] = 0.058;        uboF32[58] = 0.095;        uboF32[59] = glass ? 1 : 0;
      uboF32[60] = haze;         uboF32[61] = 1 / ROAM3D_WATER_FOOD_SCALE; uboF32[62] = 1 / ROAM3D_FLOOR_FOOD_SCALE; uboF32[63] = detail;

      uboU32[64] = d.size;       uboU32[65] = d.height;     uboU32[66] = d.cap;        uboU32[67] = d.spanXZ;
      uboU32[68] = d.cx;         uboU32[69] = d.cy;         uboU32[70] = d.cz;         uboU32[71] = d.spanY;

      device.queue.writeBuffer(ubo, 0, uboBuf);

      const enc = device.createCommandEncoder({ label: 'softroam3d-frame' });

      if (glow) {
        // Ease the drawn positions toward the kernel's: frame-rate independent, exact when `still`.
        const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        // The first frame after the caller stopped drawing (`resumed`: paused, then One step) glides from one frame's worth;
        // every other frame uses the measured gap as it is, so easing follows GLOW_EASE_TAU at any frame rate.
        const gap = lastFrameMs < 0 ? 0 : Math.max(0, (nowMs - lastFrameMs) / 1000);
        const dt = opts.frameDt !== undefined ? Math.max(0, opts.frameDt) : opts.resumed ? 1 / 60 : gap;
        lastFrameMs = nowMs;
        easeF32[0] = opts.still ? 1 : 1 - Math.exp(-dt / GLOW_EASE_TAU);
        easeU32[1] = snapNext || opts.still ? 1 : 0;
        easeU32[2] = d.cap;
        easeU32[3] = d.spanXZ;
        snapNext = false;
        device.queue.writeBuffer(easeUbo, 0, easeBuf);
        const cp = enc.beginComputePass({ label: 'softroam3d-ease' });
        cp.setPipeline(pEase);
        cp.setBindGroup(0, easeGroup);
        cp.dispatchWorkgroups(Math.ceil(d.cap / EASE_WG));
        cp.end();
      } else {
        lastFrameMs = -1;
      }

      // Stage 1 (Pass 3 floor+shadows + Pass 1 spheres+bonds) into offscreen HDR colour + depth.
      const opaquePass = enc.beginRenderPass({
        label: 'softroam3d-opaque',
        colorAttachments: [{
          view: colView,
          loadOp: 'clear',
          storeOp: 'store',
          clearValue: { r: 0, g: 0, b: 0, a: 0 },
        }],
        depthStencilAttachment: {
          view: depView,
          depthClearValue: 1.0,
          depthLoadOp: 'clear',
          depthStoreOp: 'store',
        },
      });

      // Pass 3: floor plane shaded by floorFood + overhead water column shadow, plus projected cell column shadows.
      opaquePass.setPipeline(pFloor);
      opaquePass.setBindGroup(0, floorGroup);
      opaquePass.draw(6);

      if (d.cap > 0) {
        opaquePass.setPipeline(pShadow);
        opaquePass.setBindGroup(0, cellGroup);
        opaquePass.draw(6, d.cap);

        if (!glow) {
          // Pass 1: instanced sphere impostors and mother-daughter bond ribbons.
          opaquePass.setPipeline(pSphere);
          opaquePass.setBindGroup(0, cellGroup);
          opaquePass.draw(6, d.cap);

          opaquePass.setPipeline(pBond);
          opaquePass.setBindGroup(0, cellGroup);
          opaquePass.draw(6, d.cap);
        }
      }
      opaquePass.end();

      if (glow) {
        // Glow field, halo and body identity (sprites are not depth tested; see pGlowField).
        const fieldPass = enc.beginRenderPass({
          label: 'softroam3d-glow-field',
          colorAttachments: [
            { view: fieldView!, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } },
            { view: haloView!, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } },
            { view: identView!, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } },
            { view: identHiView!, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } },
          ],
        });
        fieldPass.setPipeline(pGlowField);
        fieldPass.setBindGroup(0, glowFieldGroup);
        fieldPass.draw(6, d.cap);
        fieldPass.end();
      }

      // Pass 2: front-to-back volumetric waterFood raymarch + glass tank edges composited over sceneDepth.
      const hazePass = enc.beginRenderPass({
        label: 'softroam3d-haze',
        colorAttachments: [{
          view: outTex.createView(),
          loadOp: 'clear',
          storeOp: 'store',
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
        }],
      });
      hazePass.setPipeline(pHaze);
      hazePass.setBindGroup(0, hazeGroup);
      hazePass.draw(3);
      hazePass.end();

      if (glow) {
        // Membranes and halo over the finished water.
        const compPass = enc.beginRenderPass({
          label: 'softroam3d-glow-composite',
          colorAttachments: [{ view: outTex.createView(), loadOp: 'load', storeOp: 'store' }],
        });
        compPass.setPipeline(pGlowComp);
        compPass.setBindGroup(0, glowCompGroup!);
        compPass.draw(3);
        compPass.end();
      }

      device.queue.submit([enc.finish()]);
    },

    async checkShaders(): Promise<string[]> {
      const errors: string[] = [];
      for (const [name, mod] of modules) {
        const info = await mod.getCompilationInfo();
        for (const msg of info.messages) {
          if (msg.type === 'error') {
            errors.push(`${name}:${msg.lineNum}:${msg.linePos}: ${msg.message}`);
          }
        }
      }
      return errors;
    },

    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      colView = null;
      depView = null;
      hazeGroup = null;
      fieldView = null;
      haloView = null;
      identView = null;
      identHiView = null;
      glowCompGroup = null;
      if (dispBuf) dispBuf.destroy();
      for (const b of pendingDisp) b.destroy();
      pendingDisp.clear();
      targetW = 0;
      targetH = 0;
      if (canvasContext) {
        try { canvasContext.unconfigure(); } catch { /* context already lost */ }
      }
      sized.disposeAll();
      glowSized.disposeAll();
      owned.disposeAll();
    },
  };
}
