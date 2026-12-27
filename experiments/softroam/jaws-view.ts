// Pictures for "jaws are heavy" (docs/softroam-2026-11-25/NOTE-3D-JAWS.md), drawn by the page's own renderer. Needs WebGPU.
//
//   deno run -A --no-lock experiments/softroam/jaws-view.ts crops <sweepDir> <mouthDrag> <outDir> [step]
//   deno run -A --no-lock experiments/softroam/jaws-view.ts film <seed> <mouthDrag> <fromStep> <frames> <outDir>
//
// crops: the blind sheet. The rule, fixed on 2026-12-22 before any sheet was made: seeds 1 to 4 at one step (24,000), bodies
// of 2 cells or more (a lone mouth and a lone plain cell are the same grey ball, so they are left out and counted
// apart), 5 hunters and 5 grazers a seed, those with the least hash of (seed, cid), 40 in all, in hashed order. Each is
// drawn alone (every other body removed), paint off, no food, from one fixed direction and distance. Writes sheet-d<drag>.png
// (numbered 1 to 40, row by row) and key-d<drag>.json. swim-d<drag>.png is the same bodies in the same order, each drawn
// four times where it was 0, 20, 40 and 60 steps on, from further back (a body that changed its cells stops there).
// Changed once, before any reader saw a sheet: at mouthDrag 128 seed 4 had no hunters left at step 24,000, so both arms
// use seeds 1 to 3, with 7, 7 and 6 of each kind.
// Changed once more, after a first scoring: the swim sheet first drew the same 40 bodies, and most grazers had broken up
// before the fourth moment, so a short track could mean either. It now takes only bodies that kept their cells through
// all four moments: 8 of each kind from seeds 1 and 2 (seed 3 without drag has no such grazer). The note gives both scores.
//
// film: two steps a frame, a close camera, paint on for the first half and off for the second; the same water throughout.
import { foundRoam3d, KIND_MOUTH, packRenderCells, R3_RENDER_STRIDE, roam3dConfigForWorld, roam3dDims, roam3dWorldPreset, roamHash, type Roam3dDims } from '@bl/softroam3d-ref';
import { Roam3dCamera } from '../../apps/lab/src/softroam3d/camera.ts';
import { createRoam3dRenderer, type Roam3dRenderOpts } from '../../apps/lab/src/softroam3d/render.ts';
import { unwrap } from './jaws.ts';
import { createRoam3dBufferSource } from '../../apps/lab/src/softroam3d/source.ts';
import { roam3dPageConfig } from '../../apps/lab/src/softroam3d/worker-protocol.ts';

// deno-lint-ignore no-explicit-any
declare const Deno: any;

