// The /chase/ page: a private lab page for the Chase world, with live dials.
import { CHASE_DIALS } from './dials.ts'
import { Chase, type ChaseConfig, probeConfig } from './kernel.ts'
import { tunedConfig } from './presets.ts'
import { paintRow, paintWorld } from './view.ts'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const view = $<HTMLCanvasElement>('view'), strip = $<HTMLCanvasElement>('strip'), counts = $<HTMLCanvasElement>('counts'), aims = $<HTMLCanvasElement>('aims')
const fmt = (x: number) => x.toLocaleString('en-US', { maximumFractionDigits: 1 })

let base: ChaseConfig = tunedConfig()
let cfg: ChaseConfig = { ...base }
let world!: Chase
let image!: ImageData
let running = true
let pace = 60
let history: number[][] = []
const STRIP_H = 320

// settings in the link, so a look can be shared: #key=value&...
function readHash() {
  const h = new URLSearchParams(location.hash.slice(1))
  if (h.get('preset') === 'probe') base = probeConfig()
  cfg = { ...base }
  for (const [k, v] of h) if (k in cfg && k !== 'hunt' && Number.isFinite(+v)) (cfg as unknown as Record<string, number>)[k] = +v
}
function writeHash() {
  const h = new URLSearchParams()
  if (base.rotDen === 0 && base.sight === 0) h.set('preset', 'probe')
  for (const k of Object.keys(cfg) as (keyof ChaseConfig)[]) if (cfg[k] !== base[k] && k !== 'hunt') h.set(k, String(cfg[k]))
  history_replace(h.toString())
}
function history_replace(s: string) { try { window.history.replaceState(null, '', s ? `#${s}` : location.pathname) } catch { /* ignore */ } }

function start() {
  world = new Chase(cfg)
  view.width = view.height = cfg.n
  image = new ImageData(cfg.n, cfg.n)
  strip.width = cfg.n; strip.height = STRIP_H
  strip.getContext('2d')!.clearRect(0, 0, strip.width, strip.height)
  history = []
  $('error').textContent = ''
  draw()
}

function draw() {
  paintWorld(world, image.data)
  view.getContext('2d')!.putImageData(image, 0, 0)
}

// the row-over-time strip: the middle row of the world, one line per step, newest at the bottom
const rowBuf = () => new ImageData(cfg.n, 1)
let rowImage = rowBuf()
function pushRow() {
  const g = strip.getContext('2d')!
  if (rowImage.width !== cfg.n) rowImage = rowBuf()
  g.drawImage(strip, 0, -1)
  paintRow(world, cfg.n >> 1, rowImage.data, 0)
  g.putImageData(rowImage, 0, STRIP_H - 1)
}

function drawCounts() {
  const g = counts.getContext('2d')!, W = counts.width, H = counts.height
  g.clearRect(0, 0, W, H)
  if (history.length < 2) return
  const max = [1, 1]
  for (const p of history) { max[0] = Math.max(max[0], p[0]); max[1] = Math.max(max[1], p[1]) }
  const col = ['#5fd083', '#ffa040']
  for (let k = 0; k < 2; k++) {
    g.strokeStyle = col[k]; g.lineWidth = 1.5; g.beginPath()
    history.forEach((p, x) => { const X = (x / (history.length - 1)) * W, Y = H - 4 - (p[k] / max[k]) * (H - 8); if (x) g.lineTo(X, Y); else g.moveTo(X, Y) })
    g.stroke()
  }
}

function drawAims() {
  const g = aims.getContext('2d')!, W = aims.width, H = aims.height
  const h = new Array(16).fill(0)
  for (let i = 0; i < world.nn; i++) if (world.m[i] && world.aim[i]) h[world.aim[i]]++
  const mx = Math.max(1, ...h)
  g.clearRect(0, 0, W, H)
  for (let a = 1; a < 16; a++) {
    g.fillStyle = `hsl(${(350 + (a - 1) * 9) % 360} 95% 58%)`
    const bh = (h[a] / mx) * (H - 2)
    g.fillRect((a - 1) * (W / 15) + 1, H - bh, W / 15 - 2, bh)
  }
}

