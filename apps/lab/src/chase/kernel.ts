// Chase: a small 2D world built around hunting. One creature per site on a torus, integer mass,
// conserved matter (creatures + ground food), counter-based randomness keyed on seed, step and site.
// Started as the engine-search probe g4-opus-1 (2026-12-02); with `probeConfig()` this kernel
// reproduces that probe's census lines exactly (see test/chase.test.ts).
//
// A creature carries three inherited numbers: aim (0 = grazer, 1..15 = hunter, and the prey size it
// is built for), mouth (how wide a range of prey sizes it can swallow) and adult (the mass at which
// it splits). Grazers eat ground food. Hunters eat only other creatures whose mass falls inside
// their own window, which scales with the hunter's mass. Everything a creature loses goes back to
// the ground where it stands.

export interface ChaseConfig {
  /** Side of the square world, in sites. */
  n: number
  seed: number
  /** Ground food on every site at the start. */
  nut0: number
  /** Share of sites that start with a grazer, in percent. */
  grazerPct: number
  /** Founding hunters per 192 x 192 sites. */
  hunters: number
  /** false = no hunters at all (the control). */
  hunt: boolean
  /** Width of the prey-size window, in halves of the mouth gene (2 = the probe's rule). */
  win2: number
  /** Share of a meal lost to the ground, in sixteenths. */
  gut: number
  /** A creature dies of age with chance 1 in this each step (0 = never). */
  deathDen: number
  /** Upkeep per step, out of 512: mass * upBase + mouth * mass * upMouth + aim * upAim (+ mass * upHunter for hunters). */
  upBase: number
  upMouth: number
  upAim: number
  upHunter: number
  /** Most ground food a grazer takes in one step. */
  bite: number
  /** Ground food spreads: each site sends food >> diffShift to each neighbour (0 = no spreading, least 2). */
  diffShift: number
  /** Chance out of 8 that a grazer steps to a richer empty neighbour. */
  gMove: number
  /** Chance out of 8 that a hunter that did not eat steps. */
  hMove: number
  /** Times per step a hunter may bite or step (1..4). */
  hPasses: number
  /** How far a hunter sees grazers, in sites (0 = blind, steps at random). */
  sight: number
  /** How far a grazer sees hunters and steps away from them, in sites (0 = never flees). */
  flee: number
  /** A step costs mass / moveCostDen. */
  moveCostDen: number
  /** Each gene changes by one with chance 1 in this at a split. */
  mutDen: number
  /** What creatures lose and leave is litter first, and each unit of litter turns into ground food with chance 1 in this per step (0 = it is food at once). */
  rotDen: number
}

/** The settings of the probe this world started from. */
export function probeConfig(): ChaseConfig {
  return {
    n: 192, seed: 59, nut0: 24, grazerPct: 4, hunters: 120, hunt: true, win2: 2, gut: 4, deathDen: 500,
    upBase: 8, upMouth: 1, upAim: 8, upHunter: 0, bite: 2, diffShift: 4, gMove: 8, hMove: 3, hPasses: 1,
    sight: 0, flee: 0, moveCostDen: 128, mutDen: 64, rotDen: 0,
  }
}

export interface Census { step: number; graz: number; hunt: number; giant: number; meanM: number; meanAim: number }

function mix(x: number): number {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return (x ^ (x >>> 16)) >>> 0
}

export class Chase {
  readonly n: number
  readonly nn: number
  /** Mass per site; 0 = no creature. */
  readonly m: Int32Array
  readonly aim: Uint8Array
  readonly mouth: Uint8Array
  readonly adult: Int16Array
  nut: Int32Array
  /** Litter per site: matter creatures lost that is not food yet. */
  readonly lit: Int32Array
  step = 0
  bites = 0
  splits = 0
  deaths = 0
  starved = 0
  readonly total0: number
  private nut2: Int32Array
  private readonly stamp: Int32Array
  private readonly nb: Int32Array
  private readonly seedMix: number
  private stepMix = 0
  private litter = false
  /** Start-of-step counts for sight: prefix sums of grazers and of hunters. */
  private readonly preG: Int32Array
  private readonly preH: Int32Array