async function painter(dims: Roam3dDims, W: number, H: number) {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) throw new Error('no WebGPU adapter');
  const device = await adapter.requestDevice();
  const source = createRoam3dBufferSource(device, dims);
  const renderer = createRoam3dRenderer(device, null, 'rgba8unorm', source);
  const tex = device.createTexture({ size: [W, H], format: 'rgba8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
  const row = Math.ceil((W * 4) / 256) * 256;
  const buf = device.createBuffer({ size: row * H, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  return {
    source,
    async draw(cam: Roam3dCamera, opts: Omit<Roam3dRenderOpts, 'target'>): Promise<Uint8Array> {
      renderer.render(cam, { target: tex, still: true, ...opts });
      const enc = device.createCommandEncoder();
      enc.copyTextureToBuffer({ texture: tex }, { buffer: buf, bytesPerRow: row }, [W, H]);
      device.queue.submit([enc.finish()]);
      await buf.mapAsync(GPUMapMode.READ);
      const all = new Uint8Array(buf.getMappedRange());
      const out = new Uint8Array(W * H * 4);
      for (let y = 0; y < H; y++) out.set(all.subarray(y * row, y * row + W * 4), y * W * 4);
      buf.unmap();
      return out;
    },
  };
}

/** Run ffmpeg over raw RGBA frames. */
async function ffmpeg(args: string[], frames: AsyncIterable<Uint8Array> | Iterable<Uint8Array>): Promise<void> {
  const p = new Deno.Command('ffmpeg', { args: ['-y', '-loglevel', 'error', ...args], stdin: 'piped' }).spawn();
  const w = p.stdin.getWriter();
  for await (const f of frames) await w.write(f);
  await w.close();
  if (!(await p.status).success) throw new Error('ffmpeg failed');
}

const S = R3_RENDER_STRIDE;

async function crops(dir: string, drag: number, out: string, step: number): Promise<void> {
  const dims = roam3dDims(roam3dConfigForWorld('tank', 1));
  const N = 200;
  const p = await painter(dims, N, N);
  p.source.uploadFloor(new Uint32Array(dims.floorCount));
  p.source.uploadWater(new Uint32Array(dims.fieldCount));
  type Pick = { seed: number; id: number; hunter: boolean; n: number; mouths: number; order: number; cells: Int32Array; swim: Int32Array; held: number };
  const picks: Record<'sheet' | 'swim', Pick[]> = { sheet: [], swim: [] };
  const pool: Record<string, unknown>[] = [];
  for (const [seed, take] of [[1, 7], [2, 7], [3, 6]]) {
    const read = (at: number) => {
      const raw = Deno.readFileSync(`${dir}/s${seed}-d${drag}-${at}.cells`) as Uint8Array;
      const cells = new Int32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
      const bodies = new Map<number, number[]>();
      for (let s = 0; s < dims.cap; s++) if (cells[s * S + 3] & 1) { const r = cells[s * S + 6]; const g = bodies.get(r); if (g) g.push(s); else bodies.set(r, [s]); }
      return { cells, bodies };
    };
    const { cells, bodies } = read(step);
    const later = [20, 40, 60].map((k) => read(step + k));
    const all = [...bodies].map(([r, slots]) => {
      const one = new Int32Array(cells.length);
      // The body is moved to the middle of the tank (whole-body shift, short way round the wrap), so every crop has the same light.
      const half = dims.spanXZ >> 1;
      const near = (v: number): number => ((v + half + dims.spanXZ * 2) % dims.spanXZ) - half;
      const place = (c: Int32Array): number[][] => {
        const o = unwrap(slots, (s) => c[s * S], (s) => c[s * S + 2], (s) => [c[s * S + 5]], dims.spanXZ);
        const [rx, rz] = o.get(r)!;
        return slots.map((s) => [o.get(s)![0] - rx, c[s * S + 1] - c[r * S + 1], o.get(s)![1] - rz]);
      };
      const at = place(cells);
      const mid = [0, 1, 2].map((k) => Math.round(at.reduce((a, v) => a + v[k], 0) / at.length));
      slots.forEach((s, i) => {
        one.set(cells.subarray(s * S, s * S + S), s * S);
        one[s * S] = half + at[i][0] - mid[0]; one[s * S + 1] = (dims.spanY >> 1) + at[i][1] - mid[1]; one[s * S + 2] = half + at[i][2] - mid[2];
      });
      // The same body at the later moments, in spare slots, moved by the same shift.
      const swim = one.slice();
      let free = 0, held = 0, room = dims.cap - slots.length;
      for (const l of later) {
        const now = l.bodies.get(r);
        if (room < slots.length || !now || now.length !== slots.length || slots.some((s) => l.cells[s * S + 7] !== cells[s * S + 7] || l.cells[s * S + 6] !== r)) break;
        held++; room -= slots.length;
        const off = place(l.cells), to = new Map<number, number>();
        const go = [near(l.cells[r * S] - cells[r * S]), l.cells[r * S + 1] - cells[r * S + 1], near(l.cells[r * S + 2] - cells[r * S + 2])];
        for (const s of slots) { while (swim[free * S + 3] !== 0) free++; to.set(s, free); swim[free * S + 3] = 1; }
        slots.forEach((s, i) => {
          const t = to.get(s)! * S, m = l.cells[s * S + 5];
          swim.set(l.cells.subarray(s * S, s * S + S), t);
          swim[t] = half + off[i][0] - mid[0] + go[0]; swim[t + 1] = (dims.spanY >> 1) + off[i][1] - mid[1] + go[1]; swim[t + 2] = half + off[i][2] - mid[2] + go[2];
          swim[t + 5] = m >= 0 ? to.get(m) ?? -1 : -1; swim[t + 6] = to.get(r)!;
        });
      }
      const mouths = slots.filter((s) => ((cells[s * S + 3] >> 8) & 255) === KIND_MOUTH).length;
      const id = cells[r * S + 7];
      return { seed, id, hunter: mouths > 0, n: slots.length, mouths, order: roamHash(seed, 0, id, 900), cells: one, swim, held };
    });
    for (const hunter of [true, false]) {
      const of = all.filter((b) => b.hunter === hunter);
      const ok = of.filter((b) => b.n >= 2).sort((a, b) => a.order - b.order);
      const whole = ok.filter((b) => b.held === 3);
      pool.push({ seed, hunter, bodies: of.length, lone: of.length - ok.length, whole: whole.length });
      if (ok.length < take) throw new Error(`seed ${seed}: only ${ok.length} ${hunter ? 'hunters' : 'grazers'} of 2 cells or more; the sheet needs ${take} of each`);
      picks.sheet.push(...ok.slice(0, take));
      if (seed < 3) {
        if (whole.length < 8) throw new Error(`seed ${seed}: only ${whole.length} ${hunter ? 'hunters' : 'grazers'} kept their cells for all four moments; the swim sheet needs 8 of each`);
        picks.swim.push(...whole.slice(0, 8));
      }
    }
  }
  for (const v of Object.values(picks)) v.sort((a, b) => roamHash(7, 0, a.id, 901 + a.seed) - roamHash(7, 0, b.id, 901 + b.seed));
  const cam = new Roam3dCamera('oblique', dims);
  const cols = 8;
  Deno.mkdirSync(out, { recursive: true });
  for (const [kind, dist] of [['sheet', 0.07], ['swim', 0.13]] as const) {
  cam.dist = dist;
  const rows = Math.ceil(picks[kind].length / cols);
  const sheet = new Uint8Array(cols * N * rows * N * 4).fill(255);
  for (const [i, b] of picks[kind].entries()) {
    p.source.uploadCells(kind === 'sheet' ? b.cells : b.swim);
    const px = await p.draw(cam, { paint: false, haze: 0, glass: false, skin: 0.6, time: 0 });
    const ox = (i % cols) * N, oy = Math.floor(i / cols) * N;
    for (let y = 1; y < N - 1; y++) sheet.set(px.subarray((y * N + 1) * 4, (y * N + N - 1) * 4), ((oy + y) * cols * N + ox + 1) * 4);
  }
  // No text filter in every ffmpeg build: the reader is told the crops are numbered row by row.
  await ffmpeg(['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${cols * N}x${rows * N}`, '-i', '-', '-frames:v', '1', `${out}/${kind}-d${drag}.png`], [sheet]);
  Deno.writeTextFileSync(`${out}/key-${kind}-d${drag}.json`, JSON.stringify({ drag, step, pool, key: picks[kind].map((b, i) => ({ i: i + 1, seed: b.seed, id: b.id, hunter: b.hunter, n: b.n, mouths: b.mouths })) }, null, 1));
  }
  console.log(JSON.stringify(pool));
}

async function film(seed: number, drag: number, from: number, frames: number, out: string): Promise<void> {
  const w = foundRoam3d(roam3dPageConfig('tank', seed, false, 'hunt', 'grounds', false, drag), { founders: roam3dWorldPreset('tank').founders });
  w.advance(from);
  const W = 960, H = 640;
  const p = await painter(w.dims, W, H);
  const cells = new Int32Array(w.dims.cap * S);
  const cam = new Roam3dCamera('close', w.dims);
  // Look where the most hunter cells are, among 8-tile columns.
  const count = new Map<number, number>();
  for (const s of w.liveSlots()) if (w.cells.kind[s] === KIND_MOUTH) { const k = (w.cells.x[s] >> 13) * 64 + (w.cells.z[s] >> 13); count.set(k, (count.get(k) ?? 0) + 1); }
  const best = [...count].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? 0;
  cam.targetFrac = [((best >> 6) + 0.5) / 16, 0.6, ((best & 63) + 0.5) / 16];
  cam.dist = 0.3;
  Deno.mkdirSync(out, { recursive: true });
  const name = `${out}/film-s${seed}-d${drag}`;
  const still = async (paint: boolean, tag: string): Promise<void> => {
    await ffmpeg(['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-i', '-', '-frames:v', '1', `${name}-${tag}.png`], [await p.draw(cam, { paint, haze: 0.3, skin: 0.6, time: 0 })]);
  };
  async function* run(): AsyncGenerator<Uint8Array> {
    for (let f = 0; f < frames; f++) {
      w.advance(2);
      packRenderCells(w.cells, w.dims.cap, cells);
      p.source.uploadCells(cells); p.source.uploadFloor(w.fields.floorFood); p.source.uploadWater(w.fields.waterFood);
      yield await p.draw(cam, { paint: f < frames / 2, haze: 0.3, skin: 0.6, time: f / 30 });
    }
  }
  await ffmpeg(['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', '30', '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', `${name}.mp4`], run());
  await still(true, 'paint'); await still(false, 'grey');
  if (w.residual() !== 0) throw new Error('residual');
  console.log(`${name}.mp4`);
}

const [mode, ...a] = Deno.args as string[];
if (mode === 'crops') await crops(a[0], Number(a[1]), a[2], Number(a[3] ?? 24000));
else if (mode === 'film') await film(Number(a[0]), Number(a[1]), Number(a[2]), Number(a[3]), a[4]);
else throw new Error('jaws-view.ts crops|film ...');
Deno.exit(0);