let lastCensus = 0, rateSteps = 0, rateT = performance.now()
function readouts(force = false) {
  const now = performance.now()
  if (!force && now - lastCensus < 250) return
  lastCensus = now
  const c = world.census()
  history.push([c.graz, c.hunt + c.giant]); if (history.length > 600) history.shift()
  $('r-step').textContent = fmt(world.step)
  $('r-graz').textContent = fmt(c.graz)
  $('r-hunt').textContent = `${fmt(c.hunt + c.giant)} (${fmt(c.giant)} of mass 40 or more)`
  const hunters = c.hunt + c.giant, all = c.graz + hunters
  $('r-aim').textContent = hunters ? fmt((c.meanAim * all) / hunters) : 'none'
  $('r-res').textContent = world.total() === world.total0 ? 'balanced' : `OFF by ${world.total() - world.total0}`
  if (now - rateT > 900) { $('r-rate').textContent = fmt((rateSteps * 1000) / (now - rateT)); rateSteps = 0; rateT = now }
  drawCounts(); drawAims()
}

let owed = 0, last = performance.now()
function frame(now: number) {
  const dt = Math.min(100, now - last); last = now
  if (running) {
    owed = pace === 0 ? Infinity : Math.min(owed + (pace * dt) / 1000, pace)
    const until = performance.now() + 12
    let did = 0
    try {
      while (owed >= 1 && performance.now() < until) { world.advance(); pushRow(); owed--; did++ }
    } catch (e) { running = false; $('error').textContent = String(e) }
    if (pace === 0) owed = 0
    rateSteps += did
    if (did) { draw(); readouts() }
  }
  requestAnimationFrame(frame)
}

// dials
function buildDials() {
  const box = $('dials'); box.textContent = ''
  let group = ''
  for (const d of CHASE_DIALS) {
    if (d.group !== group) { group = d.group; const h = document.createElement('h3'); h.textContent = group; box.append(h) }
    const row = document.createElement('label'); row.className = 'dial'
    const name = document.createElement('span'); name.textContent = d.label
    const range = document.createElement('input'); range.type = 'range'; range.min = String(d.min); range.max = String(d.max); range.step = String(d.step)
    const num = document.createElement('input'); num.type = 'number'; num.min = String(d.min); num.max = String(d.max); num.step = String(d.step)
    const say = document.createElement('small')
    const show = () => {
      const v = cfg[d.key] as number
      range.value = num.value = String(v)
      say.textContent = d.say(v, cfg) + (d.restart ? ' (the world starts again)' : '')
      row.classList.toggle('changed', v !== base[d.key])
    }
    const set = (raw: string, commit: boolean) => {
      const v = Math.max(d.min, Math.min(d.max, Math.round(+raw)))
      if (!Number.isFinite(v)) return
      ;(cfg as unknown as Record<string, number>)[d.key] = v
      show(); writeHash()
      if (d.restart && commit) start()
    }
    range.addEventListener('input', () => set(range.value, false))
    range.addEventListener('change', () => set(range.value, true))
    num.addEventListener('change', () => set(num.value, true))
    row.append(name, range, num, say); box.append(row); show()
  }
}

function usePreset(c: ChaseConfig) {
  const keep = { seed: cfg.seed, n: cfg.n }
  base = c; cfg = { ...c, ...keep }
  buildDials(); writeHash(); start()
}

readHash()
$<HTMLInputElement>('seed').value = String(cfg.seed)
$<HTMLSelectElement>('size').value = String(cfg.n)
$<HTMLSelectElement>('pace').value = String(pace)
buildDials()
start()
$('play').addEventListener('click', () => { running = !running; $('play').textContent = running ? 'Pause' : 'Play' })
$('reset').addEventListener('click', start)
$('seed').addEventListener('change', () => { cfg.seed = Math.max(0, Math.floor(+$<HTMLInputElement>('seed').value) || 0); writeHash(); start() })
$('size').addEventListener('change', () => { cfg.n = +$<HTMLSelectElement>('size').value; writeHash(); start() })
$('pace').addEventListener('change', () => { pace = +$<HTMLSelectElement>('pace').value; owed = 0 })
$('preset-tuned').addEventListener('click', () => usePreset(tunedConfig()))
$('preset-fast').addEventListener('click', () => { usePreset(tunedConfig()); cfg.rotDen = 0; buildDials(); writeHash() })
$('preset-probe').addEventListener('click', () => usePreset(probeConfig()))
$('dials-link').addEventListener('click', async () => {
  writeHash()
  try { await navigator.clipboard.writeText(location.href); $('dials-note').textContent = 'Link copied.' } catch { $('dials-note').textContent = location.href }
})
requestAnimationFrame(frame)
