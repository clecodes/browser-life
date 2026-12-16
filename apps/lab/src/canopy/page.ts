// The /canopy/ page: a private lab page for the Canopy ("Roots & Leaves") world. Thin over the kernel and view
// that the headless tool and the tests also run.
import { Canopy } from './kernel.ts'
import { PRESETS, type PresetKey } from './presets.ts'
import { CLASS_RGB, type ColourBy, paintProfile, paintWorld } from './view.ts'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const view = $<HTMLCanvasElement>('view'), strip = $<HTMLCanvasElement>('strip'), classes = $<HTMLCanvasElement>('classes')
const fmt = (x: number, d = 0) => x.toLocaleString('en-US', { maximumFractionDigits: d })

let preset: PresetKey = 'gradients'
let seed = 1
let world!: Canopy
let image!: ImageData
let running = true
let pace = 0
let colour: ColourBy = 'clade'
let series: number[][] = []
const STRIP_H = strip.height
const STRIP_EVERY = 25

function readHash() {
  const h = new URLSearchParams(location.hash.slice(1))
  const p = h.get('preset')
  if (p && p in PRESETS) preset = p as PresetKey
  if (h.get('seed') && Number.isFinite(+h.get('seed')!)) seed = Math.max(0, Math.floor(+h.get('seed')!))
}
function writeHash() {
  try { window.history.replaceState(null, '', `#preset=${preset}&seed=${seed}`) } catch { /* ignore */ }
}

function start() {
  world = new Canopy({ ...PRESETS[preset].make(), seed })
  view.width = world.w; view.height = world.h
  image = new ImageData(world.w, world.h)
  strip.width = world.w
  const g = strip.getContext('2d')!
  g.fillStyle = '#0b1114'; g.fillRect(0, 0, strip.width, strip.height)
  series = []
  $('error').textContent = ''
  for (const k of Object.keys(PRESETS) as PresetKey[]) $(`p-${k}`).classList.toggle('on', k === preset)
  $('preset-say').textContent = PRESETS[preset].say
  draw(); readouts(true)
}

function draw() {
  paintWorld(world, image.data, colour, colour === 'strategy' ? world.bodies().cls : undefined)
  view.getContext('2d')!.putImageData(image, 0, 0)
}

let rowImage: ImageData | null = null
function pushProfile() {
  const g = strip.getContext('2d')!
  if (!rowImage || rowImage.width !== world.w) rowImage = new ImageData(world.w, 1)
  g.drawImage(strip, 0, -1)
  paintProfile(world, rowImage.data, 0)
  g.putImageData(rowImage, 0, STRIP_H - 1)
}

function drawClasses() {
  const g = classes.getContext('2d')!, W = classes.width, H = classes.height
  g.clearRect(0, 0, W, H)
  if (series.length < 2) return
  let mx = 1
  for (const c of series) mx = Math.max(mx, c.reduce((a, b) => a + b, 0))
  const n = series.length
  for (let x = 0; x < W; x++) {
    const c = series[Math.min(n - 1, Math.floor((x / W) * n))]
    let acc = 0
    for (let k = 1; k < c.length; k++) {
      const [r, gg, b] = CLASS_RGB[k]
      g.fillStyle = `rgb(${r},${gg},${b})`
      const y0 = H - ((acc + c[k]) / mx) * H, y1 = H - (acc / mx) * H
      g.fillRect(x, y0, 1, y1 - y0)
      acc += c[k]
    }
  }
}

let lastCensus = 0, rateSteps = 0, rateT = performance.now()
function readouts(force = false) {
  const now = performance.now()
  if (!force && now - lastCensus < 400) return
  lastCensus = now
  const c = world.census()
  series.push(c.byClass.slice()); if (series.length > 768) series.shift()
  $('r-step').textContent = fmt(world.step)
  $('r-cells').textContent = `${fmt(c.cells)} / ${fmt(c.seeds)} / ${fmt(c.grazers)}`
  $('r-bodies').textContent = `${fmt(c.bodies)} (${fmt(c.bodiesByClass[2])})`
  $('r-gen').textContent = c.meanGen > 0 ? `${fmt(c.meanGen, 1)} (${fmt(world.step / c.meanGen)})` : '0'
  $('r-speck').textContent = `${fmt(100 * c.speckGenomeShare)}%`
  $('r-frac').textContent = `${fmt(world.fractures)} (${fmt(world.bigFalls)})`
  const res = world.matterResidual()
  $('r-res').textContent = res === 0 ? 'balanced (residual 0)' : `OFF by ${res}`
  if (now - rateT > 900) { $('r-rate').textContent = fmt((rateSteps * 1000) / (now - rateT)); rateSteps = 0; rateT = now }
  drawClasses()
}

function advance() {
  world.advance()
  if (world.step % STRIP_EVERY === 0) pushProfile()
}

let owed = 0, last = performance.now()
function frame(now: number) {
  const dt = Math.min(100, now - last); last = now
  if (running) {
    owed = pace === 0 ? Infinity : Math.min(owed + (pace * dt) / 1000, pace)
    const until = performance.now() + 14
    let did = 0
    try {
      while (owed >= 1 && performance.now() < until) { advance(); owed--; did++ }
    } catch (e) { running = false; $('error').textContent = String(e) }
    if (pace === 0) owed = 0
    rateSteps += did
    if (did) { draw(); readouts() }
  }
  requestAnimationFrame(frame)
}

readHash()
$<HTMLInputElement>('seed').value = String(seed)
start()
$('play').addEventListener('click', () => { running = !running; $('play').textContent = running ? 'Pause' : 'Play' })
$('step').addEventListener('click', () => { running = false; $('play').textContent = 'Play'; advance(); draw(); readouts(true) })
$('reset').addEventListener('click', start)
$('seed').addEventListener('change', () => { seed = Math.max(0, Math.floor(+$<HTMLInputElement>('seed').value) || 0); writeHash(); start() })
$('pace').addEventListener('change', () => { pace = +$<HTMLSelectElement>('pace').value; owed = 0 })
$('colour').addEventListener('change', () => { colour = $<HTMLSelectElement>('colour').value as ColourBy; draw() })
for (const k of Object.keys(PRESETS) as PresetKey[]) $(`p-${k}`).addEventListener('click', () => { preset = k; writeHash(); start() })
requestAnimationFrame(frame)
