/**
 * Vascularized Coacervate Tissue ("3 + 1") — WebGPU Compute Runner.
 *
 * Bit-for-bit twin of `TissueSim` (`kernel.ts`) on any WebGPU host (Deno native wgpu,
 * Chrome/Safari/Firefox WebGPU). Uses 5 storage buffers + 1 uniform buffer.
 */

import {
  packTissueParams,
  TISSUE_PHASES,
  type PackedTissueParams,
  type TissueConfig,
  type TissueSim,
} from './kernel.ts';
import type { TissueSnapshot } from './observe.ts';
import { TISSUE_SHADER_WGSL, TISSUE_WG } from './shaders.ts';

export class TissueGpuSim {
  readonly device: GPUDevice;
  readonly cfg: TissueConfig;
  readonly p: PackedTissueParams;
  readonly nTiles: number;
  private readonly wgCount: number;
  private readonly stateWords: number;
  private readonly flowWords: number;

  private readonly paramsBuf: GPUBuffer;
  private readonly stepBuf: GPUBuffer;
  private readonly stateBuf: GPUBuffer;
  private readonly state2Buf: GPUBuffer;
  private readonly scratchBuf: GPUBuffer;
  private readonly flowBuf: GPUBuffer;

  private readonly stageStep: GPUBuffer;
  private readonly stageState: GPUBuffer;
  private readonly stageFlow: GPUBuffer;

  private readonly pFlowCond: GPUComputePipeline;
  private readonly pFlowRed: GPUComputePipeline;
  private readonly pFlowBlack: GPUComputePipeline;
  private readonly pFlowFlux: GPUComputePipeline;
  private readonly pFlowShear: GPUComputePipeline;
  private readonly p0Tick: GPUComputePipeline;
  private readonly p1Chem: GPUComputePipeline;
  private readonly p2Mu: GPUComputePipeline;
  private readonly p3Flux: GPUComputePipeline;
  private readonly p4Apply: GPUComputePipeline;
  private readonly p5Copy: GPUComputePipeline;
  private readonly bindGroup: GPUBindGroup;

  stepCount = 0;

