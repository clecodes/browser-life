// Headless Canopy ("Roots & Leaves") runs: the kill test, opposing gradients against the uniform control.
//
// usage: deno run -A --no-lock tools/canopy.ts [seeds=71,72] [steps=60000] [every=500] [out=runs/canopy]
//          [presets=gradients,control] [scale=3] [movie=1] [key=value ...]
//   key=value overrides any CanopyConfig field in every preset (seed comes from seeds=).
//
// For each seed the presets run in lockstep (one process, one world after another each step). Written under
// <out>/seed-<n>/:
//   frames/<preset>-<step>.png    the world every `every` steps, coloured by clade (scale x)
//   movie/<step>.png + movie.mp4  both presets side by side with a step counter (ffmpeg, yuv420p)
//   sheet-<preset>.png            early to late: one row by clade, one by body strategy, one by matter/energy
//   compare.png                   canopy-over-time strips side by side (gold = floor lit, a gap; green = canopy height),
//                                 with the body cells by strategy over time beneath each
//   census.tsv                    one line per preset per `every` steps
//   summary.json                  final census, counters and readout per preset
import { encodePng } from './lib/png.ts'
import { Canopy, type Census, CLS_NAMES, type CanopyConfig } from '../apps/lab/src/canopy/kernel.ts'
import { PRESETS, type PresetKey } from '../apps/lab/src/canopy/presets.ts'
import { CLASS_RGB, type ColourBy, paintProfile, paintWorld } from '../apps/lab/src/canopy/view.ts'

const kv = Object.fromEntries(Deno.args.filter((a) => a.includes('=')).map((a) => { const k = a.indexOf('='); return [a.slice(0, k), a.slice(k + 1)] }))
const seeds = (kv.seeds ?? '71,72').split(',').map(Number)
const steps = +(kv.steps ?? 60000), every = +(kv.every ?? 500), out = kv.out ?? 'runs/canopy', scale = +(kv.scale ?? 3)
const presetKeys = (kv.presets ?? 'gradients,control').split(',') as PresetKey[]
const movie = (kv.movie ?? '1') !== '0'
const reserved = new Set(['seeds', 'steps', 'every', 'out', 'presets', 'scale', 'movie'])
const overrides: Record<string, number> = {}
for (const [k, v] of Object.entries(kv)) if (!reserved.has(k)) overrides[k] = +v

// ---- tiny pixel font (3x5) for frame labels ----
const FONT: Record<string, string> = {
  '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111', '4': '101101111001001',
  '5': '111100111001111', '6': '111100111101111', '7': '111001001001001', '8': '111101111101111', '9': '111101111001111',
  A: '010101111101101', B: '110101110101110', C: '111100100100111', D: '110101101101110', E: '111100111100111', F: '111100111100100',
  G: '111100101101111', H: '101101111101101', I: '111010010010111', K: '101101110101101', L: '100100100100111', M: '101111111101101',
  N: '110101101101101', O: '111101101101111', P: '111101111100100', R: '110101110101101', S: '111100111001111', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', Y: '101101010010010', ':': '000010000010000', '.': '000000000000010',
  '-': '000000111000000', '/': '001001010100100', ' ': '000000000000000', '=': '000111000111000', '&': '010101010101011',
}
function text(px: Uint8Array, W: number, x0: number, y0: number, s: string, k = 2, col = [230, 230, 220]) {
  let x = x0
  for (const ch of s.toUpperCase()) {
    const f = FONT[ch] ?? FONT[' ']
    for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if (f[r * 3 + c] === '1')
      for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) { const o = ((y0 + r * k + dy) * W + x + c * k + dx) * 3; px[o] = col[0]; px[o + 1] = col[1]; px[o + 2] = col[2] }
    x += 4 * k
  }
}
/** Blit an RGBA image scaled by s into an RGB canvas. */
function blit(px: Uint8Array, W: number, src: Uint8ClampedArray, sw: number, sh: number, x0: number, y0: number, s: number, sx = s) {
  for (let y = 0; y < sh * s; y++) for (let x = 0; x < sw * sx; x++) {
    const q = (((y / s) | 0) * sw + ((x / sx) | 0)) * 4, o = ((y0 + y) * W + x0 + x) * 3
    px[o] = src[q]; px[o + 1] = src[q + 1]; px[o + 2] = src[q + 2]
  }
}
const png = async (path: string, W: number, H: number, px: Uint8Array) => Deno.writeFile(path, await encodePng(W, H, px))
const pad = (n: number) => String(n).padStart(6, '0')

