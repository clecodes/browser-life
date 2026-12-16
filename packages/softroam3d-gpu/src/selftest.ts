/**
 * Soft Roam 3D on WebGPU: the WGSL helpers run on the device against their TypeScript originals (int.ts and the
 * kernel's small pure helpers), on edge values (0, 1, -1, INT_MIN, INT_MAX, 0xffffffff, zero divisors) and hashed draws.
 */

import {
  angle10, defaultRoam3dConfig, iabs, idiv, isqrt32, lerp10, nearSq, pairHash, pitchOf, roam3dDims, roam3dParams,
  r3WearThreshold, roamHash, shiftFor, sin10, udiv, umod, unitQ14, wrapDelta,
} from '@bl/softroam3d-ref';
import { factorGroups, MAX_WORKGROUPS_PER_DIM } from './passes.ts';
import { BINDINGS, packParams, prelude, scratchLayout } from './wgsl.ts';

/** unitQ14 of the kernel, component k (0 at zero length, as the WGSL vec4), on a delta shifted right by a & 31 etc. */
const unitOut = new Int32Array(3);
function unitK(a: number, b: number, c: number, k: number): number {
  unitOut.fill(0);
  unitQ14((a | 0) >> (a & 31), (b | 0) >> (b & 31), (c | 0) >> (c & 31), unitOut);
  return unitOut[k];
}
const UNIT_ARGS = 'ia >> (a & 31u), ib >> (b & 31u), ic >> (c & 31u)';

const TESTS: readonly [string, string, (a: number, b: number, c: number) => number][] = [
  ['roamHash', 'roamHash(a, b, c, 7u)', (a, b, c) => roamHash(a, b, c, 7)],
  ['pairHash', 'pairHash(a, b, c, 9u, 50u)', (a, b, c) => pairHash(a, b, c, 9, 50)],
  ['isqrt32', 'isqrt32(a)', (a) => isqrt32(a)],
  ['idiv', 'bitcast<u32>(idiv(ia, ib))', (a, b) => idiv(a | 0, b | 0)],
  ['udiv', 'udiv(a, b)', (a, b) => udiv(a, b)],
  ['umod', 'umod(a, b)', (a, b) => umod(a, b)],
  ['iabs', 'iabs(ia)', (a) => iabs(a | 0)],
  ['sin10', 'bitcast<u32>(sin10(ia))', (a) => sin10(a | 0)],
  ['angle10', 'bitcast<u32>(angle10(ia, ib))', (a, b) => angle10(a | 0, b | 0)],
  ['pitchOf', 'bitcast<u32>(pitchOf(ia & 0x7fffffff, ib))', (a, b) => pitchOf((a | 0) & 0x7fffffff, b | 0)],
  ['shiftFor', 'shiftFor(ia, ib, ic)', (a, b, c) => shiftFor(a | 0, b | 0, c | 0)],
  ['nearSq', 'nearSq(ia >> (a & 15u), ib >> (b & 15u), ic >> (c & 15u))', (a, b, c) => nearSq((a | 0) >> (a & 15), (b | 0) >> (b & 15), (c | 0) >> (c & 15))],
  ['lerp10', 'bitcast<u32>(lerp10(i32(a & 0xfffffu), i32(b & 0xfffffu), i32(c % 1025u)))', (a, b, c) => lerp10(a & 0xfffff, b & 0xfffff, (c >>> 0) % 1025)],
  ['wrapD', 'bitcast<u32>(wrapD(ia & MASK, ib & MASK))', (a, b) => wrapDelta(a & (32768 - 1), b & (32768 - 1), 32768)],
  ['unitQ14.x', `bitcast<u32>(unitQ14(${UNIT_ARGS}).x)`, (a, b, c) => unitK(a, b, c, 0)],
  ['unitQ14.y', `bitcast<u32>(unitQ14(${UNIT_ARGS}).y)`, (a, b, c) => unitK(a, b, c, 1)],
  ['wearThreshold', 'wearThreshold((a >> 1u) | 1u, (b % 4u) + 1u, c % 5u)', (a, b, c) => r3WearThreshold(((a >>> 1) | 1) >>> 0, ((b >>> 0) % 4) + 1, (c >>> 0) % 5)],
  ['wearThreshold.max', 'wearThreshold(0x80000000u, (b % 4u) + 1u, c % 5u)', (a, b, c) => r3WearThreshold(0x80000000, ((b >>> 0) % 4) + 1, (c >>> 0) % 5)],
  ['unitQ14.z', `bitcast<u32>(unitQ14(${UNIT_ARGS}).z)`, (a, b, c) => unitK(a, b, c, 2)],
];

const EDGE = [0, 1, 2, 3, 15, 16, 17, 255, 256, 1023, 1024, 16382, 16383, 16384, 65535, 65536, 0x7fffffff, 0x80000000, 0x80000001, 0xfffffffe, 0xffffffff, 0xffff0001, 0x3fffffff];

/** Results one draw adds (a triple, one result per helper), and the edge triples every run has. */
const PER_DRAW = TESTS.length;
const EDGE_TRIPLES = EDGE.length * EDGE.length;

/**
 * Returns how many results were compared and every mismatch. `draws` is a whole number >= 0, and workgroups wrap into
 * 2D automatically past `maxComputeWorkgroupsPerDimension` (checked against a 2D grid limit before allocating anything).
 * Every buffer it makes is destroyed on every path out.
 */
