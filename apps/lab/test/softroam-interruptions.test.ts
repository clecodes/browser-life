import { expect, it } from 'vitest';
import { roamHash, SOFT_U, SoftRoamWorld } from '../src/softroam/kernel';
import { steeringFounder, steeringWorld } from '../src/softroam/steering';
import { ROAM_PLANS } from '../src/softroam/view';

const base = steeringWorld(2, 48, 0, true, false, 2000, 'short').cfg;
it('suppresses just one write per chosen interval without touching the genome', () => {
  const net = steeringFounder(false);
  net[0] = 32;
  net[10] = -32;
  for (const dose of [0, .25, .5, 1]) {
    const w = new SoftRoamWorld({
      ...base,
      pulseLapse: dose,
      life: undefined,
      turnMax: 0,
      startPatches: 0,
      patchEvery: 5000,
      leakSide: 0,
      leakCell: 0,
      moveCost: 0,
    });
    const c = w.found(4 * SOFT_U, 4 * SOFT_U, [384, 64, -256, 0, 0], 0, 60, w.addPlan(ROAM_PLANS.speck));
    w.setPulse(c, net);
    const seen = new Set<number>();
    for (let t = 0; t < 1024; t++) {
      const draw = roamHash(base.seed, Math.floor(t / 64), w.cid[c], 69);
      const hold = (draw & 65535) < dose * 65536 ? draw & 65536 ? 1 : 2 : 0;
      seen.add(hold);
      w.stepOnce();
      expect(w.sigA[c]).toBe(hold === 1 ? 0 : 63);
      expect(w.sigB[c]).toBe(hold === 2 ? 0 : -63);
    }
    if (dose === 1) expect(seen).toEqual(new Set([1, 2]));
    if (dose === .5) expect(seen).toEqual(new Set([0, 1, 2]));
    expect(Array.from(w.pulseW.slice(c * 40, c * 40 + 40))).toEqual(net);
    w.checkInvariants();
  }
});
it('reads the prior signal at the boundary and keeps direct steering live during an interruption', () => {
  const w = new SoftRoamWorld({
    ...base,
    pulseLapse: 1,
    startPatches: 0,
    turnMax: 0,
    life: undefined,
    patchEvery: 5000,
    leakSide: 0,
    leakCell: 0,
    moveCost: 0,
  });
  const c = w.found(4 * SOFT_U, 4 * SOFT_U, [384, 64, -256, 0, 0], 0, 60, w.addPlan(ROAM_PLANS.speck));
  const n = steeringFounder(false);
  n[0] = n[10] = 32;
  const held = (block: number) => roamHash(w.cfg.seed, block, w.cid[c], 69) & 65536 ? 0 : 1;
  const swap = Array.from({ length: 16 }, (_, i) => i + 1).find((i) => held(i) !== held(i - 1))!;
  n[31 + held(swap)] = 64;
  n[33] = 32;
  w.setPulse(c, n);
  w.advance(swap * 64);
  w.stepOnce();
  expect(w.pulseFlex[c]).toBe(63);
  w.stepOnce();
  expect(w.pulseFlex[c]).toBe(0);
  w.food[w.foodSampleTile(c, (w.heading[c] - 128) & 1023)] = 12;
  w.reservoir -= 12;
  w.stepOnce();
  expect(w.pulseFlex[c]).toBe(63);
  w.checkInvariants();
});
it('keeps the old world exact when off and validates the setting', () => {
  expect(base.pulseLapse).toBeUndefined();
  const a = new SoftRoamWorld({ ...base, life: undefined }),
    b = new SoftRoamWorld({ ...base, life: undefined, pulseLapse: 0 });
  for (const w of [a, b]) {
    const c = w.found(4 * SOFT_U, 4 * SOFT_U, [384, 64, -256, 0, 0], 0, 60, w.addPlan(ROAM_PLANS.speck));
    w.setPulse(c, steeringFounder(false).with(0, 32).with(31, 16));
    w.advance(260);
    expect(w.sigA[c]).toBe(63);
  }
  expect(a.digest()).toBe(b.digest());
  for (const pulseLapse of [-1, 1.1, NaN, Infinity]) {
    expect(() => new SoftRoamWorld({ ...base, pulseLapse })).toThrow(/pulseLapse/);
  }
  expect(() =>
    new SoftRoamWorld({
      ...base,
      pulse: undefined,
      pulseTurn: undefined,
      pulseMut: undefined,
      pulseThrust: undefined,
      pulseLapse: 1,
    })
  ).toThrow(/pulseLapse/);
});
