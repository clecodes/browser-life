import { expect, it } from 'vitest';
import { softPulseStill, SoftRoamWorld, SOFT_U } from '../src/softroam/kernel.ts';
import { ROAM_PLANS } from '../src/softroam/view.ts';
import { steeringFounder, steeringWorld } from '../src/softroam/steering.ts';

const base = steeringWorld(1, 48, 0).cfg;

it('keeps the feedback founders identical with the optional ground sample', () => {
  const pair = [false, true].map(ground => steeringWorld(1, 48, 0, true, ground));
  for (let i = 0; i < 16; i++) {
    for (const w of pair) {
      w.advance(64);
      w.checkInvariants();
    }
    expect(pair[1].digest()).toBe(pair[0].digest());
  }
});

it('samples only the current tile before a bite and clips it like the two feelers', () => {
  const sample = (amount: number, ground?: true) => {
    const w = new SoftRoamWorld({ ...base, pulseGround: ground, startPatches: 0, turnMax: 0 });
    const c = w.found(5 * SOFT_U - 1, 4.5 * SOFT_U, [384, 64, -256, 0, 0], 0, 60, w.addPlan(ROAM_PLANS.speck));
    w.heading[c] = 0;
    const net = softPulseStill();
    net[5] = 64;
    w.setPulse(c, net);
    w.food[4 * w.size + 4] = amount;
    w.food[4 * w.size + 5] = 12;
    w.reservoir -= amount + 12;
    w.stepOnce();
    w.checkInvariants();
    expect(w.x[c]).toBeGreaterThanOrEqual(5 * SOFT_U);
    expect(w.food[4 * w.size + 4]).toBe(amount);
    expect(w.food[4 * w.size + 5]).toBe(12 - base.bite);
    return w.sigA[c];
  };
  expect([sample(3), sample(0, true), sample(3, true), sample(9, true)]).toEqual([0, 0, 48, 127]);
  expect(() => new SoftRoamWorld({ ...base, pulseGround: false as true })).toThrow('pulseGround');
});

it('starts with silent feedback and needs both a writer and a reader to steer from a past sample', () => {
  const original = steeringWorld(1, 48, 0);
  const trace = steeringWorld(1, 48, 0, true);
  original.advance(500);
  trace.advance(500);
  expect(trace.digest(false)).toBe(original.digest(false));
  expect(trace.digest()).not.toBe(original.digest());
  expect(trace.sigA.some(Boolean) || trace.sigB.some(Boolean)).toBe(false);
  trace.checkInvariants();

  const after = (write: number, read: number) => {
    const w = new SoftRoamWorld({ ...base, turnMax: 0, startPatches: 0, life: undefined });
    const c = w.found(4 * SOFT_U, 4 * SOFT_U, [0, 64, 0, 0, 0], 0, 60, w.addPlan(ROAM_PLANS.speck));
    w.heading[c] = 0;
    const net = steeringFounder(true);
    net[4] = write;
    net[31] = read;
    w.setPulse(c, net);
    const tile = 5 * w.size + 5;
    w.food[tile] = 34;
    w.reservoir -= 34;
    w.stepOnce();
    expect(w.heading[c]).toBe(0);
    w.reservoir += w.food[tile];
    w.food[tile] = 0;
    w.stepOnce();
    w.checkInvariants();
    return [w.sigA[c], w.heading[c]];
  };
  expect(after(0, 16)).toEqual([0, 0]);
  expect(after(16, 0)).toEqual([30, 0]);
  expect(after(16, 16)).toEqual([30, 2]);
  expect(after(16, -16)).toEqual([30, 1022]);
});

it('requires the pulse and bounds a turn', () => {
  expect(() => new SoftRoamWorld({ ...base, pulse: undefined, pulseMut: undefined, pulseThrust: undefined })).toThrow('pulseTurn needs pulse');
  for (const pulseTurn of [-1, 0.5, 65]) expect(() => new SoftRoamWorld({ ...base, pulseTurn })).toThrow('pulseTurn');
});

it('reads two independent tiles across the seam, with opposite learned turns and no direction wired in', () => {
  function heading(left: number, right: number, sign: number, turn: number | undefined) {
    const w = new SoftRoamWorld({ ...base, pulseTurn: turn, turnMax: 0, startPatches: 0, life: undefined });
    const c = w.found(w.span - SOFT_U / 2, SOFT_U / 2, [0, 64, 0, 0, 0], 0, 60, w.addPlan(ROAM_PLANS.speck));
    w.heading[c] = 0;
    w.food[(w.size - 1) * w.size] = left;
    w.food[w.size] = right;
    w.reservoir -= left + right;
    const net = softPulseStill();
    net[33] = -16 * sign;
    net[34] = 16 * sign;
    w.setPulse(c, net);
    w.stepOnce();
    w.checkInvariants();
    return w.heading[c];
  }
  expect(heading(0, 20, 0, 48)).toBe(0);
  expect(heading(20, 20, 1, 48)).toBe(0);
  expect(heading(20, 0, 1, 48)).toBe(1024 - 11);
  expect(heading(0, 20, 1, 48)).toBe(11);
  expect(heading(0, 20, -1, 48)).toBe(1024 - 11);
  expect(heading(0, 20, 1, undefined)).toBe(0);
  expect(heading(0, 20, 1, 0)).toBe(0);
});

it('has the same histories with still networks and tags released daughters by parent serial number', () => {
  const off = steeringWorld(2, 0, 0), on = steeringWorld(2, 48, 0);
  const known = new Set(Array.from(on.cid).filter(Boolean));
  let n = 0;
  for (let step = 0; step < 600; step++) {
    on.stepOnce();
    off.stepOnce();
    expect(on.events.birthParents.length).toEqual(on.events.births.length);
    on.events.births.forEach((c, i) => {
      expect(on.mother[c]).toBe(-1);
      expect(known.has(on.events.birthParents[i])).toBe(true);
      expect(known.has(on.cid[c])).toBe(false);
      known.add(on.cid[c]);
      n++;
    });
  }
  on.checkInvariants();
  expect(n).toBeGreaterThan(30);
  expect(on.digest()).toBe(off.digest());
});
