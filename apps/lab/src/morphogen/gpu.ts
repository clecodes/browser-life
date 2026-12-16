/**
 * GENESIS IV · MORPHOGEN — 7-Buffer WebGPU Compute & Volumetric Render Engine.
 *
 * Manages the 9-pass ping-pong D2Q9 LBM + 6×6 GRN WebGPU compute pipeline,
 * 3-pass volumetric + continuous-SDF rendering, async snapshot readback for
 * exact Δ0 conservation telemetry, lineage archive capture, and race-free GRN splicing.
 */

import {
  CELL_WORLD_SCALE,
  type ClusterSummary,
  computeMorphogenMetrics,
  createInitialMorphogenState,
  decodeMorphogenGenome,
  encodeMorphogenGenome,
  type EraGenomeArchive,
  GENOME_WORDS,
  GSIZE,
  GW,
  inspectClusterAtCell,
  LBM_Q,
  MAX_BONDS,
  MAX_CELLS,
  MORPHOGEN_PRESETS,
  type MorphogenEpochKind,
  type MorphogenHistoryPoint,
  type MorphogenLens,
  type MorphogenMetrics,
  type MorphogenPreset,
  type MorphogenStateBuffers,
  PHYS_CHEMO,
  PHYS_LYTIC,
  PHYS_MUSCLE,
  PHYS_NEURAL,
  PHYS_PHOTO,
  PHYS_SHELL,
  WORLD_H,
  WORLD_W,
} from "./model";
import {
  CELL_ATOMICS_LEN,
  CELL_STRIDE_BYTES,
  CELL_STRIDE_WORDS,
  GM_CUR,
  GRID_MATTER_LEN,
  MORPHOGEN_COMPUTE_WGSL,
  MORPHOGEN_RENDER_WGSL,
  OFF_CLAIM,
  OFF_COUNTERS,
} from "./shaders";

export type MorphogenSpliceKind =
  | "jet_bell"
  | "gastrula"
  | "coral_tree"
  | "pred_cpg"
  | "vent_chemo"
  | "gene_dup";

export interface MorphogenCamera {
  x: number;
  y: number;
  zoom: number;
}

export interface MorphogenGpuEngine {
  readonly backend: "webgpu";
  readonly preset: MorphogenPreset;
  readonly seed: number;
  stepBatch(ticks: number): void;
  render(
    cam: MorphogenCamera,
    lens: MorphogenLens,
    selectedLin: number,
    toolOverlay?: { x: number; y: number; radius: number } | null,
  ): void;
  syncSnapshot(): Promise<MorphogenMetrics>;
  getMetrics(): MorphogenMetrics;
  getHistory(): MorphogenHistoryPoint[];
  getMirrorState(): MorphogenStateBuffers;
  inspectAt(wx: number, wy: number): ClusterSummary | null;
  findLineageCenter(lineageId: number): { x: number; y: number; cellIdx: number } | null;
  captureArchive(maxCount?: number): EraGenomeArchive;
  spliceCluster(cellIndices: number[], expectedLineageId: number, kind: MorphogenSpliceKind): Promise<number>;
  setMutationScale(scale: number): void;
  setLightOverride(scale: number): void;
  triggerEpoch(kind: MorphogenEpochKind, duration?: number): void;
  getEpoch(): { kind: MorphogenEpochKind; remaining: number };
  applyTool(
    kind: "jet" | "vortex" | "upwell" | "anoxic" | "oxy" | "scalpel",
    wx: number,
    wy: number,
    fx?: number,
    fy?: number,
    radius?: number,
  ): void;
  reset(seed: number, preset: MorphogenPreset): void;
  destroy(): void;
}

const LENS_INDEX: Record<MorphogenLens, number> = {
  natural: 0,
  vorticity: 1,
  turing: 2,
  redox: 3,
  neural: 4,
  clades: 5,
};

const TOOL_INDEX: Record<"none" | "jet" | "vortex" | "upwell" | "anoxic" | "oxy" | "scalpel", number> = {
  none: 0,
  jet: 1,
  vortex: 2,
  upwell: 3,
  anoxic: 4,
  oxy: 5,
  scalpel: 6,
};

