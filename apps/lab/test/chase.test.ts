import { describe, expect, it } from 'vitest'
import { Chase, probeConfig } from '../src/chase/kernel.ts'
import { tunedConfig } from '../src/chase/presets.ts'

const line = (w: Chase) => { const c = w.census(); return `step=${c.step} graz=${c.graz} hunt=${c.hunt} giant=${c.giant} meanM=${c.meanM.toFixed(1)} meanAim=${c.meanAim.toFixed(2)}` }
const hash = (w: Chase) => { let h = 2166136261; for (const a of [w.m, w.aim, w.mouth, w.adult, w.nut, w.lit]) for (let i = 0; i < a.length; i++) h = Math.imul(h ^ a[i], 16777619); return h >>> 0 }

describe('chase kernel', () => {
  it('reproduces the engine-search probe g4-opus-1 (rule arm, seed 59) census lines', () => {
    const w = new Chase(probeConfig())
    const got: string[] = []
    for (let s = 0; s <= 500; s++) { if (s % 250 === 0) got.push(line(w)); w.advance() }
    expect(got).toEqual([
      'step=0 graz=1466 hunt=120 giant=0 meanM=13.5 meanAim=0.62',
      'step=250 graz=29252 hunt=4821 giant=2 meanM=23.2 meanAim=1.24',
      'step=500 graz=28808 hunt=3277 giant=22 meanM=24.6 meanAim=1.10',
    ])
  })

  it('conserves matter exactly with every rule on, and is the same run for the same seed', () => {
    const cfg = { ...tunedConfig(), n: 96, flee: 3 }
    const a = new Chase(cfg), b = new Chase({ ...cfg })
    for (let s = 0; s < 400; s++) { a.advance(); b.advance(); if (s % 50 === 0) expect(a.total()).toBe(a.total0) }
    expect(a.total()).toBe(a.total0)
    expect(hash(a)).toBe(hash(b))
    expect(a.census().graz).toBeGreaterThan(0)
    const c = new Chase({ ...cfg, seed: cfg.seed + 1 })
    for (let s = 0; s < 400; s++) c.advance()
    expect(hash(c)).not.toBe(hash(a))
  })
})
