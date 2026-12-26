// Fern in a volume (src/fern-volume): the CPU version keeps matter exact, hold only ever slows tissue, the light is even, and the
// shader rewrite still fits the 3D jar's sources. GPU against CPU, bit for bit: experiments/fern-volume/twin.ts.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { CH, cellCount, validateConfig } from "@bl/schema";
import { affinityShader3, flowShader3, lightShader3 } from "../../../packages/sim-gpu/src/shaders3d.ts";
import { FERN_VOLUME_DEFAULTS, FernVolumeRef, MAX_REACH, MIN_REACH, fernVolumeConfig, fernVolumeShader, fernVolumeWorld, risingFood } from "../src/fern-volume/model.ts";
import { SURFACE, crispShader, packFern } from "../src/fern-volume/look.ts";
import { WGSL } from "../src/volume3d/approaches/raymarch/shader.ts";
import { emptyPacked } from "../src/volume3d/pack.ts";
import { SETUPS } from "../src/fern-volume/setups.ts";

const small = { ...FERN_VOLUME_DEFAULTS, size: 16, depth: 16, radius: 4, reach: 5, hold: 8, food: 64, spread: 1, pull: 204, biomass: 256, mu: 120, sigma: 80 };
type Insides = { disp: Uint32Array; Lbuf: Uint32Array };