export function applyGrnSpliceToGenome(
  words: Uint32Array,
  off: number,
  kind: MorphogenSpliceKind,
  salt: number,
): Uint32Array {
  const g = decodeMorphogenGenome(words, off);
  const origKin = g.kinKey;
  const origShadow = g.shadowBits;

  if (kind === "jet_bell") {
    g.cleaveAngleDeg = 60;
    g.adhesionProb = 0.95;
    g.maxBonds = 4;
    g.symmetryMirror = true;
    g.crossLinkGene = true;
    g.muscleAmp = 1.0;
    g.muscleFreq = 0.22;
    g.synWeight = -0.85;
    g.cpgGain = 0.95;
    g.grnB[PHYS_MUSCLE] = 2.0;
    g.grnB[PHYS_NEURAL] = 1.1;
    g.grnW[PHYS_MUSCLE * 6 + 4] = 2.0;
  } else if (kind === "gastrula") {
    g.cleaveAngleDeg = 48;
    g.adhesionProb = 0.95;
    g.maxBonds = 4;
    g.symmetryMirror = true;
    g.crossLinkGene = true;
    g.secA = 0.9;
    g.secB = 0.5;
    g.grnB[PHYS_LYTIC] = 1.8;
    g.grnB[PHYS_SHELL] = 0.9;
    g.grnW[PHYS_LYTIC * 6 + 2] = 2.2; // high morphA inside cup -> lytic stomach!
    g.grnW[PHYS_SHELL * 6 + 2] = -1.2; // outer wall -> armored shell!
  } else if (kind === "coral_tree") {
    g.cleaveAngleDeg = 60;
    g.adhesionProb = 0.95;
    g.maxBonds = 5;
    g.symmetryMirror = true;
    g.holdfastGene = true;
    g.crossLinkGene = true;
    g.secA = 0.85;
    g.secB = 0.8;
    g.grnB[PHYS_SHELL] = 1.6;
    g.grnB[PHYS_PHOTO] = 1.4;
    g.grnW[PHYS_SHELL * 6 + 2] = 2.2;
    g.grnW[PHYS_PHOTO * 6 + 0] = 2.1;
  } else if (kind === "pred_cpg") {
    g.cleaveAngleDeg = 24;
    g.adhesionProb = 0.92;
    g.maxBonds = 4;
    g.muscleAmp = 0.95;
    g.muscleFreq = 0.23;
    g.sensorTarget = 5;
    g.synWeight = 0.9;
    g.cpgGain = 0.95;
    g.grnB[PHYS_LYTIC] = 2.0;
    g.grnB[PHYS_MUSCLE] = 1.2;
    g.grnB[PHYS_NEURAL] = 1.0;
    g.grnW[PHYS_NEURAL * 6 + 3] = -2.0;
  } else if (kind === "vent_chemo") {
    g.holdfastGene = true;
    g.holobiontGene = true;
    g.sensorTarget = 4;
    g.buoyancyBias = 0.035;
    g.grnB[PHYS_CHEMO] = 2.2;
    g.grnB[PHYS_SHELL] = 0.8;
    g.grnW[PHYS_CHEMO * 6 + 1] = -2.4;
  } else if (kind === "gene_dup") {
    // True Ohno whole-row GRN duplication + divergence perturbation!
    const srcRow = Math.abs(salt) % 6;
    const dstRow = (srcRow + 2) % 6;
    for (let col = 0; col < 6; col++) {
      g.grnW[dstRow * 6 + col] = Math.max(-2.45, Math.min(2.45, g.grnW[srcRow * 6 + col] * 0.9 + ((col & 1) ? 0.45 : -0.35)));
    }
    g.grnR[dstRow] = Math.min(1.75, g.grnR[dstRow] + 0.45);
    g.holobiontGene = true;
    g.crossLinkGene = true;
  }

  g.kinKey = origKin;
  g.shadowBits = origShadow;
  return encodeMorphogenGenome(g, salt);
}

function packStateToGpuArrays(
  mirror: MorphogenStateBuffers,
  cellsF32: Float32Array,
  cellsU32: Uint32Array,
  bondsF32: Float32Array,
  bondsI32: Int32Array,
  atomicsI32: Int32Array,
  gridMatterU32: Uint32Array,
  gridEnvF32: Float32Array,
  lbmFF32: Float32Array,
  lbmMacroF32: Float32Array,
) {
  cellsU32.fill(0);
  atomicsI32.fill(0);
  gridMatterU32.fill(0);

  for (let i = 0; i < MAX_CELLS; i++) {
    const base = i * CELL_STRIDE_WORDS;
    cellsF32[base + 0] = mirror.posVel[i * 4 + 0];
    cellsF32[base + 1] = mirror.posVel[i * 4 + 1];
    cellsF32[base + 2] = mirror.posVel[i * 4 + 2];
    cellsF32[base + 3] = mirror.posVel[i * 4 + 3];

    cellsF32[base + 4] = mirror.state[i * 4 + 0];
    cellsF32[base + 5] = mirror.state[i * 4 + 1];
    cellsF32[base + 6] = mirror.state[i * 4 + 2];
    cellsF32[base + 7] = mirror.state[i * 4 + 3];

    cellsU32[base + 8] = mirror.meta[i * 4 + 0];
    cellsU32[base + 9] = mirror.meta[i * 4 + 1];
    cellsU32[base + 10] = mirror.meta[i * 4 + 2];
    cellsU32[base + 11] = mirror.meta[i * 4 + 3];

    cellsF32[base + 12] = mirror.physA[i * 4 + 0];
    cellsF32[base + 13] = mirror.physA[i * 4 + 1];
    cellsF32[base + 14] = mirror.physA[i * 4 + 2];
    cellsF32[base + 15] = mirror.physA[i * 4 + 3];

    cellsF32[base + 16] = mirror.physB[i * 4 + 0];
    cellsF32[base + 17] = mirror.physB[i * 4 + 1];
    cellsF32[base + 18] = mirror.physB[i * 4 + 2];
    cellsF32[base + 19] = mirror.physB[i * 4 + 3];

    // forceAcc (20..23) stays 0
    for (let w = 0; w < GENOME_WORDS; w++) {
      cellsU32[base + 24 + w] = mirror.genome[i * GENOME_WORDS + w];
    }

    atomicsI32[OFF_CLAIM + i] = (mirror.meta[i * 4 + 0] & 1) !== 0 ? 1 : 0;
  }

  for (let i = 0; i < MAX_CELLS * MAX_BONDS; i++) {
    bondsI32[i * 4 + 0] = mirror.bondPartner[i];
    bondsF32[i * 4 + 1] = mirror.bondRestLen[i];
    bondsF32[i * 4 + 2] = mirror.bondRestAng[i];
    bondsF32[i * 4 + 3] = mirror.bondPhaseOff[i];
  }

  gridMatterU32.set(mirror.gridMatter, GM_CUR);
  gridEnvF32.set(mirror.gridEnv, 0);
  gridEnvF32.set(mirror.gridEnv, GSIZE * 4);
  lbmFF32.set(mirror.lbmF, 0);
  lbmFF32.set(mirror.lbmF, GSIZE * LBM_Q);
  lbmMacroF32.set(mirror.lbmMacro, 0);
  lbmMacroF32.set(mirror.lbmMacro, GSIZE * 4);
}