  constructor(readonly cfg: ChaseConfig) {
    const n = (this.n = cfg.n), nn = (this.nn = n * n)
    this.m = new Int32Array(nn)
    this.aim = new Uint8Array(nn)
    this.mouth = new Uint8Array(nn)
    this.adult = new Int16Array(nn)
    this.nut = new Int32Array(nn).fill(cfg.nut0)
    this.nut2 = new Int32Array(nn)
    this.lit = new Int32Array(nn)
    this.stamp = new Int32Array(nn).fill(-1)
    this.preG = new Int32Array((n + 1) * (n + 1))
    this.preH = new Int32Array((n + 1) * (n + 1))
    this.seedMix = mix(cfg.seed + 0x9e3779b9)
    const nb = (this.nb = new Int32Array(nn * 4))
    for (let i = 0; i < nn; i++) {
      const x = i % n, y = (i / n) | 0
      nb[i * 4] = y * n + ((x + 1) % n)
      nb[i * 4 + 1] = y * n + ((x + n - 1) % n)
      nb[i * 4 + 2] = ((y + 1) % n) * n + x
      nb[i * 4 + 3] = ((y + n - 1) % n) * n + x
    }
    // founders, from their own stream
    let fs = mix(cfg.seed * 7919 + 13)
    const frnd = () => (fs = mix(fs + 0x9e3779b9))
    for (let i = 0; i < nn; i++) if (frnd() % 100 < cfg.grazerPct) {
      const A = 12 + (frnd() % 29)
      this.m[i] = A >> 1; this.aim[i] = 0; this.mouth[i] = 1 + (frnd() % 4); this.adult[i] = A
    }
    if (cfg.hunt) {
      const count = Math.round((cfg.hunters * nn) / (192 * 192))
      for (let k = 0; k < count; k++) {
        const i = frnd() % nn
        if (this.m[i]) { k--; continue }
        this.m[i] = 24; this.aim[i] = 6 + (frnd() % 5); this.mouth[i] = 3; this.adult[i] = 40
      }
    }
    this.total0 = this.total()
  }

  total(): number { let t = 0; for (let i = 0; i < this.nn; i++) t += this.m[i] + this.nut[i] + this.lit[i]; return t }

  census(): Census {
    let g = 0, hu = 0, gi = 0, sm = 0, sa = 0, c = 0
    const { m, aim } = this
    for (let i = 0; i < this.nn; i++) if (m[i]) {
      c++; sm += m[i]; sa += aim[i]
      if (aim[i] === 0) g++; else if (m[i] >= 40) gi++; else hu++
    }
    return { step: this.step, graz: g, hunt: hu, giant: gi, meanM: c ? sm / c : 0, meanAim: c ? sa / c : 0 }
  }

  private rnd(cell: number, k: number): number { return mix(this.stepMix ^ mix(cell * 64 + k)) }

  /** Matter leaving a creature lands on site i. */
  private drop(i: number, x: number) { if (this.cfg.rotDen > 0) { this.lit[i] += x; this.litter = true } else this.nut[i] += x }

  private die(i: number) { this.drop(i, this.m[i]); this.m[i] = 0; this.deaths++ }

  /** Count in the torus rectangle starting at (x0, y0), w by h sites (w, h < n). */
  private rect(pre: Int32Array, x0: number, y0: number, w: number, h: number): number {
    const n = this.n, s = n + 1
    x0 = ((x0 % n) + n) % n; y0 = ((y0 % n) + n) % n
    const box = (ax: number, ay: number, bx: number, by: number) => pre[by * s + bx] - pre[ay * s + bx] - pre[by * s + ax] + pre[ay * s + ax]
    const x1 = x0 + w, y1 = y0 + h
    const xa = Math.min(x1, n), ya = Math.min(y1, n)
    let t = box(x0, y0, xa, ya)
    if (x1 > n) t += box(0, y0, x1 - n, ya)
    if (y1 > n) { t += box(x0, 0, xa, y1 - n); if (x1 > n) t += box(0, 0, x1 - n, y1 - n) }
    return t
  }

  /** How many of `pre`'s kind lie within r sites on the side of site i that direction d faces. */
  private seen(pre: Int32Array, i: number, d: number, r: number): number {
    const n = this.n, x = i % n, y = (i / n) | 0, w = 2 * r + 1
    return d === 0 ? this.rect(pre, x + 1, y - r, r, w) : d === 1 ? this.rect(pre, x - r, y - r, r, w)
      : d === 2 ? this.rect(pre, x - r, y + 1, w, r) : this.rect(pre, x - r, y - r, w, r)
  }

