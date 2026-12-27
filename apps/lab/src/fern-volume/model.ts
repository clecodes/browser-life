/**
 * Fern in a volume: the first jar's 3D rules (RefSim3, GpuSim3) with what flat Fern has and the 3D jar lacks.
 *  - hold: polymer keeps a cell in place, as `polyPinK` does on the flat page (pinDisp);
 *  - even light: every cell gets the surface light, so there is no top and no canopy;
 *  - reach: how far a cell senses (the 3D jar is fixed at 3). It sets the width of every pattern. With `stride` 2 a cell senses
 *    twice as far with the same number of reads, plus one smoothing pass: mass is first smoothed over its neighbours (1, 2, 1 along each axis), then every second cell
 *    is read. The same form is then drawn with twice as many cells across, which is what a finer grid means here;
 *  - rising food: an optional taller box, a spore at its foot and food that gets richer toward the top. Only the starting
 *    water differs, so matter stays closed.
 * The sealed 3D sources are not edited: the CPU version is a subclass and the GPU version rewrites three shaders on
 * their way to the device. Exploratory; the CPU and GPU versions are compared in experiments/fern-volume/twin.ts.
 */
import { CH, G, buildKernel3, buildWorld3, defaultConfig, generalistGenome3, type WorldConfig, type WorldState } from "@bl/schema";
import { RefSim3, growth, pinDisp } from "@bl/sim-ref";
import { GpuSim3 } from "@bl/sim-gpu";

export interface FernVolumeSettings {
  size: number;
  depth: number;
  /** Sensing distance in cells, 3 to 6. */
  reach: number;
  /** 1, or 2 to sense twice as far (see above); 2 needs sides that are multiples of 16 and a depth that is a multiple of 8. */
  stride?: number;
  /** Hold strength K (small holds firmly); 0 turns the rule off. */
  hold: number;
  /** Food per cell at the start. */
  food: number;
  diffA: number;
  mu: number;
  sigma: number;
  /** Founder ball radius and mean biomass per cell. */
  radius: number;
  biomass: number;
  /** How much moving matter blurs (the jar has 8). The blur is in cells, so a shorter reach needs less of it. */
  spread: number;
  /** How hard matter is pulled toward where it wants to be (the jar has 51). */
  pull: number;
  /** Density at which tissue pushes back (the jar has 512). */
  crowd: number;
  seed: number;
  /** Rising food: the height of the box (its y side), and the food per cell at the foot; `food` is then what it reaches at the top. */
  tall?: number;
  footFood?: number;
  /** Rising food only: keeps the food in an upright sheet this many cells thick, in the middle of the depth. Absent, it fills the depth. */
  sheet?: number;
  /** Mutation rate; absent leaves the jar's own. */
  mutRate?: number;
}

export const FERN_VOLUME_DEFAULTS: FernVolumeSettings = {
  size: 128, depth: 64, reach: 5, hold: 2, food: 16, diffA: 50, mu: 60, sigma: 20, radius: 8, biomass: 64, spread: 8, pull: 51, crowd: 512, seed: 1,
};

export const MIN_REACH = 3, MAX_REACH = 6;

type Rules = Pick<FernVolumeSettings, "reach" | "hold" | "stride">;

/** Stride 2 shares each block of 16 x 16 x 8 cells among eight workgroups, so any other size would leave cells out. */
function checkStride(stride: number, W: number, H: number, D: number): void {
  if (stride !== 1 && stride !== 2) throw new RangeError("fern-volume: stride must be 1 or 2");
  if (stride === 2 && (W % 16 || H % 16 || D % 8)) throw new RangeError("fern-volume: stride 2 needs sides that are multiples of 16 and a depth that is a multiple of 8");
}

