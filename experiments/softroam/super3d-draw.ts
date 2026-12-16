// Shared picture writer for Soft Roam 3D (CPU reference). Scratch, not a rule in the repo; see DRAW.md.
//
//  Run a world and draw frames at chosen steps (also saves a small snapshot json per frame):
//    deno run -A --no-lock --config $W/deno.json draw.ts run --world cube256 --seed 12 --at 0,5000,20000 --out DIR \
//        [--json '{"grounds":8,...}'] [--founders 320] [--scale 3] [--movie out.mp4]
//    (--every 2000 --steps 20000 instead of --at draws a frame each 2000 steps; frames are named f<step>.png)
//  Draw a saved snapshot:
//    deno run -A --no-lock --config $W/deno.json draw.ts snap --file DIR/snap-20000.json --out DIR/again.png [--scale 3]
//  Import for your own scripts:  import { snapshot, drawSnapshot, writeFramePng } from './draw.ts'
//
// Left panel: top view (x across, z down). Right panel: side view (x across, y up, floor at the bottom).
// Dark teal background = food in the water (log scale; brighter = more). Each cell is a disc one tile wide.
//   colour hue  = founder family (fam). Brightness = which body (hash of body root), so touching bodies differ.
//   body of 1 cell = small, grey-tinted dot. Cells with a mother link inside the same body get a pale line to the mother.
//   body of 8+ cells = full-bright disc with a white rim pixel; 2..7 = full colour, no rim.
//   kind: shell cells get a dark core dot, mouth cells a white core dot (kinds are off in the default world).
// Bottom strip, left panel: share of live cells per family, same hues. Painter order: higher y (top) / larger z drawn last.
// Limits: projection hides depth overlap; top view of a 256 world at scale 3 is 768 px; wrapped bonds are skipped.

import { encodePng } from '../../tools/lib/png.ts';

export interface Snap {
  step: number; size: number; height: number; fieldTiles: number;
  n: number;
  x: number[]; y: number[]; z: number[]; root: number[]; fam: number[]; kind: number[]; store: number[]; mom: number[]; // mom = index into these arrays, -1 none
  hue?: number[]; // optional per-cell hue 0..1 (e.g. coat or lineage); replaces the family hue when present
  foodTop: number[]; foodSide: number[]; fx: number; fy: number; fz: number; // water food summed over y (fx*fz) and over z (fx*fy)
}

/** Reduce a Roam3dWorld to what the picture needs. */
export function snapshot(w: any): Snap {
  const c = w.cells, d = w.dims, live: number[] = w.liveSlots();
  const idx = new Map<number, number>(); live.forEach((s, i) => idx.set(s, i));
  const T = d.fieldTiles, fx = d.fx, fy = d.fy, fz = d.fz;
  const foodTop = new Array(fx * fz).fill(0), foodSide = new Array(fx * fy).fill(0);
  const wf = w.fields.waterFood as Uint32Array;
  for (let vy = 0; vy < fy; vy++) for (let vz = 0; vz < fz; vz++) for (let vx = 0; vx < fx; vx++) {
    const v = wf[(vy * fz + vz) * fx + vx]; foodTop[vz * fx + vx] += v; foodSide[vy * fx + vx] += v;
  }
  const ff = w.fields.floorFood as Uint32Array; // per tile: add to the top view only
  for (let tz = 0; tz < d.size; tz++) for (let tx = 0; tx < d.size; tx++) foodTop[(tz / T | 0) * fx + (tx / T | 0)] += ff[tz * d.size + tx];
  return {
    step: w.step, size: d.size, height: d.height, fieldTiles: T, n: live.length,
    x: live.map((s) => c.x[s]), y: live.map((s) => c.y[s]), z: live.map((s) => c.z[s]),
    root: live.map((s) => c.root[s]), fam: live.map((s) => c.fam[s]), kind: live.map((s) => c.kind[s]), store: live.map((s) => c.store[s]),
    mom: live.map((s) => (c.mother[s] >= 0 && idx.has(c.mother[s]) ? idx.get(c.mother[s])! : -1)),
    foodTop, foodSide, fx, fy, fz,
  };
}