  constructor(device: GPUDevice, cfg: TissueConfig) {
    this.device = device;
    this.cfg = cfg;
    this.p = packTissueParams(cfg);
    this.nTiles = this.p.width * this.p.height;
    this.wgCount = Math.ceil(this.nTiles / TISSUE_WG);
    // state: A (N), F (N), W (5N), G (N) = 8N u32s
    this.stateWords = (3 + TISSUE_PHASES) * this.nTiles;
    // flow: pressure, gE, gS, fluxE, fluxS, shear = 6N i32s
    this.flowWords = 6 * this.nTiles;

    const stateBytes = this.stateWords * 4;
    const scratchBytes = 19 * this.nTiles * 4;
    const flowBytes = this.flowWords * 4;
    const rwUsage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST;
    const scratchUsage = GPUBufferUsage.STORAGE;
    const stageUsage = GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ;

    // 36 scalar u32s + 6 * 8 vec4 u32s (48) + 7 * 4 chiMat u32s (28) = 112 u32s (448 bytes, 16-byte aligned)
    const paramsArr = new Uint32Array(112);
    paramsArr.set([
      this.p.width,
      this.p.height,
      this.p.seed,
      this.p.kPackQ16,
      this.p.noiseQ8,
      this.p.diffAQ16,
      this.p.diffFQ16,
      this.p.kLightQ16,
      this.p.kCrossCoreQ16,
      this.p.kCrossShellQ16,
      this.p.kMortarQ16,
      this.p.kMortarJuncQ16,
      this.p.mCap,
      this.p.shearGateK,
      this.p.shearThresh,
      this.p.kErodeQ16,
      this.p.kWeatherQ16,
      this.p.mutSwitchU32,
      this.p.flowDrive,
      this.p.flowPeriod,
      this.p.flowUpdateEvery,
      this.p.flowRelaxSweeps,
      this.p.condOpen,
      this.p.condCell,
      this.p.condMortar,
      this.p.advectSolubleQ16,
      this.p.advectDropletQ16,
      this.p.budCohesionMin,
      this.p.pinK,
      this.p.evolveGenes,
      this.p.mutGeneU32,
      this.p.mutGeneStep,
      this.p.singleShell,
      0,
      0,
      0,
    ]);
    for (let m = 0; m < TISSUE_PHASES; m++) {
      paramsArr[36 + m] = this.p.bulkBQ16[m];
      paramsArr[44 + m] = this.p.kappa6Q16[m];
      paramsArr[52 + m] = this.p.mobQ16[m];
      paramsArr[60 + m] = this.p.diffWQ16[m];
      paramsArr[68 + m] = this.p.kSynQ16[m];
      paramsArr[76 + m] = this.p.kDegQ16[m];
    }
    for (let idx = 0; idx < TISSUE_PHASES * TISSUE_PHASES; idx++) {
      paramsArr[84 + idx] = this.p.chiQ16[idx];
    }

    this.paramsBuf = device.createBuffer({
      size: paramsArr.byteLength,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(this.paramsBuf, 0, paramsArr);

    this.stepBuf = device.createBuffer({ size: 4, usage: rwUsage });
    this.stateBuf = device.createBuffer({ size: stateBytes, usage: rwUsage });
    this.state2Buf = device.createBuffer({ size: stateBytes, usage: scratchUsage });
    this.scratchBuf = device.createBuffer({ size: scratchBytes, usage: scratchUsage });
    this.flowBuf = device.createBuffer({ size: flowBytes, usage: rwUsage });

    this.stageStep = device.createBuffer({ size: 4, usage: stageUsage });
    this.stageState = device.createBuffer({ size: stateBytes, usage: stageUsage });
    this.stageFlow = device.createBuffer({ size: flowBytes, usage: stageUsage });

    const module = device.createShaderModule({ code: TISSUE_SHADER_WGSL });
    const bgl = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
        { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
        { binding: 3, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
        { binding: 4, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
        { binding: 5, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
      ],
    });
    const layout = device.createPipelineLayout({ bindGroupLayouts: [bgl] });
    const mk = (entryPoint: string) => device.createComputePipeline({ layout, compute: { module, entryPoint } });

    this.pFlowCond = mk('flow_cond');
    this.pFlowRed = mk('flow_relax_red');
    this.pFlowBlack = mk('flow_relax_black');
    this.pFlowFlux = mk('flow_flux');
    this.pFlowShear = mk('flow_shear');
    this.p0Tick = mk('pass0_tick');
    this.p1Chem = mk('pass1_chem');
    this.p2Mu = mk('pass2_mu');
    this.p3Flux = mk('pass3_flux');
    this.p4Apply = mk('pass4_apply');
    this.p5Copy = mk('pass5_copy');

    this.bindGroup = device.createBindGroup({
      layout: bgl,
      entries: [
        { binding: 0, resource: { buffer: this.paramsBuf } },
        { binding: 1, resource: { buffer: this.stepBuf } },
        { binding: 2, resource: { buffer: this.stateBuf } },
        { binding: 3, resource: { buffer: this.state2Buf } },
        { binding: 4, resource: { buffer: this.scratchBuf } },
        { binding: 5, resource: { buffer: this.flowBuf } },
      ],
    });
  }

  uploadFromRef(ref: TissueSim): void {
    const N = this.nTiles;
    const packed = new Uint32Array(this.stateWords);
    packed.set(ref.A, 0);
    packed.set(ref.F, N);
    packed.set(ref.W, 2 * N);
    packed.set(ref.G, 7 * N);
    this.device.queue.writeBuffer(this.stateBuf, 0, packed);

    const flowPacked = new Int32Array(this.flowWords);
    flowPacked.set(ref.pressure, 0);
    flowPacked.set(ref.gE, N);
    flowPacked.set(ref.gS, 2 * N);
    flowPacked.set(ref.fluxE, 3 * N);
    flowPacked.set(ref.fluxS, 4 * N);
    for (let i = 0; i < N; i++) flowPacked[5 * N + i] = ref.shear[i] | 0;
    this.device.queue.writeBuffer(this.flowBuf, 0, flowPacked);

    this.stepCount = ref.stepCount >>> 0;
    this.device.queue.writeBuffer(this.stepBuf, 0, new Uint32Array([this.stepCount]));
  }

  private encodeFlowUpdate(enc: GPUCommandEncoder, sweeps: number): void {
    const dispatch = (pipe: GPUComputePipeline) => {
      const pass = enc.beginComputePass();
      pass.setPipeline(pipe);
      pass.setBindGroup(0, this.bindGroup);
      pass.dispatchWorkgroups(this.wgCount);
      pass.end();
    };
    dispatch(this.pFlowCond);
    if (this.p.flowDrive > 0) {
      for (let s = 0; s < sweeps; s++) {
        dispatch(this.pFlowRed);
        dispatch(this.pFlowBlack);
      }
      dispatch(this.pFlowFlux);
      dispatch(this.pFlowShear);
    }
  }

  stepBatch(steps: number): void {
    if (steps <= 0) return;
    const wg = this.wgCount;
    const p = this.p;
    const MAX_PER_ENC = 64;

    let rem = steps;
    while (rem > 0) {
      const chunk = rem > MAX_PER_ENC ? MAX_PER_ENC : rem;
      rem -= chunk;
      const enc = this.device.createCommandEncoder();

      for (let k = 0; k < chunk; k++) {
        const nextStep = (this.stepCount + 1) >>> 0;
        this.stepCount = nextStep;

        {
          const pass = enc.beginComputePass();
          pass.setPipeline(this.p0Tick);
          pass.setBindGroup(0, this.bindGroup);
          pass.dispatchWorkgroups(1);
          pass.end();
        }

        if (
          p.flowDrive > 0 &&
          (nextStep % p.flowUpdateEvery === 0 || (p.flowPeriod > 0 && nextStep % p.flowPeriod === 0))
        ) {
          this.encodeFlowUpdate(enc, p.flowRelaxSweeps);
        }

        for (const pipe of [this.p1Chem, this.p2Mu, this.p3Flux, this.p4Apply, this.p5Copy]) {
          const pass = enc.beginComputePass();
          pass.setPipeline(pipe);
          pass.setBindGroup(0, this.bindGroup);
          pass.dispatchWorkgroups(wg);
          pass.end();
        }
      }

      this.device.queue.submit([enc.finish()]);
    }
  }

  async readback(): Promise<TissueSnapshot & { readonly step: number }> {
    const enc = this.device.createCommandEncoder();
    enc.copyBufferToBuffer(this.stepBuf, 0, this.stageStep, 0, 4);
    enc.copyBufferToBuffer(this.stateBuf, 0, this.stageState, 0, this.stateWords * 4);
    enc.copyBufferToBuffer(this.flowBuf, 0, this.stageFlow, 0, this.flowWords * 4);
    this.device.queue.submit([enc.finish()]);

    await Promise.all([
      this.stageStep.mapAsync(GPUMapMode.READ),
      this.stageState.mapAsync(GPUMapMode.READ),
      this.stageFlow.mapAsync(GPUMapMode.READ),
    ]);

    const step = new Uint32Array(this.stageStep.getMappedRange())[0];
    const stateCopy = new Uint32Array(this.stageState.getMappedRange().slice(0));
    const flowCopy = new Int32Array(this.stageFlow.getMappedRange().slice(0));

    this.stageStep.unmap();
    this.stageState.unmap();
    this.stageFlow.unmap();

    const N = this.nTiles;
    const shear = new Uint32Array(N);
    for (let i = 0; i < N; i++) shear[i] = flowCopy[5 * N + i] >>> 0;

    return {
      step,
      width: this.p.width,
      height: this.p.height,
      A: stateCopy.subarray(0, N),
      F: stateCopy.subarray(N, 2 * N),
      W: stateCopy.subarray(2 * N, 7 * N),
      G: stateCopy.subarray(7 * N, 8 * N),
      pressure: flowCopy.subarray(0, N),
      fluxE: flowCopy.subarray(3 * N, 4 * N),
      fluxS: flowCopy.subarray(4 * N, 5 * N),
      shear,
    };
  }

  destroy(): void {
    this.paramsBuf.destroy();
    this.stepBuf.destroy();
    this.stateBuf.destroy();
    this.state2Buf.destroy();
    this.scratchBuf.destroy();
    this.flowBuf.destroy();
    this.stageStep.destroy();
    this.stageState.destroy();
    this.stageFlow.destroy();
  }
}
