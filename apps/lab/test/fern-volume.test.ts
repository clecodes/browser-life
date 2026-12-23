// Fern in a volume (src/fern-volume): the CPU version keeps matter exact, hold only ever slows tissue, the light is even, and the
// shader rewrite still fits the 3D jar's sources. GPU against CPU, bit for bit: experiments/fern-volume/twin.ts.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { CH, cellCount, validateConfig } from "@bl/schema";
import { affinityShader3, flowShader3, lightShader3 } from "../../../packages/sim-gpu/src/shaders3d.ts";
import { FERN_VOLUME_DEFAULTS, FernVolumeRef, MAX_REACH, MIN_REACH, fernVolumeConfig, fernVolumeShader, fernVolumeWorld } from "../src/fern-volume/model.ts";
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
    for (const s of Object.values(SETUPS)) expect(validateConfig(fernVolumeConfig(s.settings))).toEqual([]);
    expect(readFileSync(new URL("../vite.config.ts", import.meta.url), "utf8")).not.toContain("fern-volume");
  });
});