  private snapshot() {
    const n = this.n, s = n + 1, { m, aim, preG, preH } = this
    for (let y = 0; y < n; y++) {
      let rg = 0, rh = 0
      for (let x = 0; x < n; x++) {
        const i = y * n + x
        if (m[i]) { if (aim[i] === 0) rg++; else rh++ }
        preG[(y + 1) * s + x + 1] = preG[y * s + x + 1] + rg
        preH[(y + 1) * s + x + 1] = preH[y * s + x + 1] + rh
      }
    }
  }

  private moveTo(i: number, to: number, key: number, k: number): number {
    const { m, aim, mouth, adult, cfg } = this
    let mc = (m[i] / cfg.moveCostDen) | 0
    if (this.rnd(i, k) % cfg.moveCostDen < m[i] % cfg.moveCostDen) mc++
    m[i] -= mc; this.drop(i, mc)
    m[to] = m[i]; aim[to] = aim[i]; mouth[to] = mouth[i]; adult[to] = adult[i]; this.stamp[to] = key; m[i] = 0
    return to
  }

  /** One creature's turn. pass 0 is the full turn; later passes let a hunter bite or step again. */
  private act(i: number, key: number, pass: number) {
    const { m, nut, aim, mouth, adult, nb, cfg } = this
    const K = pass * 12
    if (pass === 0) {
      // upkeep, with the remainder paid by chance, to the ground
      const num = m[i] * cfg.upBase + mouth[i] * m[i] * cfg.upMouth + cfg.upAim * aim[i] + (aim[i] ? m[i] * cfg.upHunter : 0)
      let c = (num / 512) | 0
      if (this.rnd(i, 1) % 512 < num % 512) c++
      if (c > m[i]) c = m[i]
      m[i] -= c; this.drop(i, c)
      if (m[i] < 4) { this.starved++; this.die(i); return }
      if (cfg.deathDen > 0 && this.rnd(i, 2) % cfg.deathDen === 0) { this.die(i); return }
    }
    let ate = false
    if (aim[i] === 0) {
      const g = Math.min(cfg.bite, nut[i]); nut[i] -= g; m[i] += g; ate = g > 0
    } else {
      const lo = m[i] * (4 * aim[i] - mouth[i] * cfg.win2), hi = m[i] * (4 * aim[i] + mouth[i] * cfg.win2)
      const s0 = this.rnd(i, K + 3) & 3
      for (let q = 0; q < 4; q++) {
        const j = nb[i * 4 + ((s0 + q) & 3)]
        if (m[j] > 0) {
          const p = 64 * m[j]
          if (p >= lo && p <= hi) {
            const loss = ((m[j] * cfg.gut) / 16) | 0
            m[i] += m[j] - loss; this.drop(j, loss); m[j] = 0; this.bites++; ate = true; break
          }
        }
      }
    }
    // step
    let to = -1
    if (aim[i] === 0) {
      if (cfg.gMove >= 8 || (this.rnd(i, 12 + 36) & 7) < cfg.gMove) {
        const s0 = this.rnd(i, 4) & 3
        let fled = false
        if (cfg.flee > 0) {
          // step away from the side with the most hunters in view
          // ties go to a side picked at random, so no direction is favoured
          let worst = 0, wd = -1, ties = 0
          const rt = this.rnd(i, 4) >>> 8
          for (let d = 0; d < 4; d++) {
            const c = this.seen(this.preH, i, d, cfg.flee)
            if (c > worst) { worst = c; wd = d; ties = 1 } else if (c === worst && c > 0 && (rt >>> (d * 5)) % ++ties === 0) wd = d
          }
          if (wd >= 0) { const j = nb[i * 4 + (wd ^ 1)]; if (m[j] === 0) { to = j; fled = true } }
        }
        if (!fled) {
          let best = nut[i] + 1
          for (let q = 0; q < 4; q++) { const j = nb[i * 4 + ((s0 + q) & 3)]; if (m[j] === 0 && nut[j] > best) { best = nut[j]; to = j } }
        }
      }
    } else if (!ate && (this.rnd(i, K + 5) & 7) < cfg.hMove) {
      const s0 = this.rnd(i, K + 6) & 3
      if (cfg.sight > 0) {
        // ties go to a side picked at random, so no direction is favoured
        let best = 0, ties = 0
        const rt = this.rnd(i, K + 6) >>> 8
        for (let d = 0; d < 4; d++) {
          const j = nb[i * 4 + d]
          if (m[j] !== 0) continue
          const c = this.seen(this.preG, i, d, cfg.sight)
          if (c > best) { best = c; to = j; ties = 1 } else if (c === best && c > 0 && (rt >>> (d * 5)) % ++ties === 0) to = j
        }
      }
      if (to < 0) for (let q = 0; q < 4; q++) { const j = nb[i * 4 + ((s0 + q) & 3)]; if (m[j] === 0) { to = j; break } }
    }
    if (to >= 0) i = this.moveTo(i, to, key, K + 7)
    // split
    if (pass === 0 && m[i] >= adult[i]) {
      const s0 = this.rnd(i, 8) & 3
      for (let q = 0; q < 4; q++) {
        const j = nb[i * 4 + ((s0 + q) & 3)]
        if (m[j] === 0) {
          const ch = m[i] >> 1; m[j] = ch; m[i] -= ch; this.stamp[j] = key
          aim[j] = aim[i]; mouth[j] = mouth[i]; adult[j] = adult[i]
          const r1 = this.rnd(i, 9), r2 = this.rnd(i, 10), r3 = this.rnd(i, 11)
          const sgn = (r: number) => ((r >>> 8) & 1 ? 1 : -1)
          const md = cfg.mutDen
          if (md > 0) {
            if (cfg.hunt && r1 % md === 0) aim[j] = Math.max(0, Math.min(15, aim[j] + sgn(r1)))
            if (r2 % md === 0) mouth[j] = Math.max(1, Math.min(8, mouth[j] + sgn(r2)))
            if (r3 % md === 0) adult[j] = Math.max(8, Math.min(160, adult[j] + sgn(r3)))
          }
          this.splits++; break
        }
      }
    }
  }

