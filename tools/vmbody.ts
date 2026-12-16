// Headless vmbody runs: one preset and one seed per invocation, sequential and CPU only.
//
//   deno run -A --no-lock tools/vmbody.ts --preset plan|off|coat --seed 81 [--steps 60000] [--every 250] [--out runs/vmbody]
//   deno run -A --no-lock tools/vmbody.ts --analyze [--out runs/vmbody] [--seeds 81,82]   (after the six runs)
//
// Writes runs/vmbody/<preset>/seed-<n>/: frames/fNNNNNN.png (world + top-5 silhouette gallery, every --every steps),
// census.csv (every 100 steps), shapes.tsv and sigs.tsv (every 500 steps: top body shapes, top executed-code
// signatures), silhouettes.png (top-5 gallery every 2,500 steps, one row each, oldest at the top), spacetime.png (the
// middle row every 50 steps), contact.png (8 timepoints, half scale), strip4.png (4 timepoints, half scale, for
// cross-preset sheets), movie.mp4 (ffmpeg, yuv420p) and summary.json.
import { encodePng } from './lib/png.ts'
import { topShapes, virusMotifs, VmWorld } from '../apps/lab/src/vmbody/kernel.ts'
import { presetByKey } from '../apps/lab/src/vmbody/presets.ts'
import { paintGallery, paintRow, paintWorld, rgbaToRgb, SCALE } from '../apps/lab/src/vmbody/view.ts'

function arg(name: string, dflt: string): string {
  const k = Deno.args.indexOf(`--${name}`)
  return k >= 0 && k + 1 < Deno.args.length ? Deno.args[k + 1] : dflt
}
if (Deno.args.includes('--analyze')) {
  await analyze(arg('out', 'runs/vmbody'), arg('seeds', '81,82').split(',').map(Number))
  Deno.exit(0)
}

