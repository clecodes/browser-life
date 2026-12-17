// Headless Chase run: one sheet of pictures per run, for tuning by eye.
// usage: deno run -A --no-lock tools/chase.ts <out.png> [steps=6000] [key=value ...] [burst=<step>] [census=250]
//   key=value overrides any ChaseConfig field (start from the probe's settings; preset=tuned starts from the page default).
// The sheet: four views of the world (at 1/4, 1/2, 3/4 and the end), then one row of the world
// drawn against time for the whole run (time runs down), the same row for the last 300 steps one
// step per line, and the counts of grazers (green) and hunters (orange) over the run.
// burst=<step> also writes 12 frames 10 steps apart from that step, next to the sheet.
import { encodePng } from './lib/png.ts'
import { Chase, type ChaseConfig, probeConfig } from '../apps/lab/src/chase/kernel.ts'
import { tunedConfig } from '../apps/lab/src/chase/presets.ts'
import { paintRow, paintWorld } from '../apps/lab/src/chase/view.ts'

const [out, ...rest] = Deno.args
let steps = 6000, burst = -1, censusEvery = 250
const kv = rest.filter((a) => a.includes('=')).map((a) => a.split('='))
if (rest[0] && !rest[0].includes('=')) steps = +rest[0]
let cfg: ChaseConfig = kv.some(([k, v]) => k === 'preset' && v === 'tuned') ? tunedConfig() : probeConfig()
for (const [k, v] of kv) {
  if (k === 'preset') continue
  if (k === 'burst') burst = +v
  else if (k === 'census') censusEvery = +v
  else if (k === 'hunt') cfg.hunt = v !== '0' && v !== 'false'
  else if (k in cfg) (cfg as unknown as Record<string, number>)[k] = +v
  else throw new Error(`unknown setting ${k}`)
}
const w = new Chase(cfg), n = cfg.n
const KROWS = 300, ks = Math.max(1, Math.round(steps / KROWS))
const snaps: Uint8ClampedArray[] = []
const coarse = new Uint8ClampedArray(n * 4 * KROWS), fine = new Uint8ClampedArray(n * 4 * KROWS)
const pop: number[][] = []
const row = n >> 1
const t0 = Date.now()
for (let s = 0; s <= steps; s++) {
  if (s % censusEvery === 0) {
    if (w.total() !== w.total0) throw new Error(`matter not conserved at step ${s}`)
    const c = w.census()
    console.log(`step=${s} graz=${c.graz} hunt=${c.hunt} giant=${c.giant} meanM=${c.meanM.toFixed(1)} meanAim=${c.meanAim.toFixed(2)} bites=${w.bites} splits=${w.splits} deaths=${w.deaths} starved=${w.starved}`)
    w.bites = w.splits = w.deaths = w.starved = 0
  }
  if (s % ks === 0 && s / ks < KROWS) paintRow(w, row, coarse, (s / ks) * n * 4)
  if (s >= steps - KROWS && s < steps) paintRow(w, row, fine, (s - (steps - KROWS)) * n * 4)
  if (s % 20 === 0) { const c = w.census(); pop.push([c.graz, c.hunt + c.giant]) }
  if (s > 0 && s % Math.floor(steps / 4) === 0 && snaps.length < 4) { const b = new Uint8ClampedArray(n * n * 4); paintWorld(w, b); snaps.push(b) }
  if (burst >= 0 && s >= burst && s < burst + 120 && (s - burst) % 10 === 0) {
    const b = new Uint8ClampedArray(n * n * 4); paintWorld(w, b)
    const rgb = new Uint8Array(n * n * 3); for (let i = 0; i < n * n; i++) { rgb[i * 3] = b[i * 4]; rgb[i * 3 + 1] = b[i * 4 + 1]; rgb[i * 3 + 2] = b[i * 4 + 2] }
    Deno.writeFileSync(out.replace(/\.png$/, `-b${String(s).padStart(6, '0')}.png`), await encodePng(n, n, rgb))
  }
  if (s < steps) w.advance()
}
// compose the sheet
const G = 6, W = 4 * n + 3 * G, PH = 120, H = n + G + KROWS + G + PH
const px = new Uint8Array(W * H * 3).fill(18)
const blit = (src: Uint8ClampedArray, sw: number, sh: number, x0: number, y0: number) => {
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { const o = ((y0 + y) * W + x0 + x) * 3, q = (y * sw + x) * 4; px[o] = src[q]; px[o + 1] = src[q + 1]; px[o + 2] = src[q + 2] }
}
snaps.forEach((b, k) => blit(b, n, n, k * (n + G), 0))
blit(coarse, n, KROWS, 0, n + G)
blit(fine, n, KROWS, n + G, n + G)
// counts, each on its own scale, beside the strips
const px0 = 2 * (n + G), pw = W - px0, py0 = n + G
const mx = [1, 1]; for (const p of pop) { mx[0] = Math.max(mx[0], p[0]); mx[1] = Math.max(mx[1], p[1]) }
const col = [[110, 200, 130], [255, 150, 60]]
for (let k = 0; k < 2; k++) for (let x = 0; x < pw; x++) {
  const p = pop[Math.min(pop.length - 1, Math.floor((x / pw) * pop.length))]
  const y = py0 + k * (KROWS / 2) + Math.round((KROWS / 2 - 4) * (1 - p[k] / mx[k]))
  for (let d = 0; d < 2; d++) { const o = ((y + d) * W + px0 + x) * 3; px[o] = col[k][0]; px[o + 1] = col[k][1]; px[o + 2] = col[k][2] }
}
Deno.writeFileSync(out, await encodePng(W, H, px))
console.log(`wrote ${out} (${W}x${H}) in ${((Date.now() - t0) / 1000).toFixed(0)}s; strip: one line per ${ks} steps; max graz ${mx[0]}, max hunters ${mx[1]}`)