  private rot() {
    const d = this.cfg.rotDen, { lit, nut, nn } = this
    for (let i = 0; i < nn; i++) {
      const l = lit[i]
      if (!l) continue
      let c = (l / d) | 0
      if (this.rnd(i, 49) % d < l % d) c++
      lit[i] -= c; nut[i] += c
    }
  }

  private diffuse() {
    const s = this.cfg.diffShift
    if (s < 2) return
    const { nut, nut2, nb, nn } = this
    for (let i = 0; i < nn; i++) nut2[i] = nut[i] - 4 * (nut[i] >> s)
    for (let i = 0; i < nn; i++) { const f = nut[i] >> s; if (f) for (let d = 0; d < 4; d++) nut2[nb[i * 4 + d]] += f }
    this.nut = nut2; this.nut2 = nut
  }

  /** Advance one step. Settings are read from `cfg` each step, so they can be changed while running. */
  advance() {
    const { n, m, aim, stamp, cfg } = this
    this.stepMix = mix(this.seedMix ^ Math.imul(this.step, 0x85ebca6b))
    if (cfg.sight > 0 || cfg.flee > 0) this.snapshot()
    const passes = Math.max(1, Math.min(4, cfg.hPasses | 0))
    const off = this.step % 9
    for (let pass = 0; pass < passes; pass++) {
      const key = this.step * 4 + pass
      // nine interleaved sub-passes: creatures acting in the same sub-pass never share a neighbour,
      // so the order inside one cannot matter
      for (let pp = 0; pp < 9; pp++) {
        const ph = (pp + off) % 9, px0 = ph % 3, py0 = (ph / 3) | 0
        for (let y = py0; y < n; y += 3) for (let x = px0; x < n; x += 3) {
          const i = y * n + x
          if (m[i] && stamp[i] !== key && (pass === 0 || aim[i] !== 0)) { stamp[i] = key; this.act(i, key, pass) }
        }
      }
    }
    if (cfg.rotDen > 0) this.rot()
    else if (this.litter) { // slow rot was switched off mid-run: what litter is left becomes food now
      for (let i = 0; i < this.nn; i++) { this.nut[i] += this.lit[i]; this.lit[i] = 0 }
      this.litter = false
    }
    this.diffuse()
    this.step++
  }
}