export function fernVolumeConfig(s: FernVolumeSettings): WorldConfig {
  const H = s.tall ?? s.size, stride = s.stride ?? 1;
  checkStride(stride, s.size, H, s.depth);
  if (!Number.isInteger(s.reach) || s.reach < MIN_REACH || s.reach > MAX_REACH) throw new RangeError(`fern-volume: reach must be ${MIN_REACH} to ${MAX_REACH}`);
  if (!Number.isInteger(s.hold) || s.hold < 0 || s.hold > 65535) throw new RangeError("fern-volume: hold must be 0 to 65535");
  if (s.sheet !== undefined && s.footFood === undefined) throw new RangeError("fern-volume: a sheet needs rising food (footFood)");
  if (s.sheet !== undefined && (!Number.isInteger(s.sheet) || s.sheet < 2 || s.sheet % 2 || s.sheet > s.depth)) throw new RangeError("fern-volume: a sheet must be an even number of cells thick, and fit the depth");
  if (s.footFood !== undefined && H < 2 * barren(s)) throw new RangeError(`fern-volume: rising food with this reach needs a box at least ${2 * barren(s)} tall`);
  return defaultConfig({
    seed: s.seed, tileW: s.size, tileH: H, tileD: s.depth, lightK: 65536, kernelRadius: 3,
    defaultMu: s.mu, defaultSigma: s.sigma, lightMode: "uniform", lightBase: 40, lightAmp: 160, diffA: s.diffA,
    spread: s.spread, dtQ: s.pull, thetaMass: s.crowd,
    ...(s.mutRate === undefined ? {} : { mutRate: s.mutRate }),
  });
}

/** Food per cell at each y of a box with rising food. y = 0 is the top; barren water below the foot keeps tissue from growing round the wrapped edge into the rich end. */
export function risingFood(s: FernVolumeSettings): number[] {
  const H = s.tall ?? s.size, band = barren(s), last = H - band - 1, foot = s.footFood ?? s.food;
  return Array.from({ length: H }, (_, y) => {
    const up = H - 1 - y - band;
    return up < 0 || up > last ? 0 : Math.round(foot + ((s.food - foot) * up) / last);
  });
}
const barren = (s: FernVolumeSettings) => 6 * s.reach * (s.stride ?? 1);

export function fernVolumeWorld(s: FernVolumeSettings): WorldState {
  const cfg = fernVolumeConfig(s), H = cfg.tileH, rising = s.footFood !== undefined;
  const w = buildWorld3(cfg, {
    nutrient: rising ? 0 : s.food,
    founders: [{ x: s.size >> 1, y: rising ? H - 1 - barren(s) : H >> 1, z: s.depth >> 1, radius: s.radius, genome: generalistGenome3(s.mu, s.sigma), biomass: s.biomass, energy: 2 * s.biomass }],
  });
  if (rising) {
    const row = risingFood(s), n = s.size * H * s.depth;
    for (let i = 0; i < n; i++) {
      const z = Math.floor(i / (s.size * H)), inside = s.sheet === undefined || Math.abs(2 * z + 1 - s.depth) <= s.sheet;
      w.cells[CH.A * n + i] = inside ? row[Math.floor(i / s.size) % H]! : 0;
    }
  }
  return w;
}

interface Insides { kernel: ReturnType<typeof buildKernel3>; U: Int32Array; disp: Uint32Array; Lbuf: Uint32Array }

