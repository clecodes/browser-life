import { describe, expect, it } from 'vitest'
import { Canopy, type CanopyConfig, defaultConfig, genomeOf, KIND, SPECK, traitsOf, TREE } from '../src/canopy/kernel.ts'
import { PRESETS, type PresetKey } from '../src/canopy/presets.ts'

const small = (k: PresetKey, seed: number): CanopyConfig => ({ ...PRESETS[k].make(), seed, w: 96, h: 48, founders: 60 })
const alive = (w: Canopy) => { let n = 0; for (let i = 0; i < w.nn; i++) if (w.kind[i]) n++; return n }

describe('canopy kernel', () => {
  for (const k of ['gradients', 'control', 'trophic'] as PresetKey[]) {
    it(`conserves matter exactly at every step for 2,000 steps on two seeds (${k})`, () => {
      for (const seed of [3, 4]) {
        const w = new Canopy(small(k, seed))
        for (let s = 0; s < 2000; s++) {
          w.advance()
          const r = w.matterResidual()
          if (r !== 0) throw new Error(`${k} seed ${seed} step ${s}: residual ${r}`)
        }
        expect(w.births).toBeGreaterThan(0)
      }
    })
  }

  it('is the same run for the same seed, bit for bit, and a different run for another seed', () => {
    const a = new Canopy(small('trophic', 9)), b = new Canopy(small('trophic', 9)), c = new Canopy(small('trophic', 10))
    for (let s = 0; s < 600; s++) { a.advance(); b.advance(); c.advance() }
    expect(a.stateHash()).toBe(b.stateHash())
    expect(a.census()).toEqual(b.census())
    expect(c.stateHash()).not.toBe(a.stateHash())
  })

  it('a lone speck on the dark floor dies out under opposing gradients but spreads in the uniform control', () => {
    const grad = new Canopy({ ...defaultConfig(), founders: 0 }, { empty: true })
    grad.plant(40, grad.h - 1, SPECK(), { kind: 'root', store: 48, charge: 512 })
    grad.resetTotal()
    for (let s = 0; s < 2000; s++) grad.advance()
    expect(alive(grad)).toBe(0)
    expect(grad.matterResidual()).toBe(0)

    const ctl = new Canopy({ ...defaultConfig(), uniform: 1, founders: 0 }, { empty: true })
    ctl.plant(40, ctl.h - 1, SPECK(), { kind: 'root', store: 48, charge: 512 })
    ctl.resetTotal()
    for (let s = 0; s < 2000; s++) ctl.advance()
    expect(alive(ctl)).toBeGreaterThan(5)
    expect(ctl.seedsMade).toBeGreaterThan(20)
  })

  it('a body that spans floor to light grows past the murk and seeds under opposing gradients', () => {
    const w = new Canopy({ ...defaultConfig(), founders: 0 }, { empty: true })
    w.plant(96, w.h - 1, TREE(), { kind: 'root', store: 48, charge: 512 })
    w.resetTotal()
    let firstSeed = -1
    for (let s = 0; s < 400; s++) { w.advance(); if (firstSeed < 0 && w.seedsMade > 0) firstSeed = s }
    const c = w.census()
    expect(firstSeed).toBeGreaterThan(0)
    expect(firstSeed).toBeLessThan(200)
    expect(c.maxHeight).toBeGreaterThanOrEqual(w.cfg.turbid - 4)
    expect(alive(w)).toBeGreaterThan(20)
    expect(w.matterResidual()).toBe(0)
  })

  it('a sideways arm snaps under its own lever load, and an endless plain stalk is crushed under its own weight', () => {
    // in the uniform control so light is no limit: up one cell, turn, then grow sideways forever
    const arm = genomeOf([{ dirA: 0, nextA: 1, dirB: 0, nextB: 0 }, { dirA: 1, nextA: 2, dirB: 0, nextB: 0 }, { dirA: 0, nextA: 2, dirB: 0, nextB: 0 }])
    const tr = traitsOf({ seedStore: 0, seedCharge: 0, seedRate: 0, darkT: 0 })
    const a = new Canopy({ ...defaultConfig(), uniform: 1, founders: 0, ageBase: 100000 }, { empty: true })
    const root = a.plant(40, a.h - 1, { genome: arm, traits: tr }, { kind: 'root', store: 64, charge: 1024 })
    a.resetTotal()
    let maxReach = 0
    for (let s = 0; s < 600; s++) {
      a.advance()
      let reach = 0
      for (let x = 1; x < 40; x++) if (a.kind[(a.h - 2) * a.w + 40 - x] === KIND.body) reach = x; else break
      maxReach = Math.max(maxReach, reach)
    }
    expect(a.fractures).toBeGreaterThan(0)
    expect(maxReach).toBeGreaterThan(2)
    expect(maxReach).toBeLessThan(20)
    expect(a.kind[root]).toBe(KIND.body)
    expect(a.matterResidual()).toBe(0)

    const stalk = genomeOf([{ dirA: 0, nextA: 0, dirB: 0, nextB: 0 }])
    const b = new Canopy({ ...defaultConfig(), uniform: 1, founders: 0, ageBase: 100000 }, { empty: true })
    b.plant(40, b.h - 1, { genome: stalk, traits: tr }, { kind: 'root', store: 64, charge: 1024 })
    b.resetTotal()
    let tallest = 0
    for (let s = 0; s < 600; s++) {
      b.advance()
      let top = b.h
      for (let y = 0; y < b.h; y++) if (b.kind[y * b.w + 40] === KIND.body) { top = y; break }
      tallest = Math.max(tallest, b.h - top)
    }
    expect(b.fractures).toBeGreaterThan(0)
    expect(tallest).toBeLessThan(b.h)
    expect(b.matterResidual()).toBe(0)
  })
})
