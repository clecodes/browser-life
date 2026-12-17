// Dispatch independent single-tile worlds on z. Only storage addresses vary by
// lane. All local cell numbers, random draws, world constants and math stay intact.
import {
  CELL_CHANNELS,
  EVENT_WORDS,
  GENOME_CHANNELS,
  LEDGER,
  LEDGER_WORDS,
  ROLE_WORDS,
  type WorldState,
} from "@bl/schema";
import {
  affinityBlock,
  affinityShader,
  flowShader,
  reactShader,
  tickShader,
  transportShader,
  WG,
} from "@bl/sim-gpu";
export async function batch(
  device: GPUDevice,
  start: WorldState[],
  pairs: number[][],
) {
  const cfg = start[0].cfg, n = cfg.tileW * cfg.tileH, count = start.length;
  if (
    cfg.tilesX !== 1 || cfg.tilesY !== 1 || cfg.mutRate !== 0 ||
    cfg.tileW !== cfg.tileH ||
    start.some((s) =>
      JSON.stringify(s.cfg) !== JSON.stringify(cfg) || s.step !== start[0].step
    )
  ) throw Error("incompatible batch");
  const C = n * CELL_CHANNELS, G = n * GENOME_CHANNELS, L = LEDGER_WORDS;
  const stride: Record<string, number> = {
    cells: C,
    genome: G,
    cellsOut: C,
    genomeOut: G,
    U: n,
    disp: n,
    ledger: L,
    ctrl: L,
    events: cfg.eventCap * EVENT_WORDS,
    roles: n * ROLE_WORDS,
  };
  function isolate(src: string, id: string) {
    for (const [, name] of src.matchAll(/var<storage,[^>]+> (\w+):/g)) {
      if (!stride[name]) throw Error(name);
      src = src.replaceAll(
        new RegExp("\\b" + name + "\\[", "g"),
        name + "[laneId * " + stride[name] + "u + ",
      );
    }
    return "var<private> laneId: u32;\n" +
      src.replace(/fn main\([^{]+\{/, (m) => m + "\n laneId = " + id + ".z;");
  }
  device.pushErrorScope("validation");
  const buffers: GPUBuffer[] = [];
  function alloc(words: number) {
    const b = device.createBuffer({
      size: 4 * count * words,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC |
        GPUBufferUsage.COPY_DST,
    });
    buffers.push(b);
    return b;
  }
  const c = alloc(C),
    tmp = alloc(C),
    g = [alloc(G), alloc(G)],
    u = alloc(n),
    disp = alloc(n),
    ledger = alloc(L),
    events = alloc(stride.events),
    roles = alloc(stride.roles),
    diff = alloc(1);
  const q = device.queue;
  start.forEach((s, i) => {
    q.writeBuffer(c, 4 * i * C, s.cells as BufferSource);
    for (const b of g) q.writeBuffer(b, 4 * i * G, s.genome as BufferSource);
    const words = new Uint32Array(L);
    const put = (k: number, x: bigint) => {
      words[k] = Number(x & 0xffffffffn);
      words[k + 1] = Number(x >> 32n);
    };
    put(LEDGER.LIGHT_LO, s.lightIn);
    put(LEDGER.HEAT_LO, s.heatOut);
    words[LEDGER.STEP] = s.step;
    s.flux.forEach((x, j) => put(LEDGER.FLUX + 2 * j, x));
    q.writeBuffer(ledger, 4 * i * L, words);
  });
  q.writeBuffer(diff, 0, new Uint32Array(count).fill(0xffffffff));
  const size = cfg.tileW / WG;
  async function pass(
    src: string,
    bind: (p: number) => GPUBuffer[],
    xy = size,
    z = count,
  ) {
    const mod = device.createShaderModule({ code: src });
    const pipe = await device.createComputePipelineAsync({
      layout: "auto",
      compute: { module: mod, entryPoint: "main" },
    });
    const groups = [0, 1].map((p) =>
      device.createBindGroup({
        layout: pipe.getBindGroupLayout(0),
        entries: bind(p).map((buffer, binding) => ({
          binding,
          resource: { buffer },
        })),
      })
    );
    return (ps: GPUComputePassEncoder, p: number) => {
      ps.setPipeline(pipe);
      ps.setBindGroup(0, groups[p]);
      ps.dispatchWorkgroups(xy, xy, z);
    };
  }
  // Compare all physical channels and the complete ledger at step zero of each
  // branch and after every tick. Save the earliest mismatching absolute step.
  const compare = !pairs.length ? () => {} : await pass(
    `
 @group(0) @binding(0) var<storage, read> c: array<u32>;
 @group(0) @binding(1) var<storage, read> l: array<u32>;
 @group(0) @binding(2) var<storage, read_write> first: array<atomic<u32>>;
 @compute @workgroup_size(8,8)
 fn main(@builtin(global_invocation_id) gid: vec3<u32>){
 let i=gid.x+gid.y*${cfg.tileW}u;
 let a=array<u32,${pairs.length}>(${pairs.map((x) => x[0] + "u")})[gid.z];
 let b=array<u32,${pairs.length}>(${pairs.map((x) => x[1] + "u")})[gid.z];
 var mismatch=false;
 for(var j=i;j<${C}u;j+=${n}u){if(c[a*${C}u+j]!=c[b*${C}u+j]){mismatch=true;}}
 if(i<${L}u && l[a*${L}u+i]!=l[b*${L}u+i]){mismatch=true;}
 if(mismatch){atomicMin(&first[gid.z],l[a*${L}u+${LEDGER.STEP}u]);}
 }`,
    () => [c, ledger, diff],
    size,
    pairs.length,
  );
  const steps = await Promise.all([
    pass(
      isolate(affinityShader(cfg), "wid"),
      (p) => [c, g[p], u],
      size / affinityBlock(cfg),
    ),
    pass(isolate(flowShader(cfg), "gid"), (p) => [c, g[p], u, disp]),
    pass(
      isolate(transportShader(cfg), "gid"),
      (p) => [c, g[p], disp, tmp, g[1 - p], ledger],
    ),
    pass(
      isolate(reactShader(cfg), "gid"),
      (p) => [tmp, g[1 - p], u, c, ledger, events, roles],
    ),
    pass(
      isolate(
        tickShader().replace(
          "fn main()",
          "fn main(@builtin(global_invocation_id) gid: vec3<u32>)",
        ),
        "gid",
      ),
      () => [ledger],
      1,
    ),
    ...(pairs.length ? [compare] : []),
  ]);
  let t = 0;
  const err = await device.popErrorScope();
  if (err) throw Error(err.message);
  // Transfer only the lineage/parameter head at intermediate censuses.
  async function read(b: GPUBuffer, head = false) {
    const bytes = head ? 4 * n * 4 * count : b.size;
    const out = device.createBuffer({
      size: bytes,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    });
    const enc = device.createCommandEncoder();
    if (head) {
      for (let i = 0; i < count; i++) {
        enc.copyBufferToBuffer(b, i * G * 4, out, i * n * 16, n * 16);
      }
    } else enc.copyBufferToBuffer(b, 0, out, 0, bytes);
    q.submit([enc.finish()]);
    await out.mapAsync(GPUMapMode.READ);
    const arr = new Uint32Array(out.getMappedRange().slice(0));
    out.unmap();
    out.destroy();
    return arr;
  }
  return {
    async run(k: number) {
      while (k > 0) {
        const chunk = Math.min(k, 50);
        const enc = device.createCommandEncoder();
        const ps = enc.beginComputePass();
        if (!t) compare(ps, 0);
        for (let j = 0; j < chunk; j++, t++) {
          for (const dispatch of steps) dispatch(ps, t % 2);
        }
        ps.end();
        q.submit([enc.finish()]);
        k -= chunk;
        if (t % 250 === 0) await q.onSubmittedWorkDone();
      }
    },
    async snapshots(full: boolean) {
      const [cells, genes, led] = await Promise.all([
        read(c),
        read(g[t % 2], !full),
        read(ledger),
      ]);
      return start.map((s, i) => {
        const l = led.subarray(i * L, (i + 1) * L);
        if (
          l[LEDGER.STEP] !== s.step + t || l[LEDGER.FLAGS] || l[LEDGER.EVENTS]
        ) throw Error("bad ledger");
        const get = (j: number) => BigInt(l[j]) + (BigInt(l[j + 1]) << 32n);
        const stride = full ? G : 4 * n;
        const genome = genes.subarray(i * stride, (i + 1) * stride);
        return {
          ...s,
          step: s.step + t,
          cells: cells.subarray(i * C, (i + 1) * C),
          genome,
          lightIn: get(0),
          heatOut: get(2),
          flux: s.flux.map((_, j) => get(LEDGER.FLUX + 2 * j)),
        };
      });
    },
    async finish() {
      const values = await read(diff);
      for (const b of buffers) b.destroy();
      return pairs.map((_, i) => values[i] === 0xffffffff ? null : values[i]);
    },
  };
}