export async function createMorphogenGpuEngine(
  canvas: HTMLCanvasElement,
  initialSeed: number,
  initialPreset: MorphogenPreset,
): Promise<MorphogenGpuEngine | null> {
  if (typeof navigator === "undefined" || !navigator.gpu) return null;
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
  if (!adapter) return null;
  const device = await adapter.requestDevice();

  // Validate WGSL shader compilation BEFORE acquiring canvas WebGPU context so Canvas 2D fallback remains clean!
  const computeMod = device.createShaderModule({ code: MORPHOGEN_COMPUTE_WGSL, label: "morphogen-compute" });
  const renderMod = device.createShaderModule({ code: MORPHOGEN_RENDER_WGSL, label: "morphogen-render" });
  const [compInfo, rendInfo] = await Promise.all([
    computeMod.getCompilationInfo(),
    renderMod.getCompilationInfo(),
  ]);
  const compErrs = compInfo.messages.filter((m) => m.type === "error");
  const rendErrs = rendInfo.messages.filter((m) => m.type === "error");
  if (compErrs.length > 0 || rendErrs.length > 0) {
    console.error("[morphogen] WGSL compilation error:", compErrs, rendErrs);
    device.destroy();
    return null;
  }

  const ctx = canvas.getContext("webgpu");
  if (!ctx) {
    device.destroy();
    return null;
  }

  const gpuCtx = ctx;
  const format = navigator.gpu.getPreferredCanvasFormat();
  gpuCtx.configure({ device, format, alphaMode: "premultiplied" });

  // Allocate the 7 universal storage buffers + 2 uniforms
  const cellsByteLen = MAX_CELLS * CELL_STRIDE_BYTES;
  const bondsByteLen = MAX_CELLS * MAX_BONDS * 16;
  const atomicsByteLen = CELL_ATOMICS_LEN * 4;
  const gridMatterByteLen = GRID_MATTER_LEN * 4;
  const gridEnvByteLen = GSIZE * 2 * 16;
  const lbmFByteLen = GSIZE * LBM_Q * 2 * 4;
  const lbmMacroByteLen = GSIZE * 2 * 16; // 2x for race-free vorticity staging!
  const lbmMacroReadByteLen = GSIZE * 16;

  const cellsBuf = device.createBuffer({
    size: cellsByteLen,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
  });
  const bondsBuf = device.createBuffer({
    size: bondsByteLen,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
  });
  const cellAtomicsBuf = device.createBuffer({
    size: atomicsByteLen,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
  });
  const gridMatterBuf = device.createBuffer({
    size: gridMatterByteLen,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
  });
  const gridEnvBuf = device.createBuffer({
    size: gridEnvByteLen,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
  });
  const lbmFBuf = device.createBuffer({
    size: lbmFByteLen,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });
  const lbmMacroBuf = device.createBuffer({
    size: lbmMacroByteLen,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
  });

  const simParamsBuf = device.createBuffer({
    size: 64,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const renderUniformBuf = device.createBuffer({
    size: 48,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });

  // Staging readback buffers
  const readCellsBuf = device.createBuffer({ size: cellsByteLen, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const readBondsBuf = device.createBuffer({ size: bondsByteLen, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const readGridMatterBuf = device.createBuffer({ size: GSIZE * 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const readGridEnvBuf = device.createBuffer({ size: GSIZE * 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const readLbmMacroBuf = device.createBuffer({ size: lbmMacroReadByteLen, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const readCountersBuf = device.createBuffer({ size: 64, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });

  // Explicit compute bind group layout (1 uniform + 7 storage = 8 bindings, 7 storage <= 8 limit!)
  const computeBgl = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: "uniform" } },
      { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
      { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
      { binding: 3, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
      { binding: 4, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
      { binding: 5, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
      { binding: 6, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
      { binding: 7, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
    ],
  });
  const computeLayout = device.createPipelineLayout({ bindGroupLayouts: [computeBgl] });
  const mkCompute = (entryPoint: string) =>
    device.createComputePipeline({ layout: computeLayout, compute: { module: computeMod, entryPoint } });

  const pClearGrid = mkCompute("pass_clear_grid");
  const pHashCells = mkCompute("pass_hash_cells");
  const pLbmStep = mkCompute("pass_lbm_step");
  const pLbmVort = mkCompute("pass_lbm_vorticity");
  const pLightCols = mkCompute("pass_light_columns");
  const pGridTrans = mkCompute("pass_grid_transport");
  const pGridCommit = mkCompute("pass_grid_commit");
  const pCellForces = mkCompute("pass_cell_forces");
  const pCellLife = mkCompute("pass_cell_lifecycle");

  const computeBg = device.createBindGroup({
    layout: computeBgl,
    entries: [
      { binding: 0, resource: { buffer: simParamsBuf } },
      { binding: 1, resource: { buffer: cellsBuf } },
      { binding: 2, resource: { buffer: bondsBuf } },
      { binding: 3, resource: { buffer: cellAtomicsBuf } },
      { binding: 4, resource: { buffer: gridMatterBuf } },
      { binding: 5, resource: { buffer: gridEnvBuf } },
      { binding: 6, resource: { buffer: lbmFBuf } },
      { binding: 7, resource: { buffer: lbmMacroBuf } },
    ],
  });

  // Render bind group layout (1 uniform + 5 read-only storage)
  const renderBgl = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
      { binding: 1, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "read-only-storage" } },
      { binding: 2, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "read-only-storage" } },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, buffer: { type: "read-only-storage" } },
      { binding: 4, visibility: GPUShaderStage.FRAGMENT, buffer: { type: "read-only-storage" } },
      { binding: 5, visibility: GPUShaderStage.FRAGMENT, buffer: { type: "read-only-storage" } },
    ],
  });
  const renderLayout = device.createPipelineLayout({ bindGroupLayouts: [renderBgl] });
  const alphaBlend: GPUBlendState = {
    color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha", operation: "add" },
    alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
  };

  const pBg = device.createRenderPipeline({
    layout: renderLayout,
    vertex: { module: renderMod, entryPoint: "vs_bg" },
    fragment: { module: renderMod, entryPoint: "fs_bg", targets: [{ format }] },
    primitive: { topology: "triangle-list" },
  });
  const pBond = device.createRenderPipeline({
    layout: renderLayout,
    vertex: { module: renderMod, entryPoint: "vs_bond" },
    fragment: { module: renderMod, entryPoint: "fs_bond", targets: [{ format, blend: alphaBlend }] },
    primitive: { topology: "triangle-list" },
  });
  const pCell = device.createRenderPipeline({
    layout: renderLayout,
    vertex: { module: renderMod, entryPoint: "vs_cell" },
    fragment: { module: renderMod, entryPoint: "fs_cell", targets: [{ format, blend: alphaBlend }] },
    primitive: { topology: "triangle-list" },
  });

  const renderBg = device.createBindGroup({
    layout: renderBgl,
    entries: [
      { binding: 0, resource: { buffer: renderUniformBuf } },
      { binding: 1, resource: { buffer: cellsBuf } },
      { binding: 2, resource: { buffer: bondsBuf } },
      { binding: 3, resource: { buffer: gridMatterBuf } },
      { binding: 4, resource: { buffer: gridEnvBuf } },
      { binding: 5, resource: { buffer: lbmMacroBuf } },
    ],
  });

  // Reusable upload arrays
  const upCellsAb = new ArrayBuffer(cellsByteLen);
  const upCellsF32 = new Float32Array(upCellsAb);
  const upCellsU32 = new Uint32Array(upCellsAb);
  const upBondsAb = new ArrayBuffer(bondsByteLen);
  const upBondsF32 = new Float32Array(upBondsAb);
  const upBondsI32 = new Int32Array(upBondsAb);
  const upAtomicsI32 = new Int32Array(CELL_ATOMICS_LEN);
  const upGridMatterU32 = new Uint32Array(GRID_MATTER_LEN);
  const upGridEnvF32 = new Float32Array(GSIZE * 2 * 4);
  const upLbmFF32 = new Float32Array(GSIZE * LBM_Q * 2);
  const upLbmMacroF32 = new Float32Array(GSIZE * 2 * 4);

  const simParamsAb = new ArrayBuffer(64);
  const simParamsU32 = new Uint32Array(simParamsAb);
  const simParamsF32 = new Float32Array(simParamsAb);
  const rendUAb = new ArrayBuffer(48);
  const rendUF32 = new Float32Array(rendUAb);
  const rendUU32 = new Uint32Array(rendUAb);

  let curSeed = initialSeed >>> 0;
  let curPreset: MorphogenPreset = initialPreset;
  let mirror = createInitialMorphogenState(curSeed, curPreset);
  let tick = 0;
  let lbmParity = 0;
  let mutationScale = 1;
  let lightOverride = 1;
  let epochKind: MorphogenEpochKind = "none";
  let epochRemaining = 0;
  let activeTool: {
    kind: "none" | "jet" | "vortex" | "upwell" | "anoxic" | "oxy" | "scalpel";
    x: number;
    y: number;
    fx: number;
    fy: number;
    radius: number;
    ttl: number;
  } = { kind: "none", x: 0, y: 0, fx: 0, fy: 0, radius: 140, ttl: 0 };

  let lastCounters = { births: 0, deaths: 0, bites: 0, calcifications: 0, crossLinks: 0, holobionts: 0, geneDups: 0 };
  let lastMetrics = computeMorphogenMetrics(mirror, lastCounters, MAX_CELLS - MORPHOGEN_PRESETS[curPreset].initialCells);
  const history: MorphogenHistoryPoint[] = [];
  let syncPromise: Promise<MorphogenMetrics> | null = null;
  let splicingLock = false;
  let resetGen = 0;
  let destroyed = false;

  function uploadInitialState() {
    packStateToGpuArrays(
      mirror,
      upCellsF32,
      upCellsU32,
      upBondsF32,
      upBondsI32,
      upAtomicsI32,
      upGridMatterU32,
      upGridEnvF32,
      upLbmFF32,
      upLbmMacroF32,
    );
    device.queue.writeBuffer(cellsBuf, 0, upCellsAb);
    device.queue.writeBuffer(bondsBuf, 0, upBondsAb);
    device.queue.writeBuffer(cellAtomicsBuf, 0, upAtomicsI32);
    device.queue.writeBuffer(gridMatterBuf, 0, upGridMatterU32);
    device.queue.writeBuffer(gridEnvBuf, 0, upGridEnvF32);
    device.queue.writeBuffer(lbmFBuf, 0, upLbmFF32);
    device.queue.writeBuffer(lbmMacroBuf, 0, upLbmMacroF32);
    tick = 0;
    lbmParity = 0;
    epochKind = "none";
    epochRemaining = 0;
    activeTool = { kind: "none", x: 0, y: 0, fx: 0, fy: 0, radius: 140, ttl: 0 };
    lastCounters = { births: 0, deaths: 0, bites: 0, calcifications: 0, crossLinks: 0, holobionts: 0, geneDups: 0 };
    lastMetrics = computeMorphogenMetrics(mirror, lastCounters, MAX_CELLS - MORPHOGEN_PRESETS[curPreset].initialCells);
    history.length = 0;
  }

  uploadInitialState();

  function stepOne() {
    if (destroyed) return;
    tick++;
    const cfg = MORPHOGEN_PRESETS[curPreset];
    const season = Math.sin((tick / 3600) * Math.PI * 2);
    const dayPhase = Math.sin((tick / 960) * Math.PI * 2);
    const epochLightMult = epochKind === "solar_bleach" ? 1.55 : epochKind === "vent_eruption" ? 0.72 : 1.0;
    const epochVentMult = epochKind === "vent_eruption" ? 2.4 : 1.0;
    const epochFlowMult = epochKind === "vortex_storm" ? 2.6 : 1.0;

    const sunSurf = Math.max(
      0.14,
      (0.68 + 0.32 * dayPhase) * (1 + 0.14 * season) * cfg.surfaceLight * lightOverride * epochLightMult,
    );
    const effVent = cfg.ventStrength * (1 - 0.18 * season) * epochVentMult;
    const effFlow = cfg.flowDrive * epochFlowMult;

    const flags =
      (cfg.archipelagoWalls ? 1 : 0) |
      (epochKind === "solar_bleach" ? 2 : 0) |
      (epochKind === "vortex_storm" ? 4 : 0);

    const toolKindNum = activeTool.ttl > 0 ? TOOL_INDEX[activeTool.kind] : 0;

    simParamsU32[0] = tick >>> 0;
    simParamsU32[1] = curSeed >>> 0;
    simParamsF32[2] = sunSurf;
    simParamsF32[3] = effVent;
    simParamsF32[4] = effFlow;
    simParamsF32[5] = mutationScale;
    simParamsU32[6] = flags >>> 0;
    simParamsU32[7] = toolKindNum >>> 0;
    simParamsF32[8] = activeTool.x;
    simParamsF32[9] = activeTool.y;
    simParamsF32[10] = activeTool.fx;
    simParamsF32[11] = activeTool.fy;
    simParamsF32[12] = activeTool.radius;
    simParamsU32[13] = lbmParity >>> 0;
    simParamsU32[14] = 0;
    simParamsU32[15] = 0;
    device.queue.writeBuffer(simParamsBuf, 0, simParamsAb);

    const enc = device.createCommandEncoder();
    const pass = enc.beginComputePass();
    pass.setBindGroup(0, computeBg);

    const wgGrid = Math.ceil(GSIZE / 128);
    const wgCells = Math.ceil(MAX_CELLS / 128);
    const wgCols = Math.ceil(GW / 64);

    pass.setPipeline(pClearGrid); pass.dispatchWorkgroups(wgGrid);
    pass.setPipeline(pHashCells); pass.dispatchWorkgroups(wgCells);
    pass.setPipeline(pLbmStep); pass.dispatchWorkgroups(wgGrid);
    pass.setPipeline(pLbmVort); pass.dispatchWorkgroups(wgGrid);
    pass.setPipeline(pLightCols); pass.dispatchWorkgroups(wgCols);
    pass.setPipeline(pGridTrans); pass.dispatchWorkgroups(wgGrid);
    pass.setPipeline(pGridCommit); pass.dispatchWorkgroups(wgGrid);
    pass.setPipeline(pCellForces); pass.dispatchWorkgroups(wgCells);
    pass.setPipeline(pCellLife); pass.dispatchWorkgroups(wgCells);

    pass.end();
    device.queue.submit([enc.finish()]);

    // Flip LBM ping-pong parity & decay active tool/epoch AFTER applying forcing!
    lbmParity ^= 1;
    if (activeTool.ttl > 0) {
      activeTool.ttl--;
      if (activeTool.kind === "jet" || activeTool.kind === "vortex") {
        activeTool.fx *= 0.93;
        activeTool.fy *= 0.93;
      } else if (activeTool.kind === "upwell") {
        // After tick 1 moves matter, convert remaining ttl into gentle upward LBM plume jet!
        activeTool.kind = "jet";
        activeTool.fx = 0;
        activeTool.fy = -0.015;
      }
      if (activeTool.ttl <= 0) activeTool.kind = "none";
    }
    if (epochRemaining > 0) {
      epochRemaining--;
      if (epochRemaining === 0) epochKind = "none";
    }
  }

  function stepBatch(ticks: number) {
    if (splicingLock) return;
    const n = Math.max(0, Math.min(200, Math.floor(ticks)));
    for (let k = 0; k < n; k++) stepOne();
  }

  function render(
    cam: MorphogenCamera,
    lens: MorphogenLens,
    selectedLin: number,
    toolOverlay?: { x: number; y: number; radius: number } | null,
  ) {
    if (destroyed) return;
    const aspect = Math.max(0.2, canvas.width / Math.max(1, canvas.height));
    const archWalls = MORPHOGEN_PRESETS[curPreset].archipelagoWalls ? 1 : 0;
    const showRing = toolOverlay && toolOverlay.radius > 2 ? 2 : 0;

    rendUF32[0] = cam.x;
    rendUF32[1] = cam.y;
    rendUF32[2] = cam.zoom;
    rendUF32[3] = aspect;
    rendUF32[4] = tick * 0.035;
    rendUU32[5] = LENS_INDEX[lens] >>> 0;
    rendUU32[6] = selectedLin >>> 0;
    rendUU32[7] = (archWalls | showRing) >>> 0;
    rendUF32[8] = toolOverlay?.x ?? 0;
    rendUF32[9] = toolOverlay?.y ?? 0;
    rendUF32[10] = toolOverlay?.radius ?? 0;
    rendUF32[11] = 0;
    device.queue.writeBuffer(renderUniformBuf, 0, rendUAb);

    const enc = device.createCommandEncoder();
    const view = gpuCtx.getCurrentTexture().createView();
    const rpass = enc.beginRenderPass({
      colorAttachments: [
        {
          view,
          clearValue: { r: 0.014, g: 0.024, b: 0.042, a: 1 },
          loadOp: "clear",
          storeOp: "store",
        },
      ],
    });
    rpass.setBindGroup(0, renderBg);
    rpass.setPipeline(pBg);
    rpass.draw(3, 1, 0, 0);
    rpass.setPipeline(pBond);
    rpass.draw(6, MAX_CELLS * MAX_BONDS, 0, 0);
    rpass.setPipeline(pCell);
    rpass.draw(6, MAX_CELLS, 0, 0);
    rpass.end();
    device.queue.submit([enc.finish()]);
  }

  async function syncSnapshot(forceFresh = false): Promise<MorphogenMetrics> {
    if (destroyed) return lastMetrics;
    if (syncPromise) {
      if (!forceFresh) return syncPromise;
      await syncPromise;
      if (destroyed) return lastMetrics;
    }

    syncPromise = (async () => {
      // Capture exact tick & reset generation BEFORE async GPU readback!
      const snapTick = tick;
      const myGen = resetGen;
      const enc = device.createCommandEncoder();
      enc.copyBufferToBuffer(cellsBuf, 0, readCellsBuf, 0, cellsByteLen);
      enc.copyBufferToBuffer(bondsBuf, 0, readBondsBuf, 0, bondsByteLen);
      enc.copyBufferToBuffer(gridMatterBuf, GM_CUR * 4, readGridMatterBuf, 0, GSIZE * 16);
      enc.copyBufferToBuffer(gridEnvBuf, 0, readGridEnvBuf, 0, GSIZE * 16);
      enc.copyBufferToBuffer(lbmMacroBuf, 0, readLbmMacroBuf, 0, lbmMacroReadByteLen);
      enc.copyBufferToBuffer(cellAtomicsBuf, OFF_COUNTERS * 4, readCountersBuf, 0, 64);
      device.queue.submit([enc.finish()]);

      await Promise.all([
        readCellsBuf.mapAsync(GPUMapMode.READ),
        readBondsBuf.mapAsync(GPUMapMode.READ),
        readGridMatterBuf.mapAsync(GPUMapMode.READ),
        readGridEnvBuf.mapAsync(GPUMapMode.READ),
        readLbmMacroBuf.mapAsync(GPUMapMode.READ),
        readCountersBuf.mapAsync(GPUMapMode.READ),
      ]);

      if (destroyed || myGen !== resetGen) {
        readCellsBuf.unmap();
        readBondsBuf.unmap();
        readGridMatterBuf.unmap();
        readGridEnvBuf.unmap();
        readLbmMacroBuf.unmap();
        readCountersBuf.unmap();
        return lastMetrics;
      }

      const cAb = readCellsBuf.getMappedRange();
      const cF32 = new Float32Array(cAb);
      const cU32 = new Uint32Array(cAb);
      const bAb = readBondsBuf.getMappedRange();
      const bI32 = new Int32Array(bAb);
      const bF32 = new Float32Array(bAb);
      const gmU32 = new Uint32Array(readGridMatterBuf.getMappedRange());
      const geF32 = new Float32Array(readGridEnvBuf.getMappedRange());
      const lmF32 = new Float32Array(readLbmMacroBuf.getMappedRange());
      const ctrI32 = new Int32Array(readCountersBuf.getMappedRange());

      let alive = 0;
      for (let i = 0; i < MAX_CELLS; i++) {
        const base = i * CELL_STRIDE_WORDS;
        mirror.posVel[i * 4 + 0] = cF32[base + 0];
        mirror.posVel[i * 4 + 1] = cF32[base + 1];
        mirror.posVel[i * 4 + 2] = cF32[base + 2];
        mirror.posVel[i * 4 + 3] = cF32[base + 3];

        mirror.state[i * 4 + 0] = cF32[base + 4];
        mirror.state[i * 4 + 1] = cF32[base + 5];
        mirror.state[i * 4 + 2] = cF32[base + 6];
        mirror.state[i * 4 + 3] = cF32[base + 7];

        mirror.meta[i * 4 + 0] = cU32[base + 8];
        mirror.meta[i * 4 + 1] = cU32[base + 9];
        mirror.meta[i * 4 + 2] = cU32[base + 10];
        mirror.meta[i * 4 + 3] = cU32[base + 11];
        if ((mirror.meta[i * 4 + 0] & 1) !== 0) alive++;

        mirror.physA[i * 4 + 0] = cF32[base + 12];
        mirror.physA[i * 4 + 1] = cF32[base + 13];
        mirror.physA[i * 4 + 2] = cF32[base + 14];
        mirror.physA[i * 4 + 3] = cF32[base + 15];

        mirror.physB[i * 4 + 0] = cF32[base + 16];
        mirror.physB[i * 4 + 1] = cF32[base + 17];
        mirror.physB[i * 4 + 2] = cF32[base + 18];
        mirror.physB[i * 4 + 3] = cF32[base + 19];

        for (let w = 0; w < GENOME_WORDS; w++) {
          mirror.genome[i * GENOME_WORDS + w] = cU32[base + 24 + w];
        }
      }

      for (let i = 0; i < MAX_CELLS * MAX_BONDS; i++) {
        mirror.bondPartner[i] = bI32[i * 4 + 0];
        mirror.bondRestLen[i] = bF32[i * 4 + 1];
        mirror.bondRestAng[i] = bF32[i * 4 + 2];
        mirror.bondPhaseOff[i] = bF32[i * 4 + 3];
      }

      mirror.gridMatter.set(gmU32);
      mirror.gridEnv.set(geF32);
      mirror.lbmMacro.set(lmF32);
      mirror.tick = snapTick;

      lastCounters = {
        births: ctrI32[0],
        deaths: ctrI32[1],
        bites: ctrI32[2],
        calcifications: ctrI32[3],
        crossLinks: ctrI32[4],
        holobionts: ctrI32[5],
        geneDups: ctrI32[6],
      };

      readCellsBuf.unmap();
      readBondsBuf.unmap();
      readGridMatterBuf.unmap();
      readGridEnvBuf.unmap();
      readLbmMacroBuf.unmap();
      readCountersBuf.unmap();

      lastMetrics = computeMorphogenMetrics(mirror, lastCounters, Math.max(0, MAX_CELLS - alive));
      if (history.length === 0 || snapTick - history[history.length - 1].tick >= 18) {
        history.push({
          tick: lastMetrics.tick,
          aliveCells: lastMetrics.aliveCells,
          clusterCount: lastMetrics.clusterCount,
          maxClusterSize: lastMetrics.maxClusterSize,
          multiFrac: lastMetrics.multiFrac,
          coralMass: lastMetrics.coralTotal,
          meanO2: lastMetrics.meanO2,
          morphoDiversity: lastMetrics.morphoDiversity,
          organDiversity: lastMetrics.organDiversity,
          closedLoops: lastMetrics.closedLoops,
          peakVorticity: lastMetrics.peakVorticity,
          meanPhys: [...lastMetrics.meanPhys] as [number, number, number, number, number, number],
        });
        if (history.length > 200) history.shift();
      }
      return lastMetrics;
    })().finally(() => {
      syncPromise = null;
    });

    return syncPromise;
  }

  function inspectAt(wx: number, wy: number): ClusterSummary | null {
    let best = -1;
    let bestD2 = 64 * 64;
    for (let i = 0; i < MAX_CELLS; i++) {
      if ((mirror.meta[i * 4] & 1) === 0) continue;
      const dx = mirror.posVel[i * 4 + 0] - wx;
      const dy = mirror.posVel[i * 4 + 1] - wy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    if (best < 0) return null;
    return inspectClusterAtCell(mirror, best);
  }

  function findLineageCenter(lineageId: number): { x: number; y: number; cellIdx: number } | null {
    if (!lineageId) return null;
    let bestCell = -1;
    let bestBonds = -1;
    let sumX = 0, sumY = 0, cnt = 0;
    for (let i = 0; i < MAX_CELLS; i++) {
      if ((mirror.meta[i * 4] & 1) === 0 || mirror.meta[i * 4 + 1] !== lineageId) continue;
      sumX += mirror.posVel[i * 4 + 0];
      sumY += mirror.posVel[i * 4 + 1];
      cnt++;
      if (mirror.meta[i * 4 + 2] > bestBonds) {
        bestBonds = mirror.meta[i * 4 + 2];
        bestCell = i;
      }
    }
    if (cnt === 0 || bestCell < 0) return null;
    return { x: sumX / cnt, y: sumY / cnt, cellIdx: bestCell };
  }

  function captureArchive(maxCount = 24): EraGenomeArchive {
    const picked: Uint32Array[] = [];
    const seen = new Set<number>();
    for (let i = 0; i < MAX_CELLS && picked.length < maxCount; i++) {
      if ((mirror.meta[i * 4] & 1) === 0) continue;
      const lin = mirror.meta[i * 4 + 1];
      if (seen.has(lin) && picked.length < 14) continue;
      seen.add(lin);
      picked.push(mirror.genome.slice(i * GENOME_WORDS, (i + 1) * GENOME_WORDS));
    }
    return { tick: mirror.tick, genomes: picked };
  }

  async function spliceCluster(
    cellIndices: number[],
    expectedLineageId: number,
    kind: MorphogenSpliceKind,
  ): Promise<number> {
    if (destroyed || splicingLock) return 0;
    splicingLock = true;
    const myGen = resetGen;
    try {
      // Quiesce stepping and force a brand-new readback matching current GPU tick!
      await syncSnapshot(true);
      if (destroyed || myGen !== resetGen) return 0;
      let count = 0;
      for (const ci of cellIndices) {
        if (ci < 0 || ci >= MAX_CELLS) continue;
        if ((mirror.meta[ci * 4] & 1) === 0) continue;
        if (expectedLineageId && mirror.meta[ci * 4 + 1] !== expectedLineageId) continue;
        const spliced = applyGrnSpliceToGenome(mirror.genome, ci * GENOME_WORDS, kind, tick + ci * 13);
        // Write ONLY functional words g[0..10] (11 u32s = 44 bytes) — preserve alive bit & shadow g[11]!
        for (let w = 0; w < 11; w++) mirror.genome[ci * GENOME_WORDS + w] = spliced[w];
        const funcSlice = spliced.subarray(0, 11);
        device.queue.writeBuffer(cellsBuf, ci * CELL_STRIDE_BYTES + 24 * 4, funcSlice);
        count++;
      }
      return count;
    } finally {
      splicingLock = false;
    }
  }

  function applyTool(
    kind: "jet" | "vortex" | "upwell" | "anoxic" | "oxy" | "scalpel",
    wx: number,
    wy: number,
    fx = 0,
    fy = 0,
    radius = 160,
  ) {
    const cx = Math.max(CELL_WORLD_SCALE, Math.min(WORLD_W - CELL_WORLD_SCALE, wx));
    const cy = Math.max(CELL_WORLD_SCALE, Math.min(WORLD_H - CELL_WORLD_SCALE, wy));
    activeTool = {
      kind,
      x: cx,
      y: cy,
      fx,
      fy,
      radius,
      ttl: kind === "jet" || kind === "vortex" ? 45 : kind === "upwell" ? 30 : 3,
    };
  }

  function reset(newSeed: number, newPreset: MorphogenPreset) {
    resetGen++;
    curSeed = newSeed >>> 0;
    curPreset = newPreset;
    mirror = createInitialMorphogenState(curSeed, curPreset);
    uploadInitialState();
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    cellsBuf.destroy();
    bondsBuf.destroy();
    cellAtomicsBuf.destroy();
    gridMatterBuf.destroy();
    gridEnvBuf.destroy();
    lbmFBuf.destroy();
    lbmMacroBuf.destroy();
    simParamsBuf.destroy();
    renderUniformBuf.destroy();
    readCellsBuf.destroy();
    readBondsBuf.destroy();
    readGridMatterBuf.destroy();
    readGridEnvBuf.destroy();
    readLbmMacroBuf.destroy();
    readCountersBuf.destroy();
    device.destroy();
  }

  return {
    backend: "webgpu",
    get preset() { return curPreset; },
    get seed() { return curSeed; },
    stepBatch,
    render,
    syncSnapshot,
    getMetrics: () => lastMetrics,
    getHistory: () => history,
    getMirrorState: () => mirror,
    inspectAt,
    findLineageCenter,
    captureArchive,
    spliceCluster,
    setMutationScale: (s) => { mutationScale = s; },
    setLightOverride: (s) => { lightOverride = s; },
    triggerEpoch: (kind, duration = 260) => {
      epochKind = kind;
      epochRemaining = kind === "none" ? 0 : duration;
    },
    getEpoch: () => ({ kind: epochKind, remaining: epochRemaining }),
    applyTool,
    reset,
    destroy,
  };
}
