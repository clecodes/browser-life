/**
 * Real WebGPU Compute + WebGPU Render backend for GENESIS.
 * Uses 6 coalesced storage buffers (<= 8 universal WebGPU limit) for zero-warning execution on Metal, Vulkan, and DX12.
 */

import {
  GENESIS_PRESETS,
  GSIZE,
  GW,
  MAX_BONDS,
  MAX_CELLS,
  WORLD_H,
  WORLD_W,
  computeTotalMatter,
  createInitialGenesisState,
  inspectClusterAtCell,
  type ClusterSummary,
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
  step(ticks: number, tool?: GenesisGpuTool): void;
  render(opts: {
    lens: GenesisLens;
    camX: number;
    camY: number;
    camZoom: number;
    selectedLineage: number;
    selectedCell: number;
  }): void;
  syncSnapshot(): Promise<GenesisMetrics>;
  pickCellAt(wx: number, wy: number, maxDist?: number): number;
  inspectCluster(cellIdx: number): ClusterSummary | null;
  mutateCluster(rootCell: number, mode: "muscle" | "radial" | "armor" | "hunter" | "anoxic"): boolean;
  setMutationScale(s: number): void;
  setLightOverride(l: number): void;
  getLatestMetrics(): GenesisMetrics;
  resize(w: number, h: number): void;
  destroy(): void;
}

