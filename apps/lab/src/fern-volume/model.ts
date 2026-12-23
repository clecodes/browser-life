/**
 * Fern in a volume: the first jar's 3D rules (RefSim3, GpuSim3) with what flat Fern has and the 3D jar lacks.
 *  - hold: polymer keeps a cell in place, as `polyPinK` does on the flat page (pinDisp);
 *  - even light: every cell gets the surface light, so there is no top and no canopy;
 *  - reach: how far a cell senses (the 3D jar is fixed at 3). It sets the width of every pattern.
 * The sealed 3D sources are not edited: the CPU version is a subclass and the GPU version rewrites three shaders on
 * their way to the device. Exploratory; the CPU and GPU versions are compared in experiments/fern-volume/twin.ts.
 */
import { CH, buildKernel3, buildWorld3, defaultConfig, generalistGenome3, type WorldConfig, type WorldState } from "@bl/schema";
import { RefSim3, pinDisp } from "@bl/sim-ref";
import { GpuSim3 } from "@bl/sim-gpu";

export interface FernVolumeSettings {
  size: number;
  depth: number;
  /** Sensing distance in cells, 3 to 6. */
  reach: number;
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
  /** Mutation rate; absent leaves the jar's own. */
  mutRate?: number;
}

export const FERN_VOLUME_DEFAULTS: FernVolumeSettings = {
  size: 128, depth: 64, reach: 5, hold: 2, food: 16, diffA: 50, mu: 60, sigma: 20, radius: 8, biomass: 64, spread: 8, pull: 51, crowd: 512, seed: 1,
};

export const MIN_REACH = 3, MAX_REACH = 6;

export function fernVolumeConfig(s: FernVolumeSettings): WorldConfig {
  if (!Number.isInteger(s.reach) || s.reach < MIN_REACH || s.reach > MAX_REACH) throw new RangeError(`fern-volume: reach must be ${MIN_REACH} to ${MAX_REACH}`);
  if (!Number.isInteger(s.hold) || s.hold < 0 || s.hold > 65535) throw new RangeError("fern-volume: hold must be 0 to 65535");
  return defaultConfig({
    seed: s.seed, tileW: s.size, tileH: s.size, tileD: s.depth, lightK: 65536, kernelRadius: 3,
    defaultMu: s.mu, defaultSigma: s.sigma, lightMode: "uniform", lightBase: 40, lightAmp: 160, diffA: s.diffA,
    spread: s.spread, dtQ: s.pull, thetaMass: s.crowd,
    ...(s.mutRate === undefined ? {} : { mutRate: s.mutRate }),
  });
}

export function fernVolumeWorld(s: FernVolumeSettings): WorldState {
  const c = s.size >> 1;
  return buildWorld3(fernVolumeConfig(s), {
    nutrient: s.food,
    founders: [{ x: c, y: c, z: s.depth >> 1, radius: s.radius, genome: generalistGenome3(s.mu, s.sigma), biomass: s.biomass, energy: 2 * s.biomass }],
  });
}

interface Insides { kernel: ReturnType<typeof buildKernel3>; disp: Uint32Array; Lbuf: Uint32Array }

/** The CPU version. */
export class FernVolumeRef extends RefSim3 {
  private readonly hold: number;
  constructor(state: WorldState, s: Pick<FernVolumeSettings, "reach" | "hold">) {
    super(state);
    this.hold = s.hold;
    (this as unknown as Insides).kernel = buildKernel3(s.reach);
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
export function fernVolumeShader(label: string, code: string, s: Pick<FernVolumeSettings, "reach" | "hold">): string {
  if (label === "affinity3") {
    const R = s.reach, sx = 8 + 2 * R, sz = 4 + 2 * R, smn = sx * sx * sz;
    const k = buildKernel3(R);
    let taps = "";
    for (let t = 0; t < k.count; t++) taps += `  conv += ${k.taps[t * 4 + 3]}u * sm[b + ${(k.taps[t * 4 + 2]! * sx + k.taps[t * 4 + 1]!) * sx + k.taps[t * 4]!}];\n`;
    let out = swap(code, "const SWX = 14u; const SWY = 14u;", `const SWX = ${sx}u; const SWY = ${sx}u;`);
    out = swap(out, "const SMN = 1960u;", `const SMN = ${smn}u;`);
    out = swap(out, "array<u32, 1960>", `array<u32, ${smn}>`);
    out = swap(out, "TILE_W - 3u", `TILE_W - ${R}u`);
    out = swap(out, "TILE_H - 3u", `TILE_H - ${R}u`);
    out = swap(out, "i32(oz + tz) - 3;", `i32(oz + tz) - ${R};`);
    out = swap(out, "((lid.z + 3u) * SWY + (lid.y + 3u)) * SWX + lid.x + 3u", `((lid.z + ${R}u) * SWY + (lid.y + ${R}u)) * SWX + lid.x + ${R}u`);
    out = swap(out, "conv / KSUM", `conv / ${k.sum}u`);
    const lines = /(?:  conv \+= \d+u \* sm\[b \+ -?\d+\];\n)+/;
    if (out.replace(lines, "").includes("conv +=") || !lines.test(out)) throw new Error("fern-volume: the 3D sensing shader has changed");
    return out.replace(lines, () => taps);
  }
  if (label === "flow3" && s.hold > 0) {
    return swap(code, "  disp[i] = u32(dx + 64)", `  let held = ${s.hold} + i32(min(cells[CH_P + i], 16383u));\n  dx = (dx * ${s.hold}) / held;\n  dy = (dy * ${s.hold}) / held;\n  dz = (dz * ${s.hold}) / held;\n  disp[i] = u32(dx + 64)`);
  }
  if (label === "light3") return swap(code, "    L = (L * T) >> 8u;\n", "");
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
export function createFernVolume(device: GPUDevice, state: WorldState, s: Pick<FernVolumeSettings, "reach" | "hold">): Promise<GpuSim3> {
  const made = (creating.get(device) ?? Promise.resolve()).then(() => createNow(device, state, s));
  creating.set(device, made.catch(() => {}));
  return made;
}
const creating = new WeakMap<GPUDevice, Promise<unknown>>();

async function createNow(device: GPUDevice, state: WorldState, s: Pick<FernVolumeSettings, "reach" | "hold">): Promise<GpuSim3> {
  const need = 4 * (8 + 2 * s.reach) ** 2 * (4 + 2 * s.reach), has = device.limits.maxComputeWorkgroupStorageSize;
  if (need > has) throw new Error(`This graphics card cannot sense ${s.reach} cells away: it allows ${has} bytes of shared memory and ${need} are needed.`);
  const make = device.createShaderModule;
  device.createShaderModule = (d) => make.call(device, { ...d, code: fernVolumeShader(d.label ?? "", d.code, s) });
  try {
    return await GpuSim3.create(device, state);
  } finally {
    device.createShaderModule = make;
  }
}