/** The CPU version. */
export class FernVolumeRef extends RefSim3 {
  private readonly hold: number;
  private readonly stride: number;
  constructor(state: WorldState, s: Rules) {
    super(state);
    this.hold = s.hold;
    this.stride = s.stride ?? 1;
    checkStride(this.stride, this.W, this.H, this.D);
    (this as unknown as Insides).kernel = buildKernel3(s.reach);
  }
  override affinity(): void {
    if (this.stride === 1) return super.affinity();
    const { U } = this as unknown as Insides, { taps, count, sum } = this.kernel, { n, W, H, D, cfg } = this;
    const { cells, genome } = this.state, near = new Uint32Array(n);
    const mass = (j: number) => (j < 0 ? 0 : Math.min(cells[CH.B * n + j]! + cells[CH.P * n + j]!, 16383));
    const each = (f: (i: number, x: number, y: number, z: number) => void) => { for (let z = 0; z < D; z++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) f((z * H + y) * W + x, x, y, z); };
    each((i, x, y, z) => {
      let t = 0;
      for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) t += (2 - Math.abs(a)) * (2 - Math.abs(b)) * (2 - Math.abs(c)) * mass(this.nb3(x, y, z, a, b, c));
      near[i] = t >>> 6;
    });
    each((i, x, y, z) => {
      let conv = 0;
      for (let k = 0; k < count; k++) {
        const j = this.nb3(x, y, z, 2 * taps[k * 4]!, 2 * taps[k * 4 + 1]!, 2 * taps[k * 4 + 2]!);
        if (j >= 0) conv += taps[k * 4 + 3]! * near[j]!;
      }
      const living = !cfg.neutral && (genome[G.LIN_HI * n + i]! | genome[G.LIN_LO * n + i]!) !== 0, p0 = genome[G.PARAM0 * n + i]!;
      const mu = living ? p0 & 0xffff : cfg.defaultMu, sigma = living ? p0 >>> 16 : cfg.defaultSigma;
      U[i] = growth(Math.min(Math.floor((Math.floor(conv / sum) * 1024) / cfg.massUnit), 4095), Math.min(mu, 4095), Math.max(1, Math.min(sigma, 1023)));
    });
  }
  override flow(): void {
    super.flow();
    if (this.hold === 0) return;
    const { disp } = this as unknown as Insides;
    const cells = this.state.cells;
    for (let i = 0; i < this.n; i++) {
      const p = Math.min(cells[CH.P * this.n + i]!, 16383), d = disp[i]!;
      const f = (shift: number) => pinDisp(((d >>> shift) & 0xff) - 64, this.hold, p) + 64;
      disp[i] = f(0) | (f(8) << 8) | (f(16) << 16);
    }
  }
  override lightColumn(): void {
    const { Lbuf } = this as unknown as Insides;
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) {
      const L = this.lightSurface(x, y, this.state.step);
      for (let z = 0; z < this.D; z++) Lbuf[(z * this.H + y) * this.W + x] = L;
    }
  }
}

/** Replaces exactly `times` occurrences, or throws: a changed upstream shader must never pass through half rewritten. */
function swap(code: string, from: string, to: string, times = 1): string {
  const parts = code.split(from);
  if (parts.length !== times + 1) throw new Error(`fern-volume: expected ${times} of "${from}" in the 3D shader, found ${parts.length - 1}`);
  return parts.join(to);
}

