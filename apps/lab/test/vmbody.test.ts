// vmbody kernel: exact conservation, determinism and order-independence, fault-tolerant VM, execMask-gated
// infection, SEVER and body steps.
import { describe, expect, it } from 'vitest'
import { defaultConfig, ins, motif, OP, TAPE, type VmConfig, VmWorld } from '../src/vmbody/kernel.ts'

/** A small empty world for hand-built cases: no founders, plenty of ground matter, no captures. */
function small(over: Partial<VmConfig> = {}): VmWorld {
  return new VmWorld({ ...defaultConfig(7), n: 16, founders: 0, nut0: 400, virusOnset: 1e9, ageDen: 1e9, ...over }, { empty: true })
}
const site = (w: VmWorld, x: number, y: number) => y * w.n + x
const vir = (m0: number, m1: number, tag = 0) => m0 | (m1 << 8) | (tag << 16)

describe('vmbody conservation', () => {
  it('keeps matter exactly (residual 0) every step for 2,000 steps with plan viruses active', () => {
    const w = new VmWorld({ ...defaultConfig(11), n: 64, founders: 16, virusOnset: 150, captureEvery: 40 })
    let peakInfected = 0, hijacks = 0, infections = 0, births = 0
    for (let s = 0; s < 2000; s++) {
      w.tick()
      expect(w.matterResidual()).toBe(0)
      if (s % 50 === 49) {
        const c = w.census()
        peakInfected = Math.max(peakInfected, c.infected); hijacks += c.hijacks; infections += c.infections; births += c.births
      }
    }
    // the viral paths (capture, spread, hijack waste, leak, spores) actually ran
    expect(births).toBeGreaterThan(0)
    expect(peakInfected).toBeGreaterThan(0)
    expect(infections).toBeGreaterThan(0)
    expect(hijacks).toBeGreaterThan(0)
  })

  it('keeps matter exactly under the coat control too', () => {
    const w = new VmWorld({ ...defaultConfig(12), n: 48, founders: 10, virus: 'coat', virusOnset: 100, captureEvery: 40 })
    for (let s = 0; s < 600; s++) { w.tick(); expect(w.matterResidual()).toBe(0) }
  })
})

describe('vmbody determinism', () => {
  it('same seed gives the same state; visiting cells in reverse order changes nothing', () => {
    const cfg = { ...defaultConfig(5), n: 48, founders: 12, virusOnset: 100, captureEvery: 50 }
    const a = new VmWorld(cfg), b = new VmWorld(cfg), r = new VmWorld(cfg)
    r.reverse = true
    for (let s = 0; s < 500; s++) { a.tick(); b.tick(); r.tick() }
    expect(a.stateHash()).toBe(b.stateHash())
    expect(r.stateHash()).toBe(a.stateHash())
    expect(a.census().cells).toBeGreaterThan(0)
  })

  it('viruses-off and plan worlds are identical until the first capture', () => {
    const base = { ...defaultConfig(9), n: 48, founders: 12, virusOnset: 300 }
    const on = new VmWorld({ ...base, virus: 'plan' }), off = new VmWorld({ ...base, virus: 'off' })
    for (let s = 0; s < 300; s++) { on.tick(); off.tick() }
    expect(on.stateHash()).toBe(off.stateHash())
    for (let s = 0; s < 300; s++) { on.tick(); off.tick() }
    expect(on.stateHash()).not.toBe(off.stateHash())
  })
})

describe('vmbody VM is fault tolerant', () => {
  it('runs random 24-byte tapes with no crash, NaN or out-of-range state', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const w = small({ seed, virus: 'plan', virusOnset: 20, captureEvery: 10 })
      let x = seed * 2654435761 >>> 0
      const rnd = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) }
      for (let k = 0; k < 60; k++) {
        const i = rnd() % w.nn
        if (w.alive[i]) continue
        const tape = Array.from({ length: TAPE }, () => rnd() & 255)
        w.placeCell(i, tape, { store: 30 + (rnd() % 60), rot: rnd() & 3, coat: rnd() & 0xffff, pc: rnd() % TAPE })
        for (let d = 0; d < 4; d++) if (rnd() & 1 && w.alive[w.nb[i * 4 + d]]) w.bond(i, d)
      }
      for (let s = 0; s < 300; s++) {
        w.tick()
        expect(w.matterResidual()).toBe(0)
      }
      for (let i = 0; i < w.nn; i++) {
        expect(Number.isInteger(w.store[i]) && w.store[i] >= 0).toBe(true)
        expect(w.nut[i]).toBeGreaterThanOrEqual(0)
        expect(w.det[i]).toBeGreaterThanOrEqual(0)
        expect(w.pc[i]).toBeLessThan(TAPE)
        if (!w.alive[i]) { expect(w.store[i]).toBe(0); expect(w.bonds[i]).toBe(0) }
        else for (let d = 0; d < 4; d++) if (w.bonds[i] & (1 << d)) {
          const j = w.nb[i * 4 + d]
          expect(w.alive[j]).toBe(1)
          expect((w.bonds[j] >> (d ^ 2)) & 1).toBe(1)
        }
      }
      for (let k = 0; k < w.regs.length; k++) expect(w.regs[k] >= -128 && w.regs[k] <= 127).toBe(true)
    }
  })
})