const CENSUS_COLS = ['step', 'cells', 'seeds', 'grazers', 'bodies', 'speck', 'canopy', 'under', 'creeper', 'perched', 'epi', 'canopyBodies', 'meanCanopyCells', 'meanGen', 'maxGen', 'meanHeight', 'maxHeight', 'genotypes', 'topShare', 'clades', 'canopyGapBorn', 'gapFrac', 'speckGenomeShare', 'hookCells', 'births', 'seedsMade', 'deaths', 'starved', 'worn', 'orphaned', 'fractures', 'bigFalls', 'anchors', 'grafts', 'bites', 'residual']
const row = (c: Census, w: Canopy) => [c.step, c.cells, c.seeds, c.grazers, c.bodies, c.byClass[1], c.byClass[2], c.byClass[3], c.byClass[4], c.byClass[5], c.byClass[6], c.bodiesByClass[2], c.meanCanopyCells.toFixed(1), c.meanGen.toFixed(2), c.maxGen, c.meanHeight.toFixed(2), c.maxHeight, c.genotypes, c.topShare.toFixed(3), c.clades, c.canopyGapBorn.toFixed(3), c.gapFrac.toFixed(3), c.speckGenomeShare.toFixed(3), c.hookCells, w.births, w.seedsMade, w.deaths, w.starved, w.worn, w.orphaned, w.fractures, w.bigFalls, w.anchors, w.grafts, w.bites, w.matterResidual()]