/** Rewrites the 3D jar's shader named `label`; any other shader passes through untouched. */
export function fernVolumeShader(label: string, code: string, s: Rules): string {
  if (label === "affinity3") {
    const R = s.reach, wide = s.stride === 2, sx = 8 + 2 * R, sz = 4 + 2 * R, smn = sx * sx * sz;
    const k = buildKernel3(R);
    let taps = "";
    for (let t = 0; t < k.count; t++) taps += `  conv += ${k.taps[t * 4 + 3]}u * sm[b + ${(k.taps[t * 4 + 2]! * sx + k.taps[t * 4 + 1]!) * sx + k.taps[t * 4]!}];\n`;
    let out = swap(code, "const SWX = 14u; const SWY = 14u;", `const SWX = ${sx}u; const SWY = ${sx}u;`);
    out = swap(out, "const SMN = 1960u;", `const SMN = ${smn}u;`);
    out = swap(out, "array<u32, 1960>", `array<u32, ${smn}>`);
    if (wide) {
      // One workgroup takes every second cell of a block twice as wide; neighbouring workgroups take the cells between.
      out = swap(out, "wid.x * 8u", "(wid.x >> 1u) * 16u + (wid.x & 1u)");
      out = swap(out, "wid.y * 8u", "(wid.y >> 1u) * 16u + (wid.y & 1u)");
      out = swap(out, "wid.z * 4u", "(wid.z >> 1u) * 8u + (wid.z & 1u)");
      out = swap(out, "ox + tx + TILE_W - 3u", `ox + 2u * tx + TILE_W - ${2 * R}u`);
      out = swap(out, "oy + ty + TILE_H - 3u", `oy + 2u * ty + TILE_H - ${2 * R}u`);
      out = swap(out, "i32(oz + tz) - 3;", `i32(oz + 2u * tz) - ${2 * R};`);
      out = swap(out, "let x = ox + lid.x;", "let x = ox + 2u * lid.x;");
      out = swap(out, "let y = oy + lid.y;", "let y = oy + 2u * lid.y;");
      out = swap(out, "let z = oz + lid.z;", "let z = oz + 2u * lid.z;");
    } else {
      out = swap(out, "TILE_W - 3u", `TILE_W - ${R}u`);
      out = swap(out, "TILE_H - 3u", `TILE_H - ${R}u`);
      out = swap(out, "i32(oz + tz) - 3;", `i32(oz + tz) - ${R};`);
    }
    // Water with no tissue in sensing distance needs no sum: anyMass stays 0 and conv stays 0, the same answer sooner.
    out = swap(out, "sm[k] = min(cells[CH_B + j] + cells[CH_P + j], 16383u);", `let q = ${wide ? "cells[j]" : "min(cells[CH_B + j] + cells[CH_P + j], 16383u)"};\n      sm[k] = q;\n      if (q > 0u) { atomicStore(&anyMass, 1u); }`);
    out = swap(out, "var<workgroup> sm:", "var<workgroup> anyMass: atomic<u32>;\nvar<workgroup> sm:");
    out = swap(out, "((lid.z + 3u) * SWY + (lid.y + 3u)) * SWX + lid.x + 3u", `((lid.z + ${R}u) * SWY + (lid.y + ${R}u)) * SWX + lid.x + ${R}u`);
    out = swap(out, "conv / KSUM", `conv / ${k.sum}u`);
    const lines = /(?:  conv \+= \d+u \* sm\[b \+ -?\d+\];\n)+/;
    if (out.replace(lines, "").includes("conv +=") || !lines.test(out)) throw new Error("fern-volume: the 3D sensing shader has changed");
    return out.replace(lines, () => `  if (atomicLoad(&anyMass) != 0u) {\n${taps}  }\n`);
  }
  if (label === "flow3" && s.hold > 0) {
    return swap(code, "  disp[i] = u32(dx + 64)", `  let held = ${s.hold} + i32(min(cells[CH_P + i], 16383u));\n  dx = (dx * ${s.hold}) / held;\n  dy = (dy * ${s.hold}) / held;\n  dz = (dz * ${s.hold}) / held;\n  disp[i] = u32(dx + 64)`);
  }
  if (label === "light3") {
    // Even light: nothing shades, so the tissue above is not read (binding 0 is still named, or the layout would lose it).
    let out = swap(code, "    let mm = min(cells[CH_B + above] + cells[CH_P + above], 16383u);\n", "");
    out = swap(out, "    let T = (256u * LIGHT_K) / (LIGHT_K + mm);\n", "");
    out = swap(out, "    let above = ((z - 1u) * TILE_H + y) * TILE_W + x;\n", "");
    out = swap(out, "    L = (L * T) >> 8u;\n", "");
    out = swap(out, "  var L = light_surface", "  _ = &cells;\n  let L = light_surface");
    return out;
  }
  return code;
}

export async function requestFernVolumeDevice(gpu: GPU): Promise<GPUDevice> {
  const adapter = await gpu.requestAdapter({ powerPreference: "high-performance" });
  if (!adapter) throw new Error("WebGPU: no adapter");
  const l = adapter.limits;
  return adapter.requestDevice({ requiredLimits: {
    maxStorageBufferBindingSize: l.maxStorageBufferBindingSize, maxBufferSize: l.maxBufferSize,
    maxStorageBuffersPerShaderStage: Math.min(l.maxStorageBuffersPerShaderStage, 10),
    maxComputeWorkgroupStorageSize: l.maxComputeWorkgroupStorageSize,
  } });
}

/** The GPU version: the 3D jar's runner, given the rewritten shaders. The rewrite is in place on the device until it resolves, so calls for one device wait their turn. */
export function createFernVolume(device: GPUDevice, state: WorldState, s: Rules): Promise<GpuSim3> {
  const made = (creating.get(device) ?? Promise.resolve()).then(() => createNow(device, state, s));
  creating.set(device, made.catch(() => {}));
  return made;
}
const creating = new WeakMap<GPUDevice, Promise<unknown>>();