function hsl(h: number, s: number, l: number): [number, number, number] {
  const a = s * Math.min(l, 1 - l), f = (n: number) => { const k = (n + h * 12) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [Math.round(255 * f(0)), Math.round(255 * f(8)), Math.round(255 * f(4))];
}
const famHue = (f: number) => ((f * 0.61803398875) % 1 + 1) % 1;
const hash = (n: number) => { let h = (n * 2654435761) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return h >>> 0; };

/** Draw a snapshot: returns width, height and RGB bytes. */
export function drawSnapshot(s: Snap, scale?: number): { w: number; h: number; rgb: Uint8Array } {
  const sc = scale ?? Math.max(1, Math.min(6, Math.floor(768 / s.size)));
  const pw = s.size * sc, ph = s.height * sc, gap = 8, strip = 10;
  const W = pw * 2 + gap, H = Math.max(pw, ph) + strip + 2;
  const rgb = new Uint8Array(W * H * 3); for (let i = 0; i < rgb.length; i += 3) { rgb[i] = 6; rgb[i + 1] = 8; rgb[i + 2] = 12; }
  const put = (x: number, y: number, c: [number, number, number]) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 3; rgb[o] = c[0]; rgb[o + 1] = c[1]; rgb[o + 2] = c[2]; };
  // food background
  const logmax = (a: number[]) => Math.log1p(Math.max(1, ...a));
  const lt = logmax(s.foodTop), ls = logmax(s.foodSide), fT = s.size / s.fx, fS = s.size / s.fx;
  for (let py = 0; py < pw; py++) for (let px = 0; px < pw; px++) {
    const v = Math.log1p(s.foodTop[(Math.floor(py / sc / fT)) * s.fx + Math.floor(px / sc / fT)]) / lt; put(px, py, [Math.round(4 + 10 * v), Math.round(8 + 60 * v), Math.round(12 + 70 * v)]);
  }
  for (let py = 0; py < ph; py++) for (let px = 0; px < pw; px++) {
    const vy = Math.min(s.fy - 1, Math.floor((ph - 1 - py) / sc / (s.height / s.fy))); const v = Math.log1p(s.foodSide[vy * s.fx + Math.floor(px / sc / fS)]) / ls;
    put(pw + gap + px, py, [Math.round(4 + 10 * v), Math.round(8 + 60 * v), Math.round(12 + 70 * v)]);
  }
  // body sizes
  const size = new Map<number, number>(); for (let i = 0; i < s.n; i++) size.set(s.root[i], (size.get(s.root[i]) ?? 0) + 1);
  const span = s.size * 1024, spanY = s.height * 1024;
  const col: [number, number, number][] = new Array(s.n);
  for (let i = 0; i < s.n; i++) {
    const z = size.get(s.root[i])!; const sh = (hash(s.root[i]) % 1000) / 1000;
    const hh = s.hue ? s.hue[i] : famHue(s.fam[i]);
    col[i] = z === 1 ? hsl(hh, 0.25, 0.38) : hsl(hh, z >= 8 ? 0.95 : 0.5, 0.42 + 0.22 * sh);
  }
  const px = (i: number) => Math.floor(((s.x[i] % span + span) % span) / 1024 * sc), pz = (i: number) => Math.floor(((s.z[i] % span + span) % span) / 1024 * sc);
  const py = (i: number) => ph - 1 - Math.floor(Math.min(spanY - 1, Math.max(0, s.y[i])) / 1024 * sc);
  const disc = (cx: number, cy: number, r: number, c: [number, number, number], rim: boolean) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const q = dx * dx + dy * dy; if (q <= r * r + (r === 0 ? 0 : r * 0.5)) put(cx + dx, cy + dy, rim && q > (r - 1) * (r - 1) + (r - 1) ? [255, 255, 255] : c); }
  };
  const line = (x0: number, y0: number, x1: number, y1: number, c: [number, number, number]) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let k = 0; k <= n; k++) put(Math.round(x0 + (x1 - x0) * k / Math.max(1, n)), Math.round(y0 + (y1 - y0) * k / Math.max(1, n)), c);
  };
  const half = pw / 2, bondC: [number, number, number] = [120, 128, 140];
  for (const view of [0, 1]) {
    const ox = view === 0 ? 0 : pw + gap;
    const order = [...Array(s.n).keys()].sort((a, b) => (view === 0 ? s.y[a] - s.y[b] : s.z[a] - s.z[b]));
    const X = (i: number) => ox + px(i), Y = (i: number) => (view === 0 ? pz(i) : py(i));
    for (const i of order) { const m = s.mom[i]; if (m < 0 || s.root[m] !== s.root[i]) continue; if (Math.abs(px(i) - px(m)) > half || (view === 0 && Math.abs(pz(i) - pz(m)) > half)) continue; line(X(i), Y(i), X(m), Y(m), bondC); }
    for (const i of order) {
      const z = size.get(s.root[i])!, r = z === 1 ? Math.max(0, Math.floor(sc / 2) - 1) : Math.max(1, Math.floor(sc / 2));
      disc(X(i), Y(i), r, col[i], z >= 8 && sc >= 5);
      if (s.kind[i] === 1) put(X(i), Y(i), [20, 20, 20]); else if (s.kind[i] === 2) put(X(i), Y(i), [255, 255, 255]);
    }
  }
  // family strip
  const fams = new Map<number, number>(); for (let i = 0; i < s.n; i++) fams.set(s.fam[i], (fams.get(s.fam[i]) ?? 0) + 1);
  let x0 = 0; for (const [f, k] of [...fams].sort((a, b) => b[1] - a[1])) { const x1 = x0 + Math.round(k / s.n * pw); for (let x = x0; x < x1; x++) for (let y = 0; y < strip; y++) put(x, Math.max(pw, ph) + 2 + y, hsl(famHue(f), 0.85, 0.5)); x0 = x1; }
  return { w: W, h: H, rgb };
}

