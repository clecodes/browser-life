import { describe, expect, it } from 'vitest';
import { PartsWorld, defaultPartsConfig, hash4, programFrom, programText, type PartsConfig } from '../src/parts/kernel.ts';
import { addExposure, exposureTiles, paintTank, sheetLayout, specimenTiles, tankTiles, COLOUR_GAP, COLOUR_PLAIN } from '../src/tape/draw.ts';
import { endRule, mixDistance, outlineKey, readSheet, readTank } from '../src/tape/measure.ts';
import { cutDescent, donorIndex, fork, foundWorld, hostConfig, pack, stateHash, stateText, stepTank, unpack } from '../src/tape/tape.ts';

/** A smaller host, so the file stays quick. */
const small = (seed: number, over: Partial<PartsConfig> = {}): PartsConfig => hostConfig(seed, { size: 48, matter: 48 * 48 * 6, ...over });
const run = (w: PartsWorld, steps: number, cut = false) => { for (let i = 0; i < steps; i++) stepTank(w, cut); return w; };

describe('the host is unchanged', () => {
  it('replays the digests recorded before the copy-error salt was added', () => {
    // The numbers are from experiments/tape/host-unchanged.ts, which ran the kernel as committed (66a0de95) beside
    // this one and found every tile and every field of every body the same at each check. The state hashes cover
    // program letters, which `digest()` does not. (The 5,000-step digests taken before the edit are checked there too.)
    const page = new PartsWorld(defaultPartsConfig(1));
    for (let i = 0; i < 60; i++) page.found(hash4(1, i, 1, 90) % 64, hash4(1, i, 2, 90) % 64, programFrom('M'));
    for (let i = 0; i < 2000; i++) page.stepOnce();
    expect(page.digest()).toBe(3102027068);
    expect(stateHash(page)).toBe('9c4865667f007f32');
    const walls = run(foundWorld(hostConfig(21)), 2000);
    expect(walls.digest()).toBe(3647642080);
    expect(stateHash(walls)).toBe('143335790425d8a0');
    expect(() => new PartsWorld({ ...defaultPartsConfig(1), copySalt: 1.5 })).toThrow(/copySalt/);
    expect(() => new PartsWorld({ ...defaultPartsConfig(1), copySalt: 2 ** 32 + 1 })).toThrow(/copySalt/);
    expect(defaultPartsConfig(1).copySalt).toBeUndefined();
    expect(hostConfig(21).copySalt).toBeUndefined();
  });
});

describe('snapshot and restore', () => {
  it('a restored world runs on exactly as the original, through text and back', () => {
    const cfg = small(7);
    const a = run(foundWorld(cfg), 1500);
    expect(a.census().births).toBeGreaterThan(100);
    const text = JSON.stringify(pack(a.snapshot()));
    const b = PartsWorld.restore(cfg, unpack(JSON.parse(text)));
    expect(stateText(b)).toBe(text);
    expect(b.digest()).toBe(a.digest());
    run(a, 1000); run(b, 1000);
    expect(stateText(b)).toBe(stateText(a));
    expect(b.census()).toEqual(a.census());
    expect(b.census().residual).toBe(0);
  });

  it('a snapshot is a copy: the world going on does not change it, and a broken one is refused', () => {
    const cfg = small(8);
    const w = run(foundWorld(cfg), 600);
    const snap = w.snapshot(), before = JSON.stringify(pack(snap));
    run(w, 300);
    expect(JSON.stringify(pack(snap))).toBe(before);
    const twice = { ...snap, bodies: [...snap.bodies, snap.bodies[0]!] };
    expect(() => PartsWorld.restore(cfg, twice)).toThrow(/broken body/);
    expect(() => PartsWorld.restore(hostConfig(8), snap)).toThrow(/another size/);
    const odd = { ...snap, bodies: [{ ...snap.bodies[0]!, program: Uint8Array.from([0, 9]) }] };
    expect(() => pack(odd)).toThrow(/not an instruction/);
  });

  it('the same seed gives the same state and another seed another', () => {
    const a = run(foundWorld(small(5)), 800), b = run(foundWorld(small(5)), 800), c = run(foundWorld(small(6)), 800);
    expect(stateHash(a)).toBe(stateHash(b));
    expect(a.digest()).toBe(b.digest());
    expect(stateHash(a)).not.toBe(stateHash(c));
    expect(a.digest()).not.toBe(c.digest());
  });
});

