import { describe, expect, it } from 'vitest';
import {
  R3_NONE,
  R3_RENDER_STRIDE,
  R3_U,
  roam3dConfigForWorld,
  roam3dDims,
  ROAM3D_WORLDS,
  type Roam3dRenderSource,
} from '@bl/softroam3d-ref';
import { mat4Mul } from '../src/volume3d/camera.ts';
import {
  projectWorldPoint,
  ROAM3D_DIST_MAX,
  ROAM3D_DIST_MIN,
  ROAM3D_FOV_INSIDE,
  ROAM3D_FOV_ORBIT,
  ROAM3D_PITCH_MAX,
  ROAM3D_PITCH_MIN,
  ROAM3D_PRESETS,
  Roam3dCamera,
  roam3dDistMin,
  roam3dExtent,
  roam3dZoomScale,
  shouldSkipBondWrap,
} from '../src/softroam3d/camera.ts';
import { createDemoProvider } from '../src/softroam3d/demo.ts';
import {
  createRoam3dRenderer,
  raymarchStepLength,
  ROAM3D_BINDINGS,
  ROAM3D_COMPACT_MAX_CAP,
  ROAM3D_COMPACT_PER_WG,
  ROAM3D_INDIRECT,
  ROAM3D_FLOOR_FOOD_SCALE,
  ROAM3D_MAX_RAY_STEPS,
  ROAM3D_SHADER_LAYOUTS,
  ROAM3D_SHADERS,
  ROAM3D_SNOW_GAIN_EXP,
  ROAM3D_STORE_SCALE,
  ROAM3D_WATER_FOOD_SCALE,
  roam3dCompactGroups,
  roam3dRendererNeeds,
  roam3dSkipEmptyDefault,
  roam3dVolumeLayout,
} from '../src/softroam3d/render.ts';