export async function helperSelfTest(device: GPUDevice, draws = 4096): Promise<{ checked: number; failures: string[] }> {
  if (typeof draws !== 'number' || !Number.isSafeInteger(draws) || draws < 0) {
    throw new RangeError(`helperSelfTest: draws must be a whole number >= 0, not ${String(draws)}`);
  }
  const M = EDGE_TRIPLES + draws;
  const n = M * PER_DRAW;
  const outBytes = n * 4;
  const maxBind = typeof device.limits?.maxStorageBufferBindingSize === 'number'
    ? device.limits.maxStorageBufferBindingSize
    : 134_217_728;
  const maxBuf = typeof device.limits?.maxBufferSize === 'number'
    ? device.limits.maxBufferSize
    : 268_435_456;
  if (outBytes > maxBind || outBytes > maxBuf) {
    throw new RangeError(
      `helperSelfTest: ${draws} draws need a ${outBytes}-byte output buffer, past device limit (binding ${maxBind}, buffer ${maxBuf})`,
    );
  }
  const totalGroups = Math.ceil(n / 64);
  const maxDim = typeof device.limits?.maxComputeWorkgroupsPerDimension === 'number'
    ? device.limits.maxComputeWorkgroupsPerDimension
    : MAX_WORKGROUPS_PER_DIM;
  const [gx, gy] = factorGroups(totalGroups, maxDim);
  if (gy > maxDim) {
    throw new RangeError(`helperSelfTest: ${draws} draws need ${totalGroups} workgroups, past 2D limit ${maxDim}x${maxDim}`);
  }
  const cfg = { ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024 };
  const d = roam3dDims(cfg);
  const lay = scratchLayout(d);
  // Inputs: every edge triple pairing, then hashed draws (some shifted small), written directly into the upload array.
  const inputs = new Uint32Array(M * 3);
  let pos = 0;
  for (const a of EDGE) {
    for (const b of EDGE) {
      inputs[pos++] = a >>> 0;
      inputs[pos++] = b >>> 0;
      inputs[pos++] = EDGE[(a + b) % EDGE.length] >>> 0;
    }
  }
  let h = 12345;
  for (let k = 0; k < draws; k++) {
    h = roamHash(1, k, h, 3);
    const a = h >>> (k % 32), b = roamHash(2, k, h, 4) >>> ((k * 7) % 32), c = roamHash(3, k, h, 5) >>> ((k * 13) % 32);
    inputs[pos++] = k & 1 ? a : -a >>> 0;
    inputs[pos++] = k & 2 ? b : -b >>> 0;
    inputs[pos++] = k & 4 ? c : -c >>> 0;
  }
  const idxExpr = gy === 1 ? 'gid.x' : `gid.y * ${gx * 64}u + gid.x`;
  const code = `${prelude(d, lay)}
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = ${idxExpr};
  if (i >= ${M * TESTS.length}u) { return; }
  let t = i / ${M}u;
  let k = i % ${M}u;
  let a = SN0[3u * k]; let b = SN0[3u * k + 1u]; let c = SN0[3u * k + 2u];
  let ia = bitcast<i32>(a); let ib = bitcast<i32>(b); let ic = bitcast<i32>(c);
  var r = 0u;
  switch (t) {
${TESTS.map(([, w], j) => `    case ${j}u: { r = ${w}; }`).join('\n')}
    default: { }
  }
  SN1[i] = r;
}`;
  void BINDINGS;
  const module = device.createShaderModule({ code });
  const info = await module.getCompilationInfo?.();
  const errs = info?.messages.filter((m) => m.type === 'error') ?? [];
  if (errs.length) throw new Error(`helper self-test does not compile: ${errs.map((e) => `${e.lineNum}: ${e.message}`).join('; ')}`);
  const pipe = await device.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint: 'main' } });
  const made: GPUBuffer[] = [];
  const buffer = (desc: GPUBufferDescriptor): GPUBuffer => { const b = device.createBuffer(desc); made.push(b); return b; };
  let got: Uint32Array;
  try {
    const pb = buffer({ size: packParams(roam3dParams(cfg)).byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(pb, 0, packParams(roam3dParams(cfg)));
    const inb = buffer({ size: inputs.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(inb, 0, inputs);
    const outb = buffer({ size: outBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    const rb = buffer({ size: outBytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const bg = device.createBindGroup({
      layout: pipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: pb } },
        { binding: 7, resource: { buffer: inb } },
        { binding: 8, resource: { buffer: outb } },
      ],
    });
    const enc = device.createCommandEncoder();
    const pass = enc.beginComputePass();
    pass.setPipeline(pipe);
    pass.setBindGroup(0, bg);
    if (gy === 1) pass.dispatchWorkgroups(gx);
    else pass.dispatchWorkgroups(gx, gy, 1);
    pass.end();
    enc.copyBufferToBuffer(outb, 0, rb, 0, n * 4);
    device.queue.submit([enc.finish()]);
    await rb.mapAsync(GPUMapMode.READ);
    got = new Uint32Array(rb.getMappedRange().slice(0));
    rb.unmap();
  } finally {
    for (const b of made) b.destroy();
  }
  const failures: string[] = [];
  for (let t = 0; t < TESTS.length; t++) {
    for (let k = 0; k < M; k++) {
      const [a, b, c] = [inputs[3 * k], inputs[3 * k + 1], inputs[3 * k + 2]];
      const want = TESTS[t][2](a, b, c) >>> 0;
      const g = got[t * M + k];
      if (g !== want) failures.push(`${TESTS[t][0]}(${a}, ${b}, ${c}): cpu ${want | 0} gpu ${g | 0}`);
    }
  }
  return { checked: n, failures };
}
