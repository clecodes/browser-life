/**
 * Real WebGPU Compute + WebGPU Render backend for GENESIS v3.
 * Uses 6 coalesced storage buffers (<= 8 universal WebGPU limit) for zero-warning execution on Metal, Vulkan, and DX12.
 */

import {
  GENESIS_PRESETS,
  GSIZE,
  GW,
  MAX_BONDS,
  MAX_CELLS,
  ROLE_ANOXIC,
  ROLE_CALC,
  ROLE_MUSCLE,
  ROLE_PHAGO,
  ROLE_SENSOR,
  captureEraArchive,
  computeGenesisMetrics,
  createInitialGenesisState,
  encodeGenome,
  inspectClusterAtCell,
  type ClusterSummary,
  type EraGenomeArchive,
  type GenesisEpochKind,
  type GenesisHistoryPoint,
  type GenesisLens,
  type GenesisMetrics,
  type GenesisPreset,
  type GenesisStateBuffers,
} from "./model.ts";
import { GENESIS_COMPUTE_WGSL, GENESIS_RENDER_WGSL } from "./shaders.ts";

export interface GenesisGpuTool {
  kind: number; // 0=none, 1=upwell, 2=eddy, 3=anoxic, 4=oxygen, 5=scalpel
  active: boolean;
  x: number;
  y: number;
  radius: number;
}

export interface GenesisGpuEngine {
  readonly isWebGPU: true;
  readonly seed: number;
  readonly preset: GenesisPreset;
  readonly totalMatter: number;
  readonly history: GenesisHistoryPoint[];
  readonly epochKind: GenesisEpochKind;
  readonly epochRemaining: number;
  step(ticks: number, tool?: GenesisGpuTool): void;
  render(opts: {
    lens: GenesisLens;
    camX: number;
    camY: number;
    camZoom: number;
    selectedLineage: number;
    selectedCell: number;
    tool?: GenesisGpuTool;
  }): void;
  syncSnapshot(): Promise<GenesisMetrics>;
  captureArchive(): EraGenomeArchive;
  pickCellAt(wx: number, wy: number, maxDist?: number): number;
  inspectCluster(cellIdx: number): ClusterSummary | null;
  findLineageCellNear(lineageId: number, wx: number, wy: number): number;
  mutateCluster(rootCell: number, mode: "muscle" | "radial" | "armor" | "hunter" | "anoxic", expectedLineage?: number): Promise<boolean>;
  triggerEpoch(kind: GenesisEpochKind): void;
  setMutationScale(s: number): void;
  setLightOverride(l: number): void;
  getLatestMetrics(): GenesisMetrics;
  resize(w: number, h: number): void;
  destroy(): void;
}

const CELL_STRIDE_F32 = 20; // 5 x vec4 = 80 bytes per CellData
const BOND_STRIDE_F32 = 4; // 16 bytes per BondSlot
const OFF_PROPOSE = MAX_CELLS * 5; // 81920
const OFF_COUNTERS = MAX_CELLS * 9; // 147456 (claim,eacc,next,newbc,tear,propose,propAng,propLen,excNext)
const CELL_ATOMICS_LEN = OFF_COUNTERS + 16 + GSIZE * 2; // 178192 i32s
const GRID_MATTER_LEN = GSIZE * 11;

const EPOCH_TO_U32: Record<GenesisEpochKind, number> = {
  none: 0,
  vent_eruption: 1,
  solar_bleach: 2,
  reef_quake: 3,
};