describe('softroam3d camera math', () => {
  const dims = roam3dDims({ size: 128, height: 32, cap: 4096 });

  it('clamps orbit pitch and zoom distance and resets cleanly', () => {
    const cam = new Roam3dCamera('oblique', dims);
    cam.orbit(2.5, 10);
    expect(cam.pitch).toBe(ROAM3D_PITCH_MAX);
    cam.orbit(-1.0, -20);
    expect(cam.pitch).toBe(ROAM3D_PITCH_MIN);

    cam.zoom(0.01);
    expect(cam.dist).toBe(ROAM3D_DIST_MIN);
    cam.zoom(100);
    expect(cam.dist).toBe(ROAM3D_DIST_MAX);

    cam.reset();
    expect(cam.yaw).toBe(ROAM3D_PRESETS.oblique.pose.yaw);
    expect(cam.pitch).toBe(ROAM3D_PRESETS.oblique.pose.pitch);
    expect(cam.dist).toBe(ROAM3D_PRESETS.oblique.pose.dist);
  });

  it('computes an accurate inverse view-projection matrix', () => {
    const cam = new Roam3dCamera('oblique', dims);
    const { viewProj, invViewProj } = cam.matrices(4 / 3);
    const prod = mat4Mul(viewProj, invViewProj);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        const expected = c === r ? 1 : 0;
        expect(prod[c * 4 + r]).toBeCloseTo(expected, 4);
      }
    }
  });

  it('fits all eight tank corners in WebGPU NDC for every preset and separates floor from surface', () => {
    const ext = roam3dExtent(dims);
    expect(ext).toEqual([1, 0.25, 1]);

    for (const preset of ['oblique', 'side', 'top', 'below'] as const) {
      const cam = new Roam3dCamera(preset, dims);
      const { viewProj } = cam.matrices(4 / 3);

      for (const x of [0, ext[0]]) {
        for (const y of [0, ext[1]]) {
          for (const z of [0, ext[2]]) {
            const [nx, ny, nz] = projectWorldPoint(viewProj, x, y, z);
            expect(Math.abs(nx), `${preset} corner (${x},${y},${z}) x`).toBeLessThanOrEqual(1);
            expect(Math.abs(ny), `${preset} corner (${x},${y},${z}) y`).toBeLessThanOrEqual(1);
            expect(nz, `${preset} corner (${x},${y},${z}) z >= 0`).toBeGreaterThanOrEqual(0);
            expect(nz, `${preset} corner (${x},${y},${z}) z <= 1`).toBeLessThanOrEqual(1);
          }
        }
      }

      if (preset === 'oblique' || preset === 'side') {
        const floor = projectWorldPoint(viewProj, 0.5, 0, 0.5);
        const top = projectWorldPoint(viewProj, 0.5, ext[1], 0.5);
        expect(top[1], `${preset} surface should project above floor`).toBeGreaterThan(floor[1] + 0.1);
      }
    }
  });

  it('uses the actual positive output aspect for projection on narrow targets without distorting pixel scale', () => {
    const cam = new Roam3dCamera('oblique', dims);
    const w = 128;
    const h = 1024;
    const aspect = w / h; // 0.125
    const m = cam.matrices(aspect);
    expect(m.aspect).toBeCloseTo(aspect, 6);

    const eps = 0.01;
    const [tx, ty, tz] = m.target;
    const p0 = projectWorldPoint(m.viewProj, tx, ty, tz);
    const pR = projectWorldPoint(m.viewProj, tx + m.right[0] * eps, ty + m.right[1] * eps, tz + m.right[2] * eps);
    const pU = projectWorldPoint(m.viewProj, tx + m.up[0] * eps, ty + m.up[1] * eps, tz + m.up[2] * eps);
    const pxRight = Math.hypot((pR[0] - p0[0]) * (w * 0.5), (pR[1] - p0[1]) * (h * 0.5));
    const pxUp = Math.hypot((pU[0] - p0[0]) * (w * 0.5), (pU[1] - p0[1]) * (h * 0.5));
    expect(pxRight).toBeCloseTo(pxUp, 3);

    // Ordinary 4:3 targets keep the exact same projection.
    const m43 = cam.matrices(4 / 3);
    expect(m43.aspect).toBeCloseTo(4 / 3, 6);
  });

  it('frames by the box diagonal: exactly 1 for the tank, about 1.266 for every cube (5% margin), so the tank pose is unchanged', () => {
    const tank = new Roam3dCamera('oblique', dims);
    expect(tank.frame).toBe(1);
    // A box no taller than the tank keeps the bare diagonal ratio (no margin).
    const wide = new Roam3dCamera('oblique', { size: 256, height: 32 });
    expect(wide.frame).toBe(Math.hypot(1, 0.125, 1) / Math.hypot(1, 0.25, 1));
    // The tank's eye is where the unscaled pose puts it: distance dist * fit from the box centre.
    const m = tank.matrices(4 / 3);
    const dEye = Math.hypot(m.eye[0] - m.target[0], m.eye[1] - m.target[1], m.eye[2] - m.target[2]);
    expect(dEye).toBeCloseTo(ROAM3D_PRESETS.oblique.pose.dist, 12);

    for (const id of ['cube128', 'cube256', 'cube512'] as const) {
      const d = roam3dDims(roam3dConfigForWorld(id));
      const cam = new Roam3dCamera('oblique', d);
      expect(cam.frame, id).toBeCloseTo((Math.sqrt(3) / Math.hypot(1, 0.25, 1)) * 1.05, 12);
      expect(cam.frame, id).toBeCloseTo(1.266, 3);
      const mc = cam.matrices(4 / 3);
      const dc = Math.hypot(mc.eye[0] - mc.target[0], mc.eye[1] - mc.target[1], mc.eye[2] - mc.target[2]);
      expect(dc, id).toBeCloseTo(ROAM3D_PRESETS.oblique.pose.dist * cam.frame, 12);
    }
  });

  it('fits all eight corners of every cube strictly inside NDC and depth for every preset at 4:3', () => {
    for (const id of ['cube128', 'cube256', 'cube512'] as const) {
      const d = roam3dDims(roam3dConfigForWorld(id));
      expect(roam3dExtent(d), id).toEqual([1, 1, 1]);
      for (const preset of ['oblique', 'side', 'top', 'below'] as const) {
        const cam = new Roam3dCamera(preset, d);
        const { viewProj } = cam.matrices(4 / 3);
        for (const x of [0, 1]) for (const y of [0, 1]) for (const z of [0, 1]) {
          const [nx, ny, nz] = projectWorldPoint(viewProj, x, y, z);
          expect(nz, `${id} ${preset} (${x},${y},${z})`).toBeGreaterThanOrEqual(0);
          expect(nz, `${id} ${preset} (${x},${y},${z})`).toBeLessThanOrEqual(1);
          // The 5% margin brings the oblique pose's near floor corner from 1.024 (bare diagonal ratio) to 0.966.
          expect(Math.abs(nx), `${id} ${preset} (${x},${y},${z}) x`).toBeLessThan(1);
          expect(Math.abs(ny), `${id} ${preset} (${x},${y},${z}) y`).toBeLessThan(1);
        }
      }
    }
  });

  it('scales the closest zoom with the world side and lowers the near plane to match', () => {
    expect(roam3dDistMin(128)).toBe(ROAM3D_DIST_MIN);
    expect(roam3dDistMin(64)).toBe(ROAM3D_DIST_MIN);
    expect(roam3dDistMin(256)).toBe(0.125);
    expect(roam3dDistMin(512)).toBe(0.0625);

    const cam = new Roam3dCamera('oblique', roam3dDims(roam3dConfigForWorld('cube512')));
    expect(cam.distMin).toBe(0.0625);
    cam.zoom(0.0001);
    expect(cam.dist).toBe(0.0625);
    const m = cam.matrices(4 / 3);
    // near = max(0.0005, d * 0.02) with d = dist * frame: below the tank's old 0.005 floor.
    const near = m.proj[14]! / m.proj[10]!; // perspective(): m[10] = far / (near - far), m[14] = far * near / (near - far)
    expect(near).toBeCloseTo(0.0625 * cam.frame * 0.02, 6);
    expect(near).toBeLessThan(0.005);

    // Moving back to the tank raises distMin again and re-clamps the distance.
    cam.setDims(dims);
    expect(cam.distMin).toBe(ROAM3D_DIST_MIN);
    expect(cam.dist).toBe(ROAM3D_DIST_MIN);
  });

  it('provides close-up and interior look-outward presets and scales zoom speed with world size', () => {
    expect(roam3dZoomScale(128)).toBe(1);
    expect(roam3dZoomScale(256)).toBeCloseTo(1.35, 6);
    expect(roam3dZoomScale(512)).toBeCloseTo(1.70, 6);

    const dTank = roam3dDims(roam3dConfigForWorld('tank'));
    const d256 = roam3dDims(roam3dConfigForWorld('cube256'));
    const d512 = roam3dDims(roam3dConfigForWorld('cube512'));

    // Close preset orbits the upper-mid living band and scales dist tighter on bigger cubes.
    const cTank = new Roam3dCamera('close', dTank);
    const c256 = new Roam3dCamera('close', d256);
    const c512 = new Roam3dCamera('close', d512);
    expect(cTank.mode).toBe('orbit');
    expect(cTank.fovY).toBe(ROAM3D_FOV_ORBIT);
    expect(c512.dist).toBeLessThan(c256.dist);
    expect(c256.dist).toBeLessThan(cTank.dist);
    expect(c512.dist).toBeGreaterThanOrEqual(c512.distMin);
    expect(c512.matrices(4 / 3).target[1]).toBeCloseTo(0.62, 6);

    // Interior presets place the eye strictly inside the box looking outward, glide on zoom, and reset cleanly.
    for (const preset of ['inside', 'floor'] as const) {
      const cam = new Roam3dCamera(preset, d512);
      expect(cam.mode, preset).toBe('inside');
      expect(cam.fovY, preset).toBe(ROAM3D_FOV_INSIDE);
      const m0 = cam.matrices(4 / 3);
      for (let a = 0; a < 3; a++) {
        expect(m0.eye[a], `${preset} eye[${a}] inside (0,1)`).toBeGreaterThan(0);
        expect(m0.eye[a], `${preset} eye[${a}] inside (0,1)`).toBeLessThan(1);
      }
      // Target lies ahead along the outward diagonal (+x, +y, +z).
      expect(m0.target[0]).toBeGreaterThan(m0.eye[0]);
      expect(m0.target[1]).toBeGreaterThan(m0.eye[1]);
      expect(m0.target[2]).toBeGreaterThan(m0.eye[2]);

      // Dragging pans the view around without leaving the interior; zooming glides forward and clamps inside.
      const yaw0 = cam.yaw;
      cam.orbit(-0.2, 0.1);
      expect(cam.yaw).toBeCloseTo(yaw0 + 0.2, 6);
      const posBefore = [...cam.insideFrac];
      cam.zoom(0.5);
      expect(cam.insideFrac).not.toEqual(posBefore);
      for (let i = 0; i < 40; i++) cam.zoom(0.5);
      const mFar = cam.matrices(4 / 3);
      for (let a = 0; a < 3; a++) {
        expect(mFar.eye[a], `${preset} clamped eye[${a}]`).toBeGreaterThan(0);
        expect(mFar.eye[a], `${preset} clamped eye[${a}]`).toBeLessThan(1);
      }
      // Reset returns to exterior oblique orbit mode.
      cam.reset();
      expect(cam.mode).toBe('orbit');
      expect(cam.fovY).toBe(ROAM3D_FOV_ORBIT);
      expect(cam.dist).toBe(ROAM3D_PRESETS.oblique.pose.dist);
    }
  });
});