/** `--analyze [--out runs/vmbody] [--seeds 81,82]`: per-run readout and shape distances, to analysis.txt. */
async function analyze(root: string, seeds: number[]) {
  const presets = ['plan', 'off', 'coat'], ONSET = 3000
  const lines: string[] = []
  function csv(path: string) {
    const [head, ...rows] = Deno.readTextFileSync(path).trim().split('\n')
    const keys = head.split(',')
    return rows.map((r) => {
      const cells = r.split(',') // no field holds a comma
      const o: Record<string, string> = {}
      keys.forEach((k, i) => (o[k] = (cells[i] ?? '').replace(/"/g, '')))
      return o
    })
  }
  function tsv(path: string) {
    const [head, ...rows] = Deno.readTextFileSync(path).trim().split('\n')
    const keys = head.split('\t')
    return rows.map((r) => Object.fromEntries(r.split('\t').map((v, i) => [keys[i], v])))
  }
  const bray = (a: Map<string, number>, b: Map<string, number>) => {
    let num = 0, den = 0
    for (const k of new Set([...a.keys(), ...b.keys()])) { const x = a.get(k) ?? 0, y = b.get(k) ?? 0; num += Math.abs(x - y); den += x + y }
    return den ? num / den : 0
  }
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length)
  const out: Record<string, unknown>[] = []
  const endShapes = new Map<string, Map<string, number>>()
  for (const p of presets) for (const s of seeds) {
    const dir = `${root}/${p}/seed-${s}`
    let c, sh, sg
    try { c = csv(`${dir}/census.csv`); sh = tsv(`${dir}/shapes.tsv`); sg = tsv(`${dir}/sigs.tsv`) } catch { continue }
    const post = c.filter((r) => +r.step > ONSET)
    const inf = post.map((r) => +r.infFrac)
    let waves = 0, armed = true
    for (const f of inf) { if (armed && f >= 0.02) { waves++; armed = false } else if (!armed && f < 0.005) armed = true }
    // shape distributions per 500-step census
    const byStep = new Map<number, Map<string, number>>()
    for (const r of sh) { const k = +r.step; if (!byStep.has(k)) byStep.set(k, new Map()); byStep.get(k)!.set(r.key, +r.count) }
    const steps = [...byStep.keys()].filter((k) => k > ONSET).sort((a, b) => a - b)
    const top1 = steps.map((k) => [...byStep.get(k)!.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '')
    let topChanges = 0
    for (let i = 1; i < top1.length; i++) if (top1[i] !== top1[i - 1]) topChanges++
    const turn5k = steps.filter((k) => byStep.has(k + 5000)).map((k) => bray(byStep.get(k)!, byStep.get(k + 5000)!))
    const last = new Map<string, number>()
    for (const k of steps.filter((k) => k > 50000)) for (const [key, v] of byStep.get(k)!) last.set(key, (last.get(key) ?? 0) + v)
    endShapes.set(`${p}-${s}`, last)
    // signatures
    const sigBy = new Map<number, Map<string, number>>()
    for (const r of sg) { const k = +r.step; if (!sigBy.has(k)) sigBy.set(k, new Map()); sigBy.get(k)!.set(r.sig, +r.share) }
    const ss = [...sigBy.keys()].filter((k) => k > ONSET).sort((a, b) => a - b)
    const sigTop = ss.map((k) => [...sigBy.get(k)!.entries()].sort((a, b) => b[1] - a[1])[0]?.[0])
    let sigChanges = 0
    for (let i = 1; i < sigTop.length; i++) if (sigTop[i] !== sigTop[i - 1]) sigChanges++
    const sigTurn = ss.filter((k) => sigBy.has(k + 5000)).map((k) => bray(sigBy.get(k)!, sigBy.get(k + 5000)!))
    const half = c.filter((r) => +r.step > 30000)
    const motifs = new Map<string, number>()
    for (const r of post) if (r.topMotif) motifs.set(r.topMotif, (motifs.get(r.topMotif) ?? 0) + 1)
    out.push({
      preset: p, seed: s,
      cells2nd: Math.round(mean(half.map((r) => +r.cells))), meanBody2nd: +mean(half.map((r) => +r.meanBody)).toFixed(2), in4plus2nd: +mean(half.map((r) => +r.in4plus)).toFixed(3),
      infMean: +mean(inf).toFixed(4), infMax: +Math.max(0, ...inf).toFixed(4), infPresent: +(inf.filter((f) => f > 0).length / Math.max(1, inf.length)).toFixed(3), waves2pct: waves,
      distinctShapesSeen: new Set(sh.filter((r) => +r.step > ONSET).map((r) => r.key)).size,
      big5Share2nd: +(() => { let a = 0, b = 0; for (const r of sh) if (+r.step > 30000) { b += +r.count; if (+r.size >= 5) a += +r.count } return b ? a / b : 0 })().toFixed(3),
      topShapeChanges: topChanges, distinctTopShapes: new Set(top1).size, shapeTurnover5k: +mean(turn5k).toFixed(3),
      topSigChanges: sigChanges, distinctTopSigs: new Set(sigTop).size, sigTurnover5k: +mean(sigTurn).toFixed(3),
      topMotifs: [...motifs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([m, n]) => `${m} x${n}`).join('; '),
    })
  }
  for (const o of out) lines.push(JSON.stringify(o))
  for (const s of seeds) for (const [x, y] of [['plan', 'off'], ['plan', 'coat'], ['off', 'coat']]) {
    const a = endShapes.get(`${x}-${s}`), b = endShapes.get(`${y}-${s}`)
    if (a && b) lines.push(`seed ${s}: ${x} vs ${y} shape distance ${bray(a, b).toFixed(3)}`)
  }
  for (const p of presets) {
    const a = endShapes.get(`${p}-81`), b = endShapes.get(`${p}-82`)
    if (a && b) lines.push(`${p}: between-seed shape distance (Bray-Curtis, steps 50k-60k top-10 shapes) ${bray(a, b).toFixed(3)}`)
  }

  await Deno.writeTextFile(`${root}/analysis.txt`, lines.join('\n') + '\n')
  console.log(lines.join('\n'))
}
const preset = presetByKey(arg('preset', 'plan'))
const seed = +arg('seed', '81')
const steps = +arg('steps', '60000')
const every = +arg('every', '250')
const outRoot = arg('out', 'runs/vmbody')
const dir = `${outRoot}/${preset.key}/seed-${seed}`
await Deno.mkdir(`${dir}/frames`, { recursive: true })

const cfg = preset.config(seed)
const w = new VmWorld(cfg)
const n = w.n, W = n * SCALE, H = W + 128
const frame = new Uint8Array(W * H * 4)
const half = (src: Uint8Array) => { // world part only, 2x2 average -> (W/2) x (W/2) RGB
  const h = W >> 1, out = new Uint8Array(h * h * 3)
  for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) for (let c = 0; c < 3; c++) {
    const p = (q: number, r: number) => src[((2 * y + r) * W + 2 * x + q) * 4 + c]
    out[(y * h + x) * 3 + c] = (p(0, 0) + p(1, 0) + p(0, 1) + p(1, 1)) >> 2
  }
  return out
}
const contactAt = [1, 2, 3, 4, 5, 6, 7, 8].map((k) => Math.round((steps * k) / 8))
const stripAt = [cfg.virusOnset + 2000, Math.round(steps / 3), Math.round((2 * steps) / 3), steps]
const contact: Uint8Array[] = [], strip4: Uint8Array[] = []
const SIL_EVERY = 2500, BOX = 64
const silRows: Uint8Array[] = []
const stRows: Uint8Array[] = []

const census = await Deno.open(`${dir}/census.csv`, { write: true, create: true, truncate: true })
const shapesF = await Deno.open(`${dir}/shapes.tsv`, { write: true, create: true, truncate: true })
const sigsF = await Deno.open(`${dir}/sigs.tsv`, { write: true, create: true, truncate: true })
const enc = new TextEncoder()
await census.write(enc.encode('step,cells,bodies,multi,meanBody,in4plus,infected,infFrac,spores,signatures,births,deaths,hijacks,infections,moves,severs,captures,residual,topShape,topShapeCount,topMotif,topMotifCount\n'))
await shapesF.write(enc.encode('step\trank\tsize\tcount\tinfected\tkey\n'))
await sigsF.write(enc.encode('step\trank\tsig\tcells\tshare\n'))

const t0 = performance.now()
let peakInf = 0, lastCaptures = 0
const infSeries: number[] = []
for (let s = 1; s <= steps; s++) {
  w.tick()
  if (s % 100 === 0) {
    let in4 = 0
    for (let i = 0; i < w.nn; i++) if (w.alive[i] && w.size[w.root[i]] >= 4) in4++
    const caps = w.captures - lastCaptures; lastCaptures = w.captures
    const c = w.census()
    if (c.residual !== 0 || w.matterResidual() !== 0) throw new Error(`matter residual ${c.residual} at step ${s}`)
    const top = topShapes(w, 1)[0], vm = virusMotifs(w, 1)[0]
    const frac = c.cells ? c.infected / c.cells : 0
    peakInf = Math.max(peakInf, frac); infSeries.push(frac)
    await census.write(enc.encode([s, c.cells, c.bodies, c.multi, c.meanBody.toFixed(3), c.cells ? (in4 / c.cells).toFixed(4) : 0, c.infected, frac.toFixed(4), c.spores, c.signatures, c.births, c.deaths, c.hijacks, c.infections, c.moves, c.severs, caps, c.residual, top ? `"${top.key}"` : '', top?.count ?? 0, vm ? `"${vm.pair}"` : '', vm?.count ?? 0].join(',') + '\n'))
  }
  if (s % 500 === 0) {
    const sh = topShapes(w, 10, 3)
    for (let r = 0; r < sh.length; r++) await shapesF.write(enc.encode(`${s}\t${r + 1}\t${sh[r].size}\t${sh[r].count}\t${sh[r].infected}\t${sh[r].key}\n`))
    const sc = new Map<number, number>()
    let cells = 0
    for (let i = 0; i < w.nn; i++) if (w.alive[i]) { cells++; const g = w.signature(i); sc.set(g, (sc.get(g) ?? 0) + 1) }
    const top = [...sc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
    for (let r = 0; r < top.length; r++) await sigsF.write(enc.encode(`${s}\t${r + 1}\t${top[r][0].toString(16)}\t${top[r][1]}\t${(top[r][1] / Math.max(1, cells)).toFixed(4)}\n`))
  }
  if (s % 50 === 0) { const row = new Uint8Array(n * 4); paintRow(w, n >> 1, row, 0); stRows.push(row) }
  if (s % SIL_EVERY === 0) {
    const row = new Uint8Array(5 * BOX * BOX * 4)
    paintGallery(topShapes(w, 5), row, 5 * BOX, 0, 0, BOX)
    silRows.push(row)
  }
  const wantContact = contactAt.includes(s), wantStrip = stripAt.includes(s)
  if (s % every === 0 || wantContact || wantStrip) {
    paintWorld(w, frame)
    paintGallery(topShapes(w, 5), frame, W, 0, W, 128)
    if (s % every === 0) await Deno.writeFile(`${dir}/frames/f${String(s).padStart(6, '0')}.png`, await encodePng(W, H, rgbaToRgb(frame)))
    if (wantContact) contact.push(half(frame))
    if (wantStrip) strip4.push(half(frame))
  }
  if (s % 5000 === 0) {
    const ms = (performance.now() - t0) / s
    console.log(`${preset.key} seed ${seed} step ${s} ms/step ${ms.toFixed(2)} infected now ${((infSeries.at(-1) ?? 0) * 100).toFixed(1)}% peak ${(peakInf * 100).toFixed(1)}%`)
  }
}
census.close(); shapesF.close(); sigsF.close()

// sheets
const h = W >> 1
async function tile(imgs: Uint8Array[], cols: number, name: string) {
  const rows = Math.ceil(imgs.length / cols), out = new Uint8Array(cols * h * rows * h * 3)
  imgs.forEach((im, k) => {
    const cx = (k % cols) * h, cy = Math.floor(k / cols) * h
    for (let y = 0; y < h; y++) out.set(im.subarray(y * h * 3, (y + 1) * h * 3), ((cy + y) * cols * h + cx) * 3)
  })
  await Deno.writeFile(`${dir}/${name}`, await encodePng(cols * h, rows * h, out))
}
await tile(contact, 4, 'contact.png')
await tile(strip4, 4, 'strip4.png')
{
  const sw = 5 * BOX, sh = silRows.length * BOX, out = new Uint8Array(sw * sh * 4)
  silRows.forEach((r, k) => out.set(r, k * sw * BOX * 4))
  await Deno.writeFile(`${dir}/silhouettes.png`, await encodePng(sw, sh, rgbaToRgb(out)))
}
{
  const out = new Uint8Array(n * stRows.length * 4)
  stRows.forEach((r, k) => out.set(r, k * n * 4))
  await Deno.writeFile(`${dir}/spacetime.png`, await encodePng(n, stRows.length, rgbaToRgb(out)))
}
const ff = new Deno.Command('ffmpeg', {
  args: ['-y', '-loglevel', 'error', '-framerate', '24', '-pattern_type', 'glob', '-i', `${dir}/frames/f*.png`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', `${dir}/movie.mp4`],
  stdout: 'inherit', stderr: 'inherit',
})
const ffr = await ff.output()
// waves: count rises of the infected share through 2% after falling below 0.5%
let waves = 0, armed = true
for (const f of infSeries) { if (armed && f >= 0.02) { waves++; armed = false } else if (!armed && f < 0.005) armed = true }
const summary = {
  preset: preset.key, label: preset.label, seed, steps, msPerStep: +((performance.now() - t0) / steps).toFixed(2),
  peakInfectedShare: +peakInf.toFixed(4), infectedShareLast: infSeries.at(-1) ?? 0, waves2pct: waves,
  captures: w.captures, movie: ffr.success, config: cfg,
}
await Deno.writeTextFile(`${dir}/summary.json`, JSON.stringify(summary, null, 2))
console.log(JSON.stringify({ ...summary, config: undefined }))