export async function createGenesisGpuEngine(
  canvas: HTMLCanvasElement,
  seed: number,
  preset: GenesisPreset,
): Promise<GenesisGpuEngine | null> {
  const gpuNav = (navigator as Navigator & { gpu?: GPU }).gpu;
  if (!gpuNav) return null;
  const adapter = await gpuNav.requestAdapter({ powerPreference: "high-performance" });
  if (!adapter) return null;
  const device = await adapter.requestDevice();
  const context = canvas.getContext("webgpu");
  if (!context) return null;

  const format = gpuNav.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode: "premultiplied" });

  const cfg = GENESIS_PRESETS[preset];
  const archModeU32 = cfg.archipelagoWalls ? 1 : 0;
  const cpuMirror: GenesisStateBuffers = createInitialGenesisState(seed, preset);
  const totalMatter = cpuMirror.totalMatter;

  // Pack initial state into the 6 coalesced GPU buffers
  const cellsInitBuf = new ArrayBuffer(MAX_CELLS * CELL_STRIDE_F32 * 4);
  const cellsInitF32 = new Float32Array(cellsInitBuf);
  const cellsInitU32 = new Uint32Array(cellsInitBuf);
  for (let i = 0; i < MAX_CELLS; i++) {
    const o = i * CELL_STRIDE_F32;
    for (let k = 0; k < 4; k++) {
      cellsInitF32[o + k] = cpuMirror.posVel[i * 4 + k];
      cellsInitF32[o + 4 + k] = cpuMirror.state[i * 4 + k];
      cellsInitU32[o + 8 + k] = cpuMirror.meta[i * 4 + k];
      cellsInitU32[o + 12 + k] = cpuMirror.genome[i * 4 + k];
      cellsInitF32[o + 16 + k] = 0;
    }
  }

  const bondsInitBuf = new ArrayBuffer(MAX_CELLS * MAX_BONDS * BOND_STRIDE_F32 * 4);
  const bondsInitI32 = new Int32Array(bondsInitBuf);
  const bondsInitF32 = new Float32Array(bondsInitBuf);
  for (let i = 0; i < MAX_CELLS * MAX_BONDS; i++) {
    const o = i * BOND_STRIDE_F32;
    bondsInitI32[o + 0] = cpuMirror.bondPartner[i];
    bondsInitF32[o + 1] = cpuMirror.bondRestLen[i];
    bondsInitF32[o + 2] = cpuMirror.bondRestAng[i];
    bondsInitF32[o + 3] = cpuMirror.bondPhaseOff[i];
  }

  const cellAtomicsInit = new Int32Array(CELL_ATOMICS_LEN);
  for (let i = 0; i < MAX_CELLS; i++) {
    cellAtomicsInit[i] = cpuMirror.meta[i * 4] & 1;
    cellAtomicsInit[MAX_CELLS * 2 + i] = -1;
    cellAtomicsInit[OFF_PROPOSE + i] = -1;
  }

  const gridMatterInit = new Uint32Array(GRID_MATTER_LEN);
  gridMatterInit.set(cpuMirror.gridMatter, 0);
  gridMatterInit.fill(0xffffffff, GSIZE * 8, GSIZE * 9);

  const gridEnvInit = new Float32Array(GSIZE * 8);
  gridEnvInit.set(cpuMirror.gridEnv, 0);
  gridEnvInit.set(cpuMirror.gridEnv, GSIZE * 4);

  const mkBuf = (data: ArrayBufferView | ArrayBuffer, usage: GPUBufferUsageFlags) => {
    const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    const b = device.createBuffer({
      size: Math.max(16, Math.ceil(bytes.byteLength / 16) * 16),
      usage,
      mappedAtCreation: true,
    });
    new Uint8Array(b.getMappedRange()).set(bytes);
    b.unmap();
    return b;
  };

  const RW_COPY = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST;
  const RW_ONLY = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;

  const simParamsBuf = device.createBuffer({ size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const renderParamsBuf = device.createBuffer({ size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });

  const cellsBuf = mkBuf(cellsInitBuf, RW_COPY);
  const bondsBuf = mkBuf(bondsInitBuf, RW_COPY);
  const cellAtomicsBuf = mkBuf(cellAtomicsInit, RW_COPY);
  const gridMatterBuf = mkBuf(gridMatterInit, RW_COPY);
  const gridEnvBuf = mkBuf(gridEnvInit, RW_COPY);
  const gridFlowBuf = mkBuf(cpuMirror.gridFlow, RW_ONLY);

  const READ = GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST;
  const rbCells = device.createBuffer({ size: cellsInitBuf.byteLength, usage: READ });
  const rbBonds = device.createBuffer({ size: bondsInitBuf.byteLength, usage: READ });
  const rbCounters = device.createBuffer({ size: 64, usage: READ });
  const rbGridMatter = device.createBuffer({ size: cpuMirror.gridMatter.byteLength, usage: READ });
  const rbGridEnv = device.createBuffer({ size: cpuMirror.gridEnv.byteLength, usage: READ });

  const compMod = device.createShaderModule({ code: GENESIS_COMPUTE_WGSL });
  const rendMod = device.createShaderModule({ code: GENESIS_RENDER_WGSL });

  const cEntries = [
    "pass_clear_grid",
    "pass_hash_cells",
    "pass_light_columns",
    "pass_grid_transport",
    "pass_grid_commit",
    "pass_cell_forces",
    "pass_cell_lifecycle",
  ] as const;

  const compBGL = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: "uniform" } },
      { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
      { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
      { binding: 3, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
      { binding: 4, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
      { binding: 5, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
      { binding: 6, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
    ],
  });
  const compLayout = device.createPipelineLayout({ bindGroupLayouts: [compBGL] });
  const compPipelines = Object.fromEntries(
    cEntries.map((ep) => [
      ep,
      device.createComputePipeline({ layout: compLayout, compute: { module: compMod, entryPoint: ep } }),
    ]),
  ) as Record<(typeof cEntries)[number], GPUComputePipeline>;

  const compBG = device.createBindGroup({
    layout: compBGL,
    entries: [
      { binding: 0, resource: { buffer: simParamsBuf } },
      { binding: 1, resource: { buffer: cellsBuf } },
      { binding: 2, resource: { buffer: bondsBuf } },
      { binding: 3, resource: { buffer: cellAtomicsBuf } },
      { binding: 4, resource: { buffer: gridMatterBuf } },
      { binding: 5, resource: { buffer: gridEnvBuf } },
      { binding: 6, resource: { buffer: gridFlowBuf } },
    ],
  });

  const rendBGL = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
      { binding: 1, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "read-only-storage" } },
      { binding: 2, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "read-only-storage" } },
      { binding: 3, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "read-only-storage" } },
      { binding: 4, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "read-only-storage" } },
    ],
  });
  const rendLayout = device.createPipelineLayout({ bindGroupLayouts: [rendBGL] });
  const blendAlpha: GPUBlendState = {
    color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha", operation: "add" },
    alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
  };

  const bgPipeline = device.createRenderPipeline({
    layout: rendLayout,
    vertex: { module: rendMod, entryPoint: "vs_bg" },
    fragment: { module: rendMod, entryPoint: "fs_bg", targets: [{ format }] },
    primitive: { topology: "triangle-list" },
  });
  const bondPipeline = device.createRenderPipeline({
    layout: rendLayout,
    vertex: { module: rendMod, entryPoint: "vs_bond" },
    fragment: { module: rendMod, entryPoint: "fs_bond", targets: [{ format, blend: blendAlpha }] },
    primitive: { topology: "triangle-list" },
  });
  const cellPipeline = device.createRenderPipeline({
    layout: rendLayout,
    vertex: { module: rendMod, entryPoint: "vs_cell" },
    fragment: { module: rendMod, entryPoint: "fs_cell", targets: [{ format, blend: blendAlpha }] },
    primitive: { topology: "triangle-list" },
  });

  const rendBG = device.createBindGroup({
    layout: rendBGL,
    entries: [
      { binding: 0, resource: { buffer: renderParamsBuf } },
      { binding: 1, resource: { buffer: cellsBuf } },
      { binding: 2, resource: { buffer: bondsBuf } },
      { binding: 3, resource: { buffer: gridMatterBuf, offset: 0, size: cpuMirror.gridMatter.byteLength } },
      { binding: 4, resource: { buffer: gridEnvBuf, offset: 0, size: cpuMirror.gridEnv.byteLength } },
    ],
  });

  const simParamScratch = new ArrayBuffer(64);
  const simU32 = new Uint32Array(simParamScratch);
  const simF32 = new Float32Array(simParamScratch);
  const rendParamScratch = new ArrayBuffer(64);
  const rendU32 = new Uint32Array(rendParamScratch);
  const rendF32 = new Float32Array(rendParamScratch);
  const rendI32 = new Int32Array(rendParamScratch);

  let tick = 0;
  let mutationScale = 1;
  let lightOverride = 1;
  let epochKind: GenesisEpochKind = "none";
  let epochRemaining = 0;
  let syncing = false;
  let destroyed = false;
  const history: GenesisHistoryPoint[] = [];

  function computeMetricsFromMirror(cnts: Int32Array): GenesisMetrics {
    return computeGenesisMetrics(cpuMirror, {
      births: Math.max(0, cnts[0] ?? 0),
      deaths: Math.max(0, cnts[1] ?? 0),
      bites: Math.max(0, cnts[2] ?? 0),
      calcifications: Math.max(0, cnts[3] ?? 0),
      crossLinks: Math.max(0, cnts[4] ?? 0),
      holobionts: Math.max(0, cnts[5] ?? 0),
    });
  }

  let latestMetrics = computeMetricsFromMirror(new Int32Array(6));
  history.push({
    tick: 0,
    aliveCells: latestMetrics.aliveCells,
    clusterCount: latestMetrics.clusterCount,
    maxClusterSize: latestMetrics.maxClusterSize,
    multiFrac: latestMetrics.multiFrac,
    coralMass: latestMetrics.coralTotal,
    meanO2: latestMetrics.meanO2,
    morphoDiversity: latestMetrics.morphoDiversity,
    withinClusterH: latestMetrics.withinClusterH,
    closedLoops: latestMetrics.closedLoops,
    basinInvasions: latestMetrics.basinInvasions,
    roleCounts: [...latestMetrics.roleCounts] as [number, number, number, number, number, number],
  });

  function step(ticks: number, tool?: GenesisGpuTool) {
    if (destroyed || ticks <= 0) return;
    const wgGrid = Math.ceil(GSIZE / 128);
    const wgCells = Math.ceil(MAX_CELLS / 128);
    const wgCols = Math.ceil(GW / 64);

    for (let s = 0; s < ticks; s++) {
      tick++;
      simU32[0] = tick;
      simU32[1] = seed >>> 0;
      simF32[2] = cfg.surfaceLight * lightOverride;
      simF32[3] = cfg.ventStrength;
      simF32[4] = cfg.currentStrength;
      simF32[5] = mutationScale;
      simU32[6] = tool?.kind ?? 0;
      simU32[7] = tool?.active ? 1 : 0;
      simF32[8] = tool?.x ?? 0;
      simF32[9] = tool?.y ?? 0;
      simF32[10] = tool?.radius ?? 110;
      simU32[11] = EPOCH_TO_U32[epochKind];
      simU32[12] = archModeU32;
      simU32[13] = 0;
      simU32[14] = 0;
      simU32[15] = 0;
      device.queue.writeBuffer(simParamsBuf, 0, simParamScratch);

      const enc = device.createCommandEncoder();
      const runPass = (pipe: GPUComputePipeline, wg: number) => {
        const p = enc.beginComputePass();
        p.setPipeline(pipe);
        p.setBindGroup(0, compBG);
        p.dispatchWorkgroups(wg);
        p.end();
      };
      runPass(compPipelines.pass_clear_grid, wgGrid);
      runPass(compPipelines.pass_hash_cells, wgCells);
      runPass(compPipelines.pass_light_columns, wgCols);
      runPass(compPipelines.pass_grid_transport, wgGrid);
      runPass(compPipelines.pass_grid_commit, wgGrid);
      runPass(compPipelines.pass_cell_forces, wgCells);
      runPass(compPipelines.pass_cell_lifecycle, wgCells);
      device.queue.submit([enc.finish()]);
      if (epochRemaining > 0) {
        epochRemaining--;
        if (epochRemaining === 0) epochKind = "none";
      }
    }
  }

  function render(opts: {
    lens: GenesisLens;
    camX: number;
    camY: number;
    camZoom: number;
    selectedLineage: number;
    selectedCell: number;
    tool?: GenesisGpuTool;
  }) {
    if (destroyed) return;
    const lensMap: Record<GenesisLens, number> = {
      natural: 0,
      oxygen: 1,
      nutrients: 2,
      muscles: 3,
      lineages: 4,
    };
    rendU32[0] = tick;
    rendU32[1] = lensMap[opts.lens];
    rendF32[2] = opts.camX;
    rendF32[3] = opts.camY;
    rendF32[4] = opts.camZoom;
    rendF32[5] = canvas.width / Math.max(1, canvas.height);
    rendU32[6] = opts.selectedLineage >>> 0;
    rendI32[7] = opts.selectedCell;
    rendU32[8] = opts.tool?.kind ?? 0;
    rendU32[9] = opts.tool?.active ? 1 : 0;
    rendF32[10] = opts.tool?.x ?? 0;
    rendF32[11] = opts.tool?.y ?? 0;
    rendF32[12] = opts.tool?.radius ?? 0;
    rendU32[13] = EPOCH_TO_U32[epochKind];
    rendU32[14] = archModeU32;
    rendU32[15] = 0;
    device.queue.writeBuffer(renderParamsBuf, 0, rendParamScratch);

    const enc = device.createCommandEncoder();
    const pass = enc.beginRenderPass({
      colorAttachments: [
        {
          view: context!.getCurrentTexture().createView(),
          loadOp: "clear",
          storeOp: "store",
          clearValue: { r: 0.01, g: 0.04, b: 0.08, a: 1 },
        },
      ],
    });
    pass.setBindGroup(0, rendBG);
    pass.setPipeline(bgPipeline);
    pass.draw(3);
    pass.setPipeline(bondPipeline);
    pass.draw(6, MAX_CELLS * MAX_BONDS);
    pass.setPipeline(cellPipeline);
    pass.draw(6, MAX_CELLS);
    pass.end();
    device.queue.submit([enc.finish()]);
  }

  async function syncSnapshot(): Promise<GenesisMetrics> {
    if (destroyed || syncing) return latestMetrics;
    syncing = true;
    const snapTick = tick;
    try {
      const enc = device.createCommandEncoder();
      enc.copyBufferToBuffer(cellsBuf, 0, rbCells, 0, cellsInitBuf.byteLength);
      enc.copyBufferToBuffer(bondsBuf, 0, rbBonds, 0, bondsInitBuf.byteLength);
      enc.copyBufferToBuffer(cellAtomicsBuf, OFF_COUNTERS * 4, rbCounters, 0, 64);
      enc.copyBufferToBuffer(gridMatterBuf, 0, rbGridMatter, 0, cpuMirror.gridMatter.byteLength);
      enc.copyBufferToBuffer(gridEnvBuf, 0, rbGridEnv, 0, cpuMirror.gridEnv.byteLength);
      device.queue.submit([enc.finish()]);

      await Promise.all([
        rbCells.mapAsync(GPUMapMode.READ),
        rbBonds.mapAsync(GPUMapMode.READ),
        rbCounters.mapAsync(GPUMapMode.READ),
        rbGridMatter.mapAsync(GPUMapMode.READ),
        rbGridEnv.mapAsync(GPUMapMode.READ),
      ]);

      const cRaw = rbCells.getMappedRange();
      const cF32 = new Float32Array(cRaw);
      const cU32 = new Uint32Array(cRaw);
      for (let i = 0; i < MAX_CELLS; i++) {
        const o = i * CELL_STRIDE_F32;
        for (let k = 0; k < 4; k++) {
          cpuMirror.posVel[i * 4 + k] = cF32[o + k];
          cpuMirror.state[i * 4 + k] = cF32[o + 4 + k];
          cpuMirror.meta[i * 4 + k] = cU32[o + 8 + k];
          cpuMirror.genome[i * 4 + k] = cU32[o + 12 + k];
        }
      }

      const bI32 = new Int32Array(rbBonds.getMappedRange());
      for (let i = 0; i < MAX_CELLS * MAX_BONDS; i++) {
        cpuMirror.bondPartner[i] = bI32[i * BOND_STRIDE_F32];
      }

      const cnts = new Int32Array(rbCounters.getMappedRange()).slice();
      cpuMirror.gridMatter.set(new Uint32Array(rbGridMatter.getMappedRange()));
      cpuMirror.gridEnv.set(new Float32Array(rbGridEnv.getMappedRange()));

      rbCells.unmap();
      rbBonds.unmap();
      rbCounters.unmap();
      rbGridMatter.unmap();
      rbGridEnv.unmap();

      cpuMirror.tick = snapTick;
      latestMetrics = computeMetricsFromMirror(cnts);
      history.push({
        tick: latestMetrics.tick,
        aliveCells: latestMetrics.aliveCells,
        clusterCount: latestMetrics.clusterCount,
        maxClusterSize: latestMetrics.maxClusterSize,
        multiFrac: latestMetrics.multiFrac,
        coralMass: latestMetrics.coralTotal,
        meanO2: latestMetrics.meanO2,
        morphoDiversity: latestMetrics.morphoDiversity,
        withinClusterH: latestMetrics.withinClusterH,
        closedLoops: latestMetrics.closedLoops,
        basinInvasions: latestMetrics.basinInvasions,
        roleCounts: [...latestMetrics.roleCounts] as [number, number, number, number, number, number],
      });
      if (history.length > 200) history.shift();
    } finally {
      syncing = false;
    }
    return latestMetrics;
  }

  function captureArchive(): EraGenomeArchive {
    return captureEraArchive(cpuMirror);
  }

  function pickCellAt(wx: number, wy: number, maxDist = 28): number {
    let best = -1,
      bestD2 = maxDist * maxDist;
    for (let i = 0; i < MAX_CELLS; i++) {
      if ((cpuMirror.meta[i * 4] & 1) === 0) continue;
      const dx = cpuMirror.posVel[i * 4 + 0] - wx;
      const dy = cpuMirror.posVel[i * 4 + 1] - wy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return best;
  }

  function inspectCluster(cellIdx: number): ClusterSummary | null {
    return inspectClusterAtCell(cpuMirror, cellIdx);
  }

  function findLineageCellNear(lineageId: number, wx: number, wy: number): number {
    if (lineageId === 0) return -1;
    let best = -1,
      bestScore = Infinity;
    for (let i = 0; i < MAX_CELLS; i++) {
      if ((cpuMirror.meta[i * 4] & 1) === 0 || cpuMirror.meta[i * 4 + 1] !== lineageId) continue;
      const dx = cpuMirror.posVel[i * 4 + 0] - wx;
      const dy = cpuMirror.posVel[i * 4 + 1] - wy;
      const bc = cpuMirror.meta[i * 4 + 2];
      const score = dx * dx + dy * dy - bc * 1200;
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    }
    return best;
  }

  /** Live developmental genome splice: syncs fresh GPU snapshot first so recycled slots can NEVER be patched! */
  async function mutateCluster(
    rootCell: number,
    mode: "muscle" | "radial" | "armor" | "hunter" | "anoxic",
    expectedLineage?: number,
  ): Promise<boolean> {
    if (destroyed) return false;
    // Wait for any in-flight snapshot then sync current live GPU state before patching
    while (syncing && !destroyed) {
      await new Promise((r) => setTimeout(r, 8));
    }
    if (destroyed) return false;
    await syncSnapshot();
    if (destroyed) return false;
    const cl = inspectClusterAtCell(cpuMirror, rootCell);
    if (!cl || (expectedLineage !== undefined && cl.lineageId !== expectedLineage)) return false;
    const g = { ...cl.genome };
    if (mode === "muscle") {
      g.muscleAmp = Math.min(1, g.muscleAmp + 0.35);
      g.cleaveAngleDeg = 0;
      g.adhesionProb = 0.95;
      g.tipRole = ROLE_MUSCLE;
      g.interiorRole = ROLE_MUSCLE;
      g.bondRestLen = 17.5;
      g.bendStiffness = 0.22;
      g.reflexGain = 3;
      g.crossLinkGene = true;
    } else if (mode === "radial") {
      g.cleaveAngleDeg = 108;
      g.maxBonds = 5;
      g.adhesionProb = 0.95;
      g.symmetryMirror = true;
      g.muscleAmp = 0.88;
      g.phaseLag = 0.25;
      g.bondRestLen = 16.5;
      g.crossLinkGene = true;
      g.holobiontGene = true;
    } else if (mode === "armor") {
      g.baseRole = ROLE_CALC;
      g.interiorRole = ROLE_CALC;
      g.coreRole = ROLE_CALC;
      g.adhesionProb = 0.92;
      g.maxBonds = 5;
      g.bendStiffness = 0.48;
      g.bondStrength = 62;
      g.holdfastGene = true;
      g.crossLinkGene = true;
    } else if (mode === "hunter") {
      g.baseRole = ROLE_PHAGO;
      g.tipRole = ROLE_PHAGO;
      g.coreRole = ROLE_SENSOR;
      g.muscleAmp = 0.95;
      g.phaseLag = 0.9;
      g.sensorTarget = 5;
      g.reflexGain = 3;
    } else if (mode === "anoxic") {
      g.anoxicRole = ROLE_ANOXIC;
      g.baseRole = ROLE_ANOXIC;
      g.interiorRole = ROLE_ANOXIC;
      g.sensorTarget = 4;
      g.anoxicTol = 0.48;
      g.holobiontGene = true;
    }
    const enc = encodeGenome(g, cl.lineageId);
    for (const c of cl.cellIndices) {
      if ((cpuMirror.meta[c * 4] & 1) === 0 || cpuMirror.meta[c * 4 + 1] !== cl.lineageId) continue;
      const cellKin = cpuMirror.genome[c * 4 + 0] & 0xff000000;
      const g0Patched = ((enc[0] & 0x00ffffff) | cellKin) >>> 0;
      cpuMirror.genome[c * 4 + 0] = g0Patched;
      cpuMirror.genome[c * 4 + 1] = enc[1];
      cpuMirror.genome[c * 4 + 2] = enc[2];
      const byteOff = c * CELL_STRIDE_F32 * 4;
      device.queue.writeBuffer(cellsBuf, byteOff + 48, new Uint32Array([g0Patched, enc[1], enc[2]]));
    }
    return true;
  }

  function triggerEpoch(kind: GenesisEpochKind) {
    epochKind = kind;
    epochRemaining = kind === "vent_eruption" ? 240 : kind === "solar_bleach" ? 200 : kind === "reef_quake" ? 140 : 0;
  }

  return {
    isWebGPU: true,
    seed,
    preset,
    totalMatter,
    history,
    get epochKind() { return epochKind; },
    get epochRemaining() { return epochRemaining; },
    step,
    render,
    syncSnapshot,
    captureArchive,
    pickCellAt,
    inspectCluster,
    findLineageCellNear,
    mutateCluster,
    triggerEpoch,
    setMutationScale(s: number) { mutationScale = s; },
    setLightOverride(l: number) { lightOverride = l; },
    getLatestMetrics() { return latestMetrics; },
    resize(w: number, h: number) {
      if (destroyed) return;
      canvas.width = Math.max(1, w);
      canvas.height = Math.max(1, h);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      [
        simParamsBuf,
        renderParamsBuf,
        cellsBuf,
        bondsBuf,
        cellAtomicsBuf,
        gridMatterBuf,
        gridEnvBuf,
        gridFlowBuf,
        rbCells,
        rbBonds,
        rbCounters,
        rbGridMatter,
        rbGridEnv,
      ].forEach((b) => b.destroy());
      device.destroy();
    },
  };
}