async function createNow(device: GPUDevice, state: WorldState, s: Rules): Promise<GpuSim3> {
  checkStride(s.stride ?? 1, state.cfg.tileW, state.cfg.tileH, state.cfg.tileD!);
  const need = 16 + 4 * (8 + 2 * s.reach) ** 2 * (4 + 2 * s.reach), has = device.limits.maxComputeWorkgroupStorageSize;
  if (need > has) throw new Error(`This graphics card cannot sense ${s.reach} cells away: it allows ${has} bytes of shared memory and ${need} are needed.`);
  const make = device.createShaderModule;
  device.createShaderModule = (d) => make.call(device, { ...d, code: fernVolumeShader(d.label ?? "", d.code, s) });
  try {
    const sim = await GpuSim3.create(device, state);
    return s.stride === 2 ? await smoothFirst(device, sim) : sim;
  } finally {
    device.createShaderModule = make;
  }
}

/** Stride 2: before every step, a pass writes the smoothed mass, and the sensing pass reads that in place of the cells. */
async function smoothFirst(device: GPUDevice, sim: GpuSim3): Promise<GpuSim3> {
  const { tileW: W, tileH: H, tileD } = sim.cfg, D = tileD!, n = sim.n;
  let made: GPUBuffer | undefined;
  const destroy = sim.destroy.bind(sim);
  sim.destroy = () => { made?.destroy(); destroy(); };
  device.pushErrorScope("out-of-memory");
  device.pushErrorScope("validation");
  let scopes = 2;
  try {
    const near = (made = device.createBuffer({ size: n * 4, usage: 0x80 | 0x04, label: "near" }));
    const module = device.createShaderModule({ label: "fern-near", code: `
@group(0) @binding(0) var<storage, read> cells: array<u32>;
@group(0) @binding(1) var<storage, read_write> near: array<u32>;
@compute @workgroup_size(8, 8, 4)
fn main(@builtin(global_invocation_id) g: vec3<u32>) {
  if (g.x >= ${W}u || g.y >= ${H}u || g.z >= ${D}u) { return; }
  var t = 0u;
  for (var c = 0u; c < 3u; c++) {
    let z = g.z + c;
    if (z < 1u || z > ${D}u) { continue; }
    for (var b = 0u; b < 3u; b++) {
      let y = (g.y + b + ${H - 1}u) % ${H}u;
      for (var a = 0u; a < 3u; a++) {
        let j = ((z - 1u) * ${H}u + y) * ${W}u + (g.x + a + ${W - 1}u) % ${W}u;
        t += ((1u + (a & 1u)) * (1u + (b & 1u)) * (1u + (c & 1u))) * min(cells[${CH.B * n}u + j] + cells[${CH.P * n}u + j], 16383u);
      }
    }
  }
  near[(g.z * ${H}u + g.y) * ${W}u + g.x] = t >> 6u;
}` });
    const pipe = await device.createComputePipelineAsync({ layout: "auto", compute: { module, entryPoint: "main" } });
    const bind = (p: GPUComputePipeline, bufs: GPUBuffer[]) => device.createBindGroup({ layout: p.getBindGroupLayout(0), entries: bufs.map((buffer, binding) => ({ binding, resource: { buffer } })) });
    const inside = sim as unknown as { pipes: { affinity: GPUComputePipeline }; groups: { affinity: GPUBindGroup[] } };
    const smooth = bind(pipe, [sim.cells[0]!, near]);
    inside.groups.affinity = [0, 1].map((g) => bind(inside.pipes.affinity, [near, sim.genome[g]!, sim.U]));
    const step = sim.encodeStep.bind(sim);
    sim.encodeStep = (enc) => {
      const pass = enc.beginComputePass();
      pass.setPipeline(pipe);
      pass.setBindGroup(0, smooth);
      pass.dispatchWorkgroups(Math.ceil(W / 8), Math.ceil(H / 8), Math.ceil(D / 4));
      pass.end();
      step(enc);
    };
    while (scopes > 0) {
      scopes--;
      const wrong = await device.popErrorScope();
      if (wrong) throw new Error(`WebGPU: ${wrong.message}`);
    }
    return sim;
  } catch (e) {
    while (scopes-- > 0) await device.popErrorScope().catch(() => null);
    sim.destroy();
    throw e;
  }
}