describe("fern in a volume", () => {
  it("keeps matter and energy exact while it grows", () => {
    const sim = new FernVolumeRef(fernVolumeWorld(small), small), n = cellCount(sim.cfg);
    const matter = () => sim.state.cells.subarray(0, 4 * n).reduce((a, b) => a + b, 0);
    const bound = () => sim.state.cells.subarray(CH.B * n, (CH.B + 1) * n).reduce((a, b) => a + b, 0) + sim.state.cells.subarray(CH.P * n, (CH.P + 1) * n).reduce((a, b) => a + b, 0);
    expect([CH.A, CH.B, CH.C, CH.P].sort()).toEqual([0, 1, 2, 3]);
    const c = sim.cfg, worth = new Map([[CH.A, c.eA], [CH.B, c.eB], [CH.C, c.eC], [CH.P, c.eP], [CH.E, 1], [CH.S, 1]]);
    const energy = () => { let e = 0n; for (const [ch, k] of worth) for (let i = 0; i < n; i++) e += BigInt(k * sim.state.cells[ch * n + i]!); return e + sim.state.heatOut - sim.state.lightIn; };
    const m0 = matter(), b0 = bound(), e0 = energy();
    for (let t = 0; t < 40; t++) { sim.step(); expect(matter()).toBe(m0); }
    expect(energy()).toBe(e0);
    expect(sim.state.lightIn).toBeGreaterThan(0n);
    expect(bound()).toBeGreaterThan(b0);
  });

  it("only ever slows tissue, and most where polymer is thick", () => {
    const start = fernVolumeWorld(small), n = cellCount(start.cfg);
    for (let i = 0; i < n; i++) if (start.cells[CH.B * n + i]! > 0 && i % 2) start.cells[CH.P * n + i] = 5000;
    const run = (hold: number) => { const s = new FernVolumeRef(structuredClone(start), { reach: 5, hold }); s.affinity(); s.flow(); return (s as unknown as Insides).disp; };
    const free = run(0), held = run(8);
    let slower = 0;
    for (let i = 0; i < n; i++) for (const sh of [0, 8, 16]) {
      const f = Math.abs(((free[i]! >>> sh) & 255) - 64), h = Math.abs(((held[i]! >>> sh) & 255) - 64);
      expect(h).toBeLessThanOrEqual(f);
      if (start.cells[CH.P * n + i]! === 5000) expect(h).toBe(0);
      if (h < f) slower++;
    }
    expect(slower).toBeGreaterThan(0);
  });

  it("lights every cell alike", () => {
    const sim = new FernVolumeRef(fernVolumeWorld(small), small);
    sim.lightColumn();
    expect(new Set((sim as unknown as Insides).Lbuf)).toEqual(new Set([200]));
  });

  it("still fits the 3D jar's shaders, and refuses changed ones", () => {
    const c = fernVolumeConfig(small);
    for (let reach = MIN_REACH; reach <= MAX_REACH; reach++) expect(fernVolumeShader("affinity3", affinityShader3(c), { reach, hold: 8 })).toContain(`TILE_W - ${reach}u`);
    expect(fernVolumeShader("flow3", flowShader3(c), small)).toContain("(dz * 8) / held");
    expect(fernVolumeShader("light3", lightShader3(c), small)).not.toContain("L * T");
    expect(() => fernVolumeShader("light3", "changed", small)).toThrow("3D shader");
    expect(() => fernVolumeConfig({ ...small, reach: 7 })).toThrow(RangeError);
  });

  it("senses twice as far at stride 2: smoothed mass, every second cell, the same answer from every side", () => {
    const s = { ...small, size: 32, depth: 32, reach: 4, stride: 2 }, start = fernVolumeWorld(s), n = cellCount(start.cfg), at = (x: number, y: number, z: number) => (z * 32 + y) * 32 + x;
    start.cells.fill(0, CH.B * n, (CH.B + 1) * n);
    start.genome.fill(0);
    start.cells[CH.B * n + at(16, 16, 16)] = 16000;
    const sim = new FernVolumeRef(start, s);
    sim.affinity();
    const { U } = sim as unknown as { U: Int32Array }, felt = (d: number) => [U[at(16 + d, 16, 16)], U[at(16 - d, 16, 16)], U[at(16, 16 + d, 16)], U[at(16, 16, 16 - d)]];
    for (let d = 1; d < 12; d++) expect(new Set(felt(d)).size).toBe(1);
    expect(felt(4)[0]).not.toBe(U[0]);
    expect(felt(11)[0]).toBe(U[0]);
    expect(felt(5)[0]).toBe(118); // without the smoothing, an odd distance feels nothing: -94
    expect(() => new FernVolumeRef(fernVolumeWorld({ ...small, size: 24 }), { reach: 4, hold: 8, stride: 2 })).toThrow("multiples of 16");
    expect(() => fernVolumeConfig({ ...s, size: 24 })).toThrow("multiples of 16");
    expect(fernVolumeShader("affinity3", affinityShader3(fernVolumeConfig(s)), s)).toContain("TILE_W - 8u");
  });

  it("starts rising food at the foot, in its sheet, with barren water below, and keeps matter exact", () => {
    const s = { ...small, size: 32, tall: 48, depth: 16, reach: 3, stride: 1, radius: 3, food: 60, footFood: 20, sheet: 4 }, w = fernVolumeWorld(s), n = cellCount(w.cfg), row = risingFood(s);
    expect([row[0], row[48 - 18 - 1], row[48 - 18]]).toEqual([60, 20, 0]);
    for (let y = 1; y < 30; y++) expect(row[y]!).toBeLessThanOrEqual(row[y - 1]!);
    const food = (y: number, z: number) => w.cells[CH.A * n + (z * 48 + y) * 32 + 1]!;
    expect([5, 6, 7, 8, 9, 10].map((z) => food(0, z))).toEqual([0, 60, 60, 60, 60, 0]);
    const sim = new FernVolumeRef(w, s), matter = () => sim.state.cells.subarray(0, 4 * n).reduce((a, b) => a + b, 0), m0 = matter();
    for (let t = 0; t < 10; t++) sim.step();
    expect(matter()).toBe(m0);
    expect(() => fernVolumeConfig({ ...s, tall: 32 })).toThrow("tall");
    expect(() => fernVolumeConfig({ ...s, footFood: undefined })).toThrow("sheet");
    for (const sheet of [0, -2, 5, 18]) expect(() => fernVolumeConfig({ ...s, sheet })).toThrow("even number");
  });

  it("stands a rising-food box on its end in the picture", () => {
    const [W, H, D] = [8, 24, 16], n = W * H * D, cells = new Uint32Array(7 * n);
    cells[CH.B * n + (3 * H + 1) * W + 2] = 900; // x 2, y 1 (near the top), z 3
    const p = packFern(cells, emptyPacked({ W, H: D, D: H }), true);
    expect([...p.live.subarray(0, p.liveCount)]).toEqual([2 + W * (H - 1 - 1 + H * 3)]);
  });

  it("draws each cell where it is, and darkens the inside of thick tissue", () => {
    const [W, H, D] = [12, 14, 16], n = W * H * D, cells = new Uint32Array(7 * n);
    cells[CH.B * n + (3 * H + 5) * W + 2] = 900; // x 2, y 5, z 3
    const one = packFern(cells, emptyPacked({ W, H, D }));
    expect([...one.live.subarray(0, one.liveCount)]).toEqual([2 + W * (D - 1 - 3 + D * 5)]);
    cells.fill(900, CH.B * n, (CH.B + 1) * n);
    const full = packFern(cells, one), light = (x: number, v: number, y: number) => full.aux[4 * (x + W * (v + D * y)) + 1]!;
    expect(light(6, 8, 7)).toBeLessThan(light(0, 0, 0));
    expect(crispShader("volume3d-raymarch", WGSL)).toContain(`smoothstep(${SURFACE - 0.03}`);
  });

  it("offers only settings the jar accepts, and stays out of the public build", () => {
    for (const s of Object.values(SETUPS)) {
      expect(validateConfig(fernVolumeConfig(s.settings))).toEqual([]);
      const { size, tall = size, depth, sheet = depth, food, footFood } = s.settings; // the jar takes at most 2^26 matter in all
      expect(size * sheet * (footFood === undefined ? tall * food : risingFood(s.settings).reduce((a, b) => a + b, 0))).toBeLessThan(2 ** 26 - 1_000_000);
    }
    expect(readFileSync(new URL("../vite.config.ts", import.meta.url), "utf8")).not.toContain("fern-volume");
  });
});