describe('vmbody execMask gating', () => {
  // executes slots 0 and 1 only: r0 = store (changes), jump back to 0. Slots 10 and 11 hold code that never runs.
  const tape = new Array(TAPE).fill(0)
  tape[0] = ins(OP.SENSE_LOAD, 0, 0)
  tape[1] = ins(OP.JMP, 0, 0)
  tape[10] = ins(OP.GROW, 1, 2)
  tape[11] = ins(OP.PUMP, 1, 0)
  const live = vir(tape[0], tape[1]), silent = vir(tape[10], tape[11])

  it('matches only pairs of slots the cell has executed with effect', () => {
    const w = small({ virus: 'plan' })
    const i = site(w, 4, 4)
    w.placeCell(i, tape, { store: 200 })
    expect(w.matches(i, live)).toBe(false) // nothing executed yet
    w.tick()
    expect((w.execMask[i] & 3) === 3).toBe(true)
    expect((w.execMask[i] >> 10) & 3).toBe(0)
    expect(w.matches(i, live)).toBe(true)
    expect(w.matches(i, silent)).toBe(false)
    // the motif ignores register selects: same op, other destination register, still matches
    expect(motif(ins(OP.SENSE_LOAD, 0, 0))).toBe(motif(ins(OP.SENSE_LOAD, 2, 3)))
    expect(w.matches(i, vir(ins(OP.SENSE_LOAD, 3, 1), tape[1]))).toBe(true)
    // but a port is part of the motif
    expect(motif(ins(OP.GROW, 1, 2))).not.toBe(motif(ins(OP.GROW, 3, 2)))
  })

  it('an infected neighbour cannot infect through silent bytes, only through executed ones', () => {
    for (const [v, expectInfected] of [[silent, false], [live, true]] as const) {
      const w = small({ virus: 'plan', pContact: 256, pBond: 256, leak: 0 })
      const a = site(w, 5, 5), b = site(w, 6, 5)
      w.placeCell(a, tape, { store: 300 })
      w.placeCell(b, tape, { store: 300 })
      w.virus[b] = v
      for (let s = 0; s < 30; s++) w.tick()
      expect(w.alive[a]).toBe(1)
      expect(w.virus[a] >= 0).toBe(expectInfected)
    }
  })

  it('the coat control matches the coat, not the code', () => {
    const w = small({ virus: 'coat' })
    const i = site(w, 4, 4)
    w.placeCell(i, tape, { store: 200, coat: 0x1234 })
    w.tick()
    expect(w.matches(i, live)).toBe(false)
    expect(w.matches(i, vir(0x34, 0x12))).toBe(true)
  })
})

describe('vmbody bodies', () => {
  it('SEVER cuts a bond on both sides and the body splits in two', () => {
    const w = small()
    const a = site(w, 3, 3), b = site(w, 4, 3)
    const cut = new Array(TAPE).fill(0); cut[0] = ins(OP.SEVER, 1); cut[1] = ins(OP.JMP, 0, 0)
    w.placeCell(a, cut, { store: 100 })
    w.placeCell(b, [], { store: 100 })
    w.bond(a, 1)
    w.computeBodies()
    expect(w.root[a]).toBe(w.root[b])
    w.tick()
    expect(w.bonds[a]).toBe(0)
    expect(w.bonds[b]).toBe(0)
    expect(w.root[a]).not.toBe(w.root[b])
    expect(w.execMask[a] & 1).toBe(1)
    expect(w.matterResidual()).toBe(0)
  })

  it('a body whose cells vote together steps as one piece, carrying its bonds and mail', () => {
    const w = small({ moveMin: 3 })
    const go = new Array(TAPE).fill(0); go[0] = ins(OP.STEP_BODY, 1); go[1] = ins(OP.JMP, 0, 0)
    const xs = [3, 4, 5].map((x) => site(w, x, 8))
    for (const i of xs) w.placeCell(i, go, { store: 100 })
    w.bond(xs[0], 1); w.bond(xs[1], 1)
    w.mailIn[xs[2] * 4 + 3] = 42
    w.tick()
    const now = [4, 5, 6].map((x) => site(w, x, 8))
    for (const i of now) expect(w.alive[i]).toBe(1)
    expect(w.alive[site(w, 3, 8)]).toBe(0)
    expect(w.bonds[now[0]]).toBe(2)
    expect(w.bonds[now[1]]).toBe(10)
    expect(w.bonds[now[2]]).toBe(8)
    expect(w.mailIn[now[2] * 4 + 3]).toBe(42)
    expect(w.root[now[0]]).toBe(w.root[now[2]])
    expect(w.matterResidual()).toBe(0)
  })

  it('a lone cell cannot step (moveMin), two bodies contesting a site both stay', () => {
    const w = small({ moveMin: 1 })
    const goE = new Array(TAPE).fill(0); goE[0] = ins(OP.STEP_BODY, 1); goE[1] = ins(OP.JMP, 0, 0)
    const goW = new Array(TAPE).fill(0); goW[0] = ins(OP.STEP_BODY, 3); goW[1] = ins(OP.JMP, 0, 0)
    const a = site(w, 3, 3), b = site(w, 5, 3)
    w.placeCell(a, goE, { store: 100 }); w.placeCell(b, goW, { store: 100 })
    w.tick()
    expect(w.alive[a] && w.alive[b]).toBe(1)
    const w2 = small({ moveMin: 3 })
    w2.placeCell(a, goE, { store: 100 })
    w2.tick()
    expect(w2.alive[a]).toBe(1)
  })
})