describe('softroam3d renderer field grid', () => {
  it('sizes the volume texture, bricks and columns from the field grid (fx, fy, fz), never the 2-tile buckets', () => {
    const tank = roam3dVolumeLayout(roam3dDims(roam3dConfigForWorld('tank')));
    expect(tank.tex).toEqual([64, 16, 64]);
    expect(tank.factor).toEqual([1, 1, 1]);
    expect(tank.bricks).toEqual([8, 2, 8]);
    expect(tank.columns).toBe(64 * 64);
    expect(tank.volScale).toBe(1);
    expect(tank.colScale).toBe(1);
    expect(tank.snowGain).toBe(1);
    expect(ROAM3D_SNOW_GAIN_EXP).toBe(3);
    expect(tank.textureBytes).toBe(64 * 16 * 64 * 8); // 0.5 MB

    for (const id of ['cube128', 'cube256', 'cube512'] as const) {
      const d = roam3dDims(roam3dConfigForWorld(id));
      const lay = roam3dVolumeLayout(d);
      expect([d.fx, d.fy, d.fz], id).toEqual([64, 64, 64]);
      expect(lay.tex, id).toEqual([64, 64, 64]);
      expect(lay.factor, id).toEqual([1, 1, 1]);
      expect(lay.columns, id).toBe(d.fx * d.fz);
      expect(lay.textureBytes, id).toBe(2 * 1024 * 1024);
      // Food per field voxel is put in 2-tile-voxel units: 1, 1/8, 1/64.
      const t = d.fieldTiles / 2;
      expect(lay.volScale, id).toBe(1 / (t * t * t));
      expect(lay.colScale, id).toBe(1 / (t * t));
      // The haze shows each texel's field-voxel food as is in the coarse cubes; cube128 (fieldTiles 2) is unchanged.
      expect(lay.snowGain, id).toBe(d.fieldTiles > 2 ? t * t * t : 1);
      expect(lay.volScale * lay.snowGain, id).toBe(1);
      // Every preset cube is 64^3: brick skipping stays off by default (opts.skipEmpty turns it on).
      expect(roam3dSkipEmptyDefault(lay), id).toBe(false);
    }
    expect(roam3dSkipEmptyDefault(tank)).toBe(false);

    // A 256 cube at 2-tile fields is 128^3 texels (16.7 MB) and skips by default; a 512 x 32 tank at 2-tile fields
    // (fx 256) is box-averaged 2:1 across.
    const fine = roam3dVolumeLayout(roam3dDims({ size: 256, height: 256, cap: 4096 }));
    expect(fine.tex).toEqual([128, 128, 128]);
    expect(fine.textureBytes).toBe(16_777_216);
    expect(roam3dSkipEmptyDefault(fine)).toBe(true);
    const wide = roam3dVolumeLayout(roam3dDims({ size: 512, height: 32, cap: 4096 }));
    expect(wide.tex).toEqual([128, 16, 128]);
    expect(wide.factor).toEqual([2, 1, 2]);
    expect(wide.volScale).toBe(1 / 4);
  });

  it('asks for no device limit above the WebGPU defaults on any preset world', () => {
    for (const w of ROAM3D_WORLDS) {
      const need = roam3dRendererNeeds(roam3dDims(w.config()));
      expect(need.maxStorageBufferBindingSize, w.id).toBeLessThanOrEqual(134_217_728);
      expect(need.maxBufferSize, w.id).toBeLessThanOrEqual(268_435_456);
      expect(need.maxStorageBuffersPerShaderStage, w.id).toBeLessThanOrEqual(8);
      expect(need.maxTextureDimension3D, w.id).toBeLessThanOrEqual(2048);
    }
  });

  it('demo stand-in packs waterFood at fieldCount on a coarse-field geometry', () => {
    const p = createDemoProvider({ size: 64, height: 32, cap: 1024, fieldTiles: 4 });
    p.start(3);
    const packed = p.pack();
    expect(p.dims.fieldCount).toBe(16 * 8 * 16);
    expect(packed.waterFood.length).toBe(p.dims.fieldCount);
    expect(packed.waterFood.some((v) => v > 0)).toBe(true);
  });
});

describe('softroam3d bond wrap-skip rule', () => {
  const spanXZ = 128 * R3_U; // 131072
  const half = spanXZ >>> 1; // 65536

  it('draws bonds between nearby cells and skips bonds crossing the x or z wrap seam', () => {
    expect(shouldSkipBondWrap(10 * R3_U, 20 * R3_U, 11 * R3_U, 20 * R3_U, spanXZ)).toBe(false);
    expect(shouldSkipBondWrap(0, 0, half, 0, spanXZ)).toBe(false);
    expect(shouldSkipBondWrap(0, 0, half + 1, 0, spanXZ)).toBe(true);
    expect(shouldSkipBondWrap(512, 10 * R3_U, spanXZ - 512, 10 * R3_U, spanXZ)).toBe(true);
    expect(shouldSkipBondWrap(10 * R3_U, 512, 10 * R3_U, spanXZ - 512, spanXZ)).toBe(true);
    expect(shouldSkipBondWrap(spanXZ - 256, spanXZ - 256, 256, 256, spanXZ)).toBe(true);
  });
});

describe('softroam3d demo stand-in provider', () => {
  it('fills the Roam3dRenderSource layout deterministically with zeroed free slots', () => {
    const a = createDemoProvider({ size: 64, height: 32, cap: 1024 });
    const b = createDemoProvider({ size: 64, height: 32, cap: 1024 });
    a.start(42);
    b.start(42);
    a.step(10);
    b.step(10);

    const pa = a.pack();
    const pb = b.pack();
    expect(pa.cells).toEqual(pb.cells);
    expect(pa.floorFood).toEqual(pb.floorFood);
    expect(pa.waterFood).toEqual(pb.waterFood);
    expect(pa.stats).toEqual(pb.stats);

    const c = createDemoProvider({ size: 64, height: 32, cap: 1024 });
    c.start(43);
    c.step(10);
    const pc = c.pack();
    expect(pc.cells).not.toEqual(pa.cells);
  });

  it('enforces flags bit 0, all-zero free slots, valid links, and consistent stats', () => {
    const provider = createDemoProvider({ size: 128, height: 32, cap: 4096 });
    provider.start(1);
    const before = provider.pack();
    const d = provider.dims;

    expect(before.cells.length).toBe(d.cap * R3_RENDER_STRIDE);
    expect(before.floorFood.length).toBe(d.floorCount);
    expect(before.waterFood.length).toBe(d.fieldCount);

    let liveCount = 0;
    let freeCount = 0;
    let bondedCount = 0;
    let offFloorCount = 0;
    const roots = new Set<number>();

    for (let i = 0; i < d.cap; i++) {
      const o = i * R3_RENDER_STRIDE;
      const flags = before.cells[o + 3]!;
      if ((flags & 1) === 0) {
        freeCount++;
        for (let k = 0; k < R3_RENDER_STRIDE; k++) {
          expect(before.cells[o + k], `free slot ${i} word ${k} must be 0`).toBe(0);
        }
        continue;
      }

      liveCount++;
      const x = before.cells[o]!;
      const y = before.cells[o + 1]!;
      const z = before.cells[o + 2]!;
      const kind = (flags >>> 8) & 255;
      const store = before.cells[o + 4]!;
      const mother = before.cells[o + 5]!;
      const root = before.cells[o + 6]!;
      const cid = before.cells[o + 7]!;

      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(d.spanXZ);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(d.spanY);
      expect(z).toBeGreaterThanOrEqual(0);
      expect(z).toBeLessThan(d.spanXZ);
      expect(kind).toBeGreaterThanOrEqual(0);
      expect(kind).toBeLessThanOrEqual(2);
      expect(store).toBeGreaterThan(0);
      expect(cid).toBeGreaterThan(0);

      if (mother !== R3_NONE) {
        bondedCount++;
        expect(mother).toBeGreaterThanOrEqual(0);
        expect(mother).toBeLessThan(d.cap);
        expect(before.cells[mother * R3_RENDER_STRIDE + 3]! & 1).toBe(1);
      }

      expect(root).toBeGreaterThanOrEqual(0);
      expect(root).toBeLessThan(d.cap);
      expect(before.cells[root * R3_RENDER_STRIDE + 3]! & 1).toBe(1);
      roots.add(root);

      if (y > 2 * R3_U) offFloorCount++;
    }

    expect(liveCount).toBeGreaterThan(100);
    expect(freeCount).toBeGreaterThan(0);
    expect(bondedCount).toBeGreaterThan(100);
    expect(before.stats.liveCells).toBe(liveCount);
    expect(before.stats.bodies).toBe(roots.size);
    expect(before.stats.largestBody).toBeGreaterThan(1);
    expect(before.stats.residual).toBe(0);
    expect(before.stats.offFloorShare).toBeCloseTo(offFloorCount / liveCount, 6);
    expect(before.stats.offFloorShare).toBeGreaterThan(0.3);

    expect(before.floorFood.some((v) => v > 0)).toBe(true);
    expect(before.waterFood.some((v) => v > 0)).toBe(true);

    // Snapshot positions before stepping, then step and verify motion.
    const x0 = before.cells[0]!;
    const z0 = before.cells[2]!;
    provider.step(12);
    const after = provider.pack();
    expect(after.stats.step).toBe(12);
    expect(after.cells[0] !== x0 || after.cells[2] !== z0).toBe(true);
  });

  it('honors uncapped pace for setPace(0) and setPace(Infinity) with a bounded per-frame budget while keeping finite elapsed-time pacing', () => {
    const geom = { size: 32, height: 16, cap: 256 };

    // Explicit finite rate 180 steps/s: 16 ms elapses -> floor(0.016 * 180) = 2 steps.
    const p180 = createDemoProvider(geom);
    p180.start(1);
    p180.setPlaying(true);
    p180.setPace(180);
    expect(p180.prepareFrame(1000).step).toBe(0);
    expect(p180.prepareFrame(1016).step).toBe(2);

    // Uncapped via 0 and Infinity: both use a bounded per-frame budget rather than 180 steps/s * dt. The budget's clock
    // is injected and stands still, so the 16-step cap alone ends each frame (on the real clock a slow first step, 8 ms
    // or more, ended the frame after one step and failed the test).
    for (const uncapped of [0, Number.POSITIVE_INFINITY]) {
      const p = createDemoProvider(geom, { now: () => 0 });
      p.start(1);
      p.setPlaying(true);
      p.setPace(uncapped);
      const f0 = p.prepareFrame(1000);
      const f1 = p.prepareFrame(1016);
      const delta = f1.step - f0.step;
      expect(delta, `uncapped (${uncapped}) should advance faster than 180 steps/s (2 steps in 16 ms)`).toBeGreaterThan(2);
      expect(delta, `uncapped (${uncapped}) runs exactly the per-frame cap on a clock that stands still`).toBe(16);
    }

    // The time slice ends a frame too: a clock that moves 8 ms per read stops it after one step.
    let t = 0;
    const slow = createDemoProvider(geom, { now: () => (t += 8) });
    slow.start(1);
    slow.setPlaying(true);
    slow.setPace(0);
    const s0 = slow.prepareFrame(1000);
    expect(slow.prepareFrame(1016).step - s0.step).toBe(1);
  });
});

