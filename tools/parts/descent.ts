/**
 * Parts follow-up: replays the mixed arm (30 walls + 30 movers, follow-up rules, drift share 240) to step 30,000 and
 * counts bodies by the kind of founder they descend from, then lists the commonest grown programs.
 *
 *   node tools/parts/descent.ts <seed>
 */
import { PartsWorld, defaultPartsConfig, hash4, programFrom, programText } from '../../apps/lab/src/parts/kernel.ts';
const seed = Number(process.argv[2]);
const cfg = { ...defaultPartsConfig(seed), driftShare: 240, noSweep: true, still: 12 };
const w = new PartsWorld(cfg);
const kinds = ['<PPPP', '<MPPPP'];
const founderOf = new Map<number, string>();
for (let i = 0; i < 60; i++) { const b = w.found(hash4(seed, i, 1, 90) % cfg.size, hash4(seed, i, 2, 90) % cfg.size, programFrom(kinds[i % 2]!)); if (b) founderOf.set(b.line, kinds[i % 2]!); }
for (let s = 0; s < 30000; s++) {
  w.stepOnce();
  if ((s + 1) % 2500 === 0) {
    const by = new Map<string, number>();
    for (const b of w.bodies) by.set(founderOf.get(b.line)!, (by.get(founderOf.get(b.line)!) ?? 0) + 1);
    console.log(seed, s + 1, JSON.stringify([...by]), 'lines', new Set(w.bodies.map((b) => b.line)).size);
  }
}
const progs = new Map<string, number>();
for (const b of w.bodies) if (b.adultShape) progs.set(programText(b.program), (progs.get(programText(b.program)) ?? 0) + 1);
console.log(seed, 'grown programs', JSON.stringify([...progs].sort((a, b) => b[1] - a[1]).slice(0, 6)));
