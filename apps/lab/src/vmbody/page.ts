// The /vmbody/ page: a private lab page for the VM Bodies world.
import { topShapes, virusMotifs, VmWorld } from './kernel.ts'
import { PRESETS, presetByKey, type Preset } from './presets.ts'
import { paintGallery, paintRow, paintWorld, SCALE } from './view.ts'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const view = $<HTMLCanvasElement>('view'), gallery = $<HTMLCanvasElement>('gallery'), strip = $<HTMLCanvasElement>('strip'), chart = $<HTMLCanvasElement>('chart')
const fmt = (x: number, d = 0) => x.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d })

let preset: Preset = PRESETS[0]
let world!: VmWorld
let image!: ImageData
let galImage!: ImageData
let running = true
let pace = 60
let history: { cells: number; inf: number }[] = []
const STRIP_H = strip.height

function readHash() {
  const h = new URLSearchParams(location.hash.slice(1))
  preset = presetByKey(h.get('preset') ?? 'plan')
  if (h.get('seed')) $<HTMLInputElement>('seed').value = h.get('seed')!
  if (h.get('onset')) $<HTMLInputElement>('onset').value = h.get('onset')!
}
function writeHash() {
  const h = new URLSearchParams({ preset: preset.key, seed: $<HTMLInputElement>('seed').value, onset: $<HTMLInputElement>('onset').value })
  try { window.history.replaceState(null, '', `#${h}`) } catch { /* ignore */ }
}

function renderPresets() {
  const box = $('presets')
  box.textContent = ''
  for (const p of PRESETS) {
    const b = document.createElement('button')
    b.type = 'button'
    b.setAttribute('aria-pressed', String(p === preset))
    b.textContent = p.label
    const s = document.createElement('small'); s.textContent = p.blurb; b.append(s)
    b.onclick = () => { preset = p; renderPresets(); start() }
    box.append(b)
  }
}

function start() {
  try {
    const seed = Math.max(0, Math.floor(+$<HTMLInputElement>('seed').value || 0))
    const onset = Math.max(0, Math.floor(+$<HTMLInputElement>('onset').value || 0))
    world = new VmWorld({ ...preset.config(seed), virusOnset: onset })
    const W = world.n * SCALE
    view.width = view.height = W
    image = new ImageData(W, W)
    galImage = new ImageData(gallery.width, gallery.height)
    strip.width = world.n
    strip.getContext('2d')!.clearRect(0, 0, strip.width, STRIP_H)
    history = []
    $('error').textContent = ''
    writeHash()
    draw()
    readout()
  } catch (e) { $('error').textContent = String(e) }
}

function draw() {
  paintWorld(world, image.data)
  view.getContext('2d')!.putImageData(image, 0, 0)
  galImage.data.fill(0)
  paintGallery(topShapes(world, 5), galImage.data, gallery.width, 0, 0, 128)
  gallery.getContext('2d')!.putImageData(galImage, 0, 0)
}

let rowImage: ImageData | null = null
function pushRow() {
  const g = strip.getContext('2d')!
  if (!rowImage || rowImage.width !== world.n) rowImage = new ImageData(world.n, 1)
  g.drawImage(strip, 0, -1)
  paintRow(world, world.n >> 1, rowImage.data, 0)
  g.putImageData(rowImage, 0, STRIP_H - 1)
}

function drawChart() {
  const g = chart.getContext('2d')!, W = chart.width, H = chart.height
  g.fillStyle = '#05080a'; g.fillRect(0, 0, W, H)
  if (history.length < 2) return
  const xs = history.slice(-W)
  const maxC = Math.max(1, ...xs.map((p) => p.cells))
  const line = (f: (p: { cells: number; inf: number }) => number, colour: string) => {
    g.strokeStyle = colour; g.lineWidth = 1.5; g.beginPath()
    xs.forEach((p, k) => { const x = (k / (xs.length - 1)) * (W - 1), y = H - 2 - f(p) * (H - 4); k ? g.lineTo(x, y) : g.moveTo(x, y) })
    g.stroke()
  }
  line((p) => p.cells / maxC, '#8a949a')
  line((p) => Math.min(1, p.inf * 2), '#e23ce6')
}

function readout() {
  const c = world.census()
  $('r-step').textContent = fmt(world.step)
  $('r-cells').textContent = fmt(c.cells)
  $('r-multi').textContent = fmt(c.multi)
  $('r-mean').textContent = fmt(c.meanBody, 1)
  $('r-inf').textContent = `${fmt(c.infected)} (${fmt(c.cells ? (100 * c.infected) / c.cells : 0, 1)}%)`
  $('r-spores').textContent = fmt(c.spores)
  $('r-sigs').textContent = fmt(c.signatures)
  const res = world.matterResidual(), el = $('r-res')
  el.textContent = res === 0 ? 'balanced' : `off by ${res}`
  el.className = res === 0 ? 'ok' : 'bad'
  const vm = virusMotifs(world, 5)
  $('motifs').textContent = preset.key === 'off' ? 'viruses are off in this world' : vm.length ? vm.map((v) => `${String(v.count).padStart(5)}  ${v.pair}`).join('\n') : world.step < world.cfg.virusOnset ? `viruses arrive at step ${fmt(world.cfg.virusOnset)}` : 'none right now'
  history.push({ cells: c.cells, inf: c.cells ? c.infected / c.cells : 0 })
  drawChart()
}

let last = performance.now(), owed = 0, rateSteps = 0, rateT = performance.now(), sinceReadout = 0
function frame(now: number) {
  const dt = Math.min(250, now - last); last = now
  if (running) {
    owed += pace ? (pace * dt) / 1000 : 1e9
    const t0 = performance.now()
    let ran = 0
    while (owed >= 1 && performance.now() - t0 < 30) {
      world.tick(); owed--; ran++; rateSteps++; sinceReadout++
      if (world.step % 4 === 0) pushRow()
    }
    if (owed > 4) owed = pace ? 4 : 0
    if (ran) draw()
    if (sinceReadout >= 25) { sinceReadout = 0; readout() }
  }
  if (now - rateT > 1000) { $('r-rate').textContent = fmt((rateSteps * 1000) / (now - rateT)); rateSteps = 0; rateT = now }
  requestAnimationFrame(frame)
}

$('play').onclick = () => { running = !running; $('play').textContent = running ? 'Pause' : 'Play' }
$('reset').onclick = () => start()
$<HTMLSelectElement>('pace').onchange = (e) => { pace = +(e.target as HTMLSelectElement).value }
for (const id of ['seed', 'onset']) $<HTMLInputElement>(id).onchange = () => start()

readHash()
renderPresets()
pace = +$<HTMLSelectElement>('pace').value
start()
requestAnimationFrame(frame)