describe('softroam3d WGSL binding audit', () => {
  const stageBindings = (Object.keys(ROAM3D_SHADERS) as (keyof typeof ROAM3D_SHADERS)[])
    .map((name) => [name, ROAM3D_SHADER_LAYOUTS[name]] as const);

  it('names a layout for every shader and uses every layout', () => {
    expect(stageBindings.length).toBe(13);
    expect(new Set(stageBindings.map(([, l]) => l))).toEqual(new Set(Object.keys(ROAM3D_BINDINGS)));
  });

  it('declares every TypeScript bind-group entry in the matching WGSL shader source', () => {
    for (const [shaderName, layoutName] of stageBindings) {
      const code = ROAM3D_SHADERS[shaderName];
      const entries = ROAM3D_BINDINGS[layoutName];

      for (const entry of entries) {
        const re = new RegExp(`@group\\(0\\)\\s*@binding\\(${entry.binding}\\)`);
        expect(code, `${shaderName} WGSL missing @group(0) @binding(${entry.binding})`).toMatch(re);
      }

      // Ensure no undeclared extra bindings exist in WGSL either.
      const found = [...code.matchAll(/@group\(0\)\s*@binding\((\d+)\)/g)].map((m) => Number(m[1]));
      const declared = entries.map((e) => e.binding);
      expect(found.sort((a, b) => a - b), `${shaderName} WGSL bindings mismatch`).toEqual(declared.sort((a, b) => a - b));
    }
  });

  it('uses i32 for cell storage, u32 for food storage, dead-slot culling, Phase A kinds only, and bond wrap-skip', () => {
    expect(ROAM3D_SHADERS.sphere).toMatch(/var<storage,\s*read>\s*cells:\s*array<i32>/);
    expect(ROAM3D_SHADERS.sphere).toContain('(flags & 1i) == 0i');
    expect(ROAM3D_SHADERS.sphere).not.toContain('kind == 3u');
    expect(ROAM3D_SHADERS.sphere).toContain(`/ ${ROAM3D_STORE_SCALE}.0`);
    expect(ROAM3D_SHADERS.sphere).toContain('fn cellSdf(');
    expect(ROAM3D_SHADERS.sphere).toContain('fn cellNormal(');
    expect(ROAM3D_SHADERS.bond).toMatch(/var<storage,\s*read>\s*cells:\s*array<i32>/);
    expect(ROAM3D_SHADERS.bond).toContain('abs(ax - bx) > halfSpan || abs(az - bz) > halfSpan');
    expect(ROAM3D_SHADERS.floor).toMatch(/var<storage,\s*read>\s*floorFood:\s*array<u32>/);
    expect(ROAM3D_SHADERS.floor).toMatch(/var<storage,\s*read>\s*colSum:\s*array<u32>/);
    expect(ROAM3D_SHADERS.prep).toMatch(/var<storage,\s*read>\s*waterFood:\s*array<u32>/);
    expect(ROAM3D_SHADERS.prep).toMatch(/texture_storage_3d<rgba16float,\s*write>/);
    expect(ROAM3D_SHADERS.prep).toMatch(/array<atomic<u32>>/);
    expect(ROAM3D_SHADERS.haze).toMatch(/var\s+volTex:\s*texture_3d<f32>/);
    expect(ROAM3D_SHADERS.haze).toMatch(/var<storage,\s*read>\s*bricks:\s*array<u32>/);
    expect(ROAM3D_SHADERS.haze).toContain('textureSampleLevel(volTex, volSamp, uvw, 0.0)');
    // The floor and haze shaders read the field grid only: no 2-tile bucket count, no per-fragment column loop.
    for (const name of ['floor', 'haze', 'prep'] as const) {
      expect(ROAM3D_SHADERS[name], name).not.toMatch(/\bcx\b|\bcy\b|\bcz\b|coarse/);
    }
    expect(ROAM3D_SHADERS.floor).not.toMatch(/for \(var vy/);
    expect(ROAM3D_SHADERS.floor).toContain('colSum[vz * fx + vx]');
    expect(ROAM3D_WATER_FOOD_SCALE).toBeGreaterThan(0);
    expect(ROAM3D_FLOOR_FOOD_SCALE).toBeGreaterThan(0);
  });

  it('draws every instanced pass from its compacted slot list with the vertex culls kept, and compacts with the same tests', () => {
    for (const name of ['sphere', 'bond', 'shadow'] as const) {
      const code = ROAM3D_SHADERS[name];
      expect(code, name).toMatch(/var<storage,\s*read>\s*indices:\s*array<u32>/);
      expect(code, name).toContain('let slot = indices[ii];');
      expect(code, name).toContain('let base = slot * CELL_STRIDE;');
      expect(code, name).not.toContain('let base = ii * CELL_STRIDE;');
      expect(code, name).toContain('(flags & 1i) == 0i');
    }
    const c = ROAM3D_SHADERS.compact;
    // The sphere/shadow visibility test, the shadow height cut, the bond's mother and wrap tests: same expressions.
    expect(c).toContain('let center = vec3<f32>(f32(ax), f32(ay), f32(az)) * u.ext.w;');
    expect(c).toContain('center.y > u.vis.y || center.z > u.vis.z');
    expect(ROAM3D_SHADERS.sphere).toContain('center.y > u.vis.y || center.z > u.vis.z');
    expect(ROAM3D_SHADERS.shadow).toContain('center.y > u.vis.y || center.z > u.vis.z');
    expect(c).toContain('let hTiles = center.y * f32(u.dims0.x);');
    expect(c).toContain('!(hTiles > 64.0)');
    expect(c).toContain('abs(ax - bx) > halfSpan || abs(az - bz) > halfSpan');
    expect(c).toContain('pB.y > u.vis.y || pB.z > u.vis.z');
    expect(c).toMatch(/@workgroup_size\(256\)\s*fn prepCompactCount/);
    expect(c).toMatch(/@workgroup_size\(256\)\s*fn prepCompactScatter/);
    expect(ROAM3D_COMPACT_PER_WG).toBe(512);
    expect(ROAM3D_COMPACT_MAX_CAP).toBe(131_072);
    expect(roam3dCompactGroups(ROAM3D_COMPACT_MAX_CAP)).toBe(256);
    expect(roam3dCompactGroups(1)).toBe(1);
    expect(ROAM3D_INDIRECT).toEqual({ sphere: 0, bond: 16, shadow: 32, bytes: 48 });
    // Every preset world fits the two-dispatch scan.
    for (const w of ROAM3D_WORLDS) expect(roam3dDims(w.config()).cap, w.id).toBeLessThanOrEqual(ROAM3D_COMPACT_MAX_CAP);
  });

  it('keeps cell intersection radius equal to u.back.w independent of store while preserving energy-based brightness', () => {
    expect(ROAM3D_SHADERS.sphere).toMatch(/var rad\s*=\s*u\.back\.w;/);
    // The only change to the radius is the min-pixel hold, off unless opts2.x > 0 (default 0).
    expect(ROAM3D_SHADERS.sphere).toMatch(/if \(u\.opts2\.x > 0\.0\)/);
    expect(ROAM3D_SHADERS.sphere).toContain('rad = max(rad, u.opts2.x * viewDepth / max(u.opts2.y, 1e-6));');
    expect(ROAM3D_SHADERS.sphere).toContain('let bright =');
    expect(ROAM3D_SHADERS.sphere).toContain('energy');
  });

  it('fades shadows by height in tiles, identical to the old height fraction at depth 32, and drops them past 64 tiles', () => {
    expect(ROAM3D_SHADERS.shadow).toContain('let hTiles = center.y * f32(u.dims0.x);');
    expect(ROAM3D_SHADERS.shadow).toContain('let hNorm = clamp(hTiles / 32.0, 0.0, 1.0);');
    expect(ROAM3D_SHADERS.shadow).toMatch(/if \(hTiles > 64\.0\)\s*\{\s*return out;/);
    // At the tank (size 128, height 32) the new fraction equals the old center.y / ext.y in f32 for every height.
    const f = Math.fround;
    const ext = f(32 / 128);
    for (let iy = 0; iy <= 32 * R3_U; iy += 97) {
      const cy = f(f(iy) * f(1 / (128 * R3_U)));
      const oldNorm = Math.min(1, Math.max(0, f(cy / ext)));
      const newNorm = Math.min(1, Math.max(0, f(f(cy * 128) / 32)));
      expect(newNorm).toBe(oldNorm);
    }
    // The floor grid keeps 16-tile squares: 8 across the 128 tank.
    expect(ROAM3D_SHADERS.floor).toContain('let gridCoord = in.uv * (f32(u.dims0.x) / 16.0);');
  });

  it('scales raymarch step length to cover the full visible water span within the 256-iteration budget', () => {
    expect(ROAM3D_SHADERS.haze).toMatch(/span\.y\s*-\s*span\.x/);
    const voxLen = 1 / 64; // default 128x32 tank (cx = 64, cy = 16, cz = 64)
    const diagonal = Math.hypot(1, 0.25, 1); // ~1.436 world units
    for (const detail of [0.25, 1, 2, 4, 8, 16]) {
      const hLong = raymarchStepLength(voxLen, detail, diagonal);
      expect(hLong * (ROAM3D_MAX_RAY_STEPS - 1), `detail=${detail} must cover full tank diagonal`).toBeGreaterThanOrEqual(diagonal - 1e-9);
    }
    // Shorter spans keep the requested step length (0.004 at detail=4).
    expect(raymarchStepLength(voxLen, 4, 0.5)).toBeCloseTo(0.004, 6);
    // Default detail=1 keeps voxLen step even across the full diagonal (no perf regression).
    expect(raymarchStepLength(voxLen, 1, diagonal)).toBeCloseTo(voxLen, 6);
  });
});

describe('softroam3d renderer staged source switch', () => {
  it('stages bind groups without mutating active draw groups until committed and stays atomic on setSource throw', () => {
    const prevBufUsage = (globalThis as Record<string, unknown>).GPUBufferUsage;
    const prevTexUsage = (globalThis as Record<string, unknown>).GPUTextureUsage;
    (globalThis as Record<string, unknown>).GPUBufferUsage = { UNIFORM: 0x40, COPY_DST: 0x8, STORAGE: 0x80 };
    (globalThis as Record<string, unknown>).GPUTextureUsage = { RENDER_ATTACHMENT: 0x10, TEXTURE_BINDING: 0x4 };

    try {
      const boundInRender: Array<{ label: string; buffers: unknown[] }> = [];
      const dispBuffers: Array<{ destroyed: boolean }> = [];
      const textureLabels: string[] = [];
      let failBindGroupLabel: string | null = null;

      const fakeDevice = {
        createBindGroupLayout: (d: { label?: string }) => ({ label: d.label }),
        createShaderModule: (d: { label?: string }) => ({
          label: d.label,
          getCompilationInfo: async () => ({ messages: [] }),
        }),
        createPipelineLayout: () => ({}),
        createRenderPipeline: (d: { label?: string }) => ({ label: d.label }),
        createComputePipeline: (d: { label?: string }) => ({ label: d.label }),
        createSampler: (d: { label?: string }) => ({ label: d.label }),
        createBuffer: (d: { label?: string }) => {
          const b = { label: d.label, destroyed: false, destroy() { b.destroyed = true; } };
          if (d.label === 'softroam3d-glow-positions') dispBuffers.push(b);
          return b;
        },
        createTexture: (d: { label?: string }) => {
          textureLabels.push(d.label ?? '');
          return { label: d.label, createView: () => ({ label: `${d.label}-view` }), destroy() {} };
        },
        createBindGroup: (d: { label?: string; entries: Array<{ resource: { buffer?: unknown } }> }) => {
          if (failBindGroupLabel && d.label === failBindGroupLabel) {
            throw new Error(`simulated createBindGroup failure on ${d.label}`);
          }
          const buffers = d.entries.map((e) => e.resource.buffer).filter(Boolean);
          return { label: d.label ?? '', buffers };
        },
        createCommandEncoder: () => ({
          clearBuffer() {},
          beginRenderPass: () => ({
            setPipeline() {},
            setBindGroup(_slot: number, bg: { label: string; buffers: unknown[] }) {
              boundInRender.push(bg);
            },
            draw() {},
            drawIndirect() {},
            end() {},
          }),
          beginComputePass: () => ({
            setPipeline() {},
            setBindGroup(_slot: number, bg: { label: string; buffers: unknown[] }) {
              boundInRender.push(bg);
            },
            dispatchWorkgroups() {},
            end() {},
          }),
          finish: () => ({}),
        }),
        queue: {
          writeBuffer() {},
          submit() {},
        },
      } as unknown as GPUDevice;

      const dims = roam3dDims({ size: 32, height: 16, cap: 256 });
      const bigDims = roam3dDims({ size: 32, height: 16, cap: 512 });
      const makeBig = (tag: string): Roam3dRenderSource => ({
        dims: bigDims,
        cells: { label: `${tag}-cells` } as unknown as GPUBuffer,
        floorFood: { label: `${tag}-floor` } as unknown as GPUBuffer,
        waterFood: { label: `${tag}-water` } as unknown as GPUBuffer,
      });
      const makeSource = (tag: string): Roam3dRenderSource => ({
        dims,
        cells: { label: `${tag}-cells` } as unknown as GPUBuffer,
        floorFood: { label: `${tag}-floor` } as unknown as GPUBuffer,
        waterFood: { label: `${tag}-water` } as unknown as GPUBuffer,
      });
      const fakeTarget = {
        width: 64,
        height: 64,
        createView: () => ({ label: 'out-view' }),
      } as unknown as GPUTexture;

      const srcA = makeSource('A');
      const srcB = makeSource('B');
      const srcC = makeSource('C');
      const cam = new Roam3dCamera('oblique', dims);

      const renderer = createRoam3dRenderer(fakeDevice, null, 'bgra8unorm', srcA);
      renderer.render(cam, { target: fakeTarget, still: true });
      const renderedLabels = () =>
        boundInRender.flatMap((bg) => bg.buffers.map((b) => (b as { label?: string }).label ?? ''));

      expect(renderedLabels().some((l) => l.startsWith('A-'))).toBe(true);
      // Spheres-only drawing never makes the glow look's targets (CodeRabbit, PR #192).
      expect(textureLabels.some((l) => l.startsWith('softroam3d-glow'))).toBe(false);

      // Stage srcB without committing (simulates validation error): render must keep drawing srcA.
      expect(typeof renderer.stageSource).toBe('function');
      renderer.stageSource!(srcB);
      boundInRender.length = 0;
      renderer.render(cam, { target: fakeTarget, still: true });
      expect(renderedLabels().some((l) => l.startsWith('B-'))).toBe(false);
      expect(renderedLabels().some((l) => l.startsWith('A-'))).toBe(true);

      // Stage srcC and commit: render must now draw srcC.
      const commitC = renderer.stageSource!(srcC);
      commitC();
      boundInRender.length = 0;
      renderer.render(cam, { target: fakeTarget, still: true });
      expect(renderedLabels().some((l) => l.startsWith('C-'))).toBe(true);
      expect(renderedLabels().some((l) => l.startsWith('A-'))).toBe(false);

      // Synchronous failure halfway through setSource(srcB) must leave srcC intact.
      failBindGroupLabel = 'softroam3d-floor-bg';
      expect(() => renderer.setSource(srcB)).toThrow(/simulated createBindGroup failure/);
      failBindGroupLabel = null;
      boundInRender.length = 0;
      renderer.render(cam, { target: fakeTarget, still: true });
      expect(renderedLabels().some((l) => l.startsWith('B-'))).toBe(false);
      expect(renderedLabels().some((l) => l.startsWith('C-'))).toBe(true);

      // The glow look's easing and field passes draw from the committed source too, never a staged one.
      renderer.stageSource!(srcB);
      boundInRender.length = 0;
      renderer.render(cam, { target: fakeTarget, still: true, look: 'glow' });
      const glowLabels = boundInRender.map((bg) => bg.label);
      expect(glowLabels).toContain('softroam3d-ease-bg');
      expect(glowLabels).toContain('softroam3d-glow-field-bg');
      expect(glowLabels).toContain('softroam3d-glow-composite-bg');
      expect(textureLabels.filter((l) => l.startsWith('softroam3d-glow'))).toHaveLength(4);
      renderer.render(cam, { target: fakeTarget, still: true, look: 'glow' });
      expect(textureLabels.filter((l) => l.startsWith('softroam3d-glow'))).toHaveLength(4);
      expect(renderedLabels().some((l) => l.startsWith('B-'))).toBe(false);
      expect(renderedLabels().some((l) => l.startsWith('C-'))).toBe(true);

      // Every source's world set owns its own position buffer. One whose build fails frees it at once; one staged and
      // never committed is freed on destroy; destroy frees the committed one too (Sol review 2026-11-29).
      const before = dispBuffers.length;
      failBindGroupLabel = 'softroam3d-floor-bg';
      expect(() => renderer.stageSource!(makeBig('D'))).toThrow(/simulated createBindGroup failure/);
      failBindGroupLabel = null;
      expect(dispBuffers.length).toBe(before + 1);
      expect(dispBuffers[before]!.destroyed).toBe(true);
      renderer.stageSource!(makeBig('E'));
      expect(dispBuffers.length).toBe(before + 2);
      expect(dispBuffers[before + 1]!.destroyed).toBe(false);

      renderer.destroy();
      expect(dispBuffers.every((b) => b.destroyed)).toBe(true);
    } finally {
      if (prevBufUsage === undefined) delete (globalThis as Record<string, unknown>).GPUBufferUsage;
      else (globalThis as Record<string, unknown>).GPUBufferUsage = prevBufUsage;
      if (prevTexUsage === undefined) delete (globalThis as Record<string, unknown>).GPUTextureUsage;
      else (globalThis as Record<string, unknown>).GPUTextureUsage = prevTexUsage;
    }
  });
});

/** A fake GPUDevice that records what the renderer makes, destroys, dispatches and writes. */
function makeRecordingDevice() {
  const live = new Set<string>();
  let serial = 0;
  const log = {
    computePasses: 0,
    clears: 0,
    dispatches: [] as number[][],
    uniforms: null as ArrayBuffer | null,
    textures: [] as Array<{ label?: string; size: unknown; format: string; dimension?: string }>,
    buffers: [] as Array<{ label?: string; size: number; usage: number }>,
    bound: [] as string[],
    boundBuffers: [] as string[],
    draws: [] as string[],
    live,
  };
  const track = (label: string | undefined) => {
    const id = `${label ?? 'anon'}#${++serial}`;
    live.add(id);
    return { id, destroy() { live.delete(id); } };
  };
  const device = {
    createBindGroupLayout: (d: { label?: string }) => ({ label: d.label }),
    createShaderModule: (d: { label?: string }) => ({ label: d.label, getCompilationInfo: async () => ({ messages: [] }) }),
    createPipelineLayout: () => ({}),
    createRenderPipeline: (d: { label?: string }) => ({ label: d.label }),
    createComputePipeline: (d: { label?: string }) => ({ label: d.label }),
    createSampler: (d: { label?: string }) => ({ label: d.label }),
    createBuffer: (d: { label?: string; size: number; usage: number }) => {
      log.buffers.push(d);
      return { label: d.label, ...track(d.label) };
    },
    createTexture: (d: { label?: string; size: unknown; format: string; dimension?: string }) => {
      log.textures.push(d);
      return { label: d.label, ...track(d.label), createView: () => ({ label: `${d.label}-view` }) };
    },
    createBindGroup: (d: { label?: string; entries?: Array<{ resource?: { buffer?: { label?: string } } }> }) => ({
      label: d.label,
      buffers: (d.entries ?? []).map((e) => e.resource?.buffer?.label).filter((x): x is string => Boolean(x)),
    }),
    createCommandEncoder: () => ({
      clearBuffer() { log.clears++; },
      beginComputePass: () => {
        log.computePasses++;
        return { setPipeline() {}, setBindGroup() {}, dispatchWorkgroups(...n: number[]) { log.dispatches.push(n); }, end() {} };
      },
      beginRenderPass: () => ({
        setPipeline() {},
        setBindGroup(_slot: number, bg: { label?: string; buffers?: string[] }) {
          log.bound.push(bg.label ?? '');
          if (bg.buffers) log.boundBuffers.push(...bg.buffers);
        },
        draw() { log.draws.push('draw'); },
        drawIndirect(buf: { label?: string }, offset: number) { log.draws.push(`${buf.label}@${offset}`); },
        end() {},
      }),
      finish: () => ({}),
    }),
    queue: {
      writeBuffer(_b: unknown, _o: number, data: ArrayBuffer) { log.uniforms = data.slice(0); },
      submit() {},
    },
  } as unknown as GPUDevice;
  return { device, log };
}

function withUsageGlobals(fn: () => void): void {
  const g = globalThis as Record<string, unknown>;
  const prevBuf = g.GPUBufferUsage;
  const prevTex = g.GPUTextureUsage;
  g.GPUBufferUsage = { UNIFORM: 0x40, COPY_DST: 0x8 };
  g.GPUTextureUsage = { RENDER_ATTACHMENT: 0x10, TEXTURE_BINDING: 0x4 };
  try {
    fn();
  } finally {
    if (prevBuf === undefined) delete g.GPUBufferUsage; else g.GPUBufferUsage = prevBuf;
    if (prevTex === undefined) delete g.GPUTextureUsage; else g.GPUTextureUsage = prevTex;
  }
}

function fakeSource(id: Parameters<typeof roam3dConfigForWorld>[0], tag: string): Roam3dRenderSource {
  return {
    dims: roam3dDims(roam3dConfigForWorld(id)),
    cells: { label: `${tag}-cells` } as unknown as GPUBuffer,
    floorFood: { label: `${tag}-floor` } as unknown as GPUBuffer,
    waterFood: { label: `${tag}-water` } as unknown as GPUBuffer,
  };
}

const fakeTarget = { width: 64, height: 48, createView: () => ({}) } as unknown as GPUTexture;

describe('softroam3d renderer per-world resources', () => {
  it('makes an rgba16float 3D volume of the field grid and dispatches prep over texels and columns', () => {
    withUsageGlobals(() => {
      const { device, log } = makeRecordingDevice();
      const src = fakeSource('cube256', 'A');
      const r = createRoam3dRenderer(device, null, 'bgra8unorm', src);
      const vol = log.textures.find((t) => t.label === 'softroam3d-volume')!;
      expect(vol.dimension).toBe('3d');
      expect(vol.format).toBe('rgba16float');
      expect(vol.size).toEqual([64, 64, 64]);
      r.render(new Roam3dCamera('oblique', src.dims), { target: fakeTarget, still: true });
      expect(log.computePasses).toBe(1);
      expect(log.clears).toBe(2); // bricks + bodyMeta
      // Volume texels, columns, two compaction passes, plus 5 skin-prep passes over 131,072 slots (256 workgroups of 512, 512 for bounds).
      expect(log.dispatches).toEqual([[16, 16, 16], [64], [256], [256], [256], [256], [256], [256], [512]]);
      // Default glow=1 & skin=1 runs the opaque pass (floor + 4 indirect draws), 6 bloom passes, and haze.
      expect(log.draws).toEqual([
        'draw', 'softroam3d-indirect@32', 'softroam3d-indirect@0', 'softroam3d-indirect@16', 'softroam3d-skin-indirect@0',
        'draw', 'draw', 'draw', 'draw', 'draw', 'draw',
        'draw',
      ]);
      expect(log.bound.slice(1)).toEqual([
        'softroam3d-shadow-bg', 'softroam3d-sphere-bg', 'softroam3d-bond-bg', 'softroam3d-skin-bg',
        'softroam3d-bloom-extract-bg', 'softroam3d-bloom-a1-bg', 'softroam3d-bloom-b1-bg',
        'softroam3d-bloom-a1-bg', 'softroam3d-bloom-a2-bg', 'softroam3d-bloom-b2-bg',
        'softroam3d-haze-bg',
      ]);
      const buf = (label: string) => log.buffers.find((b) => b.label === label)!;
      for (const l of ['sphere', 'bond', 'shadow']) expect(buf(`softroam3d-${l}-idx`).size, l).toBe(131_072 * 4);
      expect(buf('softroam3d-wg-sums').size).toBe(256 * 16);
      expect(buf('softroam3d-indirect').size).toBe(48);
      expect(buf('softroam3d-indirect').usage).toBe(0x100 | 0x80 | 0x8); // INDIRECT | STORAGE | COPY_DST
      expect(buf('softroam3d-skin-indirect').size).toBe(16);
      // Uniform words 68..82: texture texels, spanY, field voxels, skip flag, minPx, pxPerUnit, volScale*snowGain, colScale, glow, time, skin.
      const u32 = new Uint32Array(log.uniforms!);
      expect([...u32.slice(68, 71)]).toEqual([64, 64, 64]);
      expect([...u32.slice(72, 76)]).toEqual([64, 64, 64, 0]);
      const f32 = new Float32Array(log.uniforms!);
      expect(f32[76]).toBe(0); // minPixelRadius default 0
      expect(f32[78]).toBe(1); // volScale 1/8 at fieldTiles 4 times the haze snowGain 8
      expect(f32[79]).toBe(1 / 4); // colScale at fieldTiles 4
      expect(f32[80]).toBe(1); // glow default 1
      expect(f32[82]).toBe(1); // skin default 1
      // Setting glow: 0 and skin: 0 skips all 6 bloom passes and the unified skin pass cleanly; still: true forces animTime to 0.
      log.draws.length = 0;
      log.bound.length = 0;
      r.render(new Roam3dCamera('oblique', src.dims), { target: fakeTarget, still: true, skipEmpty: true, minPixelRadius: 1, glow: 0, skin: 0, time: 3.5 });
      expect(new Uint32Array(log.uniforms!)[75]).toBe(1);
      expect(new Float32Array(log.uniforms!)[76]).toBe(1);
      expect(new Float32Array(log.uniforms!)[80]).toBe(0);
      expect(new Float32Array(log.uniforms!)[81]).toBe(0);
      expect(new Float32Array(log.uniforms!)[82]).toBe(0);
      expect(log.draws).toEqual(['draw', 'softroam3d-indirect@32', 'softroam3d-indirect@0', 'softroam3d-indirect@16', 'draw']);
      expect(log.bound.slice(1)).toEqual(['softroam3d-shadow-bg', 'softroam3d-sphere-bg', 'softroam3d-bond-bg', 'softroam3d-haze-bg']);
      r.render(new Roam3dCamera('oblique', src.dims), { target: fakeTarget, still: false, glow: 0, skin: 0, time: 3.5 });
      expect(new Float32Array(log.uniforms!)[81]).toBeCloseTo(3.5, 5);
      r.destroy();
    });
  });

  it('skips prep while dataVersion is unchanged on the same source, and preps again on a new version or source', () => {
    withUsageGlobals(() => {
      const { device, log } = makeRecordingDevice();
      const a = fakeSource('tank', 'A');
      const r = createRoam3dRenderer(device, null, 'bgra8unorm', a);
      const cam = new Roam3dCamera('oblique', a.dims);
      r.render(cam, { target: fakeTarget, dataVersion: 1 });
      r.render(cam, { target: fakeTarget, dataVersion: 1 });
      r.render(cam, { target: fakeTarget, dataVersion: 1 });
      expect(log.computePasses).toBe(1);
      expect(log.dispatches.length).toBe(9);
      // A new peel or slice re-compacts the instance & skin lists only (no volume prep, no brick clear; only bodyMeta clear) on the same version.
      const clears = log.clears;
      r.render(cam, { target: fakeTarget, dataVersion: 1, peel: 0.5 });
      expect(log.computePasses).toBe(2);
      expect(log.clears).toBe(clears + 1);
      expect(log.dispatches.slice(9)).toEqual([[16], [16], [16], [16], [16], [16], [32]]); // tank cap 8192
      r.render(cam, { target: fakeTarget, dataVersion: 1, peel: 0.5 });
      expect(log.computePasses).toBe(2);
      r.render(cam, { target: fakeTarget, dataVersion: 1, peel: 0.5, slice: 0.5 });
      r.render(cam, { target: fakeTarget, dataVersion: 1 });
      expect(log.computePasses).toBe(4);
      expect(log.clears).toBe(clears + 3);
      // Camera, haze, glass and cell scale never re-compact or re-prep skin.
      r.render(cam, { target: fakeTarget, dataVersion: 1, haze: 0, glass: false, cellScale: 2, minPixelRadius: 1 });
      expect(log.computePasses).toBe(4);
      r.render(cam, { target: fakeTarget, dataVersion: 2 });
      expect(log.computePasses).toBe(5);
      expect(log.clears).toBe(clears + 5); // bricks + bodyMeta
      // No version: prep every frame.
      r.render(cam, { target: fakeTarget });
      r.render(cam, { target: fakeTarget });
      expect(log.computePasses).toBe(7);
      // The same version number on a newly bound source still preps (its volume is new).
      r.render(cam, { target: fakeTarget, dataVersion: 7 });
      expect(log.computePasses).toBe(8);
      r.setSource(fakeSource('tank', 'B'));
      r.render(cam, { target: fakeTarget, dataVersion: 7 });
      expect(log.computePasses).toBe(9);
      const commit = r.stageSource!(fakeSource('cube128', 'C'));
      commit();
      r.render(cam, { target: fakeTarget, dataVersion: 7 });
      expect(log.computePasses).toBe(10);
      expect(log.dispatches.slice(-7)).toEqual([[64], [64], [64], [64], [64], [64], [128]]); // cube128 cap 32768
      r.destroy();
    });
  });

  it('holds at most one staged set, frees the old active set on commit, and frees everything on destroy', () => {
    // Per set: volume texture, colSum, bricks, three index lists, workgroup sums, indirect args, plus 6 skin buffers.
    const PER = 14;
    withUsageGlobals(() => {
      const { device, log } = makeRecordingDevice();
      const r = createRoam3dRenderer(device, null, 'bgra8unorm', fakeSource('tank', 'A'));
      const perSet = (ids: Set<string>) => [...ids].filter((id) => /volume|col-sum|bricks|-idx|wg-sums|indirect|body-meta|body-list|body-bounds/.test(id));
      expect(perSet(log.live).length).toBe(PER);

      const commitB = r.stageSource!(fakeSource('cube128', 'B'));
      expect(perSet(log.live).length).toBe(2 * PER);
      // Re-staging frees B's set; B's commit is then a no-op.
      const commitC = r.stageSource!(fakeSource('cube256', 'C'));
      expect(perSet(log.live).length).toBe(2 * PER);
      commitB();
      expect(perSet(log.live).length).toBe(2 * PER);
      // Committing C frees A's set.
      commitC();
      expect(perSet(log.live).length).toBe(PER);
      commitC();
      expect(perSet(log.live).length).toBe(PER);

      // A direct setSource supersedes a staged set: the stale commit must not replace it or free its resources.
      const commitStale = r.stageSource!(fakeSource('cube128', 'S'));
      expect(perSet(log.live).length).toBe(2 * PER);
      r.setSource(fakeSource('tank', 'T'));
      expect(perSet(log.live).length).toBe(PER);
      commitStale();
      expect(perSet(log.live).length).toBe(PER);

      // discardStagedSource frees a staged set immediately on rollback and turns its commit into a no-op.
      const commitRolledBack = r.stageSource!(fakeSource('cube256', 'R'));
      expect(perSet(log.live).length).toBe(2 * PER);
      r.discardStagedSource!();
      expect(perSet(log.live).length).toBe(PER);
      commitRolledBack();
      expect(perSet(log.live).length).toBe(PER);

      const dangling = r.stageSource!(fakeSource('cube512', 'D'));
      expect(perSet(log.live).length).toBe(2 * PER);
      r.destroy();
      expect(log.live.size).toBe(0);
      dangling();
      expect(log.live.size).toBe(0);
    });
  });

  it('frees a half-built set when a bind group fails and keeps drawing the old one', () => {
    withUsageGlobals(() => {
      const { device, log } = makeRecordingDevice();
      const srcA = fakeSource('tank', 'A');
      const r = createRoam3dRenderer(device, null, 'bgra8unorm', srcA);
      const cam = new Roam3dCamera('oblique', srcA.dims);
      // Warm screen-sized targets first so `before` captures steady-state live resources before the injected failures.
      r.render(cam, { target: fakeTarget, still: true });
      const before = log.live.size;
      const orig = device.createBindGroup.bind(device);
      (device as unknown as { createBindGroup: (d: { label?: string }) => unknown }).createBindGroup = (d) => {
        if (d.label === 'softroam3d-floor-bg') throw new Error('boom');
        return orig(d as GPUBindGroupDescriptor);
      };
      expect(() => r.stageSource!(fakeSource('cube128', 'B'))).toThrow('boom');
      log.boundBuffers.length = 0;
      r.render(cam, { target: fakeTarget, still: true });
      expect(log.boundBuffers).toContain('A-cells');
      expect(log.boundBuffers).not.toContain('B-cells');

      expect(() => r.setSource(fakeSource('cube128', 'B'))).toThrow('boom');
      log.boundBuffers.length = 0;
      r.render(cam, { target: fakeTarget, still: true });
      expect(log.boundBuffers).toContain('A-cells');
      expect(log.boundBuffers).not.toContain('B-cells');
      expect(log.live.size).toBe(before);
      r.destroy();
      expect(log.live.size).toBe(0);
    });
  });
});