export async function writeFramePng(path: string, s: Snap, scale?: number): Promise<void> {
  const im = drawSnapshot(s, scale); await Deno.writeFile(path, await encodePng(im.w, im.h, im.rgb));
}

// ------------------------------------------------------------------------------------------------ CLI
if (import.meta.main) {
  const a = Deno.args, mode = a[0]; const opt = (k: string, d = '') => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
  const out = opt('out'); const scale = opt('scale') ? Number(opt('scale')) : undefined;
  if (mode === 'snap') {
    await writeFramePng(out, JSON.parse(await Deno.readTextFile(opt('file'))), scale); console.log('wrote', out);
  } else if (mode === 'run') {
    const W = new URL('../../../', import.meta.url).pathname;
    const ref = await import(`${W}packages/softroam3d-ref/src/index.ts`);
    const seed = Number(opt('seed', '12')), preset = ref.roam3dWorldPreset(opt('world', 'cube256'));
    const cfg = { ...preset.config(seed), ...JSON.parse(opt('json', '{}')) };
    const w: any = ref.foundRoam3d(cfg, { founders: Number(opt('founders', String(preset.founders))) });
    let at: number[];
    if (opt('at')) at = opt('at').split(',').map(Number); else { at = []; for (let t = 0; t <= Number(opt('steps', '10000')); t += Number(opt('every', '2000'))) at.push(t); }
    await Deno.mkdir(out, { recursive: true });
    for (const t of at) {
      if (t > w.step) w.advance(t - w.step);
      const s = snapshot(w); await Deno.writeTextFile(`${out}/snap-${t}.json`, JSON.stringify(s));
      const p = `${out}/f${String(t).padStart(7, '0')}.png`; await writeFramePng(p, s, scale); console.log('wrote', p, 'cells', s.n);
    }
    if (opt('movie')) {
      const r = await new Deno.Command('ffmpeg', { args: ['-y', '-loglevel', 'error', '-framerate', opt('fps', '4'), '-pattern_type', 'glob', '-i', `${out}/f*.png`, '-pix_fmt', 'yuv420p', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', opt('movie')] }).output();
      console.log('movie', opt('movie'), r.code === 0 ? 'ok' : new TextDecoder().decode(r.stderr));
    }
  } else { console.error('usage: draw.ts run|snap ... (see header)'); Deno.exit(2); }
}