describe('the fork', () => {
  it('keeps matter exact at every step of both sheets, on three seeds', () => {
    for (const seed of [1, 2, 3]) {
      const cfg = small(seed);
      const at = run(foundWorld(cfg), 400).snapshot();
      for (const cut of [false, true]) {
        const w = fork(cfg, at, 3);
        for (let s = 0; s < 2000; s++) {
          stepTank(w, cut);
          if (w.census().residual !== 0) throw new Error(`seed ${seed} cut ${cut} step ${w.step}: residual ${w.census().residual}`);
        }
        expect(w.census().bodies).toBeGreaterThan(0);
        expect(w.census().births).toBeGreaterThan(at.births);
      }
    }
  });

  it('sixteen tanks start identical, the same salt repeats, and different salts part', () => {
    const cfg = small(4);
    const at = run(foundWorld(cfg), 1000).snapshot();
    const start = new Set(Array.from({ length: 16 }, (_, i) => stateText(fork(cfg, at, i + 1))));
    expect(start.size).toBe(1);
    const a = run(fork(cfg, at, 1), 800), again = run(fork(cfg, at, 1), 800), b = run(fork(cfg, at, 2), 800);
    expect(stateText(again)).toBe(stateText(a));
    expect(stateText(b)).not.toBe(stateText(a));
    // With no salt the fork is the uninterrupted run.
    const plain = run(PartsWorld.restore(cfg, at), 800), straight = run(foundWorld(cfg), 1800);
    expect(stateText(plain)).toBe(stateText(straight));
    expect(stateText(plain)).not.toBe(stateText(a));
  });

  it('the salt reaches nothing but copy errors: with copy errors off every salt gives the same history', () => {
    for (const over of [{ mut: 0 }, { mut: 0, scramble: true }] as Partial<PartsConfig>[]) {
      const cfg = small(9, over);
      const at = run(foundWorld(cfg), 500).snapshot();
      const plain = run(PartsWorld.restore(cfg, at), 700);
      expect(plain.census().births).toBeGreaterThan(at.births + 20);
      for (const salt of [1, 16]) expect(stateText(run(fork(cfg, at, salt), 700))).toBe(stateText(plain));
    }
  });
});

describe('sheet B: descent cut', () => {
  it('gives each newborn the program of a living body, with the copy error the kernel drew for her birth', () => {
    // Two founder programs. Without copy errors every newborn must carry her donor's program as it is; with them,
    // a newborn whose donor happens to carry her mother's program must get exactly what the kernel gave her.
    for (const mut of [0, 128]) {
      const cfg = small(11, { mut, copySalt: 3 });
      const w = run(foundWorld(cfg, '<PPPP,<MPPPP'), 300);
      let newborns = 0, notMothers = 0, donorWasMothers = 0, miscopied = 0;
      for (let s = 0; s < 600; s++) {
        const before = new Map(w.bodies.map((b) => [b.id, programText(b.program)]));
        w.stepOnce();
        const born = w.bodies.filter((b) => b.born === w.step - 1 && b.parent !== 0);
        const kernelGave = born.map((b) => programText(b.program));
        const elders = w.bodies.filter((b) => !born.includes(b));
        const pool = (elders.length ? elders : born).map((b) => programText(b.program));
        expect(cutDescent(w)).toBe(born.length);
        born.forEach((b, i) => {
          newborns++;
          const mothers = before.get(b.parent)!, donor = pool[donorIndex(cfg.seed, w.step - 1, b.id, pool.length)]!, got = programText(b.program);
          if (mut === 0) expect(got).toBe(donor);
          if (donor === mothers) { donorWasMothers++; expect(got).toBe(kernelGave[i]); }
          if (got !== donor) miscopied++;
          if (got !== kernelGave[i]) notMothers++;
          if (elders.some((e) => e.id === b.parent)) expect(b.exact).toBe(got === mothers);
        });
      }
      expect(newborns).toBeGreaterThan(50);
      expect(notMothers).toBeGreaterThan(5);
      expect(donorWasMothers).toBeGreaterThan(5);
      if (mut > 0) expect(miscopied).toBeGreaterThan(5); else expect(miscopied).toBe(0);
      expect(w.census().residual).toBe(0);
    }
    expect(() => cutDescent(run(foundWorld(small(11, { scramble: true })), 5))).toThrow(/scramble/);
  });

  it('changes nothing but the program: where every body has one program and none is miscopied, sheet B is sheet A', () => {
    const cfg = small(12, { mut: 0 });
    const at = run(foundWorld(cfg), 400).snapshot();
    const a = run(fork(cfg, at, 5), 700, false), b = run(fork(cfg, at, 5), 700, true);
    expect(b.census().births).toBeGreaterThan(at.births + 30);
    expect(stateText(b)).toBe(stateText(a));
  });

  it('repeats from a salt and parts between salts', () => {
    const cfg = small(13);
    const at = run(foundWorld(cfg), 400).snapshot();
    const a = run(fork(cfg, at, 1), 500, true), again = run(fork(cfg, at, 1), 500, true), b = run(fork(cfg, at, 2), 500, true);
    expect(stateText(again)).toBe(stateText(a));
    expect(stateText(b)).not.toBe(stateText(a));
  });
});