for (const seed of seeds) {
  const dir = `${out}/seed-${seed}`
  await Deno.mkdir(`${dir}/frames`, { recursive: true })
  if (movie) await Deno.mkdir(`${dir}/movie`, { recursive: true })
  const worlds = presetKeys.map((k) => new Canopy({ ...PRESETS[k].make(), ...overrides, seed } as CanopyConfig))
  const { w: GW_, h: GH } = worlds[0]
  const rgba = new Uint8ClampedArray(GW_ * GH * 4)
  const tsv: string[] = [['preset', ...CENSUS_COLS].join('\t')]
  const SAMPLES = Math.floor(steps / every) + 1
  const profiles = worlds.map(() => new Uint8ClampedArray(GW_ * 4 * SAMPLES))
  const classSeries = worlds.map(() => [] as number[][])
  const sheetSteps = [1000, Math.round(steps / 8), Math.round(steps / 4), Math.round(steps / 2), Math.round((3 * steps) / 4), steps].filter((s, i, a) => s <= steps && a.indexOf(s) === i)
  const sheetShots = worlds.map(() => [] as { step: number; by: Record<ColourBy, Uint8ClampedArray> }[])
  const t0 = Date.now()
  let sample = 0
  for (let s = 0; s <= steps; s++) {
    if (s % every === 0) {
      const panels: Uint8ClampedArray[] = []
      for (let k = 0; k < worlds.length; k++) {
        const wd = worlds[k]
        const res = wd.matterResidual()
        if (res !== 0) throw new Error(`matter not conserved: seed ${seed} ${presetKeys[k]} step ${s} residual ${res}`)
        const c = wd.census()
        tsv.push([presetKeys[k], ...row(c, wd)].join('\t'))
        classSeries[k].push(c.byClass.slice())
        paintProfile(wd, profiles[k], sample * GW_ * 4)
        paintWorld(wd, rgba, 'clade')
        const frame = new Uint8Array(GW_ * scale * GH * scale * 3)
        blit(frame, GW_ * scale, rgba, GW_, GH, 0, 0, scale)
        await png(`${dir}/frames/${presetKeys[k]}-${pad(s)}.png`, GW_ * scale, GH * scale, frame)
        panels.push(rgba.slice())
        if (sheetSteps.includes(s)) {
          const by = { clade: rgba.slice(), strategy: new Uint8ClampedArray(rgba.length), flow: new Uint8ClampedArray(rgba.length) } as Record<ColourBy, Uint8ClampedArray>
          paintWorld(wd, by.strategy, 'strategy', wd.bodies().cls)
          paintWorld(wd, by.flow, 'flow')
          sheetShots[k].push({ step: s, by })
        }
        if (s % (every * 10) === 0) console.log(`seed ${seed} ${presetKeys[k].padEnd(9)} step ${s}: cells ${c.cells} seeds ${c.seeds} grazers ${c.grazers} bodies ${c.bodies} [speck ${c.byClass[1]} canopy ${c.byClass[2]}/${c.bodiesByClass[2]} under ${c.byClass[3]} creeper ${c.byClass[4]} perched ${c.byClass[5]} epi ${c.byClass[6]}] gen ${c.meanGen.toFixed(1)} H ${c.meanHeight.toFixed(1)}/${c.maxHeight} genotypes ${c.genotypes} speckGenome ${(100 * c.speckGenomeShare).toFixed(0)}% fractures ${wd.fractures} big ${wd.bigFalls} (${((Date.now() - t0) / 1000).toFixed(0)}s)`)
      }
      if (movie) {
        const MW = (GW_ * scale + 8) * worlds.length - 8, HH = 24, MH = GH * scale + HH
        const W2 = MW + (MW & 1), H2 = MH + (MH & 1)
        const px = new Uint8Array(W2 * H2 * 3).fill(14)
        panels.forEach((p, k) => {
          const x0 = k * (GW_ * scale + 8)
          blit(px, W2, p, GW_, GH, x0, HH, scale)
          text(px, W2, x0 + 6, 6, `${presetKeys[k] === 'control' ? 'CONTROL: UNIFORM' : presetKeys[k] === 'trophic' ? 'GRADIENTS + EPIPHYTES & GRAZERS' : 'OPPOSING GRADIENTS'}  SEED ${seed}`, 2, presetKeys[k] === 'control' ? [150, 190, 230] : [240, 200, 90])
        })
        text(px, W2, W2 - 4 * 2 * 12 - 6, 6, `STEP ${s}`, 2)
        await png(`${dir}/movie/${pad(sample)}.png`, W2, H2, px)
      }
      sample++
    }
    if (s < steps) for (const wd of worlds) wd.advance()
  }
  await Deno.writeTextFile(`${dir}/census.tsv`, tsv.join('\n') + '\n')

  // contact sheets: rows clade / strategy / flow, columns early to late
  for (let k = 0; k < worlds.length; k++) {
    const shots = sheetShots[k], s2 = 2, G = 6, HH = 16
    const W = shots.length * (GW_ * s2 + G) - G, H = 3 * (GH * s2 + G + HH)
    const px = new Uint8Array(W * H * 3).fill(14)
    shots.forEach((sh, j) => (['clade', 'strategy', 'flow'] as ColourBy[]).forEach((by, r) => {
      const x0 = j * (GW_ * s2 + G), y0 = r * (GH * s2 + G + HH)
      text(px, W, x0 + 2, y0 + 3, `${by} step ${sh.step}`, 2)
      blit(px, W, sh.by[by], GW_, GH, x0, y0 + HH, s2)
    }))
    await png(`${dir}/sheet-${presetKeys[k]}.png`, W, H, px)
  }

  // comparison: canopy-over-time strips, each with a stacked chart of body cells by strategy beneath
  {
    const sx = 2, G = 16, HH = 18, CH = 140
    const W = worlds.length * (GW_ * sx + G) - G, H = HH + SAMPLES + G + CH
    const px = new Uint8Array(W * H * 3).fill(14)
    for (let k = 0; k < worlds.length; k++) {
      const x0 = k * (GW_ * sx + G)
      text(px, W, x0 + 2, 3, presetKeys[k] === 'control' ? 'CONTROL: UNIFORM' : presetKeys[k], 2)
      blit(px, W, profiles[k], GW_, SAMPLES, x0, HH, 1, sx)
      const series = classSeries[k], cw = GW_ * sx, y0 = HH + SAMPLES + G
      let mx = 1; for (const c of series) mx = Math.max(mx, c.reduce((a, b) => a + b, 0))
      for (let x = 0; x < cw; x++) {
        const c = series[Math.min(series.length - 1, Math.floor((x / cw) * series.length))]
        let acc = 0
        for (let cl = 1; cl < c.length; cl++) {
          const top = Math.round(((acc + c[cl]) / mx) * CH), bot = Math.round((acc / mx) * CH)
          for (let y = bot; y < top; y++) { const o = ((y0 + CH - 1 - y) * W + x0 + x) * 3; px[o] = CLASS_RGB[cl][0]; px[o + 1] = CLASS_RGB[cl][1]; px[o + 2] = CLASS_RGB[cl][2] }
          acc += c[cl]
        }
      }
    }
    await png(`${dir}/compare.png`, W, H, px)
  }

  const summary: Record<string, unknown> = { seed, steps, every, overrides, classes: CLS_NAMES, seconds: (Date.now() - t0) / 1000 }
  worlds.forEach((wd, k) => {
    const c = wd.census()
    summary[presetKeys[k]] = { census: c, residual: wd.matterResidual(), births: wd.births, seedsMade: wd.seedsMade, deaths: wd.deaths, starved: wd.starved, worn: wd.worn, orphaned: wd.orphaned, fractures: wd.fractures, bigFalls: wd.bigFalls, anchors: wd.anchors, grafts: wd.grafts, bites: wd.bites, stepsPerGeneration: c.meanGen > 0 ? steps / c.meanGen : null, falls: wd.falls.slice(-16), config: wd.cfg }
  })
  await Deno.writeTextFile(`${dir}/summary.json`, JSON.stringify(summary, null, 1))
  if (movie) {
    const ff = new Deno.Command('ffmpeg', { args: ['-y', '-loglevel', 'error', '-framerate', '12', '-i', `${dir}/movie/%06d.png`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', `${dir}/movie.mp4`] })
    const r = await ff.output()
    console.log(r.success ? `wrote ${dir}/movie.mp4` : `ffmpeg failed: ${new TextDecoder().decode(r.stderr)}`)
  }
  console.log(`seed ${seed} done in ${((Date.now() - t0) / 1000).toFixed(0)}s -> ${dir}`)
}