const CELL_STRIDE_F32 = 20; // 5 x vec4 = 80 bytes per CellData
const BOND_STRIDE_F32 = 4; // 16 bytes per BondSlot
const CELL_ATOMICS_LEN = MAX_CELLS * 4 + 16; // slotClaim + energyAcc + cellNext + newBc + counters
const OFF_COUNTERS = MAX_CELLS * 4;
const GRID_MATTER_LEN = GSIZE * 11; // cur(4) + next(4) + cellHead(1) + o2Add(1) + morphAdd(1)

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
  const renderParamsBuf = device.createBuffer({ size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });

  const cellsBuf = mkBuf(cellsInitBuf, RW_COPY);
  const bondsBuf = mkBuf(bondsInitBuf, RW_COPY);
  const cellAtomicsBuf = mkBuf(cellAtomicsInit, RW_COPY);
  const gridMatterBuf = mkBuf(gridMatterInit, RW_COPY);
  const gridEnvBuf = mkBuf(gridEnvInit, RW_COPY);
  const gridFlowBuf = mkBuf(cpuMirror.gridFlow, RW_ONLY);

  // Staging readback buffers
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
  const rendParamScratch = new ArrayBuffer(48);
  const rendU32 = new Uint32Array(rendParamScratch);
  const rendF32 = new Float32Array(rendParamScratch);
  const rendI32 = new Int32Array(rendParamScratch);

  let tick = 0;
  let mutationScale = 1;
  let lightOverride = 1;
  let syncing = false;
  let destroyed = false;
  const history: GenesisHistoryPoint[] = [];

  function computeMetricsFromMirror(cnts: Int32Array): GenesisMetrics {
    const counts = computeTotalMatter(cpuMirror);
    const roleCounts: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
    let totalBonds = 0,
      maxGen = 0;
    const seen = new Uint8Array(MAX_CELLS);
    let clusterCount = 0,
      maxClusterSize = 0,
      multiCells = 0;
    const q: number[] = [];

    for (let i = 0; i < MAX_CELLS; i++) {
      const m0 = cpuMirror.meta[i * 4];
      if ((m0 & 1) === 0) continue;
      const role = (m0 >>> 1) & 7;
      const gen = (m0 >>> 16) & 0xffff;
      if (role < 6) roleCounts[role]++;
      if (gen > maxGen) maxGen = gen;
      totalBonds += cpuMirror.meta[i * 4 + 2];
      if (!seen[i]) {
        clusterCount++;
        seen[i] = 1;
        q.length = 0;
        q.push(i);
        let head = 0;
        while (head < q.length) {
          const u = q[head++];
          const bc = cpuMirror.meta[u * 4 + 2];
          for (let k = 0; k < bc; k++) {
            const v = cpuMirror.bondPartner[u * MAX_BONDS + k];
            if (v >= 0 && v < MAX_CELLS && (cpuMirror.meta[v * 4] & 1) === 1 && !seen[v]) {
              seen[v] = 1;
              q.push(v);
            }
          }
        }
        const sz = q.length;
        if (sz > maxClusterSize) maxClusterSize = sz;
        if (sz >= 3) multiCells += sz;
      }
    }

    let o2Sum = 0;
    for (let i = 0; i < GSIZE; i++) o2Sum += cpuMirror.gridEnv[i * 4 + 1];
    let roleEntropy = 0;
    for (const c of roleCounts) {
      if (c > 0 && counts.alive > 0) {
        const p = c / counts.alive;
        roleEntropy -= p * Math.log2(p);
      }
    }

    return {
      tick,
      aliveCells: counts.alive,
      freeSlots: MAX_CELLS - counts.alive,
      clusterCount,
      maxClusterSize,
      meanClusterSize: clusterCount > 0 ? counts.alive / clusterCount : 0,
      multiFrac: counts.alive > 0 ? multiCells / counts.alive : 0,
      totalBonds: Math.floor(totalBonds / 2),
      maxGeneration: maxGen,
      nutrientTotal: counts.nutrient,
      organicsTotal: counts.organics,
      coralTotal: counts.coral,
      totalMatter,
      matterResidual: counts.total - totalMatter,
      meanO2: o2Sum / GSIZE,
      roleCounts,
      roleEntropy,
      births: Math.max(0, cnts[0] ?? 0),
      deaths: Math.max(0, cnts[1] ?? 0),
      bites: Math.max(0, cnts[2] ?? 0),
      calcifications: Math.max(0, cnts[3] ?? 0),
    };
  }

  let latestMetrics = computeMetricsFromMirror(new Int32Array(4));
  history.push({
    tick: 0,
    aliveCells: latestMetrics.aliveCells,
    clusterCount: latestMetrics.clusterCount,
    maxClusterSize: latestMetrics.maxClusterSize,
    multiFrac: latestMetrics.multiFrac,
    coralMass: latestMetrics.coralTotal,
    meanO2: latestMetrics.meanO2,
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
      simU32[11] = 0;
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
    }
  }

  function render(opts: {
    lens: GenesisLens;
    camX: number;
    camY: number;
    camZoom: number;
    selectedLineage: number;
    selectedCell: number;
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

      cpuMirror.tick = tick;
      latestMetrics = computeMetricsFromMirror(cnts);
      history.push({
        tick: latestMetrics.tick,
        aliveCells: latestMetrics.aliveCells,
        clusterCount: latestMetrics.clusterCount,
        maxClusterSize: latestMetrics.maxClusterSize,
        multiFrac: latestMetrics.multiFrac,
        coralMass: latestMetrics.coralTotal,
        meanO2: latestMetrics.meanO2,
        roleCounts: [...latestMetrics.roleCounts] as [number, number, number, number, number, number],
      });
      if (history.length > 200) history.shift();
      return latestMetrics;
    } finally {
      syncing = false;
    }
  }

  function pickCellAt(wx: number, wy: number, maxDist = 30): number {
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

  function mutateCluster(rootCell: number, mode: "muscle" | "radial" | "armor" | "hunter" | "anoxic"): boolean {
    const cl = inspectClusterAtCell(cpuMirror, rootCell);
    if (!cl) return false;
    const g = { ...cl.genome };
    if (mode === "muscle") {
      g.muscleAmp = Math.min(1, g.muscleAmp + 0.35);
      g.cleaveAngleDeg = 12;
      g.adhesionProb = 0.95;
      g.tipRole = 1;
      g.interiorRole = 1;
    } else if (mode === "radial") {
      g.cleaveAngleDeg = 108;
      g.maxBonds = 5;
      g.adhesionProb = 0.95;
      g.symmetryMirror = true;
      g.muscleAmp = 0.85;
      g.phaseLag = 0.25;
    } else if (mode === "armor") {
      g.baseRole = 4;
      g.interiorRole = 4;
      g.adhesionProb = 0.92;
      g.maxBonds = 5;
    } else if (mode === "hunter") {
      g.baseRole = 2;
      g.tipRole = 2;
      g.muscleAmp = 0.95;
      g.phaseLag = 0.9;
    } else if (mode === "anoxic") {
      g.anoxicRole = 3;
      g.baseRole = 3;
      g.interiorRole = 3;
    }
    const clampI = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));
    const g0 =
      (clampI(g.cleaveAngleDeg / 12, 0, 15) |
        (clampI(g.adhesionProb * 15, 0, 15) << 4) |
        (clampI(g.maxBonds - 1, 0, 5) << 8) |
        ((g.symmetryMirror ? 1 : 0) << 11) |
        (clampI(g.muscleAmp * 15, 0, 15) << 12) |
        (clampI(((g.muscleFreq - 0.06) / 0.22) * 15, 0, 15) << 16) |
        (clampI(((g.phaseLag / 1.45 + 1) * 0.5) * 15, 0, 15) << 20) |
        ((g.kinKey & 255) << 24)) >>>
      0;
    const g1 =
      ((g.baseRole % 6) |
        ((g.interiorRole % 6) << 3) |
        ((g.anoxicRole % 6) << 6) |
        ((g.tipRole % 6) << 9) |
        (clampI(((g.divEnergy - 115) / 95) * 15, 0, 15) << 12) |
        (clampI(g.morphSecretion * 15, 0, 15) << 16)) >>>
      0;
    const patch = new Uint32Array([g0, g1, g0 ^ 0x51a7c3, g1 ^ 0x9b42e1]);
    for (const c of cl.cellIndices) {
      // ONLY patch genome (never write info.x alive bit — prevents resurrecting a cell that died since snapshot!)
      cpuMirror.genome.set(patch, c * 4);
      const cellByteOff = c * CELL_STRIDE_F32 * 4;
      device.queue.writeBuffer(cellsBuf, cellByteOff + 12 * 4, patch);
    }
    return true;
  }

  return {
    isWebGPU: true,
    seed,
    preset,
    totalMatter,
    history,
    step,
    render,
    syncSnapshot,
    pickCellAt,
    inspectCluster,
    mutateCluster,
    setMutationScale(s: number) { mutationScale = s; },
    setLightOverride(l: number) { lightOverride = l; },
    getLatestMetrics() { return latestMetrics; },
    resize(w: number, h: number) {
      canvas.width = Math.max(1, Math.round(w));
      canvas.height = Math.max(1, Math.round(h));
      context.configure({ device, format, alphaMode: "premultiplied" });
    },
    destroy() {
      destroyed = true;
      device.destroy();
    },
  };
}

export { WORLD_W, WORLD_H };