describe('readouts and pictures', () => {
  it('measures how unlike two tanks are', () => {
    const cfg = small(14);
    const at = run(foundWorld(cfg), 1200).snapshot();
    const a = readTank(fork(cfg, at, 1)), b = readTank(fork(cfg, at, 2));
    expect(a.grown).toBeGreaterThan(0);
    expect(a.outlines.reduce((n, [, k]) => n + k, 0)).toBe(a.grown);
    expect(mixDistance(a, b)).toBe(0);
    const sheet = readSheet([a, b, a]);
    expect(sheet.distinctTop).toBe(1);
    expect(sheet.largestGroup).toBe(3);
    expect(sheet.meanDistance).toBe(0);
    const other = { ...a, outlines: [['9,9p', a.grown]] as [string, number][] };
    expect(mixDistance(a, other)).toBe(1);
    expect(readSheet([a, other]).distinctTop).toBe(2);
  });

  it('tells different builds from the same build at different times', () => {
    // Three tanks start with build F. Tank 0 goes to X early and stays; tank 1 reaches X then moves on to Y; tank 2 stays at F.
    const r = endRule([['F', 'F', 'F'], ['X', 'F', 'F'], ['X', 'X', 'F'], ['X', 'Y', 'F']]);
    expect(r.distinctEnd).toBe(3);
    expect(r.largestGroup).toBe(1);
    expect(r.stillForkBuild).toBe(1);
    expect(r.pairsSame).toBe(0);
    expect(r.pairsDifferent).toBe(3);
    expect(r.pairsSameBuildOtherTime).toBe(1); // tanks 0 and 1: tank 1 held X on its way
    expect(r.pairsOneStayed).toBe(2);
    const same = endRule([['F', 'F'], ['F', 'X'], ['X', 'X']]);
    expect(same.distinctEnd).toBe(1);
    expect(same.pairsSame).toBe(1);
    // A tank with nothing grown has no build: two such tanks share none, now or earlier.
    const empty = endRule([['F', 'F', 'F'], ['', 'F', 'X'], ['', '', 'X']]);
    expect(empty.distinctEnd).toBe(1);
    expect(empty.pairsSame).toBe(0);
    expect(empty.pairsSameBuildOtherTime).toBe(0);
    expect(empty.stillForkBuild).toBe(0);
  });

  it('reads two bodies that look the same as one outline, wherever they began', () => {
    // A wall of three built downward from its top cell, and one built upward from its bottom cell.
    expect(outlineKey('0,0p 0,1p 0,2p')).toBe(outlineKey('0,0p 0,-1p 0,-2p'));
    expect(outlineKey('0,0p 0,1p 0,2m')).not.toBe(outlineKey('0,0m 0,1p 0,2p'));
    expect(outlineKey('0,0p 1,0p')).not.toBe(outlineKey('0,0p 0,1p'));
    const w = run(foundWorld(small(16), '<PPPP,>PPPP'), 600);
    const walls = readTank(w).outlines.filter(([key]) => key === '0,0p 0,1p 0,2p 0,3p 0,4p');
    expect(walls.length).toBe(1);
    expect(new Set(w.bodies.filter((b) => b.adultShape !== null && b.cells.length === 5).map((b) => b.adultShape)).size).toBeGreaterThan(1);
  });

  it('paints a tank where the sheet says, and nothing else', () => {
    const w = run(foundWorld(small(15)), 50);
    const layout = sheetLayout(48, 2, 3);
    expect(layout.width).toBe(4 * 96 + 9);
    const image = new Uint8Array(layout.width * layout.height * 3);
    const tiles = tankTiles(w);
    const body = w.bodies[0]!.cells[0]!;
    expect([...tiles.subarray(body * 3, body * 3 + 3)]).toEqual([...COLOUR_PLAIN]);
    paintTank(image, layout.width, 3, layout, 5, tiles);
    const x = 99 + (body % 48) * 2, y = 99 + Math.floor(body / 48) * 2;
    expect([...image.subarray((y * layout.width + x) * 3, (y * layout.width + x) * 3 + 3)]).toEqual([...COLOUR_PLAIN]);
    expect([...image.subarray(0, 3)]).toEqual([...COLOUR_GAP]);
    const frame = new Uint8Array(w.n);
    for (let i = 0; i < 10; i++) addExposure(frame, w);
    expect(frame[body]).toBe(10);
    expect([...exposureTiles(frame).subarray(body * 3, body * 3 + 3)]).toEqual([...COLOUR_PLAIN]);
    const specimen = specimenTiles(['0,0p 0,1p 0,2m', ''], 8);
    expect([...specimen.subarray((2 * 8 + 1) * 3, (2 * 8 + 1) * 3 + 3)]).toEqual([...COLOUR_PLAIN]);
  });
});
